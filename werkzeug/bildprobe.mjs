// AI GESTURE LAB · werkzeug/bildprobe.mjs — das Lab ohne echte Kamera prüfen und fotografieren.
//
// Startet Google Chrome headless, gibt ihm ein Standbild als Kamera (Chrome spielt es als Webcam ab) und macht Fotos.
// Die Hände im Standbild werden von der echten Hand-Erkennung gefunden, die Effekte sind die echten des Labs.
//
//   node werkzeug/bildprobe.mjs --url http://localhost:8791/index.html?studio=1 --kamera bild.jpg --aus foto.png
//     [--breite 1600 --hoehe 900] [--dpr 1] [--warte 9000] [--durchsichtig] [--js "<Ausdruck, der vor dem Foto läuft>"] [--spiegeln]
//
// Braucht: Google Chrome, ffmpeg (macht aus dem Bild die Kamera-Datei), Node 22+. Ein lokaler Webserver muss laufen.

import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const arg = (name, std = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? std : process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : true;
};
const BIN = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const url = arg("url", "http://localhost:8791/index.html?studio=1");
const aus = arg("aus", "bildprobe.png");
const breite = Number(arg("breite", 1600)), hoehe = Number(arg("hoehe", 900));
const warte = Number(arg("warte", 9000));
const kamera = arg("kamera");
const js = arg("js");
const schlaf = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.error("Zeit abgelaufen"); process.exit(1); }, 150000).unref();

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lab-probe-"));
const flaggen = ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${tmp}`, "--no-first-run", "--no-default-browser-check",
  "--hide-scrollbars", "--mute-audio", "--use-angle=metal", "--enable-gpu", `--window-size=${breite},${hoehe}`,
  "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];
if (kamera) {
  // Chrome spielt eine Y4M-Datei als Webcam ab (in Schleife). Das Lab spiegelt die Kamera, deshalb wird das Bild vorab gespiegelt (--spiegeln lässt es, wie es ist).
  const mjpeg = path.join(tmp, "kamera.y4m");
  const filter = `${arg("spiegeln") ? "" : "hflip,"}scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720`;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-loop", "1", "-i", kamera, "-t", "1", "-r", "10", "-vf", filter, "-pix_fmt", "yuv420p", "-f", "yuv4mpegpipe", mjpeg]);
  flaggen.push(`--use-file-for-fake-video-capture=${mjpeg}`);
}
const chrome = spawn(BIN, [...flaggen, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const port = await new Promise((ok, nein) => {
  let puffer = "";
  chrome.stderr.on("data", (d) => { puffer += d; const m = puffer.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//); if (m) ok(Number(m[1])); });
  setTimeout(() => nein(new Error("Chrome startet nicht")), 20000);
});
const ziel = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
const ws = new WebSocket(ziel.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const offen = new Map(); const meldungen = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && offen.has(d.id)) { const { r, j } = offen.get(d.id); offen.delete(d.id); d.error ? j(new Error(d.error.message)) : r(d.result); return; }
  if (d.method === "Runtime.exceptionThrown") meldungen.push("AUSNAHME " + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 400));
  if (d.method === "Runtime.consoleAPICalled" && (d.params.type === "error" || d.params.type === "warning")) meldungen.push(d.params.type.toUpperCase() + " " + d.params.args.map((a) => a.value || a.description || "").join(" ").slice(0, 400));
  if (d.method === "Network.loadingFailed" && !d.params.canceled) meldungen.push("NETZ " + d.params.errorText + " " + (d.params.requestId || ""));
  if (d.method === "Network.responseReceived" && d.params.response.status >= 400) meldungen.push(`HTTP ${d.params.response.status} ${d.params.response.url}`);
};
const ruf = (method, params = {}) => new Promise((r, j) => { const i = ++id; offen.set(i, { r, j }); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (ausdruck) => {
  const r = await ruf("Runtime.evaluate", { expression: ausdruck, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
try {
  await ruf("Page.enable"); await ruf("Runtime.enable"); await ruf("Network.enable");
  await ruf("Emulation.setDeviceMetricsOverride", { width: breite, height: hoehe, deviceScaleFactor: Number(arg("dpr", 1)), mobile: false });
  if (arg("durchsichtig")) await ruf("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  await ruf("Page.navigate", { url });
  await schlaf(warte);
  if (js) { const r = await ev(js); if (r !== undefined) console.log("JS →", JSON.stringify(r)); await schlaf(Number(arg("danach", 1500))); }
  const foto = await ruf("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(aus, Buffer.from(foto.data, "base64"));
  console.log("Foto:", aus);
  console.log(meldungen.length ? "Konsole:\n  " + [...new Set(meldungen)].join("\n  ") : "Konsole: keine Fehler, keine Warnungen");
} finally {
  try { ws.close(); } catch {}
  chrome.kill("SIGKILL");
  await schlaf(300);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
