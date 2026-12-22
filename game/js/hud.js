"use strict";
/* hud.js — DOM heads-up display: lap, position, timer, coins, item slot,
   live standings, minimap, banners and toasts. */

const Hud = (() => {
  const el = (id) => document.getElementById(id);
  let toastTimer = 0;

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds - m * 60;
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1);
  }

  function ordinal(n) {
    return n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");
  }

  function update(race) {
    const player = race.player;
    el("lap-value").textContent = player.lap + "/" + TOTAL_LAPS;
    el("pos-value").textContent = player.position + "/" + race.karts.length;
    el("hud-pos").classList.toggle("leading", player.position === 1);
    el("time-value").textContent = formatTime(race.raceTime);
    el("coin-value").textContent = String(player.coins);
    el("speed-value").textContent = String(Math.round(kartSpeed(player) * 0.36));

    const icon = el("item-icon"), name = el("item-name");
    if (player.itemRoulette > 0) {
      const keys = Object.keys(ITEM_DEFS);
      const flicker = keys[Math.floor(race.time * 14) % keys.length];
      icon.textContent = ITEM_DEFS[flicker].icon;
      icon.style.background = ITEM_DEFS[flicker].color;
      name.textContent = "Lantern crate…";
    } else if (player.item) {
      icon.textContent = ITEM_DEFS[player.item].icon;
      icon.style.background = ITEM_DEFS[player.item].color;
      name.textContent = ITEM_DEFS[player.item].name;
    } else {
      icon.textContent = "?";
      icon.style.background = "linear-gradient(160deg,#ffe9ad,#ff9d5c)";
      name.textContent = "Drive through a lantern crate";
    }

    const list = el("standings-list");
    const rows = race.standings.map((kart, i) =>
      `<li class="${kart.isPlayer ? "you" : ""}"><span>${i + 1}.</span>` +
      `<span class="dot" style="background:${kart.colors.body}"></span>` +
      `<span>${kart.isPlayer ? "You" : kart.name}</span></li>`);
    const html = rows.join("");
    if (list.dataset.html !== html) { list.innerHTML = html; list.dataset.html = html; }

    drawMinimap(race);
    if (toastTimer > 0) {
      toastTimer -= 1 / 60;
      if (toastTimer <= 0) el("toast").hidden = true;
    }
  }

  function drawMinimap(race) {
    const canvas = el("minimap");
    const ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    /* World bounds of the circuit, fitted with a margin. */
    const minX = -1250, maxX = 1450, minY = -1180, maxY = 820;
    const scale = Math.min((W - 24) / (maxX - minX), (H - 24) / (maxY - minY));
    const px = (x) => 12 + (x - minX) * scale;
    const py = (y) => 12 + (y - minY) * scale;
    ctx.beginPath();
    for (let i = 0; i <= SAMPLES.length; i += 4) {
      const s = SAMPLES[i % SAMPLES.length];
      if (i === 0) ctx.moveTo(px(s.x), py(s.y)); else ctx.lineTo(px(s.x), py(s.y));
    }
    ctx.closePath();
    ctx.lineWidth = 13;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#e8cf9a";
    ctx.stroke();
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#55555f";
    ctx.stroke();
    /* Pier shortcut in plank brown. */
    ctx.beginPath();
    ctx.moveTo(px(SHORTCUT.ax), py(SHORTCUT.ay));
    ctx.lineTo(px(SHORTCUT.bx), py(SHORTCUT.by));
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#bd854c";
    ctx.stroke();
    /* Finish tick. */
    const fin = finishLinePose();
    ctx.fillStyle = "#fff";
    ctx.fillRect(px(fin.x) - 4, py(fin.y) - 4, 8, 8);
    for (const kart of race.karts) {
      ctx.beginPath();
      ctx.arc(px(kart.x), py(kart.y), kart.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = kart.colors.body;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = kart.isPlayer ? "#8ef2d2" : "#fff";
      ctx.stroke();
    }
  }

  function banner(text) {
    const b = el("banner");
    if (!text) { b.hidden = true; return; }
    b.textContent = text;
    b.hidden = false;
  }

  function toast(text) {
    const t = el("toast");
    t.textContent = text;
    t.hidden = false;
    toastTimer = 2.4;
  }

  function showResults(race) {
    el("results-title").textContent =
      "You finished " + ordinal(race.player.position) + "!";
    const table = el("results-table");
    table.innerHTML = race.standings.map((kart, i) => {
      const time = kart.finished ? formatTime(kart.finishTime) : "—";
      return `<tr class="${kart.isPlayer ? "you" : ""}"><td>${ordinal(i + 1)}</td>` +
        `<td><span class="dot" style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${kart.colors.body}"></span> ${kart.isPlayer ? "You" : kart.name}</td>` +
        `<td>${time}</td><td>¢ ${kart.coins}</td></tr>`;
    }).join("");
    el("results-screen").hidden = false;
  }

  return { update, banner, toast, showResults, formatTime, ordinal };
})();
