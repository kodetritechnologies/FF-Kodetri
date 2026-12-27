/* ==========================================================================
   PACK TEXTURES & WALL POP-OUT INGREDIENT SVG ART
   Loads the 9 official Lay's pack textures from window.REAL_PACK_ASSETS
   into WebGL CanvasTextures with zero CORS taint on file:// and http://.
   ========================================================================== */
window.PackTextures = (function () {
  const FRONT_CACHE = new Map();
  const BACK_CACHE = new Map();

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function createFrontTexture(flavor) {
    if (FRONT_CACHE.has(flavor.id)) return FRONT_CACHE.get(flavor.id);

    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = flavor.color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    FRONT_CACHE.set(flavor.id, texture);
    return texture;
  }

  function preloadRealPack(flavor) {
    const tex = createFrontTexture(flavor);
    const realSrc = flavor.packImage || (window.REAL_PACK_ASSETS && window.REAL_PACK_ASSETS[flavor.slug]);
    if (!realSrc) return Promise.resolve(tex);

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = function () {
        const canvas = tex.image;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        tex.needsUpdate = true;
        resolve(tex);
      };
      img.onerror = function () {
        resolve(tex);
      };
      img.src = realSrc;
    });
  }

  function preloadAll(flavors, onProgress) {
    let loaded = 0;
    const total = flavors.length;
    return Promise.all(
      flavors.map((fl) =>
        preloadRealPack(fl).then((tex) => {
          loaded++;
          if (onProgress) onProgress(Math.round((loaded / total) * 100));
          return tex;
        })
      )
    );
  }

  function createBackTexture(flavor) {
    if (BACK_CACHE.has(flavor.id)) return BACK_CACHE.get(flavor.id);
    const w = 512;
    const h = 768;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, flavor.deep);
    bg.addColorStop(0.5, flavor.color);
    bg.addColorStop(1, flavor.deep);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Center fin seam
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(w * 0.48, 0, 22, h);

    // Nutrition Facts block
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, 48, 170, 170, 260, 10);
    ctx.fill();
    ctx.fillStyle = '#141311';
    ctx.font = '900 22px "Archivo", sans-serif';
    ctx.fillText('Nutrition', 64, 206);
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText('160 CALORIES', 64, 236);
    ctx.fillRect(64, 248, 136, 4);
    for (let y = 270; y < 400; y += 22) {
      ctx.fillStyle = 'rgba(20,19,17,0.28)';
      ctx.fillRect(64, y, 136, 8);
    }

    // Barcode block
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, 300, 490, 145, 92, 8);
    ctx.fill();
    ctx.fillStyle = '#141311';
    for (let x = 315; x < 430; x += 6) {
      ctx.fillRect(x, 505, x % 12 === 0 ? 4 : 2, 58);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    BACK_CACHE.set(flavor.id, texture);
    return texture;
  }

  function getIngredientSvg(type) {
    switch (type) {
      case 'chili':
        return '<svg viewBox="0 0 100 100"><path d="M72 18c-8 2-12 12-10 18-16 14-36 32-36 52 14-4 32-18 44-42 6-12 12-22 2-28z" fill="#D91624" stroke="#6B050B" stroke-width="3"/><path d="M72 18c4-6 10-10 16-8" fill="none" stroke="#2D8C3C" stroke-width="5" stroke-linecap="round"/></svg>';
      case 'onion':
        return '<svg viewBox="0 0 100 100"><path d="M50 14c-6 16-28 28-28 48a28 28 0 0 0 56 0c0-20-22-32-28-48z" fill="#B52B52" stroke="#5A0E24" stroke-width="3"/><path d="M50 14v76M36 36c-6 14-6 36 4 50M64 36c6 14 6 36-4 50" fill="none" stroke="rgba(255,220,235,0.45)" stroke-width="2.5"/></svg>';
      case 'vinegar':
        return '<svg viewBox="0 0 100 100"><rect x="38" y="10" width="24" height="18" rx="4" fill="#B82323"/><path d="M36 28h28l12 18v38a8 8 0 0 1-8 8H32a8 8 0 0 1-8-8V46l12-18z" fill="#8C1818" stroke="#450808" stroke-width="3"/><rect x="32" y="48" width="36" height="24" rx="4" fill="#F4EAD2"/></svg>';
      case 'cheddar':
        return '<svg viewBox="0 0 100 100"><polygon points="15,68 85,48 52,18" fill="#FFC425" stroke="#B86B00" stroke-width="3"/><polygon points="15,68 85,48 85,78 15,88" fill="#F29400" stroke="#B86B00" stroke-width="3"/><circle cx="42" cy="68" r="6" fill="#C46A00"/><circle cx="66" cy="64" r="4" fill="#C46A00"/></svg>';
      case 'skewer':
        return '<svg viewBox="0 0 100 100"><line x1="18" y1="82" x2="86" y2="14" stroke="#E0C39A" stroke-width="5" stroke-linecap="round"/><rect x="28" y="54" width="20" height="18" rx="5" transform="rotate(-45 38 63)" fill="#9E2D16"/><rect x="46" y="36" width="20" height="18" rx="5" transform="rotate(-45 56 45)" fill="#2F8E3B"/><rect x="62" y="20" width="18" height="18" rx="5" transform="rotate(-45 71 29)" fill="#C94B19"/></svg>';
      case 'ketchup':
        return '<svg viewBox="0 0 100 100"><ellipse cx="50" cy="62" rx="34" ry="22" fill="#2A1512" stroke="#140907" stroke-width="3"/><ellipse cx="50" cy="54" rx="26" ry="15" fill="#C9221A"/><circle cx="42" cy="52" r="4" fill="#FF6E66"/></svg>';
      case 'cheese-toast':
        return '<svg viewBox="0 0 100 100"><rect x="18" y="24" width="64" height="54" rx="12" fill="#D4954B" stroke="#7A4917" stroke-width="3"/><polygon points="24,42 78,34 74,72 22,64" fill="#FFB91E"/></svg>';
      case 'potato':
      default:
        return '<svg viewBox="0 0 100 100"><ellipse cx="50" cy="54" rx="34" ry="26" transform="rotate(-22 50 54)" fill="#D29E5A" stroke="#805320" stroke-width="3"/><circle cx="38" cy="48" r="3" fill="#8C5D24"/><circle cx="62" cy="60" r="2.5" fill="#8C5D24"/><circle cx="52" cy="40" r="2" fill="#8C5D24"/></svg>';
    }
  }

  return {
    createFrontTexture,
    createBackTexture,
    preloadAll,
    getIngredientSvg
  };
})();
