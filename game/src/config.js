// config.js — Neon Ridge Kart GP: canvas, road geometry, palette, roster.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const SEG_LEN = 200;
export const RUMBLE = 3;
export const ROAD_W = 2350;
export const LANES = 3;
export const DRAW_DIST = 96;
export const CAMERA_H = 1180;
export const CAMERA_DEPTH = 0.84;
export const PLAYER_Z = CAMERA_H * CAMERA_DEPTH;
export const CENTRIFUGAL = 0.31;
export const MAX_SPEED = SEG_LEN * 46;
export const TOTAL_LAPS = 3;
export const FOG_DENSITY = 4.6;

export const PALETTE = {
  skyTop: '#12082e', skyMid: '#3b1163', skyLow: '#b83a6e', horizon: '#ff9a5c',
  moon: '#fff3c4', mountainFar: '#2a1650', mountainNear: '#1b0f3a',
  grassA: '#123524', grassB: '#0e2c1e', roadA: '#3d3a52', roadB: '#35324a',
  rumbleA: '#ff2e88', rumbleB: '#f5f0ff', lane: '#ffe45c', edge: '#19e3ff',
  fog: '#57205f', ink: '#0b0620', paper: '#fff7e6',
};

export const RACERS = [
  { name: 'YOU', color: '#ffcf3f', suit: '#ff2e88', helmet: '#19e3ff', number: 7 },
  { name: 'MOMO', color: '#ff2e88', suit: '#ffe45c', helmet: '#ffffff', number: 3 },
  { name: 'KAI', color: '#19e3ff', suit: '#123a8f', helmet: '#ffcf3f', number: 5 },
  { name: 'PICO', color: '#7CFC6b', suit: '#0e5c3a', helmet: '#ff2e88', number: 9 },
  { name: 'SORA', color: '#9b6bff', suit: '#2a1650', helmet: '#19e3ff', number: 2 },
  { name: 'BENI', color: '#ff7a1a', suit: '#7a1e12', helmet: '#ffffff', number: 8 },
  { name: 'LULU', color: '#ff8fd6', suit: '#6e1450', helmet: '#ffe45c', number: 6 },
  { name: 'ORO', color: '#f5f0ff', suit: '#19a7c9', helmet: '#ff7a1a', number: 4 },
];

export const ITEMS = {
  chili: { label: 'CHILI BOOST', icon: '🌶', color: '#ff3b30', hint: 'SPACE: flame boost' },
  ink: { label: 'INK SPLASH', icon: '●', color: '#241447', hint: 'SPACE: spin rivals ahead' },
  magnet: { label: 'MAGNET PULL', icon: '◎', color: '#19e3ff', hint: 'SPACE: slingshot forward' },
};
export const ITEM_KEYS = Object.keys(ITEMS);

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
export function lerp(a, b, t) {
  return a + (b - a) * t;
}
export function overlap(x1, w1, x2, w2, percent = 1) {
  const half = percent / 2;
  return !(x1 + w1 * half < x2 - w2 * half || x1 - w1 * half > x2 + w2 * half);
}
export function fmtTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
export function seededRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
