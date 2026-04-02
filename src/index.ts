import { resolve } from "node:path";
import { Command } from "commander";
import pino from "pino";
import {
  decomposePlan,
  estimateBuildSize,
  getChunkBuildPlan,
} from "./architect/decomposer.ts";
// layout機能はserveコマンドの将来拡張で使用
import { listPalettes, loadPalette } from "./architect/palette.ts";
import { generateBuildPlan } from "./architect/planner.ts";
import { listTemplates, loadTemplate } from "./architect/templates.ts";
import { BuildSession, undoBuild } from "./bot/builder.ts";
import { createCommandRegistry } from "./bot/commands.ts";
import { connectBot } from "./bot/connection.ts";
import { startViewer } from "./bot/viewer.ts";
import { loadConfig } from "./config/index.ts";
import { createLlmClient } from "./llm/client.ts";
import { exportToJson, exportToLitematicJson } from "./schematic/exporter.ts";
import {
  importFromJson,
  importFromLitematicJson,
} from "./schematic/importer.ts";
import type { BuildHistory } from "./types/index.ts";

const logger = pino({
  name: "mc-architect",
  transport: {
    target: "pino-pretty",
    options: { colorize: true },
  },
});

const program = new Command();

program
  .name("mc-architect")
  .description("AI建築ボット for Minecraft")
  .version("0.2.0");

// ============================
// connect — 接続テスト
// ============================
program
  .command("connect")
  .description("Minecraftサーバーへの接続テスト")
  .option("--viewer", "Webプレビューを有効にする")
  .action(async (opts: { viewer?: boolean }) => {
    const configResult = loadConfig();
    if (configResult.isErr()) {
      logger.error(configResult.error);
      process.exit(1);
    }
    const config = configResult.value;

    const connResult = await connectBot(config.bot);
    if (connResult.isErr()) {
      logger.error(connResult.error);
      process.exit(1);
    }

    const connection = connResult.value;
    logger.info("接続成功！");
    connection.sendChat("MC-Architect: 接続テスト成功！");

    if (opts.viewer) {
      startViewer(connection.bot, { port: 3000 });
    }

    setTimeout(() => {
      connection.disconnect();
      process.exit(0);
    }, 5000);
  });

// ============================
// build — 建築実行
// ============================
program
  .command("build")
  .description("建築指示を実行")
  .argument("<description>", "建築の説明（日本語OK）")
  .option("-p, --palette <name>", "使用するパレット名")
  .option("--width <n>", "最大幅", Number.parseInt)
  .option("--height <n>", "最大高さ", Number.parseInt)
  .option("--depth <n>", "最大奥行", Number.parseInt)
  .option("--export <file>", "建築後にJSONスキーマに出力")
  .option("--viewer", "Webプレビューを有効にする")
  .action(async (description: string, opts: Record<string, unknown>) => {
    const configResult = loadConfig();
    if (configResult.isErr()) {
      logger.error(configResult.error);
      process.exit(1);
    }
    const config = configResult.value;

    const paletteName =
      typeof opts.palette === "string" ? opts.palette : config.palette.default;
    const palettesDir = resolve(process.cwd(), "palettes");
    const paletteResult = loadPalette(palettesDir, paletteName);
    if (paletteResult.isErr()) {
      logger.error(paletteResult.error);
      process.exit(1);
    }
    const palette = paletteResult.value;

    const llmClient = createLlmClient(config.llm);
    const maxSize =
      typeof opts.width === "number" &&
      typeof opts.height === "number" &&
      typeof opts.depth === "number"
        ? { width: opts.width, height: opts.height, depth: opts.depth }
        : undefined;

    logger.info({ description }, "建築計画を生成中...");
    const planResult = await generateBuildPlan(
      llmClient,
      palette,
      description,
      {
        maxSize,
        onStream: (chunk: string) => process.stdout.write(chunk),
      },
    );

    if (planResult.isErr()) {
      logger.error(planResult.error);
      process.exit(1);
    }

    const plan = planResult.value;
    const size = estimateBuildSize(plan);
    logger.info({ name: plan.name, ...size }, "建築計画生成完了");

    // 大規模建築はチャンク分割
    const chunks = decomposePlan(plan, config.builder.chunk_size);

    // Bot接続
    const connResult = await connectBot(config.bot);
    if (connResult.isErr()) {
      logger.error(connResult.error);
      process.exit(1);
    }
    const connection = connResult.value;

    if (opts.viewer) {
      startViewer(connection.bot, { port: 3000 });
    }

    const botPos = connection.bot.entity.position;
    const origin = {
      x: Math.floor(botPos.x),
      y: Math.floor(botPos.y),
      z: Math.floor(botPos.z) + 2,
    };

    const session = new BuildSession(connection, {
      blocksPerSecond: config.builder.blocks_per_second,
      maxReach: config.builder.max_reach,
      retryCount: config.builder.retry_count,
      onProgress: (progress) => {
        if (
          progress.placedBlocks % 50 === 0 ||
          progress.placedBlocks === progress.totalBlocks
        ) {
          const pct = Math.round(
            (progress.placedBlocks / progress.totalBlocks) * 100,
          );
          connection.sendChat(
            `進捗: ${pct}% (${progress.placedBlocks}/${progress.totalBlocks})`,
          );
        }
      },
    });

    // チャットコマンド登録
    const registry = createCommandRegistry();
    registry.register("pause", () => {
      session.pause();
      connection.sendChat("建築を一時停止しました");
    });
    registry.register("resume", () => {
      session.resume();
      connection.sendChat("建築を再開しました");
    });
    registry.register("cancel", () => {
      session.cancel();
      connection.sendChat("建築をキャンセルしました");
    });
    registry.register("status", () => {
      const p = session.getProgress(plan.name, 0, chunks.length);
      const pct =
        p.totalBlocks > 0
          ? Math.round((p.placedBlocks / p.totalBlocks) * 100)
          : 0;
      connection.sendChat(
        `[${p.state}] ${p.planName}: ${pct}% (${p.placedBlocks}/${p.totalBlocks})`,
      );
    });

    connection.onChat((username, message) => {
      registry.handle(username, message, connection);
    });

    connection.sendChat(
      `建築開始: ${plan.name} (${size.totalBlocks}ブロック, ${chunks.length}チャンク)`,
    );

    // チャンクごとに建築実行
    for (const chunk of chunks) {
      if (session.currentState === "cancelled") break;
      const chunkPlan = getChunkBuildPlan(plan, chunk);
      await session.execute(chunkPlan, origin);
    }

    connection.sendChat("建築完了！");

    // エクスポート
    if (typeof opts.export === "string") {
      const exportPath = opts.export;
      const exportResult = exportPath.endsWith(".litematic.json")
        ? exportToLitematicJson(plan, exportPath)
        : exportToJson(plan, exportPath);
      if (exportResult.isOk()) {
        connection.sendChat(`エクスポート完了: ${exportPath}`);
      }
    }

    setTimeout(() => {
      connection.disconnect();
      process.exit(0);
    }, 3000);
  });

// ============================
// template — テンプレートから建築
// ============================
program
  .command("template")
  .description("テンプレートから建築実行")
  .argument("<name>", "テンプレート名")
  .option("--list", "利用可能なテンプレート一覧")
  .action(async (name: string, opts: { list?: boolean }) => {
    const templatesDir = resolve(process.cwd(), "templates");

    if (opts.list) {
      const result = listTemplates(templatesDir);
      if (result.isOk()) {
        for (const t of result.value) {
          console.log(`  ${t.name} [${t.category}] — ${t.description}`);
        }
      }
      return;
    }

    const configResult = loadConfig();
    if (configResult.isErr()) {
      logger.error(configResult.error);
      process.exit(1);
    }
    const config = configResult.value;

    const templateResult = loadTemplate(templatesDir, name);
    if (templateResult.isErr()) {
      logger.error(templateResult.error);
      process.exit(1);
    }
    const template = templateResult.value;

    const palettesDir = resolve(process.cwd(), "palettes");
    const paletteResult = loadPalette(palettesDir, template.palette);
    if (paletteResult.isErr()) {
      logger.error(paletteResult.error);
      process.exit(1);
    }

    const llmClient = createLlmClient(config.llm);
    logger.info(
      { template: template.name },
      "テンプレートから建築計画生成中...",
    );

    const planResult = await generateBuildPlan(
      llmClient,
      paletteResult.value,
      template.prompt,
      {
        maxSize: template.maxSize,
        onStream: (chunk: string) => process.stdout.write(chunk),
      },
    );

    if (planResult.isErr()) {
      logger.error(planResult.error);
      process.exit(1);
    }

    const plan = planResult.value;
    const connResult = await connectBot(config.bot);
    if (connResult.isErr()) {
      logger.error(connResult.error);
      process.exit(1);
    }

    const connection = connResult.value;
    const botPos = connection.bot.entity.position;
    const origin = {
      x: Math.floor(botPos.x),
      y: Math.floor(botPos.y),
      z: Math.floor(botPos.z) + 2,
    };

    const session = new BuildSession(connection, {
      blocksPerSecond: config.builder.blocks_per_second,
      maxReach: config.builder.max_reach,
      retryCount: config.builder.retry_count,
    });

    connection.sendChat(`テンプレート建築開始: ${template.name}`);
    await session.execute(plan, origin);
    connection.sendChat("建築完了！");

    setTimeout(() => {
      connection.disconnect();
      process.exit(0);
    }, 3000);
  });

// ============================
// export — 建築計画をエクスポート
// ============================
program
  .command("export")
  .description("BuildPlanをスキーマファイルに出力")
  .argument("<input>", "入力BuildPlan JSONファイル")
  .argument("<output>", "出力ファイルパス")
  .option("--litematic", "Litematic JSON形式で出力")
  .action((input: string, output: string, opts: { litematic?: boolean }) => {
    const importResult = importFromJson(input);
    if (importResult.isErr()) {
      logger.error(importResult.error);
      process.exit(1);
    }

    const plan = importResult.value;
    const exportResult = opts.litematic
      ? exportToLitematicJson(plan, output)
      : exportToJson(plan, output);

    if (exportResult.isErr()) {
      logger.error(exportResult.error);
      process.exit(1);
    }

    logger.info({ output }, "エクスポート完了");
  });

// ============================
// import — スキーマからBotで建築
// ============================
program
  .command("import")
  .description("スキーマファイルを読み込んでBotで建築")
  .argument("<file>", "スキーマファイルパス（JSON or Litematic JSON）")
  .action(async (file: string) => {
    const configResult = loadConfig();
    if (configResult.isErr()) {
      logger.error(configResult.error);
      process.exit(1);
    }
    const config = configResult.value;

    const importResult = file.endsWith(".litematic.json")
      ? importFromLitematicJson(file)
      : importFromJson(file);

    if (importResult.isErr()) {
      logger.error(importResult.error);
      process.exit(1);
    }
    const plan = importResult.value;

    const connResult = await connectBot(config.bot);
    if (connResult.isErr()) {
      logger.error(connResult.error);
      process.exit(1);
    }

    const connection = connResult.value;
    const botPos = connection.bot.entity.position;
    const origin = {
      x: Math.floor(botPos.x),
      y: Math.floor(botPos.y),
      z: Math.floor(botPos.z) + 2,
    };

    const session = new BuildSession(connection, {
      blocksPerSecond: config.builder.blocks_per_second,
      maxReach: config.builder.max_reach,
      retryCount: config.builder.retry_count,
    });

    connection.sendChat(`インポート建築開始: ${plan.name}`);
    await session.execute(plan, origin);
    connection.sendChat("建築完了！");

    setTimeout(() => {
      connection.disconnect();
      process.exit(0);
    }, 3000);
  });

// ============================
// palettes — パレット一覧
// ============================
program
  .command("palettes")
  .description("利用可能なパレット一覧")
  .action(() => {
    const palettesDir = resolve(process.cwd(), "palettes");
    const names = listPalettes(palettesDir);
    console.log("利用可能なパレット:");
    for (const name of names) {
      const result = loadPalette(palettesDir, name);
      if (result.isOk()) {
        const p = result.value;
        console.log(
          `  ${p.name} — ${Object.keys(p.blocks).length}ブロック定義`,
        );
      }
    }
  });

// ============================
// templates — テンプレート一覧
// ============================
program
  .command("templates")
  .description("利用可能なテンプレート一覧")
  .action(() => {
    const templatesDir = resolve(process.cwd(), "templates");
    const result = listTemplates(templatesDir);
    if (result.isOk()) {
      console.log("利用可能なテンプレート:");
      for (const t of result.value) {
        console.log(`  ${t.name} [${t.category}] — ${t.description}`);
      }
    }
  });

// ============================
// serve — インタラクティブモード（チャットコマンド待機）
// ============================
program
  .command("serve")
  .description("Botをサーバーに常駐させ、チャットコマンドで操作")
  .option("--viewer", "Webプレビューを有効にする")
  .option("--viewer-port <port>", "Webプレビューのポート", Number.parseInt)
  .action(async (opts: { viewer?: boolean; viewerPort?: number }) => {
    const configResult = loadConfig();
    if (configResult.isErr()) {
      logger.error(configResult.error);
      process.exit(1);
    }
    const config = configResult.value;

    const connResult = await connectBot(config.bot);
    if (connResult.isErr()) {
      logger.error(connResult.error);
      process.exit(1);
    }

    const connection = connResult.value;
    logger.info("サーバーに常駐開始。チャットコマンドで操作できます");
    connection.sendChat(
      "MC-Architect 起動！コマンド: !build, !pause, !resume, !cancel, !status, !undo, !palette, !export",
    );

    if (opts.viewer) {
      startViewer(connection.bot, { port: opts.viewerPort ?? 3000 });
    }

    let currentSession: BuildSession | null = null;
    let lastHistory: BuildHistory | null = null;
    let currentPaletteName = config.palette.default;

    const registry = createCommandRegistry();

    registry.register("build", async (cmd) => {
      const description = cmd.args.join(" ");
      if (!description) {
        connection.sendChat("使い方: !build <建築の説明>");
        return;
      }

      const palettesDir = resolve(process.cwd(), "palettes");
      const paletteResult = loadPalette(palettesDir, currentPaletteName);
      if (paletteResult.isErr()) {
        connection.sendChat(`パレットエラー: ${paletteResult.error}`);
        return;
      }

      const llmClient = createLlmClient(config.llm);
      connection.sendChat(`建築計画生成中: ${description}`);

      const planResult = await generateBuildPlan(
        llmClient,
        paletteResult.value,
        description,
      );

      if (planResult.isErr()) {
        connection.sendChat(`エラー: ${planResult.error}`);
        return;
      }

      const plan = planResult.value;
      const size = estimateBuildSize(plan);

      const botPos = connection.bot.entity.position;
      const origin = {
        x: Math.floor(botPos.x),
        y: Math.floor(botPos.y),
        z: Math.floor(botPos.z) + 2,
      };

      currentSession = new BuildSession(connection, {
        blocksPerSecond: config.builder.blocks_per_second,
        maxReach: config.builder.max_reach,
        retryCount: config.builder.retry_count,
        onProgress: (progress) => {
          if (
            progress.placedBlocks % 100 === 0 ||
            progress.placedBlocks === progress.totalBlocks
          ) {
            const pct = Math.round(
              (progress.placedBlocks / progress.totalBlocks) * 100,
            );
            connection.sendChat(`進捗: ${pct}%`);
          }
        },
      });

      connection.sendChat(
        `建築開始: ${plan.name} (${size.totalBlocks}ブロック)`,
      );

      const chunks = decomposePlan(plan, config.builder.chunk_size);
      for (const chunk of chunks) {
        if (currentSession.currentState === "cancelled") break;
        const chunkPlan = getChunkBuildPlan(plan, chunk);
        const result = await currentSession.execute(chunkPlan, origin);
        lastHistory = result.history;
      }

      connection.sendChat("建築完了！");
      currentSession = null;
    });

    registry.register("build-at", async (cmd) => {
      if (cmd.args.length < 4) {
        connection.sendChat("使い方: !build-at <x> <y> <z> <建築の説明>");
        return;
      }

      const x = Number.parseInt(cmd.args[0], 10);
      const y = Number.parseInt(cmd.args[1], 10);
      const z = Number.parseInt(cmd.args[2], 10);
      const description = cmd.args.slice(3).join(" ");

      if (Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z)) {
        connection.sendChat("座標は整数で指定してください");
        return;
      }

      const palettesDir = resolve(process.cwd(), "palettes");
      const paletteResult = loadPalette(palettesDir, currentPaletteName);
      if (paletteResult.isErr()) {
        connection.sendChat(`パレットエラー: ${paletteResult.error}`);
        return;
      }

      const llmClient = createLlmClient(config.llm);
      connection.sendChat(`建築計画生成中: ${description}`);

      const planResult = await generateBuildPlan(
        llmClient,
        paletteResult.value,
        description,
      );

      if (planResult.isErr()) {
        connection.sendChat(`エラー: ${planResult.error}`);
        return;
      }

      const plan = planResult.value;
      const origin = { x, y, z };

      currentSession = new BuildSession(connection, {
        blocksPerSecond: config.builder.blocks_per_second,
        maxReach: config.builder.max_reach,
        retryCount: config.builder.retry_count,
      });

      connection.sendChat(
        `建築開始（座標指定）: ${plan.name} at ${x},${y},${z}`,
      );
      const result = await currentSession.execute(plan, origin);
      lastHistory = result.history;
      connection.sendChat("建築完了！");
      currentSession = null;
    });

    registry.register("pause", () => {
      if (currentSession) {
        currentSession.pause();
        connection.sendChat("建築を一時停止しました");
      } else {
        connection.sendChat("現在建築中ではありません");
      }
    });

    registry.register("resume", () => {
      if (currentSession) {
        currentSession.resume();
        connection.sendChat("建築を再開しました");
      } else {
        connection.sendChat("一時停止中の建築がありません");
      }
    });

    registry.register("cancel", () => {
      if (currentSession) {
        currentSession.cancel();
        connection.sendChat("建築をキャンセルしました");
      } else {
        connection.sendChat("キャンセルする建築がありません");
      }
    });

    registry.register("status", () => {
      if (currentSession) {
        const p = currentSession.getProgress("current", 0, 1);
        const pct =
          p.totalBlocks > 0
            ? Math.round((p.placedBlocks / p.totalBlocks) * 100)
            : 0;
        connection.sendChat(
          `[${p.state}] ${pct}% (${p.placedBlocks}/${p.totalBlocks})`,
        );
      } else {
        connection.sendChat("待機中 — !build で建築を開始");
      }
    });

    registry.register("undo", async () => {
      if (!lastHistory) {
        connection.sendChat("Undoする建築がありません");
        return;
      }
      connection.sendChat(
        `Undo開始: ${lastHistory.planName} (${lastHistory.placedBlocks.length}ブロック)`,
      );
      const restored = await undoBuild(
        connection,
        lastHistory,
        config.builder.blocks_per_second,
      );
      connection.sendChat(`Undo完了: ${restored}ブロック復元`);
      lastHistory = null;
    });

    registry.register("palette", (cmd) => {
      if (cmd.args.length === 0) {
        connection.sendChat(`現在のパレット: ${currentPaletteName}`);
        const palettesDir = resolve(process.cwd(), "palettes");
        const names = listPalettes(palettesDir);
        connection.sendChat(`利用可能: ${names.join(", ")}`);
        return;
      }

      const newPalette = cmd.args[0];
      const palettesDir = resolve(process.cwd(), "palettes");
      const result = loadPalette(palettesDir, newPalette);
      if (result.isErr()) {
        connection.sendChat(`パレットが見つかりません: ${newPalette}`);
        return;
      }
      currentPaletteName = newPalette;
      connection.sendChat(`パレット変更: ${newPalette}`);
    });

    registry.register("export", () => {
      if (!lastHistory) {
        connection.sendChat("エクスポートする建築がありません");
        return;
      }
      connection.sendChat(
        `エクスポート機能はCLIからご利用ください: mc-architect export`,
      );
    });

    connection.onChat((username, message) => {
      registry.handle(username, message, connection);
    });

    // プロセスを維持
    process.on("SIGINT", () => {
      connection.disconnect();
      process.exit(0);
    });
  });

program.parse();
