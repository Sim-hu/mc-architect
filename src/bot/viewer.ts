import type mineflayer from "mineflayer";
import pino from "pino";

const logger = pino({ name: "viewer" });

export interface ViewerOptions {
  port: number;
  firstPerson: boolean;
}

const DEFAULT_OPTIONS: ViewerOptions = {
  port: 3000,
  firstPerson: false,
};

export function startViewer(
  bot: mineflayer.Bot,
  options: Partial<ViewerOptions> = {},
): { close: () => void } {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  try {
    // prismarine-viewer は動的にrequire（ビルド時に無くてもOK）
    const { mineflayer: viewer } = require("prismarine-viewer");
    viewer(bot, {
      port: opts.port,
      firstPerson: opts.firstPerson,
    });

    logger.info(
      { port: opts.port },
      `Webプレビュー開始: http://localhost:${opts.port}`,
    );

    return {
      close: () => {
        logger.info("Webプレビュー停止");
      },
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    logger.warn(
      { error: msg },
      "prismarine-viewerの読み込みに失敗。Webプレビュー無効",
    );

    return { close: () => {} };
  }
}
