import type { BuildPlan, SchematicBlock, Vec3 } from "../types/index.ts";

export function planToBlocks(plan: BuildPlan): SchematicBlock[] {
  const blocks: SchematicBlock[] = [];
  for (const layer of plan.layers) {
    for (const placement of layer.blocks) {
      blocks.push({
        x: placement.x,
        y: layer.y,
        z: placement.z,
        block: placement.block,
        state: placement.state,
      });
    }
  }
  return blocks;
}

export function blocksToPlan(
  blocks: SchematicBlock[],
  name: string,
  description: string,
  paletteName: string,
): BuildPlan {
  const layerMap = new Map<number, BuildPlan["layers"][number]>();
  const blockIds = new Set<string>();

  for (const block of blocks) {
    blockIds.add(block.block);

    let layer = layerMap.get(block.y);
    if (!layer) {
      layer = { y: block.y, blocks: [] };
      layerMap.set(block.y, layer);
    }
    layer.blocks.push({
      x: block.x,
      z: block.z,
      block: block.block,
      state: block.state,
    });
  }

  const paletteBlocks: Record<string, string> = {};
  for (const id of blockIds) {
    const short = id.replace("minecraft:", "");
    paletteBlocks[short] = id;
  }

  return {
    name,
    description,
    origin: { x: 0, y: 0, z: 0 },
    palette: {
      name: paletteName,
      blocks: paletteBlocks,
      excluded: [],
    },
    layers: [...layerMap.values()].sort((a, b) => a.y - b.y),
  };
}

export function rotatePlan(
  plan: BuildPlan,
  degrees: 0 | 90 | 180 | 270,
): BuildPlan {
  if (degrees === 0) return plan;

  const rotatedLayers = plan.layers.map((layer) => ({
    y: layer.y,
    blocks: layer.blocks.map((block) => {
      const { x, z } = rotatePoint(block.x, block.z, degrees);
      const state = block.state ? rotateState(block.state, degrees) : undefined;
      return { ...block, x, z, state };
    }),
  }));

  return { ...plan, layers: rotatedLayers };
}

function rotatePoint(
  x: number,
  z: number,
  degrees: 90 | 180 | 270,
): { x: number; z: number } {
  switch (degrees) {
    case 90:
      return { x: -z, z: x };
    case 180:
      return { x: -x, z: -z };
    case 270:
      return { x: z, z: -x };
  }
}

const FACING_ROTATION: Record<string, Record<number, string>> = {
  north: { 90: "east", 180: "south", 270: "west" },
  east: { 90: "south", 180: "west", 270: "north" },
  south: { 90: "west", 180: "north", 270: "east" },
  west: { 90: "north", 180: "east", 270: "south" },
};

function rotateState(
  state: Record<string, string>,
  degrees: 90 | 180 | 270,
): Record<string, string> {
  const result = { ...state };
  if (result.facing && FACING_ROTATION[result.facing]) {
    result.facing = FACING_ROTATION[result.facing][degrees] ?? result.facing;
  }
  return result;
}

export function offsetPlan(plan: BuildPlan, offset: Vec3): BuildPlan {
  return {
    ...plan,
    layers: plan.layers.map((layer) => ({
      y: layer.y + offset.y,
      blocks: layer.blocks.map((block) => ({
        ...block,
        x: block.x + offset.x,
        z: block.z + offset.z,
      })),
    })),
  };
}
