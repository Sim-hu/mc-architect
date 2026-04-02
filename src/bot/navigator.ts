import type mineflayer from "mineflayer";
import { goals, Movements, pathfinder } from "mineflayer-pathfinder";
import pino from "pino";

const logger = pino({ name: "navigator" });

export interface Navigator {
  moveTo: (x: number, y: number, z: number) => Promise<boolean>;
  isWithinReach: (x: number, y: number, z: number, reach: number) => boolean;
}

export function createNavigator(bot: mineflayer.Bot): Navigator {
  bot.loadPlugin(pathfinder);

  require("minecraft-data")(bot.version);
  const movements = new Movements(bot);
  movements.canDig = false;
  movements.allow1by1towers = false;
  movements.allowFreeMotion = true;
  movements.scafoldingBlocks = [];
  bot.pathfinder.setMovements(movements);

  return {
    async moveTo(x, y, z) {
      try {
        const goal = new goals.GoalNear(x, y, z, 3);
        await bot.pathfinder.goto(goal);
        logger.debug({ x, y, z }, "移動完了");
        return true;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn({ x, y, z, error: message }, "移動失敗");
        return false;
      }
    },

    isWithinReach(x, y, z, reach) {
      const pos = bot.entity.position;
      const dx = pos.x - x;
      const dy = pos.y - y;
      const dz = pos.z - z;
      return Math.sqrt(dx * dx + dy * dy + dz * dz) <= reach;
    },
  };
}
