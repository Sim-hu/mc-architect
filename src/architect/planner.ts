import { err, ok, type Result } from "neverthrow";
import pino from "pino";
import type { LlmClient } from "../llm/client.ts";
import { parseBuildPlan } from "../llm/parser.ts";
import { buildSystemPrompt, buildUserPrompt } from "../llm/prompts.ts";
import type { BlockPalette, BuildPlan } from "../types/index.ts";
import { validateAndFixBlocks } from "./palette.ts";

const logger = pino({ name: "planner" });

export interface PlannerOptions {
  maxSize?: { width: number; height: number; depth: number };
  onStream?: (chunk: string) => void;
}

export async function generateBuildPlan(
  client: LlmClient,
  palette: BlockPalette,
  description: string,
  options: PlannerOptions = {},
): Promise<Result<BuildPlan, string>> {
  const systemPrompt = buildSystemPrompt(palette);
  const userPrompt = buildUserPrompt(description, options.maxSize);

  logger.info({ description, palette: palette.name }, "建築計画を生成中");

  // LLM呼び出し
  const llmResult = options.onStream
    ? await client.chatStream(systemPrompt, userPrompt, options.onStream)
    : await client.chat(systemPrompt, userPrompt);

  if (llmResult.isErr()) {
    return err(llmResult.error);
  }

  // BuildPlanパース
  const planResult = parseBuildPlan(llmResult.value);
  if (planResult.isErr()) {
    return err(planResult.error);
  }

  const plan = planResult.value;

  // バージョン互換チェック・自動置換
  const allBlocks = plan.layers.flatMap((layer) => layer.blocks);
  const { fixed, removed } = validateAndFixBlocks(allBlocks);
  if (fixed > 0 || removed > 0) {
    logger.info({ fixed, removed }, "禁止ブロックの置換を実施しました");
  }

  logger.info(
    {
      name: plan.name,
      layers: plan.layers.length,
      totalBlocks: allBlocks.length,
    },
    "建築計画の生成完了",
  );

  return ok(plan);
}
