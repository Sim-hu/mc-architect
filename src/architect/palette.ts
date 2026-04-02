import { readdirSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { err, ok, type Result } from "neverthrow";
import pino from "pino";
import { parse as parseYaml } from "yaml";
import { z } from "zod/v4";
import type { BlockPalette } from "../types/index.ts";

const logger = pino({ name: "palette" });

const paletteFileSchema = z.object({
  name: z.string(),
  blocks: z.record(z.string(), z.string()),
  excluded: z.array(z.string()).optional().default([]),
});

const BLOCKS_AFTER_1_19_4: ReadonlySet<string> = new Set([
  "minecraft:cherry_log",
  "minecraft:cherry_planks",
  "minecraft:cherry_leaves",
  "minecraft:cherry_sapling",
  "minecraft:cherry_sign",
  "minecraft:cherry_hanging_sign",
  "minecraft:cherry_door",
  "minecraft:cherry_trapdoor",
  "minecraft:cherry_fence",
  "minecraft:cherry_fence_gate",
  "minecraft:cherry_stairs",
  "minecraft:cherry_slab",
  "minecraft:cherry_button",
  "minecraft:cherry_pressure_plate",
  "minecraft:bamboo_mosaic",
  "minecraft:bamboo_mosaic_stairs",
  "minecraft:bamboo_mosaic_slab",
  "minecraft:bamboo_block",
  "minecraft:stripped_bamboo_block",
  "minecraft:bamboo_planks",
  "minecraft:bamboo_stairs",
  "minecraft:bamboo_slab",
  "minecraft:bamboo_fence",
  "minecraft:bamboo_fence_gate",
  "minecraft:bamboo_door",
  "minecraft:bamboo_trapdoor",
  "minecraft:bamboo_sign",
  "minecraft:bamboo_hanging_sign",
  "minecraft:bamboo_button",
  "minecraft:bamboo_pressure_plate",
  "minecraft:bamboo_raft",
  "minecraft:suspicious_sand",
  "minecraft:suspicious_gravel",
  "minecraft:decorated_pot",
  "minecraft:sniffer_egg",
  "minecraft:torchflower",
  "minecraft:pitcher_plant",
  "minecraft:calibrated_sculk_sensor",
]);

const BLOCK_REPLACEMENTS: ReadonlyMap<string, string> = new Map([
  ["minecraft:cherry_log", "minecraft:dark_oak_log"],
  ["minecraft:cherry_planks", "minecraft:dark_oak_planks"],
  ["minecraft:cherry_stairs", "minecraft:dark_oak_stairs"],
  ["minecraft:cherry_slab", "minecraft:dark_oak_slab"],
  ["minecraft:cherry_door", "minecraft:dark_oak_door"],
  ["minecraft:cherry_trapdoor", "minecraft:dark_oak_trapdoor"],
  ["minecraft:cherry_fence", "minecraft:dark_oak_fence"],
  ["minecraft:cherry_fence_gate", "minecraft:dark_oak_fence_gate"],
  ["minecraft:cherry_sign", "minecraft:dark_oak_sign"],
  ["minecraft:cherry_hanging_sign", "minecraft:dark_oak_sign"],
  ["minecraft:cherry_button", "minecraft:dark_oak_button"],
  ["minecraft:cherry_pressure_plate", "minecraft:dark_oak_pressure_plate"],
  ["minecraft:bamboo_planks", "minecraft:oak_planks"],
  ["minecraft:bamboo_mosaic", "minecraft:oak_planks"],
  ["minecraft:bamboo_block", "minecraft:oak_log"],
  ["minecraft:stripped_bamboo_block", "minecraft:stripped_oak_log"],
  ["minecraft:bamboo_stairs", "minecraft:oak_stairs"],
  ["minecraft:bamboo_slab", "minecraft:oak_slab"],
  ["minecraft:bamboo_fence", "minecraft:oak_fence"],
  ["minecraft:bamboo_fence_gate", "minecraft:oak_fence_gate"],
  ["minecraft:bamboo_door", "minecraft:oak_door"],
  ["minecraft:bamboo_trapdoor", "minecraft:oak_trapdoor"],
  ["minecraft:bamboo_sign", "minecraft:oak_sign"],
  ["minecraft:bamboo_hanging_sign", "minecraft:oak_sign"],
  ["minecraft:bamboo_button", "minecraft:oak_button"],
  ["minecraft:bamboo_pressure_plate", "minecraft:oak_pressure_plate"],
  ["minecraft:bamboo_mosaic_stairs", "minecraft:oak_stairs"],
  ["minecraft:bamboo_mosaic_slab", "minecraft:oak_slab"],
]);

export function loadPalette(
  palettesDir: string,
  name: string,
): Result<BlockPalette, string> {
  const filePath = resolve(palettesDir, `${name}.yml`);

  let raw: string;
  try {
    raw = readFileSync(filePath, "utf-8");
  } catch {
    return err(`パレットファイルが見つかりません: ${filePath}`);
  }

  let parsed: unknown;
  try {
    parsed = parseYaml(raw);
  } catch {
    return err(`パレットYAMLパースエラー: ${filePath}`);
  }

  const result = paletteFileSchema.safeParse(parsed);
  if (!result.success) {
    return err(
      `パレットバリデーションエラー: ${z.prettifyError(result.error)}`,
    );
  }

  return ok({
    name: result.data.name,
    blocks: result.data.blocks,
    excluded: result.data.excluded,
  });
}

export function listPalettes(palettesDir: string): string[] {
  try {
    return readdirSync(palettesDir)
      .filter((f) => f.endsWith(".yml"))
      .map((f) => basename(f, ".yml"));
  } catch {
    return [];
  }
}

export function isBlockExcluded(blockId: string): boolean {
  return BLOCKS_AFTER_1_19_4.has(blockId);
}

export function replaceExcludedBlock(blockId: string): string | undefined {
  return BLOCK_REPLACEMENTS.get(blockId);
}

export function validateAndFixBlocks(blocks: Array<{ block: string }>): {
  fixed: number;
  removed: number;
} {
  let fixed = 0;
  let removed = 0;

  for (const placement of blocks) {
    if (isBlockExcluded(placement.block)) {
      const replacement = replaceExcludedBlock(placement.block);
      if (replacement) {
        logger.warn(
          { from: placement.block, to: replacement },
          "禁止ブロックを置換",
        );
        placement.block = replacement;
        fixed++;
      } else {
        logger.warn(
          { block: placement.block },
          "禁止ブロックの代替が見つかりません（minecraft:stoneに置換）",
        );
        placement.block = "minecraft:stone";
        removed++;
      }
    }
  }

  return { fixed, removed };
}
