import mineflayer from "mineflayer";
import { err, ok, type Result } from "neverthrow";
import pino from "pino";
import type { BotConfig } from "../types/index.ts";

const logger = pino({ name: "bot-connection" });

export type ChatHandler = (username: string, message: string) => void;

export interface BotConnection {
  bot: mineflayer.Bot;
  disconnect: () => void;
  onChat: (handler: ChatHandler) => void;
  sendChat: (message: string) => void;
}

export async function connectBot(
  config: BotConfig,
): Promise<Result<BotConnection, string>> {
  return new Promise((resolve) => {
    const bot = mineflayer.createBot({
      host: config.host,
      port: config.port,
      username: config.username,
      version: config.version,
      hideErrors: false,
    });

    const timeout = setTimeout(() => {
      bot.end();
      resolve(err("接続タイムアウト（30秒）"));
    }, 30_000);

    bot.once("spawn", () => {
      clearTimeout(timeout);
      logger.info(
        { host: config.host, port: config.port, username: config.username },
        "サーバーに接続しました",
      );

      const connection: BotConnection = {
        bot,
        disconnect: () => {
          bot.end();
          logger.info("切断しました");
        },
        onChat: (handler: ChatHandler) => {
          bot.on("chat", (username, message) => {
            if (username === bot.username) return;
            handler(username, message);
          });
        },
        sendChat: (message: string) => {
          bot.chat(message);
        },
      };

      resolve(ok(connection));
    });

    bot.once("error", (error: Error) => {
      clearTimeout(timeout);
      logger.error({ error: error.message }, "接続エラー");
      resolve(err(`接続エラー: ${error.message}`));
    });

    bot.once("kicked", (reason: string) => {
      logger.warn({ reason }, "サーバーからキックされました");
    });

    bot.once("end", () => {
      logger.info("接続が終了しました");
    });
  });
}
