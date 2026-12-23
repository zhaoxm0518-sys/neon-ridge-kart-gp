// main.js — boots Neon Ridge Kart GP, runs the frame loop, wires input
// and audio to the race state, and parks deterministic screenshot scenes.
import { SEG_LEN, MAX_SPEED, seededRandom } from './config.js';
import { createRace, resetRace, startCountdown, updateRace, useItem, standings } from './state.js';
import { renderRace, drawHud, drawTitle, drawFinished, drawPaused } from './render.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const state = createRace();
state.bgShift = 0;
const audio = createAudio();
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

function confirm() {
  audio.unlock();
  if (state.phase === 'title') startCountdown(state);
  else if (state.phase === 'finished') {
    resetRace(state);
    state.bgShift = 0;
    startCountdown(state);
  }
}
function restart() {
  if (shot) return;
  resetRace(state);
  state.bgShift = 0;
  startCountdown(state);
}
const input = createInput(canvas, {
  onItem: () => { audio.unlock(); useItem(state, audio); },
  onConfirm: confirm,
  onRestart: restart,
  onMute: () => audio.toggleMute(),
  onPause: () => {
    if (state.phase === 'racing' || state.phase === 'countdown') {
      state.phaseBeforePause = state.phase;
      state.phase = 'paused';
    } else if (state.phase === 'paused') {
      state.phase = state.phaseBeforePause;
    }
  },
  onPointer: () => {
    audio.unlock();
    if (state.phase === 'title' || state.phase === 'finished') confirm();
  },
});

// --- Screenshot scenes: real mid-race states, parked for the camera. ---
function placeRacer(index, segIndex, offset, lap, started = true) {
  const racer = state.racers[index];
  racer.z = segIndex * SEG_LEN;
  racer.offset = offset;
  racer.lap = lap;
  racer.started = started;
  racer.speed = MAX_SPEED * 0.88;
  racer.finished = false;
  racer.finishTime = Infinity;
  racer.spin = 0;
}
function addSparks() {
  const rand = seededRandom(99);
  for (let i = 0; i < 96; i++) {
    state.sparks.push({
      x: 0.30 + rand() * 0.40, y: 0.80 + rand() * 0.18,
      vx: 0, vy: 0, life: 1,
      color: ['#ffe45c', '#ff9a1a', '#19e3ff'][i % 3],
    });
  }
}
function setupShot(name) {
  state.phase = 'racing';
  state.time = 74.6;
  state.bestLap = 38.4;
  state.bgShift = 420;
  if (name === 'cover') {
    // Action cover: drifting past rivals toward an item row, with the
    // start/finish arch and checker line ahead on the final straight.
    placeRacer(0, 686, 0.18, 2);
    placeRacer(1, 700, -0.48, 2);
    placeRacer(2, 704, 0.52, 2);
    placeRacer(3, 696, -0.45, 1);
    placeRacer(4, 702, 0.08, 1);
    placeRacer(5, 697, 0.62, 1);
    placeRacer(6, 680, -0.4, 2);
    placeRacer(7, 678, 0.5, 2);
    state.playerX = 0.18;
    state.speed = MAX_SPEED * 0.96;
    state.steer = 1;
    state.drift = 1;
    state.driftCharge = 0.82;
    state.boost = 0;
    state.item = 'chili';
    state.banner = '🔥 DRIFT BOOST READY!';
    state.bannerUntil = 999;
    addSparks();
    // v2: confetti over the cover straight so no sky sits empty.
    const rand = seededRandom(31);
    const colors = ['#ff2e88', '#19e3ff', '#ffe45c', '#7CFC6b', '#ff7a1a', '#ffffff'];
    for (let i = 0; i < 130; i++) {
      state.confetti.push({
        x: rand(), y: rand() * 0.55, vx: 0, vy: 0,
        rot: rand() * 6.28, color: colors[i % colors.length],
      });
    }
  } else if (name === 'grid') {
    // The full 8-kart starting grid under the arch, countdown lights lit.
    placeRacer(0, 2, 0.42, 1, false);
    const grid = [[20, -0.42], [20, 0.42], [17, -0.42], [17, 0.42], [14, -0.42], [14, 0.42], [11, -0.42]];
    grid.forEach(([seg, off], i) => placeRacer(i + 1, seg, off, 1, false));
    for (const racer of state.racers) racer.speed = 0;
    state.playerX = 0;
    state.speed = 0;
    state.phase = 'countdown';
    state.countdown = 1.4;
    state.time = 0;
    state.bestLap = Infinity;
  } else if (name === 'item') {
    // Item pickup moment: chili in hand, boost flames lit, next row of
    // glowing ? boxes dead ahead through the lantern curve.
    placeRacer(0, 65, -0.10, 1);
    placeRacer(1, 81, 0.46, 1);
    placeRacer(2, 85, -0.52, 1);
    placeRacer(3, 75, -0.58, 1);
    placeRacer(4, 89, 0.30, 1);
    placeRacer(5, 60, -0.5, 1);
    placeRacer(6, 58, 0.44, 1);
    placeRacer(7, 56, -0.2, 1);
    state.playerX = -0.10;
    state.speed = MAX_SPEED * 1.08;
    state.boost = 2.2;
    state.item = 'chili';
    state.itemFlash = 0.9;
    state.banner = '🌶 GOT CHILI BOOST!';
    state.bannerUntil = 999;
    state.time = 31.2;
  } else if (name === 'finish') {
    // Final-lap run at the arch: checker line ahead, confetti falling,
    // rivals beaten on the road behind and beside you.
    placeRacer(0, 700, 0.05, 3);
    placeRacer(1, 10, -0.55, 2);
    placeRacer(2, 13, 0.55, 2);
    placeRacer(3, 8, 0.62, 2);
    placeRacer(4, 695, -0.45, 3);
    placeRacer(5, 696, 0.5, 3);
    placeRacer(6, 694, -0.15, 3);
    placeRacer(7, 693, 0.25, 3);
    state.playerX = 0.05;
    state.speed = MAX_SPEED * 1.12;
    state.boost = 1.8;
    state.item = null;
    state.banner = '🏁 FINAL LAP — GO!';
    state.bannerUntil = 999;
    state.time = 118.9;
    const rand = seededRandom(7);
    const colors = ['#ff2e88', '#19e3ff', '#ffe45c', '#7CFC6b', '#ff7a1a', '#ffffff'];
    for (let i = 0; i < 170; i++) {
      state.confetti.push({
        x: rand(), y: rand() * 0.75, vx: 0, vy: 0,
        rot: rand() * 6.28, color: colors[i % colors.length],
      });
    }
  }
  state.position = standings(state).indexOf(state.player) + 1;
}
if (shot) setupShot(shot);

let last = performance.now();
let elapsed = 12.34;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    elapsed += dt;
    if (state.phase !== 'paused') {
      updateRace(state, input, dt, audio);
      const seg = state.track.segments[Math.floor(state.player.z / SEG_LEN) % state.track.segments.length];
      state.bgShift += seg.curve * (state.speed / MAX_SPEED) * dt * 46;
    }
    audio.engine(state.speed / MAX_SPEED, state.phase === 'racing');
  }
  renderRace(ctx, state, elapsed);
  if (state.phase === 'title') {
    drawHud(ctx, state, elapsed);
    drawTitle(ctx, state, elapsed);
  } else if (state.phase === 'finished' && !shot) {
    drawHud(ctx, state, elapsed);
    drawFinished(ctx, state);
  } else {
    drawHud(ctx, state, elapsed);
    if (state.phase === 'paused') drawPaused(ctx);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
