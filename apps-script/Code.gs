/**
 * Gabs' birthday — Google Apps Script backend.
 * Paste this whole file into Extensions > Apps Script of your Google Sheet.
 * See SETUP.md for the step-by-step.
 *
 * Tabs it creates on first use: RSVP, Notes, Songs, Gifts.
 * The site can read Notes, Songs and Gifts (taken or not). RSVP answers
 * are never sent back to the site, only you see them in the Sheet.
 */

// true = new notes stay hidden until you type TRUE in the "approved" column.
var MODERATE_NOTES = false;

// reCAPTCHA: put your SECRET key in Project Settings > Script Properties
// as RECAPTCHA_SECRET (never in this file or on the site). When it is set,
// every form submission must pass the "I'm not a robot" check.

var SHEETS = {
  rsvp:  ["time", "name", "attending", "guests", "note", "lang", "guest"],
  note:  ["time", "name", "message", "approved", "lang"],
  song:  ["time", "name", "title", "artist", "key", "lang"],
  gift:  ["time", "giftId", "name", "lang"]
};
var TAB_NAMES = { rsvp: "RSVP", note: "Notes", song: "Songs", gift: "Gifts" };
var MAX = { name: 80, note: 500, message: 400, title: 100, artist: 100, giftId: 40 };

function doGet(e) {
  var kind = (e.parameter.kind || "").toLowerCase();
  if (e.parameter.action !== "list" || ["note", "song", "gift"].indexOf(kind) < 0) {
    return json({ ok: false, error: "bad_request" });
  }
  var rows = readRows(kind);
  var items;
  if (kind === "note") {
    items = rows.filter(function (r) { return r.approved === true || String(r.approved).toUpperCase() === "TRUE"; })
                .map(function (r) { return { name: r.name, message: r.message }; });
  } else if (kind === "song") {
    items = rows.map(function (r) { return { name: r.name, title: r.title, artist: r.artist }; });
  } else {
    items = rows.map(function (r) { return { giftId: r.giftId }; });
  }
  return json({ ok: true, items: items });
}

function doPost(e) {
  // Always answer with JSON, even when something breaks, so the site can
  // show a clear message instead of waiting on Google's error page.
  try {
    return handlePost(e);
  } catch (err) {
    console.error(err);
    return json({ ok: false, error: "server" });
  }
}

function handlePost(e) {
  var data;
  try { data = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: "bad_json" }); }
  var kind = String(data.kind || "");
  if (!SHEETS[kind]) return json({ ok: false, error: "bad_kind" });

  // The site retries when the connection drops. Each submission carries an
  // id (sid); if we already saved it, just say ok again instead of adding
  // a second row.
  var sid = clean(data.sid, 40).replace(/[^a-z0-9]/gi, "");
  var cache = CacheService.getScriptCache();
  var sidKey = sid ? "sid_" + sid : "";
  if (sidKey && cache.get(sidKey)) return json(JSON.parse(cache.get(sidKey)));

  if (!captchaOk(data.captcha)) return json({ ok: false, error: "captcha" });

  // Wait up to 20 s for other guests' submissions to finish. If it's still
  // busy, answer "busy" (the old waitLock threw an error page instead).
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json({ ok: false, error: "busy" });
  try {
    if (sidKey && cache.get(sidKey)) return json(JSON.parse(cache.get(sidKey)));
    var result = save(kind, data);
    if (sidKey && result.ok) cache.put(sidKey, JSON.stringify(result), 21600); // 6 hours
    return json(result);
  } finally {
    lock.releaseLock();
  }
}

function save(kind, data) {
  var name = clean(data.name, MAX.name);
  var lang = data.lang === "es" ? "es" : "en";
  var now = new Date();

  if (kind === "rsvp") {
    if (!name || ["yes", "no"].indexOf(data.attending) < 0) return { ok: false, error: "missing" };
    var guests = Math.max(0, Math.min(10, parseInt(data.guests, 10) || 0));
    append(kind, [now, name, data.attending, data.attending === "yes" ? guests : 0, clean(data.note, MAX.note), lang, clean(data.guest, 40)]);
    return { ok: true };
  }

  if (kind === "note") {
    var message = clean(data.message, MAX.message);
    if (!name || !message) return { ok: false, error: "missing" };
    append(kind, [now, name, message, !MODERATE_NOTES, lang]);
    return { ok: true, approved: !MODERATE_NOTES };
  }

  if (kind === "song") {
    var title = clean(data.title, MAX.title), artist = clean(data.artist, MAX.artist);
    if (!name || !title || !artist) return { ok: false, error: "missing" };
    // One per person: by personal guest code when the link has ?g=..., otherwise by name.
    var key = normalize(data.guest || name);
    var dup = readRows("song").some(function (r) { return r.key === key; });
    if (dup) return { ok: false, error: "duplicate" };
    append(kind, [now, name, title, artist, key, lang]);
    return { ok: true };
  }

  if (kind === "gift") {
    var giftId = clean(data.giftId, MAX.giftId);
    if (!name || !giftId) return { ok: false, error: "missing" };
    var taken = readRows("gift").some(function (r) { return r.giftId === giftId; });
    if (taken) return { ok: false, error: "taken" };
    append(kind, [now, giftId, name, lang]);
    return { ok: true };
  }
  return { ok: false, error: "unknown" };
}

/* ---------- helpers ---------- */
function captchaOk(token) {
  var secret = PropertiesService.getScriptProperties().getProperty("RECAPTCHA_SECRET");
  if (!secret) return true; // captcha not set up yet
  if (!token) return false;
  try {
    var res = UrlFetchApp.fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "post", payload: { secret: secret, response: String(token) }, muteHttpExceptions: true
    });
    return JSON.parse(res.getContentText()).success === true;
  } catch (err) {
    return false;
  }
}
function sheet(kind) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(TAB_NAMES[kind]);
  if (!sh) {
    sh = ss.insertSheet(TAB_NAMES[kind]);
    sh.appendRow(SHEETS[kind]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, SHEETS[kind].length).setFontWeight("bold");
  }
  return sh;
}
function append(kind, row) { sheet(kind).appendRow(row); }
function readRows(kind) {
  var values = sheet(kind).getDataRange().getValues();
  var head = values.shift() || [];
  return values.map(function (v) {
    var o = {};
    head.forEach(function (h, i) { o[h] = v[i]; });
    return o;
  });
}
function clean(v, max) {
  var s = String(v == null ? "" : v).replace(/[\u0000-\u0009\u000B-\u001F]/g, "").trim().slice(0, max);
  // Stop text that starts like a formula from running inside the Sheet.
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}
function normalize(s) {
  return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
}
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
