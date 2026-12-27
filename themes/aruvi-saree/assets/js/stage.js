/**
 * ARUVI — Shared Stage Scheduler (Pseudocode 1, 2, 3)
 * Owns the animation clock, pointer physics, scroll tracking,
 * visibility pausing, idle scene preparation, and adaptive DPR.
 */
(function (global) {
  'use strict';

  const reducedMotion = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const pointer = {
    x: 0.5,
    y: 0.5,
    clientX: global.innerWidth * 0.5,
    clientY: global.innerHeight * 0.5,
    vx: 0,
    vy: 0,
    active: false,
    lastMoveAt: 0
  };

  let lastClientX = pointer.clientX;
  let lastClientY = pointer.clientY;

  function onPointerMove(e) {
    const cx = e.touches ? e.touches[0].clientX : e.clientX;
    const cy = e.touches ? e.touches[0].clientY : e.clientY;
    pointer.vx = Math.max(-60, Math.min(60, cx - lastClientX));
    pointer.vy = Math.max(-60, Math.min(60, cy - lastClientY));
    lastClientX = cx;
    lastClientY = cy;
    pointer.clientX = cx;
    pointer.clientY = cy;
    pointer.x = cx / Math.max(1, global.innerWidth);
    pointer.y = cy / Math.max(1, global.innerHeight);
    pointer.active = true;
    pointer.lastMoveAt = performance.now();
  }

  global.addEventListener('pointermove', onPointerMove, { passive: true });
  global.addEventListener('touchmove', onPointerMove, { passive: true });

  const scenes = [];
  const prepQueue = [];
  let isScrolling = false;
  let scrollTimer = null;
  let rafId = null;
  let lastFrameTs = 0;

  // Adaptive sharpness (Pseudocode 3)
  let qualityScale = 1.0;
  let perfBudgetCounter = 0;
  const MAX_DPR = 1.85;
  const MIN_QUALITY = 0.58;

  function getTargetDPR() {
    const base = Math.min(global.devicePixelRatio || 1, MAX_DPR);
    return Math.max(0.75, base * qualityScale);
  }

  function updateAdaptiveQuality(dtMs) {
    if (dtMs > 20) {
      perfBudgetCounter += 2;
    } else if (dtMs < 13) {
      perfBudgetCounter = Math.max(0, perfBudgetCounter - 0.35);
    }
    if (perfBudgetCounter > 16 && qualityScale > MIN_QUALITY) {
      qualityScale = Math.max(MIN_QUALITY, +(qualityScale - 0.12).toFixed(2));
      perfBudgetCounter = 0;
      resizeAllVisible();
    } else if (perfBudgetCounter === 0 && qualityScale < 1.0 && dtMs < 11) {
      // Gentle step back up when plenty of headroom
      qualityScale = Math.min(1.0, +(qualityScale + 0.04).toFixed(2));
    }
  }

  function resizeAllVisible() {
    const dpr = getTargetDPR();
    for (let i = 0; i < scenes.length; i++) {
      const s = scenes[i];
      if (s.ready && s.visible && typeof s.handler.resize === 'function') {
        s.handler.resize(dpr);
      }
    }
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const s = scenes.find((item) => item.el === entry.target);
        if (!s) continue;
        s.visible = entry.isIntersecting;
        s.ratio = entry.intersectionRatio;
        if (s.visible && !s.ready) {
          prepareScene(s);
        }
        if (s.visible && s.ready && typeof s.handler.onEnter === 'function') {
          s.handler.onEnter();
        }
      }
      ensureLoop();
    },
    { rootMargin: '180px 0px 180px 0px', threshold: [0, 0.05, 0.25, 0.6] }
  );

  function prepareScene(s) {
    if (s.ready || s.preparing) return;
    s.preparing = true;
    try {
      if (typeof s.handler.init === 'function') {
        s.handler.init(getTargetDPR());
      }
      if (typeof s.handler.resize === 'function') {
        s.handler.resize(getTargetDPR());
      }
      s.ready = true;
    } catch (err) {
      console.warn('ARUVIStage scene init fallback:', s.name, err);
      s.failed = true;
    }
    s.preparing = false;
  }

  function scheduleQuietPrep() {
    if (isScrolling || prepQueue.length === 0) return;
    const idleFn = global.requestIdleCallback || function (cb) { return setTimeout(cb, 32); };
    idleFn(() => {
      if (isScrolling) return;
      // Pick the unready scene closest to the viewport center
      const mid = global.innerHeight * 0.5;
      let bestIdx = -1;
      let bestDist = Infinity;
      for (let i = 0; i < prepQueue.length; i++) {
        const item = prepQueue[i];
        if (item.ready || item.failed) {
          prepQueue.splice(i, 1);
          i--;
          continue;
        }
        const rect = item.el.getBoundingClientRect();
        const dist = Math.abs((rect.top + rect.bottom) * 0.5 - mid);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      if (bestIdx !== -1) {
        const next = prepQueue.splice(bestIdx, 1)[0];
        prepareScene(next);
        if (prepQueue.length > 0 && !isScrolling) {
          setTimeout(scheduleQuietPrep, 90);
        }
      }
    });
  }

  global.addEventListener(
    'scroll',
    () => {
      isScrolling = true;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        isScrolling = false;
        scheduleQuietPrep();
      }, 160);
    },
    { passive: true }
  );

  global.addEventListener('resize', () => {
    resizeAllVisible();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else {
      lastFrameTs = performance.now();
      ensureLoop();
    }
  });

  function tick(ts) {
    rafId = null;
    if (document.hidden) return;
    if (!lastFrameTs) lastFrameTs = ts;
    const dtMs = Math.min(48, ts - lastFrameTs);
    const dt = dtMs * 0.001;
    lastFrameTs = ts;

    // Gentle decay on pointer velocity
    pointer.vx *= 0.86;
    pointer.vy *= 0.86;

    let anyActive = false;
    const timeSec = ts * 0.001;
    const vh = global.innerHeight || 900;

    for (let i = 0; i < scenes.length; i++) {
      const s = scenes[i];
      if (!s.visible || !s.ready || s.failed) continue;
      const rect = s.el.getBoundingClientRect();
      // Check strict viewport overlap
      if (rect.bottom < -40 || rect.top > vh + 40) {
        s.visible = false;
        continue;
      }
      anyActive = true;
      const progress = Math.max(0, Math.min(1, (vh - rect.top) / (vh + rect.height)));
      const localPointerX = (pointer.clientX - rect.left) / Math.max(1, rect.width);
      const localPointerY = (pointer.clientY - rect.top) / Math.max(1, rect.height);
      if (typeof s.handler.render === 'function') {
        s.handler.render({
          time: reducedMotion ? 0 : timeSec,
          dt: dt,
          progress: progress,
          rect: rect,
          dpr: getTargetDPR(),
          reducedMotion: reducedMotion,
          pointer: {
            x: pointer.x,
            y: pointer.y,
            localX: localPointerX,
            localY: localPointerY,
            vx: pointer.vx,
            vy: pointer.vy,
            active: pointer.active && (ts - pointer.lastMoveAt < 3500)
          }
        });
      }
    }

    updateAdaptiveQuality(dtMs);

    if (anyActive && !reducedMotion) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function ensureLoop() {
    if (!rafId && !document.hidden) {
      lastFrameTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function register(name, el, handler, immediate) {
    if (!el) return null;
    const entry = {
      name: name,
      el: el,
      handler: handler,
      ready: false,
      preparing: false,
      failed: false,
      visible: false,
      ratio: 0
    };
    scenes.push(entry);
    io.observe(el);
    if (immediate) {
      prepareScene(entry);
      entry.visible = true;
      ensureLoop();
    } else {
      prepQueue.push(entry);
      setTimeout(scheduleQuietPrep, 600);
    }
    return entry;
  }

  function forceDrawOnce() {
    if (!rafId) {
      tick(performance.now());
    }
  }

  global.ARUVIStage = {
    register: register,
    pointer: pointer,
    reducedMotion: reducedMotion,
    getTargetDPR: getTargetDPR,
    forceDrawOnce: forceDrawOnce
  };
})(window);
