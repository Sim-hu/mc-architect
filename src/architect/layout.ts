import { readFileSync, writeFileSync } from "node:fs";
import { err, ok, type Result } from "neverthrow";
import pino from "pino";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { z } from "zod/v4";
import type {
  BuildLayout,
  BuildPlan,
  LayoutEntry,
  Vec3,
} from "../types/index.ts";
import { offsetPlan, rotatePlan } from "./blueprint.ts";

const logger = pino({ name: "layout" });

const layoutEntrySchema = z.object({
  templateName: z.string(),
  offset: z.object({ x: z.number(), y: z.number(), z: z.number() }),
  rotation: z.union([
    z.literal(0),
    z.literal(90),
    z.literal(180),
    z.literal(270),
  ]),
});

const layoutSchema = z.object({
  name: z.string(),
  description: z.string(),
  entries: z.array(layoutEntrySchema),
});

export function loadLayout(filePath: string): Result<BuildLayout, string> {
  let raw: string;
  try {
    raw = readFileSync(filePath, "utf-8");
  } catch {
    return err(`レイアウトファイルが見つかりません: ${filePath}`);
  }

  let parsed: unknown;
  try {
    parsed = parseYaml(raw);
  } catch {
    return err(`レイアウトYAMLパースエラー: ${filePath}`);
  }

  const result = layoutSchema.safeParse(parsed);
  if (!result.success) {
    return err(
      `レイアウトバリデーションエラー: ${z.prettifyError(result.error)}`,
    );
  }

  return ok(result.data);
}

export function saveLayout(
  layout: BuildLayout,
  filePath: string,
): Result<string, string> {
  try {
    writeFileSync(filePath, stringifyYaml(layout), "utf-8");
    logger.info(
      { filePath, entries: layout.entries.length },
      "レイアウト保存完了",
    );
    return ok(filePath);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return err(`レイアウト保存エラー: ${msg}`);
  }
}

export function applyLayoutEntry(
  plan: BuildPlan,
  entry: LayoutEntry,
  worldOrigin: Vec3,
): BuildPlan {
  const rotated = rotatePlan(plan, entry.rotation);
  const offset: Vec3 = {
    x: worldOrigin.x + entry.offset.x,
    y: worldOrigin.y + entry.offset.y,
    z: worldOrigin.z + entry.offset.z,
  };
  return offsetPlan(rotated, offset);
}

export function calculateLayoutBounds(entries: LayoutEntry[]): {
  min: Vec3;
  max: Vec3;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const entry of entries) {
    minX = Math.min(minX, entry.offset.x);
    maxX = Math.max(maxX, entry.offset.x);
    minY = Math.min(minY, entry.offset.y);
    maxY = Math.max(maxY, entry.offset.y);
    minZ = Math.min(minZ, entry.offset.z);
    maxZ = Math.max(maxZ, entry.offset.z);
  }

  return {
    min: { x: minX, y: minY, z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
  };
}
