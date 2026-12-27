/**
 * ARUVI — Floating Pill Menu (Pseudocode 7)
 * Tracks active section via viewport midpoint, slides gold pill on scroll & hover,
 * draws thin gold perimeter scroll thread, hides on scroll down and returns on up.
 */
(function (global) {
  'use strict';

  function init() {
    const wrap = document.getElementById('floating-nav-wrap');
    const bar = document.getElementById('floating-nav');
    const track = document.getElementById('nav-links-track');
    const goldPill = document.getElementById('nav-gold-pill');
    const progressPath = document.getElementById('nav-progress-path');
    const mobileToggle = document.getElementById('nav-mobile-toggle');
    const mobileSheet = document.getElementById('mobile-menu-sheet');
    if (!wrap || !bar || !track) return;

    const resolveTarget =
      global.ARUVIResolveHashTarget ||
      function (href) {
        const idx = (href || '').indexOf('#');
        const id = idx === -1 ? '' : href.slice(idx + 1);
        return id ? document.getElementById(id) : null;
      };

    const links = Array.from(track.querySelectorAll('.nav-link'));
    const sections = links.map((link) => {
      const href = link.getAttribute('href') || '';
      const hashIdx = href.indexOf('#');
      const id = hashIdx === -1 ? '' : href.slice(hashIdx + 1);
      return {
        id: id,
        el: id ? document.getElementById(id) : null,
        link: link
      };
    });

    let activeIdx = 0;
    let hoverIdx = -1;
    let lastScrollY = global.scrollY || 0;
    let pathLength = 0;

    function setupProgressRing() {
      const w = bar.offsetWidth;
      const h = bar.offsetHeight;
      const r = h / 2;
      const svg = document.getElementById('nav-progress-svg');
      if (!svg || !progressPath || w < 10) return;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const d = `M ${r},1 L ${w - r},1 A ${r - 1},${r - 1} 0 0 1 ${w - r},${h - 1} L ${r},${h - 1} A ${r - 1},${r - 1} 0 0 1 ${r},1 Z`;
      progressPath.setAttribute('d', d);
      pathLength = progressPath.getTotalLength();
      progressPath.style.strokeDasharray = `${pathLength}`;
      updateScrollProgress();
    }

    function updateScrollProgress() {
      if (!pathLength) return;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - global.innerHeight);
      const frac = Math.min(1, Math.max(0, (global.scrollY || 0) / maxScroll));
      progressPath.style.strokeDashoffset = `${pathLength * (1 - frac)}`;
    }

    function moveGoldPill(idx) {
      const target = links[idx];
      if (!target || !goldPill) return;
      const tr = track.getBoundingClientRect();
      const lr = target.getBoundingClientRect();
      goldPill.style.width = lr.width + 'px';
      goldPill.style.transform = `translateX(${lr.left - tr.left}px)`;
      links.forEach((l, i) => {
        l.classList.toggle('is-active', i === activeIdx);
        l.classList.toggle('is-hovered', i === idx);
      });
    }

    function bindSmoothScroll(anchor) {
      anchor.addEventListener('click', (e) => {
        const href = anchor.getAttribute('href');
        const targetEl = resolveTarget(href);
        if (targetEl) {
          e.preventDefault();
          targetEl.scrollIntoView({ behavior: global.ARUVIStage.reducedMotion ? 'auto' : 'smooth' });
        }
      });
    }

    links.forEach((link, idx) => {
      link.addEventListener('pointerenter', () => {
        hoverIdx = idx;
        moveGoldPill(idx);
      });
      bindSmoothScroll(link);
    });

    const brandCrest = document.getElementById('nav-brand-crest');
    if (brandCrest) bindSmoothScroll(brandCrest);

    track.addEventListener('pointerleave', () => {
      hoverIdx = -1;
      moveGoldPill(activeIdx);
    });

    function onScroll() {
      const y = global.scrollY || 0;
      const delta = y - lastScrollY;
      lastScrollY = y;

      if (y < 90) {
        wrap.classList.remove('is-hidden');
      } else if (delta > 9) {
        wrap.classList.add('is-hidden');
      } else if (delta < -7) {
        wrap.classList.remove('is-hidden');
      }

      // Active section at midpoint of viewport (Pseudocode 7)
      const mid = global.innerHeight * 0.45;
      let best = activeIdx;
      for (let i = 0; i < sections.length; i++) {
        const el = sections[i].el;
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.top <= mid && r.bottom >= mid) {
          best = i;
          break;
        }
      }
      if (best !== activeIdx) {
        activeIdx = best;
        if (hoverIdx === -1) moveGoldPill(activeIdx);
      }
      updateScrollProgress();
    }

    // Mobile hamburger drawer
    if (mobileToggle && mobileSheet) {
      mobileToggle.addEventListener('click', () => {
        const open = !mobileSheet.classList.contains('is-open');
        mobileSheet.classList.toggle('is-open', open);
        mobileToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      mobileSheet.querySelectorAll('a, button[data-close-mobile]').forEach((el) => {
        if (el.tagName === 'A') bindSmoothScroll(el);
        el.addEventListener('click', () => {
          mobileSheet.classList.remove('is-open');
          mobileToggle.setAttribute('aria-expanded', 'false');
        });
      });
    }

    global.addEventListener('scroll', onScroll, { passive: true });
    global.addEventListener('resize', () => {
      setupProgressRing();
      moveGoldPill(hoverIdx !== -1 ? hoverIdx : activeIdx);
    });

    setTimeout(() => {
      setupProgressRing();
      moveGoldPill(0);
    }, 60);
  }

  global.ARUVINav = { init: init };
})(window);
