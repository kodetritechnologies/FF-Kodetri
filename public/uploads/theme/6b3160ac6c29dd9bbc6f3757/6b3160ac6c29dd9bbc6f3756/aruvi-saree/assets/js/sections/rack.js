/**
 * ARUVI — Section 7: The Rack (Pseudocode 14)
 * 25 clothes on wooden hangers along a brass rail. Each piece hangs from a
 * short physics chain so brushing pushes & bends them cleanly, and tapping
 * takes a piece off the rail for front/back & size inspection.
 */
(function (global) {
  'use strict';

  function init() {
    const section = document.getElementById('the-rack');
    const canvas = document.getElementById('rack-canvas');
    const catsPill = document.getElementById('rack-cats-pill');
    const railLeftBtn = document.getElementById('rack-scroll-left');
    const railRightBtn = document.getElementById('rack-scroll-right');
    const overlay = document.getElementById('rack-inspect-overlay');
    const inspectCard = document.getElementById('rack-inspect-card');
    const inspectImg = document.getElementById('rack-inspect-img');
    const inspectType = document.getElementById('rack-inspect-type');
    const inspectTitle = document.getElementById('rack-inspect-title');
    const inspectPrice = document.getElementById('rack-inspect-price');
    const inspectSizes = document.getElementById('rack-inspect-sizes');
    const inspectAddBtn = document.getElementById('rack-inspect-add');
    const inspectWishBtn = document.getElementById('rack-inspect-wish');
    const inspectClose = document.getElementById('rack-inspect-close');
    const inspectPrev = document.getElementById('rack-inspect-prev');
    const inspectNext = document.getElementById('rack-inspect-next');
    const sideFrontBtn = document.getElementById('rack-side-front');
    const sideBackBtn = document.getElementById('rack-side-back');
    if (!section || !canvas) return;

    const ctx = canvas.getContext('2d');
    const allItems = global.ARUVI_DATA.rackItems;
    const categories = global.ARUVI_DATA.rackCategories;
    let activeCat = 'all';
    let currentItems = allItems.slice();
    let hangerState = [];
    let railOffset = 0;
    let targetRailOffset = 0;
    let selectedIdx = -1;
    let selectedSize = '';
    let isBackView = false;
    let width = 1280;
    let height = 560;
    let lastBrushX = -1;

    // Cache pre-rendered offscreen images per item (all unique natural-wood hanger PNGs!)
    const sourceImages = {};
    const tintedCache = new Map();

    allItems.forEach((it) => {
      if (!sourceImages[it.img]) {
        const im = new Image();
        im.onload = () => global.ARUVIStage.forceDrawOnce();
        im.src = it.img;
        sourceImages[it.img] = im;
      }
    });

    function getCachedCanvas(item) {
      if (tintedCache.has(item.id)) return tintedCache.get(item.id);
      const im = sourceImages[item.img];
      if (!im || !im.complete || !im.naturalWidth) return null;
      const oc = document.createElement('canvas');
      const maxH = 440;
      const scale = maxH / im.naturalHeight;
      oc.width = Math.round(im.naturalWidth * scale);
      oc.height = maxH;
      const octx = oc.getContext('2d');
      if (item.filter && item.filter !== 'none') {
        octx.filter = item.filter;
      }
      octx.drawImage(im, 0, 0, oc.width, oc.height);
      tintedCache.set(item.id, oc);
      return oc;
    }

    function buildCategories() {
      catsPill.innerHTML = categories
        .map(
          (c) =>
            `<button class="rack-cat-btn ${c.id === activeCat ? 'is-active' : ''}" data-cat="${c.id}">${c.label} <span>${c.count}</span></button>`
        )
        .join('');
    }

    function loadCategory(catId) {
      activeCat = catId;
      currentItems = catId === 'all' ? allItems.slice() : allItems.filter((it) => it.cats.includes(catId));
      catsPill.querySelectorAll('.rack-cat-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.cat === catId));
      targetRailOffset = 0;
      railOffset = 0;

      // Ride in from the right and swing on springs (Prompt 11)
      hangerState = currentItems.map((it, idx) => ({
        item: it,
        xShift: 260 + idx * 35,
        xVel: 0,
        chain: new Float32Array(7), // 7-node cloth chain sideways displacement
        chainVel: new Float32Array(7),
        tilt: (Math.random() - 0.5) * 0.14
      }));
    }

    function openInspect(idx) {
      selectedIdx = ((idx % currentItems.length) + currentItems.length) % currentItems.length;
      const it = currentItems[selectedIdx];
      selectedSize = '';
      isBackView = false;
      inspectCard.classList.remove('is-back');
      sideFrontBtn.classList.add('is-active');
      sideBackBtn.classList.remove('is-active');

      inspectImg.src = it.img;
      inspectImg.style.filter = it.filter || 'none';
      inspectType.textContent = `${it.typeLabel} · ${selectedIdx + 1} of ${currentItems.length}`;
      inspectTitle.textContent = it.name;
      inspectPrice.textContent = global.ARUVIStore.formatINR(it.price);

      inspectSizes.innerHTML = it.sizes
        .map((sz) => `<button class="rack-size-btn" data-size="${sz}">${sz}</button>`)
        .join('');

      inspectAddBtn.innerHTML = '<span>Select a size</span><span class="pill-circle">+</span>';
      inspectWishBtn.dataset.wishId = it.id;
      const wished = global.ARUVIStore.isWishlisted(it.id);
      inspectWishBtn.classList.toggle('is-wishlisted', wished);
      inspectWishBtn.textContent = wished ? '♥' : '♡';

      overlay.classList.add('is-open');
    }

    function closeInspect() {
      overlay.classList.remove('is-open');
      selectedIdx = -1;
    }

    catsPill.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      loadCategory(btn.dataset.cat);
    });

    railLeftBtn.addEventListener('click', () => {
      targetRailOffset = Math.max(0, targetRailOffset - Math.max(240, width * 0.48));
    });
    railRightBtn.addEventListener('click', () => {
      const maxOff = Math.max(0, currentItems.length * getGap() - width * 0.85);
      targetRailOffset = Math.min(maxOff, targetRailOffset + Math.max(240, width * 0.48));
    });

    inspectSizes.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-size]');
      if (!btn) return;
      selectedSize = btn.dataset.size;
      inspectSizes.querySelectorAll('.rack-size-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
      inspectAddBtn.innerHTML = '<span>Add to bag</span><span class="pill-circle">+</span>';
    });

    inspectAddBtn.addEventListener('click', () => {
      if (selectedIdx < 0) return;
      const it = currentItems[selectedIdx];
      if (!selectedSize) {
        selectedSize = it.sizes[0];
        const firstBtn = inspectSizes.querySelector('.rack-size-btn');
        if (firstBtn) firstBtn.classList.add('is-active');
      }
      global.ARUVIStore.addToBag(
        { id: it.id, name: it.name, price: it.price, meta: `Size ${selectedSize}`, img: it.img },
        inspectAddBtn
      );
    });

    inspectWishBtn.addEventListener('click', () => {
      if (selectedIdx < 0) return;
      const it = currentItems[selectedIdx];
      global.ARUVIStore.toggleWishlist({ id: it.id, name: it.name, price: it.price, meta: it.typeLabel, img: it.img });
    });

    sideFrontBtn.addEventListener('click', () => {
      isBackView = false;
      inspectCard.classList.remove('is-back');
      sideFrontBtn.classList.add('is-active');
      sideBackBtn.classList.remove('is-active');
    });
    sideBackBtn.addEventListener('click', () => {
      isBackView = true;
      inspectCard.classList.add('is-back');
      sideBackBtn.classList.add('is-active');
      sideFrontBtn.classList.remove('is-active');
    });

    inspectClose.addEventListener('click', closeInspect);
    inspectPrev.addEventListener('click', () => openInspect(selectedIdx - 1));
    inspectNext.addEventListener('click', () => openInspect(selectedIdx + 1));

    function getGap() {
      return width < 768 ? 148 : 174;
    }

    // Brush pointer through rail & push clothes (Pseudocode 14)
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      const vx = lastBrushX < 0 ? 0 : Math.max(-55, Math.min(55, px - lastBrushX));
      lastBrushX = px;
      const gap = getGap();
      hangerState.forEach((h, idx) => {
        const hx = 100 + idx * gap - railOffset + h.xShift;
        const dx = px - hx;
        if (Math.abs(dx) < gap * 0.95 && py > height * 0.08 && py < height * 0.92) {
          const push = (vx * 0.24) + (dx === 0 ? 0 : Math.sign(-dx) * 1.4);
          h.xVel += push * 0.4;
          const hitNode = Math.max(1, Math.min(6, Math.floor((py / height) * 7)));
          for (let n = hitNode; n < 7; n++) {
            h.chainVel[n] += push * 0.65 * (n / 6);
          }
        }
      });
    });

    canvas.addEventListener('pointerleave', () => {
      lastBrushX = -1;
    });

    // Touch drag to pan rail OR tap hanger to take off rail
    let downX = 0;
    let moved = false;
    canvas.addEventListener('pointerdown', (e) => {
      downX = e.clientX;
      moved = false;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.buttons === 1 && Math.abs(e.clientX - downX) > 6) {
        moved = true;
        const maxOff = Math.max(0, currentItems.length * getGap() - width * 0.85);
        targetRailOffset = Math.max(0, Math.min(maxOff, targetRailOffset - e.movementX));
      }
    });
    canvas.addEventListener('click', (e) => {
      if (moved) return;
      const r = canvas.getBoundingClientRect();
      const px = e.clientX - r.left;
      const gap = getGap();
      let best = -1;
      let bestD = gap * 0.6;
      hangerState.forEach((h, idx) => {
        const hx = 100 + idx * gap - railOffset + h.xShift;
        const d = Math.abs(px - hx);
        if (d < bestD) {
          bestD = d;
          best = idx;
        }
      });
      if (best !== -1) openInspect(best);
    });

    function resize(dpr) {
      const r = canvas.parentElement.getBoundingClientRect();
      width = Math.max(300, r.width);
      height = Math.max(260, r.height);
      const scale = Math.min(dpr || 1, 1.65);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    }

    function render(frame) {
      const dt = Math.min(0.035, frame.dt || 0.016);
      railOffset += (targetRailOffset - railOffset) * Math.min(1, dt * 8.5);
      const gap = getGap();

      // Update spring-chain cloth physics & neighbor collisions (Pseudocode 14)
      for (let i = 0; i < hangerState.length; i++) {
        const h = hangerState[i];
        // Neighbor repulsion when pushed close
        if (i > 0) {
          const prev = hangerState[i - 1];
          const sep = (gap + h.xShift - prev.xShift);
          if (sep < gap * 0.72) {
            const force = (gap * 0.72 - sep) * 18 * dt;
            h.xVel += force;
            prev.xVel -= force;
          }
        }
        // Spring hook back to 0
        h.xVel = (h.xVel - h.xShift * 26 * dt) * 0.87;
        h.xShift += h.xVel * dt * 8;

        // 7-node hanging cloth chain
        h.chain[0] = 0; // Pinned at brass hook
        const draught = Math.sin(frame.time * 1.4 + i * 0.9) * 1.8;
        for (let n = 1; n < 7; n++) {
          const above = h.chain[n - 1];
          const f = (above - h.chain[n]) * 48 + (-h.chain[n] * 8) + draught * (n * 0.25);
          h.chainVel[n] = (h.chainVel[n] + f * dt) * 0.89;
          h.chain[n] = Math.max(-46, Math.min(46, h.chain[n] + h.chainVel[n] * dt * 9));
        }
      }

      ctx.clearRect(0, 0, width, height);

      // Brushed brass rail tilted very slightly across screen like screenshot 08
      const railYLeft = height * 0.14;
      const railYRight = height * 0.19;
      const railGrad = ctx.createLinearGradient(0, railYLeft - 4, 0, railYRight + 6);
      railGrad.addColorStop(0, '#f0d285');
      railGrad.addColorStop(0.5, '#b6852e');
      railGrad.addColorStop(1, '#6f4e16');
      ctx.strokeStyle = railGrad;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(0, railYLeft);
      ctx.lineTo(width, railYRight);
      ctx.stroke();

      // Draw each hanging piece bent along its physics chain
      const itemHeight = Math.min(height * 0.72, 390);
      for (let i = 0; i < hangerState.length; i++) {
        const h = hangerState[i];
        const hx = 110 + i * gap - railOffset + h.xShift;
        if (hx < -220 || hx > width + 220) continue;

        const railT = Math.max(0, Math.min(1, hx / width));
        const hookY = railYLeft + (railYRight - railYLeft) * railT - 4;
        const cached = getCachedCanvas(h.item);
        if (!cached) continue;

        const aspect = cached.width / cached.height;
        const drawH = itemHeight;
        const drawW = drawH * aspect;

        // Subtle floor reflection beneath hem
        ctx.save();
        ctx.globalAlpha = 0.11;
        ctx.scale(1, -0.35);
        ctx.drawImage(cached, hx - drawW * 0.5 + h.chain[6], -(hookY + drawH * 2.02) / 0.35 - drawH, drawW, drawH);
        ctx.restore();

        // Draw garment in 6 horizontal strips following the cloth chain (Pseudocode 14)
        const strips = 6;
        const srcStripH = cached.height / strips;
        const dstStripH = drawH / strips;
        for (let s = 0; s < strips; s++) {
          const shift0 = h.chain[s];
          const shift1 = h.chain[s + 1];
          const midShift = (shift0 + shift1) * 0.5;
          const sy = s * srcStripH;
          const dy = hookY + s * dstStripH;
          ctx.save();
          ctx.translate(hx + midShift, dy);
          ctx.transform(1, 0, (shift1 - shift0) / Math.max(12, dstStripH), 1, 0, 0);
          ctx.drawImage(cached, 0, sy, cached.width, srcStripH + 1, -drawW * 0.5, 0, drawW, dstStripH + 1.2);
          ctx.restore();
        }
      }
    }

    buildCategories();
    loadCategory('all');

    global.ARUVIStage.register('the-rack', section, {
      init: resize,
      resize: resize,
      render: render
    });
  }

  global.ARUVIRack = { init: init };
})(window);
