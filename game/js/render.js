"use strict";
/* render.js — canvas drawing: sunset reef, ribbon track with striped
   edges, pier shortcut, scenery, detailed top-down karts and effects.
   The camera chases the player and rotates so the kart points up-screen. */

const VIEW_W = 1280, VIEW_H = 800;

function ribbonPath(ctx, width, offset) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES.length; i++) {
    const s = SAMPLES[i % SAMPLES.length];
    const nx = Math.cos(s.angle + Math.PI / 2), ny = Math.sin(s.angle + Math.PI / 2);
    const x = s.x + nx * (offset || 0), y = s.y + ny * (offset || 0);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
}

function drawWater(ctx, cam, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#3a6ea8");
  grad.addColorStop(0.55, "#2b5a8e");
  grad.addColorStop(1, "#1e4370");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  /* Drifting sparkle flecks on the reef water, fixed in world space. */
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.rotate(-cam.angle - Math.PI / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  ctx.strokeStyle = "rgba(190,230,255,0.35)";
  ctx.lineWidth = 3;
  const rand = seededRandom(777);
  for (let i = 0; i < 130; i++) {
    const x = -1700 + rand() * 3800, y = -1500 + rand() * 2900;
    const w = 26 + rand() * 46, bob = Math.sin(time * 1.4 + i) * 4;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y + bob);
    ctx.quadraticCurveTo(x, y - 7 + bob, x + w / 2, y + bob);
    ctx.stroke();
  }
  ctx.restore();
}

function drawIslandAndTrack(ctx, time) {
  /* Sandy island shelf under the whole circuit. */
  ribbonPath(ctx, TRACK_WIDTH + 300);
  ctx.strokeStyle = "#e8cf9a";
  ctx.stroke();
  ribbonPath(ctx, TRACK_WIDTH + 210);
  ctx.strokeStyle = "#f2ddae";
  ctx.stroke();
  /* Grassy infield tint inside the loop. */
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES.length; i += 6) {
    const s = SAMPLES[i % SAMPLES.length];
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
  }
  ctx.closePath();
  ctx.fillStyle = "rgba(94,168,96,0.55)";
  ctx.fill();

  /* Red-and-white kerbs: alternating edge segments. */
  for (let i = 0; i < SAMPLES.length; i += 6) {
    const a = SAMPLES[i], b = SAMPLES[(i + 6) % SAMPLES.length];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineWidth = TRACK_WIDTH + 26;
    ctx.strokeStyle = Math.floor(i / 6) % 2 ? "#d64541" : "#f7f3e8";
    ctx.stroke();
  }
  /* Asphalt with a warm sunset tint. */
  ribbonPath(ctx, TRACK_WIDTH);
  ctx.strokeStyle = "#4a4a58";
  ctx.stroke();
  ribbonPath(ctx, TRACK_WIDTH - 26);
  ctx.strokeStyle = "#55555f";
  ctx.stroke();
  /* Centre dashes. */
  ctx.setLineDash([34, 40]);
  ribbonPath(ctx, 7);
  ctx.strokeStyle = "rgba(255,243,207,0.75)";
  ctx.stroke();
  ctx.setLineDash([]);

  drawPierShortcut(ctx);
  drawFinishLine(ctx);
}

function drawPierShortcut(ctx) {
  const { ax, ay, bx, by, width } = SHORTCUT;
  const angle = Math.atan2(by - ay, bx - ax);
  const len = Math.hypot(bx - ax, by - ay);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  /* Posts and shadow on the water. */
  ctx.fillStyle = "rgba(20,40,70,0.35)";
  ctx.fillRect(6, -width / 2 + 14, len, width);
  /* Planks. */
  for (let x = 0; x < len; x += 30) {
    ctx.fillStyle = Math.floor(x / 30) % 2 ? "#a9743f" : "#bd854c";
    ctx.fillRect(x, -width / 2, 28, width);
  }
  ctx.fillStyle = "#7c5227";
  ctx.fillRect(0, -width / 2, len, 9);
  ctx.fillRect(0, width / 2 - 9, len, 9);
  /* Lantern string along the rails. */
  for (let x = 24; x < len; x += 72) {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x, side * (width / 2 - 4), 8, 0, Math.PI * 2);
      ctx.fillStyle = "#ffd68c";
      ctx.fill();
      ctx.strokeStyle = "#b84a2b";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  /* Shortcut sign at the entry. */
  ctx.restore();
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = "#5b3a1a";
  ctx.fillRect(-8, -width / 2 - 58, 10, 58);
  ctx.fillStyle = "#ffe9ad";
  ctx.strokeStyle = "#b84a2b";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-64, -width / 2 - 104, 138, 48, 9);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#7c2d12";
  ctx.font = "900 25px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("PIER CUT →", 5, -width / 2 - 71);
  ctx.restore();
}

function drawFinishLine(ctx) {
  const pose = finishLinePose();
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);
  const cols = 8, rows = 3, cellW = 16, cellH = TRACK_WIDTH / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? "#1c1c22" : "#f7f3e8";
      ctx.fillRect(-rows * cellW / 2 + r * cellW, -TRACK_WIDTH / 2 + c * cellH, cellW, cellH);
    }
  }
  /* Gantry banner over the line. */
  ctx.fillStyle = "#7c5227";
  ctx.fillRect(57, -TRACK_WIDTH / 2 - 66, 14, 66);
  ctx.fillRect(57, TRACK_WIDTH / 2, 14, 66);
  ctx.save();
  ctx.translate(64, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = "#b84a2b";
  ctx.beginPath();
  ctx.roundRect(-TRACK_WIDTH / 2 - 58, -30, TRACK_WIDTH + 116, 52, 12);
  ctx.fill();
  ctx.fillStyle = "#fff3cf";
  ctx.font = "900 30px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("LANTERN REEF GP", 0, 6);
  ctx.restore();
  ctx.restore();
}

function drawSceneryItem(ctx, item, time) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.scale(item.scale, item.scale);
  if (item.kind === "palm") {
    ctx.fillStyle = "rgba(60,90,40,0.30)";
    ctx.beginPath(); ctx.ellipse(10, 12, 44, 17, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#8a6238"; ctx.lineWidth = 9; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, 16); ctx.quadraticCurveTo(7, -6, 15, -22); ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + item.hue * 2;
      ctx.strokeStyle = i % 2 ? "#3e9b4f" : "#57b368";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(15, -22);
      ctx.quadraticCurveTo(15 + Math.cos(a) * 34, -22 + Math.sin(a) * 30 - 12,
        15 + Math.cos(a) * 56, -22 + Math.sin(a) * 46 + 8);
      ctx.stroke();
    }
    ctx.fillStyle = "#6b4a26";
    ctx.beginPath(); ctx.arc(11, -18, 6, 0, Math.PI * 2); ctx.arc(20, -16, 6, 0, Math.PI * 2); ctx.fill();
  } else if (item.kind === "lantern") {
    const glow = ctx.createRadialGradient(0, -26, 2, 0, -26, 54);
    glow.addColorStop(0, "rgba(255,205,110,0.75)");
    glow.addColorStop(1, "rgba(255,205,110,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, -26, 54, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#4a3826"; ctx.lineWidth = 6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(0, -30); ctx.stroke();
    ctx.fillStyle = "#ffd68c";
    ctx.strokeStyle = "#b84a2b"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-12, -46, 24, 30, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff7dd";
    ctx.beginPath(); ctx.arc(0, -31, 6 + Math.sin(time * 5 + item.x) * 1.2, 0, Math.PI * 2); ctx.fill();
  } else if (item.kind === "rock") {
    ctx.fillStyle = "#8d99a6";
    ctx.beginPath();
    ctx.moveTo(-30, 14); ctx.lineTo(-16, -16); ctx.lineTo(8, -26); ctx.lineTo(30, -4); ctx.lineTo(24, 16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#a9b6c2";
    ctx.beginPath(); ctx.moveTo(-16, -16); ctx.lineTo(8, -26); ctx.lineTo(14, -2); ctx.lineTo(-6, 4); ctx.closePath(); ctx.fill();
  } else if (item.kind === "umbrella") {
    const colors = ["#ff6b9d", "#37c8d9", "#ffb347", "#7ed957"];
    const c = colors[Math.floor(item.hue * 4) % 4];
    ctx.fillStyle = "rgba(60,60,40,0.25)";
    ctx.beginPath(); ctx.ellipse(12, 14, 42, 15, 0.4, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? "#fff7e6" : c;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.arc(0, -6, 46, (i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(0, -6, 5, 0, Math.PI * 2); ctx.fill();
  } else if (item.kind === "crate-stack") {
    ctx.fillStyle = "#a9743f"; ctx.strokeStyle = "#7c5227"; ctx.lineWidth = 3;
    ctx.fillRect(-24, -8, 34, 34); ctx.strokeRect(-24, -8, 34, 34);
    ctx.fillStyle = "#bd854c";
    ctx.fillRect(2, -30, 30, 30); ctx.strokeRect(2, -30, 30, 30);
    ctx.beginPath(); ctx.moveTo(-24, -8); ctx.lineTo(10, 26); ctx.moveTo(10, -8); ctx.lineTo(-24, 26); ctx.stroke();
  } else if (item.kind === "lighthouse") {
    const beam = time * 0.55 + item.hue * 6;
    const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, 300);
    grad.addColorStop(0, "rgba(255,230,160,0.5)");
    grad.addColorStop(1, "rgba(255,230,160,0)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 300, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.rotate(beam);
    ctx.fillStyle = "rgba(255,240,190,0.28)";
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(430, -62); ctx.lineTo(430, 62); ctx.closePath(); ctx.fill();
    ctx.restore();
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? "#f7f3e8" : "#d64541";
      ctx.beginPath();
      ctx.arc(0, 0, 58 - i * 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#2b2b36";
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffe9ad";
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawCrate(ctx, crate, time) {
  if (!crate.active) return;
  const bob = Math.sin(time * 3 + crate.spin) * 4;
  ctx.save();
  ctx.translate(crate.x, crate.y + bob);
  ctx.rotate(Math.sin(crate.spin) * 0.18);
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
  glow.addColorStop(0, "rgba(255,205,110,0.65)");
  glow.addColorStop(1, "rgba(255,205,110,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffcf6e";
  ctx.strokeStyle = "#b84a2b";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(-23, -23, 46, 46, 10); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = "rgba(184,74,43,0.65)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-23, 0); ctx.lineTo(23, 0);
  ctx.moveTo(0, -23); ctx.lineTo(0, 23);
  ctx.stroke();
  ctx.fillStyle = "#7c2d12";
  ctx.font = "900 30px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("?", 0, 11);
  ctx.restore();
}

function drawCoin(ctx, coin, time) {
  if (coin.taken) return;
  const squash = Math.abs(Math.cos(time * 3.4 + coin.phase)) * 0.75 + 0.25;
  ctx.save();
  ctx.translate(coin.x, coin.y);
  ctx.scale(squash, 1);
  ctx.fillStyle = "#ffd93b";
  ctx.strokeStyle = "#b8860b";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#fff3ad";
  ctx.beginPath(); ctx.arc(-4, -4, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#b8860b";
  ctx.font = "900 15px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("¢", 0, 5);
  ctx.restore();
}

function drawBoostPad(ctx, pad, time) {
  ctx.save();
  ctx.translate(pad.x, pad.y);
  ctx.rotate(pad.angle);
  const pulse = 0.75 + Math.sin(time * 6) * 0.25;
  ctx.fillStyle = `rgba(255,150,60,${0.55 * pulse})`;
  ctx.beginPath(); ctx.roundRect(-46, -52, 92, 104, 14); ctx.fill();
  ctx.fillStyle = "#ffe9ad";
  for (const off of [-24, 8]) {
    ctx.beginPath();
    ctx.moveTo(off - 14, -34); ctx.lineTo(off + 20, 0); ctx.lineTo(off - 14, 34);
    ctx.lineTo(off - 2, 0);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawKart(ctx, kart, time, camAngle) {
  const c = kart.colors;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  /* Shadow stays unrotated-ish beneath the kart. */
  ctx.fillStyle = "rgba(15,20,35,0.35)";
  ctx.beginPath(); ctx.ellipse(5, 9, 34, 22, kart.heading, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.heading + (kart.spinTimer > 0 ? kart.spinAngle : 0));
  if (kart.drifting) ctx.rotate(kart.driftDir * 0.34);

  /* Boost flames first, behind the body. */
  if (kart.boosting || kart.boostTimer > 0) {
    const flame = 34 + Math.random() * 26 + kart.boostTier * 14;
    const grad = ctx.createLinearGradient(-26, 0, -26 - flame, 0);
    grad.addColorStop(0, "#fff3ad");
    grad.addColorStop(0.45, kart.boostTier >= 2 ? "#6be3ff" : "#ff9d5c");
    grad.addColorStop(1, "rgba(255,90,60,0)");
    ctx.fillStyle = grad;
    for (const side of [-11, 11]) {
      ctx.beginPath();
      ctx.moveTo(-24, side - 7);
      ctx.lineTo(-26 - flame, side);
      ctx.lineTo(-24, side + 7);
      ctx.closePath(); ctx.fill();
    }
  }

  /* Wheels, fronts turned by the steering. */
  ctx.fillStyle = "#1c1c22";
  const wheel = (x, y, steer) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(steer || 0);
    ctx.beginPath(); ctx.roundRect(-11, -7, 22, 14, 5); ctx.fill();
    ctx.fillStyle = "#cfd6de";
    ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#1c1c22";
    ctx.restore();
  };
  wheel(19, -21, kart.steerVisual * 0.45);
  wheel(19, 21, kart.steerVisual * 0.45);
  wheel(-19, -22, 0);
  wheel(-19, 22, 0);

  /* Body shell with nose, side pods and rear wing. */
  ctx.fillStyle = c.body;
  ctx.strokeStyle = "rgba(20,20,30,0.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.quadraticCurveTo(30, -17, 12, -19);
  ctx.lineTo(-16, -21);
  ctx.quadraticCurveTo(-30, -20, -30, -10);
  ctx.lineTo(-30, 10);
  ctx.quadraticCurveTo(-30, 20, -16, 21);
  ctx.lineTo(12, 19);
  ctx.quadraticCurveTo(30, 17, 34, 0);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = c.trim;
  ctx.beginPath(); ctx.roundRect(-36, -24, 12, 48, 5); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(8, -20, 20, 9, 4); ctx.fill();
  ctx.beginPath(); ctx.roundRect(8, 11, 20, 9, 4); ctx.fill();
  /* Nose stripe and number roundel. */
  ctx.fillStyle = "#fff7e6";
  ctx.beginPath(); ctx.roundRect(14, -5, 19, 10, 5); ctx.fill();
  ctx.beginPath(); ctx.arc(-8, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#2b2b36";
  ctx.font = "900 15px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(kart.rosterIndex + 1), -8, 5);
  /* Driver: helmet, visor, little arms to the wheel. */
  ctx.strokeStyle = c.trim;
  ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(11, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 9); ctx.lineTo(11, 6); ctx.stroke();
  ctx.fillStyle = c.helmet;
  ctx.strokeStyle = "rgba(20,20,30,0.5)";
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(-1, 0, 12.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#22304d";
  ctx.beginPath(); ctx.roundRect(3, -8, 9, 16, 4); ctx.fill();
  ctx.fillStyle = c.body;
  ctx.beginPath(); ctx.roundRect(-12, -3, 10, 6, 3); ctx.fill();

  ctx.restore();

  /* Bubble shield and magnet ring ride above the kart. */
  if (kart.shieldTimer > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const r = 46 + Math.sin(time * 5) * 3;
    const grad = ctx.createRadialGradient(-12, -14, 6, 0, 0, r);
    grad.addColorStop(0, "rgba(210,250,255,0.12)");
    grad.addColorStop(0.8, "rgba(107,227,255,0.20)");
    grad.addColorStop(1, "rgba(107,227,255,0.55)");
    ctx.fillStyle = grad;
    ctx.strokeStyle = "rgba(190,245,255,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath(); ctx.ellipse(-17, -20, 11, 6, -0.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (kart.magnetTimer > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.strokeStyle = "rgba(255,209,102,0.65)";
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 14]);
    ctx.lineDashOffset = -time * 60;
    ctx.beginPath(); ctx.arc(0, 0, 74, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  /* Name tag so rivals read at a glance, kept upright against the
     rotating camera by counter-rotating into screen space. */
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.rotate((camAngle || 0) + Math.PI / 2);
  ctx.translate(0, -52);
  ctx.font = "800 16px 'Trebuchet MS', sans-serif";
  const label = kart.isPlayer ? "YOU" : kart.name;
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = kart.isPlayer ? "rgba(20,90,70,0.85)" : "rgba(18,27,52,0.72)";
  ctx.beginPath(); ctx.roundRect(-w / 2, -14, w, 24, 8); ctx.fill();
  ctx.fillStyle = "#fff7e6";
  ctx.textAlign = "center";
  ctx.fillText(label, 0, 3);
  ctx.restore();
}

function drawRocket(ctx, rocket) {
  ctx.save();
  ctx.translate(rocket.x, rocket.y);
  ctx.rotate(rocket.heading);
  ctx.fillStyle = "#fff7e6";
  ctx.strokeStyle = "#b84a2b";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(26, 0); ctx.lineTo(-16, -15); ctx.lineTo(-7, 0); ctx.lineTo(-16, 15);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = "rgba(184,74,43,0.7)";
  ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(-7, 0); ctx.stroke();
  ctx.fillStyle = "#ff6b6b";
  ctx.beginPath(); ctx.arc(4, 0, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawSlick(ctx, slick, time) {
  ctx.save();
  ctx.translate(slick.x, slick.y);
  ctx.fillStyle = "rgba(35,24,64,0.88)";
  ctx.beginPath();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = 30 + Math.sin(a * 3 + slick.x) * 7;
    const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.78;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(150,130,220,0.55)";
  ctx.beginPath(); ctx.ellipse(-8, -7, 12, 5, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/* Full scene render for one frame. */
function renderRace(ctx, race) {
  const player = race.player;
  const cam = race.camera;
  drawWater(ctx, cam, race.time);
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2 + 46);
  ctx.rotate(-cam.angle - Math.PI / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  drawIslandAndTrack(ctx, race.time);
  for (const pad of race.world.pads) drawBoostPad(ctx, pad, race.time);
  for (const slick of race.world.slicks) drawSlick(ctx, slick, race.time);
  for (const item of SCENERY) {
    if (Math.abs(item.x - cam.x) < 1150 && Math.abs(item.y - cam.y) < 1150) drawSceneryItem(ctx, item, race.time);
  }
  for (const coin of race.world.coins) drawCoin(ctx, coin, race.time);
  for (const crate of race.world.crates) drawCrate(ctx, crate, race.time);
  const sorted = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, race.time, cam.angle);
  for (const rocket of race.world.rockets) drawRocket(ctx, rocket);
  for (const p of race.world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  /* Sunset grade: warm horizon glow and a soft vignette. */
  const glow = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  glow.addColorStop(0, "rgba(255,140,80,0.16)");
  glow.addColorStop(0.4, "rgba(255,140,80,0)");
  glow.addColorStop(1, "rgba(30,30,80,0.20)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(10,12,34,0.38)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  void player;
}
