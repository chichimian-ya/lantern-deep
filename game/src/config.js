// config.js — palette, tuning constants and the block table every other module reads.
//
// The rule the whole game hangs on: a block is solid only while light holds it.
// When light leaves, a block holds for DECAY_DELAY seconds, cracks, then falls to dust.

export const TILE = 20;
export const VIEW_COLS = 64;
export const VIEW_ROWS = 36;
export const WORLD_W = 220;
export const WORLD_H = 140;

// light levels (0 is the blind dark)
export const LIGHT_LANTERN = 6;
export const LIGHT_PILLAR = 7;
export const LIGHT_BEACON = 9;
export const LIGHT_MAX = 9;

// sky ambient: the crust is held by daylight, a little under it is not
export const SKY_LEVEL = 5;
export const SKY_FADE = 2;

// the twist
export const DECAY_DELAY = 6; // seconds a block stands after light leaves it
export const DECAY_PER_LEVEL = 0.12; // brighter blocks were, longer they hold
export const CRUMBLE_TIME = 0.7; // seconds from first crack to dust
export const DARK_LIMIT = 1.5; // seconds in the blind dark before it takes you

// interaction
export const REACH = 4.6;
export const PILLAR_COST = 1;
export const BEACON_REWARD = 3;
export const BEACON_TOUCH = 2.6; // close enough to touch, not pixel-perfect
export const SCORE_BEACON = 1000;
export const SCORE_DEPTH = 10;
export const DEPTH_BASELINE = 26; // depth 0 is this tile row

// bodies
export const MOVE_SPEED = 6.2;
export const JUMP_SPEED = 13.2;
export const GRAVITY = 46;
export const MAX_FALL = 28;
export const COYOTE_TIME = 0.1; // a jump still counts this long after leaving a ledge

export const COLORS = {
  skyTop: '#0b1020',
  skyMid: '#08101e',
  void: '#05070f',
  glow: '#ffd27a',
  glowHot: '#fff3c9',
  crystal: '#5ff5e0',
  danger: '#ff6b5a',
  text: '#e6ddc9',
  dim: '#7f8aa3',
  hud: '#ffd9a0',
  panel: 'rgba(6,9,17,0.72)',
};

export const B = {
  AIR: 0,
  DIRT: 1,
  STONE: 2,
  MOSS: 3,
  DEEP: 4,
  CRYSTAL: 5,
  PILLAR: 6,
  BEACON: 7,
  BEDROCK: 8,
};

// palette: [base, top highlight, bottom shadow, speckle]
export const BLOCKS = [
  null,
  { name: 'soil', hardness: 0.3, palette: ['#3b2e24', '#54402e', '#241a12', '#6b5236'] },
  { name: 'stone', hardness: 0.55, palette: ['#3f4859', '#525e72', '#252b38', '#616e83'] },
  { name: 'moss', hardness: 0.34, palette: ['#31463a', '#46604b', '#1c2a22', '#5b7a5a'] },
  { name: 'deep stone', hardness: 0.9, palette: ['#2b3346', '#3d4860', '#181d2b', '#4a5670'] },
  { name: 'crystal', hardness: 0.8, palette: ['#1e4d52', '#5ff5e0', '#123336', '#a9fff2'] },
  { name: 'lantern pillar', hardness: 1.1, palette: ['#463a28', '#ffd27a', '#241c12', '#ffe9b8'] },
  { name: 'beacon', hardness: Infinity, palette: ['#2b3550', '#5ff5e0', '#171c29', '#ffd27a'] },
  { name: 'bedrock', hardness: Infinity, palette: ['#151a24', '#202838', '#0a0d13', '#2b3446'] },
];

export function blockInfo(id) {
  return BLOCKS[id] || BLOCKS[1];
}
