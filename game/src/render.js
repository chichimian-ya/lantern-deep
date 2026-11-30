// render.js — everything the player sees: parallax rock, procedural tiles, the hard darkness
// outside the lamp, warm light bloom, dust motes and the miner who carries the lamp.

import { TILE, COLORS, B, BLOCKS } from './config.js';
import { hash2, mulberry32, clamp } from './random.js';

const TAU = Math.PI * 2;
export const FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

export function createRender() {
  return { atlas: null, lightSprite: null, glowSprite: null, coolSprite: null, shade: null, shadeCtx: null, size: { w: 0, h: 0 }, seed: -1 };
}

export function prepare(r, state, view) {
  if (!r.atlas || r.seed !== state.world.seed) {
    r.seed = state.world.seed; r.atlas = buildAtlas(r.seed);
    }
  r.lightSprite = r.lightSprite || buildRadial('255,240,205'); r.glowSprite = r.glowSprite || buildRadial('255,206,120');
  r.coolSprite = r.coolSprite || buildRadial('95,245,224');
  if (!r.shade || r.size.w !== view.w || r.size.h !== view.h) {
    r.shade = document.createElement('canvas'); r.shade.width = Math.max(1, view.w);
    r.shade.height = Math.max(1, view.h); r.shadeCtx = r.shade.getContext('2d');
    r.size = { w: view.w, h: view.h };
  }
}

function buildRadial(rgb) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, `rgba(${rgb},0.95)`);
  grd.addColorStop(0.4, `rgba(${rgb},0.35)`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return c;
}

function buildAtlas(seed) {
  const atlas = [];
  for (let id = 1; id < BLOCKS.length; id++) {
    const pal = BLOCKS[id].palette; atlas[id] = [];
    for (let v = 0; v < 4; v++) {
      const c = document.createElement('canvas'); c.width = c.height = TILE;
      const g = c.getContext('2d'); const rng = mulberry32(Math.floor(hash2(id, v, seed) * 4294967296));
      g.fillStyle = pal[0]; g.fillRect(0, 0, TILE, TILE);
      g.fillStyle = pal[3];
      for (let i = 0; i < 7; i++) {
        g.globalAlpha = 0.18 + rng() * 0.3; g.fillRect((rng() * (TILE - 2)) | 0, (rng() * (TILE - 2)) | 0, 2, 2);
      }
      g.globalAlpha = 1; g.fillStyle = pal[1];
      g.fillRect(0, 0, TILE, 2); g.fillStyle = pal[2];
      g.fillRect(0, TILE - 2, TILE, 2); g.fillRect(TILE - 2, 0, 2, TILE);
      atlas[id].push(c);
    }
  }
  return atlas;
}

function bounds(state, view, pad) {
  const world = state.world; const cam = state.cam;
  return {
    x0: Math.max(0, Math.floor(cam.px / TILE) - pad),
    x1: Math.min(world.w - 1, Math.ceil((cam.px + view.w) / TILE) + pad),
    y0: Math.max(0, Math.floor(cam.py / TILE) - pad),
    y1: Math.min(world.h - 1, Math.ceil((cam.py + view.h) / TILE) + pad),
  };
}

export function draw(ctx, state, view, r) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); drawBackground(ctx, state, view, r);
  drawTiles(ctx, state, view, r); drawDarkness(ctx, state, view, r);
  drawMiner(ctx, state); drawDust(ctx, state, view);
  drawLight(ctx, state, view, r); drawTarget(ctx, state);
  drawVignette(ctx, view, state);
}

function drawBackground(ctx, state, view, r) {
  const { w, h } = view; const grd = ctx.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, COLORS.skyTop); grd.addColorStop(0.55, COLORS.skyMid);
  grd.addColorStop(1, COLORS.void);   ctx.fillStyle = grd;
  ctx.fillRect(0, 0, w, h);
  const moon = clamp(1 - state.cam.py / 520, 0, 1);
  if (moon > 0.02) {
    const mx = w * 0.2; const my = h * 0.24;
    const halo = ctx.createRadialGradient(mx, my, 0, mx, my, 230);
    halo.addColorStop(0, `rgba(190,215,255,${0.3 * moon})`);
    halo.addColorStop(0.14, `rgba(150,182,238,${0.12 * moon})`);
    halo.addColorStop(1, 'rgba(120,160,220,0)'); ctx.fillStyle = halo;
    ctx.fillRect(mx - 240, my - 240, 480, 480);
    ctx.fillStyle = `rgba(222,233,255,${0.82 * moon})`;
    ctx.beginPath(); ctx.arc(mx, my, 24, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(120,142,186,${0.3 * moon})`;
    ctx.beginPath(); ctx.arc(mx - 8, my - 6, 7, 0, TAU);
    ctx.arc(mx + 8, my + 7, 4.5, 0, TAU); ctx.fill();
  }
  const layers = [
    [0.07, 44, 0.46, '#111e35'],
    [0.16, 62, 0.6, '#0b1528'],
    [0.3, 86, 0.78, '#070d1a'],
  ];
  for (let li = 0; li < 3; li++) {
    const [f, amp, base, col] = layers[li]; const off = state.cam.px * f;
    const rise = state.cam.py * f * 0.55; ctx.beginPath(); ctx.moveTo(-2, h + 2);
    for (let x = 0; x <= w + 16; x += 16) {
      const u = (x + off) * 0.006;
      ctx.lineTo(x, h * base - rise + Math.sin(u * 2.3 + li * 7) * amp * 0.4 + Math.sin(u * 5.9 + li * 2.1) * amp * 0.2);
    }
    ctx.lineTo(w + 2, h + 2); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  }
}

function drawTiles(ctx, state, view, r) {
  const world = state.world; const { x0, x1, y0, y1 } = bounds(state, view, 1);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const i = ty * world.w + tx; const id = world.tiles[i];
      if (id === B.AIR) continue; const sx = Math.round(tx * TILE - state.cam.px);
      const sy = Math.round(ty * TILE - state.cam.py); const crack = world.crack[i];
      if (crack > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.sin(crack * 22 + state.time * 7);
      ctx.drawImage(r.atlas[id][(hash2(tx, ty, world.seed) * 4) | 0], sx, sy); ctx.globalAlpha = 1;
            if (crack <= 0) continue;
      // The tile heats up before it lets go, so a collapsing deck reads at a glance.
      ctx.fillStyle = `rgba(255,150,86,${0.03 + crack * 0.13})`;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.strokeStyle = `rgba(255,190,120,${0.2 + crack * 0.6})`;
      ctx.lineWidth = 1 + crack * 1.5; ctx.beginPath(); ctx.moveTo(sx + 3, sy + 2);
      ctx.lineTo(sx + 11, sy + 9); ctx.lineTo(sx + 7, sy + 18); ctx.moveTo(sx + 11, sy + 9); ctx.lineTo(sx + 18, sy + 6);
      ctx.stroke();
    }
  }
}

function drawDarkness(ctx, state, view, r) {
  const g = r.shadeCtx; const world = state.world;
  const cam = state.cam; g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, view.w, view.h);
  g.fillStyle = 'rgba(4,7,15,0.84)'; g.fillRect(0, 0, view.w, view.h);
  g.globalCompositeOperation = 'destination-out'; const { x0, x1, y0, y1 } = bounds(state, view, 2);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const level = world.light[ty * world.w + tx]; if (level === 0) continue;
      const rad = TILE * (1.15 + level * 0.16);
      g.globalAlpha = Math.pow(level / 9, 0.75) * 0.92;
      g.drawImage(r.lightSprite, tx * TILE + TILE / 2 - cam.px - rad, ty * TILE + TILE / 2 - cam.py - rad, rad * 2, rad * 2);
    }
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  ctx.drawImage(r.shade, 0, 0);
}

function drawLight(ctx, state, view, r) {
  const world = state.world; const cam = state.cam;
  ctx.globalCompositeOperation = 'lighter';
  const bloom = (wx, wy, radius, sprite, alpha) => {
    const x = wx * TILE - cam.px; const y = wy * TILE - cam.py;
    if (x < -radius || y < -radius || x > view.w + radius || y > view.h + radius) return;
    ctx.globalAlpha = alpha; ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  };
  for (const pillar of state.pillars) bloom(pillar.x, pillar.y, 130, r.glowSprite, 0.4); for (const lamp of world.lamps) bloom(lamp.x, lamp.y, 190, r.glowSprite, 0.42);
  bloom(state.player.x, state.player.y - state.player.h * 0.55, 160, r.glowSprite, 0.4);
  for (const b of world.beacons) bloom(b.x + 0.5, b.y + 0.5, b.lit ? 190 : 40, b.lit ? r.glowSprite : r.coolSprite, b.lit ? 0.45 : 0.1);
  const { x0, x1, y0, y1 } = bounds(state, view, 1);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const id = world.tiles[ty * world.w + tx]; const lit = world.light[ty * world.w + tx];
      if (id === B.CRYSTAL && lit > 0) bloom(tx + 0.5, ty + 0.5, 18 + lit * 3, r.coolSprite, 0.16 + lit * 0.03);
      else if (id === B.PILLAR) bloom(tx + 0.5, ty + 0.5, 90, r.glowSprite, 0.4);
      // A block that has lost its light burns at the cracks for a moment before it goes:
      // the only thing you can see of the tunnel collapsing behind you.
      const cracking = world.crack[ty * world.w + tx]; if (cracking > 0) bloom(tx + 0.5, ty + 0.5, 30, r.glowSprite, 0.1 + cracking * 0.18);
    }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

function drawMiner(ctx, state) {
  const p = state.player; const h = p.h * TILE;
  const step = p.onGround ? Math.sin(p.walk * 9) * 3.5 : 1.5; const sw = Math.sin(p.lampSwing) * 0.28;
  const lx = p.face * 9 + Math.sin(sw) * 8; const ly = 24 + Math.cos(sw) * 8;
  ctx.save(); ctx.translate(p.x * TILE - state.cam.px, p.y * TILE - state.cam.py - h + (p.onGround ? Math.sin(p.walk * 6) * 1.2 : 0));
  ctx.fillStyle = 'rgba(5,7,14,0.4)'; ctx.beginPath();
  ctx.ellipse(0, h + 1, 10, 3, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#101828'; ctx.fillRect(-6, h - 12 + step * 0.3, 5, 12);
  ctx.fillRect(1, h - 12 - step * 0.3, 5, 12); ctx.fillStyle = '#1e2942'; ctx.fillRect(-8, 8, 16, h - 19); ctx.fillStyle = '#2a3754';
  ctx.fillRect(-6, 10, 12, 10); ctx.fillStyle = '#c69468'; ctx.fillRect(-5, -3, 10, 11); ctx.fillStyle = '#15203a';
  ctx.fillRect(-7, -9, 14, 6); ctx.fillStyle = '#ffd27a'; ctx.fillRect(p.face * 4 - 1.5, -5, 3, 3); ctx.strokeStyle = '#3a3325';
  ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(p.face * 9, 15); ctx.lineTo(lx, ly);
  ctx.stroke(); ctx.fillStyle = '#5a4526'; ctx.fillRect(lx - 4, ly - 2, 8, 9); ctx.fillStyle = '#fff0bd';
  ctx.fillRect(lx - 2.5, ly, 5, 5); ctx.restore();
}

export function spawnDust(state, tx, ty, id) {
  const rng = state.rng; const n = id === B.CRYSTAL ? 9 : 5;
  for (let i = 0; i < n; i++) {
    state.dust.push({
      x: tx * TILE + TILE * (0.25 + rng() * 0.5), y: ty * TILE + TILE * (0.25 + rng() * 0.5),
      vx: (rng() - 0.5) * 26, vy: -8 - rng() * 26, life: 0.9 + rng() * 1.4, max: 2.3,
      size: 1 + rng() * 2, cool: id === B.CRYSTAL,
    });
  }
  if (state.dust.length > 260) state.dust.splice(0, state.dust.length - 260);
}

export function updateDust(state, dt, view) {
  const rng = state.rng; state.moteTimer = (state.moteTimer || 0) + dt;
  while (state.moteTimer > 0.06) {
    state.moteTimer -= 0.06;
    state.dust.push({
      x: state.cam.px + rng() * view.w, y: state.cam.py + view.h * (0.55 + rng() * 0.5),
      vx: (rng() - 0.5) * 8, vy: -7 - rng() * 15, life: 2.5 + rng() * 3, max: 5.5,
      size: 0.8 + rng() * 1.6, cool: false,
    });
  }
  const kept = [];
  for (const p of state.dust) {
    p.life -= dt; if (p.life <= 0) continue;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.98; kept.push(p);
  }
  state.dust = kept; if (state.dust.length > 320) state.dust.splice(0, state.dust.length - 320);
}

function drawDust(ctx, state, view) {
  ctx.globalCompositeOperation = 'lighter';
  for (const p of state.dust) {
    const a = clamp(p.life / p.max, 0, 1) * 0.55;
    const x = p.x - state.cam.px; const y = p.y - state.cam.py;
    if (a <= 0.01 || x < -8 || y < -8 || x > view.w + 8 || y > view.h + 8) continue;
    ctx.fillStyle = p.cool ? `rgba(120,255,235,${a})` : `rgba(255,214,150,${a * 0.8})`; ctx.fillRect(x, y, p.size, p.size);
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawTarget(ctx, state) {
  const tile = state.mine || state.hover; if (!tile) return;
  const x = tile.x * TILE - state.cam.px; const y = tile.y * TILE - state.cam.py;
  ctx.strokeStyle = 'rgba(255,210,122,0.65)'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
  if (!state.mine || state.mine.progress <= 0) return; ctx.strokeStyle = 'rgba(255,245,210,0.95)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x + TILE / 2, y + TILE / 2, TILE * 0.62, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, state.mine.progress));
  ctx.stroke();
}

function drawVignette(ctx, view, state) {
  const grd = ctx.createRadialGradient(view.w / 2, view.h / 2, view.h * 0.35, view.w / 2, view.h / 2, view.h * 0.95);
  grd.addColorStop(0, 'rgba(3,5,11,0)'); grd.addColorStop(1, 'rgba(3,5,11,0.75)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, view.w, view.h);
    if (state.dark > 0.05) {
    ctx.fillStyle = `rgba(120,14,20,${Math.min(0.3, (state.dark / 1.5) * 0.3)})`;
    ctx.fillRect(0, 0, view.w, view.h);
  }
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,214,150,${state.flash * 0.16})`;
    ctx.fillRect(0, 0, view.w, view.h);
  }
}
