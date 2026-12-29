/**
 * ARUVI — Section 9: The Bridal Collection (Pseudocode 16)
 * Stone temple mandapam corridor before dawn. Carved granite columns,
 * lush multi-tone marigold flower arch, cursor oil flame + 7 interactive brass lamps.
 */
(function (global) {
  'use strict';

  function init() {
    const section = document.getElementById('bridal');
    const canvas = document.getElementById('bridal-canvas');
    const brideImg = document.getElementById('bridal-bride-img');
    const lampsRow = document.getElementById('bridal-lamps-row');
    const lampCountEl = document.getElementById('bridal-lamp-count-text');
    const lampPipsEl = document.getElementById('bridal-lamp-pips');
    const sareeNameEl = document.getElementById('bridal-saree-name');
    const sareeSubEl = document.getElementById('bridal-saree-sub');
    const sareePriceEl = document.getElementById('bridal-saree-price');
    const addBtn = document.getElementById('bridal-add-btn');
    const wishBtn = document.getElementById('bridal-wish-btn');
    if (!section || !canvas || !lampsRow) return;

    const ctx = canvas.getContext('2d');
    const looks = global.ARUVI_DATA.bridalLooks;
    if (!looks || !looks.length) return;
    const defaultIdx = Math.min(3, looks.length - 1);
    const litFlags = looks.map((_, i) => i === defaultIdx);
    const lampIntensity = looks.map((_, i) => (i === defaultIdx ? 1.0 : 0.0));
    const lampFlare = looks.map(() => 0.0);
    let activeBrideIdx = defaultIdx;
    let width = 1280;
    let height = 720;

    const petals = Array.from({ length: 32 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vy: 0.035 + Math.random() * 0.04,
      vx: (Math.random() - 0.5) * 0.02,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 1.4,
      sz: 4 + Math.random() * 4.5
    }));

    lampPipsEl.innerHTML = looks.map((_, i) => `<span class="lamp-pip ${litFlags[i] ? 'is-lit' : ''}"></span>`).join('');
    lampsRow.innerHTML = looks
      .map(
        (lk, i) => `
      <button class="brass-lamp-btn ${litFlags[i] ? 'is-lit' : ''}"
              data-lamp-idx="${i}"
              style="left:${lk.xPct}%"
              aria-label="Light brass lamp ${i + 1}: ${lk.name}">
        <svg class="brass-lamp-flame" viewBox="0 0 40 50" aria-hidden="true">
          <defs>
            <radialGradient id="flameGrad${i}" cx="50%" cy="68%" r="50%">
              <stop offset="0%" stop-color="#ffffff"/>
              <stop offset="35%" stop-color="#ffe066"/>
              <stop offset="75%" stop-color="#ff8c1a"/>
              <stop offset="100%" stop-color="rgba(255,90,0,0)"/>
            </radialGradient>
          </defs>
          <path d="M20,4 C28,18 33,28 31,38 C29,46 11,46 9,38 C7,28 12,18 20,4 Z" fill="url(#flameGrad${i})"/>
        </svg>
        <img class="brass-lamp-img" src="${global.ARUVIAssetUrl ? global.ARUVIAssetUrl('assets/scenes/brass-lamp.webp') : 'assets/scenes/brass-lamp.webp'}" alt="" aria-hidden="true">
      </button>`
      )
      .join('');

    const lampBtns = Array.from(lampsRow.querySelectorAll('.brass-lamp-btn'));
    const pipEls = Array.from(lampPipsEl.querySelectorAll('.lamp-pip'));

    function igniteLamp(idx) {
      const wasLit = litFlags[idx];
      litFlags[idx] = true;
      if (!wasLit) lampFlare[idx] = 1.0;
      activeBrideIdx = idx;
      const lk = looks[idx];

      section.classList.add('has-lit');
      brideImg.src = lk.modelImg;
      sareeNameEl.textContent = lk.name;
      sareeSubEl.textContent = lk.sub;
      sareePriceEl.textContent = global.ARUVIStore.formatINR(lk.price);
      wishBtn.dataset.wishId = lk.id;

      const litCount = litFlags.filter(Boolean).length;
      lampCountEl.textContent = `${litCount} of ${looks.length} lamps lit`;
      lampBtns.forEach((b, i) => b.classList.toggle('is-lit', litFlags[i]));
      pipEls.forEach((p, i) => p.classList.toggle('is-lit', litFlags[i]));

      const wished = global.ARUVIStore.isWishlisted(lk.id);
      wishBtn.classList.toggle('is-wishlisted', wished);
      wishBtn.textContent = wished ? '♥' : '♡';
    }

    lampBtns.forEach((btn, idx) => {
      btn.addEventListener('pointerenter', () => igniteLamp(idx));
      btn.addEventListener('click', () => igniteLamp(idx));
      btn.addEventListener('focus', () => igniteLamp(idx));
    });

    addBtn.addEventListener('click', () => {
      const lk = looks[activeBrideIdx];
      global.ARUVIStore.addToBag(
        { id: lk.id, name: lk.name, price: lk.price, meta: lk.sub, img: lk.modelImg },
        addBtn
      );
    });

    wishBtn.addEventListener('click', () => {
      const lk = looks[activeBrideIdx];
      global.ARUVIStore.toggleWishlist({ id: lk.id, name: lk.name, price: lk.price, meta: lk.sub, img: lk.modelImg });
    });

    function resize(dpr) {
      const r = section.getBoundingClientRect();
      width = Math.max(300, r.width);
      height = Math.max(400, r.height);
      const scale = Math.min(dpr || 1, 1.5);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    }

    function drawGranitePillar(px, colW, colTop, colBot, lit, side) {
      const colH = colBot - colTop;
      // 3D cylindrical stone column gradient lit toward corridor center
      const pg = ctx.createLinearGradient(px - colW * 0.5, 0, px + colW * 0.5, 0);
      const rBase = Math.round(24 + 130 * lit);
      const gBase = Math.round(16 + 86 * lit);
      const bBase = Math.round(12 + 50 * lit);
      const rDark = Math.round(rBase * 0.45);
      const gDark = Math.round(gBase * 0.45);
      const bDark = Math.round(bBase * 0.45);

      if (side < 0) {
        pg.addColorStop(0, `rgb(${rDark},${gDark},${bDark})`);
        pg.addColorStop(0.75, `rgb(${rBase},${gBase},${bBase})`);
        pg.addColorStop(1, `rgb(${Math.min(255, rBase + 35)},${Math.min(255, gBase + 24)},${Math.min(255, bBase + 12)})`);
      } else {
        pg.addColorStop(0, `rgb(${Math.min(255, rBase + 35)},${Math.min(255, gBase + 24)},${Math.min(255, bBase + 12)})`);
        pg.addColorStop(0.25, `rgb(${rBase},${gBase},${bBase})`);
        pg.addColorStop(1, `rgb(${rDark},${gDark},${bDark})`);
      }

      ctx.fillStyle = pg;
      ctx.fillRect(px - colW * 0.5, colTop, colW, colH);

      // Stepped carved mandapam capital & plinth brackets
      ctx.fillStyle = `rgba(${rBase + 20}, ${gBase + 12}, ${bBase + 6}, 0.92)`;
      ctx.fillRect(px - colW * 0.72, colTop, colW * 1.44, colW * 0.22);
      ctx.fillRect(px - colW * 0.62, colTop + colW * 0.24, colW * 1.24, colW * 0.14);
      ctx.fillRect(px - colW * 0.68, colBot - colW * 0.26, colW * 1.36, colW * 0.26);

      // Horizontal carved stone block seams & temple medallion reliefs
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      for (let sy = colTop + colW * 0.55; sy < colBot - colW * 0.4; sy += colW * 0.62) {
        ctx.fillRect(px - colW * 0.5, sy, colW, 2);
        ctx.strokeStyle = `rgba(255, 198, 120, ${lit * 0.18})`;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(px - colW * 0.32, sy + 6, colW * 0.64, colW * 0.42);
      }
    }

    function drawTempleCorridor(lights, time) {
      // Deep temple twilight background
      const bg = ctx.createRadialGradient(width * 0.5, height * 0.52, 20, width * 0.5, height * 0.52, width * 0.7);
      bg.addColorStop(0, '#2a160c');
      bg.addColorStop(0.55, '#120906');
      bg.addColorStop(1, '#050303');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.45;
      const isPhone = width < 640;
      const pillarDepths = [0.22, 0.40, 0.62, 0.86];

      pillarDepths.forEach((depth) => {
        const spread = width * ((isPhone ? 0.34 : 0.20) + depth * 0.27);
        const colW = (isPhone ? 12 : 24) + depth * (isPhone ? 24 : 56);
        const colTop = cy - height * (0.19 + depth * 0.35);
        const colBot = cy + height * (0.16 + depth * 0.34);

        [-1, 1].forEach((side) => {
          const px = cx + side * spread;
          let lit = 0.09;
          for (let l = 0; l < lights.length; l++) {
            const dx = (px - lights[l].x) / width;
            const dy = ((colTop + colBot) * 0.5 - lights[l].y) / height;
            lit += (lights[l].power * 0.52) / (0.04 + (dx * dx + dy * dy) * 2.1);
          }
          drawGranitePillar(px, colW, colTop, colBot, Math.min(1.1, lit), side);
        });
      });

      // Floor stone glow & warm aura behind center bride
      const totalLit = lights.reduce((s, lg) => s + lg.power, 0);
      const sanctumGlow = ctx.createRadialGradient(cx, height * 0.58, 10, cx, height * 0.58, width * 0.32);
      sanctumGlow.addColorStop(0, `rgba(255, 185, 92, ${Math.min(0.42, totalLit * 0.08)})`);
      sanctumGlow.addColorStop(0.6, `rgba(180, 72, 18, ${Math.min(0.18, totalLit * 0.04)})`);
      sanctumGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sanctumGlow;
      ctx.fillRect(0, 0, width, height);

      for (let l = 0; l < lights.length; l++) {
        const lg = lights[l];
        if (lg.power < 0.02) continue;
        const rad = Math.max(120, width * (0.14 + lg.power * 0.18));
        const grad = ctx.createRadialGradient(lg.x, lg.y, 4, lg.x, lg.y, rad);
        grad.addColorStop(0, `rgba(255, 212, 118, ${Math.min(0.48, lg.power * 0.38)})`);
        grad.addColorStop(0.45, `rgba(210, 108, 24, ${Math.min(0.24, lg.power * 0.16)})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(lg.x - rad, lg.y - rad, rad * 2, rad * 2);
      }

      // Lush Layered Marigold Garland Arch (saffron ruffled blossoms + warm fairy lights)
      const archRx = isPhone ? width * 0.37 : Math.min(width * 0.21, 240);
      const archRy = isPhone ? height * 0.22 : height * 0.35;
      const archY = isPhone ? height * 0.50 : height * 0.49;
      const archBottomY = isPhone ? height * 0.80 : height * 0.88;
      const archGlow = Math.min(1.0, 0.58 + totalLit * 0.09);

      const stepY = isPhone ? 10 : 12;
      const archPts = [];
      for (let y = archBottomY; y >= archY; y -= stepY) archPts.push({ x: cx - archRx, y });
      for (let a = Math.PI; a >= 0; a -= 0.065) {
        archPts.push({ x: cx + Math.cos(a) * archRx, y: archY - Math.sin(a) * archRy });
      }
      for (let y = archY; y <= archBottomY; y += stepY) archPts.push({ x: cx + archRx, y });

      archPts.forEach((pt, idx) => {
        const flicker = 0.88 + 0.12 * Math.sin(time * 5.2 + idx);
        const bx = pt.x + Math.sin(idx * 2.1) * (isPhone ? 2 : 3);
        const by = pt.y + Math.cos(idx * 1.7) * (isPhone ? 2 : 3);
        const rBase = (isPhone ? 9.5 : 14) + (idx % 3) * (isPhone ? 1.8 : 2.5);

        // Soft warm marigold halo
        if (idx % 3 === 0) {
          ctx.fillStyle = `rgba(255, 118, 12, ${(0.18 * archGlow).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(bx, by, rBase * 1.65, 0, Math.PI * 2);
          ctx.fill();
        }

        // Deep burnt-saffron base petals (warm translucent cluster instead of flat brown disks)
        ctx.fillStyle = `rgba(${Math.round(196 * archGlow)}, ${Math.round(64 * archGlow)}, 8, 0.86)`;
        ctx.beginPath();
        ctx.arc(bx, by, rBase * 0.86, 0, Math.PI * 2);
        ctx.fill();

        // Mid ruffled tangerine bloom petals (7 irregular petals around center)
        ctx.fillStyle = `rgba(${Math.min(255, Math.round(248 * archGlow))}, ${Math.round(132 * archGlow)}, 12, ${(0.88 * flicker).toFixed(3)})`;
        for (let p = 0; p < 7; p++) {
          const pa = idx * 0.9 + (p * Math.PI * 2) / 7;
          ctx.beginPath();
          ctx.arc(bx + Math.cos(pa) * (rBase * 0.38), by + Math.sin(pa) * (rBase * 0.38), rBase * 0.44, 0, Math.PI * 2);
          ctx.fill();
        }

        // Bright golden-yellow marigold heart
        if (idx % 2 === 0) {
          ctx.fillStyle = `rgba(${Math.min(255, Math.round(255 * archGlow))}, ${Math.round(196 * archGlow)}, 36, ${(0.88 * flicker).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(bx - 1, by - 1, rBase * 0.34, 0, Math.PI * 2);
          ctx.fill();
        }

        // Glowing warm fairy flame spark along arch
        if (idx % 3 === 0) {
          const fr = isPhone ? 11 : 13;
          const fg = ctx.createRadialGradient(bx, by, 0, bx, by, fr);
          fg.addColorStop(0, `rgba(255, 252, 224, ${(0.95 * archGlow * flicker).toFixed(3)})`);
          fg.addColorStop(0.35, `rgba(255, 198, 72, ${(0.45 * archGlow * flicker).toFixed(3)})`);
          fg.addColorStop(1, 'rgba(255, 150, 24, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(bx, by, fr, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }

    function render(frame) {
      const dt = Math.min(0.04, frame.dt || 0.016);
      const t = frame.time;

      const lights = [];
      looks.forEach((lk, i) => {
        const target = litFlags[i] ? 1.0 : 0.0;
        lampIntensity[i] += (target - lampIntensity[i]) * Math.min(1, dt * 4.5);
        lampFlare[i] = Math.max(0, lampFlare[i] - dt * 1.8);
        const flicker = 0.92 + 0.08 * Math.sin(t * 9.5 + i * 2.1);
        lights.push({
          x: (lk.xPct / 100) * width,
          y: height - (width < 768 ? 160 : 105),
          power: (lampIntensity[i] + lampFlare[i] * 0.9) * flicker
        });
      });

      const ptrX = (frame.pointer.active ? frame.pointer.localX : 0.5) * width;
      const ptrY = (frame.pointer.active ? frame.pointer.localY : 0.55) * height;
      if (frame.pointer.active) {
        lights.push({ x: ptrX, y: ptrY, power: 1.15 + 0.1 * Math.sin(t * 14) });
      }

      drawTempleCorridor(lights, t);

      petals.forEach((p) => {
        p.y = (p.y + p.vy * dt) % 1.05;
        p.x = (p.x + p.vx * dt + Math.sin(t + p.y * 6) * 0.0008 + 1) % 1;
        p.rot += p.vrot * dt;
        const px = p.x * width;
        const py = p.y * height;
        let lit = 0.15;
        for (let l = 0; l < lights.length; l++) {
          const d = Math.hypot(px - lights[l].x, py - lights[l].y) / Math.max(200, width * 0.25);
          lit += lights[l].power / (1 + d * d * 2.5);
        }
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.rot);
        ctx.fillStyle = `rgba(${Math.min(255, Math.round(235 * lit))}, ${Math.min(180, Math.round(115 * lit))}, 14, 0.85)`;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.sz, p.sz * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      if (frame.pointer.active) {
        const g = ctx.createRadialGradient(ptrX, ptrY, 1, ptrX, ptrY, 36);
        g.addColorStop(0, 'rgba(255, 252, 220, 0.95)');
        g.addColorStop(0.25, 'rgba(255, 190, 62, 0.72)');
        g.addColorStop(0.65, 'rgba(235, 92, 14, 0.25)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ptrX, ptrY, 36, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    igniteLamp(defaultIdx);

    global.ARUVIStage.register('bridal', section, {
      init: resize,
      resize: resize,
      render: render
    });
  }

  global.ARUVIBridal = { init: init };
})(window);
