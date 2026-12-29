/**
 * ARUVI — Section 6: Find Your Forever Saree (Pseudocode 13)
 * 42 sarees on the rim of a giant wheel arc, smart non-empty filters,
 * rotating mandala halos, taller-than-card cutouts, and endless circular wrapping.
 */
(function (global) {
  'use strict';

  const MANDALA_SVG = `
    <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
      <g fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.2">
        <circle cx="100" cy="100" r="88" stroke-dasharray="4 4"/>
        <circle cx="100" cy="100" r="74"/>
        <circle cx="100" cy="100" r="56" stroke-dasharray="2 3"/>
        <circle cx="100" cy="100" r="38"/>
        <circle cx="100" cy="100" r="18"/>
        ${Array.from({ length: 16 }, (_, i) => {
          const a = (i * 22.5 * Math.PI) / 180;
          const x1 = (100 + Math.cos(a) * 22).toFixed(1);
          const y1 = (100 + Math.sin(a) * 22).toFixed(1);
          const x2 = (100 + Math.cos(a) * 86).toFixed(1);
          const y2 = (100 + Math.sin(a) * 86).toFixed(1);
          return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>
                  <circle cx="${(100 + Math.cos(a) * 65).toFixed(1)}" cy="${(100 + Math.sin(a) * 65).toFixed(1)}" r="4"/>`;
        }).join('')}
      </g>
    </svg>`;

  function init() {
    const section = document.getElementById('all-sarees');
    const pillsWrap = document.getElementById('forever-kind-pills');
    const colourSelect = document.getElementById('forever-colour-select');
    const priceSelect = document.getElementById('forever-price-select');
    const arcStage = document.getElementById('forever-arc-stage');
    const prevBtn = document.getElementById('forever-prev');
    const nextBtn = document.getElementById('forever-next');
    if (!section || !arcStage) return;

    const allSarees = global.ARUVI_DATA.allSarees;
    const kinds = ['All', 'Kanjivaram', 'Banarasi & Paithani', 'Bridal', 'Soft Silk', 'Georgette', 'Cotton'];
    const colours = ['All', 'Red & Maroon', 'Magenta & Plum', 'Blue & Teal', 'Green', 'Gold & Ivory', 'Orange & Yellow'];
    const prices = [
      { id: 'All', label: 'Price' },
      { id: 'under20', label: 'Under ₹20,000' },
      { id: '20to35', label: '₹20,000 – ₹35,000' },
      { id: 'above35', label: 'Above ₹35,000' }
    ];

    let activeKind = 'All';
    let activeColour = 'All';
    let activePrice = 'All';
    let filtered = allSarees.slice();

    let rowPos = 1;
    let targetPos = 1;
    let velocity = 0;
    let dragging = false;
    let dragStartX = 0;
    let lastX = 0;
    let cards = [];

    function matchesFilters(item, kind, colour, priceTier) {
      if (kind !== 'All' && item.kind !== kind) return false;
      if (colour !== 'All' && item.colour !== colour) return false;
      if (priceTier === 'under20' && item.price >= 20000) return false;
      if (priceTier === '20to35' && (item.price < 20000 || item.price > 35000)) return false;
      if (priceTier === 'above35' && item.price <= 35000) return false;
      return true;
    }

    function buildFilterUI() {
      pillsWrap.innerHTML = kinds
        .map((k) => `<button class="filter-pill ${k === activeKind ? 'is-active' : ''}" data-kind="${k}">${k}</button>`)
        .join('');
      colourSelect.innerHTML = colours
        .map((c) => `<option value="${c}">${c === 'All' ? 'Colour' : c}</option>`)
        .join('');
      priceSelect.innerHTML = prices.map((p) => `<option value="${p.id}">${p.label}</option>`).join('');
      syncFilterAvailability();
    }

    // Disable choices that would show 0 sarees (Prompt 10)
    function syncFilterAvailability() {
      pillsWrap.querySelectorAll('.filter-pill').forEach((btn) => {
        const k = btn.dataset.kind;
        const count = allSarees.filter((s) => matchesFilters(s, k, activeColour, activePrice)).length;
        btn.disabled = count === 0;
        btn.classList.toggle('is-active', k === activeKind);
      });
      Array.from(colourSelect.options).forEach((opt) => {
        const count = allSarees.filter((s) => matchesFilters(s, activeKind, opt.value, activePrice)).length;
        opt.disabled = count === 0;
      });
      Array.from(priceSelect.options).forEach((opt) => {
        const count = allSarees.filter((s) => matchesFilters(s, activeKind, activeColour, opt.value)).length;
        opt.disabled = count === 0;
      });
    }

    function buildCardsDOM() {
      filtered = allSarees.filter((s) => matchesFilters(s, activeKind, activeColour, activePrice));
      arcStage.innerHTML = filtered
        .map(
          (s, i) => `
        <article class="forever-card" data-card-idx="${i}">
          <div class="forever-card-box" style="background:${s.bg}">
            <div class="forever-card-halo">${MANDALA_SVG}</div>
          </div>
          <img class="forever-card-model" src="${s.modelImg}" alt="${s.name}" style="filter:${s.filter || 'none'}" loading="lazy">
          <button class="forever-card-wish ${global.ARUVIStore.isWishlisted(s.id) ? 'is-wishlisted' : ''}"
                  data-wish-btn data-wish-id="${s.id}" data-saree-idx="${i}"
                  aria-label="Save ${s.name}">${global.ARUVIStore.isWishlisted(s.id) ? '♥' : '♡'}</button>
          <div class="forever-card-bottom" style="background:${s.bottom}">
            <div class="forever-card-zari"></div>
            <div>
              <div class="forever-card-name">${s.name}</div>
              <div class="forever-card-price">${global.ARUVIStore.formatINR(s.price)}</div>
            </div>
            <button class="forever-card-add" data-add-saree="${i}" aria-label="Add ${s.name} to bag">+</button>
          </div>
        </article>`
        )
        .join('');
      cards = Array.from(arcStage.querySelectorAll('.forever-card'));
      targetPos = Math.min(1, Math.max(0, filtered.length - 1));
      rowPos = targetPos;
      layoutCards();
    }

    function applyFilterTransition() {
      syncFilterAvailability();
      cards.forEach((c) => {
        c.style.transition = 'transform 0.25s ease, opacity 0.22s ease';
        c.style.opacity = '0';
        c.style.transform += ' translateY(60px)';
      });
      setTimeout(() => {
        buildCardsDOM();
        cards.forEach((c) => {
          c.style.transition = 'opacity 0.35s ease';
        });
        global.ARUVIStage.forceDrawOnce();
      }, 170);
    }

    pillsWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-pill');
      if (!btn || btn.disabled) return;
      activeKind = btn.dataset.kind;
      applyFilterTransition();
    });

    colourSelect.addEventListener('change', () => {
      activeColour = colourSelect.value;
      applyFilterTransition();
    });

    priceSelect.addEventListener('change', () => {
      activePrice = priceSelect.value;
      applyFilterTransition();
    });

    prevBtn.addEventListener('click', () => {
      targetPos -= 1;
    });
    nextBtn.addEventListener('click', () => {
      targetPos += 1;
    });

    // Card clicks (Add to bag, Wishlist, or bring clicked card to center)
    arcStage.addEventListener('click', (e) => {
      const add = e.target.closest('[data-add-saree]');
      if (add) {
        e.stopPropagation();
        const s = filtered[Number(add.dataset.addSaree)];
        if (s) global.ARUVIStore.addToBag({ id: s.id, name: s.name, price: s.price, meta: s.kind, img: s.modelImg }, add);
        return;
      }
      const wish = e.target.closest('[data-saree-idx]');
      if (wish) {
        e.stopPropagation();
        const s = filtered[Number(wish.dataset.sareeIdx)];
        if (s) global.ARUVIStore.toggleWishlist({ id: s.id, name: s.name, price: s.price, meta: s.kind, img: s.modelImg });
        return;
      }
      const card = e.target.closest('.forever-card');
      if (card && Math.abs(lastDragDist) < 8) {
        const idx = Number(card.dataset.cardIdx);
        const n = filtered.length;
        if (n >= 5) {
          let d = ((idx - targetPos) % n + n * 1.5) % n - n * 0.5;
          targetPos += d;
        } else {
          targetPos = idx;
        }
      }
    });

    let lastDragDist = 0;
    arcStage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      dragStartX = e.clientX;
      lastX = e.clientX;
      lastDragDist = 0;
      velocity = 0;
    });

    global.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      lastDragDist = e.clientX - dragStartX;
      const stride = Math.max(220, arcStage.clientWidth * 0.22);
      const delta = -dx / stride;
      rowPos += delta;
      targetPos = rowPos;
      velocity = delta * 18;
    });

    global.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      targetPos = Math.round(rowPos + velocity * 0.12);
    });

    section.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') targetPos -= 1;
      if (e.key === 'ArrowRight') targetPos += 1;
    });

    function layoutCards() {
      const n = filtered.length;
      if (n === 0) return;

      const vw = arcStage.clientWidth || (global.innerWidth < 768 ? global.innerWidth : 1200);
      const cardW = cards[0] ? cards[0].offsetWidth : (vw < 768 ? 228 : 260);
      const stride = Math.max(cardW * 1.12, vw < 768 ? vw * 0.72 : vw * 0.245);
      const half = n * 0.5;

      for (let i = 0; i < n; i++) {
        const card = cards[i];
        let d;
        if (n >= 5) {
          d = (((i - rowPos) % n) + n + half) % n - half;
        } else {
          d = i - rowPos;
        }
        const absD = Math.abs(d);
        if (absD > 3.6) {
          card.style.visibility = 'hidden';
          card.style.pointerEvents = 'none';
          continue;
        }
        card.style.visibility = 'visible';
        card.style.pointerEvents = 'auto';

        // Giant rim wheel curve (Pseudocode 13)
        const xPx = d * stride;
        const dropY = d * d * (vw < 768 ? 10 : 18);
        const rotDeg = d * 4.8;
        const scale = Math.max(0.78, 1 - absD * 0.045);
        const alpha = absD > 2.8 ? Math.max(0, 1 - (absD - 2.8) * 1.2) : 1;

        card.classList.toggle('is-center', absD < 0.42);
        card.style.zIndex = String(Math.round(30 - absD * 4));
        card.style.opacity = String(alpha.toFixed(3));
        card.style.transform = `translate3d(calc(-50% + ${xPx.toFixed(1)}px), ${dropY.toFixed(1)}px, 0) rotate(${rotDeg.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      }
    }

    buildFilterUI();
    buildCardsDOM();

    global.ARUVIStage.register('all-sarees', section, {
      init: layoutCards,
      resize: layoutCards,
      render: (frame) => {
        const n = filtered.length;
        if (n === 0) return;

        if (!dragging) {
          rowPos += (targetPos - rowPos) * Math.min(1, frame.dt * 7.5);
        }

        layoutCards();
      }
    });
  }

  global.ARUVIForever = { init: init };
})(window);
