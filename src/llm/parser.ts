import { jsonrepair } from "jsonrepair";
import { err, ok, type Result } from "neverthrow";
import pino from "pino";
import { z } from "zod/v4";
import type { BuildPlan } from "../types/index.ts";

const logger = pino({ name: "llm-parser" });

const blockPlacementSchema = z.object({
  x: z.number(),
  z: z.number(),
  block: z.string(),
  state: z.record(z.string(), z.string()).optional(),
});

const buildLayerSchema = z.object({
  y: z.number(),
  blocks: z.array(blockPlacementSchema),
});

const blockPaletteSchema = z.object({
  name: z.string(),
  blocks: z.record(z.string(), z.string()),
  excluded: z.array(z.string()),
});

const buildPlanSchema = z.object({
  name: z.string(),
  description: z.string(),
  origin: z.object({
    x: z.number(),
    y: z.number(),
    z: z.number(),
  }),
  palette: blockPaletteSchema,
  layers: z.array(buildLayerSchema),
});

export function extractJson(text: string): Result<string, string> {
  // ```json ... ``` ブロックを探す
  const fencedMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)```/);
  if (fencedMatch?.[1]) {
    return ok(fencedMatch[1].trim());
  }

  // プレーンなJSONオブジェクトを探す
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch?.[0]) {
    return ok(jsonMatch[0].trim());
  }

  return err("JSONが見つかりません");
}

export function repairJson(raw: string): Result<string, string> {
  try {
    const repaired = jsonrepair(raw);
    return ok(repaired);
  } catch {
    return err("JSON修復に失敗しました");
  }
}

export function parseBuildPlan(text: string): Result<BuildPlan, string> {
  // Step 1: JSONブロック抽出
  const extracted = extractJson(text);
  if (extracted.isErr()) {
    return err(extracted.error);
  }

  // Step 2: JSON修復
  const repaired = repairJson(extracted.value);
  if (repaired.isErr()) {
    return err(repaired.error);
  }

  // Step 3: JSONパース
  let parsed: unknown;
  try {
    parsed = JSON.parse(repaired.value);
  } catch {
    logger.warn("JSON.parseに失敗。修復を試みます");
    try {
      parsed = JSON.parse(jsonrepair(repaired.value));
    } catch {
      return err("JSONパースに失敗しました");
    }
  }

  // Step 4: zodバリデーション
  const result = buildPlanSchema.safeParse(parsed);
  if (!result.success) {
    const issues = z.prettifyError(result.error);
    return err(`BuildPlanバリデーションエラー:\n${issues}`);
  }

  logger.debug(
    {
      name: result.data.name,
      layers: result.data.layers.length,
      totalBlocks: result.data.layers.reduce(
        (sum, l) => sum + l.blocks.length,
        0,
      ),
    },
    "BuildPlanパース成功",
  );

  return ok(result.data);
}
