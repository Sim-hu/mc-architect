import { existsSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { BuildPlan } from "../types/index.ts";
import {
  exportToJson,
  exportToLitematicJson,
  planToSchematic,
} from "./exporter.ts";

const tmpDir = resolve(import.meta.dirname, "../../");

const testPlan: BuildPlan = {
  name: "テスト建築",
  description: "エクスポートテスト用",
  origin: { x: 0, y: 0, z: 0 },
  palette: { name: "test", blocks: {}, excluded: [] },
  layers: [
    {
      y: 0,
      blocks: [
        { x: 0, z: 0, block: "minecraft:stone" },
        { x: 1, z: 0, block: "minecraft:oak_planks" },
        { x: 0, z: 1, block: "minecraft:stone" },
      ],
    },
    {
      y: 1,
      blocks: [{ x: 0, z: 0, block: "minecraft:stone" }],
    },
  ],
};

describe("planToSchematic", () => {
  it("BuildPlanをSchematicDataに変換する", () => {
    const schematic = planToSchematic(testPlan);
    expect(schematic.name).toBe("テスト建築");
    expect(schematic.width).toBe(2);
    expect(schematic.height).toBe(2);
    expect(schematic.depth).toBe(2);
    expect(schematic.blocks).toHaveLength(4);
    expect(Object.keys(schematic.palette).length).toBeGreaterThan(0);
  });
});

describe("exportToJson", () => {
  const outPath = resolve(tmpDir, "test-export.json");

  afterEach(() => {
    if (existsSync(outPath)) unlinkSync(outPath);
  });

  it("JSONファイルにエクスポートする", () => {
    const result = exportToJson(testPlan, outPath);
    expect(result.isOk()).toBe(true);
    expect(existsSync(outPath)).toBe(true);
  });
});

describe("exportToLitematicJson", () => {
  const outPath = resolve(tmpDir, "test-export.litematic.json");

  afterEach(() => {
    if (existsSync(outPath)) unlinkSync(outPath);
  });

  it("Litematic JSONファイルにエクスポートする", () => {
    const result = exportToLitematicJson(testPlan, outPath);
    expect(result.isOk()).toBe(true);
    expect(existsSync(outPath)).toBe(true);
  });
});
