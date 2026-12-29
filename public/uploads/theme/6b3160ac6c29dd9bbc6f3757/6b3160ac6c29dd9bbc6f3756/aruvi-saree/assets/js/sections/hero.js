/**
 * ARUVI — Section 2: Hero Hanging Silk (Pseudocode 4, 8)
 * 8 silks, stitched gold headline bending with folds, single-fold transition
 * across both cloth and model portrait, swipe/arrows/swatches + auto-tour.
 */
(function (global) {
  'use strict';

  function init() {
    const section = document.getElementById('hero');
    const canvas = document.getElementById('hero-canvas');
    const modelOld = document.getElementById('hero-model-old');
    const modelNew = document.getElementById('hero-model-new');
    const foldShadow = document.getElementById('hero-fold-shadow');
    const swatchesEl = document.getElementById('hero-swatches');
    const titleEl = document.getElementById('hero-silk-title');
    const subEl = document.getElementById('hero-silk-subtitle');
    const priceEl = document.getElementById('hero-silk-price');
    const addBtn = document.getElementById('hero-add-btn');
    const wishBtn = document.getElementById('hero-wish-btn');
    const prevBtn = document.getElementById('hero-prev-btn');
    const nextBtn = document.getElementById('hero-next-btn');
    if (!section || !canvas) return;

    const silks = global.ARUVI_DATA.silks;
    if (!silks || !silks.length) return;
    let currentIdx = 0;
    let nextIdx = 0;
    let wipeActive = false;
    let wipeProgress = 0;
    let wipeTarget = 0;
    let wipeDir = 1; // 1: new silk enters from left edge (0->1), -1: from right edge (1->0)
    let userTouched = false;
    let tourTimer = null;

    const engine = global.ARUVISilk.createSilkCanvas(canvas, {
      mode: 'hero',
      silkImg: silks[0].silkImg,
      warp: silks[0].warp,
      weft: silks[0].weft,
      border: silks[0].border,
      zari: silks[0].zari
    });

    // Populate 8 swatch thumbnails
    swatchesEl.innerHTML = silks
      .map(
        (s, i) => `
      <button class="hero-swatch ${i === 0 ? 'is-active' : ''}"
              data-silk-idx="${i}"
              style="background:${s.swatchBg}"
              aria-label="${s.name}"
              title="${s.name}"></button>`
      )
      .join('');

    const swatchBtns = Array.from(swatchesEl.querySelectorAll('.hero-swatch'));
    if (modelOld) modelOld.src = silks[0].modelImg;
    if (modelNew) modelNew.src = silks[0].modelImg;

    function syncMeta(idx) {
      const s = silks[idx];
      titleEl.textContent = s.name;
      subEl.textContent = s.subtitle;
      priceEl.textContent = global.ARUVIStore.formatINR(s.price);
      wishBtn.dataset.wishId = s.id;
      const wished = global.ARUVIStore.isWishlisted(s.id);
      wishBtn.classList.toggle('is-wishlisted', wished);
      wishBtn.textContent = wished ? '♥' : '♡';
      swatchBtns.forEach((b, i) => b.classList.toggle('is-active', i === idx));
    }

    syncMeta(0);

    function startTransition(targetIdx, dirOverride) {
      if (targetIdx === currentIdx && !wipeActive) return;
      nextIdx = ((targetIdx % silks.length) + silks.length) % silks.length;
      const oldS = silks[currentIdx];
      const newS = silks[nextIdx];
      wipeDir = dirOverride || (nextIdx > currentIdx ? 1 : -1);

      engine.setSilkA(oldS);
      engine.setSilkB(newS);
      modelOld.src = oldS.modelImg;
      modelNew.src = newS.modelImg;

      if (global.ARUVIStage.reducedMotion) {
        finishTransition(true);
        return;
      }

      wipeActive = true;
      wipeProgress = wipeDir > 0 ? 0.01 : 0.99;
      wipeTarget = wipeDir > 0 ? 1.0 : 0.0;
      engine.state.wipeDir = wipeDir;
      syncMeta(nextIdx);
    }

    function finishTransition(accepted) {
      if (accepted) {
        currentIdx = nextIdx;
        const s = silks[currentIdx];
        engine.setSilkA(s);
        modelOld.src = s.modelImg;
      }
      engine.state.wipe = -1;
      wipeActive = false;
      modelOld.style.clipPath = 'none';
      modelNew.style.clipPath = 'inset(0 100% 0 0)';
      foldShadow.style.opacity = '0';
      syncMeta(currentIdx);
    }

    // Swatch & arrow clicks
    swatchesEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-silk-idx]');
      if (!btn) return;
      stopTour();
      startTransition(Number(btn.dataset.silkIdx));
    });

    prevBtn.addEventListener('click', () => {
      stopTour();
      startTransition(currentIdx - 1, -1);
    });
    nextBtn.addEventListener('click', () => {
      stopTour();
      startTransition(currentIdx + 1, 1);
    });

    addBtn.addEventListener('click', () => {
      const s = silks[currentIdx];
      global.ARUVIStore.addToBag(
        { id: s.id, name: s.name, price: s.price, meta: s.subtitle, img: s.modelImg },
        addBtn
      );
    });

    wishBtn.addEventListener('click', () => {
      const s = silks[currentIdx];
      global.ARUVIStore.toggleWishlist({ id: s.id, name: s.name, price: s.price, meta: s.subtitle, img: s.modelImg });
    });

    // Horizontal drag/swipe moves the fold directly (Pseudocode 8)
    let dragStartX = 0;
    let dragStartY = 0;
    let draggingFold = false;
    let dragIntentDecided = false;

    section.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a')) return;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      draggingFold = false;
      dragIntentDecided = false;
    });

    section.addEventListener('pointermove', (e) => {
      if (!dragStartX) return;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (!dragIntentDecided && Math.hypot(dx, dy) > 10) {
        dragIntentDecided = true;
        if (Math.abs(dx) > Math.abs(dy) * 1.15) {
          draggingFold = true;
          stopTour();
          wipeDir = dx > 0 ? 1 : -1;
          nextIdx = (currentIdx + (dx > 0 ? 1 : silks.length - 1)) % silks.length;
          engine.setSilkA(silks[currentIdx]);
          engine.setSilkB(silks[nextIdx]);
          modelOld.src = silks[currentIdx].modelImg;
          modelNew.src = silks[nextIdx].modelImg;
          engine.state.wipeDir = wipeDir;
          wipeActive = true;
        } else {
          dragStartX = 0; // vertical scroll intent
        }
      }
      if (draggingFold) {
        const w = Math.max(260, section.clientWidth);
        if (wipeDir > 0) {
          wipeProgress = Math.max(0.02, Math.min(0.98, dx / (w * 0.72)));
          wipeTarget = wipeProgress;
        } else {
          wipeProgress = Math.max(0.02, Math.min(0.98, 1 + dx / (w * 0.72)));
          wipeTarget = wipeProgress;
        }
      }
    });

    function releaseDrag() {
      if (draggingFold) {
        draggingFold = false;
        // Run to nearer end on release
        if (wipeDir > 0) {
          wipeTarget = wipeProgress > 0.3 ? 1.0 : 0.0;
        } else {
          wipeTarget = wipeProgress < 0.7 ? 0.0 : 1.0;
        }
      }
      dragStartX = 0;
    }

    section.addEventListener('pointerup', releaseDrag);
    section.addEventListener('pointercancel', releaseDrag);

    // Auto-demo showcase until first user interaction (Prompt 6)
    function stopTour() {
      userTouched = true;
      clearInterval(tourTimer);
    }

    function startAutoTour() {
      if (userTouched || global.ARUVIStage.reducedMotion) return;
      clearInterval(tourTimer);
      tourTimer = setInterval(() => {
        if (!userTouched && !document.hidden) {
          startTransition(currentIdx + 1, 1);
        }
      }, 4600);
    }

    syncMeta(0);
    modelOld.src = silks[0].modelImg;
    modelNew.src = silks[0].modelImg;
    modelNew.style.clipPath = 'inset(0 100% 0 0)';

    global.ARUVIStage.register(
      'hero',
      section,
      {
        init: (dpr) => {
          engine.resize(dpr);
        },
        resize: (dpr) => {
          engine.resize(dpr);
        },
        render: (frame) => {
          if (wipeActive) {
            if (!draggingFold) {
              wipeProgress += (wipeTarget - wipeProgress) * Math.min(1, frame.dt * 7.8);
            }
            engine.state.wipe = wipeProgress;
            const pct = (wipeProgress * 100).toFixed(2);
            if (wipeDir > 0) {
              modelNew.style.clipPath = `inset(0 ${(100 - wipeProgress * 100).toFixed(2)}% 0 0)`;
              modelOld.style.clipPath = `inset(0 0 0 ${pct}%)`;
            } else {
              modelNew.style.clipPath = `inset(0 0 0 ${pct}%)`;
              modelOld.style.clipPath = `inset(0 ${(100 - wipeProgress * 100).toFixed(2)}% 0 0)`;
            }
            foldShadow.style.left = pct + '%';
            foldShadow.style.opacity = String(Math.sin(wipeProgress * Math.PI) * 0.95);

            if (!draggingFold && Math.abs(wipeTarget - wipeProgress) < 0.012) {
              const accepted = (wipeDir > 0 && wipeTarget > 0.5) || (wipeDir < 0 && wipeTarget < 0.5);
              finishTransition(accepted);
            }
          }
          engine.render(frame);
        }
      },
      true
    );

    return { startAutoTour: startAutoTour };
  }

  global.ARUVIHero = { init: init };
})(window);
