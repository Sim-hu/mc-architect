import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  getTemplatesByCategory,
  listTemplates,
  loadTemplate,
} from "./templates.ts";

const templatesDir = resolve(import.meta.dirname, "../../templates");

describe("loadTemplate", () => {
  it("テンプレートを読み込む", () => {
    const result = loadTemplate(templatesDir, "medieval-house");
    expect(result.isOk()).toBe(true);
    const template = result._unsafeUnwrap();
    expect(template.name).toBe("medieval-house");
    expect(template.category).toBe("medieval");
    expect(template.palette).toBe("medieval");
    expect(template.maxSize.width).toBeGreaterThan(0);
    expect(template.prompt).toBeTruthy();
  });

  it("存在しないテンプレートでエラーを返す", () => {
    const result = loadTemplate(templatesDir, "nonexistent");
    expect(result.isErr()).toBe(true);
  });
});

describe("listTemplates", () => {
  it("テンプレート一覧を取得する", () => {
    const result = listTemplates(templatesDir);
    expect(result.isOk()).toBe(true);
    const templates = result._unsafeUnwrap();
    expect(templates.length).toBeGreaterThanOrEqual(4);

    const names = templates.map((t) => t.name);
    expect(names).toContain("medieval-house");
    expect(names).toContain("medieval-watchtower");
    expect(names).toContain("japanese-castle-gate");
    expect(names).toContain("japanese-shrine-torii");
  });
});

describe("getTemplatesByCategory", () => {
  it("カテゴリごとにグループ化する", () => {
    const result = listTemplates(templatesDir);
    expect(result.isOk()).toBe(true);
    const byCategory = getTemplatesByCategory(result._unsafeUnwrap());
    expect(byCategory.has("medieval")).toBe(true);
    expect(byCategory.has("japanese")).toBe(true);
    expect(byCategory.get("medieval")?.length).toBeGreaterThanOrEqual(2);
  });
});
