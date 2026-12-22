// state.js — race simulation: grid, laps, positions, AI rivals with
// rubber-band pace, drift charge, item effects and finish standings.
import {
  SEG_LEN, MAX_SPEED, TOTAL_LAPS, CENTRIFUGAL, RACERS, ITEM_KEYS, clamp, overlap,
} from './config.js';
import { buildTrack, findSegment, segmentIndexAt, minimapPoints } from './track.js';

export function createRace(seed = 20261223) {
  const track = buildTrack(seed);
  const racers = RACERS.map((spec, i) => ({
    ...spec,
    index: i,
    isPlayer: i === 0,
    // Two-column starting grid behind the arch: player starts 8th and
    // has to earn every place, items are the comeback tool.
    z: (20 - Math.floor((i - 1) / 2) * 2) * SEG_LEN,
    offset: i % 2 === 1 ? -0.42 : 0.42,
    started: false,
    speed: 0,
    lap: 1,
    progress: 0,
    finished: false,
    finishTime: Infinity,
    spin: 0,
    wobble: (i * 1.7) % 6.28,
    skill: 0.82 + ((i * 37) % 10) * 0.011,
  }));
  // Player actually starts at the back of the grid for the chase.
  racers[0].z = 14 * SEG_LEN;
  racers[0].offset = 0.42;
  return {
    track,
    minimap: minimapPoints(track.segments),
    racers,
    player: racers[0],
    phase: 'title', // title | countdown | racing | finished | paused
    phaseBeforePause: 'racing',
    countdown: 3.999,
    time: 0,
    lapStart: 0,
    bestLap: Infinity,
    lastLap: Infinity,
    position: 8,
    speed: 0,
    playerX: 0.42,
    steer: 0,
    drift: 0,
    driftCharge: 0,
    boost: 0,
    item: null,
    itemCooldown: 0,
    itemFlash: 0,
    banner: '',
    bannerUntil: 0,
    shake: 0,
    sparks: [],
    confetti: [],
    message: '',
    seed,
  };
}

export function startCountdown(state) {
  state.phase = 'countdown';
  state.countdown = 3.999;
  state.banner = 'READY…';
}
export function resetRace(state) {
  const fresh = createRace(state.seed);
  Object.assign(state, fresh);
  return state;
}

function wrapZ(state, z) {
  const len = state.track.trackLength;
  return ((z % len) + len) % len;
}
export function raceProgress(state, racer) {
  // Total distance covered: laps completed plus position on circuit,
  // measured from the arch so the grid order counts correctly.
  const len = state.track.trackLength;
  const fromArch = wrapZ(state, racer.z - 22 * SEG_LEN);
  if (!racer.started) return fromArch - len;
  return (racer.lap - 1) * len + fromArch;
}
export function standings(state) {
  return [...state.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return raceProgress(state, b) - raceProgress(state, a);
  });
}

function giveItem(state) {
  // Comeback weighting: the further back you are, the stronger the pull.
  const roll = Math.random();
  if (state.position >= 6) state.item = roll < 0.55 ? 'magnet' : 'chili';
  else if (state.position >= 4) state.item = roll < 0.45 ? 'chili' : roll < 0.8 ? 'ink' : 'magnet';
  else state.item = ITEM_KEYS[Math.floor(Math.random() * ITEM_KEYS.length)];
  state.itemFlash = 1;
  state.banner = `GOT ${state.item.toUpperCase()}!`;
  state.bannerUntil = state.time + 1.6;
}

export function useItem(state, audio) {
  if (!state.item || state.phase !== 'racing') return false;
  const item = state.item;
  state.item = null;
  state.itemCooldown = 4;
  if (item === 'chili') {
    state.boost = Math.max(state.boost, 2.6);
    state.banner = '🌶 CHILI BOOST!';
    audio?.boost();
  } else if (item === 'magnet') {
    state.boost = Math.max(state.boost, 3.4);
    state.banner = '◎ MAGNET SLINGSHOT!';
    audio?.boost();
  } else if (item === 'ink') {
    let hit = 0;
    for (const rival of state.racers) {
      if (rival.isPlayer || rival.finished) continue;
      const ahead = raceProgress(state, rival) - raceProgress(state, state.player);
      if (ahead > 0 && ahead < SEG_LEN * 90) {
        rival.spin = 1.6;
        hit++;
      }
    }
    state.banner = hit ? `● INK! ${hit} RIVAL${hit > 1 ? 'S' : ''} SPUN!` : '● INK SPLASH!';
    audio?.splash();
  }
  state.bannerUntil = state.time + 1.8;
  return true;
}

function updatePlayer(state, input, dt, audio) {
  const segments = state.track.segments;
  const playerSeg = findSegment(segments, state.player.z + 0);
  const speedPct = state.speed / MAX_SPEED;
  const dx = dt * 2.1 * Math.min(1, speedPct + 0.25);
  const startPosition = state.player.z;
  const boosting = state.boost > 0;
  const topSpeed = MAX_SPEED * (boosting ? 1.38 : 1);

  state.steer = input.left ? -1 : input.right ? 1 : input.mouseSteer || 0;
  const wantDrift = input.drift && Math.abs(state.steer) > 0 && speedPct > 0.42;
  if (wantDrift) {
    state.drift = state.steer;
    state.driftCharge = clamp(state.driftCharge + dt * 0.85, 0, 1);
    if (Math.random() < 0.85) {
      state.sparks.push({
        x: 0.5 + state.playerX * 0.06 - state.drift * 0.05,
        y: 0.93, vx: -state.drift * (0.12 + Math.random() * 0.2),
        vy: -(0.1 + Math.random() * 0.25), life: 0.5,
        color: state.driftCharge > 0.66 ? '#19e3ff' : state.driftCharge > 0.33 ? '#ff9a1a' : '#ffe45c',
      });
    }
  } else {
    if (state.drift !== 0 && state.driftCharge > 0.33) {
      state.boost = Math.max(state.boost, 0.7 + state.driftCharge * 1.5);
      state.banner = state.driftCharge > 0.66 ? '🔥 SUPER DRIFT BOOST!' : 'DRIFT BOOST!';
      state.bannerUntil = state.time + 1.4;
      audio?.boost();
    }
    state.drift = 0;
    state.driftCharge = 0;
  }

  const steerPower = state.drift !== 0 ? 1.55 : 1;
  state.playerX += dx * state.steer * steerPower;
  state.playerX -= dx * speedPct * playerSeg.curve * CENTRIFUGAL * (state.drift !== 0 ? 0.35 : 1);

  if (input.up) state.speed += MAX_SPEED * dt * (boosting ? 0.62 : 0.42);
  else if (input.down) state.speed -= MAX_SPEED * dt * 0.85;
  else state.speed -= MAX_SPEED * dt * 0.16;
  if (boosting) state.speed += MAX_SPEED * dt * 0.55;
  if (state.drift !== 0) state.speed -= MAX_SPEED * dt * 0.05;

  const offroad = Math.abs(state.playerX) > 1.02;
  if (offroad && state.speed > MAX_SPEED * 0.32) {
    state.speed -= MAX_SPEED * dt * 0.75;
    state.shake = Math.max(state.shake, 0.35);
  }
  state.playerX = clamp(state.playerX, -2.4, 2.4);
  state.speed = clamp(state.speed, 0, topSpeed);
  state.boost = Math.max(0, state.boost - dt);
  state.shake = Math.max(0, state.shake - dt * 1.8);

  state.player.z = wrapZ(state, state.player.z + state.speed * dt);
  state.player.offset = state.playerX;
  state.player.speed = state.speed;

  // Collisions with rivals on the same stretch of road.
  for (const rival of state.racers) {
    if (rival.isPlayer) continue;
    const dz = wrapZ(state, rival.z - state.player.z);
    if (dz < SEG_LEN * 1.1 && overlap(state.playerX, 0.62, rival.offset, 0.62, 0.85)) {
      if (state.speed > rival.speed) {
        state.speed = rival.speed * 0.72;
        state.shake = 0.8;
        rival.spin = Math.max(rival.spin, 0.45);
        audio?.bump();
      }
    }
  }

  // Item boxes on the player's segment.
  const segNow = findSegment(segments, state.player.z);
  for (const box of segNow.items) {
    if (!box.taken && Math.abs(box.offset - state.playerX) < 0.42 && !state.item && state.itemCooldown <= 0) {
      box.taken = true;
      box.respawn = 9;
      giveItem(state);
      audio?.pickup();
    }
  }

  crossArch(state, startPosition, state.player, audio);
}

function crossArch(state, beforeZ, racer, audio) {
  const archZ = 22 * SEG_LEN;
  const len = state.track.trackLength;
  const before = ((beforeZ - archZ) % len + len) % len;
  const after = ((racer.z - archZ) % len + len) % len;
  if (after < before && before > len - SEG_LEN * 8) {
    if (!racer.started) {
      racer.started = true;
      if (racer.isPlayer) state.lapStart = state.time;
      return;
    }
    if (racer.isPlayer) {
      const lapTime = state.time - state.lapStart;
      if (state.lapStart > 0) {
        state.lastLap = lapTime;
        state.bestLap = Math.min(state.bestLap, lapTime);
      }
      state.lapStart = state.time;
    }
    racer.lap += 1;
    if (racer.lap > TOTAL_LAPS && !racer.finished) {
      racer.finished = true;
      racer.finishTime = state.time;
      if (racer.isPlayer) {
        state.phase = 'finished';
        state.banner = '🏁 FINISH!';
        burstConfetti(state);
        audio?.fanfare();
      }
    } else if (racer.isPlayer && racer.lap === TOTAL_LAPS) {
      state.banner = '🔔 FINAL LAP!';
      state.bannerUntil = state.time + 2.2;
      audio?.bell();
    } else if (racer.isPlayer) {
      state.banner = `LAP ${racer.lap} / ${TOTAL_LAPS}`;
      state.bannerUntil = state.time + 1.8;
    }
  }
}

function burstConfetti(state) {
  const colors = ['#ff2e88', '#19e3ff', '#ffe45c', '#7CFC6b', '#ff7a1a', '#ffffff'];
  for (let i = 0; i < 160; i++) {
    state.confetti.push({
      x: Math.random(), y: -Math.random() * 0.4,
      vx: (Math.random() - 0.5) * 0.14, vy: 0.16 + Math.random() * 0.3,
      rot: Math.random() * 6.28, color: colors[i % colors.length],
    });
  }
}

function updateRivals(state, dt) {
  const segments = state.track.segments;
  const playerProgress = raceProgress(state, state.player);
  for (const rival of state.racers) {
    if (rival.isPlayer) continue;
    const beforeZ = rival.z;
    const seg = findSegment(segments, rival.z);
    const gap = raceProgress(state, rival) - playerProgress;
    // Rubber band: leaders ease off a touch, trailers hunt you down.
    let pace = rival.skill;
    if (gap > SEG_LEN * 140) pace -= 0.055;
    else if (gap < -SEG_LEN * 140) pace += 0.06;
    if (rival.finished) pace = 0.55;
    if (rival.spin > 0) {
      rival.spin -= dt;
      pace *= 0.28;
    }
    const curveSlow = 1 - Math.min(0.24, Math.abs(seg.curve) * 0.032);
    const target = MAX_SPEED * pace * curveSlow;
    rival.speed += clamp(target - rival.speed, -MAX_SPEED * dt * 0.8, MAX_SPEED * dt * 0.34);
    rival.wobble += dt * (0.7 + rival.index * 0.06);
    const racingLine = clamp(-seg.curve * 0.11, -0.62, 0.62);
    rival.offset += ((racingLine + Math.sin(rival.wobble) * 0.24) - rival.offset) * Math.min(1, dt * 1.4);
    rival.z = wrapZ(state, rival.z + rival.speed * dt);
    crossArch(state, beforeZ, rival, null);
  }
}

export function updateRace(state, input, dt, audio) {
  dt = Math.min(dt, 0.05);
  if (state.phase === 'countdown') {
    const before = Math.ceil(state.countdown);
    state.countdown -= dt;
    const after = Math.ceil(state.countdown);
    if (after !== before && after > 0) audio?.beep(false);
    if (state.countdown <= 0) {
      state.phase = 'racing';
      state.time = 0;
      state.lapStart = 0;
      state.banner = 'GO! GO! GO!';
      state.bannerUntil = 1.6;
      audio?.beep(true);
    }
    return;
  }
  if (state.phase !== 'racing' && state.phase !== 'finished') return;
  state.time += dt;
  if (state.phase === 'racing') updatePlayer(state, input, dt, audio);
  else {
    state.speed = Math.max(0, state.speed - MAX_SPEED * dt * 0.25);
    state.player.z = wrapZ(state, state.player.z + state.speed * dt);
    state.player.offset = state.playerX;
  }
  updateRivals(state, dt);
  // Item boxes respawn so late laps stay spicy.
  for (const seg of state.track.segments) {
    for (const box of seg.items) {
      if (box.taken) {
        box.respawn -= dt;
        if (box.respawn <= 0) box.taken = false;
      }
      box.spin += dt * 2.4;
    }
  }
  state.sparks = state.sparks.filter((s) => (s.life -= dt) > 0);
  for (const s of state.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += dt * 0.7; }
  for (const c of state.confetti) { c.x += c.vx * dt; c.y += c.vy * dt; c.rot += dt * 4; }
  state.itemFlash = Math.max(0, state.itemFlash - dt * 1.6);
  state.itemCooldown = Math.max(0, state.itemCooldown - dt);
  const order = standings(state);
  state.position = order.indexOf(state.player) + 1;
  if (state.banner && state.time > state.bannerUntil && state.phase === 'racing') state.banner = '';
}

export function playerSegmentIndex(state) {
  return segmentIndexAt(state.track.segments, state.player.z);
}
