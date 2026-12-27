import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../src/regex-engine.js");
let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log("PASS", name); }
  catch (e) { fail++; console.log("FAIL", name, "-", e.message); }
}
function eq(a, b, msg) { const A = JSON.stringify(a), B = JSON.stringify(b); if (A !== B) throw new Error((msg || "") + " expected " + B + " got " + A); }
function ok(c, msg) { if (!c) throw new Error(msg || "assertion failed"); }

test("named capture groups with indices", () => {
  const r = E.runMatches("(?<year>\\d{4})-(\\d{2})-(\\d{2})", "g", "on 2026-12-28 and 2027-01-03");
  ok(r.ok);
  eq(r.matches.length, 2);
  eq(r.matches[0].text, "2026-12-28");
  eq(r.matches[0].groups.map((g) => [g.number, g.name, g.value, g.start, g.end]), [[1, "year", "2026", 3, 7], [2, null, "12", 8, 10], [3, null, "28", 11, 13]]);
  eq(r.groupNames, ["year"]);
});
test("non-global returns first match only", () => {
  eq(E.runMatches("\\d+", "", "a1 b22").matches.map((m) => m.text), ["1"]);
});
test("invalid pattern handled without throwing", () => {
  const r = E.runMatches("([unclosed", "g", "x");
  ok(!r.ok && typeof r.error === "string" && r.error.length > 0);
  ok(!E.runMatches("*abc", "g", "x").ok);
  ok(!E.compile("(?<1a>x)", "").ok);
});
test("empty-match loop guard: a*", () => {
  const t0 = Date.now();
  const r = E.runMatches("a*", "g", "baac");
  ok(Date.now() - t0 < 1000);
  eq(r.matches.map((m) => [m.text, m.start]), [["", 0], ["aa", 1], ["", 3], ["", 4]]);
});
test("empty-match loop guard: ^ with m and lookahead", () => {
  eq(E.runMatches("^", "gm", "a\nb\n").matches.map((m) => m.start), [0, 2, 4]);
  eq(E.runMatches("(?=x)", "g", "xx").matches.length, 2);
  eq(E.runMatches("(?:)", "g", "abc").matches.length, 4);
});
test("unicode empty match advances by code point", () => {
  const r = E.runMatches("(?:)", "gu", "😀a");
  eq(r.matches.map((m) => m.start), [0, 2, 3]);
});
test("explainer: classes, quantifiers, lookarounds, groups, escapes", () => {
  const ex = E.explain("^(?<year>\\d{4})[-/.](\\d{2,4})*?\\.(\\w+)(?=\\s|$)(?<!x)(?:ab)$", "gi");
  const kinds = ex.tokens.map((t) => t.kind);
  for (const k of ["anchor", "group", "escape", "quantifier", "class", "lookaround", "noncapture", "alternation"]) ok(kinds.includes(k), "missing " + k);
  const txt = ex.tokens.map((t) => t.text + "=" + t.explain).join("\n");
  ok(txt.includes("named capture group 1"));
  ok(txt.includes("between 2 and 4 times") && txt.includes("lazy"));
  ok(txt.includes("positive lookahead"));
  ok(txt.includes("negative lookbehind"));
  ok(txt.includes("non-capturing group"));
  ok(txt.includes("any character from “-” to “/”") || txt.includes("“-”"));
  ok(txt.includes("\\.") || ex.tokens.some((t) => t.text === "\\." && /literal/.test(t.explain)));
  eq(ex.flags.map((f) => f.flag), ["g", "i"]);
});
test("replace: $1, $<name>, $&, $$", () => {
  eq(E.replaceAll("(\\w+)@(\\w+)", "g", "a@b c@d", "$2:$1").output, "b:a d:c");
  eq(E.replaceAll("(?<u>\\w+)@(?<d>\\w+)", "g", "a@b", "$<d>/$<u>").output, "b/a");
  eq(E.replaceAll("\\d+", "g", "x12y", "[$&]").output, "x[12]y");
  eq(E.replaceAll("\\d+", "g", "x12y", "$$").output, "x$y");
  eq(E.replaceAll("a", "", "aaa", "b").output, "baa");
  ok(!E.replaceAll("(", "g", "a", "b").ok);
});
test("code generators: flags and escaping", () => {
  const c = E.generateCode("(?<year>\\d{4})/(\\d+)", "gi");
  eq(c.literal, "/(?<year>\\d{4})\\/(\\d+)/gi");
  ok(c.js.includes('new RegExp("(?<year>\\\\d{4})/(\\\\d+)", "gi")'), c.js);
  ok(c.js.includes("matchAll"));
  ok(c.python.includes('re.compile(r"(?<year>\\d{4})/(\\d+)", re.IGNORECASE)'), c.python);
  ok(c.python.includes("findall"));
  ok(c.go.includes("(?i)(?P<year>\\d{4})/(\\d+)"), c.go);
  ok(c.go.includes("FindAllStringSubmatch"));
  ok(c.php.includes("preg_match_all('/(?<year>\\\\d{4})\\\\/(\\\\d+)/i'"), c.php);
  const n = E.generateCode("abc", "m");
  ok(n.js.includes("pattern.exec(text)"));
  ok(n.python.includes("re.MULTILINE") && n.python.includes("pattern.search"));
  ok(n.go.includes("(?m)abc") && n.go.includes("FindStringSubmatch"));
  ok(n.php.includes("preg_match('/abc/m'"));
  const s = E.generateCode("a.b", "s");
  ok(s.python.includes("re.DOTALL") && s.go.includes("(?s)"));
});
test("#s= codec round trip and damaged fallback", () => {
  const enc = E.encodeShare({ pattern: "a/b\\d+ ✓(?<x>.)", flags: "gi", replacement: "$<x>-$1" });
  const d = E.decodeShare("#s=" + enc);
  eq(d, { status: "ok", pattern: "a/b\\d+ ✓(?<x>.)", flags: "gi", replacement: "$<x>-$1" });
  eq(E.decodeShare("").status, "none");
  eq(E.decodeShare("#other").status, "none");
  eq(E.decodeShare("#s=!!!broken").status, "damaged");
  eq(E.decodeShare("#s=").status, "damaged");
  eq(E.decodeShare("#s=eyJwIjo").status, "damaged");
  eq(E.decodeShare("#s=%E0%A4%A").status, "damaged");
  const bad = E.encodeShare({ pattern: "x", flags: "g" });
  ok(!JSON.stringify(d).includes("text"));
  ok(bad.length > 0);
});
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
