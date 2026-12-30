/* ==========================================================================
   MAIN APPLICATION CONTROLLER
   Coordinates Preloader, Lenis Smooth Scroll, GSAP ScrollTrigger,
   Hero Carousel, Story Hotspots, The Wall, Build-a-Box, The Rack Physics,
   Modals, Q&A, and First Dibs Form.
   ========================================================================== */
(function () {
  if (window.__CRUNCH_LAB_BOOTED__) return;
  window.__CRUNCH_LAB_BOOTED__ = true;

  const FLAVORS = window.LAYS_FLAVORS || [];
  const CHAPTERS = window.STORY_CHAPTERS || [];
  const N = FLAVORS.length;
  if (!N) return;

  let activeFlavorIdx = window.DEFAULT_FLAVOR_INDEX ?? 0;
  let autoplayEnabled = true;
  let autoplayTimer = null;
  let isZoomMode = false;
  let currentChapter = -1;
  let lenis = null;

  // Build-a-Box state (up to 3 flavor indices)
  const boxItems = [];

  // DOM References
  const body = document.body;
  const preloader = document.getElementById('preloader');
  const preloaderPct = document.getElementById('preloader-pct');
  const preloaderBarFill = document.getElementById('preloader-bar-fill');
  const canvasEl = document.getElementById('experience-canvas');

  const heroTitleEl = document.getElementById('hero-flavor-title');
  const heroNoteEl = document.getElementById('hero-flavor-note');
  const heroBigIdxEl = document.getElementById('hero-big-index');
  const heroStageHit = document.getElementById('hero-stage-hit');
  const heroZoomExit = document.getElementById('hero-zoom-exit');
  const autoplayBtn = document.getElementById('hero-autoplay');
  const autoplayIcon = document.getElementById('autoplay-icon');

  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  const serverStoreState = {
    loaded: false,
    isStore: false,
    signedIn: false,
    customer: null
  };

  function isPreviewMode() {
    return Boolean(window.__THEME_DATA__ && window.__THEME_DATA__.preview === true);
  }

  function isLiveLaysStore() {
    if (isPreviewMode()) return false;
    if (serverStoreState.loaded) return Boolean(serverStoreState.isStore);
    const db = window.__THEME_DATA__;
    return Boolean(db && db.site && db.site.type === 'ecommerce' && FLAVORS.some((f) => f && f.variantId));
  }

  function syncLaysStoreHeader() {
    const acctPill = document.getElementById('lays-account-pill');
    const live = isLiveLaysStore();
    if (acctPill) {
      acctPill.hidden = !live;
      if (live) {
        const isSignedIn = Boolean(
          serverStoreState.signedIn || (window.__SITE_AUTH__ && window.__SITE_AUTH__.signedIn)
        );
        const cust = serverStoreState.customer || (window.__SITE_AUTH__ && window.__SITE_AUTH__.customer) || null;
        if (isSignedIn && cust && cust.name) {
          const cleanName = String(cust.name).trim();
          const initial = cleanName.charAt(0).toUpperCase() || 'A';
          acctPill.href = '/account';
          acctPill.textContent = initial;
          acctPill.classList.add('is-avatar');
          acctPill.title = 'My Account (' + cleanName + ')';
          acctPill.setAttribute('aria-label', 'My Account (' + cleanName + ')');
        } else {
          acctPill.href = '/account/login';
          acctPill.textContent = 'Sign in';
          acctPill.classList.remove('is-avatar');
          acctPill.title = 'Sign in';
        }
      }
    }
    const disclaimerEl = document.querySelector('.box-disclaimer');
    if (disclaimerEl && live) {
      disclaimerEl.textContent = 'REAL STORE CHECKOUT — COD & ONLINE GATEWAYS';
    }
  }

  function refreshLaysStoreSession() {
    syncLaysStoreHeader();
    if (isPreviewMode() || typeof window.fetch !== 'function') return Promise.resolve(null);
    return window
      .fetch('/api/site/cart', { method: 'GET', credentials: 'same-origin', cache: 'no-store' })
      .then((res) => res.json().catch(() => null))
      .then((body) => {
        if (body && body.ok && body.data) {
          serverStoreState.loaded = true;
          serverStoreState.isStore = Boolean(body.data.isStore);
          serverStoreState.signedIn = Boolean(body.data.signedIn);
          serverStoreState.customer = body.data.customer || null;
          syncLaysStoreHeader();
          return body.data;
        }
        return null;
      })
      .catch(() => null);
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2300);
  }

  /* ========================================================================
     1. PRELOADER DECORATION
     ======================================================================== */
  function seedPreloaderDecor() {
    const storm = document.getElementById('preloader-storm');
    if (storm) {
      for (let i = 0; i < 18; i++) {
        const chip = document.createElement('span');
        chip.className = 'storm-chip-dot';
        chip.style.setProperty('--dur', (2.6 + Math.random() * 2.4).toFixed(2) + 's');
        chip.style.setProperty('--y0', (10 + Math.random() * 80).toFixed(1) + 'vh');
        chip.style.setProperty('--y1', (10 + Math.random() * 80).toFixed(1) + 'vh');
        chip.style.setProperty('--sc', (0.45 + Math.random() * 0.75).toFixed(2));
        chip.style.animationDelay = (-Math.random() * 3).toFixed(2) + 's';
        storm.appendChild(chip);
      }
    }

    const seasoning = document.getElementById('preloader-seasoning');
    if (seasoning) {
      const colors = ['#E11D48', '#16A34A', '#F97316', '#FFFFFF', '#991B1B'];
      for (let i = 0; i < 28; i++) {
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('cx', String(45 + Math.random() * 90));
        dot.setAttribute('cy', String(34 + Math.random() * 72));
        dot.setAttribute('r', (1.2 + Math.random() * 2.1).toFixed(1));
        dot.setAttribute('fill', colors[i % colors.length]);
        dot.setAttribute('opacity', '0.85');
        seasoning.appendChild(dot);
      }
    }
  }

  /* ========================================================================
     2. HERO THEME & CAROUSEL CONTROLS
     ======================================================================== */
  function applyFlavorTheme(flavor, animateTitle) {
    const root = document.documentElement;
    root.style.setProperty('--flavor-color', flavor.color);
    root.style.setProperty('--flavor-deep', flavor.deep);
    root.style.setProperty('--flavor-glow', flavor.glow);
    root.style.setProperty('--flavor-ink', flavor.ink);

    if (heroBigIdxEl) heroBigIdxEl.textContent = flavor.index;
    if (heroNoteEl) heroNoteEl.textContent = flavor.note;

    if (heroTitleEl) {
      heroTitleEl.innerHTML = flavor.lines.map((l) => `<span>${l}</span>`).join('');
      if (animateTitle && window.gsap) {
        window.gsap.fromTo(
          heroTitleEl.querySelectorAll('span'),
          { y: 24, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.48, stagger: 0.06, ease: 'power3.out' }
        );
      }
    }
  }

  function goToFlavor(idx, animate = true) {
    activeFlavorIdx = ((idx % N) + N) % N;
    const fl = FLAVORS[activeFlavorIdx];
    window.CrunchScene.setFlavor(activeFlavorIdx, !animate);
    applyFlavorTheme(fl, animate);
    window.CrunchAudio.playTick();
  }

  function startAutoplay() {
    clearInterval(autoplayTimer);
    if (!autoplayEnabled || !heroStageHit) return;
    autoplayTimer = setInterval(() => {
      if (!isZoomMode && window.scrollY < window.innerHeight * 0.45) {
        goToFlavor(activeFlavorIdx + 1, true);
      }
    }, 4200);
  }

  function toggleAutoplay() {
    if (!autoplayBtn || !autoplayIcon) return;
    autoplayEnabled = !autoplayEnabled;
    autoplayBtn.setAttribute('aria-pressed', String(autoplayEnabled));
    autoplayIcon.innerHTML = autoplayEnabled
      ? '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>'
      : '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><polygon points="7,5 19,12 7,19"/></svg>';
    if (autoplayEnabled) startAutoplay();
    else clearInterval(autoplayTimer);
  }

  function setZoomState(state) {
    isZoomMode = state;
    window.CrunchScene.setZoomMode(isZoomMode);
    if (heroZoomExit) heroZoomExit.hidden = !isZoomMode;
    if (isZoomMode && lenis) lenis.stop();
    else if (lenis) lenis.start();
  }

  function initHeroInteractions() {
    if (!heroStageHit) return;
    const prevBtn = document.getElementById('hero-prev');
    const nextBtn = document.getElementById('hero-next');
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        goToFlavor(activeFlavorIdx - 1, true);
        startAutoplay();
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        goToFlavor(activeFlavorIdx + 1, true);
        startAutoplay();
      });
    }
    if (autoplayBtn) autoplayBtn.addEventListener('click', toggleAutoplay);
    if (heroZoomExit) heroZoomExit.addEventListener('click', () => setZoomState(false));

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isZoomMode) setZoomState(false);
      if (window.scrollY < window.innerHeight * 0.5) {
        if (e.key === 'ArrowRight') { goToFlavor(activeFlavorIdx + 1, true); startAutoplay(); }
        if (e.key === 'ArrowLeft') { goToFlavor(activeFlavorIdx - 1, true); startAutoplay(); }
      }
    });

    // Pointer drag-to-browse + click bag to focus/zoom
    let downX = 0, downY = 0, lastX = 0, lastY = 0, dragging = false, moved = false;

    heroStageHit.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      moved = false;
      downX = lastX = e.clientX;
      downY = lastY = e.clientY;
      try { heroStageHit.setPointerCapture(e.pointerId); } catch (_) {}
    });

    heroStageHit.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) moved = true;

      if (isZoomMode) {
        window.CrunchScene.addZoomRotation(dx, dy);
      } else if (Math.abs(e.clientX - downX) > 48) {
        const dir = e.clientX - downX > 0 ? -1 : 1;
        goToFlavor(activeFlavorIdx + dir, true);
        downX = e.clientX;
        startAutoplay();
      }
    });

    heroStageHit.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      if (!moved) {
        const hitIdx = window.CrunchScene.pickBagAtScreenPoint(e.clientX, e.clientY);
        if (hitIdx !== null) {
          if (hitIdx === activeFlavorIdx) {
            setZoomState(!isZoomMode);
            window.CrunchAudio.playPop();
          } else {
            goToFlavor(hitIdx, true);
            startAutoplay();
          }
        } else if (isZoomMode) {
          setZoomState(false);
        }
      }
    });
  }

  /* ========================================================================
     3. STORY SECTION & HOTSPOT PROJECTION
     ======================================================================== */
  const storyWireNum = document.getElementById('story-wireframe-num');
  const storyBadgeNum = document.getElementById('story-badge-num');
  const storyTrackFill = document.getElementById('story-track-fill');
  const storyEyebrow = document.getElementById('story-eyebrow');
  const storyHeadline = document.getElementById('story-headline');
  const storyBody = document.getElementById('story-body');
  const scanMain = document.getElementById('scan-label-main');
  const scanSub = document.getElementById('scan-label-sub');
  const railNodes = Array.from(document.querySelectorAll('.rail-node'));
  const mobileStoryBtns = Array.from(document.querySelectorAll('.m-ch-btn'));
  const hotspotEls = Array.from(document.querySelectorAll('.hotspot-item'));

  function setStoryChapterUI(idx) {
    if (idx === currentChapter || !CHAPTERS[idx]) return;
    currentChapter = idx;
    const ch = CHAPTERS[idx];

    storyWireNum.textContent = ch.wireframe;
    storyBadgeNum.textContent = ch.num;
    storyTrackFill.style.width = ((idx + 1) / Math.max(1, CHAPTERS.length)) * 100 + '%';
    storyEyebrow.textContent = ch.eyebrow;
    storyHeadline.innerHTML = ch.headline.map((l) => `<span>${l}</span>`).join('');
    storyBody.textContent = ch.body;
    scanMain.textContent = ch.scanMain;
    scanSub.textContent = ch.scanSub;

    railNodes.forEach((n, i) => n.classList.toggle('is-active', i === idx));
    mobileStoryBtns.forEach((b, i) => b.classList.toggle('is-active', i === idx));
  }

  function initStoryRail() {
    const storySec = document.getElementById('inside');
    if (!storySec) return;
    function jumpToChapter(idx) {
      const rect = storySec.getBoundingClientRect();
      const absTop = window.scrollY + rect.top;
      const travel = storySec.offsetHeight - window.innerHeight;
      const targetY = absTop + travel * ((idx + 0.15) / 4);
      if (lenis) lenis.scrollTo(targetY, { duration: 1.05 });
      else window.scrollTo({ top: targetY, behavior: 'smooth' });
      window.CrunchAudio.playTick();
    }

    railNodes.forEach((btn, idx) => btn.addEventListener('click', () => jumpToChapter(idx)));
    mobileStoryBtns.forEach((btn, idx) => btn.addEventListener('click', () => jumpToChapter(idx)));

    window.CrunchScene.onHotspotsUpdate((chIdx, projected) => {
      setStoryChapterUI(chIdx);
      projected.forEach((pt, i) => {
        const el = hotspotEls[i];
        if (!el) return;
        el.querySelector('.hotspot-title').textContent = pt.title;
        el.querySelector('.hotspot-desc').textContent = pt.desc;
        // Offset anchor cleanly for left vs right side cards
        const offsetX = i === 0 ? -5 : -el.offsetWidth + 5;
        el.style.transform = `translate3d(${(pt.x + offsetX).toFixed(1)}px, ${(pt.y - el.offsetHeight / 2).toFixed(1)}px, 0)`;
      });
    });
  }

  /* ========================================================================
     4. THE WALL (#shop) & BUILD-A-BOX (#box)
     ======================================================================== */
  function updateBasketUI() {
    // Update Header Dots
    const dots = document.querySelectorAll('#header-basket-dots .b-dot');
    dots.forEach((d, i) => {
      if (boxItems[i] !== undefined) {
        const fl = FLAVORS[boxItems[i]];
        d.classList.add('is-filled');
        d.style.backgroundColor = fl.glow;
      } else {
        d.classList.remove('is-filled');
        d.style.backgroundColor = '';
      }
    });

    const basketPill = document.getElementById('basket-pill');
    if (basketPill) basketPill.setAttribute('aria-label', `Build-a-Box Basket (${boxItems.length} of 3)`);

    // Update Wall badges
    document.querySelectorAll('.wall-add-btn').forEach((btn, i) => {
      const count = boxItems.filter((x) => x === i).length;
      if (count > 0) {
        btn.classList.add('is-in-box');
        btn.textContent = String(count);
      } else {
        btn.classList.remove('is-in-box');
        btn.textContent = '+';
      }
    });

    // Update Picker tiles
    document.querySelectorAll('.picker-tile').forEach((tile, i) => {
      const count = boxItems.filter((x) => x === i).length;
      tile.classList.toggle('is-selected', count > 0);
      tile.querySelector('.picker-count-badge').textContent = count > 0 ? String(count) : '+';
    });

    // Update 3-Slot Tray
    const slotEls = document.querySelectorAll('#tray-slots .tray-slot');
    // Visual order puts item 1 center, item 0 left, item 2 right once filled
    slotEls.forEach((slotEl, slotIdx) => {
      const flavorIdx = boxItems[slotIdx];
      if (flavorIdx === undefined) {
        slotEl.classList.add('is-empty');
        slotEl.innerHTML = `<div class="slot-placeholder"><span class="mono-label">0${slotIdx + 1}</span><small>DROP FLAVOR</small></div>`;
      } else {
        const fl = FLAVORS[flavorIdx];
        const snap = window.CrunchScene.getSnapshot(flavorIdx);
        slotEl.classList.remove('is-empty');
        slotEl.innerHTML = `
          <div class="tray-bag-wrap">
            <img src="${snap}" alt="${fl.name}" />
            <button class="tray-remove-btn" type="button" data-slot="${slotIdx}" aria-label="Remove ${fl.name}">&times;</button>
          </div>
        `;
      }
    });

    slotEls.forEach((slotEl) => {
      const rm = slotEl.querySelector('.tray-remove-btn');
      if (rm) {
        rm.addEventListener('click', () => {
          const s = Number(rm.dataset.slot);
          boxItems.splice(s, 1);
          window.CrunchAudio.playTick();
          updateBasketUI();
        });
      }
    });

    // Pricing CTA
    const checkoutBtn = document.getElementById('box-checkout-btn');
    const checkoutLabel = document.getElementById('checkout-label');
    const checkoutCompare = document.getElementById('checkout-compare');
    const checkoutPrice = document.getElementById('checkout-price');
    const sym = window.LAYS_CURRENCY_SYMBOL || '$';

    if (checkoutBtn && checkoutLabel && checkoutCompare && checkoutPrice) {
      const subtotal = boxItems.reduce((sum, fi) => sum + (Number(FLAVORS[fi] && FLAVORS[fi].price) || 2.49), 0);
      if (boxItems.length === 3) {
        const discount = Number((subtotal * 0.2).toFixed(2));
        const bundlePrice = Math.max(0, subtotal - discount);
        checkoutBtn.disabled = false;
        checkoutLabel.textContent = 'ADD TO BASKET';
        checkoutCompare.style.display = 'inline';
        checkoutCompare.textContent = sym + subtotal.toFixed(2);
        checkoutPrice.textContent = sym + bundlePrice.toFixed(2);
      } else {
        checkoutBtn.disabled = true;
        checkoutLabel.textContent = `PICK ${3 - boxItems.length} MORE`;
        checkoutCompare.style.display = 'none';
        checkoutPrice.textContent = sym + subtotal.toFixed(2);
      }
    }
  }

  function addFlavorToBox(flavorIdx) {
    if (boxItems.length >= 3) {
      showToast('3-Pack tray is full! Remove a bag or checkout.');
      document.getElementById('box').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    boxItems.push(flavorIdx);
    window.CrunchAudio.playPop();
    updateBasketUI();
    showToast(`Added ${FLAVORS[flavorIdx].name} (${boxItems.length}/3)`);
  }

  function buildWallAndBox() {
    const wallGrid = document.getElementById('wall-grid');
    const pickerGrid = document.getElementById('box-picker-grid');
    if (!wallGrid && !pickerGrid) return;

    FLAVORS.forEach((fl, i) => {
      const snap = window.CrunchScene.getSnapshot(i);

      if (wallGrid) {
        // 1. Wall Card
        const card = document.createElement('article');
        card.className = 'wall-card';
        card.style.setProperty('--card-bg', fl.color);
        card.style.setProperty('--card-ink', fl.cardInk);
        card.style.setProperty('--card-stitch', fl.stitch);
        card.innerHTML = `
          <h3 class="wall-card-title">${fl.lines.join('<br>')}</h3>
          <div class="wall-card-stage">
            <div class="wall-card-ingredient">${window.PackTextures.getIngredientSvg(fl.ingredientType)}</div>
            <img class="wall-card-bag" src="${snap}" alt="${fl.name} bag" loading="lazy" />
          </div>
          <button class="wall-add-btn" type="button" aria-label="Add ${fl.name} to 3-pack">+</button>
        `;

        // 3D Tilt on pointermove (desktop/mouse only)
        card.addEventListener('pointermove', (e) => {
          if (e.pointerType === 'touch') return;
          const r = card.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width - 0.5) * 2;
          const py = ((e.clientY - r.top) / r.height - 0.5) * 2;
          card.style.transform = `perspective(850px) rotateY(${(px * 7).toFixed(2)}deg) rotateX(${(-py * 7).toFixed(2)}deg) translateY(-4px)`;
        });
        card.addEventListener('pointerleave', () => {
          card.style.transform = '';
        });

        // Poke bag physics on click
        card.addEventListener('click', (e) => {
          if (e.target.closest('.wall-add-btn')) return;
          card.classList.remove('is-poked');
          void card.offsetWidth;
          card.classList.add('is-poked');
          window.CrunchAudio.playCrunch();
          setTimeout(() => card.classList.remove('is-poked'), 280);
        });

        card.querySelector('.wall-add-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          addFlavorToBox(i);
        });

        wallGrid.appendChild(card);
      }

      if (pickerGrid) {
        // 2. Build-a-Box Mini Picker Tile
        const tile = document.createElement('div');
        tile.className = 'picker-tile';
        tile.draggable = true;
        tile.style.setProperty('--tile-bg', fl.color);
        tile.innerHTML = `
          <div class="picker-label">${fl.lines.join('<br>')}</div>
          <div class="picker-swatch">
            <img src="${snap}" alt="${fl.name}" />
            <span class="picker-count-badge">+</span>
          </div>
        `;

        tile.addEventListener('click', () => addFlavorToBox(i));
        tile.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/plain', String(i));
        });
        pickerGrid.appendChild(tile);
      }
    });

    // Dropzone handling
    const dropzone = document.getElementById('box-tray-dropzone');
    if (dropzone) {
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('is-drag-over');
      });
      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-drag-over'));
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('is-drag-over');
        const idx = Number(e.dataTransfer.getData('text/plain'));
        if (!Number.isNaN(idx)) addFlavorToBox(idx);
      });
    }

    // Pre-populate 0 bags (or keep empty ready to build — user can tap from Wall or Picker)
    updateBasketUI();
  }

  /* ========================================================================
     5. THE RACK (#range) — Physics Rail + Pendulum Swing + Vernier Ruler
     ======================================================================== */
  function buildTheRack() {
    const track = document.getElementById('rack-track');
    const viewport = document.getElementById('rack-viewport');
    const ticksWrap = document.getElementById('rack-ruler-ticks');
    const ruler = document.getElementById('rack-ruler');
    const needle = document.getElementById('rack-ruler-needle');
    const counter = document.getElementById('rack-counter');
    if (!track || !viewport || !ticksWrap || !ruler || !needle || !counter) return;
    const totalStr = String(N).padStart(2, '0');
    const rackKicker = document.getElementById('rack-kicker');
    if (rackKicker) rackKicker.textContent = `THE RACK — ${totalStr} FLAVORS`;

    let rackPos = 2.0; // start near 03 BARBECUE like Screenshot 6
    let rackTarget = 2.0;
    let lastRackPos = rackPos;

    const swingAngles = new Array(N).fill(0);
    const swingVels = new Array(N).fill(0);
    const itemEls = [];
    const swingEls = [];
    const getItemW = () => (itemEls[0] && itemEls[0].offsetWidth) || 240;

    FLAVORS.forEach((fl, i) => {
      const snap = window.CrunchScene.getSnapshot(i);
      const item = document.createElement('div');
      item.className = 'rack-item';
      item.innerHTML = `
        <div class="rack-hook-assembly">
          <div class="rack-hook-wire"></div>
          <div class="rack-clip"></div>
        </div>
        <div class="rack-hang-tag" style="--tag-accent: ${fl.color}">
          <span>${fl.index}</span>
          <div class="rack-hang-bar"></div>
        </div>
        <div class="rack-bag-swing" title="Tap to spin on hook">
          <img class="rack-bag-img" src="${snap}" alt="${fl.name}" draggable="false" />
        </div>
        <div class="rack-item-meta">
          <div class="rack-item-idx mono-label">${fl.index} / ${String(N).padStart(2, '0')}</div>
          <div class="rack-item-name">${fl.name}</div>
          <button class="taste-btn" type="button">TASTE IT &rarr;</button>
        </div>
      `;

      const swingEl = item.querySelector('.rack-bag-swing');
      swingEl.addEventListener('pointerenter', (e) => {
        const dir = (e.movementX || 2) >= 0 ? 1 : -1;
        swingVels[i] += dir * 65;
      });
      swingEl.addEventListener('click', () => {
        if (rackMoved) return;
        swingEl.classList.remove('is-spinning');
        void swingEl.offsetWidth;
        swingEl.classList.add('is-spinning');
        window.CrunchAudio.playClink();
        setTimeout(() => swingEl.classList.remove('is-spinning'), 600);
      });

      item.querySelector('.taste-btn').addEventListener('click', () => openTasteModal(i));

      track.appendChild(item);
      itemEls.push(item);
      swingEls.push(swingEl);
    });

    // Build Vernier Ruler Ticks (4 subdivisions between each major flavor tick)
    const subTicks = 4;
    const totalTicks = (N - 1) * subTicks + 1;
    for (let t = 0; t < totalTicks; t++) {
      const tick = document.createElement('span');
      const isMajor = t % subTicks === 0;
      tick.className = 'ruler-tick' + (isMajor ? ' is-major' : '');
      if (isMajor) {
        const flNum = Math.floor(t / subTicks) + 1;
        tick.setAttribute('data-num', String(flNum).padStart(2, '0'));
      }
      ticksWrap.appendChild(tick);
    }

    // Dragging Rail
    let draggingRail = false, railStartX = 0, railStartTarget = 0, rackMoved = false;
    viewport.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('.taste-btn')) return;
      draggingRail = true;
      rackMoved = false;
      railStartX = e.clientX;
      railStartTarget = rackTarget;
      try { viewport.setPointerCapture(e.pointerId); } catch (_) {}
    });
    viewport.addEventListener('pointermove', (e) => {
      if (!draggingRail) return;
      const dx = e.clientX - railStartX;
      if (Math.abs(dx) > 6) rackMoved = true;
      rackTarget = Math.max(0, Math.min(N - 1, railStartTarget - dx / getItemW()));
    });
    viewport.addEventListener('pointerup', () => {
      draggingRail = false;
      rackTarget = Math.round(rackTarget * 2) / 2;
      setTimeout(() => { rackMoved = false; }, 50);
    });

    // Dragging Vernier Ruler Scrubber
    let draggingRuler = false;
    function scrubFromClientX(cx) {
      const rect = ruler.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (cx - rect.left) / rect.width));
      rackTarget = frac * (N - 1);
    }
    ruler.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      draggingRuler = true;
      try { ruler.setPointerCapture(e.pointerId); } catch (_) {}
      scrubFromClientX(e.clientX);
    });
    ruler.addEventListener('pointermove', (e) => {
      if (draggingRuler) scrubFromClientX(e.clientX);
    });
    ruler.addEventListener('pointerup', () => {
      draggingRuler = false;
      rackTarget = Math.round(rackTarget);
    });

    ruler.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') rackTarget = Math.min(N - 1, Math.round(rackTarget) + 1);
      if (e.key === 'ArrowLeft') rackTarget = Math.max(0, Math.round(rackTarget) - 1);
    });

    // Physics Animation Loop for Rack
    function tickRack() {
      requestAnimationFrame(tickRack);
      rackPos += (rackTarget - rackPos) * 0.12;
      const railVel = (rackPos - lastRackPos) * 60;
      lastRackPos = rackPos;

      const itemW = getItemW();
      const centerOffset = viewport.clientWidth * 0.5 - itemW * 0.5 - rackPos * itemW;
      track.style.transform = `translate3d(${centerOffset.toFixed(1)}px, 0, 0)`;

      const activeRound = Math.round(rackPos);
      counter.textContent = `${String(activeRound + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')}`;
      ruler.setAttribute('aria-valuenow', String(activeRound + 1));
      needle.style.left = `${(rackPos / (N - 1)) * 100}%`;

      for (let i = 0; i < N; i++) {
        // Spring-damped pendulum physics driven by rail velocity & cursor sweeps
        const force = -28 * swingAngles[i] - 4.8 * swingVels[i] + railVel * 1.4;
        swingVels[i] += force * 0.016;
        swingAngles[i] += swingVels[i] * 0.016;
        const clamped = Math.max(-22, Math.min(22, swingAngles[i]));
        swingEls[i].style.transform = `rotate(${clamped.toFixed(2)}deg)`;

        const dist = Math.abs(i - rackPos);
        itemEls[i].classList.toggle('is-dim', dist > 1.25);
      }
    }
    requestAnimationFrame(tickRack);
  }

  /* ========================================================================
     6. MODALS (Taste Profile & Checkout Summary) & JOIN FORM
     ======================================================================== */
  let modalFlavorIdx = 0;
  const tasteModal = document.getElementById('taste-modal');
  const checkoutModal = document.getElementById('checkout-modal');

  function openTasteModal(idx) {
    modalFlavorIdx = idx;
    const fl = FLAVORS[idx];
    document.getElementById('taste-modal-visual').style.setProperty('--modal-accent', fl.color);
    document.getElementById('taste-modal-img').src = window.CrunchScene.getSnapshot(idx);
    document.getElementById('taste-modal-index').textContent = `${fl.index} / ${String(N).padStart(2, '0')}`;
    document.getElementById('taste-modal-title').textContent = fl.name;
    document.getElementById('taste-modal-desc').textContent = fl.description;

    const metersWrap = document.getElementById('taste-meters');
    metersWrap.innerHTML = Object.entries(fl.meters).map(([k, val]) => `
      <div class="meter-row">
        <span>${k.toUpperCase()}</span>
        <div class="meter-track"><div class="meter-fill" style="width:${val}%"></div></div>
        <span>${val}</span>
      </div>
    `).join('');

    tasteModal.hidden = false;
    window.CrunchAudio.playPop();
  }

  function initModalsAndForms() {
    if (tasteModal) {
      document.getElementById('taste-modal-close')?.addEventListener('click', () => (tasteModal.hidden = true));
      tasteModal.addEventListener('click', (e) => {
        if (e.target === tasteModal) tasteModal.hidden = true;
      });
      document.getElementById('taste-add-box')?.addEventListener('click', () => {
        addFlavorToBox(modalFlavorIdx);
        tasteModal.hidden = true;
      });
      document.getElementById('taste-focus-hero')?.addEventListener('click', () => {
        tasteModal.hidden = true;
        goToFlavor(modalFlavorIdx, true);
        if (lenis) lenis.scrollTo(0, { duration: 1.1 });
        else window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    // Checkout Modal or Live Store /checkout
    const checkoutTrigger = document.getElementById('box-checkout-btn');
    if (checkoutTrigger) {
      checkoutTrigger.addEventListener('click', async () => {
        if (boxItems.length < 3) return;
        const flavorIds = boxItems.map((fi) => FLAVORS[fi] && FLAVORS[fi].variantId).filter(Boolean);
        if (isLiveLaysStore() && flavorIds.length > 0) {
          const labelEl = document.getElementById('checkout-label');
          const prevLabel = labelEl ? labelEl.textContent : 'ADD TO BASKET';
          checkoutTrigger.disabled = true;
          if (labelEl) labelEl.textContent = 'SAVING PACK...';

          const grouped = new Map();
          flavorIds.forEach((vid) => grouped.set(vid, (grouped.get(vid) || 0) + 1));

          let lastData = null;
          let failedMsg = '';
          for (const [vid, qty] of grouped.entries()) {
            try {
              const res = await window.fetch('/api/site/cart', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'add', variantId: vid, quantity: qty })
              });
              const json = await res.json().catch(() => null);
              if (!res.ok || !json || !json.ok) {
                failedMsg = (json && json.error && json.error.message) || 'Could not add bundle to cart.';
                break;
              }
              lastData = json.data;
            } catch {
              failedMsg = 'Connection error. Please try again.';
              break;
            }
          }

          checkoutTrigger.disabled = false;
          if (labelEl) labelEl.textContent = prevLabel;
          if (failedMsg) {
            showToast(failedMsg);
            return;
          }

          window.CrunchAudio.playCrunch();
          const isSignedIn = Boolean(
            (lastData && lastData.signedIn) ||
              serverStoreState.signedIn ||
              (window.__SITE_AUTH__ && window.__SITE_AUTH__.signedIn)
          );
          if (isSignedIn) {
            window.location.assign('/checkout');
          } else if (typeof window.openSiteAuthModal === 'function') {
            window.openSiteAuthModal({
              tab: 'login',
              next: '/checkout',
              banner: 'Sign in or create an account to checkout your 3-Pack — items are saved in your cart.'
            });
          } else {
            window.location.assign('/account/login?next=%2Fcheckout');
          }
          return;
        }

        if (checkoutModal) {
          const wrap = document.getElementById('checkout-summary-bags');
          if (wrap) {
            wrap.innerHTML = boxItems.map((fi) => `<img src="${window.CrunchScene.getSnapshot(fi)}" alt="${FLAVORS[fi].name}" />`).join('');
          }
          checkoutModal.hidden = false;
          window.CrunchAudio.playCrunch();
        }
      });
    }

    if (checkoutModal) {
      document.getElementById('checkout-modal-close')?.addEventListener('click', () => (checkoutModal.hidden = true));
      document.getElementById('checkout-done-btn')?.addEventListener('click', () => (checkoutModal.hidden = true));
      document.getElementById('checkout-clear-btn')?.addEventListener('click', () => {
        boxItems.length = 0;
        updateBasketUI();
        checkoutModal.hidden = true;
        showToast('Tray reset — pick 3 fresh flavors!');
      });
    }

    // Audio Toggle
    const audioBtn = document.getElementById('audio-toggle');
    if (audioBtn) {
      audioBtn.addEventListener('click', () => {
        const on = window.CrunchAudio.toggle();
        audioBtn.classList.toggle('is-on', on);
        audioBtn.setAttribute('aria-pressed', String(on));
        const lbl = audioBtn.querySelector('.audio-label');
        if (lbl) lbl.textContent = on ? 'ON' : 'OFF';
        showToast(on ? 'Crunch FX enabled' : 'Crunch FX muted');
      });
    }

    // First Dibs Form
    const joinForm = document.getElementById('join-form');
    const joinFeedback = document.getElementById('join-feedback');
    if (joinForm && joinFeedback) {
      joinForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const emailInput = document.getElementById('join-email');
        const email = emailInput ? emailInput.value.trim() : '';
        if (!email || !email.includes('@')) {
          joinFeedback.textContent = 'ENTER A VALID EMAIL ADDRESS FOR DROP ALERTS.';
          return;
        }
        joinFeedback.textContent = `LOCKED IN — ${email.toUpperCase()} IS ON THE FIRST DIBS LIST.`;
        joinForm.reset();
        window.CrunchAudio.playPop();
        showToast('First dibs spot reserved!');
      });
    }
  }

  /* ========================================================================
     7. SCROLL CHOREOGRAPHY (Lenis + GSAP ScrollTrigger)
     ======================================================================== */
  function sectionFromHref(link) {
    const href = link.getAttribute('href') || '';
    const hashIdx = href.indexOf('#');
    if (hashIdx >= 0) return href.slice(hashIdx + 1);
    return link.dataset.section || '';
  }

  function initScrollPipeline() {
    if (window.Lenis) {
      lenis = new window.Lenis({
        duration: 1.15,
        smoothWheel: true,
        touchMultiplier: 1.5
      });
      if (preloader) lenis.stop();
    }

    if (window.gsap && window.ScrollTrigger) {
      window.gsap.registerPlugin(window.ScrollTrigger);
      if (lenis) {
        lenis.on('scroll', window.ScrollTrigger.update);
        window.gsap.ticker.add((time) => lenis.raf(time * 1000));
        window.gsap.ticker.lagSmoothing(0);
      }
    } else if (lenis) {
      function raf(t) { lenis.raf(t); requestAnimationFrame(raf); }
      requestAnimationFrame(raf);
    }

    // Smooth nav anchor links + sync mobile menu drawer from primary nav
    const navLinks = Array.from(document.querySelectorAll('.nav-link'));
    const mobileList = document.querySelector('#mobile-nav-drawer .mobile-nav-list');
    if (mobileList && navLinks.length > 0) {
      mobileList.innerHTML = navLinks
        .map((link, idx) => {
          const href = link.getAttribute('href') || '#';
          const sec = sectionFromHref(link);
          const num = String(idx + 1).padStart(2, '0');
          const active = link.classList.contains('is-active') ? ' is-active' : '';
          return `<a href="${href}" class="mobile-nav-link${active}" data-section="${sec}"><span>${num}</span> ${link.textContent.trim()}</a>`;
        })
        .join('');
    }
    const mobileNavLinks = Array.from(document.querySelectorAll('.mobile-nav-link'));
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const mobileDrawer = document.getElementById('mobile-nav-drawer');

    function setMobileMenu(open) {
      if (!mobileDrawer || !mobileMenuBtn) return;
      mobileDrawer.hidden = !open;
      mobileMenuBtn.setAttribute('aria-expanded', String(open));
    }

    if (mobileMenuBtn && mobileDrawer) {
      mobileMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setMobileMenu(mobileDrawer.hidden);
      });

      document.addEventListener('click', (e) => {
        if (!mobileDrawer.hidden && !e.target.closest('#mobile-nav-drawer') && !e.target.closest('#mobile-menu-btn')) {
          setMobileMenu(false);
        }
      });

      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !mobileDrawer.hidden) setMobileMenu(false);
      });
    }

    document.querySelectorAll('a[href^="#"], a[href^="/#"]').forEach((anchor) => {
      anchor.addEventListener('click', (e) => {
        const rawHref = anchor.getAttribute('href') || '';
        const hashIdx = rawHref.indexOf('#');
        if (hashIdx < 0) return;
        const hash = rawHref.slice(hashIdx);
        const target = hash.length > 1 ? document.querySelector(hash) : null;
        if (!target) return;
        e.preventDefault();
        setMobileMenu(false);
        if (isZoomMode) setZoomState(false);
        if (lenis) lenis.scrollTo(target, { duration: 1.1 });
        else target.scrollIntoView({ behavior: 'smooth' });
      });
    });

    // Scroll state dispatcher -> feeds single fixed WebGL canvas + light/dark header theme
    const heroSec = document.getElementById('flavors');
    const storySec = document.getElementById('inside');
    const stormSec = document.getElementById('chip-storm-band');
    const shopSec = document.getElementById('shop');
    const rackSec = document.getElementById('range');
    const qaSec = document.getElementById('qa');
    const joinSec = document.getElementById('join');

    function syncScrollFrame() {
      const y = window.scrollY;
      const vh = window.innerHeight;

      const storyTop = storySec ? storySec.offsetTop : Infinity;
      const storyTravel = storySec ? Math.max(1, storySec.offsetHeight - vh) : 1;
      const storyProg = storySec ? Math.max(0, Math.min(1, (y - storyTop) / storyTravel)) : 0;
      const storyBlend = storySec ? Math.max(0, Math.min(1, (y - (storyTop - vh * 0.72)) / (vh * 0.65))) : 0;

      const stormTop = stormSec ? stormSec.offsetTop : Infinity;
      const stormH = stormSec ? Math.max(1, stormSec.offsetHeight) : 1;
      const stormProg = stormSec ? Math.max(0, Math.min(1, (y + vh * 0.65 - stormTop) / (stormH + vh * 0.6))) : 0;

      const shopTop = shopSec ? shopSec.offsetTop : Infinity;
      let visibleWeight = 1;
      if (!heroSec && !storySec) {
        visibleWeight = 0;
      } else if (shopSec) {
        visibleWeight = y < shopTop - vh * 0.25 ? 1 : Math.max(0, 1 - (y - (shopTop - vh * 0.25)) / (vh * 0.45));
      }

      window.CrunchScene.updateScrollState({ storyProg, storyBlend, stormProg, visibleWeight });

      // Adaptive light/dark header theme
      const midY = y + 80;
      const joinTop = joinSec ? joinSec.offsetTop : Infinity;
      const hasLight = Boolean(shopSec || rackSec || qaSec);
      const hasDark = Boolean(heroSec || storySec);
      let inLight = false;
      if (!hasDark && hasLight) inLight = true;
      else if (shopSec) inLight = midY >= shopTop - 40 && midY < joinTop - 40;
      body.setAttribute('data-theme', inLight ? 'light' : 'dark');

      // Active Nav Pill
      let activeNav = 'flavors';
      if (joinSec && midY >= joinSec.offsetTop - 160) activeNav = 'join';
      else if (qaSec && midY >= qaSec.offsetTop - 160) activeNav = 'qa';
      else if (rackSec && midY >= rackSec.offsetTop - 160) activeNav = 'range';
      else if (shopSec && midY >= shopTop - 160) activeNav = 'shop';
      else if (storySec && midY >= storyTop - vh * 0.45) activeNav = 'inside';

      navLinks.forEach((l) => l.classList.toggle('is-active', sectionFromHref(l) === activeNav));
      mobileNavLinks.forEach((l) => l.classList.toggle('is-active', sectionFromHref(l) === activeNav));
    }

    window.addEventListener('scroll', syncScrollFrame, { passive: true });
    window.addEventListener('resize', syncScrollFrame);
    syncScrollFrame();
  }

  /* ========================================================================
     8. BOOT ORCHESTRATION
     ======================================================================== */
  function finishPreloader(bootStart) {
    const elapsed = performance.now() - bootStart;
    const minWait = Math.max(0, 750 - elapsed);
    setTimeout(() => {
      if (preloaderPct) preloaderPct.textContent = '100%';
      if (preloaderBarFill) preloaderBarFill.style.width = '100%';
      if (preloader) preloader.classList.add('is-bursting');
      body.classList.remove('is-loading');

      if (lenis) lenis.start();
      if (heroTitleEl && window.gsap) {
        window.gsap.fromTo(
          heroTitleEl.querySelectorAll('span'),
          { y: 36, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.7, stagger: 0.08, ease: 'power3.out', delay: 0.12 }
        );
      }
      startAutoplay();
    }, minWait);
  }

  async function boot() {
    if (preloader && getComputedStyle(preloader).display !== 'none') {
      body.classList.add('is-loading');
    }
    seedPreloaderDecor();
    applyFlavorTheme(FLAVORS[activeFlavorIdx], false);
    const specIdx = typeof window.STORY_FLAVOR_INDEX === 'number' ? window.STORY_FLAVOR_INDEX : activeFlavorIdx;
    const specEl = document.getElementById('story-specimen-name');
    if (specEl && FLAVORS[specIdx]) {
      specEl.textContent = String(FLAVORS[specIdx].name || '').toUpperCase();
    }
    const firstQa = document.querySelector('#qa-list details.qa-item');
    if (firstQa && !document.querySelector('#qa-list details.qa-item[open]')) {
      firstQa.setAttribute('open', '');
    }

    initScrollPipeline();
    initHeroInteractions();
    initStoryRail();
    initModalsAndForms();
    void refreshLaysStoreSession();
    window.addEventListener('site-auth:changed', (event) => {
      const detail = event && event.detail ? event.detail : null;
      if (detail && typeof detail === 'object') {
        serverStoreState.loaded = true;
        serverStoreState.isStore = true;
        serverStoreState.signedIn = Boolean(detail.signedIn);
        serverStoreState.customer = detail.customer || null;
        syncLaysStoreHeader();
      }
    });

    const bootStart = performance.now();
    const safetyTimer = setTimeout(() => {
      if (preloader) preloader.classList.add('is-bursting');
      body.classList.remove('is-loading');
      if (lenis) lenis.start();
    }, 3500);

    try {
      await window.CrunchScene.init(canvasEl, (pct) => {
        const label = String(pct).padStart(2, '0') + '%';
        if (preloaderPct) preloaderPct.textContent = label;
        if (preloaderBarFill) preloaderBarFill.style.width = pct + '%';
      });
    } catch (_) {
      // Fall back gracefully to 2D bag cutouts when WebGL is unavailable
    } finally {
      clearTimeout(safetyTimer);
    }

    buildWallAndBox();
    buildTheRack();
    finishPreloader(bootStart);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
