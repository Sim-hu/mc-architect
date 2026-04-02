export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BlockPlacement {
  x: number;
  z: number;
  block: string;
  state?: Record<string, string>;
}

export interface BuildLayer {
  y: number;
  blocks: BlockPlacement[];
}

export interface BlockPalette {
  name: string;
  blocks: Record<string, string>;
  excluded: string[];
}

export interface BuildPlan {
  name: string;
  description: string;
  origin: Vec3;
  palette: BlockPalette;
  layers: BuildLayer[];
}

export interface BotConfig {
  host: string;
  port: number;
  username: string;
  version: string;
}

export interface LlmConfig {
  endpoint: string;
  model: string;
  temperature: number;
  max_tokens: number;
}

export interface BuilderConfig {
  blocks_per_second: number;
  max_reach: number;
  retry_count: number;
  chunk_size: number;
}

export interface PaletteConfig {
  target_version: string;
  default: string;
}

export interface AppConfig {
  bot: BotConfig;
  llm: LlmConfig;
  builder: BuilderConfig;
  palette: PaletteConfig;
}

// Phase 2: ビルドセッション状態
export type BuildState = "idle" | "building" | "paused" | "cancelled";

export interface BuildProgress {
  totalBlocks: number;
  placedBlocks: number;
  failedBlocks: number;
  currentLayer: number;
  totalLayers: number;
  state: BuildState;
  planName: string;
}

// Phase 3: チャンク
export interface Chunk {
  id: string;
  offsetX: number;
  offsetZ: number;
  width: number;
  depth: number;
  layers: BuildLayer[];
}

// Phase 3: Undo記録
export interface PlacedBlock {
  x: number;
  y: number;
  z: number;
  block: string;
  previousBlock: string;
}

export interface BuildHistory {
  planName: string;
  origin: Vec3;
  placedBlocks: PlacedBlock[];
  timestamp: number;
}

// Phase 4: テンプレート
export interface BuildTemplate {
  name: string;
  description: string;
  category: string;
  palette: string;
  maxSize: { width: number; height: number; depth: number };
  prompt: string;
}

// Phase 4: レイアウト
export interface LayoutEntry {
  templateName: string;
  offset: Vec3;
  rotation: 0 | 90 | 180 | 270;
}

export interface BuildLayout {
  name: string;
  description: string;
  entries: LayoutEntry[];
}

// Phase 4: Schematic
export interface SchematicBlock {
  x: number;
  y: number;
  z: number;
  block: string;
  state?: Record<string, string>;
}

export interface SchematicData {
  name: string;
  width: number;
  height: number;
  depth: number;
  blocks: SchematicBlock[];
  palette: Record<number, string>;
}
