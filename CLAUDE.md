# MC-Architect — AI建築ボット for Minecraft

## プロジェクト概要

MinecraftサーバーにBotとして接続し、LLM（Ollama）を使って自然言語の指示から大規模建築を自律的に実行するツール。

## 技術スタック

- **言語**: TypeScript (strict mode)
- **ランタイム**: Node.js 20+
- **パッケージマネージャ**: pnpm
- **Minecraftボット**: mineflayer + mineflayer-pathfinder + prismarine-viewer
- **LLMバックエンド**: Ollama (OpenAI互換API `localhost:11434/v1`)
- **ビルド**: tsup (バンドル) + tsx (開発時実行)
- **テスト**: vitest
- **リンター**: biome

## アーキテクチャ

```
mc-architect/
├── src/
│   ├── index.ts                 # エントリポイント・CLI
│   ├── bot/
│   │   ├── connection.ts        # Mineflayer接続管理
│   │   ├── builder.ts           # ブロック設置エンジン（キュー制御・レート制限）
│   │   ├── navigator.ts         # pathfinderラッパー（建築位置への移動）
│   │   └── inventory.ts         # クリエイティブモードインベントリ管理
│   ├── llm/
│   │   ├── client.ts            # Ollama OpenAI互換クライアント
│   │   ├── prompts.ts           # システムプロンプト・建築プロンプトテンプレート
│   │   └── parser.ts            # LLMレスポンスからBuildPlanへの変換
│   ├── architect/
│   │   ├── planner.ts           # 建築計画生成（LLM呼び出し→BuildPlan）
│   │   ├── blueprint.ts         # BlueprintデータType定義・操作
│   │   ├── decomposer.ts        # 大規模建築のチャンク分割ロジック
│   │   └── palette.ts           # ブロックパレット管理・バージョン互換チェック
│   ├── schematic/
│   │   ├── exporter.ts          # BuildPlanからschematic/litematic出力
│   │   └── importer.ts          # 既存schematicの読み込み
│   ├── config/
│   │   └── index.ts             # 設定ファイル読み込み（YAML）
│   └── types/
│       └── index.ts             # 共有型定義
├── config/
│   └── default.yml              # デフォルト設定
├── palettes/
│   ├── japanese-castle.yml      # 和風城パレット
│   ├── japanese-shrine.yml      # 神社パレット
│   └── medieval.yml             # 中世ヨーロッパパレット
├── prompts/
│   └── building-system.md       # LLM用建築システムプロンプト
├── package.json
├── tsconfig.json
├── biome.json
└── CLAUDE.md
```

## 核心コンセプト

### BuildPlan

LLMが生成する建築計画の中間表現。JSON形式。

```typescript
interface BuildPlan {
  name: string;
  description: string;
  origin: Vec3;              // 建築基準点
  palette: BlockPalette;     // 使用ブロック一覧
  layers: BuildLayer[];      // Y軸レイヤーごとのブロック配置
}

interface BuildLayer {
  y: number;                 // Y座標オフセット
  blocks: BlockPlacement[];  // このレイヤーのブロック配置
}

interface BlockPlacement {
  x: number;
  z: number;
  block: string;             // minecraft:stone_bricks 等
  state?: Record<string, string>; // facing, half 等のブロックステート
}

interface BlockPalette {
  name: string;
  blocks: Record<string, string>; // エイリアス→ブロックID
  excluded: string[];             // 使用禁止ブロック（バージョン互換）
}
```

### 建築フロー

1. ユーザーがCLIまたはゲーム内チャットで建築指示を送る
2. `planner.ts` がLLMに建築プロンプトを送信
3. LLMがBuildPlan（JSON）を返す
4. `decomposer.ts` が大規模建築を16x16チャンク単位に分割
5. `builder.ts` がBotをナビゲートしながらブロックを設置
6. 進捗をゲーム内チャットとCLIに表示

### ブロック設置エンジン

- **レート制限**: 1秒あたり最大20ブロック設置（サーバー負荷対策）
- **キュー管理**: ブロック設置をキューに入れて順次実行
- **リーチ範囲**: Botはブロック設置のためにpathfinderで移動する（設置距離4.5ブロック以内）
- **リトライ**: 設置失敗時は3回までリトライ
- **一時停止/再開**: ゲーム内チャットで `!pause` / `!resume` で制御

### LLMプロンプト戦略

LLMには「建築家」としてのシステムプロンプトを与え、以下を厳守させる：

1. 出力は必ずBuildPlan JSON形式
2. 使用ブロックはpaletteに定義されたもののみ
3. excludedリストのブロックは絶対に使わない
4. レイヤーごと（Y軸スライス）でブロックを定義
5. 構造体のサイズはプロンプトで指定された範囲内

### バージョン互換

1.19.4で使用不可なブロック（1.20以降で追加されたもの）のリストを `palette.ts` に持ち、LLMの出力をバリデーションする。
LLMが禁止ブロックを出力した場合は自動的に代替ブロックに置換する。

```typescript
const BLOCKS_AFTER_1_19_4: string[] = [
  "minecraft:cherry_log",
  "minecraft:cherry_planks",
  "minecraft:cherry_leaves",
  "minecraft:cherry_sapling",
  "minecraft:cherry_sign",
  "minecraft:cherry_hanging_sign",
  "minecraft:cherry_door",
  "minecraft:cherry_trapdoor",
  "minecraft:cherry_fence",
  "minecraft:cherry_fence_gate",
  "minecraft:cherry_stairs",
  "minecraft:cherry_slab",
  "minecraft:cherry_button",
  "minecraft:cherry_pressure_plate",
  "minecraft:bamboo_mosaic",
  "minecraft:bamboo_mosaic_stairs",
  "minecraft:bamboo_mosaic_slab",
  "minecraft:bamboo_block",
  "minecraft:stripped_bamboo_block",
  "minecraft:bamboo_planks",
  "minecraft:bamboo_stairs",
  "minecraft:bamboo_slab",
  "minecraft:bamboo_fence",
  "minecraft:bamboo_fence_gate",
  "minecraft:bamboo_door",
  "minecraft:bamboo_trapdoor",
  "minecraft:bamboo_sign",
  "minecraft:bamboo_hanging_sign",
  "minecraft:bamboo_button",
  "minecraft:bamboo_pressure_plate",
  "minecraft:bamboo_raft",
  "minecraft:suspicious_sand",
  "minecraft:suspicious_gravel",
  "minecraft:decorated_pot",
  "minecraft:sniffer_egg",
  "minecraft:torchflower",
  "minecraft:pitcher_plant",
  "minecraft:calibrated_sculk_sensor",
];

const BLOCK_REPLACEMENTS: Record<string, string> = {
  "minecraft:cherry_log": "minecraft:dark_oak_log",
  "minecraft:cherry_planks": "minecraft:dark_oak_planks",
  "minecraft:cherry_stairs": "minecraft:dark_oak_stairs",
  "minecraft:cherry_slab": "minecraft:dark_oak_slab",
  "minecraft:bamboo_planks": "minecraft:oak_planks",
  "minecraft:bamboo_mosaic": "minecraft:oak_planks",
  "minecraft:bamboo_block": "minecraft:oak_log",
};
```

## コーディングルール

- 全ファイルTypeScript strict mode
- `any` 使用禁止。`unknown` + type guard を使う
- エラーハンドリングは `Result<T, E>` パターン（neverthrow）
- ログは pino を使用
- 設定ファイルは YAML（zod でバリデーション）
- テストは各モジュールに対して vitest で記述
- インポートは相対パスではなく `#` エイリアスを使用

## 設定ファイル (config/default.yml)

```yaml
bot:
  host: "localhost"
  port: 25565
  username: "Architect"
  version: "1.19.4"

llm:
  endpoint: "http://localhost:11434/v1"
  model: "qwen2.5-coder:32b"
  temperature: 0.3
  max_tokens: 8192

builder:
  blocks_per_second: 20
  max_reach: 4.5
  retry_count: 3
  chunk_size: 16           # 一度に処理するチャンクサイズ

palette:
  target_version: "1.19.4" # このバージョン以降のブロック使用を禁止
  default: "japanese-castle"
```

## コマンド

### CLI

```bash
pnpm dev                              # 開発モードで起動
pnpm build                            # ビルド
pnpm test                             # テスト実行
pnpm lint                             # リント
```

### ゲーム内チャットコマンド（Bot宛てに発言）

```
!build <description>      # 建築指示（日本語OK）
!build-at <x> <y> <z> <description>  # 座標指定で建築
!pause                    # 建築一時停止
!resume                   # 建築再開
!cancel                   # 建築キャンセル
!status                   # 現在の進捗
!undo                     # 直前の建築を取り消し
!palette <name>           # パレット切り替え
!export <filename>        # 直前の建築をschematic出力
```

## 実装優先順位

### Phase 1: 基盤 (MVP)
1. Mineflayer接続・切断管理
2. Ollama OpenAI互換クライアント
3. 基本的なBuildPlan型定義
4. 単一レイヤー（平面）のブロック設置
5. CLIからの建築指示

### Phase 2: 3D建築
1. 複数レイヤー（3D）建築
2. pathfinderによるBot移動
3. ブロック設置キュー・レート制限
4. ゲーム内チャットコマンド
5. 進捗表示

### Phase 3: 大規模対応
1. チャンク分割による大規模建築
2. バージョン互換チェック・自動置換
3. ブロックパレットシステム
4. 一時停止/再開/キャンセル
5. Undo機能

### Phase 4: 高機能
1. schematic/litematicエクスポート
2. 既存schematicインポート・配置
3. 建築テンプレート（和風城、神社等）
4. 複数建築の配置管理（城下町レイアウト等）
5. prismarine-viewerによるWebプレビュー

## LLM用建築システムプロンプト概要

```
あなたはMinecraftの建築家AIです。
ユーザーの指示に基づき、建築計画（BuildPlan）をJSON形式で出力してください。

制約:
- 出力はBuildPlan JSONのみ。説明文は不要
- 使用可能ブロックはpaletteで定義されたものだけ
- excludedリストのブロックは絶対に使用しない
- レイヤー(Y軸)ごとにブロック配置を定義
- ブロックステート（facing, half等）を正確に設定
- 建築は指定されたサイズ制約内に収める
- 空気ブロック（minecraft:air）は省略可能
```

## 注意事項

- サーバーはクリエイティブモードを前提とする（ブロック設置にアイテム不要）
- Botはサーバーのオペレーター権限を持つ前提
- 1.19.4サーバーで動作確認する（Mineflayerボット方式なのでバニラ/Fabric/Paper問わず接続可能）
- LLMのレスポンスが不正JSONの場合は修復を試みる（json-repair等）
- 大規模建築は必ずチャンク分割する（1回のLLM呼び出しのトークン制限対策）
