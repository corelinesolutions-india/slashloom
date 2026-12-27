import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("/workspace/site10-research/enc/node_modules/playwright");
const ROOT = "/workspace/tier1-portfolio/slashloom";
const browser = await chromium.launch({ executablePath: "/opt/google/chrome/chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://localhost:8141/", { waitUntil: "networkidle" });
const b64 = await page.evaluate(async () => {
  await Promise.all([document.fonts.load('800 60px "Epilogue"'), document.fonts.load('500 24px "Be Vietnam Pro"'), document.fonts.load('600 48px "Roboto Mono"')]);
  const c = document.createElement("canvas"); c.width = 1200; c.height = 630;
  const g = c.getContext("2d");
  g.fillStyle = "#E6F3F3"; g.fillRect(0, 0, 1200, 630);
  g.strokeStyle = "rgba(11,79,84,0.07)"; g.lineWidth = 1;
  for (let x = 0; x <= 1200; x += 24) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, 630); g.stroke(); }
  g.fillStyle = "#FFFFFF"; g.fillRect(48, 48, 1104, 534);
  g.fillStyle = "#0B4F54"; g.fillRect(48, 48, 1104, 10);
  g.strokeStyle = "#BFD6D6"; g.lineWidth = 2; g.strokeRect(48, 48, 1104, 534);
  g.fillStyle = "#0B4F54"; g.font = '800 44px "Epilogue", sans-serif'; g.fillText("Slashloom", 88, 124);
  g.fillStyle = "#456064"; g.font = '500 26px "Be Vietnam Pro", sans-serif'; g.fillText("Online Regex Tester · Explainer · Replace · Code", 330, 120);
  g.fillStyle = "#F7FCFC"; g.fillRect(88, 156, 1024, 170);
  g.strokeStyle = "#BFD6D6"; g.strokeRect(88, 156, 1024, 170);
  g.fillStyle = "#D94E28"; g.font = '600 84px "Roboto Mono", monospace'; g.fillText("/", 104, 266);
  const pat = "(?<year>" + String.fromCharCode(92) + "d{4})-(?<month>" + String.fromCharCode(92) + "d{2})-(?<day>" + String.fromCharCode(92) + "d{2})";
  g.fillStyle = "#102326"; g.font = '500 32px "Roboto Mono", monospace';
  g.fillText(pat, 160, 256);
  const w = g.measureText(pat).width;
  g.fillStyle = "#D94E28"; g.font = '600 84px "Roboto Mono", monospace'; g.fillText("/", 172 + w, 266);
  g.fillStyle = "#0B4F54"; g.font = '600 40px "Roboto Mono", monospace'; g.fillText("g", 214 + w, 250);
  // highlighted sample line
  g.font = '500 30px "Roboto Mono", monospace';
  let x = 88; const y = 372;
  const parts = [["Launch review on ", null], ["2026", "y"], ["-", "m0"], ["12", "mo"], ["-", "m0"], ["28", "d"], [", retro on ", null], ["2027", "y"], ["-", "m0"], ["01", "mo"], ["-", "m0"], ["03", "d"]];
  for (const [t, k] of parts) {
    const tw = g.measureText(t).width;
    if (k === "y") { g.fillStyle = "#FEF3C7"; g.fillRect(x, y, tw, 46); }
    if (k === "mo") { g.fillStyle = "#FCE7F3"; g.fillRect(x, y, tw, 46); }
    if (k === "d") { g.fillStyle = "#E0F2FE"; g.fillRect(x, y, tw, 46); }
    if (k === "m0") { g.fillStyle = "#CCFBF1"; g.fillRect(x, y, tw, 46); }
    x += tw;
  }
  // mint underline for matches
  g.fillStyle = "#102326";
  x = 88;
  for (const [t] of parts) { g.fillText(t, x, y + 34); x += g.measureText(t).width; }
  const tiles = [["Live highlights", "#CCFBF1"], ["Capture groups", "#FEF3C7"], ["Plain-English tokens", "#FCE7F3"], ["JS · Python · Go · PHP", "#E0F2FE"]];
  tiles.forEach((t, k) => {
    const tx = 88 + k * 260;
    g.fillStyle = t[1]; g.fillRect(tx, 452, 244, 64);
    g.fillStyle = "#102326"; g.font = '600 22px "Be Vietnam Pro", sans-serif'; g.fillText(t[0], tx + 16, 492);
  });
  g.fillStyle = "#0B4F54"; g.font = '600 22px "Be Vietnam Pro", sans-serif'; g.textAlign = "right";
  g.fillText("slashloom.vercel.app", 1112, 556);
  return c.toDataURL("image/jpeg", 0.9).split(",")[1];
});
writeFileSync(ROOT + "/og.jpg", Buffer.from(b64, "base64"));
for (const size of [192, 512]) {
  const icon = await page.evaluate((size) => {
    const c = document.createElement("canvas"); c.width = size; c.height = size;
    const g = c.getContext("2d"); const k = size / 32; g.scale(k, k);
    g.fillStyle = "#0B4F54"; g.beginPath(); g.roundRect(1, 1, 30, 30, 7); g.fill();
    g.strokeStyle = "#7FB8B6"; g.lineWidth = 1.5; g.lineCap = "round";
    g.beginPath(); g.moveTo(7, 7); g.lineTo(7, 25); g.moveTo(25, 7); g.lineTo(25, 25); g.stroke();
    g.strokeStyle = "#F0764F"; g.lineWidth = 3; g.beginPath(); g.moveTo(11, 24); g.lineTo(21, 8); g.stroke();
    g.strokeStyle = "#CCFBF1"; g.lineWidth = 2; g.beginPath(); g.moveTo(8, 13); g.lineTo(13, 13); g.moveTo(19, 19); g.lineTo(24, 19); g.stroke();
    return c.toDataURL("image/png").split(",")[1];
  }, size);
  writeFileSync(ROOT + "/icon-" + size + ".png", Buffer.from(icon, "base64"));
}
await browser.close();
console.log("assets ok");
