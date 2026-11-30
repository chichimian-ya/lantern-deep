// main.js — the canvas, the input, the state machine (title / play / over) and the one
// fixed-order update every frame and every screenshot stage goes through.

import {
  TILE,
  DARK_LIMIT,
  LIGHT_LANTERN,
  LIGHT_BEACON,
} from './config.js';
import { mulberry32, clamp, seedFrom } from './random.js';
import { createWorld, updateBlocks } from './world.js';
import { computeLight, lightAt } from './light.js';
import {
  createPlayer,
  updatePlayer,
  miningTick,
  placeBlock,
  placePillar,
  touchBeacons,
  playerCenter,
  inReach,
} from './player.js';
import { createRender, prepare, draw, spawnDust, updateDust } from './render.js';
import { drawHud, drawTitle, drawOver } from './hud.js';
import { setupShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = seedFrom(params.get('seed') || 7);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const view = { w: 1280, h: 720 };
const render = createRender();

function resize() {
  view.w = Math.max(320, window.innerWidth); view.h = Math.max(240, window.innerHeight);
  canvas.width = view.w; canvas.height = view.h;
}

function sourcesOf(state) {
  const p = state.player; const sources = [{ x: p.x, y: p.y - p.h * 0.55, level: LIGHT_LANTERN }];
  for (const pillar of state.pillars) sources.push({ x: pillar.x, y: pillar.y, level: pillar.level });
  for (const lamp of state.world.lamps) sources.push(lamp);
  for (const b of state.world.beacons) {
    if (b.lit) sources.push({ x: b.x + 0.5, y: b.y + 0.5, level: LIGHT_BEACON });
  }
  return sources;
}

function updateCamera(state, view, dt, snap) {
  const p = state.player;
  const pxc = p.x * TILE - view.w / 2 + p.face * 34;
  const pyc = (p.y - p.h * 0.5) * TILE - view.h / 2;
  const maxX = Math.max(0, state.world.w * TILE - view.w); const maxY = Math.max(0, state.world.h * TILE - view.h);
  const tx = clamp(pxc, 0, maxX); const ty = clamp(pyc, 0, maxY);
  if (snap) {
    state.cam.px = tx; state.cam.py = ty;
  } else {
    const k = Math.min(1, dt * 7.5); state.cam.px += (tx - state.cam.px) * k;
    state.cam.py += (ty - state.cam.py) * k;
  }
  state.cam.x = state.cam.px / TILE;
  state.cam.y = state.cam.py / TILE;
}

function newState(seed, stage) {
  const world = createWorld(seed);
  const state = {
    seed,
    world,
    player: createPlayer(world),
    stage,
    time: 0,
    crystals: 0,
    rubble: 0,
    beaconsLit: 0,
    maxDepth: 0,
    depth: 0,
    depthMeters: 0,
    dark: 0,
    dead: false,
    won: false,
    overFade: 0,
    dust: [],
    pillars: [],
    mine: null,
    toast: null,
    flash: 0,
    shake: 0,
    hover: null,
    camLock: false,
    moteTimer: 0,
    cam: { x: 0, y: 0, px: 0, py: 0 },
    rng: mulberry32((seed ^ 0xbeef) >>> 0),
  }; computeLight(state.world, sourcesOf(state));
  updateCamera(state, view, 0, true); return state;
}

function step(state, dt, act) {
  state.time += dt; state.flash = Math.max(0, state.flash - dt * 2);
  state.shake = Math.max(0, state.shake - dt * 2);
  if (state.toast) {
    state.toast.ttl -= dt; if (state.toast.ttl <= 0) state.toast = null;
  }

  if (state.stage === 'play') {
    updatePlayer(state, act, dt); if (act.mine) miningTick(state, act.tx, act.ty, dt);
    else state.mine = null;
    if (act.place) {
      placeBlock(state, act.tx, act.ty); act.place = false;
    }
    if (act.pillar) {
      placePillar(state, act.tx, act.ty); act.pillar = false;
    }
    touchBeacons(state);
  } else {
    state.mine = null;
  }

  computeLight(state.world, sourcesOf(state)); updateBlocks(state.world, state.time, dt, (x, y) => spawnDust(state, x, y, 0));

  if (state.stage === 'play') {
    const c = playerCenter(state.player); if (lightAt(state.world, c.x, c.y) === 0) state.dark += dt;
    else state.dark = 0;
    if (state.dark >= DARK_LIMIT) {
      state.stage = 'over'; state.dead = true;
      state.overFade = 0; state.shake = 0.5;
    } else if (state.beaconsLit >= 3) {
      state.stage = 'over'; state.won = true;
      state.overFade = 0; state.flash = 1;
    }
  }
  if (state.stage === 'over') state.overFade = Math.min(1, state.overFade + dt * 1.5); updateDust(state, dt, view);
  if (!state.camLock) updateCamera(state, view, dt, false);
}

function renderAll() {
  prepare(render, state, view); ctx.save();
  if (state.shake > 0) {
    ctx.translate(Math.sin(state.time * 91) * state.shake * 9, Math.cos(state.time * 77) * state.shake * 9);
  }
  draw(ctx, state, view, render); ctx.restore();
  if (state.stage !== 'title') drawHud(ctx, state, view); if (state.stage === 'title') drawTitle(ctx, view, state.time, !shot);
  if (state.stage === 'over') drawOver(ctx, state, view);
}

// ---------------------------------------------------------------- input

const keys = new Set();
const pointer = { x: 0, y: 0 };
const input = { left: false, right: false, jump: false, mine: false, place: false, pillar: false, tx: 0, ty: 0 };

function readInput(state, act) {
  act.left = keys.has('KeyA') || keys.has('ArrowLeft'); act.right = keys.has('KeyD') || keys.has('ArrowRight');
  act.jump = keys.has('KeyW') || keys.has('Space') || keys.has('ArrowUp');
  act.tx = Math.floor((pointer.x + state.cam.px) / TILE);
  act.ty = Math.floor((pointer.y + state.cam.py) / TILE);
  state.hover = inReach(state.player, act.tx, act.ty) ? { x: act.tx, y: act.ty } : null;
}

function startRun() {
  state = newState(seed, 'play'); input.mine = false;
  input.place = false; input.pillar = false;
}

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  if (shot) return;
  if (state.stage === 'title') {
    startRun(); return;
  }
  // R restarts a run already in progress, not only the results card.
  if (e.code === 'KeyR' && (state.stage === 'play' || state.stage === 'over')) {
    startRun(); return;
  }
  keys.add(e.code); if (e.code === 'KeyF' && state.stage === 'play') input.pillar = true;
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousemove', (e) => {
  pointer.x = e.clientX; pointer.y = e.clientY;
});
canvas.addEventListener('mousedown', (e) => {
  if (shot) return;
  if (state.stage === 'title') {
    startRun(); return;
  }
  if (state.stage !== 'play') return; if (e.button === 0) input.mine = true;
  if (e.button === 2) input.place = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) input.mine = false;
});
window.addEventListener('resize', () => {
  resize(); updateCamera(state, view, 0, true);
});

// ---------------------------------------------------------------- boot

resize();

let state = newState(seed, 'title');

if (shot) {
  const script = setupShot(state, shot, view);
    for (let f = 0; f < script.frames; f++) {
    step(state, 1 / 60, script.input || {});
    if (script.tick) script.tick(state, f);
  }
  // The scene is frozen after the fixed steps; keep painting it so a browser (and a headless
  // screenshot) always has a composited frame, and flag it ready after the first paint.
  const paint = () => {
    renderAll();
    window.__shotReady = true;
    requestAnimationFrame(paint);
  };
  requestAnimationFrame(paint);
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now; if (state.stage === 'play' || state.stage === 'over') readInput(state, input);
    step(state, dt, input); if (state.stage === 'over' && !state.won && scoreOf(state) < 0) state.score = 0;
    renderAll(); requestAnimationFrame(frame);
  }; requestAnimationFrame(frame);
}
