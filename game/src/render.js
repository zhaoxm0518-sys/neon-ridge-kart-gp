// render.js — pseudo-3D neon mountain rendering: sunset sky, road
// segments, scenery, detailed rear-view karts, item boxes, finish arch,
// and a HUD with position, lap counter, speed, standings and minimap.
import {
  VIEW_W as W, VIEW_H as H, SEG_LEN, ROAD_W, DRAW_DIST, CAMERA_H, CAMERA_DEPTH,
  MAX_SPEED, TOTAL_LAPS, PALETTE, ITEMS, clamp, lerp, fmtTime, seededRandom,
} from './config.js';
import { findSegment } from './track.js';
import { standings } from './state.js';

const STARS = (() => {
  const rand = seededRandom(777);
  return Array.from({ length: 150 }, () => ({ x: rand(), y: rand() * 0.42, r: 0.6 + rand() * 1.7, tw: rand() * 6.28 }));
})();
const VALLEY_LIGHTS = (() => {
  const rand = seededRandom(4242);
  return Array.from({ length: 110 }, () => ({ x: rand(), y: rand(), r: 0.8 + rand() * 2.0 }));
})();

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
function polygon(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
function text(ctx, str, x, y, size, color, align = 'center', weight = 900, font = 'Arial Black, Arial, sans-serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function outlinedText(ctx, str, x, y, size, color, stroke = '#160a33', width = 6) {
  ctx.font = `900 ${size}px Arial Black, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawBackground(ctx, state, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.42, PALETTE.skyMid);
  grad.addColorStop(0.78, PALETTE.skyLow);
  grad.addColorStop(1, PALETTE.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  for (const star of STARS) {
    const alpha = 0.35 + 0.55 * Math.abs(Math.sin(time * 0.9 + star.tw));
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(star.x * W, star.y * H, star.r, 0, 6.29);
    ctx.fill();
  }
  // Big low moon with a neon ring, upper right.
  const moonX = W * 0.82; const moonY = H * 0.17; const moonR = 54;
  ctx.save();
  ctx.shadowColor = '#ffcf3f';
  ctx.shadowBlur = 42;
  ctx.fillStyle = PALETTE.moon;
  ctx.beginPath(); ctx.arc(moonX, moonY, moonR, 0, 6.29); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(25,227,255,0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(moonX, moonY, moonR + 13, 0.4, 5.4); ctx.stroke();
  ctx.fillStyle = 'rgba(214,178,110,0.5)';
  for (const [dx, dy, r] of [[-18, -8, 11], [16, 14, 8], [24, -20, 6]]) {
    ctx.beginPath(); ctx.arc(moonX + dx, moonY + dy, r, 0, 6.29); ctx.fill();
  }
  const shift = (state.bgShift || 0) % W;
  drawMountainLayer(ctx, shift * 0.35, H * 0.52, 150, PALETTE.mountainFar, 11);
  drawMountainLayer(ctx, shift * 0.7, H * 0.60, 105, PALETTE.mountainNear, 23);
  // Valley town lights twinkling under the ridge.
  for (const dot of VALLEY_LIGHTS) {
    const x = ((dot.x * W - shift * 0.5) % W + W) % W;
    const y = H * 0.55 + dot.y * H * 0.13;
    ctx.fillStyle = dot.y > 0.5 ? 'rgba(255,207,63,0.85)' : 'rgba(25,227,255,0.8)';
    ctx.beginPath(); ctx.arc(x, y, dot.r, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = '#0d2a1c';
  ctx.fillRect(0, H * 0.66, W, H * 0.34);
}
function drawMountainLayer(ctx, shift, baseY, amp, color, seed) {
  const rand = seededRandom(seed);
  const peaks = [];
  for (let i = 0; i <= 10; i++) peaks.push(0.35 + rand() * 0.65);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  for (let x = 0; x <= W; x += 16) {
    const t = ((x + shift) % (W + 160)) / (W + 160) * 10;
    const i = Math.floor(t);
    const frac = t - i;
    const hgt = lerp(peaks[i % 11], peaks[(i + 1) % 11], frac) * amp;
    ctx.lineTo(x, baseY - hgt);
  }
  ctx.lineTo(W, baseY);
  ctx.closePath();
  ctx.fill();
  // Snow-neon caps on the far layer only read as rim light.
  ctx.strokeStyle = 'rgba(255,143,214,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function project(point, cameraX, cameraY, cameraZ) {
  point.camera.x = (point.world.x || 0) - cameraX;
  point.camera.y = (point.world.y || 0) - cameraY;
  point.camera.z = (point.world.z || 0) - cameraZ;
  point.screen.scale = CAMERA_DEPTH / Math.max(1, point.camera.z);
  point.screen.x = Math.round(W / 2 + point.screen.scale * point.camera.x * W / 2);
  point.screen.y = Math.round(H / 2 - point.screen.scale * point.camera.y * H / 2);
  point.screen.w = Math.round(point.screen.scale * ROAD_W * W / 2);
}

function renderSegment(ctx, seg, shortcut) {
  const p1 = seg.p1.screen; const p2 = seg.p2.screen;
  const alt = seg.color === 0;
  ctx.fillStyle = alt ? PALETTE.grassA : PALETTE.grassB;
  ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  if (shortcut) {
    polygon(ctx, [
      [p1.x + p1.w * 1.02, p1.y], [p1.x + p1.w * 1.85, p1.y],
      [p2.x + p2.w * 1.85, p2.y], [p2.x + p2.w * 1.02, p2.y],
    ], alt ? '#8a6a42' : '#7a5c38');
  }
  const r1 = p1.w * 0.14; const r2 = p2.w * 0.14;
  polygon(ctx, [[p1.x - p1.w - r1, p1.y], [p1.x - p1.w, p1.y], [p2.x - p2.w, p2.y], [p2.x - p2.w - r2, p2.y]], alt ? PALETTE.rumbleA : PALETTE.rumbleB);
  polygon(ctx, [[p1.x + p1.w + r1, p1.y], [p1.x + p1.w, p1.y], [p2.x + p2.w, p2.y], [p2.x + p2.w + r2, p2.y]], alt ? PALETTE.rumbleA : PALETTE.rumbleB);
  polygon(ctx, [[p1.x - p1.w, p1.y], [p1.x + p1.w, p1.y], [p2.x + p2.w, p2.y], [p2.x - p2.w, p2.y]], alt ? PALETTE.roadA : PALETTE.roadB);
  // Neon edge strips.
  const e1 = Math.max(1, p1.w * 0.022); const e2 = Math.max(1, p2.w * 0.022);
  polygon(ctx, [[p1.x - p1.w, p1.y], [p1.x - p1.w + e1, p1.y], [p2.x - p2.w + e2, p2.y], [p2.x - p2.w, p2.y]], '#19e3ff');
  polygon(ctx, [[p1.x + p1.w - e1, p1.y], [p1.x + p1.w, p1.y], [p2.x + p2.w, p2.y], [p2.x + p2.w - e2, p2.y]], '#ff2e88');
  if (seg.index === 22 || seg.index === 23) {
    drawChecker(ctx, p1, p2, seg.index);
  } else if (alt) {
    for (const laneX of [-1 / 3, 1 / 3]) {
      const lw1 = Math.max(1, p1.w * 0.018); const lw2 = Math.max(1, p2.w * 0.018);
      polygon(ctx, [
        [p1.x + p1.w * laneX - lw1, p1.y], [p1.x + p1.w * laneX + lw1, p1.y],
        [p2.x + p2.w * laneX + lw2, p2.y], [p2.x + p2.w * laneX - lw2, p2.y],
      ], PALETTE.lane);
    }
  }
  if (seg.fog > 0.02) {
    ctx.fillStyle = `rgba(87,32,95,${(seg.fog * 0.72).toFixed(3)})`;
    ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  }
}
function drawChecker(ctx, p1, p2, index) {
  const cols = 10;
  for (let c = 0; c < cols; c++) {
    const t0 = -1 + (c / cols) * 2;
    const t1 = -1 + ((c + 1) / cols) * 2;
    polygon(ctx, [
      [p1.x + p1.w * t0, p1.y], [p1.x + p1.w * t1, p1.y],
      [p2.x + p2.w * t1, p2.y], [p2.x + p2.w * t0, p2.y],
    ], (c + index) % 2 === 0 ? '#ffffff' : '#14101f');
  }
}

export function drawKart(ctx, cx, baseY, w, racer, opts = {}) {
  const h = w * 0.74;
  const tilt = opts.tilt || 0;
  const spin = opts.spin || 0;
  ctx.save();
  ctx.translate(cx, baseY);
  if (spin) ctx.rotate(Math.sin(spin * 9) * 0.5);
  else if (tilt) ctx.rotate(tilt * 0.07);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath(); ctx.ellipse(0, -h * 0.015, w * 0.52, h * 0.09, 0, 0, 6.29); ctx.fill();
  if (opts.smoke) {
    // v2: fat drift smoke + orange spark spray off both rear tires.
    for (const s of [-1, 1]) {
      ctx.fillStyle = 'rgba(240,240,255,0.62)';
      ctx.beginPath(); ctx.arc(s * w * 0.44, -h * 0.06, w * 0.19, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(s * w * 0.62, -h * 0.14, w * 0.14, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(s * w * 0.76, -h * 0.22, w * 0.10, 0, 6.29); ctx.fill();
      for (let i = 0; i < 9; i++) {
        const a = -0.4 - i * 0.16;
        const d = w * (0.52 + (i % 3) * 0.13);
        ctx.fillStyle = i % 2 ? '#ff9a1a' : '#ffe45c';
        ctx.beginPath();
        ctx.arc(s * Math.cos(a) * d, -h * 0.10 + Math.sin(a) * d * 0.5, Math.max(2, w * 0.016), 0, 6.29);
        ctx.fill();
      }
    }
  }
  // Exhaust flames behind the kart.
  if (opts.flames) {
    for (const s of [-0.16, 0.16]) {
      const flick = 0.75 + Math.random() * 0.5;
      polygon(ctx, [
        [w * s - w * 0.055, -h * 0.16], [w * s + w * 0.055, -h * 0.16],
        [w * s, h * 0.20 * flick],
      ], '#ff7a1a');
      polygon(ctx, [
        [w * s - w * 0.03, -h * 0.16], [w * s + w * 0.03, -h * 0.16],
        [w * s, h * 0.12 * flick],
      ], '#ffe45c');
    }
  }
  // Rear tires.
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#17131f';
    roundRect(ctx, s * w * 0.50 - w * 0.115, -h * 0.34, w * 0.23, h * 0.34, w * 0.06);
    ctx.fill();
    ctx.fillStyle = '#2c2740';
    roundRect(ctx, s * w * 0.50 - w * 0.085, -h * 0.30, w * 0.17, h * 0.26, w * 0.045);
    ctx.fill();
    ctx.fillStyle = racer.color;
    ctx.beginPath(); ctx.arc(s * w * 0.50, -h * 0.17, w * 0.052, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(s * w * 0.50, -h * 0.17, w * 0.022, 0, 6.29); ctx.fill();
  }
  // Chassis and side pods.
  polygon(ctx, [
    [-w * 0.40, -h * 0.10], [w * 0.40, -h * 0.10],
    [w * 0.30, -h * 0.44], [-w * 0.30, -h * 0.44],
  ], racer.color);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(-w * 0.40, -h * 0.20, w * 0.80, h * 0.07);
  for (const s of [-1, 1]) {
    ctx.fillStyle = racer.suit;
    roundRect(ctx, s * w * 0.38 - w * 0.09, -h * 0.42, w * 0.18, h * 0.24, w * 0.05);
    ctx.fill();
  }
  // Number plate.
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, -w * 0.13, -h * 0.42, w * 0.26, h * 0.26, w * 0.04);
  ctx.fill();
  ctx.strokeStyle = '#160a33'; ctx.lineWidth = Math.max(1.5, w * 0.012); ctx.stroke();
  text(ctx, String(racer.number), 0, -h * 0.285, w * 0.20, '#160a33');
  // Seat back and driver torso.
  ctx.fillStyle = '#241447';
  roundRect(ctx, -w * 0.21, -h * 0.72, w * 0.42, h * 0.36, w * 0.07);
  ctx.fill();
  ctx.fillStyle = racer.suit;
  roundRect(ctx, -w * 0.17, -h * 0.78, w * 0.34, h * 0.34, w * 0.08);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-w * 0.035, -h * 0.78, w * 0.07, h * 0.34);
  // Arms reaching forward to the wheel.
  ctx.strokeStyle = racer.suit;
  ctx.lineWidth = w * 0.085;
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * w * 0.15, -h * 0.70);
    ctx.lineTo(s * w * 0.30, -h * 0.52);
    ctx.stroke();
    ctx.fillStyle = '#ffd9b3';
    ctx.beginPath(); ctx.arc(s * w * 0.30, -h * 0.52, w * 0.045, 0, 6.29); ctx.fill();
  }
  // Helmet with stripe and rear spoiler behind it.
  ctx.fillStyle = racer.color;
  for (const s of [-1, 1]) ctx.fillRect(s * w * 0.24 - w * 0.02, -h * 0.86, w * 0.04, h * 0.22);
  roundRect(ctx, -w * 0.38, -h * 0.98, w * 0.76, h * 0.11, w * 0.04);
  ctx.fillStyle = racer.suit;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(-w * 0.38, -h * 0.98, w * 0.76, h * 0.035);
  const helmetR = w * 0.158;
  ctx.fillStyle = racer.helmet;
  ctx.beginPath(); ctx.arc(0, -h * 0.82, helmetR, 0, 6.29); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(0, -h * 0.82, helmetR, 0, 6.29); ctx.clip();
  ctx.fillStyle = racer.color;
  ctx.fillRect(-helmetR * 0.34, -h * 0.82 - helmetR, helmetR * 0.68, helmetR * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.arc(-helmetR * 0.42, -h * 0.82 - helmetR * 0.42, helmetR * 0.30, 0, 6.29); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(10,5,30,0.55)';
  ctx.lineWidth = Math.max(1.5, w * 0.01);
  ctx.beginPath(); ctx.arc(0, -h * 0.82, helmetR, 0, 6.29); ctx.stroke();
  ctx.restore();
  if (opts.label && w > 58) {
    // v2: position plate — rank number in the racer's color + name,
    // readable at screenshot size even for mid-pack rivals.
    const label = `${opts.position || racer.number} ${racer.name}`;
    const fs = Math.max(14, w * 0.13);
    ctx.font = `900 ${fs}px Arial, sans-serif`;
    const tw = ctx.measureText(label).width + 22;
    const ly = baseY - h - 24;
    ctx.fillStyle = racer.isPlayer ? '#ffcf3f' : 'rgba(14,7,38,0.88)';
    roundRect(ctx, cx - tw / 2, ly - 15, tw, 30, 15);
    ctx.fill();
    ctx.strokeStyle = racer.color;
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, label, cx, ly + 1, fs, racer.isPlayer ? '#160a33' : '#ffffff');
  }
}

function drawSprite(ctx, state, seg, sprite, time) {
  const scale = seg.p1.screen.scale;
  const destX = seg.p1.screen.x + scale * sprite.offset * ROAD_W * W / 2;
  const destY = seg.p1.screen.y;
  const unit = scale * W / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, seg.clip);
  ctx.clip();
  if (sprite.kind === 'arch' || sprite.kind === 'banner') {
    drawGate(ctx, seg, sprite, time);
  } else if (sprite.kind === 'archShadow') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(seg.p1.screen.x - seg.p1.screen.w, destY - 4, seg.p1.screen.w * 2, 7);
  } else if (sprite.kind === 'pine') {
    const wdt = unit * 1120 * sprite.scale;
    const hgt = unit * 2850 * sprite.scale;
    if (wdt > 4) {
      ctx.fillStyle = '#4a2c17';
      ctx.fillRect(destX - wdt * 0.05, destY - hgt * 0.22, wdt * 0.1, hgt * 0.22);
      for (let i = 0; i < 4; i++) {
        const ty = destY - hgt * (0.18 + i * 0.20);
        const tw = wdt * (1 - i * 0.19);
        polygon(ctx, [[destX - tw / 2, ty], [destX + tw / 2, ty], [destX, ty - hgt * 0.34]], i % 2 ? '#0f5c46' : '#0a4536');
      }
      ctx.fillStyle = '#ffe45c';
      ctx.beginPath(); ctx.arc(destX, destY - hgt * 1.0, Math.max(2, wdt * 0.05), 0, 6.29); ctx.fill();
    }
  } else if (sprite.kind === 'lantern') {
    const hgt = unit * 1950 * sprite.scale;
    if (hgt > 8) {
      ctx.strokeStyle = '#241447';
      ctx.lineWidth = Math.max(2, unit * 90);
      ctx.beginPath(); ctx.moveTo(destX, destY); ctx.lineTo(destX, destY - hgt); ctx.stroke();
      const r = unit * 300 * sprite.scale;
      ctx.save();
      ctx.shadowColor = '#ff9a1a';
      ctx.shadowBlur = Math.min(36, r * 0.9);
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.ellipse(destX, destY - hgt, r * 0.78, r, 0, 0, 6.29); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#ff2e88';
      ctx.lineWidth = Math.max(1.5, r * 0.09);
      ctx.beginPath(); ctx.ellipse(destX, destY - hgt, r * 0.78, r, 0, 0, 6.29); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(destX - r * 0.78, destY - hgt); ctx.lineTo(destX + r * 0.78, destY - hgt); ctx.stroke();
    }
  } else if (sprite.kind === 'sign') {
    const wdt = unit * 3000 * sprite.scale;
    const hgt = unit * 1900 * sprite.scale;
    if (wdt > 26) {
      ctx.fillStyle = '#241447';
      ctx.fillRect(destX - unit * 70, destY - hgt * 0.55, unit * 140, hgt * 0.55);
      ctx.fillStyle = '#160a33';
      roundRect(ctx, destX - wdt / 2, destY - hgt, wdt, hgt * 0.52, Math.min(16, wdt * 0.06));
      ctx.fill();
      ctx.strokeStyle = `hsl(${sprite.hue} 100% 68%)`;
      ctx.lineWidth = Math.max(2, wdt * 0.022);
      ctx.stroke();
      text(ctx, sprite.word, destX, destY - hgt * 0.74, Math.max(11, wdt * 0.155), `hsl(${sprite.hue} 100% 78%)`);
    }
  } else if (sprite.kind === 'pagoda') {
    const wdt = unit * 8200 * sprite.scale;
    const hgt = unit * 9800 * sprite.scale;
    if (wdt > 30) drawPagoda(ctx, destX, destY, wdt, hgt);
  } else if (sprite.kind === 'rock') {
    const wdt = unit * 1800 * sprite.scale;
    const hgt = unit * 1000 * sprite.scale;
    if (wdt > 6) {
      polygon(ctx, [
        [destX - wdt / 2, destY], [destX - wdt * 0.22, destY - hgt],
        [destX + wdt * 0.28, destY - hgt * 0.82], [destX + wdt / 2, destY],
      ], '#4a4166');
      polygon(ctx, [
        [destX - wdt * 0.22, destY - hgt], [destX + wdt * 0.28, destY - hgt * 0.82],
        [destX + wdt * 0.05, destY - hgt * 0.4],
      ], '#655a8a');
    }
  }
  ctx.restore();
}
function drawPagoda(ctx, cx, baseY, w, h) {
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const tw = w * (1 - t * 0.55);
    const ty = baseY - h * (0.16 + t * 0.72);
    ctx.fillStyle = i % 2 ? '#5c1a3a' : '#6e2148';
    ctx.fillRect(cx - tw * 0.30, ty - h * 0.15, tw * 0.60, h * 0.15);
    ctx.fillStyle = '#ffe9a8';
    for (let win = -1; win <= 1; win++) {
      ctx.fillRect(cx + win * tw * 0.18 - tw * 0.045, ty - h * 0.115, tw * 0.09, h * 0.08);
    }
    polygon(ctx, [
      [cx - tw / 2, ty - h * 0.13], [cx + tw / 2, ty - h * 0.13],
      [cx + tw * 0.30, ty - h * 0.24], [cx - tw * 0.30, ty - h * 0.24],
    ], '#1d0f42');
    ctx.strokeStyle = '#19e3ff';
    ctx.lineWidth = Math.max(1.5, w * 0.008);
    ctx.beginPath();
    ctx.moveTo(cx - tw / 2, ty - h * 0.13);
    ctx.lineTo(cx + tw / 2, ty - h * 0.13);
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffcf3f';
  ctx.lineWidth = Math.max(2, w * 0.012);
  ctx.beginPath();
  ctx.moveTo(cx, baseY - h * 0.98);
  ctx.lineTo(cx, baseY - h * 1.08);
  ctx.stroke();
  ctx.fillStyle = '#ffcf3f';
  ctx.beginPath(); ctx.arc(cx, baseY - h * 1.09, Math.max(2.5, w * 0.022), 0, 6.29); ctx.fill();
}
function drawGate(ctx, seg, sprite, time) {
  const p = seg.p1.screen;
  const roadHalf = p.w;
  const gateW = roadHalf * 2.55;
  const pillarW = Math.max(4, roadHalf * 0.13);
  const gateH = roadHalf * (sprite.kind === 'arch' ? 0.95 : 0.80);
  const baseY = p.y;
  const topY = baseY - gateH;
  if (gateW < 60) return;
  for (const s of [-1, 1]) {
    const px = p.x + s * roadHalf * 1.18;
    const grad = ctx.createLinearGradient(px - pillarW / 2, 0, px + pillarW / 2, 0);
    grad.addColorStop(0, '#7a1030');
    grad.addColorStop(0.5, '#ff2e88');
    grad.addColorStop(1, '#7a1030');
    ctx.fillStyle = grad;
    ctx.fillRect(px - pillarW / 2, topY, pillarW, gateH);
    ctx.fillStyle = '#ffcf3f';
    ctx.fillRect(px - pillarW * 0.75, topY - pillarW * 0.35, pillarW * 1.5, pillarW * 0.42);
    // Hanging lanterns down each pillar.
    for (let i = 0; i < 3; i++) {
      const ly = topY + gateH * (0.30 + i * 0.24);
      const r = Math.max(3, pillarW * 0.42);
      ctx.save();
      ctx.shadowColor = '#ff9a1a'; ctx.shadowBlur = 16;
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.ellipse(px, ly, r * 0.8, r, 0, 0, 6.29); ctx.fill();
      ctx.restore();
    }
  }
  // Beam with checker strip and the gate's name.
  const beamH = Math.max(18, gateH * 0.20);
  ctx.fillStyle = '#160a33';
  roundRect(ctx, p.x - gateW / 2, topY - beamH * 0.55, gateW, beamH, Math.min(18, beamH * 0.3));
  ctx.fill();
  ctx.strokeStyle = '#19e3ff';
  ctx.lineWidth = Math.max(2, beamH * 0.07);
  ctx.stroke();
  const cols = 16;
  const stripH = beamH * 0.26;
  for (let c = 0; c < cols; c++) {
    ctx.fillStyle = c % 2 ? '#14101f' : '#ffffff';
    ctx.fillRect(p.x - gateW / 2 + (gateW / cols) * c, topY - beamH * 0.55, gateW / cols, stripH);
  }
  const label = sprite.word || 'NEON RIDGE GP';
  text(ctx, label, p.x, topY + beamH * 0.08, clamp(beamH * 0.52, 13, 54), '#ffe45c');
  // Pennant flags fluttering under the beam.
  const flagColors = ['#ff2e88', '#19e3ff', '#ffe45c', '#7CFC6b', '#ff7a1a'];
  for (let i = 0; i < 9; i++) {
    const fx = p.x - gateW * 0.42 + i * gateW * 0.105;
    const sway = Math.sin(time * 5 + i) * beamH * 0.05;
    polygon(ctx, [
      [fx, topY + beamH * 0.45], [fx + gateW * 0.075, topY + beamH * 0.45],
      [fx + gateW * 0.037 + sway, topY + beamH * 0.45 + beamH * 0.55],
    ], flagColors[i % flagColors.length]);
  }
}

function drawItemBox(ctx, seg, box, time) {
  if (box.taken) return;
  const scale = seg.p1.screen.scale;
  const size = scale * 400 * W / 2;
  if (size < 7) return;
  const cx = seg.p1.screen.x + scale * box.offset * ROAD_W * W / 2;
  const bob = Math.sin(time * 3.2 + box.spin) * size * 0.10;
  const cy = seg.p1.screen.y - size * 0.95 + bob;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, seg.p1.screen.y - size * 0.06, size * 0.42, size * 0.10, 0, 0, 6.29); ctx.fill();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(box.spin) * 0.16);
  ctx.shadowColor = '#19e3ff';
  ctx.shadowBlur = Math.min(30, size * 0.45);
  const grad = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(25,227,255,0.92)');
  grad.addColorStop(0.55, 'rgba(155,107,255,0.92)');
  grad.addColorStop(1, 'rgba(255,46,136,0.92)');
  ctx.fillStyle = grad;
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.18);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, size * 0.055);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = Math.max(1.5, size * 0.035);
  roundRect(ctx, -size * 0.36, -size * 0.36, size * 0.72, size * 0.72, size * 0.12);
  ctx.stroke();
  text(ctx, '?', 0, size * 0.03, size * 0.62, '#ffffff');
  ctx.restore();
}

export function renderRace(ctx, state, time) {
  const segments = state.track.segments;
  const total = segments.length;
  const base = findSegment(segments, state.player.z);
  const basePct = (state.player.z % SEG_LEN) / SEG_LEN;
  const playerSeg = findSegment(segments, state.player.z);
  const playerPct = basePct;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
  drawBackground(ctx, state, time);

  // v2: live race position per racer for the name plates.
  [...state.racers]
    .sort((a, b) => (b.lap - a.lap) || (b.z - a.z))
    .forEach((r, i) => { r._pos = i + 1; });
  for (const seg of segments) seg.cars.length = 0;
  for (const rival of state.racers) {
    if (rival.isPlayer) continue;
    const seg = findSegment(segments, rival.z);
    seg.cars.push({ racer: rival, percent: (rival.z % SEG_LEN) / SEG_LEN });
  }

  let maxY = H;
  let x = 0;
  let dx = -(base.curve * basePct);
  const shortcutFrom = Math.floor(total * 0.795);
  const shortcutTo = Math.floor(total * 0.865);
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = segments[(base.index + n) % total];
    seg.looped = seg.index < base.index;
    seg.fog = 1 - Math.exp(-4.6 * Math.pow(n / DRAW_DIST, 2) * 0.55);
    seg.clip = maxY;
    const camZ = state.player.z - (seg.looped ? state.track.trackLength : 0);
    project(seg.p1, state.playerX * ROAD_W - x, CAMERA_H + playerY, camZ);
    project(seg.p2, state.playerX * ROAD_W - x - dx, CAMERA_H + playerY, camZ);
    x += dx;
    dx += seg.curve;
    seg.rendered = false;
    if (seg.p1.camera.z <= CAMERA_DEPTH) continue;
    if (seg.p2.screen.y >= seg.p1.screen.y) continue;
    if (seg.p2.screen.y >= maxY) continue;
    renderSegment(ctx, seg, seg.index >= shortcutFrom && seg.index <= shortcutTo);
    seg.rendered = true;
    maxY = seg.p1.screen.y;
  }
  // Sprites, item boxes and rival karts back to front.
  for (let n = DRAW_DIST - 1; n >= 0; n--) {
    const seg = segments[(base.index + n) % total];
    if (!seg.rendered && n > 2) continue;
    for (const sprite of seg.sprites) drawSprite(ctx, state, seg, sprite, time);
    for (const box of seg.items) drawItemBox(ctx, seg, box, time);
    for (const car of seg.cars) {
      const scale = seg.p1.screen.scale;
      const spriteScale = scale; // world units to screen via W/2 below
      const destX = seg.p1.screen.x + spriteScale * car.racer.offset * ROAD_W * W / 2;
      const destY = seg.p1.screen.y;
      const kartW = spriteScale * 575 * W / 2; // v2: rivals read bigger
      if (kartW < 9) continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip();
      drawKart(ctx, destX, destY, kartW, car.racer, {
        label: kartW > 62,
        position: car.racer._pos,
        spin: car.racer.spin > 0 ? time : 0,
        smoke: car.racer.spin > 0,
        flames: car.racer.spin <= 0 && car.racer.speed > MAX_SPEED * 0.93,
      });
      ctx.restore();
    }
  }
  drawPlayerKart(ctx, state, time);
  drawEffects(ctx, state, time);
}

function drawPlayerKart(ctx, state, time) {
  const speedPct = state.speed / MAX_SPEED;
  const bounce = state.phase === 'racing' ? Math.sin(time * 31) * speedPct * 2.2 : 0;
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 16 : 0;
  const cx = W / 2 + state.playerX * 26 + shakeX;
  const baseY = H - 26 + bounce;
  const kartW = 306;
  drawKart(ctx, cx, baseY, kartW, state.player, {
    tilt: state.drift !== 0 ? state.drift : state.steer * 0.55,
    smoke: state.drift !== 0,
    flames: state.boost > 0,
    label: false,
  });
  if (state.boost > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.26)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 10; i++) {
      const angle = (i / 14) * 6.28 + time * 2;
      const r0 = 330 + (i % 3) * 60;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(angle) * r0, H * 0.52 + Math.sin(angle) * r0 * 0.62);
      ctx.lineTo(W / 2 + Math.cos(angle) * (r0 + 90), H * 0.52 + Math.sin(angle) * (r0 + 90) * 0.62);
      ctx.stroke();
    }
    ctx.restore();
  }
}
function drawEffects(ctx, state, time) {
  // v2: festival fireworks fill the night sky in every shot.
  const bursts = [
    [0.16, 0.16, '#ff2e88'], [0.84, 0.13, '#19e3ff'], [0.62, 0.24, '#ffe45c'],
    [0.34, 0.30, '#7CFC6b'], [0.94, 0.34, '#ff7a1a'],
  ];
  ctx.save();
  ctx.lineCap = 'round';
  bursts.forEach(([bx, by, color], bi) => {
    const cx = bx * W;
    const cy = by * H;
    const R = 52 + (bi % 3) * 22;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283 + bi;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * R * 0.45, cy + Math.sin(a) * R * 0.45);
      ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * R * 1.08, cy + Math.sin(a) * R * 1.08, 2.6, 0, 6.29);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 6.29); ctx.fill();
  });
  ctx.restore();
  for (const s of state.sparks) {
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x * W, s.y * H, 4.6, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(s.x * W, s.y * H, 1.8, 0, 6.29);
    ctx.fill();
  }
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x * W, c.y * H);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-6, -3, 12, 6);
    ctx.restore();
  }
  const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(8,2,24,0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
}

function panel(ctx, x, y, w, h, fill = 'rgba(13,6,36,0.78)', stroke = 'rgba(25,227,255,0.75)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

export function drawHud(ctx, state, time) {
  const lap = clamp(state.player.lap, 1, TOTAL_LAPS);
  // Top-left: position + lap counter + race clock.
  panel(ctx, 18, 16, 276, 132);
  text(ctx, 'POSITION', 42, 42, 17, '#19e3ff', 'left', 900, 'Arial, sans-serif');
  outlinedText(ctx, `${state.position}`, 78, 96, 74, '#ffe45c', '#160a33', 8);
  text(ctx, '/ 8', 132, 108, 34, '#ffffff', 'left');
  text(ctx, `LAP ${lap}/${TOTAL_LAPS}`, 192, 58, 27, lap === TOTAL_LAPS ? '#ff2e88' : '#ffffff', 'left');
  text(ctx, `⏱ ${fmtTime(state.time)}`, 192, 96, 21, '#cfe9ff', 'left', 700, 'Arial, sans-serif');
  if (state.bestLap < Infinity) {
    text(ctx, `BEST ${fmtTime(state.bestLap)}`, 42, 136, 16, '#7CFC6b', 'left', 700, 'Arial, sans-serif');
  }
  // Top-center title ribbon.
  panel(ctx, W / 2 - 218, 14, 436, 52, 'rgba(13,6,36,0.66)', 'rgba(255,46,136,0.8)');
  text(ctx, '🏁 NEON RIDGE KART GP', W / 2, 41, 29, '#ffffff');
  // Top-right: speed + held item.
  panel(ctx, W - 286, 16, 268, 132);
  const kmh = Math.round((state.speed / MAX_SPEED) * 186);
  outlinedText(ctx, `${kmh}`, W - 196, 72, 62, state.boost > 0 ? '#ff9a1a' : '#ffffff', '#160a33', 7);
  text(ctx, 'km/h', W - 112, 88, 22, '#19e3ff', 'left');
  const item = state.item ? ITEMS[state.item] : null;
  const flash = state.itemFlash > 0 ? 0.55 + state.itemFlash * 0.45 : 1;
  ctx.save();
  ctx.globalAlpha = flash;
  ctx.fillStyle = item ? item.color : 'rgba(255,255,255,0.13)';
  roundRect(ctx, W - 268, 104, 232, 36, 10);
  ctx.fill();
  ctx.restore();
  text(
    ctx,
    item ? `${item.icon} ${item.label}  [SPACE]` : 'ITEM  —  grab a ? box',
    W - 152, 123, item ? 19 : 17, item ? '#ffffff' : '#aeb8d8',
  );
  drawStandings(ctx, state);
  drawMinimap(ctx, state);
  // Bottom-right controls + drift meter.
  panel(ctx, W - 300, H - 92, 282, 74, 'rgba(13,6,36,0.62)', 'rgba(255,255,255,0.28)');
  text(ctx, '←→ steer · ↑ gas · SHIFT drift', W - 159, H - 68, 17, '#e8ecff', 'center', 700, 'Arial, sans-serif');
  text(ctx, 'SPACE item · P pause · M mute', W - 159, H - 42, 17, '#aeb8d8', 'center', 700, 'Arial, sans-serif');
  if (state.driftCharge > 0.02 || state.boost > 0) {
    const meterW = 340;
    panel(ctx, W / 2 - meterW / 2 - 12, H - 50, meterW + 24, 42, 'rgba(13,6,36,0.88)', '#ff9a1a');
    text(ctx, state.boost > 0 ? 'BOOST!' : 'DRIFT', W / 2 - meterW / 2 + 16, H - 29, 19, '#ffe45c', 'left');
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, W / 2 - meterW / 2 + 104, H - 39, meterW - 118, 20, 10);
    ctx.fill();
    const fill = state.boost > 0 ? clamp(state.boost / 3, 0, 1) : state.driftCharge;
    const grad = ctx.createLinearGradient(W / 2 - meterW / 2, 0, W / 2 + meterW / 2, 0);
    grad.addColorStop(0, '#ffe45c'); grad.addColorStop(0.6, '#ff7a1a'); grad.addColorStop(1, '#19e3ff');
    ctx.fillStyle = grad;
    roundRect(ctx, W / 2 - meterW / 2 + 104, H - 39, (meterW - 118) * fill, 20, 10);
    ctx.fill();
  }
  if (state.banner && state.phase === 'racing') {
    const pulse = 1 + Math.sin(time * 9) * 0.03;
    ctx.save();
    ctx.translate(W / 2, 128);
    ctx.scale(pulse, pulse);
    outlinedText(ctx, state.banner, 0, 0, 46, '#ffe45c', '#5c0a34', 9);
    ctx.restore();
  }
  if (state.phase === 'countdown') {
    const n = Math.ceil(state.countdown);
    for (let i = 0; i < 3; i++) {
      const lit = state.countdown <= 3 - i;
      ctx.save();
      ctx.shadowColor = lit ? '#ff2e35' : 'transparent';
      ctx.shadowBlur = lit ? 28 : 0;
      ctx.fillStyle = lit ? '#ff2e35' : 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(W / 2 - 76 + i * 76, 216, 29, 0, 6.29);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#160a33';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(W / 2 - 76 + i * 76, 216, 29, 0, 6.29); ctx.stroke();
    }
    if (n >= 1 && n <= 3) outlinedText(ctx, String(n), W / 2, 326, 116, '#ffffff', '#5c0a34', 13);
    outlinedText(ctx, 'ON THE GRID — 8 KARTS · 3 LAPS', W / 2, H - 118, 30, '#ffe45c', '#160a33', 7);
  }
}

function drawStandings(ctx, state) {
  const order = standings(state);
  const x = W - 196; const y = 164; const w = 178; const rowH = 27;
  panel(ctx, x, y, w, rowH * 8 + 34, 'rgba(13,6,36,0.66)', 'rgba(255,255,255,0.30)');
  text(ctx, 'STANDINGS', x + w / 2, y + 18, 16, '#19e3ff');
  order.forEach((racer, i) => {
    const ry = y + 36 + i * rowH + rowH / 2 - 2;
    if (racer.isPlayer) {
      ctx.fillStyle = 'rgba(255,207,63,0.30)';
      roundRect(ctx, x + 6, ry - 12, w - 12, 24, 8);
      ctx.fill();
    }
    text(ctx, `${i + 1}`, x + 24, ry, 17, '#ffffff', 'center', 900, 'Arial, sans-serif');
    ctx.fillStyle = racer.color;
    ctx.beginPath(); ctx.arc(x + 48, ry, 8, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, racer.name, x + 64, ry, 17, racer.isPlayer ? '#ffe45c' : '#e8ecff', 'left', 900, 'Arial, sans-serif');
    text(ctx, racer.finished ? '🏁' : `L${clamp(racer.lap, 1, TOTAL_LAPS)}`, x + w - 26, ry, 15, '#aeb8d8', 'center', 700, 'Arial, sans-serif');
  });
}

function drawMinimap(ctx, state) {
  const x = 18; const y = H - 196; const w = 208; const h = 178;
  panel(ctx, x, y, w, h, 'rgba(13,6,36,0.66)', 'rgba(255,255,255,0.30)');
  text(ctx, 'NEON RIDGE MAP', x + w / 2, y + 20, 15, '#19e3ff');
  const pts = state.minimap;
  const px = (p) => x + 22 + p.x * (w - 44);
  const py = (p) => y + 40 + p.y * (h - 62);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(px(p), py(p)); else ctx.lineTo(px(p), py(p)); });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#3d3a52';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Start/finish marker.
  const start = pts[22 % pts.length];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px(start) - 7, py(start) - 7, 14, 14);
  ctx.fillStyle = '#14101f';
  ctx.fillRect(px(start) - 7, py(start) - 7, 7, 7);
  ctx.fillRect(px(start), py(start), 7, 7);
  for (const racer of state.racers) {
    const idx = Math.floor(racer.z / SEG_LEN) % pts.length;
    const p = pts[idx];
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.arc(px(p), py(p), racer.isPlayer ? 7 : 5, 0, 6.29);
    ctx.fill();
    ctx.strokeStyle = racer.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

export function drawTitle(ctx, state, time) {
  ctx.fillStyle = 'rgba(10,3,30,0.44)';
  ctx.fillRect(0, 0, W, H);
  outlinedText(ctx, 'NEON RIDGE', W / 2, 150, 92, '#ffe45c', '#5c0a34', 13);
  outlinedText(ctx, 'KART  GRAND  PRIX', W / 2, 232, 62, '#19e3ff', '#160a33', 11);
  text(ctx, '8 karts · 3 laps · drift boost · item-box comebacks · one finish arch', W / 2, 292, 25, '#ffffff', 'center', 700, 'Arial, sans-serif');
  const features = [
    ['🌶 CHILI', 'flame boost'], ['● INK', 'spin rivals ahead'], ['◎ MAGNET', 'slingshot pull'],
  ];
  features.forEach(([name, desc], i) => {
    const fx = W / 2 - 360 + i * 360;
    panel(ctx, fx - 158, 330, 316, 86, 'rgba(13,6,36,0.80)', ['#ff3b30', '#9b6bff', '#19e3ff'][i]);
    text(ctx, name, fx, 362, 30, '#ffffff');
    text(ctx, desc, fx, 394, 20, '#cfe9ff', 'center', 700, 'Arial, sans-serif');
  });
  const pulse = 0.75 + Math.sin(time * 4.5) * 0.25;
  ctx.save();
  ctx.globalAlpha = pulse;
  panel(ctx, W / 2 - 270, 452, 540, 78, '#ff2e88', '#ffe45c');
  text(ctx, '▶  CLICK OR PRESS ENTER TO RACE', W / 2, 492, 31, '#ffffff');
  ctx.restore();
  panel(ctx, W / 2 - 430, 556, 860, 104, 'rgba(13,6,36,0.78)', 'rgba(255,255,255,0.30)');
  text(ctx, '← → / A D steer    ↑ / W gas    ↓ / S brake    SHIFT + steer = drift (release for boost)', W / 2, 590, 21, '#e8ecff', 'center', 700, 'Arial, sans-serif');
  text(ctx, 'SPACE use item    hold mouse + move to steer    P pause    M mute    R restart', W / 2, 626, 21, '#aeb8d8', 'center', 700, 'Arial, sans-serif');
}

export function drawFinished(ctx, state) {
  const order = standings(state);
  ctx.fillStyle = 'rgba(10,3,30,0.52)';
  ctx.fillRect(0, 0, W, H);
  const place = order.indexOf(state.player) + 1;
  outlinedText(ctx, place === 1 ? '🏆 YOU WIN THE GP!' : `🏁 FINISHED ${place}${place === 2 ? 'ND' : place === 3 ? 'RD' : 'TH'}`, W / 2, 108, 64, '#ffe45c', '#5c0a34', 11);
  text(ctx, `Race ${fmtTime(state.player.finishTime)} · Best lap ${fmtTime(state.bestLap)} · Last lap ${fmtTime(state.lastLap)}`, W / 2, 162, 26, '#ffffff', 'center', 700, 'Arial, sans-serif');
  const x = W / 2 - 300; const y = 196; const w = 600; const rowH = 44;
  panel(ctx, x, y, w, rowH * 8 + 26, 'rgba(13,6,36,0.88)', '#ffcf3f');
  order.forEach((racer, i) => {
    const ry = y + 16 + i * rowH + rowH / 2;
    if (racer.isPlayer) {
      ctx.fillStyle = 'rgba(255,207,63,0.30)';
      roundRect(ctx, x + 10, ry - 19, w - 20, 38, 10);
      ctx.fill();
    }
    text(ctx, i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}`, x + 52, ry, 27, '#ffffff');
    ctx.fillStyle = racer.color;
    ctx.beginPath(); ctx.arc(x + 112, ry, 14, 0, 6.29); ctx.fill();
    text(ctx, racer.name, x + 142, ry, 27, racer.isPlayer ? '#ffe45c' : '#ffffff', 'left');
    text(ctx, racer.finished ? fmtTime(racer.finishTime) : `LAP ${clamp(racer.lap, 1, TOTAL_LAPS)}/${TOTAL_LAPS}`, x + w - 44, ry, 23, '#cfe9ff', 'right', 700, 'Arial, sans-serif');
  });
  panel(ctx, W / 2 - 250, y + rowH * 8 + 48, 500, 64, '#ff2e88', '#ffe45c');
  text(ctx, '↻  PRESS R OR CLICK TO RACE AGAIN', W / 2, y + rowH * 8 + 81, 26, '#ffffff');
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10,3,30,0.62)';
  ctx.fillRect(0, 0, W, H);
  outlinedText(ctx, '⏸ PAUSED', W / 2, H / 2 - 30, 72, '#ffffff', '#160a33', 11);
  text(ctx, 'Press P or Esc to resume · R to restart', W / 2, H / 2 + 42, 26, '#cfe9ff', 'center', 700, 'Arial, sans-serif');
}
