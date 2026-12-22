"use strict";
/* track.js — the Lantern Reef circuit: spline centreline, shortcut pier,
   item crates, coin lines, boost pads, scenery and surface queries. */

const TRACK_WIDTH = 168;
const TOTAL_LAPS = 3;
const TRACK_NAME = "Lantern Reef Circuit";

/* Control points of the sunset loop, clockwise from the start straight. */
const TRACK_CONTROL_POINTS = [
  [0, 620], [520, 640], [980, 560], [1260, 300], [1240, -60],
  [980, -300], [1010, -640], [700, -880], [300, -820], [60, -1020],
  [-420, -980], [-760, -760], [-700, -420], [-1020, -180], [-1080, 220],
  [-820, 520], [-420, 560]
];

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
  ];
}

function buildCentreline() {
  const pts = TRACK_CONTROL_POINTS, samples = [], perSegment = 42;
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[(i + pts.length - 1) % pts.length], p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length], p3 = pts[(i + 2) % pts.length];
    for (let j = 0; j < perSegment; j++) {
      const [x, y] = catmullRomPoint(p0, p1, p2, p3, j / perSegment);
      samples.push({ x, y, angle: 0, dist: 0 });
    }
  }
  let total = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    a.dist = total;
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return { samples, length: total };
}

const CENTRELINE = buildCentreline();
const SAMPLES = CENTRELINE.samples;
const TRACK_LENGTH = CENTRELINE.length;

/* The rickety pier shortcut cuts the lighthouse bay on the east side:
   shorter, but narrow, planked, and edged with slow wet sand. */
function sampleAtFraction(fraction) {
  const idx = ((Math.floor(fraction * SAMPLES.length) % SAMPLES.length) + SAMPLES.length) % SAMPLES.length;
  return SAMPLES[idx];
}
const SHORTCUT = (() => {
  const a = sampleAtFraction(0.155), b = sampleAtFraction(0.265);
  return { ax: a.x, ay: a.y, bx: b.x, by: b.y, width: 92 };
})();

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t, cy = ay + dy * t;
  return { dist: Math.hypot(px - cx, py - cy), t, cx, cy };
}

/* Nearest centreline sample near a hint index (karts move smoothly). */
function nearestSample(x, y, hint) {
  const n = SAMPLES.length;
  let best = hint, bestD = Infinity;
  for (let k = -70; k <= 90; k++) {
    const i = (((hint + k) % n) + n) % n;
    const s = SAMPLES[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

function nearestSampleGlobal(x, y) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < SAMPLES.length; i += 3) {
    const s = SAMPLES[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return nearestSample(x, y, best);
}

/* Surface under a point: road, pier planks, wet sand, or open water edge. */
function surfaceAt(x, y, hintIndex) {
  const near = nearestSample(x, y, hintIndex);
  const pier = distanceToSegment(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by);
  if (pier.dist < SHORTCUT.width / 2) return { kind: "pier", grip: 0.92, drag: 0.35, index: near.index, off: pier.dist };
  if (near.dist < TRACK_WIDTH / 2) return { kind: "road", grip: 1, drag: 0, index: near.index, off: near.dist };
  if (near.dist < TRACK_WIDTH / 2 + 130 || pier.dist < SHORTCUT.width / 2 + 90) {
    return { kind: "sand", grip: 0.72, drag: 2.6, index: near.index, off: near.dist };
  }
  return { kind: "shallows", grip: 0.6, drag: 4.2, index: near.index, off: near.dist };
}

/* Lantern crates: two rows of item pickups across the racing line. */
function buildItemCrates() {
  const crates = [];
  const rows = [0.06, 0.21, 0.36, 0.52, 0.68, 0.84];
  for (const f of rows) {
    const s = sampleAtFraction(f);
    const nx = Math.cos(s.angle + Math.PI / 2), ny = Math.sin(s.angle + Math.PI / 2);
    for (const off of [-52, 0, 52]) {
      crates.push({ x: s.x + nx * off, y: s.y + ny * off, active: true, timer: 0, spin: Math.random() * 6 });
    }
  }
  /* One tempting crate mid-pier rewards the shortcut line. */
  crates.push({ x: (SHORTCUT.ax + SHORTCUT.bx) / 2, y: (SHORTCUT.ay + SHORTCUT.by) / 2, active: true, timer: 0, spin: 1 });
  return crates;
}

/* Coin arcs hugging the inside of bends, plus a rich line down the pier. */
function buildCoins() {
  const coins = [];
  const arcs = [[0.10, -48], [0.30, 46], [0.44, -50], [0.58, 48], [0.74, -46], [0.90, 44]];
  for (const [f, off] of arcs) {
    for (let k = 0; k < 6; k++) {
      const s = sampleAtFraction(f + k * 0.006);
      const nx = Math.cos(s.angle + Math.PI / 2), ny = Math.sin(s.angle + Math.PI / 2);
      coins.push({ x: s.x + nx * off, y: s.y + ny * off, taken: false, phase: k * 0.7 });
    }
  }
  for (let k = 1; k <= 5; k++) {
    const t = k / 6;
    coins.push({
      x: SHORTCUT.ax + (SHORTCUT.bx - SHORTCUT.ax) * t,
      y: SHORTCUT.ay + (SHORTCUT.by - SHORTCUT.ay) * t,
      taken: false, phase: k
    });
  }
  return coins;
}

/* Lantern boost pads on corner exits. */
function buildBoostPads() {
  return [0.135, 0.47, 0.79].map((f) => {
    const s = sampleAtFraction(f);
    return { x: s.x, y: s.y, angle: s.angle };
  });
}

/* Deterministic scenery: palms, lantern posts, rocks and beach umbrellas
   scattered off the road so every camera angle has something to read. */
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function buildScenery() {
  const rand = seededRandom(20261222);
  const items = [];
  const kinds = ["palm", "palm", "lantern", "rock", "umbrella", "lantern", "palm", "crate-stack"];
  for (let i = 0; i < 260; i++) {
    const x = -1500 + rand() * 3300, y = -1350 + rand() * 2400;
    const near = nearestSampleGlobal(x, y);
    const pier = distanceToSegment(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by);
    if (near.dist < TRACK_WIDTH / 2 + 46 || pier.dist < SHORTCUT.width / 2 + 40) continue;
    items.push({ kind: kinds[i % kinds.length], x, y, scale: 0.8 + rand() * 0.55, hue: rand() });
  }
  /* The lighthouse stands inside the bay the pier shortcut crosses. */
  items.push({ kind: "lighthouse", x: 1330, y: -330, scale: 1, hue: 0 });
  items.push({ kind: "lighthouse", x: -260, y: -560, scale: 0.8, hue: 0.5 });
  return items;
}

const SCENERY = buildScenery();

/* Start grid: two staggered columns just behind the finish line. */
function gridSlot(slot) {
  const back = 90 + Math.floor(slot / 2) * 92;
  const side = slot % 2 === 0 ? -42 : 42;
  const s = sampleAtFraction(0.995);
  const fx = Math.cos(s.angle), fy = Math.sin(s.angle);
  const nx = Math.cos(s.angle + Math.PI / 2), ny = Math.sin(s.angle + Math.PI / 2);
  return {
    x: s.x - fx * back + nx * side,
    y: s.y - fy * back + ny * side,
    angle: s.angle
  };
}

function finishLinePose() {
  const s = sampleAtFraction(0.995);
  return { x: s.x, y: s.y, angle: s.angle };
}
