import { readFileSync } from "node:fs";
import { err, ok, type Result } from "neverthrow";
import pino from "pino";
import { z } from "zod/v4";
import { blocksToPlan } from "../architect/blueprint.ts";
import type { BuildPlan } from "../types/index.ts";

const logger = pino({ name: "schematic-importer" });

const schematicBlockSchema = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number(),
  block: z.string(),
  state: z.record(z.string(), z.string()).optional(),
});

const schematicDataSchema = z.object({
  name: z.string(),
  width: z.number(),
  height: z.number(),
  depth: z.number(),
  blocks: z.array(schematicBlockSchema),
  palette: z.record(z.string(), z.string()),
});

export function importFromJson(filePath: string): Result<BuildPlan, string> {
  let raw: string;
  try {
    raw = readFileSync(filePath, "utf-8");
  } catch {
    return err(`ファイル読み込みエラー: ${filePath}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return err(`JSONパースエラー: ${filePath}`);
  }

  const result = schematicDataSchema.safeParse(parsed);
  if (!result.success) {
    return err(
      `スキーマバリデーションエラー: ${z.prettifyError(result.error)}`,
    );
  }

  const schematic = result.data;
  const plan = blocksToPlan(
    schematic.blocks,
    schematic.name,
    `Imported from ${filePath}`,
    "imported",
  );

  logger.info(
    { filePath, blocks: schematic.blocks.length, name: schematic.name },
    "JSONスキーマ読み込み完了",
  );

  return ok(plan);
}

export function importFromLitematicJson(
  filePath: string,
): Result<BuildPlan, string> {
  let raw: string;
  try {
    raw = readFileSync(filePath, "utf-8");
  } catch {
    return err(`ファイル読み込みエラー: ${filePath}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return err(`JSONパースエラー: ${filePath}`);
  }

  // Litematic JSON構造をパース
  const litematicSchema = z.object({
    Metadata: z.object({
      Name: z.string(),
      Description: z.string().optional(),
    }),
    Regions: z.record(
      z.string(),
      z.object({
        Blocks: z.array(
          z.object({
            pos: z.object({ x: z.number(), y: z.number(), z: z.number() }),
            block: z.string(),
            state: z.record(z.string(), z.string()).optional(),
          }),
        ),
      }),
    ),
  });

  const litResult = litematicSchema.safeParse(parsed);
  if (!litResult.success) {
    return err(
      `Litematicバリデーションエラー: ${z.prettifyError(litResult.error)}`,
    );
  }

  const litematic = litResult.data;
  const allBlocks = Object.values(litematic.Regions).flatMap((region) =>
    region.Blocks.map((b) => ({
      x: b.pos.x,
      y: b.pos.y,
      z: b.pos.z,
      block: b.block,
      state: b.state,
    })),
  );

  const plan = blocksToPlan(
    allBlocks,
    litematic.Metadata.Name,
    litematic.Metadata.Description ?? `Imported from ${filePath}`,
    "imported",
  );

  logger.info(
    { filePath, blocks: allBlocks.length, name: litematic.Metadata.Name },
    "Litematic JSON読み込み完了",
  );

  return ok(plan);
}
