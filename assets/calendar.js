// Jason's Calendar (theciaasset.com/JasonsCalendar, Jason 2026-12-18). Jason, Adrienne and Julia sign in with their email
// and the password each set once (the setup link is emailed to that person only). They see every show booking, add the
// video join link and/or dial-in number the PR team secured from the host, and click to join. Data and sign-in:
// PitchZing /public/book-team/* (worker/src/showteam.mjs). The session is a bearer token kept on this device for 30 days.
(function () {
  'use strict';
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var API = local ? location.origin + '/public/book-team/' : 'https://pitchzing-haro.pitchzing.workers.dev/public/book-team/';
  var SITEKEY = local ? '1x00000000000000000000AA' : '0x4AAAAAAFW8xroLmVpmYKc-';   // locally: Cloudflare's always-passes test key
  var PT = 'America/Los_Angeles', KEY = 'jc.session';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

  // ---- the session (this device)
  var sess = null;
  try { sess = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { sess = null; }
  if (sess && (!sess.token || !sess.me || Date.parse(sess.expiresAt) < Date.now())) sess = null;
  function save(s) { sess = s; try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch (e) { /* private mode: this tab only */ } }
  function api(path, body) {
    var h = {};
    if (body) h['content-type'] = 'application/json';
    if (sess) h.authorization = 'Bearer ' + sess.token;
    return fetch(API + path, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._s = r.status; return j; }); })
      .catch(function () { return { _s: 0, error: 'No connection. Check your internet and try again.' }; });
  }

  // ---- screens
  function show(which) {
    ['gSignin', 'gLink', 'gSetup', 'cal'].forEach(function (id) { $(id).hidden = id !== which; });
    var signed = which === 'cal';
    $('who').hidden = !signed; $('signout').hidden = !signed;
    if (signed && sess) $('whoName').textContent = sess.me.name;
    if (which === 'gSignin') widget('human1');
    if (which === 'gLink') widget('human2');
  }
  function msg(id, text, ok) { var m = $(id); m.hidden = !text; m.textContent = text || ''; m.classList.toggle('ok', !!ok); }
  function busy(id, on, text) { var b = $(id); if (!b.dataset.t) b.dataset.t = b.textContent; b.disabled = on; b.textContent = on ? text : b.dataset.t; }
  var toastT = null;
  function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { $('toast').hidden = true; }, 2600); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-show]');
    if (b) { var i = $(b.getAttribute('data-show')), on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show'; }
  });

  // ---- Cloudflare's human check ("Verify you are human"), on sign-in and on the link request
  var tsLib = null, widgets = {};
  function turnstile() {
    return tsLib || (tsLib = new Promise(function (res, rej) {
      window.__tsReady = function () { res(window.turnstile); };
      var s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__tsReady'; s.async = true;
      s.onerror = function () { rej(new Error('blocked')); };
      document.head.appendChild(s);
    }));
  }
  function widget(el) {
    if (widgets[el]) return widgets[el];
    var w = widgets[el] = { token: '', id: null, waiters: [], failed: false };
    var give = function (t) { w.waiters.splice(0).forEach(function (f) { f(t); }); };
    turnstile().then(function (ts) {
      w.id = ts.render($(el), { sitekey: SITEKEY, appearance: 'interaction-only', action: 'team',
        callback: function (t) { w.token = t; give(t); }, 'expired-callback': function () { w.token = ''; }, 'error-callback': function () { w.token = ''; give(''); } });
    }).catch(function () { w.failed = true; give(''); });
    return w;
  }
  function take(w, ms) { return new Promise(function (res) { if (w.token) return res(w.token); if (w.failed) return res(''); w.waiters.push(res); setTimeout(function () { res(w.token || ''); }, ms); }); }
  function used(w) { w.token = ''; try { window.turnstile.reset(w.id); } catch (e) { /* not loaded */ } }

  // ---- sign in
  $('fSignin').addEventListener('submit', function (e) {
    e.preventDefault(); msg('siMsg', '');
    var email = $('siEmail').value.trim(), pw = $('siPw').value;
    if (!email || !pw) return msg('siMsg', 'Please enter your email and your password.');
    var w = widget('human1'); busy('siGo', true, 'Signing in…');
    take(w, 20000).then(function (t) {
      if (!t) { busy('siGo', false); return msg('siMsg', 'Please confirm you are human (the check just above the button), then press Sign in again.'); }
      api('login', { email: email, password: pw, human: t }).then(function (r) {
        busy('siGo', false); used(w);
        if (r._s === 200 && r.session) { $('siPw').value = ''; save({ token: r.session, expiresAt: r.expiresAt, me: r.me }); openCal(); return; }
        msg('siMsg', r.error || 'Sign-in didn\'t work. Please try again.');
      });
    });
  });
  $('toLink').addEventListener('click', function () { $('lkEmail').value = $('siEmail').value.trim(); msg('lkMsg', ''); show('gLink'); $('lkEmail').focus(); });
  $('toSignin').addEventListener('click', function () { show('gSignin'); $('siEmail').focus(); });

  // ---- ask for a setup / reset link
  $('fLink').addEventListener('submit', function (e) {
    e.preventDefault(); msg('lkMsg', '');
    var email = $('lkEmail').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return msg('lkMsg', 'Please enter your email address.');
    var w = widget('human2'); busy('lkGo', true, 'Sending…');
    take(w, 20000).then(function (t) {
      if (!t) { busy('lkGo', false); return msg('lkMsg', 'Please confirm you are human (the check just above the button), then press the button again.'); }
      api('link', { email: email, human: t }).then(function (r) {
        busy('lkGo', false); used(w);
        if (r._s === 200) return msg('lkMsg', (r.message || 'A link is on its way.') + ' Check your inbox (and spam folder).', true);
        msg('lkMsg', r.error || 'That didn\'t work. Please try again.');
      });
    });
  });

  // ---- choose a password (the emailed link: #setup=TOKEN&u=EMAIL; the token leaves the address bar at once)
  var hp = new URLSearchParams(location.hash.slice(1)), setupToken = hp.get('setup');
  if (setupToken) { $('suEmail').value = hp.get('u') || ''; try { history.replaceState(null, '', location.pathname); } catch (e) { /* old browser */ } }
  $('fSetup').addEventListener('submit', function (e) {
    e.preventDefault(); msg('suMsg', '');
    var a = $('suPw').value, b = $('suPw2').value;
    $('suPw').classList.toggle('bad', a.length < 10); $('suPw2').classList.toggle('bad', a !== b);
    if (a.length < 10) return msg('suMsg', 'Please use at least 10 characters.');
    if (a !== b) return msg('suMsg', 'The two passwords don\'t match. Please type them again.');
    busy('suGo', true, 'Saving…');
    api('password', { token: setupToken, password: a }).then(function (r) {
      busy('suGo', false);
      if (r._s === 200 && r.session) { $('suPw').value = $('suPw2').value = ''; setupToken = null; save({ token: r.session, expiresAt: r.expiresAt, me: r.me }); openCal(); toast('Password saved. Welcome, ' + r.me.first + '!'); return; }
      if (r.expired) { $('lkEmail').value = $('suEmail').value; show('gLink'); return msg('lkMsg', r.error); }
      if (r.field === 'password') $('suPw').classList.add('bad');
      msg('suMsg', r.error || 'That didn\'t work. Please try again.');
    });
  });

  // ---- time helpers (Jason's clock is Pacific; each person also sees their own when it differs)
  var myTz = ''; try { myTz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { myTz = ''; }
  var mine = !!myTz && myTz !== PT && (function () { try { new Intl.DateTimeFormat('en-US', { timeZone: myTz }).format(0); return true; } catch (e) { return false; } })();
  var fcache = {};
  function fmt(ms, tz, o) { var k = tz + JSON.stringify(o); var f = fcache[k] || (fcache[k] = new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: tz }, o))); return f.format(new Date(ms)); }
  function abbr(ms, tz) { try { var x = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(new Date(ms)).filter(function (p) { return p.type === 'timeZoneName'; })[0]; return x ? x.value : ''; } catch (e) { return ''; } }
  function clock(ms, tz) { return fmt(ms, tz, { hour: 'numeric', minute: '2-digit' }); }
  function range(a, z, tz) {
    var s = clock(a, tz), e = clock(z, tz), sm = /^(.*) (AM|PM)$/.exec(s), em = /^(.*) (AM|PM)$/.exec(e);
    return (sm && em && sm[2] === em[2] ? sm[1] + ' – ' + e : s + ' – ' + e) + ' ' + abbr(a, tz);
  }
  function parts(ms) { var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: PT, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = +x.value; }); return { y: p.year, m: p.month, d: p.day }; }
  function dayKey(ms) { var p = parts(ms); return p.y * 10000 + p.m * 100 + p.d; }
  function dayHead(ms) {
    var k = dayKey(ms), d = fmt(ms, PT, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    return k === dayKey(Date.now()) ? '<b>Today</b> · ' + esc(d) : k === dayKey(Date.now() + 86400e3) ? '<b>Tomorrow</b> · ' + esc(d) : esc(d);
  }
  function safeUrl(u) { return /^https?:\/\//i.test(String(u || '')) ? u : '#'; }
  function telOf(num, pin) {
    var raw = String(num || '').replace(/[^\d+]/g, ''), d = raw.replace(/\D/g, '');
    if (d.length < 7) return null;
    var n = raw.charAt(0) === '+' ? '+' + d : d.length === 10 ? '+1' + d : d.length === 11 && d.charAt(0) === '1' ? '+' + d : d;
    var p = String(pin || '').replace(/\D/g, '');
    return 'tel:' + n + (p ? ',,' + p + '#' : '');
  }
  function soonText(a, z) {
    var now = Date.now();
    if (now >= a && now < z) return ['Live now', true];
    if (a > now && a - now < 24 * 3600e3) { var m = Math.round((a - now) / 60000), h = Math.floor(m / 60); return ['Starts in ' + (h ? h + ' h ' : '') + (m % 60) + ' min', false]; }
    return ['', false];
  }

  // ---- the calendar
  var data = null, view = 'up', editing = {}, modalId = null, monthAt = null, timer = null;
  $('tzLine').textContent = 'Times are Pacific (Jason\'s time)' + (mine ? '. Your own time (' + abbr(Date.now(), myTz) + ') is under each.' : '.');
  function modalHtml(b) { return '<div class="acts" style="margin:0 0 10px;justify-content:flex-end"><button type="button" class="btn btn--ghost btn--small" data-closemodal>Close</button></div>' + card(b, true); }
  function find(id) { return data && data.bookings.filter(function (b) { return String(b.id) === String(id); })[0]; }
  function openCal() {
    show('cal'); load();
    clearInterval(timer);
    timer = setInterval(function () { if (!document.hidden && !$('cal').hidden) load(true); }, 60000);
  }
  function load(quiet) {
    return api('data').then(function (r) {
      if (r._s === 401) { save(null); clearInterval(timer); show('gSignin'); msg('siMsg', 'Please sign in again.'); return; }
      if (r._s !== 200) { if (!quiet) msg('calMsg', r.error || 'The calendar could not be loaded just now. It will try again in a minute.'); return; }
      msg('calMsg', ''); data = r;
      if (r.me && sess) { sess.me = r.me; save(sess); $('whoName').textContent = r.me.name; }
      render();
    });
  }
  function card(b, withDate) {
    var a = Date.parse(b.start_utc), z = Date.parse(b.end_utc), cx = b.status === 'cancelled', radio = b.format === 'radio';
    var s = soonText(a, z), h = '<article class="bk ' + (radio ? 'radio' : 'cam') + (cx ? ' cx' : '') + '" data-id="' + b.id + '"><div><div class="t">' + esc(range(a, z, PT));
    if (withDate) h += '<small>' + esc(fmt(a, PT, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })) + '</small>';
    if (mine) h += '<small>Your time: ' + esc(range(a, z, myTz)) + '</small>';
    if (b.host_tz && b.host_tz !== PT && b.host_tz !== myTz) h += '<small>Host\'s time: ' + esc(range(a, z, b.host_tz)) + '</small>';
    h += '</div>' + (cx ? '' : '<span class="soon' + (s[1] ? ' live' : '') + '" data-soon="' + a + '|' + z + '"' + (s[0] ? '' : ' hidden') + '>' + esc(s[0]) + '</span>') + '</div><div>';
    h += '<h3>' + esc(b.show_name) + '<span class="tag fmt">' + esc(b.formatLabel || (radio ? 'Radio / audio' : 'On camera')) + '</span>' + (cx ? '<span class="tag gray">Cancelled</span>' : '') + '</h3>';
    h += '<p class="meta">Host: <b>' + esc(b.host_name) + '</b> · <a href="mailto:' + esc(b.email) + '">' + esc(b.email) + '</a>' + (b.phone ? ' · <a href="' + esc(telOf(b.phone) || '#') + '">' + esc(b.phone) + '</a>' : '') +
      ' · <a href="' + esc(safeUrl(b.show_url)) + '" target="_blank" rel="noopener noreferrer">Show website ↗</a> · ' + esc(b.ref) + '</p>';
    h += '<div class="join">';
    if (b.join_url) h += '<div class="row"><span class="lbl">Video</span><a class="btn btn--red" href="' + esc(safeUrl(b.join_url)) + '" target="_blank" rel="noopener noreferrer">Join on ' + esc(b.platform || 'video') + ' ↗</a><button type="button" class="copy" data-copy="' + esc(b.join_url) + '">Copy link</button></div>';
    if (b.dial_in) {
      var tel = telOf(b.dial_in, b.dial_pin), label = b.dial_in + (b.dial_pin ? ' · PIN ' + b.dial_pin : '');
      h += '<div class="row"><span class="lbl">Dial-in</span>' + (tel ? '<a class="call" href="' + esc(tel) + '">Call ' + esc(label) + '</a>' : '<span class="call">' + esc(label) + '</span>') +
        '<button type="button" class="copy" data-copy="' + esc(label) + '">Copy</button></div>';
    }
    if (b.join_notes) h += '<p class="notes">' + esc(b.join_notes) + '</p>';
    if (!b.join_url && !b.dial_in && !cx && Date.parse(b.end_utc) > Date.now()) h += '<p class="none">No join details yet. Add the video link or dial-in once the host sends it.</p>';
    if (b.join_updated_by_name && b.join_updated_at) h += '<p class="by">Join details by ' + esc(b.join_updated_by_name) + ', ' + esc(fmt(Date.parse(b.join_updated_at), mine ? myTz : PT, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })) + '</p>';
    if (!cx) h += '<div class="acts"><button type="button" class="btn btn--ghost btn--small" data-edit="' + b.id + '">' + (b.join_url || b.dial_in ? 'Edit join details' : 'Add join details') + '</button>' +
      (z > Date.now() ? '<button type="button" class="linkish right" data-cancel="' + b.id + '">Cancel this booking</button>' : '') + '</div>';
    return h + '<div class="editslot"></div></div></div></article>';
  }
  function list(items, emptyText) {
    if (!items.length) return '<div class="empty">' + esc(emptyText) + '</div>';
    var h = '', last = null;
    items.forEach(function (b) { var a = Date.parse(b.start_utc), k = dayKey(a); if (k !== last) { h += '<p class="day">' + dayHead(a) + '</p>'; last = k; } h += card(b, false); });
    return h;
  }
  function render() {
    if (!data) return;
    var now = Date.now();
    var up = data.bookings.filter(function (b) { return Date.parse(b.end_utc) > now; });
    var live = up.filter(function (b) { return b.status === 'booked'; }).length;
    $('nUp').hidden = !live; $('nUp').textContent = live;
    var open = Object.keys(editing).length > 0;   // never redraw over a form someone is typing in
    if (!open) {
      $('vUp').innerHTML = list(up, 'No upcoming interviews yet. New bookings from theciaasset.com/book appear here.');
      $('vPast').innerHTML = list(data.bookings.filter(function (b) { return Date.parse(b.end_utc) <= now; }).reverse(), 'No past interviews in the last four months.');
      renderMonth(); renderBusy();
      if (modalId != null) { var b = find(modalId); if (b) $('pop').innerHTML = modalHtml(b); else closeModal(); }
    }
    tick();
  }
  function tick() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-soon]'), function (el) {
      var p = el.getAttribute('data-soon').split('|'), s = soonText(+p[0], +p[1]);
      el.textContent = s[0]; el.hidden = !s[0]; el.classList.toggle('live', s[1]);
    });
  }
  setInterval(tick, 30000);

  // ---- month
  function renderMonth() {
    if (!monthAt) { var p = parts(Date.now()); monthAt = { y: p.y, m: p.m }; }
    var y = monthAt.y, m = monthAt.m, first = new Date(Date.UTC(y, m - 1, 1)), lead = first.getUTCDay(), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    var by = {};
    data.bookings.forEach(function (b) { var p = parts(Date.parse(b.start_utc)); if (p.y === y && p.m === m) (by[p.d] = by[p.d] || []).push({ b: b, t: Date.parse(b.start_utc) }); });
    data.blocks.forEach(function (k) { var p = parts(Date.parse(k.start_utc)); if (p.y === y && p.m === m) (by[p.d] = by[p.d] || []).push({ k: k, t: Date.parse(k.start_utc) }); });
    var today = parts(Date.now()), name = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(first);
    var h = '<div class="mhead"><button type="button" class="btn btn--ghost btn--small" data-mon="-1" aria-label="Previous month">‹ Prev</button><h2>' + esc(name) + ' ' + y + '</h2>' +
      '<button type="button" class="btn btn--ghost btn--small" data-mon="1" aria-label="Next month">Next ›</button><button type="button" class="btn btn--ghost btn--small" data-mon="0">This month</button></div><div class="month">';
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach(function (d) { h += '<div class="wd">' + d + '</div>'; });
    for (var i = 0; i < lead; i++) h += '<div class="cell out"></div>';
    for (var d = 1; d <= days; d++) {
      var isToday = today.y === y && today.m === m && today.d === d;
      h += '<div class="cell' + (isToday ? ' today' : '') + '"><div class="dn">' + d + '</div>';
      (by[d] || []).sort(function (a, b) { return a.t - b.t; }).forEach(function (x) {
        if (x.k) { h += '<span class="chip busy" title="' + esc(x.k.whenPacific) + '">Busy' + (x.k.label ? ': ' + esc(x.k.label) : '') + '</span>'; return; }
        var b = x.b, t = clock(x.t, PT).replace(':00', '').replace(' ', '').toLowerCase();
        h += '<button type="button" class="chip' + (b.format === 'radio' ? ' radio' : '') + (b.status === 'cancelled' ? ' cx' : '') + '" data-open="' + b.id + '" title="' + esc(b.show_name + ' · ' + range(Date.parse(b.start_utc), Date.parse(b.end_utc), PT)) + '">' +
          (b.join_url || b.dial_in ? '<span class="ic" aria-label="join details added">●</span>' : '') + '<span class="tm">' + esc(t) + ' </span>' + esc(b.show_name) + '</button>';
      });
      h += '</div>';
    }
    $('vMonth').innerHTML = h + '</div><p class="note" style="margin-top:12px">Red: on camera · Blue: radio / audio · ● join details added · Click an interview to open it.</p>';
  }

  // ---- busy times
  var allDay = true;
  function renderBusy() {
    var now = Date.now(), up = data.blocks.filter(function (k) { return Date.parse(k.end_utc) > now; });
    $('busyList').innerHTML = up.length ? up.map(function (k) {
      return '<div class="busy"><div><b>' + esc(k.whenPacific) + '</b>' + (k.label ? '<small>' + esc(k.label) + '</small>' : '') + '</div><button type="button" class="btn btn--ghost btn--small" data-unblock="' + k.id + '">Remove</button></div>';
    }).join('') : '<div class="empty">No busy times blocked. Shows can book any open time from 7 AM to 7 PM Pacific.</div>';
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-allday]'), function (b) {
    b.addEventListener('click', function () {
      allDay = b.getAttribute('data-allday') === '1';
      Array.prototype.forEach.call(document.querySelectorAll('[data-allday]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      $('bkStartF').hidden = $('bkEndF').hidden = allDay;
    });
  });
  (function () { var t = new Date(), f = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }; $('bkDate').min = f(t); })();
  $('fBlock').addEventListener('submit', function (e) {
    e.preventDefault(); msg('bkMsg', '');
    var body = { date: $('bkDate').value, allDay: allDay, start: pickers.bkStart.get(), end: pickers.bkEnd.get(), label: $('bkLabel').value.trim() };
    if (!body.date) return msg('bkMsg', 'Please choose a date.');
    if (!allDay && (!body.start || !body.end)) return msg('bkMsg', 'Please choose the start and end times.');
    api('block', body).then(function (r) {
      if (r._s !== 200) return msg('bkMsg', r.error || 'That didn\'t work. Please try again.');
      $('bkLabel').value = ''; pickers.bkStart.set(''); pickers.bkEnd.set('');
      if (r.overlapsBookings && r.overlapsBookings.length) msg('bkMsg', 'Blocked. Heads up: it overlaps booked interview(s): ' + r.overlapsBookings.map(function (x) { return x.show_name + ' (' + x.ref + ')'; }).join(', ') + '. Those stay booked unless you cancel them.');
      else toast('Busy time blocked');
      load(true);
    });
  });

  // ---- time pickers (hours 1–12, minutes every 5, AM/PM: each shown once, no looping wheel)
  var pickers = {};
  function makePicker(host) {
    var id = host.getAttribute('data-tp'), st = { h: null, m: null, p: null, v: '' };
    host.innerHTML = '<button type="button" class="tpbtn empty" aria-haspopup="true" aria-expanded="false" aria-labelledby="' + id + 'Lbl ' + id + 'B" id="' + id + 'B"><span class="tpval">Choose a time</span>' + CLOCK + '</button><div class="tppop' + (host.getAttribute('data-right') ? ' right' : '') + '" hidden></div>';
    var btn = host.querySelector('.tpbtn'), pop = host.querySelector('.tppop');
    function draw() {
      var col = function (part, head, items) { return '<div class="tpcol ' + part + '"><div class="tph">' + head + '</div><div class="tpgrid">' + items.map(function (x) { return '<button type="button" data-part="' + part + '" data-v="' + x[0] + '" aria-pressed="' + (st[part] === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></div>'; };
      var hs = [], ms = []; for (var h = 1; h <= 12; h++) hs.push([h, String(h)]); for (var m = 0; m < 60; m += 5) ms.push([m, ':' + String(m).padStart(2, '0')]);
      pop.innerHTML = '<div class="tpcols">' + col('h', 'Hour', hs) + col('m', 'Minutes', ms) + col('p', 'AM/PM', [['AM', 'AM'], ['PM', 'PM']]) + '</div><button type="button" class="tpdone">Done</button>';
    }
    function set(v) {
      st.v = v || ''; var mm = /^(\d{1,2}):(\d{2})$/.exec(st.v);
      if (mm) { var H = +mm[1]; st.h = H % 12 || 12; st.m = +mm[2]; st.p = H < 12 ? 'AM' : 'PM'; } else { st.h = st.m = st.p = null; }
      btn.querySelector('.tpval').textContent = mm ? (st.h + ':' + mm[2] + ' ' + st.p) : 'Choose a time'; btn.classList.toggle('empty', !mm); draw();
    }
    function openIt(on) { pop.hidden = !on; btn.setAttribute('aria-expanded', String(on)); if (on) pop.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    btn.addEventListener('click', function () { var on = pop.hidden; Object.keys(pickers).forEach(function (k) { pickers[k].close(); }); openIt(on); });
    pop.addEventListener('click', function (e) {
      e.stopPropagation();
      if (e.target.closest('.tpdone')) { openIt(false); btn.focus(); return; }
      var b = e.target.closest('[data-part]'); if (!b) return;
      var part = b.getAttribute('data-part'), v = b.getAttribute('data-v');
      st[part] = part === 'p' ? v : +v;
      if (part === 'h') { if (st.m == null) st.m = 0; if (st.p == null) st.p = st.h >= 7 && st.h <= 11 ? 'AM' : 'PM'; }
      if (st.h == null) { draw(); return; }
      var H = (st.h % 12) + (st.p === 'PM' ? 12 : 0);
      set(String(H).padStart(2, '0') + ':' + String(st.m || 0).padStart(2, '0'));
    });
    draw();
    pickers[id] = { get: function () { return st.v; }, set: set, close: function () { openIt(false); } };
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-tp]'), makePicker);
  document.addEventListener('click', function (e) { if (!e.target.closest('.tp')) Object.keys(pickers).forEach(function (k) { pickers[k].close(); }); });

  // ---- one place for the calendar's clicks
  document.addEventListener('click', function (e) {
    var t = e.target, b;
    if ((b = t.closest('[data-view]'))) {
      view = b.getAttribute('data-view');
      Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      $('vUp').hidden = view !== 'up'; $('vMonth').hidden = view !== 'month'; $('vBusy').hidden = view !== 'busy'; $('vPast').hidden = view !== 'past';
      return;
    }
    if ((b = t.closest('[data-mon]'))) {
      var step = +b.getAttribute('data-mon');
      if (!step) { var p = parts(Date.now()); monthAt = { y: p.y, m: p.m }; } else { var mm = monthAt.m + step; monthAt = { y: monthAt.y + Math.floor((mm - 1) / 12), m: ((mm - 1) % 12 + 12) % 12 + 1 }; }
      renderMonth(); return;
    }
    if ((b = t.closest('[data-open]'))) { modalId = b.getAttribute('data-open'); var bk = find(modalId); if (bk) { $('pop').className = 'pop'; $('pop').innerHTML = modalHtml(bk); $('ov').hidden = false; $('pop').focus(); } return; }
    if ((b = t.closest('[data-copy]'))) {
      var v = b.getAttribute('data-copy');
      (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { toast('Copied'); }, function () { window.prompt('Copy this:', v); });
      return;
    }
    if ((b = t.closest('[data-edit]'))) { openEdit(b.closest('article'), b.getAttribute('data-edit')); return; }
    if ((b = t.closest('[data-closeedit]'))) { var art = b.closest('article'); art.querySelector('.editslot').innerHTML = ''; delete editing[b.getAttribute('data-closeedit')]; render(); return; }
    if ((b = t.closest('[data-cancel]'))) { askCancel(b.getAttribute('data-cancel')); return; }
    if ((b = t.closest('[data-unblock]'))) {
      api('unblock/' + b.getAttribute('data-unblock'), {}).then(function (r) { if (r._s === 200) { toast('Busy time removed'); load(true); } else msg('calMsg', r.error || 'That didn\'t work.'); });
      return;
    }
    if ((b = t.closest('[data-docancel]'))) {
      var id = b.getAttribute('data-docancel'); b.disabled = true;
      api('cancel/' + id, { confirm: true }).then(function (r) { closeModal(); if (r._s === 200) { toast('Booking cancelled'); load(true); } else msg('calMsg', r.error || 'That didn\'t work.'); });
      return;
    }
    if (t.closest('[data-closemodal]') || t === $('ov')) { if (!document.querySelector('#pop form.edit')) closeModal(); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('ov').hidden && !document.querySelector('#pop form.edit')) closeModal(); });
  function closeModal() { $('ov').hidden = true; $('pop').innerHTML = ''; modalId = null; }
  $('signout').addEventListener('click', function () {
    api('logout', {}).then(function () { save(null); data = null; clearInterval(timer); show('gSignin'); msg('siMsg', 'Signed out.', true); });
  });

  // ---- join details: add or edit
  function openEdit(art, id) {
    var b = find(id); if (!b || !art) return;
    editing[id] = true;
    var slot = art.querySelector('.editslot');
    slot.innerHTML = '<form class="edit" data-form="' + id + '" novalidate>' +
      '<label class="f"><span>Video join link <i>(Zoom, StreamYard, Riverside, Google Meet, Teams…)</i></span><input type="url" name="videoUrl" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="Paste the link the host sent" value="' + esc(b.join_url || '') + '"></label>' +
      '<div class="two"><label class="f"><span>Dial-in number</span><input type="tel" name="dialIn" placeholder="+1 646 555 0100" value="' + esc(b.dial_in || '') + '"></label>' +
      '<label class="f"><span>PIN / passcode</span><input type="text" name="dialPin" autocapitalize="off" spellcheck="false" value="' + esc(b.dial_pin || '') + '"></label></div>' +
      '<label class="f"><span>Notes for Jason <i>(optional)</i></span><textarea name="notes" rows="2" placeholder="e.g. The producer will text 10 minutes before. Join 5 minutes early.">' + esc(b.join_notes || '') + '</textarea></label>' +
      '<p class="msg" hidden></p><div class="acts"><button class="btn btn--red btn--small" type="submit">Save join details</button><button type="button" class="btn btn--ghost btn--small" data-closeedit="' + id + '">Cancel</button></div></form>';
    slot.querySelector('input').focus();
  }
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-form]'); if (!f) return;
    e.preventDefault();
    var id = f.getAttribute('data-form'), m = f.querySelector('.msg'), go = f.querySelector('[type=submit]');
    var body = { videoUrl: f.videoUrl.value.trim(), dialIn: f.dialIn.value.trim(), dialPin: f.dialPin.value.trim(), notes: f.notes.value.trim() };
    Array.prototype.forEach.call(f.querySelectorAll('.bad'), function (x) { x.classList.remove('bad'); });
    go.disabled = true;
    api('join/' + id, body).then(function (r) {
      go.disabled = false;
      if (r._s === 200) { delete editing[id]; toast(r.platform ? 'Saved. Join on ' + r.platform + ' is ready.' : 'Join details saved'); load(true); return; }
      if (r.field && f[r.field]) f[r.field].classList.add('bad');
      m.hidden = false; m.textContent = r.error || 'That didn\'t save. Please try again.';
    });
  });

  // ---- cancel (asks first)
  function askCancel(id) {
    var b = find(id); if (!b) return;
    modalId = null;
    $('pop').className = 'pop small';
    $('pop').innerHTML = '<h3>Cancel this booking?</h3><p><b>' + esc(b.show_name) + '</b> with ' + esc(b.host_name) + '<br>' + esc(fmt(Date.parse(b.start_utc), PT, { weekday: 'short', month: 'short', day: 'numeric' })) + ', ' + esc(range(Date.parse(b.start_utc), Date.parse(b.end_utc), PT)) + '</p>' +
      '<p class="note">The time opens up for other shows. The host is not emailed: the PR team lets them know.</p>' +
      '<div class="acts"><button type="button" class="btn btn--red" data-docancel="' + b.id + '">Yes, cancel the booking</button><button type="button" class="btn btn--ghost" data-closemodal>Keep it</button></div>';
    $('ov').hidden = false; $('pop').focus();
  }

  // ---- start
  if (setupToken) show('gSetup');
  else if (sess) openCal();
  else show('gSignin');
})();
