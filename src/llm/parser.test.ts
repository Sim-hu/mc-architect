import { describe, expect, it } from "vitest";
import { extractJson, parseBuildPlan, repairJson } from "./parser.ts";

describe("extractJson", () => {
  it("```json ブロックからJSONを抽出する", () => {
    const text = 'ここに説明\n```json\n{"name": "test"}\n```\n終わり';
    const result = extractJson(text);
    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toBe('{"name": "test"}');
  });

  it("``` ブロック（json指定なし）からJSONを抽出する", () => {
    const text = '```\n{"name": "test"}\n```';
    const result = extractJson(text);
    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toBe('{"name": "test"}');
  });

  it("プレーンJSONオブジェクトを抽出する", () => {
    const text = 'Here is the plan: {"name": "test", "value": 1}';
    const result = extractJson(text);
    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toBe('{"name": "test", "value": 1}');
  });

  it("JSONが見つからない場合エラーを返す", () => {
    const result = extractJson("no json here");
    expect(result.isErr()).toBe(true);
  });
});

describe("repairJson", () => {
  it("正常なJSONをそのまま返す", () => {
    const result = repairJson('{"name": "test"}');
    expect(result.isOk()).toBe(true);
    expect(JSON.parse(result._unsafeUnwrap())).toEqual({ name: "test" });
  });

  it("末尾カンマのあるJSONを修復する", () => {
    const result = repairJson('{"name": "test",}');
    expect(result.isOk()).toBe(true);
    expect(JSON.parse(result._unsafeUnwrap())).toEqual({ name: "test" });
  });
});

describe("parseBuildPlan", () => {
  const validPlan = {
    name: "テスト小屋",
    description: "3x3の小屋",
    origin: { x: 0, y: 0, z: 0 },
    palette: {
      name: "test",
      blocks: { wall: "minecraft:stone_bricks" },
      excluded: [],
    },
    layers: [
      {
        y: 0,
        blocks: [
          { x: 0, z: 0, block: "minecraft:stone_bricks" },
          { x: 1, z: 0, block: "minecraft:stone_bricks" },
          { x: 2, z: 0, block: "minecraft:stone_bricks" },
        ],
      },
    ],
  };

  it("正常なBuildPlan JSONをパースする", () => {
    const text = JSON.stringify(validPlan);
    const result = parseBuildPlan(text);
    expect(result.isOk()).toBe(true);
    const plan = result._unsafeUnwrap();
    expect(plan.name).toBe("テスト小屋");
    expect(plan.layers).toHaveLength(1);
    expect(plan.layers[0].blocks).toHaveLength(3);
  });

  it("```json ブロック内のBuildPlanをパースする", () => {
    const text = `ここに建築計画です:\n\`\`\`json\n${JSON.stringify(validPlan)}\n\`\`\``;
    const result = parseBuildPlan(text);
    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap().name).toBe("テスト小屋");
  });

  it("ブロックステート付きのBuildPlanをパースする", () => {
    const planWithState = {
      ...validPlan,
      layers: [
        {
          y: 0,
          blocks: [
            {
              x: 0,
              z: 0,
              block: "minecraft:dark_oak_door",
              state: { facing: "south", half: "lower" },
            },
          ],
        },
      ],
    };
    const result = parseBuildPlan(JSON.stringify(planWithState));
    expect(result.isOk()).toBe(true);
    const block = result._unsafeUnwrap().layers[0].blocks[0];
    expect(block.state).toEqual({ facing: "south", half: "lower" });
  });

  it("不正なJSONに対してエラーを返す", () => {
    const result = parseBuildPlan("これはJSONではない");
    expect(result.isErr()).toBe(true);
  });

  it("必須フィールドが欠けている場合エラーを返す", () => {
    const incomplete = { name: "test" };
    const result = parseBuildPlan(JSON.stringify(incomplete));
    expect(result.isErr()).toBe(true);
  });

  it("```jsonブロック内のBuildPlanを正しくパースする（再確認）", () => {
    const text = `以下が建築計画です:\n\`\`\`json\n${JSON.stringify(validPlan, null, 2)}\n\`\`\`\n以上です。`;
    const result = parseBuildPlan(text);
    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap().layers[0].blocks).toHaveLength(3);
  });
});
