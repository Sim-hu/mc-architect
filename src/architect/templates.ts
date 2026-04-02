import { readdirSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { err, ok, type Result } from "neverthrow";
import { parse as parseYaml } from "yaml";
import { z } from "zod/v4";
import type { BuildTemplate } from "../types/index.ts";

const templateSchema = z.object({
  name: z.string(),
  description: z.string(),
  category: z.string(),
  palette: z.string(),
  maxSize: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    depth: z.number().int().positive(),
  }),
  prompt: z.string(),
});

export function loadTemplate(
  templatesDir: string,
  name: string,
): Result<BuildTemplate, string> {
  const filePath = resolve(templatesDir, `${name}.yml`);

  let raw: string;
  try {
    raw = readFileSync(filePath, "utf-8");
  } catch {
    return err(`テンプレートが見つかりません: ${filePath}`);
  }

  let parsed: unknown;
  try {
    parsed = parseYaml(raw);
  } catch {
    return err(`テンプレートYAMLパースエラー: ${filePath}`);
  }

  const result = templateSchema.safeParse(parsed);
  if (!result.success) {
    return err(
      `テンプレートバリデーションエラー: ${z.prettifyError(result.error)}`,
    );
  }

  return ok(result.data);
}

export function listTemplates(
  templatesDir: string,
): Result<BuildTemplate[], string> {
  let files: string[];
  try {
    files = readdirSync(templatesDir).filter((f) => f.endsWith(".yml"));
  } catch {
    return ok([]);
  }

  const templates: BuildTemplate[] = [];
  for (const file of files) {
    const name = basename(file, ".yml");
    const result = loadTemplate(templatesDir, name);
    if (result.isOk()) {
      templates.push(result.value);
    }
  }

  return ok(templates);
}

export function getTemplatesByCategory(
  templates: BuildTemplate[],
): Map<string, BuildTemplate[]> {
  const map = new Map<string, BuildTemplate[]>();
  for (const t of templates) {
    const list = map.get(t.category) ?? [];
    list.push(t);
    map.set(t.category, list);
  }
  return map;
}
