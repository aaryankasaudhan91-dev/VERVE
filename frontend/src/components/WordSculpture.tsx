import React, { useEffect, useRef } from "react";

type Vec = [number, number, number];
/** One letter: where it sits (p) and which way its baseline (u) and height (v) point. */
interface Glyph { p: Vec; u: Vec; v: Vec; ch: string; color: string; layer: number }
interface Shape { glyphs: Glyph[]; cover?: { pts: Vec[]; layer: number } }

const TEXT = "PYTHON SQL REACT DOCKER JAVA FASTAPI LINUX GIT TESTING FIGMA CLOUD APTITUDE NODE ANALYTICS ";
const ADVANCE = 0.072;
const LINE = 0.112;
const EM = 0.098;
const HOLD = 4200;
const MORPH = 1500;

// Left to right, the same sweep as the ribbon in the VERVE logo.
const SWEEP = ["#059669", "#0d9488", "#0891b2", "#0b76d1", "#2563eb", "#4338ca", "#6d28d9", "#a21caf"];
const sweep = (x: number) => SWEEP[Math.max(0, Math.min(SWEEP.length - 1, Math.floor(((x + 1.1) / 2.2) * SWEEP.length)))];

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a: Vec): Vec => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const mix = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Covers a surface with rows of words. `paint` may return null to leave a gap. */
function cover(w: number, h: number, at: (x: number, y: number) => Vec, layer = 0, paint: (x: number, y: number, p: Vec) => string | null = (_x, _y, p) => sweep(p[0])): Glyph[] {
  const out: Glyph[] = [];
  const rows = Math.max(1, Math.round(h / LINE));
  const cols = Math.max(1, Math.round(w / ADVANCE));
  for (let r = 0; r < rows; r++) {
    const y = h - ((r + 0.5) * h) / rows;
    for (let c = 0; c < cols; c++) {
      const x = ((c + 0.5) * w) / cols;
      const ch = TEXT[(r * 23 + c) % TEXT.length];
      if (ch === " ") continue;
      const p = at(x, y);
      const color = paint(x, y, p);
      if (color) out.push({ p, u: unit(sub(at(x + 0.01, y), p)), v: unit(sub(at(x, y + 0.01), p)), ch, color, layer });
    }
  }
  return out;
}

function graduationCap(): Shape {
  const q = Math.PI / 4;
  const board = (x: number, z: number): Vec => [(x * Math.cos(q) + z * Math.sin(q)) * 0.98, 0.42, (z * Math.cos(q) - x * Math.sin(q)) * 0.98];
  const r = 0.64;
  const s = 0.86;
  return {
    glyphs: [
      ...cover(Math.PI * 2 * r, 0.62, (x, y) => [r * Math.sin(x / r), -0.38 + y, r * Math.cos(x / r)]),
      ...cover(s * 2, s * 2, (x, y) => board(x - s, s - y), 1),
      ...cover(0.62, 0.1, (x, y) => [x * 1.35, 0.46 + y * 0.4, x * 0.55 + y], 2, () => "#a21caf"),
      ...cover(0.34, 0.7, (x, y) => [0.76 + x * 0.6, -0.26 + y, 0.4 + x * 0.3], 2, () => "#a21caf")
    ],
    cover: { pts: [board(-s, -s), board(s, -s), board(s, s), board(-s, s)], layer: 1 }
  };
}

function laptop(): Shape {
  const lean = 0.24;
  const screen = (x: number, y: number): Vec => [x, -0.5 + y * Math.cos(lean), -0.35 - y * Math.sin(lean)];
  const code = [1.1, 0.7, 1.35, 0.9, 0.55, 1.2, 0.8, 1.0, 0.6, 1.25];
  return {
    glyphs: [
      ...cover(2.1, 1.4, (x, y) => screen(x - 1.05, y), 0, (x, y, p) => {
        if (x < 0.08 || x > 2.02 || y < 0.12 || y > 1.28) return sweep(p[0]);
        const row = Math.floor((1.28 - y) / LINE);
        const indent = 0.22 + (row % 3) * 0.16;
        return row % 5 !== 4 && x > indent && x < indent + code[row % code.length] ? ["#059669", "#2563eb", "#6d28d9"][row % 3] : null;
      }),
      ...cover(2.1, 1.4, (x, y) => screen(1.05 - x, y)),
      ...cover(2.1, 1.0, (x, y) => [x - 1.05, -0.54, 0.75 - y], 0, (x, y, p) => (y < 0.4 && x > 0.7 && x < 1.4 ? null : sweep(p[0])))
    ]
  };
}

function briefcase(): Shape {
  const [w, h, d] = [2.1, 1.3, 0.56];
  const [x0, y0] = [-w / 2, -0.78];
  const face = (x: number, y: number, p: Vec) => (Math.abs(y - 0.78) < 0.06 && Math.abs(x - w / 2) > 0.16 ? null : Math.abs(x - w / 2) < 0.16 && Math.abs(y - 0.78) < 0.17 ? "#17153b" : sweep(p[0]));
  const arch = (r: number) => (x: number, y: number): Vec => {
    const a = Math.PI - (x / (Math.PI * 0.4)) * Math.PI;
    return [Math.cos(a) * (r + y), y0 + h + Math.sin(a) * (r + y) * 0.85, 0];
  };
  return {
    glyphs: [
      ...cover(w, h, (x, y) => [x0 + x, y0 + y, d / 2], 0, face),
      ...cover(w, h, (x, y) => [-x0 - x, y0 + y, -d / 2], 0, face),
      ...cover(d, h, (x, y) => [-x0, y0 + y, d / 2 - x]),
      ...cover(d, h, (x, y) => [x0, y0 + y, x - d / 2]),
      ...cover(w, d, (x, y) => [x0 + x, y0 + h, d / 2 - y]),
      ...cover(Math.PI * 0.4, 0.2, arch(0.32), 0, () => "#17153b")
    ]
  };
}

const clamp = (t: number) => Math.max(0, Math.min(1, t));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const noise = (i: number) => Math.abs(Math.sin(i * 127.1) * 43758.5) % 1;

/** Skill words that assemble into a graduation cap, a laptop and a briefcase in turn. */
export const WordSculpture: React.FC<{ className?: string; play?: boolean }> = ({ className = "", play = true }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const playing = useRef(play);
  playing.current = play;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const shapes = [graduationCap(), laptop(), briefcase()];
    const count = Math.max(...shapes.map((s) => s.glyphs.length));
    const loose: Vec[] = Array.from({ length: count }, (_, i) => {
      const a = noise(i) * Math.PI * 2;
      const r = 1.2 + noise(i + 7) * 0.9;
      return [Math.cos(a) * r, (noise(i + 13) - 0.5) * 2.6, Math.sin(a) * r];
    });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let index = 0;
    let from: Shape | null = null;
    let clock = still ? MORPH : 0;
    let swing = 0;
    let turned = 0;
    let last = 0;
    let frame = 0;
    let dragX: number | null = null;

    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(w / 3, h / 2.5) * dpr;
      const angle = -0.38 + Math.sin(swing * 0.00055) * 0.42 + turned;
      const [cos, sin, ct, st] = [Math.cos(angle), Math.sin(angle), Math.cos(0.4), Math.sin(0.4)];
      const rotate = ([x, y, z]: Vec): Vec => {
        const rx = x * cos + z * sin;
        const rz = z * cos - x * sin;
        return [rx, y * ct - rz * st, rz * ct + y * st];
      };
      const project = (p: Vec) => {
        const k = 5 / (5 - p[2]);
        return [canvas.width / 2 + p[0] * k * scale, canvas.height * 0.52 - p[1] * k * scale, k];
      };
      const target = shapes[index];
      const items: Array<{ g: Glyph; p: Vec; u: Vec; v: Vec; alpha: number }> = [];
      for (let i = 0; i < count; i++) {
        const b = target.glyphs[i];
        const a = from?.glyphs[i];
        const t = ease(clamp((clock / MORPH) * 1.5 - noise(i) * 0.5));
        const g = t > 0.5 || !a ? b || a : a;
        if (!g) continue;
        const start = a?.p || loose[i];
        const end = b?.p || loose[i];
        const p = mix(start, end, t);
        const puff = from ? Math.sin(Math.PI * t) * 0.35 : 0;
        const lift: Vec = [p[0] * (1 + puff), p[1] * (1 + puff), p[2] * (1 + puff) + puff * 0.4];
        const alpha = Math.min(a ? 1 : t, 1) * (b ? 1 : 1 - t);
        if (alpha > 0.02) items.push({ g, p: rotate(lift), u: rotate(mix((a || g).u, (b || g).u, t)), v: rotate(mix((a || g).v, (b || g).v, t)), alpha });
      }
      items.sort((m, n) => m.g.layer - n.g.layer || m.p[2] - n.p[2]);
      ctx.font = `750 100px Archivo, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      let covered = !target.cover;
      for (const { g, p, u, v, alpha } of items) {
        if (!covered && target.cover && g.layer >= target.cover.layer) {
          covered = true;
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = clamp((clock - MORPH * 0.8) / (MORPH * 0.2)) * 0.94;
          ctx.fillStyle = getComputedStyle(canvas).getPropertyValue("--verve-surface");
          ctx.beginPath();
          target.cover.pts.forEach((pt, i) => {
            const [x, y] = project(rotate(pt));
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          });
          ctx.fill();
        }
        const [x, y, k] = project(p);
        const facing = u[0] * v[1] - u[1] * v[0];
        const s = (scale * k * EM) / 100;
        ctx.globalAlpha = alpha * (facing > 0 ? 1 : 0.12);
        ctx.fillStyle = g.color;
        ctx.setTransform(u[0] * s, -u[1] * s, -v[0] * s, v[1] * s, x, y);
        ctx.fillText(g.ch, 0, 0);
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = now - last;
      if (dt < 30) return;
      last = now;
      if (!playing.current) return;
      const step = Math.min(dt, 500);
      clock += step;
      if (dragX === null) {
        swing += step;
        turned *= 0.985;
      }
      if (clock > MORPH + HOLD && dragX === null) {
        from = shapes[index];
        index = (index + 1) % shapes.length;
        clock = 0;
      }
      draw();
    };

    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting && !still) frame = requestAnimationFrame(tick);
    });
    seen.observe(canvas);
    const sized = new ResizeObserver(() => { if (playing.current) draw(); });
    sized.observe(canvas);

    const down = (e: PointerEvent) => {
      dragX = e.clientX;
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (dragX === null) return;
      turned += (e.clientX - dragX) * 0.008;
      dragX = e.clientX;
      if (still) draw();
    };
    const up = () => { dragX = null; };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      sized.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, []);

  return <canvas ref={ref} role="img" aria-label="Skill names forming a graduation cap, a laptop and a briefcase" className={`cursor-grab active:cursor-grabbing touch-pan-y ${className}`} />;
};
