# MC-Architect

AI建築ボット for Minecraft — LLM（Ollama）を使って自然言語の指示から大規模建築を自律的に実行するツール。

## セットアップ

```bash
# 依存パッケージインストール
pnpm install

# ビルド
pnpm build

# テスト
pnpm test

# リント
pnpm lint
```

## CLIコマンド

### 接続テスト

```bash
pnpm dev connect
pnpm dev connect --viewer   # Webプレビュー付き
```

### 建築実行

```bash
pnpm dev build "5x5の石レンガの家"
pnpm dev build "和風の城門" --palette japanese-castle
pnpm dev build "小さな小屋" --width 7 --height 5 --depth 7
pnpm dev build "大きな城" --export castle.json   # 建築後にスキーマ出力
```

### テンプレートから建築

```bash
pnpm dev templates                        # テンプレート一覧
pnpm dev template medieval-house          # テンプレート指定で建築
pnpm dev template japanese-castle-gate
```

### インタラクティブモード（常駐）

```bash
pnpm dev serve              # Botがサーバーに常駐
pnpm dev serve --viewer     # Webプレビュー付き（http://localhost:3000）
```

ゲーム内チャットで以下のコマンドが使えます:

| コマンド | 説明 |
|---------|------|
| `!build <説明>` | 建築指示（日本語OK） |
| `!build-at <x> <y> <z> <説明>` | 座標指定で建築 |
| `!pause` | 建築一時停止 |
| `!resume` | 建築再開 |
| `!cancel` | 建築キャンセル |
| `!status` | 進捗表示 |
| `!undo` | 直前の建築を取り消し |
| `!palette [name]` | パレット表示/切り替え |
| `!export` | エクスポート案内 |

### スキーマのエクスポート/インポート

```bash
pnpm dev export input.json output.json              # JSON→JSON変換
pnpm dev export input.json output.litematic.json --litematic  # Litematic形式
pnpm dev import schema.json                          # スキーマからBotで建築
```

### パレット一覧

```bash
pnpm dev palettes
```

## パレット

`palettes/` ディレクトリにYAML形式で定義されたブロックパレットがあります。

- `japanese-castle.yml` — 和風城パレット（石垣・ダークオーク・プリズマリン屋根）
- `japanese-shrine.yml` — 神社パレット（スプルース・赤コンクリート・ネザーレンガ屋根）
- `medieval.yml` — 中世ヨーロッパパレット（丸石・オーク木骨・スプルース屋根）

## テンプレート

`templates/` ディレクトリに建築テンプレート（プロンプト+サイズ制約+パレット指定）があります。

- `japanese-castle-gate.yml` — 和風城門
- `japanese-shrine-torii.yml` — 鳥居
- `medieval-house.yml` — 中世の民家
- `medieval-watchtower.yml` — 見張り塔

## レイアウト

`layouts/` ディレクトリに複数建築のレイアウト定義があります。

- `castle-town.yml` — 城下町（城門+民家+見張り塔の配置）

## 手動確認手順

### 1. Minecraftサーバーを起動

1.19.4のMinecraftサーバー（バニラ/Fabric/Paper）をlocalhostで起動してください。

```bash
# サーバーのserver.propertiesで以下を設定
online-mode=false
gamemode=creative
allow-flight=true
```

### 2. Ollamaを起動

```bash
ollama serve
ollama pull qwen2.5-coder:32b
```

### 3. 接続テスト

```bash
pnpm dev connect
```

サーバーコンソールに「Architect joined the game」と表示されれば成功です。

### 4. 建築テスト

```bash
# CLI単発実行
pnpm dev build "3x3の石レンガの小屋"

# インタラクティブモード
pnpm dev serve --viewer
# → ゲーム内で !build 和風の小屋 と入力
```

Botの位置から少し離れた場所に建築が開始されます。
`!pause`/`!resume`で一時停止・再開、`!undo`で取り消しできます。

## 設定

`config/default.yml` で接続先やLLMモデル等を変更できます。

## ライセンス

MIT
