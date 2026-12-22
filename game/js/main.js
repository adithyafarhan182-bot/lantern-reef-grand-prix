"use strict";
/* main.js — race orchestration: states (title, countdown, racing, paused,
   finished), input, camera, lap/position bookkeeping and the game loop. */

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const keys = { up: false, down: false, left: false, right: false, drift: false };
const mouse = { steering: false, steerAmount: 0, startX: 0 };

const race = {
  state: "title",
  time: 0,
  raceTime: 0,
  countdown: 0,
  lastCountShown: 99,
  karts: [],
  player: null,
  world: null,
  standings: [],
  camera: { x: 0, y: 0, angle: 0, zoom: 1.02 },
  finalLapAnnounced: false,
  onItemUsed(kart, item) { announceItemUse(kart, item); }
};

function resetRace() {
  race.karts = RACER_ROSTER.map((_, i) => createKart(i, i));
  race.player = race.karts[0];
  race.world = createItemWorld();
  race.raceTime = 0;
  race.finalLapAnnounced = false;
  race.pierToastShown = false;
  race.wrongWayTimer = 0;
  /* Grid order is the starting order: player starts at the back. */
  race.karts.forEach((kart, i) => {
    kart.progress = -i * 18;
    kart.position = i + 1;
  });
  race.standings = [...race.karts];
  snapCameraToPlayer();
}

function snapCameraToPlayer() {
  const p = race.player;
  race.camera.x = p.x + Math.cos(p.heading) * 120;
  race.camera.y = p.y + Math.sin(p.heading) * 120;
  race.camera.angle = p.heading;
}

function startCountdown() {
  resetRace();
  race.state = "countdown";
  race.countdown = 3.6;
  race.lastCountShown = 99;
  document.getElementById("title-screen").hidden = true;
  document.getElementById("results-screen").hidden = true;
  document.getElementById("pause-screen").hidden = true;
  SoundBank.unlock();
}

function announceItemUse(kart, item) {
  if (item === "rocket") SoundBank.rocketLaunch();
  else if (item === "shield") SoundBank.shieldUp();
  else if (item === "ink") SoundBank.inkDrop();
  else if (item === "magnet") SoundBank.magnet();
  else if (item === "boost") SoundBank.boost();
  if (kart.isPlayer) Hud.toast(ITEM_DEFS[item].name + "!");
}

function handleItemEvent(name, kart) {
  if (name === "crate" && kart.isPlayer) { SoundBank.pickup(); Hud.toast("Lantern crate!"); }
  else if (name === "item-ready" && kart.isPlayer) Hud.toast(ITEM_DEFS[kart.item].name + " — SPACE to use");
  else if (name === "coin" && kart.isPlayer) SoundBank.coin();
  else if (name === "pad" && kart.isPlayer) { SoundBank.boost(); Hud.toast("Lantern boost pad!"); }
  else if (name === "rocket-hit") {
    SoundBank.spinOut();
    Hud.toast(kart.isPlayer ? "Paper Rocket hit you!" : kart.name + " spun out!");
  } else if (name === "ink-hit") {
    SoundBank.spinOut();
    Hud.toast(kart.isPlayer ? "Ink Slick! You spun out" : kart.name + " hit the ink!");
  } else if (name === "shield-block") {
    SoundBank.shieldUp();
    Hud.toast(kart.isPlayer ? "Bubble Shield saved you!" : kart.name + "'s shield blocked it");
  }
}

function updateStandings() {
  race.standings = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  race.standings.forEach((kart, i) => { kart.position = i + 1; });
}

function stepRace(dt) {
  race.time += dt;
  if (race.state === "countdown") {
    race.countdown -= dt;
    const shown = Math.ceil(race.countdown - 0.6);
    if (shown !== race.lastCountShown && shown >= 0) {
      race.lastCountShown = shown;
      if (shown > 0) { Hud.banner(String(shown)); SoundBank.countBeep(false); }
      else { Hud.banner("GO!"); SoundBank.countBeep(true); }
    }
    if (race.countdown <= 0.6 && race.state === "countdown") {
      race.state = "racing";
      setTimeout(() => Hud.banner(null), 650);
    }
    /* Karts may rev but not move during the countdown. */
    for (const kart of race.karts) stepKart(kart, { throttle: 0, steer: 0, drift: false }, dt, false);
    stepItemWorld(race.world, race.karts, dt, false, handleItemEvent);
    updateCamera(dt);
    return;
  }
  if (race.state !== "racing" && race.state !== "finished") return;

  race.raceTime += dt;
  for (const kart of race.karts) {
    if (kart.finished && !kart.isPlayer) {
      /* Finished rivals cruise a victory lap at half pace. */
      const cruise = aiControls(kart, race, dt);
      cruise.throttle = Math.min(cruise.throttle, 0.45);
      stepKart(kart, cruise, dt, true);
      updateKartProgress(kart);
      continue;
    }
    const controls = kart.isPlayer ? playerControls(keys, mouse) : aiControls(kart, race, dt);
    const prevLap = kart.lap;
    const events = stepKart(kart, controls, dt, true);
    updateKartProgress(kart);
    if (kart.isPlayer) {
      if (events.driftBoost) { SoundBank.boost(); Hud.toast("Drift boost!"); }
      if (events.driftTierUp) SoundBank.driftTier(events.driftTierUp);
      if (kart.lap > prevLap && kart.lap <= TOTAL_LAPS) {
        SoundBank.lapChime();
        Hud.toast(kart.lap === TOTAL_LAPS ? "FINAL LAP!" : "Lap " + kart.lap + " of " + TOTAL_LAPS);
      }
      /* Wrong-way nudge if progress runs backwards at speed. */
      if (kart.progress < kart.lastProgress - 2 && kartSpeed(kart) > 120) {
        race.wrongWayTimer += dt;
        if (race.wrongWayTimer > 1.2) { Hud.toast("Wrong way!"); race.wrongWayTimer = -3; }
      } else if (race.wrongWayTimer > 0) race.wrongWayTimer = 0;
      if (kart.surface === "pier" && !race.pierToastShown) {
        race.pierToastShown = true;
        Hud.toast("Pier shortcut! Mind the rails");
      }
    }
    if (!kart.finished && kart.progress >= TRACK_LENGTH * TOTAL_LAPS) {
      kart.finished = true;
      kart.finishTime = race.raceTime;
      if (kart.isPlayer) finishRace();
      else Hud.toast(kart.name + " finished " + Hud.ordinal(kart.position));
    }
  }
  resolveKartCollisions(race.karts);
  if (race.player.bumped) { SoundBank.bump(); race.player.bumped = false; }
  stepItemWorld(race.world, race.karts, dt, true, handleItemEvent);
  /* Drift smoke and boost sparkles. */
  for (const kart of race.karts) {
    if (kart.drifting && kartSpeed(kart) > 140) {
      spawnParticles(race.world,
        kart.x - Math.cos(kart.heading) * 22, kart.y - Math.sin(kart.heading) * 22,
        kart.driftTier >= 2 ? "#6be3ff" : kart.driftTier === 1 ? "#ffb347" : "#e8e3d5",
        2, 60, 0.55, 7);
    }
    if (kart.boostTimer > 0) {
      spawnParticles(race.world, kart.x, kart.y, "#ffd68c", 1, 40, 0.4, 5);
    }
  }
  updateStandings();
  updateCamera(dt);
  SoundBank.setEngine(Math.min(1, kartSpeed(race.player) / KART_PHYSICS.topSpeed), race.player.drifting);
}

function finishRace() {
  race.state = "finished";
  updateStandings();
  SoundBank.fanfare();
  SoundBank.silenceEngine();
  Hud.banner("FINISH!");
  setTimeout(() => { Hud.banner(null); Hud.showResults(race); }, 1400);
}

function updateCamera(dt) {
  const p = race.player;
  const lead = 130 + kartSpeed(p) * 0.22;
  const tx = p.x + Math.cos(p.heading) * lead;
  const ty = p.y + Math.sin(p.heading) * lead;
  const blend = Math.min(1, dt * 4.2);
  race.camera.x += (tx - race.camera.x) * blend;
  race.camera.y += (ty - race.camera.y) * blend;
  let turn = p.heading - race.camera.angle;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  race.camera.angle += turn * Math.min(1, dt * 3.4);
  const targetZoom = p.boostTimer > 0 ? 0.94 : 1.02;
  race.camera.zoom += (targetZoom - race.camera.zoom) * Math.min(1, dt * 2.5);
}

/* --- input ----------------------------------------------------------- */
const KEYMAP = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  ShiftLeft: "drift", ShiftRight: "drift"
};
window.addEventListener("keydown", (event) => {
  if (KEYMAP[event.code]) { keys[KEYMAP[event.code]] = true; event.preventDefault(); }
  if (event.code === "Space") {
    event.preventDefault();
    if (race.state === "title") startCountdown();
    else if (race.state === "racing") {
      const item = useItem(race.player, race.world, race.karts);
      if (item) announceItemUse(race.player, item);
    }
  }
  if (event.code === "Enter" && (race.state === "title" || race.state === "finished")) startCountdown();
  if (event.code === "KeyP" || event.code === "Escape") togglePause();
  if (event.code === "KeyM") Hud.toast(SoundBank.toggleMute() ? "Sound off" : "Sound on");
});
window.addEventListener("keyup", (event) => {
  if (KEYMAP[event.code]) keys[KEYMAP[event.code]] = false;
});
canvas.addEventListener("pointerdown", (event) => {
  mouse.steering = true;
  mouse.startX = event.clientX;
  mouse.steerAmount = 0;
  SoundBank.unlock();
});
window.addEventListener("pointermove", (event) => {
  if (mouse.steering) mouse.steerAmount = (event.clientX - mouse.startX) / 130;
});
window.addEventListener("pointerup", () => { mouse.steering = false; mouse.steerAmount = 0; });

function togglePause() {
  if (race.state === "racing") {
    race.state = "paused";
    document.getElementById("pause-screen").hidden = false;
    SoundBank.silenceEngine();
  } else if (race.state === "paused") {
    race.state = "racing";
    document.getElementById("pause-screen").hidden = true;
  }
}
document.getElementById("start-button").addEventListener("click", startCountdown);
document.getElementById("again-button").addEventListener("click", startCountdown);
document.getElementById("resume-button").addEventListener("click", togglePause);
document.getElementById("restart-button").addEventListener("click", startCountdown);

/* --- staged scenes for screenshots (?shot=grid|race|drift|finish) ----
   These place the real race in a representative moment and let the normal
   simulation run, so screenshots are honest renders of the game itself. */
function placeKartAt(kart, fraction, sideOffset, speed) {
  const s = sampleAtFraction(fraction);
  const nx = Math.cos(s.angle + Math.PI / 2), ny = Math.sin(s.angle + Math.PI / 2);
  kart.x = s.x + nx * sideOffset;
  kart.y = s.y + ny * sideOffset;
  kart.heading = s.angle;
  kart.vx = Math.cos(s.angle) * speed;
  kart.vy = Math.sin(s.angle) * speed;
  kart.sampleIndex = nearestSampleGlobal(kart.x, kart.y).index;
  kart.progress = s.dist + Math.floor(kart.progress / TRACK_LENGTH) * TRACK_LENGTH;
}

function stageShot(name) {
  resetRace();
  document.getElementById("title-screen").hidden = true;
  race.state = "racing";
  race.raceTime = 74.6;
  if (name === "grid") {
    race.state = "countdown";
    race.countdown = 2.6;
    race.lastCountShown = 2;
    race.raceTime = 0;
    Hud.banner("2");
    /* Player mid-grid so the whole field and gantry read in frame. */
    const order = [3, 1, 4, 0, 5, 2, 6, 7];
    race.karts.forEach((kart, i) => {
      const pose = gridSlot(order[i]);
      kart.x = pose.x; kart.y = pose.y; kart.heading = pose.angle;
      kart.sampleIndex = nearestSampleGlobal(kart.x, kart.y).index;
      kart.progress = -order[i] * 18;
    });
    race.camera.zoom = 0.92;
  } else if (name === "race") {
    const spots = [[0.205, 0, 390], [0.215, -46, 405], [0.228, 40, 398], [0.19, 52, 380],
      [0.238, -30, 410], [0.178, -55, 372], [0.248, 18, 402], [0.165, 20, 360]];
    race.karts.forEach((kart, i) => {
      kart.progress = TRACK_LENGTH + spots[i][0] * TRACK_LENGTH;
      placeKartAt(kart, spots[i][0], spots[i][1], spots[i][2]);
      kart.lap = 2;
    });
    race.player.item = "rocket";
    race.player.coins = 7;
    race.karts[2].shieldTimer = 6;
    race.world.slicks.push({ x: race.player.x + 150, y: race.player.y - 90, owner: race.karts[4], age: 3, life: 22 });
    race.world.rockets.push({
      x: race.player.x + Math.cos(race.player.heading) * 190,
      y: race.player.y + Math.sin(race.player.heading) * 190,
      heading: race.player.heading, speed: 640, target: race.karts[4], owner: race.player, life: 5
    });
    Hud.toast("Paper Rocket away!");
  } else if (name === "drift") {
    const spots = [[0.335, 18, 420], [0.352, -40, 400], [0.322, 55, 385], [0.365, 30, 408],
      [0.31, -58, 370], [0.378, -15, 415], [0.30, 10, 355], [0.39, 48, 405]];
    race.karts.forEach((kart, i) => {
      kart.progress = TRACK_LENGTH * 2 + spots[i][0] * TRACK_LENGTH;
      placeKartAt(kart, spots[i][0], spots[i][1], spots[i][2]);
      kart.lap = 3;
    });
    race.player.drifting = true;
    race.player.driftDir = 1;
    race.player.driftTier = 2;
    race.player.driftCharge = 1.9;
    race.player.boostTimer = 0.9;
    race.player.boostTier = 2;
    race.player.item = "shield";
    race.player.coins = 11;
    race.player.magnetTimer = 5;
    Hud.toast("FINAL LAP — drift boost!");
  } else if (name === "finish") {
    const spots = [[0.982, 0, 430], [0.962, -48, 405], [0.945, 44, 398], [0.928, -30, 390],
      [0.91, 52, 382], [0.895, -55, 375], [0.878, 20, 368], [0.86, -18, 360]];
    race.karts.forEach((kart, i) => {
      kart.progress = TRACK_LENGTH * 2 + spots[i][0] * TRACK_LENGTH;
      placeKartAt(kart, spots[i][0], spots[i][1], spots[i][2]);
      kart.lap = 3;
    });
    race.player.boostTimer = 1.1;
    race.player.boostTier = 2;
    race.player.item = "boost";
    race.player.coins = 14;
    race.raceTime = 168.4;
    Hud.toast("Finish line ahead — you lead!");
  }
  updateStandings();
  snapCameraToPlayer();
  if (name === "grid") race.camera.zoom = 0.92;
}

/* --- boot + loop ------------------------------------------------------ */
resetRace();
const shotParam = new URLSearchParams(window.location.search).get("shot");
if (shotParam) stageShot(shotParam);
window.__lanternReef = { race, startCountdown, stageShot, useItem };

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  if (race.state !== "paused" && race.state !== "title") stepRace(dt);
  else race.time += dt;
  if (race.state === "title") {
    /* Slow orbit over the grid behind the title. */
    race.camera.angle += dt * 0.07;
    const fin = finishLinePose();
    race.camera.x = fin.x + Math.cos(race.time * 0.07) * 260;
    race.camera.y = fin.y + Math.sin(race.time * 0.07) * 260;
    race.camera.zoom = 0.8;
  }
  renderRace(ctx, race);
  Hud.update(race);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
