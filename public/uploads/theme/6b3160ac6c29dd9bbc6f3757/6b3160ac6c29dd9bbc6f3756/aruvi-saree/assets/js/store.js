/**
 * ARUVI — Shared Bag & Wishlist Store (Pseudocode 19)
 * Single in-memory store across all sections; no persistence, demo checkout.
 */
(function (global) {
  'use strict';

  const bag = [];
  const wishlist = [];
  const listeners = new Set();

  function formatINR(num) {
    const sym = (global.__THEME_DATA__ && global.__THEME_DATA__.site && global.__THEME_DATA__.site.currency && global.__THEME_DATA__.site.currency.symbol) || '₹';
    return sym + Math.round(num).toLocaleString('en-IN');
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function emit() {
    const state = getState();
    listeners.forEach((fn) => fn(state));
    updateBadges(state);
    renderDrawers(state);
  }

  function getState() {
    const bagCount = bag.reduce((acc, item) => acc + item.qty, 0);
    const bagTotal = bag.reduce((acc, item) => acc + item.price * item.qty, 0);
    return {
      bag: bag.slice(),
      wishlist: wishlist.slice(),
      bagCount: bagCount,
      bagTotal: bagTotal,
      wishCount: wishlist.length
    };
  }

  function addToBag(item, triggerBtn) {
    const existing = bag.find((x) => x.id === item.id && (x.meta || '') === (item.meta || ''));
    if (existing) {
      existing.qty += 1;
    } else {
      bag.push({
        id: item.id,
        name: item.name,
        price: item.price,
        meta: item.meta || '',
        img: item.img || '',
        swatch: item.swatch || '',
        qty: 1
      });
    }
    emit();
    if (triggerBtn) flashAdded(triggerBtn);
    showToast(item.name + ' added to bag');
  }

  function addBundleToBag(bundleId, bundleTitle, items, discountRate, triggerBtn) {
    const raw = items.reduce((sum, p) => sum + p.price, 0);
    const discounted = Math.round(raw * (1 - discountRate));
    addToBag(
      {
        id: bundleId,
        name: bundleTitle,
        price: discounted,
        meta: items.length + ' pieces · ' + Math.round(discountRate * 100) + '% off',
        img: items[0] && items[0].img ? items[0].img : '',
        swatch: items[0] && items[0].swatch ? items[0].swatch : ''
      },
      triggerBtn
    );
  }

  function updateQty(index, delta) {
    if (!bag[index]) return;
    bag[index].qty += delta;
    if (bag[index].qty <= 0) {
      bag.splice(index, 1);
    }
    emit();
  }

  function toggleWishlist(item) {
    const idx = wishlist.findIndex((x) => x.id === item.id);
    let added = false;
    if (idx === -1) {
      wishlist.push({
        id: item.id,
        name: item.name,
        price: item.price,
        meta: item.meta || '',
        img: item.img || '',
        swatch: item.swatch || ''
      });
      added = true;
      showToast('Saved to wishlist');
    } else {
      wishlist.splice(idx, 1);
    }
    emit();
    return added;
  }

  function isWishlisted(id) {
    return wishlist.some((x) => x.id === id);
  }

  function flashAdded(btn) {
    if (!btn) return;
    const prevHtml = btn.dataset.origHtml || btn.innerHTML;
    btn.dataset.origHtml = prevHtml;
    btn.classList.add('is-added');
    if (btn.classList.contains('btn-pill')) {
      btn.innerHTML = '<span>Added</span><span class="pill-circle">✓</span>';
    } else {
      btn.textContent = '✓';
    }
    clearTimeout(btn._addedTimer);
    btn._addedTimer = setTimeout(() => {
      btn.classList.remove('is-added');
      btn.innerHTML = prevHtml;
    }, 1350);
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('aruvi-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-shown');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-shown'), 2200);
  }

  function updateBadges(state) {
    document.querySelectorAll('[data-bag-badge]').forEach((el) => {
      el.dataset.count = String(state.bagCount);
      el.textContent = state.bagCount > 0 ? String(state.bagCount) : '';
      el.classList.remove('bump');
      void el.offsetWidth;
      if (state.bagCount > 0) el.classList.add('bump');
    });
    document.querySelectorAll('[data-wish-badge]').forEach((el) => {
      el.dataset.count = String(state.wishCount);
      el.textContent = state.wishCount > 0 ? String(state.wishCount) : '';
      el.classList.remove('bump');
      void el.offsetWidth;
      if (state.wishCount > 0) el.classList.add('bump');
    });
    document.querySelectorAll('[data-wish-btn]').forEach((btn) => {
      const id = btn.dataset.wishId;
      if (!id) return;
      const active = isWishlisted(id);
      btn.classList.toggle('is-wishlisted', active);
      btn.textContent = active ? '♥' : '♡';
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function openDrawer(type) {
    const backdrop = document.getElementById('drawer-backdrop');
    const bagDrawer = document.getElementById('bag-drawer');
    const wishDrawer = document.getElementById('wishlist-drawer');
    if (backdrop) backdrop.classList.add('is-open');
    if (bagDrawer) bagDrawer.classList.toggle('is-open', type === 'bag');
    if (wishDrawer) wishDrawer.classList.toggle('is-open', type === 'wishlist');
    renderDrawers(getState());
  }

  function closeDrawers() {
    const backdrop = document.getElementById('drawer-backdrop');
    const bagDrawer = document.getElementById('bag-drawer');
    const wishDrawer = document.getElementById('wishlist-drawer');
    const visitModal = document.getElementById('visit-modal');
    if (backdrop) backdrop.classList.remove('is-open');
    if (bagDrawer) bagDrawer.classList.remove('is-open');
    if (wishDrawer) wishDrawer.classList.remove('is-open');
    if (visitModal) visitModal.classList.remove('is-open');
  }

  function renderDrawers(state) {
    const bagBody = document.getElementById('bag-drawer-body');
    const bagTotalEl = document.getElementById('bag-drawer-total');
    const wishBody = document.getElementById('wish-drawer-body');
    if (!bagBody || !wishBody) return;

    if (state.bag.length === 0) {
      bagBody.innerHTML = '<div class="drawer-empty">Your bag is waiting for its first drape.</div>';
    } else {
      bagBody.innerHTML = state.bag
        .map((item, idx) => {
          const media = item.img
            ? `<img src="${item.img}" alt="">`
            : `<div class="drawer-thumb-swatch" style="background:${item.swatch || '#8e1b2c'}"></div>`;
          return `
            <div class="drawer-item">
              <div class="drawer-thumb">${media}</div>
              <div>
                <div class="drawer-item-title">${item.name}</div>
                ${item.meta ? `<div class="drawer-item-sub">${item.meta}</div>` : ''}
                <div class="drawer-qty-row">
                  <button class="qty-btn" data-qty-idx="${idx}" data-qty-delta="-1" aria-label="Decrease">−</button>
                  <span>${item.qty}</span>
                  <button class="qty-btn" data-qty-idx="${idx}" data-qty-delta="1" aria-label="Increase">+</button>
                </div>
              </div>
              <div style="font-weight:700;font-size:13.5px;">${formatINR(item.price * item.qty)}</div>
            </div>
          `;
        })
        .join('');
    }
    if (bagTotalEl) bagTotalEl.textContent = formatINR(state.bagTotal);

    if (state.wishlist.length === 0) {
      wishBody.innerHTML = '<div class="drawer-empty">Tap the heart on any saree to keep it close.</div>';
    } else {
      wishBody.innerHTML = state.wishlist
        .map((item, idx) => {
          const media = item.img
            ? `<img src="${item.img}" alt="">`
            : `<div class="drawer-thumb-swatch" style="background:${item.swatch || '#8e1b2c'}"></div>`;
          return `
            <div class="drawer-item">
              <div class="drawer-thumb">${media}</div>
              <div>
                <div class="drawer-item-title">${item.name}</div>
                <div class="drawer-item-sub">${formatINR(item.price)}</div>
              </div>
              <div style="display:flex;gap:6px;">
                <button class="btn-circle plus-mini" data-wish-move="${idx}" aria-label="Move to bag" title="Add to bag">+</button>
                <button class="btn-circle plus-mini" data-wish-rm="${idx}" aria-label="Remove">×</button>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  function init() {
    const backdrop = document.getElementById('drawer-backdrop');
    const visitModal = document.getElementById('visit-modal');
    const bagBody = document.getElementById('bag-drawer-body');
    const wishBody = document.getElementById('wish-drawer-body');
    if (backdrop) backdrop.addEventListener('click', closeDrawers);
    document.querySelectorAll('[data-close-drawer]').forEach((btn) => btn.addEventListener('click', closeDrawers));
    document.querySelectorAll('[data-open-bag]').forEach((btn) => btn.addEventListener('click', () => openDrawer('bag')));
    document.querySelectorAll('[data-open-wish]').forEach((btn) => btn.addEventListener('click', () => openDrawer('wishlist')));
    document.querySelectorAll('[data-open-visit]').forEach((btn) =>
      btn.addEventListener('click', () => {
        if (backdrop) backdrop.classList.add('is-open');
        if (visitModal) visitModal.classList.add('is-open');
      })
    );

    if (bagBody) {
      bagBody.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-qty-idx]');
        if (!btn) return;
        updateQty(Number(btn.dataset.qtyIdx), Number(btn.dataset.qtyDelta));
      });
    }

    if (wishBody) {
      wishBody.addEventListener('click', (e) => {
        const move = e.target.closest('[data-wish-move]');
        if (move) {
          const idx = Number(move.dataset.wishMove);
          const it = wishlist[idx];
          if (it) addToBag(it, move);
          return;
        }
        const rm = e.target.closest('[data-wish-rm]');
        if (rm) {
          const idx = Number(rm.dataset.wishRm);
          wishlist.splice(idx, 1);
          emit();
        }
      });
    }

    const checkoutBtn = document.getElementById('bag-demo-checkout');
    if (checkoutBtn) {
      checkoutBtn.addEventListener('click', () => {
        if (bag.length === 0) {
          showToast('Your bag is empty');
        } else {
          showToast('Demo showcase — no payment is processed');
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeDrawers();
    });

    emit();
  }

  global.ARUVIStore = {
    init: init,
    addToBag: addToBag,
    addBundleToBag: addBundleToBag,
    toggleWishlist: toggleWishlist,
    isWishlisted: isWishlisted,
    formatINR: formatINR,
    showToast: showToast,
    openDrawer: openDrawer,
    closeDrawers: closeDrawers,
    subscribe: subscribe
  };
})(window);
