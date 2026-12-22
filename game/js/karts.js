"use strict";
/* karts.js — the eight original racers and the driving model: throttle,
   steering, drift with chargeable boost tiers, spin-outs and collisions. */

const RACER_ROSTER = [
  { name: "You",        body: "#ffcf3f", trim: "#b84a2b", helmet: "#fff3cf", skill: 1.0 },
  { name: "Pico",       body: "#37c8d9", trim: "#155e75", helmet: "#e0fbff", skill: 0.985 },
  { name: "Marisol",    body: "#ff6b9d", trim: "#8e2a52", helmet: "#ffe3ee", skill: 0.975 },
  { name: "Bram",       body: "#7ed957", trim: "#2f6b1e", helmet: "#eaffdf", skill: 0.965 },
  { name: "Yuki",       body: "#b388ff", trim: "#4a2a8e", helmet: "#f1e8ff", skill: 0.955 },
  { name: "Tomas",      body: "#ff8a3d", trim: "#8e4a12", helmet: "#ffedd9", skill: 0.945 },
  { name: "Nia",        body: "#4d96ff", trim: "#1e3a8e", helmet: "#e1ecff", skill: 0.935 },
  { name: "Old Fenwick", body: "#e8e3d5", trim: "#6b6350", helmet: "#ffffff", skill: 0.925 }
];

const KART_PHYSICS = {
  topSpeed: 430,          /* world units per second on tarmac */
  reverseSpeed: 130,
  accel: 330,
  brake: 520,
  steerRate: 2.55,        /* radians per second at full lock */
  driftSteerBonus: 1.45,
  grip: 7.5,              /* how fast velocity aligns with heading */
  driftGrip: 1.7,
  boostSpeed: 620,
  spinSeconds: 1.15
};

function createKart(rosterIndex, slot) {
  const pose = gridSlot(slot);
  const near = nearestSampleGlobal(pose.x, pose.y);
  return {
    rosterIndex,
    name: RACER_ROSTER[rosterIndex].name,
    colors: RACER_ROSTER[rosterIndex],
    isPlayer: rosterIndex === 0,
    x: pose.x, y: pose.y, vx: 0, vy: 0,
    heading: pose.angle,
    steerVisual: 0,
    drifting: false, driftDir: 0, driftCharge: 0, driftTier: 0,
    boostTimer: 0, boostTier: 0,
    spinTimer: 0, spinAngle: 0,
    shieldTimer: 0, magnetTimer: 0,
    item: null, itemRoulette: 0,
    coins: 0,
    sampleIndex: near.index,
    progress: 0, lastProgress: 0, lap: 1,
    finished: false, finishTime: 0,
    aiOffset: (rosterIndex % 3 - 1) * 34,
    aiWobble: rosterIndex * 1.7,
    trail: []
  };
}

function kartSpeed(kart) {
  return Math.hypot(kart.vx, kart.vy);
}

function forwardSpeed(kart) {
  return kart.vx * Math.cos(kart.heading) + kart.vy * Math.sin(kart.heading);
}

/* One physics step. controls = {throttle:-1..1, steer:-1..1, drift:bool}.
   Returns event flags the caller turns into sound and particles. */
function stepKart(kart, controls, dt, raceLive) {
  const events = {};
  const surface = surfaceAt(kart.x, kart.y, kart.sampleIndex);
  kart.sampleIndex = surface.index;
  kart.surface = surface.kind;

  if (kart.spinTimer > 0) {
    kart.spinTimer -= dt;
    kart.spinAngle += dt * 11;
    kart.vx *= Math.pow(0.12, dt);
    kart.vy *= Math.pow(0.12, dt);
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    if (kart.spinTimer <= 0) { kart.spinAngle = 0; events.recovered = true; }
    return events;
  }

  const speed = forwardSpeed(kart);
  const speedRatio = Math.min(1, Math.abs(speed) / KART_PHYSICS.topSpeed);

  /* Steering bites harder with speed, and drifting widens the arc. */
  const wantDrift = controls.drift && Math.abs(controls.steer) > 0.15 && speed > 150;
  if (wantDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftDir = Math.sign(controls.steer);
    kart.driftCharge = 0;
    kart.driftTier = 0;
  }
  if (kart.drifting) {
    if (!controls.drift || speed < 90) {
      if (kart.driftTier > 0) {
        kart.boostTimer = 0.55 + kart.driftTier * 0.45;
        kart.boostTier = kart.driftTier;
        events.driftBoost = kart.driftTier;
      }
      kart.drifting = false;
      kart.driftCharge = 0;
      kart.driftTier = 0;
    } else {
      kart.driftCharge += dt * (0.75 + Math.abs(controls.steer) * 0.55);
      const tier = kart.driftCharge > 1.7 ? 2 : kart.driftCharge > 0.8 ? 1 : 0;
      if (tier > kart.driftTier) { kart.driftTier = tier; events.driftTierUp = tier; }
    }
  }

  const steerAuthority = (0.35 + speedRatio * 0.85) * (kart.drifting ? KART_PHYSICS.driftSteerBonus : 1);
  const steerInput = kart.drifting
    ? kart.driftDir * (0.55 + Math.max(0, controls.steer * kart.driftDir) * 0.65)
    : controls.steer;
  if (raceLive) kart.heading += steerInput * KART_PHYSICS.steerRate * steerAuthority * dt * (speed < 0 ? -1 : 1);
  kart.steerVisual += ((controls.steer || 0) - kart.steerVisual) * Math.min(1, dt * 10);

  /* Split velocity into forward / lateral; grip kills the lateral part. */
  const fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
  const rx = -fy, ry = fx;
  let vF = kart.vx * fx + kart.vy * fy;
  let vR = kart.vx * rx + kart.vy * ry;

  const boosting = kart.boostTimer > 0;
  if (boosting) kart.boostTimer -= dt;
  const coinBonus = 1 + Math.min(12, kart.coins) * 0.005;
  const top = (boosting ? KART_PHYSICS.boostSpeed : KART_PHYSICS.topSpeed * coinBonus) *
    (surface.kind === "sand" ? 0.55 : surface.kind === "shallows" ? 0.42 : 1);

  if (raceLive && controls.throttle > 0) {
    vF += KART_PHYSICS.accel * controls.throttle * dt * (vF < top ? 1 : 0.15);
  } else if (raceLive && controls.throttle < 0) {
    vF += (vF > 12 ? -KART_PHYSICS.brake : -KART_PHYSICS.accel * 0.55) * dt;
    vF = Math.max(vF, -KART_PHYSICS.reverseSpeed);
  }
  if (boosting) vF += 560 * dt;
  vF -= vF * (0.32 + surface.drag * 0.55) * dt;
  if (vF > top) vF -= (vF - top) * Math.min(1, dt * 2.2);

  const grip = (kart.drifting ? KART_PHYSICS.driftGrip : KART_PHYSICS.grip) * surface.grip;
  vR -= vR * Math.min(1, grip * dt);

  kart.vx = fx * vF + rx * vR;
  kart.vy = fy * vF + ry * vR;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.boosting = boosting;
  return events;
}

/* A hit spins the kart exactly once, unless a bubble shield absorbs it. */
function hitKart(kart, source) {
  if (kart.spinTimer > 0 || kart.finished) return "ignored";
  if (kart.shieldTimer > 0) {
    kart.shieldTimer = 0;
    return "shielded";
  }
  kart.spinTimer = KART_PHYSICS.spinSeconds;
  kart.spinAngle = 0;
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.driftTier = 0;
  kart.boostTimer = 0;
  kart.hitBy = source;
  return "spun";
}

/* Soft body collisions: karts shove each other instead of overlapping. */
function resolveKartCollisions(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = 46;
      if (d2 > min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (min - d) / 2;
      const nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        a.vx += nx * rel * 0.55; a.vy += ny * rel * 0.55;
        b.vx -= nx * rel * 0.55; b.vy -= ny * rel * 0.55;
        a.bumped = b.bumped = true;
      }
    }
  }
}

/* Race progress in metres along the centreline, unwrapped across laps.
   The pier shortcut rejoins ahead, so progress follows the nearest sample
   and the unwrap keeps it monotonic through the cut. */
function updateKartProgress(kart) {
  const near = nearestSample(kart.x, kart.y, kart.sampleIndex);
  kart.sampleIndex = near.index;
  const s = SAMPLES[near.index];
  const fx = Math.cos(s.angle), fy = Math.sin(s.angle);
  const along = (kart.x - s.x) * fx + (kart.y - s.y) * fy;
  let raw = s.dist + along;
  const prevRaw = ((kart.progress % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  let delta = raw - prevRaw;
  if (delta > TRACK_LENGTH / 2) delta -= TRACK_LENGTH;
  if (delta < -TRACK_LENGTH / 2) delta += TRACK_LENGTH;
  /* Ignore wild jumps from cutting across the infield. */
  delta = Math.max(-60, Math.min(90, delta));
  kart.lastProgress = kart.progress;
  kart.progress += delta;
  kart.lap = Math.max(1, Math.min(TOTAL_LAPS, Math.floor(kart.progress / TRACK_LENGTH) + 1));
  return delta;
}
