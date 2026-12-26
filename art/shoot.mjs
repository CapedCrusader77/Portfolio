// Renders the toy art to public/art. With the dev server running: node art/shoot.mjs [samples] [name ...]
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const [samples = "96", ...only] = process.argv.slice(2);
const out = process.env.OUT || "public/art";
const url = process.env.URL || "http://localhost:5173/art/index.html";
const browser = process.env.BROWSER_EXE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const prof = mkdtempSync(join(tmpdir(), "kit-art-"));
const port = 9300 + Math.floor(Math.random() * 500);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const app = spawn(browser, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--no-first-run", "--ignore-gpu-blocklist", "about:blank"], { stdio: "ignore" });
const quit = async (code) => { app.kill(); await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch {} process.exit(code); };
let t;
for (let i = 0; i < 60 && !t; i++) { await sleep(200); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)(m); wait.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") console.log("page error:", m.params.exceptionDetails.exception?.description?.slice(0, 500)); };
const send = (method, params = {}) => new Promise((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description?.slice(0, 700)); return r.result?.result?.value; };
try {
  await send("Runtime.enable"); await send("Page.enable"); await send("Page.navigate", { url });
  let names;
  for (let i = 0; i < 120 && !names; i++) { await sleep(250); names = await ev("window.shotNames").catch(() => null); }
  if (!names) throw new Error("art page never loaded");
  mkdirSync(out, { recursive: true });
  for (const n of names.filter((x) => !only.length || only.some((o) => x === o || (o.endsWith("*") && x.startsWith(o.slice(0, -1)))))) {
    const t0 = Date.now();
    const png = await ev(`window.shoot(${JSON.stringify(n)}, ${+samples})`);
    writeFileSync(join(out, `${n}.png`), Buffer.from(png.split(",")[1], "base64"));
    console.log(n, `${Date.now() - t0} ms`);
  }
  await quit(0);
} catch (e) { console.log("failed:", e.message); await quit(1); }
