// The case is laid out on the 1440px Figma frame; zoom it to the viewport width.
(function () {
  var root = document.documentElement;
  function fit() { root.style.setProperty('--z', Math.min(window.innerWidth, document.documentElement.clientWidth) / 1440); }
  fit();
  window.addEventListener('resize', fit);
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
