import { existsSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { importFromJson, importFromLitematicJson } from "./importer.ts";

const tmpDir = resolve(import.meta.dirname, "../../");

describe("importFromJson", () => {
  const filePath = resolve(tmpDir, "test-import.json");

  beforeEach(() => {
    const schematic = {
      name: "テスト",
      width: 2,
      height: 1,
      depth: 2,
      blocks: [
        { x: 0, y: 0, z: 0, block: "minecraft:stone" },
        { x: 1, y: 0, z: 1, block: "minecraft:oak_planks" },
      ],
      palette: { "0": "minecraft:stone", "1": "minecraft:oak_planks" },
    };
    writeFileSync(filePath, JSON.stringify(schematic), "utf-8");
  });

  afterEach(() => {
    if (existsSync(filePath)) unlinkSync(filePath);
  });

  it("JSONスキーマを読み込んでBuildPlanに変換する", () => {
    const result = importFromJson(filePath);
    expect(result.isOk()).toBe(true);
    const plan = result._unsafeUnwrap();
    expect(plan.name).toBe("テスト");
    expect(plan.layers).toHaveLength(1);
    expect(plan.layers[0].blocks).toHaveLength(2);
  });

  it("存在しないファイルでエラーを返す", () => {
    const result = importFromJson("/nonexistent/file.json");
    expect(result.isErr()).toBe(true);
  });
});

describe("importFromLitematicJson", () => {
  const filePath = resolve(tmpDir, "test-import.litematic.json");

  beforeEach(() => {
    const litematic = {
      Metadata: {
        Name: "テスト鳥居",
        Description: "テスト用",
      },
      Regions: {
        Main: {
          Blocks: [
            { pos: { x: 0, y: 0, z: 0 }, block: "minecraft:red_concrete" },
            {
              pos: { x: 0, y: 1, z: 0 },
              block: "minecraft:red_concrete",
              state: { axis: "y" },
            },
          ],
        },
      },
    };
    writeFileSync(filePath, JSON.stringify(litematic), "utf-8");
  });

  afterEach(() => {
    if (existsSync(filePath)) unlinkSync(filePath);
  });

  it("Litematic JSONを読み込んでBuildPlanに変換する", () => {
    const result = importFromLitematicJson(filePath);
    expect(result.isOk()).toBe(true);
    const plan = result._unsafeUnwrap();
    expect(plan.name).toBe("テスト鳥居");
    expect(plan.layers).toHaveLength(2);
  });
});
