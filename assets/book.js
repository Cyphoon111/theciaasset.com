// theciaasset.com/book/: shows book Jason themselves (Jason, 2026-12-18). The form sends the request to PitchZing
// (worker/src/showbooking.mjs), which checks Jason's booking calendar and books the time when it is free. The calendar
// itself never comes to this page: only "booked" or "please pick another time".
(function () {
  'use strict';
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var API = local ? location.origin + '/public/book-site/booking' : 'https://pitchzing-haro.pitchzing.workers.dev/public/book-site/booking';
  var SITEKEY = local ? '1x00000000000000000000AA' : '0x4AAAAAAFW8xroLmVpmYKc-';   // locally: Cloudflare's always-passes test key
  var JASON_TZ = 'America/Los_Angeles', DAY_START = 7 * 60, DAY_END = 19 * 60, NOTICE_MIN = 120;
  var PR = [{ name: 'Adrienne Mazzone', email: 'amazzone@transmediagroup.com' }, { name: 'Julia Didner', email: 'julia@transmediagroup.com' }];
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  // Jason, 2026-12-18: hosts email Adrienne and cc Julia, so every TransMedia link fills in both
  var PR_MAILTO = 'mailto:amazzone@transmediagroup.com?cc=julia@transmediagroup.com&subject=' + encodeURIComponent('Booking Jason Sullivan');
  var linkify = function (s) { return esc(s).replace(/\b([a-z0-9._-]+@transmediagroup\.com)\b/gi, function (m) { return '<a href="' + esc(PR_MAILTO) + '">' + m + '</a>'; }); };

  // ---- pop-ups beside a field (time zone list, time pickers): below the field, or above it when there is more room there
  // (on a laptop the page fits one screen, Jason 2026-12-18), and never taller than the room it has
  function place(pop, anchor, keepSide, roomiest) {   // roomiest: open on whichever side has more room (lists that grow)
    pop.style.maxHeight = '';
    if (pop.hidden || getComputedStyle(pop).position !== 'absolute') { pop.classList.remove('up'); return; }
    var r = anchor.getBoundingClientRect(), below = window.innerHeight - r.bottom - 14, above = r.top - 14;
    if (!keepSide) pop.classList.toggle('up', roomiest ? above > below : below < pop.scrollHeight && above > below);
    var room = pop.classList.contains('up') ? above : below;
    if (pop.scrollHeight > room) pop.style.maxHeight = Math.max(room, 160) + 'px';
  }

  // ---- time zones
  function validTz(tz) { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(0); return true; } catch (e) { return false; } }
  var fmtCache = {};
  function wall(ms, tz) {
    var f = fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    var p = {}; f.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
  }
  function offsetMin(tz, ms) { var p = wall(ms, tz); return (Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000) / 60000; }
  function ymd(p) { return p.y + '-' + String(p.mo).padStart(2, '0') + '-' + String(p.d).padStart(2, '0'); }
  function toUtc(date, time, tz) {
    var dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || ''), tm = /^(\d{1,2}):(\d{2})/.exec(time || '');
    if (!dm || !tm) return null;
    var guess = Date.UTC(+dm[1], +dm[2] - 1, +dm[3], +tm[1], +tm[2]);
    var t = guess - offsetMin(tz, guess) * 60000; t = guess - offsetMin(tz, t) * 60000;
    var w = wall(t, tz);
    return ymd(w) === date && w.h * 60 + w.mi === +tm[1] * 60 + +tm[2] ? t : null;
  }
  function clock(ms, tz) { return new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(ms)); }
  function dayText(ms, tz) { return new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(ms)); }
  function abbr(ms, tz) { var x = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(new Date(ms)).filter(function (p) { return p.type === 'timeZoneName'; })[0]; return x ? x.value : tz; }

  // The booker's time zone (Jason, 2026-12-18): found automatically from their device and shown by name, with "Change" to
  // pick any other: the common ones as buttons, every other zone by searching a city or zone name.
  var COMMON = [['America/New_York', 'Eastern'], ['America/Chicago', 'Central'], ['America/Denver', 'Mountain'], ['America/Phoenix', 'Arizona'],
    ['America/Los_Angeles', 'Pacific'], ['America/Anchorage', 'Alaska'], ['Pacific/Honolulu', 'Hawaii'], ['Europe/London', 'London']];
  var ALL = []; try { ALL = Intl.supportedValuesOf('timeZone'); } catch (e) { /* older browser: the common zones and the detected one */ }
  if (!ALL.length) ALL = COMMON.map(function (z) { return z[0]; });
  var detected = ''; try { detected = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* old browser */ }
  if (!validTz(detected)) detected = '';
  if (detected && ALL.indexOf(detected) < 0) ALL.push(detected);
  var tz = detected || JASON_TZ;
  var city = function (z) { return z === 'UTC' || z === 'Etc/UTC' ? 'UTC' : z.split('/').pop().replace(/_/g, ' '); };
  function zonePart(z, style) {
    try { var x = new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: style }).formatToParts(new Date()).filter(function (p) { return p.type === 'timeZoneName'; })[0]; return x ? x.value : ''; } catch (e) { return ''; }
  }
  var nameCache = {};
  // "Pacific Time · Los Angeles (GMT-8)"
  function zoneName(z) {
    if (nameCache[z]) return nameCache[z];
    var gen = zonePart(z, 'longGeneric') || zonePart(z, 'long'), off = zonePart(z, 'shortOffset');
    var c = city(z), n = gen && !/^GMT/.test(gen) ? gen + ' · ' + c : c;
    return (nameCache[z] = n + (off ? ' (' + off.replace('-', '−') + ')' : ''));
  }
  function drawTz() {
    $('tzName').textContent = zoneName(tz); $('tzName').title = zoneName(tz);
    var note = $('tzNote');
    if (tz === detected) { note.textContent = 'Detected automatically from your device'; note.className = 'det'; }
    else if (!detected) { note.textContent = 'We couldn\'t detect your time zone. Please check it, or change it.'; note.className = 'warn'; }
    else { note.textContent = 'Chosen by you'; note.className = ''; }
    $('tzMine').hidden = !detected || tz === detected;
    if (detected) $('tzMine').textContent = 'Use my detected time zone (' + zoneName(detected) + ')';
    $('tzCommon').innerHTML = COMMON.map(function (z) {
      return '<button type="button" data-tz="' + esc(z[0]) + '" aria-pressed="' + (z[0] === tz) + '">' + esc(z[1]) + '</button>';
    }).join('');
  }
  function pickTz(z) { tz = z; drawTz(); if (TP.start) recheck(); else hint(); showPicker(false); }
  function showPicker(on) {
    $('tzPick').hidden = !on; $('tzChange').textContent = on ? 'Close' : 'Change'; $('tzChange').setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) { $('tzSearch').value = ''; $('tzResults').innerHTML = ''; place($('tzPick'), $('tzPick').parentNode, false, true); $('tzSearch').focus(); }
  }
  function search() {
    var q = $('tzSearch').value.trim().toLowerCase().replace(/[\s_]+/g, ' ');
    if (q.length < 2) { $('tzResults').innerHTML = ''; return; }
    var hits = ALL.filter(function (z) { return (z.replace(/_/g, ' ') + ' ' + zoneName(z)).toLowerCase().indexOf(q) >= 0; }).slice(0, 8);
    $('tzResults').innerHTML = hits.length ? hits.map(function (z) { return '<button type="button" data-tz="' + esc(z) + '" aria-pressed="' + (z === tz) + '">' + esc(zoneName(z)) + '</button>'; }).join('')
      : '<p class="tznone">No time zone matches "' + esc($('tzSearch').value.trim()) + '". Try a nearby big city.</p>';
    place($('tzPick'), $('tzPick').parentNode, true);
  }
  $('tzChange').addEventListener('click', function () { showPicker($('tzPick').hidden); });
  $('tzMine').addEventListener('click', function () { if (detected) pickTz(detected); });
  $('tzPick').addEventListener('click', function (e) { var b = e.target.closest('[data-tz]'); if (b) pickTz(b.getAttribute('data-tz')); });
  $('tzSearch').addEventListener('input', search);
  // a click anywhere else closes the list (a redrawn button is no longer on the page: picking already closed it)
  document.addEventListener('click', function (e) { if (!$('tzPick').hidden && document.contains(e.target) && !e.target.closest('.tzbox')) showPicker(false); });
  $('tzSearch').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var b = $('tzResults').querySelector('[data-tz]'); if (b) pickTz(b.getAttribute('data-tz')); } });
  drawTz();

  // ---- the date range people may pick (the server checks it too)
  (function () {
    var t = new Date(), m = new Date(Date.now() + 180 * 86400e3);
    var f = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    $('date').min = f(t); $('date').max = f(m);
  })();

  // ---- the time pickers (Jason, 2026-12-18): hours 1–12, minutes every 5, AM/PM, each shown once, all at once, as a compact
  // grid; no looping wheel. The chosen time sits in a hidden field as HH:MM (24-hour), like the browser's own time field gave.
  var TP = {}, endAuto = false;   // endAuto: the end time was filled in for them (an hour after the start), not chosen
  function fmt12(v) { var m = /^(\d{1,2}):(\d{2})$/.exec(v || ''); if (!m) return ''; var h = +m[1]; return (h % 12 || 12) + ':' + m[2] + ' ' + (h < 12 ? 'AM' : 'PM'); }
  function setTime(id, v, quiet) {
    var st = TP[id]; $(id).value = v || '';
    var m = /^(\d{1,2}):(\d{2})$/.exec(v || '');
    if (m) { var h = +m[1]; st.h = h % 12 || 12; st.m = +m[2]; st.p = h < 12 ? 'AM' : 'PM'; } else { st.h = st.m = st.p = null; }
    var btn = $(id + 'Btn'); btn.querySelector('.tpval').textContent = v ? fmt12(v) : 'Choose a time'; btn.classList.toggle('empty', !v); if (v) btn.classList.remove('bad');
    drawPicker(id);
    if (!quiet) { $(id).dispatchEvent(new Event('change', { bubbles: true })); }
  }
  // ---- which times can be picked (Jason, 2026-12-18: "since I am only taking booking from 7 AM - 7 PM Pacific, no one should
  // be able to select a time outside that time period"). On the chosen date and in the booker's own time zone, every hour,
  // minute and AM/PM button that would give a time outside 7 AM – 7 PM Pacific is greyed out and can't be pressed, and so are
  // times under 2 hours from now and ends that make the interview shorter than 10 minutes or longer than 3 hours (the same
  // rules the server applies, showbooking.mjs RULES). With no date chosen yet, today's date gives the hours.
  var MIN_LEN = 10, MAX_LEN = 180, MINS = [];
  for (var mm = 0; mm < 60; mm += 5) MINS.push(mm);
  var pad2 = function (n) { return String(n).padStart(2, '0'); };
  var to24 = function (h, p) { return (h % 12) + (p === 'PM' ? 12 : 0); };
  function checkDate() { return $('date').value || ymd(wall(Date.now(), tz)); }
  function okTime(id, H, M) {
    var d = checkDate(), ms = toUtc(d, pad2(H) + ':' + pad2(M), tz);
    if (ms == null) return false;   // a clock time that doesn't exist that day (the spring-forward hour)
    var w = wall(ms, JASON_TZ), mins = w.h * 60 + w.mi, soon = Date.now() + NOTICE_MIN * 60000, dated = !!$('date').value;
    if (id === 'start') return mins >= DAY_START && mins <= DAY_END - MIN_LEN && !(dated && ms < soon);
    if (mins < DAY_START + MIN_LEN || mins > DAY_END || (dated && ms < soon + MIN_LEN * 60000)) return false;
    var a = $('start').value ? toUtc(d, $('start').value, tz) : null;
    if (a != null) { var len = (ms - a) / 60000; if (len < MIN_LEN || len > MAX_LEN || ymd(wall(a, JASON_TZ)) !== ymd(w)) return false; }
    return true;
  }
  function okValue(id, v) { var m = /^(\d{1,2}):(\d{2})$/.exec(v || ''); return !!m && okTime(id, +m[1], +m[2]); }
  function hourOk(id, h, p) { var H = to24(h, p); return MINS.some(function (m) { return okTime(id, H, m); }); }
  function nearestMin(id, h, p, m) {
    var H = to24(h, p); return MINS.filter(function (x) { return okTime(id, H, x); }).sort(function (a, b) { return Math.abs(a - m) - Math.abs(b - m); })[0];
  }
  function drawPicker(id) {
    var st = TP[id], col = function (part, head, items) {
      return '<div class="tpcol ' + part + '" role="group" aria-label="' + head + '"><div class="tph">' + head + '</div><div class="tpgrid">' + items.map(function (x) {
        return '<button type="button" data-part="' + part + '" data-v="' + x[0] + '" aria-pressed="' + (st[part] === x[0]) + '"' + (x[2] ? ' disabled' : '') + '>' + x[1] + '</button>'; }).join('') + '</div></div>';
    };
    var hours = [], mins = [], pOk = { AM: false, PM: false };
    for (var h = 1; h <= 12; h++) {
      var am = hourOk(id, h, 'AM'), pm = hourOk(id, h, 'PM');
      if (am) pOk.AM = true; if (pm) pOk.PM = true;
      hours.push([h, String(h), st.p === 'AM' ? !am : st.p === 'PM' ? !pm : !am && !pm]);   // by the AM/PM chosen, else either
    }
    MINS.forEach(function (m) { mins.push([m, ':' + pad2(m), st.h != null && st.p != null && !okTime(id, to24(st.h, st.p), m)]); });
    var noon = toUtc(checkDate(), '12:00', tz), any = pOk.AM || pOk.PM;
    var note = !any ? 'No times left on this date. Please pick another date.'
      : 'Jason\'s hours: 7 AM – 7 PM Pacific' + (tz !== JASON_TZ && noon != null ? ' = ' + hoursOnTheirClock(noon) + ' your time' : '') + '. Times outside them are greyed out.';
    $(id + 'Pop').innerHTML = '<div class="tpcols">' + col('h', 'Hour', hours) + col('m', 'Minutes', mins) + col('p', 'AM/PM', [['AM', 'AM', !pOk.AM], ['PM', 'PM', !pOk.PM]]) + '</div>' +
      '<p class="tpnote">' + esc(note) + '</p><button type="button" class="tpdone">Done</button>';
  }
  function openPicker(id, on) {
    Object.keys(TP).forEach(function (k) { if (k !== id || !on) { $(k + 'Pop').hidden = true; $(k + 'Btn').setAttribute('aria-expanded', 'false'); } });
    if (on) { drawPicker(id); $(id + 'Pop').hidden = false; $(id + 'Btn').setAttribute('aria-expanded', 'true'); place($(id + 'Pop'), $(id + 'Tp')); $(id + 'Pop').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  }
  ['start', 'end'].forEach(function (id) {
    TP[id] = { h: null, m: null, p: null };
    drawPicker(id);
    $(id + 'Btn').addEventListener('click', function () { openPicker(id, $(id + 'Pop').hidden); });
    $(id + 'Pop').addEventListener('click', function (e) {
      e.stopPropagation();   // the buttons are redrawn below; the page's outside-click check must not see a detached target
      if (id === 'end' && e.target.closest('[data-part]')) endAuto = false;
      if (e.target.closest('.tpdone')) { openPicker(id, false); $(id + 'Btn').focus(); return; }
      var b = e.target.closest('[data-part]'); if (!b || b.disabled) return;
      var st = TP[id], part = b.getAttribute('data-part'), v = b.getAttribute('data-v');
      if (part === 'h') {
        // an hour alone is enough: the AM or PM that is open for that hour (AM for 7–11 when both are), and the nearest open minute
        st.h = +v;
        var p = st.p || (st.h >= 7 && st.h <= 11 ? 'AM' : 'PM');
        if (!hourOk(id, st.h, p)) p = p === 'AM' ? 'PM' : 'AM';
        st.p = p; st.m = nearestMin(id, st.h, st.p, st.m == null ? 0 : st.m);
      } else if (part === 'p') {
        st.p = v;
        if (st.h != null) { if (hourOk(id, st.h, st.p)) st.m = nearestMin(id, st.h, st.p, st.m == null ? 0 : st.m); else st.h = null; }
      } else st.m = +v;
      if (st.h == null) {   // no hour (yet, or the one they had is closed in the AM/PM they switched to): keep their other choices
        var keep = { p: st.p, m: st.m }; if ($(id).value) setTime(id, ''); st.p = keep.p; st.m = keep.m; drawPicker(id); return;
      }
      setTime(id, pad2(to24(st.h, st.p)) + ':' + pad2(st.m));
    });
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.tp')) openPicker(null, false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { openPicker(null, false); if (!$('tzPick').hidden) showPicker(false); } });

  // ---- the line under the times: Jason's clock, and a warning before they send what can't be booked
  function times() {
    var a = toUtc($('date').value, $('start').value, tz), b = toUtc($('date').value, $('end').value, tz);
    return { a: a, b: b };
  }
  function hoursOnTheirClock(ms) {
    var d = ymd(wall(ms, JASON_TZ));
    var a = toUtc(d, '07:00', JASON_TZ), b = toUtc(d, '19:00', JASON_TZ);
    return clock(a, tz) + ' to ' + clock(b, tz) + ' ' + abbr(a, tz);
  }
  function hint() {
    var el = $('jt'), t = times();
    el.className = 'jt';
    if (t.a == null || t.b == null) { el.textContent = ''; return; }
    if (t.b <= t.a) { el.className = 'jt warn'; el.textContent = 'The end time must be after the start time.'; return; }
    var s = wall(t.a, JASON_TZ), e = wall(t.b, JASON_TZ), sm = s.h * 60 + s.mi, em = e.h * 60 + e.mi;
    var jason = dayText(t.a, JASON_TZ) + ', ' + clock(t.a, JASON_TZ) + ' – ' + clock(t.b, JASON_TZ) + ' Pacific';
    if (sm < DAY_START || ymd(e) !== ymd(s) || em > DAY_END) {
      el.className = 'jt warn';
      el.textContent = 'That is ' + jason + ', outside Jason\'s hours (7 AM – 7 PM Pacific' + (tz !== JASON_TZ ? ' = ' + hoursOnTheirClock(t.a) + ' your time' : '') + '). Press the button for his PR team\'s contacts, or pick a time inside his hours.';
      return;
    }
    if (t.a < Date.now() + NOTICE_MIN * 60000) { el.className = 'jt warn'; el.textContent = 'Please choose a time at least 2 hours from now.'; return; }
    el.innerHTML = tz === JASON_TZ ? 'Jason\'s time: <b>' + esc(jason) + '</b>' : 'For Jason that is <b>' + esc(jason) + '</b>';
  }
  ['date', 'start', 'end'].forEach(function (id) { $(id).addEventListener('input', hint); $(id).addEventListener('change', hint); });
  // a start with no end yet (or an end we filled in): an hour later by default
  // (or the latest open end before that, e.g. 7 PM Pacific); an end they chose stays while it still works with the new start
  $('start').addEventListener('change', function () {
    var m = /^(\d{1,2}):(\d{2})/.exec($('start').value);
    if (!m || ($('end').value && !endAuto && okValue('end', $('end').value))) { drawPicker('end'); return; }
    var s = +m[1] * 60 + +m[2];
    for (var t = Math.min(s + 60, 23 * 60 + 55); t >= s + MIN_LEN; t -= 5) {
      if (okTime('end', Math.floor(t / 60), t % 60)) { setTime('end', pad2(Math.floor(t / 60)) + ':' + pad2(t % 60)); endAuto = true; return; }
    }
    if ($('end').value) setTime('end', ''); else drawPicker('end'); endAuto = true;
  });
  // a new date or time zone: a time that is no longer open there is taken off (never kept to fail at the server)
  function recheck() {
    var gone = false;
    if ($('start').value && !okValue('start', $('start').value)) { setTime('start', ''); gone = true; }
    if ($('end').value && !okValue('end', $('end').value)) { setTime('end', ''); gone = true; }
    drawPicker('start'); drawPicker('end'); hint();
    if (gone) { $('jt').className = 'jt warn'; $('jt').textContent = 'Please choose the time again: the one you had is outside Jason\'s hours (or under 2 hours away) for this date and time zone.'; }
  }
  $('date').addEventListener('change', recheck);
  // the format toggle (a class too, for browsers without :has)
  $('fmt').addEventListener('change', function () {
    Array.prototype.forEach.call($('fmt').querySelectorAll('label'), function (l) { l.classList.toggle('on', l.querySelector('input').checked); });
    $('fmt').classList.remove('bad');
  });

  // ---- Cloudflare Turnstile ("Confirm you are human"), shown only when Cloudflare needs it
  var tsLib = null, w = { token: '', id: null, waiters: [] };
  function turnstile() {
    return tsLib || (tsLib = new Promise(function (res, rej) {
      window.__tsReady = function () { res(window.turnstile); };
      var s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__tsReady'; s.async = true;
      s.onerror = function () { rej(new Error('blocked')); };
      document.head.appendChild(s);
    }));
  }
  turnstile().then(function (ts) {
    w.id = ts.render($('human'), { sitekey: SITEKEY, appearance: 'interaction-only', action: 'booking',
      callback: function (t) { w.token = t; w.waiters.splice(0).forEach(function (f) { f(t); }); },
      'expired-callback': function () { w.token = ''; },
      'error-callback': function () { w.token = ''; w.waiters.splice(0).forEach(function (f) { f(''); }); } });
  }).catch(function () { w.waiters.splice(0).forEach(function (f) { f(''); }); });
  function take(ms) { return new Promise(function (res) { if (w.token) return res(w.token); w.waiters.push(res); setTimeout(function () { res(w.token || ''); }, ms); }); }
  function resetHuman() { w.token = ''; try { window.turnstile.reset(w.id); } catch (e) { /* not loaded */ } }

  // ---- the pop-up
  var busy = false, lastFocus = null;
  function open(html, opts) {
    lastFocus = document.activeElement;
    $('pop').innerHTML = html; $('ov').hidden = false; document.body.style.overflow = 'hidden';
    $('ov').dataset.lock = opts && opts.lock ? '1' : '';
    setTimeout(function () { var b = $('pop').querySelector('.btn'); (b || $('pop')).focus(); }, 30);
  }
  function close(then) {
    $('ov').hidden = true; document.body.style.overflow = '';
    if (then === 'date') { $('date').focus(); $('date').scrollIntoView({ block: 'center' }); } else if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $('ov').addEventListener('click', function (e) {
    if ($('ov').dataset.lock) return;
    var b = e.target.closest('[data-close]');
    if (b) return close(b.getAttribute('data-close'));
    if (e.target === $('ov')) close();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('ov').hidden && !$('ov').dataset.lock) close(); });
  var TICK = '<div class="tick"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>';
  var XMARK = '<div class="xmark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></div>';
  var prLinks = function () { return '<a class="btn btn--ghost" href="' + esc(PR_MAILTO) + '">Email ' + esc(PR[0].name) + ' (cc ' + esc(PR[1].name) + ')</a>'; };

  // ---- send
  function say(text) { var m = $('msg'); m.hidden = !text; m.innerHTML = text ? linkify(text) : ''; if (text) m.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  function val(id) { return String($(id).value || '').trim(); }
  $('form').addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    say('');
    var fmt = ($('form').querySelector('input[name=format]:checked') || {}).value || '';
    var need = [];
    var mark = function (id, bad, what) { if (id) ($(id + 'Btn') || $(id)).classList.toggle('bad', !!bad); if (bad) need.push(what); };
    mark('showName', val('showName').length < 2, 'the show name');
    mark('hostName', val('hostName').length < 2, "the host's name");
    mark('showUrl', !/^(https?:\/\/)?[^\s.\/]+\.[^\s]{2,}/i.test(val('showUrl')), "the show's web address");
    mark('email', !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(val('email')), 'a valid email address');
    $('fmt').classList.toggle('bad', !fmt); if (!fmt) need.push('radio or on camera');
    mark('date', !$('date').value, 'a date');
    mark('start', !$('start').value, 'a start time');
    mark('end', !$('end').value, 'an end time');
    if (need.length) { say('Please add ' + need.join(', ') + '.'); var first = $('form').querySelector('.bad input, input.bad, button.bad'); if (first) first.focus(); return; }

    busy = true; $('go').disabled = true; $('go').textContent = 'One moment…';
    take(20000).then(function (token) {
      if (!token) {
        busy = false; $('go').disabled = false; $('go').textContent = 'Check availability & book';
        say('Please confirm you are human (the check just above the button), then press the button again.');
        return;
      }
      open('<div class="spin" aria-hidden="true"></div><h3>Checking Jason\'s availability…</h3><p>One moment while we check his calendar.</p>', { lock: true });
      var started = Date.now();
      var body = { showName: val('showName'), hostName: val('hostName'), showUrl: val('showUrl'), email: val('email'), phone: val('phone'), format: fmt,
        date: $('date').value, start: $('start').value.slice(0, 5), end: $('end').value.slice(0, 5), tz: tz, human: token, hp: $('hp').value,
        site: 'theciaasset.com', page: location.origin + location.pathname };
      fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); })
        .catch(function () { return { _status: 0, error: 'No connection. Check your signal and try again.' }; })
        .then(function (r) {
          // let "checking" be seen, never a flash
          setTimeout(function () { done(r, body); }, Math.max(0, 1400 - (Date.now() - started)));
        });
    });
  });

  function done(r, body) {
    busy = false; $('go').disabled = false; $('go').textContent = 'Check availability & book'; resetHuman();
    var s = r._status;
    if (s === 200 && r.booked) {
      var link = body.format === 'camera' ? 'video join link' : 'dial-in information';
      open(TICK + '<h3>You\'re booked!</h3>' +
        '<p class="big">Jason Sullivan is looking forward to being on ' + esc(r.showName || body.showName) + '.</p>' +
        '<div class="when"><div><span>When</span><b>' + esc(r.when) + '</b></div>' + (r.whenPacific && r.whenPacific !== r.when ? '<div><span>For Jason</span>' + esc(r.whenPacific) + '</div>' : '') +
        '<div><span>Format</span>' + (body.format === 'camera' ? 'On camera' : 'Radio / audio') + '</div><div><span>Booking</span>' + esc(r.ref) + '</div></div>' +
        '<p>A PR representative from Jason\'s team at TransMedia will reach out to you to secure the ' + link + '.</p>' +
        (r.emailed === false ? '<p>Your booking is saved, but the confirmation email didn\'t go out just now. Please keep your booking number, ' + esc(r.ref) + '.</p>'
          : '<p>A confirmation with a calendar invite is on its way to <b>' + esc(body.email) + '</b>.</p>') +
        '<div class="acts"><button type="button" class="btn btn--red" data-close="">Done</button></div>');
      $('date').value = ''; setTime('start', '', true); setTime('end', '', true); endAuto = false; hint();
      return;
    }
    if (s === 409) {
      open(XMARK + '<h3>That time is taken</h3><p class="big">' + esc(r.error || 'Sorry, Jason isn\'t available at that time. Please select another time and/or date.') + '</p>' +
        '<div class="acts"><button type="button" class="btn btn--red" data-close="date">Choose another time</button></div>');
      return;
    }
    if (s === 400 && r.reason) {
      var pr = r.reason === 'hours' || r.reason === 'notice' || r.reason === 'long';
      open(XMARK + '<h3>' + (pr ? 'Let\'s find another time' : 'Please check the time') + '</h3><p class="big">' + linkify(r.error) + '</p>' +
        '<div class="acts"><button type="button" class="btn btn--red" data-close="date">Choose another time</button>' + (pr ? prLinks() : '') + '</div>');
      return;
    }
    if (s === 400 && r.field === 'email') {
      $('email').classList.add('bad');
      say(r.error || 'Please check your email address.');
      if (r.suggest) { var m = $('msg'); var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn--ghost'; b.style.cssText = 'min-height:40px;margin-top:8px;font-size:14px'; b.textContent = 'Use ' + r.suggest; b.onclick = function () { $('email').value = r.suggest; $('email').classList.remove('bad'); say(''); }; m.appendChild(document.createElement('br')); m.appendChild(b); }
      return;
    }
    if (s === 400 || s === 403) { say(r.error || 'Please check the form and try again.'); return; }
    open(XMARK + '<h3>Something went wrong</h3><p class="big">' + linkify(r.error || 'The booking could not be made just now. Please try again in a minute.') + '</p>' +
      '<p>You can also reach Jason\'s PR team at TransMedia directly.</p><div class="acts"><button type="button" class="btn btn--red" data-close="">Try again</button>' + prLinks() + '</div>');
  }
})();
