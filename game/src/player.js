// player.js — the miner: a body that falls, walks and jumps against the blocks that are
// still solid, swings a pick at what is under the cursor, sets lantern pillars, wakes beacons.

import {
  B,
  MOVE_SPEED,
  JUMP_SPEED,
  GRAVITY,
  MAX_FALL,
  REACH,
  PILLAR_COST,
  BEACON_REWARD,
  BEACON_TOUCH,
  LIGHT_PILLAR,
  DEPTH_BASELINE,
  COYOTE_TIME,
} from './config.js';
import { tileAt, setTile, isSolidAt, hardnessOf, depthAt } from './world.js';
import { spawnDust } from './render.js';

export function createPlayer(world) {
  return {
    x: world.spawn.x,
    y: world.spawn.y,
    vx: 0,
    vy: 0,
    w: 0.7,
    h: 1.7,
    onGround: false,
    wasGround: false,
    face: 1,
    walk: 0,
    lampSwing: 0,
    justJumped: false,
    coyote: 0,
  };
}

export function bodyBlocked(world, x, feetY, w, h) {
  const hw = w / 2;
  const x0 = Math.floor(x - hw + 0.001); const x1 = Math.floor(x + hw - 0.001);
  const y0 = Math.floor(feetY - h + 0.001); const y1 = Math.floor(feetY - 0.001);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (isSolidAt(world, tx, ty)) return true;
    }
  }
  return false;
}

function moveX(world, p, dx) {
  const steps = Math.max(1, Math.ceil(Math.abs(dx) / 0.2));
  const part = dx / steps;
  for (let i = 0; i < steps; i++) {
    if (bodyBlocked(world, p.x + part, p.y, p.w, p.h)) {
      p.vx = 0; return;
    }
    p.x += part;
  }
}

function moveY(world, p, dy) {
  const steps = Math.max(1, Math.ceil(Math.abs(dy) / 0.2));
  const part = dy / steps;
  for (let i = 0; i < steps; i++) {
    if (bodyBlocked(world, p.x, p.y + part, p.w, p.h)) {
      if (part > 0) p.onGround = true; p.vy = 0;
      return;
    }
    p.y += part;
  }
  if (dy > 0) p.onGround = false;
}

export function updatePlayer(state, input, dt) {
  const { world, player: p } = state; const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  p.vx = dir * MOVE_SPEED; if (dir !== 0) p.face = dir;

  // Coyote time: a jump pressed just after stepping off a ledge still counts, so the
  // edge of a collapsing bridge does not eat the input.
  p.coyote = p.onGround ? COYOTE_TIME : Math.max(0, p.coyote - dt);
  if (input.jump && p.coyote > 0) {
    p.vy = -JUMP_SPEED; p.onGround = false; p.coyote = 0;
  }
  p.vy = Math.min(p.vy + GRAVITY * dt, MAX_FALL);

    moveX(world, p, p.vx * dt);
  const fallSpeed = p.vy;
  moveY(world, p, p.vy * dt);
  if (p.onGround && !p.wasGround && fallSpeed > 7) spawnDust(state, Math.floor(p.x), Math.floor(p.y), 0);
  p.wasGround = p.onGround;

  // If a block is put where the miner stands, step up out of it instead of sticking.
  let guard = 0;
  while (bodyBlocked(world, p.x, p.y, p.w, p.h) && guard++ < 6) {
    p.y -= 0.12;
  }

  p.x = Math.min(Math.max(p.x, p.w), world.w - p.w); if (p.onGround) p.walk += dt * Math.abs(p.vx) * 1.4;
  else p.walk += dt * 0.6; p.lampSwing += dt * (p.onGround ? 2.2 + Math.abs(p.vx) : 1.1);

  const depth = depthAt(world, p.x, p.y - p.h * 0.5); state.depth = Math.max(0, depth);
  if (state.depth > state.maxDepth) state.maxDepth = state.depth; state.depthMeters = Math.max(0, Math.round(p.y - DEPTH_BASELINE));
}

export function playerCenter(p) {
  return { x: p.x, y: p.y - p.h * 0.5 };
}

export function inReach(p, tx, ty) {
  const c = playerCenter(p); return Math.hypot(tx + 0.5 - c.x, ty + 0.5 - c.y) <= REACH;
}

export function miningTick(state, tx, ty, dt) {
  const world = state.world;
  if (!inReach(state.player, tx, ty)) {
    state.mine = null; return;
  }
  const id = tileAt(world, tx, ty);
  if (id === B.AIR) {
    state.mine = null; return;
  }
  const hardness = hardnessOf(id);
  if (!Number.isFinite(hardness)) {
    state.mine = { x: tx, y: ty, progress: 0 }; return;
  }
  if (!state.mine || state.mine.x !== tx || state.mine.y !== ty) {
    state.mine = { x: tx, y: ty, progress: 0 };
  }
  state.mine.progress += dt / hardness;
  if (state.mine.progress < 1) return;

  setTile(world, tx, ty, B.AIR); state.mine = null;
  spawnDust(state, tx, ty, id);
  if (id === B.CRYSTAL) {
    state.crystals += 1; state.toast = { text: '+1 CRYSTAL', ttl: 1.4 };
  } else {
    state.rubble += 1;
  }
}

function overlapsPlayer(p, tx, ty) {
  return tx + 1 > p.x - p.w / 2 && tx < p.x + p.w / 2 && ty + 1 > p.y - p.h && ty < p.y;
}

export function placeBlock(state, tx, ty) {
  const world = state.world;
  if (state.rubble <= 0) {
    state.toast = { text: 'NOTHING TO PLACE', ttl: 1.1 }; return false;
  }
  if (tileAt(world, tx, ty) !== B.AIR || !inReach(state.player, tx, ty)) return false; if (overlapsPlayer(state.player, tx, ty)) return false;
  setTile(world, tx, ty, B.STONE); world.gloom[ty * world.w + tx] = 0;
  state.rubble -= 1; return true;
}

export function placePillar(state, tx, ty) {
  const world = state.world;
  if (state.crystals < PILLAR_COST) {
    state.toast = { text: 'NEED 1 CRYSTAL', ttl: 1.2 }; return false;
  }
  if (tileAt(world, tx, ty) !== B.AIR || !inReach(state.player, tx, ty)) return false; if (overlapsPlayer(state.player, tx, ty)) return false;
  setTile(world, tx, ty, B.PILLAR); world.gloom[ty * world.w + tx] = 0;
  state.crystals -= PILLAR_COST; state.pillars.push({ x: tx + 0.5, y: ty + 0.5, level: LIGHT_PILLAR });
  state.toast = { text: 'LANTERN PILLAR SET', ttl: 1.6 }; return true;
}

export function touchBeacons(state) {
  const p = state.player; const c = playerCenter(p);
  for (const b of state.world.beacons) {
    if (b.lit) continue; if (Math.hypot(b.x + 0.5 - c.x, b.y + 0.5 - c.y) > BEACON_TOUCH) continue;
    b.lit = true; state.beaconsLit += 1;
    state.crystals += BEACON_REWARD; state.flash = 1;
    state.shake = 0.35;
    state.toast = { text: `BEACON ${state.beaconsLit}/3 LIT  +${BEACON_REWARD} CRYSTALS`, ttl: 3 };
    for (let i = 0; i < 4; i++) spawnDust(state, b.x + (i % 2), b.y, B.CRYSTAL);
  }
}
