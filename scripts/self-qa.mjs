import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("/workspace/site10-research/enc/node_modules/playwright");
const ORIGIN = process.argv[2] || "https://slashloom.vercel.app";
const QA_DIR = "/workspace/tier1-portfolio/visual-qa/self/slashloom-v1";
const KEY = "ec20be48158d9a7dfadafc3e1a651430";
mkdirSync(QA_DIR, { recursive: true });
const ROUTES = ["/", "/regex-replace", "/regex-explainer", "/regex-cheat-sheet", "/email-regex", "/url-regex", "/phone-regex", "/date-regex", "/password-regex", "/regex-to-code", "/about", "/privacy"];
const out = { http: [], httpFailures: [] };
const targets = [...ROUTES.map((r) => [r, 200]), ["/_vercel/insights/script.js", 200], ["/googled280c06165bba41b.html", 200], ["/og.jpg", 200], ["/favicon.svg", 200], ["/manifest.webmanifest", 200], ["/robots.txt", 200], ["/sitemap.xml", 200], ["/" + KEY + ".txt", 200], ["/sw.js", 200], ["/DESIGN.md", 404], ["/definitely-missing-page-404-check", 404]];
for (const [p, exp] of targets) {
  const res = await fetch(ORIGIN + p);
  out.http.push(res.status + " " + p);
  if (res.status !== exp) out.httpFailures.push(p + " expected " + exp + " got " + res.status);
  if (p === "/sw.js") out.swCache = (await res.text()).includes("slashloom-v1-20261228");
  if (p.includes("definitely-missing")) out.missingStyled = (await res.text()).includes("Page Not Found");
  if (p === "/" + KEY + ".txt") out.keyBody = (await res.text()).trim();
}
const sm = await (await fetch(ORIGIN + "/sitemap.xml")).text();
out.sitemap = [];
for (const u of [...sm.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1])) out.sitemap.push((await fetch(u)).status + " " + u);
out.cspHeader = (await fetch(ORIGIN + "/")).headers.get("content-security-policy");

const browser = await chromium.launch({ executablePath: "/opt/google/chrome/chrome" });
const rows = [];
const VPS = [["1440", 1440, 900], ["375", 375, 812], ["320", 320, 640]];
for (const route of ROUTES) {
  for (const [vp, w, h] of VPS) {
    for (const menu of vp === "1440" ? ["closed"] : ["closed", "open"]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      const issues = [];
      page.on("console", (m) => { if (m.type() === "error") issues.push("console: " + m.text()); });
      page.on("pageerror", (e) => issues.push("pageerror: " + e.message));
      page.on("requestfailed", (r) => issues.push("failed: " + r.url()));
      page.on("response", (r) => { if (r.status() >= 400) issues.push("http" + r.status() + ": " + r.url()); });
      page.on("request", (r) => { if (!r.url().startsWith(ORIGIN) && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) issues.push("external: " + r.url()); });
      await page.addInitScript(() => {
        window.__csp = [];
        document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(e.violatedDirective + " " + e.blockedURI));
      });
      await page.goto(ORIGIN + route, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      if (menu === "open") { await page.click("#menu-toggle"); await page.waitForTimeout(150); }
      const m = await page.evaluate(() => {
        const cta = document.querySelector(".btn-primary").getBoundingClientRect();
        let minFont = 99, minTouch = 999, maxRight = 0, smallFont = [], smallTouch = [];
        const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && !e.closest(".sr-only") && !e.classList.contains("sr-only"); };
        document.querySelectorAll("body *").forEach((e) => {
          if (!vis(e)) return;
          const hasText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          if (hasText) { const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < minFont) minFont = fs; if (fs < 12) smallFont.push(e.tagName + "." + e.className + " " + fs); }
        });
        document.querySelectorAll("svg text").forEach((e) => { const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < minFont) minFont = fs; });
        document.querySelectorAll("button, a, summary, input, textarea").forEach((e) => {
          if (!vis(e)) return;
          const r = e.getBoundingClientRect();
          if (e.classList.contains("skip-link")) return;
          if (r.height < minTouch) minTouch = r.height;
          if (r.height < 43.5) smallTouch.push(e.tagName + "." + e.className + " " + r.height.toFixed(1));
          if (e.tagName === "BUTTON" || e.classList.contains("btn")) maxRight = Math.max(maxRight, r.right);
        });
        const inline = document.querySelectorAll("[style]").length + document.querySelectorAll("style").length;
        const native = document.querySelectorAll('select, input[type="range"], input[type="date"], input[type="time"], input[type="color"], input[type="checkbox"]').length;
        return { ctaBottom: Math.round(cta.bottom * 10) / 10, ctaText: document.querySelector(".btn-primary").textContent.trim(), sw: document.documentElement.scrollWidth, iw: innerWidth, minFont, minTouch: Math.round(minTouch * 10) / 10, maxRight: Math.round(maxRight * 10) / 10, smallFont, smallTouch, inline, native, ls: localStorage.length, csp: window.__csp, h1: document.querySelectorAll("h1").length, title: document.title };
      });
      rows.push({ route, vp, menu, ...m, issues });
      const fname = route === "/" ? "home" : route.slice(1);
      if (menu === "closed" && ((fname === "home") || (fname === "regex-replace" && vp === "1440") || ((fname === "about" || fname === "privacy") && vp === "320"))) {
        await page.screenshot({ path: QA_DIR + "/" + fname + "-" + vp + ".png" });
      }
      await ctx.close();
    }
  }
}
out.rows = rows.length;
out.overflow = rows.filter((r) => r.sw > r.iw).map((r) => r.route + " " + r.vp + " " + r.menu + " " + r.sw);
out.issues = rows.flatMap((r) => r.issues.map((i) => r.route + " " + r.vp + " " + i));
out.cspLoad = rows.flatMap((r) => r.csp.map((c) => r.route + " " + c));
out.inlineStyles = rows.filter((r) => r.inline).length;
out.native = rows.reduce((a, r) => a + r.native, 0);
out.lsNonZero = rows.filter((r) => r.ls !== 0).length;
out.minFont = Math.min(...rows.map((r) => r.minFont));
out.minTouch = Math.min(...rows.map((r) => r.minTouch));
out.smallFont = [...new Set(rows.flatMap((r) => r.smallFont))];
out.smallTouch = [...new Set(rows.flatMap((r) => r.smallTouch))];
out.maxButtonRight320 = Math.max(...rows.filter((r) => r.vp === "320").map((r) => r.maxRight));
out.ctaMax = Object.fromEntries(VPS.map(([vp]) => [vp, Math.max(...rows.filter((r) => r.vp === vp).map((r) => r.ctaBottom))]));
out.ctaHome = Object.fromEntries(VPS.map(([vp]) => [vp, rows.find((r) => r.route === "/" && r.vp === vp && r.menu === "closed").ctaBottom]));
out.ctaOver = rows.filter((r) => r.ctaBottom > 360).map((r) => r.route + " " + r.vp + " " + r.menu + " " + r.ctaBottom);
out.h1NotOne = rows.filter((r) => r.h1 !== 1).length;
writeFileSync(QA_DIR + "/layout-rows.json", JSON.stringify(rows, null, 1));

// ---------- functional ----------
const F = {};
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const ferr = [];
page.on("console", (m) => { if (m.type() === "error") ferr.push("console: " + m.text()); });
page.on("pageerror", (e) => ferr.push("pageerror: " + e.message));
page.on("requestfailed", (r) => ferr.push("failed: " + r.url()));
await page.addInitScript(() => { window.__csp = []; document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(e.violatedDirective + " " + e.blockedURI)); });
await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: ORIGIN });
await page.goto(ORIGIN + "/", { waitUntil: "networkidle" });
F.lsFresh = await page.evaluate(() => localStorage.length);
await page.fill("#pattern", "(?<year>\\d{4})/(?<month>\\d{2})/(?<day>\\d{2})");
await page.fill("#test-text", "SECRET-TEST-STRING 2026/12/28 then 2027/01/03 end");
await page.click('.flag[data-flag="i"]');
F.flags = await page.evaluate(() => [...document.querySelectorAll('.flag[aria-pressed="true"]')].map((b) => b.dataset.flag).join(""));
F.stats = await page.evaluate(() => document.getElementById("stats").innerText.replace(/\s+/g, " "));
F.highlightMarks = await page.evaluate(() => ({ full: document.querySelectorAll("#hl-view mark.m").length, groups: document.querySelectorAll("#hl-view mark.m mark").length }));
F.groupTable = await page.evaluate(() => document.getElementById("group-body").innerText.split("\n").slice(0, 4));
F.explainer = await page.evaluate(() => document.getElementById("token-list").innerText.split("\n").filter(Boolean).slice(0, 6));
await page.click('.flag[data-flag="i"]');
// empty match
const t0 = Date.now();
await page.fill("#pattern", "a*");
await page.fill("#test-text", "baac");
F.emptyMatch = await page.evaluate(() => ({ stats: document.getElementById("stat-matches").textContent, empties: document.querySelectorAll("#hl-view .m-empty").length }));
await page.fill("#pattern", "(?=x)");
await page.fill("#test-text", "x".repeat(5000));
F.lookaheadMany = await page.evaluate(() => document.getElementById("stat-matches").textContent);
F.emptyMatchMs = Date.now() - t0;
// invalid
await page.fill("#pattern", "([unclosed");
F.invalid = await page.evaluate(() => ({ hidden: document.getElementById("error-badge").hidden, text: document.getElementById("error-text").textContent, inline: document.querySelectorAll("[style], style").length }));
await page.screenshot({ path: QA_DIR + "/invalid-pattern-1440.png" });
// restore sample, save
await page.click("#btn-sample");
F.lsBeforeSave = await page.evaluate(() => localStorage.length);
await page.click("#btn-save");
F.lsAfterSave = await page.evaluate(() => localStorage.length);
F.savedShown = await page.evaluate(() => document.getElementById("saved-list").innerText);
// share
await page.click("#btn-share");
F.shareUrl = await page.evaluate(() => location.href);
F.shareClipboard = await page.evaluate(() => navigator.clipboard.readText().catch(() => ""));
const sp = await ctx.newPage();
await sp.goto(F.shareUrl, { waitUntil: "networkidle" });
F.shareLoaded = await sp.evaluate(() => ({ pattern: document.getElementById("pattern").value, notice: document.getElementById("hash-notice").innerText, text: document.getElementById("test-text").value.slice(0, 30) }));
await sp.goto(ORIGIN + "/#s=!!!broken", { waitUntil: "networkidle" });
F.damaged = await sp.evaluate(() => ({ pattern: document.getElementById("pattern").value, notice: document.getElementById("hash-notice").innerText }));
await sp.screenshot({ path: QA_DIR + "/damaged-hash-1440.png" });
await sp.close();
// PNG card
await page.fill("#test-text", "SECRET-TEST-STRING 2026-12-28");
const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#btn-png")]);
await dl.saveAs(QA_DIR + "/exported-card-1200x630.png");
F.pngName = dl.suggestedFilename();
// cheat sheet insert
await page.goto(ORIGIN + "/regex-cheat-sheet", { waitUntil: "networkidle" });
const before = await page.inputValue("#pattern");
await page.evaluate(() => [...document.querySelectorAll(".token-btn")].find((b) => b.dataset.token === String.fromCharCode(92) + "d").click());
F.cheatInsert = { before, after: await page.inputValue("#pattern") };
// replace
await page.goto(ORIGIN + "/regex-replace", { waitUntil: "networkidle" });
F.replaceSample = await page.evaluate(() => ({ out: document.getElementById("replaced-out").textContent, count: document.getElementById("replace-count").textContent }));
await page.fill("#pattern", "(?<u>\\w+)@(\\w+)\\.(\\w+)");
await page.fill("#test-text", "mail ada@example.com and bob@test.org");
await page.fill("#replacement", "$2[$<u>] $& $$");
F.replaceCustom = await page.evaluate(() => document.getElementById("replaced-out").textContent);
await page.screenshot({ path: QA_DIR + "/regex-replace-1440-interacted.png" });
// code
await page.goto(ORIGIN + "/regex-to-code", { waitUntil: "networkidle" });
F.code = {};
for (const lang of ["js", "python", "go", "php"]) {
  await page.click('.code-tabs .tab[data-lang="' + lang + '"]');
  F.code[lang] = await page.evaluate(() => document.getElementById("code-out").textContent);
}
await page.click("#btn-copy-code");
F.codeClipboard = await page.evaluate(() => navigator.clipboard.readText().catch(() => ""));
await page.screenshot({ path: QA_DIR + "/regex-to-code-php-1440.png" });
// password badges
await page.goto(ORIGIN + "/password-regex", { waitUntil: "networkidle" });
F.passwordBadges = await page.evaluate(() => [...document.querySelectorAll("#line-checks li")].map((li) => li.innerText.replace(/\s+/g, " ")));
// mobile menu open interaction + 320 checks
const mp = await browser.newPage({ viewport: { width: 320, height: 640 } });
await mp.addInitScript(() => { window.__csp = []; document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(e.violatedDirective)); });
await mp.goto(ORIGIN + "/", { waitUntil: "networkidle" });
await mp.click("#menu-toggle");
F.menuOpen320 = await mp.evaluate(() => ({ open: document.getElementById("mobile-drawer").classList.contains("open"), cta: document.querySelector(".btn-primary").getBoundingClientRect().bottom, sw: document.documentElement.scrollWidth }));
await mp.screenshot({ path: QA_DIR + "/home-320-menu-open.png" });
await mp.click("#menu-toggle");
await mp.fill("#pattern", "(\\w+)");
F.cspInteractive = await page.evaluate(() => window.__csp);
F.cspInteractive320 = await mp.evaluate(() => window.__csp);
F.inlineAfterInteractions = await page.evaluate(() => document.querySelectorAll("[style], style").length);
F.errors = ferr;
F.lsFinal = await page.evaluate(() => localStorage.length);
out.functional = F;
writeFileSync(QA_DIR + "/self-qa-results.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();
