import type mineflayer from "mineflayer";
import pino from "pino";
import type {
  BuildHistory,
  BuildPlan,
  BuildProgress,
  BuildState,
  PlacedBlock,
  Vec3,
} from "../types/index.ts";
import type { BotConnection } from "./connection.ts";

const logger = pino({ name: "builder" });

export interface BuilderOptions {
  blocksPerSecond: number;
  maxReach: number;
  retryCount: number;
  onProgress?: (progress: BuildProgress) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class BuildSession {
  private _state: BuildState = "idle";
  private placed = 0;
  private failed = 0;
  private totalBlocks = 0;
  private history: PlacedBlock[] = [];
  private resolveWait: (() => void) | null = null;

  constructor(
    private connection: BotConnection,
    private options: BuilderOptions,
  ) {}

  get currentState(): BuildState {
    return this._state;
  }

  private get isCancelled(): boolean {
    return this._state === "cancelled";
  }

  private get isPaused(): boolean {
    return this._state === "paused";
  }

  getProgress(
    planName: string,
    currentLayer: number,
    totalLayers: number,
  ): BuildProgress {
    return {
      totalBlocks: this.totalBlocks,
      placedBlocks: this.placed,
      failedBlocks: this.failed,
      currentLayer,
      totalLayers,
      state: this._state,
      planName,
    };
  }

  getHistory(planName: string, origin: Vec3): BuildHistory {
    return {
      planName,
      origin,
      placedBlocks: [...this.history],
      timestamp: Date.now(),
    };
  }

  pause(): void {
    if (this._state === "building") {
      this._state = "paused";
      logger.info("建築を一時停止しました");
    }
  }

  resume(): void {
    if (this._state === "paused") {
      this._state = "building";
      logger.info("建築を再開しました");
      this.resolveWait?.();
    }
  }

  cancel(): void {
    if (this._state === "building" || this._state === "paused") {
      this._state = "cancelled";
      logger.info("建築をキャンセルしました");
      this.resolveWait?.();
    }
  }

  private async waitWhilePaused(): Promise<void> {
    while (this.isPaused) {
      await new Promise<void>((resolve) => {
        this.resolveWait = resolve;
        setTimeout(resolve, 5000);
      });
    }
  }

  async execute(
    plan: BuildPlan,
    origin: Vec3,
  ): Promise<{ placed: number; failed: number; history: BuildHistory }> {
    const { bot } = this.connection;
    const interval = 1000 / this.options.blocksPerSecond;

    this.totalBlocks = plan.layers.reduce(
      (sum, layer) => sum + layer.blocks.length,
      0,
    );
    this.placed = 0;
    this.failed = 0;
    this.history = [];
    this._state = "building";

    logger.info(
      {
        name: plan.name,
        layers: plan.layers.length,
        totalBlocks: this.totalBlocks,
        origin,
      },
      "建築開始",
    );

    const sortedLayers = [...plan.layers].sort((a, b) => a.y - b.y);

    for (const layer of sortedLayers) {
      if (this.isCancelled) break;

      const worldY = origin.y + layer.y;

      for (const block of layer.blocks) {
        if (this.isCancelled) break;

        if (this.isPaused) {
          await this.waitWhilePaused();
          if (this.isCancelled) break;
        }

        const worldX = origin.x + block.x;
        const worldZ = origin.z + block.z;

        let success = false;
        for (let attempt = 0; attempt < this.options.retryCount; attempt++) {
          try {
            const stateStr = block.state
              ? `[${Object.entries(block.state)
                  .map(([k, v]) => `${k}=${v}`)
                  .join(",")}]`
              : "";

            const prevBlock = getBlockAt(bot, worldX, worldY, worldZ);

            bot.chat(
              `/setblock ${worldX} ${worldY} ${worldZ} ${block.block}${stateStr} replace`,
            );

            this.history.push({
              x: worldX,
              y: worldY,
              z: worldZ,
              block: block.block,
              previousBlock: prevBlock,
            });

            success = true;
            break;
          } catch (error) {
            const message =
              error instanceof Error ? error.message : String(error);
            logger.warn(
              {
                x: worldX,
                y: worldY,
                z: worldZ,
                block: block.block,
                attempt,
                error: message,
              },
              "ブロック設置失敗、リトライ中",
            );
            await sleep(500);
          }
        }

        if (success) {
          this.placed++;
        } else {
          this.failed++;
        }

        this.options.onProgress?.(
          this.getProgress(
            plan.name,
            sortedLayers.indexOf(layer),
            sortedLayers.length,
          ),
        );

        await sleep(interval);
      }
    }

    const wasCancelled = this.isCancelled;
    this._state = "idle";

    logger.info(
      { placed: this.placed, failed: this.failed, total: this.totalBlocks },
      wasCancelled ? "建築キャンセル済み" : "建築完了",
    );

    return {
      placed: this.placed,
      failed: this.failed,
      history: this.getHistory(plan.name, origin),
    };
  }
}

function getBlockAt(
  bot: mineflayer.Bot,
  x: number,
  y: number,
  z: number,
): string {
  try {
    const pos = { x, y, z, floored: () => ({ x, y, z }) };
    const block = bot.blockAt(pos as never);
    return block?.name ? `minecraft:${block.name}` : "minecraft:air";
  } catch {
    return "minecraft:air";
  }
}

export async function undoBuild(
  connection: BotConnection,
  history: BuildHistory,
  blocksPerSecond: number,
): Promise<number> {
  const interval = 1000 / blocksPerSecond;
  let restored = 0;

  logger.info(
    { planName: history.planName, blocks: history.placedBlocks.length },
    "Undo開始",
  );

  const reversed = [...history.placedBlocks].reverse();
  for (const record of reversed) {
    connection.bot.chat(
      `/setblock ${record.x} ${record.y} ${record.z} ${record.previousBlock} replace`,
    );
    restored++;
    await sleep(interval);
  }

  logger.info({ restored }, "Undo完了");
  return restored;
}
