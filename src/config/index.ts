import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { err, ok, type Result } from "neverthrow";
import { parse as parseYaml } from "yaml";
import { z } from "zod/v4";
import type { AppConfig } from "../types/index.ts";

const botSchema = z.object({
  host: z.string(),
  port: z.number().int().min(1).max(65535),
  username: z.string(),
  version: z.string(),
});

const llmSchema = z.object({
  endpoint: z.url(),
  model: z.string(),
  temperature: z.number().min(0).max(2),
  max_tokens: z.number().int().positive(),
});

const builderSchema = z.object({
  blocks_per_second: z.number().int().positive(),
  max_reach: z.number().positive(),
  retry_count: z.number().int().nonnegative(),
  chunk_size: z.number().int().positive(),
});

const paletteSchema = z.object({
  target_version: z.string(),
  default: z.string(),
});

const appConfigSchema = z.object({
  bot: botSchema,
  llm: llmSchema,
  builder: builderSchema,
  palette: paletteSchema,
});

export function loadConfig(configPath?: string): Result<AppConfig, string> {
  const filePath =
    configPath ?? resolve(process.cwd(), "config", "default.yml");

  let raw: string;
  try {
    raw = readFileSync(filePath, "utf-8");
  } catch {
    return err(`設定ファイルが読み込めません: ${filePath}`);
  }

  let parsed: unknown;
  try {
    parsed = parseYaml(raw);
  } catch {
    return err(`YAMLパースに失敗しました: ${filePath}`);
  }

  const result = appConfigSchema.safeParse(parsed);
  if (!result.success) {
    const issues = z.prettifyError(result.error);
    return err(`設定バリデーションエラー:\n${issues}`);
  }

  return ok(result.data);
}
