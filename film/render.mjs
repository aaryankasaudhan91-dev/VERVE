// node render.mjs still 1.2,8.4 <outdir>   |   node render.mjs film <out.mp4> [audio.wav]
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { spawn } from "node:child_process";
const here = import.meta.dirname, [mode, arg, extra] = process.argv.slice(2);
const chrome = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(fs.existsSync);
const plan = JSON.parse(fs.readFileSync(path.join(here, "plan.json"))), frames = Math.round((plan.at(-1).at + plan.at(-1).d) * 24);
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml" };
function job(query, onImage) {
  return new Promise((ok, no) => {
    let proc; const dir = fs.mkdtempSync(path.join(os.tmpdir(), "verve-film-"));
    const end = (e) => { srv.close(); srv.closeAllConnections(); proc.kill(); proc.once("exit", () => setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }, 400)); e ? no(e) : ok(); };
    const srv = http.createServer((q, r) => {
      const u = new URL(q.url, "http://x");
      if (q.method === "POST") { const b = []; q.on("data", (x) => b.push(x)); q.on("end", async () => { const buf = Buffer.concat(b); if (u.pathname === "/error") { r.end(); return end(new Error(buf.toString())); } if (u.pathname === "/done") { r.end(); return end(); } await onImage(buf, u); r.end(); }); return; }
      const f = u.pathname === "/verve-logo.svg" ? path.join(here, "../frontend/public/verve-logo.svg") : path.join(here, u.pathname === "/" ? "index.html" : path.basename(u.pathname));
      if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader("content-type", types[path.extname(f)] || "text/plain"); r.end(fs.readFileSync(f));
    }).listen(0, "127.0.0.1", () => { proc = spawn(chrome, ["--headless=new", "--no-first-run", "--disable-background-timer-throttling", `--user-data-dir=${dir}`, `http://127.0.0.1:${srv.address().port}/?${query}`], { stdio: "ignore" }); });
  });
}
if (mode === "still") await job(`stills=${arg}`, (b, u) => fs.writeFileSync(path.join(extra, `s_${u.searchParams.get("t").padStart(6, "0")}.jpg`), b));
else {
  const N = 4, tmp = fs.mkdtempSync(path.join(os.tmpdir(), "verve-parts-")), t0 = Date.now();
  await Promise.all([...Array(N)].map(async (_, i) => {
    const a = Math.floor((frames * i) / N), b = Math.floor((frames * (i + 1)) / N);
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", "24", "-i", "-", "-vf", "scale=in_range=pc:out_range=tv", "-c:v", "libx264", "-preset", "slow", "-tune", "animation", "-crf", "27", "-maxrate", "3500k", "-bufsize", "7000k", "-pix_fmt", "yuv420p", path.join(tmp, `${i}.mp4`)], { stdio: ["pipe", "inherit", "inherit"] });
    const closed = new Promise((r, no) => ff.on("close", (x) => (x ? no(new Error("ffmpeg " + x)) : r())));
    await job(`a=${a}&b=${b}`, (buf) => new Promise((r) => (ff.stdin.write(buf) ? r() : ff.stdin.once("drain", r)))); ff.stdin.end(); await closed;
  }));
  fs.writeFileSync(path.join(tmp, "list.txt"), [...Array(N)].map((_, i) => `file '${i}.mp4'`).join("\n"));
  const args = ["-y", "-loglevel", "error", "-f", "concat", "-i", path.join(tmp, "list.txt"), ...(extra ? ["-i", extra, "-c:a", "aac", "-b:a", "160k", "-shortest"] : []), "-c:v", "copy", "-movflags", "+faststart", arg];
  await new Promise((r, no) => spawn("ffmpeg", args, { stdio: "inherit" }).on("close", (x) => (x ? no(new Error("mux " + x)) : r())));
  fs.rmSync(tmp, { recursive: true, force: true }); console.log(`${frames} frames in ${Math.round((Date.now() - t0) / 1000)} s`);
}
