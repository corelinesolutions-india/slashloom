/* Slashloom regex engine: matching with empty-match guard, capture groups,
   plain-English tokenizer, replacement, code generation, share codec.
   Browser: window.SlashloomEngine. Node: module.exports. */
(function (root) {
  "use strict";

  var ALLOWED_FLAGS = "dgimsuvy";
  var MAX_MATCHES = 5000;
  var BT = String.fromCharCode(96);

  function normalizeFlags(flags) {
    var out = "";
    String(flags || "").toLowerCase().split("").forEach(function (f) {
      if (ALLOWED_FLAGS.indexOf(f) !== -1 && out.indexOf(f) === -1) out += f;
    });
    return out.split("").sort().join("");
  }

  function cleanError(e) {
    var msg = String((e && e.message) || e || "Invalid pattern");
    return msg.replace(/^Invalid regular expression:\s*\/.*\/[a-z]*:\s*/i, "");
  }

  function compile(pattern, flags) {
    var f = normalizeFlags(flags);
    try {
      var re = new RegExp(pattern, f.indexOf("d") === -1 ? f + "d" : f);
      return { ok: true, re: re, flags: f };
    } catch (e) {
      return { ok: false, error: cleanError(e), flags: f };
    }
  }

  function advanceIndex(str, index, unicode) {
    if (!unicode || index + 1 >= str.length) return index + 1;
    var first = str.charCodeAt(index);
    if (first < 0xd800 || first > 0xdbff) return index + 1;
    var second = str.charCodeAt(index + 1);
    if (second < 0xdc00 || second > 0xdfff) return index + 1;
    return index + 2;
  }

  function namedGroupNames(pattern) {
    var map = {};
    var num = 0;
    var i = 0;
    var inClass = false;
    pattern = String(pattern || "");
    while (i < pattern.length) {
      var ch = pattern[i];
      if (ch === "\\") { i += 2; continue; }
      if (inClass) { if (ch === "]") inClass = false; i++; continue; }
      if (ch === "[") { inClass = true; i++; continue; }
      if (ch === "(") {
        if (pattern[i + 1] === "?") {
          if (pattern[i + 2] === "<" && pattern[i + 3] !== "=" && pattern[i + 3] !== "!") {
            num++;
            var close = pattern.indexOf(">", i + 3);
            if (close !== -1) map[num] = pattern.slice(i + 3, close);
            i = close === -1 ? i + 3 : close + 1;
            continue;
          }
          i += 2;
          continue;
        }
        num++;
      }
      i++;
    }
    return map;
  }

  function countGroups(pattern) {
    var num = 0, i = 0, inClass = false;
    pattern = String(pattern || "");
    while (i < pattern.length) {
      var ch = pattern[i];
      if (ch === "\\") { i += 2; continue; }
      if (inClass) { if (ch === "]") inClass = false; i++; continue; }
      if (ch === "[") { inClass = true; i++; continue; }
      if (ch === "(") {
        if (pattern[i + 1] !== "?") num++;
        else if (pattern[i + 2] === "<" && pattern[i + 3] !== "=" && pattern[i + 3] !== "!") num++;
      }
      i++;
    }
    return num;
  }

  function runMatches(pattern, flags, text, options) {
    options = options || {};
    pattern = String(pattern == null ? "" : pattern);
    text = String(text == null ? "" : text);
    var now = function () { return typeof performance !== "undefined" ? performance.now() : Date.now(); };
    var t0 = now();
    var c = compile(pattern, flags);
    if (!c.ok) return { ok: false, error: c.error, matches: [], truncated: false, ms: 0, groupCount: 0, groupNames: [] };
    var re = c.re;
    var f = c.flags;
    var unicode = f.indexOf("u") !== -1 || f.indexOf("v") !== -1;
    var iterative = f.indexOf("g") !== -1 || f.indexOf("y") !== -1;
    var limit = options.limit || MAX_MATCHES;
    var matches = [];
    var truncated = false;
    var emptyGuarded = 0;
    var iterations = 0;
    var maxIterations = limit + text.length + 16;
    var names = namedGroupNames(pattern);

    function record(m) {
      var idx = m.indices || [];
      var groups = [];
      for (var g = 1; g < m.length; g++) {
        var span = idx[g];
        groups.push({
          number: g,
          name: names[g] || null,
          value: m[g] === undefined ? null : m[g],
          start: span ? span[0] : null,
          end: span ? span[1] : null
        });
      }
      var full = idx[0] || [m.index, m.index + m[0].length];
      matches.push({ n: matches.length + 1, text: m[0], start: full[0], end: full[1], groups: groups, empty: m[0].length === 0 });
    }

    try {
      if (!iterative) {
        var single = re.exec(text);
        if (single) record(single);
      } else {
        var m;
        while ((m = re.exec(text)) !== null) {
          iterations++;
          record(m);
          if (m[0].length === 0) {
            emptyGuarded++;
            re.lastIndex = advanceIndex(text, re.lastIndex, unicode);
          }
          if (matches.length >= limit) { truncated = true; break; }
          if (iterations >= maxIterations) { truncated = true; break; }
          if (re.lastIndex > text.length) break;
        }
      }
    } catch (e) {
      return { ok: false, error: cleanError(e), matches: [], truncated: false, ms: 0, groupCount: 0, groupNames: [] };
    }
    return {
      ok: true,
      matches: matches,
      truncated: truncated,
      emptyGuarded: emptyGuarded,
      ms: Math.max(0, now() - t0),
      groupCount: countGroups(pattern),
      groupNames: Object.keys(names).map(function (k) { return names[k]; }),
      flags: f
    };
  }

  function replaceAll(pattern, flags, text, template) {
    text = String(text == null ? "" : text);
    template = String(template == null ? "" : template);
    var c = compile(pattern, flags);
    if (!c.ok) return { ok: false, error: c.error, output: text, count: 0 };
    var res = runMatches(pattern, flags, text);
    try {
      var out = text.replace(c.re, template);
      return { ok: true, output: out, count: res.ok ? res.matches.length : 0, truncated: res.truncated };
    } catch (e) {
      return { ok: false, error: cleanError(e), output: text, count: 0 };
    }
  }

  var ESCAPES = {
    d: "any digit (0-9)", D: "any character that is not a digit",
    w: "any word character (letter, digit, or underscore)", W: "any character that is not a word character",
    s: "any whitespace character (space, tab, line break)", S: "any character that is not whitespace",
    b: "a word boundary (between a word character and a non-word character)", B: "a position that is not a word boundary",
    n: "a line feed (newline)", r: "a carriage return", t: "a tab character", f: "a form feed", v: "a vertical tab",
    0: "a NUL character"
  };

  function describeChar(ch) {
    if (ch === " ") return "a space";
    if (ch === "\n") return "a newline";
    if (ch === "\t") return "a tab";
    return "the character \u201C" + ch + "\u201D";
  }
  function q(s) { return "\u201C" + s + "\u201D"; }

  function tokenize(pattern) {
    pattern = String(pattern == null ? "" : pattern);
    var tokens = [];
    var i = 0;
    var groupStack = [];
    var groupCounter = 0;

    function push(start, end, kind, text, explain, depth) {
      tokens.push({ start: start, end: end, kind: kind, text: text, explain: explain, depth: depth == null ? groupStack.length : depth });
    }

    function readQuantifier(depthBefore) {
      if (i >= pattern.length) return;
      var ch = pattern[i];
      var start = i;
      var quant = null;
      if (ch === "*") { quant = "zero or more times"; i++; }
      else if (ch === "+") { quant = "one or more times"; i++; }
      else if (ch === "?") { quant = "zero or one time (optional)"; i++; }
      else if (ch === "{") {
        var m = /^\{(\d+)(,(\d*))?\}/.exec(pattern.slice(i));
        if (m) {
          if (m[2] === undefined) quant = "exactly " + m[1] + " time" + (m[1] === "1" ? "" : "s");
          else if (m[3] === "") quant = m[1] + " or more times";
          else quant = "between " + m[1] + " and " + m[3] + " times";
          i += m[0].length;
        }
      }
      if (quant === null) return;
      var lazy = false, possessive = false;
      if (pattern[i] === "?") { lazy = true; i++; }
      else if (pattern[i] === "+") { possessive = true; i++; }
      var prev = tokens[tokens.length - 1];
      var target = prev ? q(prev.text) : "the previous token";
      var explain = "Repeat " + target + " " + quant;
      if (lazy) explain += ", as few times as possible (lazy)";
      else if (possessive) explain += ", without giving characters back (possessive)";
      else explain += ", as many times as possible (greedy)";
      push(start, i, "quantifier", pattern.slice(start, i), explain, depthBefore);
    }

    function readClass() {
      var start = i;
      i++;
      var negated = false;
      if (pattern[i] === "^") { negated = true; i++; }
      var parts = [];
      while (i < pattern.length && pattern[i] !== "]") {
        if (pattern[i] === "\\") {
          var e = pattern[i + 1];
          if (e === undefined) { i++; break; }
          if (/[dDwWsS]/.test(e)) parts.push(ESCAPES[e]);
          else if (e === "n") parts.push("a newline");
          else if (e === "t") parts.push("a tab");
          else if (e === "r") parts.push("a carriage return");
          else if (/[pP]/.test(e) && pattern[i + 2] === "{") {
            var close = pattern.indexOf("}", i + 3);
            var prop = close === -1 ? "" : pattern.slice(i + 3, close);
            parts.push("any character " + (e === "P" ? "without" : "with") + " the Unicode property " + prop);
            i = close === -1 ? pattern.length : close + 1;
            continue;
          } else parts.push(describeChar(e));
          i += 2;
          continue;
        }
        var c = pattern[i];
        if (pattern[i + 1] === "-" && pattern[i + 2] !== "]" && i + 2 < pattern.length) {
          parts.push("any character from " + q(c) + " to " + q(pattern[i + 2]));
          i += 3;
          continue;
        }
        parts.push(describeChar(c));
        i++;
      }
      var closed = pattern[i] === "]";
      if (closed) i++;
      var list = parts.length ? parts.join(", ") : "nothing";
      var explain = (negated ? "Any single character NOT in this set: " : "Any single character from this set: ") + list;
      if (!closed) explain += " (the character class is not closed with " + q("]") + ")";
      push(start, i, "class", pattern.slice(start, i), explain);
      readQuantifier(groupStack.length);
    }

    while (i < pattern.length) {
      var ch = pattern[i];
      var start = i;
      if (ch === "\\") {
        var e = pattern[i + 1];
        if (e === undefined) { push(start, i + 1, "error", "\\", "A trailing backslash with nothing to escape"); i++; continue; }
        if (e === "k" && pattern[i + 2] === "<") {
          var kc = pattern.indexOf(">", i + 3);
          var nm = kc === -1 ? pattern.slice(i + 3) : pattern.slice(i + 3, kc);
          i = kc === -1 ? pattern.length : kc + 1;
          push(start, i, "backref", pattern.slice(start, i), "The same text matched by the named group " + q(nm));
          readQuantifier(groupStack.length);
          continue;
        }
        if (/[1-9]/.test(e)) {
          var j = i + 1;
          while (j < pattern.length && /\d/.test(pattern[j])) j++;
          var ref = pattern.slice(i + 1, j);
          i = j;
          push(start, i, "backref", pattern.slice(start, i), "The same text matched by capture group " + ref);
          readQuantifier(groupStack.length);
          continue;
        }
        if (e === "x") {
          var hx = pattern.slice(i + 2, i + 4);
          i = Math.min(i + 4, pattern.length);
          push(start, i, "escape", pattern.slice(start, i), "The character with hexadecimal code " + hx);
          readQuantifier(groupStack.length);
          continue;
        }
        if (e === "u") {
          if (pattern[i + 2] === "{") {
            var uc = pattern.indexOf("}", i + 3);
            i = uc === -1 ? pattern.length : uc + 1;
          } else i += 6;
          i = Math.min(i, pattern.length);
          push(start, i, "escape", pattern.slice(start, i), "The Unicode character " + pattern.slice(start, i));
          readQuantifier(groupStack.length);
          continue;
        }
        if ((e === "p" || e === "P") && pattern[i + 2] === "{") {
          var pc = pattern.indexOf("}", i + 3);
          var prop2 = pc === -1 ? "" : pattern.slice(i + 3, pc);
          i = pc === -1 ? pattern.length : pc + 1;
          push(start, i, "escape", pattern.slice(start, i), "Any character " + (e === "P" ? "without" : "with") + " the Unicode property " + prop2);
          readQuantifier(groupStack.length);
          continue;
        }
        if (e === "c" && pattern[i + 2]) {
          i += 3;
          push(start, i, "escape", pattern.slice(start, i), "The control character " + pattern.slice(start, i));
          readQuantifier(groupStack.length);
          continue;
        }
        i += 2;
        var ex = ESCAPES[e] || ("the literal character " + (e === " " ? "space" : q(e)));
        push(start, i, "escape", pattern.slice(start, i), "Match " + ex);
        readQuantifier(groupStack.length);
        continue;
      }
      if (ch === "[") { readClass(); continue; }
      if (ch === "(") {
        var depthBefore = groupStack.length;
        var label, kind = "group";
        if (pattern[i + 1] === "?") {
          var t = pattern[i + 2];
          if (t === ":") { label = "Start of a non-capturing group (groups tokens without saving them)"; kind = "noncapture"; i += 3; }
          else if (t === "=") { label = "Start of a positive lookahead: the following text must match, but is not consumed"; kind = "lookaround"; i += 3; }
          else if (t === "!") { label = "Start of a negative lookahead: the following text must NOT match, and is not consumed"; kind = "lookaround"; i += 3; }
          else if (t === "<" && pattern[i + 3] === "=") { label = "Start of a positive lookbehind: the preceding text must match, but is not consumed"; kind = "lookaround"; i += 4; }
          else if (t === "<" && pattern[i + 3] === "!") { label = "Start of a negative lookbehind: the preceding text must NOT match, and is not consumed"; kind = "lookaround"; i += 4; }
          else if (t === "<") {
            groupCounter++;
            var nc = pattern.indexOf(">", i + 3);
            var name = nc === -1 ? "" : pattern.slice(i + 3, nc);
            label = "Start of named capture group " + groupCounter + " (" + q(name) + ")";
            i = nc === -1 ? pattern.length : nc + 1;
          } else { label = "Start of a group"; kind = "noncapture"; i += 2; }
        } else {
          groupCounter++;
          label = "Start of capture group " + groupCounter;
          i++;
        }
        push(start, i, kind, pattern.slice(start, i), label, depthBefore);
        groupStack.push({ kind: kind, depth: depthBefore });
        continue;
      }
      if (ch === ")") {
        i++;
        var g = groupStack.pop();
        var d = g ? g.depth : groupStack.length;
        push(start, i, g && g.kind === "lookaround" ? "lookaround" : "group", ")", g ? (g.kind === "lookaround" ? "End of the lookaround" : "End of the group") : "A closing parenthesis with no opening group", d);
        readQuantifier(d);
        continue;
      }
      if (ch === "|") { i++; push(start, i, "alternation", "|", "OR: match either the expression before or the expression after"); continue; }
      if (ch === "^") { i++; push(start, i, "anchor", "^", "The start of the string (or of a line when the m flag is on)"); continue; }
      if (ch === "$") { i++; push(start, i, "anchor", "$", "The end of the string (or of a line when the m flag is on)"); continue; }
      if (ch === ".") { i++; push(start, i, "dot", ".", "Any single character except a line break (any character at all when the s flag is on)"); readQuantifier(groupStack.length); continue; }
      if (ch === "*" || ch === "+" || ch === "?") {
        i++;
        push(start, i, "literal", ch, "The literal character " + q(ch) + " (a quantifier needs something before it)");
        continue;
      }
      i++;
      push(start, i, "literal", ch, "Match " + describeChar(ch) + " literally");
      readQuantifier(groupStack.length);
    }
    return tokens;
  }

  var FLAG_INFO = {
    g: "global: find every match, not just the first",
    i: "ignore case: match uppercase and lowercase letters equally",
    m: "multiline: ^ and $ also match at line breaks",
    s: "dotAll: the dot also matches line breaks",
    u: "unicode: treat the pattern and text as Unicode code points",
    y: "sticky: match only from the current position",
    d: "indices: record start and end positions of groups",
    v: "unicodeSets: extended Unicode set notation"
  };

  function explain(pattern, flags) {
    var tokens = tokenize(pattern);
    var fl = normalizeFlags(flags).split("").filter(Boolean).map(function (f) { return { flag: f, explain: FLAG_INFO[f] || f }; });
    return { tokens: tokens, flags: fl, tokenCount: tokens.length };
  }

  function jsString(s) { return JSON.stringify(String(s)); }
  function pyLiteral(s) {
    s = String(s);
    var trailing = /\\+$/.exec(s);
    var endsOdd = !!(trailing && trailing[0].length % 2 === 1);
    if (s.indexOf('"') === -1 && !endsOdd && s.indexOf("\n") === -1 && s.indexOf("\r") === -1) return 'r"' + s + '"';
    if (s.indexOf("'") === -1 && !endsOdd && s.indexOf("\n") === -1 && s.indexOf("\r") === -1) return "r'" + s + "'";
    return JSON.stringify(s);
  }
  function goLiteral(s) {
    s = String(s);
    if (s.indexOf(BT) === -1 && s.indexOf("\r") === -1) return BT + s + BT;
    return JSON.stringify(s);
  }
  function phpLiteral(pattern, flags) {
    var p = String(pattern).replace(/(^|[^\\])((?:\\\\)*)\//g, "$1$2\\/");
    var f = normalizeFlags(flags).split("").filter(function (x) { return "imsu".indexOf(x) !== -1; }).join("");
    return "'/" + p.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "/" + f + "'";
  }

  function generateCode(pattern, flags) {
    pattern = String(pattern == null ? "" : pattern);
    var f = normalizeFlags(flags);
    var pyFlags = [];
    if (f.indexOf("i") !== -1) pyFlags.push("re.IGNORECASE");
    if (f.indexOf("m") !== -1) pyFlags.push("re.MULTILINE");
    if (f.indexOf("s") !== -1) pyFlags.push("re.DOTALL");
    var gp = "";
    if (f.indexOf("i") !== -1) gp += "i";
    if (f.indexOf("m") !== -1) gp += "m";
    if (f.indexOf("s") !== -1) gp += "s";
    var goPattern = (gp ? "(?" + gp + ")" : "") + pattern.replace(/\(\?<([A-Za-z_][A-Za-z0-9_]*)>/g, "(?P<$1>");
    var global = f.indexOf("g") !== -1;
    return {
      literal: "/" + pattern.replace(/(^|[^\\])((?:\\\\)*)\//g, "$1$2\\/") + "/" + f,
      js: "const pattern = new RegExp(" + jsString(pattern) + ", " + jsString(f) + ");\n" +
        (global ? "const matches = [...text.matchAll(pattern)];" : "const match = pattern.exec(text);"),
      python: "import re\n\npattern = re.compile(" + pyLiteral(pattern) + (pyFlags.length ? ", " + pyFlags.join(" | ") : "") + ")\n" +
        (global ? "matches = pattern.findall(text)" : "match = pattern.search(text)"),
      go: "re := regexp.MustCompile(" + goLiteral(goPattern) + ")\n" +
        (global ? "matches := re.FindAllStringSubmatch(text, -1)" : "match := re.FindStringSubmatch(text)"),
      php: global
        ? "preg_match_all(" + phpLiteral(pattern, f) + ", $text, $matches);"
        : "preg_match(" + phpLiteral(pattern, f) + ", $text, $matches);"
    };
  }

  function toB64Url(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    var b64 = (typeof btoa === "function") ? btoa(bin) : Buffer.from(bytes).toString("base64");
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function fromB64Url(s) {
    if (!/^[A-Za-z0-9\-_]+$/.test(s)) throw new Error("bad chars");
    var b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    var bin = (typeof atob === "function") ? atob(b64) : Buffer.from(b64, "base64").toString("binary");
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  }

  function encodeShare(state) {
    var payload = { v: 1, p: String(state.pattern == null ? "" : state.pattern), f: normalizeFlags(state.flags) };
    if (state.replacement) payload.r = String(state.replacement);
    return toB64Url(JSON.stringify(payload));
  }

  function decodeShare(hash) {
    hash = String(hash || "");
    if (hash.charAt(0) === "#") hash = hash.slice(1);
    if (hash.indexOf("s=") !== 0) return { status: "none" };
    var raw = hash.slice(2);
    try { raw = decodeURIComponent(raw); } catch (e) { return { status: "damaged" }; }
    if (!raw) return { status: "damaged" };
    try {
      var obj = JSON.parse(fromB64Url(raw));
      if (!obj || typeof obj !== "object" || typeof obj.p !== "string") return { status: "damaged" };
      if (obj.f !== undefined && (typeof obj.f !== "string" || /[^dgimsuvy]/.test(obj.f))) return { status: "damaged" };
      if (obj.r !== undefined && typeof obj.r !== "string") return { status: "damaged" };
      if (obj.p.length > 2000) return { status: "damaged" };
      return { status: "ok", pattern: obj.p, flags: normalizeFlags(obj.f || ""), replacement: obj.r || "" };
    } catch (e) {
      return { status: "damaged" };
    }
  }

  var api = {
    normalizeFlags: normalizeFlags,
    compile: compile,
    runMatches: runMatches,
    replaceAll: replaceAll,
    tokenize: tokenize,
    explain: explain,
    generateCode: generateCode,
    encodeShare: encodeShare,
    decodeShare: decodeShare,
    namedGroupNames: namedGroupNames,
    countGroups: countGroups,
    FLAG_INFO: FLAG_INFO
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SlashloomEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
