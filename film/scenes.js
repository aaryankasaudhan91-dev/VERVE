// One student's story, scene by scene. Each scene gets p (seconds in) and d (its length).
const logo = new Image(); logo.src = "/verve-logo.svg";
const HERO = { hair: "#1a1f4a", band: "#e23b3b", style: "spiky" };
const SENSEI = { hair: "#3a3550", sheen: "#8d86b5", style: "bun", glasses: 1, robe: ["#3b2a5e", "#4c3a86", "#2a1f52"], iris: ["#3a1d10", "#8a4a22", "#e0a050"] };
const OFFICER = { hair: "#4a1f1a", sheen: "#c8603a", style: "short", robe: ["#8a1f35", "#b8324a", "#6e1430"], iris: ["#0a3a30", "#0f8f73", "#7fe8c8"] };
const cam = (z, x, y, f, r = 0) => { c.save(); c.translate(W / 2, H / 2); c.rotate(r); c.scale(z, z); c.translate(-W / 2 - x, -H / 2 - y); f(); c.restore(); };
const shake = (t, a) => [Math.sin(t * 71) * a, Math.cos(t * 83) * a];
const fade = (a, f) => { c.save(); c.globalAlpha = clamp(a); f(); c.restore(); };
const pop = (p, at0, len = 0.35) => Math.max(0.001, back(ramp(p, at0, at0 + len)));
function ground(y, a, b) { smooth([[-300, y + 14], [200, y - 8], [640, y + 8], [1080, y - 10], [1600, y + 12]], false); c.lineTo(1600, 1100); c.lineTo(-300, 1100); c.closePath(); fillInk(lin(0, y, 0, H + 60, a, b), 4); for (let i = 0; i < 60; i++) { const x = rnd(i) * 1500 - 100, yy = y + 14 + rnd(i + 7) * (H - y); brush([[x, yy], [x + 4, yy - 9], [x + 11, yy - 15]], 3, "rgba(10,8,30,.4)"); } }
function step(n, title, p) {
  const k = eo(ramp(p, 0.15, 0.6)); if (k <= 0) return;
  c.font = '800 28px "Archivo"'; const w = c.measureText(title).width + 175;
  at(lerp(-w - 60, 0, k), 0, 1, 0, () => { shape([[0, 34], [w + 32, 34], [w, 102], [0, 102]], INK, 0); shape([[0, 102], [w, 102], [w - 4, 110], [0, 110]], "#e23b3b", 0); text(`STEP ${n}`, 40, 69, 22, { color: "#ffcf6b", align: "left", weight: 800, space: 2 }); text(title, 142, 69, 28, { color: "#fff", align: "left", weight: 800 }); });
}
function room(col1, col2) { // paper-screen study room
  sky(col1, col2); for (let i = 0; i < 6; i++) { const x = i * 220 - 20; c.beginPath(); c.rect(x, 60, 200, 430); fillInk(lin(0, 60, 0, 490, "#fff3d0", "#f2c98a"), 5, "#4a2018"); for (let a = 1; a < 4; a++) { c.beginPath(); c.moveTo(x + a * 50, 60); c.lineTo(x + a * 50, 490); c.moveTo(x, 60 + a * 107); c.lineTo(x + 200, 60 + a * 107); c.lineWidth = 3; c.strokeStyle = "#6e3a24"; c.stroke(); } }
  c.beginPath(); c.rect(-300, 490, 1900, 400); fillInk(lin(0, 490, 0, 720, "#9a5a38", "#4a2018"), 5); for (let i = 1; i < 6; i++) brush([[-100, 490 + i * i * 9], [1400, 490 + i * i * 9]], 4, "rgba(40,14,14,.5)");
  c.beginPath(); c.rect(-300, 34, 1900, 28); fillInk("#5a2a1e", 5);
}
function meterRow(y, name, need, has, pts, max, k, col) {
  text(name, -250, y, 29, { align: "left", weight: 800 }); text(need, 0, y, 26); text(has, 118, y, 26, { color: has === "None" ? "#c01f2e" : INK, weight: 800 }); text(`+${Math.round(pts * k)}`, 262, y, 32, { align: "right", weight: 800, color: pts ? "#0b6b58" : "#c01f2e" });
  c.fillStyle = "rgba(20,18,46,.14)"; c.fillRect(-250, y + 24, 512, 8); c.fillStyle = col; c.fillRect(-250, y + 24, 512 * (pts / max) * k, 8);
}

const SCENES = {
  night(p, d, t) {
    const z = lerp(1.18, 1, eo(p / d));
    cam(z, 0, lerp(-50, 0, eo(p / d)), () => {
      sky("#0d1140", "#2b2470", "#a04a86", "#f29a6a"); for (let i = 0; i < 90; i++) { c.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i)); c.fillStyle = "#fff"; c.fillRect(rnd(i) * W, rnd(i + 4) * 330, 2.4, 2.4); } c.globalAlpha = 1;
      moon(930, 190, 92); clouds(300 + p * 9, 130, 1, "#5a4a9a"); clouds(1050 - p * 7, 260, 0.8, "#8a5aa0");
      mountains(540, 230, "#5a4a9a", "#2a2a6e", 3); ground(520, "#20305e", "#0e1238"); hall(640, 548, 0.92); pine(110, 620, 1.35); pine(1190, 640, 1.5); pine(300, 575, 0.7); pine(1000, 575, 0.7);
      lantern(430, 470, 0.7, t); lantern(850, 470, 0.7, t);
      for (let i = 0; i < 12; i++) { const x = 235 + i * 74 + Math.sin(i * 9) * 14, y = 606 + rnd(i) * 22 - Math.min(p, d) * 2; at(x, y, 0.72, 0, () => { blob([[-22, 0], [-26, -52], [-10, -76], [10, -76], [26, -52], [22, 0]], ["#232a5e", "#3a2456", "#1e3a55"][i % 3], 3.5); c.beginPath(); c.arc(0, -92, 18, 0, TAU); fillInk("#17153b", 3.5); }); sheet(x + 14, y - 66 + Math.sin(t * 2 + i) * 4, 0.42, 0.15); }
    });
    embers(t, 26, ["#ffb35a", "#ffd98a"]);
    const k = ramp(p, 0.8, 1.6) * (1 - ramp(p, d - 1.2, d - 0.6)); fade(k, () => { text("Kabir ki kahani", 90, 128, 62, { color: "#fff", weight: 800, align: "left" }); brush([[92, 176], [260, 168], [530, 178]], 11, "#e23b3b"); });
  },
  demon(p, d, t) {
    const roar = ramp(p, 2.2, 2.6) * (1 - ramp(p, 4.6, 5.4)), [sx, sy] = shake(t, roar * 7);
    cam(1 + roar * 0.06, sx, sy, () => { sky("#12061f", "#4a0f34", "#b5302f"); moon(640, 250, 190, "#ff6a45", "rgba(255,80,50,.4)"); clouds(160, 470, 1.2, "#3a0f36"); clouds(1130, 440, 1.2, "#3a0f36"); demon(640, lerp(480, 330, eo(ramp(p, 0, 2.2))), 0.98, t, { form: eio(ramp(p, 0, 2.3)), roar }); });
    if (roar > 0.3) fade(0.35 * roar, () => speed(640, 330, 60, 470, t, "#ffb07a"));
    [["EXPERT!", 215, 190, -0.14, 1.6], ["GURU!", 1070, 170, 0.12, 2.5], ["10/10!", 1080, 440, -0.08, 3.4]].forEach(([w, x, y, r, a]) => { const k = ramp(p, a, a + 0.25); if (k) at(x, y, pop(p, a), r, () => { c.lineJoin = "round"; c.font = '800 70px "Archivo"'; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 16; c.strokeStyle = INK; c.strokeText(w, 0, 0); text(w, 0, 0, 70, { color: "#ffe27a", weight: 800 }); }); });
    if (p > 5.4) seal(225, 430, pop(p, 5.4) * 1.25, -0.1, "UNCHECKED", "0 proof");
    embers(t, 40, ["#ff7a3a", "#ffd06a"]);
  },
  kabir(p, d, t) {
    const cut = d * 0.5;
    if (p < cut) { sky("#0c1c5a", "#2457c9", "#8fd0f5"); fade(0.5, () => speed(420, 330, 50, 420, t, "#dff2ff")); cam(1 + p * 0.012, 0, 0, () => bust(420, 330, 1.32, { ...HERO, t, mouth: "firm", angry: 0.5, open: p % 3.1 > 2.95 ? 0.15 : 1 })); const k = eo(ramp(p, 0.4, 0.9)); at(lerp(1400, 960, k), 300, 1, 0, () => { text("KABIR", 0, -44, 104, { color: "#fff", weight: 800, space: 4 }); brush([[-190, 22], [0, 14], [190, 24]], 12, "#e23b3b"); text("Final year, CSE", 0, 66, 34, { color: "#fff", weight: 600 }); }); }
    else { const q = p - cut; sky("#1c1442", "#4a2a72"); moon(1040, 170, 80); ground(545, "#2c2a5c", "#100e2c"); fighter(330, 600, 1.35, "stand", t, { blade: 0 }); fade(0.9 - 0.15 * Math.sin(t * 5), () => sheet(430, 330, 1.7, 0.1 + Math.sin(t * 2) * 0.04, "PYTHON")); at(860, 330, pop(q, 0.4), 0, () => { text("0.00", 0, 0, 210, { color: "#ff5a4a", weight: 800 }); text("self-declared skill ki value", 0, 122, 33, { color: "#fff", weight: 600 }); }); }
  },
  upload(p, d, t) {
    room("#ffe9b8", "#e79a5a"); bust(300, 400, 0.98, { ...HERO, t, mouth: "smile" });
    scroll(845, 120, 610, 420, eio(ramp(p, 0.4, 1.4)), () => {
      text("Kabir ka proof", 0, 52, 34, { weight: 800 });
      [["Python", "Project repository"], ["SQL", "Lab file: query optimisation"]].forEach(([a, b], i) => { const k = eo(ramp(p, 1.8 + i * 1.7, 2.4 + i * 1.7)); fade(k, () => { const y = 142 + i * 128, x = (1 - k) * 160; c.beginPath(); c.roundRect(-262 + x, y - 46, 524, 100, 8); fillInk("#fffaf0", 3); sheet(-212 + x, y + 4, 0.8, -0.05); text(a, -160 + x, y - 14, 30, { align: "left", weight: 800 }); text(b, -160 + x, y + 22, 23, { align: "left", weight: 500 }); text("Upload ho gaya", 244 + x, y - 14, 19, { align: "right", color: "#0b6b58", weight: 700 }); }); });
    });
    step(1, "Kaam upload karo", p);
  },
  sensei(p, d, t) {
    room("#e8dcf5", "#a58ac8"); const hit = d * 0.58, [sx, sy] = shake(t, 9 * ramp(p, hit, hit + 0.05) * (1 - ramp(p, hit + 0.05, hit + 0.45)));
    cam(1, sx, sy, () => {
      bust(955, 385, 1.06, { ...SENSEI, t, mouth: p > hit ? "smile" : "firm", open: 0.85 });
      scroll(390, 150, 560, 370, 1, () => { text("SQL lab file", 0, 56, 34, { weight: 800 }); c.font = "20px monospace"; ["SELECT branch, COUNT(*)", "FROM students", "WHERE verified = 1", "GROUP BY branch;"].forEach((l, i) => { c.textAlign = "left"; c.fillStyle = "#26325e"; c.font = '600 25px Consolas, monospace'; c.fillText(l, -230, 118 + i * 42); const k = ramp(p, 1.3 + i * 0.9, 1.7 + i * 0.9); if (k) brush([[205, 116 + i * 42], [214, 128 + i * 42], [214 + 28 * k, 116 + i * 42 - 24 * k]], 7, "#0f9f83"); }); });
      if (p > hit) seal(505, 448, lerp(2.4, 1.12, eo(ramp(p, hit, hit + 0.16))), -0.1, "VERIFIED", "Level 4 of 5");
    });
    if (p > hit && p < hit + 0.14) { c.fillStyle = "#fff"; c.globalAlpha = 0.7; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    step(2, "Faculty check kare", p);
  },
  gap(p, d, t) {
    sky("#10265e", "#2b57b0", "#9ccbe8"); clouds(180, 210, 1, "#e8f1ff"); clouds(1130, 140, 0.9, "#e8f1ff"); mountains(600, 210, "#5a86c8", "#2a4a8e", 6); ground(585, "#2f6a5a", "#123a3a"); fighter(205, 625, 1.12, "stand", t, { blade: 0 });
    scroll(790, 92, 640, 470, eio(ramp(p, 0.2, 1)), () => {
      text("Backend job: Kabir ka match", 0, 48, 31, { weight: 800 }); text("Chahiye", 0, 96, 20, { weight: 600 }); text("Proven", 118, 96, 20, { weight: 600 }); text("Points", 262, 96, 20, { weight: 600, align: "right" });
      const k = [0, 1, 2].map((i) => eo(ramp(p, 1.6 + i * 1.1, 2.4 + i * 1.1))); meterRow(142, "Python", "3.5", "4.5", 40, 40, k[0], "#0f9f83"); meterRow(216, "SQL", "3", "4", 25, 25, k[1], "#1d4ed8"); meterRow(290, "FastAPI", "3", "None", 0, 35, k[2], "#c01f2e");
      text(`${Math.round(40 * k[0] + 25 * k[1])}%`, 262, 398, 92, { align: "right", weight: 800 }); text("Verified match", -250, 398, 29, { align: "left", weight: 700 });
      if (p > d * 0.62) { c.globalAlpha = 0.6 + 0.4 * Math.sin(p * 9); c.beginPath(); c.roundRect(-268, 260, 548, 70, 8); c.strokeStyle = "#e23b3b"; c.lineWidth = 6; c.stroke(); c.globalAlpha = 1; }
    });
    step(3, "Gap band karo", p);
  },
  train(p, d, t) {
    const cut = d * 0.62;
    if (p < cut) {
      const s = p * 420; sky("#0b3a5e", "#1f8a9a", "#b9ead0"); mountains(520, 220, "#3a8a92", "#1a5a72", 2, -(s * 0.12) % 290); for (let i = 0; i < 8; i++) pine(((i * 230 - s * 0.7) % 1840 + 1840) % 1840 - 200, 600, 1.1, "#0f4a45"); ground(590, "#2c6a4e", "#0f3a36");
      water((u) => [lerp(-120, 700, u), 470 + Math.sin(u * 7 - t * 3) * 52 - u * 30], 0, 1, 46, t, 0); fighter(700, 636, 1.0, "run", t); fade(0.45, () => { for (let i = 0; i < 16; i++) { const x = W - ((t * 1900 + i * 211) % 1700); brush([[x, 90 + rnd(i) * 520], [x + 220, 90 + rnd(i) * 520]], 4, "#fff"); } });
      [["FastAPI basics", "4 h"], ["REST project", "5 h"], ["Project polish", "3 h"]].forEach(([a, b], i) => { const k = pop(p, 0.8 + i * 0.7); if (p > 0.8 + i * 0.7) at(300 + i * 340, 176, k, 0, () => { c.beginPath(); c.roundRect(-150, -46, 300, 92, 8); fillInk("#fbf3de", 4); text(a, -130, 0, 25, { align: "left", weight: 800 }); text(b, 130, 0, 30, { align: "right", weight: 800, color: "#1d4ed8" }); }); if (i && p > 0.8 + i * 0.7) brush([[300 + i * 340 - 186, 176], [300 + i * 340 - 154, 176]], 8, "#fff"); });
      step(3, "12 ghante ka plan", p);
    } else { const q = p - cut; sky("#06264a", "#0f7f8f", "#c8f5dc"); fade(0.55, () => speed(400, 340, 70, 390, t, "#e8fff6")); bust(400, 345, 1.25, { ...HERO, t, angry: 0.8, mouth: "smile" }); at(920, 285, 1, 0, () => { text(`${Math.round(lerp(65, 100, eo(ramp(q, 0.5, 1.7))))}%`, 0, 0, 200, { color: "#fff", weight: 800 }); }); if (q > 1.7) seal(920, 450, lerp(2.2, 1.1, eo(ramp(q, 1.7, 1.88))), -0.07, "VERIFIED", "FastAPI, Level 3"); }
  },
  agent(p, d, t) {
    const cut = d * 0.46;
    if (p < cut) { sky("#1a1a5a", "#5a4ab0", "#f0a8b8"); moon(1010, 180, 80); clouds(260, 430, 1.1, "#c8a8e0"); clouds(1060, 480, 1.2, "#c8a8e0"); hall(640, 660, 0.7, 1, 3); const u = eo(ramp(p, 0, 2.2)); crane(lerp(-200, 560, u), 300 + Math.sin(t * 2.4) * 16, 1.05, -0.06, t);
      if (p > 2) at(970, 330, pop(p, 2), 0.03, () => { c.beginPath(); c.roundRect(-190, -120, 380, 240, 8); fillInk("#fbf3de", 5); text("Shortlist draft", 0, -78, 31, { weight: 800 }); [["Kabir", "100%"], ["Meera", "82%"], ["Rohan", "71%"]].forEach(([a, b], i) => { text(a, -155, -24 + i * 46, 27, { align: "left", weight: 700 }); text(b, 155, -24 + i * 46, 27, { align: "right", weight: 800, color: "#0b6b58" }); }); }); }
    else { const q = p - cut, hit = 2.4; room("#ffe0d8", "#d07a6a"); const [sx, sy] = shake(t, 9 * ramp(q, hit, hit + 0.05) * (1 - ramp(q, hit + 0.05, hit + 0.45))); cam(1, sx, sy, () => { bust(330, 385, 1.06, { ...OFFICER, t, mouth: q > hit ? "smile" : "firm" }); at(890, 330, 1, 0, () => { c.beginPath(); c.roundRect(-250, -170, 500, 340, 8); fillInk("#fbf3de", 5); text("Shortlist draft", 0, -122, 36, { weight: 800 }); text("Agent ne banaya, approval baaki", 0, -78, 23, { weight: 500 }); ["Kabir", "Meera", "Rohan"].forEach((a, i) => { c.beginPath(); c.rect(-200, -42 + i * 48, 28, 28); fillInk("#fff", 3); if (q > 0.6 + i * 0.5) brush([[-196, -30 + i * 48], [-188, -18 + i * 48], [-168, -46 + i * 48]], 7, "#0f9f83"); text(a, -150, -27 + i * 48, 28, { align: "left", weight: 700 }); }); if (q > hit) seal(116, 84, lerp(2.3, 1.1, eo(ramp(q, hit, hit + 0.16))), -0.1, "APPROVED", "Placement officer"); }); }); }
    step(4, "Shortlist aur approval", p);
  },
  battle(p, d, t) {
    const a = d * 0.2, b = d * 0.4, s = d * 0.5;
    if (p < a) { sky("#1a0820", "#7a1a3a"); bust(640, 440, 2.5, { ...HERO, t, angry: 1.6, open: 0.82 }); shape([[-10, -10], [W + 10, -10], [W + 10, 185], [-10, 245]], INK, 0); shape([[-10, 600], [W + 10, 545], [W + 10, H + 10], [-10, H + 10]], INK, 0); }
    else if (p < b) { const q = ramp(p, a, b); sky("#0b1440", "#2457c9"); fade(0.6, () => speed(640, 340, 60, 380, t, "#9fd4ff")); katana(lerp(-200, 210, eo(q)), 380, 1.75, -0.1, { glow: 1, words: ramp(q, 0.25, 0.6) }); }
    else {
      const q = p - b, cutAt = s - b + 0.35, sp = eo(ramp(q, cutAt + 0.5, cutAt + 3.6)), [sx, sy] = shake(t, 14 * ramp(q, cutAt, cutAt + 0.05) * (1 - ramp(q, cutAt + 0.2, cutAt + 1.1)));
      cam(1, sx, sy, () => {
        sky("#12061f", "#5a1238", "#e0502f"); moon(900, 220, 150, "#ff7a4a", "rgba(255,90,50,.4)"); ground(600, "#3a1a3a", "#140a20");
        fade(1 - ramp(sp, 0.55, 1), () => demon(880, 330, 0.8, t, { form: lerp(1, 0.55, sp), split: sp * 1.1 + (q > cutAt ? 0.05 : 0), roar: 1 - ramp(q, cutAt, cutAt + 0.4) }));
        const u = eio(ramp(q, 0, cutAt + 0.25)), x = lerp(60, 520, u);
        const arc = (w) => { const an = lerp(2.75, -1.15, w), R = 330; return [830 + Math.cos(an) * R * 1.25, 350 + Math.sin(an) * R * 0.86]; };
        const tail = ramp(q, cutAt + 0.9, cutAt + 2.6); if (tail < 1 && u > 0.3) { water((w) => { const v = arc(w); return [v[0] - 40, v[1] + 26]; }, tail, u, 46, t, 2, 0); water(arc, tail, u, 78, t, 0); }
        fighter(x, 640, 1.05, q < 0.5 ? "run" : "slash", t);
        for (let i = 0; i < 40 * sp; i++) sheet(880 + (rnd(i) - 0.5) * 1500 * sp, 330 + (rnd(i + 3) - 0.7) * 700 * sp + sp * sp * 160, 0.7, i + sp * 7, CLAIMS[i % 8]);
      });
      if (q > cutAt && q < cutAt + 0.2) { c.fillStyle = q < cutAt + 0.1 ? "#fff" : INK; c.fillRect(0, 0, W, H); brush([[1000, -40], [640, 360], [280, 760]], 60, q < cutAt + 0.1 ? "#1d4ed8" : "#fff"); }
    }
    embers(t, 34, ["#ff8a4a", "#8fd0ff"]);
  },
  dawn(p, d, t) {
    cam(lerp(1, 1.1, eio(p / d)), 0, 0, () => { sky("#4a7ad0", "#f7b7b0", "#ffe6b0"); c.fillStyle = rad(640, 400, 20, 620, "rgba(255,250,210,.95)", "rgba(255,230,160,0)"); c.fillRect(0, -100, W, H + 100); for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU + t * 0.05; c.globalAlpha = 0.22; c.fillStyle = "#fff"; poly([[640, 400], [640 + Math.cos(a) * 1300, 400 + Math.sin(a) * 1300], [640 + Math.cos(a + 0.1) * 1300, 400 + Math.sin(a + 0.1) * 1300]]); c.fill(); } c.globalAlpha = 1; clouds(230, 170, 1, "#fff4ea"); clouds(1080, 130, 0.9, "#fff4ea"); mountains(560, 190, "#b0a0d8", "#7a7ac8", 9); ground(550, "#7ac08a", "#2f7a62"); gate(740, 600, 1.6, "#d8432f", "OFFER"); pine(110, 640, 1.3, "#1f7a62"); pine(1200, 640, 1.3, "#1f7a62"); fighter(lerp(60, 640, ramp(p, 0, d * 0.62)), 628, 0.72, p < d * 0.62 ? "run" : "stand", p < d * 0.62 ? t * 0.72 : t); });
    embers(t, 46, ["#ff9ab8", "#ffc8d8", "#fff"], 0);
    if (p > d * 0.66) at(1080, 330, pop(p, d * 0.66), 0.04, () => { c.beginPath(); c.roundRect(-160, -84, 320, 168, 8); fillInk("#fffaf0", 5); text("Offer letter", 0, -34, 36, { weight: 800 }); text("Kabir, Backend role", 0, 10, 25, { weight: 600 }); text("Recruiter se", 0, 46, 22, { color: "#0b6b58", weight: 700 }); });
  },
  end(p, d, t) {
    sky("#fffdf7", "#eef2ff"); const u = eio(ramp(p, 0, 1.5)); water((w) => [lerp(-160, W + 160, w), 610 + Math.sin(w * 8 - t * 1.5) * 34], 0, u, 52, t, 0); water((w) => [lerp(-160, W + 160, w), 676 + Math.sin(w * 7 - t * 1.2 + 2) * 26], 0, u, 48, t, 1, 0);
    const k = pop(p, 0.7, 0.5), lw = 400, lh = (lw * 570) / 690; if (p > 0.7) at(640, 218, k, 0, () => c.drawImage(logo, -lw / 2, -lh / 2, lw, lh)); fade(ramp(p, 1.5, 2.1), () => text("Get hired for what you can prove.", 640, 440, 48, { weight: 800 })); embers(t, 24, ["#ff9ab8", "#ffc8d8"], 0);
  }
};

const canvas = document.createElement("canvas"); canvas.width = 1920; canvas.height = 1080; c = canvas.getContext("2d");
function caption(s, k) {
  c.font = '700 31px "Archivo"'; const lines = [""]; s.split(" ").forEach((w) => { const l = lines[lines.length - 1]; if (c.measureText(l + w).width > 1060) lines.push(w + " "); else lines[lines.length - 1] = l + w + " "; });
  fade(k, () => { const w = Math.max(...lines.map((l) => c.measureText(l).width)) + 64, h = lines.length * 42 + 24, y = H - 30 - h; c.beginPath(); c.roundRect(W / 2 - w / 2, y, w, h, 6); c.fillStyle = "rgba(16,14,40,.9)"; c.fill(); lines.forEach((l, i) => text(l.trim(), W / 2, y + 33 + i * 42, 31, { color: "#fff" })); });
}
/** Draw the whole film at time T. */
function draw(T, plan) {
  let s = plan[0]; for (const x of plan) if (T >= x.at) s = x;
  const p = T - s.at; c.setTransform(1.5, 0, 0, 1.5, 0, 0); c.globalAlpha = 1; c.save(); SCENES[s.id](p, s.d, T); c.restore();
  const cue = s.cues.find((q) => T >= q.at && T < q.end); if (cue) caption(cue.text, Math.min(ramp(T, cue.at, cue.at + 0.2), 1 - ramp(T, cue.end - 0.2, cue.end)));
  const v = Math.max(1 - ramp(p, 0, 0.12), s === plan[0] ? 1 - ramp(p, 0, 0.8) : 0, s === plan[plan.length - 1] ? ramp(p, s.d - 0.5, s.d) : 0); if (v > 0) { c.globalAlpha = v; c.fillStyle = INK; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
}
