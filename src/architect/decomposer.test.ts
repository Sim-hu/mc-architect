import { describe, expect, it } from "vitest";
import type { BuildPlan } from "../types/index.ts";
import {
  decomposePlan,
  estimateBuildSize,
  getChunkBuildPlan,
} from "./decomposer.ts";

function makePlan(
  blocks: Array<{ x: number; z: number; y: number }>,
): BuildPlan {
  const layerMap = new Map<number, BuildPlan["layers"][number]>();
  for (const b of blocks) {
    let layer = layerMap.get(b.y);
    if (!layer) {
      layer = { y: b.y, blocks: [] };
      layerMap.set(b.y, layer);
    }
    layer.blocks.push({ x: b.x, z: b.z, block: "minecraft:stone" });
  }

  return {
    name: "test",
    description: "test",
    origin: { x: 0, y: 0, z: 0 },
    palette: { name: "test", blocks: {}, excluded: [] },
    layers: [...layerMap.values()],
  };
}

describe("decomposePlan", () => {
  it("小さい建築はチャンク1つ", () => {
    const plan = makePlan([
      { x: 0, z: 0, y: 0 },
      { x: 1, z: 1, y: 0 },
      { x: 2, z: 2, y: 1 },
    ]);
    const chunks = decomposePlan(plan, 16);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].layers.flatMap((l) => l.blocks)).toHaveLength(3);
  });

  it("チャンクサイズを超える建築は複数チャンクに分割", () => {
    const blocks: Array<{ x: number; z: number; y: number }> = [];
    for (let x = 0; x < 20; x++) {
      for (let z = 0; z < 20; z++) {
        blocks.push({ x, z, y: 0 });
      }
    }
    const plan = makePlan(blocks);
    const chunks = decomposePlan(plan, 16);
    expect(chunks.length).toBeGreaterThan(1);

    // 全ブロック数が保持されていることを確認
    const totalBlocks = chunks.reduce(
      (sum, c) => sum + c.layers.reduce((s, l) => s + l.blocks.length, 0),
      0,
    );
    expect(totalBlocks).toBe(400);
  });

  it("空のプランは空チャンク配列を返す", () => {
    const plan = makePlan([]);
    const chunks = decomposePlan(plan, 16);
    expect(chunks).toHaveLength(0);
  });
});

describe("estimateBuildSize", () => {
  it("建築サイズを正しく計算する", () => {
    const plan = makePlan([
      { x: 0, z: 0, y: 0 },
      { x: 5, z: 3, y: 0 },
      { x: 2, z: 1, y: 4 },
    ]);
    const size = estimateBuildSize(plan);
    expect(size.width).toBe(6);
    expect(size.depth).toBe(4);
    expect(size.height).toBe(5);
    expect(size.totalBlocks).toBe(3);
  });

  it("空のプランはサイズ0", () => {
    const plan = makePlan([]);
    const size = estimateBuildSize(plan);
    expect(size.totalBlocks).toBe(0);
  });
});

describe("getChunkBuildPlan", () => {
  it("チャンクのBuildPlanを生成する", () => {
    const plan = makePlan([
      { x: 0, z: 0, y: 0 },
      { x: 1, z: 1, y: 0 },
    ]);
    const chunks = decomposePlan(plan, 16);
    const chunkPlan = getChunkBuildPlan(plan, chunks[0]);
    expect(chunkPlan.name).toContain("test");
    expect(chunkPlan.layers).toHaveLength(1);
  });
});
