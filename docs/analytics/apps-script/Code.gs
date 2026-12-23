/**
 * MWA Water Adventure: ระบบหลังบ้าน สถิติการเล่น + ตั้งค่าเกม (Google Apps Script)
 *
 * หน้าที่
 *   - doPost (จากเกม): รับเหตุการณ์แบบไม่ระบุตัวตน แล้วต่อท้ายชีท "events"
 *   - doPost (จาก admin.html): บันทึกค่าเกม (ประกาศ ข้อความ กิจกรรม) ต้องมีรหัสผู้ดูแล
 *   - doGet?action=config: ค่าเกมปัจจุบัน (ทุกคนอ่านได้ เกมโหลดตอนเปิด)
 *   - doGet?action=stats&key=...&days=30: สรุปสถิติให้หน้า admin.html (ต้องมีรหัสผู้ดูแล)
 *   - ทุก doGet ใส่ &callback=ชื่อฟังก์ชัน ได้ (JSONP) เพราะ Safari บางเครื่องค้างเมื่อใช้ fetch ข้ามโดเมน
 *
 * ความเป็นส่วนตัว
 *   - เกมส่งรหัสสุ่มของเบราว์เซอร์ (pid) รหัสรอบการเล่น (sid) ชื่อเหตุการณ์ ประเภทอุปกรณ์ และวินาทีที่เล่น
 *   - ข้อความอิสระมีแค่: ชื่อโรงเรียน/หน่วยงาน (ไม่บังคับ) ความคิดเห็นตอนจบเกม (ไม่บังคับ) และข้อความคำถามในเกม
 *   - ไม่มีชื่อผู้เล่น อีเมล หรือ IP (Apps Script ไม่ให้ IP ผู้ส่งอยู่แล้ว)
 *   - ค่าที่ไม่ตรงรูปแบบจะถูกทิ้ง ไม่เดา
 *
 * ติดตั้ง: ดู docs/analytics/ANALYTICS_SETUP.md
 */

var SHEET = 'events';
var HEADER = ['receivedAt', 'pid', 'sid', 'event', 'detail', 'device', 'seconds', 'version', 'text'];
var EVENTS = ['visit', 'start', 'ping', 'end', 'accept', 'step', 'quest', 'zone', 'complete', 'answer', 'cert', 'rate'];
var DEVICES = ['desktop', 'phone', 'tablet'];
var TZ_OFFSET_HOURS = 7; // เวลาประเทศไทย (ไม่มีเวลาออมแสง)
var ONLINE_WINDOW_MS = 6 * 60 * 1000; // เกมส่ง ping ทุก 3 นาทีระหว่างเล่น
var INACTIVE_DAYS = 3; // ไม่กลับมาเล่นเกินนี้ = นับว่าเลิกเล่นที่ภารกิจนั้น
var MAX_EVENTS_PER_BATCH = 50;
var MAX_TEXT = 200;
var QUIZ_SEP = ' \u27EB '; // คั่นคำถามกับตัวเลือก "คำถาม ⟫ ตัวเลือก"

/* ================================================================== รับข้อมูล */

function doPost(e) {
  var body = e && e.postData ? e.postData.contents : '';
  var b = null;
  try { b = JSON.parse(String(body || '')); } catch (err) { b = null; }
  if (b && b.type === 'config') return saveConfig_(b);
  var rows = parseBatch_(b, Date.now());
  if (rows.length) {
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var sh = sheet_();
      sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEADER.length).setValues(rows.map(function (r) {
        return [new Date(r[0])].concat(r.slice(1));
      }));
    } finally {
      lock.releaseLock();
    }
  }
  return json_({ ok: true, saved: rows.length });
}

/** ข้อความอิสระ: ตัดอักขระควบคุม ย่อช่องว่าง จำกัดความยาว และกันสูตรในชีท (= + - @) */
function cleanText_(v) {
  var s = String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/** แปลง batch จากเกมเป็นแถว [ms, pid, sid, event, detail, device, seconds, version, text] ทิ้งค่าที่ไม่ถูกรูปแบบ */
function parseBatch_(b, now) {
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (err) { return []; } }
  if (!b || typeof b !== 'object') return [];
  var pid = String(b.pid || ''), sid = String(b.sid || '');
  if (!/^[a-z0-9]{8,32}$/.test(pid) || !/^[a-z0-9]{8,32}$/.test(sid)) return [];
  var device = DEVICES.indexOf(b.device) >= 0 ? b.device : 'desktop';
  var version = /^[\w.-]{1,16}$/.test(String(b.ver || '')) ? String(b.ver) : '';
  var list = Array.isArray(b.events) ? b.events.slice(0, MAX_EVENTS_PER_BATCH) : [];
  var out = [];
  list.forEach(function (ev) {
    if (!ev || EVENTS.indexOf(ev.e) < 0) return;
    var detail = ev.d === undefined || ev.d === null ? '' : String(ev.d);
    if (!/^[\w:]{0,40}$/.test(detail)) return;
    var sec = ev.s === undefined || ev.s === null || ev.s === '' ? '' : Math.round(Number(ev.s));
    if (sec !== '' && !(sec >= 0 && sec <= 86400)) return;
    var text = ev.x === undefined || ev.x === null ? '' : cleanText_(ev.x);
    if (ev.e === 'rate' && !/^[1-5]$/.test(detail)) return;
    out.push([now, pid, sid, ev.e, detail, device, sec, version, text]);
  });
  return out;
}

/* ================================================================== ค่าเกม */

var CONFIG_KEY = 'GAME_CONFIG';

function defaultConfig_() {
  return {
    announcement: { enabled: false, text: '', style: 'info' },
    welcomeMessage: '',
    event: { enabled: false, name: '', xpMultiplier: 1, coinMultiplier: 1, start: '', end: '' },
    feedback: { enabled: true, question: 'ชอบเกมนี้แค่ไหน?' },
    orgField: { enabled: true, label: 'โรงเรียน / หน่วยงาน' },
    maintenance: { enabled: false, text: '' },
    updatedAt: 0
  };
}

/** ตรวจค่าเกมทีละช่อง ช่องที่ผิดรูปแบบใช้ค่าเริ่มต้น (ต้องตรงกับ src/analytics/liveConfig.ts) */
function normalizeConfig_(raw) {
  var D = defaultConfig_();
  var r = raw && typeof raw === 'object' ? raw : {};
  var obj = function (v) { return v && typeof v === 'object' ? v : {}; };
  var bool = function (v, d) { return typeof v === 'boolean' ? v : d; };
  var str = function (v, d, n) { return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || MAX_TEXT) : d; };
  var mult = function (v) { var n = Number(v); return isFinite(n) ? Math.max(1, Math.min(5, Math.round(n * 10) / 10)) : 1; };
  var date = function (v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''; };
  var a = obj(r.announcement), ev = obj(r.event), fb = obj(r.feedback), org = obj(r.orgField), mt = obj(r.maintenance);
  return {
    announcement: { enabled: bool(a.enabled, false), text: str(a.text, ''), style: ['info', 'event', 'warn'].indexOf(a.style) >= 0 ? a.style : 'info' },
    welcomeMessage: str(r.welcomeMessage, ''),
    event: { enabled: bool(ev.enabled, false), name: str(ev.name, '', 60), xpMultiplier: mult(ev.xpMultiplier), coinMultiplier: mult(ev.coinMultiplier), start: date(ev.start), end: date(ev.end) },
    feedback: { enabled: bool(fb.enabled, true), question: str(fb.question, D.feedback.question, 80) || D.feedback.question },
    orgField: { enabled: bool(org.enabled, true), label: str(org.label, D.orgField.label, 60) || D.orgField.label },
    maintenance: { enabled: bool(mt.enabled, false), text: str(mt.text, '') },
    updatedAt: Number(r.updatedAt) || 0
  };
}

function readConfig_() {
  var s = PropertiesService.getScriptProperties().getProperty(CONFIG_KEY);
  var raw = null;
  try { raw = s ? JSON.parse(s) : null; } catch (err) { raw = null; }
  return normalizeConfig_(raw);
}

function saveConfig_(b) {
  return out_(saveConfigText_(b));
}

function saveConfigText_(b) {
  if (!checkKey_(b.key)) return JSON.stringify({ ok: false, error: 'bad_key' });
  var cfg = normalizeConfig_(b.config);
  cfg.updatedAt = Date.now();
  PropertiesService.getScriptProperties().setProperty(CONFIG_KEY, JSON.stringify(cfg));
  CacheService.getScriptCache().remove('config');
  return JSON.stringify({ ok: true, config: cfg });
}

/* ================================================================== ส่งสถิติ */

function checkKey_(given) {
  var key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!key || String(given || '') !== key) { Utilities.sleep(800); return false; }
  return true;
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var cb = p.callback;
  var send = function (text) { return out_(text, cb); };
  var cache = CacheService.getScriptCache();
  if (p.action === 'health') return send(JSON.stringify({ ok: true }));
  if (p.action === 'config') {
    var c = cache.get('config');
    if (!c) { c = JSON.stringify({ ok: true, config: readConfig_() }); cache.put('config', c, 30); }
    return send(c);
  }
  // หน้า admin บันทึกค่าเกมผ่าน GET ได้ด้วย (ใช้กับ JSONP ที่ Safari ไม่บล็อก)
  if (p.action === 'saveConfig') {
    var cfg = null;
    try { cfg = JSON.parse(String(p.config || '')); } catch (err) { cfg = null; }
    return send(saveConfigText_({ key: p.key, config: cfg }));
  }
  if (p.action !== 'stats') return send(JSON.stringify({ ok: false, error: 'unknown_action' }));
  if (!PropertiesService.getScriptProperties().getProperty('ADMIN_KEY')) return send(JSON.stringify({ ok: false, error: 'admin_key_not_set' }));
  if (!checkKey_(p.key)) return send(JSON.stringify({ ok: false, error: 'bad_key' }));
  var days = Math.max(1, Math.min(730, Math.round(Number(p.days) || 30)));
  var cacheKey = 'stats_' + days;
  var hit = p.fresh ? null : cache.get(cacheKey);
  if (hit) return send(hit);
  var values = sheet_().getDataRange().getValues();
  values.shift();
  var rows = values.map(function (r) {
    return [r[0] instanceof Date ? r[0].getTime() : Number(new Date(r[0])), String(r[1]), String(r[2]), String(r[3]), String(r[4]), String(r[5]), r[6] === '' ? '' : Number(r[6]), String(r[7] || ''), String(r[8] || '')];
  });
  var text = JSON.stringify({ ok: true, stats: aggregate_(rows, Date.now(), days), config: readConfig_() });
  if (text.length < 95000) cache.put(cacheKey, text, 60);
  return send(text);
}

/** JSONP: ห่อ JSON ด้วยชื่อฟังก์ชันที่หน้า admin ส่งมา (ชื่อต้องเป็นตัวอักษร/ตัวเลขเท่านั้น) คืน null ถ้าไม่ต้องห่อ */
function jsonpText_(text, callback) {
  if (callback === undefined || callback === null || callback === '') return null;
  if (!/^[A-Za-z_$][\w$]{0,63}$/.test(String(callback))) return '/* bad callback */';
  return String(callback) + '(' + text + ');';
}

function out_(text, callback) {
  var js = jsonpText_(text, callback);
  if (js !== null) return ContentService.createTextOutput(js).setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

/** วันที่ตามเวลาไทย yyyy-mm-dd */
function dayKey_(ms) { return new Date(ms + TZ_OFFSET_HOURS * 3600000).toISOString().slice(0, 10); }
function hourOf_(ms) { return new Date(ms + TZ_OFFSET_HOURS * 3600000).getUTCHours(); }
/** 0 = จันทร์ ... 6 = อาทิตย์ */
function weekdayOf_(ms) { return (new Date(ms + TZ_OFFSET_HOURS * 3600000).getUTCDay() + 6) % 7; }

/**
 * สรุปสถิติจากแถว [ms, pid, sid, event, detail, device, seconds, version, text] (เรียงตามเวลา)
 * ช่วงเวลา = days วันล่าสุด (นับวันนี้ด้วย ตามเวลาไทย)
 */
function aggregate_(rows, now, days) {
  var today = dayKey_(now);
  var dayList = [];
  for (var i = days - 1; i >= 0; i--) dayList.push(dayKey_(now - i * 86400000));
  var from = dayList[0];
  var daily = {};
  dayList.forEach(function (d) { daily[d] = { visitors: {}, players: {}, newPlayers: 0, sessions: 0, seconds: 0 }; });

  // ทั้งหมดทุกช่วงเวลา: ใช้ตัดสินผู้เล่นใหม่ และผู้ที่เลิกเล่น
  var firstSeen = {}, firstStart = {}, lastSeen = {};
  var acceptedAt = {}, completedAt = {}; // pid -> quest -> ms
  // เฉพาะในช่วง
  var sessionSec = {}, sessionDay = {}, sessionPid = {};
  var visitors = {}, players = {}, playerDays = {}, deviceOf = {}, online = {}, onlinePlaying = {};
  var accepts = {}, completes = {}, steps = {}, zones = {}, complete = {}, everAccepted = {};
  var quiz = {}, certs = {}, ratings = [], ratedBy = {};
  var hours = [], heat = [];
  for (var h = 0; h < 24; h++) hours.push(0);
  for (var w = 0; w < 7; w++) { heat.push([]); for (h = 0; h < 24; h++) heat[w].push(0); }
  var add = function (map, key, pid) { (map[key] = map[key] || {})[pid] = true; };

  rows.forEach(function (r) {
    var ms = r[0], pid = r[1], sid = r[2], ev = r[3], detail = r[4], dev = r[5], sec = r[6], text = r[8] || '';
    if (!isFinite(ms) || !pid) return;
    if (firstSeen[pid] === undefined || ms < firstSeen[pid]) firstSeen[pid] = ms;
    if (lastSeen[pid] === undefined || ms > lastSeen[pid]) lastSeen[pid] = ms;
    if (ev === 'start' && (firstStart[pid] === undefined || ms < firstStart[pid])) firstStart[pid] = ms;
    if (ev === 'accept' && detail) { var a = (acceptedAt[pid] = acceptedAt[pid] || {}); if (a[detail] === undefined) a[detail] = ms; }
    if (ev === 'quest' && detail) { var c = (completedAt[pid] = completedAt[pid] || {}); if (c[detail] === undefined) c[detail] = ms; }
    if (now - ms <= ONLINE_WINDOW_MS && ms <= now + 60000) {
      online[pid] = true;
      if (ev === 'end') delete onlinePlaying[pid];
      else if (ev !== 'visit') onlinePlaying[pid] = true;
    }
    var d = dayKey_(ms);
    if (d < from || d > today) return;
    visitors[pid] = true;
    daily[d].visitors[pid] = true;
    deviceOf[pid] = dev;
    switch (ev) {
      case 'start':
        players[pid] = true;
        daily[d].players[pid] = true;
        (playerDays[pid] = playerDays[pid] || {})[d] = true;
        if (sessionDay[sid] === undefined) {
          sessionDay[sid] = d; sessionPid[sid] = pid; daily[d].sessions++;
          hours[hourOf_(ms)]++; heat[weekdayOf_(ms)][hourOf_(ms)]++;
        }
        break;
      case 'ping': case 'end':
        if (sec !== '' && isFinite(sec)) {
          if (!(sid in sessionSec) || sec > sessionSec[sid]) sessionSec[sid] = sec;
          if (sessionDay[sid] === undefined) sessionDay[sid] = d;
          if (sessionPid[sid] === undefined) sessionPid[sid] = pid;
        }
        break;
      case 'accept': if (detail) { add(accepts, detail, pid); everAccepted[pid] = true; } break;
      case 'quest': if (detail) add(completes, detail, pid); break;
      case 'step': if (detail) add(steps, detail, pid); break;
      case 'zone': if (detail) add(zones, detail, pid); break;
      case 'complete': complete[pid] = true; break;
      case 'answer': {
        // detail = quest:hash:option:ok  text = คำถาม ⟫ ตัวเลือกที่กด
        var parts = detail.split(':');
        if (parts.length < 4) break;
        var qid = parts[1], opt = parts[2], ok = parts[3] === '1';
        var q = quiz[qid] || (quiz[qid] = { quest: parts[0], text: '', players: {}, firstWrong: {}, firstSeen: {}, wrong: {}, optText: {} });
        var cut = text.indexOf(QUIZ_SEP.trim());
        if (cut > 0) {
          if (!q.text) q.text = text.slice(0, cut).trim();
          if (!q.optText[opt]) q.optText[opt] = text.slice(cut + 1).trim();
        }
        q.players[pid] = true;
        if (!q.firstSeen[pid]) { q.firstSeen[pid] = true; if (!ok) q.firstWrong[pid] = true; }
        if (!ok) (q.wrong[opt] = q.wrong[opt] || {})[pid] = true;
        break;
      }
      case 'cert': {
        var name = text.replace(/^'/, '').replace(/\s+/g, ' ').trim();
        var key = name.toLowerCase() || '';
        var o = certs[key] || (certs[key] = { names: {}, players: {}, last: 0 });
        if (name) o.names[name] = (o.names[name] || 0) + 1;
        o.players[pid] = true;
        o.last = Math.max(o.last, ms);
        break;
      }
      case 'rate':
        if (!ratedBy[pid + ':' + sid]) {
          ratedBy[pid + ':' + sid] = true;
          ratings.push({ at: ms, rating: Number(detail), comment: text.replace(/^'/, ''), device: dev });
        }
        break;
    }
  });

  Object.keys(firstStart).forEach(function (pid) {
    var d = dayKey_(firstStart[pid]);
    if (daily[d]) daily[d].newPlayers++;
  });
  var totalSec = 0, sessionsWithTime = 0, secByPlayer = {};
  Object.keys(sessionSec).forEach(function (sid) {
    totalSec += sessionSec[sid];
    sessionsWithTime++;
    if (daily[sessionDay[sid]]) daily[sessionDay[sid]].seconds += sessionSec[sid];
    var pid = sessionPid[sid];
    secByPlayer[pid] = (secByPlayer[pid] || 0) + sessionSec[sid];
  });

  var count = function (o) { return o ? Object.keys(o).length : 0; };
  var countMap = function (o) { var out = {}; Object.keys(o).forEach(function (k) { out[k] = count(o[k]); }); return out; };

  // จุดที่เลิกเล่น: ผู้เล่นในช่วงที่ไม่กลับมา >= INACTIVE_DAYS วัน ดูภารกิจล่าสุดที่รับแต่ยังไม่สำเร็จ
  var inactiveBefore = now - INACTIVE_DAYS * 86400000;
  var dropped = {}, droppedBeforeFirst = 0, inactivePlayers = 0;
  Object.keys(players).forEach(function (pid) {
    if (lastSeen[pid] > inactiveBefore || complete[pid]) return;
    inactivePlayers++;
    var acc = acceptedAt[pid] || {}, done = completedAt[pid] || {};
    var open = Object.keys(acc).filter(function (q) { return done[q] === undefined; });
    if (!Object.keys(acc).length) { droppedBeforeFirst++; return; }
    if (!open.length) { dropped._between = (dropped._between || 0) + 1; return; }
    open.sort(function (x, y) { return acc[y] - acc[x]; });
    dropped[open[0]] = (dropped[open[0]] || 0) + 1;
  });
  // เวลาเฉลี่ย (มัธยฐาน นาที) จากรับภารกิจถึงสำเร็จ
  var durations = {};
  Object.keys(completedAt).forEach(function (pid) {
    var acc = acceptedAt[pid] || {};
    Object.keys(completedAt[pid]).forEach(function (q) {
      if (acc[q] === undefined || dayKey_(completedAt[pid][q]) < from) return;
      var mins = (completedAt[pid][q] - acc[q]) / 60000;
      if (mins >= 0 && mins < 7 * 24 * 60) (durations[q] = durations[q] || []).push(mins);
    });
  });
  var medianMinutes = {};
  Object.keys(durations).forEach(function (q) {
    var a = durations[q].sort(function (x, y) { return x - y; });
    var m = a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
    medianMinutes[q] = Math.round(m * 10) / 10;
  });

  var nPlayers = count(players);
  var devices = { desktop: 0, phone: 0, tablet: 0 };
  Object.keys(players).forEach(function (pid) { if (devices[deviceOf[pid]] !== undefined) devices[deviceOf[pid]]++; });
  var newInRange = dayList.reduce(function (s, d) { return s + daily[d].newPlayers; }, 0);

  var quizList = Object.keys(quiz).map(function (id) {
    var q = quiz[id];
    var wrongOpts = Object.keys(q.wrong).map(function (o) { return { option: o, text: q.optText[o] || '', players: count(q.wrong[o]) }; })
      .sort(function (x, y) { return y.players - x.players; });
    var n = count(q.players);
    return { id: id, quest: q.quest, text: q.text, players: n, firstTryWrong: count(q.firstWrong), firstTryWrongRate: n ? Math.round(count(q.firstWrong) / n * 1000) / 10 : 0, wrongOptions: wrongOpts.slice(0, 3) };
  }).sort(function (x, y) { return y.firstTryWrongRate - x.firstTryWrongRate || y.players - x.players; });

  var certList = Object.keys(certs).map(function (k) {
    var o = certs[k];
    var best = Object.keys(o.names).sort(function (x, y) { return o.names[y] - o.names[x]; })[0] || '';
    return { org: best, certificates: count(o.players), lastAt: o.last };
  }).sort(function (x, y) { return y.certificates - x.certificates; });
  var certTotal = certList.reduce(function (s, c) { return s + c.certificates; }, 0);

  var dist = [0, 0, 0, 0, 0];
  var sumRating = 0;
  ratings.forEach(function (r) { dist[r.rating - 1]++; sumRating += r.rating; });
  var comments = ratings.filter(function (r) { return r.comment; }).sort(function (x, y) { return y.at - x.at; }).slice(0, 200);

  return {
    generatedAt: now,
    days: days,
    from: from,
    to: today,
    inactiveDays: INACTIVE_DAYS,
    totals: {
      visitors: count(visitors),
      newVisitors: Object.keys(firstSeen).filter(function (pid) { return dayKey_(firstSeen[pid]) >= from; }).length,
      players: nPlayers,
      newPlayers: newInRange,
      returningPlayers: Object.keys(playerDays).filter(function (pid) { return count(playerDays[pid]) >= 2; }).length,
      sessions: count(sessionDay),
      playSeconds: totalSec,
      avgSessionSeconds: sessionsWithTime ? Math.round(totalSec / sessionsWithTime) : 0,
      avgPlayerSeconds: count(secByPlayer) ? Math.round(totalSec / count(secByPlayer)) : 0,
      completed: count(complete),
      certificates: certTotal,
      ratings: ratings.length,
      avgRating: ratings.length ? Math.round(sumRating / ratings.length * 100) / 100 : 0,
      onlineNow: count(online),
      playingNow: count(onlinePlaying),
      allTimePlayers: count(firstStart),
      allTimeVisitors: count(firstSeen)
    },
    daily: dayList.map(function (d) {
      var x = daily[d];
      return { date: d, visitors: count(x.visitors), players: count(x.players), newPlayers: x.newPlayers, sessions: x.sessions, playMinutes: Math.round(x.seconds / 60) };
    }),
    quests: { accepted: countMap(accepts), completed: countMap(completes), dropped: dropped, medianMinutes: medianMinutes, droppedBeforeFirst: droppedBeforeFirst, inactivePlayers: inactivePlayers, neverAccepted: Object.keys(players).filter(function (p) { return !everAccepted[p] && !acceptedAt[p]; }).length },
    steps: countMap(steps),
    zones: countMap(zones),
    devices: devices,
    startHours: hours,
    heatmap: heat,
    quiz: quizList.slice(0, 100),
    certificates: certList.slice(0, 200),
    rating: { distribution: dist, comments: comments }
  };
}

/* ================================================================== ตัวช่วย */

function sheet_() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.getRange(1, 1, 1, HEADER.length).setValues([HEADER]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** กดรันครั้งแรกใน Apps Script เพื่ออนุญาตสิทธิ์และสร้างชีท events */
function setup() {
  sheet_();
  Logger.log(PropertiesService.getScriptProperties().getProperty('ADMIN_KEY')
    ? 'พร้อมแล้ว ไปที่ ทำให้ใช้งานได้ > การทำให้ใช้งานได้รายการใหม่ > เว็บแอป'
    : 'ยังไม่ได้ตั้ง ADMIN_KEY: การตั้งค่าโปรเจกต์ > คุณสมบัติของสคริปต์ > เพิ่ม ADMIN_KEY');
}
