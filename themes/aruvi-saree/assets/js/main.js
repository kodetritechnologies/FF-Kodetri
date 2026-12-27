/**
 * ARUVI — Application Entrypoint
 */
(function (global) {
  'use strict';

  function boot() {
    if (global.__ARUVI_BOOTED__) return;
    global.__ARUVI_BOOTED__ = true;

    const brand = global.ARUVI_DATA.brand;
    const primaryBrand = document.querySelector('[data-edit="brand_name"], [data-brand-name]');
    const resolvedBrand = (primaryBrand && primaryBrand.textContent.trim()) || brand.name;

    document.querySelectorAll('[data-brand-name]').forEach((el) => {
      if (!el.textContent.trim() || el === primaryBrand) {
        if (!el.textContent.trim()) el.textContent = resolvedBrand;
      } else {
        el.textContent = resolvedBrand;
      }
    });
    const footerCopy = document.getElementById('footer-copyright');
    if (footerCopy && !footerCopy.textContent.trim()) {
      footerCopy.textContent = brand.footerCopyright;
    }

    document.querySelectorAll('.hero-cta-row a[href*="#"]').forEach((anchor) => {
      anchor.addEventListener('click', (e) => {
        const target = global.ARUVIResolveHashTarget && global.ARUVIResolveHashTarget(anchor.getAttribute('href'));
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: global.ARUVIStage.reducedMotion ? 'auto' : 'smooth' });
        }
      });
    });

    global.ARUVIStore.init();
    const heroCtrl = global.ARUVIHero.init();

    global.ARUVIOpening.init(() => {
      if (heroCtrl && typeof heroCtrl.startAutoTour === 'function') {
        setTimeout(() => heroCtrl.startAutoTour(), 1400);
      }
    });

    global.ARUVINav.init();
    global.ARUVIRibbon.init();
    global.ARUVIMoods.init();
    global.ARUVITryLook.init();
    global.ARUVIMuse.init();
    global.ARUVIForever.init();
    global.ARUVIRack.init();
    global.ARUVIReels.init();
    global.ARUVIBridal.init();
    global.ARUVILoom.init();
    global.ARUVIFooter.init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
