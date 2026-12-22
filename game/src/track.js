// track.js — builds the Neon Ridge mountain circuit: curves, hills, scenery,
// item-box rows, start/finish arch and the shortcut gravel cut.
import { SEG_LEN, RUMBLE, seededRandom } from './config.js';

export const SCENERY_KINDS = ['pine', 'lantern', 'sign', 'rock', 'pagoda', 'banner'];
const SIGN_WORDS = ['NEON RIDGE', 'DRIFT!', 'LAP 3', 'RAMEN 24H', 'GO GO', 'SUMMIT', 'KART GP', 'BOOST'];

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { world: { x: 0, y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    sprites: [],
    cars: [],
    items: [],
    fog: 0,
    clip: 0,
    looped: false,
    color: Math.floor(n / RUMBLE) % 2,
  });
}

function addRoad(segments, enter, hold, leave, curve, dy) {
  const startY = lastY(segments);
  const endY = startY + dy * SEG_LEN;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    addSegment(segments, curve * (n / enter), startY + (endY - startY) * (n / total));
  }
  for (let n = 0; n < hold; n++) {
    addSegment(segments, curve, startY + (endY - startY) * ((enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    addSegment(segments, curve * (1 - n / leave), startY + (endY - startY) * ((enter + hold + n) / total));
  }
}

export function buildTrack(seed = 20261223) {
  const rand = seededRandom(seed);
  const segments = [];
  // Start straight under the arch, then a tour of the ridge: hairpins,
  // a lantern slalom, the pagoda climb, a downhill sweeper and the
  // shortcut cut across the gravel shoulder before the finish straight.
  addRoad(segments, 12, 12, 12, 0, 0);
  addRoad(segments, 18, 18, 18, 2.2, 6);
  addRoad(segments, 14, 14, 14, -3.4, -4);
  addRoad(segments, 20, 20, 20, 0, 14);
  addRoad(segments, 16, 16, 16, 4.6, -8);
  addRoad(segments, 12, 12, 12, -2.0, 0);
  addRoad(segments, 22, 22, 22, -5.2, 18);
  addRoad(segments, 16, 16, 16, 3.0, -16);
  addRoad(segments, 14, 14, 14, 0, -4);
  addRoad(segments, 18, 18, 18, 5.6, 6);
  addRoad(segments, 20, 20, 20, -4.2, -8);
  addRoad(segments, 16, 16, 16, 0, 10);
  addRoad(segments, 14, 14, 14, 2.6, -12);
  addRoad(segments, 24, 24, 24, 0, -2);

  // Close the loop smoothly back to the start height.
  const total = segments.length;
  for (let n = 0; n < total; n++) {
    const seg = segments[n];
    const t = n / total;
    const base = seg.p1.world.y;
    seg.p1.world.y = base * (1 - t * t * 0.0); // heights already return near zero
  }
  segments[total - 1].p2.world.y = 0;

  decorate(segments, rand);
  placeItems(segments);
  const trackLength = total * SEG_LEN;
  return { segments, trackLength, startIndex: 22, finishIndex: 22 };
}

function decorate(segments, rand) {
  const total = segments.length;
  for (let n = 0; n < total; n += 2) {
    const seg = segments[n];
    const side = rand() > 0.5 ? 1 : -1;
    const roll = rand();
    let kind = 'pine';
    if (roll > 0.86) kind = 'sign';
    else if (roll > 0.72) kind = 'lantern';
    else if (roll > 0.64) kind = 'rock';
    seg.sprites.push({
      kind,
      offset: side * (2.1 + rand() * 2.6),
      scale: 0.8 + rand() * 0.9,
      word: SIGN_WORDS[Math.floor(rand() * SIGN_WORDS.length)],
      hue: Math.floor(rand() * 360),
    });
    if (rand() > 0.55) {
      seg.sprites.push({
        kind: rand() > 0.4 ? 'lantern' : 'pine',
        offset: -side * (2.0 + rand() * 1.8),
        scale: 0.7 + rand() * 0.7,
        word: '',
        hue: Math.floor(rand() * 360),
      });
    }
  }
  // Landmarks: pagoda on the climb, banner gates on the big curves,
  // and the start/finish arch the whole field crosses every lap.
  const at = (frac) => segments[Math.floor(total * frac) % total];
  at(0.30).sprites.push({ kind: 'pagoda', offset: -4.6, scale: 2.6, word: '', hue: 320 });
  at(0.68).sprites.push({ kind: 'pagoda', offset: 5.0, scale: 2.1, word: '', hue: 190 });
  for (const frac of [0.16, 0.44, 0.58, 0.82]) {
    at(frac).sprites.push({ kind: 'banner', offset: 0, scale: 1, word: 'NEON RIDGE GP', hue: 320 });
  }
  segments[22].sprites.push({ kind: 'arch', offset: 0, scale: 1, word: 'START · FINISH', hue: 45 });
  segments[23].sprites.push({ kind: 'archShadow', offset: 0, scale: 1, word: '', hue: 0 });
}

function placeItems(segments) {
  // Rows of three glowing item boxes across the road, spaced so a
  // trailing kart always has a comeback within reach.
  const total = segments.length;
  for (let n = 26; n < total - 8; n += 52) {
    for (const offset of [-0.55, 0, 0.55]) {
      segments[n].items.push({ offset, taken: false, respawn: 0, spin: (n + offset * 10) % 6.28 });
    }
  }
  // One last row on the finish straight, so the run at the arch
  // always has a ? box in frame.
  for (const offset of [-0.55, 0, 0.55]) {
    segments[total - 10].items.push({ offset, taken: false, respawn: 0, spin: offset * 10 % 6.28 });
  }
}

export function findSegment(segments, z) {
  const n = segments.length;
  return segments[Math.floor(z / SEG_LEN) % n];
}
export function segmentIndexAt(segments, z) {
  return Math.floor(z / SEG_LEN) % segments.length;
}
// Minimap outline: integrate heading from curvature once, normalise to a box.
export function minimapPoints(segments) {
  const pts = [];
  let angle = -Math.PI / 2;
  let x = 0;
  let y = 0;
  for (const seg of segments) {
    angle += seg.curve * 0.00045;
    x += Math.cos(angle);
    y += Math.sin(angle);
    pts.push({ x, y });
  }
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs); const maxX = Math.max(...xs);
  const minY = Math.min(...ys); const maxY = Math.max(...ys);
  const w = Math.max(1, maxX - minX); const h = Math.max(1, maxY - minY);
  return pts.map((p) => ({ x: (p.x - minX) / w, y: (p.y - minY) / h }));
}
