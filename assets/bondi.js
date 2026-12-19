/* Pop-up video window for theciaasset.com/bondi/ (Jason, 2026-12-18).
   The window is open when the page loads. It tries to start the clip with sound; browsers often refuse sound before a tap,
   so the big Play button stays until the clip is playing. Close (x, Esc or a click outside) pauses it and shows the page
   behind, where "Watch the video" opens it again. */
(function () {
  'use strict';
  var pop = document.getElementById('pop');
  var vid = document.getElementById('vid');
  var play = document.getElementById('play');
  var closeBtn = document.getElementById('close');
  var reopen = document.getElementById('reopen');
  if (!pop || !vid) return;

  function showPlay(on) { if (play) play.hidden = !on; }
  vid.addEventListener('play', function () { showPlay(false); });
  vid.addEventListener('pause', function () { if (!vid.ended) return; showPlay(true); });
  vid.addEventListener('ended', function () { showPlay(true); });

  function start() {
    vid.muted = false;
    var p = vid.play();
    if (p && p.catch) p.catch(function () { showPlay(true); });
  }
  function open() {
    pop.hidden = false;
    document.body.style.overflow = 'hidden';
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }
  function close() {
    vid.pause();
    pop.hidden = true;
    document.body.style.overflow = '';
    if (reopen) reopen.focus({ preventScroll: true });
  }

  if (play) play.addEventListener('click', function () { if (vid.ended) vid.currentTime = 0; start(); });
  if (closeBtn) closeBtn.addEventListener('click', close);
  if (reopen) reopen.addEventListener('click', function () { open(); start(); });
  pop.addEventListener('click', function (e) { if (e.target === pop) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) close(); });

  open();
  start();
})();
