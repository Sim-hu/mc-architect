import { writeFileSync } from "node:fs";
import { err, ok, type Result } from "neverthrow";
import pino from "pino";
import { planToBlocks } from "../architect/blueprint.ts";
import type { BuildPlan, SchematicData } from "../types/index.ts";

const logger = pino({ name: "schematic-exporter" });

export function planToSchematic(plan: BuildPlan): SchematicData {
  const blocks = planToBlocks(plan);

  // パレットマッピング生成
  const blockSet = new Set<string>();
  for (const b of blocks) {
    const stateStr = b.state
      ? `[${Object.entries(b.state)
          .map(([k, v]) => `${k}=${v}`)
          .join(",")}]`
      : "";
    blockSet.add(`${b.block}${stateStr}`);
  }

  const palette: Record<number, string> = {};
  const paletteReverse = new Map<string, number>();
  let idx = 0;
  for (const entry of blockSet) {
    palette[idx] = entry;
    paletteReverse.set(entry, idx);
    idx++;
  }

  // 範囲計算
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const b of blocks) {
    minX = Math.min(minX, b.x);
    maxX = Math.max(maxX, b.x);
    minY = Math.min(minY, b.y);
    maxY = Math.max(maxY, b.y);
    minZ = Math.min(minZ, b.z);
    maxZ = Math.max(maxZ, b.z);
  }

  return {
    name: plan.name,
    width: Number.isFinite(minX) ? maxX - minX + 1 : 0,
    height: Number.isFinite(minY) ? maxY - minY + 1 : 0,
    depth: Number.isFinite(minZ) ? maxZ - minZ + 1 : 0,
    blocks,
    palette,
  };
}

export function exportToJson(
  plan: BuildPlan,
  filePath: string,
): Result<string, string> {
  try {
    const schematic = planToSchematic(plan);
    const json = JSON.stringify(schematic, null, 2);
    writeFileSync(filePath, json, "utf-8");
    logger.info(
      { filePath, blocks: schematic.blocks.length },
      "JSONスキーマ出力完了",
    );
    return ok(filePath);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return err(`エクスポートエラー: ${msg}`);
  }
}

export function exportToLitematicJson(
  plan: BuildPlan,
  filePath: string,
): Result<string, string> {
  try {
    const schematic = planToSchematic(plan);

    // Litematic互換のJSON構造
    const litematic = {
      Metadata: {
        Name: plan.name,
        Description: plan.description,
        Author: "MC-Architect",
        RegionCount: 1,
        TotalBlocks: schematic.blocks.length,
        TotalVolume: schematic.width * schematic.height * schematic.depth,
        EnclosingSize: {
          x: schematic.width,
          y: schematic.height,
          z: schematic.depth,
        },
        TimeCreated: Date.now(),
        TimeModified: Date.now(),
      },
      Regions: {
        Main: {
          Position: { x: 0, y: 0, z: 0 },
          Size: {
            x: schematic.width,
            y: schematic.height,
            z: schematic.depth,
          },
          BlockStatePalette: Object.values(schematic.palette),
          Blocks: schematic.blocks.map((b) => ({
            pos: { x: b.x, y: b.y, z: b.z },
            block: b.block,
            state: b.state ?? {},
          })),
        },
      },
      Version: 6,
      MinecraftDataVersion: 3337, // 1.19.4
    };

    writeFileSync(filePath, JSON.stringify(litematic, null, 2), "utf-8");
    logger.info(
      { filePath, blocks: schematic.blocks.length },
      "Litematic JSON出力完了",
    );
    return ok(filePath);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return err(`Litematicエクスポートエラー: ${msg}`);
  }
}
