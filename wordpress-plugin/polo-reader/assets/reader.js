/* Polo & Lifestyle Magazine Reader: page turning, zoom, full screen, text size. No dependencies. */
(function () {
  'use strict';

  function initReader(root) {
    var cfg;
    try {
      cfg = JSON.parse(root.getAttribute('data-config'));
    } catch (e) {
      return;
    }
    var pages = cfg.pages || [];
    var N = pages.length;
    if (!N) return;
    var t = cfg.i18n || {};
    var stage = root.querySelector('.pr-stage');
    var spreadEl = root.querySelector('.pr-spread');
    var counter = root.querySelector('.pr-counter');
    var prevBtn = root.querySelector('.pr-prev');
    var nextBtn = root.querySelector('.pr-next');
    var gridBtn = root.querySelector('.pr-grid-toggle');
    var grid = root.querySelector('.pr-grid');
    var zoomBtn = root.querySelector('.pr-zoom');
    var fullBtn = root.querySelector('.pr-full');
    var linksEl = root.querySelector('.pr-page-articles');
    var wideQuery = window.matchMedia('(min-width: 900px)');
    var current = 1;
    var preloaded = {};

    function wide() {
      return wideQuery.matches && !root.classList.contains('pr-zoomed');
    }

    // Two pages side by side on wide screens: cover alone, then 2-3, 4-5...
    function spreadOf(n) {
      if (!wide() || n === 1) return [n];
      var left = n % 2 === 0 ? n : n - 1;
      return left + 1 <= N ? [left, left + 1] : [left];
    }

    function page(n) {
      return pages[n - 1];
    }

    function preload(n) {
      if (n < 1 || n > N || preloaded[n]) return;
      preloaded[n] = true;
      var img = new Image();
      img.decoding = 'async';
      img.src = page(n).src;
    }

    function pageFromHash() {
      var m = /page=(\d+)/.exec(window.location.hash);
      return m ? Math.min(N, Math.max(1, parseInt(m[1], 10))) : 1;
    }

    function show(n, pushHash) {
      n = Math.min(N, Math.max(1, n));
      var s = spreadOf(n);
      current = s[0];
      var imgs = spreadEl.querySelectorAll('img.pr-page');
      for (var i = 0; i < s.length; i++) {
        var p = page(s[i]);
        var img = imgs[i];
        if (!img) {
          img = document.createElement('img');
          img.className = 'pr-page';
          img.decoding = 'async';
          spreadEl.appendChild(img);
        }
        if (img.getAttribute('src') !== p.src) {
          img.src = p.src;
          img.width = p.w;
          img.height = p.h;
        }
        img.alt = (t.page || 'Page') + ' ' + p.n;
      }
      for (var j = s.length; j < imgs.length; j++) imgs[j].remove();
      spreadEl.classList.toggle('pr-two', s.length === 2);

      var last = s[s.length - 1];
      counter.textContent =
        (t.page || 'Page') + ' ' + (s.length === 2 ? s[0] + '–' + s[1] : s[0]) + ' ' + (t.of || 'of') + ' ' + N;
      prevBtn.disabled = s[0] <= 1;
      nextBtn.disabled = last >= N;

      // Links to the text version of the articles on these pages.
      var html = '';
      var seen = {};
      (cfg.articles || []).forEach(function (a) {
        if (seen[a.url]) return;
        for (var k = 0; k < s.length; k++) {
          if (a.pages.indexOf(s[k]) !== -1) {
            seen[a.url] = true;
            var link = document.createElement('a');
            link.href = a.url;
            link.className = 'pr-article-link';
            link.textContent = (t.readText || 'Read as text') + ': ' + a.headline;
            html += link.outerHTML;
            break;
          }
        }
      });
      linksEl.innerHTML = html;

      if (pushHash !== false) {
        var hash = current > 1 ? '#page=' + current : ' ';
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, '', hash === ' ' ? window.location.pathname + window.location.search : hash);
        }
      }
      for (var d = 1; d <= 2; d++) {
        preload(last + d);
        preload(s[0] - d);
      }
    }

    function next() {
      var s = spreadOf(current);
      if (s[s.length - 1] < N) show(s[s.length - 1] + 1);
    }

    function prev() {
      if (current > 1) show(spreadOf(current - 1)[0]);
    }

    prevBtn.addEventListener('click', prev);
    nextBtn.addEventListener('click', next);
    root.querySelector('.pr-hit-prev').addEventListener('click', prev);
    root.querySelector('.pr-hit-next').addEventListener('click', next);

    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
      var rect = root.getBoundingClientRect();
      var visible = rect.bottom > 0 && rect.top < window.innerHeight;
      if (!visible) return;
      if (e.key === 'ArrowRight') {
        next();
        e.preventDefault();
      } else if (e.key === 'ArrowLeft') {
        prev();
        e.preventDefault();
      } else if (e.key === 'Escape' && !grid.hidden) {
        toggleGrid(false);
      }
    });

    // Swipe on phones (not while zoomed: then a swipe pans the page).
    var startX = null;
    var startY = null;
    stage.addEventListener(
      'touchstart',
      function (e) {
        if (e.touches.length !== 1 || root.classList.contains('pr-zoomed')) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      },
      { passive: true }
    );
    stage.addEventListener('touchend', function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      var dy = e.changedTouches[0].clientY - startY;
      startX = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (dx < 0) next();
        else prev();
      }
    });

    // All pages as a grid of thumbnails.
    function toggleGrid(open) {
      if (open && !grid.children.length) {
        var thumbs = {};
        (cfg.thumbs || []).forEach(function (th) {
          thumbs[th.n] = th.src;
        });
        pages.forEach(function (p) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'pr-thumb';
          var img = document.createElement('img');
          img.loading = 'lazy';
          img.src = thumbs[p.n] || p.src;
          img.alt = (t.page || 'Page') + ' ' + p.n;
          var label = document.createElement('span');
          label.textContent = p.n;
          b.appendChild(img);
          b.appendChild(label);
          b.addEventListener('click', function () {
            show(p.n);
            toggleGrid(false);
            stage.scrollIntoView({ block: 'nearest' });
          });
          grid.appendChild(b);
        });
      }
      grid.hidden = !open;
      gridBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    gridBtn.addEventListener('click', function () {
      toggleGrid(grid.hidden);
    });

    // Zoom: one page at full size, drag (or scroll) to move around.
    zoomBtn.addEventListener('click', function () {
      var on = !root.classList.contains('pr-zoomed');
      root.classList.toggle('pr-zoomed', on);
      zoomBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      show(current, false);
    });
    var drag = null;
    stage.addEventListener('pointerdown', function (e) {
      if (!root.classList.contains('pr-zoomed') || e.pointerType === 'touch') return;
      drag = { x: e.clientX, y: e.clientY, left: stage.scrollLeft, top: stage.scrollTop };
      stage.classList.add('pr-dragging');
    });
    window.addEventListener('pointermove', function (e) {
      if (!drag) return;
      stage.scrollLeft = drag.left - (e.clientX - drag.x);
      stage.scrollTop = drag.top - (e.clientY - drag.y);
    });
    window.addEventListener('pointerup', function () {
      drag = null;
      stage.classList.remove('pr-dragging');
    });

    // Full screen.
    var canFull = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!canFull) fullBtn.hidden = true;
    fullBtn.addEventListener('click', function () {
      var active = document.fullscreenElement || document.webkitFullscreenElement;
      if (active) {
        (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
      }
    });

    wideQuery.addEventListener
      ? wideQuery.addEventListener('change', function () {
          show(current, false);
        })
      : wideQuery.addListener(function () {
          show(current, false);
        });
    window.addEventListener('hashchange', function () {
      var n = pageFromHash();
      if (spreadOf(n)[0] !== current) show(n, false);
    });

    show(pageFromHash(), false);
  }

  function initTextSize() {
    var article = document.querySelector('.pr-article');
    if (!article) return;
    var steps = [0.9, 1, 1.12, 1.25, 1.4];
    var level = parseInt(window.localStorage ? localStorage.getItem('prTextSize') || '1' : '1', 10);
    if (isNaN(level) || level < 0 || level >= steps.length) level = 1;
    function apply() {
      article.style.setProperty('--pr-text-scale', steps[level]);
    }
    apply();
    article.querySelectorAll('.pr-textsize button').forEach(function (b) {
      b.addEventListener('click', function () {
        level = Math.min(steps.length - 1, Math.max(0, level + parseInt(b.getAttribute('data-size'), 10)));
        apply();
        try {
          localStorage.setItem('prTextSize', String(level));
        } catch (e) {
          /* private mode */
        }
      });
    });
  }

  function start() {
    document.querySelectorAll('.polo-reader').forEach(initReader);
    initTextSize();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
