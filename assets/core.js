/* =====================================================================
   CORE: player sign-in, scores, page chrome, sound, helpers
   ===================================================================== */
(function () {
  const CFG = window.CYBER_CONFIG || { SCORE_URL: "", SECTIONS: ["Section A"] };
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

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
        <div style="font-family:var(--dos);font-size:72px;line-height:1">${score}<span class="dim" style="font-size:30px"> / ${max}</span></div>
        <div class="amber" style="font-family:var(--dos);font-size:30px;margin:6px 0">RANK: ${rank}</div>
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
  function mountChrome(o) {
    o = o || {};
    const bar = el("nav", { class: "topbar" });
    bar.innerHTML = `<a class="brand" href="${o.home || "index.html"}" title="Main menu">C:\\CYBER\\UNIT3&gt;</a>
      <span>${esc(o.title || "")}</span><span class="grow"></span>
      <button id="cy-who" class="who" title="Change player"></button>
      <button id="cy-mute" title="Sound on/off"></button>
      <a href="${o.home || "index.html"}">ESC=MENU</a>`;
    document.body.prepend(bar);
    const bot = el("div", { class: "botbar" });
    bot.innerHTML = (o.keys || [["ESC", "Menu"], ["F2", "Notes"], ["F9", "Hall of Fame"]]).map(k => `<span><b>${k[0]}</b>${k[1]}</span>`).join("") + `<span style="margin-left:auto">${esc(CFG.COURSE)} // UNIT 3: SECURING NETWORKS</span>`;
    document.body.appendChild(bot);
    paintWho();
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

  window.CY = { ONE, CFG, LS, GAMES, RANKS, rankFor, esc, norm, shuffle, sample, lev, close, $, $$, el, beep, player, ensurePlayer, loginModal, submitScore, fetchBoard, gameOver, mountChrome, typeLines, localBest };
})();
