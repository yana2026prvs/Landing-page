// The case is laid out on the 1440px Figma frame; zoom it to the viewport width.
(function () {
  var root = document.documentElement;
  function fit() { root.style.setProperty('--z', Math.min(window.innerWidth, document.documentElement.clientWidth) / 1440); }
  fit();
  window.addEventListener('resize', fit);
})();

// Story blocks slide up as they scroll into view; fox stickers wiggle on hover.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('main img[src*="imgMagnificPastedImage"]').forEach(function (img) {
    var box = img.parentElement && img.parentElement.parentElement;
    if (box) box.classList.add('sticker-pop');
  });
  if (reduce || !('IntersectionObserver' in window)) return;
  var col = document.querySelector('main > div');
  if (!col) return;
  var blocks = Array.prototype.filter.call(col.children, function (n) {
    return getComputedStyle(n).position !== 'absolute';
  });
  var vh = window.innerHeight;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  blocks.forEach(function (n) {
    if (n.getBoundingClientRect().top < vh) return; // already on screen: leave as is
    n.classList.add('reveal');
    io.observe(n);
  });
})();
