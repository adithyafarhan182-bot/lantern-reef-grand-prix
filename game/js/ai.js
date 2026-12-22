"use strict";
/* ai.js — rival drivers: racing-line following with per-driver offsets,
   corner braking, occasional drifts and item use, mild rubber-banding. */

function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/* A point ahead on the centreline, shifted to this driver's line. */
function racingLinePoint(kart, lookahead) {
  const idx = (kart.sampleIndex + lookahead) % SAMPLES.length;
  const s = SAMPLES[idx];
  const nx = Math.cos(s.angle + Math.PI / 2), ny = Math.sin(s.angle + Math.PI / 2);
  const weave = Math.sin(kart.aiWobble + kart.progress * 0.0016) * 16;
  return { x: s.x + nx * (kart.aiOffset + weave), y: s.y + ny * (kart.aiOffset + weave), angle: s.angle };
}

/* How sharp is the road ahead? Drives braking and drift decisions. */
function cornerSharpness(kart) {
  const here = SAMPLES[kart.sampleIndex].angle;
  const ahead = SAMPLES[(kart.sampleIndex + 46) % SAMPLES.length].angle;
  return Math.abs(angleWrap(ahead - here));
}

function aiControls(kart, race, dt) {
  const speed = kartSpeed(kart);
  const lookahead = Math.floor(16 + speed * 0.075);
  const target = racingLinePoint(kart, lookahead);

  /* Dodge ink slicks sitting on the line. */
  let tx = target.x, ty = target.y;
  for (const slick of race.world.slicks) {
    const d = Math.hypot(slick.x - kart.x, slick.y - kart.y);
    if (d < 190) {
      const side = Math.sign((slick.x - kart.x) * Math.sin(kart.heading) - (slick.y - kart.y) * Math.cos(kart.heading)) || 1;
      tx += Math.cos(kart.heading + Math.PI / 2) * side * 70;
      ty += Math.sin(kart.heading + Math.PI / 2) * side * 70;
    }
  }

  /* Bold rivals (odd roster slots) dive for the pier shortcut when the
     entry is near and they are not protecting a lead. */
  const fraction = kart.sampleIndex / SAMPLES.length;
  const nearPierEntry = fraction > 0.125 && fraction < 0.175;
  const onPier = kart.surface === "pier";
  if ((nearPierEntry || onPier) && kart.rosterIndex % 2 === 1 && (kart.position || 5) > 2) {
    const t = onPier ? 0.92 : 0.45;
    tx = SHORTCUT.ax + (SHORTCUT.bx - SHORTCUT.ax) * t;
    ty = SHORTCUT.ay + (SHORTCUT.by - SHORTCUT.ay) * t;
  }

  const want = Math.atan2(ty - kart.y, tx - kart.x);
  const error = angleWrap(want - kart.heading);
  const steer = Math.max(-1, Math.min(1, error * 2.1));

  const sharp = cornerSharpness(kart);
  const skill = kart.colors.skill;
  /* Rubber-band gently toward the player so the pack stays in the race. */
  const gap = race.player.progress - kart.progress;
  const band = Math.max(-0.045, Math.min(0.075, gap * 0.000045));
  const targetSpeed = KART_PHYSICS.topSpeed * skill * (1 + band) *
    (sharp > 0.85 ? 0.62 : sharp > 0.5 ? 0.78 : 1);

  let throttle = 1;
  if (speed > targetSpeed + 26) throttle = -0.55;
  else if (speed > targetSpeed) throttle = 0.25;
  if (Math.abs(error) > 1.15 && speed > 170) throttle = -0.4;

  /* Committed drivers drift the hairpins and cash the boost on exit. */
  const wantsDrift = sharp > 0.62 && speed > 235 && Math.abs(steer) > 0.45;
  if (wantsDrift && !kart.aiDriftUntil) kart.aiDriftUntil = race.time + 0.9 + Math.random() * 0.7;
  const drift = Boolean(kart.aiDriftUntil && race.time < kart.aiDriftUntil && sharp > 0.3);
  if (kart.aiDriftUntil && race.time >= kart.aiDriftUntil) kart.aiDriftUntil = 0;

  /* Use items with a little theatre delay, rockets only with a target. */
  if (kart.item && kart.itemRoulette <= 0 && race.state === "racing") {
    kart.aiItemTimer = (kart.aiItemTimer || 0) + dt;
    const ready = kart.aiItemTimer > 1.2 + (kart.rosterIndex % 3) * 0.7;
    if (ready) {
      const item = useItem(kart, race.world, race.karts);
      if (item) race.onItemUsed(kart, item);
      kart.aiItemTimer = 0;
    }
  } else {
    kart.aiItemTimer = 0;
  }

  return { throttle, steer, drift };
}

/* Player controls from keyboard state plus optional mouse steering. */
function playerControls(keys, mouse) {
  let steer = 0;
  if (keys.left) steer -= 1;
  if (keys.right) steer += 1;
  if (mouse.steering) steer = Math.max(-1, Math.min(1, mouse.steerAmount));
  return {
    throttle: keys.up ? 1 : keys.down ? -1 : 0,
    steer,
    drift: keys.drift
  };
}
