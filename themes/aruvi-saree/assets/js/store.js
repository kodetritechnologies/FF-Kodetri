/**
 * ARUVI — Shared Bag & Wishlist Store
 * Connects seamlessly to platform /api/site/cart, universal Sign In / Sign Up Modal,
 * and /checkout on real e-commerce stores, with local showcase fallback in preview mode.
 */
(function (global) {
  'use strict';

  const bag = [];
  const wishlist = [];
  const listeners = new Set();

  const serverState = {
    loaded: false,
    isStore: false,
    signedIn: false,
    customer: null,
    cart: null,
    paymentMethods: null
  };

  function isPreviewMode() {
    return Boolean(global.__THEME_DATA__ && global.__THEME_DATA__.preview === true);
  }

  function isLiveStore() {
    if (isPreviewMode()) return false;
    if (serverState.loaded) return Boolean(serverState.isStore);
    const db = global.__THEME_DATA__;
    return Boolean(db && db.site && db.site.type === 'ecommerce');
  }

  function resolveVariantId(item) {
    if (item && item.variantId) return String(item.variantId);
    const data = global.ARUVI_DATA || {};
    const map = data.productVariantMap || {};
    const rawId = String((item && item.id) || '');
    if (map[rawId]) return map[rawId];
    const baseSlug = rawId
      .replace(/^look-/, '')
      .replace(/-full$/, '')
      .replace(/-(saree|blouse|choker|earrings|bangles|belt)$/, '');
    if (map[baseSlug]) return map[baseSlug];
    return data.fallbackVariantId ? String(data.fallbackVariantId) : '';
  }

  function formatINR(num) {
    const sym =
      (global.__THEME_DATA__ &&
        global.__THEME_DATA__.site &&
        global.__THEME_DATA__.site.currency &&
        global.__THEME_DATA__.site.currency.symbol) ||
      '₹';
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
    syncStoreUI(state);
  }

  function syncAccountButton() {
    const acctBtn = document.getElementById('aruvi-account-link');
    if (!acctBtn) return;
    if (!isLiveStore()) {
      acctBtn.hidden = true;
      return;
    }
    acctBtn.hidden = false;
    const isSignedIn = Boolean(
      serverState.signedIn || (global.__SITE_AUTH__ && global.__SITE_AUTH__.signedIn)
    );
    const cust =
      serverState.customer || (global.__SITE_AUTH__ && global.__SITE_AUTH__.customer) || null;
    if (isSignedIn && cust && cust.name) {
      const initial = String(cust.name).trim().charAt(0).toUpperCase() || '✓';
      acctBtn.href = '/account';
      acctBtn.textContent = initial;
      acctBtn.classList.add('is-avatar');
      acctBtn.title = 'My Account (' + cust.name + ')';
      acctBtn.setAttribute('aria-label', 'My Account (' + cust.name + ')');
    } else {
      acctBtn.href = '/account/login';
      acctBtn.textContent = '👤';
      acctBtn.classList.remove('is-avatar');
      acctBtn.title = 'Sign in / Create account';
      acctBtn.setAttribute('aria-label', 'Sign in or create account');
    }
  }

  function syncStoreUI(state) {
    syncAccountButton();
    const drawer = document.getElementById('bag-drawer');
    if (!drawer) return;
    const noteEl = drawer.querySelector('.drawer-demo-note');
    const checkoutBtn = document.getElementById('bag-demo-checkout');
    const checkoutSpan = checkoutBtn ? checkoutBtn.querySelector('span:first-child') : null;
    if (!isLiveStore()) return;

    const isSignedIn = Boolean(
      serverState.signedIn || (global.__SITE_AUTH__ && global.__SITE_AUTH__.signedIn)
    );
    const pm = serverState.paymentMethods;
    const labels = [];
    if (pm) {
      if (pm.cod) labels.push('Cash on Delivery');
      if (Array.isArray(pm.online)) {
        pm.online.forEach((g) => {
          const map = { razorpay: 'Razorpay', phonepe: 'PhonePe', stripe: 'Stripe', paypal: 'PayPal' };
          labels.push(map[g] || g);
        });
      }
    }

    if (noteEl) {
      if (labels.length > 0) {
        noteEl.textContent =
          'Available at Checkout: ' +
          labels.join(' · ') +
          (isSignedIn ? '' : ' (Sign in prompt opens next)');
      } else {
        noteEl.textContent = isSignedIn
          ? 'Your shopping bag is synced with your account.'
          : 'You can sign in or create an account in one step before checkout.';
      }
    }
    if (checkoutSpan) {
      checkoutSpan.textContent = isSignedIn || state.bagCount === 0 ? 'Proceed to Checkout' : 'Sign in & Proceed to Checkout';
    }
  }

  function applyServerCartPayload(data) {
    if (!data || typeof data !== 'object') return;
    serverState.loaded = true;
    serverState.isStore = Boolean(data.isStore);
    serverState.signedIn = Boolean(data.signedIn);
    serverState.customer = data.customer || null;
    serverState.cart = data.cart || null;
    serverState.paymentMethods = data.paymentMethods || null;

    if (serverState.isStore && serverState.cart && Array.isArray(serverState.cart.lines)) {
      const serverLines = serverState.cart.lines.map((line) => ({
        id: line.slug || String(line.variant || ''),
        variantId: String(line.variant || ''),
        name: String(line.name || ''),
        price: Number(line.unitPrice) || 0,
        meta: line.variantName ? String(line.variantName) : '',
        img: line.image || '',
        swatch: '',
        qty: Number(line.quantity) || 1
      }));
      bag.length = 0;
      serverLines.forEach((l) => bag.push(l));
    }
    emit();
  }

  function syncServerCart() {
    if (isPreviewMode() || typeof global.fetch !== 'function') return Promise.resolve(null);
    return global
      .fetch('/api/site/cart', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store'
      })
      .then((res) => res.json().catch(() => null))
      .then((body) => {
        if (body && body.ok && body.data) {
          applyServerCartPayload(body.data);
          return body.data;
        }
        return null;
      })
      .catch(() => null);
  }

  function serverMutateCart(action, variantId, quantity) {
    return global
      .fetch('/api/site/cart', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: action, variantId: variantId, quantity: quantity })
      })
      .then((res) =>
        res
          .json()
          .catch(() => null)
          .then((body) => {
            if (!res.ok || !body || !body.ok) {
              const msg = (body && body.error && body.error.message) || 'Could not update your bag.';
              showToast(msg);
              return null;
            }
            applyServerCartPayload(body.data);
            return body.data;
          })
      )
      .catch(() => null);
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
    const variantId = resolveVariantId(item);
    const existing = bag.find(
      (x) =>
        (variantId && x.variantId === variantId) ||
        (x.id === item.id && (x.meta || '') === (item.meta || ''))
    );
    if (existing) {
      existing.qty += 1;
    } else {
      bag.push({
        id: item.id,
        variantId: variantId,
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

    if (isLiveStore() && variantId) {
      void serverMutateCart('add', variantId, 1);
    }
  }

  function addBundleToBag(bundleId, bundleTitle, items, discountRate, triggerBtn) {
    const raw = items.reduce((sum, p) => sum + p.price, 0);
    const discounted = Math.round(raw * (1 - discountRate));
    const primaryVariantId = resolveVariantId({ id: bundleId });
    addToBag(
      {
        id: bundleId,
        variantId: primaryVariantId,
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
    const target = bag[index];
    if (!target) return;
    target.qty += delta;
    const nextQty = target.qty;
    const vid = target.variantId;
    if (target.qty <= 0) {
      bag.splice(index, 1);
    }
    emit();
    if (isLiveStore() && vid) {
      void serverMutateCart('set', vid, Math.max(0, nextQty));
    }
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
    syncStoreUI(getState());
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
          return;
        }
        if (isLiveStore()) {
          closeDrawers();
          const isSignedIn = Boolean(
            serverState.signedIn || (global.__SITE_AUTH__ && global.__SITE_AUTH__.signedIn)
          );
          if (isSignedIn) {
            global.location.assign('/checkout');
          } else if (typeof global.openSiteAuthModal === 'function') {
            global.openSiteAuthModal({
              tab: 'login',
              next: '/checkout',
              banner: 'Sign in or create an account to continue to Checkout — your bag stays saved.'
            });
          } else {
            global.location.assign('/account/login?next=%2Fcheckout');
          }
        } else {
          showToast('Demo showcase — no payment is processed');
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeDrawers();
    });

    global.addEventListener('site-auth:changed', (event) => {
      const detail = event && event.detail ? event.detail : null;
      if (detail && typeof detail === 'object') {
        serverState.loaded = true;
        serverState.isStore = true;
        serverState.signedIn = Boolean(detail.signedIn);
        serverState.customer = detail.customer || null;
        if (detail.cart) serverState.cart = detail.cart;
      }
      void syncServerCart();
    });

    emit();
    void syncServerCart();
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
