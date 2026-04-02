import { describe, expect, it } from "vitest";
import type { BuildPlan, SchematicBlock } from "../types/index.ts";
import {
  blocksToPlan,
  offsetPlan,
  planToBlocks,
  rotatePlan,
} from "./blueprint.ts";

const samplePlan: BuildPlan = {
  name: "テスト",
  description: "テスト建築",
  origin: { x: 0, y: 0, z: 0 },
  palette: { name: "test", blocks: {}, excluded: [] },
  layers: [
    {
      y: 0,
      blocks: [
        { x: 0, z: 0, block: "minecraft:stone" },
        { x: 1, z: 0, block: "minecraft:oak_planks" },
      ],
    },
    {
      y: 1,
      blocks: [
        {
          x: 0,
          z: 0,
          block: "minecraft:oak_door",
          state: { facing: "north", half: "lower" },
        },
      ],
    },
  ],
};

describe("planToBlocks", () => {
  it("BuildPlanからSchematicBlock配列に変換する", () => {
    const blocks = planToBlocks(samplePlan);
    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toEqual({
      x: 0,
      y: 0,
      z: 0,
      block: "minecraft:stone",
      state: undefined,
    });
  });
});

describe("blocksToPlan", () => {
  it("SchematicBlock配列からBuildPlanに変換する", () => {
    const blocks: SchematicBlock[] = [
      { x: 0, y: 0, z: 0, block: "minecraft:stone" },
      { x: 1, y: 0, z: 0, block: "minecraft:stone" },
      { x: 0, y: 1, z: 0, block: "minecraft:oak_planks" },
    ];
    const plan = blocksToPlan(blocks, "test", "desc", "test-palette");
    expect(plan.name).toBe("test");
    expect(plan.layers).toHaveLength(2);
    expect(plan.palette.blocks).toHaveProperty("stone");
  });
});

describe("rotatePlan", () => {
  it("0度回転はそのまま返す", () => {
    const rotated = rotatePlan(samplePlan, 0);
    expect(rotated).toBe(samplePlan);
  });

  it("90度回転でx,zが変換される", () => {
    const rotated = rotatePlan(samplePlan, 90);
    const blocks = rotated.layers[0].blocks;
    // (0,0) → (-0, 0), (1,0) → (0, 1)
    expect(blocks[0].x).toEqual(-0);
    expect(blocks[0].z).toBe(0);
    expect(blocks[1].x).toEqual(-0);
    expect(blocks[1].z).toBe(1);
  });

  it("回転でfacingステートも更新される", () => {
    const rotated = rotatePlan(samplePlan, 90);
    const doorBlock = rotated.layers[1].blocks[0];
    expect(doorBlock.state?.facing).toBe("east"); // north → east (90度右回転)
  });

  it("180度回転", () => {
    const rotated = rotatePlan(samplePlan, 180);
    const blocks = rotated.layers[0].blocks;
    expect(blocks[1].x).toBe(-1); // (1,0) → (-1,0)
    expect(blocks[1].z).toEqual(-0);
  });
});

describe("offsetPlan", () => {
  it("オフセットが正しく適用される", () => {
    const offset = { x: 10, y: 5, z: 20 };
    const moved = offsetPlan(samplePlan, offset);
    expect(moved.layers[0].y).toBe(5);
    expect(moved.layers[0].blocks[0].x).toBe(10);
    expect(moved.layers[0].blocks[0].z).toBe(20);
    expect(moved.layers[1].y).toBe(6);
  });
});
