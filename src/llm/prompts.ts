import type { BlockPalette } from "../types/index.ts";

export function buildSystemPrompt(palette: BlockPalette): string {
  const paletteBlock = Object.entries(palette.blocks)
    .map(([alias, blockId]) => `  "${alias}": "${blockId}"`)
    .join("\n");

  const excludedBlock = palette.excluded.map((b) => `  - ${b}`).join("\n");

  return `あなたはMinecraftの建築家AIです。
ユーザーの指示に基づき、建築計画（BuildPlan）をJSON形式で出力してください。

## 出力フォーマット

必ず以下のJSON形式で出力してください。説明文やMarkdownは不要です。JSONのみを出力してください。

\`\`\`json
{
  "name": "建築物の名前",
  "description": "建築物の説明",
  "origin": { "x": 0, "y": 0, "z": 0 },
  "palette": {
    "name": "${palette.name}",
    "blocks": { ... },
    "excluded": [ ... ]
  },
  "layers": [
    {
      "y": 0,
      "blocks": [
        { "x": 0, "z": 0, "block": "minecraft:stone_bricks" },
        { "x": 0, "z": 0, "block": "minecraft:dark_oak_door", "state": { "facing": "south", "half": "lower" } }
      ]
    }
  ]
}
\`\`\`

## 制約

1. 出力はBuildPlan JSONのみ。説明文は不要
2. 使用可能ブロックはpaletteで定義されたものだけ使うこと（直接ブロックIDを使用も可）
3. excludedリストのブロックは絶対に使用しないこと
4. レイヤー(Y軸)ごとにブロック配置を定義すること。y=0が最下層
5. ブロックステート（facing, half等）を正確に設定すること
6. 建築は指定されたサイズ制約内に収めること
7. 空気ブロック（minecraft:air）は省略すること
8. originは { "x": 0, "y": 0, "z": 0 } のままにすること（設置時に調整します）

## 使用可能パレット: ${palette.name}

\`\`\`
${paletteBlock}
\`\`\`

## 使用禁止ブロック（1.19.4以降に追加されたブロック）

\`\`\`
${excludedBlock}
\`\`\`

## 設計のヒント

- 基礎から屋根まで、下のレイヤーから順に定義してください
- 壁はstone_bricksやcobblestone、柱はlogやfenceで表現
- 屋根にはstairs（facing指定）とslabを活用
- ドアはlower/upperのペアで配置（facingも統一）
- 窓にはglass_paneを使い、開放感を出す
- 松明やランタンで照明を忘れずに`;
}

export function buildUserPrompt(
  description: string,
  maxSize?: { width: number; height: number; depth: number },
): string {
  const sizeConstraint = maxSize
    ? `\nサイズ制約: 幅${maxSize.width} x 高さ${maxSize.height} x 奥行${maxSize.depth}ブロック以内`
    : "";

  return `以下の建築を設計してください:

${description}${sizeConstraint}

BuildPlan JSONのみを出力してください。`;
}
