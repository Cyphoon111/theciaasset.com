/* theciaasset.com interactions (2026-10-10). No dependencies. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // A click on a window's dark backdrop closes it; a click on the card itself never does (Jason, 2026-11-15: "if I click on either
  // the left or right side of these form fields (far left or right side empty space) the form disappears. It should NOT
  // disappear upon clicking any part of this form card"). The backdrop and the card's own padding both report the window as
  // the click's target, so the click's place decides: only outside the card's edges.
  const onBackdrop = (dlg, e) => { if (e.target !== dlg) return false; const r = dlg.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };

  /* ---------- visitor analytics (Jason, 2026-11-29: "we need to be able to track all website traffic, know how long they were
     on the main page, did they attempt to purchase a product etc."). Anonymous and first-party: no cookies; the only thing
     kept in the browser is an opt-out (theciaasset.com/?notrack=1 for the owner's own visits; ?notrack=0 undoes it). Browsers
     that ask not to be tracked (Global Privacy Control, Do Not Track) and local test copies are left out. Small batches go to
     PitchZing (siteanalytics.mjs), which keeps no IP address; the owner's report is PitchZing's /owner/site-analytics.
     Recorded: the visit (where it came from), time the page was on screen and in use, how far down it was read, the sections
     reached, the buttons and links clicked, windows opened, videos played, shares, and each checkout step with why it stopped. */
  const track = (() => {
    const URL_T = 'https://pitchzing-haro.pitchzing.workers.dev/public/book-site/t';
    let off = /^(localhost|127\.|\[::1\])/.test(location.hostname);
    try {
      const sp = new URLSearchParams(location.search);
      if (sp.get('notrack') === '1') localStorage.setItem('tca_notrack', '1');
      if (sp.get('notrack') === '0') localStorage.removeItem('tca_notrack');
      if (localStorage.getItem('tca_notrack') === '1') off = true;
    } catch { /* storage blocked: counted as usual */ }
    if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1') off = true;
    if (off) return () => {};
    const view = (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 24);
    const sp = new URLSearchParams(location.search);
    const utm = { s: sp.get('utm_source'), m: sp.get('utm_medium'), c: sp.get('utm_campaign') };
    const queue = [];
    let first = true;
    const send = (leaving) => {
      if (!queue.length) return;
      const body = JSON.stringify({ v: view, p: location.pathname, u: utm, ...(first ? { r: document.referrer || '' } : {}), e: queue.splice(0, 40) });
      first = false;
      try {
        if (leaving && navigator.sendBeacon && navigator.sendBeacon(URL_T, new Blob([body], { type: 'text/plain' }))) return;
        fetch(URL_T, { method: 'POST', body, mode: 'no-cors', keepalive: true, headers: { 'content-type': 'text/plain' } }).catch(() => {});
      } catch { /* never in the visitor's way */ }
      if (queue.length) send(leaving);
    };
    // checkout steps go at once (a tab closed mid-checkout must not lose them); the rest in batches
    const NOW_TYPES = new Set(['checkout_open', 'checkout_error', 'pay_press', 'pay_blocked', 'pay_error', 'paid', 'share']);
    const t = (type, name, value) => { queue.push([type, name == null ? null : String(name).slice(0, 120), value == null ? null : value]); if (queue.length >= 30 || NOW_TYPES.has(type)) send(false); };
    t('view');
    setTimeout(() => send(false), 1500);
    setInterval(() => send(false), 15000);
    // time on screen and in use: the tab visible and the visitor active in the last 30 s, or a video or recording playing
    let active = 0, lastAct = Date.now(), lastTick = Date.now(), maxScroll = 0;
    const act = () => { lastAct = Date.now(); };
    ['scroll', 'mousemove', 'keydown', 'pointerdown', 'touchstart', 'wheel'].forEach((ev) => addEventListener(ev, act, { passive: true, capture: true }));
    const playing = () => [...document.querySelectorAll('video, audio')].some((m) => !m.paused && !m.muted);
    setInterval(() => {
      const now = Date.now();
      if (document.visibilityState === 'visible' && (now - lastAct < 30000 || playing())) active += now - lastTick;
      lastTick = now;
      const h = document.documentElement, pct = Math.min(100, Math.round((scrollY + innerHeight) * 100 / Math.max(1, h.scrollHeight)));
      if (pct > maxScroll) maxScroll = pct;
    }, 1000);
    const leave = () => { t('leave', null, Math.round(active)); t('scroll', null, maxScroll); send(true); };
    // and every 30 s while the page is in use, so a tab that is closed suddenly still has its time (the longest report counts)
    let reported = 0;
    setInterval(() => { if (active - reported >= 5000) { reported = active; t('leave', null, Math.round(active)); t('scroll', null, maxScroll); } }, 30000);
    addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') leave(); });
    addEventListener('pagehide', leave);
    // the sections reached (any part crossing the middle of the screen, so a section taller than the screen counts too), once each
    const seenSec = new Set();
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => es.forEach((e) => { const id = e.target.id; if (e.isIntersecting && id && !seenSec.has(id)) { seenSec.add(id); t('section', id); } }), { rootMargin: '-45% 0px -45% 0px', threshold: 0 });
      addEventListener('DOMContentLoaded', () => $$('main section[id]').forEach((s) => io.observe(s)));
      if (document.readyState !== 'loading') $$('main section[id]').forEach((s) => io.observe(s));
    }
    // every button and link pressed: its words (never anything typed), and where it was
    document.addEventListener('click', (e) => {
      const el = e.target && e.target.closest ? e.target.closest('a, button, [role="button"], summary') : null;
      if (!el) return;
      const name = (el.dataset.track || el.getAttribute('aria-label') || el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60) || (el.id ? `#${el.id}` : el.tagName.toLowerCase());
      const box = el.closest('dialog[id], section[id], header, footer');
      const where = box ? (box.id || box.tagName.toLowerCase()) : '';
      t('click', where ? `${where} · ${name}` : name);
    }, true);
    // windows opened (the video pop-up, the amount and pre-order windows, the checkout, share, press forms)
    const openSeen = new WeakSet();
    const watchDlg = (d) => new MutationObserver(() => { if (d.open && !openSeen.has(d)) { openSeen.add(d); t('window', d.id || d.className); } else if (!d.open) openSeen.delete(d); }).observe(d, { attributes: true, attributeFilter: ['open'] });
    const dlgs = () => $$('dialog').forEach(watchDlg);
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', dlgs); else dlgs();
    // videos and recordings started, once each per visit
    const played = new Set();
    document.addEventListener('play', (e) => {
      const m = e.target; if (!(m instanceof HTMLMediaElement)) return;
      const name = (m.id || m.className || (m.currentSrc || '').split('/').pop().split('?')[0] || 'media').slice(0, 60);
      if (!played.has(name)) { played.add(name); t('video', name); }
    }, true);
    return t;
  })();
  const ckLabel = (r) => (r ? `${r.kind || '?'}:${r.product || (r.cart ? 'cart' : '')}` : '?');

  /* ---------- a refresh (or Back) opens at the very top: no restored scroll, no leftover #section from the menu ---------- */
  const navEntry = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
  const fresh = !navEntry || navEntry.type === 'navigate';
  const toTop = () => { const h = document.documentElement, s = h.style.scrollBehavior; h.style.scrollBehavior = 'auto'; scrollTo(0, 0); h.style.scrollBehavior = s; };
  if (!fresh) {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    toTop();
    // a browser may still restore late; undo it once loading ends unless the reader has already started scrolling
    let moved = false;
    ['touchstart', 'wheel', 'keydown', 'pointerdown'].forEach((ev) => addEventListener(ev, () => { moved = true; }, { once: true, passive: true }));
    addEventListener('load', () => { if (!moved) toTop(); }, { once: true });
  }
  addEventListener('pageshow', (e) => { if (e.persisted) toTop(); });
  // the direct pre-order link, theciaasset.com/?preorder=1 (2026-11-23, for emails to readers: one of them wrote that the pre-order
  // button did not work): no opening screen (boot.js), no video pop-up, and the hardcover's pre-order window opens by itself
  const PREORDER_LINK = /[?&]preorder=/.test(location.search);

  /* ---------- human check: Cloudflare Turnstile, invisible to most visitors; it shows one box to tick only when it is unsure.
     The site key lives in <meta name="turnstile-sitekey">; empty turns the check off. A sign-up whose check cannot run
     (a blocked script) is still sent, and the list stores it marked for review. ---------- */
  const TS_KEY = ($('meta[name="turnstile-sitekey"]') || {}).content || '';
  const human = (() => {
    const boxes = new Map();
    let lib = null;
    const load = () => lib || (lib = new Promise((res, rej) => {
      if (!TS_KEY) return rej(new Error('off'));
      window.__tsReady = () => res(window.turnstile);
      const sc = document.createElement('script');
      sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__tsReady';
      sc.async = true; sc.onerror = () => rej(new Error('blocked'));
      document.head.appendChild(sc);
      setTimeout(() => rej(new Error('slow')), 12000);
    }));
    const settle = (st, t) => st.waiters.splice(0).forEach((fn) => fn(t));
    const mount = (el, onAsk) => {
      if (!el || boxes.has(el)) return boxes.get(el);
      const st = { id: null, token: '', waiters: [], asking: false, dead: !TS_KEY, onAsk };
      boxes.set(el, st);
      load().then((ts) => {
        st.id = ts.render(el, {
          sitekey: TS_KEY, appearance: 'interaction-only', theme: 'dark', action: 'signup', size: el.clientWidth && el.clientWidth < 310 ? 'compact' : 'normal',
          callback: (t) => { st.token = t; st.asking = false; el.classList.remove('is-asking'); settle(st, t); },
          'expired-callback': () => { st.token = ''; },
          'before-interactive-callback': () => { st.asking = true; el.classList.add('is-asking'); if (st.onAsk) st.onAsk(); },
          'error-callback': () => { st.dead = !st.asking; settle(st, ''); },
        });
      }).catch(() => { st.dead = true; settle(st, ''); });
      return st;
    };
    // one token per send (each is single-use): waits while the visitor is asked to tick the box, otherwise up to `ms`
    const token = (el, ms = 6000, onAsk) => new Promise((res) => {
      const st = mount(el, onAsk); if (onAsk) st.onAsk = onAsk;
      const take = (t) => { res(t || ''); if (t && st.id !== null && window.turnstile) { st.token = ''; try { window.turnstile.reset(st.id); } catch {} } };
      if (st.token) return take(st.token);
      if (st.dead) return res('');
      let done = false;
      const fin = (t) => { if (!done) { done = true; take(t); } };
      st.waiters.push(fin);
      const wait = () => setTimeout(() => { if (st.asking) wait(); else fin(''); }, ms);
      wait();
      if (st.asking && onAsk) onAsk();
    });
    // the token a box already holds, or '' (never waits)
    const ready = (el) => { const st = boxes.get(el); return (st && st.token) || ''; };
    // a check run out of sight once the visitor is already in (Jason, 2026-12-04): a fresh widget off the screen; its token
    // if Cloudflare is sure within `ms`, otherwise '' (it never asks for a tick here: nobody would see the box)
    const behind = (ms = 8000) => new Promise((res) => {
      if (!TS_KEY) return res('');
      const el = document.createElement('div');
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = 'position:fixed;left:-10000px;top:0;width:300px;height:70px;overflow:hidden;pointer-events:none';
      document.body.appendChild(el);
      let done = false, id = null;
      const fin = (t) => { if (done) return; done = true; clearTimeout(tm); try { if (id !== null) window.turnstile.remove(id); } catch {} el.remove(); res(t || ''); };
      const tm = setTimeout(() => fin(''), ms);
      load().then((ts) => {
        if (done) return;
        id = ts.render(el, { sitekey: TS_KEY, appearance: 'interaction-only', action: 'signup', callback: fin, 'error-callback': () => fin(''), 'before-interactive-callback': () => fin('') });
      }).catch(() => fin(''));
    });
    return { mount, token, ready, behind };
  })();

  /* ---------- sign-ups are never dropped: one that cannot be sent (no signal, a busy moment) is kept on this device and
     sent again a few seconds, then minutes later, and on the next visit, until the list confirms it ---------- */
  const SIGNUP_URL = 'https://pitchzing-haro.pitchzing.workers.dev/public/book-site/notify', QKEY = 'cia_signup_queue';
  const KNOWN_URL = 'https://pitchzing-haro.pitchzing.workers.dev/public/book-site/known';
  const MAILCHECK_URL = 'https://pitchzing-haro.pitchzing.workers.dev/public/book-store/email-check';   // the checkout's own (emailcheck.mjs)
  const readQ = () => { try { const q = JSON.parse(localStorage.getItem(QKEY) || '[]'); return Array.isArray(q) ? q : []; } catch { return []; } };
  const writeQ = (q) => { try { if (q.length) localStorage.setItem(QKEY, JSON.stringify(q.slice(-20))); else localStorage.removeItem(QKEY); } catch {} };
  let mem = [], qTimer = 0, qTry = 0, qBusy = false;
  const flushQ = async () => {
    if (qBusy) return; qBusy = true; clearTimeout(qTimer);
    let q = readQ(); if (!q.length) q = mem;
    const done = new Set();
    for (const body of q) {
      try {
        const r = await fetch(SIGNUP_URL, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        if (r.ok || r.status === 400) done.add(body.email.toLowerCase()); // 400 is a bad address: retrying cannot help
      } catch {}
    }
    // re-read, so an address added while these were sending is kept
    let left = readQ(); if (!left.length) left = mem;
    left = left.filter((b) => !done.has(b.email.toLowerCase()));
    mem = left; writeQ(left); qBusy = false;
    if (left.length) { const waits = [4, 15, 45, 120, 300]; qTimer = setTimeout(flushQ, waits[Math.min(qTry++, waits.length - 1)] * 1000); }
  };
  const queueSignup = (body) => {
    const q = readQ().filter((b) => b.email.toLowerCase() !== body.email.toLowerCase());
    q.push(body); mem = q; writeQ(q); qTry = 0;
    if (qBusy) { clearTimeout(qTimer); qTimer = setTimeout(flushQ, 1000); } else flushQ();
  };
  if (readQ().length) setTimeout(flushQ, 1500);
  addEventListener('online', () => { if (readQ().length || mem.length) { qTry = 0; flushQ(); } });

  /* ---------- opening screen: the visitor enters an email to open the file; that tap or key press also lets the browser play the shutter sound ---------- */
  const gate = $('#gate');
  let gateOpen = !gate || !document.documentElement.classList.contains('gate-on');
  const onGateOpen = [];
  if (!gateOpen) {
    const gateForm = $('#gateForm'), gateEmail = $('#gateEmail'), gateBtn = $('#gateBtn'), gateErr = $('#gateErr');
    const behind = [$('.skip'), $('.nav'), $('#main'), $('.foot')].filter(Boolean);
    behind.forEach((el) => { el.inert = true; });
    // a returning visitor's email is filled in, so one tap opens the file
    let known = '';
    try { known = localStorage.getItem('cia_email') || ''; } catch {}
    const isBack = () => document.documentElement.classList.contains('gate-back');   // a returning visitor: one tap, no email
    const focusGate = () => { if (!fine || gateOpen) return; if (isBack()) { if (gateBtn) gateBtn.focus({ preventScroll: true }); } else if (gateEmail) gateEmail.focus({ preventScroll: true }); };
    if (gateEmail) { if (known) gateEmail.value = known; if (!document.documentElement.classList.contains('gate-ask')) focusGate(); }
    const gateHuman = $('#gateHuman');
    if (!known && !isBack() && !document.documentElement.classList.contains('gate-ask')) human.mount(gateHuman);
    // The site opens at the very top (Jason, 2026-10-15): typing in the email box can scroll the page underneath (a phone's
    // keyboard does), and a link may carry a #section; neither survives the opening.
    const openGate = () => {
      if (gateOpen) return;
      gateOpen = true;
      behind.forEach((el) => { el.inert = false; });
      if (gateBtn) { const r = gateBtn.getBoundingClientRect(); gate.style.setProperty('--gx', `${Math.round(r.left + r.width / 2)}px`); gate.style.setProperty('--gy', `${Math.round(r.top + r.height / 2)}px`); }
      if (document.activeElement && gate.contains(document.activeElement)) document.activeElement.blur();
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      toTop();
      gate.classList.add('is-opening');
      setTimeout(() => { document.documentElement.classList.remove('gate-on'); gate.remove(); toTop(); }, reduce ? 30 : 860);
      onGateOpen.splice(0).forEach((fn) => fn());
    };
    // a returning visitor this browser has forgotten (cleared data, or Safari after a week away) may still be known to
    // PitchZing by network and browser together (Jason, 2026-10-17): then the site opens without the screen. It waits at
    // most 1.5 s for the answer before showing the screen's form.
    if (document.documentElement.classList.contains('gate-ask')) {
      const show = () => { document.documentElement.classList.remove('gate-ask'); if (!isBack() && !known) human.mount(gateHuman); focusGate(); };
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 1500);
      fetch(KNOWN_URL, { signal: ctl.signal, cache: 'no-store' }).then((r) => r.json())
        .then((j) => {
          // known to PitchZing: straight in, no tap (Jason, 2026-11-29: "make returning visitors go straight to the video")
          if (j && j.known) { try { localStorage.setItem('cia_in', '1'); } catch {} document.documentElement.classList.add('gate-skip'); document.documentElement.classList.remove('gate-ask'); openGate(); return; }
          show();
        })
        .catch(show).finally(() => clearTimeout(tm));
    }
    // Can the address receive mail? (Jason, 2026-12-04: "We need people to enter a valid email address.") Six of the first 422
    // sign-ups could not: gmail.con, hotmail.co, yahoo..com, email.vom, example.com and a made-up domain. The checkout's own
    // check (PitchZing emailcheck.mjs: does the domain have a mail server) is asked while the visitor types, so the tap rarely
    // waits; at the tap it waits at most 2 s. Only a definite "mail cannot be delivered there" keeps the screen shut, with the
    // likely fix one tap away. A check that fails, is refused or is slow lets the visitor in: nobody is held at the screen by
    // our side's trouble (Jason, 2026-12-04: "If they enter their email and submit they must be let in").
    const looksRight = (s) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s);
    const mailChecks = new Map();   // address → its check (an answer, or null when it could not be had)
    const mailCheck = (email) => {
      const k = email.toLowerCase();
      if (!mailChecks.has(k)) {
        const p = fetch(MAILCHECK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) })
          .then((r) => (r.ok ? r.json() : null)).catch(() => null);
        mailChecks.set(k, p);
        p.then((c) => { if (!c) mailChecks.delete(k); });   // no answer: asked again next time
      }
      return mailChecks.get(k);
    };
    const gateLabel = $('#gateBtnLabel'), gateLabelText = gateLabel ? gateLabel.textContent : '';
    let checkT = 0, busyT = 0, gateTry = 0, waitingFor = '';
    const gateBusy = (on) => { clearTimeout(busyT); if (gateLabel) gateLabel.textContent = on ? 'Opening…' : gateLabelText; gateForm.classList.toggle('is-busy', on); };
    const gateBad = (text, suggest) => {
      gateForm.classList.add('is-bad');
      gateErr.textContent = text || 'Please check your email address.';
      if (!suggest) { gateEmail.focus(); return; }
      gateErr.textContent = gateErr.textContent.replace(/\s*Did you mean [^?]*\?\s*$/, '');   // the fix is the button, said once
      const b = document.createElement('button'); b.type = 'button'; b.className = 'gate__fix'; b.textContent = `Use ${suggest}`;
      b.dataset.track = 'gate · use the suggested address';   // the visitor-analytics records a button's words: never an address
      b.addEventListener('click', () => { gateEmail.value = suggest; gateForm.classList.remove('is-bad'); gateErr.textContent = ''; if (gateForm.requestSubmit) gateForm.requestSubmit(); else gateBtn.click(); });
      gateErr.append(' ', b);
      b.focus({ preventScroll: true });   // a phone's keyboard closes, so the fix is in sight
    };
    if (gateEmail) gateEmail.addEventListener('input', () => {
      gateForm.classList.remove('is-bad'); gateErr.textContent = ''; human.mount(gateHuman);
      gateTry++; waitingFor = ''; gateBusy(false);   // a tap still waiting on its check is set aside: the next tap decides
      clearTimeout(checkT);
      const v = gateEmail.value.trim();
      if (looksRight(v) && v.toLowerCase() !== known.toLowerCase()) checkT = setTimeout(() => mailCheck(v), 500);
    });
    // The sign-up goes out with the human check's result, whatever it is: the token the box already holds, or one from a
    // check run out of sight after the visitor is in (up to 8 s). It is kept on this device at once, so a visitor who leaves
    // within those seconds is still sent (now, as the page closes, or on the next visit). Without a token PitchZing stores it
    // marked 'unverified' rather than refusing it.
    const signupBehind = (body) => {
      const now = human.ready(gateHuman);
      if (now) { queueSignup({ ...body, human: now }); return; }
      const q = readQ().filter((b) => b.email.toLowerCase() !== body.email.toLowerCase());
      q.push({ ...body, human: '' }); mem = q; writeQ(q);
      let sent = false;
      const send = (t) => { if (sent) return; sent = true; removeEventListener('pagehide', bye); queueSignup({ ...body, human: t }); };
      const bye = () => send('');
      addEventListener('pagehide', bye);
      human.behind(8000).then(send);
    };
    if (gateForm) gateForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (gateOpen) return;
      if (isBack()) { openGate(); return; }   // the tap itself opens the file and lets the shutter sound play
      const email = gateEmail.value.trim();
      if (!looksRight(email)) {
        gateForm.classList.add('is-bad');
        gateErr.textContent = email ? 'Please check your email address.' : 'Please enter your email address to open the file.';
        gateEmail.focus();
        return;
      }
      // Cloudflare's human check never holds the tap (Jason, 2026-12-04: "If they enter their email and submit they must be
      // let in. Cloudflare can still run its checks in the background but they should NOT be keeping visitors out of my
      // website." Before, the tap waited on it and a visitor Cloudflare was unsure of sat on "Checking…" until they ticked a
      // box). Only the mail check above may, and for 2 s at most. The tap itself has already woken the shutter sound (a
      // tap anywhere does), so the file opening a moment later still plays it.
      const letIn = () => {
        if (email.toLowerCase() !== known.toLowerCase()) {
          try { localStorage.setItem('cia_email', email); } catch {}
          signupBehind({ email, role: 'reader', site: 'theciaasset.com', page: location.href, via: 'gate', website: (gateForm.elements.website || {}).value || '' });
        }
        try { localStorage.setItem('cia_in', '1'); } catch {}   // the next visit opens straight into the site
        openGate();
      };
      if (email.toLowerCase() === known.toLowerCase()) { letIn(); return; }   // this browser's own address from an earlier visit
      if (waitingFor === email.toLowerCase()) return;   // a second tap on the same address: the first is still deciding
      const n = ++gateTry; waitingFor = email.toLowerCase();
      clearTimeout(checkT);
      busyT = setTimeout(() => { if (n === gateTry && !gateOpen) gateBusy(true); }, 250);   // only a wait you could notice shows
      Promise.race([mailCheck(email), new Promise((res) => setTimeout(() => res(null), 2000))]).then((c) => {
        if (n !== gateTry || gateOpen) return;   // typed again meanwhile, or already in
        waitingFor = ''; gateBusy(false);
        if (c && c.ok === false) { gateBad(c.error, c.suggest); return; }
        letIn();
      });
    });
  }
  const whenGateOpen = (fn) => { if (gateOpen) fn(); else onGateOpen.push(fn); };
  // the opening screen is wired: boot.js's safety net stands down (without this flag it opens the site itself)
  window.__ciaReady = true;

  /* ---------- toast ---------- */
  const toastEl = $('#toast');
  let toastT;
  const toast = (msg) => { if (!toastEl) return; toastEl.textContent = msg; toastEl.classList.add('is-on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('is-on'), 3600); };

  /* ---------- nav ---------- */
  const nav = $('.nav');
  const onScroll = () => nav && nav.classList.toggle('is-scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  // The logo (header and footer, href="#top") goes to the very top. #top is the sticky header itself, which a browser treats
  // as already in view, so the jump is made here; the address keeps no #top.
  $$('a[href="#top"]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  }));
  const menu = $('#navMenu'), links = $('#navLinks');
  if (menu && links) {
    menu.addEventListener('click', () => { const open = links.classList.toggle('is-open'); menu.setAttribute('aria-expanded', String(open)); menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); });
    links.addEventListener('click', (e) => { if (e.target.closest('a')) { links.classList.remove('is-open'); menu.setAttribute('aria-expanded', 'false'); } });
  }
  const navMap = new Map($$('.nav__links a').map((a) => [a.getAttribute('href').slice(1), a]));
  const secObs = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { navMap.forEach((a) => a.classList.remove('is-active')); const a = navMap.get(e.target.id); if (a) a.classList.add('is-active'); } }), { rootMargin: '-45% 0px -50% 0px' });
  navMap.forEach((_, id) => { const s = document.getElementById(id); if (s) secObs.observe(s); });

  /* ---------- reveal on scroll ---------- */
  const revObs = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); revObs.unobserve(e.target); } }), { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
  $$('.reveal').forEach((el) => revObs.observe(el));

  /* ---------- 3D book tilt ---------- */
  // every 3D book (the page's and, since 2026-10-17, the opening screen's) turns to face the pointer and eases back when it leaves
  if (fine && !reduce) $$('.hero__book').forEach((bookWrap) => {
    const book = $('.book', bookWrap); if (!book) return;
    let raf = 0;
    bookWrap.addEventListener('pointermove', (e) => {
      const b = bookWrap.getBoundingClientRect();
      const dx = (e.clientX - b.left) / b.width - 0.5, dy = (e.clientY - b.top) / b.height - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { book.style.setProperty('--ry', `${(12 - dx * 26).toFixed(2)}deg`); book.style.setProperty('--rx', `${(3 - dy * 10).toFixed(2)}deg`); });
    });
    bookWrap.addEventListener('pointerleave', () => { book.style.removeProperty('--ry'); book.style.removeProperty('--rx'); });
  });

  // The lens's shutter keeps quiet while the trailer pop-up is on screen (Jason, 2026-11-04: "the sound effects from my image
  // with the camera lens taking snap shots SHOULD NOT SOUND while this pop-up video is on the screen at any time"): `on` holds
  // every shot, `stop` cuts any already on its way. Closing the pop-up lets the next burst sound as normal.
  // Since 2026-11-04 (Jason: "THIS SOUND EFFECT SHOULD NEVER PLAY WHILE MY VIDEO POP-UP SIZZLE REEL IS EVEN UP ON THE SCREEN AT ANY
  // TIME"): while it is up the lens's sound engine is switched off as well (mute: the audio context suspended, and no tap may
  // wake it), and every other open tab of the site goes quiet too (a BroadcastChannel; each tab with the pop-up up repeats
  // its notice every 4 s, and a notice older than 12 s lapses, so a closed or crashed tab cannot keep the others quiet).
  // `away`: the visitor has scrolled down past the photo (the lens block below sets it; this tab only, other tabs are not told).
  const quiet = {
    on: false, local: false, away: false, remote: new Map(), stop: () => {}, mute: () => {}, unmute: () => {},
    set() { const on = this.local || this.away || this.remote.size > 0; if (on === this.on) return; this.on = on; if (on) { this.stop(); this.mute(); } else this.unmute(); },
    hold() { this.local = true; this.set(); quietSay(true); },
    release() { this.local = false; this.set(); quietSay(false); },
  };
  let quietBc = null;
  try { quietBc = new BroadcastChannel('cia-trailer-quiet'); } catch {}
  const QUIET_ID = Math.random().toString(36).slice(2);
  const quietSay = (open) => { try { if (quietBc) quietBc.postMessage({ id: QUIET_ID, open }); } catch {} };
  if (quietBc) {
    quietBc.onmessage = (e) => { const d = e.data || {}; if (!d.id || d.id === QUIET_ID) return; if (d.open) quiet.remote.set(d.id, Date.now()); else quiet.remote.delete(d.id); quiet.set(); };
    setInterval(() => {
      const old = Date.now() - 12000;
      quiet.remote.forEach((at, id) => { if (at < old) quiet.remote.delete(id); });
      if (quiet.local) quietSay(true);
      quiet.set();
    }, 4000);
    addEventListener('pagehide', () => { if (quiet.local) quietSay(false); });
  }
  // The lens does not start until the visitor has closed the trailer pop-up (Jason, 2026-11-04: "this animated video of me
  // should not even start playing until after the pop-up video is closed by the end user"): trailer.done(fn) runs fn once
  // the pop-up has been closed, or at once where there is no pop-up (a browser without <dialog>).
  const trailer = {
    closed: !($('#vpop') && typeof $('#vpop').showModal === 'function'), waiting: [],
    done(fn) { if (this.closed) fn(); else this.waiting.push(fn); },
    close() { if (this.closed) return; this.closed = true; this.waiting.splice(0).forEach((fn) => fn()); },
  };

  /* ---------- stamp: CLASSIFIED until the lens's first three-frame burst; on that burst's first frame it is stamped again,
     DECLASSIFIED, and stays so (Jason, 2026-10-17: "show the word: "CLASSIFIED" until the moment that the first triple clicks
     of the camera and the moment the triple clicks execute, I want the word to change from CLASSIFIED to DECLASSIFIED") ---------- */
  const stamp = $('#stamp'), stage = $('.hero__stage');
  let declassified = false;
  const declassify = () => {
    if (declassified || !stamp) return; declassified = true;
    stamp.firstElementChild.textContent = 'DECLASSIFIED';
    if (reduce) return;
    stamp.classList.remove('is-in'); void stamp.offsetWidth; stamp.classList.add('is-in');
    setTimeout(() => stage && stage.classList.add('is-thud'), 170);
  };

  /* ---------- lens: the viewfinder floats over the photo, zeroes in on the author's face and fires a three-frame burst ---------- */
  const lens = $('#lens');
  if (lens) {
    const frame = $('#lensFrame'), ticks = $('#scopeTicks'), flashEl = $('#lensFlash');
    const irisG = $('#scopeIris'), irisDark = $('#irisDark'), irisSeams = $('#irisSeams');
    const tcEl = $('#hudTc'), distEl = $('#hudDist'), statusEl = $('#hudStatus'), needle = $('#hudNeedle');
    const shotEls = $$('#hudShots i'), sndBtn = $('#lensSnd'), idTyped = $('#idTyped'), idRest = $('#idRest');
    const FX = parseFloat(lens.dataset.fx) / 100, FY = parseFloat(lens.dataset.fy) / 100, FR = parseFloat(lens.dataset.fr) || 0.17;
    const NAME = (idTyped && idRest) ? idTyped.textContent + idRest.textContent : '';
    const NS = 'http://www.w3.org/2000/svg';
    const text = (el, s) => { if (el && el.textContent !== s) el.textContent = s; };
    for (let i = 0; i < 72; i++) {
      const a = (i * 5 * Math.PI) / 180, big = i % 6 === 0, r1 = 104, r2 = big ? 113 : 109;
      const l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', (120 + r1 * Math.sin(a)).toFixed(2)); l.setAttribute('y1', (120 - r1 * Math.cos(a)).toFixed(2));
      l.setAttribute('x2', (120 + r2 * Math.sin(a)).toFixed(2)); l.setAttribute('y2', (120 - r2 * Math.cos(a)).toFixed(2));
      if (big) l.setAttribute('class', 'big');
      ticks.appendChild(l);
    }
    ['∞', '10', '5', '3', '2', '1.5', '1', '.7'].forEach((t, i) => {
      const a = ((-63 + i * 18) * Math.PI) / 180, r = 122;
      const tx = document.createElementNS(NS, 'text');
      tx.setAttribute('x', (120 + r * Math.sin(a)).toFixed(2)); tx.setAttribute('y', (122.5 - r * Math.cos(a)).toFixed(2)); tx.setAttribute('text-anchor', 'middle');
      tx.textContent = t; ticks.appendChild(tx);
    });

    /* Some browsers switch Web Audio off (Safari in Lockdown Mode). There the shutter plays from a recording of the same
       synthesised three-frame burst (assets/burst.*, frames 0.2 s apart = SHOT_GAP), through <audio> elements behind a small
       stand-in with the few AudioContext calls this code uses. One recording keeps the rhythm exact; the page measures how
       long the browser takes to start it and starts it that much early, so the first frame lands on the first flash.
       Each element is unlocked inside the visitor's tap or key press with a silent clip. The recording comes as AAC (.m4a)
       and WAV: Safari in Lockdown Mode refuses WAV ("NotSupportedError"), so AAC goes first wherever the browser says it can
       play it, and a refused format hands over to the next one at the visitor's next tap.
       Add ?sound=debug to the address to see on screen what the browser allows. */
    const sndDebug = /[?&]sound=debug\b/.test(location.search);
    const sndLog = (() => {
      if (!sndDebug) return () => {};
      const box = document.createElement('pre');
      box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;max-width:calc(100vw - 16px);max-height:40vh;overflow:auto;margin:0;padding:8px 10px;background:rgba(0,0,0,.85);color:#7CFC9A;font:11px/1.35 monospace;white-space:pre-wrap;border-radius:6px;pointer-events:none';
      document.addEventListener('DOMContentLoaded', () => document.body.appendChild(box));
      if (document.body) document.body.appendChild(box);
      return (m) => { box.textContent = `${new Date().toLocaleTimeString()} ${m}\n${box.textContent}`.slice(0, 4000); };
    })();
    const SND_FORMATS = [['m4a', 'audio/mp4; codecs="mp4a.40.2"'], ['wav', 'audio/wav']];
    sndLog(`AudioContext: ${window.AudioContext ? 'yes' : 'no'} · webkitAudioContext: ${window.webkitAudioContext ? 'yes' : 'no'} · Audio element: ${typeof Audio === 'function' ? 'yes' : 'no'}${typeof Audio === 'function' ? ' · can play ' + SND_FORMATS.map(([x, t]) => `${x}: ${new Audio().canPlayType(t) || 'no'}`).join(', ') : ''}`);
    function MediaCtx() {
      const ctx = this, sr = 44100, t0 = performance.now(), pool = [];
      const probe = new Audio(), fmts = SND_FORMATS.filter(([, t]) => probe.canPlayType(t)).concat(SND_FORMATS.filter(([, t]) => !probe.canPlayType(t)));
      let fi = 0, SHUTTER = '', SILENT = '';
      const useFormat = (i) => { fi = i; SHUTTER = new URL(`assets/burst.${fmts[i][0]}`, location.href).href; SILENT = new URL(`assets/silence.${fmts[i][0]}`, location.href).href; sndLog(`sound file format: ${fmts[i][0]}`); };
      useFormat(0);
      let at = 0, unlocking = null, lag = 40, burstT = 0; // lag: ms from play() to sound, measured on every burst
      const param = () => ({ value: 0 });
      const node = () => ({ connect() {}, gain: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), buffer: null });
      const setState = (s) => { if (ctx.state !== s) { ctx.state = s; sndLog(`sound state: ${s}`); if (ctx.onstatechange) ctx.onstatechange(); } };
      ctx.sampleRate = sr; ctx.state = 'suspended'; ctx.onstatechange = null; ctx.destination = node();
      Object.defineProperty(ctx, 'currentTime', { get: () => (performance.now() - t0) / 1000 });
      ctx.createGain = node; ctx.createDynamicsCompressor = node; ctx.createConvolver = node;
      ctx.createBuffer = (ch, n) => { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { length: n, sampleRate: sr, getChannelData: (i) => d[i] }; };
      for (let i = 0; i < 2; i++) { const el = new Audio(); el.preload = 'auto'; el.src = SHUTTER; el.ok = false; pool.push(el); }
      // the burst's first frame is due in `dueMs`; from frame k0 on (the visitor may unlock the sound mid-burst)
      const playAt = (dueMs, k0) => {
        if (ctx.state !== 'running' || document.hidden) return;
        const live = pool.filter((el) => el.ok); if (!live.length) return;
        const el = live[at++ % live.length];
        if (el.src !== SHUTTER) { el.src = SHUTTER; el.load(); }
        const late = Math.max(0, lag - dueMs); // already too late to start early enough: skip into the recording instead
        try { el.currentTime = k0 * 0.2 + late / 1000; } catch {}
        el.volume = 0.75;
        const asked = performance.now(), from = el.currentTime;
        el.play().then(() => {
          // measure when the recording really started moving and keep a running average of the browser's delay
          const t = () => {
            if (el.paused) return;
            if (el.currentTime > from + 0.001) { const d = Math.max(0, performance.now() - (el.currentTime - from) * 1000 - asked); if (d < 400) lag = lag * 0.5 + d * 0.5; sndLog(`burst played · start delay ${Math.round(d)} ms · now leading by ${Math.round(lag)} ms`); }
            else requestAnimationFrame(t);
          };
          requestAnimationFrame(t);
        }).catch((e) => sndLog(`burst refused: ${e && e.name}`));
      };
      ctx.playBurst = (dueMs, k0) => {
        clearTimeout(burstT);
        if (k0 >= 3) return;
        const wait = dueMs - lag;
        if (wait <= 4) playAt(dueMs, k0); else burstT = setTimeout(() => playAt(lag, k0), wait);
      };
      ctx.createBufferSource = () => ({ buffer: null, playbackRate: param(), onended: null, connect() {}, start() {}, stop() {} });
      // play() has to start inside the tap; an element the browser refuses waits for the next tap. One allowed element is enough.
      ctx.resume = () => {
        if (pool.every((el) => el.ok)) { setState('running'); return Promise.resolve(); }
        if (unlocking) return unlocking;
        unlocking = Promise.allSettled(pool.filter((el) => !el.ok).map((el) => {
          el.src = SILENT;
          return el.play().then(() => { el.pause(); el.ok = true; el.src = SHUTTER; el.load(); })
            .catch((e) => { sndLog(`unlock refused (${fmts[fi][0]}): ${e && e.name} ${e && e.message ? '· ' + e.message : ''}`); if (e && e.name === 'NotSupportedError') el.unsupported = true; el.src = SHUTTER; throw e; });
        })).then(() => {
          unlocking = null;
          if (pool.some((el) => el.ok)) { setState('running'); return; }
          // this browser cannot decode the format: switch every element to the next one, ready for the next tap
          if (pool.some((el) => el.unsupported) && fi + 1 < fmts.length) { useFormat(fi + 1); pool.forEach((el) => { el.unsupported = false; el.src = SHUTTER; }); }
        });
        return unlocking;
      };
      ctx.suspend = () => { clearTimeout(burstT); pool.forEach((el) => el.pause()); setState('suspended'); return Promise.resolve(); };
      ctx.stopBurst = () => { clearTimeout(burstT); pool.forEach((el) => el.pause()); };   // the trailer pop-up opened (quiet)
    }

    /* shutter sound, synthesised in the browser (no audio file). Browsers allow sound only after the visitor's first tap, click or key press. */
    const AC = window.AudioContext || window.webkitAudioContext || (typeof Audio === 'function' ? MediaCtx : null);
    const snd = { ctx: null, buf: null, bus: null, pref: null };
    try { snd.pref = localStorage.getItem('cia_sound'); } catch {}
    const soundOn = () => snd.pref !== 'off';
    const savePref = (val) => { snd.pref = val; try { localStorage.setItem('cia_sound', val); } catch {} };
    const audioLive = () => !!snd.ctx && snd.ctx.state === 'running';
    const biquad = (type, f0, q, sr) => {
      const w = (2 * Math.PI * f0) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al;
      const [b0, b1, b2] = type === 'bp' ? [al, 0, -al] : type === 'hp' ? [(1 + cs) / 2, -(1 + cs), (1 + cs) / 2] : [(1 - cs) / 2, 1 - cs, (1 - cs) / 2];
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      return (xn) => { const yn = (b0 * xn + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = xn; y2 = y1; y1 = yn; return yn; };
    };
    // one frame of an SLR: mirror up + first curtain, second curtain + mirror down, then the motor re-cocking the shutter
    const shutterBuffer = (c) => {
      const sr = c.sampleRate, n = Math.round(sr * 0.15), b = c.createBuffer(1, n, sr), d = b.getChannelData(0);
      let seed = 1234567; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
      const hit = (t0, amp, fc, q, modes, thud) => {
        const bp = biquad('bp', fc, q, sr), s0 = Math.round(t0 * sr), s1 = Math.min(n, s0 + Math.round(0.045 * sr));
        for (let i = s0; i < s1; i++) {
          const t = (i - s0) / sr;
          let val = 2.4 * bp(rnd() * Math.exp(-t / 0.0018));
          for (const [fq, dec, a] of modes) val += a * Math.exp(-t / dec) * Math.sin(2 * Math.PI * fq * t);
          if (thud) val += thud[1] * Math.exp(-t / thud[2]) * Math.sin(2 * Math.PI * thud[0] * t);
          d[i] += amp * val;
        }
      };
      hit(0, 1, 4300, 0.9, [[3200, 0.006, 0.32], [5400, 0.004, 0.22], [7700, 0.0025, 0.14]], [118, 0.22, 0.012]);
      hit(0.0042, 0.32, 6200, 1.3, [[4800, 0.003, 0.18]], null);
      hit(0.047, 0.95, 2700, 0.8, [[1700, 0.009, 0.34], [2950, 0.006, 0.28], [4600, 0.004, 0.18]], [152, 0.48, 0.02]);
      hit(0.0555, 0.3, 3600, 1, [[2350, 0.004, 0.18]], null);
      const bp = biquad('bp', 980, 1.3, sr), lp = biquad('lp', 2600, 0.7, sr), m0 = Math.round(0.058 * sr), m1 = Math.min(n, Math.round(0.122 * sr));
      for (let i = m0; i < m1; i++) {
        const t = (i - m0) / sr, env = Math.min(1, t / 0.006) * Math.min(1, (m1 - i) / sr / 0.016);
        d[i] += 0.8 * env * lp(bp(rnd()) * (0.5 + 0.5 * Math.sign(Math.sin(2 * Math.PI * 235 * t))));
      }
      const hp = biquad('hp', 80, 0.7, sr); let pk = 1e-9;
      for (let i = 0; i < n; i++) { d[i] = hp(d[i]); pk = Math.max(pk, Math.abs(d[i])); }
      for (let i = 0; i < n; i++) d[i] *= 0.92 / pk;
      return b;
    };
    const roomBuffer = (c) => {
      const sr = c.sampleRate, n = Math.round(sr * 0.25), b = c.createBuffer(2, n, sr);
      for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.04)); }
      return b;
    };
    // Sound is ON by default. Browsers let a page play sound only after the visitor's first tap, click or key press (or when the
    // visitor allows the site to autoplay), so the audio is tried at load and switched on by the first interaction anywhere.
    const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'];
    let firstLive = false, onFirstLive = () => {};
    const paintSnd = () => {
      if (!sndBtn) return;
      const s = !soundOn() ? 'off' : audioLive() ? 'on' : 'armed';
      sndBtn.dataset.state = s;
      sndBtn.setAttribute('aria-pressed', String(s !== 'off'));
      sndBtn.setAttribute('aria-label', s === 'off' ? 'Turn on the shutter sound' : s === 'on' ? 'Turn off the shutter sound' : 'Play the shutter sound');
      text(sndBtn.querySelector('.lens__snd-l'), s === 'off' ? 'Sound off' : s === 'on' ? 'Sound on' : fine ? 'Click to hear' : 'Tap to hear');
      text(sndBtn.querySelector('.lens__snd-s'), s === 'off' ? 'Off' : s === 'on' ? 'On' : fine ? 'Click' : 'Tap');
    };
    let armed = false;
    const arm = () => { if (armed || !AC) return; armed = true; GESTURES.forEach((ev) => addEventListener(ev, onGesture, true)); };
    const disarm = () => { if (!armed) return; armed = false; GESTURES.forEach((ev) => removeEventListener(ev, onGesture, true)); };
    const goneLive = () => { disarm(); if (!firstLive) { firstLive = true; onFirstLive(); } };
    const onGesture = (e) => {
      if (quiet.on || !soundOn() || (e.target && e.target.closest && e.target.closest('#lensSnd'))) return;   // the pop-up is up: taps there do not wake the shutter
      audio(true);
    };
    const audio = (gesture) => {
      if (!AC) return null;
      if (!snd.ctx) {
        try { snd.ctx = new AC({ latencyHint: 'interactive' }); } catch { try { snd.ctx = new AC(); } catch { return null; } }
        const c = snd.ctx, master = c.createGain(), comp = c.createDynamicsCompressor(), room = c.createConvolver(), wet = c.createGain();
        master.gain.value = 0.55; wet.gain.value = 0.14;
        comp.threshold.value = -12; comp.knee.value = 6; comp.ratio.value = 4; comp.attack.value = 0.001; comp.release.value = 0.06;
        room.buffer = roomBuffer(c);
        master.connect(comp); master.connect(room); room.connect(wet); wet.connect(comp); comp.connect(c.destination);
        snd.bus = master; snd.buf = shutterBuffer(c);
        // a phone can pause the audio later (another app, a call, a locked screen): re-arm so the next tap brings it back
        c.onstatechange = () => { paintSnd(); if (audioLive()) goneLive(); else if (soundOn()) arm(); };
        if (audioLive()) { disarm(); firstLive = true; }
      }
      if (quiet.on) { paintSnd(); return snd.ctx; }   // switched off while the trailer pop-up is up
      if (snd.ctx.state !== 'running') snd.ctx.resume().catch(() => {});
      // iPhone: starting a silent sound inside the tap is what unlocks audio there
      if (gesture) { try { const s = snd.ctx.createBufferSource(); s.buffer = snd.ctx.createBuffer(1, 1, snd.ctx.sampleRate); s.connect(snd.ctx.destination); s.start(0); } catch {} }
      paintSnd();
      return snd.ctx;
    };
    const pending = new Set();
    const clickAt = (when) => {
      if (document.hidden || quiet.on) return;
      const c = snd.ctx, s = c.createBufferSource(), g = c.createGain();
      s.buffer = snd.buf; s.playbackRate.value = 0.97 + Math.random() * 0.06; g.gain.value = 0.85 + Math.random() * 0.15;
      s.connect(g); g.connect(snd.bus); s.onended = () => pending.delete(s); pending.add(s); s.start(Math.max(c.currentTime, when));
    };
    const silence = () => {
      pending.forEach((s) => { try { s.stop(); } catch {} }); pending.clear();
      if (snd.ctx && snd.ctx.state === 'running') snd.ctx.suspend().catch(() => {});
    };
    quiet.stop = () => { pending.forEach((s) => { try { s.stop(); } catch {} }); pending.clear(); if (snd.ctx && snd.ctx.stopBurst) snd.ctx.stopBurst(); };
    quiet.mute = () => { if (snd.ctx && snd.ctx.state === 'running') snd.ctx.suspend().catch(() => {}); };
    quiet.unmute = () => { if (snd.ctx && soundOn() && !document.hidden) snd.ctx.resume().catch(() => {}); };
    const whenLive = (fn) => { if (!snd.ctx || quiet.on) return; if (audioLive()) fn(); else snd.ctx.resume().then(() => { if (audioLive()) fn(); }).catch(() => {}); };
    if (AC) arm();
    // leaving the tab silences everything at once; coming back asks the browser to resume (allowed once the visitor has interacted)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) silence();
      else if (snd.ctx && soundOn() && !audioLive() && !quiet.on) snd.ctx.resume().catch(() => {});
    });
    addEventListener('pagehide', silence);
    // No shutter once the visitor scrolls down past the photo (Jason, 2026-12-04: "when visitors to the website scroll down below
    // my personal image on the top of the website and get to this area [the Available Now and Media buttons, As seen on, Also
    // available on, Share the book, On YouTube] that they no longer here the camera snapshots sound effect. They should stop by
    // this point on the website."). The moment the bottom of the photo rises above the middle of the screen (the rows under it
    // then fill the lower half), any shot already on its way is cut and the sound engine is switched off, as for the trailer
    // pop-up (quiet). Scrolling back up brings the sound back. The photo's flashes go on without sound. A page opened at the very
    // top never counts as scrolled past, so a very tall screen still hears the first burst.
    const awayCheck = () => {
      awayCheck.q = 0;
      const away = scrollY > 0 && frame.getBoundingClientRect().bottom < innerHeight * 0.5;
      if (away !== quiet.away) { quiet.away = away; quiet.set(); paintSnd(); }
    };
    const awayQueue = () => { if (!awayCheck.q) awayCheck.q = requestAnimationFrame(awayCheck); };
    addEventListener('scroll', awayQueue, { passive: true });
    addEventListener('resize', awayQueue, { passive: true });
    awayCheck();

    /* geometry */
    let W = 0, H = 0, R = 90, SD = 214, x = 0, y = 0;
    const set = (k, val) => frame.style.setProperty(k, val);
    const measure = () => {
      const b = frame.getBoundingClientRect(), w0 = W, h0 = H;
      W = b.width; H = b.height; R = Math.max(52, Math.round(W * FR)); SD = Math.round((240 * R) / 101);
      set('--fw', `${W}px`); set('--fh', `${H}px`); set('--d', `${R * 2}px`); set('--sd', `${SD}px`);
      if (w0 && h0) { x *= W / w0; y *= H / h0; }
    };
    const ZOOM0 = 1.04, ZOOM1 = 1.27, DIM1 = 0.32, SNAP0 = 1.34;
    const v = { blur: 0, zoom: ZOOM0, snap: SNAP0, ring: 0, dim: 0, ss: 1 };
    const shown = {};
    const put = (k, val) => { if (shown[k] !== val) { shown[k] = val; set(k, val); } };
    // the sharp circle, the photo inside it and the scope are moved on their own elements in the same frame, so they cannot drift apart
    const winEl = $('.lens__win', frame), sharpEl = $('.lens__sharp', frame), scopeEl = $('#scopePos');
    const st = (el, k, val) => { if (el && el.style[k] !== val) el.style[k] = val; };
    const apply = (px, py) => {
      const wx = (px - R).toFixed(1), wy = (py - R).toFixed(1), ox = px.toFixed(1), oy = py.toFixed(1);
      st(winEl, 'transform', `translate3d(${wx}px, ${wy}px, 0)`);
      st(sharpEl, 'transformOrigin', `${ox}px ${oy}px`);
      st(sharpEl, 'transform', `translate3d(${(R - px).toFixed(1)}px, ${(R - py).toFixed(1)}px, 0) scale(${v.zoom.toFixed(4)})`);
      st(sharpEl, 'filter', `grayscale(1) contrast(1.42) brightness(1.02) blur(${v.blur.toFixed(2)}px)`);
      st(scopeEl, 'transform', `translate3d(${(px - SD / 2).toFixed(1)}px, ${(py - SD / 2).toFixed(1)}px, 0) scale(${v.ss.toFixed(4)})`);
      put('--ox', `${ox}px`); put('--oy', `${oy}px`);
      put('--snap', v.snap.toFixed(3)); put('--ring', `${v.ring.toFixed(1)}deg`); put('--dim', v.dim.toFixed(3));
    };
    const status = (s) => text(statusEl, s);

    /* motion helpers */
    const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
    const inOut = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));
    const out3 = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
    // step response of a damped spring from 0 to 1; it overshoots when z < 1
    const spring = (t, w, z) => { if (t <= 0) return 0; const wd = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t)); };
    // Catmull-Rom path through points given as fractions of the frame, walked at constant speed
    const cr = (P, u) => {
      const n = P.length - 1, i = Math.min(n - 1, Math.floor(u)), s = u - i;
      const p0 = P[i - 1] || [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]], p1 = P[i], p2 = P[i + 1];
      const p3 = P[i + 2] || [2 * P[n][0] - P[n - 1][0], 2 * P[n][1] - P[n - 1][1]];
      const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * s + (2 * a - 5 * b + 4 * c - d) * s * s + (3 * b - a - 3 * c + d) * s * s * s);
      return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
    };
    const mkPath = (P) => {
      const n = P.length - 1, M = 160, us = [0], ls = [0];
      let prev = cr(P, 0);
      for (let k = 1; k <= M; k++) { const u = (k / M) * n, p = cr(P, u); us.push(u); ls.push(ls[k - 1] + Math.hypot((p[0] - prev[0]) * W, (p[1] - prev[1]) * H)); prev = p; }
      return { P, us, ls, len: ls[M] };
    };
    const along = (pa, frac) => {
      const L = frac * pa.len, ls = pa.ls; let lo = 0, hi = ls.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ls[m] < L) lo = m; else hi = m; }
      const t = (L - ls[lo]) / Math.max(1e-6, ls[hi] - ls[lo]);
      return cr(pa.P, pa.us[lo] + (pa.us[hi] - pa.us[lo]) * t);
    };
    const ENTRY = [-0.32, 0.9];
    const PATHS = [
      [[0.28, 0.8], [0.68, 0.7], [0.79, 0.44], [0.64, 0.29]],
      [[0.74, 0.79], [0.38, 0.63], [0.18, 0.42], [0.25, 0.27]],
      [[0.5, 0.58], [0.81, 0.38], [0.76, 0.16], [0.63, 0.1]],
      [[0.4, 0.74], [0.2, 0.52], [0.52, 0.42], [0.67, 0.25]],
    ];

    /* the shutter: a seven-blade iris closes and reopens inside the lens on every frame */
    const NB = 7; let irisOn = false;
    const drawIris = (a) => {
      if (a >= 101.5) { if (irisOn) { irisG.style.display = 'none'; irisOn = false; } return; }
      if (!irisOn) { irisG.style.display = 'block'; irisOn = true; }
      const tw = 0.35 + (1 - a / 102) * 0.75, rv = a / Math.cos(Math.PI / NB);
      let poly = '', seams = '';
      for (let k = 0; k < NB; k++) {
        const th = tw + (k * 2 * Math.PI) / NB, va = th + Math.PI / NB, vx = 120 + rv * Math.cos(va), vy = 120 + rv * Math.sin(va);
        poly += `${k ? 'L' : 'M'}${vx.toFixed(2)} ${vy.toFixed(2)}`;
        seams += `M${vx.toFixed(2)} ${vy.toFixed(2)}l${(-Math.sin(th) * 170).toFixed(1)} ${(Math.cos(th) * 170).toFixed(1)}`;
      }
      irisDark.setAttribute('d', `M18 120a102 102 0 1 0 204 0a102 102 0 1 0-204 0Z${poly}Z`);
      irisSeams.setAttribute('d', seams);
    };
    const flash = () => { if (flashEl && flashEl.animate) flashEl.animate([{ opacity: 0.22 }, { opacity: 0 }], { duration: 200, easing: 'cubic-bezier(.2,.7,.2,1)' }); };
    const setShots = (k) => shotEls.forEach((el, i) => el.classList.toggle('on', i < k));

    // where each pass zeroes in and fires its burst (Jason, 2026-10-17): his face, then his pocket square, then his hand
    // holding the cup of coffee, and round again. Fractions of the photo; the ID tag comes up on the face only.
    const TARGETS = [
      { x: FX, y: FY, face: true, found: 'FACE DETECTED' },
      { x: 0.599, y: 0.405, face: false, found: 'OBJECT DETECTED' },   // the pocket square
      { x: 0.464, y: 0.649, face: false, found: 'OBJECT DETECTED' },   // the hand holding the coffee
    ];
    let tgt = TARGETS[0];
    /* timeline: wait → float → hover → snap → locked (burst) → hold → float … */
    let T = 0, phase = 'idle', t0 = 0, cyc = 0, pathNow = null, dur = 4.4, appr = [FX, FY], lockT = 0;
    let from = [FX, FY], fromZoom = ZOOM0, fromDim = 0, fromSnap = SNAP0, fFrom = 0.6, f = 0.5, lastF = 0.5;
    let shotsAt = [], fired = 0, burstSound = false, holdUntil = 0, idT0 = -1, idN = -1;
    const blinks = [], kicks = [];
    const idShow = (now) => { idT0 = now; idN = -1; lens.classList.add('is-id'); };
    const idHide = () => { idT0 = -1; lens.classList.remove('is-id'); };
    const toFloat = () => {
      tgt = TARGETS[cyc % TARGETS.length];
      const pts = PATHS[cyc % PATHS.length], last = pts[pts.length - 1];
      const dx = (last[0] - tgt.x) * W, dy = (last[1] - tgt.y) * H, dl = Math.hypot(dx, dy) || 1;
      appr = [tgt.x + ((dx / dl) * R * 0.95) / W, tgt.y + ((dy / dl) * R * 0.95) / H];
      pathNow = mkPath([cyc === 0 ? ENTRY : [x / W, y / H], ...pts, appr]);
      fromZoom = v.zoom; fromDim = v.dim; fromSnap = v.snap; fFrom = f;
      dur = cyc === 0 ? 3.2 : 4.3; phase = 'float'; t0 = T;
      lens.classList.remove('is-locked', 'is-burst'); setShots(0); idHide(); status('SCANNING');
    };
    const toHover = () => { phase = 'hover'; t0 = T; status(tgt.found); };
    // the focus bites, the brackets lock red and the first frame is taken at the same instant, LOCK_AT into the zero-in
    const LOCK_AT = 0.45, SHOT_GAP = 0.2;
    let shotWall = [];
    const soundShots = (k0) => {
      if (quiet.on || !audioLive() || !soundOn() || !snd.buf) return false;
      // scheduled ahead, minus the output device's delay beyond the screen's own ~25 ms (Bluetooth speakers and AirPods add up to a quarter second)
      if (snd.ctx.playBurst) { snd.ctx.playBurst(shotWall[k0] - performance.now(), k0); return true; } // no Web Audio: one recorded burst
      const now = snd.ctx.currentTime, lat = Math.max(0, (snd.ctx.outputLatency || 0) + (snd.ctx.baseLatency || 0) - 0.025), p = performance.now();
      for (let k = k0; k < 3; k++) clickAt(now + Math.max(0, (shotWall[k] - p) / 1000 - lat));
      return true;
    };
    let burstNo = 0;
    const planShots = (at) => {
      const p = performance.now();
      shotsAt = [at, at + SHOT_GAP, at + 2 * SHOT_GAP]; shotWall = shotsAt.map((t) => p + (t - T) * 1000); fired = 0; burstNo++; setShots(0);
      burstSound = soundShots(0);
      if (!burstSound && snd.ctx && soundOn() && !quiet.on) {
        const n = burstNo;
        snd.ctx.resume().then(() => { if (audioLive() && n === burstNo && (phase === 'snap' || phase === 'locked') && !burstSound && fired < 3) burstSound = soundShots(fired); }).catch(() => {});
      }
    };
    const burstAt = (at) => { planShots(at); lens.classList.add('is-burst'); };
    const toSnap = () => {
      phase = 'snap'; t0 = T; from = [x / W, y / H]; fromZoom = v.zoom; fromDim = v.dim; fromSnap = v.snap; fFrom = clamp(Math.abs(f) + 0.25, 0.55, 1);
      idHide(); status('FOCUSING'); planShots(T + LOCK_AT);
    };
    const lockOn = () => {
      phase = 'locked'; lockT = T;
      lens.classList.remove('is-locked'); void lens.offsetWidth; lens.classList.add('is-locked', 'is-burst');
      status('SUBJECT ACQUIRED'); if (tgt.face) idShow(T);
    };
    const nudge = () => { if (!sndBtn || !soundOn() || audioLive()) return; sndBtn.classList.remove('is-nudge'); void sndBtn.offsetWidth; sndBtn.classList.add('is-nudge'); clearTimeout(nudge.t); nudge.t = setTimeout(() => sndBtn.classList.remove('is-nudge'), 1800); };
    const fire = () => { blinks.push(T); if (!reduce) kicks.push(T); fired++; setShots(fired); flash(); if (fired === 1) { nudge(); declassify(); } };
    onFirstLive = () => {
      if ((phase === 'snap' || phase === 'locked') && !burstSound && fired < 3) { burstSound = soundShots(fired); return; }
      if (!live || visRatio < 0.5) return;
      if (phase === 'hold') { phase = 'locked'; burstAt(T + 0.2); } // during a glide the burst comes at the end of it, with sound
    };
    const afterUnlock = () => whenLive(() => { paintSnd(); if ((phase === 'snap' || phase === 'locked') && !burstSound && fired < 3) burstSound = soundShots(fired); });

    // timecode, 24 fps
    const tcBase = ((0 * 60 + 47) * 60 + 12) * 24, tStart = performance.now();
    const pad = (n) => String(n).padStart(2, '0');
    const tc = (now) => { const fr = tcBase + Math.floor(((now - tStart) / 1000) * 24); const ff = fr % 24, s = Math.floor(fr / 24); tcEl.textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}:${pad(ff)}`; };

    let live = false, started = false, lastNow = 0, raf = 0, visRatio = 0;
    document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); else if (started && visRatio > 0) run(); });
    const step = (now) => {
      if (!live) return;
      const dt = Math.min(0.1, (now - (lastNow || now)) / 1000); lastNow = now; T += dt;
      tc(now);
      let px = x / W, py = y / H;
      if (phase === 'wait' && T - t0 > 0.45) toFloat();
      if (phase === 'float') {
        const pt = T - t0, p = along(pathNow, inOut(pt / dur)), b = sm(pt / 0.8);
        px = p[0]; py = p[1];
        v.zoom = fromZoom + (ZOOM0 - fromZoom) * b; v.dim = fromDim * (1 - b);
        v.snap = fromSnap + (SNAP0 - fromSnap) * b + 0.03 * Math.sin(T * 2.2);
        f = fFrom + (0.34 + 0.2 * Math.sin(T * 3.6) + 0.09 * Math.sin(T * 10.7 + 1.3) - fFrom) * b;
        if (pt >= dur) toHover();
      } else if (phase === 'hover') {
        const pt = T - t0, k = inOut(pt / 0.5) * 0.14;
        px = appr[0] + (tgt.x - appr[0]) * k; py = appr[1] + (tgt.y - appr[1]) * k;
        f = 0.45 + 0.3 * Math.sin(pt * 18);
        v.snap = SNAP0 - 0.1 * inOut(pt / 0.5);
        if (pt >= 0.5) toSnap();
      }
      if (phase === 'snap' || phase === 'locked' || phase === 'hold') {
        const s = T - t0, k = spring(s, 12, 0.62), u = clamp((s - 0.1) / (LOCK_AT - 0.1), 0, 1);
        px = from[0] + (tgt.x - from[0]) * k; py = from[1] + (tgt.y - from[1]) * k;
        v.zoom = fromZoom + (ZOOM1 - fromZoom) * spring(s, 10, 0.85);
        v.dim = fromDim + (DIM1 - fromDim) * out3(s / 0.6);
        v.snap = s < LOCK_AT ? fromSnap + (1.12 - fromSnap) * out3(s / LOCK_AT) : 1 + 0.12 * Math.exp(-(s - LOCK_AT) * 14) * Math.cos((s - LOCK_AT) * 30);
        f = s >= LOCK_AT ? 0 : fFrom * ((1 - u) ** 2.2 - 0.3 * Math.sin(Math.PI * u) ** 2 * u); // one small hunt, then it bites
        if (phase === 'snap' && (s >= LOCK_AT || now >= shotWall[0])) { if (s < LOCK_AT) T = t0 + LOCK_AT; lockOn(); }
        if (phase === 'locked') {
          while (fired < 3 && now >= shotWall[fired]) fire();
          if (fired === 3 && now >= shotWall[2] + 200) { phase = 'hold'; holdUntil = T + 6; }
        } else if (phase === 'hold' && T >= holdUntil) { cyc++; toFloat(); }
      }

      // handheld drift while holding, and a kick from the mirror on every frame
      let jx = 0, jy = 0, ss = 1;
      if ((phase === 'locked' || phase === 'hold') && !reduce) {
        const a = 1.2 * sm((T - lockT) / 0.6);
        jx = a * (Math.sin(T * 1.31) + 0.6 * Math.sin(T * 2.73 + 1.1) + 0.3 * Math.sin(T * 5.2 + 2.3));
        jy = a * (Math.sin(T * 1.07 + 0.5) + 0.55 * Math.sin(T * 2.41 + 2.2) + 0.3 * Math.sin(T * 4.6 + 0.7));
      }
      for (let i = kicks.length - 1; i >= 0; i--) {
        const tau = T - kicks[i]; if (tau > 0.25) { kicks.splice(i, 1); continue; }
        const e = Math.exp(-tau / 0.05); jx += 2.4 * e * Math.sin(tau * 95 + i); jy += 1.8 * e * Math.cos(tau * 83 + i); ss -= 0.018 * e;
      }
      let ap = 102;
      for (let i = blinks.length - 1; i >= 0; i--) {
        const tau = T - blinks[i]; if (tau > 0.17) { blinks.splice(i, 1); continue; }
        ap = Math.min(ap, tau < 0.045 ? 102 * (1 - (tau / 0.045) ** 2) : tau < 0.072 ? 0 : 102 * out3((tau - 0.072) / 0.095));
      }
      drawIris(ap);

      // the ID tag types the author's name once the face is locked
      if (idT0 >= 0 && idTyped) {
        const n = clamp(Math.floor((T - idT0 - 0.3) / 0.035), 0, NAME.length);
        if (n !== idN) { idN = n; idTyped.textContent = NAME.slice(0, n); idRest.textContent = NAME.slice(n); }
      }

      v.ss = ss;
      v.blur = 6.4 * (W / 560) * Math.min(1.25, Math.abs(f));
      v.ring += (f - lastF) * 300 + (phase === 'float' ? dt * 10 : 0); lastF = f;
      x = px * W + jx; y = py * H + jy;
      apply(x, y);
      text(distEl, (3.2 + 4.4 * clamp(Math.abs(f), 0, 1)).toFixed(1));
      if (needle) needle.style.setProperty('--needle', (Math.sin(T * 0.7) * 4 + Math.sin(T * 2.3) * 1.5 + f * 10).toFixed(1));
      raf = requestAnimationFrame(step);
    };
    const run = () => { if (!live) { live = true; lastNow = 0; raf = requestAnimationFrame(step); } };
    const startLens = () => { if (started || visRatio < 0.35) return; started = true; phase = 'wait'; t0 = T; if (!document.hidden) run(); };
    const halt = () => { live = false; cancelAnimationFrame(raf); };

    // a click or tap on the photo (or the sound button) zeroes in and takes the burst now, with sound
    const shootNow = () => {
      if (!started) { started = true; t0 = T; run(); toFloat(); }
      if (phase === 'wait') toFloat();
      if (phase === 'float' || phase === 'hover') toSnap();
      else if (phase === 'hold') { phase = 'locked'; burstAt(T + 0.2); }
    };
    frame.addEventListener('click', (e) => {
      if (e.target.closest('.lens__snd')) return;
      if (soundOn()) audio(true);
      shootNow(); afterUnlock();
    });
    if (sndBtn && AC) {
      sndBtn.hidden = false; paintSnd();
      sndBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (soundOn() && audioLive()) { savePref('off'); paintSnd(); return; }
        savePref('on'); audio(true); paintSnd(); shootNow(); afterUnlock();
      });
    }

    // Every visitor gets the loop; when the device asks for reduced motion there is no flash, mirror kick or handheld drift.
    measure();
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { measure(); apply(x, y); }).observe(frame);
    x = ENTRY[0] * W; y = ENTRY[1] * H; apply(x, y);
    if (AC && soundOn()) audio(false);
    new IntersectionObserver((es) => es.forEach((e) => {
      visRatio = e.intersectionRatio;
      if (!started) { if (e.intersectionRatio >= 0.35) whenGateOpen(() => trailer.done(startLens)); }
      else if (e.isIntersecting && !document.hidden) run(); else halt();
    }), { threshold: [0, 0.35, 0.6] }).observe(lens);
  }

  /* ---------- chain thread draws as you scroll ---------- */
  const files = $('#files');
  if (files) {
    let tick = false;
    const draw = () => { tick = false; const b = files.getBoundingClientRect(); const p = clamp((innerHeight * 0.6 - b.top) / b.height, 0, 1); files.style.setProperty('--thread', `${(p * 100).toFixed(1)}%`); };
    addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(draw); } }, { passive: true });
    draw();
    // Every card only as tall as what is in it (Jason, 2026-11-03: the 1980s card was "so tall with so much empty space … keep
    // the flow of the timeline"): with two columns, each card is placed on 1 px rows (site.css .files.is-stacked) at its own
    // height, 26 px under the card above it in its column and at least 90 px (the old drop) below the card before it, so the
    // left/right zigzag stays in date order. Placed again whenever a card or the list changes size; one column (phones) keeps
    // the plain list.
    const GAP = 26, DROP = 90;
    let queued = 0;
    const stack = () => {
      queued = 0;
      const two = getComputedStyle(files).gridTemplateColumns.trim().split(/\s+/).length === 2;
      files.classList.toggle('is-stacked', two);
      const bottom = [0, 0];
      let prev = -DROP;
      [...files.children].forEach((li, i) => {
        if (!two) { li.style.gridRow = ''; return; }
        const side = i % 2, h = Math.ceil(li.offsetHeight);
        const top = Math.max(bottom[side] ? bottom[side] + GAP : 0, prev + DROP);
        li.style.gridRow = `${top + 1} / span ${h}`;
        bottom[side] = top + h; prev = top;
      });
      draw();
    };
    const restack = () => { if (!queued) queued = requestAnimationFrame(stack); };
    if (window.ResizeObserver) { const ro = new ResizeObserver(restack); ro.observe(files); for (const li of files.children) ro.observe(li); }
    else addEventListener('resize', restack);
    stack();
    // The photo of the card the visitor is passing tilts by itself (Jason, 2026-11-04: "the moment any of the cards reach the
    // current level of the screen where the first card … is right now … One by one they tilt as the end-user scrolls by each
    // one and once the end-user scrolls past that card it automatically tilt back"): the reading line is 42% down the
    // window, where the first card sits when the section comes into view. Of the cards (and the poster) crossing the line,
    // the one whose top passed it last wears .is-tilt (site.css): each card tilts from the moment its top reaches the line
    // until the next card's top does (the timeline zigzags in date order, so every card gets its turn, in order) or it has
    // gone by. A click or hover still works as before.
    const LINE = 0.42;
    let tilted = null, tq = 0;
    const tilt = () => {
      tq = 0;
      const y = innerHeight * LINE, b = files.getBoundingClientRect();
      // the last card whose top has reached the line; none once it has gone by (never back to an earlier, taller one)
      let best = null, bt = -Infinity, bb = 0;
      if (b.top < y && b.bottom > y) for (const li of files.children) {
        const r = li.getBoundingClientRect();
        if (r.top <= y && r.top > bt) { bt = r.top; bb = r.bottom; best = li; }
      }
      if (best && bb < y) best = null;
      if (best === tilted) return;
      if (tilted) tilted.classList.remove('is-tilt');
      tilted = best;
      if (tilted) tilted.classList.add('is-tilt');
    };
    const retilt = () => { if (!tq) tq = requestAnimationFrame(tilt); };
    addEventListener('scroll', retilt, { passive: true });
    addEventListener('resize', retilt);
    tilt();
  }

  /* ---------- chain of custody photo pop-up (Jason, 2026-10-23: "All images located on the cards within The chain of custody
     should expand in a pop-up when clicked"). Every card photo and the poster open large in #zoom. The cards show small crops
     (assets/chain/X.png or .jpg); the pop-up shows the whole photo from assets/chain/full/X.jpg, the small one standing in
     until it has loaded. Click/tap or Enter/Space opens; the ×, Esc, or a click anywhere (photo or backdrop) closes. A card with
     no public photo (Douglas Leese) has a photo of its own, assets/chain/file-leese.png, so it opens the same way (Jason, 2026-11-03: "turn this No Public Photo
     thumbnail into an image that expands upon clicking or tapping it… just like all of the other image thumbnails"). ---------- */
  const zoom = $('#zoom');
  if (files && zoom && typeof zoom.showModal === 'function') {
    const zImg = $('.zoom__img', zoom), zCap = $('.zoom__cap', zoom);
    let want = '';
    const fullOf = (src) => src.replace(/assets\/chain\/([^/?#]+)\.(png|jpe?g)(?=$|[?#])/, 'assets/chain/full/$1.jpg');
    const open = (img) => {
      const small = img.currentSrc || img.src, full = fullOf(small);
      zImg.src = small; zImg.alt = img.alt;
      const zFig = img.closest('figure'), zFc = zFig && zFig.querySelector('figcaption');
      zCap.innerHTML = (zFc && zFc.innerHTML) || '';
      want = full;
      if (full !== small) {   // swap once the big one is loaded and decoded (so the frame never flashes empty), waiting at most 0.4 s on the decode
        const pre = new Image();
        pre.onload = () => {
          const swap = () => { if (want === full && zoom.open) zImg.src = full; };
          Promise.race([pre.decode ? pre.decode() : 0, new Promise((r) => setTimeout(r, 400))]).then(swap, swap);
        };
        pre.src = full;
      }
      zoom.showModal();
    };
    $$('#files .file__pic img, #files .poster__pic img').forEach((img) => {
      const fig = img.closest('figure');
      fig.tabIndex = 0; fig.setAttribute('role', 'button'); fig.setAttribute('aria-label', `Enlarge photo: ${img.alt}`);
      fig.addEventListener('click', () => open(img));
      fig.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(img); } });
    });
    zoom.addEventListener('click', () => zoom.close());   // the ×, the photo and the dark backdrop all close it
  }

  /* ---------- the missing minute: loop the clip from the Unleashed.news post and flag the moment the clock skips ---------- */
  const cctv = $('#cctv'), vid = $('#cctvVideo');
  if (cctv && vid) {
    // seconds in the clip: it starts on the first frame reading 11:58:55 PM, the player controls are off screen until END,
    // and the clock skips at JUMP
    const START = 4.92, END = 12.75, JUMP = 8.68;
    let on = false, raf = 0, gap = false;
    const tick = () => {
      if (!on) return;
      const t = vid.currentTime;
      if (t >= END || t < START - 0.3) vid.currentTime = START;
      const g = t >= JUMP && t < END;
      if (g !== gap) {
        gap = g; cctv.classList.toggle('is-gap', g);
        if (g && !reduce) { cctv.classList.add('is-glitch'); setTimeout(() => cctv.classList.remove('is-glitch'), 300); }
      }
      raf = requestAnimationFrame(tick);
    };
    const play = () => { const p = vid.play(); if (p && p.then) p.then(() => cctv.classList.remove('is-paused')).catch(() => cctv.classList.add('is-paused')); };
    new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting && !on) { on = true; vid.preload = 'auto'; play(); raf = requestAnimationFrame(tick); }
      else if (!e.isIntersecting && on) { on = false; cancelAnimationFrame(raf); vid.pause(); }
    }), { threshold: 0.3 }).observe(cctv);
    // where autoplay is refused (an iPhone in Low Power Mode), one tap plays it
    $('.cctv__screen', cctv).addEventListener('click', () => { if (vid.paused) play(); });
  }

  /* ---------- notify form: readers join the list; credentialed media request a preview copy ---------- */
  const form = $('#notifyForm'), nHuman = $('#nHuman');
  if (form) form.addEventListener('focusin', () => human.mount(nHuman), { once: true });
  if (form) {
    const msg = $('#nMsg'), btn = $('#nBtn'), roleSel = $('#nRole'), pro = $('#nPro');
    const emailEl = $('#nEmail'), emailLabel = $('#nEmailLabel'), emailHint = $('#nEmailHint');
    const proInputs = $$('input, textarea', pro);
    const REQUIRED = ['nName', 'nTitle', 'nOutlet'];
    const ROLES = {
      journalist: { outlet: 'Outlet or publication', outletPh: 'Publication name', titlePh: 'Investigative reporter', audience: true, audiencePh: 'Monthly readers' },
      producer: { outlet: 'Network, station or show', outletPh: 'Network and show name', titlePh: 'Senior producer', audience: true, audiencePh: 'Nightly or weekly viewers' },
      podcast: { outlet: 'Podcast name', outletPh: 'Show name', titlePh: 'Host', audience: true, audiencePh: 'Downloads per episode' },
      reviewer: { outlet: 'Publication or books desk', outletPh: 'Publication name', titlePh: 'Books editor', audience: false, audiencePh: '' },
    };
    const FREE = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|icloud|me|mac|aol|proton|protonmail|pm|gmx|mail|zoho|yandex)\./i;
    const isPro = () => roleSel.value !== 'reader';
    const label = () => (isPro() ? 'Request a preview copy' : 'Notify me');
    const setBtn = () => { btn.innerHTML = `${label()} <span aria-hidden="true">→</span>`; };
    const sync = () => {
      const r = ROLES[roleSel.value], open = !!r;
      pro.classList.toggle('is-open', open); pro.setAttribute('aria-hidden', String(!open));
      proInputs.forEach((i) => { i.tabIndex = open ? 0 : -1; });
      REQUIRED.forEach((id) => { $(`#${id}`).required = open; });
      $('#nAgree').required = open;
      emailLabel.textContent = open ? 'Work email' : 'Email address';
      if (open) {
        $('#nOutletLabel').textContent = r.outlet; $('#nOutlet').placeholder = r.outletPh; $('#nTitle').placeholder = r.titlePh;
        $('#nAudienceWrap').hidden = !r.audience; $('#nAudience').placeholder = r.audiencePh;
      }
      emailHint.hidden = !(open && FREE.test(emailEl.value));
      setBtn(); msg.textContent = ''; msg.classList.remove('is-err');
    };
    roleSel.addEventListener('change', sync);
    emailEl.addEventListener('input', () => { emailHint.hidden = !(isPro() && FREE.test(emailEl.value)); });
    $$('[data-role]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault(); roleSel.value = a.dataset.role; sync();
      $('#notify').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      setTimeout(() => roleSel.focus({ preventScroll: true }), reduce ? 0 : 650);
    }));
    const bad = (el, text) => { const f = el.closest('.form__field, .form__check'); if (f) f.classList.add('is-bad'); msg.textContent = text; msg.classList.add('is-err'); el.focus(); return false; };
    form.addEventListener('input', (e) => { const f = e.target.closest('.is-bad'); if (f) f.classList.remove('is-bad'); });
    form.addEventListener('change', (e) => { const f = e.target.closest('.is-bad'); if (f) f.classList.remove('is-bad'); });
    sync();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.classList.remove('is-err'); $$('.is-bad', form).forEach((f) => f.classList.remove('is-bad'));
      const email = emailEl.value.trim(), role = roleSel.value;
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return bad(emailEl, 'Please enter a valid email address.');
      const body = { email, role, site: 'theciaasset.com', page: location.href };
      if (isPro()) {
        const v = (id) => $(`#${id}`).value.trim();
        if (v('nName').length < 2) return bad($('#nName'), 'Please enter your full name.');
        if (v('nTitle').length < 2) return bad($('#nTitle'), 'Please enter your title.');
        if (v('nOutlet').length < 2) return bad($('#nOutlet'), `Please enter your ${$('#nOutletLabel').textContent.toLowerCase()}.`);
        // the link that shows the work is optional (2026-10-15), but one that is given must be a real address
        let link = v('nLink'); if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`;
        let okLink = !link; try { if (link) okLink = new URL(link).hostname.includes('.'); } catch {}
        if (!okLink) return bad($('#nLink'), 'Please check the link to your work, or leave it blank.');
        if (!$('#nAgree').checked) return bad($('#nAgree'), 'Please agree to keep the advance material confidential.');
        Object.assign(body, { name: v('nName'), title: v('nTitle'), outlet: v('nOutlet'), link, audience: v('nAudience'), handle: v('nHandle'), note: $('#nNote').value.trim(), agreed: true });
      }
      btn.disabled = true; btn.textContent = 'Checking…';
      try {
        body.human = await human.token(nHuman, 6000, () => { msg.textContent = 'Please tick the box to confirm you are human.'; });
        body.website = (form.elements.website || {}).value || '';
        btn.textContent = 'Sending…'; msg.textContent = '';
        const r = await fetch(SIGNUP_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || `The sign-up service answered ${r.status}.`);
        const wasPro = isPro();
        form.reset(); sync();
        msg.textContent = wasPro ? 'Request received. Every request is verified, and approved members of the media receive secure access to the preview copy.' : 'You are on the list. Watch your inbox for launch news.';
        toast(wasPro ? 'Preview request received.' : 'You are on the list.');
      } catch (err) {
        msg.textContent = err && err.message && !/Failed to fetch|NetworkError/i.test(err.message) ? err.message : 'The request could not be sent. Check your connection and try again.';
        msg.classList.add('is-err');
      } finally { btn.disabled = false; setBtn(); }
    });
  }

  /* ---------- press kit: one tap shows the short or the full bio in the card and copies it. The full bio is the author
     section's own text ("The operator behind the curtain"), so the two never drift apart. ---------- */
  const bioCard = $('#bioCard');
  if (bioCard) {
    const short = $('#shortBio'), full = $('#fullBio'), title = $('#bioTitle');
    const fullParas = $$('.author__bio .prose p').map((p) => {
      const c = p.cloneNode(true);
      c.querySelectorAll('[aria-hidden="true"]').forEach((e) => e.remove());
      return c.textContent.replace(/\s+/g, ' ').trim();
    }).filter(Boolean);
    full.replaceChildren(...fullParas.map((t) => Object.assign(document.createElement('p'), { textContent: t })));
    // copies plain text during the tap itself, which browsers allow even where the newer clipboard API is refused (that API
    // is the fallback); readonly keeps an iPhone's keyboard from opening
    const copyNow = (text) => {
      const ta = Object.assign(document.createElement('textarea'), { value: text });
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px';
      document.body.append(ta); ta.select(); ta.setSelectionRange(0, text.length);
      let ok = false; try { ok = document.execCommand('copy'); } catch {}
      ta.remove(); getSelection().removeAllRanges();
      return ok;
    };
    $$('[data-bio]', bioCard).forEach((btn) => btn.addEventListener('click', async () => {
      const isFull = btn.dataset.bio === 'full';
      const text = isFull ? fullParas.join('\n\n') : short.textContent.trim();
      const copying = copyNow(text) ? Promise.resolve() : (navigator.clipboard && navigator.clipboard.writeText(text));
      const at = bioCard.getBoundingClientRect().top + scrollY;   // the card's place on the page (nothing above it changes)
      short.hidden = isFull; full.hidden = !isFull; title.textContent = isFull ? 'Full bio' : 'Short bio';
      // the browser keeps the buttons where they were, so the new text can start above the screen: bring its heading back
      requestAnimationFrame(() => { const navEl = $('.nav'), navH = (navEl && navEl.offsetHeight) || 0; if (at - scrollY < navH) scrollTo({ top: at - navH - 12, behavior: 'smooth' }); });
      try { if (!copying) throw 0; await copying; toast(isFull ? 'Full bio copied.' : 'Short bio copied.'); }
      catch { const r = document.createRange(); r.selectNodeContents(isFull ? full : short); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('Bio selected. Press Copy.'); }
    }));
  }

  /* ---------- press kit: on an iPhone or iPad the cover and author-photo buttons save to Photos (Jason, 2026-10-17). A web
     page cannot write to Photos itself, so the tap opens the share sheet with the picture, and its Save Image puts it
     there. The share sheet opens only during the tap, so each picture is read ahead as the press kit comes near. A browser
     without a share sheet shows the picture in a pop-up, to press and hold (Save to Photos). Android keeps the download,
     which Gallery and Google Photos show. ---------- */
  const IOS = !/Android/i.test(navigator.userAgent)   // an iPad reports itself as a Mac with a touch screen
    && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  if (IOS) $$('[data-photos]').forEach((a) => {
    a.textContent = 'Save to Photos';
    let file = null, asked = false;
    const load = () => { if (asked) return; asked = true; fetch(a.href).then((r) => (r.ok ? r.blob() : null)).then((b) => {
      if (b) file = new File([b], a.getAttribute('download') || 'photo.jpg', { type: 'image/jpeg' });
    }).catch(() => { asked = false; }); };
    if ('IntersectionObserver' in window) new IntersectionObserver((es, io) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '1200px 0px' }).observe(a);
    else load();
    const pressAndHold = () => {
      const d = $('#photo-save');
      if (!d || typeof d.showModal !== 'function') { location.href = a.href; return; }
      $('#photo-save-title').textContent = a.dataset.saveTitle || 'Save the picture';
      $('.coverd__img', d).src = a.href;
      d.showModal();
    };
    a.addEventListener('click', (e) => {
      e.preventDefault();
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch((err) => { if (!(err && err.name === 'AbortError')) pressAndHold(); });
      else pressAndHold();
    });
  });

  /* ---------- the next day: Pam Bondi at the Cabinet meeting (a portrait clip under the missing minute). Scrolled into view, it
     plays by itself, silent and in black and white, on a loop, with the red play button still over it (Jason, 2026-11-04:
     "a silent black and white autoplay. The red play button MUST REMAIN over the black and white video as it is playing and
     ONCE THE END USER ACTUALLY PRESSES ON THAT RED CIRCLE PLAY BUTTON ONLY THEN WILL THE REAL FULL COLOR VIDEO WITH SOUND GO
     AHEAD AND PLAY (THE BLACK AND WHITE EFFECT SIMPLY GOES AWAY SEAMLESSLY AND SMOOTH"). A press (the button, the picture or
     full screen) plays the real video from its beginning, in colour and with sound: the black-and-white frame on screen
     dissolves into it (.bondi__snap). Then a tap on the picture pauses or resumes, and the button at the lower right goes
     full screen (the native controls show there; on an iPhone the system player takes over). The preview pauses when it
     scrolls out of view. ---------- */
  const bondi = $('#bondi');
  if (bondi) {
    const v = $('video', bondi), playBtn = $('.bondi__play', bondi), fullBtn = $('.bondi__full', bondi), screen = $('.bondi__screen', bondi);
    let live = false;   // false: the silent black-and-white preview (or not started yet); true: the real video
    const sync = () => {
      bondi.classList.toggle('is-playing', live && !v.paused && !v.ended);
      playBtn.setAttribute('aria-label', !live ? 'Play the video with sound' : v.ended ? 'Play again' : 'Play video');
    };
    const preview = () => { if (live) return; v.muted = true; v.loop = true; bondi.classList.add('is-preview'); v.play().catch(() => {}); };
    const dissolve = () => {   // the frame on screen now, in black and white, laid over the video and faded away
      if (v.readyState < 2 || !v.videoWidth) return;
      const r = screen.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), c = document.createElement('canvas');
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); c.className = 'bondi__snap';
      const g = c.getContext('2d'), k = Math.min(c.width / v.videoWidth, c.height / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k;
      g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
      try { g.drawImage(v, (c.width - w) / 2, (c.height - h) / 2, w, h); } catch { return; }
      v.after(c);
      requestAnimationFrame(() => requestAnimationFrame(() => c.classList.add('is-gone')));
      setTimeout(() => c.remove(), 1400);
    };
    const play = () => {
      if (!live) { live = true; dissolve(); bondi.classList.remove('is-preview'); v.loop = false; v.currentTime = 0; }
      v.muted = false; v.play().catch(() => {}); sync();
    };
    playBtn.addEventListener('click', play);
    v.addEventListener('click', () => { if (!live || v.paused) play(); else v.pause(); });
    ['play', 'pause', 'ended'].forEach((ev) => v.addEventListener(ev, sync));
    fullBtn.addEventListener('click', () => {
      const enter = v.requestFullscreen || v.webkitRequestFullscreen;
      if (enter) { const p = enter.call(v); if (p && p.catch) p.catch(() => {}); } else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
      if (!live || v.paused) play();
    });
    const onFs = () => { v.controls = (document.fullscreenElement || document.webkitFullscreenElement) === v; };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    // the preview starts when the clip is half in view and pauses when it leaves
    new IntersectionObserver((es) => es.forEach((e) => {
      if (live) return;
      if (e.intersectionRatio >= 0.5) preview(); else if (!v.paused) v.pause();
    }), { threshold: [0, 0.5] }).observe(screen);
    sync();
  }
  // "Read the transcript" opens her answer about the missing minute in a pop-up (closed like the press pop-ups, below);
  // without this script the link still goes to the full Roll Call transcript
  $$('[data-transcript]').forEach((a) => a.addEventListener('click', (e) => {
    const d = document.getElementById(a.dataset.transcript);
    if (!d) return;
    e.preventDefault();
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  }));

  /* ---------- press requests: the "Interviews & bookings" and "Representation & rights" cards open their own pop-up form.
     Answers go to PitchZing (POST /public/book-site/request), which stores them and emails each one on, Reply-To the
     requester. The cards keep their mailto links for a browser without this script. ---------- */
  const REQUEST_URL = 'https://pitchzing-haro.pitchzing.workers.dev/public/book-site/request';
  const reqOpen = (kind) => {
    const d = $(`#req-${kind}`);
    if (!d) return;
    const f = $('form', d), msg = $('.reqd__msg', d);
    const em = f.elements.email;
    if (!em.value) { try { em.value = localStorage.getItem('cia_email') || ''; } catch {} }   // the address from the opening screen
    msg.textContent = ''; msg.classList.remove('is-err');
    human.mount($('.human', d));
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    setTimeout(() => f.elements.name.focus(), 50);
  };
  $$('[data-request]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); reqOpen(a.dataset.request); }));
  $$('a[href="#rights"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); reqOpen('rights'); }));
  $$('.reqd').forEach((d) => {
    $$('[data-close]', d).forEach((b) => b.addEventListener('click', () => d.close()));
    // a click on the dimmed backdrop, outside the box: on an iPhone the keyboard closing as a button is tapped moves the box,
    // and the tap can land on its own padding (target is the dialog too), which must not close it (Jason, 2026-10-17)
    d.addEventListener('click', (e) => {
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
    });
  });
  // the same form in the Press section itself (the PR request form, data-kind "pr"; Jason, 2026-11-19): its human check
  // loads when the visitor starts filling it in, and the thank-you takes its place (no Close button)
  $$('.reqd__form').forEach((f) => {
    const msg = $('.reqd__msg', f), btn = $('.reqd__send', f), box = $('.human', f);
    const checks = Object.fromEntries(Object.entries({
      name: (v) => v.length >= 2,
      org_type: (v) => !!v,
      org_name: (v) => v.length >= 2,
      email: (v) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v),
      phone: (v) => { const d = v.replace(/\D/g, ''); return d.length >= 7 && d.length <= 15 && !/[^\d\s()+.\-]/.test(v); },
      website: (v) => /^(https?:\/\/)?[^\s/]+\.[^\s]{2,}/i.test(v),
      message: (v) => v.replace(/\s+/g, ' ').length >= 10,   // a PR request's own words (worker MESSAGE_MIN)
    }).filter(([n]) => f.elements[n]));
    if (!f.closest('dialog')) f.addEventListener('focusin', () => human.mount(box), { once: true });
    f.addEventListener('input', (e) => { const fld = e.target.closest('.reqd__field'); if (fld) fld.classList.remove('is-bad'); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = (n) => String(f.elements[n].value || '').trim();
      // a field without `required` (the website on an interview request) may be left blank, but one that is filled in must be valid
      const bad = Object.keys(checks).filter((n) => (v(n) || f.elements[n].required) && !checks[n](v(n)));
      $$('.reqd__field', f).forEach((fld) => fld.classList.toggle('is-bad', bad.includes(($('input, select, textarea', fld) || {}).name)));
      msg.classList.remove('is-err');
      if (bad.length) {
        msg.textContent = bad.some((n) => f.elements[n].required && !(n === 'message' && v(n))) ? 'Please fill in every field marked *.' : bad.includes('message') ? 'Please say a little more about your request.' : 'Please check the website address, or leave it blank.';
        msg.classList.add('is-err'); f.elements[bad[0]].focus(); return;
      }
      const label = btn.innerHTML;
      btn.disabled = true; btn.textContent = 'Sending…'; msg.textContent = '';
      try {
        const token = await human.token(box, 6000, () => { msg.textContent = 'Tick the box to confirm you are human.'; });
        const body = { kind: f.dataset.kind, name: v('name'), org_type: v('org_type'), org_name: v('org_name'), email: v('email'), phone: v('phone'), website: v('website'), message: f.elements.message ? v('message') : undefined, hp: v('hp'), human: token, site: 'theciaasset.com', page: location.href };
        const r = await fetch(REQUEST_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || `The request could not be sent (${r.status}). Please try again.`);
        const first = v('name').split(/\s+/)[0], dlg = f.closest('dialog');
        f.outerHTML = `<p class="reqd__done"><strong>Thank you${first ? `, ${first.replace(/[<>&"]/g, '')}` : ''}.</strong> Your ${f.dataset.kind === 'rights' ? 'inquiry' : f.dataset.kind === 'pr' ? 'PR request' : 'request'} has been sent, and you will hear back by email or phone.</p>${dlg ? '<button class="btn btn--ghost btn--sm" type="button" data-close>Close</button>' : ''}`;
        if (dlg) $$('[data-close]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
      } catch (err) {
        msg.textContent = err && err.message && !/Failed to fetch|NetworkError|Load failed/i.test(err.message) ? err.message : 'The request could not be sent. Check your connection and try again.';
        msg.classList.add('is-err');
        btn.disabled = false; btn.innerHTML = label;
      }
    });
  });

  /* ---------- pre-order: the early-reader price ends with Election Day (midnight Eastern, November 4, 2026), then the full price shows.
     Square charges the item's own price, so raise it to $14.99 in the Square item library the same day. ---------- */
  if (Date.now() >= Date.parse('2026-11-04T05:00:00Z')) {
    $$('[data-early]').forEach((el) => el.remove());
    $$('[data-price]').forEach((el) => { el.textContent = el.dataset.price; });
  }

  /* ---------- donations until midnight Eastern after Election Day (November 4, 05:00 UTC): each package has one button,
     "Donate & get …", to its Square donation link (any amount from $1; the donor's checkout email is where the book goes).
     Then the donation buttons ([data-giveaway]) give way to the paid packages ([data-paid]); a page left open switches
     on the minute. ---------- */
  const FULL_AT = Date.parse('2026-11-04T05:00:00Z');
  const toPaid = () => {
    $$('[data-giveaway]').forEach((el) => { el.hidden = true; });
    $$('[data-paid]').forEach((el) => { el.hidden = false; });
  };
  const untilFull = FULL_AT - Date.now();
  if (untilFull <= 0) toPaid(); else if (untilFull < 2 ** 31 - 1) setTimeout(toPaid, untilFull);

  // One-time / Monthly switch (Monthly on every visit; Jason, 2026-10-17): swaps the wording and link of anything marked
  // data-monthly-text. The product prices no longer change with it (Jason, 2026-10-27: "I don't need "/mo" listed on any of
  // the product offerings when the monthly donation tab is already selected"). The note under it ("Continue to support this
  // author's work. Cancel anytime.") is for Monthly only (Jason, 2026-10-28: "When the One Time button is selected this
  // should disappear"); it keeps its line, so the packages below do not jump. Anything marked data-freq-show shows only
  // under its option (site.css, from the section's data-freq): beside the bundle's button, "Monthly donors also get Ask the
  // Book" under Monthly and the upsell under One-time (Jason, 2026-10-28), which switches to Monthly when tapped
  // (data-freq-to); and from Election Day each package's price and button for that option. The switch stays then
  // (Jason, 2026-10-28): one-time purchases, or monthly, the ebook from $10 and the bundle as a $14.99 subscription.
  // Since 2026-11-23 each digital product's card has its own One-time / Monthly choice, with the price under each (Jason: "make
  // it easier to choose a one-time purchase vs the monthly on each digital product"; a reader in South Africa could not find the
  // one-time ebook behind the one switch that stood above the cards). The card's data-freq decides what it shows (site.css).
  // Each visit starts on the choice in the card's own markup: One-time on the ebook and the bundle (Jason, 2026-12-04, asked
  // "Should the ebook and bundle cards start on One-time instead of Monthly?": "Yes, One-time"; before, Monthly on every
  // visit, Jason, 2026-10-17), and on the audiobook ("Should the audiobook card start on One-time too?": "Yes, audiobook too").
  const freqCards = $$('#preorder article[data-freq]');
  const setFreq = (card, freq) => {
    // a change of plan clears the card's Ask the Book add-on, so One-time always comes up as the plain book: the add-on is
    // ticked only by its own round button, never carried over (Jason, 2026-12-06: "then I clicked on the One Time button and
    // the ask the book radio button is still selected")
    if (card.dataset.freq && card.dataset.freq !== freq) $$('[data-addon]', card).forEach((cb) => { cb.checked = false; card.removeAttribute('data-addon-on'); });
    card.dataset.freq = freq;
    $$('.pfreq__opt', card).forEach((o) => o.setAttribute('aria-checked', String(o.dataset.pick === freq)));
  };
  freqCards.forEach((card) => {
    const opts = $$('.pfreq__opt', card);
    opts.forEach((o) => {
      o.addEventListener('click', () => setFreq(card, o.dataset.pick));
      o.addEventListener('keydown', (e) => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
        e.preventDefault();
        const next = opts.find((x) => x !== o);
        setFreq(card, next.dataset.pick); next.focus();
      });
    });
    setFreq(card, card.dataset.freq === 'once' ? 'once' : 'monthly');
  });

  /* ---------- the ebook plus the entire Master Claims document: its amount is chosen here, from $10, one-time or monthly
     (Jason, 2026-10-16/17: "It must NEVER allow anyone to donate less than $10 in order to obtain The Book + The Master
     Claims Document!"; "Make this the case for both Monthly AND One time"). A Square donation link takes any amount from $1,
     so PitchZing opens a Square checkout for exactly the amount chosen (POST /public/book-store/checkout): a payment, or a
     monthly subscription at that amount. Below $10 there is no checkout. ---------- */
  const CHECKOUT_URL = 'https://pitchzing-haro.pitchzing.workers.dev/public/book-store/checkout';
  const amt = $('#amt');
  if (amt) {
    // the same window for both (Jason, 2026-10-17: the ebook's button opens it too, with the ebook's agreed amounts, $10 first;
    // the amounts are those its Square donation links suggested). min: the least that gets that package.
    const KINDS = {
      ebook: { name: 'The ebook', what: 'the ebook', min: 100, start: 1000, amounts: [1000, 2000, 5000, 10000, 30000, 50000, 100000] },
      bundle: { name: 'The ebook plus the entire Master Claims document', what: 'the ebook plus the entire Master Claims document', min: 1000, start: 2000, amounts: [1000, 2000, 5000, 10000, 30000, 50000, 100000] },   // $1,000 too (Jason, 2026-10-17)
      // the audiobook's three options (Jason, 2026-10-28: from $10, $12 and $15; from Nov 4 "$19.99 … $24.99 … $29.99"): `after`
      // replaces min, start and amounts from FULL_AT, and they stay donations, one-time or monthly; the audiobook alone from $14.95 since 2026-12-22 (Jason: "match … Amazon's $14.95 audiobook")
      audio: { name: 'The audiobook', what: 'the audiobook', min: 1000, start: 2000, amounts: [1000, 2000, 5000, 10000, 30000, 50000, 100000], after: { min: 1495, start: 2500, amounts: [1495, 2500, 5000, 10000, 30000, 50000, 100000] }, afterMonthly: { min: 1495, start: 2000, amounts: [1495, 2000, 5000, 10000, 30000, 50000, 100000] } },
      audiobook: { name: 'The audiobook plus the ebook', what: 'the audiobook plus the ebook', min: 1200, start: 2000, amounts: [1200, 2000, 5000, 10000, 30000, 50000, 100000], after: { min: 2499, start: 3000, amounts: [2499, 3000, 5000, 10000, 30000, 50000, 100000] }, afterMonthly: { min: 1999, start: 2500, amounts: [1999, 2500, 5000, 10000, 30000, 50000, 100000] } },
      audiobundle: { name: 'The audiobook plus the ebook plus the entire Master Claims document', what: 'the audiobook plus the ebook plus the entire Master Claims document', min: 1500, start: 2500, amounts: [1500, 2500, 5000, 10000, 30000, 50000, 100000], after: { min: 2999, start: 3500, amounts: [2999, 3500, 5000, 10000, 30000, 50000, 100000] }, afterMonthly: { min: 2499, start: 3000, amounts: [2499, 3000, 5000, 10000, 30000, 50000, 100000] } },
    };
    const MAX = 500000;
    const grid = $('.amt__grid', amt), other = $('#amtOther'), go = $('#amtGo'), msg = $('#amtMsg');
    let product = 'bundle', K = KINDS.bundle, monthly = false, cents = 0, busy = false, raisedAt = 0;
    const usd = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
    const say = (t, bad) => { msg.textContent = t; msg.classList.toggle('is-err', !!bad); };
    const under = () => `${usd(K.min)}${monthly ? ' a month' : ''} is the minimum for ${K.what}.`;
    // the button can only be pressed from the minimum to $5,000: below it, it reads "$10 minimum" (or $1) and is greyed out
    const paint = () => {
      $$('.amt__opt', grid).forEach((o) => o.setAttribute('aria-checked', String(!other.value.trim() && Number(o.dataset.cents) === cents)));
      const ok = cents >= K.min && cents <= MAX;
      go.disabled = !ok || busy;
      go.firstChild.nodeValue = ok ? `Donate ${usd(cents)}${monthly ? ' a month' : ''} ` : cents > MAX ? `${usd(MAX)} at most ` : `${usd(K.min)} minimum `;
      if (other.value.trim() && cents < K.min) say(under(), true); else if (cents > MAX) say(`Please choose ${usd(MAX)} or less here.`, true); else if (msg.classList.contains('is-err')) say('');
    };
    const fromOther = () => { const v = parseFloat(other.value.replace(/[$,\s]/g, '')); return Number.isFinite(v) ? Math.round(v * 100) : 0; };
    grid.addEventListener('click', (e) => { const o = e.target.closest('.amt__opt'); if (!o) return; other.value = ''; cents = Number(o.dataset.cents); say(''); paint(); });
    // digits and one decimal point only; nothing under the minimum survives leaving the box: it becomes the minimum
    other.addEventListener('input', () => {
      const clean = other.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').replace(/^(\d*\.\d{0,2}).*$/, '$1');
      if (clean !== other.value) other.value = clean;
      cents = fromOther(); paint();
    });
    other.addEventListener('blur', () => {
      if (!other.value.trim()) return;
      if (cents < K.min) { cents = K.min; other.value = String(K.min / 100); raisedAt = Date.now(); paint(); say(`Raised to the ${usd(K.min)}${monthly ? ' a month' : ''} minimum. Tap Donate to continue.`); }
    });
    $$('[data-amount]').forEach((b) => b.addEventListener('click', () => {
      product = KINDS[b.dataset.amount] ? b.dataset.amount : 'bundle'; K = KINDS[product];
      const card = b.closest('article[data-freq]');   // the choice made on this product's own card
      monthly = !!card && card.dataset.freq === 'monthly';
      // from Election Day the ebook's button opens this window only for Monthly, from $10 (Jason, 2026-10-28)
      if (Date.now() >= FULL_AT && product === 'ebook' && monthly) K = { ...K, min: 1000, start: 1000 };
      // monthly from Nov 4 the audiobook's options start lower (Jason, 2026-11-04: $14.99, $19.99, $24.99 a month); the audiobook alone from $14.95 since 2026-12-22, its one-time price
      if (Date.now() >= FULL_AT && K.after) K = { ...K, ...(monthly && K.afterMonthly ? K.afterMonthly : K.after) };
      $('#amtKicker').textContent = K.name;
      $('#amtTitle').textContent = monthly ? 'Choose your monthly donation' : 'Choose your donation';
      $('#amtSub').textContent = monthly ? `From ${usd(K.min)} a month. The secure checkout opens next for exactly this amount, each month until you cancel.` : `From ${usd(K.min)}. Square’s secure checkout opens next for exactly this amount.`;
      $('#amtFine').innerHTML = monthly ? 'Cancel anytime at <a href="/cancel/">theciaasset.com/cancel</a>. All donations are final: no refunds.' : 'All donations are final: no refunds.';
      grid.innerHTML = K.amounts.map((c) => `<button type="button" class="amt__opt" role="radio" data-cents="${c}">${usd(c)}</button>`).join('');
      other.placeholder = `${usd(K.min)} or more`;
      cents = K.start; other.value = ''; say(''); busy = false; paint();
      if (typeof amt.showModal === 'function') amt.showModal(); else amt.setAttribute('open', '');
    }));
    $('#amtForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      if (Date.now() - raisedAt < 700) return;   // the tap that left the box (and raised it to the minimum) only shows the new amount
      if (!(cents >= K.min)) { say(under(), true); paint(); return; }
      if (cents > MAX) { say(`Please choose ${usd(MAX)} or less here.`, true); other.focus(); return; }
      // the site's own checkout when it is on: a monthly gift at exactly this amount (one-time gifts are bought at their price)
      if (monthly && ckOn()) { amt.close(); openCheckout({ kind: 'monthly', product, cents }); return; }
      busy = true; go.disabled = true; say('Opening Square’s secure checkout…');
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
      try {
        const r = await fetch(CHECKOUT_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ product, monthly, cents }), signal: ctl.signal });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.url) throw new Error(j.error || 'The checkout did not open. Please try again.');
        location.href = j.url;
      } catch (err) { busy = false; paint(); say(err.name === 'AbortError' ? 'Square did not answer in time. Please tap again.' : err.message, true); }
      finally { clearTimeout(timer); }
    });
  }

  /* ---------- from Election Day, the ebook plus the entire Master Claims document as a subscription (Jason, 2026-10-28: "If
     they subscribe monthly … they will be incentivized to do so for only $14.99"): one price, so its button opens Square's
     checkout for $14.99 a month straight away (PitchZing sets the price; the subscription comes with Ask the Book). ---------- */
  /* ---------- Ask the Book as an add-on (Jason, 2026-11-13: "selects it by a radio button centered above the Ask the Book black
     tap, then the price in that product section should adjust accordingly"): the round button on the ebook's and the bundle's
     cards marks the card (data-addon-on), and site.css shows "+ $10 a month", the add-on's button and the two-checkout line
     in place of the plain Square link. Under Monthly the tab says Included, with a gold FREE seal, instead. ---------- */
  const addonSync = () => $$('[data-addon]').forEach((cb) => { const addonCard = cb.closest('[data-addon-card]'); if (addonCard) addonCard.toggleAttribute('data-addon-on', cb.checked); });
  $$('[data-addon]').forEach((cb) => cb.addEventListener('change', addonSync));
  addonSync(); addEventListener('pageshow', addonSync);   // a browser that restores the choice on the way back
  // and the audiobook's one-time options (2026-11-13: "It's a ONE TIME PURCHASE"): data-buy, at its price (data-cents), the same way;
  // with data-ask, the ebook or the bundle with the Ask the Book add-on (its second step is in the thank-you below)
  const subscribes = $$('[data-subscribe], [data-buy]');
  subscribes.forEach((b) => { b.dataset.label = b.firstChild.nodeValue; });
  // back from Square's checkout (the page restored as it was left): the button is ready again
  addEventListener('pageshow', () => subscribes.forEach((b) => { b.disabled = false; b.firstChild.nodeValue = b.dataset.label; }));
  subscribes.forEach((b) => b.addEventListener('click', async () => {
    if (b.disabled) return;
    // the site's own checkout when it is on (below): a copy once (with the add-on: Ask the Book too), or the bundle monthly
    if (ckOn()) { openCheckout(b.dataset.buy ? { kind: 'buy', product: b.dataset.buy, ...(b.hasAttribute('data-ask') ? { ask: true } : {}) } : { kind: 'monthly', product: b.dataset.subscribe }); return; }
    const label = b.dataset.label;
    b.disabled = true; b.firstChild.nodeValue = 'Opening Square’s secure checkout… ';
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(CHECKOUT_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b.dataset.buy ? { product: b.dataset.buy, monthly: false, cents: Number(b.dataset.cents), ...(b.hasAttribute('data-ask') ? { ask: true } : {}) } : { product: b.dataset.subscribe, monthly: true, cents: 1499 }), signal: ctl.signal });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.url) throw new Error(j.error || 'The checkout did not open. Please try again.');
      location.href = j.url;
    } catch (err) { b.disabled = false; b.firstChild.nodeValue = label; toast(err.name === 'AbortError' ? 'Square did not answer in time. Please tap again.' : err.message); }
    finally { clearTimeout(timer); }
  }));

  /* ---------- release: at 8 AM Eastern on October 20, 2026 (EDT, 12:00 UTC) the pre-order wording becomes the release wording.
     A page left open switches on the minute. The book itself is emailed by the store worker, not by this page. ---------- */
  const RELEASE_AT = Date.parse('2026-10-20T12:00:00Z');
  const release = () => $$('[data-release-text]').forEach((el) => {
    const t = [...el.childNodes].find((n) => n.nodeType === 3 && n.nodeValue.trim());
    if (t) t.nodeValue = el.dataset.releaseText + (/\s$/.test(t.nodeValue) ? ' ' : '');
  });
  const untilRelease = RELEASE_AT - Date.now();
  if (untilRelease <= 0) release(); else if (untilRelease < 2 ** 31 - 1) setTimeout(release, untilRelease);

  /* ---------- the audiobook (2026-10-20): its package stays hidden until PitchZing says its files are up and it is on sale
     (the store answers ready, with how long it is); then its card, the "or the audiobook" mentions and its fine print show. ---------- */
  if ($('[data-audiobook]')) {
    fetch('https://pitchzing-haro.pitchzing.workers.dev/public/book-store/audiobook').then((r) => r.json()).then((j) => {
      if (!j || !j.ready) return;
      const what = $('#audiobookWhat');
      if (what && j.hours) what.textContent = `About ${j.hours} hours in ${j.chapters} chapters, the whole book in the author’s own voice. It plays in your protected copy, chapter by chapter, and keeps your place.`;
      $$('[data-audiobook]').forEach((el) => { el.hidden = false; });
    }).catch(() => {});
  }

  /* ---------- the hardcover pre-order (Jason, 2026-11-13: "let's set up the pre-order page at $49.99"): its card and mentions
     show once PitchZing says pre-orders are open (with the price and the ship-by date). The window asks how many copies (plus and
     minus), then the site's own checkout asks the shipping address, the email and the card; Nevada's sales tax, for a Nevada
     address only, comes from its ZIP code there (2026-11-15). ---------- */
  const STORE_API = 'https://pitchzing-haro.pitchzing.workers.dev/public/book-store';
  const hc = $('#hc');
  let hcState = null;
  if (hc && $('[data-hardcover]')) {
    fetch(`${STORE_API}/hardcover`).then((r) => r.json()).then((s) => {
      if (!s || !s.open) return;
      hcState = s;
      const usd = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const county$ = (c) => (c === 'Carson City' ? 'Carson City' : `${c} County`);
      $$('[data-hc-price]').forEach((el) => { el.textContent = usd(s.cents); });
      $$('[data-hc-shipby]').forEach((el) => { el.textContent = s.shipByText; });
      // the Christmas deadline: shown only while PitchZing says orders still arrive for Christmas (christmasBy, null from December 1)
      $$('[data-hc-xmas]').forEach((el) => { el.hidden = !s.christmasBy; });
      if (s.christmasByText) $$('[data-hc-xmasby]').forEach((el) => { el.textContent = s.christmasByText; });
      // "Need it before Christmas?" in front of the Amazon / Barnes & Noble line (2026-12-02) goes away after Christmas
      $$('[data-hc-until]').forEach((el) => { el.hidden = Date.now() > Date.parse(el.dataset.hcUntil); });
      $$('[data-hardcover]').forEach((el) => { el.hidden = false; });
      const msg = $('#hcMsg'), go = $('#hcGo'), sum = $('#hcSum');
      // how many copies; no Nevada or county question (Jason, 2026-11-15: "I have NEVER ... gone to purchase a product online and
      // it ask me to identify the county"): the checkout works out Nevada's tax from the ZIP code of the address it ships to
      let n = 1;
      const say = (t, bad) => { msg.textContent = t; msg.classList.toggle('is-err', !!bad); };
      const paint = () => {
        $('#hcN').textContent = String(n);
        $$('[data-hc-step]', hc).forEach((b) => { b.disabled = b.dataset.hcStep === '-1' ? n <= 1 : n >= s.maxQty; });
        sum.innerHTML = `<div><dt>${n} × ${usd(s.cents)}</dt><dd>${usd(n * s.cents)}</dd></div><div><dt>Shipping</dt><dd>Free</dd></div>` +
          `<div class="hc__total"><dt>Total</dt><dd>${usd(n * s.cents)}</dd></div>`;
      };
      hc.addEventListener('click', (e) => {
        const st = e.target.closest('[data-hc-step]');
        if (st) { n = Math.min(s.maxQty, Math.max(1, n + Number(st.dataset.hcStep))); paint(); }
      });
      const hcShow = () => {
        if (hc.open) return;
        say(''); paint();
        if (typeof hc.showModal === 'function') hc.showModal(); else hc.setAttribute('open', '');
      };
      $$('[data-hc-open]').forEach((b) => b.addEventListener('click', hcShow));
      // the "Pre-Order Now" stamp on the cover opens it too (2026-11-23: a reader wrote that the pre-order button did not work;
      // the stamp looked like a button and did nothing), by keyboard as well
      $$('[data-hc-open][role="button"]').forEach((b) => b.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hcShow(); }
      }));
      // the direct pre-order link: the page shows the pre-order, its window opens, and the address loses ?preorder= (a refresh
      // then opens the site as usual)
      if (PREORDER_LINK) {
        const box = $('#preorder');
        if (box) box.scrollIntoView({ block: 'start' });
        hcShow();
        const q = new URLSearchParams(location.search); q.delete('preorder');
        history.replaceState(null, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
      }
      // the site's own checkout: these copies, then the address (and any Nevada tax from its ZIP code) and the card there
      $('#hcForm').addEventListener('submit', (e) => { e.preventDefault(); hc.close(); openCheckout({ kind: 'hardcover', qty: n }); });
      paint();
    }).catch(() => {});
  }

  /* ---------- the audiobook's free sample (Jason, 2026-10-27: "I want visitors to be able to listen to half of the
     Introduction and then it will fade out"): assets/audiobook-sample-st-<level>.mp3 already fades out, so the player only plays,
     pauses, shows the time left and lets a tap on the line jump. It lives in the audiobook card, so it appears with it. ---------- */
  const sample = $('[data-sample]');
  if (sample) {
    const audio = $('[data-sample-audio]', sample), btn = $('[data-sample-btn]', sample);
    const fill = $('[data-sample-fill]', sample), bar = $('[data-sample-bar]', sample), left = $('[data-sample-time]', sample);
    const LEN = 117.2;   // the file's length, until the browser has read it
    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const dur = () => (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : LEN);
    const show = () => { fill.style.width = `${(audio.currentTime / dur() * 100).toFixed(2)}%`; left.textContent = fmt(Math.max(0, dur() - audio.currentTime)); };
    const state = (on) => { sample.classList.toggle('is-playing', on); btn.setAttribute('aria-label', on ? 'Pause the sample' : 'Play a sample of the audiobook'); };
    btn.addEventListener('click', () => { if (audio.paused) audio.play().catch(() => state(false)); else audio.pause(); });
    bar.addEventListener('click', (e) => {
      const r = bar.getBoundingClientRect();
      audio.currentTime = clamp((e.clientX - r.left) / r.width, 0, 1) * dur(); show();
      if (audio.paused) audio.play().catch(() => {});
    });
    // back / forward 10 seconds (Jason, 2026-10-28): playing or paused, it stays that way; never before the start or past the end
    sample.querySelectorAll('[data-sample-skip]').forEach((b) => b.addEventListener('click', () => {
      audio.currentTime = clamp(audio.currentTime + Number(b.dataset.sampleSkip), 0, dur() - 0.5); show();
    }));
    audio.addEventListener('play', () => state(true));
    audio.addEventListener('pause', () => state(false));
    audio.addEventListener('timeupdate', show);
    audio.addEventListener('ended', () => { state(false); audio.currentTime = 0; show(); });
    // the soundtrack's volume and mute (Jason, 2026-10-28): each level is its own file, so a change swaps the file at the same
    // moment, playing or paused; the mute button plays the voice only and brings back the level before. Kept on this device.
    // 0 to +10 dB in 1 dB steps, +7 the default (Jason, 2026-10-28: "The volume control should allow 0-+10 db and it should display
    // what volume they are choosing when they are sliding the control"); the value shows beside the slider as it moves
    // The far left is Off (Jason, 2026-11-15: "I turned the volume of the soundtrack all the way down and yet, the music is still
    // playing. This volume feature MUST work precisely"): the voice alone (audiobook-sample-st-off.mp3, no music at all), then
    // 0 to +10 dB as before. Measured in the pauses between the words: Off is digital silence (-84.6 dB), 0 dB is -45.3 dB of
    // music and each step adds exactly 1.00 dB, to -35.3 dB at +10.
    const LEVELS = [{ id: 'off', label: 'Off' }, ...Array.from({ length: 11 }, (_, x) => ({ id: String(x), label: x ? `+${x} dB` : '0 dB' }))];
    const DEF = '7';
    const vol = $('[data-sample-vol]', sample), mute = $('[data-sample-mute]', sample), vlab = $('[data-sample-vol-label]', sample), row = $('[data-sample-st]', sample);
    const fileOf = (id) => (id === 'off' ? 'assets/audiobook-sample-st-off.mp3' : `assets/audiobook-sample-db${id}.mp3`);
    const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
    const put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
    let mix = get('sample:db'), lastOn = get('sample:dbOn');
    if (!LEVELS.some((l) => l.id === mix)) mix = DEF;
    if (lastOn === 'off' || !LEVELS.some((l) => l.id === lastOn)) lastOn = mix === 'off' ? DEF : mix;
    // the slider shows where the soundtrack is, Off included (all the way left); the mute button goes to Off and back
    const paint = () => {
      const off = mix === 'off', i = Math.max(0, LEVELS.findIndex((l) => l.id === mix));
      vol.value = String(i); vlab.textContent = LEVELS[i].label; vol.setAttribute('aria-valuetext', LEVELS[i].label);
      row.toggleAttribute('data-muted', off);
      mute.setAttribute('aria-pressed', String(off));
      const t = off ? 'Turn the soundtrack back on' : 'Mute the soundtrack'; mute.setAttribute('aria-label', t); mute.title = t;
    };
    const setMix = (id) => {
      if (id === mix) return paint();
      mix = id; if (id !== 'off') lastOn = id;
      put('sample:db', id); if (id !== 'off') put('sample:dbOn', id);
      paint();
      const t = audio.currentTime, playing = !audio.paused && !audio.ended;
      audio.src = fileOf(id);
      if (t > 0 || playing) {
        audio.addEventListener('loadedmetadata', function once() { audio.removeEventListener('loadedmetadata', once); audio.currentTime = t; show(); if (playing) audio.play().catch(() => state(false)); });
        audio.load();
      }
    };
    if (mix !== DEF) audio.src = fileOf(mix);
    paint();
    // while sliding: the value it is on, at once (the file changes when the slider is let go)
    vol.addEventListener('input', () => { const l = LEVELS[Number(vol.value)]; vlab.textContent = l.label; vol.setAttribute('aria-valuetext', l.label); row.toggleAttribute('data-muted', l.id === 'off'); });
    vol.addEventListener('change', () => setMix(LEVELS[Number(vol.value)].id));
    mute.addEventListener('click', () => setMix(mix === 'off' ? lastOn : 'off'));
  }

  /* ---------- the trailer pop-up (Jason, 2026-11-04: "a pop-up video window on the homepage… It must automatically pop-up on the
     home screen 3 seconds after each visitor enters into the website. It should be fairly large and it should include a play
     button at the center of the video and… an expand to full screen icon at the bottom right… Sound should always be ON by
     default"). It opens 2 s after the visitor is through the opening screen (Jason, 2026-11-04: "after 2 seconds"), slamming up
     onto the screen (site.css vpopSlam, the page behind jolting with it), on every visit, never over another pop-up (it
     waits for that one to close). The big play button starts the trailer with sound (the tap is what lets a browser play
     sound); a tap on the picture pauses or plays; the corner button puts the video itself full screen, with the browser's
     own controls there. The lens waits until it is closed (trailer), and its shutter keeps quiet while it is open (quiet). The
     ×, Esc or a click outside closes it.
     Its reels play one after another (Jason, 2026-11-12: "this video will play first and immediately after it completes,
     let's automatically bring in and play the book sizzle reel"): the video's data-reels, in order. When one ends the next
     loads into the same video element and plays at once, with sound: the visitor's tap on the first is what lets a browser
     (an iPhone too) go on playing that element with sound; should a browser refuse anyway, the big play button comes back on
     the next reel's poster. After the last, the play button starts the whole series again. ---------- */
  /* the controls under each video (Jason, 2026-11-22: "End users need to be able to have access to player controls that allow
     them to forward or reverse the promotional videos that pop up"): a timeline whose knob is dragged, or tapped anywhere to
     jump there (a finger on an iPhone too: a home-made slider, since Safari's own range input only moves by its knob), back and
     forward 10 seconds, play/pause and the time as 00:00 / 05:04. The interview's forward button carries on into the book's
     trailer at its end and its back button, at the trailer's start, returns to the interview's last seconds, so the two reels
     run as one programme; the comments reel goes round its loop. In the pop-up the arrow keys move 10 seconds and the space
     bar plays or pauses (the video whose controls hold the focus, else the interview); on the timeline the arrows move 5. */
  const mmss = (s) => {
    s = Math.max(0, Math.floor(Number.isFinite(s) ? s : 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${String(m).padStart(2, '0')}:${x}`;
  };
  const playerBar = (ctl, v, act) => {
    if (!ctl) return null;
    const seek = $('.vpop__seek', ctl), fill = $('.vpop__fill', ctl), knob = $('.vpop__knob', ctl);
    const tEl = $('[data-t]', ctl), dEl = $('[data-d]', ctl);
    let drag = false, dragF = 0, lastSeek = 0, shownT = -1, shownD = -1;
    const dur = () => (Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0);
    const draw = (f) => { fill.style.transform = `scaleX(${f})`; knob.style.left = `${f * 100}%`; };
    const label = (t, d) => {
      const ti = Math.floor(t), di = Math.floor(d);
      if (ti === shownT && di === shownD) return;
      shownT = ti; shownD = di;
      if (tEl) tEl.textContent = mmss(t); if (dEl) dEl.textContent = mmss(d);
      seek.setAttribute('aria-valuemax', String(di)); seek.setAttribute('aria-valuenow', String(Math.min(ti, di)));
      seek.setAttribute('aria-valuetext', `${mmss(t)} of ${mmss(d)}`);
    };
    const update = () => {
      if (drag) return;
      const d = dur(), t = v.currentTime || 0;
      draw(d ? Math.min(1, t / d) : 0); label(t, d);
    };
    const to = (t, quick) => {
      const d = dur(); if (!d) return;
      t = Math.min(Math.max(0, t), Math.max(0, d - 0.1));
      if (quick && typeof v.fastSeek === 'function') v.fastSeek(t); else v.currentTime = t;
    };
    const at = (e) => { const r = seek.getBoundingClientRect(); return r.width ? Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) : 0; };
    const move = (e) => {
      dragF = at(e); draw(dragF); label(dragF * dur(), dur());
      const now = performance.now();
      if (now - lastSeek > 90) { lastSeek = now; to(dragF * dur(), true); }   // the picture follows the finger
    };
    const stop = () => { if (!drag) return; drag = false; seek.classList.remove('is-drag'); to(dragF * dur()); };
    seek.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || !dur()) return;
      // a mouse gives the timeline the focus (its arrow keys then move 5 s); a finger does not, so no outline stays behind
      e.preventDefault(); if (e.pointerType === 'mouse') seek.focus({ preventScroll: true, focusVisible: false });
      drag = true; seek.classList.add('is-drag');
      try { seek.setPointerCapture(e.pointerId); } catch { /* an old browser: the moves still reach it while over it */ }
      move(e);
    });
    seek.addEventListener('pointermove', (e) => { if (drag) move(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => seek.addEventListener(ev, stop));
    seek.addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const k = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -30, PageUp: 30 }[e.key];
      if (k != null) act.skip(k);
      else if (e.key === 'Home') to(0);
      else if (e.key === 'End') to(dur());
      else if (e.key === ' ' || e.key === 'Enter') act.toggle();
      else return;
      e.preventDefault(); e.stopPropagation();
    });
    $('[data-act="back"]', ctl).addEventListener('click', () => act.skip(-10));
    $('[data-act="fwd"]', ctl).addEventListener('click', () => act.skip(10));
    $('[data-act="pp"]', ctl).addEventListener('click', () => act.toggle());
    ['loadedmetadata', 'durationchange', 'seeked', 'emptied'].forEach((ev) => v.addEventListener(ev, () => { shownT = -1; update(); }));
    return { update, to, skip: act.skip, toggle: act.toggle };
  };

  const vpop = $('#vpop');
  if (vpop && typeof vpop.showModal === 'function') {
    const vid = $('.vpop__video', vpop), playBtn = $('.vpop__play', vpop), fsBtn = $('.vpop__fs', vpop);
    const ppMain = $('.vpop__frame .vpop__pp', vpop);
    let reels = []; try { reels = JSON.parse(vid.dataset.reels || '[]'); } catch { reels = []; }
    if (!reels.length) reels = [{ src: vid.getAttribute('src'), poster: vid.getAttribute('poster'), label: 'the video' }];
    let reel = 0, advancing = false;
    // a reel into the video; `from` = where it starts, negative = that many seconds before its end
    const load = (n, from) => {
      reel = n; vid.poster = reels[n].poster || ''; vid.src = reels[n].src;
      if (from) vid.addEventListener('loadedmetadata', () => { const d = vid.duration || 0; vid.currentTime = from < 0 ? Math.max(0, d + from) : Math.min(from, Math.max(0, d - 0.1)); }, { once: true });
      const seekEl = $('.vpop__frame .vpop__seek', vpop); if (seekEl) seekEl.setAttribute('aria-label', `Move through ${(reels[n].label || 'the video').replace(/&#39;/g, "'")}`);
    };
    const paint = () => {
      // a reel that has reached its end with another to come counts as playing (a browser says "pause" just before "ended")
      const on = (!vid.paused && !vid.ended) || advancing || (vid.ended && reel < reels.length - 1);
      vpop.classList.toggle('is-playing', on);
      playBtn.setAttribute('aria-label', vid.ended ? 'Play again from the start' : `Play ${reels[reel].label || 'the video'}`);
      if (ppMain) { const w = on ? 'Pause' : (vid.ended ? 'Play again from the start' : 'Play'); ppMain.setAttribute('aria-label', w); ppMain.title = w; }
    };
    const play = () => {
      vid.muted = false; vid.volume = 1;
      if (vid.ended) { if (reels.length > 1) load(0); else vid.currentTime = 0; }
      vid.play().then(paint, paint);
    };
    // to another reel by the forward/back buttons, playing on if it was playing (the earlier tap still lets it play with sound)
    const goReel = (n, from) => {
      const going = (!vid.paused && !vid.ended) || advancing;
      load(n, from);
      if (!going) { paint(); return; }
      advancing = true; vid.muted = false;
      const done = () => { advancing = false; if (!vpop.open) vid.pause(); paint(); };
      vid.play().then(done, done);
    };
    const mainBar = playerBar($('.vpop__frame .vpop__ctl', vpop), vid, {
      skip: (s) => {
        const d = Number.isFinite(vid.duration) ? vid.duration : 0, t = vid.currentTime || 0;
        if (!d) return;
        if (s > 0 && t + s >= d - 0.3 && reel < reels.length - 1) return goReel(reel + 1);
        if (s < 0 && t < 2 && reel > 0) return goReel(reel - 1, s);   // at a reel's very start: the last seconds of the one before
        mainBar.to(t + s);
      },
      toggle: () => { if (vid.paused || vid.ended) play(); else vid.pause(); },
    });
    playBtn.addEventListener('click', play);
    vid.addEventListener('click', () => { if (vid.muted && !vid.paused && vpop.classList.contains('is-muted')) unmute(); else if (vid.paused || vid.ended) play(); else vid.pause(); });
    // the next reel, the moment one ends (registered before paint, so the play button never flashes up in between)
    vid.addEventListener('ended', () => {
      if (reel >= reels.length - 1) return;
      advancing = true; load(reel + 1);
      const done = () => { advancing = false; if (!vpop.open) vid.pause(); paint(); };   // closed in that instant: stay quiet
      vid.play().then(done, done);
    });
    ['play', 'playing', 'pause', 'ended'].forEach((ev) => vid.addEventListener(ev, paint));
    // full screen: the video element itself (an iPhone can only do that, with webkitEnterFullscreen); the browser shows its
    // own controls there and the picture keeps playing where it was
    fsBtn.addEventListener('click', () => {
      if (vid.requestFullscreen && document.fullscreenEnabled !== false) vid.requestFullscreen().catch(() => { if (vid.webkitEnterFullscreen) vid.webkitEnterFullscreen(); });
      else if (vid.webkitRequestFullscreen) vid.webkitRequestFullscreen();
      else if (vid.webkitEnterFullscreen) vid.webkitEnterFullscreen();
    });
    const fsChange = () => { vid.controls = (document.fullscreenElement || document.webkitFullscreenElement) === vid; };
    document.addEventListener('fullscreenchange', fsChange); document.addEventListener('webkitfullscreenchange', fsChange);
    // the viewers' comments reel beside it (Jason, 2026-11-21: "a side pop that play at the same time. We can mute the music on
    // it"): silent, on a loop, from the moment the pop-up appears (a muted video may start by itself, an iPhone's too), paused
    // when it closes; it starts with the interview as well, should a browser have held it back. Not on a data-saver connection,
    // where its poster stays until the interview is played.
    // Its own controls (playerBar above): once the visitor pauses it, it stays paused (sideHeld) until they play it again.
    const side = $('.vpop__sidevid', vpop), sideCard = $('.vpop__side', vpop);
    let sideHeld = false;
    const sidePlay = () => { if (!side || !vpop.open || sideHeld) return; side.muted = true; side.preload = 'auto'; if (side.paused) side.play().catch(() => {}); };
    const saveData = !!(navigator.connection && navigator.connection.saveData);
    if (side) vid.addEventListener('play', sidePlay);
    let sideBar = null;
    if (side && sideCard) {
      const sidePaint = () => {
        const on = !side.paused;
        sideCard.classList.toggle('is-playing', on);
        const pp = $('.vpop__pp', sideCard);
        if (pp) { pp.setAttribute('aria-label', `${on ? 'Pause' : 'Play'} the viewers' comments`); pp.title = on ? 'Pause' : 'Play'; }
      };
      ['play', 'playing', 'pause'].forEach((ev) => side.addEventListener(ev, sidePaint));
      sideBar = playerBar($('.vpop__ctl', sideCard), side, {
        skip: (s) => {
          if (side.preload !== 'auto') side.preload = 'auto';
          const d = Number.isFinite(side.duration) ? side.duration : 0; if (!d) return;
          let t = (side.currentTime || 0) + s;
          if (t >= d) t -= d;   // round the loop
          sideBar.to(t);
        },
        toggle: () => {
          if (side.paused) { sideHeld = false; side.muted = true; side.preload = 'auto'; side.play().catch(() => {}); }
          else { sideHeld = true; side.pause(); }
        },
      });
      sidePaint();
    }
    // the reel's title count (Jason, 2026-12-02: "automatically update both of these numbers on the website each day"): the reel's
    // title number is blank and this draws the live count over it (filled below from YouTube's daily count), moving exactly as
    // the reel's own scene moves its title (scene.html renderAt: in from 0.35 s, lifted away 2.35–3.05 s), on the reel's clock.
    // Until the reel first plays or is moved, its poster (the 2 s frame) is on screen, so the count stands as at 2 s.
    const count = sideCard && $('.vpop__count', sideCard);
    let countPaint = null;
    if (side && count) {
      const intro = $('.vpop__count-intro', count), big = $('.vpop__count-big', count), pic = $('.vpop__sidepic', sideCard);
      const clamp01 = (v) => Math.min(1, Math.max(0, v)), seg = (t, a, b) => clamp01((t - a) / (b - a));
      const inOut = (p) => (p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2), easeOut = (p) => 1 - Math.pow(1 - p, 3);
      let started = false, last = '';
      ['playing', 'seeked'].forEach((ev) => side.addEventListener(ev, () => { started = true; }));
      const fit = () => { const w = pic.clientWidth; if (w) count.style.setProperty('--k', String(w / 1080)); };
      if (window.ResizeObserver) new ResizeObserver(fit).observe(pic);
      countPaint = () => {
        if (!window.ResizeObserver) fit();
        const t = started ? side.currentTime || 0 : 2;
        const io = inOut(seg(t, 2.35, 3.05)), p = easeOut(seg(t, 0.35, 1.1));
        const key = `${io.toFixed(3)}|${p.toFixed(3)}`;
        if (key === last) return;
        last = key;
        intro.style.opacity = (1 - io).toFixed(3);
        intro.style.transform = `translateY(${(-120 * io).toFixed(1)}px)`;
        intro.style.filter = io > 0.01 ? `blur(${(io * 10).toFixed(1)}px)` : 'none';
        big.style.opacity = p.toFixed(3);
        big.style.transform = `translateY(${(60 * (1 - p)).toFixed(1)}px) scale(${(0.96 + 0.04 * p).toFixed(4)})`;
      };
      ['timeupdate', 'seeked', 'playing'].forEach((ev) => side.addEventListener(ev, countPaint));
      countPaint();
    }
    // the timelines move smoothly while the pop-up is open (one frame loop for both, stopped when it closes)
    let raf = 0;
    const tick = () => { if (mainBar) mainBar.update(); if (sideBar) sideBar.update(); if (countPaint) countPaint(); raf = vpop.open ? requestAnimationFrame(tick) : 0; };
    // the keys, in the pop-up: arrows 10 seconds, space or K play/pause (the timeline handles its own keys first)
    vpop.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const bar = e.target.closest && e.target.closest('.vpop__side') ? sideBar : mainBar;
      if (!bar) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); bar.skip(e.key === 'ArrowLeft' ? -10 : 10); }
      else if ((e.key === ' ' || e.key === 'k' || e.key === 'K') && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); bar.toggle(); }
    });
    // A returning visitor skips the opening screen (boot.js gate-skip, Jason, 2026-11-29: "make returning visitors go straight
    // to the video"), so the pop-up opens with no tap yet: a browser then lets the interview play only muted. It starts at once,
    // muted, with a big "Tap for sound" button over it (a tap on the picture does the same). After a tap (the opening screen's
    // button) the big play button starts it with sound, as before.
    let heardTap = false;
    ['pointerdown', 'keydown'].forEach((ev) => addEventListener(ev, () => { heardTap = true; }, { capture: true, passive: true }));
    const hasTap = () => (navigator.userActivation ? navigator.userActivation.hasBeenActive : heardTap);
    const pic = $('.vpop__pic', vpop);
    const sound = document.createElement('button');
    sound.type = 'button'; sound.className = 'vpop__sound'; sound.setAttribute('aria-label', 'Tap for sound');
    sound.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span>Tap for sound</span>';
    if (pic) pic.appendChild(sound);
    const unmute = () => {
      vid.muted = false; vid.defaultMuted = false; vid.volume = 1;
      vpop.classList.remove('is-muted');
      if (vid.paused || vid.ended) play();
    };
    sound.addEventListener('click', (e) => { e.stopPropagation(); unmute(); });
    vid.addEventListener('volumechange', () => { if (!vid.muted) vpop.classList.remove('is-muted'); });
    const autoplayMuted = () => {
      vid.muted = true; vid.defaultMuted = true;
      vpop.classList.add('is-muted');
      vid.play().then(paint, () => { vpop.classList.remove('is-muted'); paint(); });   // refused: the big play button stays
    };
    const open = () => {
      if (vpop.open) return;
      quiet.hold();
      vid.preload = 'auto';
      sideHeld = false;
      vpop.showModal();
      // a returning visitor (no opening screen) gets the video playing at once: with sound when the browser allows it (it has
      // seen a tap), otherwise muted with "Tap for sound"; a first-time visitor keeps the big play button (sound on)
      if (document.documentElement.classList.contains('gate-skip') && !saveData && !vid.ended && vid.paused) {
        if (hasTap()) { vid.muted = false; vid.volume = 1; vid.play().then(paint, autoplayMuted); } else autoplayMuted();
      }
      if (!saveData) sidePlay();
      document.documentElement.classList.add('is-slam'); setTimeout(() => document.documentElement.classList.remove('is-slam'), 900);   // the page jolts at the hit
      playBtn.focus({ preventScroll: true });
      paint();
      if (!raf) raf = requestAnimationFrame(tick);
    };
    vpop.addEventListener('close', () => { vid.pause(); if (side) side.pause(); if (raf) { cancelAnimationFrame(raf); raf = 0; } quiet.release(); trailer.close(); });   // the lens starts now (trailer)
    $('.vpop__x', vpop).addEventListener('click', () => vpop.close());
    vpop.addEventListener('click', (e) => { if (onBackdrop(vpop, e)) vpop.close(); });   // the dimmed backdrop
    // "Buy the book now" over the video (Jason, 2026-12-06: "take them straight to the purchase area… end the video and take
    // them straight to purchase the book"): the pop-up closes (its video stops, as with ×) and the page jumps to the store's
    // Buy-now rows at once, not smoothly, so the visitor lands there in the same instant and the photo's shutter (it wakes when
    // the pop-up closes) is already scrolled past
    const vbuy = $('.vpop__buy', vpop);
    if (vbuy) vbuy.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      vpop.close();
      const box = $('#preorder'), root = document.documentElement;
      if (!box) return;
      root.style.scrollBehavior = 'auto';
      box.scrollIntoView({ block: 'start' });
      root.style.removeProperty('scroll-behavior');
    });
    const showWhenFree = () => {
      const busy = $$('dialog[open]').find((d) => d !== vpop);
      if (busy) busy.addEventListener('close', () => setTimeout(showWhenFree, 1500), { once: true }); else open();
    };
    if (!PREORDER_LINK) whenGateOpen(() => setTimeout(showWhenFree, 2000));   // a reader sent to the pre-order is not interrupted
  }

  /* ---------- thank-you pop-up: Square sends a donor back here (?donated=ebook|bundle|audio|audiobook|audiobundle; the opening screen is skipped).
     The book goes to the address typed at Square's checkout as a private reader link; the pop-up says so. ---------- */
  const thanks = $('#thanks');
  const donatedFor = new URLSearchParams(location.search).get('donated');
  const boughtOnce = new URLSearchParams(location.search).get('order') === '1';   // read before the address is cleaned below
  const addonTok = (new URLSearchParams(location.search).get('addon') || '').toLowerCase();   // the add-on's second step
  const askedBack = new URLSearchParams(location.search).get('asked') === '1';   // back from the Ask the Book plan's checkout
  const openThanks = () => {
    $$('[data-close]', thanks).forEach((b) => b.addEventListener('click', () => thanks.close()));
    thanks.addEventListener('click', (e) => { if (onBackdrop(thanks, e)) thanks.close(); });   // a click on the dimmed backdrop, never on the card
    if (typeof thanks.showModal === 'function') thanks.showModal(); else thanks.setAttribute('open', '');
  };
  const THANKS_WHAT = { ebook: 'the ebook', bundle: 'the ebook and the Master Claims document', audio: 'the audiobook', audiobook: 'the audiobook and the ebook', audiobundle: 'the audiobook, the ebook and the Master Claims document', hardcover: 'the hardcover' };
  if (thanks && THANKS_WHAT[donatedFor]) {
    history.replaceState(null, '', location.pathname + location.hash);   // a refresh or a shared link does not reopen it
    $('#thanksWhat').textContent = THANKS_WHAT[donatedFor];
    // a purchase (the audiobook one-time, PitchZing's &order=1), thanked as an order
    if (boughtOnce) $('#thanksTitle').textContent = 'Thank you for your order.';
    if (Date.now() >= RELEASE_AT) $('#thanksWhen').textContent = 'shortly';   // Jason, 2026-11-15: "shortly", not "within a minute"
    // the hardcover pre-order (2026-11-13): a printed book on its way, not a reader link
    if (donatedFor === 'hardcover') {
      $('#thanksTitle').textContent = 'Thank you for your order.';
      $('#thanksSent').textContent = 'Your first-edition hardcover is ordered. Your confirmation is on its way to the email you used at checkout.';
      $('#thanksHow').textContent = 'It will be printed and mailed to the address you entered, by the ship-by date in your confirmation.';
    }
    // tell the book store to look at Square now, so the copy is emailed within seconds (bookstore.mjs ping; it reads
    // Square itself, so this only says "look now")
    try { fetch('https://pitchzing-haro.pitchzing.workers.dev/public/book-store/ping', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from: 'thank-you', for: donatedFor }) }).catch(() => {}); } catch {}
    // bought with the Ask the Book add-on (2026-11-13): step 2, the Ask plan's own Square checkout, with the address used at
    // checkout filled in by PitchZing (ask-addon); while Square is still completing the order it tries again a few times
    if (/^[a-f0-9]{24}$/.test(addonTok)) {
      const go = $('#thanksAddonGo'), msg = $('#thanksAddonMsg');
      $('#thanksAddon').hidden = false;
      let tries = 0;
      const start = async () => {
        go.disabled = true; msg.textContent = 'Opening Square’s secure checkout…';
        try {
          const r = await fetch(`${STORE_API}/ask-addon`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ t: addonTok }) });
          const j = await r.json().catch(() => ({}));
          if (r.ok && j.url) { location.href = j.url; return; }
          if (r.ok && j.already) { msg.textContent = 'Your address already has Ask the Book: it is ready in your copy.'; go.hidden = true; return; }
          if (j.retry && tries++ < 6) { msg.textContent = 'Square is completing your order. One moment…'; setTimeout(start, 3000); return; }
          throw new Error(j.error || 'The checkout did not open. Please try again.');
        } catch (err) { go.disabled = false; msg.textContent = err.message; }
      };
      go.addEventListener('click', start);
      addEventListener('pageshow', () => { go.disabled = false; msg.textContent = ''; });   // back from Square without subscribing
    }
    openThanks();
  } else if (thanks && askedBack) {
    // back from the Ask the Book plan's checkout (the add-on's second step)
    history.replaceState(null, '', location.pathname + location.hash);
    $('#thanksTitle').textContent = 'Ask the Book is on.';
    $('#thanksSent').textContent = 'Thank you for subscribing. Open your copy from its email and tap Ask: 20 questions a day, answered from the book with page references.';
    $('#thanksHow').textContent = 'More questions a day, or credit, whenever you need them, inside your copy. Cancel anytime at theciaasset.com/cancel.';
    openThanks();
  }

  /* ---------- the site's own checkout, for every purchase (2026-11-14, Jason: "For continuity we should make all purchase
     functions branded the same way instead of sending end-users to the Square checkout page on all the other products. Let's
     make all purchases unified, professional and equally branded with same look and feel."). Square's own pages sell a
     purchase or a subscription, never both, and look like Square's; this window looks like the site. It shows what PitchZing
     quotes (pay-quote: the lines, today's total, the monthly amount and when it starts, the terms), takes the buyer's details
     (and the hardcover's address), and Square's own secure card field (Web Payments SDK, loaded when the window first opens;
     tokenize() verifies the buyer, for a charge kept on file when a plan follows). PitchZing then takes the one payment and,
     for a monthly purchase, starts the plan a month on (bookstore.mjs storePay). Every buy, subscribe and pre-order button
     opens it when PitchZing says it is on (pay-config), or with ?checkout=1 to preview it; until then Square's checkout. */
  // A phone's keyboard (Jason, 2026-11-15: "the moment I fill out any part of this form the scroll function freezes and I can NOT
  // manually scroll down to see the bottom"): on iPhone the keyboard covers the window's lower part and the window does not
  // shrink, so its end sat under the keyboard where no scroll could reach. While the keyboard is open the windows fit the
  // space above it (--vvh, --vvt from the visual viewport; html.kb-open), the pinned Pay bar steps aside, and the field being
  // typed in stays in view.
  const vv = window.visualViewport;
  if (vv) {
    const root = document.documentElement;
    const fit = () => {
      const open = innerHeight - vv.height > 120;
      root.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
      root.style.setProperty('--vvt', `${Math.round(vv.offsetTop)}px`);
      if (open !== root.classList.contains('kb-open')) {
        root.classList.toggle('kb-open', open);
        const el = document.activeElement;
        if (open && el && el.closest && el.closest('dialog[open]')) setTimeout(() => el.scrollIntoView({ block: 'center' }), 60);
      }
    };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
  }
  // A swipe or wheel over an open window scrolls that window, done here rather than left to the browser (Jason, 2026-11-15, on
  // his Mac's trackpad in Edge: "the moment I fill out any part of this form the scroll function freezes and I can NOT manually
  // scroll down"): the window takes the vertical delta itself, and at its top or end the swipe stops there instead of going to
  // the page behind. Pinch-zoom (ctrl + wheel) and sideways swipes are left to the browser; the card field's own frame too.
  $$('dialog.thanks, dialog.reqd').forEach((dlg) => dlg.addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const max = dlg.scrollHeight - dlg.clientHeight;
    if (max <= 0 || getComputedStyle(dlg).overflowY === 'visible') return;
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? dlg.clientHeight : 1);
    e.preventDefault();
    dlg.scrollTop = Math.max(0, Math.min(max, dlg.scrollTop + dy));
  }, { passive: false }));
  // Keep the open windows scrollable (Jason, 2026-11-15: his Mac's checkout froze the moment he clicked the ZIP box). A recording
  // of his session showed the window's overflow turned from auto to visible right then, as the NordPass password manager put its
  // fill-in menu into the page (nordpass-icon, nordpass-autofill-portal, nordpass-frame); any buyer with it would have hit the
  // same. Whenever an open window's style or class changes, or a field in it takes focus, its scrolling is put back.
  const keepScroll = (dlg) => {
    if (!dlg.open || getComputedStyle(dlg).overflowY !== 'visible') return;
    if (dlg.style.overflow || dlg.style.overflowY) { dlg.style.removeProperty('overflow'); dlg.style.removeProperty('overflow-y'); }
    if (getComputedStyle(dlg).overflowY === 'visible') dlg.style.setProperty('overflow-y', 'auto', 'important');
  };
  $$('dialog.thanks, dialog.reqd').forEach((dlg) => {
    new MutationObserver(() => keepScroll(dlg)).observe(dlg, { attributes: true, attributeFilter: ['style', 'class'] });
    dlg.addEventListener('focusin', () => { keepScroll(dlg); setTimeout(() => keepScroll(dlg), 50); setTimeout(() => keepScroll(dlg), 400); });
    dlg.addEventListener('pointerdown', () => setTimeout(() => keepScroll(dlg), 120));
  });
  setInterval(() => $$('dialog.thanks[open], dialog.reqd[open]').forEach(keepScroll), 500);
  const payDlg = $('#paydlg');
  const CK_PREVIEW = /[?&](checkout|onestep)=1/.test(location.search);
  let PAY = null, sqPayments = null, sqCard = null, payReq = null, payQ = null, paying = false, payAttempt = '', payPress = 0;
  // one id per opened window, sent with Pay: pressing Pay again after a lost answer finds the payment already taken, never a
  // second charge (PitchZing storePay derives Square's idempotency keys from it). Since 2026-11-16 it goes as `checkoutId`
  // with `attemptNo`, the press within the window (each press is a new card token), and as `attempt` for an older PitchZing.
  const newAttempt = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`);
  const usd2 = (c) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  function ckOn() { return !!(payDlg && PAY && PAY.applicationId && PAY.locationId && (PAY.enabled || CK_PREVIEW)); }
  fetch(`${STORE_API}/pay-config`).then((r) => r.json()).then((j) => {
    PAY = j;
    if (ckOn()) { $$('[data-twostep]').forEach((el) => { el.hidden = true; }); $$('[data-onestep]').forEach((el) => { el.hidden = false; }); }
  }).catch(() => {});
  // the two plain Square links (the ebook, the bundle) open the window instead when it is on
  $$('a[data-own]').forEach((a) => a.addEventListener('click', (e) => { if (!ckOn()) return; e.preventDefault(); openCheckout({ kind: 'buy', product: a.dataset.own }); }));
  const loadSquare = () => (window.Square ? Promise.resolve() : new Promise((ok, no) => {
    const sc = document.createElement('script'); sc.src = 'https://web.squarecdn.com/v1/square.js';
    sc.onload = ok; sc.onerror = () => no(new Error('Square’s card field did not load. Please check your connection and try again.'));
    document.head.appendChild(sc);
  }));
  // Pay works once the total and Square's card field are ready; the agreement box is asked for on the press, so a pinned button
  // never sits greyed out with no reason given
  const syncGo = () => { const go = $('#payGo'); if (go && !paying) go.disabled = !sqCard || !payQ; };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const showQuote = (q) => {
    $('#payTitle').textContent = q.title;
    $('#payLines').innerHTML = q.lines.map((l) => `<p><span>${esc(l.label)}</span><b>${usd2(l.cents * (l.qty || 1))}</b></p>`).join('');
    $('#payToday').textContent = usd2(q.today);
    $('#payNote').textContent = q.note || ''; $('#payNote').hidden = !q.note;
    $('#payTermsText').textContent = q.terms;
    $('#payGo').textContent = `Pay ${usd2(q.today)}`;
    $('#payShip').hidden = !q.shipping;
  };
  // the hardcover's Nevada sales tax from the ZIP code (Jason, 2026-11-15): as the state and ZIP code are typed, PitchZing
  // quotes again and the window shows the tax line, or none, and the new total before anyone pays; a total that changes after
  // the terms were ticked must be agreed to again. A Nevada ZIP code it cannot place (a rural PO box) asks its county, only then.
  let addrKey = '', addrTimer = 0, countyZip = '';
  const shipAddr = () => ({ state: $('#shipState').value.trim().toUpperCase(), postal: $('#shipPostal').value.trim() });
  async function requote() {
    if (!payReq || (payReq.kind !== 'hardcover' && payReq.kind !== 'merch')) return;   // what ships: the hardcover and the shirts
    // the ZIP code alone decides the tax (Jason, 2026-11-15: "We don't need this warning popping up on any customers"); the
    // state box follows the ZIP code's state from the quote, so an earlier ZIP code's state is put right, never reported
    const a = shipAddr();
    const ready = /^\d{5}(-\d{4})?$/.test(a.postal);
    // the county question belongs to the ZIP code it was asked for: another ZIP code drops it
    if (countyZip && (!ready || a.postal.slice(0, 5) !== countyZip)) { countyZip = ''; $('#shipCounty').value = ''; $('#shipCountyRow').hidden = true; }
    const county = $('#shipCounty').value;
    const key = ready ? `${a.postal.slice(0, 5)}|${county}` : '-';
    if (key === addrKey) return;
    addrKey = key;
    const msg = $('#payMsg'), before = payQ ? payQ.today : null, row = $('#shipCountyRow');
    try {
      const r = await fetch(`${STORE_API}/pay-quote`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...payReq, ship: ready ? a : null, ...(county ? { county } : {}) }) });
      const q = await r.json().catch(() => ({}));
      if (key !== addrKey) return;   // a newer address is being quoted
      if (q.shipState) $('#shipState').value = q.shipState;
      if (q.needCounty) {
        const sel = $('#shipCounty');
        if (sel.options.length < 2) sel.innerHTML = '<option value="">Choose the county</option>' + q.counties.map((c) => `<option>${esc(c)}</option>`).join('');
        row.hidden = false; countyZip = a.postal.slice(0, 5); payQ = null; msg.textContent = q.error; syncGo(); return;
      }
      if (!r.ok || !q.ok) { payQ = null; msg.textContent = q.error || 'Please check the address.'; syncGo(); return; }
      payQ = q; showQuote(q);
      if (before != null && before !== q.today && $('#payTerms').checked) { $('#payTerms').checked = false; msg.textContent = `The total is now ${usd2(q.today)} for this address. Tick the box to agree to it.`; }
      else msg.textContent = '';
    } catch { addrKey = ''; msg.textContent = 'The total could not be checked. Please try again.'; }
    syncGo();
  }
  if ($('#shipPostal')) $('#shipPostal').addEventListener('input', () => { clearTimeout(addrTimer); addrTimer = setTimeout(requote, 350); });
  if ($('#shipCounty')) $('#shipCounty').addEventListener('change', () => requote());
  async function openCheckout(req) {
    if (paying) return;
    payReq = req; payQ = null; addrKey = ''; countyZip = ''; payAttempt = newAttempt(); payPress = 0;
    track('checkout_open', ckLabel(req));
    if ($('#shipCountyRow')) { $('#shipCountyRow').hidden = true; $('#shipCounty').value = ''; }
    const payLabel = $('#payEmail') && $('#payEmail').closest('label'), emailLabel = payLabel && payLabel.querySelector('span');
    if (emailLabel) emailLabel.textContent = req.kind === 'merch' ? 'Email for your order updates and receipt' : 'Email for your copy and receipt';
    const msg = $('#payMsg'); msg.textContent = '';
    $('#payTitle').textContent = 'One moment…'; $('#payLines').innerHTML = ''; $('#payToday').textContent = ''; $('#payNote').hidden = true;
    $('#payTermsText').textContent = ''; $('#payTerms').checked = false; $('#payGo').textContent = 'Pay'; $('#payShip').hidden = true;
    if (typeof payDlg.showModal === 'function') payDlg.showModal(); else payDlg.setAttribute('open', '');
    syncGo();
    try {
      const r = await fetch(`${STORE_API}/pay-quote`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req) });
      const q = await r.json().catch(() => ({}));
      if (!r.ok || !q.ok) throw new Error(q.error || 'The checkout did not open. Please try again.');
      payQ = q; showQuote(q);
      if (q.shipping) { addrKey = ''; requote(); }   // an address already filled in (the browser's autofill) is quoted at once
    } catch (err) { $('#payTitle').textContent = 'Checkout'; msg.textContent = err.message; track('checkout_error', `the total did not load: ${err.message}`); }
    syncGo();
    try {
      await loadSquare();
      if (!sqPayments) sqPayments = window.Square.payments(PAY.applicationId, PAY.locationId);
      if (!sqCard) { sqCard = await sqPayments.card(); await sqCard.attach('#payCard'); }
    } catch (err) { msg.textContent = (err && err.message) || 'Square’s card field did not load. Please try again.'; track('checkout_error', `the card field did not load: ${msg.textContent}`); }
    syncGo();
  }
  // the thank-you for what was bought
  // the buyer's private copy, one tap from the thank-you (Jason, 2026-11-15: "you should always at least include a direct link
  // that takes the end-user to their private online copy of their book"): at once for an address that already holds it
  // (j.copyUrl), else as soon as the store has made it (GET copy?p=, a few seconds after the payment)
  let copyPoll = 0;
  function copyButton(j) {
    const box = $('#thanksOpen'), a = $('#thanksOpenA'), wait = $('#thanksWait');
    clearTimeout(copyPoll);
    if (!box) return;
    const show = (url) => { a.href = url; a.hidden = false; wait.hidden = true; box.hidden = false; };
    if (j.copyUrl) { show(j.copyUrl); return; }
    if (!j.paymentId) { box.hidden = true; return; }
    a.hidden = true; wait.classList.remove('done'); wait.textContent = 'Preparing your private copy…'; wait.hidden = false; box.hidden = false;
    let n = 0;
    const tick = async () => {
      n++;
      try { const c = await (await fetch(`${STORE_API}/copy?p=${encodeURIComponent(j.paymentId)}`)).json(); if (c.ready && c.url) { show(c.url); return; } } catch { /* try again */ }
      if (n < 40) copyPoll = setTimeout(tick, 3000);
      else { wait.classList.add('done'); wait.textContent = 'Your private link is on its way to your email.'; }
    };
    copyPoll = setTimeout(tick, 1500);
  }
  function payThanks(req, j) {
    const ask = $('#thanksAsk'); if (ask) ask.hidden = true;
    const openBox = $('#thanksOpen'); if (openBox) openBox.hidden = true;
    clearTimeout(copyPoll);
    const openA = $('#thanksOpenA');
    if (openA) openA.innerHTML = 'Open your copy now <span aria-hidden="true">→</span>';
    if (req.kind === 'merch') {
      // the shirt order (2026-11-16): its number, the confirmation, and the private order page (track it, or cancel within
      // the window); the cart empties (assets/merch.js listens)
      const m = j.merch || {};
      $('#thanksTitle').textContent = 'Thank you for your order.';
      $('#thanksSent').textContent = m.number ? `Your order number is ${m.number}. Your confirmation is on its way to ${j.email || 'your email'}.` : `Your order is in. Your confirmation is on its way to ${j.email || 'your email'}.`;
      const mins = m.cancelDeadline ? Math.max(1, Math.round((Date.parse(m.cancelDeadline) - Date.now()) / 60e3)) : 60;
      const hat = (req.cart || []).some((l) => /^TCA-R112-/.test(String(l.sku || '')));   // the hat (2026-11-17): embroidered, can ship apart
      $('#thanksHow').textContent = `${hat ? 'Each item is made for you and' : 'Each shirt is printed for you and'} ${req.wholesale ? 'its shipping is included in the price' : 'ships free'}; most orders arrive in 5–10 business days. Changed your mind? You can cancel from your order page for the next ${mins} minutes, before it is made.`;
      if (m.statusUrl && openBox && openA) { openA.innerHTML = 'View your order <span aria-hidden="true">→</span>'; openA.href = m.statusUrl; openA.hidden = false; $('#thanksWait').hidden = true; openBox.hidden = false; }
      document.dispatchEvent(new CustomEvent('tca:merch-paid', { detail: { number: m.number || null } }));
    } else if (req.kind === 'hardcover') {
      $('#thanksTitle').textContent = 'Thank you for your order.';
      $('#thanksSent').textContent = 'Your first-edition hardcover is ordered. Your confirmation is on its way to the email you used at checkout.';
      $('#thanksHow').textContent = 'It will be printed and mailed to the address you entered, by the ship-by date in your confirmation.';
    } else {
      $('#thanksTitle').textContent = req.kind === 'monthly' ? (req.product === 'bundle' ? 'Thank you for subscribing.' : 'Thank you for your donation.') : 'Thank you for your order.';
      // the copy is emailed once (Jason, 2026-11-15: "I only want to send them their first email ... once"): an address that
      // already holds it (j.already) is told so instead of waiting for a second email; "shortly", not "within a minute"
      const sent = $('#thanksSent'), what = document.createElement('strong');
      what.id = 'thanksWhat'; what.textContent = THANKS_WHAT[req.product] || 'your copy';
      sent.textContent = '';
      if (j.already) {
        sent.append('This address already has its copy of ', what, ', so no new email is sent. Open it now with the button below.');
        $('#thanksHow').textContent = 'It opens in our protected online reader, for you alone: a one-time code sent to your email unlocks it on each new device. The email you received when you first got it has the same private link.';
      } else {
        const when = document.createElement('span'); when.id = 'thanksWhen'; when.textContent = 'shortly'; sent.append('Your copy of ', what, ' will be emailed to the address you used at checkout ', when, '. You can also open it right here in a moment.');
        $('#thanksHow').textContent = 'It opens in our protected online reader, for you alone: a one-time code sent to your email unlocks it on each new device. Your email has the same private link for later.';
      }
      copyButton(j);
      if (j.asks && ask) {
        ask.textContent = '';
        const b = document.createElement('b'); b.textContent = req.ask ? 'Ask the Book is on. ' : 'Ask the Book is included free. ';
        ask.append(b, `${PAY.daily || 20} questions a day in your copy, answered from the book with page references.${j.startText ? ` Your ${usd2(j.monthly)} monthly plan ${req.ask ? 'begins' : 'renews'} ${j.startText}; cancel anytime at theciaasset.com/cancel/.` : ''}`);
        ask.hidden = false;
      }
    }
    openThanks();
  }
  if (payDlg) {
    $('#payTerms').addEventListener('change', () => { if ($('#payTerms').checked && /^(Tick the box|The total is now)/.test($('#payMsg').textContent)) $('#payMsg').textContent = ''; syncGo(); });
    $$('[data-pay-close]', payDlg).forEach((b) => b.addEventListener('click', () => { if (!paying) payDlg.close(); }));
    payDlg.addEventListener('click', (e) => { if (onBackdrop(payDlg, e) && !paying) payDlg.close(); });   // the backdrop only, never the card's empty space
    // Tab follows down the form (Jason, 2026-11-15: "if the end-user hits the tab button over and over again, the form never
    // scrolls down with the tab"): a field the browser counted as in view slid under the pinned Pay bar. Whatever takes focus
    // (a field, the card's frame, the agreement box) is brought into the clear space between the window's top and the bar.
    // Square's card box is its own frame: going into it sends this page no focus event, only a focusout from the field before
    // and, after it, the frame as the page's active element, so that is checked a moment later.
    const follow = (el) => setTimeout(() => {
      const foot = $('.paydlg__foot', payDlg); if (!el || !el.getBoundingClientRect || el === payDlg || (foot && foot.contains(el))) return;
      const r = el.getBoundingClientRect(), d = payDlg.getBoundingClientRect(), fr = foot ? foot.getBoundingClientRect() : null;
      const pinned = fr && getComputedStyle(foot).position === 'sticky' && fr.top < d.bottom - 1;
      const bottom = (pinned ? fr.top : d.bottom) - 16, top = d.top + 16;
      if (r.bottom > bottom) payDlg.scrollTop += Math.min(r.bottom - bottom, r.top - top);
      else if (r.top < top) payDlg.scrollTop -= top - r.top;
    }, 0);
    const followFrame = () => setTimeout(() => { const a = document.activeElement; if (payDlg.open && a && a.tagName === 'IFRAME' && payDlg.contains(a)) follow(a); }, 0);
    payDlg.addEventListener('focusin', (e) => follow(e.target));
    payDlg.addEventListener('focusout', followFrame);
    window.addEventListener('blur', followFrame);
    payDlg.addEventListener('cancel', (e) => { if (paying) e.preventDefault(); });
    // The bank's own check (3-D Secure), found in Square's Sandbox 2026-11-15: when a card's bank asks the buyer to confirm,
    // Square opens its window on the page itself (#sq-threeds-challenge-flow-modal). A modal window sits in the browser's top
    // layer and leaves the page behind it frozen, so the bank's window was hidden behind the checkout and could not be used:
    // the payment waited, then failed ("Your bank needs to verify this payment"). While the bank's window is up, the checkout
    // is shown as an ordinary window under it, where it was; when it goes, the checkout is modal again.
    let bankCheck = false;
    const reopen = (modal) => { const top = payDlg.scrollTop; payDlg.close(); if (modal) payDlg.showModal(); else payDlg.show(); payDlg.scrollTop = top; };
    const bankWatch = () => {
      const m = document.getElementById('sq-threeds-challenge-flow-modal');
      const up = !!m && m.classList.contains('square_threeds_modal__show') && getComputedStyle(m).display !== 'none';
      if (up && !bankCheck && payDlg.open && payDlg.matches(':modal')) { bankCheck = true; payDlg.classList.add('is-bankcheck'); reopen(false); }
      else if (!up && bankCheck) { bankCheck = false; payDlg.classList.remove('is-bankcheck'); if (payDlg.open) reopen(true); }
    };
    let bankEl = null; const bankObs = new MutationObserver(bankWatch);   // Square adds its window to the page's body
    new MutationObserver(() => {
      const m = document.getElementById('sq-threeds-challenge-flow-modal');
      if (m !== bankEl) { bankObs.disconnect(); bankEl = m; if (m) bankObs.observe(m, { attributes: true, attributeFilter: ['class', 'style'] }); }
      bankWatch();
    }).observe(document.body, { childList: true });
    // an address that cannot receive mail: said in the window with the likely fix one tap away (nothing was charged)
    let emailOkFor = '';
    const emailProblem = (text, suggest) => {
      const msg = $('#payMsg'), box = $('#payEmail');
      msg.textContent = text || 'Please check your email address.';
      if (suggest) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'paydlg__fix'; b.textContent = `Use ${suggest}`;
        b.dataset.track = 'use the suggested address';   // the visitor-analytics records a button's words: never an address
        b.addEventListener('click', () => { box.value = suggest; emailOkFor = ''; msg.textContent = 'Fixed. Press Pay when you are ready.'; box.focus(); });
        msg.append(' ', b);
      }
      box.focus(); box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };
    if ($('#payEmail')) $('#payEmail').addEventListener('input', () => { emailOkFor = ''; });
    $('#payForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (paying || !sqCard || !payQ) return;
      track('pay_press', ckLabel(payReq));
      if (payQ.shipping) { clearTimeout(addrTimer); await requote(); if (!payQ) return; }   // the total for the address as typed now
      const email = $('#payEmail').value.trim(), givenName = $('#payGiven').value.trim(), familyName = $('#payFamily').value.trim();
      const msg = $('#payMsg'), go = $('#payGo'), q = payQ;
      if (!$('#payTerms').checked) { track('pay_blocked', 'terms box not ticked'); msg.textContent = 'Tick the box above to agree to the terms, then press Pay.'; $('#payTerms').closest('label').scrollIntoView({ block: 'center', behavior: 'smooth' }); $('#payTerms').focus({ preventScroll: true }); return; }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { track('pay_blocked', 'email missing or mistyped'); msg.textContent = 'Enter the email address your copy should go to.'; $('#payEmail').focus(); return; }
      // can the address receive mail (PitchZing emailcheck.mjs; 2026-11-19, a pre-order came in as "…@hotmail.co" and its
      // confirmation went nowhere)? Asked before the card is tokenized, so a typo is fixed before any bank check; when the
      // check cannot be reached the payment goes on (the store refuses an undeliverable address again by itself)
      if (emailOkFor !== email.toLowerCase()) {
        paying = true; go.disabled = true; go.textContent = 'Checking…';
        const c = await fetch(`${STORE_API}/email-check`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }), signal: AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined }).then((r) => r.json()).catch(() => null);
        paying = false; go.textContent = `Pay ${usd2(q.today)}`; syncGo();
        if (c && c.ok === false) { track('pay_blocked', 'email cannot receive mail'); emailProblem(c.error, c.suggest); return; }
        emailOkFor = email.toLowerCase();
      }
      let ship = null;
      if (q.shipping) {
        ship = { name: $('#shipName').value.trim(), line1: $('#shipLine1').value.trim(), line2: $('#shipLine2').value.trim(), city: $('#shipCity').value.trim(), state: $('#shipState').value.trim().toUpperCase(), postal: $('#shipPostal').value.trim() };
        if (!ship.name || !ship.line1 || !ship.city || !/^[A-Z]{2}$/.test(ship.state) || !/^\d{5}(-\d{4})?$/.test(ship.postal)) { track('pay_blocked', 'shipping address incomplete'); msg.textContent = 'Enter the full US address it ships to: name, street, city, state and ZIP code.'; return; }
      }
      if (!$('#payTerms').checked) { msg.textContent = 'Tick the box to agree to the terms.'; return; }
      paying = true; go.disabled = true; go.textContent = 'Paying…'; msg.textContent = '';
      try {
        const contact = { email, ...(givenName ? { givenName } : {}), ...(familyName ? { familyName } : {}), ...(ship ? { addressLines: [ship.line1, ship.line2].filter(Boolean), city: ship.city, state: ship.state, postalCode: ship.postal, countryCode: 'US' } : {}) };
        const t = await sqCard.tokenize({ amount: (q.today / 100).toFixed(2), currencyCode: 'USD', intent: q.monthly ? 'CHARGE_AND_STORE' : 'CHARGE', customerInitiated: true, sellerKeyedIn: false, billingContact: contact });
        if (!t || t.status !== 'OK') throw new Error((t && t.errors && t.errors[0] && t.errors[0].message) || 'Please check your card details.');
        payPress++;
        const r = await fetch(`${STORE_API}/pay`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...payReq, email, givenName, familyName, phone: q.shipping ? $('#shipPhone').value.trim() : '', ship, ...(q.shipping && $('#shipCounty').value ? { county: $('#shipCounty').value } : {}), expect: q.today, sourceId: t.token, consent: true, attempt: payAttempt, checkoutId: payAttempt, attemptNo: payPress }) });
        const j = await r.json().catch(() => ({}));
        // the total moved (another address, say): shown again for the buyer to agree to; nothing was charged
        if (r.status === 409 && j.quote) { payQ = { ...payQ, ...j.quote }; showQuote(payQ); $('#payTerms').checked = false; addrKey = ''; throw new Error(j.error); }
        if (r.status === 400 && j.field === 'email') { emailOkFor = ''; go.textContent = `Pay ${usd2(q.today)}`; emailProblem(j.error, j.emailSuggest || null); return; }
        if (!r.ok || !j.ok) throw new Error(j.error || 'The payment did not go through. Nothing was charged. Please try again.');
        paying = false; payDlg.close();
        track('paid', ckLabel(payReq), q.today);
        payThanks(payReq, j);
      } catch (err) { msg.textContent = err.message; go.textContent = `Pay ${usd2((payQ || q).today)}`; track('pay_error', String(err && err.message || 'unknown').slice(0, 110)); }
      finally { paying = false; syncGo(); }
    });
  }

  // the shirt store (assets/merch.js) opens the same checkout window with its cart: { kind: 'merch', cart, preview? }.
  // false when the checkout is not ready yet (its settings still loading), so the cart can say so.
  window.TCA = Object.freeze({
    checkout: (req) => { if (!ckOn()) return false; openCheckout(req); return true; },
    toast, onBackdrop, storeApi: STORE_API,
  });

  /* ---------- links from earlier emails ---------- */
  const qp = new URLSearchParams(location.search);
  if (fresh && (qp.has('amount') || qp.has('section'))) setTimeout(() => { const notifyEl = $('#notify'); if (notifyEl) notifyEl.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); }, 600);
  if (qp.get('payment') === 'success') setTimeout(() => toast('Thank you for supporting the book.'), 800);

  const yr = $('#year'); if (yr) yr.textContent = String(new Date().getFullYear());

  /* ---------- the interview's view count, from YouTube once a day (Jason, 2026-11-29: "I want this view count to update once
     daily"), and since 2026-12-02 its comment count for the comments reel's title (Jason: "automatically update both of these
     numbers on the website each day"): PitchZing reads both from the YouTube Data API daily (youtube.mjs) and serves them here;
     each keeps the number written in the page when that answer is missing ---------- */
  (() => {
    const el = $('[data-views]'), cm = $('[data-comments]');
    if (!el && !cm) return;
    fetch('https://pitchzing-haro.pitchzing.workers.dev/public/book-site/interview-views')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const v = Number(j && j.views), c = Number(j && j.comments);
        if (el && v > 0) el.textContent = `${v.toLocaleString('en-US')} views`;
        if (cm && c > 0) cm.textContent = c.toLocaleString('en-US');
      })
      .catch(() => {});
  })();

  /* ---------- share the book (Jason, 2026-11-29: "a share button for Facebook, X, Instagram and LinkedIn. By clicking on any
     of these icons that platform would auto-populate an image of the book cover and a short pre-written message the end-user
     could either send as is or adjust/amend and send … share the same message across multiple social media platforms
     without having to duplicate the process"). What each place allows a website to do:
       X         opens its post box with the message and the link filled in.
       LinkedIn  opens its post box with the message and the link filled in (shareActive), and the message is copied too.
       Facebook  never lets a website fill in the words: it opens with the picture and link, and the message is copied for
                 the visitor to paste.
       Instagram has no web share: on a phone the system share menu hands Instagram the picture (the message is copied for
                 the caption); on a computer the picture is saved and the message copied, and Instagram opens.
     Browsers allow one new tab per click, so "Share to 3 places" opens the first at once and lists the rest, one click each.
     The message and the places picked are kept in this browser (typed values stick). ---------- */
  (() => {
    const dlg = $('#share');
    if (!dlg) return;
    // what can be shared: the book (this site) or the Michael Franzese interview (Jason, 2026-11-29: "I would also like
    // visitors to be able to share the interview"). The interview's post links to YouTube, whose own picture of the video
    // shows in the post; its Instagram picture is our own art (no frames from the video).
    const ITEMS = {
      book: {
        title: 'Share the book', link: 'https://theciaasset.com/',
        msg: 'Who made Jeffrey Epstein? Investigator Jason Sullivan follows the records from 1964 to 2019 to the intelligence apparatus behind him. His new book, Jeffrey Epstein Was A CIA Asset, is out now: ebook, audiobook and hardcover.',
        img: 'assets/share-card.jpg', alt: 'The picture your post will show: the cover of Jeffrey Epstein Was A CIA Asset, “Who made Jeffrey Epstein?”, and TheCIAAsset.com',
        cap: 'Your post shows this picture and links to <b>theciaasset.com</b>',
        ig: 'assets/share-instagram.jpg', igName: 'jeffrey-epstein-was-a-cia-asset.jpg', igTail: 'theciaasset.com',
      },
      interview: {
        title: 'Share the interview', link: 'https://www.youtube.com/watch?v=gXxSB0iCw94',
        msg: 'Michael Franzese sat down with investigator Jason Sullivan, author of Jeffrey Epstein Was A CIA Asset, to ask who made Jeffrey Epstein. Watch the full interview:',
        img: 'https://i.ytimg.com/vi/gXxSB0iCw94/hqdefault.jpg', alt: 'The interview on YouTube',
        cap: 'Your post shows the interview from <b>Michael Franzese’s YouTube channel</b>',
        ig: 'assets/share-interview-instagram.jpg', igName: 'jason-sullivan-michael-franzese-interview.jpg', igTail: 'Watch it on Michael Franzese’s YouTube channel. The book: theciaasset.com',
      },
    };
    let item = 'book';
    const it = () => ITEMS[item];
    const NETS = { facebook: 'Facebook', x: 'X', instagram: 'Instagram', linkedin: 'LinkedIn' };
    const COLOR = { facebook: '#1877f2', x: '#000', instagram: '#d62976', linkedin: '#0a66c2' };
    const ORDER = ['facebook', 'x', 'instagram', 'linkedin'];
    const ta = $('#shareMsg'), count = $('#shareCount'), go = $('#shareGo'), goL = $('#shareGoL');
    const compose = $('#shareCompose'), steps = $('#shareSteps'), list = $('#shareList'), note = $('#shareNote');
    const next = $('#shareNext'), nextL = $('#shareNextL'), back = $('#shareBack'), reset = $('#shareReset');
    const nativeBtn = $('#shareNative'), copyBtn = $('#shareCopy'), copyL = $('#shareCopyL');
    const chips = $$('.share__chip', dlg), opts = $$('.share__opt', dlg);
    const title = $('#shareTitle'), img = $('#shareImg'), cap = $('#shareCap');
    const keep = {
      get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
      set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
    };
    const enc = encodeURIComponent;
    const phone = matchMedia('(pointer: coarse)').matches;
    let picked = new Set(ORDER);
    let queue = [], done = [];
    const igFiles = {};

    const msg = () => ta.value.trim() || it().msg;
    const xLen = () => msg().length + 24;   // X counts any link as 23 characters, plus the space before it

    const paint = () => {
      chips.forEach((c) => c.setAttribute('aria-pressed', String(picked.has(c.dataset.net))));
      const n = picked.size;
      go.disabled = !n;
      goL.textContent = !n ? 'Pick at least one place' : n === 1 ? `Share to ${NETS[[...picked][0]]}` : `Share to ${n} places`;
      if (picked.has('x')) {
        const len = xLen();
        count.textContent = `${len} / 280 on X`;
        count.classList.toggle('is-over', len > 280);
      } else { count.textContent = ''; count.classList.remove('is-over'); }
    };

    const copy = (t) => { try { return navigator.clipboard.writeText(t).then(() => true, () => false); } catch { return Promise.resolve(false); } };
    const getIg = () => {   // the Instagram picture as a file, fetched ahead so a phone's share menu opens inside the tap
      const k = item, x = it();
      if (k in igFiles) return;
      igFiles[k] = false;
      fetch(x.ig).then((r) => r.blob()).then((b) => { igFiles[k] = new File([b], x.igName, { type: 'image/jpeg' }); }).catch(() => { delete igFiles[k]; });
    };
    // show one item: its title, picture, caption and message (each item keeps its own edited message)
    const setItem = (k) => {
      item = ITEMS[k] ? k : 'book';
      const x = it();
      opts.forEach((o) => o.setAttribute('aria-checked', String(o.dataset.item === item)));
      title.textContent = x.title;
      img.src = x.img; img.alt = x.alt; cap.innerHTML = x.cap;
      ta.value = keep.get(`share_msg_${item}`) || (item === 'book' && keep.get('share_msg')) || x.msg;
      getIg(); paint();
    };

    // opens one place; returns what to tell the visitor
    const openNet = (net) => {
      track('share', `${item} · ${NETS[net]}`);
      const x = it(), LINK = x.link, text = msg(), withLink = `${text} ${LINK}`;
      if (net === 'x') {
        window.open(`https://x.com/intent/post?text=${enc(text)}&url=${enc(LINK)}`, '_blank', 'noopener');
        return 'X opened in a new tab with your message, the link and its picture. Click Post there.';
      }
      if (net === 'linkedin') {
        window.open(`https://www.linkedin.com/feed/?shareActive=true&text=${enc(withLink)}`, '_blank', 'noopener');
        copy(withLink);
        return 'LinkedIn opened in a new tab with your message. If its box is empty, paste: your message is copied.';
      }
      if (net === 'facebook') {
        window.open(`https://www.facebook.com/sharer/sharer.php?u=${enc(LINK)}`, '_blank', 'noopener');
        copy(text);
        return 'Facebook opened in a new tab with the picture and link. Facebook doesn’t let websites fill in the words, so your message is copied: click in its text box and paste (⌘V, or Ctrl+V).';
      }
      // Instagram
      const caption = `${text}\n\n${x.igTail}`, igFile = igFiles[item];
      if (phone && igFile && navigator.canShare && navigator.canShare({ files: [igFile] })) {
        copy(caption);
        navigator.share({ files: [igFile] }).catch(() => {});
        return 'Pick Instagram in your phone’s share menu. Your message is copied: paste it as the caption.';
      }
      const a = document.createElement('a');
      a.href = x.ig; a.download = x.igName;
      document.body.append(a); a.click(); a.remove();
      window.open('https://www.instagram.com/', '_blank', 'noopener');
      copy(caption);
      return 'Instagram doesn’t let websites post for you, so the picture is saved to your Downloads and your message is copied. In Instagram, click Create (+), choose the picture, then paste the message as the caption.';
    };

    const drawSteps = () => {
      list.textContent = '';
      [...done, ...queue].forEach((net, i) => {
        const li = document.createElement('li');
        const isDone = i < done.length, isNext = i === done.length;
        li.className = isDone ? 'is-done' : isNext ? 'is-next' : '';
        li.style.setProperty('--c', COLOR[net]);
        li.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-${net}"/></svg>${NETS[net]}<small>${isDone ? 'Opened ✓' : isNext ? 'Next' : 'Waiting'}</small>`;
        list.append(li);
      });
      if (queue.length) { next.hidden = false; nextL.textContent = `Next: open ${NETS[queue[0]]}`; }
      else { next.hidden = true; }
    };
    const step = () => {
      const net = queue.shift();
      if (!net) return;
      const said = openNet(net);
      done.push(net);
      note.textContent = queue.length ? said : `${said} That’s every place you picked. Thank you for sharing ${item === 'book' ? 'the book' : 'the interview'}!`;
      drawSteps();
    };

    chips.forEach((c) => c.addEventListener('click', () => {
      const n = c.dataset.net;
      if (picked.has(n)) picked.delete(n); else picked.add(n);
      keep.set('share_nets', [...picked].join(','));
      paint();
    }));
    ta.addEventListener('input', () => { keep.set(`share_msg_${item}`, ta.value); paint(); });
    reset.addEventListener('click', () => { ta.value = it().msg; keep.set(`share_msg_${item}`, it().msg); paint(); ta.focus(); });
    opts.forEach((o) => o.addEventListener('click', () => setItem(o.dataset.item)));
    go.addEventListener('click', () => {
      queue = ORDER.filter((n) => picked.has(n)); done = [];
      if (!queue.length) return;
      compose.hidden = true; steps.hidden = false;
      step();
    });
    next.addEventListener('click', step);
    back.addEventListener('click', () => { steps.hidden = true; compose.hidden = false; note.textContent = ''; paint(); });
    copyBtn.addEventListener('click', () => {
      track('share', `${item} · copy link`);
      copy(it().link).then((ok) => {
        copyL.textContent = ok ? 'Link copied ✓' : it().link;
        setTimeout(() => { copyL.textContent = 'Copy the link'; }, 2400);
      });
    });
    if (navigator.share) {
      nativeBtn.hidden = false;
      nativeBtn.addEventListener('click', () => {
        track('share', `${item} · more apps`);
        navigator.share({ title: item === 'book' ? 'Jeffrey Epstein Was A CIA Asset' : 'Jason Sullivan on Michael Franzese', text: msg(), url: it().link }).catch(() => {});
      });
    }

    const openShare = (which, what) => {
      if (which && NETS[which]) picked = new Set([which]);   // an icon: just that place, the others one tap away
      else {
        const saved = (keep.get('share_nets') || '').split(',').filter((n) => NETS[n]);
        picked = new Set(saved.length ? saved : ORDER);
      }
      queue = []; done = [];
      compose.hidden = false; steps.hidden = true; note.textContent = '';
      setItem(what || 'book');
      if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    };
    $$('[data-share]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); openShare(b.dataset.share, b.dataset.item); }));
  })();

  /* ---------- the first screen's "Available now on this site" chips are links to their cards (Jason, 2026-12-06: "These also
     need to be anchor linked buttons"). The audiobook and hardcover cards stay hidden until their store answers; a chip whose
     card is not shown yet goes to the store instead of doing nothing. */
  $$('a.avail__fmt[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const card = $(a.getAttribute('href'));
    // Ask the Book lands on the ebook card with Monthly picked (Jason, 2026-12-06: "not only should it anchor to the product
    // but it should initiate the monthly button upon landing there"): picked before the jump, so it lands on the card as shown
    if (card && a.dataset.freqGo && card.dataset.freq) setFreq(card, a.dataset.freqGo);
    if (card && !card.hidden && card.offsetParent) return;   // its card is on the page: the browser goes there
    e.preventDefault();
    const box = $('#preorder');
    if (box) box.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }));
})();
