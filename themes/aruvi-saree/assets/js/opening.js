/**
 * ARUVI — Opening Stitched Logo & Falling Kanjivaram Silk Curtain (Pseudocode 5, 6)
 */
(function (global) {
  'use strict';

  function init(onReadyToReveal) {
    const overlay = document.getElementById('opening-overlay');
    if (!overlay) {
      if (typeof onReadyToReveal === 'function') onReadyToReveal();
      return;
    }
    const stitchPath = document.getElementById('crest-stitch-path');
    const fillShape = document.getElementById('crest-fill-shape');
    const letters = Array.from(document.querySelectorAll('.opening-letter'));
    const estdRow = document.getElementById('opening-estd-row');
    const reels = Array.from(document.querySelectorAll('.year-reel-col'));
    const seal = document.getElementById('lotus-seal');
    const crestBox = document.getElementById('opening-crest-box');
    const silkWrap = document.getElementById('opening-silk-wrap');
    const silkCanvas = document.getElementById('opening-silk-canvas');
    const stageEl = document.getElementById('opening-stage');
    const skipBtn = document.getElementById('opening-skip');

    let finished = false;
    let silkEngine = null;
    let silkRaf = null;

    function finishImmediately() {
      if (finished) return;
      finished = true;
      if (silkRaf) cancelAnimationFrame(silkRaf);
      overlay.classList.add('is-done');
      if (skipBtn) skipBtn.style.display = 'none';
      if (typeof onReadyToReveal === 'function') onReadyToReveal();
    }

    if (global.getComputedStyle(overlay).display === 'none' || !document.getElementById('hero')) {
      finishImmediately();
      return;
    }

    if (global.ARUVIStage.reducedMotion) {
      if (fillShape) fillShape.classList.add('is-open');
      letters.forEach((l) => l.classList.add('is-in'));
      if (estdRow) estdRow.classList.add('is-in');
      if (seal) seal.classList.add('is-stamped');
      setTimeout(finishImmediately, 650);
      return;
    }

    if (skipBtn) {
      skipBtn.addEventListener('click', finishImmediately);
    }

    // Prepare falling red Kanjivaram silk curtain with ARUVI woven in border
    const brandNode = document.querySelector('[data-edit="brand_name"], [data-brand-name]');
    const brandWord = (brandNode && brandNode.textContent.trim()) || global.ARUVI_DATA.brand.name;
    try {
      silkEngine = global.ARUVISilk.createSilkCanvas(silkCanvas, {
        silkImg: global.ARUVIAssetUrl ? global.ARUVIAssetUrl('assets/silks/silk-crimson.webp') : 'assets/silks/silk-crimson.webp',
        warp: '#be1428',
        weft: '#5b0712',
        border: '#2d040a',
        zari: '#ecc260',
        wovenWord: brandWord
      });
      silkEngine.resize(Math.min(global.devicePixelRatio || 1, 1.5));
    } catch (e) {
      silkEngine = null;
    }

    // Animate stitched cartouche outline
    if (stitchPath) {
      const len = stitchPath.getTotalLength();
      stitchPath.style.strokeDasharray = `${len}`;
      stitchPath.style.strokeDashoffset = `${len}`;
      stitchPath.getBoundingClientRect();
      stitchPath.style.transition = 'stroke-dashoffset 1.05s cubic-bezier(0.22, 1, 0.36, 1)';
      requestAnimationFrame(() => {
        stitchPath.style.strokeDashoffset = '0';
      });
    }

    // Snap cloth open & throw letters in
    setTimeout(() => {
      if (finished) return;
      if (fillShape) fillShape.classList.add('is-open');
      letters.forEach((l, i) => {
        setTimeout(() => l.classList.add('is-in'), i * 75);
      });
    }, 880);

    // ESTD rises & 1952 odometer rolls up
    setTimeout(() => {
      if (finished) return;
      if (estdRow) estdRow.classList.add('is-in');
      reels.forEach((col, i) => {
        const digit = Number(col.dataset.target || 0);
        setTimeout(() => {
          col.style.transform = `translateY(-${digit * 22}px)`;
        }, i * 80);
      });
    }, 1250);

    // Lotus seal stamps & gives the logo a tiny knock
    setTimeout(() => {
      if (finished) return;
      if (seal) seal.classList.add('is-stamped');
      if (crestBox) {
        crestBox.classList.add('knock');
        setTimeout(() => crestBox.classList.remove('knock'), 180);
      }
    }, 1780);

    // Drop the crimson silk curtain behind the logo while hero initializes behind it
    setTimeout(() => {
      if (finished) return;
      overlay.classList.add('is-silk');
      if (typeof onReadyToReveal === 'function') onReadyToReveal();
      const startTs = performance.now();
      let phase = 'drop';

      function stepSilk(now) {
        if (finished) return;
        const elapsed = (now - startTs) * 0.001;
        if (silkEngine) {
          silkEngine.render({ time: now * 0.001, progress: 0, pointer: { localX: 0.5, localY: 0.5, active: false } });
        }

        if (phase === 'drop') {
          const p = Math.min(1, elapsed / 0.85);
          const ease = 1 - Math.pow(1 - p, 3);
          silkWrap.style.transform = `translateY(${-102 + ease * 102}%)`;
          if (p >= 1) {
            phase = 'fly';
            // Fly crest up toward navbar logo position
            const navLogo = document.getElementById('nav-brand-crest');
            if (navLogo && stageEl) {
              const nr = navLogo.getBoundingClientRect();
              const sr = crestBox.getBoundingClientRect();
              const dx = (nr.left + nr.width / 2) - (sr.left + sr.width / 2);
              const dy = (nr.top + nr.height / 2) - (sr.top + sr.height / 2);
              const sc = Math.max(0.24, nr.width / Math.max(1, sr.width));
              stageEl.style.transition = 'transform 0.72s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.45s ease 0.3s';
              stageEl.style.transform = `translate(${dx}px, ${dy}px) scale(${sc})`;
              stageEl.style.opacity = '0';
            }
          }
        } else if (phase === 'fly' && elapsed > 1.35) {
          phase = 'fallaway';
          overlay.classList.add('is-dropping');
          silkWrap.style.transition = 'transform 0.85s cubic-bezier(0.55, 0, 0.75, 0.4)';
          silkWrap.style.transform = 'translateY(112%)';
          setTimeout(finishImmediately, 860);
          return;
        }
        silkRaf = requestAnimationFrame(stepSilk);
      }
      silkRaf = requestAnimationFrame(stepSilk);
    }, 2250);
  }

  global.ARUVIOpening = { init: init };
})(window);
