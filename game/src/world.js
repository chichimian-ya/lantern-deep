// world.js — the seeded 220 x 140 voxel world: terrain, caves, crystal veins, the three dead
// beacons, and the decay clock that turns unlit blocks into dust.

import {
  B,
  BLOCKS,
  WORLD_W,
  WORLD_H,
  DECAY_DELAY,
  DECAY_PER_LEVEL,
  CRUMBLE_TIME,
} from './config.js';
import { mulberry32, fbm2, clamp } from './random.js';

export function index(world, x, y) {
  return y * world.w + x;
}

export function inBounds(world, x, y) {
  return x >= 0 && y >= 0 && x < world.w && y < world.h;
}

export function tileAt(world, x, y) {
  if (y < 0) return B.AIR; if (!inBounds(world, x, y)) return B.STONE;
  return world.tiles[y * world.w + x];
}

export function isSolidAt(world, x, y) {
  return tileAt(world, x | 0, y | 0) !== B.AIR;
}

export function setTile(world, x, y, id) {
  if (!inBounds(world, x, y)) return; world.tiles[y * world.w + x] = id;
}

export function depthAt(world, x, y) {
  const sx = clamp(x | 0, 0, world.w - 1); return Math.max(0, (y | 0) - world.surface[sx]);
}

// ---------------------------------------------------------------- generation

export function createWorld(seed) {
  const w = WORLD_W; const h = WORLD_H;
  const world = {
    seed: seed >>> 0,
    w,
    h,
    tiles: new Uint8Array(w * h),
    light: new Uint8Array(w * h),
    gloom: new Uint8Array(w * h),
    lastLit: new Float64Array(w * h),
    peak: new Uint8Array(w * h),
    crack: new Float32Array(w * h),
    surface: new Int16Array(w),
    beacons: [],
    lamps: [],
    spawn: { x: w * 0.5, y: 30 },
    shaft: { x: 0, y: 30 },
  }; const rng = mulberry32((world.seed ^ 0x9e3779b9) >>> 0);

  for (let x = 0; x < w; x++) {
    const ridge = (fbm2(x * 0.021, 11.5, world.seed, 3) - 0.5) * 22; const grit = (fbm2(x * 0.075, 3.3, world.seed + 7, 2) - 0.5) * 5;
    world.surface[x] = Math.round(clamp(30 + ridge + grit, 16, 46));
  }
  fillTerrain(world); growCaves(world, rng);
  placeBeacons(world, rng); seedCrystals(world);
  seedGloom(world); carveSpawn(world);
  return world;
}

function fillTerrain(world) {
  const { w, h, tiles, surface, seed } = world;
  for (let x = 0; x < w; x++) {
    const top = surface[x];
    for (let y = top; y < h; y++) {
      const depth = y - top; let id = B.STONE;
      if (y >= h - 2) id = B.BEDROCK; else if (depth === 0) id = fbm2(x * 0.2, y * 0.4, seed + 5, 2) > 0.42 ? B.MOSS : B.DIRT;
      else if (depth < 4) id = B.DIRT; else if (depth > 30) id = B.DEEP;
      tiles[y * w + x] = id;
    }
  }
}

function carveDisc(world, cx, cy, r) {
  const ri = r * r + 0.6;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > ri) continue; setTile(world, cx + dx, cy + dy, B.AIR);
    }
  }
}

function growCaves(world, rng) {
  const { w, h, tiles, surface, seed } = world;
  // Broad caverns: frequency and threshold both follow depth, so the deep is a maze and
  // the surface stays mostly solid.
  for (let x = 0; x < w; x++) {
    for (let y = surface[x] + 4; y < h - 3; y++) {
      const depth = y - surface[x]; const scale = 0.085 + Math.min(depth, 110) * 0.0007;
      const caves = fbm2(x * scale, y * scale * 0.82, seed + 31, 3); const warp = fbm2(x * 0.045 + 40, y * 0.045, seed + 77, 2);
      const threshold = 0.645 - Math.min(depth, 120) * 0.0014 + (warp - 0.5) * 0.1; if (caves > threshold) tiles[y * w + x] = B.AIR;
    }
  }
  // Winding tunnels: a few guaranteed routes down, so the beacons are walkable, not just minable.
  for (let k = 0; k < 12; k++) {
    let x = 12 + rng() * (w - 24); let y = 34 + rng() * (h - 60);
    let angle = rng() * Math.PI * 2; const steps = 90 + rng() * 140;
    for (let s = 0; s < steps; s++) {
      angle += (rng() - 0.5) * 0.55; x += Math.cos(angle) * 1.1;
      y += Math.sin(angle) * 0.75 + 0.4; const cx = x | 0;
      const cy = y | 0; if (cx < 2 || cx > w - 3 || cy < 2 || cy > h - 4) break;
      carveDisc(world, cx, cy, 1 + (rng() < 0.25 ? 1 : 0));
    }
  }
}

function placeBeacons(world, rng) {
  const { w, h } = world; const spots = [0.2, 0.53, 0.83];
  const depths = [48, 80, 112];
  for (let i = 0; i < 3; i++) {
    const bx = clamp(Math.round((spots[i] + (rng() - 0.5) * 0.07) * w), 12, w - 12); const by = clamp(depths[i] + Math.round((rng() - 0.5) * 6), 34, h - 8);
    carveChamber(world, bx, by, 8, 5); setTile(world, bx, by, B.BEACON);
    if (tileAt(world, bx, by + 1) === B.AIR) setTile(world, bx, by + 1, B.DEEP); world.beacons.push({ x: bx, y: by, lit: false });
    crystalRim(world, bx, by, rng);
  }
}

function carveChamber(world, cx, cy, rx, ry) {
  for (let dy = -ry - 1; dy <= 0; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 1.15) continue;
      setTile(world, cx + dx, cy + dy, B.AIR);
    }
  }
  for (let dx = -rx; dx <= rx; dx++) {
    if (tileAt(world, cx + dx, cy + 1) === B.AIR) setTile(world, cx + dx, cy + 1, B.DEEP);
  }
}

function crystalRim(world, cx, cy, rng) {
  for (let dy = -6; dy <= 2; dy++) {
    for (let dx = -11; dx <= 11; dx++) {
      const x = cx + dx; const y = cy + dy;
      const id = tileAt(world, x, y); if (id !== B.DEEP && id !== B.STONE) continue;
      if (rng() > 0.16) continue; setTile(world, x, y, B.CRYSTAL);
    }
  }
}

function seedCrystals(world) {
  const { w, h, tiles, surface, seed } = world;
  for (let x = 0; x < w; x++) {
    for (let y = surface[x] + 16; y < h - 3; y++) {
      const id = tiles[y * w + x]; if (id !== B.STONE && id !== B.DEEP) continue;
      const depth = y - surface[x];
      const richness = 0.74 - clamp((depth - 16) / 110, 0, 1) * 0.16; // deeper: denser
      const vein = fbm2(x * 0.3, y * 0.3, seed + 303, 2); if (vein > richness + 0.1) tiles[y * w + x] = B.CRYSTAL;
    }
  }
}

function seedGloom(world) {
  const { w, h, tiles, surface, gloom, seed } = world;
  for (let x = 0; x < w; x++) {
    for (let y = surface[x] + 26; y < h - 4; y++) {
      if (tiles[y * w + x] !== B.AIR) continue; let nearBeacon = false;
      for (const b of world.beacons) {
        if (Math.abs(b.x - x) < 13 && Math.abs(b.y - y) < 9) nearBeacon = true;
      }
      if (nearBeacon) continue; const pocket = fbm2(x * 0.11, y * 0.155, seed + 911, 2);
      if (pocket > 0.635) gloom[y * w + x] = 1;
    }
  }
}

function carveSpawn(world) {
  const sx = Math.floor(world.w * 0.5); world.spawn = { x: sx + 0.5, y: world.surface[sx] };
  // The first step should not be a fall: keep both rows under the spawn solid, even
  // where a cavern happened to open right at the surface.
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = 0; dy < 2; dy++) {
      if (tileAt(world, sx + dx, world.surface[sx] + dy) === B.AIR) {
        setTile(world, sx + dx, world.surface[sx] + dy, B.STONE);
      }
    }
  }
  const shaftX = sx + 3; const top = world.surface[shaftX];
  world.shaft = { x: shaftX, y: top };
  for (let dy = 0; dy < 9; dy++) {
    setTile(world, shaftX, top + dy, B.AIR); setTile(world, shaftX + 1, top + dy, B.AIR);
  }
    setTile(world, shaftX - 1, top, B.DIRT);
  setTile(world, shaftX + 2, top, B.DIRT);
  // A lantern post at the mouth of the shaft: the one warm thing on the skyline.
  setTile(world, shaftX + 2, top - 1, B.PILLAR);
  world.lamps.push({ x: shaftX + 2.5, y: top - 0.5, level: 7 });
}

// ---------------------------------------------------------------- decay clock

/**
 * Advance the one rule: lit blocks are held, blocks that lost their light for
 * DECAY_DELAY seconds crack along their edge and fall away into dust.
 * `onDust(x, y)` is called when a block finally gives way.
 */
export function updateBlocks(world, now, dt, onDust) {
  const { tiles, light, lastLit, peak, crack } = world; const n = tiles.length;
  for (let i = 0; i < n; i++) {
    const id = tiles[i]; if (id === B.AIR) continue;
    const l = light[i];
    if (l > 0) {
      lastLit[i] = now; if (l > peak[i]) peak[i] = l;
      crack[i] = 0; continue;
    }
    const stamp = lastLit[i]; if (stamp <= 0) continue;
    if (id === B.BEACON || id === B.BEDROCK) continue; // built things hold themselves
    // A brighter block sat closer to the light: it is the last of its edge to go.
    const hold = DECAY_DELAY + peak[i] * DECAY_PER_LEVEL; if (now - stamp <= hold) continue;
    crack[i] += dt / CRUMBLE_TIME;
    if (crack[i] >= 1) {
      const x = i % world.w;
      const y = (i - x) / world.w;
      tiles[i] = B.AIR; crack[i] = 0;
      lastLit[i] = 0; peak[i] = 0;
      if (onDust) onDust(x, y);
    }
  }
}

export function hardnessOf(id) {
  const info = BLOCKS[id]; return info ? info.hardness : Infinity;
}
