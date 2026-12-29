/**
 * ARUVI — Section 10: The Loom ("Three silks, one weave", Pseudocode 17)
 * Photorealistic weaver-POV handloom with 3D teak frame & legs, receding warp
 * threads, boat shuttle, woven cross-thread cloth memory, ornate gold zari
 * borders, and lifted finished saree with woven peacocks & gopuram pallu.
 */
(function (global) {
  'use strict';

  function parseHex(hex) {
    const c = hex.replace('#', '');
    const n = parseInt(c, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function mixRgb(a, b, t) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t)
    ];
  }

  function rgbStr(c, mul) {
    const m = mul || 1;
    return `rgb(${Math.min(255, Math.round(c[0] * m))},${Math.min(255, Math.round(c[1] * m))},${Math.min(255, Math.round(c[2] * m))})`;
  }

  function drawLotusButti(ctx, cx, cy, r, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58, r * 0.2, r * 0.36, a + Math.PI * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWovenPeacock(ctx, cx, cy, scale, flip, goldLight, goldMid) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(flip ? -scale : scale, scale);
    ctx.fillStyle = goldLight;

    // Graceful S-curved neck & crested head
    ctx.beginPath();
    ctx.moveTo(6, -12);
    ctx.bezierCurveTo(22, -32, 16, -48, 25, -52);
    ctx.bezierCurveTo(32, -54, 34, -45, 27, -42);
    ctx.bezierCurveTo(22, -34, 24, -14, 14, 6);
    ctx.bezierCurveTo(8, 16, -8, 16, -16, 4);
    ctx.bezierCurveTo(-18, -6, -4, -16, 6, -12);
    ctx.fill();

    // Crown feathers
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(24, -52);
      ctx.lineTo(18 + k * 4, -63);
      ctx.arc(18 + k * 4, -63, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ornate fanned woven tail plumes
    for (let f = 0; f < 6; f++) {
      const ang = -0.35 - f * 0.22;
      ctx.save();
      ctx.translate(-10, 6);
      ctx.rotate(ang);
      ctx.fillStyle = f % 2 === 0 ? goldLight : goldMid;
      ctx.beginPath();
      ctx.ellipse(-26, 12, 26, 5.5, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff1b8';
      ctx.beginPath();
      ctx.arc(-44, 14, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawTempleGopuram(ctx, x, baseY, w, h, goldLight, goldDark) {
    ctx.save();
    const tiers = 6;
    for (let t = 0; t < tiers; t++) {
      const frac = t / tiers;
      const tw = w * (1 - frac * 0.68);
      const th = (h / tiers) * 0.88;
      const ty = baseY - (t + 1) * (h / tiers);
      ctx.fillStyle = t % 2 === 0 ? goldLight : goldDark;
      ctx.fillRect(x - tw * 0.5, ty, tw, th);
      // Carved pilasters
      ctx.fillStyle = 'rgba(55, 32, 6, 0.35)';
      for (let px = -tw * 0.38; px <= tw * 0.38; px += Math.max(4, tw * 0.22)) {
        ctx.fillRect(x + px, ty + 1, 1.8, th - 2);
      }
    }
    // Crown kalasam dome
    ctx.fillStyle = '#fae193';
    ctx.beginPath();
    ctx.ellipse(x, baseY - h - 4, w * 0.16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 3, baseY - h - 8);
    ctx.lineTo(x, baseY - h - 16);
    ctx.lineTo(x + 3, baseY - h - 8);
    ctx.fill();
    ctx.restore();
  }

  function init() {
    const section = document.getElementById('the-loom');
    const canvas = document.getElementById('loom-canvas');
    const swatchesEl = document.getElementById('loom-swatches-row');
    const pickerLabel = document.getElementById('loom-picker-label');
    const slotBorderDot = document.getElementById('loom-dot-border');
    const slotBorderName = document.getElementById('loom-name-border');
    const slotBodyDot = document.getElementById('loom-dot-body');
    const slotBodyName = document.getElementById('loom-name-body');
    const slotPalluDot = document.getElementById('loom-dot-pallu');
    const slotPalluName = document.getElementById('loom-name-pallu');
    const clearBtns = Array.from(document.querySelectorAll('[data-loom-clear]'));
    const totalNowEl = document.getElementById('loom-total-now');
    const totalWasEl = document.getElementById('loom-total-was');
    const totalNoteEl = document.getElementById('loom-total-note');
    const finishedActions = document.getElementById('loom-finished-actions');
    const addThreeBtn = document.getElementById('loom-add-three');
    const weaveAnotherBtn = document.getElementById('loom-weave-another');
    if (!section || !canvas) return;

    const ctx = canvas.getContext('2d');
    const silks = global.ARUVI_DATA.loomSilks;
    if (!silks || !silks.length) return;

    let picks = [silks[0], silks[Math.min(3, silks.length - 1)], null];
    let shuttleX = 0.04;
    let shuttleTarget = 0.04;
    let shuttleSide = -1;
    let reedBeat = 0;
    let rowCounter = 0;
    let mode = 'weaving';
    let liftAnim = 0;
    let width = 760;
    let height = 620;

    // Pre-build high-res woven texture caches per silk for realistic cross-thread cloth & lifted saree!
    const borderCache = new Map();
    const bodyTileCache = new Map();
    const palluCache = new Map();

    function getBorderTile(silk) {
      if (borderCache.has(silk.id)) return borderCache.get(silk.id);
      const bw = 96;
      const bh = 480;
      const c = document.createElement('canvas');
      c.width = bw;
      c.height = bh;
      const bctx = c.getContext('2d');

      // Silk ground + selvedge edge
      bctx.fillStyle = silk.c1;
      bctx.fillRect(0, 0, bw, bh);
      // Outer selvedge crimson/accent pinstripe
      bctx.fillStyle = silk.c2;
      bctx.fillRect(0, 0, bw * 0.14, bh);
      bctx.fillStyle = silk.c3;
      bctx.fillRect(bw * 0.18, 0, 3, bh);
      bctx.fillRect(bw * 0.78, 0, 2.5, bh);

      // Ornate woven gold zari floral & paisley scroll down border
      for (let y = 18; y < bh; y += 38) {
        drawLotusButti(bctx, bw * 0.48, y, 16, silk.c3);
        bctx.fillStyle = silk.c3;
        bctx.beginPath();
        bctx.ellipse(bw * 0.34, y + 18, 4.5, 9, 0.35, 0, Math.PI * 2);
        bctx.ellipse(bw * 0.62, y + 18, 4.5, 9, -0.35, 0, Math.PI * 2);
        bctx.fill();
      }

      // Temple spire teeth (rekku) along inner border edge
      bctx.fillStyle = silk.c3;
      for (let y = 0; y < bh; y += 16) {
        bctx.beginPath();
        bctx.moveTo(bw * 0.80, y);
        bctx.lineTo(bw * 0.98, y + 8);
        bctx.lineTo(bw * 0.80, y + 16);
        bctx.closePath();
        bctx.fill();
      }

      // Fine cross-thread woven texture overlay
      bctx.fillStyle = 'rgba(0,0,0,0.09)';
      for (let y = 0; y < bh; y += 3) bctx.fillRect(0, y, bw, 1);
      bctx.fillStyle = 'rgba(255,255,255,0.07)';
      for (let x = 0; x < bw; x += 3) bctx.fillRect(x, 0, 1, bh);

      borderCache.set(silk.id, c);
      return c;
    }

    function getBodyTile(silk) {
      if (bodyTileCache.has(silk.id)) return bodyTileCache.get(silk.id);
      const sz = 256;
      const c = document.createElement('canvas');
      c.width = sz;
      c.height = sz;
      const tctx = c.getContext('2d');

      if (silk.pattern === 'madras' || silk.pattern === 'checks') {
        // Real Madras half-tone woven checks (12 columns across saree width!)
        const cols = 12;
        const szW = 384;
        const szH = 256;
        c.width = szW;
        c.height = szH;
        const step = szW / cols;
        const rows = 8;
        const stepY = szH / rows;
        const pal = [parseHex(silk.c1), parseHex(silk.c2), parseHex(silk.c3), [228, 214, 190]];
        for (let r = 0; r < rows; r++) {
          for (let col = 0; col < cols; col++) {
            const warpC = pal[(col + 1) % pal.length];
            const weftC = pal[(r + 2) % pal.length];
            const x = col * step;
            const y = r * stepY;
            const mixed = mixRgb(warpC, weftC, 0.5);
            tctx.fillStyle = rgbStr(mixed);
            tctx.fillRect(x, y, step, stepY);
            for (let py = 0; py < stepY; py += 4) {
              for (let px = 0; px < step; px += 4) {
                tctx.fillStyle = rgbStr(((px + py) / 4) % 2 === 0 ? warpC : weftC, 0.96);
                tctx.fillRect(x + px, y + py, 2.2, 2.2);
              }
            }
          }
        }
      } else {
        tctx.fillStyle = silk.c1;
        tctx.fillRect(0, 0, sz, sz);
        // Fine cross-woven silk grain
        for (let y = 0; y < sz; y += 3) {
          tctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
          tctx.fillRect(0, y, sz, 1.5);
        }
        for (let x = 0; x < sz; x += 3) {
          tctx.fillStyle = 'rgba(255,255,255,0.04)';
          tctx.fillRect(x, 0, 1.5, sz);
        }
        if (silk.pattern === 'stripes') {
          tctx.fillStyle = silk.c3;
          for (let x = 16; x < sz; x += 32) tctx.fillRect(x, 0, 2.5, sz);
        } else {
          for (let r = 0; r < 4; r++) {
            for (let col = 0; col < 4; col++) {
              drawLotusButti(tctx, (col + (r % 2) * 0.5) * 64 + 16, r * 64 + 28, 12, silk.c3);
            }
          }
        }
      }

      bodyTileCache.set(silk.id, c);
      return c;
    }

    function getPalluArtwork(palluSilk) {
      if (palluCache.has(palluSilk.id)) return palluCache.get(palluSilk.id);
      const pw = 560;
      const ph = 330;
      const c = document.createElement('canvas');
      c.width = pw;
      c.height = ph;
      const pctx = c.getContext('2d');

      // Rich woven silk pallu base
      const g = pctx.createLinearGradient(0, 0, 0, ph);
      g.addColorStop(0, palluSilk.c2);
      g.addColorStop(0.5, palluSilk.c1);
      g.addColorStop(1, palluSilk.c2);
      pctx.fillStyle = g;
      pctx.fillRect(0, 0, pw, ph);

      const goldL = '#f6dc93';
      const goldM = palluSilk.c3 || '#d9a742';

      // Top woven chevron & stripe bands (matching 13-loom-finished.jpg!)
      pctx.fillStyle = goldL;
      pctx.fillRect(0, 14, pw, 6);
      pctx.fillRect(0, 24, pw, 2.5);
      for (let x = 0; x < pw; x += 14) {
        pctx.beginPath();
        pctx.moveTo(x, 30);
        pctx.lineTo(x + 6, 44);
        pctx.lineTo(x + 12, 44);
        pctx.lineTo(x + 6, 30);
        pctx.fill();
      }
      pctx.fillRect(0, 48, pw, 3);

      // Flowering zari vines & ornate pairs of woven peacocks (Mayil)
      pctx.strokeStyle = 'rgba(242, 210, 126, 0.55)';
      pctx.lineWidth = 2;
      for (let x = 35; x < pw; x += 95) {
        pctx.beginPath();
        pctx.moveTo(x, 60);
        pctx.bezierCurveTo(x - 25, 110, x + 25, 150, x, 200);
        pctx.stroke();
        drawLotusButti(pctx, x - 10, 92, 9, goldM);
        drawLotusButti(pctx, x + 12, 130, 8, goldL);
      }

      const peacockXs = [88, 162, 244, 316, 398, 472];
      peacockXs.forEach((px, idx) => {
        drawWovenPeacock(pctx, px, 178, 0.96, idx % 2 === 1, goldL, goldM);
      });

      // Ornate dividing band + row of South Indian Temple Gopuram Towers
      pctx.fillStyle = goldM;
      pctx.fillRect(0, 216, pw, 4);
      for (let gx = 48; gx < pw - 20; gx += 78) {
        drawTempleGopuram(pctx, gx, ph - 12, 62, 92, goldL, goldM);
      }
      pctx.fillStyle = goldL;
      pctx.fillRect(0, ph - 10, pw, 5);

      // Fine cross-woven texture over entire pallu so motifs look woven into silk threads!
      pctx.fillStyle = 'rgba(0,0,0,0.08)';
      for (let y = 0; y < ph; y += 3) pctx.fillRect(0, y, pw, 1);
      pctx.fillStyle = 'rgba(255,255,255,0.05)';
      for (let x = 0; x < pw; x += 3) pctx.fillRect(x, 0, 1, ph);

      palluCache.set(palluSilk.id, c);
      return c;
    }

    // Cloth Memory Rows: older rows near bottom hem, newest rows at weaving edge
    const MAX_ROWS = 110;
    const wovenRows = [];
    function seedInitialRows() {
      wovenRows.length = 0;
      for (let i = 0; i < MAX_ROWS; i++) {
        const oldSilk = i > 46 ? silks[9] : i > 26 ? silks[2] : silks[3];
        wovenRows.push({
          border: silks[0],
          body: oldSilk,
          pallu: null,
          rowIdx: MAX_ROWS - i
        });
      }
      rowCounter = MAX_ROWS;
    }
    seedInitialRows();

    function currentBorder() { return picks[0] || silks[0]; }
    function currentBody() { return picks[1] || picks[0] || silks[3]; }
    function currentPallu() { return picks[2]; }

    function throwShuttle(dirSide) {
      if (mode === 'lifted') return;
      shuttleSide = dirSide !== undefined ? dirSide : -shuttleSide;
      shuttleTarget = shuttleSide > 0 ? 0.94 : 0.04;
      reedBeat = 1.0;

      for (let r = 0; r < 4; r++) {
        rowCounter++;
        wovenRows.unshift({
          border: currentBorder(),
          body: currentBody(),
          pallu: currentPallu(),
          rowIdx: rowCounter
        });
        if (wovenRows.length > MAX_ROWS) wovenRows.pop();
      }
    }

    function syncUI() {
      const roles = [
        { pick: picks[0], dot: slotBorderDot, name: slotBorderName },
        { pick: picks[1], dot: slotBodyDot, name: slotBodyName },
        { pick: picks[2], dot: slotPalluDot, name: slotPalluName }
      ];
      roles.forEach((r) => {
        if (r.pick) {
          r.dot.style.background = r.pick.swatch;
          r.name.textContent = r.pick.name;
          r.name.classList.remove('is-empty');
        } else {
          r.dot.style.background = 'transparent';
          r.name.textContent = 'Waiting for a silk';
          r.name.classList.add('is-empty');
        }
      });

      const nextSlot = picks.findIndex((p) => p === null);
      if (nextSlot === 0) pickerLabel.textContent = 'Pick a silk for the border';
      else if (nextSlot === 1) pickerLabel.textContent = 'Now a silk for the body';
      else if (nextSlot === 2) pickerLabel.textContent = 'Now a silk for the pallu';
      else pickerLabel.textContent = 'Your saree, fresh off the loom';

      const pickedCount = picks.filter(Boolean).length;
      const raw = picks.reduce((s, p) => s + (p ? p.price : 0), 0);
      const disc = Math.round(raw * 0.9);
      totalNowEl.textContent = global.ARUVIStore.formatINR(disc);
      totalWasEl.textContent = raw > 0 ? global.ARUVIStore.formatINR(raw) : '';
      totalNoteEl.textContent = pickedCount < 3 ? `${3 - pickedCount} more to weave` : '';
      finishedActions.classList.toggle('is-visible', mode === 'lifted' || pickedCount === 3);

      swatchesEl.querySelectorAll('.loom-swatch-btn').forEach((btn, idx) => {
        const s = silks[idx];
        const slotIdx = picks.findIndex((p) => p && p.id === s.id);
        btn.classList.toggle('is-picked', slotIdx !== -1);
        const badge = btn.querySelector('.loom-swatch-num');
        if (badge) {
          badge.style.display = slotIdx !== -1 ? 'flex' : 'none';
          badge.textContent = slotIdx !== -1 ? String(slotIdx + 1) : '';
        }
      });
    }

    swatchesEl.innerHTML = silks
      .map(
        (s, idx) => `
      <button class="loom-swatch-btn" data-loom-silk="${idx}" style="background:${s.swatch}" aria-label="${s.name}" title="${s.name}">
        <span class="loom-swatch-num" style="display:none"></span>
      </button>`
      )
      .join('');

    swatchesEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-loom-silk]');
      if (!btn) return;
      const s = silks[Number(btn.dataset.loomSilk)];
      const existingSlot = picks.findIndex((p) => p && p.id === s.id);
      if (existingSlot !== -1) {
        picks[existingSlot] = null;
        mode = 'weaving';
        liftAnim = 0;
        syncUI();
        return;
      }
      let targetSlot = picks.findIndex((p) => p === null);
      if (targetSlot === -1) targetSlot = 2;
      picks[targetSlot] = s;
      throwShuttle();

      if (picks.every(Boolean)) {
        mode = 'finishing';
        liftAnim = 0;
        let count = 0;
        const t = setInterval(() => {
          throwShuttle();
          count++;
          if (count >= 6) {
            clearInterval(t);
            mode = 'lifted';
            syncUI();
          }
        }, 90);
      } else {
        mode = 'weaving';
      }
      syncUI();
    });

    clearBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        picks[Number(btn.dataset.loomClear)] = null;
        mode = 'weaving';
        liftAnim = 0;
        syncUI();
      });
    });

    weaveAnotherBtn.addEventListener('click', () => {
      picks = [null, null, null];
      mode = 'weaving';
      liftAnim = 0;
      seedInitialRows();
      syncUI();
    });

    addThreeBtn.addEventListener('click', () => {
      const valid = picks.filter(Boolean);
      if (valid.length < 3) {
        global.ARUVIStore.showToast('Choose all three silks to weave your saree');
        return;
      }
      const names = valid.map((p) => p.name).join(' + ');
      global.ARUVIStore.addBundleToBag(
        'loom-' + valid.map((p) => p.id).join('-'),
        'Bespoke Loom Saree (' + names + ')',
        valid.map((p) => ({ price: p.price, swatch: p.swatch })),
        0.1,
        addThreeBtn
      );
    });

    let lastZone = 0;
    canvas.addEventListener('pointermove', (e) => {
      if (mode !== 'weaving') return;
      const r = canvas.getBoundingClientRect();
      const nx = (e.clientX - r.left) / Math.max(1, r.width);
      if (nx < 0.34 && lastZone !== -1) { lastZone = -1; throwShuttle(-1); }
      else if (nx > 0.66 && lastZone !== 1) { lastZone = 1; throwShuttle(1); }
    });
    canvas.addEventListener('click', () => {
      if (mode === 'weaving') throwShuttle();
    });

    function drawWoodBar(x, y, w, h, vertical) {
      const g = vertical
        ? ctx.createLinearGradient(x, 0, x + w, 0)
        : ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, '#44220f');
      g.addColorStop(0.28, '#945b31');
      g.addColorStop(0.55, '#73401d');
      g.addColorStop(0.86, '#502910');
      g.addColorStop(1, '#2d1407');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
    }

    function drawRoundedBreastBeam(x, y, w, h) {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, '#3a1b0a');
      g.addColorStop(0.22, '#ab6e3d');
      g.addColorStop(0.45, '#864e25');
      g.addColorStop(0.82, '#4a250e');
      g.addColorStop(1, '#261105');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x, y, w, h, h * 0.48) : ctx.rect(x, y, w, h);
      ctx.fill();
    }

    function drawBoatShuttle(cx, cy) {
      ctx.save();
      ctx.translate(cx, cy);
      // Soft table/air shadow under shuttle
      ctx.shadowColor = 'rgba(20, 8, 4, 0.35)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 5;

      const sg = ctx.createLinearGradient(0, -13, 0, 13);
      sg.addColorStop(0, '#a66838');
      sg.addColorStop(0.5, '#6e3a1a');
      sg.addColorStop(1, '#3b1c0a');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(-64, 0);
      ctx.quadraticCurveTo(0, -22, 64, 0);
      ctx.quadraticCurveTo(0, 22, -64, 0);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      // Hollow cavity + brass/gold yarn pirn spool inside
      ctx.fillStyle = '#240f05';
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2cf72';
      ctx.fillRect(-20, -4, 40, 8);
      ctx.strokeStyle = 'rgba(130, 88, 22, 0.6)';
      ctx.lineWidth = 1;
      for (let bx = -16; bx <= 16; bx += 4) {
        ctx.beginPath();
        ctx.moveTo(bx, -4);
        ctx.lineTo(bx + 2, 4);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw a slice of woven cloth memory row using real pre-baked woven textures!
    function drawClothSlice(rowData, rowPosIdx, x, y, w, h, lightMul) {
      const borderW = w * 0.115;
      const bodyW = w - borderW * 2;
      const bTile = getBorderTile(rowData.border);
      const bodyTile = getBodyTile(rowData.pallu || rowData.body);

      const srcY = (rowData.rowIdx * 4) % (bodyTile.height - 6);
      const bSrcY = (rowData.rowIdx * 4) % (bTile.height - 6);

      // Body woven tile mapped across center
      ctx.drawImage(bodyTile, 0, srcY, bodyTile.width, 5, x + borderW, y, bodyW, h + 0.8);
      // Left & Right Ornate Zari Borders
      ctx.drawImage(bTile, 0, bSrcY, bTile.width, 5, x, y, borderW + 0.5, h + 0.8);
      ctx.save();
      ctx.translate(x + w, y);
      ctx.scale(-1, 1);
      ctx.drawImage(bTile, 0, bSrcY, bTile.width, 5, 0, 0, borderW + 0.5, h + 0.8);
      ctx.restore();

      if (lightMul < 0.99) {
        ctx.fillStyle = `rgba(18, 8, 6, ${(1 - lightMul).toFixed(3)})`;
        ctx.fillRect(x, y, w, h + 0.8);
      } else if (lightMul > 1.01) {
        ctx.fillStyle = `rgba(255, 240, 220, ${((lightMul - 1) * 0.55).toFixed(3)})`;
        ctx.fillRect(x, y, w, h + 0.8);
      }
    }

    // Lifted Finished Saree (matching 13-loom-finished.jpg!)
    function drawLiftedSaree(time) {
      const isMobile = width < 520;
      const clothW = isMobile ? width * 0.88 : Math.min(width * 0.82, 540);
      const clothH = isMobile ? height * 0.86 : Math.min(height * 0.78, 470);
      const ox = (width - clothW) * 0.5;
      const oy = (height - clothH) * 0.46 + Math.sin(time * 1.4) * 5;
      const strips = 64;
      const sw = clothW / strips;

      const borderS = currentBorder();
      const bodyS = currentBody();
      const palluS = currentPallu() || bodyS;

      const borderTile = getBorderTile(borderS);
      const bodyTile = getBodyTile(bodyS);
      const palluArt = getPalluArtwork(palluS);

      // Soft ambient drop shadow on white floor behind floating saree
      ctx.save();
      ctx.shadowColor = 'rgba(28, 16, 12, 0.20)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetX = 6;
      ctx.shadowOffsetY = 18;
      ctx.fillStyle = 'rgba(0,0,0,0.02)';
      ctx.fillRect(ox + 16, oy + 16, clothW - 32, clothH - 24);
      ctx.restore();

      const palluFrac = 0.60;
      const borderFrac = 0.11;

      for (let i = 0; i < strips; i++) {
        const u = i / strips;
        const x = ox + i * sw;
        // Organic S-wave billowing along cloth width
        const waveY = Math.sin(u * 8.2 + time * 1.55) * 14 + Math.cos(u * 3.8) * 6;
        const slope = Math.cos(u * 8.2 + time * 1.55);

        const topY = oy + waveY;
        const palluH = clothH * palluFrac;
        const bodyH = clothH * (1 - palluFrac);

        if (u < borderFrac) {
          // Left Zari Border
          const bu = u / borderFrac;
          ctx.drawImage(borderTile, bu * borderTile.width, 0, borderTile.width / (strips * borderFrac), borderTile.height, x, topY, sw + 1.2, clothH);
        } else if (u > 1 - borderFrac) {
          // Right Zari Border (mirrored inward)
          const bu = (1 - u) / borderFrac;
          ctx.drawImage(borderTile, bu * borderTile.width, 0, borderTile.width / (strips * borderFrac), borderTile.height, x, topY, sw + 1.2, clothH);
        } else {
          const innerU = (u - borderFrac) / (1 - borderFrac * 2);
          const innerSlices = strips * (1 - borderFrac * 2);

          // Top 60%: Ornate Woven Peacock & Temple Gopuram Pallu!
          ctx.drawImage(
            palluArt,
            innerU * palluArt.width,
            0,
            palluArt.width / innerSlices,
            palluArt.height,
            x,
            topY,
            sw + 1.2,
            palluH + 1
          );

          // Bottom 40%: Chosen Body Silk (bounds-safe clean slice)
          const bSliceW = bodyTile.width / innerSlices;
          ctx.drawImage(
            bodyTile,
            Math.min(bodyTile.width - bSliceW, innerU * bodyTile.width),
            0,
            Math.max(1, bSliceW),
            bodyTile.height,
            x,
            topY + palluH,
            sw + 1.2,
            bodyH
          );
        }

        // Realistic 3D fold shading across wave crests & valleys
        if (slope > 0.05) {
          ctx.fillStyle = `rgba(255, 244, 224, ${(slope * 0.16).toFixed(3)})`;
          ctx.fillRect(x, topY, sw + 1.2, clothH);
        } else if (slope < -0.05) {
          ctx.fillStyle = `rgba(18, 6, 8, ${(-slope * 0.24).toFixed(3)})`;
          ctx.fillRect(x, topY, sw + 1.2, clothH);
        }
      }
    }

    function resize(dpr) {
      const r = canvas.parentElement.getBoundingClientRect();
      width = Math.max(260, r.width);
      height = Math.max(240, r.height);
      const scale = Math.min(dpr || 1, 1.65);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    }

    function render(frame) {
      const dt = Math.min(0.04, frame.dt || 0.016);
      shuttleX += (shuttleTarget - shuttleX) * Math.min(1, dt * 13);
      reedBeat = Math.max(0, reedBeat - dt * 5.2);

      ctx.clearRect(0, 0, width, height);

      if (mode === 'lifted') {
        liftAnim = Math.min(1, liftAnim + dt * 2.5);
        drawLiftedSaree(frame.time);
        return;
      }

      const isMobile = width < 520;
      const loomW = isMobile ? width * 0.96 : Math.min(width * 0.84, 590);
      const leftX = (width - loomW) * (isMobile ? 0.5 : 0.56);
      const postInset = isMobile ? 10 : 26;
      const warpInset = isMobile ? 28 : 48;
      const frontInset = isMobile ? 20 : 34;
      const topBeamY = height * 0.02;
      const heddleY = height * 0.16;
      const reedY = height * 0.26 + reedBeat * 7;
      const fellY = height * 0.34 + reedBeat * 9;
      const frontBeamY = height * 0.43;
      const hemY = height * 0.99;

      // 1. Rear receding loom frame + bamboo heddles
      const backLeft = leftX + loomW * (isMobile ? 0.09 : 0.13);
      const backW = loomW * (isMobile ? 0.82 : 0.74);
      drawWoodBar(backLeft, topBeamY + 62, backW, 9, false);
      drawWoodBar(leftX + loomW * 0.05, heddleY - 12, loomW * 0.9, 11, false);

      // Fine reed comb dents inside upper heddle
      ctx.strokeStyle = 'rgba(130, 108, 86, 0.55)';
      ctx.lineWidth = 1;
      for (let rx = leftX + loomW * 0.07; rx < leftX + loomW * 0.93; rx += 5) {
        ctx.beginPath();
        ctx.moveTo(rx, topBeamY + 68);
        ctx.lineTo(rx, heddleY + 42);
        ctx.stroke();
      }

      // 2. Heavy upright side castle posts + front legs going to floor (matching 12-the-loom.jpg!)
      drawWoodBar(leftX + postInset, topBeamY, 20, hemY - topBeamY, true);
      drawWoodBar(leftX + loomW - postInset - 20, topBeamY, 20, hemY - topBeamY, true);
      // Heavy top cross-beam
      drawWoodBar(leftX + 2, topBeamY, loomW - 4, 17, false);

      // 3. Converging taut colorful silk warp threads (Border + Body palettes!)
      const bSilk = currentBody();
      const bord = currentBorder();
      const warpCount = 96;
      for (let i = 0; i <= warpCount; i++) {
        const u = i / warpCount;
        const bx = backLeft + 14 + u * (backW - 28);
        const fx = leftX + warpInset + u * (loomW - warpInset * 2);
        const isBord = u < 0.115 || u > 0.885;
        let col = bord.c1;
        if (isBord) {
          col = i % 3 === 0 ? bord.c3 : bord.c1;
        } else {
          col = i % 4 === 0 ? bSilk.c3 : i % 2 === 0 ? bSilk.c1 : bSilk.c2;
        }
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(bx, topBeamY + 70);
        ctx.lineTo(fx, fellY);
        ctx.stroke();
      }

      // 4. Sley/beater bar holding reed
      drawWoodBar(leftX + (isMobile ? 6 : 18), reedY, loomW - (isMobile ? 12 : 36), 13, false);

      // 5. Perspective horizontal weave bed from fellY down to frontBeamY
      const clothTopW = loomW - warpInset * 2;
      const clothFrontW = loomW - frontInset * 2;
      const fellRows = 22;
      const bedH = frontBeamY - fellY;
      for (let r = 0; r < fellRows; r++) {
        const t0 = r / fellRows;
        const y0 = fellY + t0 * bedH;
        const rh = bedH / fellRows;
        const rw = clothTopW + (clothFrontW - clothTopW) * t0;
        const rx = leftX + (loomW - rw) * 0.5;
        drawClothSlice(wovenRows[r], r, rx, y0, rw, rh, 1.04);
      }

      // 6. Boat Shuttle resting outside left or gliding smoothly across loom!
      const shX = leftX - 42 + shuttleX * (loomW + 40);
      drawBoatShuttle(shX, fellY - 4);

      // 7. Round cylindrical wooden breast beam (extends beyond cloth slightly left & right)
      drawRoundedBreastBeam(leftX - 18, frontBeamY - 12, loomW + 36, 36);

      // 8. Woven cloth draping OVER the round front breast beam & hanging straight down!
      const hangTop = frontBeamY - 6;
      const hangH = hemY - hangTop;
      const hangRows = MAX_ROWS - fellRows;
      const rowH = hangH / hangRows;
      const hangX = leftX + (loomW - clothFrontW) * 0.5;

      for (let r = 0; r < hangRows; r++) {
        const rowObj = wovenRows[fellRows + r];
        if (!rowObj) break;
        const ry = hangTop + r * rowH;
        const relY = r / hangRows;
        const waveX = Math.sin(frame.time * 1.25 + r * 0.05) * 1.8 * relY;
        // Cylindrical highlight as cloth curves over top of wooden breast beam -> subtle shadow just below roll
        let beamLight = 1.0;
        if (r < 6) beamLight = 1.12 - r * 0.02;
        else if (r < 14) beamLight = 0.86 + (r - 6) * 0.018;
        drawClothSlice(rowObj, fellRows + r, hangX + waveX, ry, clothFrontW, rowH, beamLight);
      }

      // Soft vertical cloth drape shading & drop shadow against wood posts
      const drapeShade = ctx.createLinearGradient(hangX, 0, hangX + clothFrontW, 0);
      drapeShade.addColorStop(0, 'rgba(0, 0, 0, 0.22)');
      drapeShade.addColorStop(0.08, 'rgba(255, 255, 255, 0.06)');
      drapeShade.addColorStop(0.5, 'rgba(0, 0, 0, 0.02)');
      drapeShade.addColorStop(0.92, 'rgba(255, 255, 255, 0.05)');
      drapeShade.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
      ctx.fillStyle = drapeShade;
      ctx.fillRect(hangX, hangTop, clothFrontW, hangH);
    }

    syncUI();

    global.ARUVIStage.register('the-loom', section, {
      init: resize,
      resize: resize,
      render: render
    });
  }

  global.ARUVILoom = { init: init };
})(window);
