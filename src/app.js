/* Slashloom UI controller. No inline styles are ever written (strict CSP). */
(function () {
  "use strict";
  var E = window.SlashloomEngine;
  var $ = function (id) { return document.getElementById(id); };
  var body = document.body;
  var mode = body.getAttribute("data-mode") || "tester";

  var PRESETS = {
    home: {
      pattern: "(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})", flags: "g",
      text: "Launch review on 2026-12-28, retro on 2027-01-03.\nInvoice dated 2026-11-15 was paid 2026-11-30.",
      replacement: "$<day>/$<month>/$<year>"
    },
    replace: {
      pattern: "(?<first>[A-Z][a-z]+) (?<last>[A-Z][a-z]+)", flags: "g",
      text: "Ada Lovelace wrote the notes.\nGrace Hopper built the compiler.\nAlan Turing designed the machine.",
      replacement: "$<last>, $<first>"
    },
    explainer: {
      pattern: "^(\\+?\\d{1,3}[ -]?)?\\(?\\d{3}\\)?[ -]?\\d{3}[ -]?\\d{4}$", flags: "gm",
      text: "+1 (415) 555-0132\n415-555-0199\n020 7946 0958\nnot a phone",
      replacement: ""
    },
    cheat: {
      pattern: "\\b\\w+@\\w+\\.\\w+\\b", flags: "gi",
      text: "Write to hello@example.com or Sales@Example.org.\nBroken: user@@example, name@localhost",
      replacement: "[email]"
    },
    email: {
      pattern: "^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$", flags: "gm",
      text: "ada.lovelace@example.com\nGrace+news@example.co.uk\nbad@@example.com\nmissing-domain@\nplain text\nuser@example",
      replacement: ""
    },
    url: {
      pattern: "^(?<protocol>https?):\\/\\/(?<host>[A-Za-z0-9.-]+)(?<path>\\/[^?#\\s]*)?(?:\\?(?<query>[^#\\s]*))?", flags: "gm",
      text: "https://slashloom.vercel.app/regex-cheat-sheet?ref=docs\nhttp://example.com/a/b?x=1&y=2\nftp://example.com/file\nnot a url",
      replacement: "$<host>$<path>"
    },
    phone: {
      pattern: "^\\+?(?<country>\\d{1,3})?[ .-]?\\(?(?<area>\\d{2,4})\\)?[ .-]?(?<prefix>\\d{3,4})[ .-]?(?<line>\\d{3,4})$", flags: "gm",
      text: "+1 (415) 555-0132\n+44 20 7946 0958\n+91 98765 43210\n415.555.0199\n12345",
      replacement: ""
    },
    date: {
      pattern: "^(?<year>\\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>0[1-9]|[12]\\d|3[01])$", flags: "gm",
      text: "2026-12-28\n2027-01-03\n2026-13-01\n28/12/2026\n2026-02-30",
      replacement: "$<day>-$<month>-$<year>"
    },
    password: {
      pattern: "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{12,}$", flags: "gm",
      text: "Str0ng!Passphrase\nweakpass\nNoDigitsHere!!\nShort1!\nAnother#Good2026",
      replacement: ""
    },
    code: {
      pattern: "\\b(?<hex>#(?:[0-9a-fA-F]{3}){1,2})\\b", flags: "gi",
      text: "Brand colors: #0B4F54 petrol, #D94E28 coral, #fff white.\nNot colors: #xyz, #12345.",
      replacement: ""
    },
    about: {
      pattern: "\\b[A-Z][a-z]+\\b", flags: "g",
      text: "Slashloom runs in your browser. Patterns stay on your device.",
      replacement: ""
    },
    privacy: {
      pattern: "\\b(private|local|browser)\\b", flags: "gi",
      text: "Your private test strings stay local, inside this browser.",
      replacement: ""
    }
  };

  var preset = PRESETS[mode] || PRESETS.home;
  var state = { pattern: preset.pattern, flags: preset.flags, text: preset.text, replacement: preset.replacement };
  var lastResult = null;
  var codeLang = "js";

  var patternInput = $("pattern");
  var textInput = $("test-text");
  var replInput = $("replacement");

  /* ---------- helpers ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2200);
  }
  function copyText(str, okMsg) {
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = str;
      ta.setAttribute("readonly", "");
      ta.className = "sr-only";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? okMsg : "Copy failed. Select the text and copy manually.");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(str).then(function () { toast(okMsg); }, fallback);
    } else fallback();
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function groupClass(num) { return "g" + (((num - 1) % 4) + 1); }

  /* ---------- flags ---------- */
  function syncFlags() {
    document.querySelectorAll(".flag").forEach(function (b) {
      b.setAttribute("aria-pressed", state.flags.indexOf(b.getAttribute("data-flag")) !== -1 ? "true" : "false");
    });
  }

  /* ---------- highlight rendering ---------- */
  function renderHighlights(text, matches) {
    var view = $("hl-view");
    view.textContent = "";
    if (!text) { view.appendChild(el("span", "empty-note", "Type or paste a test string to see matches highlighted here.")); return; }
    var shown = matches.slice(0, 800);
    var cursor = 0;
    shown.forEach(function (m) {
      if (m.start < cursor) return;
      if (m.start > cursor) view.appendChild(document.createTextNode(text.slice(cursor, m.start)));
      if (m.empty) {
        var z = el("span", "m-empty");
        z.setAttribute("title", "Empty match");
        z.setAttribute("aria-label", "Empty match at index " + m.start);
        view.appendChild(z);
        cursor = m.start;
        return;
      }
      var mk = el("mark", "m");
      // Build nested spans for capture groups inside this match.
      var spans = m.groups.filter(function (g) { return g.start != null && g.end != null && g.end > g.start && g.start >= m.start && g.end <= m.end; })
        .map(function (g) { return { s: g.start, e: g.end, n: g.number }; });
      spans.sort(function (a, b) { return a.s - b.s || b.e - a.e; });
      fillRange(mk, text, m.start, m.end, spans, 0);
      view.appendChild(mk);
      cursor = m.end;
    });
    if (cursor < text.length) view.appendChild(document.createTextNode(text.slice(cursor)));
  }
  function fillRange(parent, text, s, e, spans, from) {
    var pos = s;
    var i = from;
    while (i < spans.length) {
      var sp = spans[i];
      if (sp.s >= e) break;
      if (sp.s < pos) { i++; continue; }
      if (sp.s > pos) parent.appendChild(document.createTextNode(text.slice(pos, sp.s)));
      var inner = el("mark", groupClass(sp.n));
      var j = i + 1;
      while (j < spans.length && spans[j].s < sp.e && spans[j].e <= sp.e) j++;
      fillRange(inner, text, sp.s, sp.e, spans.slice(i + 1, j), 0);
      parent.appendChild(inner);
      pos = sp.e;
      i = j;
    }
    if (pos < e) parent.appendChild(document.createTextNode(text.slice(pos, e)));
  }

  /* ---------- capture table ---------- */
  function renderTable(res) {
    var tb = $("group-body");
    var empty = $("group-empty");
    tb.textContent = "";
    if (!res.ok || !res.matches.length) {
      empty.hidden = false;
      empty.textContent = res.ok ? "No matches yet. Adjust the pattern, flags, or test string." : "Fix the pattern to see capture groups.";
      $("group-table-wrap").hidden = true;
      return;
    }
    empty.hidden = true;
    $("group-table-wrap").hidden = false;
    res.matches.slice(0, 200).forEach(function (m) {
      addRow(tb, m.n, "full", "Match " + m.n, m.empty ? "(empty)" : m.text, m.start, m.end);
      m.groups.forEach(function (g) {
        var label = "$" + g.number + (g.name ? "  (?<" + g.name + ">" : "");
        addRow(tb, "", groupClass(g.number), label, g.value == null ? "(not matched)" : (g.value === "" ? "(empty)" : g.value), g.start, g.end);
      });
    });
  }
  function addRow(tb, n, cls, label, value, s, e) {
    var tr = document.createElement("tr");
    tr.appendChild(el("td", "num", n === "" ? "" : String(n)));
    var td = document.createElement("td");
    td.appendChild(el("span", "gtag " + cls, label));
    tr.appendChild(td);
    tr.appendChild(el("td", "mono", value));
    tr.appendChild(el("td", "num", s == null ? "–" : s + "–" + e));
    tb.appendChild(tr);
  }

  /* ---------- explainer ---------- */
  function renderExplainer() {
    var list = $("token-list");
    list.textContent = "";
    var ex = E.explain(state.pattern, state.flags);
    if (!ex.tokens.length) {
      var li0 = document.createElement("li");
      li0.appendChild(el("span", "tok", "(empty)"));
      li0.appendChild(el("span", "tok-explain", "The empty pattern matches an empty position."));
      list.appendChild(li0);
    }
    ex.tokens.forEach(function (t) {
      var li = document.createElement("li");
      if (t.depth > 0) li.className = "d" + Math.min(3, t.depth);
      li.appendChild(el("span", "tok " + t.kind, t.text));
      li.appendChild(el("span", "tok-explain", t.explain));
      list.appendChild(li);
    });
    var fn = $("flag-notes");
    fn.textContent = "";
    if (!ex.flags.length) fn.appendChild(el("li", "", "No flags are on."));
    ex.flags.forEach(function (f) {
      var li = document.createElement("li");
      li.appendChild(el("code", "", f.flag));
      li.appendChild(document.createTextNode(" " + f.explain));
      fn.appendChild(li);
    });
    return ex.tokenCount;
  }

  /* ---------- replace ---------- */
  function renderReplace() {
    if (!replInput) return null;
    var out = $("replaced-out");
    var r = E.replaceAll(state.pattern, state.flags, state.text, state.replacement);
    if (!r.ok) { out.textContent = "Fix the pattern to preview the replacement."; return r; }
    out.textContent = r.output === "" ? "(empty output)" : r.output;
    var c = $("replace-count");
    if (c) c.textContent = r.count + (r.count === 1 ? " match replaced" : " matches replaced") + (state.flags.indexOf("g") === -1 && state.flags.indexOf("y") === -1 ? " (first only, g is off)" : "");
    return r;
  }

  /* ---------- code ---------- */
  function renderCode() {
    var pre = $("code-out");
    if (!pre) return;
    var code = E.generateCode(state.pattern, state.flags);
    pre.textContent = code[codeLang];
    document.querySelectorAll(".code-tabs .tab").forEach(function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-lang") === codeLang ? "true" : "false");
    });
  }

  /* ---------- password line checks ---------- */
  function renderLineChecks(res) {
    var ul = $("line-checks");
    if (!ul) return;
    ul.textContent = "";
    if (!res.ok) return;
    var lines = state.text.split("\n");
    var offset = 0;
    lines.forEach(function (line) {
      if (line === "") { offset += 1; return; }
      var pass = res.matches.some(function (m) { return m.start >= offset && m.end <= offset + line.length; });
      var li = document.createElement("li");
      li.appendChild(el("span", "badge " + (pass ? "pass" : "fail"), pass ? "Pass" : "Fail"));
      li.appendChild(el("span", "", line));
      ul.appendChild(li);
      offset += line.length + 1;
    });
  }

  /* ---------- main update ---------- */
  function update() {
    var res = E.runMatches(state.pattern, state.flags, state.text);
    lastResult = res;
    var badge = $("error-badge");
    var stats = $("stats");
    if (!res.ok) {
      badge.hidden = false;
      $("error-text").textContent = "Invalid pattern: " + res.error + ". Check brackets, parentheses, and escapes.";
      patternInput.classList.add("invalid");
      patternInput.setAttribute("aria-invalid", "true");
      stats.hidden = true;
    } else {
      badge.hidden = true;
      patternInput.classList.remove("invalid");
      patternInput.removeAttribute("aria-invalid");
      stats.hidden = false;
      var n = res.matches.length;
      $("stat-matches").textContent = n + (res.truncated ? "+" : "") + (n === 1 ? " match" : " matches");
      $("stat-groups").textContent = res.groupCount + (res.groupCount === 1 ? " group" : " groups") + (res.groupNames.length ? " (" + res.groupNames.join(", ") + ")" : "");
      $("stat-time").textContent = (res.ms < 1 ? "< 1" : res.ms.toFixed(1)) + " ms";
      $("stat-matches-pill").classList.toggle("zero", n === 0);
    }
    renderHighlights(state.text, res.ok ? res.matches : []);
    renderTable(res);
    var tc = renderExplainer();
    $("stat-tokens").textContent = tc + (tc === 1 ? " token" : " tokens");
    renderReplace();
    renderCode();
    renderLineChecks(res);
  }

  /* ---------- share ---------- */
  function shareUrl() {
    return location.origin + location.pathname + "#s=" + E.encodeShare({ pattern: state.pattern, flags: state.flags, replacement: state.replacement });
  }
  function applyHash() {
    var d = E.decodeShare(location.hash);
    var notice = $("hash-notice");
    notice.textContent = "";
    notice.classList.remove("ok");
    if (d.status === "ok") {
      state.pattern = d.pattern;
      state.flags = d.flags;
      if (d.replacement) state.replacement = d.replacement;
      patternInput.value = state.pattern;
      if (replInput) replInput.value = state.replacement;
      syncFlags();
      notice.classList.add("ok");
      notice.appendChild(el("p", "", "Loaded the shared pattern and flags. Your test string was kept private and unchanged."));
      return true;
    }
    if (d.status === "damaged") {
      notice.appendChild(el("p", "", "This shared pattern link is damaged or incomplete, so the default pattern for this page is shown instead."));
    }
    return false;
  }

  /* ---------- saved patterns ---------- */
  var SAVE_KEY = "slashloom-saved-patterns";
  function readSaved() {
    try { var raw = localStorage.getItem(SAVE_KEY); var arr = raw ? JSON.parse(raw) : []; return Array.isArray(arr) ? arr : []; } catch (e) { return []; }
  }
  function renderSaved() {
    var ul = $("saved-list");
    if (!ul) return;
    var arr = readSaved();
    ul.textContent = "";
    $("saved-empty").hidden = arr.length > 0;
    arr.forEach(function (item, idx) {
      var li = document.createElement("li");
      li.appendChild(el("code", "", "/" + item.p + "/" + item.f));
      var acts = el("div", "saved-actions");
      var load = el("button", "btn", "Load");
      load.type = "button";
      load.setAttribute("aria-label", "Load saved pattern " + item.p);
      load.addEventListener("click", function () {
        state.pattern = item.p; state.flags = item.f; if (item.r != null) state.replacement = item.r;
        patternInput.value = state.pattern; if (replInput) replInput.value = state.replacement;
        syncFlags(); update(); toast("Loaded saved pattern");
      });
      var del = el("button", "btn", "Remove");
      del.type = "button";
      del.setAttribute("aria-label", "Remove saved pattern " + item.p);
      del.addEventListener("click", function () {
        var a = readSaved(); a.splice(idx, 1);
        localStorage.setItem(SAVE_KEY, JSON.stringify(a));
        renderSaved();
      });
      acts.appendChild(load); acts.appendChild(del);
      li.appendChild(acts);
      ul.appendChild(li);
    });
  }
  function savePattern() {
    var arr = readSaved().filter(function (x) { return !(x.p === state.pattern && x.f === state.flags); });
    arr.unshift({ p: state.pattern, f: state.flags, r: state.replacement });
    arr = arr.slice(0, 6);
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(arr)); toast("Pattern saved in this browser"); } catch (e) { toast("Could not save in this browser"); }
    renderSaved();
  }

  /* ---------- PNG pattern reference card ---------- */
  function drawCard() {
    var c = document.createElement("canvas");
    c.width = 1200; c.height = 630;
    var g = c.getContext("2d");
    var res = lastResult || E.runMatches(state.pattern, state.flags, state.text);
    var tokenCount = E.explain(state.pattern, state.flags).tokenCount;
    g.fillStyle = "#E6F3F3"; g.fillRect(0, 0, 1200, 630);
    g.strokeStyle = "rgba(11,79,84,0.06)"; g.lineWidth = 1;
    for (var x = 0; x <= 1200; x += 24) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, 630); g.stroke(); }
    g.fillStyle = "#FFFFFF"; g.fillRect(48, 48, 1104, 534);
    g.fillStyle = "#0B4F54"; g.fillRect(48, 48, 1104, 10);
    g.strokeStyle = "#BFD6D6"; g.lineWidth = 2; g.strokeRect(48, 48, 1104, 534);

    g.fillStyle = "#0B4F54"; g.font = '800 40px "Epilogue", sans-serif'; g.textAlign = "left";
    g.fillText("Slashloom", 88, 118);
    g.fillStyle = "#456064"; g.font = '500 24px "Be Vietnam Pro", sans-serif';
    var brandW = g.measureText("Slashloom").width;
    g.fillStyle = "#D94E28"; g.fillRect(88 + brandW + 18, 96, 3, 26);
    g.fillStyle = "#456064";
    g.fillText("Pattern Reference Card", 88 + brandW + 34, 116);

    // pattern between coral slashes
    var pat = state.pattern || "(empty)";
    var size = 52;
    g.font = '500 ' + size + 'px "Roboto Mono", monospace';
    while (g.measureText(pat).width > 860 && size > 22) { size -= 2; g.font = '500 ' + size + 'px "Roboto Mono", monospace'; }
    var lines = [];
    if (g.measureText(pat).width > 860) {
      var cur = "";
      for (var i = 0; i < pat.length; i++) {
        if (g.measureText(cur + pat[i]).width > 860 && cur) { lines.push(cur); cur = ""; }
        cur += pat[i];
      }
      if (cur) lines.push(cur);
      lines = lines.slice(0, 3);
    } else lines = [pat];
    g.fillStyle = "#F7FCFC"; g.fillRect(88, 150, 1024, 190);
    g.strokeStyle = "#BFD6D6"; g.strokeRect(88, 150, 1024, 190);
    g.fillStyle = "#D94E28"; g.font = '600 84px "Roboto Mono", monospace';
    g.fillText("/", 104, 272);
    g.fillStyle = "#102326"; g.font = '500 ' + size + 'px "Roboto Mono", monospace';
    var lh = size + 8;
    var y0 = 245 - ((lines.length - 1) * lh) / 2 + size * 0.35;
    lines.forEach(function (ln, k) { g.fillText(ln, 160, y0 + k * lh); });
    var endX = 160 + Math.max.apply(null, lines.map(function (ln) { return g.measureText(ln).width; }));
    g.fillStyle = "#D94E28"; g.font = '600 84px "Roboto Mono", monospace';
    var slashX = Math.min(endX + 10, 1000);
    g.fillText("/", slashX, 272);
    g.fillStyle = "#0B4F54"; g.font = '600 40px "Roboto Mono", monospace';
    g.fillText(state.flags || "", slashX + 44, 266);

    // stats tiles
    var tiles = [
      ["Flags", state.flags ? state.flags.split("").join(" ") : "none"],
      ["Tokens", String(tokenCount)],
      ["Matches", res.ok ? String(res.matches.length) + (res.truncated ? "+" : "") : "invalid"],
      ["Capture groups", res.ok ? String(res.groupCount) : "–"]
    ];
    tiles.forEach(function (t, k) {
      var tx = 88 + k * 260;
      g.fillStyle = k % 2 ? "#FEF3C7" : "#CCFBF1";
      g.fillRect(tx, 372, 244, 112);
      g.fillStyle = "#456064"; g.font = '600 20px "Be Vietnam Pro", sans-serif';
      g.fillText(t[0], tx + 18, 406);
      g.fillStyle = "#102326"; g.font = '600 40px "Roboto Mono", monospace';
      g.fillText(t[1], tx + 18, 460);
    });
    g.fillStyle = "#456064"; g.font = '500 20px "Be Vietnam Pro", sans-serif';
    g.fillText("Pattern, flags, and counts only. Test strings are never included.", 88, 540);
    g.textAlign = "right"; g.fillStyle = "#0B4F54"; g.font = '600 22px "Be Vietnam Pro", sans-serif';
    g.fillText("slashloom.vercel.app", 1112, 540);
    return c;
  }
  function exportCard() {
    var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    ready.then(function () {
      drawCard().toBlob(function (blob) {
        if (!blob) { toast("Could not create the PNG"); return; }
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url; a.download = "slashloom-pattern-card.png";
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        toast("Pattern Reference Card downloaded");
      }, "image/png");
    });
  }

  /* ---------- events ---------- */
  patternInput.addEventListener("input", function () { state.pattern = patternInput.value; update(); });
  textInput.addEventListener("input", function () { state.text = textInput.value; update(); });
  if (replInput) replInput.addEventListener("input", function () { state.replacement = replInput.value; renderReplace(); });
  document.querySelectorAll(".flag").forEach(function (b) {
    b.addEventListener("click", function () {
      var f = b.getAttribute("data-flag");
      state.flags = state.flags.indexOf(f) !== -1 ? state.flags.replace(f, "") : E.normalizeFlags(state.flags + f);
      syncFlags(); update();
    });
  });
  function on(id, fn) { var n = $(id); if (n) n.addEventListener("click", fn); }
  on("btn-primary", function () {
    if (mode === "replace") {
      var r = E.replaceAll(state.pattern, state.flags, state.text, state.replacement);
      copyText(r.output, "Replaced output copied");
    } else if (mode === "code") {
      copyText(E.generateCode(state.pattern, state.flags)[codeLang], "Code copied");
    } else {
      copyText(E.generateCode(state.pattern, state.flags).literal, "Regex copied");
    }
  });
  on("btn-copy-js", function () { copyText(E.generateCode(state.pattern, state.flags).js, "JavaScript copied"); });
  on("btn-copy-py", function () { copyText(E.generateCode(state.pattern, state.flags).python, "Python copied"); });
  on("btn-sample", function () {
    state.pattern = preset.pattern; state.flags = preset.flags; state.text = preset.text; state.replacement = preset.replacement;
    patternInput.value = state.pattern; textInput.value = state.text; if (replInput) replInput.value = state.replacement;
    syncFlags(); update(); toast("Sample restored");
  });
  on("btn-share", function () {
    var url = shareUrl();
    history.replaceState(null, "", url);
    copyText(url, "Pattern link copied (test string not included)");
  });
  on("btn-png", exportCard);
  on("btn-save", savePattern);
  on("btn-copy-regex-2", function () { copyText(E.generateCode(state.pattern, state.flags).literal, "Regex copied"); });
  on("btn-copy-replaced", function () { var r = E.replaceAll(state.pattern, state.flags, state.text, state.replacement); copyText(r.output, "Replaced output copied"); });
  on("btn-copy-code", function () { copyText(E.generateCode(state.pattern, state.flags)[codeLang], "Code copied"); });
  document.querySelectorAll(".code-tabs .tab").forEach(function (b) {
    b.addEventListener("click", function () { codeLang = b.getAttribute("data-lang"); renderCode(); });
  });
  document.querySelectorAll(".token-btn").forEach(function (b) {
    b.addEventListener("click", function () {
      var tok = b.getAttribute("data-token");
      var s = patternInput.selectionStart == null ? patternInput.value.length : patternInput.selectionStart;
      var e = patternInput.selectionEnd == null ? s : patternInput.selectionEnd;
      var v = patternInput.value;
      patternInput.value = v.slice(0, s) + tok + v.slice(e);
      state.pattern = patternInput.value;
      var caret = s + tok.length - (b.getAttribute("data-caret") ? parseInt(b.getAttribute("data-caret"), 10) : 0);
      patternInput.focus();
      try { patternInput.setSelectionRange(caret, caret); } catch (err) { /* ignore */ }
      update();
    });
  });

  var menuBtn = $("menu-toggle");
  var drawer = $("mobile-drawer");
  if (menuBtn && drawer) {
    menuBtn.addEventListener("click", function () {
      var open = drawer.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      menuBtn.textContent = open ? "Close" : "Menu";
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && drawer.classList.contains("open")) { drawer.classList.remove("open"); menuBtn.setAttribute("aria-expanded", "false"); menuBtn.textContent = "Menu"; menuBtn.focus(); }
    });
  }
  window.addEventListener("hashchange", function () { applyHash(); update(); });

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); });
  }

  /* ---------- init (never writes localStorage) ---------- */
  patternInput.value = state.pattern;
  textInput.value = state.text;
  if (replInput) replInput.value = state.replacement;
  applyHash();
  syncFlags();
  update();
  renderSaved();
})();
