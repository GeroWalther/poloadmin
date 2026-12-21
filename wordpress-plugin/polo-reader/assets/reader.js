/* Polo & Lifestyle Magazine Reader: page-flip reader, issue switching, text size.
 * Uses StPageFlip (assets/vendor/page-flip.browser.js, MIT) for the turning pages. */
(function () {
  'use strict';

  var LANDSCAPE_MIN = 640; // book width (px) from which two pages are shown side by side

  function parseConfig(root) {
    try {
      return JSON.parse(root.getAttribute('data-config'));
    } catch (e) {
      return null;
    }
  }

  function el(tag, cls) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    return e;
  }

  /* ---------------------------------------------------------------------- */
  /* Reader                                                                  */

  function createReader(root) {
    var cfg = parseConfig(root);
    var pages = (cfg && cfg.pages) || [];
    var N = pages.length;
    if (!N) return null;

    var t = cfg.i18n || {};
    var stage = root.querySelector('.pr-stage');
    var slot = root.querySelector('.pr-book-slot');
    var counter = root.querySelector('.pr-counter');
    var prevBtn = root.querySelector('.pr-prev');
    var nextBtn = root.querySelector('.pr-next');
    var gridBtn = root.querySelector('.pr-grid-toggle');
    var grid = root.querySelector('.pr-grid');
    var zoomBtn = root.querySelector('.pr-zoom');
    var fullBtn = root.querySelector('.pr-full');
    var linksEl = root.querySelector('.pr-page-articles');
    var hint = root.querySelector('.pr-hint');
    var ratio = (pages[0].w || 1244) / (pages[0].h || 1600);
    var thumbs = {};
    (cfg.thumbs || []).forEach(function (th) {
      thumbs[th.n] = th.src;
    });
    var touch = window.matchMedia && window.matchMedia('(hover: none)').matches;
    var cleanups = [];
    function on(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      cleanups.push(function () {
        target.removeEventListener(type, fn, opts);
      });
    }

    // Pages: one div per page, with an <img> that gets its picture when the reader gets near.
    var leaves = [];
    var imgs = [];
    var state = []; // 0 nothing, 1 thumbnail, 2 full picture
    for (var i = 0; i < N; i++) {
      var leaf = el('div', 'pr-leaf');
      var img = el('img', 'pr-leaf-img');
      img.alt = (t.page || 'Page') + ' ' + pages[i].n;
      img.draggable = false;
      img.decoding = 'async';
      leaf.appendChild(img);
      leaves.push(leaf);
      imgs.push(img);
      state.push(0);
    }
    function loadAround(idx) {
      for (var k = idx - 8; k <= idx + 12; k++) {
        if (k < 0 || k >= N) continue;
        if (k >= idx - 2 && k <= idx + 5) {
          if (state[k] < 2) {
            imgs[k].src = pages[k].src;
            state[k] = 2;
          }
        } else if (state[k] < 1 && thumbs[pages[k].n]) {
          imgs[k].src = thumbs[pages[k].n];
          state[k] = 1;
        }
      }
    }

    function pageFromHash() {
      var m = /page=(\d+)/.exec(window.location.hash);
      return m ? Math.min(N, Math.max(1, parseInt(m[1], 10))) : 1;
    }

    var startIdx = pageFromHash() - 1;
    loadAround(startIdx);

    // Fallback without the page-flip library: the pages one under the other.
    if (!window.St || !window.St.PageFlip) {
      root.classList.add('pr-simple');
      slot.innerHTML = '';
      leaves.forEach(function (lf, k) {
        imgs[k].loading = 'lazy';
        imgs[k].src = pages[k].src;
        slot.appendChild(lf);
      });
      return {
        destroy: function () {
          slot.innerHTML = '';
        },
      };
    }

    // Size: as wide as possible, but never taller than the screen.
    var book = el('div', 'pr-book');
    leaves.forEach(function (lf) {
      book.appendChild(lf);
    });
    function availableHeight() {
      var full = document.fullscreenElement === root || document.webkitFullscreenElement === root;
      return Math.max(320, window.innerHeight - (full ? 96 : 150));
    }
    function fit() {
      var w = stage.clientWidth;
      var h = availableHeight();
      var max = w < LANDSCAPE_MIN ? w : Math.min(w, Math.floor(h * ratio * 2));
      if (max < LANDSCAPE_MIN && w >= LANDSCAPE_MIN) max = Math.min(w, Math.floor(h * ratio));
      book.style.maxWidth = max + 'px';
    }

    slot.innerHTML = '';
    slot.appendChild(book);
    fit();

    var flip = new window.St.PageFlip(book, {
      width: pages[0].w || 1244,
      height: pages[0].h || 1600,
      size: 'stretch',
      minWidth: LANDSCAPE_MIN / 2,
      maxWidth: 3000,
      minHeight: 200,
      maxHeight: 4000,
      showCover: true,
      usePortrait: true,
      autoSize: true,
      drawShadow: true,
      maxShadowOpacity: 0.45,
      flippingTime: 800,
      mobileScrollSupport: true,
      swipeDistance: 30,
      showPageCorners: true,
      startPage: startIdx,
    });

    var zoomed = false;
    var zoomView = null;

    function visible() {
      var idx = flip.getCurrentPageIndex();
      if (flip.getOrientation() === 'portrait' || idx === 0 || idx >= N - 1) return [idx];
      return [idx, idx + 1];
    }

    function onPage() {
      var v = visible();
      var first = v[0] + 1;
      var last = v[v.length - 1] + 1;
      loadAround(v[0]);
      counter.textContent =
        (t.page || 'Page') + ' ' + (v.length === 2 ? first + '–' + last : first) + ' ' + (t.of || 'of') + ' ' + N;
      prevBtn.disabled = first <= 1;
      nextBtn.disabled = last >= N;

      // Links to the text version of the articles on these pages.
      linksEl.innerHTML = '';
      var seen = {};
      (cfg.articles || []).forEach(function (a) {
        if (seen[a.url]) return;
        for (var k = first; k <= last; k++) {
          if (a.pages.indexOf(k) !== -1) {
            seen[a.url] = true;
            var link = el('a', 'pr-article-link');
            link.href = a.url;
            link.textContent = (t.readText || 'Read as text') + ': ' + a.headline;
            linksEl.appendChild(link);
            break;
          }
        }
      });

      if (window.history && window.history.replaceState && root.hasAttribute('data-hash')) {
        var url = window.location.pathname + window.location.search + (first > 1 ? '#page=' + first : '');
        window.history.replaceState(window.history.state, '', url);
      }
      if (zoomed) renderZoom();
    }

    var userTurned = false;
    function turned() {
      if (userTurned) return;
      userTurned = true;
      if (hint) hint.classList.add('pr-hint-done');
      try {
        localStorage.setItem('prHintSeen', '1');
      } catch (e) {
        /* private mode */
      }
    }
    if (hint) {
      hint.textContent = touch ? t.hintTouch || '' : t.hintMouse || '';
      var seenHint = false;
      try {
        seenHint = localStorage.getItem('prHintSeen') === '1';
      } catch (e) {
        /* private mode */
      }
      if (seenHint) hint.classList.add('pr-hint-done');
    }

    // Cover (and a last page on its own) centred, like a closed magazine; back to the middle while turning.
    function centre(turning) {
      var shift = 0;
      if (!turning && flip.getOrientation() === 'landscape') {
        var idx = flip.getCurrentPageIndex();
        if (idx === 0) shift = -25;
        else if (idx === N - 1 && N % 2 === 0) shift = 25;
      }
      book.style.transform = shift ? 'translateX(' + shift + '%)' : '';
    }

    flip.on('flip', function () {
      onPage();
      centre(false);
      turned();
    });
    flip.on('changeState', function (e) {
      if (e.data === 'user_fold' || e.data === 'flipping') centre(true);
      else if (e.data === 'read') centre(false);
    });
    flip.on('changeOrientation', function () {
      onPage();
      centre(false);
    });
    flip.on('init', function () {
      fit();
      flip.update();
      onPage();
      centre(false);
    });
    flip.loadFromHTML(leaves);
    // The library sets its own size limits when it builds the book: put ours back.
    fit();
    flip.update();

    function next() {
      if (zoomed) flip.turnToNextPage();
      else flip.flipNext();
    }
    function prev() {
      if (zoomed) flip.turnToPrevPage();
      else flip.flipPrev();
    }
    on(prevBtn, 'click', prev);
    on(nextBtn, 'click', next);

    on(document, 'keydown', function (e) {
      var tag = (e.target && e.target.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
      var rect = root.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) return;
      if (e.key === 'ArrowRight') {
        next();
        e.preventDefault();
      } else if (e.key === 'ArrowLeft') {
        prev();
        e.preventDefault();
      } else if (e.key === 'Escape') {
        if (!grid.hidden) toggleGrid(false);
        else if (zoomed) setZoom(false);
      }
    });

    function onResize() {
      fit();
      flip.update();
      if (zoomed) renderZoom();
    }
    on(window, 'resize', onResize);
    on(document, 'fullscreenchange', onResize);
    on(document, 'webkitfullscreenchange', onResize);

    on(window, 'hashchange', function () {
      var n = pageFromHash();
      var v = visible();
      if (n - 1 < v[0] || n - 1 > v[v.length - 1]) {
        loadAround(n - 1);
        flip.turnToPage(n - 1);
      }
    });

    // All pages as a grid of thumbnails.
    function toggleGrid(open) {
      if (open && !grid.children.length) {
        pages.forEach(function (p, k) {
          var b = el('button', 'pr-thumb');
          b.type = 'button';
          var im = el('img');
          im.loading = 'lazy';
          im.src = thumbs[p.n] || p.src;
          im.alt = (t.page || 'Page') + ' ' + p.n;
          var label = el('span');
          label.textContent = p.n;
          b.appendChild(im);
          b.appendChild(label);
          b.addEventListener('click', function () {
            loadAround(k);
            flip.turnToPage(k);
            toggleGrid(false);
            stage.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          });
          grid.appendChild(b);
        });
      }
      grid.hidden = !open;
      gridBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    on(gridBtn, 'click', function () {
      toggleGrid(grid.hidden);
    });

    // Zoom: the open pages at twice the size, drag (or scroll) to move around.
    function renderZoom() {
      if (!zoomView) {
        zoomView = el('div', 'pr-zoomview');
        stage.appendChild(zoomView);
        var drag = null;
        zoomView.addEventListener('pointerdown', function (e) {
          if (e.pointerType === 'touch') return;
          drag = { x: e.clientX, y: e.clientY, left: zoomView.scrollLeft, top: zoomView.scrollTop };
          zoomView.classList.add('pr-dragging');
          e.preventDefault();
        });
        on(window, 'pointermove', function (e) {
          if (!drag) return;
          zoomView.scrollLeft = drag.left - (e.clientX - drag.x);
          zoomView.scrollTop = drag.top - (e.clientY - drag.y);
        });
        on(window, 'pointerup', function () {
          drag = null;
          if (zoomView) zoomView.classList.remove('pr-dragging');
        });
      }
      var pw = Math.round(flip.getBoundsRect().pageWidth * 2);
      var inner = el('div', 'pr-zoom-inner');
      visible().forEach(function (k) {
        var im = el('img');
        im.src = pages[k].src;
        im.alt = (t.page || 'Page') + ' ' + pages[k].n;
        im.draggable = false;
        im.style.width = pw + 'px';
        inner.appendChild(im);
      });
      zoomView.innerHTML = '';
      zoomView.appendChild(inner);
      zoomView.scrollLeft = (inner.scrollWidth - zoomView.clientWidth) / 2;
    }
    function setZoom(onOff) {
      zoomed = onOff;
      root.classList.toggle('pr-zoomed', onOff);
      zoomBtn.setAttribute('aria-pressed', onOff ? 'true' : 'false');
      if (onOff) renderZoom();
      else if (zoomView) {
        zoomView.remove();
        zoomView = null;
      }
    }
    on(zoomBtn, 'click', function () {
      setZoom(!zoomed);
    });

    // Full screen.
    var canFull = root.requestFullscreen || root.webkitRequestFullscreen;
    fullBtn.hidden = !canFull;
    on(fullBtn, 'click', function () {
      var active = document.fullscreenElement || document.webkitFullscreenElement;
      if (active) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
    });

    return {
      destroy: function () {
        cleanups.forEach(function (fn) {
          fn();
        });
        if (zoomed) setZoom(false);
        grid.innerHTML = '';
        grid.hidden = true;
        try {
          flip.destroy();
        } catch (e) {
          /* already gone */
        }
        slot.innerHTML = '';
      },
    };
  }

  /* ---------------------------------------------------------------------- */
  /* Magazine: latest issue open, the other issues below; a click swaps them  */

  function initMagazine(mag) {
    var readerEl = mag.querySelector('.polo-reader');
    if (!readerEl) return;
    var reader = createReader(readerEl);
    var rest = mag.getAttribute('data-rest');
    var titleEl = mag.querySelector('.pr-featured-title');
    var contentsEl = mag.querySelector('.pr-featured-contents');
    var more = mag.querySelector('.pr-more');
    var loading = false;

    function setCurrent(slug) {
      mag.setAttribute('data-current', slug);
      var shown = 0;
      mag.querySelectorAll('.pr-more [data-slug]').forEach(function (li) {
        var isCurrent = li.getAttribute('data-slug') === slug;
        li.hidden = isCurrent;
        if (!isCurrent) shown++;
      });
      if (more) more.hidden = shown === 0;
    }

    function open(slug, push) {
      if (loading || slug === mag.getAttribute('data-current')) return Promise.resolve();
      loading = true;
      mag.classList.add('pr-loading');
      return fetch(rest + encodeURIComponent(slug), { headers: { Accept: 'application/json' } })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (data) {
          if (reader) reader.destroy();
          readerEl.setAttribute('data-config', JSON.stringify(data.config));
          if (titleEl) titleEl.textContent = data.heading;
          if (contentsEl) contentsEl.innerHTML = data.contents_html || '';
          setCurrent(slug);
          if (push && window.history && window.history.pushState) {
            var u = new URL(window.location.href);
            u.searchParams.set('issue', slug);
            u.hash = '';
            window.history.pushState({ poloIssue: slug }, '', u.toString());
          }
          reader = createReader(readerEl);
          mag.scrollIntoView({ behavior: 'smooth', block: 'start' });
        })
        .finally(function () {
          loading = false;
          mag.classList.remove('pr-loading');
        });
    }

    mag.querySelectorAll('.pr-more [data-slug] a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (!rest || e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
        e.preventDefault();
        var href = a.href;
        open(a.closest('[data-slug]').getAttribute('data-slug'), true).catch(function () {
          window.location.href = href;
        });
      });
    });

    window.addEventListener('popstate', function () {
      var slug = new URL(window.location.href).searchParams.get('issue') || mag.getAttribute('data-default');
      if (slug) open(slug, false).catch(function () {});
    });
  }

  /* ---------------------------------------------------------------------- */
  /* Article text size                                                       */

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
    document.querySelectorAll('.pr-magazine').forEach(initMagazine);
    document.querySelectorAll('.polo-reader').forEach(function (r) {
      if (!r.closest('.pr-magazine')) createReader(r);
    });
    initTextSize();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
