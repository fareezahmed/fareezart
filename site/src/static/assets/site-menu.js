/*
 * Phone menu for fareez.art.
 *
 * Below 760px the canvas pages hide their header links (.navlinks). This adds the menu from the
 * Mobile design board: a round button in the header that opens a panel of the same links.
 * It runs after the page has hydrated ('dc:ready') and only adds its own elements.
 */
(function () {
  'use strict';
  function init() {
    var nav = document.querySelector('nav.navlinks');
    var header = nav && nav.closest('header');
    if (!header || header.querySelector('.fz-menu-btn')) return;

    var links = Array.prototype.map.call(nav.querySelectorAll('a[href]'), function (a) {
      return { href: a.getAttribute('href'), text: a.textContent.trim(), current: a.getAttribute('aria-current') };
    });

    var panel = document.createElement('nav');
    panel.className = 'fz-menu';
    panel.id = 'fz-menu';
    panel.setAttribute('aria-label', 'Main');
    panel.hidden = true;
    links.forEach(function (l) {
      var a = document.createElement('a');
      a.href = l.href;
      a.textContent = l.text;
      if (l.current) a.setAttribute('aria-current', l.current);
      panel.appendChild(a);
    });

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fz-menu-btn';
    btn.setAttribute('aria-label', 'Menu');
    btn.setAttribute('aria-controls', 'fz-menu');
    btn.setAttribute('aria-expanded', 'false');
    var OPEN_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16M4 16h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    var CLOSE_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    btn.innerHTML = OPEN_ICON;

    function set(open, focusButton) {
      panel.hidden = !open;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.innerHTML = open ? CLOSE_ICON : OPEN_ICON;
      if (!open && focusButton) btn.focus();
    }
    btn.addEventListener('click', function () { set(panel.hidden); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panel.hidden) set(false, true);
    });
    panel.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
    window.matchMedia('(min-width: 761px)').addEventListener('change', function (e) { if (e.matches) set(false); });

    nav.insertAdjacentElement('afterend', btn);
    header.appendChild(panel);
  }
  if (window.__dcReady) init(); else document.addEventListener('dc:ready', init, { once: true });
})();
