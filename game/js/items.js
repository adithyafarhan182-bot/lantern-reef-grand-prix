"use strict";
/* items.js — lantern-crate pickups and the five original items:
   Paper Rocket, Bubble Shield, Ink Slick, Coin Magnet, Lantern Boost.
   Trailing racers draw stronger items, so comebacks stay alive. */

const ITEM_DEFS = {
  rocket: { name: "Paper Rocket", icon: "➤", color: "#ff6b6b", blurb: "Homes to the kart ahead" },
  shield: { name: "Bubble Shield", icon: "◎", color: "#6be3ff", blurb: "Blocks one hit" },
  ink:    { name: "Ink Slick", icon: "●", color: "#3b2d5c", blurb: "Drop a slippery puddle" },
  magnet: { name: "Coin Magnet", icon: "🧲", color: "#ffd166", blurb: "Pulls nearby coins in" },
  boost:  { name: "Lantern Boost", icon: "✦", color: "#ffb347", blurb: "A burst of lantern light" }
};

/* Weighted draw by race position: leaders get defence, trailers get teeth. */
function drawItem(position, fieldSize) {
  const back = fieldSize <= 1 ? 0 : (position - 1) / (fieldSize - 1); /* 0 lead, 1 last */
  const weights = {
    rocket: 0.10 + back * 0.30,
    shield: 0.30 - back * 0.14,
    ink:    0.26 - back * 0.10,
    magnet: 0.16,
    boost:  0.18 + back * 0.16
  };
  let roll = Math.random();
  for (const key of Object.keys(weights)) {
    roll -= weights[key];
    if (roll <= 0) return key;
  }
  return "boost";
}

function createItemWorld() {
  return {
    crates: buildItemCrates(),
    coins: buildCoins(),
    pads: buildBoostPads(),
    rockets: [],
    slicks: [],
    particles: []
  };
}

function spawnParticles(world, x, y, color, count, speed, life, size) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    world.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.6 + Math.random() * 0.7), maxLife: life,
      color, size: size * (0.6 + Math.random() * 0.9)
    });
  }
}

/* Fire the held item. Returns a short event name for sound/toast. */
function useItem(kart, world, karts) {
  if (!kart.item || kart.itemRoulette > 0 || kart.spinTimer > 0) return null;
  const item = kart.item;
  kart.item = null;
  if (item === "rocket") {
    /* Target the nearest kart ahead in progress, else fly straight. */
    let target = null, bestGap = Infinity;
    for (const other of karts) {
      if (other === kart || other.finished) continue;
      const gap = other.progress - kart.progress;
      if (gap > 4 && gap < bestGap) { bestGap = gap; target = other; }
    }
    world.rockets.push({
      x: kart.x + Math.cos(kart.heading) * 34,
      y: kart.y + Math.sin(kart.heading) * 34,
      heading: kart.heading, speed: 640, target, owner: kart, life: 6
    });
  } else if (item === "shield") {
    kart.shieldTimer = 9;
  } else if (item === "ink") {
    world.slicks.push({
      x: kart.x - Math.cos(kart.heading) * 44,
      y: kart.y - Math.sin(kart.heading) * 44,
      owner: kart, age: 0, life: 22
    });
  } else if (item === "magnet") {
    kart.magnetTimer = 7;
  } else if (item === "boost") {
    kart.boostTimer = Math.max(kart.boostTimer, 1.5);
    kart.boostTier = 2;
  }
  return item;
}

/* Advance rockets, slicks, crates, coins and particles one step.
   onEvent(name, kart) lets main.js play sounds and toasts. */
function stepItemWorld(world, karts, dt, raceLive, onEvent) {
  for (const crate of world.crates) {
    crate.spin += dt * 2.4;
    if (!crate.active) {
      crate.timer -= dt;
      if (crate.timer <= 0) crate.active = true;
    }
  }
  if (raceLive) {
    for (const kart of karts) {
      if (kart.itemRoulette > 0) {
        kart.itemRoulette -= dt;
        if (kart.itemRoulette <= 0) onEvent("item-ready", kart);
      }
      if (kart.shieldTimer > 0) kart.shieldTimer -= dt;
      if (kart.magnetTimer > 0) kart.magnetTimer -= dt;
      if (!kart.item && kart.itemRoulette <= 0 && !kart.finished) {
        for (const crate of world.crates) {
          if (!crate.active) continue;
          if (Math.hypot(crate.x - kart.x, crate.y - kart.y) < 42) {
            crate.active = false;
            crate.timer = 9;
            kart.itemRoulette = 0.85;
            kart.pendingItem = drawItem(kart.position || 4, karts.length);
            kart.item = kart.pendingItem;
            spawnParticles(world, crate.x, crate.y, "#ffd68c", 14, 130, 0.5, 5);
            onEvent("crate", kart);
            break;
          }
        }
      }
      for (const coin of world.coins) {
        if (coin.taken) continue;
        const d = Math.hypot(coin.x - kart.x, coin.y - kart.y);
        if (kart.magnetTimer > 0 && d < 230 && d > 1) {
          coin.x += (kart.x - coin.x) / d * 460 * dt;
          coin.y += (kart.y - coin.y) / d * 460 * dt;
        }
        if (d < 40) {
          coin.taken = true;
          kart.coins += 1;
          spawnParticles(world, coin.x, coin.y, "#ffe066", 6, 90, 0.4, 4);
          onEvent("coin", kart);
        }
      }
      for (const pad of world.pads) {
        if (Math.hypot(pad.x - kart.x, pad.y - kart.y) < 58 && kart.boostTimer < 0.4) {
          kart.boostTimer = 0.95;
          kart.boostTier = Math.max(kart.boostTier, 1);
          onEvent("pad", kart);
        }
      }
    }
  }

  for (const rocket of world.rockets) {
    rocket.life -= dt;
    rocket.speed = Math.min(820, rocket.speed + 260 * dt); /* paper plane gathers pace */
    if (rocket.target && !rocket.target.finished) {
      const want = Math.atan2(rocket.target.y - rocket.y, rocket.target.x - rocket.x);
      let turn = want - rocket.heading;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      rocket.heading += Math.max(-2.6 * dt, Math.min(2.6 * dt, turn));
    }
    rocket.x += Math.cos(rocket.heading) * rocket.speed * dt;
    rocket.y += Math.sin(rocket.heading) * rocket.speed * dt;
    spawnParticles(world, rocket.x, rocket.y, "#ffb3a0", 1, 26, 0.4, 5);
    for (const kart of karts) {
      if (kart === rocket.owner || kart.finished) continue;
      if (Math.hypot(kart.x - rocket.x, kart.y - rocket.y) < 40) {
        const result = hitKart(kart, "Paper Rocket");
        spawnParticles(world, kart.x, kart.y, result === "shielded" ? "#6be3ff" : "#ff8a5c", 26, 220, 0.7, 6);
        onEvent(result === "shielded" ? "shield-block" : "rocket-hit", kart);
        rocket.life = 0;
        break;
      }
    }
  }
  world.rockets = world.rockets.filter((r) => r.life > 0);

  for (const slick of world.slicks) {
    slick.age += dt;
    if (slick.age < 0.6) continue; /* the dropper gets a grace moment */
    for (const kart of karts) {
      if (kart.finished) continue;
      if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < 38 && kartSpeed(kart) > 60) {
        const result = hitKart(kart, "Ink Slick");
        if (result !== "ignored") {
          spawnParticles(world, kart.x, kart.y, "#5c4a8e", 20, 170, 0.6, 6);
          onEvent(result === "shielded" ? "shield-block" : "ink-hit", kart);
          slick.life = 0;
        }
      }
    }
  }
  world.slicks = world.slicks.filter((s) => s.age < s.life);

  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.2, dt);
    p.vy *= Math.pow(0.2, dt);
  }
  world.particles = world.particles.filter((p) => p.life > 0);
}
