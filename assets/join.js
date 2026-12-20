// theciaasset.com/book/join/: a host sends Jason the video join link and/or dial-in for their booked interview (Jason,
// 2026-12-20). The key for that one booking is after # in the link from the host's reminder email; PitchZing
// (worker/src/shownotices.mjs, POST /public/book-site/join) shows the booking and saves what the host sends onto it, in
// Jason's Calendar.
(function () {
  'use strict';
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var API = local ? location.origin + '/public/book-site/join' : 'https://pitchzing-haro.pitchzing.workers.dev/public/book-site/join';
  var $ = function (id) { return document.getElementById(id); };
  var token = (location.hash.match(/[#&]t=([A-Za-z0-9_-]{20,100})/) || [])[1] || '';
  var busy = false;

  function show(el, text) { el.textContent = text || ''; el.hidden = !text; }
  function call(body) {
    return fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._s = r.status; return j; }); })
      .catch(function () { return { _s: 0, error: "This page couldn't reach Jason's calendar. Please check your connection and try again." }; });
  }
  function fatal(text) { $('loading').hidden = true; $('app').hidden = true; show($('err'), text); }
  function fill(d) {
    $('loading').hidden = true; $('app').hidden = false;
    $('test').hidden = !d.test;
    $('show').textContent = d.showName;
    $('when').textContent = d.when;
    show($('whenJason'), d.whenJason ? d.whenJason + ' for Jason' : '');
    $('meta').textContent = d.formatLabel + ' · Host: ' + d.hostName + ' · Booking ' + d.ref;
    $('order').className = 'order' + (d.format === 'radio' ? ' radio' : '');
    var j = d.join || {};
    $('videoUrl').value = j.videoUrl || ''; $('dialIn').value = j.dialIn || ''; $('dialPin').value = j.dialPin || ''; $('notes').value = j.notes || '';
    var has = !!(j.videoUrl || j.dialIn);
    $('save').textContent = has ? "Update Jason's calendar" : "Send to Jason's calendar";
    if (has && !d.saved) $('intro').textContent = "Jason's calendar already has these join details. If anything has changed, update them here.";
  }

  // Jason, 2026-12-20: hosts can copy both PR addresses at once to paste into their own email
  var PR_EMAILS = 'amazzone@transmediagroup.com; julia@transmediagroup.com'; // semicolons: Outlook takes a comma list as one bad address; a semicolon list pastes as two recipients (checked in Jason's Outlook 12-20)
  $('copyPr').addEventListener('click', function () {
    function done(ok) { $('copied').textContent = ok ? 'Copied: ' + PR_EMAILS + '. Paste them into your email.' : 'Select the two addresses above and copy them.'; }
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = PR_EMAILS; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-1000px';
      document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } document.body.removeChild(ta); done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(PR_EMAILS).then(function () { done(true); }, fallback); else fallback();
  });

  if (!token) { fatal("This link is missing its key. Please use the button in your reminder email, or email Jason's PR team at TransMedia: Adrienne Mazzone (amazzone@transmediagroup.com) and cc Julia Didner (julia@transmediagroup.com)."); return; }
  call({ t: token }).then(function (d) { if (d._s !== 200 || !d.ok) { fatal(d.error || "This link couldn't be opened. Please try again in a minute."); return; } fill(d); });

  $('form').addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    var v = $('videoUrl').value.trim(), di = $('dialIn').value.trim();
    ['videoUrl', 'dialIn'].forEach(function (id) { $(id).classList.remove('bad'); });
    show($('ok'), ''); show($('bad'), '');
    if (!v && !di) { $('videoUrl').classList.add('bad'); $('dialIn').classList.add('bad'); show($('bad'), 'Please add your video join link, a dial-in number, or both.'); $('videoUrl').focus(); return; }
    busy = true; $('save').disabled = true; $('save').textContent = 'Sending…';
    call({ t: token, save: true, videoUrl: v, dialIn: di, dialPin: $('dialPin').value.trim(), notes: $('notes').value.trim() }).then(function (d) {
      busy = false; $('save').disabled = false;
      if (d._s !== 200 || !d.ok) {
        $('save').textContent = "Send to Jason's calendar";
        if (d.field && $(d.field)) { $(d.field).classList.add('bad'); $(d.field).focus(); }
        show($('bad'), d.error || 'That could not be saved. Please try again.');
        return;
      }
      fill(d);
      show($('ok'), d.testOnly ? 'Test link: everything checks out. Nothing was saved.' : "Thank you! Your join details are in Jason's calendar. Jason Sullivan looks forward to being on " + d.showName + '.');
      $('intro').textContent = 'Need to change something? Edit it below and send it again.';
      $('ok').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });
})();
