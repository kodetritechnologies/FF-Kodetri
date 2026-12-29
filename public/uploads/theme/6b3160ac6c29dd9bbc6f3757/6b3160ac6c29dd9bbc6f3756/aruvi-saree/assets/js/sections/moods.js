/**
 * ARUVI — Section 3: Six Moods (Pseudocode 9)
 * Six temple arches with silk curtains that keep their cloth width:
 * parting gathers the same cloth into deeper, tighter pleats with smooth PBR sheen.
 */
(function (global) {
  'use strict';

  function parseHex(hex) {
    const c = hex.replace('#', '');
    const n = parseInt(c, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function mixRgb(a, b, t) {
    const u = Math.max(0, Math.min(1, t));
    return `rgb(${Math.round(a[0] + (b[0] - a[0]) * u)},${Math.round(a[1] + (b[1] - a[1]) * u)},${Math.round(a[2] + (b[2] - a[2]) * u)})`;
  }

  function init() {
    const section = document.getElementById('moods');
    const stageEl = document.getElementById('moods-stage');
    if (!section || !stageEl) return;

    const moods = global.ARUVI_DATA.moods;
    if (!moods || !moods.length) return;
    let activeIdx = Math.min(3, moods.length - 1);
    let userInteracted = false;
    let autoTimer = null;

    stageEl.innerHTML = moods
      .map(
        (m, i) => `
      <div class="mood-arch-col ${i === activeIdx ? 'is-open' : ''}" data-mood-idx="${i}" tabindex="0" role="button" aria-label="${m.title}: ${m.caption}">
        <div class="mood-arch-frame">
          <div class="mood-arch-mask">
            <div class="mood-interior">
              <div class="mood-backdrop-layer" style="background:${m.backdrop}"></div>
              <img class="mood-model-layer" src="${m.modelImg}" alt="${m.title}" loading="lazy">
              <div class="mood-interior-cta">
                <p class="mood-interior-caption">${m.caption}</p>
                <a href="${m.target}" class="btn-pill btn-ivory">
                  <span>Step inside</span>
                  <span class="pill-circle">→</span>
                </a>
              </div>
            </div>
            <canvas class="mood-curtain-canvas"></canvas>
          </div>
          <div class="mood-arch-gold-rim" aria-hidden="true">
            <svg viewBox="0 0 100 160" preserveAspectRatio="none">
              <path d="M2,160 L2,62 Q5,46 14,34 Q26,20 42,10 L50,2 L58,10 Q74,20 86,34 Q95,46 98,62 L98,160"
                    fill="none" stroke="url(#archGoldGrad)" stroke-width="2.4"/>
              <circle cx="50" cy="3.5" r="2.2" fill="#e2b65c"/>
              <defs>
                <linearGradient id="archGoldGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#f2d079"/>
                  <stop offset="50%" stop-color="#b8862f"/>
                  <stop offset="100%" stop-color="#e5bc63"/>
                </linearGradient>
              </defs>
            </svg>
          </div>
        </div>
        <div class="mood-arch-label">${m.title}</div>
      </div>`
      )
      .join('');

    const cols = Array.from(stageEl.querySelectorAll('.mood-arch-col'));
    const curtains = cols.map((col, idx) => {
      const m = moods[idx];
      const canvas = col.querySelector('.mood-curtain-canvas');
      return {
        col: col,
        mood: m,
        silkImg: global.ARUVISilk.loadSilkImg(m.silkImg),
        warpRgb: parseHex(m.warp),
        weftRgb: parseHex(m.weft),
        zariRgb: parseHex(m.zari),
        canvas: canvas,
        ctx: canvas.getContext('2d'),
        backdrop: col.querySelector('.mood-backdrop-layer'),
        model: col.querySelector('.mood-model-layer'),
        openness: idx === activeIdx ? 1 : 0,
        freeEdgeSwing: 0,
        freeEdgeVel: 0,
        w: 200,
        h: 400
      };
    });

    function selectMood(idx, manual) {
      if (manual) {
        userInteracted = true;
        clearInterval(autoTimer);
      }
      activeIdx = idx;
      cols.forEach((c, i) => c.classList.toggle('is-open', i === idx));
    }

    cols.forEach((col, i) => {
      col.addEventListener('pointerenter', () => selectMood(i, true));
      col.addEventListener('click', (e) => {
        const anchor = e.target.closest('a');
        if (anchor) {
          const target = global.ARUVIResolveHashTarget && global.ARUVIResolveHashTarget(anchor.getAttribute('href'));
          if (target) {
            e.preventDefault();
            target.scrollIntoView({ behavior: global.ARUVIStage.reducedMotion ? 'auto' : 'smooth' });
          }
          return;
        }
        selectMood(i, true);
      });
      col.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectMood(i, true);
        }
      });
    });

    let scrollDebounce = null;
    stageEl.addEventListener(
      'scroll',
      () => {
        clearTimeout(scrollDebounce);
        scrollDebounce = setTimeout(() => {
          const mid = stageEl.getBoundingClientRect().left + stageEl.clientWidth * 0.5;
          let best = activeIdx;
          let bestD = Infinity;
          cols.forEach((c, i) => {
            const r = c.getBoundingClientRect();
            const d = Math.abs((r.left + r.right) * 0.5 - mid);
            if (d < bestD) {
              bestD = d;
              best = i;
            }
          });
          if (best !== activeIdx) selectMood(best, false);
        }, 70);
      },
      { passive: true }
    );

    let mobileCenteredOnce = false;

    // Keep fixed high-res canvas backing size per window resize (never reallocate during CSS flex transitions!)
    function resizeAll(dpr) {
      const scale = Math.min(dpr || 1, 1.5);
      const stageRect = stageEl.getBoundingClientRect();
      const fixedH = Math.max(240, stageRect.height - 34);
      const isPhone = (stageRect.width || global.innerWidth) < 768;
      const fixedW = isPhone
        ? Math.max(260, Math.round(stageRect.width * 0.78))
        : Math.max(260, Math.round(stageRect.width / 3.2));
      curtains.forEach((c) => {
        c.w = fixedW;
        c.h = fixedH;
        const pw = Math.round(fixedW * scale);
        const ph = Math.round(fixedH * scale);
        if (c.canvas.width !== pw || c.canvas.height !== ph) {
          c.canvas.width = pw;
          c.canvas.height = ph;
          c.ctx.setTransform(scale, 0, 0, scale, 0, 0);
        }
      });

      if (isPhone && !mobileCenteredOnce && cols[activeIdx]) {
        mobileCenteredOnce = true;
        const activeCol = cols[activeIdx];
        stageEl.scrollLeft = Math.max(0, activeCol.offsetLeft - (stageEl.clientWidth - activeCol.offsetWidth) * 0.5);
      }
    }

    function drawCurtainHalf(ctx, xStart, width, height, cObj, isRight) {
      if (width < 3) return;
      const im = cObj.silkImg;
      const hasImg = im && im.complete && im.naturalWidth > 0;
      const isStaticClosed = cObj.openness < 0.008 && Math.abs(cObj.freeEdgeSwing) < 0.03;

      if (isStaticClosed) {
        // Rock-solid crisp half curtain with zero strip wobble when closed
        if (hasImg) {
          const srcX = isRight ? im.naturalWidth * 0.5 : 0;
          ctx.drawImage(im, srcX, 0, im.naturalWidth * 0.5, im.naturalHeight, xStart, 0, width + 0.5, height);
        } else {
          ctx.fillStyle = mixRgb(cObj.warpRgb, cObj.weftRgb, 0.45);
          ctx.fillRect(xStart, 0, width + 0.5, height);
        }
      } else {
        // Parting / gathering: cloth keeps its width and compresses into deeper folds (Pseudocode 9)
        const pleats = 4.5;
        const slices = 28;
        const sliceW = width / slices;
        for (let i = 0; i < slices; i++) {
          const u = i / slices;
          const edgeRatio = isRight ? 1 - u : u;
          const x0 = xStart + i * sliceW;
          const phase = u * pleats * Math.PI * 2;
          const foldVal = Math.sin(phase);
          const depth = 0.25 + cObj.openness * 0.46;
          const swayOffset = (isRight ? cObj.freeEdgeSwing : -cObj.freeEdgeSwing) * edgeRatio * 10;
          const sx = x0 + swayOffset * 0.28;
          const dy = foldVal * (cObj.openness * 3.5);

          if (hasImg) {
            const imgHalfU = isRight ? 0.5 + u * 0.5 : u * 0.5;
            const srcX = imgHalfU * im.naturalWidth;
            const srcW = (0.5 / slices) * im.naturalWidth;
            ctx.drawImage(im, srcX, 0, Math.max(1, srcW), im.naturalHeight, sx - 0.5, dy - 4, sliceW + 1.6, height + 8);
          } else {
            ctx.fillStyle = mixRgb(cObj.warpRgb, cObj.weftRgb, 0.45);
            ctx.fillRect(sx, 0, sliceW + 1.4, height);
          }

          const shade = foldVal * depth;
          if (shade > 0.04) {
            ctx.fillStyle = `rgba(255, 236, 214, ${Math.min(0.24, shade * 0.28).toFixed(3)})`;
            ctx.fillRect(sx, 0, sliceW + 1.4, height);
          } else if (shade < -0.04) {
            ctx.fillStyle = `rgba(10, 3, 7, ${Math.min(0.58, -shade * 0.72).toFixed(3)})`;
            ctx.fillRect(sx, 0, sliceW + 1.4, height);
          }
        }
      }

      // Soft top arch shadow under curtain rail
      const topShadow = ctx.createLinearGradient(0, 0, 0, height * 0.14);
      topShadow.addColorStop(0, 'rgba(12, 4, 6, 0.36)');
      topShadow.addColorStop(1, 'rgba(12, 4, 6, 0)');
      ctx.fillStyle = topShadow;
      ctx.fillRect(xStart, 0, width, height * 0.14);
    }

    function render(frame) {
      const dt = Math.min(0.04, frame.dt || 0.016);

      curtains.forEach((c, i) => {
        const target = i === activeIdx ? 1 : 0;
        const prev = c.openness;
        c.openness += (target - c.openness) * Math.min(1, dt * 7.2);
        if (Math.abs(target - c.openness) < 0.004) c.openness = target;

        const vel = (c.openness - prev) / Math.max(0.001, dt);
        c.freeEdgeVel += (vel * 0.28 - c.freeEdgeSwing) * 14 * dt;
        c.freeEdgeVel *= 0.84;
        c.freeEdgeSwing += c.freeEdgeVel;
        if (target === 0 && c.openness === 0 && Math.abs(c.freeEdgeSwing) < 0.02) {
          c.freeEdgeSwing = 0;
          c.freeEdgeVel = 0;
        }

        if (i === activeIdx && frame.pointer.active) {
          const px = (frame.pointer.localX - 0.5) * 2;
          const py = (frame.pointer.localY - 0.5) * 2;
          c.backdrop.style.transform = `translate3d(${px * -8}px, ${py * -5}px, 0) scale(1.04)`;
          c.model.style.transform = `translate3d(calc(-50% + ${px * 12}px), ${py * 5}px, 0)`;
        } else if (i !== activeIdx) {
          c.backdrop.style.transform = 'translate3d(0,0,0) scale(1)';
          c.model.style.transform = 'translate3d(-50%,0,0)';
        }

        const ctx = c.ctx;
        ctx.clearRect(0, 0, c.w, c.h);
        const halfW = c.w * 0.5;
        const drawnW = halfW * (1 - c.openness * 0.78);
        drawCurtainHalf(ctx, 0, drawnW, c.h, c, false);
        drawCurtainHalf(ctx, c.w - drawnW, drawnW, c.h, c, true);
      });
    }

    autoTimer = setInterval(() => {
      if (!userInteracted && !document.hidden) {
        selectMood((activeIdx + 1) % moods.length, false);
      }
    }, 5200);

    global.ARUVIStage.register('moods', section, {
      init: resizeAll,
      resize: resizeAll,
      render: render
    });
  }

  global.ARUVIMoods = { init: init };
})(window);
