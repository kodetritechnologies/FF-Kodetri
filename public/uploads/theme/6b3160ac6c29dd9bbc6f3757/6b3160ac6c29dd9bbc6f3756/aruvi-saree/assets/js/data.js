/**
 * ARUVI — Centralized Brand, Palette & Section Data
 * Change brand constants here to update the entire site.
 */
(function (global) {
  'use strict';

  const currentScript = document.currentScript;
  const scriptSrc = currentScript && currentScript.src ? currentScript.src : '';
  const baseMatch = /^(.*?\/assets\/)js\//i.exec(scriptSrc);
  const ASSET_BASE = baseMatch ? baseMatch[1] : '/theme/assets/';

  function assetUrl(rel) {
    if (!rel || typeof rel !== 'string') return rel;
    if (/^(https?:|data:|blob:|\/)/i.test(rel)) return rel;
    return ASSET_BASE + rel.replace(/^(\.\/)+/, '').replace(/^assets\//, '');
  }

  function resolveHashTarget(href) {
    if (!href || typeof href !== 'string') return null;
    const hashIdx = href.indexOf('#');
    if (hashIdx === -1) return null;
    const pathPart = href.slice(0, hashIdx);
    const currentPath = (global.location && global.location.pathname) || '/';
    if (pathPart && pathPart !== '/' && pathPart !== currentPath) return null;
    const id = href.slice(hashIdx + 1);
    return id ? document.getElementById(id) : null;
  }

  global.ARUVIAssetUrl = assetUrl;
  global.ARUVIResolveHashTarget = resolveHashTarget;

  const ARUVI_DATA = {
    brand: {
      name: 'ARUVI',
      estd: '1952',
      city: 'Kanchipuram',
      tagline: 'Woven with heritage. Draped for today.',
      heroHeadlineTopLeft: 'Silk',
      heroHeadlineBotLeft: 'for the',
      heroHeadlineTopRight: 'woven',
      heroHeadlineBotRight: 'divine.',
      heroSub: 'Handwoven silk sarees from the temple looms of Kanchipuram, bordered in real zari.',
      footerCopyright: '© 2026 ARUVI, Kanchipuram. Estd 1952. Demo brand.'
    },

    navLinks: [
      { id: 'hero', label: 'Home' },
      { id: 'moods', label: 'Moods' },
      { id: 'try-the-look', label: 'Try the Look' },
      { id: 'the-muse', label: 'The Muse' },
      { id: 'all-sarees', label: 'All Sarees' },
      { id: 'the-rack', label: 'The Rack' },
      { id: 'reels', label: 'Reels' },
      { id: 'bridal', label: 'Bridal' },
      { id: 'the-loom', label: 'The Loom' }
    ],

    tickerItems: [
      { title: 'TRY THE LOOK', text: 'Eight Kanjivaram looks, styled head to toe' },
      { title: 'ALL SAREES', text: 'Every drape in one endless row' },
      { title: 'PURE ZARI', text: 'Silver-core zari woven into every temple border' },
      { title: 'THE RACK', text: 'Browse the full rail of silks' },
      { title: 'THE MUSE REELS', text: 'Five drapes, filmed the way they are lived in' },
      { title: 'BRIDAL', text: 'Heirloom bridal silks for the day that matters' },
      { title: 'THE LOOMS', text: 'Handwoven in Kanchipuram, one saree at a time' }
    ],

    // 8 Hero Silks (two-thread warp + weft recipe + cutout model + zari color)
    silks: [
      {
        id: 'magenta-shot',
        name: 'Magenta Shot Silk',
        subtitle: 'Shot silk, magenta on violet',
        price: 29800,
        warp: '#b0186a',
        weft: '#53187a',
        border: '#21175e',
        zari: '#ebbf5e',
        motif: 'paisley',
        swatchBg: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.10) 0 1px, transparent 1px 6px), linear-gradient(135deg, #c9186e 0%, #4d157d 100%)',
        silkImg: 'assets/silks/silk-magenta.webp',
        modelImg: 'assets/models/model-magenta.webp'
      },
      {
        id: 'turquoise-tide',
        name: 'Turquoise Tide',
        subtitle: 'Kanchipuram with fish pallu',
        price: 24600,
        warp: '#0d9492',
        weft: '#054454',
        border: '#073f44',
        zari: '#e6ba58',
        motif: 'peacock',
        swatchBg: 'repeating-linear-gradient(90deg, rgba(230,186,88,0.22) 0 1px, transparent 1px 6px), linear-gradient(135deg, #0d9492 0%, #054454 100%)',
        silkImg: 'assets/silks/silk-teal.webp',
        modelImg: 'assets/models/model-turquoise.webp'
      },
      {
        id: 'kumkum-bridal',
        name: 'Arakku Nischayam Silk',
        subtitle: 'Pure kumkum red, antique zari',
        price: 38700,
        warp: '#a41127',
        weft: '#4a0610',
        border: '#3b060d',
        zari: '#edd06d',
        motif: 'lotus',
        swatchBg: 'repeating-linear-gradient(90deg, rgba(242,202,102,0.24) 0 1.5px, transparent 1.5px 6px), linear-gradient(135deg, #b8152d 0%, #4a0610 100%)',
        silkImg: 'assets/silks/silk-crimson.webp',
        modelImg: 'assets/models/model-crimson.webp'
      },
      {
        id: 'royal-banarasi',
        name: 'Varanasi Amethyst',
        subtitle: 'Plum katan silk, kadhua florals',
        price: 32400,
        warp: '#751c98',
        weft: '#2a0845',
        border: '#38094b',
        zari: '#e0b355',
        motif: 'floral',
        swatchBg: 'repeating-linear-gradient(90deg, rgba(235,198,108,0.22) 0 1px, transparent 1px 5px), linear-gradient(135deg, #8720ad 0%, #2a0845 100%)',
        silkImg: 'assets/silks/silk-violet.webp',
        modelImg: 'assets/models/model-violet.webp'
      },
      {
        id: 'marigold-festive',
        name: 'Maalai Marigold',
        subtitle: 'Saffron shot silk, lamp border',
        price: 26900,
        warp: '#e87f12',
        weft: '#912f07',
        border: '#631d05',
        zari: '#f5d273',
        motif: 'chakram',
        swatchBg: 'repeating-linear-gradient(90deg, rgba(255,228,150,0.34) 0 1.5px, transparent 1.5px 5.5px), linear-gradient(135deg, #f08e16 0%, #912f07 100%)',
        silkImg: 'assets/silks/silk-marigold.webp',
        modelImg: 'assets/models/model-marigold.webp'
      },
      {
        id: 'emerald-temple',
        name: 'Maragatham Pattu',
        subtitle: 'Forest emerald with rudraksha zari',
        price: 28500,
        warp: '#0d7e4a',
        weft: '#053b23',
        border: '#4f101d',
        zari: '#e5b856',
        motif: 'rudraksha',
        swatchBg: 'repeating-linear-gradient(90deg, rgba(230,186,88,0.24) 0 1.5px, transparent 1.5px 6px), linear-gradient(135deg, #0f8e53 0%, #053b23 100%)',
        silkImg: 'assets/silks/silk-emerald.webp',
        modelImg: 'assets/models/model-emerald.webp'
      },
      {
        id: 'ivory-tissue',
        name: 'Sandhanam Tissue',
        subtitle: 'Ivory gold organza, hand-woven pallu',
        price: 22900,
        warp: '#efe3cb',
        weft: '#bfa678',
        border: '#8f7242',
        zari: '#f6d87e',
        motif: 'butti',
        swatchBg: 'repeating-linear-gradient(90deg, rgba(168,128,48,0.22) 0 1.5px, transparent 1.5px 6px), linear-gradient(135deg, #f5ecda 0%, #bfa678 100%)',
        silkImg: 'assets/silks/silk-ivory.webp',
        modelImg: 'assets/models/model-ivory.webp'
      },
      {
        id: 'sapphire-zari',
        name: 'Neelambari Zari',
        subtitle: 'Midnight indigo with silver-core gold',
        price: 31200,
        warp: '#16329e',
        weft: '#071242',
        border: '#0a1652',
        zari: '#ecc15e',
        motif: 'temple',
        swatchBg: 'repeating-linear-gradient(90deg, rgba(238,196,98,0.45) 0 1.2px, transparent 1.2px 6px), linear-gradient(135deg, #1d3fc0 0%, #071242 100%)',
        silkImg: 'assets/silks/silk-indigo.webp',
        modelImg: 'assets/models/model-indigo.webp'
      }
    ],

    // 6 Temple Arch Moods
    moods: [
      {
        id: 'wedding-edit',
        title: 'Wedding Edit',
        caption: 'Kumkum reds for the seven steps',
        warp: '#b01428',
        weft: '#530711',
        zari: '#e7bc5b',
        silkImg: 'assets/silks/silk-crimson.webp',
        backdrop: 'linear-gradient(180deg, #ead8c3 0%, #cfb290 55%, #8a6445 100%)',
        modelImg: 'assets/models/model-crimson.webp',
        target: '#bridal'
      },
      {
        id: 'kanchipuram-icons',
        title: 'Kanchipuram Icons',
        caption: 'Temple korvai borders in river light',
        warp: '#0a8989',
        weft: '#05444d',
        zari: '#e6bb5c',
        silkImg: 'assets/silks/silk-teal.webp',
        backdrop: 'linear-gradient(180deg, #dce9e8 0%, #99bdbb 55%, #4d7070 100%)',
        modelImg: 'assets/models/model-turquoise.webp',
        target: '#try-the-look'
      },
      {
        id: 'banarasi-heirlooms',
        title: 'Banarasi Heirlooms',
        caption: 'Twilight brocades woven on the ghat',
        warp: '#7d1da0',
        weft: '#360952',
        zari: '#e5b95b',
        silkImg: 'assets/silks/silk-violet.webp',
        backdrop: 'linear-gradient(180deg, #e5d8eb 0%, #ab8ec0 55%, #5c3f73 100%)',
        modelImg: 'assets/models/model-violet.webp',
        target: '#the-muse'
      },
      {
        id: 'festive-radiance',
        title: 'Festive Radiance',
        caption: 'Marigold, lamplight, laughter',
        warp: '#e77a14',
        weft: '#8f3107',
        zari: '#f5d272',
        silkImg: 'assets/silks/silk-marigold.webp',
        backdrop: 'radial-gradient(circle at 50% 25%, #f5ebd4 0%, #c8a26d 45%, #56452e 100%)',
        modelImg: 'assets/models/model-marigold.webp',
        target: '#all-sarees'
      },
      {
        id: 'zari-signatures',
        title: 'Zari Signatures',
        caption: 'Pure gold threads in leaf and flame',
        warp: '#0e8138',
        weft: '#063d1b',
        zari: '#e8bf5e',
        silkImg: 'assets/silks/silk-emerald.webp',
        backdrop: 'linear-gradient(180deg, #dfeae0 0%, #94b898 55%, #426146 100%)',
        modelImg: 'assets/models/model-emerald.webp',
        target: '#the-rack'
      },
      {
        id: 'bridal-elan',
        title: 'Bridal Élan',
        caption: 'Heirloom shot silks for every vow',
        warp: '#d1175c',
        weft: '#5d092b',
        zari: '#ecc364',
        silkImg: 'assets/silks/silk-magenta.webp',
        backdrop: 'linear-gradient(180deg, #f1dce2 0%, #cb95a6 55%, #6d3a4b 100%)',
        modelImg: 'assets/models/model-magenta.webp',
        target: '#the-loom'
      }
    ],

    // 8 Complete Looks in Try the Look (6 pieces each, with pinpoint zoom anchors on the model)
    looks: [
      {
        id: 'look-turquoise',
        name: 'Turquoise Tide',
        modelImg: 'assets/models/model-turquoise.webp',
        softImg: 'assets/models/soft-turquoise.webp',
        pieces: [
          { id: 'tt-saree', slot: 'saree', name: 'Turquoise Kanjivaram with Fish Pallu', price: 24600, img: 'assets/pieces/piece-saree.webp', filter: 'none', anchor: { x: 0.50, y: 0.63, zoom: 1.9 } },
          { id: 'tt-blouse', slot: 'blouse', name: 'Coral Rose Silk Blouse', price: 3900, img: 'assets/pieces/piece-blouse.webp', filter: 'none', anchor: { x: 0.45, y: 0.35, zoom: 2.35 } },
          { id: 'tt-choker', slot: 'choker', name: 'Coral and Pearl Choker', price: 8800, img: 'assets/pieces/piece-choker.webp', filter: 'none', anchor: { x: 0.47, y: 0.27, zoom: 2.95 } },
          { id: 'tt-earrings', slot: 'earrings', name: 'Coral Jhumka Pair', price: 4900, img: 'assets/pieces/piece-earrings.webp', filter: 'none', anchor: { x: 0.44, y: 0.21, zoom: 3.15 } },
          { id: 'tt-bangles', slot: 'bangles', name: 'Gold and Turquoise Bangles', price: 3400, img: 'assets/pieces/piece-bangles.webp', filter: 'none', anchor: { x: 0.58, y: 0.46, zoom: 2.65 } },
          { id: 'tt-belt', slot: 'belt', name: 'Conch Shell Ottiyanam', price: 10400, img: 'assets/pieces/piece-belt.webp', filter: 'none', anchor: { x: 0.47, y: 0.48, zoom: 2.75 } }
        ]
      },
      {
        id: 'look-magenta',
        name: 'Magenta Heritage',
        modelImg: 'assets/models/model-magenta.webp',
        softImg: 'assets/models/soft-magenta.webp',
        pieces: [
          { id: 'mh-saree', slot: 'saree', name: 'Magenta Shot Silk Kanjivaram', price: 29800, img: 'assets/pieces/piece-saree.webp', filter: 'hue-rotate(148deg) saturate(1.2)', anchor: { x: 0.50, y: 0.62, zoom: 1.9 } },
          { id: 'mh-blouse', slot: 'blouse', name: 'Violet Zari Elbow Blouse', price: 4200, img: 'assets/pieces/piece-blouse.webp', filter: 'hue-rotate(245deg) brightness(0.72) saturate(1.2)', anchor: { x: 0.45, y: 0.35, zoom: 2.35 } },
          { id: 'mh-choker', slot: 'choker', name: 'Kemp Temple Pearl Choker', price: 9400, img: 'assets/pieces/piece-choker.webp', filter: 'saturate(1.08)', anchor: { x: 0.48, y: 0.27, zoom: 2.95 } },
          { id: 'mh-earrings', slot: 'earrings', name: 'Peacock Gold Jhumkas', price: 5200, img: 'assets/pieces/piece-earrings.webp', filter: 'saturate(1.08)', anchor: { x: 0.44, y: 0.20, zoom: 3.1 } },
          { id: 'mh-bangles', slot: 'bangles', name: 'Ruby & Gold Kada Set', price: 3800, img: 'assets/pieces/piece-bangles.webp', filter: 'saturate(0.95) brightness(0.96)', anchor: { x: 0.57, y: 0.48, zoom: 2.6 } },
          { id: 'mh-belt', slot: 'belt', name: 'Lakshmi Temple Ottiyanam', price: 11200, img: 'assets/pieces/piece-belt.webp', filter: 'none', anchor: { x: 0.48, y: 0.47, zoom: 2.7 } }
        ]
      },
      {
        id: 'look-crimson',
        name: 'Kumkum Muhurtham',
        modelImg: 'assets/models/model-crimson.webp',
        softImg: 'assets/models/soft-crimson.webp',
        pieces: [
          { id: 'km-saree', slot: 'saree', name: 'Arakku Nischayam Bridal Silk', price: 38700, img: 'assets/pieces/piece-saree.webp', filter: 'hue-rotate(175deg) brightness(0.86) saturate(1.25)', anchor: { x: 0.50, y: 0.62, zoom: 1.9 } },
          { id: 'km-blouse', slot: 'blouse', name: 'Kumkum Maggam Silk Blouse', price: 5400, img: 'assets/pieces/piece-blouse.webp', filter: 'hue-rotate(-8deg) brightness(0.82) saturate(1.2)', anchor: { x: 0.47, y: 0.34, zoom: 2.35 } },
          { id: 'km-choker', slot: 'choker', name: 'Manga Mala Gold Choker', price: 12800, img: 'assets/pieces/piece-choker.webp', filter: 'saturate(1.1)', anchor: { x: 0.48, y: 0.27, zoom: 2.95 } },
          { id: 'km-earrings', slot: 'earrings', name: 'Bridal Ruby Jhumka Pair', price: 6200, img: 'assets/pieces/piece-earrings.webp', filter: 'saturate(1.08)', anchor: { x: 0.43, y: 0.20, zoom: 3.15 } },
          { id: 'km-bangles', slot: 'bangles', name: 'Pachai & Gold Bridal Bangles', price: 4200, img: 'assets/pieces/piece-bangles.webp', filter: 'brightness(0.98)', anchor: { x: 0.57, y: 0.47, zoom: 2.65 } },
          { id: 'km-belt', slot: 'belt', name: 'Ashtalakshmi Gold Ottiyanam', price: 13600, img: 'assets/pieces/piece-belt.webp', filter: 'saturate(1.15)', anchor: { x: 0.48, y: 0.49, zoom: 2.75 } }
        ]
      },
      {
        id: 'look-violet',
        name: 'Amethyst Loom',
        modelImg: 'assets/models/model-violet.webp',
        softImg: 'assets/models/soft-violet.webp',
        pieces: [
          { id: 'al-saree', slot: 'saree', name: 'Varanasi Amethyst Banarasi', price: 32400, img: 'assets/pieces/piece-saree.webp', filter: 'hue-rotate(115deg) brightness(0.88)', anchor: { x: 0.50, y: 0.62, zoom: 1.9 } },
          { id: 'al-blouse', slot: 'blouse', name: 'Champagne Brocade Blouse', price: 4600, img: 'assets/pieces/piece-blouse.webp', filter: 'hue-rotate(36deg) brightness(1.12) saturate(0.55)', anchor: { x: 0.48, y: 0.34, zoom: 2.35 } },
          { id: 'al-choker', slot: 'choker', name: 'Antique Kundan Choker', price: 9600, img: 'assets/pieces/piece-choker.webp', filter: 'saturate(0.95)', anchor: { x: 0.48, y: 0.26, zoom: 2.95 } },
          { id: 'al-earrings', slot: 'earrings', name: 'Pearl Drop Chandbalis', price: 5400, img: 'assets/pieces/piece-earrings.webp', filter: 'saturate(0.9)', anchor: { x: 0.44, y: 0.20, zoom: 3.1 } },
          { id: 'al-bangles', slot: 'bangles', name: 'Amethyst & Gold Bangles', price: 3600, img: 'assets/pieces/piece-bangles.webp', filter: 'brightness(0.95)', anchor: { x: 0.59, y: 0.46, zoom: 2.65 } },
          { id: 'al-belt', slot: 'belt', name: 'Filigree Zari Kamarbandh', price: 9800, img: 'assets/pieces/piece-belt.webp', filter: 'saturate(0.95)', anchor: { x: 0.49, y: 0.48, zoom: 2.7 } }
        ]
      },
      {
        id: 'look-marigold',
        name: 'Marigold Courtyard',
        modelImg: 'assets/models/model-marigold.webp',
        softImg: 'assets/models/soft-marigold.webp',
        pieces: [
          { id: 'mc-saree', slot: 'saree', name: 'Maalai Marigold Kanjivaram', price: 26900, img: 'assets/pieces/piece-saree.webp', filter: 'hue-rotate(-140deg) brightness(1.06) saturate(1.25)', anchor: { x: 0.50, y: 0.62, zoom: 1.9 } },
          { id: 'mc-blouse', slot: 'blouse', name: 'Saffron Temple Border Blouse', price: 3800, img: 'assets/pieces/piece-blouse.webp', filter: 'hue-rotate(25deg) brightness(1.02) saturate(1.2)', anchor: { x: 0.47, y: 0.34, zoom: 2.35 } },
          { id: 'mc-choker', slot: 'choker', name: 'Kasu Mala Gold Coin Choker', price: 10200, img: 'assets/pieces/piece-choker.webp', filter: 'saturate(1.1)', anchor: { x: 0.48, y: 0.27, zoom: 2.95 } },
          { id: 'mc-earrings', slot: 'earrings', name: 'Sunburst Gold Jhumkas', price: 4700, img: 'assets/pieces/piece-earrings.webp', filter: 'none', anchor: { x: 0.43, y: 0.21, zoom: 3.15 } },
          { id: 'mc-bangles', slot: 'bangles', name: 'Amber & Gold Stack', price: 3200, img: 'assets/pieces/piece-bangles.webp', filter: 'brightness(1.02)', anchor: { x: 0.58, y: 0.46, zoom: 2.65 } },
          { id: 'mc-belt', slot: 'belt', name: 'Lotus Temple Waist Belt', price: 9900, img: 'assets/pieces/piece-belt.webp', filter: 'none', anchor: { x: 0.48, y: 0.48, zoom: 2.75 } }
        ]
      },
      {
        id: 'look-emerald',
        name: 'Maragatham Grove',
        modelImg: 'assets/models/model-emerald.webp',
        softImg: 'assets/models/soft-emerald.webp',
        pieces: [
          { id: 'mg-saree', slot: 'saree', name: 'Maragatham Pattu Kanjivaram', price: 28500, img: 'assets/pieces/piece-saree.webp', filter: 'hue-rotate(-48deg) brightness(0.92) saturate(1.15)', anchor: { x: 0.50, y: 0.62, zoom: 1.9 } },
          { id: 'mg-blouse', slot: 'blouse', name: 'Arakku Maroon Zari Blouse', price: 4100, img: 'assets/pieces/piece-blouse.webp', filter: 'hue-rotate(-12deg) brightness(0.74) saturate(1.1)', anchor: { x: 0.47, y: 0.34, zoom: 2.35 } },
          { id: 'mg-choker', slot: 'choker', name: 'Emerald Kemp Choker', price: 10800, img: 'assets/pieces/piece-choker.webp', filter: 'saturate(1.05)', anchor: { x: 0.48, y: 0.27, zoom: 2.95 } },
          { id: 'mg-earrings', slot: 'earrings', name: 'Temple Bell Jhumkas', price: 5100, img: 'assets/pieces/piece-earrings.webp', filter: 'none', anchor: { x: 0.44, y: 0.20, zoom: 3.1 } },
          { id: 'mg-bangles', slot: 'bangles', name: 'Pachai Glass & Gold Bangles', price: 3500, img: 'assets/pieces/piece-bangles.webp', filter: 'saturate(1.05)', anchor: { x: 0.57, y: 0.47, zoom: 2.65 } },
          { id: 'mg-belt', slot: 'belt', name: 'Mayil Peacock Ottiyanam', price: 10900, img: 'assets/pieces/piece-belt.webp', filter: 'none', anchor: { x: 0.48, y: 0.48, zoom: 2.75 } }
        ]
      },
      {
        id: 'look-ivory',
        name: 'Sandhanam Light',
        modelImg: 'assets/models/model-ivory.webp',
        softImg: 'assets/models/soft-ivory.webp',
        pieces: [
          { id: 'sl-saree', slot: 'saree', name: 'Sandhanam Tissue Organza', price: 22900, img: 'assets/pieces/piece-saree.webp', filter: 'saturate(0.35) brightness(1.22)', anchor: { x: 0.50, y: 0.62, zoom: 1.9 } },
          { id: 'sl-blouse', slot: 'blouse', name: 'Ivory Sequin Zari Blouse', price: 4400, img: 'assets/pieces/piece-blouse.webp', filter: 'saturate(0.28) brightness(1.22)', anchor: { x: 0.47, y: 0.34, zoom: 2.35 } },
          { id: 'sl-choker', slot: 'choker', name: 'Freshwater Pearl Choker', price: 8900, img: 'assets/pieces/piece-choker.webp', filter: 'saturate(0.75) brightness(1.06)', anchor: { x: 0.48, y: 0.27, zoom: 2.95 } },
          { id: 'sl-earrings', slot: 'earrings', name: 'Pearl Cascade Jhumkas', price: 4600, img: 'assets/pieces/piece-earrings.webp', filter: 'saturate(0.8) brightness(1.05)', anchor: { x: 0.44, y: 0.21, zoom: 3.15 } },
          { id: 'sl-bangles', slot: 'bangles', name: 'Ivory & Antique Gold Stack', price: 3300, img: 'assets/pieces/piece-bangles.webp', filter: 'saturate(0.3) brightness(1.18)', anchor: { x: 0.58, y: 0.47, zoom: 2.65 } },
          { id: 'sl-belt', slot: 'belt', name: 'Pearl Temple Ottiyanam', price: 9400, img: 'assets/pieces/piece-belt.webp', filter: 'saturate(0.8) brightness(1.05)', anchor: { x: 0.48, y: 0.48, zoom: 2.75 } }
        ]
      },
      {
        id: 'look-indigo',
        name: 'Neelambari Dusk',
        modelImg: 'assets/models/model-indigo.webp',
        softImg: 'assets/models/soft-indigo.webp',
        pieces: [
          { id: 'nd-saree', slot: 'saree', name: 'Neelambari Zari Kanjivaram', price: 31200, img: 'assets/pieces/piece-saree.webp', filter: 'hue-rotate(48deg) brightness(0.82) saturate(1.2)', anchor: { x: 0.50, y: 0.62, zoom: 1.9 } },
          { id: 'nd-blouse', slot: 'blouse', name: 'Midnight Indigo Zari Blouse', price: 4300, img: 'assets/pieces/piece-blouse.webp', filter: 'hue-rotate(225deg) brightness(0.68) saturate(1.2)', anchor: { x: 0.47, y: 0.34, zoom: 2.35 } },
          { id: 'nd-choker', slot: 'choker', name: 'Antique Gold Temple Choker', price: 9900, img: 'assets/pieces/piece-choker.webp', filter: 'saturate(1.05)', anchor: { x: 0.48, y: 0.27, zoom: 2.95 } },
          { id: 'nd-earrings', slot: 'earrings', name: 'Kemp Dome Jhumkas', price: 5000, img: 'assets/pieces/piece-earrings.webp', filter: 'none', anchor: { x: 0.44, y: 0.21, zoom: 3.1 } },
          { id: 'nd-bangles', slot: 'bangles', name: 'Sapphire & Gold Bangles', price: 3700, img: 'assets/pieces/piece-bangles.webp', filter: 'brightness(0.92)', anchor: { x: 0.58, y: 0.46, zoom: 2.65 } },
          { id: 'nd-belt', slot: 'belt', name: 'Kanchipuram Gold Ottiyanam', price: 11000, img: 'assets/pieces/piece-belt.webp', filter: 'none', anchor: { x: 0.48, y: 0.48, zoom: 2.75 } }
        ]
      }
    ],

    // 10 Endless Saree ("The Muse") panels
    musePanels: [
      { id: 'muse-1', kind: 'Georgette silk', name: 'Wine Georgette Flight', desc: 'Plain wine drape, pallu caught mid-swirl.', price: 34800, modelImg: 'assets/models/model-crimson.webp', bg: '#212c30', accent: '#c92a3e' },
      { id: 'muse-2', kind: 'Kanjivaram silk', name: 'Saffron Muhurtham Gold', desc: 'Woven marigold silk with temple border.', price: 36200, modelImg: 'assets/models/model-marigold.webp', bg: '#1e1612', accent: '#e39026' },
      { id: 'muse-3', kind: 'Shot Kanjivaram', name: 'Magenta Twilight Weave', desc: 'Magenta warp on violet weft, pure silver zari.', price: 29800, modelImg: 'assets/models/model-magenta.webp', bg: '#251735', accent: '#cf2473' },
      { id: 'muse-4', kind: 'Kanchipuram Korvai', name: 'Turquoise River Drape', desc: 'Fish-motif pallu framed in antique temple gold.', price: 24600, modelImg: 'assets/models/model-turquoise.webp', bg: '#122628', accent: '#12989a' },
      { id: 'muse-5', kind: 'Banarasi Katan', name: 'Amethyst Court Brocade', desc: 'Hand-loomed kadhua florals on deep plum silk.', price: 32400, modelImg: 'assets/models/model-violet.webp', bg: '#24142b', accent: '#8e32a8' },
      { id: 'muse-6', kind: 'Temple Pattu', name: 'Maragatham Sanctum', desc: 'Forest green silk with rudraksha zari weave.', price: 28500, modelImg: 'assets/models/model-emerald.webp', bg: '#132419', accent: '#18854e' },
      { id: 'muse-7', kind: 'Tissue Organza', name: 'Sandhanam Whisper', desc: 'Gossamer ivory gold organza for evening light.', price: 22900, modelImg: 'assets/models/model-ivory.webp', bg: '#27221b', accent: '#d6ba84' },
      { id: 'muse-8', kind: 'Pure Zari Stripe', name: 'Neelambari Starlight', desc: 'Sapphire indigo laced with pure zari weft.', price: 31200, modelImg: 'assets/models/model-indigo.webp', bg: '#111936', accent: '#3358d4' },
      { id: 'muse-9', kind: 'Bridal Kanjivaram', name: 'Arakku Temple Flame', desc: 'Heirloom wedding crimson woven for six yards.', price: 38700, modelImg: 'assets/models/model-crimson.webp', bg: '#2b1014', accent: '#b81a30' },
      { id: 'muse-10', kind: 'Festive Tissue', name: 'Deepavali Gold Drape', desc: 'Amber silk catching every lamp in the room.', price: 27400, modelImg: 'assets/models/model-marigold.webp', bg: '#261a0e', accent: '#e09524' }
    ],

    // 42 Sarees catalog (Find your forever saree)
    allSarees: (function () {
      const baseCatalog = [
        { name: 'Sandhanam Organza', kind: 'Georgette', colour: 'Gold & Ivory', price: 15900, bg: 'linear-gradient(155deg,#8d69c9 0%,#4e237c 100%)', bottom: '#3f1557', modelImg: 'assets/models/model-ivory.webp', filter: 'none' },
        { name: 'Maalai Marigold Linen', kind: 'Cotton', colour: 'Orange & Yellow', price: 8900, bg: 'linear-gradient(155deg,#2bb2a6 0%,#0b6d6c 100%)', bottom: '#681140', modelImg: 'assets/models/model-marigold.webp', filter: 'none' },
        { name: 'Arakku Temple Silk', kind: 'Kanjivaram', colour: 'Red & Maroon', price: 28400, bg: 'linear-gradient(155deg,#f6c844 0%,#d18815 100%)', bottom: '#7a0f25', modelImg: 'assets/models/model-crimson.webp', filter: 'none' },
        { name: 'Kaavi Temple Kanjivaram', kind: 'Bridal', colour: 'Red & Maroon', price: 44200, bg: 'linear-gradient(155deg,#3ea3ea 0%,#1555a8 100%)', bottom: '#0f286e', modelImg: 'assets/models/model-crimson.webp', filter: 'hue-rotate(8deg) saturate(1.1)' },
        { name: 'Magenta Shot Silk', kind: 'Kanjivaram', colour: 'Magenta & Plum', price: 29800, bg: 'linear-gradient(155deg,#6f2dc2 0%,#33126b 100%)', bottom: '#4d0b39', modelImg: 'assets/models/model-magenta.webp', filter: 'none' },
        { name: 'Turquoise Fish Pallu', kind: 'Kanjivaram', colour: 'Blue & Teal', price: 24600, bg: 'linear-gradient(155deg,#f07a5f 0%,#b83333 100%)', bottom: '#07434d', modelImg: 'assets/models/model-turquoise.webp', filter: 'none' },
        { name: 'Varanasi Amethyst', kind: 'Banarasi & Paithani', colour: 'Magenta & Plum', price: 32400, bg: 'linear-gradient(155deg,#e4b45c 0%,#a87119 100%)', bottom: '#410e58', modelImg: 'assets/models/model-violet.webp', filter: 'none' },
        { name: 'Maragatham Temple Pattu', kind: 'Kanjivaram', colour: 'Green', price: 28500, bg: 'linear-gradient(155deg,#d85a77 0%,#831d37 100%)', bottom: '#09452a', modelImg: 'assets/models/model-emerald.webp', filter: 'none' },
        { name: 'Neelambari Zari Stripe', kind: 'Kanjivaram', colour: 'Blue & Teal', price: 31200, bg: 'linear-gradient(155deg,#f2c14e 0%,#c77d12 100%)', bottom: '#0b1854', modelImg: 'assets/models/model-indigo.webp', filter: 'none' },
        { name: 'Ponni Tissue Kanjivaram', kind: 'Bridal', colour: 'Gold & Ivory', price: 39600, bg: 'linear-gradient(155deg,#b43448 0%,#631120 100%)', bottom: '#583f1a', modelImg: 'assets/models/model-ivory.webp', filter: 'saturate(1.15) sepia(0.18)' },
        { name: 'Koorai Rani Checks', kind: 'Soft Silk', colour: 'Magenta & Plum', price: 18400, bg: 'linear-gradient(155deg,#35a79c 0%,#0f6262 100%)', bottom: '#681136', modelImg: 'assets/models/model-magenta.webp', filter: 'hue-rotate(-14deg) saturate(1.1)' },
        { name: 'Galli Sindoor Drape', kind: 'Georgette', colour: 'Red & Maroon', price: 19200, bg: 'linear-gradient(155deg,#ead18b 0%,#b88b2e 100%)', bottom: '#7a0e1d', modelImg: 'assets/models/model-crimson.webp', filter: 'brightness(1.06) saturate(1.15)' },
        { name: 'Kanchipuram Lotus Bloom', kind: 'Kanjivaram', colour: 'Orange & Yellow', price: 27400, bg: 'linear-gradient(155deg,#4f53b8 0%,#23256e 100%)', bottom: '#7c2b0a', modelImg: 'assets/models/model-marigold.webp', filter: 'saturate(1.08)' },
        { name: 'Pachai Muhurtham Silk', kind: 'Bridal', colour: 'Green', price: 37800, bg: 'linear-gradient(155deg,#e59c41 0%,#a8560d 100%)', bottom: '#0a4a2d', modelImg: 'assets/models/model-emerald.webp', filter: 'brightness(1.04)' }
      ];
      const prefixes = ['', 'Heirloom ', 'Sanctum ', 'Royal '];
      const items = [];
      for (let i = 0; i < 42; i++) {
        const b = baseCatalog[i % baseCatalog.length];
        const cycle = Math.floor(i / baseCatalog.length);
        const priceBump = cycle === 0 ? 0 : cycle === 1 ? 2600 : -1400;
        const kinds = ['Kanjivaram', 'Banarasi & Paithani', 'Bridal', 'Soft Silk', 'Georgette', 'Cotton'];
        const kind = cycle === 2 && i % 3 === 0 ? kinds[(i + 2) % kinds.length] : b.kind;
        items.push({
          id: 'saree-' + (i + 1),
          name: (cycle > 0 && i >= 14 ? prefixes[cycle] + b.name : b.name),
          kind: kind,
          colour: b.colour,
          price: Math.max(7900, b.price + priceBump),
          bg: b.bg,
          bottom: b.bottom,
          modelImg: b.modelImg,
          filter: b.filter
        });
      }
      return items;
    })(),

    // 25 Rack Items across categories
    rackCategories: [
      { id: 'all', label: 'All pieces', count: 25 },
      { id: 'silk-sarees', label: 'Silk Sarees', count: 9 },
      { id: 'half-sarees', label: 'Half Sarees', count: 4 },
      { id: 'full-blouses', label: 'Full-Sleeve Blouses', count: 4 },
      { id: 'half-blouses', label: 'Half-Sleeve Blouses', count: 8 },
      { id: 'checked-sarees', label: 'Checked Sarees', count: 5 },
      { id: 'zari-brocade', label: 'Zari & Brocade', count: 4 }
    ],

    rackItems: [
      { id: 'rk-1', name: 'Koorai Rani Checks', typeLabel: 'Silk saree', cats: ['silk-sarees', 'checked-sarees'], price: 18900, img: 'assets/rack/rack-checks-rani.webp', filter: 'none', sizes: ['Free Drape', '34', '36', '38', '40'], warp: '#c91b5e', weft: '#e4a72d' },
      { id: 'rk-2', name: 'Neelambari Royal Stripes', typeLabel: 'Silk saree', cats: ['silk-sarees', 'zari-brocade'], price: 24400, img: 'assets/rack/rack-indigo.webp', filter: 'none', sizes: ['Free Drape', '34', '36', '38', '40'], warp: '#1130a8', weft: '#0a1954' },
      { id: 'rk-3', name: 'Sandhanam Temple Butti', typeLabel: 'Silk saree', cats: ['silk-sarees', 'zari-brocade'], price: 21500, img: 'assets/rack/rack-ivory.webp', filter: 'none', sizes: ['Free Drape', '34', '36', '38'], warp: '#eae0cd', weft: '#bfa67c' },
      { id: 'rk-4', name: 'Koorai Madras Checks', typeLabel: 'Silk saree', cats: ['silk-sarees', 'checked-sarees'], price: 16900, img: 'assets/rack/rack-checks.webp', filter: 'none', sizes: ['34', '36', '38', '40', '42'], warp: '#c45b2d', weft: '#2d6870' },
      { id: 'rk-5', name: 'Magenta Shot Border', typeLabel: 'Silk saree', cats: ['silk-sarees'], price: 29800, img: 'assets/rack/rack-magenta.webp', filter: 'none', sizes: ['Free Drape', '36', '38', '40'], warp: '#cc1668', weft: '#521599' },
      { id: 'rk-6', name: 'Temple Gold Brocade', typeLabel: 'Silk saree', cats: ['silk-sarees', 'zari-brocade'], price: 32000, img: 'assets/rack/rack-gold.webp', filter: 'none', sizes: ['Free Drape', '34', '36', '38'], warp: '#c99b2a', weft: '#785610' },
      { id: 'rk-7', name: 'Mayil Kattam Checks', typeLabel: 'Silk saree', cats: ['silk-sarees', 'checked-sarees'], price: 17800, img: 'assets/rack/rack-checks-emerald.webp', filter: 'none', sizes: ['34', '36', '38', '40', '42'], warp: '#b99c2d', weft: '#2a634b' },
      { id: 'rk-8', name: 'Maragatham Madras Checks', typeLabel: 'Silk saree', cats: ['silk-sarees', 'checked-sarees'], price: 19400, img: 'assets/rack/rack-checks-emerald.webp', filter: 'none', sizes: ['34', '36', '38', '40'], warp: '#196f49', weft: '#a34a2c' },
      { id: 'rk-9', name: 'Kumkum Rose Checks', typeLabel: 'Silk saree', cats: ['silk-sarees', 'checked-sarees'], price: 18200, img: 'assets/rack/rack-checks-rani.webp', filter: 'none', sizes: ['34', '36', '38', '40', '42'], warp: '#b81a4b', weft: '#f0cad4' },
      { id: 'rk-10', name: 'Kaveri Half-Saree Set', typeLabel: 'Half saree', cats: ['half-sarees'], price: 22400, img: 'assets/rack/rack-crimson.webp', filter: 'none', sizes: ['34', '36', '38', '40'], warp: '#cf2d55', weft: '#df9a30' },
      { id: 'rk-11', name: 'Turquoise Pavadai Set', typeLabel: 'Half saree', cats: ['half-sarees'], price: 21200, img: 'assets/rack/rack-turquoise.webp', filter: 'none', sizes: ['34', '36', '38', '40'], warp: '#0d8d8f', weft: '#d6a442' },
      { id: 'rk-12', name: 'Vasantham Marigold Langa', typeLabel: 'Half saree', cats: ['half-sarees'], price: 20800, img: 'assets/rack/rack-marigold.webp', filter: 'none', sizes: ['34', '36', '38'], warp: '#de7814', weft: '#8f2c0b' },
      { id: 'rk-13', name: 'Pachai Temple Half-Saree', typeLabel: 'Half saree', cats: ['half-sarees'], price: 23100, img: 'assets/rack/rack-emerald.webp', filter: 'none', sizes: ['34', '36', '38', '40'], warp: '#107a45', weft: '#9c2333' },
      { id: 'rk-14', name: 'Arakku Full-Sleeve Blouse', typeLabel: 'Full-sleeve blouse', cats: ['full-blouses', 'zari-brocade'], price: 5800, img: 'assets/rack/rack-blouse-crimson.webp', filter: 'none', sizes: ['32', '34', '36', '38', '40', '42'], warp: '#98152b', weft: '#e4b756' },
      { id: 'rk-15', name: 'Neelam Velvet Zari Blouse', typeLabel: 'Full-sleeve blouse', cats: ['full-blouses'], price: 6100, img: 'assets/rack/rack-blouse-indigo.webp', filter: 'none', sizes: ['32', '34', '36', '38', '40'], warp: '#142d8a', weft: '#e2b555' },
      { id: 'rk-16', name: 'Emerald Brocade Full-Sleeve', typeLabel: 'Full-sleeve blouse', cats: ['full-blouses'], price: 5900, img: 'assets/rack/rack-blouse-emerald.webp', filter: 'none', sizes: ['34', '36', '38', '40', '42'], warp: '#0f7343', weft: '#e5b858' },
      { id: 'rk-17', name: 'Ivory Banarasi Full-Sleeve', typeLabel: 'Full-sleeve blouse', cats: ['full-blouses'], price: 6400, img: 'assets/rack/rack-blouse-ivory.webp', filter: 'none', sizes: ['34', '36', '38', '40'], warp: '#ebe0cc', weft: '#cba65d' },
      { id: 'rk-18', name: 'Coral Rose Maggam Blouse', typeLabel: 'Half-sleeve blouse', cats: ['half-blouses'], price: 3900, img: 'assets/rack/rack-blouse.webp', filter: 'none', sizes: ['32', '34', '36', '38', '40', '42'], warp: '#d85560', weft: '#e8c16d' },
      { id: 'rk-19', name: 'Kumkum Classic Kanchipuram', typeLabel: 'Half-sleeve blouse', cats: ['half-blouses'], price: 4200, img: 'assets/rack/rack-blouse-crimson.webp', filter: 'none', sizes: ['34', '36', '38', '40', '42'], warp: '#98152b', weft: '#e2b555' },
      { id: 'rk-20', name: 'Rani Pink Temple Sleeve', typeLabel: 'Half-sleeve blouse', cats: ['half-blouses'], price: 4400, img: 'assets/rack/rack-blouse-amethyst.webp', filter: 'none', sizes: ['34', '36', '38', '40'], warp: '#ca1d68', weft: '#ecc364' },
      { id: 'rk-21', name: 'Turquoise Korvai Blouse', typeLabel: 'Half-sleeve blouse', cats: ['half-blouses'], price: 4100, img: 'assets/rack/rack-blouse-turquoise.webp', filter: 'none', sizes: ['32', '34', '36', '38', '40'], warp: '#0d888b', weft: '#e3b859' },
      { id: 'rk-22', name: 'Amethyst Zari Elbow Blouse', typeLabel: 'Half-sleeve blouse', cats: ['half-blouses'], price: 4600, img: 'assets/rack/rack-blouse-amethyst.webp', filter: 'none', sizes: ['34', '36', '38', '40', '42'], warp: '#6e1d8c', weft: '#e2b555' },
      { id: 'rk-23', name: 'Marigold Tissue Blouse', typeLabel: 'Half-sleeve blouse', cats: ['half-blouses'], price: 4300, img: 'assets/rack/rack-blouse-gold.webp', filter: 'none', sizes: ['34', '36', '38', '40'], warp: '#e08319', weft: '#f2d06e' },
      { id: 'rk-24', name: 'Pachai Gold Border Blouse', typeLabel: 'Half-sleeve blouse', cats: ['half-blouses'], price: 4500, img: 'assets/rack/rack-blouse-emerald.webp', filter: 'none', sizes: ['34', '36', '38', '40', '42'], warp: '#0d7644', weft: '#e3b656' },
      { id: 'rk-25', name: 'Gold Tissue Brocade Blouse', typeLabel: 'Half-sleeve blouse', cats: ['half-blouses'], price: 4900, img: 'assets/rack/rack-blouse-gold.webp', filter: 'none', sizes: ['34', '36', '38', '40'], warp: '#cfa13b', weft: '#8f691b' }
    ],

    // 5 Upright Story Reels ("Silk, in motion")
    reels: [
      { id: 'reel-01', code: 'REEL 01', duration: '0:16', kind: 'TISSUE KANJIVARAM', name: 'Ponni Kanjivaram', place: 'Lamp room, Kanchipuram', price: 34200, modelImg: 'assets/models/model-marigold.webp', bg: 'linear-gradient(180deg, #985513 0%, #3d1d06 100%)' },
      { id: 'reel-02', code: 'REEL 02', duration: '0:31', kind: 'HAND-BLOCK COTTON', name: 'Marina Morning', place: 'Mylapore to the sea', price: 14800, modelImg: 'assets/models/model-ivory.webp', bg: 'linear-gradient(180deg, #876c55 0%, #2a2018 100%)' },
      { id: 'reel-03', code: 'REEL 03', duration: '0:17', kind: 'BANARASI KATAN', name: 'Kaali Banarasi', place: 'Studio, Varanasi red', price: 36500, modelImg: 'assets/models/model-crimson.webp', bg: 'linear-gradient(180deg, #741612 0%, #210706 100%)' },
      { id: 'reel-04', code: 'REEL 04', duration: '0:15', kind: 'KANJIVARAM SILK', name: 'Pachai Pattu', place: 'The bride\'s chamber', price: 28500, modelImg: 'assets/models/model-emerald.webp', bg: 'linear-gradient(180deg, #4b6137 0%, #1c2414 100%)' },
      { id: 'reel-05', code: 'REEL 05', duration: '0:38', kind: 'GEORGETTE SILK', name: 'Galli Sindoor', place: 'Old-city lanes', price: 26400, modelImg: 'assets/models/model-magenta.webp', bg: 'linear-gradient(180deg, #8f223d 0%, #2e0d15 100%)' }
    ],

    // 7 Bridal Brass Lamps
    bridalLooks: [
      { id: 'br-1', name: 'Vellai Pearl Mandapam', sub: 'Ivory tissue · Pure silver zari', price: 41200, modelImg: 'assets/models/model-ivory.webp', xPct: 10 },
      { id: 'br-2', name: 'Surya Marigold Drape', sub: 'Saffron Kanjivaram · Temple border', price: 34900, modelImg: 'assets/models/model-marigold.webp', xPct: 23 },
      { id: 'br-3', name: 'Thulasi Emerald Bridal', sub: 'Forest pattu · Rudraksha border', price: 36400, modelImg: 'assets/models/model-emerald.webp', xPct: 35.5 },
      { id: 'br-4', name: 'Arakku Nischayam Silk', sub: 'Kanjivaram · Temple border', price: 38700, modelImg: 'assets/models/model-crimson.webp', xPct: 50 },
      { id: 'br-5', name: 'Koorai Muhurtham', sub: 'Magenta shot silk · Nine-yard border', price: 42500, modelImg: 'assets/models/model-magenta.webp', xPct: 64.5 },
      { id: 'br-6', name: 'Karpagam Amethyst Zari', sub: 'Banarasi katan · Antique kadhua', price: 39800, modelImg: 'assets/models/model-violet.webp', xPct: 77 },
      { id: 'br-7', name: 'Neelam Twilight Bridal', sub: 'Sapphire silk · Korvai temple border', price: 37600, modelImg: 'assets/models/model-indigo.webp', xPct: 90 }
    ],

    // 10 Loom Silks ("Three silks, one weave")
    loomSilks: [
      { id: 'lm-1', name: 'Koorai Rani Checks', price: 18400, pattern: 'checks', c1: '#8b1644', c2: '#e2b54f', c3: '#c9235c', swatch: 'repeating-conic-gradient(#8b1644 0% 25%, #e2b54f 0% 50%) 0 0 / 12px 12px' },
      { id: 'lm-2', name: 'Neelambari Royal', price: 21800, pattern: 'stripes', c1: '#12298a', c2: '#081245', c3: '#e7bc5a', swatch: 'linear-gradient(135deg, #1b3cc0 0%, #071140 100%)' },
      { id: 'lm-3', name: 'Sandhanam Brocade', price: 19600, pattern: 'butti', c1: '#ebe1cf', c2: '#cfb991', c3: '#b98c35', swatch: 'radial-gradient(circle at 40% 40%, #f5efe3 0%, #cbb78e 100%)' },
      { id: 'lm-4', name: 'Koorai Madras Checks', price: 16900, pattern: 'madras', c1: '#b84c27', c2: '#2d6870', c3: '#e3b859', swatch: 'repeating-linear-gradient(0deg, #b84c27 0 6px, #2d6870 6px 12px, #e3b859 12px 15px)' },
      { id: 'lm-5', name: 'Magenta Shot Silk', price: 23400, pattern: 'shot', c1: '#d9196f', c2: '#4e128a', c3: '#ecc262', swatch: 'linear-gradient(135deg, #e01a74 0%, #4e128a 100%)' },
      { id: 'lm-6', name: 'Temple Gold Brocade', price: 32000, pattern: 'peacock', c1: '#7e6022', c2: '#574011', c3: '#f2d074', swatch: 'radial-gradient(circle at 40% 35%, #f2d074 0%, #7d5c18 100%)' },
      { id: 'lm-7', name: 'Marigold Stripes', price: 17500, pattern: 'checks', c1: '#d87a14', c2: '#2b5e4c', c3: '#f0cc6c', swatch: 'linear-gradient(135deg, #e3861a 0%, #8f3909 100%)' },
      { id: 'lm-8', name: 'Maragatham Checks', price: 20400, pattern: 'madras', c1: '#0f6a40', c2: '#133a6b', c3: '#e2b859', swatch: 'linear-gradient(135deg, #107847 0%, #0d325e 100%)' },
      { id: 'lm-9', name: 'Rani Tartan Zari', price: 19200, pattern: 'checks', c1: '#b81a52', c2: '#520b28', c3: '#f4c76a', swatch: 'repeating-linear-gradient(90deg, #b81a52 0 7px, #520b28 7px 14px)' },
      { id: 'lm-10', name: 'Arakku Temple Red', price: 24800, pattern: 'butti', c1: '#8e1326', c2: '#570713', c3: '#ecc05c', swatch: 'linear-gradient(135deg, #a6162c 0%, #4d0611 100%)' }
    ],

    footerLinks: [
      {
        heading: 'Shop',
        links: [
          { label: 'Silk sarees', href: '#all-sarees' },
          { label: 'Half sarees', href: '#the-rack' },
          { label: 'Full-sleeve blouses', href: '#the-rack' },
          { label: 'Half-sleeve blouses', href: '#the-rack' }
        ]
      },
      {
        heading: 'Explore',
        links: [
          { label: 'Our story', href: '#moods' },
          { label: 'Craftsmanship', href: '#the-loom' },
          { label: 'Try the look', href: '#try-the-look' },
          { label: 'Bridal collection', href: '#bridal' }
        ]
      },
      {
        heading: 'Support',
        links: [
          { label: 'Contact us', href: '#footer', action: 'visit' },
          { label: 'Shipping & delivery', href: '#all-sarees' },
          { label: 'Returns & exchanges', href: '#the-rack' }
        ]
      },
      {
        heading: 'Legal',
        links: [
          { label: 'Terms & conditions', href: '#footer' },
          { label: 'Privacy policy', href: '#footer' },
          { label: 'Back to top', href: '#hero' }
        ]
      }
    ]
  };

  function normalizeMediaUrls(data) {
    const keys = ['silkImg', 'modelImg', 'softImg', 'img'];
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) walk(node[i]);
        return;
      }
      for (const k of keys) {
        if (typeof node[k] === 'string') node[k] = assetUrl(node[k]);
      }
      for (const prop of Object.keys(node)) {
        if (node[prop] && typeof node[prop] === 'object') walk(node[prop]);
      }
    };
    walk(data);
  }

  function safeJson(raw, fallback) {
    if (!raw || typeof raw !== 'string') return fallback;
    try { return JSON.parse(raw); } catch (_) { return fallback; }
  }

  function hydrateFromThemeDb(data) {
    const db = global.__THEME_DATA__;
    if (!db || db.preview) return;

    if (db.site && db.site.name) {
      data.brand.name = String(db.site.name);
      data.brand.footerCopyright = '© 2026 ' + db.site.name + '. All rights reserved.';
    }

    const products = Array.isArray(db.products) ? db.products : null;
    if (products) {
      const variantMap = {};
      products.forEach((p) => {
        const vid = Array.isArray(p.variants) && p.variants[0] ? String(p.variants[0].id || '') : '';
        if (!vid) return;
        variantMap[p.slug] = vid;
        variantMap[p.slug + '-saree'] = vid;
        variantMap['look-' + p.slug + '-full'] = vid;
        variantMap['look-' + p.slug] = vid;
        if (p.id) variantMap[String(p.id)] = vid;
      });
      data.productVariantMap = variantMap;
      data.fallbackVariantId = (products.find((p) => Array.isArray(p.variants) && p.variants[0])?.variants?.[0]?.id || '');

      const heroProds = products.filter((p) => String((p.customFields || {}).is_hero_silk) === 'true');
      data.silks = heroProds.map((p) => {
        const cf = p.customFields || {};
        const vid = Array.isArray(p.variants) && p.variants[0] ? String(p.variants[0].id || '') : '';
        return {
          id: p.slug,
          variantId: vid,
          name: p.name,
          subtitle: cf.hero_subtitle || p.shortDescription || '',
          price: Number(p.priceMin) || 0,
          warp: cf.warp_color || '#b0186a',
          weft: cf.weft_color || '#53187a',
          border: cf.border_color || '#21175e',
          zari: cf.zari_color || '#ebbf5e',
          motif: cf.motif || 'paisley',
          swatchBg: cf.swatch_bg || 'linear-gradient(135deg, ' + (cf.warp_color || '#b0186a') + ' 0%, ' + (cf.weft_color || '#53187a') + ' 100%)',
          silkImg: cf.silk_texture_image || p.image || '',
          modelImg: p.image || ''
        };
      });

      const defaultAnchors = {
        saree: { x: 0.5, y: 0.62, zoom: 1.9 },
        blouse: { x: 0.45, y: 0.35, zoom: 2.35 },
        choker: { x: 0.48, y: 0.27, zoom: 2.95 },
        earrings: { x: 0.44, y: 0.2, zoom: 3.1 },
        bangles: { x: 0.57, y: 0.48, zoom: 2.6 },
        belt: { x: 0.48, y: 0.47, zoom: 2.7 }
      };

      const lookPairs = products
        .filter((p) => {
          const cf = p.customFields || {};
          return cf.look_name || cf.blouse_name || cf.jhumka_name;
        })
        .map((p) => {
          const cf = p.customFields || {};
          const cfg = safeJson(cf.look_anchors_json, {});
          const anchors = cfg.anchors || defaultAnchors;
          const pieces = [
            { id: p.slug + '-saree', slot: 'saree', name: p.name, price: Number(p.priceMin) || 0, img: 'assets/pieces/piece-saree.webp', filter: cfg.sareeFilter || 'none', anchor: anchors.saree || defaultAnchors.saree },
            cf.blouse_name ? { id: p.slug + '-blouse', slot: 'blouse', name: cf.blouse_name, price: Number(cf.blouse_price) || 0, img: cf.blouse_image || 'assets/pieces/piece-blouse.webp', filter: cfg.blouseFilter || 'none', anchor: anchors.blouse || defaultAnchors.blouse } : null,
            cf.choker_name ? { id: p.slug + '-choker', slot: 'choker', name: cf.choker_name, price: Number(cf.choker_price) || 0, img: cf.choker_image || 'assets/pieces/piece-choker.webp', filter: cfg.chokerFilter || 'none', anchor: anchors.choker || defaultAnchors.choker } : null,
            cf.jhumka_name ? { id: p.slug + '-earrings', slot: 'earrings', name: cf.jhumka_name, price: Number(cf.jhumka_price) || 0, img: cf.jhumka_image || 'assets/pieces/piece-earrings.webp', filter: cfg.earringsFilter || 'none', anchor: anchors.earrings || defaultAnchors.earrings } : null,
            cf.bangles_name ? { id: p.slug + '-bangles', slot: 'bangles', name: cf.bangles_name, price: Number(cf.bangles_price) || 0, img: cf.bangles_image || 'assets/pieces/piece-bangles.webp', filter: cfg.banglesFilter || 'none', anchor: anchors.bangles || defaultAnchors.bangles } : null,
            cf.belt_name ? { id: p.slug + '-belt', slot: 'belt', name: cf.belt_name, price: Number(cf.belt_price) || 0, img: cf.belt_image || 'assets/pieces/piece-belt.webp', filter: cfg.beltFilter || 'none', anchor: anchors.belt || defaultAnchors.belt } : null
          ].filter(Boolean);
          return {
            _order: Number(cfg.order) || 999,
            id: 'look-' + p.slug,
            name: cf.look_name || p.name,
            modelImg: p.image || '',
            softImg: cf.soft_model_image || p.image || '',
            pieces
          };
        })
        .sort((a, b) => a._order - b._order);
      data.looks = lookPairs;

      const foreverProds = products.filter((p) => {
        const cf = p.customFields || {};
        return String(cf.is_forever_saree) === 'true' || (p.categories || []).some((c) => c.slug === 'forever-sarees');
      });
      data.allSarees = foreverProds.map((p) => {
        const cf = p.customFields || {};
        const catKind = (p.categories || []).find((c) => c.slug !== 'forever-sarees');
        const vid = Array.isArray(p.variants) && p.variants[0] ? String(p.variants[0].id || '') : '';
        return {
          id: p.slug,
          variantId: vid,
          name: p.name,
          kind: cf.silk_type || (catKind ? catKind.name : 'Kanjivaram'),
          colour: cf.colour_group || 'Gold & Ivory',
          price: Number(p.priceMin) || 0,
          bg: cf.card_bg || 'linear-gradient(155deg,#6f2dc2 0%,#33126b 100%)',
          bottom: cf.card_bottom || '#4d0b39',
          modelImg: p.image || '',
          filter: cf.image_filter || 'none'
        };
      });

      const rackSlugs = ['silk-sarees', 'half-sarees', 'full-blouses', 'half-blouses', 'checked-sarees', 'zari-brocade'];
      const rackProds = products.filter((p) => {
        const cf = p.customFields || {};
        return String(cf.is_rack_piece) === 'true' || (p.categories || []).some((c) => rackSlugs.includes(c.slug));
      });
      data.rackItems = rackProds.map((p) => {
        const cf = p.customFields || {};
        const sizes = String(cf.sizes || 'Free Drape, 34, 36, 38, 40').split(',').map((s) => s.trim()).filter(Boolean);
        const vid = Array.isArray(p.variants) && p.variants[0] ? String(p.variants[0].id || '') : '';
        return {
          id: p.slug,
          variantId: vid,
          name: p.name,
          typeLabel: cf.silk_type || p.shortDescription || 'Silk saree',
          cats: (p.categories || []).map((c) => c.slug),
          price: Number(p.priceMin) || 0,
          img: cf.rack_image || p.image || '',
          filter: cf.image_filter || 'none',
          sizes: sizes.length ? sizes : ['Free Drape'],
          warp: cf.warp_color || '#c91b5e',
          weft: cf.weft_color || '#e4a72d'
        };
      });

      const dbCats = Array.isArray(db.categories) ? db.categories : [];
      const rackCatRows = rackSlugs
        .map((slug) => {
          const cat = dbCats.find((c) => c.slug === slug);
          if (!cat) return null;
          const cnt = data.rackItems.filter((it) => it.cats.includes(slug)).length;
          return cnt > 0 ? { id: slug, label: cat.name, count: cnt } : null;
        })
        .filter(Boolean);
      data.rackCategories = [{ id: 'all', label: 'All pieces', count: data.rackItems.length }].concat(rackCatRows);
    }

    const mods = db.modules || {};
    if (Array.isArray(mods['aruvi-moods'])) {
      data.moods = mods['aruvi-moods'].map((r) => ({
        id: r.slug || r.dom_id,
        title: r.title || '',
        caption: r.caption || '',
        warp: r.warp || '#b01428',
        weft: r.weft || '#530711',
        zari: r.zari || '#e7bc5b',
        silkImg: r.silk_image || '',
        backdrop: r.backdrop || 'linear-gradient(180deg, #ead8c3 0%, #8a6445 100%)',
        modelImg: r.image || '',
        target: r.target || '#all-sarees'
      }));
    }
    if (Array.isArray(mods['aruvi-muse'])) {
      data.musePanels = mods['aruvi-muse'].map((r) => ({
        id: r.slug || r.dom_id,
        kind: r.kind || 'Kanjivaram silk',
        name: r.title || '',
        desc: r.description || '',
        price: Number(r.price) || 0,
        modelImg: r.image || '',
        bg: r.bg || '#212c30',
        accent: r.accent || '#c92a3e'
      }));
    }
    if (Array.isArray(mods['aruvi-reels'])) {
      data.reels = mods['aruvi-reels'].map((r) => ({
        id: r.slug || r.dom_id,
        code: r.code || 'REEL',
        duration: r.duration || '0:20',
        kind: r.kind || 'SILK',
        name: r.title || '',
        place: r.place || '',
        price: Number(r.price) || 0,
        modelImg: r.image || '',
        bg: r.bg || 'linear-gradient(180deg, #741612 0%, #210706 100%)'
      }));
    }
    if (Array.isArray(mods['aruvi-bridal'])) {
      data.bridalLooks = mods['aruvi-bridal'].map((r, i, arr) => ({
        id: r.slug || r.dom_id,
        name: r.title || '',
        sub: r.subtitle || '',
        price: Number(r.price) || 0,
        modelImg: r.image || '',
        xPct: Number(r.x_pct) || (10 + (80 * i) / Math.max(1, arr.length - 1))
      }));
    }
    if (Array.isArray(mods['aruvi-loom'])) {
      data.loomSilks = mods['aruvi-loom'].map((r) => ({
        id: r.slug || r.dom_id,
        name: r.title || '',
        price: Number(r.price) || 0,
        pattern: r.pattern || 'checks',
        c1: r.c1 || '#8b1644',
        c2: r.c2 || '#e2b54f',
        c3: r.c3 || '#c9235c',
        swatch: r.swatch || 'linear-gradient(135deg, #8b1644 0%, #e2b54f 100%)'
      }));
    }
    if (Array.isArray(mods['aruvi-ticker'])) {
      data.tickerItems = mods['aruvi-ticker'].map((r) => ({
        title: r.title || '',
        text: r.description || ''
      }));
    }
  }

  hydrateFromThemeDb(ARUVI_DATA);
  normalizeMediaUrls(ARUVI_DATA);
  global.ARUVI_DATA = ARUVI_DATA;
})(window);
