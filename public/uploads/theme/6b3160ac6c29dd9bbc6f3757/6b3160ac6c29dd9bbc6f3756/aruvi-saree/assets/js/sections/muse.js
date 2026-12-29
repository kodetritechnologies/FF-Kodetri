/**
 * ARUVI — Section 5: The Muse ("One endless saree", Pseudocode 12)
 * Continuous 3D S-curving crimson & gold zari saree running through a dark theatre
 * with 10 woven photographic panels framed properly without cropping heads.
 */
(function (global) {
  'use strict';

  function init() {
    const section = document.getElementById('the-muse');
    const canvas = document.getElementById('muse-canvas');
    const counterEl = document.getElementById('muse-counter');
    const kindEl = document.getElementById('muse-kind');
    const titleEl = document.getElementById('muse-title');
    const descEl = document.getElementById('muse-desc');
    const priceEl = document.getElementById('muse-price');
    const prevBtn = document.getElementById('muse-prev');
    const nextBtn = document.getElementById('muse-next');
    const addBtn = document.getElementById('muse-add');
    const wishBtn = document.getElementById('muse-wish');
    if (!section || !canvas) return;

    const ctx = canvas.getContext('2d');
    const panels = global.ARUVI_DATA.musePanels;
    if (!panels || !panels.length) return;
    const loadedImgs = panels.map((p) => {
      const im = new Image();
      im.onload = () => global.ARUVIStage.forceDrawOnce();
      im.src = p.modelImg;
      return im;
    });

    let width = 1280;
    let height = 720;
    let spline = [];
    let scrollPos = 0.0;
    let velocity = 0;
    let dragging = false;
    let lastX = 0;
    let activePanelIdx = 0;
    let entrySlide = 1.0;
    let entered = false;

    function buildSpline() {
      spline = [];
      const steps = 190;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x =
          width * 1.12 * Math.pow(1 - u, 3) +
          width * 0.72 * 3 * Math.pow(1 - u, 2) * u +
          width * 0.34 * 3 * (1 - u) * Math.pow(u, 2) +
          -width * 0.16 * Math.pow(u, 3);
        const y =
          height * 0.18 * Math.pow(1 - u, 3) +
          height * 0.34 * 3 * Math.pow(1 - u, 2) * u +
          height * 0.48 * 3 * (1 - u) * Math.pow(u, 2) +
          height * 0.86 * Math.pow(u, 3);
        const depth = Math.sin(u * Math.PI * 0.86 + 0.14);
        const halfH = height * (0.11 + 0.255 * depth);
        const wave = Math.sin(u * 12.0) * 10 * (0.3 + depth);
        spline.push({ u, x, y: y + wave, halfH, depth });
      }
      for (let i = 0; i < spline.length; i++) {
        const prev = spline[Math.max(0, i - 1)];
        const nxt = spline[Math.min(spline.length - 1, i + 1)];
        const dx = nxt.x - prev.x;
        const dy = nxt.y - prev.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        spline[i].tx = dx / len;
        spline[i].ty = dy / len;
        spline[i].nx = -dy / len;
        spline[i].ny = dx / len;
      }
    }

    function sampleSpline(u) {
      const clamped = Math.max(0, Math.min(1, u));
      const f = clamped * (spline.length - 1);
      const i0 = Math.floor(f);
      const i1 = Math.min(spline.length - 1, i0 + 1);
      const t = f - i0;
      const a = spline[i0];
      const b = spline[i1];
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        nx: a.nx + (b.nx - a.nx) * t,
        ny: a.ny + (b.ny - a.ny) * t,
        tx: a.tx + (b.tx - a.tx) * t,
        ty: a.ty + (b.ty - a.ty) * t,
        halfH: a.halfH + (b.halfH - a.halfH) * t,
        depth: a.depth + (b.depth - a.depth) * t
      };
    }

    function syncUI(idx) {
      activePanelIdx = ((idx % panels.length) + panels.length) % panels.length;
      const p = panels[activePanelIdx];
      counterEl.textContent = `${activePanelIdx + 1} of ${panels.length}`;
      kindEl.textContent = p.kind;
      titleEl.textContent = p.name;
      descEl.textContent = p.desc;
      priceEl.textContent = global.ARUVIStore.formatINR(p.price);
      wishBtn.dataset.wishId = p.id;
      const wished = global.ARUVIStore.isWishlisted(p.id);
      wishBtn.classList.toggle('is-wishlisted', wished);
      wishBtn.textContent = wished ? '♥' : '♡';
    }

    prevBtn.addEventListener('click', () => { scrollPos -= 1; });
    nextBtn.addEventListener('click', () => { scrollPos += 1; });
    addBtn.addEventListener('click', () => {
      const p = panels[activePanelIdx];
      global.ARUVIStore.addToBag({ id: p.id, name: p.name, price: p.price, meta: p.kind, img: p.modelImg }, addBtn);
    });
    wishBtn.addEventListener('click', () => {
      const p = panels[activePanelIdx];
      global.ARUVIStore.toggleWishlist({ id: p.id, name: p.name, price: p.price, meta: p.kind, img: p.modelImg });
    });

    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      lastX = e.clientX;
      velocity = 0;
    });
    global.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      const delta = -dx / Math.max(240, width * 0.25);
      scrollPos += delta;
      velocity = delta * 18;
    });
    global.addEventListener('pointerup', () => { dragging = false; });

    function resize(dpr) {
      const r = section.getBoundingClientRect();
      width = Math.max(300, r.width);
      height = Math.max(400, r.height);
      const scale = Math.min(dpr || 1, 1.75);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      buildSpline();
    }

    function render(frame) {
      const dt = Math.min(0.04, frame.dt || 0.016);
      if (entered && entrySlide > 0.002) {
        entrySlide += (0 - entrySlide) * Math.min(1, dt * 3.8);
      }

      if (!dragging) {
        scrollPos += (0.12 + velocity) * dt;
        velocity *= 0.92;
      }

      ctx.clearRect(0, 0, width, height);
      ctx.save();
      if (entrySlide > 0.002) {
        ctx.translate(entrySlide * width * 0.85, 0);
      }

      // Draw continuous deep crimson PBR silk ribbon along spline
      const slices = 160;
      for (let i = 0; i < slices; i++) {
        const u0 = i / slices;
        const u1 = (i + 1) / slices;
        const p0 = sampleSpline(u0);
        const p1 = sampleSpline(u1);

        const ripple = Math.sin(u0 * 20 - scrollPos * 4.2 + frame.time * 1.2);
        const sheen = Math.pow(Math.max(0, 0.5 + 0.5 * ripple), 3.5) * p0.depth * 0.32;
        const shade = 0.28 + 0.54 * p0.depth + 0.14 * ripple;
        const rCol = Math.min(255, Math.round(62 + shade * 114 + sheen * 82));
        const gCol = Math.min(255, Math.round(5 + shade * 16 + sheen * 36));
        const bCol = Math.min(255, Math.round(12 + shade * 24 + sheen * 32));

        ctx.beginPath();
        ctx.moveTo(p0.x + p0.nx * p0.halfH, p0.y + p0.ny * p0.halfH);
        ctx.lineTo(p1.x + p1.nx * p1.halfH, p1.y + p1.ny * p1.halfH);
        ctx.lineTo(p1.x - p1.nx * p1.halfH, p1.y - p1.ny * p1.halfH);
        ctx.lineTo(p0.x - p0.nx * p0.halfH, p0.y - p0.ny * p0.halfH);
        ctx.closePath();
        ctx.fillStyle = `rgb(${rCol}, ${gCol}, ${bCol})`;
        ctx.fill();

        // Fine twin gold zari borders along upper and lower edges
        const bw0 = p0.halfH * 0.11;
        const bw1 = p1.halfH * 0.11;
        const goldAlpha = Math.min(0.95, 0.32 + 0.55 * p0.depth + sheen * 0.65);
        ctx.fillStyle = `rgba(224, 178, 82, ${goldAlpha})`;
        ctx.beginPath();
        ctx.moveTo(p0.x + p0.nx * p0.halfH, p0.y + p0.ny * p0.halfH);
        ctx.lineTo(p1.x + p1.nx * p1.halfH, p1.y + p1.ny * p1.halfH);
        ctx.lineTo(p1.x + p1.nx * (p1.halfH - bw1), p1.y + p1.ny * (p1.halfH - bw1));
        ctx.lineTo(p0.x + p0.nx * (p0.halfH - bw0), p0.y + p0.ny * (p0.halfH - bw0));
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(p0.x - p0.nx * p0.halfH, p0.y - p0.ny * p0.halfH);
        ctx.lineTo(p1.x - p1.nx * p1.halfH, p1.y - p1.ny * p1.halfH);
        ctx.lineTo(p1.x - p1.nx * (p1.halfH - bw1), p1.y - p1.ny * (p1.halfH - bw1));
        ctx.lineTo(p0.x - p0.nx * (p0.halfH - bw0), p0.y - p0.ny * (p0.halfH - bw0));
        ctx.fill();
      }

      // Draw 10 Woven Photographic Panels cleanly scaled so heads & feet fit cleanly
      const spacing = 0.27;
      const baseIndex = Math.floor(scrollPos - 2);
      let closestDist = Infinity;
      let closestPanel = activePanelIdx;

      for (let k = -2; k <= 4; k++) {
        const panelNum = baseIndex + k;
        const u = 0.5 + (panelNum - scrollPos) * spacing;
        if (u < 0.04 || u > 0.96) continue;

        const pt = sampleSpline(u);
        const pIdx = ((panelNum % panels.length) + panels.length) % panels.length;
        const dCenter = Math.abs(u - 0.5);
        if (dCenter < closestDist) {
          closestDist = dCenter;
          closestPanel = pIdx;
        }

        const pData = panels[pIdx];
        const im = loadedImgs[pIdx];
        const panelW = pt.halfH * 1.15;
        const panelH = pt.halfH * 1.50;

        ctx.save();
        ctx.translate(pt.x, pt.y);
        const tilt = Math.atan2(-pt.tx, -pt.ty) * 0.16;
        ctx.rotate(tilt);

        // Rich dark studio backdrop inside woven zari frame
        const bgGrad = ctx.createRadialGradient(0, -panelH * 0.1, panelW * 0.08, 0, 0, panelH * 0.72);
        bgGrad.addColorStop(0, pData.accent || '#681a24');
        bgGrad.addColorStop(0.55, pData.bg || '#1e1614');
        bgGrad.addColorStop(1, '#0d0707');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(-panelW * 0.5, -panelH * 0.5, panelW, panelH);

        // Ornate double gold zari frame border
        ctx.strokeStyle = '#ecc262';
        ctx.lineWidth = Math.max(1.5, pt.depth * 3.0);
        ctx.strokeRect(-panelW * 0.5, -panelH * 0.5, panelW, panelH);
        ctx.strokeStyle = 'rgba(236, 194, 98, 0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(-panelW * 0.5 + 5, -panelH * 0.5 + 5, panelW - 10, panelH - 10);

        if (im && im.complete && im.naturalWidth > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(-panelW * 0.5 + 3, -panelH * 0.5 + 3, panelW - 6, panelH - 6);
          ctx.clip();
          const aspect = im.naturalWidth / im.naturalHeight;
          // Fit FULL model cleanly inside frame height with top breathing space (zero head cut!)
          const dh = panelH * 0.94;
          const dw = dh * aspect;
          ctx.drawImage(im, -dw * 0.5, -panelH * 0.47, dw, dh);

          const goldVeil = Math.max(0, Math.min(0.78, (dCenter - 0.16) * 2.2));
          if (goldVeil > 0.03) {
            ctx.fillStyle = `rgba(148, 48, 22, ${goldVeil})`;
            ctx.fillRect(-panelW * 0.5, -panelH * 0.5, panelW, panelH);
          }
          ctx.restore();
        }

        // Woven gold paisley ornament on the crimson cloth flanking the frame
        ctx.fillStyle = 'rgba(230, 186, 92, 0.85)';
        ctx.beginPath();
        ctx.ellipse(-panelW * 0.64, -panelH * 0.20, 5.5 * pt.depth, 9.5 * pt.depth, 0.25, 0, Math.PI * 2);
        ctx.ellipse(-panelW * 0.64, panelH * 0.20, 6.5 * pt.depth, 6.5 * pt.depth, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      if (closestPanel !== activePanelIdx) {
        syncUI(closestPanel);
      }

      ctx.restore();
    }

    syncUI(0);
    global.ARUVIStage.register('the-muse', section, {
      init: resize,
      resize: resize,
      onEnter: () => { entered = true; },
      render: render
    });
  }

  global.ARUVIMuse = { init: init };
})(window);
