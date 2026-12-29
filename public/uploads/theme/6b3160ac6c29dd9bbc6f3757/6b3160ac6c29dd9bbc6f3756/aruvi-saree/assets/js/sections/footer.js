/**
 * ARUVI — Section 11: Footer (Pseudocode 4)
 * Same silk & gold shader recipe as Hero, with ARUVI crest stitched across
 * the upper cloth as the visitor arrives.
 */
(function (global) {
  'use strict';

  function init() {
    const section = document.getElementById('footer');
    const canvas = document.getElementById('footer-canvas');
    const form = document.getElementById('footer-newsletter-form');
    const emailInput = document.getElementById('footer-email');
    if (!section || !canvas) return;

    const brandNode = document.querySelector('[data-edit="brand_name"], [data-brand-name]');
    const brandWord = (brandNode && brandNode.textContent.trim()) || global.ARUVI_DATA.brand.name;

    const engine = global.ARUVISilk.createSilkCanvas(canvas, {
      mode: 'footer',
      brandName: brandWord,
      silkImg: global.ARUVIAssetUrl ? global.ARUVIAssetUrl('assets/silks/silk-footer.webp') : 'assets/silks/silk-footer.webp',
      warp: '#881122',
      weft: '#36040d',
      border: '#240308',
      zari: '#ecc15e',
      darkMode: true
    });

    let entered = false;
    let stitchProgress = global.ARUVIStage.reducedMotion ? 1 : 0;

    if (form && emailInput) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = emailInput.value.trim();
        if (!val) {
          global.ARUVIStore.showToast('Please enter an email address');
          return;
        }
        emailInput.value = '';
        global.ARUVIStore.showToast('Thank you for joining the ' + brandWord + ' chronicle');
      });
    }

    document.querySelectorAll('.footer-col a[href*="#"]').forEach((a) => {
      a.addEventListener('click', (e) => {
        const href = a.getAttribute('href');
        const target = global.ARUVIResolveHashTarget
          ? global.ARUVIResolveHashTarget(href)
          : document.querySelector(href);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: global.ARUVIStage.reducedMotion ? 'auto' : 'smooth' });
        }
      });
    });

    global.ARUVIStage.register('footer', section, {
      init: (dpr) => {
        engine.resize(dpr);
      },
      resize: (dpr) => {
        engine.resize(dpr);
      },
      onEnter: () => {
        entered = true;
      },
      render: (frame) => {
        if (entered && stitchProgress < 1) {
          stitchProgress = Math.min(1, stitchProgress + frame.dt * 0.72);
        }
        engine.state.stitchReveal = stitchProgress;
        engine.render(frame);
      }
    });
  }

  global.ARUVIFooter = { init: init };
})(window);
