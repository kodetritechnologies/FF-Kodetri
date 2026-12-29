/**
 * ARUVI — Bottom Jelly Text Ribbon (Pseudocode 18)
 * Renders crisp native-DPI vector typography directly along a pointer-reactive
 * spring chain on desktop; lightweight CSS marquee on phones.
 */
(function (global) {
  'use strict';

  function init() {
    const wrap = document.getElementById('jelly-ribbon-wrap');
    const canvas = document.getElementById('jelly-ribbon-canvas');
    const cssTrack = document.getElementById('ribbon-css-track');
    if (!wrap || !canvas) return;

    const items = global.ARUVI_DATA.tickerItems || [];
    const textChunk = items.map((it) => `◆  ${it.title}  ${it.text}   `).join(' ');
    if (cssTrack) {
      cssTrack.innerHTML = `<span>${textChunk}</span><span>${textChunk}</span>`;
    }

    const isTouchPhone = global.matchMedia && global.matchMedia('(max-width: 767px)').matches;
    if (isTouchPhone || global.ARUVIStage.reducedMotion) {
      return;
    }

    const ctx = canvas.getContext('2d');
    const N = 36;
    const ys = new Float32Array(N);
    const vys = new Float32Array(N);
    let scrollOffset = 0;
    let width = 1280;
    let height = 36;
    let nativeDpr = global.devicePixelRatio || 1;

    // Pre-measure token widths once for crisp native-DPI fillText rendering (zero blurry image stretch!)
    const FONT_DIAMOND = '700 11px Inter, system-ui, -apple-system, sans-serif';
    const FONT_TITLE = '700 11.5px Inter, system-ui, -apple-system, sans-serif';
    const FONT_BODY = '500 12px Inter, system-ui, -apple-system, sans-serif';

    let tokens = [];
    let chunkWidth = 800;

    function measureTokens() {
      tokens = [];
      let x = 0;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        ctx.font = FONT_DIAMOND;
        const dStr = '◆  ';
        const dW = ctx.measureText(dStr).width;
        tokens.push({ str: dStr, font: FONT_DIAMOND, color: '#e2b65c', x: x, w: dW });
        x += dW;

        ctx.font = FONT_TITLE;
        const tStr = it.title + '  ';
        const tW = ctx.measureText(tStr).width;
        tokens.push({ str: tStr, font: FONT_TITLE, color: '#f6dc9c', x: x, w: tW });
        x += tW;

        ctx.font = FONT_BODY;
        const bStr = it.text + '     ';
        const bW = ctx.measureText(bStr).width;
        tokens.push({ str: bStr, font: FONT_BODY, color: 'rgba(255, 250, 244, 0.96)', x: x, w: bW });
        x += bW;
      }
      chunkWidth = Math.max(400, x);
    }

    function resize() {
      const r = wrap.getBoundingClientRect();
      width = Math.max(300, r.width);
      height = Math.max(32, r.height);
      nativeDpr = global.devicePixelRatio || 1;
      canvas.width = Math.round(width * nativeDpr);
      canvas.height = Math.round(height * nativeDpr);
      ctx.setTransform(nativeDpr, 0, 0, nativeDpr, 0, 0);
      measureTokens();
    }

    let lastPtrY = -100;
    wrap.addEventListener('pointermove', (e) => {
      const rect = wrap.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
      const ny = e.clientY - rect.top;
      const dy = lastPtrY < 0 ? 4 : Math.max(-10, Math.min(10, ny - lastPtrY));
      lastPtrY = ny;
      const idx = Math.max(1, Math.min(N - 2, Math.round(nx * (N - 1))));
      vys[idx - 1] += dy * 0.45;
      vys[idx] += dy * 0.85;
      vys[idx + 1] += dy * 0.45;
    });
    wrap.addEventListener('pointerleave', () => {
      lastPtrY = -100;
    });

    function sampleY(x) {
      const u = Math.max(0, Math.min(1, x / Math.max(1, width))) * (N - 1);
      const i0 = Math.floor(u);
      const i1 = Math.min(N - 1, i0 + 1);
      return ys[i0] + (ys[i1] - ys[i0]) * (u - i0);
    }

    function render(frame) {
      const dt = Math.min(0.033, frame.dt || 0.016);
      scrollOffset = (scrollOffset + dt * 44) % chunkWidth;

      // Keep baseline flat (0) at rest so typography stays 100% razor-sharp; wobble smoothly on pointer cross!
      for (let i = 0; i < N; i++) {
        const left = i > 0 ? ys[i - 1] : ys[i];
        const right = i < N - 1 ? ys[i + 1] : ys[i];
        const springF = -ys[i] * 34.0 + ((left + right) * 0.5 - ys[i]) * 42.0;
        vys[i] = (vys[i] + springF * dt) * 0.88;
      }
      for (let i = 0; i < N; i++) {
        ys[i] = Math.max(-7, Math.min(7, ys[i] + vys[i] * dt * 8));
        if (Math.abs(ys[i]) < 0.02 && Math.abs(vys[i]) < 0.02) {
          ys[i] = 0;
          vys[i] = 0;
        }
      }

      ctx.clearRect(0, 0, width, height);

      // Draw ribbon background
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, '#2a080f');
      bg.addColorStop(0.5, '#3b0b16');
      bg.addColorStop(1, '#1a0509');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Subtle wavy highlight line when pointer pokes the ribbon
      const hasWave = ys.some((v) => Math.abs(v) > 0.05);
      if (hasWave) {
        const sliceW = width / (N - 1);
        for (let i = 0; i < N - 1; i++) {
          if (Math.abs(ys[i]) > 0.05) {
            ctx.fillStyle = ys[i] > 0 ? 'rgba(255,220,170,0.06)' : 'rgba(0,0,0,0.16)';
            ctx.fillRect(i * sliceW, 0, sliceW + 1, height);
          }
        }
      }

      // Draw crisp vector text directly at device-pixel-snapped baseline
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const baseMidY = height * 0.5;
      const startCycle = -scrollOffset;

      for (let cycleX = startCycle; cycleX < width; cycleX += chunkWidth) {
        for (let tIdx = 0; tIdx < tokens.length; tIdx++) {
          const tk = tokens[tIdx];
          const drawX = cycleX + tk.x;
          if (drawX + tk.w < -20 || drawX > width + 20) continue;
          const waveY = hasWave ? sampleY(drawX + tk.w * 0.5) : 0;
          const drawY = Math.round((baseMidY + waveY) * nativeDpr) / nativeDpr;
          ctx.font = tk.font;
          ctx.fillStyle = tk.color;
          ctx.fillText(tk.str, drawX, drawY);
        }
      }
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        measureTokens();
        global.ARUVIStage.forceDrawOnce();
      });
    }

    global.ARUVIStage.register('ribbon', wrap, { init: resize, resize: resize, render: render }, true);
  }

  global.ARUVIRibbon = { init: init };
})(window);
