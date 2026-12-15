/* =====================================================================
   CORE: player sign-in, scores, page chrome, sound, helpers
   ===================================================================== */
(function () {
  // Site version: bump on every update (shown in the top bar, the menu and C:\CYBER).
  // ALSO change "?v=..." on every <script>/<link> tag in the HTML pages so browsers fetch the new files.
  const VERSION = "3.1";
  const CFG = window.CYBER_CONFIG || { SCORE_URL: "", SECTIONS: ["Section A"] };
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  // ---------- colour themes: GREEN · ORANGE · LIGHT (saved per browser) ----------
  const THEMES = [["green", "GREEN"], ["orange", "ORANGE"], ["blue", "BLUE"], ["light", "LIGHT"], ["lightblue", "LIGHT BLUE"]];
  const themeNow = () => { const t = LS.get("cy_theme", "green"); return THEMES.some(x => x[0] === t) ? t : "green"; };
  function applyTheme(t) { document.documentElement.setAttribute("data-theme", t); }
  applyTheme(themeNow());   // runs in <head>, before the page is drawn: no flash
  function setTheme(t) { if (!THEMES.some(x => x[0] === t)) return; LS.set("cy_theme", t); applyTheme(t); paintTheme(); beep("ok"); }
  function cycleTheme() { const i = THEMES.findIndex(x => x[0] === themeNow()); setTheme(THEMES[(i + 1) % THEMES.length][0]); }
  function paintTheme() { const s = document.getElementById("cy-theme"); if (s) s.value = themeNow(); }

  // ---------- games registry (unit 3) ----------
  const GAMES = {
    deepscan: { name: "DEEP SCAN", file: "deepscan.html", max: 700, blurb: "Krillion-style: the deeper the answer, the higher the rank" },
    cryptic:  { name: "CRYPTIC.SYS", file: "cryptic.html", max: 600, blurb: "Minute-cryptic clues hiding Unit 3 terms" },
    passwd:   { name: "PASSWD.EXE", file: "passwd.html", max: 600, blurb: "Wordle-style: crack the hidden term" },
    patch:    { name: "PATCH.EXE", file: "patch.html", max: 800, blurb: "Restore the missing bytes in each definition" },
    firewall: { name: "FIREWALL.EXE", file: "firewall.html", max: 900, blurb: "Read and write ACL rules, then fire test packets" },
    hunt:     { name: "THREAT_HUNT", file: "hunt.html", max: 900, blurb: "Find the IoC in real-looking logs" },
    netmap:   { name: "NETMAP", file: "netmap.html", max: 400, blurb: "Place firewalls, DMZs and sensors on the network" },
    nightshift:{ name: "NIGHTSHIFT", file: "nightshift.html", max: 1000, blurb: "Text adventure: survive one night in the NOC" }
  };

  const RANKS = [
    { min: 0,  name: "ENTHUSIAST" },
    { min: 20, name: "SCRIPT KIDDIE" },
    { min: 40, name: "DOS COWBOY" },
    { min: 60, name: "NETRUNNER" },
    { min: 80, name: "ELITE HACKER" }
  ];
  function rankFor(pct) { let r = RANKS[0]; RANKS.forEach(x => { if (pct >= x.min) r = x; }); return r.name; }

  // ---------- helpers ----------
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = s => String(s || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sample = (a, n) => shuffle(a).slice(0, n);
  function lev(a, b) {
    if (a === b) return 0; const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  // fuzzy equality for typed answers
  function close(input, target) {
    const a = norm(input), b = norm(target);
    if (!a || !b) return false;
    if (a === b) return true;
    const tol = b.length >= 9 ? 2 : b.length >= 5 ? 1 : 0;
    return lev(a, b) <= tol;
  }
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const el = (tag, attrs, html) => { const e = document.createElement(tag); if (attrs) Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); if (html != null) e.innerHTML = html; return e; };

  // ---------- sound ----------
  let actx = null;
  function beep(kind) {
    if (LS.get("cy_mute", false)) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const seq = { ok: [[880, .06], [1320, .09]], bad: [[220, .12], [160, .16]], key: [[1400, .012]], win: [[660, .07], [880, .07], [1100, .07], [1320, .14]], tick: [[1000, .02]] }[kind] || [[700, .05]];
      let t = actx.currentTime;
      seq.forEach(([f, d]) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = "square"; o.frequency.value = f; g.gain.value = .035;
        o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + d); t += d + .015;
      });
    } catch (e) {}
  }

  // ---------- player ----------
  function cleanName(n) { return String(n || "").replace(/[^A-Za-zÀ-ÿ' \-]/g, "").replace(/\s+/g, " ").trim().slice(0, 28).replace(/\b\w/g, c => c.toUpperCase()); }
  const ONE = CFG.SECTIONS.length <= 1;
  function player() { const p = LS.get("cy_player", null); if (!p || !p.name) return null; if (ONE) p.section = CFG.SECTIONS[0] || "Class"; return p.section ? p : null; }
  const tagOf = p => ONE ? "" : ` [${p.section}]`;
  const waiters = []; // games waiting for someone to log in
  function loginModal(force) {
    return new Promise(resolve => {
      const cur = player();
      if (cur && !force) return resolve(cur);
      if (document.getElementById("lg-name")) { if (!force) waiters.push(resolve); return; }
      const bg = el("div", { class: "modal-bg" });
      const opts = CFG.SECTIONS.map(s => `<option ${cur && cur.section === s ? "selected" : ""}>${esc(s)}</option>`).join("");
      bg.innerHTML = `<div class="win modal shadow" style="position:relative"><div class="title">LOGIN.EXE</div>
        <button id="lg-close" class="btn sm ghost" title="Close (Esc)" aria-label="Close" style="position:absolute;top:-16px;right:14px;margin:0;background:var(--bg);border-color:var(--g)">X</button>
        <p class="dim small mt0">Identify yourself, operator. Your name appears on the Hall of Fame.</p>
        <label for="lg-name">FIRST + LAST NAME</label>
        <input id="lg-name" type="text" autocomplete="off" maxlength="28" style="width:100%" value="${cur ? esc(cur.name) : ""}" placeholder="e.g. Juan Arias">
        <div style="${CFG.SECTIONS.length > 1 ? "" : "display:none"}"><label for="lg-sec">SECTION</label>
        <select id="lg-sec" style="width:100%">${opts}</select></div>
        <p id="lg-err" class="bad small"></p>
        <button class="btn primary" id="lg-go">LOG IN</button>
        <button class="btn ghost" id="lg-x">CANCEL</button></div>`;
      document.body.appendChild(bg);
      const inp = $("#lg-name", bg); inp.focus();
      const go = () => {
        const name = cleanName(inp.value);
        if (name.split(" ").filter(Boolean).length < 2) { $("#lg-err", bg).textContent = "ACCESS DENIED: type your first AND last name."; beep("bad"); return; }
        const p = { name, section: $("#lg-sec", bg).value };
        LS.set("cy_player", p); bg.remove(); beep("ok"); paintWho(); resolve(p); waiters.splice(0).forEach(w => w(p));
      };
      $("#lg-go", bg).onclick = go;
      inp.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
      // closing without logging in: a game that needed a login simply waits until the player logs in later
      const close = () => { bg.remove(); beep("key"); if (cur || force) resolve(cur); else waiters.push(resolve); };
      $("#lg-x", bg).onclick = close; $("#lg-close", bg).onclick = close;
      bg.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); close(); } });
      bg.addEventListener("mousedown", e => { if (e.target === bg) close(); });
    });
  }
  const ensurePlayer = () => loginModal(false);

  // ---------- scores ----------
  function localBest(game) { const b = LS.get("cy_best", {}); return b[game] || 0; }
  async function submitScore(game, score) {
    const p = player() || await ensurePlayer();
    score = Math.max(0, Math.round(score));
    const best = LS.get("cy_best", {}); const prev = best[game] || 0;
    if (score > prev) { best[game] = score; LS.set("cy_best", best); }
    const local = LS.get("cy_scores", []); local.push({ name: p.name, section: p.section, game, score, ts: Date.now() }); LS.set("cy_scores", local.slice(-300));
    if (!CFG.SCORE_URL) return { ok: true, remote: false, newBest: score > prev, prev };
    const body = JSON.stringify({ action: "submit", unit: "U3", name: p.name, section: p.section, game, score });
    try {
      const r = await fetch(CFG.SCORE_URL, { method: "POST", body });
      const j = await r.json().catch(() => ({ ok: true }));
      return { ok: j.ok !== false, remote: true, newBest: score > prev, prev };
    } catch (e) {
      try { await fetch(CFG.SCORE_URL, { method: "POST", mode: "no-cors", body }); return { ok: true, remote: true, newBest: score > prev, prev }; }
      catch (e2) { return { ok: false, remote: false, newBest: score > prev, prev }; }
    }
  }
  async function fetchBoard() {
    if (CFG.SCORE_URL) {
      try {
        const r = await fetch(CFG.SCORE_URL + (CFG.SCORE_URL.includes("?") ? "&" : "?") + "action=board&unit=U3&t=" + Date.now());
        const j = await r.json();
        if (j && j.rows) return { remote: true, rows: j.rows };
      } catch (e) {}
    }
    // local fallback: best per name/section/game in this browser
    const m = {};
    LS.get("cy_scores", []).forEach(s => {
      const k = s.name + "|" + s.section + "|" + s.game;
      if (!m[k]) m[k] = { name: s.name, section: s.section, game: s.game, best: 0, plays: 0 };
      m[k].best = Math.max(m[k].best, s.score); m[k].plays++;
    });
    return { remote: false, rows: Object.values(m) };
  }

  // ---------- game over modal ----------
  async function gameOver(game, score, opts) {
    opts = opts || {};
    const g = GAMES[game]; const max = g ? g.max : 100;
    const pct = Math.round(100 * score / max);
    const rank = rankFor(pct);
    beep(pct >= 60 ? "win" : "ok");
    const bg = el("div", { class: "modal-bg" });
    bg.innerHTML = `<div class="win modal shadow"><div class="title">SESSION COMPLETE</div>
      <div class="center">
        <div class="dim">FINAL SCORE</div>
        <div style="font-family:var(--dos);font-size-adjust:none;font-size:72px;line-height:1">${score}<span class="dim" style="font-size:30px"> / ${max}</span></div>
        <div class="amber" style="font-family:var(--dos);font-size-adjust:none;font-size:30px;margin:6px 0">RANK: ${rank}</div>
        ${opts.extra || ""}
        <p id="go-status" class="dim small">Uploading to Hall of Fame<span class="cursor"></span></p>
        <button class="btn primary" id="go-again">PLAY AGAIN</button>
        <a class="btn" href="scores.html">HALL OF FAME</a>
        <a class="btn ghost" href="index.html">MENU</a>
      </div></div>`;
    document.body.appendChild(bg);
    $("#go-again", bg).onclick = () => { bg.remove(); if (opts.again) opts.again(); else location.reload(); };
    const res = await submitScore(game, score);
    const st = $("#go-status", bg);
    if (!res.remote) st.innerHTML = res.ok ? `Saved on this device${res.newBest ? " — <span class='amber'>NEW PERSONAL BEST</span>" : ` (best: ${Math.max(res.prev, score)})`}. <span class="dim">Class board not connected yet.</span>` : "Could not save score.";
    else st.innerHTML = res.ok ? `Uploaded as <b class="hi">${esc(player().name)}</b>${esc(tagOf(player()))}${res.newBest ? " — <span class='amber'>NEW PERSONAL BEST</span>" : ""}` : "<span class='bad'>Upload failed — check your connection.</span>";
  }

  // ---------- chrome ----------
  function paintWho() {
    const w = $("#cy-who"); if (!w) return;
    const p = player(); w.textContent = p ? `▣ ${p.name}${tagOf(p)}` : "▣ LOG IN";
  }
  // ---------- BIOS-style keyboard navigation ----------
  // Arrow keys move a highlight to the nearest selectable thing in that direction; ENTER selects it.
  const NAV_EXTRA = "#log div, .slot, #card, [data-kbd]"; // clickable non-buttons that should be reachable
  function navCandidates() {
    const scope = document.querySelector(".modal-bg") || document;
    $$(NAV_EXTRA, scope).forEach(e => { if (!e.hasAttribute("tabindex")) e.setAttribute("tabindex", "0"); });
    return $$('a[href], button:not([disabled]), input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea, [tabindex="0"]', scope)
      .filter(e => { if (e.closest(".hidden")) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; });
  }
  function kbFocus(e) {
    $$(".kb-focus").forEach(x => x.classList.remove("kb-focus"));
    e.classList.add("kb-focus"); e.focus({ preventScroll: true });
    e.scrollIntoView({ block: "nearest", inline: "nearest" });
    e.addEventListener("blur", () => e.classList.remove("kb-focus"), { once: true });
    beep("key");
  }
  function navMove(dir) {
    const c = navCandidates(); if (!c.length) return;
    const cur = document.activeElement;
    if (!c.includes(cur)) {   // nothing selected yet: start at the first item visible on screen
      const vis = c.find(e => { const r = e.getBoundingClientRect(); return r.top >= 40 && r.bottom <= innerHeight; });
      return kbFocus(vis || c[0]);
    }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestS = Infinity;
    c.forEach(e => {
      if (e === cur) return;
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      let along, ortho, overlap;
      if (dir === "down")  { if (r.top < a.bottom - 4 && y <= ay + 2) return; along = y - ay; ortho = Math.abs(x - ax); overlap = r.left < a.right && r.right > a.left; }
      if (dir === "up")    { if (r.bottom > a.top + 4 && y >= ay - 2) return; along = ay - y; ortho = Math.abs(x - ax); overlap = r.left < a.right && r.right > a.left; }
      if (dir === "right") { if (r.left < a.right - 4 && x <= ax + 2) return; along = x - ax; ortho = Math.abs(y - ay); overlap = r.top < a.bottom && r.bottom > a.top; }
      if (dir === "left")  { if (r.right > a.left + 4 && x >= ax - 2) return; along = ax - x; ortho = Math.abs(y - ay); overlap = r.top < a.bottom && r.bottom > a.top; }
      if (along <= 0) return;
      const s = along + ortho * (overlap ? 0.3 : 2.5);
      if (s < bestS) { bestS = s; best = e; }
    });
    if (best) kbFocus(best);
  }
  function keyHelp() {
    if (document.querySelector(".modal-bg")) return;
    const bg = el("div", { class: "modal-bg" });
    bg.innerHTML = `<div class="win modal shadow"><div class="title">KEYS.HLP</div>
      <table class="dos"><tr><th>KEY</th><th>ACTION</th></tr>
      <tr><td><kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd></td><td>Move the highlight</td></tr>
      <tr><td><kbd>ENTER</kbd></td><td>Select / press the highlighted item</td></tr>
      <tr><td><kbd>SPACE</kbd></td><td>Tick a checkbox · flip a flashcard</td></tr>
      <tr><td><kbd>TAB</kbd></td><td>Jump to the next item in order</td></tr>
      <tr><td><kbd>↑</kbd> / <kbd>↓</kbd> in a text box</td><td>Leave the text box</td></tr>
      <tr><td><kbd>ESC</kbd></td><td>Back to the main menu · close a window</td></tr>
      <tr><td><kbd>◐</kbd> menu in the top bar</td><td>Colours: green · orange · blue · light · light blue</td></tr>
      <tr><td><kbd>F2</kbd></td><td>Study notes (MANUAL.TXT)</td></tr>
      <tr><td><kbd>F9</kbd></td><td>Hall of Fame</td></tr>
      <tr><td><kbd>F1</kbd> or <kbd>?</kbd></td><td>This help</td></tr></table>
      <button class="btn primary" id="kh-x">OK</button></div>`;
    document.body.appendChild(bg);
    const x = $("#kh-x", bg); x.focus();
    const close = () => bg.remove();
    x.onclick = close; bg.addEventListener("mousedown", e => { if (e.target === bg) close(); });
    bg.addEventListener("keydown", e => { if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); close(); } });
  }
  function initKeyNav() {
    document.addEventListener("keydown", e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target, tag = t.tagName;
      const dirs = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
      if (dirs[e.key]) {
        if (t.closest && t.closest("[data-nokbd]")) return;              // e.g. the NIGHTSHIFT terminal
        if (tag === "TEXTAREA") return;                                  // let students move inside their writing
        if (tag === "INPUT" && /text|search/.test(t.type) && (e.key === "ArrowLeft" || e.key === "ArrowRight")) return;
        if (e.defaultPrevented) return;                                  // a game already used this key
        e.preventDefault(); navMove(dirs[e.key]); return;
      }
      if (e.key === "Enter" && !e.defaultPrevented && t.matches && t.matches('[tabindex="0"]:not(a):not(button):not(input), input[type=checkbox]')) { e.preventDefault(); t.click(); return; }
      if ((e.key === "F1" || (e.key === "?" && !/INPUT|TEXTAREA/.test(tag)))) { e.preventDefault(); keyHelp(); }
    });
    document.addEventListener("mousedown", () => $$(".kb-focus").forEach(x => x.classList.remove("kb-focus")));
  }

  function mountChrome(o) {
    o = o || {};
    const head = el("header", { class: "chrome" });
    const bar = el("nav", { class: "topbar" });
    bar.innerHTML = `<a class="brand" href="${o.home || "index.html"}" title="Main menu">C:\\CYBER\\UNIT3&gt;</a>
      <span>${esc(o.title || "")}</span><span class="grow ver">UNIT 3 · v${VERSION}</span>
      <button id="cy-who" class="who" title="Change player"></button>
      <label class="themepick" title="Colour theme">◐ <select id="cy-theme" aria-label="Colour theme">${THEMES.map(t => `<option value="${t[0]}">${t[1]}</option>`).join("")}</select></label>
      <button id="cy-mute" title="Sound on/off"></button>
      <a href="${o.home || "index.html"}">ESC=MENU</a>`;
    const keys = o.keys || [["↑↓←→", "Move"], ["ENTER", "Select"]].concat(o.extraKeys || [], (o.noEsc ? [] : [["ESC", "Menu"]]).concat([["F1", "Keys"], ["F2", "Notes"], ["F9", "Hall of Fame"]]));
    const kb = el("div", { class: "keybar" });
    kb.innerHTML = keys.map(k => `<span><b>${k[0]}</b>${k[1]}</span>`).join("");
    head.appendChild(bar); head.appendChild(kb);
    document.body.prepend(head);
    initKeyNav();
    paintWho(); paintTheme();
    $("#cy-theme").onchange = e => { setTheme(e.target.value); e.target.blur(); };
    $("#cy-who").onclick = () => loginModal(true);
    const mb = $("#cy-mute");
    const pm = () => mb.textContent = LS.get("cy_mute", false) ? "♪ OFF" : "♪ ON";
    pm(); mb.onclick = () => { LS.set("cy_mute", !LS.get("cy_mute", false)); pm(); beep("ok"); };
    document.addEventListener("keydown", e => {
      if (e.target.matches("input,textarea,select") && e.key !== "Escape") return;
      if (e.key === "Escape" && !document.querySelector(".modal-bg") && !o.noEsc) location.href = o.home || "index.html";
      if (e.key === "F2") { e.preventDefault(); location.href = "notes.html"; }
      if (e.key === "F9") { e.preventDefault(); location.href = "scores.html"; }
    });
  }

  // typewriter helper
  function typeLines(target, lines, speed, done) {
    let i = 0, j = 0, skip = false;
    const sk = () => { skip = true; };
    document.addEventListener("keydown", sk, { once: true }); target.addEventListener("click", sk, { once: true });
    (function step() {
      if (skip) { target.innerHTML = lines.join("\n"); return done && done(); }
      if (i >= lines.length) return done && done();
      const line = lines[i];
      if (j <= line.length) { target.innerHTML = lines.slice(0, i).join("\n") + (i ? "\n" : "") + line.slice(0, j) + '<span class="cursor"></span>'; j += 2; setTimeout(step, speed); }
      else { i++; j = 0; setTimeout(step, speed * 4); }
    })();
  }

  window.CY = { setTheme, cycleTheme, VERSION, ONE, CFG, LS, GAMES, RANKS, rankFor, esc, norm, shuffle, sample, lev, close, $, $$, el, beep, player, ensurePlayer, loginModal, submitScore, fetchBoard, gameOver, mountChrome, typeLines, localBest };
})();
