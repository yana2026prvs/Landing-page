// The case is laid out on the 1440px Figma frame; zoom it to the viewport width.
(function () {
  var root = document.documentElement;
  function fit() { root.style.setProperty('--z', Math.min(window.innerWidth, document.documentElement.clientWidth) / 1440); }
  fit();
  window.addEventListener('resize', fit);
})();

// Stickers are placed at fixed Figma coordinates, but the English copy is shorter than the
// Ukrainian layout they were drawn for. Keep each sticker with its section: shift it by how far
// that section moved from where it sits in the Figma frame.
(function () {
  var FIGMA_TOPS = [0, 180, 601, 2350, 3024, 3640, 4841, 6173, 7666]; // story sections in the Figma frame
  var COL_TOP = 100, SHEET_TOP = 38;
  var col = document.querySelector('main > div');
  var sheet = document.querySelector('.sheet');
  if (!col || !sheet) return;
  var sections = Array.prototype.filter.call(col.children, function (n) {
    return getComputedStyle(n).position !== 'absolute';
  });
  if (sections.length !== FIGMA_TOPS.length) return;
  var stickers = [];
  function collect(parent, toCol) {
    Array.prototype.forEach.call(parent.children, function (n) {
      if (getComputedStyle(n).position !== 'absolute' || !n.querySelector('img')) return;
      var top = parseFloat(getComputedStyle(n).top);
      var at = top + toCol, k = 0;
      FIGMA_TOPS.forEach(function (t, i) { if (t <= at + 60) k = i; });
      stickers.push({ el: n, top: top, k: k });
    });
  }
  collect(col, 0);
  collect(sheet, SHEET_TOP - COL_TOP);
  var page = document.querySelector('.case');
  function place() {
    var box = col.getBoundingClientRect();
    var z = box.width / 600 || 1;
    // the sheet ends 172px below the last section, as in Figma (frame 8377, sheet 8233 tall)
    var end = COL_TOP + box.height / z + 172;
    page.style.height = end + 'px';
    sheet.style.height = (end - 144) + 'px';
    stickers.forEach(function (s) {
      var now = (sections[s.k].getBoundingClientRect().top - box.top) / z;
      s.el.style.top = (s.top + now - FIGMA_TOPS[s.k]) + 'px';
    });
  }
  place();
  if (document.fonts) document.fonts.ready.then(place);
  window.addEventListener('resize', place);
})();

// Coming from the Works contents (class set in <head>): lay a blank sheet on top, then let it fade.
(function () {
  var root = document.documentElement;
  if (!root.classList.contains('from-works')) return;
  var c = document.querySelector('.case');
  var sheet = document.createElement('div');
  sheet.className = 'intro-sheet';
  sheet.style.height = (window.innerHeight / (parseFloat(getComputedStyle(root).getPropertyValue('--z')) || 1)) + 'px';
  sheet.appendChild(document.createElement('i'));
  c.appendChild(sheet);
  var col = document.querySelector('main > div');
  if (col) Array.prototype.forEach.call(col.children, function (n, i) { n.style.setProperty('--i', Math.min(i, 4)); });
  setTimeout(function () { sheet.remove(); root.classList.remove('from-works'); }, 1400);
})();

// Going back to the Works contents: cover the content with a blank sheet; the contents
// page picks it up at the same spot and shrinks it back into the row.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var sheet = null;
  window.addEventListener('pageshow', function (e) { if (e.persisted && sheet) { sheet.remove(); sheet = null; } });

  document.addEventListener('click', function (e) {
    var a = e.target.closest('.back-link, .ctab[href$="#works"]');
    if (!a || reduce.matches || e.defaultPrevented || e.button !== 0 ||
        e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    var vw = document.documentElement.clientWidth, vh = window.innerHeight, z = vw / 1440;
    var top = Math.max(0, 38 * z - window.scrollY);
    sheet = document.createElement('div');
    sheet.className = 'exit-sheet';
    sheet.style.cssText = 'left:' + (130 * z) + 'px;top:' + top + 'px;width:' + (1177 * z) + 'px;height:' +
      (vh - top + 40) + 'px;--g:' + (24 * z) + 'px;--m:' + (72 * z) + 'px';
    document.body.appendChild(sheet);
    var cover = sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out', fill: 'both' });
    cover.onfinish = function () {
      try { sessionStorage.setItem('works-intro', JSON.stringify({ href: 'cases/zesti.html', top: top / vw })); } catch (err) {}
      location.href = a.href;
    };
  });
})();
