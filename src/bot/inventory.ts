import type mineflayer from "mineflayer";
import pino from "pino";

const logger = pino({ name: "inventory" });

export interface InventoryManager {
  ensureCreativeBlock: (blockName: string) => Promise<boolean>;
}

export function createInventoryManager(bot: mineflayer.Bot): InventoryManager {
  return {
    async ensureCreativeBlock(blockName) {
      try {
        // クリエイティブモードでは/giveコマンドで取得
        bot.chat(`/give ${bot.username} ${blockName} 64`);
        logger.debug({ block: blockName }, "ブロック取得");
        return true;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn({ block: blockName, error: message }, "ブロック取得失敗");
        return false;
      }
    },
  };
}
