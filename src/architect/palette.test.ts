import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isBlockExcluded,
  loadPalette,
  replaceExcludedBlock,
  validateAndFixBlocks,
} from "./palette.ts";

const palettesDir = resolve(import.meta.dirname, "../../palettes");

describe("loadPalette", () => {
  it("japanese-castleパレットを読み込む", () => {
    const result = loadPalette(palettesDir, "japanese-castle");
    expect(result.isOk()).toBe(true);
    const palette = result._unsafeUnwrap();
    expect(palette.name).toBe("japanese-castle");
    expect(palette.blocks.wall).toBe("minecraft:stone_bricks");
    expect(palette.excluded.length).toBeGreaterThan(0);
  });

  it("存在しないパレットでエラーを返す", () => {
    const result = loadPalette(palettesDir, "nonexistent");
    expect(result.isErr()).toBe(true);
  });
});

describe("isBlockExcluded", () => {
  it("1.19.4以降のブロックをtrueと判定する", () => {
    expect(isBlockExcluded("minecraft:cherry_log")).toBe(true);
    expect(isBlockExcluded("minecraft:bamboo_planks")).toBe(true);
    expect(isBlockExcluded("minecraft:decorated_pot")).toBe(true);
  });

  it("1.19.4以前のブロックをfalseと判定する", () => {
    expect(isBlockExcluded("minecraft:stone_bricks")).toBe(false);
    expect(isBlockExcluded("minecraft:dark_oak_log")).toBe(false);
    expect(isBlockExcluded("minecraft:oak_planks")).toBe(false);
  });
});

describe("replaceExcludedBlock", () => {
  it("cherry系をdark_oak系に置換する", () => {
    expect(replaceExcludedBlock("minecraft:cherry_log")).toBe(
      "minecraft:dark_oak_log",
    );
    expect(replaceExcludedBlock("minecraft:cherry_planks")).toBe(
      "minecraft:dark_oak_planks",
    );
  });

  it("bamboo系をoak系に置換する", () => {
    expect(replaceExcludedBlock("minecraft:bamboo_planks")).toBe(
      "minecraft:oak_planks",
    );
    expect(replaceExcludedBlock("minecraft:bamboo_block")).toBe(
      "minecraft:oak_log",
    );
  });

  it("置換マップにないブロックはundefinedを返す", () => {
    expect(replaceExcludedBlock("minecraft:decorated_pot")).toBeUndefined();
  });
});

describe("validateAndFixBlocks", () => {
  it("禁止ブロックを代替ブロックに置換する", () => {
    const blocks = [
      { block: "minecraft:cherry_log" },
      { block: "minecraft:stone_bricks" },
      { block: "minecraft:bamboo_planks" },
    ];
    const result = validateAndFixBlocks(blocks);
    expect(result.fixed).toBe(2);
    expect(result.removed).toBe(0);
    expect(blocks[0].block).toBe("minecraft:dark_oak_log");
    expect(blocks[1].block).toBe("minecraft:stone_bricks");
    expect(blocks[2].block).toBe("minecraft:oak_planks");
  });

  it("代替のない禁止ブロックをminecraft:stoneに置換する", () => {
    const blocks = [{ block: "minecraft:decorated_pot" }];
    const result = validateAndFixBlocks(blocks);
    expect(result.fixed).toBe(0);
    expect(result.removed).toBe(1);
    expect(blocks[0].block).toBe("minecraft:stone");
  });

  it("禁止ブロックがない場合は変更なし", () => {
    const blocks = [
      { block: "minecraft:stone_bricks" },
      { block: "minecraft:dark_oak_log" },
    ];
    const result = validateAndFixBlocks(blocks);
    expect(result.fixed).toBe(0);
    expect(result.removed).toBe(0);
  });
});
