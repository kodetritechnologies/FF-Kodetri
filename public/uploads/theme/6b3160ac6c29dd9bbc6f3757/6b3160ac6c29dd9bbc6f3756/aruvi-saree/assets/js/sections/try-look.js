/**
 * ARUVI — Section 4: Try the Look (Pseudocode 10, 11)
 * 8-woman curved line-up with pre-softened depth copies, 6 clean cutout pieces,
 * and smooth centered anchor zoom without clipping head or overlapping headings.
 */
(function (global) {
  'use strict';

  function init() {
    const section = document.getElementById('try-the-look');
    const stageEl = document.getElementById('look-stage');
    const zoomFrame = document.getElementById('look-zoom-frame');
    const piecesGrid = document.getElementById('look-pieces-grid');
    const lookNameEl = document.getElementById('look-current-name');
    const lookIndexEl = document.getElementById('look-current-index');
    const prevBtn = document.getElementById('look-prev-btn');
    const nextBtn = document.getElementById('look-next-btn');
    const bundleNowEl = document.getElementById('look-bundle-now');
    const bundleWasEl = document.getElementById('look-bundle-was');
    const addBundleBtn = document.getElementById('look-add-bundle');
    const wishBundleBtn = document.getElementById('look-wish-bundle');
    const lookHead = document.getElementById('look-head');
    const mobileActiveName = document.getElementById('look-mobile-active-name');
    const mobileActivePrice = document.getElementById('look-mobile-active-price');
    const mobileActiveAdd = document.getElementById('look-mobile-active-add');
    if (!section || !zoomFrame || !piecesGrid) return;

    const looks = global.ARUVI_DATA.looks;
    if (!looks || !looks.length) return;
    let targetIdx = 0;
    let turnPos = 0;
    let focusedPiece = null;
    let selectedMobilePieceIdx = 0;
    let unfocusTimer = null;

    zoomFrame.innerHTML = looks
      .map(
        (lk, i) => `
      <div class="look-model-slot" data-look-idx="${i}">
        <img class="img-sharp" src="${lk.modelImg}" alt="${lk.name}">
        <img class="img-soft" src="${lk.softImg}" alt="" aria-hidden="true">
      </div>`
      )
      .join('');

    const slots = Array.from(zoomFrame.querySelectorAll('.look-model-slot')).map((el) => ({
      el: el,
      sharp: el.querySelector('.img-sharp'),
      soft: el.querySelector('.img-soft')
    }));

    function signedCircDist(i, center) {
      let d = (i - center) % looks.length;
      if (d > looks.length / 2) d -= looks.length;
      if (d < -looks.length / 2) d += looks.length;
      return d;
    }

    function sampleLineupCurve(dist) {
      const a = Math.abs(dist);
      const sign = dist < 0 ? -1 : 1;
      const xPct = sign * (a <= 1 ? a * 22 : a <= 2 ? 22 + (a - 1) * 16 : 38 + (a - 2) * 11);
      const scale = a <= 1 ? 1 - a * 0.22 : a <= 2 ? 0.78 - (a - 1) * 0.16 : Math.max(0.32, 0.62 - (a - 2) * 0.14);
      const yPct = -Math.min(18, a * 4.2);
      const blurMix = a < 0.25 ? 0 : Math.min(1, (a - 0.25) / 1.45);
      const opacity = a > 3.2 ? Math.max(0, 1 - (a - 3.2) * 1.1) : Math.max(0.28, 1 - a * 0.22);
      return { xPct, scale, yPct, blurMix, opacity };
    }

    function renderPiecesForLook(idx) {
      const lk = looks[idx];
      lookNameEl.textContent = lk.name;
      lookIndexEl.textContent = `${idx + 1} of ${looks.length}`;

      const rawTotal = lk.pieces.reduce((s, p) => s + p.price, 0);
      const discounted = Math.round(rawTotal * 0.9);
      bundleNowEl.textContent = global.ARUVIStore.formatINR(discounted);
      bundleWasEl.textContent = global.ARUVIStore.formatINR(rawTotal);

      wishBundleBtn.dataset.wishId = lk.id;
      const wished = global.ARUVIStore.isWishlisted(lk.id);
      wishBundleBtn.classList.toggle('is-wishlisted', wished);
      wishBundleBtn.textContent = wished ? '♥' : '♡';

      piecesGrid.innerHTML = lk.pieces
        .map(
          (p, pi) => `
        <div class="look-piece-item" data-slot="${p.slot}" data-piece-idx="${pi}" tabindex="0">
          <div class="look-piece-thumb">
            <img src="${p.img}" alt="${p.name}" style="filter:${p.filter || 'none'}">
          </div>
          <div class="look-piece-meta">
            <div>
              <div class="look-piece-title">${p.name}</div>
              <div class="look-piece-price">${global.ARUVIStore.formatINR(p.price)}</div>
            </div>
            <button class="btn-circle plus-mini" data-add-piece="${pi}" aria-label="Add ${p.name} to bag">+</button>
          </div>
        </div>`
        )
        .join('');

      selectedMobilePieceIdx = 0;
      syncMobileActiveBar(0);
    }

    function syncMobileActiveBar(pi) {
      const lk = looks[targetIdx];
      const p = lk && lk.pieces[pi];
      if (!p || !mobileActiveName) return;
      selectedMobilePieceIdx = pi;
      mobileActiveName.textContent = p.name;
      mobileActivePrice.textContent = global.ARUVIStore.formatINR(p.price);
    }

    // Calibrated framing per slot so head/face/jewelry stay cleanly visible without overlap
    const SLOT_CAMERA = {
      earrings: { zoom: 1.72, tx: 1.5, ty: 22.0 },
      choker: { zoom: 1.76, tx: 1.5, ty: 19.0 },
      blouse: { zoom: 1.62, tx: 1.5, ty: 11.0 },
      bangles: { zoom: 1.68, tx: -1.5, ty: 4.0 },
      belt: { zoom: 1.68, tx: 1.5, ty: 1.0 },
      saree: { zoom: 1.42, tx: 1.0, ty: -8.0 }
    };

    function setFocusPiece(pieceIdx) {
      clearTimeout(unfocusTimer);
      if (pieceIdx === null) {
        unfocusTimer = setTimeout(() => {
          focusedPiece = null;
          piecesGrid.classList.remove('is-focusing');
          piecesGrid.querySelectorAll('.look-piece-item').forEach((el) => el.classList.remove('is-focused'));
          zoomFrame.style.transform = 'translate3d(0,0,0) scale(1)';
          if (lookHead) {
            lookHead.style.opacity = '1';
            lookHead.style.pointerEvents = 'auto';
          }
        }, 120);
        return;
      }

      const lk = looks[targetIdx];
      const p = lk.pieces[pieceIdx];
      if (!p) return;
      focusedPiece = p;
      piecesGrid.classList.add('is-focusing');
      piecesGrid.querySelectorAll('.look-piece-item').forEach((el, i) => {
        el.classList.toggle('is-focused', i === pieceIdx);
      });

      const cam = SLOT_CAMERA[p.slot] || { zoom: 1.6, tx: 0, ty: 10 };
      zoomFrame.style.transform = `scale(${cam.zoom}) translate3d(${cam.tx}%, ${cam.ty}%, 0)`;
      if (lookHead) {
        lookHead.style.opacity = '0.08';
        lookHead.style.pointerEvents = 'none';
      }
    }

    function goToLook(next) {
      targetIdx = ((next % looks.length) + looks.length) % looks.length;
      setFocusPiece(null);
      renderPiecesForLook(targetIdx);
    }

    prevBtn.addEventListener('click', () => goToLook(targetIdx - 1));
    nextBtn.addEventListener('click', () => goToLook(targetIdx + 1));

    slots.forEach((s, i) => {
      s.el.addEventListener('click', () => {
        if (i !== targetIdx) goToLook(i);
      });
    });

    piecesGrid.addEventListener(
      'pointerenter',
      (e) => {
        const card = e.target.closest('.look-piece-item');
        if (card) setFocusPiece(Number(card.dataset.pieceIdx));
      },
      true
    );

    piecesGrid.addEventListener('pointerleave', (e) => {
      if (!e.relatedTarget || !piecesGrid.contains(e.relatedTarget)) {
        setFocusPiece(null);
      }
    });

    piecesGrid.addEventListener('click', (e) => {
      const add = e.target.closest('[data-add-piece]');
      if (add) {
        e.stopPropagation();
        const pi = Number(add.dataset.addPiece);
        const p = looks[targetIdx].pieces[pi];
        global.ARUVIStore.addToBag({ id: p.id, name: p.name, price: p.price, meta: looks[targetIdx].name, img: p.img }, add);
        return;
      }
      const card = e.target.closest('.look-piece-item');
      if (card) {
        const pi = Number(card.dataset.pieceIdx);
        syncMobileActiveBar(pi);
        if (focusedPiece && looks[targetIdx].pieces[pi].id === focusedPiece.id) {
          setFocusPiece(null);
        } else {
          setFocusPiece(pi);
        }
      }
    });

    if (mobileActiveAdd) {
      mobileActiveAdd.addEventListener('click', () => {
        const lk = looks[targetIdx];
        const p = lk.pieces[selectedMobilePieceIdx];
        if (p) global.ARUVIStore.addToBag({ id: p.id, name: p.name, price: p.price, meta: lk.name, img: p.img }, mobileActiveAdd);
      });
    }

    addBundleBtn.addEventListener('click', () => {
      const lk = looks[targetIdx];
      global.ARUVIStore.addBundleToBag(lk.id + '-full', lk.name + ' (Full Look)', lk.pieces, 0.1, addBundleBtn);
    });

    wishBundleBtn.addEventListener('click', () => {
      const lk = looks[targetIdx];
      const price = Math.round(lk.pieces.reduce((s, p) => s + p.price, 0) * 0.9);
      global.ARUVIStore.toggleWishlist({ id: lk.id, name: lk.name, price: price, meta: 'Full 6-piece look', img: lk.modelImg });
    });

    let swipeX = 0;
    stageEl.addEventListener('pointerdown', (e) => {
      swipeX = e.clientX;
    });
    stageEl.addEventListener('pointerup', (e) => {
      if (!swipeX) return;
      const dx = e.clientX - swipeX;
      swipeX = 0;
      if (Math.abs(dx) > 42) {
        goToLook(targetIdx + (dx < 0 ? 1 : -1));
      }
    });

    function layoutSlots() {
      const focusActive = focusedPiece !== null;
      const isPhone = global.innerWidth < 768;
      slots.forEach((s, i) => {
        const dist = signedCircDist(i, turnPos);
        const absD = Math.abs(dist);
        const c = sampleLineupCurve(dist);
        const xSpread = isPhone ? c.xPct * 1.15 : c.xPct;
        const extraPush = focusActive && absD > 0.35 ? (dist < 0 ? -24 : 24) : 0;
        const alpha = focusActive && absD > 0.35 ? 0.04 : c.opacity;

        s.el.style.zIndex = String(Math.round(20 - absD * 3));
        s.el.style.opacity = String(alpha.toFixed(3));
        s.el.style.transform = `translate3d(calc(-50% + ${(xSpread + extraPush).toFixed(2)}vw), ${c.yPct.toFixed(2)}%, 0) scale(${c.scale.toFixed(3)})`;
        s.soft.style.opacity = String(c.blurMix.toFixed(3));
        s.sharp.style.opacity = String((1 - c.blurMix * 0.65).toFixed(3));
      });
    }

    renderPiecesForLook(0);
    layoutSlots();

    global.ARUVIStage.register('try-the-look', section, {
      init: layoutSlots,
      resize: layoutSlots,
      render: (frame) => {
        let diff = signedCircDist(targetIdx, turnPos);
        turnPos = (turnPos + diff * Math.min(1, frame.dt * 7.5) + looks.length) % looks.length;
        layoutSlots();
      }
    });
  }

  global.ARUVITryLook = { init: init };
})(window);
