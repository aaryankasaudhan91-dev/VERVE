// Drawing kit: ink lines, cel-shaded people, woodblock water. Everything is a pure function of time.
const W = 1280, H = 720, INK = "#14122e", PAPER = "#f3ead6";
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const eo = (t) => 1 - (1 - t) ** 3;
const eio = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const back = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const rnd = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
let c; // current 2D context

const at = (x, y, s, r, f) => { c.save(); c.translate(x, y); if (r) c.rotate(r); if (s !== 1) Array.isArray(s) ? c.scale(s[0], s[1]) : c.scale(s, s); f(); c.restore(); };
const lin = (x0, y0, x1, y1, ...stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };
const rad = (x, y, r0, r1, ...stops) => { const g = c.createRadialGradient(x, y, r0, x, y, r1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };

function smooth(p, closed) {
  c.beginPath();
  const n = p.length, g = (i) => (closed ? p[(i + n) % n] : p[clamp(i, 0, n - 1)]);
  c.moveTo(p[0][0], p[0][1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, d, e] = [g(i - 1), g(i), g(i + 1), g(i + 2)], k = 6;
    if (d[2]) c.lineTo(d[0], d[1]); // third value marks a sharp corner
    else c.bezierCurveTo(b[0] + (b[2] ? 0 : (d[0] - a[0]) / k), b[1] + (b[2] ? 0 : (d[1] - a[1]) / k), d[0] - (e[0] - b[0]) / k, d[1] - (e[1] - b[1]) / k, d[0], d[1]);
  }
  if (closed) c.closePath();
}
function poly(p) { c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); }
function fillInk(fill, w = 3, ink = INK) { if (fill) { c.fillStyle = fill; c.fill(); } if (w) { c.strokeStyle = ink; c.lineWidth = w; c.lineJoin = "round"; c.lineCap = "round"; c.stroke(); } }
const blob = (p, fill, w, ink) => { smooth(p, true); fillInk(fill, w, ink); };
const shape = (p, fill, w, ink) => { poly(p); fillInk(fill, w, ink); };
/** Brush line that swells in the middle and thins at both ends. */
function brush(p, w, color = INK) {
  const q = [], N = 12;
  for (let i = 0; i < p.length - 1; i++) for (let j = 0; j < N; j++) {
    const [a, b, d, e] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]], t = j / N, t2 = t * t, t3 = t2 * t;
    q.push([0, 1].map((k) => 0.5 * (2 * b[k] + (d[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * t2 + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * t3)));
  }
  q.push(p[p.length - 1]);
  const L = [], R = [];
  q.forEach((pt, i) => {
    const n = q[Math.min(i + 1, q.length - 1)], m = q[Math.max(i - 1, 0)], dx = n[0] - m[0], dy = n[1] - m[1], l = Math.hypot(dx, dy) || 1;
    const h = (w / 2) * Math.sin(Math.PI * clamp(i / (q.length - 1), 0.02, 0.98)) ** 0.6;
    L.push([pt[0] - (dy / l) * h, pt[1] + (dx / l) * h]); R.unshift([pt[0] + (dy / l) * h, pt[1] - (dx / l) * h]);
  });
  poly(L.concat(R)); c.fillStyle = color; c.fill();
}
function text(s, x, y, size, { color = INK, align = "center", weight = 700, font = "Archivo", space = 0 } = {}) {
  c.font = `${weight} ${size}px "${font}", "Yu Gothic", sans-serif`; c.fillStyle = color; c.textAlign = align; c.textBaseline = "middle"; c.letterSpacing = `${space}px`; c.fillText(s, x, y); c.letterSpacing = "0px";
}

/* ---------- Woodblock setting ---------- */
function sky(...stops) { c.fillStyle = lin(0, 0, 0, H, ...stops); c.fillRect(-300, -200, W + 600, H + 400); }
function moon(x, y, r, col = "#fff4d6", glow = "rgba(255,240,200,.35)") {
  c.fillStyle = rad(x, y, r * 0.8, r * 3, glow, "rgba(255,240,200,0)"); c.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
  c.beginPath(); c.arc(x, y, r, 0, TAU); fillInk(col, 2.5);
  c.save(); c.clip(); c.globalAlpha = 0.13; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(x + (rnd(i) - 0.5) * r * 1.4, y + (rnd(i + 9) - 0.5) * r * 1.4, r * (0.1 + rnd(i + 4) * 0.2), 0, TAU); c.fillStyle = "#7a6a9a"; c.fill(); } c.restore();
}
/** Flat layered cloud bars, as in old prints. */
function clouds(x, y, s, fill, line = INK, n = 4) {
  at(x, y, s, 0, () => { for (let i = 0; i < n; i++) { const w = 210 - i * 26 + rnd(i + x) * 60, ox = (rnd(i + 3) - 0.5) * 130, yy = i * 20; c.beginPath(); c.roundRect(ox - w, yy, w * 2, 22, 11); fillInk(fill, 2, line); c.beginPath(); c.moveTo(ox - w * 0.5, yy + 11); c.lineTo(ox + w * 0.25, yy + 11); c.strokeStyle = line; c.globalAlpha = 0.35; c.lineWidth = 1.5; c.stroke(); c.globalAlpha = 1; } });
}
function mountains(y, h, col, dark, seed, ox = 0) {
  for (let i = -1; i < 6; i++) {
    const x = i * 290 + rnd(i + seed) * 90 + ox, hh = h * (0.6 + rnd(i * 3 + seed) * 0.5), w = hh * 1.5;
    const p = [[x - w, y], [x - w * 0.5, y - hh * 0.42], [x - w * 0.16, y - hh * 0.92], [x, y - hh], [x + w * 0.14, y - hh * 0.93], [x + w * 0.5, y - hh * 0.45], [x + w, y]];
    smooth(p, false); c.lineTo(x - w, y + 5); fillInk(lin(0, y - hh, 0, y, dark, col), 2.5);
    shape([[x - w * 0.15, y - hh * 0.9], [x, y - hh], [x + w * 0.13, y - hh * 0.92], [x + w * 0.21, y - hh * 0.74], [x + w * 0.1, y - hh * 0.8], [x + w * 0.04, y - hh * 0.68], [x - w * 0.05, y - hh * 0.8], [x - w * 0.12, y - hh * 0.7], [x - w * 0.21, y - hh * 0.8]], "#eef1fb", 1.5);
    for (let k = 0; k < 7; k++) brush([[x - w * 0.3 + k * w * 0.1, y - hh * (0.45 - Math.abs(k - 3) * 0.05)], [x - w * 0.38 + k * w * 0.13, y - hh * 0.2]], 2.5, "rgba(20,18,46,.35)");
  }
}
function pine(x, y, s, col = "#0f4a45") {
  at(x, y, s, 0, () => {
    brush([[0, 0], [-10, -60], [8, -120], [-4, -190]], 20, "#2a1d2e");
    [[0, -200, 60], [-46, -150, 62], [48, -130, 66], [-34, -92, 54]].forEach(([a, b, r], i) => { const p = []; for (let k = 0; k <= 10; k++) { const an = Math.PI + (k / 10) * Math.PI; p.push([a + Math.cos(an) * r, b + Math.sin(an) * r * 0.42 + (k % 2) * 5]); } p.push([a + r * 0.6, b + 10], [a - r * 0.6, b + 10]); blob(p, i % 2 ? col : "#14625a", 2.5); for (let k = -3; k < 4; k++) brush([[a + k * r * 0.24, b + 4], [a + k * r * 0.28, b - 12]], 2, "rgba(255,255,255,.18)"); });
  });
}
function hall(x, y, s, lit = 1, tiers = 3) { // campus hall
  at(x, y, s, 0, () => {
    for (let i = 0; i < tiers; i++) {
      const w = 190 - i * 44, yy = -i * 92;
      c.beginPath(); c.rect(-w * 0.72, yy - 62, w * 1.44, 62); fillInk("#5a2438", 2.5);
      for (let k = -3; k <= 3; k++) { c.beginPath(); c.rect(k * w * 0.19 - w * 0.07, yy - 50, w * 0.14, 42); fillInk(lit ? lin(0, yy - 50, 0, yy, "#ffe08a", "#ff9d4d") : "#2a1d3e", 2); c.beginPath(); c.moveTo(k * w * 0.19, yy - 50); c.lineTo(k * w * 0.19, yy - 8); c.moveTo(k * w * 0.19 - w * 0.07, yy - 30); c.lineTo(k * w * 0.19 + w * 0.07, yy - 30); c.lineWidth = 1.5; c.stroke(); }
      smooth([[-w * 1.15, yy - 52, 1], [-w * 0.8, yy - 74], [-w * 0.45, yy - 104], [0, yy - 110], [w * 0.45, yy - 104], [w * 0.8, yy - 74], [w * 1.15, yy - 52, 1], [w * 0.7, yy - 58], [0, yy - 62], [-w * 0.7, yy - 58]], true); fillInk(lin(0, yy - 110, 0, yy - 52, "#27315e", "#141a3d"), 3);
      for (let k = -6; k <= 6; k++) brush([[k * w * 0.075, yy - 106 + Math.abs(k)], [k * w * 0.14, yy - 62]], 2, "rgba(150,175,240,.4)");
    }
    brush([[0, -tiers * 92 - 14], [0, -tiers * 92 - 60]], 7, "#c89a3a");
  });
}
function lantern(x, y, s, t, label = "") {
  at(x, y, s, Math.sin(t * 1.6 + x) * 0.05, () => {
    c.globalCompositeOperation = "lighter"; c.fillStyle = rad(0, 30, 5, 120, "rgba(255,150,60,.45)", "rgba(255,150,60,0)"); c.fillRect(-120, -90, 240, 240); c.globalCompositeOperation = "source-over";
    brush([[0, -40], [0, 0]], 3); c.beginPath(); c.ellipse(0, 30, 26, 32, 0, 0, TAU); fillInk(lin(0, 0, 0, 62, "#ffdf8c", "#f0592a"), 2.5);
    for (let k = -2; k <= 2; k++) { c.beginPath(); c.ellipse(0, 30 + k * 10, 26 * Math.sqrt(1 - (k * 0.3) ** 2), 3, 0, 0, Math.PI); c.strokeStyle = "rgba(90,20,20,.55)"; c.lineWidth = 1.5; c.stroke(); }
    c.fillStyle = INK; c.fillRect(-12, -5, 24, 7); c.fillRect(-12, 58, 24, 7); if (label) text(label, 0, 31, 26, { color: "#5a1420", font: "Yu Gothic" });
  });
}
function gate(x, y, s, col = "#c8352c", label = "") { // torii-style gate
  at(x, y, s, 0, () => {
    [-1, 1].forEach((k) => { shape([[k * 105 - 13, -230], [k * 105 + 13, -230], [k * 118 + 15, 0], [k * 118 - 15, 0]], lin(k * 105 - 14, 0, k * 105 + 14, 0, col, "#6e1420"), 3); c.beginPath(); c.rect(k * 118 - 20, -16, 40, 16); fillInk("#1c1838", 2.5); });
    c.beginPath(); c.rect(-128, -186, 256, 20); fillInk(col, 3);
    smooth([[-178, -262, 1], [-90, -244], [0, -240], [90, -244], [178, -262, 1], [168, -226, 1], [90, -216], [0, -213], [-90, -216], [-168, -226, 1]], true); fillInk(lin(0, -260, 0, -212, "#1c1838", col, col), 3);
    if (label) { c.beginPath(); c.rect(-64, -212, 128, 44); fillInk("#f7ecd2", 3); text(label, 0, -189, label.length > 7 ? 20 : 25); }
  });
}

/* ---------- Water-style strike, coloured like the logo ribbon ---------- */
const WATER = [["#0b2a6e", "#1d4ed8", "#4f9df0", "#d9f0ff"], ["#065f52", "#0f9f83", "#5fe0b6", "#e2fff2"], ["#34107a", "#6d28d9", "#a98bfa", "#f1e8ff"]];
function claw(x, y, a, s, col = "#fff") {
  at(x, y, s, a, () => { c.beginPath(); c.moveTo(-16, 4); c.bezierCurveTo(-14, -20, 10, -34, 30, -22); c.bezierCurveTo(42, -14, 40, 4, 26, 4); c.bezierCurveTo(34, -4, 28, -14, 18, -12); c.bezierCurveTo(6, -9, 6, 4, 8, 8); c.closePath(); fillInk(col, 2.2 / s ** 0.4); });
}
/** A ribbon of water along path(u), drawn from u0 to u1. */
function water(path, u0, u1, w, t, pal = 0, foam = 1) {
  if (u1 - u0 < 0.01) return;
  const N = 84, P = [], M = [], S = [];
  for (let i = 0; i <= N; i++) {
    const u = lerp(u0, u1, i / N), p = path(u), q = path(u + 0.004), d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    P.push(p); M.push([-(q[1] - p[1]) / d, (q[0] - p[0]) / d]); S.push(w * Math.sin(Math.PI * clamp(0.06 + (i / N) * 0.8)) ** 0.75 * (0.88 + 0.12 * Math.sin(i * 0.4 - t * 9)));
  }
  const off = (k, i, wob = 0) => { const v = k + Math.sin(i * 0.33 - t * 8 + k * 5) * wob; return [P[i][0] + M[i][0] * S[i] * v, P[i][1] + M[i][1] * S[i] * v]; };
  const band = (a, b, fill, ink, wob = 0.05) => { const p = []; for (let i = 0; i <= N; i++) p.push(off(a, i, wob)); for (let i = N; i >= 0; i--) p.push(off(b, i, wob)); poly(p); fillInk(fill, ink); };
  const C = WATER[pal];
  band(-1, 1, C[1], 5, 0); band(-1, -0.52, C[0], 0); band(0.05, 0.42, C[2], 2); band(-0.32, -0.16, C[3], 1.6); band(0.6, 0.72, C[3], 1.6); band(0.18, 0.24, C[3], 0);
  [-0.72, -0.44, -0.04, 0.5, 0.84].forEach((k, j) => { const a = 6 + j * 5, p = []; for (let i = a; i <= N - 4 - j * 3; i += 6) p.push(off(k, i, 0.05)); brush(p, 3.2); });
  if (!foam) return;
  for (let i = 5; i <= N; i += 4) { const e = off(1, i), an = Math.atan2(M[i][1], M[i][0]) - Math.PI / 2, s = (S[i] / 62) * (0.8 + rnd(i) * 0.6); claw(e[0], e[1], an + Math.PI + Math.sin(t * 7 + i) * 0.15, [s, -s]); }
  for (let i = 0; i < 46 * foam; i++) { const k = Math.floor(rnd(i + 50) * N), l = (t * (0.6 + rnd(i)) + rnd(i + 3)) % 1, e = off(1.1 + l * 1.3, k), r = (1 - l) * (2 + rnd(i + 8) * 7) * (w / 60); c.beginPath(); c.arc(e[0], e[1], Math.max(0.5, r), 0, TAU); fillInk(i % 4 ? "#fff" : C[3], 1.6); }
}

/* ---------- People ---------- */
const SKIN = "#f7cfae", SHADE = "#d99a86";
function eye(x, y, s, dir, { iris = ["#0b2a6e", "#2f7bf0", "#8fe0ff"], open = 1, angry = 0 } = {}) {
  at(x, y, [s * dir, s], 0, () => {
    const h = 25 * open;
    c.beginPath(); c.moveTo(-30, 4); c.bezierCurveTo(-24, -h, 12, -h - 6, 31, -8 + angry * 2); c.bezierCurveTo(30, 12, 18, h * 0.8, 0, h * 0.82); c.bezierCurveTo(-16, h * 0.8, -26, 14, -30, 4); c.closePath(); c.fillStyle = "#fffdf8"; c.fill();
    c.save(); c.clip();
    c.beginPath(); c.ellipse(2, 0, 17, 25, 0, 0, TAU); fillInk(lin(0, -24, 0, 24, ...iris), 2.5);
    for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; c.beginPath(); c.moveTo(2 + Math.cos(a) * 9, Math.sin(a) * 14); c.lineTo(2 + Math.cos(a) * 15, Math.sin(a) * 23); c.strokeStyle = "rgba(255,255,255,.28)"; c.lineWidth = 1.2; c.stroke(); }
    c.beginPath(); c.ellipse(2, -1, 7, 12, 0, 0, TAU); c.fillStyle = INK; c.fill();
    c.fillStyle = "#fff"; c.beginPath(); c.ellipse(-5, -10, 5.5, 7, -0.3, 0, TAU); c.fill(); c.beginPath(); c.arc(9, 11, 3, 0, TAU); c.fill();
    c.fillStyle = "rgba(40,20,70,.28)"; c.fillRect(-40, -34, 80, 20 * open); c.restore();
    c.beginPath(); c.moveTo(-34, 7); c.bezierCurveTo(-26, -h - 3, 12, -h - 12, 37, -12); c.lineTo(41, -18); c.bezierCurveTo(16, -h - 21, -24, -h - 10, -34, 7); c.fillStyle = INK; c.fill();
    brush([[24, -14], [38, -8], [45, -10]], 5); brush([[-12, h * 0.85], [4, h * 0.9], [18, h * 0.7]], 2.5); brush([[-22, -h - 9], [4, -h - 18], [28, -h - 12]], 2, "rgba(120,60,60,.6)");
    brush([[-34, -36 + angry * 13], [-4, -47 + angry * 4], [38, -46 - angry * 4]], 9);
  });
}
/** Head and shoulders facing the viewer. Origin at the middle of the face. */
function bust(x, y, s, o = {}) {
  const { t = 0, hair = "#1a1f4a", sheen = "#3f6bee", style = "spiky", robe = ["#0f9f83", "#1d4ed8", "#6d28d9"], inner = "#f5f0e4", iris, open = 1, angry = 0, band = "", glasses = 0, mouth = "firm", tilt = 0 } = o;
  const sw = Math.sin(t * 2.2) * 5, br = Math.sin(t * 1.7) * 2;
  at(x, y, s, 0, () => {
    // robe
    blob([[-60, 108], [-120, 138 + br], [-196, 178 + br], [-236, 300], [-240, 430, 1], [240, 430, 1], [236, 300], [196, 178 + br], [120, 138 + br], [60, 108]], lin(-240, 0, 240, 0, ...robe), 5);
    c.save(); c.clip(); c.lineWidth = 3; c.strokeStyle = "rgba(255,255,255,.34)"; // the slanted frame from the logo as a textile pattern
    for (let i = -6; i < 7; i++) for (let j = 0; j < 6; j++) { const a = i * 48 + (j % 2) * 24, b = 128 + j * 50; poly([[a + 12, b], [a + 40, b], [a + 28, b + 32], [a, b + 32]]); c.stroke(); }
    c.fillStyle = "rgba(15,10,50,.28)"; c.beginPath(); c.moveTo(60, 100); c.lineTo(250, 160); c.lineTo(250, 440); c.lineTo(130, 440); c.closePath(); c.fill(); c.restore();
    blob([[-34, 70], [-38, 120], [-52, 146], [0, 226, 1], [52, 146], [38, 120], [34, 70]], SKIN, 4); c.beginPath(); c.moveTo(-34, 92); c.quadraticCurveTo(0, 134, 36, 86); c.lineTo(38, 122); c.quadraticCurveTo(4, 150, -36, 118); c.closePath(); c.fillStyle = SHADE; c.fill();
    shape([[-60, 112], [-84, 142], [-20, 300], [16, 236]], inner, 4); shape([[60, 112], [84, 142], [-6, 330], [-34, 330], [-12, 238]], inner, 4);
    shape([[-84, 140], [-112, 150], [-44, 430], [0, 430], [-20, 300]], "#17153b", 4); shape([[84, 140], [112, 150], [36, 430], [-14, 430], [-8, 326]], "#17153b", 4);
    c.save(); c.rotate(tilt);
    // back hair
    if (style === "spiky") blob([[-92, 40, 1], [-128, 66 + sw, 1], [-112, 6], [-146, -4 + sw, 1], [-112, -48], [-136, -92 + sw, 1], [-86, -96], [-84, -150 + sw * 0.6, 1], [-34, -122], [-6, -176 + sw * 0.5, 1], [22, -126], [74, -160 + sw * 0.6, 1], [80, -100], [134, -100 - sw, 1], [110, -48], [148, -10 - sw, 1], [112, 8], [126, 64 - sw, 1], [90, 40, 1]], hair, 5);
    else if (style === "bun") { blob([[-34, -128], [-40, -172], [0, -196], [40, -172], [34, -128]], hair, 5); brush([[-62, -182], [0, -160], [66, -170]], 8, "#c89a3a"); blob([[-96, 40], [-108, -30], [-86, -104], [0, -142], [86, -104], [108, -30], [96, 40]], hair, 5); }
    else blob([[-90, 26], [-104, -36], [-84, -106], [0, -140], [84, -106], [104, -36], [90, 26]], hair, 5);
    [-1, 1].forEach((k) => { blob([[k * 80, -14], [k * 98, -20], [k * 98, 12], [k * 82, 28]], SKIN, 4); brush([[k * 88, -8], [k * 92, 6], [k * 85, 16]], 3, SHADE); });
    blob([[-80, -70], [-84, 0], [-70, 50], [-34, 92], [0, 112], [34, 92], [70, 50], [84, 0], [80, -70], [0, -104]], SKIN, 5);
    c.save(); c.clip(); c.fillStyle = SHADE; c.globalAlpha = 0.75; c.beginPath(); c.moveTo(90, -90); c.lineTo(90, 90); c.lineTo(24, 104); c.quadraticCurveTo(70, 50, 62, -40); c.closePath(); c.fill(); c.beginPath(); c.moveTo(-90, -110); c.lineTo(90, -110); c.lineTo(84, -36); c.lineTo(48, -48); c.lineTo(20, -30); c.lineTo(-10, -50); c.lineTo(-44, -30); c.lineTo(-90, -40); c.closePath(); c.fill();
    c.globalAlpha = 0.3; c.fillStyle = "#e8605a"; [-46, 46].forEach((k) => { c.beginPath(); c.ellipse(k, 38, 17, 8, 0, 0, TAU); c.fill(); }); c.restore();
    eye(-38, 4, 0.92, -1, { iris, open, angry }); eye(38, 4, 0.92, 1, { iris, open, angry });
    brush([[-3, 32], [5, 45], [-3, 48]], 3.5, "#9a4f4a");
    if (mouth === "firm") brush([[-17, 73], [0, 70], [18, 73]], 4.5); else if (mouth === "smile") brush([[-22, 68], [0, 79], [24, 66]], 5); else { blob([[-22, 64], [0, 60], [24, 64], [16, 84], [0, 90], [-15, 84]], "#7a1f2e", 4); c.fillStyle = "#fff"; c.fillRect(-15, 65, 32, 6); }
    brush([[-7, 86], [6, 86]], 2.5, SHADE);
    if (glasses) { c.strokeStyle = INK; c.lineWidth = 4; [-39, 39].forEach((k) => { c.beginPath(); c.roundRect(k - 33, -26, 66, 54, 14); c.fillStyle = "rgba(190,225,255,.2)"; c.fill(); c.stroke(); }); brush([[-7, -4], [0, -8], [7, -4]], 5); }
    // front hair
    if (style === "spiky") { blob([[-96, 34, 1], [-104, -50], [-74, -120], [0, -146], [74, -120], [104, -50], [96, 34, 1], [80, -30], [66, -56], [56, 2, 1], [34, -52], [16, -18, 1], [2, -60], [-22, 6, 1], [-38, -54], [-62, -6, 1], [-72, -52], [-82, -20]], hair, 5); [[-60, -100, -48, -56], [-18, -122, -14, -70], [28, -120, 30, -72], [64, -98, 60, -62]].forEach((l) => brush([[l[0], l[1]], [(l[0] + l[2]) / 2 - 4, (l[1] + l[3]) / 2], [l[2], l[3]]], 7, sheen)); }
    else if (style === "bun") { blob([[-90, 20, 1], [-100, -50], [-70, -112], [0, -134], [70, -112], [100, -50], [90, 20, 1], [80, -36], [30, -76], [-30, -84], [-70, -44]], hair, 5); brush([[-50, -100], [-20, -112], [16, -108]], 7, sheen); }
    else { blob([[-86, 0, 1], [-98, -50], [-74, -110], [0, -136], [76, -110], [98, -50], [86, 0, 1], [74, -44], [20, -62], [-34, -46], [-70, -58]], hair, 5); brush([[-40, -104], [-6, -114], [36, -106]], 7, sheen); }
    if (band) { smooth([[-101, -58], [-50, -84], [0, -92], [50, -84], [101, -58], [101, -34], [50, -60], [0, -68], [-50, -60], [-101, -34]], true); fillInk(band, 4); poly([[-10, -94], [22, -94], [10, -66], [-22, -66]]); fillInk("#f5f0e4", 3); brush([[100, -46], [140, -30 + sw], [176, -44 - sw * 2]], 14, band); brush([[100, -42], [134, -8 + sw], [164, 2 - sw * 2]], 12, band); }
    c.restore();
  });
}
function katana(x, y, s, a, { glow = 0, words = 0 } = {}) {
  at(x, y, s, a, () => {
    if (glow) { c.save(); c.shadowColor = "#6fb7ff"; c.shadowBlur = 40 * glow; }
    smooth([[0, -9, 1], [150, -14], [330, -12], [430, 4, 1], [410, 12], [250, 6], [0, 9, 1]], true); fillInk(lin(0, -14, 0, 12, "#f8fbff", "#b9cdf2", "#5b7fc9"), 3.5); if (glow) c.restore();
    const p = []; for (let i = 0; i <= 26; i++) p.push([i * 15, -1 + Math.sin(i * 1.9) * 2.6]); brush(p, 3, "rgba(255,255,255,.95)");
    if (words) { c.globalAlpha = words; ["LAB", "PROJECT", "TEST"].forEach((w, i) => text(w, 66 + i * 118, -4, 13, { color: "#12306e", space: 4, weight: 800 })); c.globalAlpha = 1; }
    c.beginPath(); c.ellipse(-6, 0, 8, 26, 0, 0, TAU); fillInk("#c89a3a", 3.5); c.beginPath(); c.roundRect(-126, -10, 114, 20, 6); fillInk("#1b1a42", 3.5);
    for (let k = 0; k < 6; k++) shape([[-116 + k * 17, 0], [-108 + k * 17, -8], [-100 + k * 17, 0], [-108 + k * 17, 8]], "#d9e4ff", 1.5);
  });
}
/** Full figure in side view. pose: "stand" | "run" | "slash". Origin at the feet. */
function fighter(x, y, s, pose, t, { blade = 1 } = {}) {
  const q = Math.floor(t * 12) / 12, r = Math.sin(q * 13), f = Math.sin(q * 5) * 7;
  const robe = lin(-90, -300, 90, -100, "#0f9f83", "#1d4ed8", "#6d28d9");
  const leg = (a, b, d, dark) => { blob([[a[0] - 24, a[1]], [b[0] - 32, b[1]], [d[0] - 25, d[1] - 34], [d[0] + 21, d[1] - 34], [b[0] + 30, b[1]], [a[0] + 26, a[1]]], dark ? "#14122e" : "#262457", 4.5); brush([[a[0], a[1] + 20], [b[0], b[1]], [d[0] - 2, d[1] - 40]], 4, "rgba(130,150,240,.45)"); blob([[d[0] - 17, d[1] - 34], [d[0] + 15, d[1] - 34], [d[0] + 17, d[1] - 12], [d[0] + 46, d[1] - 4], [d[0] + 40, d[1] + 3], [d[0] - 18, d[1] + 3]], "#f2ead8", 4); };
  const arm = (a, b, d, col) => { blob([[a[0] - 20, a[1]], [a[0] + 6, a[1] - 20], [b[0] + 18, b[1] - 20], [b[0] + 20, b[1] + 24], [b[0] - 14, b[1] + 30], [a[0] - 8, a[1] + 26]], col, 4.5); blob([[b[0] - 6, b[1] - 9], [d[0] - 6, d[1] - 9], [d[0] + 10, d[1] - 4], [d[0] + 8, d[1] + 10], [b[0], b[1] + 12]], SKIN, 4); };
  at(x, y, s, 0, () => {
    const P = pose === "run" ? { lean: 0.42, hip: -132, l1: [[-4, 0], [50 * r + 10, 56], [66 * r, 128 - Math.max(0, r) * 34]], l2: [[4, 0], [-50 * r + 10, 56], [-66 * r, 128 - Math.max(0, -r) * 34]] } : pose === "slash" ? { lean: 0.5, hip: -112, l1: [[10, 0], [78, 30], [110, 112]], l2: [[-10, 0], [-66, 48], [-142, 112]] } : { lean: 0.03, hip: -146, l1: [[12, 0], [26, 72], [34, 146]], l2: [[-12, 0], [-24, 72], [-38, 146]] };
    c.translate(0, P.hip); leg(P.l2[0], P.l2[1], P.l2[2], 1); leg(P.l1[0], P.l1[1], P.l1[2], 0);
    c.rotate(P.lean);
    // coat tails
    blob([[-30, -70], [-62, -10], [-110 - (pose === "stand" ? 0 : 60), 46 + f], [-86 - (pose === "stand" ? 0 : 60), 70 - f], [-40, 48 + f], [-10, 62 - f], [34, 44], [36, -60]], robe, 4.5);
    blob([[-44, -148], [-52, -90], [-40, -4], [36, -4], [46, -90], [36, -150], [0, -164]], robe, 4.5);
    c.save(); smooth([[-44, -148], [-52, -90], [-40, -4], [36, -4], [46, -90], [36, -150], [0, -164]], true); c.clip(); c.strokeStyle = "rgba(255,255,255,.4)"; c.lineWidth = 2.5; for (let i = -3; i < 3; i++) for (let j = 0; j < 6; j++) { const a = i * 26 + (j % 2) * 13, b = -158 + j * 28; poly([[a + 6, b], [a + 21, b], [a + 15, b + 17], [a, b + 17]]); c.stroke(); } c.restore();
    c.beginPath(); c.rect(-45, -26, 84, 18); fillInk("#f2ead8", 4);
    // head
    at(8, -196, 1, pose === "stand" ? 0 : -P.lean * 0.6, () => {
      blob([[-12, 18], [-12, 42], [16, 42], [14, 20]], SKIN, 4);
      blob([[-26, -28], [-28, 8], [-4, 30], [20, 30], [31, 12], [39, 5], [32, -6], [32, -26]], SKIN, 4.5); brush([[13, -7], [22, -12], [30, -7]], 6); c.beginPath(); c.ellipse(22, -1, 3.5, 7, 0, 0, TAU); c.fillStyle = "#1d4ed8"; c.fill(); brush([[10, -18], [28, -14]], 5); brush([[20, 18], [30, 17]], 3);
      const h = pose === "stand" ? 0.35 : 1; blob([[30, -16, 1], [22, -28], [14, -12, 1], [4, -30], [-6, -4, 1], [-14, 20], [-40 - 22 * h, 26 + f, 1], [-36, 2], [-66 - 26 * h, -4 + f, 1], [-42, -24], [-62 - 20 * h, -44 - f, 1], [-28, -48], [-24 - 14 * h, -76, 1], [4, -58], [24, -72, 1], [34, -40]], "#1a1f4a", 4.5); brush([[-26, -40], [-6, -50], [14, -46]], 6, "#3f6bee");
      smooth([[-34, -26], [0, -32], [36, -28], [36, -18], [0, -21], [-34, -14]], true); fillInk("#e23b3b", 3.5); brush([[-34, -20], [-66, -26 + f], [-108 - 20 * h, -10 - f * 2]], 11, "#e23b3b");
    });
    if (pose === "slash") { arm([-20, -126], [44, -120], [96, -96], "#0c7d6a"); if (blade) katana(118, -88, 0.78, 0.05, { glow: 0.8 }); arm([22, -128], [70, -98], [108, -84], "#1d4ed8"); }
    else if (pose === "run") { if (blade) katana(-66, -46, 0.62, 2.85); arm([18, -128], [-4, -86], [-60, -52], "#1d4ed8"); }
    else { if (blade) katana(68, -52, 0.72, 0.62, { glow: 0.4 }); arm([22, -128], [40, -84], [62, -52], "#1d4ed8"); }
  });
}
function sheet(x, y, s, r, word, tint = 0) { // one résumé page
  at(x, y, s, r, () => { shape([[-34, -46], [26, -46], [34, -36], [34, 46], [-34, 46]], tint ? "#d8c7e6" : "#f7efdc", 2.5); shape([[26, -46], [26, -36], [34, -36]], "#c9b9a0", 2); c.fillStyle = "rgba(20,18,46,.45)"; for (let i = 0; i < 6; i++) c.fillRect(-24, -8 + i * 8, 30 + rnd(i + x) * 18, 3); if (word) text(word, 0, -26, word.length > 6 ? 12 : 16, { color: "#a81f35", weight: 800 }); });
}
const CLAIMS = ["EXPERT", "10/10", "GURU", "NINJA", "100%", "PRO", "MASTER", "TOP 1%"];
/** The demon made of unchecked résumés. */
function demon(x, y, s, t, { form = 1, split = 0, roar = 0 } = {}) {
  const q = Math.floor(t * 12) / 12;
  const half = (side) => {
    c.save();
    if (split) { poly(side < 0 ? [[-700, -700], [230, -700], [-230, 700], [-700, 700]] : [[230, -700], [700, -700], [700, 700], [-230, 700]]); c.clip(); }
    for (let i = 0; i < 64; i++) { const a = rnd(i) * TAU + q * (0.25 + rnd(i + 5) * 0.3), R = (180 + rnd(i + 2) * 170) * lerp(2.6, 1, form); sheet(Math.cos(a) * R * 1.15, Math.sin(a) * R * 0.95, 0.7 + rnd(i + 7) * 0.7, a * 2 + rnd(i) * 3, CLAIMS[i % 8], i % 3 === 0); }
    c.globalAlpha = ramp(form, 0.45, 0.95);
    [-1, 1].forEach((k) => { blob([[k * 74, -150], [k * 104, -226], [k * 178, -322, 1], [k * 172, -226], [k * 134, -122]], lin(0, -320, 0, -130, "#f0592a", "#7a1430", "#2a0f3a"), 6); for (let j = 0; j < 4; j++) brush([[k * (94 + j * 14), -168 - j * 32], [k * (126 + j * 13), -160 - j * 34]], 4, "rgba(20,10,30,.6)"); });
    blob([[-168, -90], [-196, 10], [-160, 110], [-96, 186], [0, 214], [96, 186], [160, 110], [196, 10], [168, -90], [90, -164], [0, -178], [-90, -164]], lin(0, -180, 0, 220, "#efe2cc", "#cbb0cf", "#7f5b9c"), 7);
    for (let i = 0; i < 16; i++) { const a = rnd(i + 90), b = rnd(i + 40); at((a - 0.5) * 290, -120 + b * 280, 1, (rnd(i) - 0.5) * 0.9, () => { c.globalAlpha *= 0.55; text(CLAIMS[i % 8], 0, 0, 17, { color: "#5a2a5e" }); }); }
    c.globalAlpha = ramp(form, 0.45, 0.95);
    [-1, 1].forEach((k) => {
      blob([[k * 24, -34], [k * 78, -96], [k * 164, -112], [k * 150, -66], [k * 88, -52]], "#2a0f3a", 5);
      blob([[k * 34, -18, 1], [k * 84, -50], [k * 140, -46, 1], [k * 118, -4], [k * 70, 8]], "#ffe27a", 5); c.save(); c.shadowColor = "#ff5a2a"; c.shadowBlur = 40; c.beginPath(); c.ellipse(k * 86, -24, 13, 20, 0, 0, TAU); c.fillStyle = "#e2231a"; c.fill(); c.restore(); c.beginPath(); c.ellipse(k * 86, -24, 4, 16, 0, 0, TAU); c.fillStyle = INK; c.fill();
      brush([[k * 30, 16], [k * 80, 34], [k * 140, 14]], 6, "#5a2a5e"); brush([[k * 120, 50], [k * 142, 86], [k * 116, 132]], 7, "#5a2a5e"); brush([[k * 12, 34], [k * 34, 46], [k * 26, 62]], 7);
    });
    const m = 14 + roar * 40 + Math.sin(q * 9) * 4;
    blob([[-112, 92], [-60, 82], [0, 90], [60, 82], [112, 92], [92, 110 + m], [0, 128 + m * 1.3], [-92, 110 + m]], "#3a0a1e", 6);
    [-84, -50, -18, 18, 50, 84].forEach((k, i) => { const l = i === 0 || i === 5 ? 50 : 22; shape([[k - 13, 86], [k + 13, 86], [k, 86 + l]], "#fff8e6", 4); shape([[k * 0.8 - 11, 114 + m], [k * 0.8 + 11, 114 + m], [k * 0.8, 96 + m - (i % 5 ? 0 : 14)]], "#fff8e6", 4); });
    c.restore();
  };
  at(x, y, s, 0, () => { if (split) { at(-split * 190, split * 90, 1, -split * 0.28, () => half(-1)); at(split * 200, -split * 40, 1, split * 0.3, () => half(1)); } else half(0); });
}
function crane(x, y, s, r, t) { // paper crane, the placement agent
  const f = Math.sin(t * 7);
  at(x, y, s, r, () => {
    shape([[10, 0], [-70, -120 - 60 * f], [-130, -100 - 90 * f], [-40, 16]], "#dfe8ff", 4); shape([[0, 0], [-70, -120 - 60 * f], [-30, 14]], "#b8c9f7", 3);
    shape([[-60, 10], [-170, -46], [-40, 34]], "#fff", 4); shape([[60, 4], [148, -74], [40, 34]], "#fff", 4); shape([[148, -74], [186, -58], [140, -58]], "#e23b3b", 4);
    shape([[-60, 10], [60, 4], [10, 52]], "#eef3ff", 4); shape([[24, 6], [10, -140 - 70 * f], [70, -160 - 96 * f], [66, 14]], "#fff", 4); shape([[24, 6], [70, -160 - 96 * f], [50, 12]], "#c9d8ff", 3);
    c.beginPath(); c.arc(146, -64, 3.5, 0, TAU); c.fillStyle = INK; c.fill();
  });
}
function scroll(x, y, w, h, open, body) {
  at(x, y, 1, 0, () => { const hh = h * open; c.beginPath(); c.rect(-w / 2, 0, w, hh); fillInk(lin(-w / 2, 0, w / 2, 0, "#efe0bd", "#fbf3de", "#efe0bd"), 4); c.save(); c.beginPath(); c.rect(-w / 2, 0, w, hh); c.clip(); body(); c.restore(); [0, hh].forEach((yy) => { c.beginPath(); c.roundRect(-w / 2 - 18, yy - 11, w + 36, 22, 9); fillInk(lin(0, yy - 11, 0, yy + 11, "#8a4a2a", "#4a2018"), 4); [-1, 1].forEach((k) => { c.beginPath(); c.arc(k * (w / 2 + 22), yy, 9, 0, TAU); fillInk("#c89a3a", 3); }); }); });
}
function seal(x, y, s, r, a, b) { at(x, y, s, r, () => { c.globalAlpha *= 0.94; c.beginPath(); c.roundRect(-128, -62, 256, 124, 12); c.fillStyle = "rgba(255,248,232,.94)"; c.fill(); c.strokeStyle = "#d1212b"; c.lineWidth = 11; c.stroke(); c.lineWidth = 3; c.beginPath(); c.roundRect(-116, -50, 232, 100, 6); c.stroke(); text(a, 0, b ? -13 : 2, a.length > 8 ? 30 : 36, { color: "#d1212b", weight: 800, space: 2 }); if (b) text(b, 0, 23, 21, { color: "#d1212b", weight: 700 }); }); }
function speed(cx, cy, n, r0, t, col = "#fff", w = 7) { const q = Math.floor(t * 12); c.fillStyle = col; for (let i = 0; i < n; i++) { const a = rnd(i + q * 17) * TAU, d = w * (0.4 + rnd(i + 3 + q)) * 0.0022, r = r0 * (0.8 + rnd(i + q * 5) * 0.6); poly([[cx + Math.cos(a) * r, cy + Math.sin(a) * r], [cx + Math.cos(a - d) * 1500, cy + Math.sin(a - d) * 1500], [cx + Math.cos(a + d) * 1500, cy + Math.sin(a + d) * 1500]]); c.fill(); } }
function embers(t, n, col, up = 1) { for (let i = 0; i < n; i++) { const l = (t * (0.07 + rnd(i) * 0.12) + rnd(i + 1)) % 1; c.globalAlpha = Math.sin(l * Math.PI) * 0.9; at(rnd(i + 2) * W + Math.sin(t + i) * 40, up ? H - l * H * 1.1 : l * H * 1.1, 1, t + i, () => { c.fillStyle = Array.isArray(col) ? col[i % col.length] : col; c.beginPath(); c.ellipse(0, 0, 3 + rnd(i + 5) * 5, 2 + rnd(i + 6) * 2, 0, 0, TAU); c.fill(); }); } c.globalAlpha = 1; }
