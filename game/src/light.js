// light.js — the brightness field the world's solidity reads.
//
// One breadth-first flood fills every reachable tile with a light level: the carried
// lantern, each lantern pillar and each lit beacon are the sources. Light fades one
// level per air tile; rock takes the glow on its face but does not pass it on, so a
// wall stops the lamp dead. Gloom pockets swallow light whole: walk in and you are blind.

import { B, LIGHT_MAX, SKY_LEVEL, SKY_FADE } from './config.js';

export function computeLight(world, sources) {
  const { w, h, tiles, light, gloom } = world;
  light.fill(0);
  // Sky ambient: the crust is still held by daylight, the deep is not. It fades out two
  // blocks under the surface, so the first tunnel you cut is already the first dark place.
  for (let x = 0; x < w; x++) {
    const top = world.surface[x];
    for (let y = Math.max(0, top - SKY_FADE); y <= Math.min(h - 1, top + SKY_FADE); y++) {
      const level = y <= top ? SKY_LEVEL : y === top + 1 ? 2 : 1;
      if (!gloom[y * w + x]) light[y * w + x] = level;
    }
  }
  const queue = new Int32Array(w * h * 5);
  let head = 0;
  let tail = 0;

  for (let s = 0; s < sources.length; s++) {
    const src = sources[s];
    const x = Math.floor(src.x);
    const y = Math.floor(src.y);
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const i = y * w + x;
    if (gloom[i]) continue;
    if (light[i] >= src.level) continue;
    light[i] = Math.min(src.level, LIGHT_MAX);
    queue[tail++] = i;
  }

  while (head < tail) {
    const i = queue[head++];
    const level = light[i];
    if (level <= 1) continue;
    const x = i % w;
    const y = (i - x) / w;
    const next = level - 1;
    for (let d = 0; d < 4; d++) {
      const nx = x + (d === 0 ? -1 : d === 1 ? 1 : 0);
      const ny = y + (d === 2 ? -1 : d === 3 ? 1 : 0);
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (light[ni] >= next) continue;
      if (gloom[ni] && tiles[ni] === B.AIR) continue;
      light[ni] = next;
      // Rock takes the light but stops it.
      if (tiles[ni] !== B.AIR) continue;
      queue[tail++] = ni;
    }
  }
  return light;
}

export function lightAt(world, x, y) {
  if (x < 0 || y < 0 || x >= world.w || y >= world.h) return 0;
  return world.light[(y | 0) * world.w + (x | 0)];
}

export function isDark(world, x, y) {
  return lightAt(world, x, y) === 0;
}
