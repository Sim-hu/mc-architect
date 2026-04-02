import pino from "pino";
import type { BotConnection } from "./connection.ts";

const logger = pino({ name: "commands" });

export interface ChatCommand {
  command: string;
  args: string[];
  username: string;
}

export function parseCommand(message: string): ChatCommand | null {
  if (!message.startsWith("!")) return null;

  const parts = message.slice(1).split(/\s+/);
  const command = parts[0]?.toLowerCase();
  if (!command) return null;

  return {
    command,
    args: parts.slice(1),
    username: "",
  };
}

export type CommandHandler = (
  cmd: ChatCommand,
  connection: BotConnection,
) => Promise<void> | void;

export interface CommandRegistry {
  register: (command: string, handler: CommandHandler) => void;
  handle: (
    username: string,
    message: string,
    connection: BotConnection,
  ) => Promise<void>;
}

export function createCommandRegistry(): CommandRegistry {
  const handlers = new Map<string, CommandHandler>();

  return {
    register(command, handler) {
      handlers.set(command, handler);
    },

    async handle(username, message, connection) {
      const parsed = parseCommand(message);
      if (!parsed) return;

      parsed.username = username;
      const handler = handlers.get(parsed.command);
      if (!handler) {
        connection.sendChat(`不明なコマンド: !${parsed.command}`);
        return;
      }

      logger.info(
        { command: parsed.command, args: parsed.args, username },
        "コマンド実行",
      );

      try {
        await handler(parsed, connection);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        logger.error({ command: parsed.command, error: msg }, "コマンドエラー");
        connection.sendChat(`エラー: ${msg}`);
      }
    },
  };
}
