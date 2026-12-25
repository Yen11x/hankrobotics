/*
 * Hank Robotics speed helper: background videos download only when they are
 * about to scroll into view, instead of all at once on page load.
 * Videos keep their poster image until then. Pages mark lazy sources as
 * <source data-src="..."> (no src).
 */
(function () {
  'use strict';

  function start(video) {
    var sources = video.querySelectorAll('source[data-src]');
    if (!sources.length) return;
    sources.forEach(function (s) {
      if (!s.getAttribute('src')) s.setAttribute('src', s.getAttribute('data-src'));
    });
    try {
      video.load();
      if (video.autoplay || video.hasAttribute('autoplay')) {
        var p = video.play();
        if (p && p.catch) p.catch(function () {});
      }
    } catch (e) {}
  }

  function init() {
    var videos = Array.prototype.slice.call(document.querySelectorAll('video'))
      .filter(function (v) { return v.querySelector('source[data-src]'); });
    if (!videos.length) return;
    if (!('IntersectionObserver' in window)) { videos.forEach(start); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { io.unobserve(e.target); start(e.target); }
      });
    }, { rootMargin: '300px 0px' });
    videos.forEach(function (v) { io.observe(v); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
