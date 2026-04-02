import pino from "pino";
import type { BuildLayer, BuildPlan, Chunk } from "../types/index.ts";

const logger = pino({ name: "decomposer" });

export function decomposePlan(plan: BuildPlan, chunkSize: number): Chunk[] {
  // 建築の範囲を計算
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const layer of plan.layers) {
    for (const block of layer.blocks) {
      minX = Math.min(minX, block.x);
      maxX = Math.max(maxX, block.x);
      minZ = Math.min(minZ, block.z);
      maxZ = Math.max(maxZ, block.z);
    }
  }

  if (!Number.isFinite(minX)) {
    return [];
  }

  const chunks: Chunk[] = [];
  let chunkIndex = 0;

  // チャンク分割
  for (let cx = minX; cx <= maxX; cx += chunkSize) {
    for (let cz = minZ; cz <= maxZ; cz += chunkSize) {
      const chunkMinX = cx;
      const chunkMaxX = cx + chunkSize - 1;
      const chunkMinZ = cz;
      const chunkMaxZ = cz + chunkSize - 1;

      const chunkLayers: BuildLayer[] = [];

      for (const layer of plan.layers) {
        const filteredBlocks = layer.blocks.filter(
          (b) =>
            b.x >= chunkMinX &&
            b.x <= chunkMaxX &&
            b.z >= chunkMinZ &&
            b.z <= chunkMaxZ,
        );

        if (filteredBlocks.length > 0) {
          chunkLayers.push({
            y: layer.y,
            blocks: filteredBlocks,
          });
        }
      }

      if (chunkLayers.length > 0) {
        chunks.push({
          id: `chunk_${chunkIndex}`,
          offsetX: cx,
          offsetZ: cz,
          width: Math.min(chunkSize, maxX - cx + 1),
          depth: Math.min(chunkSize, maxZ - cz + 1),
          layers: chunkLayers,
        });
        chunkIndex++;
      }
    }
  }

  const totalBlocks = chunks.reduce(
    (sum, c) => sum + c.layers.reduce((s, l) => s + l.blocks.length, 0),
    0,
  );

  logger.info(
    {
      chunks: chunks.length,
      chunkSize,
      totalBlocks,
      bounds: { minX, maxX, minZ, maxZ },
    },
    "チャンク分割完了",
  );

  return chunks;
}

export function getChunkBuildPlan(
  originalPlan: BuildPlan,
  chunk: Chunk,
): BuildPlan {
  return {
    ...originalPlan,
    name: `${originalPlan.name} [${chunk.id}]`,
    layers: chunk.layers,
  };
}

export function estimateBuildSize(plan: BuildPlan): {
  width: number;
  height: number;
  depth: number;
  totalBlocks: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let totalBlocks = 0;

  for (const layer of plan.layers) {
    minY = Math.min(minY, layer.y);
    maxY = Math.max(maxY, layer.y);
    totalBlocks += layer.blocks.length;

    for (const block of layer.blocks) {
      minX = Math.min(minX, block.x);
      maxX = Math.max(maxX, block.x);
      minZ = Math.min(minZ, block.z);
      maxZ = Math.max(maxZ, block.z);
    }
  }

  if (!Number.isFinite(minX)) {
    return { width: 0, height: 0, depth: 0, totalBlocks: 0 };
  }

  return {
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    depth: maxZ - minZ + 1,
    totalBlocks,
  };
}
