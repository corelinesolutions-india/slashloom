import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("/workspace/site10-research/enc/node_modules/playwright");
const base = process.argv[2] || "http://localhost:8141";
const out = process.argv[3] || "/workspace/tier1-portfolio/slashloom/test-output";
import { mkdirSync } from "node:fs";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: "/opt/google/chrome/chrome" });
const errs = [];
for (const [name, w, h] of [["home-1440", 1440, 900], ["home-375", 375, 812], ["home-320", 320, 640]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on("console", (m) => { if (m.type() === "error") errs.push(name + " console: " + m.text()); });
  page.on("pageerror", (e) => errs.push(name + " pageerror: " + e.message));
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out + "/" + name + ".png" });
  const m = await page.evaluate(() => {
    const c = document.querySelector(".btn-primary").getBoundingClientRect();
    return { ctaBottom: c.bottom, sw: document.documentElement.scrollWidth, iw: innerWidth, ls: localStorage.length };
  });
  console.log(name, JSON.stringify(m));
  await page.close();
}
console.log(errs.join("\n") || "no errors");
await browser.close();
