import { ok } from "neverthrow";
import { describe, expect, it, vi } from "vitest";
import type { LlmClient } from "../llm/client.ts";
import type { BlockPalette } from "../types/index.ts";
import { generateBuildPlan } from "./planner.ts";

const mockPalette: BlockPalette = {
  name: "test-palette",
  blocks: {
    wall: "minecraft:stone_bricks",
    floor: "minecraft:oak_planks",
  },
  excluded: ["minecraft:cherry_log"],
};

const validBuildPlanJson = JSON.stringify({
  name: "テスト小屋",
  description: "小さなテスト建築",
  origin: { x: 0, y: 0, z: 0 },
  palette: {
    name: "test-palette",
    blocks: { wall: "minecraft:stone_bricks" },
    excluded: [],
  },
  layers: [
    {
      y: 0,
      blocks: [
        { x: 0, z: 0, block: "minecraft:stone_bricks" },
        { x: 1, z: 0, block: "minecraft:stone_bricks" },
      ],
    },
  ],
});

function createMockClient(response: string): LlmClient {
  return {
    chat: vi.fn().mockResolvedValue(ok(response)),
    chatStream: vi.fn().mockResolvedValue(ok(response)),
  };
}

describe("generateBuildPlan", () => {
  it("LLMから正常なBuildPlanを取得する", async () => {
    const client = createMockClient(validBuildPlanJson);
    const result = await generateBuildPlan(
      client,
      mockPalette,
      "テスト小屋を建てて",
    );
    expect(result.isOk()).toBe(true);
    const plan = result._unsafeUnwrap();
    expect(plan.name).toBe("テスト小屋");
    expect(plan.layers).toHaveLength(1);
  });

  it("禁止ブロックが含まれる場合は自動置換する", async () => {
    const planWithExcluded = {
      name: "テスト",
      description: "テスト",
      origin: { x: 0, y: 0, z: 0 },
      palette: { name: "test", blocks: {}, excluded: [] },
      layers: [
        {
          y: 0,
          blocks: [{ x: 0, z: 0, block: "minecraft:cherry_log" }],
        },
      ],
    };
    const client = createMockClient(JSON.stringify(planWithExcluded));
    const result = await generateBuildPlan(client, mockPalette, "テスト");
    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap().layers[0].blocks[0].block).toBe(
      "minecraft:dark_oak_log",
    );
  });

  it("LLMがエラーを返した場合はエラーを伝播する", async () => {
    const client: LlmClient = {
      chat: vi.fn().mockResolvedValue({
        isErr: () => true,
        isOk: () => false,
        error: "LLMエラー: タイムアウト",
      }),
      chatStream: vi.fn(),
    };
    const result = await generateBuildPlan(client, mockPalette, "テスト");
    expect(result.isErr()).toBe(true);
  });

  it("サイズ制約を渡せる", async () => {
    const client = createMockClient(validBuildPlanJson);
    const result = await generateBuildPlan(client, mockPalette, "テスト", {
      maxSize: { width: 10, height: 5, depth: 10 },
    });
    expect(result.isOk()).toBe(true);
    expect(client.chat).toHaveBeenCalled();
  });
});
