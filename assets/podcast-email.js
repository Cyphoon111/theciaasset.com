// Copy-code page for the podcast & news-host booking email (theciaasset.com/podcast-email/, Jason 2026-12-18).
// Every copy text is loaded when the page opens, so a click copies at once (Safari only allows a copy inside the click).
// Falls back to a hidden text box + execCommand('copy') where the Clipboard API is missing or refused.
(function () {
  'use strict';
  var texts = {};
  var buttons = Array.prototype.slice.call(document.querySelectorAll('.copy[data-file]'));

  buttons.forEach(function (b) {
    var f = b.getAttribute('data-file');
    fetch(f, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(f + ' ' + r.status);
      return r.text();
    }).then(function (t) { texts[f] = t; }).catch(function () { /* the click retries */ });
  });

  function fallbackCopy(t) {
    var box = document.getElementById('fallback');
    box.value = t;
    box.focus();
    box.select();
    box.setSelectionRange(0, t.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    box.blur();
    return ok;
  }

  function copyText(t) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return fallbackCopy(t); });
    }
    return Promise.resolve(fallbackCopy(t));
  }

  function show(b, ok) {
    var tool = b.getAttribute('data-tool');
    var small = b.querySelector('small');
    if (!b.dataset.label) b.dataset.label = small.textContent;
    if (ok) {
      buttons.forEach(function (o) {
        if (o === b) return;
        o.classList.remove('done');
        if (o.dataset.label) o.querySelector('small').textContent = o.dataset.label;
      });
      b.classList.add('done');
      small.textContent = '\u2713 Copied';
      if (tool !== 'subject') {   // the subject button leaves the code's paste tip showing
        ['mailchimp', 'cc', 'other'].forEach(function (k) {
          var s = document.getElementById('status-' + k);
          if (s) s.hidden = k !== tool;
        });
      }
    } else {
      small.textContent = 'Copy failed: try again';
    }
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      var f = b.getAttribute('data-file');
      if (texts[f] != null) {
        copyText(texts[f]).then(function (ok) { show(b, ok); });
        return;
      }
      fetch(f, { cache: 'no-cache' }).then(function (r) { return r.text(); }).then(function (t) {
        texts[f] = t;
        return copyText(t);
      }).then(function (ok) { show(b, ok); }, function () { show(b, false); });
    });
  });

  // Size the preview frame to the email inside it.
  var frame = document.getElementById('preview');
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
