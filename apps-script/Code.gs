/**
 * AP CYBERSECURITY — HALL OF FAME BACKEND
 * Google Apps Script bound to the "AP Cyber Scores" spreadsheet.
 * Deploy as a Web App: Execute as = Me · Who has access = Anyone.
 *
 * Sheet "Scores" columns: Timestamp | Unit | Name | Section | Game | Score | Hidden
 * To remove a fake/rude entry: type TRUE in its "Hidden" column (or delete the row).
 */

// Highest possible score per game. Anything above is rejected.
var MAX = {
  U3: { deepscan: 700, cryptic: 600, passwd: 600, patch: 800, firewall: 900, hunt: 900, netmap: 400, nightshift: 1000 }
};
var SHEET = "Scores";

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET);
  if (!sh) {                       // first run: use / rename the first tab
    sh = ss.getSheets()[0];
    sh.setName(SHEET);
  }
  if (sh.getLastRow() === 0 || sh.getRange(1, 1).getValue() !== "Timestamp") {
    sh.insertRowBefore(1);
    sh.getRange(1, 1, 1, 7).setValues([["Timestamp", "Unit", "Name", "Section", "Game", "Score", "Hidden"]]);
  }
  sh.setFrozenRows(1);
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    var unit = String(d.unit || "");
    var game = String(d.game || "");
    var name = String(d.name || "").replace(/[^A-Za-zÀ-ÿ' \-]/g, "").replace(/\s+/g, " ").trim().slice(0, 28);
    var section = String(d.section || "").slice(0, 30);
    var score = Math.round(Number(d.score));

    if (!MAX[unit] || !(game in MAX[unit])) return json_({ ok: false, error: "unknown game" });
    if (!name || name.split(" ").length < 2) return json_({ ok: false, error: "bad name" });
    if (!(score >= 0 && score <= MAX[unit][game])) return json_({ ok: false, error: "bad score" });

    // simple flood protection: 1 submission per player per game every 15 s
    var cache = CacheService.getScriptCache();
    var key = (unit + name + section + game).replace(/\W/g, "").slice(0, 200);
    if (cache.get(key)) return json_({ ok: false, error: "too fast" });
    cache.put(key, "1", 15);

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try { sheet_().appendRow([new Date(), unit, name, section, game, score, ""]); }
    finally { lock.releaseLock(); }
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action !== "board") return json_({ ok: true, msg: "AP Cyber scoreboard is running." });
  var unit = p.unit || "U3";
  var data = sheet_().getDataRange().getValues();
  var best = {};
  for (var i = 1; i < data.length; i++) {
    var r = data[i];
    if (r[1] !== unit || r[6] === true || String(r[6]).toUpperCase() === "TRUE") continue;
    var k = r[2] + "|" + r[3] + "|" + r[4];
    if (!best[k]) best[k] = { name: r[2], section: r[3], game: r[4], best: 0, plays: 0 };
    best[k].best = Math.max(best[k].best, Number(r[5]) || 0);
    best[k].plays++;
  }
  var rows = Object.keys(best).map(function (k) { return best[k]; });
  return json_({ ok: true, rows: rows });
}

/** Run once from the editor to create the sheet + check permissions. */
function setup() { sheet_(); }
