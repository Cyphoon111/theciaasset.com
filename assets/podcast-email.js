// Copy page for the podcast & news-host booking email (theciaasset.com/podcast-email/, Jason 2026-12-18).
// Each "Copy the email" button puts TWO versions on the clipboard at once:
//   text/html  = the finished email (email-for-pasting.html): what Outlook, Gmail and Apple Mail paste into a new message
//   text/plain = the email's code for that tool: what Mailchimp's and Constant Contact's code boxes paste
// (Jason pasted the code-only copy into Outlook and got raw code, 12-18; the pasted email is white since 10:44 PM.) Everything is loaded when the page opens,
// so a click copies at once (Safari only allows a copy inside the click).
(function () {
  'use strict';
  var texts = {};
  var buttons = Array.prototype.slice.call(document.querySelectorAll('.copy[data-file]'));

  function load(f) {
    if (!f || texts[f] != null) return Promise.resolve();
    return fetch(f, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(f + ' ' + r.status);
      return r.text();
    }).then(function (t) { texts[f] = t; });
  }
  buttons.forEach(function (b) {
    load(b.getAttribute('data-file')).catch(function () {});
    load(b.getAttribute('data-html')).catch(function () {});
  });

  // 1st choice: the copy event, which writes our exact HTML and text (the async clipboard API rewrites HTML in Chromium).
  function copyByEvent(text, html) {
    var wrote = false;
    function onCopy(e) {
      e.clipboardData.setData('text/plain', text);
      if (html) e.clipboardData.setData('text/html', html);
      e.preventDefault();
      wrote = true;
    }
    var box = document.getElementById('fallback');
    box.value = text;
    box.focus();
    box.select();
    box.setSelectionRange(0, text.length);
    document.addEventListener('copy', onCopy, true);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.removeEventListener('copy', onCopy, true);
    box.blur();
    return ok && wrote;
  }

  function copy(text, html) {
    if (copyByEvent(text, html)) return Promise.resolve(true);
    if (navigator.clipboard && window.isSecureContext) {
      if (html && window.ClipboardItem) {
        var item = new ClipboardItem({
          'text/plain': new Blob([text], { type: 'text/plain' }),
          'text/html': new Blob([html], { type: 'text/html' })
        });
        return navigator.clipboard.write([item]).then(function () { return true; }, function () {
          return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; });
        });
      }
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; });
    }
    return Promise.resolve(false);
  }

  function show(b, ok) {
    var tool = b.getAttribute('data-tool');
    var small = b.querySelector('small');
    if (!b.dataset.label) b.dataset.label = small.textContent;
    if (!ok) { small.textContent = 'Copy failed: try again'; return; }
    buttons.forEach(function (o) {
      if (o === b) return;
      o.classList.remove('done');
      if (o.dataset.label) o.querySelector('small').textContent = o.dataset.label;
    });
    b.classList.add('done');
    small.textContent = '\u2713 Copied';
    if (tool !== 'subject') {   // the subject button leaves the email's paste tip showing
      ['mail', 'mailchimp', 'cc'].forEach(function (k) {
        var s = document.getElementById('status-' + k);
        if (s) s.hidden = k !== tool;
      });
      showPreview(tool === 'mail' ? 'pasted' : 'tool');
    }
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      var f = b.getAttribute('data-file'), h = b.getAttribute('data-html');
      if (texts[f] != null && (!h || texts[h] != null)) {
        copy(texts[f], h ? texts[h] : null).then(function (ok) { show(b, ok); });
        return;
      }
      Promise.all([load(f), load(h)]).then(function () {
        return copy(texts[f], h ? texts[h] : null);
      }).then(function (ok) { show(b, ok); }, function () { show(b, false); });
    });
  });

  // Size the preview frame to the email inside it.
  var frame = document.getElementById('preview');
  // The preview follows the button: a paste from Outlook or Gmail sends the white version (Outlook's ordinary paste
  // drops text colours, so a black background would turn the words black on black: Jason's test, 12-18 10:44 PM);
  // Mailchimp and Constant Contact keep the code exactly, black design and each host's first name.
  var PREVIEWS = {
    pasted: ['preview-pasted.html', 'Sent from Outlook or Gmail \u00b7 it starts \u201cHi there,\u201d'],
    tool: ['preview.html', 'Sent from Mailchimp or Constant Contact \u00b7 each host\u2019s first name goes in']
  };
  function showPreview(which) {
    var p = PREVIEWS[which], cap = document.getElementById('preview-for');
    if (!p || frame.getAttribute('src') === p[0]) return;
    frame.setAttribute('src', p[0]);
    if (cap) cap.textContent = p[1];
  }
  function fit() {
    try {
      var d = frame.contentDocument;
      if (d && d.documentElement) frame.style.height = Math.max(400, d.documentElement.scrollHeight) + 'px';
    } catch (e) { /* keep the CSS height */ }
  }
  frame.addEventListener('load', function () {
    fit();
    setTimeout(fit, 600);
    var imgs = frame.contentDocument ? frame.contentDocument.images : [];
    Array.prototype.forEach.call(imgs, function (i) { i.addEventListener('load', fit); });
  });
  window.addEventListener('resize', function () { setTimeout(fit, 120); });
})();
