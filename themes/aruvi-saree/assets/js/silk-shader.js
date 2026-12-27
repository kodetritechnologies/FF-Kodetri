/**
 * ARUVI — Real Photographic Saree Cloth & Zari Engine (Canvas 2D Strip Physics)
 * Renders the user's real Kanjivaram silk photography from New folder (assets/silks/*)
 * with live breathing vertical cloth ripples, pointer wind deflection,
 * single-fold transition wipes (Pseudocode 8), and crisp golden footer typography.
 * 100% file:/// and http:// compatible with zero CORS tainting.
 */
(function (global) {
  'use strict';

  const imgCache = new Map();

  function loadSilkImg(src, onLoad) {
    if (!src) return null;
    const resolved = global.ARUVIAssetUrl ? global.ARUVIAssetUrl(src) : src;
    if (imgCache.has(resolved)) {
      const cached = imgCache.get(resolved);
      if (cached.complete && cached.naturalWidth > 0 && onLoad) onLoad();
      return cached;
    }
    const im = new Image();
    im.onload = () => {
      if (onLoad) onLoad();
      if (global.ARUVIStage) global.ARUVIStage.forceDrawOnce();
    };
    im.src = resolved;
    imgCache.set(resolved, im);
    return im;
  }

  function createPhotoSilkCanvas(canvas, options) {
    const opts = options || {};
    const ctx = canvas.getContext('2d');
    let width = 1280;
    let height = 720;

    let imgA = loadSilkImg(opts.silkImg);
    let imgB = imgA;

    const state = {
      warpA: opts.warp || '#b0186a',
      weftA: opts.weft || '#53187a',
      warpB: opts.warp || '#b0186a',
      weftB: opts.weft || '#53187a',
      wipe: -1,
      wipeDir: 1,
      stitchReveal: opts.mode === 'footer' ? 0 : 1,
      darkMode: opts.darkMode ? 1 : 0
    };

    if (document.fonts && document.fonts.ready && opts.mode === 'footer') {
      document.fonts.ready.then(() => {
        if (global.ARUVIStage) global.ARUVIStage.forceDrawOnce();
      });
    }

    function resize(dpr) {
      const r = canvas.getBoundingClientRect();
      const scale = Math.min(dpr || 1, 1.75);
      width = Math.max(2, Math.round(r.width));
      height = Math.max(2, Math.round(r.height));
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    }

    function setSilkA(silk) {
      state.warpA = silk.warp;
      state.weftA = silk.weft;
      if (silk.silkImg) imgA = loadSilkImg(silk.silkImg);
    }

    function setSilkB(silk) {
      state.warpB = silk.warp;
      state.weftB = silk.weft;
      if (silk.silkImg) imgB = loadSilkImg(silk.silkImg);
    }

    function drawClothImage(im, fallbackWarp, fallbackWeft, clipStartX, clipEndX, time, pointer, wipeLine, hasWipe) {
      if (clipEndX <= clipStartX) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(clipStartX, 0, clipEndX - clipStartX, height);
      ctx.clip();

      if (!im || !im.complete || !im.naturalWidth) {
        const g = ctx.createLinearGradient(0, 0, width, height);
        g.addColorStop(0, fallbackWarp);
        g.addColorStop(0.5, fallbackWeft);
        g.addColorStop(1, fallbackWarp);
        ctx.fillStyle = g;
        ctx.fillRect(clipStartX, 0, clipEndX - clipStartX, height);
        ctx.restore();
        return;
      }

      // Compute cover-fit crop from real 16:9 saree photo
      const imgAspect = im.naturalWidth / im.naturalHeight;
      const viewAspect = width / height;
      let sxBase = 0;
      let syBase = 0;
      let swTotal = im.naturalWidth;
      let shTotal = im.naturalHeight;

      if (viewAspect > imgAspect) {
        // Wider than 16:9 -> anchor bottom so the gold zari border stays cleanly anchored at bottom!
        shTotal = im.naturalWidth / viewAspect;
        syBase = im.naturalHeight - shTotal;
      } else {
        // Taller than 16:9 (e.g. phones/tablets) -> crop sides symmetrically, keep bottom zari border
        swTotal = im.naturalHeight * viewAspect;
        sxBase = (im.naturalWidth - swTotal) * 0.5;
      }

      // Draw in 68 smooth vertical cloth strips with gentle sway, pointer breeze, and fold-wipe compression
      const strips = 68;
      const ptrX = pointer && pointer.active ? pointer.localX : 0.5;
      const ptrAct = pointer && pointer.active ? 1 : 0;

      for (let i = 0; i < strips; i++) {
        const u0 = i / strips;
        const u1 = (i + 1) / strips;
        const x0 = u0 * width;
        const x1 = u1 * width;
        if (x1 < clipStartX - 4 || x0 > clipEndX + 4) continue;

        const uMid = (u0 + u1) * 0.5;
        // Subtle living cloth breath & pointer ripple
        const wave = Math.sin(uMid * 9.0 + time * 1.15) * 4.5 + Math.cos(uMid * 15.0 - time * 0.8) * 2.0;
        const dPtr = uMid - ptrX;
        const breeze = ptrAct * Math.exp(-dPtr * dPtr * 18.0) * Math.sin(dPtr * 18.0 - time * 3.0) * 6.5;

        // Lateral pinch near moving fold crest
        let foldOffsetY = 0;
        let lightBoost = 0;
        if (hasWipe) {
          const distW = Math.abs(uMid - wipeLine);
          const crest = Math.exp(-distW * distW * 85.0);
          foldOffsetY = -crest * 16.0;
          lightBoost = crest * 0.24;
        }

        const srcX = sxBase + u0 * swTotal;
        const srcW = (u1 - u0) * swTotal;
        const yShift = (wave + breeze) * 0.55 + foldOffsetY;

        ctx.drawImage(im, srcX, syBase, srcW + 0.5, shTotal, x0 - 0.5, yShift - 8, (x1 - x0) + 1.5, height + 20);

        // Subtle satin light shimmer along living wave crests
        const slopeShade = Math.cos(uMid * 9.0 + time * 1.15) * 0.045 + lightBoost;
        if (Math.abs(slopeShade) > 0.015) {
          ctx.fillStyle = slopeShade > 0
            ? `rgba(255, 240, 224, ${Math.min(0.28, slopeShade)})`
            : `rgba(10, 2, 8, ${Math.min(0.22, -slopeShade)})`;
          ctx.fillRect(x0 - 0.5, 0, (x1 - x0) + 1.2, height);
        }
      }

      ctx.restore();
    }

    function drawFooterOverlays() {
      // Soft dark atmospheric vignette for crisp footer link contrast
      const vig = ctx.createLinearGradient(0, height * 0.44, 0, height);
      vig.addColorStop(0, 'rgba(18, 3, 7, 0)');
      vig.addColorStop(0.38, 'rgba(20, 3, 8, 0.48)');
      vig.addColorStop(0.75, 'rgba(16, 2, 6, 0.62)');
      vig.addColorStop(1, 'rgba(12, 2, 5, 0.35)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, height * 0.44, width, height * 0.56);

      // Golden ARUVI Playfair Display Crest across upper cloth (matching 14-footer.jpg!)
      const reveal = Math.max(0, Math.min(1, state.stitchReveal));
      if (reveal <= 0.01) return;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width * reveal, height);
      ctx.clip();

      const word = opts.brandName || 'ARUVI';
      const isNarrow = width < 640;
      const targetW = width * (isNarrow ? 0.80 : 0.72);
      let fontSize = Math.round(height * (isNarrow ? 0.22 : 0.33));
      ctx.font = `700 ${fontSize}px "Playfair Display", Georgia, "Times New Roman", serif`;
      const measured = ctx.measureText(word).width;
      if (measured > targetW) {
        fontSize = Math.round(fontSize * (targetW / measured));
        ctx.font = `700 ${fontSize}px "Playfair Display", Georgia, "Times New Roman", serif`;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const cy = height * (isNarrow ? 0.19 : 0.27);
      // Clean soft drop shadow
      ctx.shadowColor = 'rgba(15, 2, 5, 0.58)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 8;

      const goldGrad = ctx.createLinearGradient(width * 0.2, cy - fontSize * 0.4, width * 0.8, cy + fontSize * 0.4);
      goldGrad.addColorStop(0, '#fff4bf');
      goldGrad.addColorStop(0.28, '#ecc464');
      goldGrad.addColorStop(0.55, '#d59d36');
      goldGrad.addColorStop(0.80, '#f4d77f');
      goldGrad.addColorStop(1, '#c58b25');

      ctx.fillStyle = goldGrad;
      ctx.fillText(word, width * 0.5, cy);
      ctx.restore();
    }

    function drawOpeningWordmarkBorder() {
      if (!opts.wovenWord) return;
      ctx.save();
      ctx.fillStyle = 'rgba(246, 212, 126, 0.88)';
      ctx.font = '700 30px "Playfair Display", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const by = height * 0.905;
      for (let x = 180; x < width; x += 360) {
        ctx.fillText(opts.wovenWord, x, by);
      }
      ctx.restore();
    }

    function render(params) {
      const t = params.time || 0;
      const ptr = params.pointer || { localX: 0.5, active: false };
      const hasWipe = state.wipe >= -0.15 && state.wipe <= 1.15;

      ctx.clearRect(0, 0, width, height);

      if (hasWipe) {
        const foldX = Math.max(0, Math.min(1, state.wipe)) * width;
        if (state.wipeDir > 0) {
          drawClothImage(imgB, state.warpB, state.weftB, 0, foldX, t, ptr, state.wipe, true);
          drawClothImage(imgA, state.warpA, state.weftA, foldX, width, t, ptr, state.wipe, true);
        } else {
          drawClothImage(imgA, state.warpA, state.weftA, 0, foldX, t, ptr, state.wipe, true);
          drawClothImage(imgB, state.warpB, state.weftB, foldX, width, t, ptr, state.wipe, true);
        }

        // Dramatic cylindrical fold crest shadow & sheen along foldX (Pseudocode 8)
        const crestGrad = ctx.createLinearGradient(foldX - 46, 0, foldX + 46, 0);
        crestGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        crestGrad.addColorStop(0.38, 'rgba(12, 4, 14, 0.45)');
        crestGrad.addColorStop(0.50, 'rgba(255, 240, 220, 0.28)');
        crestGrad.addColorStop(0.62, 'rgba(12, 4, 14, 0.48)');
        crestGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = crestGrad;
        ctx.fillRect(foldX - 46, 0, 92, height);
      } else {
        drawClothImage(imgA, state.warpA, state.weftA, 0, width, t, ptr, -1, false);
      }

      if (opts.mode === 'footer') {
        drawFooterOverlays();
      }
      if (opts.wovenWord) {
        drawOpeningWordmarkBorder();
      }
    }

    return {
      isWebGL: false,
      state: state,
      resize: resize,
      setSilkA: setSilkA,
      setSilkB: setSilkB,
      render: render
    };
  }

  // Also expose createSilkCanvas -> routes cleanly to photo-backed silk engine when silkImg is present!
  function createSilkCanvas(canvas, options) {
    return createPhotoSilkCanvas(canvas, options);
  }

  function hexToRgb01(hex) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
    return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
  }

  function drawZariBorder2D(ctx, x, y, w, h, goldHex, darkHex) {
    ctx.save();
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, darkHex || '#3a0a16');
    grad.addColorStop(0.18, goldHex || '#e6ba58');
    grad.addColorStop(0.32, darkHex || '#4b0d1b');
    grad.addColorStop(0.85, goldHex || '#cf9c36');
    grad.addColorStop(1, darkHex || '#2a060e');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  global.ARUVISilk = {
    createSilkCanvas: createSilkCanvas,
    createPhotoSilkCanvas: createPhotoSilkCanvas,
    loadSilkImg: loadSilkImg,
    drawZariBorder2D: drawZariBorder2D,
    hexToRgb01: hexToRgb01
  };
})(window);
