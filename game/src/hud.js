// hud.js — three facts and nothing else: crystals in the pack, beacons lit, depth reached.
// Plus the title card that says the twist in one line, and the results card.

import { COLORS, SCORE_BEACON, SCORE_DEPTH, DARK_LIMIT } from './config.js';
import { FONT } from './render.js';

function label(ctx, text, x, y, size, color = COLORS.hud, align = 'left', glow = 10) {
  ctx.font = `${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(255,196,104,0.55)'; ctx.shadowBlur = glow;
  ctx.fillStyle = color; ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
}

export function scoreOf(state) {
  return state.beaconsLit * SCORE_BEACON + Math.floor(state.maxDepth) * SCORE_DEPTH;
}

export function drawHud(ctx, state, view) {
  const pad = 22; const top = 34;
  ctx.save();

  label(ctx, `✦ ${String(state.crystals).padStart(2, '0')}`, pad, top, 18, COLORS.crystal, 'left', 12);
  label(ctx, `▪ ${state.rubble}`, pad + 74, top, 18, '#9aa6bd', 'left', 4);

  const pips = state.world.beacons.map((b) => (b.lit ? '◈' : '◇')).join(' ');
  label(ctx, pips, view.w / 2, top, 20, COLORS.glow, 'center', 12);
  label(ctx, `BEACONS ${state.beaconsLit}/3`, view.w / 2, top + 20, 11, COLORS.dim, 'center', 0);

  label(ctx, `DEPTH ${String(Math.floor(state.maxDepth)).padStart(3, '0')}`, view.w - pad, top, 18, '#b9c6dd', 'right', 8);

  if (state.stage === 'play') {
    label(
      ctx,
      'A/D move   W jump   LMB dig   RMB place   F lantern pillar   R restart',
      view.w / 2,
      view.h - 18,
      11,
      'rgba(150,162,188,0.85)',
      'center',
      0,
    );
    // One line of direction for the first seconds, then the world speaks for itself.
    if (state.beaconsLit < 3 && state.time < 7) {
      ctx.globalAlpha = Math.min(1, (7 - state.time) / 1.2);
      label(ctx, 'wake the three dead beacons', view.w / 2, view.h * 0.24, 13, 'rgba(255,226,176,0.92)', 'center', 8);
      ctx.globalAlpha = 1;
    }
  }

  if (state.dark > 0.02 && state.stage === 'play') {
    const frac = Math.min(1, state.dark / DARK_LIMIT);
    const bw = 260;
    const bx = view.w / 2 - bw / 2;
    const by = view.h - 92; ctx.fillStyle = 'rgba(10,4,8,0.7)';
    ctx.fillRect(bx - 2, by - 2, bw + 4, 12);
    ctx.fillStyle = `rgba(255,86,72,${0.55 + 0.4 * Math.sin(state.time * 14)})`;
    ctx.fillRect(bx, by, bw * frac, 8);
    label(ctx, 'THE DARK IS SWALLOWING YOU', view.w / 2, by - 10, 12, COLORS.danger, 'center', 12);
  }

  if (state.toast) {
    const a = Math.min(1, state.toast.ttl * 1.6); ctx.globalAlpha = a;
    label(ctx, state.toast.text, view.w / 2, view.h * 0.3, 14, '#ffe9b0', 'center', 14);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

export function drawTitle(ctx, view, time, showPrompt) {
  const { w, h } = view; const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(4,6,13,0.26)');
  shade.addColorStop(0.52, 'rgba(4,6,13,0.5)');
  shade.addColorStop(1, 'rgba(3,5,10,0.93)'); ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  const size = Math.min(78, Math.round(w * 0.062));
  label(ctx, 'LANTERN DEEP', w / 2, h * 0.3, size, '#ffe6b0', 'center', 26);
  label(ctx, '灯  渊', w / 2, h * 0.3 + 30, 15, 'rgba(255,210,122,0.6)', 'center', 10);

  label(ctx, 'Blocks are solid only while light holds them.', w / 2, h * 0.44, 20, COLORS.text, 'center', 6);
  label(
    ctx,
    'Six seconds after your lamp moves on, the tunnel behind you falls to dust.',
    w / 2,
    h * 0.44 + 28,
    13,
    'rgba(163,173,196,0.9)',
    'center',
    0,
  );

  label(
    ctx,
    'dig down · carry the lamp · set lantern pillars · wake three dead beacons',
    w / 2,
    h * 0.44 + 56,
    12,
    'rgba(120,132,158,0.85)',
    'center',
    0,
  );

  if (showPrompt) {
    ctx.globalAlpha = 0.45 + 0.45 * Math.sin(time * 3);
    label(ctx, 'PRESS ANY KEY', w / 2, h * 0.66, 16, '#ffe0a3', 'center', 14);
    ctx.globalAlpha = 1;
  }

  label(ctx, 'A/D move    W jump    LMB dig    RMB place    F lantern pillar', w / 2, h - 52, 12, 'rgba(140,152,178,0.85)', 'center', 0);
  label(ctx, `seed ${new URLSearchParams(location.search).get('seed') || 7}`, w - 22, h - 22, 11, 'rgba(90,100,122,0.8)', 'right', 0);
}

export function drawOver(ctx, state, view) {
  const { w, h } = view; const fade = Math.min(1, state.overFade || 0);
  ctx.fillStyle = `rgba(3,5,10,${0.42 * fade + 0.14})`;
  ctx.fillRect(0, 0, w, h);

  const won = state.won;
  label(ctx, won ? 'ALL THREE BEACONS BURN' : 'THE DARK TOOK YOU', w / 2, h * 0.3, 30, won ? '#ffe6b0' : '#ff8d7c', 'center', 22);
  label(ctx, won ? 'the deep is lit again' : 'you went where the light could not follow', w / 2, h * 0.3 + 30, 13, 'rgba(165,175,196,0.85)', 'center', 0);

  label(ctx, String(scoreOf(state)), w / 2, h * 0.5, 64, '#ffe6b0', 'center', 30);
  label(ctx, 'SCORE', w / 2, h * 0.5 + 26, 12, 'rgba(150,160,182,0.85)', 'center', 0);

  label(ctx, `beacons ${state.beaconsLit} × ${SCORE_BEACON}`, w / 2, h * 0.5 + 62, 13, COLORS.dim, 'center', 0);
  label(ctx, `deepest ${Math.floor(state.maxDepth)} × ${SCORE_DEPTH}`, w / 2, h * 0.5 + 82, 13, COLORS.dim, 'center', 0);

  ctx.globalAlpha = 0.5 + 0.5 * Math.sin(state.time * 3);
  label(ctx, 'PRESS  R  TO  GO  BACK  DOWN', w / 2, h * 0.5 + 140, 15, '#ffe0a3', 'center', 14);
  ctx.globalAlpha = 1;
}
