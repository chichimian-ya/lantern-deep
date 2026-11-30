// shots.js — the ?shot= stages. Each one sculpts a deterministic slice of the seeded world,
// places the miner, and hands main.js a frame count to step before the screenshot is stable.

import { B, TILE } from './config.js';
import { setTile } from './world.js';
import { spawnDust } from './render.js';

function clampCam(state, view) {
  const maxX = Math.max(0, state.world.w * TILE - view.w); const maxY = Math.max(0, state.world.h * TILE - view.h);
  state.cam.px = Math.min(maxX, Math.max(0, state.cam.px)); state.cam.py = Math.min(maxY, Math.max(0, state.cam.py));
  state.cam.x = state.cam.px / TILE;
  state.cam.y = state.cam.py / TILE;
}

function carve(state, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) setTile(state.world, x, y, B.AIR);
  }
}

function fill(state, x0, y0, x1, y1, id) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) setTile(state.world, x, y, id);
  }
}

function stand(state, tx, feetY, face) {
  const p = state.player; p.x = tx + 0.5;
  p.y = feetY; p.vx = 0;
  p.vy = 0; p.onGround = true;
  p.face = face; p.walk = 0.4;
}

function lookAt(state, view, tx, ty, offX = 0.5, offY = 0.55) {
  state.cam.px = tx * TILE - view.w * offX; state.cam.py = ty * TILE - view.h * offY;
}

function setDecay(state, tx, ty, crack, behind) {
  const world = state.world; if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) return;
  const i = ty * world.w + tx; world.crack[i] = crack;
  world.lastLit[i] = state.time - behind; world.peak[i] = 0;
}

// ---------------------------------------------------------------- stages

export function setupShot(state, kind, view) {
  if (kind === 'title') return titleShot(state, view); if (kind === 'build') return buildShot(state, view);
  if (kind === 'fail') return failShot(state, view); return playShot(state, view);
}

function titleShot(state, view) {
  state.stage = 'title'; const p = state.player;
  lookAt(state, view, p.x + 1, p.y, 0.64, 0.8);
  // above the world is sky: let the title camera look past the top edge
  state.cam.py = Math.min(Math.max(state.cam.py, -view.h * 0.5), state.world.h * TILE - view.h);
  state.cam.x = state.cam.px / TILE;
  state.cam.y = state.cam.py / TILE;
  // a little crystal light in the mouth of the shaft, so the title frame has a second glow
  const sx = state.world.shaft.x; const sy = state.world.shaft.y;
  setTile(state.world, sx, sy + 2, B.CRYSTAL); setTile(state.world, sx + 1, sy + 3, B.CRYSTAL);
  state.cam.px = Math.min(Math.max(state.cam.px, 0), state.world.w * TILE - view.w);
  state.camLock = true;
  return {
    frames: 90,
    input: {},
    tick: (s) => {
      if (s.dust.length < 90) spawnDust(s, sx, sy + 1, 0);
    },
  };
}

function playShot(state, view) {
  state.stage = 'play';
  const world = state.world;
  const floor = 64;
  carve(state, 92, floor - 9, 148, floor - 1);
  fill(state, 92, floor, 107, floor, B.DEEP);
  fill(state, 132, floor, 148, floor, B.DEEP);
  carve(state, 108, floor, 131, floor + 16);
  fill(state, 108, floor + 16, 131, floor + 16, B.DEEP);
  // the deck: two rows thick over the drop, whole under the lamp, cracking past it
  for (let x = 106; x <= 121; x++) {
    setTile(world, x, floor, B.STONE);
    setTile(world, x, floor + 1, B.STONE);
  }
  for (let x = 111; x <= 115; x++) {
    setDecay(state, x, floor, 0.05 + (x - 111) * 0.06, 6.3);
    setDecay(state, x, floor + 1, 0.02 + (x - 111) * 0.05, 6.3);
  }
  for (let x = 118; x <= 121; x++) {
    setDecay(state, x, floor, 0.5 + (x - 118) * 0.07, 6.6);
    setDecay(state, x, floor + 1, 0.45 + (x - 118) * 0.07, 6.6);
  }
  // the far lip is already letting go, so the gap reads as a collapse, not a hole
  for (let x = 122; x <= 124; x++) setDecay(state, x, floor, 0.62 + (x - 122) * 0.09, 6.8);
  setTile(world, 116, floor, B.AIR);
  setTile(world, 117, floor, B.AIR);
  setTile(world, 116, floor + 1, B.AIR);
  setTile(world, 117, floor + 1, B.AIR);
  // a lantern pillar abandoned down in the chasm, so the drop has a bottom
  fill(state, 116, floor + 8, 120, floor + 8, B.DEEP);
  setTile(world, 118, floor + 7, B.PILLAR);
  state.pillars.push({ x: 118.5, y: floor + 7.5, level: 7 });
  for (const p of [[120, floor + 4], [116, floor + 9], [123, floor + 10], [114, floor + 6], [101, floor - 1]]) {
    if (p[1] === floor - 1) {
      setTile(world, p[0], p[1], B.PILLAR);
      state.pillars.push({ x: p[0] + 0.5, y: p[1] + 0.5, level: 7 });
    } else setTile(world, p[0], p[1], B.CRYSTAL);
  }
  for (const p of [[107, floor - 6], [103, floor - 5], [111, floor - 8]]) setTile(world, p[0], p[1], B.CRYSTAL);
  stand(state, 105, floor, 1);
  state.crystals = 3;
  state.rubble = 5;
  lookAt(state, view, 112, floor - 2, 0.46, 0.6);
  clampCam(state, view);
  state.camLock = true;
  return {
    frames: 30,
    input: {},
    tick: (s, f) => {
      if (f % 2 === 0) spawnDust(s, 112 + ((f * 3) % 9), floor, 0);
      if (f % 3 === 0) spawnDust(s, 116 + (f % 2), floor + 3, 0);
    },
  };
}

function buildShot(state, view) {
  state.stage = 'play';
  const world = state.world; const floor = 52;
  carve(state, 96, floor - 11, 140, floor - 1); fill(state, 96, floor, 140, floor, B.DEEP);
  carve(state, 116, floor, 126, floor + 10);

  for (let x = 104; x <= 115; x++) setTile(world, x, floor - 1, B.STONE); setTile(world, 106, floor - 2, B.PILLAR);
  state.pillars.push({ x: 106.5, y: floor - 1.5, level: 7 }); setTile(world, 112, floor - 2, B.PILLAR);
  state.pillars.push({ x: 112.5, y: floor - 1.5, level: 7 });

  for (const [cx, cy] of [[101, floor - 8], [108, floor - 9], [113, floor - 7], [120, floor - 6], [124, floor - 4], [98, floor - 4]]) {
    setTile(world, cx, cy, B.CRYSTAL);
  }
  for (let x = 97; x <= 139; x++) {
    if (x > 116 && x < 126) continue; if (state.rng() < 0.18) setTile(world, x, floor - 1, B.CRYSTAL);
  }

  stand(state, 110, floor, 1); state.rubble = 6;
  state.crystals = 3; lookAt(state, view, 111, floor - 5, 0.46, 0.58);
  clampCam(state, view);
  state.camLock = true;

  return {
    frames: 40,
    input: {},
    tick: (s, f) => {
      if (s.dust.length < 70) spawnDust(s, 109 + (f % 4), floor - 1, 0);
    },
  };
}

function failShot(state, view) {
  const world = state.world; const floor = 100;
  carve(state, 100, floor - 8, 124, floor - 1); fill(state, 100, floor, 124, floor, B.DEEP);
  for (let x = 102; x <= 122; x++) {
    for (let y = floor - 7; y < floor; y++) {
      const i = y * world.w + x; if (world.tiles[i] === B.AIR) world.gloom[i] = 1;
    }
  }
  for (let x = 103; x <= 121; x++) {
    for (let y = floor - 1; y < floor; y++) {
      if (state.rng() < 0.35) setDecay(state, x, y, 0.5 + state.rng() * 0.5, 7);
    }
  }
  stand(state, 112, floor, 1); state.stage = 'over';
  state.dead = true; state.dark = 1.5;
  state.overFade = 1; state.maxDepth = 74;
  state.beaconsLit = 1; state.crystals = 2;
  state.rubble = 4; lookAt(state, view, 112, floor - 4, 0.5, 0.6);
  clampCam(state, view);
  state.camLock = true;
  for (let i = 0; i < 26; i++) spawnDust(state, 104 + (i % 16), floor - 1 - (i % 3), 0);

  return {
    frames: 18,
    input: {},
    tick: (s, f) => {
      if (f % 3 === 0) spawnDust(s, 106 + (f % 12), floor - 1, 0);
    },
  };
}
