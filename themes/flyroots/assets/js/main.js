/* =============== PAGE CLASSES (converted theme) ===============
   The original pages set <body class="page-inner page-xxx">. The CMS layout cannot set per-page body classes,
   so they are derived here from the banner section (.ahero) that every inner page starts with. */
(function () {
  const banner = document.querySelector('.ahero'); if (!banner) return;
  const pageClasses = { chero: 'page-contact', pkhero: 'page-packages', dhero: 'page-destinations', pdhero: 'page-package-detail', fhhero: 'page-flights' };
  document.body.classList.add('page-inner');
  const match = Object.keys(pageClasses).find(name => banner.classList.contains(name));
  document.body.classList.add(match ? pageClasses[match] : 'page-about');
})();

/* =====================================================================
   SHARED SCRIPT (every page)
   Only behaviour lives here: smooth scroll, menu, animations, dropdowns.
   All text, images and lists are written in the HTML files.
   ===================================================================== */

const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const onPageLoad = fn => document.readyState === 'complete' ? fn() : addEventListener('load', fn, { once: true });

/* =============== ALWAYS START AT THE TOP (banner) on load / reload =============== */
/* browsers (and Live Server auto-reload) restore the old scroll position on reload, which with the
   pinned sections lands mid-page. Only a #section link may open lower down. */
(function () {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.clearScrollMemory('manual');
  /* a reload always starts at the banner, even if the URL still has an old #section */
  const navigationEntry = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (navigationEntry && navigationEntry.type === 'reload' && location.hash) history.replaceState(null, '', location.pathname + location.search);
  if (location.hash.length > 1) return;

  let visitorHasScrolled = false;               // never yank the page back once the visitor has started scrolling
  const markScrolled = () => visitorHasScrolled = true;
  ['wheel', 'touchmove', 'keydown'].forEach(eventName => addEventListener(eventName, markScrolled, { once: true, passive: true }));

  const scrollToTop = () => {
    if (visitorHasScrolled) return;
    window.scrollTo(0, 0);
    if (window.lenis) window.lenis.scrollTo(0, { immediate: true, force: true });
  };
  scrollToTop();
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', scrollToTop, { once: true });
  onPageLoad(() => { scrollToTop(); setTimeout(scrollToTop, 60); setTimeout(scrollToTop, 400); });
  addEventListener('pageshow', event => { if (event.persisted) scrollToTop(); });
  /* late layout changes (fonts, pinned sections built after fonts) re-run ScrollTrigger.refresh: stay on top */
  if (document.fonts) document.fonts.ready.then(() => setTimeout(scrollToTop, 0));
  if (typeof ScrollTrigger !== 'undefined') {
    ScrollTrigger.addEventListener('refresh', scrollToTop);
    setTimeout(() => ScrollTrigger.removeEventListener('refresh', scrollToTop), 3000);
  }
})();

/* =============== SMOOTH SCROLL (Lenis + GSAP ScrollTrigger in sync) =============== */
(function () {
  /* smoothTo(element, offset): used by links/buttons; falls back to native scroll if Lenis is missing */
  window.smoothTo = (targetElement, offset = 0) => {
    if (window.lenis) window.lenis.scrollTo(targetElement, { offset, duration: 1.4 });
    else window.scrollTo({ top: targetElement.getBoundingClientRect().top + scrollY + offset, behavior: 'smooth' });
  };
  if (prefersReducedMotion || typeof Lenis === 'undefined') return;
  const lenis = new Lenis({
    duration: 1.15,
    easing: progress => Math.min(1, 1.001 - Math.pow(2, -10 * progress)),
    smoothWheel: true, wheelMultiplier: 1, touchMultiplier: 1.4
  });
  window.lenis = lenis;
  gsap.registerPlugin(ScrollTrigger);
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(timeInSeconds => lenis.raf(timeInSeconds * 1000));
  gsap.ticker.lagSmoothing(0);
})();

/* =============== HEADER + SIDE MENU =============== */
(function () {
  const header = document.getElementById('header'), drawer = document.getElementById('drawer');
  const menuButton = document.getElementById('burger'), closeButton = document.getElementById('close');

  const updateHeader = () => header.classList.toggle('scrolled', (window.scrollY || document.documentElement.scrollTop || 0) > 40);
  addEventListener('scroll', updateHeader, { passive: true });
  if (window.lenis) window.lenis.on('scroll', updateHeader);
  updateHeader();

  function openMenu() {
    drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false');
    menuButton.setAttribute('aria-expanded', 'true');
    document.body.classList.add('lock'); window.lenis && lenis.stop();
    setTimeout(() => closeButton.focus(), 300);
  }
  function closeMenu(returnFocus = true) {
    drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true');
    menuButton.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('lock'); window.lenis && lenis.start();
    if (returnFocus) menuButton.focus();
  }
  menuButton.addEventListener('click', openMenu);
  closeButton.addEventListener('click', () => closeMenu());
  document.getElementById('scrim').addEventListener('click', () => closeMenu());
  addEventListener('keydown', event => { if (event.key === 'Escape' && drawer.classList.contains('open')) closeMenu(); });
  document.querySelectorAll('#nav a, .enquire').forEach(menuLink =>
    menuLink.addEventListener('click', () => { if (drawer.classList.contains('open')) closeMenu(false); }));
})();

/* =============== keep every scroll animation in sync + smooth #section links =============== */
(function () {
  const refreshAll = () => { ScrollTrigger.sort(); ScrollTrigger.refresh(); };
  onPageLoad(refreshAll);                 // after all images/fonts have settled
  document.fonts && document.fonts.ready.then(() => setTimeout(refreshAll, 50));

  /* smooth anchor scrolling without CSS scroll-behavior (that fights ScrollTrigger pins) */
  document.addEventListener('click', event => {
    if (event.defaultPrevented) return;                 // e.g. a drag on the sliders
    const link = event.target.closest('a[href*="#"]'); if (!link) return;
    const linkUrl = new URL(link.href, location.href);
    if (linkUrl.pathname !== location.pathname || linkUrl.search !== location.search || linkUrl.hash.length < 2) return;   // another page: let it navigate
    const targetSection = document.getElementById(linkUrl.hash.slice(1)); if (!targetSection) return;
    event.preventDefault(); smoothTo(targetSection, -80);
  });

  /* arrived with a #section in the URL (e.g. about.html -> index.html#packages): go there once layout is final */
  if (location.hash.length > 1) {
    const pageLoaded = new Promise(resolve => document.readyState === 'complete' ? resolve() : addEventListener('load', resolve, { once: true }));
    Promise.all([pageLoaded, document.fonts ? document.fonts.ready : null]).then(() => setTimeout(() => {
      ScrollTrigger.refresh();
      const targetSection = document.getElementById(location.hash.slice(1));
      if (targetSection) smoothTo(targetSection, -80);
    }, 250));
  }
})();

/* =============== FLOATING TRAVEL ICONS + flying plane + balloon (decor only) =============== */
/* the icons are written in the HTML (<div class="tdeco">); this only spreads them down the page */
(function () {
  const iconLayer = document.getElementById('tDeco');
  if (!iconLayer) return;
  const icons = [...iconLayer.querySelectorAll('.ticon')];
  const hero = document.querySelector('[data-hero]');

  /* fixed seed -> the same layout on every visit */
  let randomSeed = 7;
  const seededRandom = () => (randomSeed = (randomSeed * 9301 + 49297) % 233280) / 233280;

  function placeIcons() {
    iconLayer.style.height = '0px';
    const pageHeight = document.documentElement.scrollHeight, pageWidth = document.documentElement.clientWidth;
    iconLayer.style.height = pageHeight + 'px';
    randomSeed = 7;
    const isPhone = pageWidth < 720;
    const startY = hero ? hero.offsetHeight + 40 : 0, spacing = isPhone ? 560 : 400, viewportHeight = innerHeight;
    /* keep pinned sections clear: while they are held on screen the page would scroll icons past them */
    const pinnedRanges = ScrollTrigger.getAll().filter(trigger => trigger.pin).map(trigger => [trigger.start - 60, trigger.end + viewportHeight + 60]);
    const isInsidePin = positionY => pinnedRanges.some(([rangeStart, rangeEnd]) => positionY > rangeStart && positionY < rangeEnd);
    const sideMargin = pageWidth > 1300 ? (pageWidth - 1180) / 2 : 70;

    let iconIndex = 0, lastY = -1e9, nextGap = spacing;
    icons.forEach(icon => icon.hidden = true);
    for (let candidateY = startY; candidateY < pageHeight - 260 && iconIndex < icons.length; candidateY += 40) {
      if (isInsidePin(candidateY) || candidateY - lastY < nextGap) continue;
      lastY = candidateY; nextGap = spacing * (.8 + seededRandom() * .4);
      const icon = icons[iconIndex++];
      icon.hidden = false;
      const iconSize = icon.offsetWidth || 80;
      const onLeftSide = iconIndex % 2 === 0;                       // alternate sides, keep to the page edges
      const room = Math.max(20, sideMargin - iconSize * .55);
      const iconX = onLeftSide ? seededRandom() * room - iconSize * .15 : pageWidth - iconSize * .85 - seededRandom() * room;
      icon.style.left = iconX + 'px';
      icon.style.top = candidateY + 'px';
    }
    updateParallax();
  }

  /* light parallax: icons drift a little slower than the page */
  let frameRequested = false;
  function updateParallax() {
    frameRequested = false;
    if (prefersReducedMotion) return;
    const scrollTop = scrollY, viewportHeight = innerHeight;
    icons.forEach(icon => {
      const iconY = icon.offsetTop;
      if (icon.hidden || iconY < scrollTop - 300 || iconY > scrollTop + viewportHeight + 300) return;
      icon.style.transform = 'translateY(' + ((scrollTop + viewportHeight / 2 - iconY) * icon.dataset.speed).toFixed(1) + 'px)';
    });
  }
  addEventListener('scroll', () => { if (!frameRequested) { frameRequested = true; requestAnimationFrame(updateParallax); } }, { passive: true });

  /* re-place once pins/fonts have settled and when the layout changes */
  ScrollTrigger.addEventListener('refresh', placeIcons);
  let resizeTimer;
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(placeIcons, 250); });
  placeIcons();

  if (prefersReducedMotion) return;

  /* the flying plane: crosses the screen on a gentle wave every ~12s */
  const flyingPlane = document.getElementById('tFly');
  function flyPlane() {
    const screenWidth = innerWidth, startY = innerHeight * (.25 + Math.random() * .45);
    const direction = Math.random() > .5 ? 1 : -1;
    gsap.timeline({ onComplete: () => gsap.delayedCall(8 + Math.random() * 6, flyPlane) })
      .set(flyingPlane, { x: direction > 0 ? -360 : screenWidth + 20, y: startY, scaleX: direction, opacity: 0 })
      .to(flyingPlane, { opacity: 1, duration: .8 }, 0)
      .to(flyingPlane, { x: direction > 0 ? screenWidth + 20 : -360, duration: 9, ease: 'none' }, 0)
      .to(flyingPlane, { y: startY - 60, duration: 2.25, ease: 'sine.inOut', yoyo: true, repeat: 3 }, 0)
      .to(flyingPlane, { opacity: 0, duration: .8 }, 8.2);
  }
  if (flyingPlane) gsap.delayedCall(3, flyPlane);

  /* a hot-air balloon that slowly drifts up the screen */
  const balloon = document.getElementById('tBalloon');
  function driftBalloon() {
    const fromLeft = Math.random() > .5;
    const startX = fromLeft ? innerWidth * (.02 + Math.random() * .1) : innerWidth * (.86 + Math.random() * .08);
    gsap.timeline({ onComplete: () => gsap.delayedCall(6 + Math.random() * 6, driftBalloon) })
      .set(balloon, { x: startX, y: innerHeight + 40, opacity: 0, rotation: 0 })
      .to(balloon, { opacity: 1, duration: 1 }, 0)
      .to(balloon, { y: -160, duration: 16, ease: 'none' }, 0)
      .to(balloon, { x: startX + (fromLeft ? 50 : -50), rotation: fromLeft ? 6 : -6, duration: 4, ease: 'sine.inOut', yoyo: true, repeat: 3 }, 0)
      .to(balloon, { opacity: 0, duration: 1.2 }, 14.8);
  }
  if (balloon) gsap.delayedCall(7, driftBalloon);
})();

/* =============== INNER PAGES (About, Contact, Packages, Destinations): banner intro + reveal on scroll =============== */
(function () {
  if (!document.body.classList.contains('page-inner')) return;
  gsap.registerPlugin(ScrollTrigger);
  if (prefersReducedMotion) return;

  /* banner: title rises in, background drifts slower than the page */
  if (document.querySelector('.ahero')) {
    gsap.from('.ahero-title span', { yPercent: 110, rotationX: -50, opacity: 0, duration: 1.1, ease: 'power4.out', stagger: .12, delay: .15 });
    gsap.from('.ahero [data-r]', { y: 24, opacity: 0, duration: .9, ease: 'power3.out', stagger: .12, delay: .45 });
  }
  const routeLine = document.getElementById('aRoute');
  if (routeLine) {
    const routeLength = routeLine.getTotalLength();
    gsap.fromTo(routeLine, { strokeDashoffset: routeLength, strokeDasharray: '10 10' }, { strokeDashoffset: 0, duration: 2.4, ease: 'power2.inOut', delay: .3 });
  }
  if (document.getElementById('aHeroBg')) gsap.to('#aHeroBg', { yPercent: 14, ease: 'none', scrollTrigger: { trigger: '.ahero', start: 'top top', end: 'bottom top', scrub: true } });

  /* everything marked data-r (outside the banner) fades up as it enters */
  gsap.set('section:not(.ahero) [data-r]', { opacity: 0 });
  ScrollTrigger.batch('section:not(.ahero) [data-r]', {
    start: 'top 88%', once: true,
    onEnter: enteringElements => gsap.fromTo(enteringElements, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: .85, ease: 'power3.out', stagger: .08, overwrite: true, clearProps: 'transform' })
  });
})();

/* =============== COUNT-UP NUMBERS (any <b data-count="200" data-suffix="+">200+</b>) =============== */
/* the final number is already written in the HTML; this only animates up to it */
(function () {
  const counters = [...document.querySelectorAll('[data-count]')];
  if (!counters.length || prefersReducedMotion) return;
  gsap.registerPlugin(ScrollTrigger);
  counters.forEach(counter => {
    const finalValue = +counter.dataset.count, suffix = counter.dataset.suffix || '';
    const progress = { value: 0 };
    gsap.to(progress, {
      value: finalValue, duration: 2, ease: 'power2.out', delay: counter.closest('.ahero') ? .7 : 0,
      scrollTrigger: { trigger: counter, start: 'top 90%', once: true },
      onUpdate: () => counter.textContent = Math.round(progress.value).toLocaleString('en-IN') + suffix
    });
  });
})();

/* =============== BACK TO TOP (plane icon + scroll-progress ring) =============== */
(function () {
  const backToTopButton = document.getElementById('toTop'), progressRing = document.getElementById('toTopBar');
  if (!backToTopButton) return;
  const ringLength = 2 * Math.PI * 22;
  progressRing.style.strokeDasharray = ringLength;

  let frameRequested = false;
  function updateButton() {
    frameRequested = false;
    const maxScroll = document.documentElement.scrollHeight - innerHeight;
    const scrolledShare = maxScroll > 0 ? Math.min(1, scrollY / maxScroll) : 0;
    progressRing.style.strokeDashoffset = (ringLength * (1 - scrolledShare)).toFixed(1);
    backToTopButton.classList.toggle('show', scrollY > innerHeight * .6);
  }
  addEventListener('scroll', () => { if (!frameRequested) { frameRequested = true; requestAnimationFrame(updateButton); } }, { passive: true });
  addEventListener('resize', updateButton);
  updateButton();

  backToTopButton.addEventListener('click', () => {
    backToTopButton.classList.add('launch');
    setTimeout(() => backToTopButton.classList.remove('launch'), 700);
    if (window.lenis) window.lenis.scrollTo(0, { duration: 1.6 });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();

/* =============== THEMED DROPDOWNS =============== */
/* markup (written in the HTML, see the Sort box on packages.html):
     <div class="csel">
       <input type="hidden" id="..." value="...">                 <- holds the chosen value
       <button class="csel-btn" aria-haspopup="listbox">Shown text</button>
       <ul class="csel-list" role="listbox"><li role="option" id="..." data-value="..." aria-selected="true">Text</li>…</ul>
     </div>
   Choosing an option sets the hidden input's value and fires a 'change' event on it. */
(function () {
  document.querySelectorAll('.csel').forEach(dropdown => {
    const valueInput = dropdown.querySelector('input[type="hidden"]');
    const toggleButton = dropdown.querySelector('.csel-btn');
    const optionList = dropdown.querySelector('.csel-list');
    const options = [...optionList.querySelectorAll('[role="option"]')];
    const accessibleName = toggleButton.dataset.label || '';
    let highlightedIndex = -1;

    const selectedIndex = () => options.findIndex(option => option.getAttribute('aria-selected') === 'true');
    const isOpen = () => dropdown.classList.contains('open');

    function updateButtonLabel() {
      const chosen = options[selectedIndex()];
      if (!chosen) return;
      toggleButton.textContent = chosen.textContent.trim();
      if (accessibleName) toggleButton.setAttribute('aria-label', accessibleName + ': ' + toggleButton.textContent);
    }

    function highlight(index) {
      highlightedIndex = index;
      options.forEach((option, optionIndex) => option.classList.toggle('act', optionIndex === index));
      if (index < 0) { toggleButton.removeAttribute('aria-activedescendant'); return; }
      const option = options[index];
      toggleButton.setAttribute('aria-activedescendant', option.id);
      /* keep the highlighted option inside the visible part of the list */
      if (option.offsetTop < optionList.scrollTop) optionList.scrollTop = option.offsetTop - 6;
      else if (option.offsetTop + option.offsetHeight > optionList.scrollTop + optionList.clientHeight)
        optionList.scrollTop = option.offsetTop + option.offsetHeight - optionList.clientHeight + 6;
    }

    function openList() {
      if (isOpen()) return;
      document.querySelectorAll('.csel.open').forEach(otherDropdown => otherDropdown !== dropdown && otherDropdown.dispatchEvent(new Event('csel:close')));
      dropdown.classList.add('open');
      toggleButton.setAttribute('aria-expanded', 'true');
      /* open upwards when there is not enough room below */
      const buttonBox = toggleButton.getBoundingClientRect();
      const spaceBelow = innerHeight - buttonBox.bottom;
      dropdown.classList.toggle('up', spaceBelow < Math.min(300, optionList.scrollHeight + 20) && buttonBox.top > spaceBelow);
      highlight(selectedIndex());
    }
    function closeList() {
      dropdown.classList.remove('open');
      toggleButton.setAttribute('aria-expanded', 'false');
      highlight(-1);
    }
    dropdown.addEventListener('csel:close', closeList);

    function choose(index) {
      const changed = index !== selectedIndex();
      options.forEach((option, optionIndex) => option.setAttribute('aria-selected', optionIndex === index));
      valueInput.value = options[index].dataset.value;
      updateButtonLabel(); closeList(); toggleButton.focus();
      if (changed) valueInput.dispatchEvent(new Event('change', { bubbles: true }));
    }

    options.forEach((option, optionIndex) => {
      option.addEventListener('click', () => choose(optionIndex));
      option.addEventListener('mousemove', () => highlight(optionIndex));
    });
    toggleButton.addEventListener('click', () => isOpen() ? closeList() : openList());
    toggleButton.addEventListener('keydown', event => {
      const key = event.key;
      if (!isOpen()) {
        if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) { event.preventDefault(); openList(); }
        return;
      }
      if (key === 'ArrowDown') { event.preventDefault(); highlight(Math.min(options.length - 1, highlightedIndex + 1)); }
      else if (key === 'ArrowUp') { event.preventDefault(); highlight(Math.max(0, highlightedIndex - 1)); }
      else if (key === 'Home') { event.preventDefault(); highlight(0); }
      else if (key === 'End') { event.preventDefault(); highlight(options.length - 1); }
      else if (key === 'Enter' || key === ' ') { event.preventDefault(); if (highlightedIndex >= 0) choose(highlightedIndex); }
      else if (key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeList(); }
      else if (key === 'Tab') closeList();
      else if (key.length === 1) {                    // type a letter to jump to the first option starting with it
        const letter = key.toLowerCase();
        const startsWithLetter = option => option.textContent.trim().toLowerCase().startsWith(letter);
        const nextMatch = options.findIndex((option, optionIndex) => optionIndex > highlightedIndex && startsWithLetter(option));
        const firstMatch = nextMatch >= 0 ? nextMatch : options.findIndex(startsWithLetter);
        if (firstMatch >= 0) highlight(firstMatch);
      }
    });
    document.addEventListener('pointerdown', event => { if (isOpen() && !dropdown.contains(event.target)) closeList(); });
    updateButtonLabel();
  });
})();


/* =============== SMOOTH ACCORDIONS (every <details> on the site) ===============
   The browser opens <details> instantly; here the height slides open and closed instead. */
document.querySelectorAll('details').forEach(panel => {
  const summary = panel.querySelector('summary');
  if (!summary) return;
  let runningAnimation = null;
  summary.addEventListener('click', event => {
    if (prefersReducedMotion) return;           // keep the instant browser behaviour
    event.preventDefault();
    const startHeight = panel.offsetHeight;
    const isOpening = !panel.open;
    if (runningAnimation) runningAnimation.cancel();
    if (isOpening) panel.open = true;
    const endHeight = isOpening ? panel.scrollHeight : summary.offsetHeight;
    panel.style.overflow = 'hidden';
    runningAnimation = panel.animate(
      { height: [startHeight + 'px', endHeight + 'px'] },
      { duration: 380, easing: 'cubic-bezier(.3, .8, .3, 1)' }
    );
    runningAnimation.onfinish = () => {
      if (!isOpening) panel.open = false;
      panel.style.overflow = '';
      runningAnimation = null;
    };
    runningAnimation.oncancel = () => { panel.style.overflow = ''; };
  });
});


/* Hydrate Airlines Strip globally (e.g. flights-hotels inner page + home) */
(function hydrateFlyrootsBrands() {
  const db = window.__THEME_DATA__;
  if (!db || db.preview || !Array.isArray(db.brands) || !db.brands.length) return;
  const track = document.querySelector('.fhx-airlines-track');
  if (!track) return;
  const escAttr = (s) => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const htmlOnce = db.brands.map((b) => `<span>${escAttr(b.name)}</span>`).join('');
  const htmlDupe = db.brands.map((b) => `<span aria-hidden="true">${escAttr(b.name)}</span>`).join('');
  track.innerHTML = htmlOnce + htmlDupe;
})();

/* #####################################################################
   HOME PAGE (index.html)
   runs only on the page that has stage
   ##################################################################### */
if (document.getElementById('stage')) {
  /* =====================================================================
     HOME PAGE  (main.js already runs smooth scroll, menu, icons, dropdowns)
     Only behaviour here: every card, list and option is written in index.html.
     ===================================================================== */

  /* Hydrate Holiday Themes & Hero Slides from MongoDB payload */
  (function hydrateFlyrootsFromDb() {
    const db = window.__THEME_DATA__;
    if (!db || db.preview) return;
    const escAttr = (s) => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

    const mods = db.modules || {};

    // 2. Hero Slides -> #stage (before GSAP collects .slide nodes)
    const heroRows = mods['flyroots-hero-slides'];
    const stageEl = document.getElementById('stage');
    if (stageEl && Array.isArray(heroRows) && heroRows.length > 0) {
      const existingSlides = stageEl.querySelectorAll('.slide');
      existingSlides.forEach((n) => n.remove());
      const dotsEl = document.getElementById('heroDots');

      const buildWord = (title, isFixed) => {
        const word = String(title || 'Travel').trim();
        const letters = Array.from(word).map((ch) => `<span class="l">${escAttr(ch === ' ' ? '\u00A0' : ch)}</span>`).join('');
        if (isFixed) {
          return `<div aria-label="${escAttr(word)}" class="layer word word-top"><span class="big">${letters}</span></div>`;
        }
        return `<div aria-label="${escAttr(word)}" class="layer word">${letters}<i class="bl"></i></div>`;
      };

      const frag = document.createDocumentFragment();
      heroRows.forEach((r) => {
        const isFixed = String(r.is_fixed_key || r.is_fixed || '').toLowerCase() === 'true' || String(r.is_fixed || '').toLowerCase() === 'yes';
        const div = document.createElement('div');
        div.className = ('slide ' + (r.slide_class || '')).trim();
        if (isFixed) div.setAttribute('data-fixed', '');
        else div.setAttribute('data-base', r.base_ratio || '.11');
        const bgUrl = r.image || '';
        const bgPos = r.bg_position || 'center 35%';
        const cutoutUrl = r.cutout || '';
        div.innerHTML =
          '<div class="scene">' +
          `<div class="layer bg" style="background-image:url('${escAttr(bgUrl)}');background-position:${escAttr(bgPos)}"></div>` +
          '<div class="layer shade"></div>' +
          buildWord(r.title, isFixed) +
          (cutoutUrl ? `<div class="layer hill"><img alt="${escAttr(r.title)}" src="${escAttr(cutoutUrl)}"/></div>` : '<div class="layer hill"></div>') +
          '</div>';
        frag.appendChild(div);
      });
      if (dotsEl) {
        stageEl.insertBefore(frag, dotsEl);
        dotsEl.innerHTML = heroRows
          .map((r, i) => `<button aria-label="Slide ${i + 1}: ${escAttr(r.title)}" aria-selected="${i === 0 ? 'true' : 'false'}" class="${i === 0 ? 'on' : ''}" role="tab" type="button"></button>`)
          .join('');
      } else {
        stageEl.appendChild(frag);
      }
    }

    // 3. Holiday Themes -> t1..t4 tiles (preserving GSAP card slot layout ids)
    const themeRows = mods['flyroots-themes'];
    if (Array.isArray(themeRows) && themeRows.length > 0) {
      themeRows.slice(0, 4).forEach((r, idx) => {
        const card = document.getElementById('t' + (idx + 1));
        if (!card) return;
        const pic = card.querySelector('.pic');
        const label = card.querySelector('.tlabel');
        if (pic && r.image) {
          pic.style.backgroundImage = `url('${r.image}')`;
        }
        if (label && r.title) {
          const words = String(r.title).trim().split(/\s+/);
          if (words.length > 1) {
            label.innerHTML = `<span>${escAttr(words[0])}<br/>${escAttr(words.slice(1).join(' '))}</span>`;
          } else {
            label.innerHTML = `<span>${escAttr(r.title)}</span>`;
          }
        }
        if (r.link) {
          card.style.cursor = 'pointer';
          card.addEventListener('click', () => { location.href = r.link; });
        }
      });
    }
  })();

  /* =============== HERO SLIDER (Georgia → Italy → …, auto every 3s) =============== */
  (function () {
    const SECONDS_PER_SLIDE = 3;   // how long each slide stays before changing
    const AUTOPLAY = true;         // set to false to stop the slides changing by themselves (dots still work)
    const stage = document.getElementById('stage');

    const slides = gsap.utils.toArray('#stage .slide').map(slideElement => ({
      element: slideElement,
      background: slideElement.querySelector('.bg'),
      word: slideElement.querySelector('.word'),
      cutout: slideElement.querySelector('.hill'),
      baselineMarker: slideElement.querySelector('.bl'),
      letters: gsap.utils.toArray(slideElement.querySelectorAll('.word .l')),
      baselinePosition: parseFloat(slideElement.dataset.base || '.11'),
      idleAnimations: []
    }));
    let currentIndex = 0, isAnimating = true, autoplayTimer = null;   // isAnimating: a transition (or the intro) is running

    /* dots are written in the HTML, one per slide, in the same order */
    const dotList = document.getElementById('heroDots');
    const dots = [...dotList.querySelectorAll('button')];
    dots.forEach((dot, dotIndex) => dot.addEventListener('click', () => {
      if (isAnimating || dotIndex === currentIndex) return;
      if (autoplayTimer) autoplayTimer.kill();
      showSlide(dotIndex);
    }));
    const markActiveDot = activeIndex => dots.forEach((dot, dotIndex) => {
      dot.classList.toggle('on', dotIndex === activeIndex);
      dot.setAttribute('aria-selected', dotIndex === activeIndex);
    });
    if (slides.length < 2) dotList.hidden = true;

    function layoutWords() {
      const stageHeight = stage.offsetHeight, isPhone = innerWidth <= 720, referenceWord = slides[0].word;
      /* one font size for every slide, taken from the first word (Georgia), so all slides match */
      referenceWord.style.fontSize = '300px';
      const targetWidth = isPhone ? innerWidth * 0.86 : Math.min(innerWidth * 0.74, stageHeight * 1.4);
      const fontSize = 300 * targetWidth / referenceWord.offsetWidth;
      slides.forEach(slide => {
        if ('fixed' in slide.element.dataset) return;   // text placed by CSS
        slide.word.style.fontSize = fontSize + 'px';
        slide.word.style.marginLeft = (-slide.word.offsetWidth / 2) + 'px';
        /* phones: pin the word near the top of the banner, clear of the cut-out */
        if (isPhone) { slide.word.style.top = '145px'; return; }
        const baselineY = slide.cutout.offsetTop + slide.baselinePosition * slide.cutout.offsetHeight;
        slide.word.style.top = (baselineY - slide.baselineMarker.offsetTop) + 'px';
      });
    }

    /* 3D depth + mouse / device tilt on every slide
       data-fixed slides keep their text in front of the building (z 100) instead of behind it */
    slides.forEach(slide => {
      gsap.set(slide.background, { z: -90 });
      gsap.set(slide.word, { z: 'fixed' in slide.element.dataset ? 100 : 0 });
      gsap.set(slide.cutout, { z: 70 });
    });
    const sceneTilts = gsap.utils.toArray('#stage .scene').map(scene => ({
      rotateX: gsap.quickTo(scene, 'rotationX', { duration: .8, ease: 'power3.out' }),
      rotateY: gsap.quickTo(scene, 'rotationY', { duration: .8, ease: 'power3.out' })
    }));
    const tiltScenes = (horizontal, vertical) => sceneTilts.forEach(tilt => { tilt.rotateY(horizontal * 5); tilt.rotateX(-vertical * 4); });
    addEventListener('pointermove', event => {
      if (scrollY < innerHeight) tiltScenes(event.clientX / innerWidth - .5, event.clientY / innerHeight - .5);
    });
    addEventListener('deviceorientation', event => {
      if (event.gamma == null) return;
      const clamp = value => Math.max(-.5, Math.min(.5, value));
      tiltScenes(clamp(event.gamma / 60), clamp((event.beta - 45) / 60));
    });

    /* gentle floating while a slide is on screen (the letters stay still, in a straight line) */
    function startIdle(slide) {
      slide.idleAnimations = [
        gsap.to(slide.cutout, { y: -8, duration: 3.5, yoyo: true, repeat: -1, ease: 'sine.inOut' }),
        gsap.to(slide.background, { scale: 1.04, duration: 9, yoyo: true, repeat: -1, ease: 'sine.inOut' })
      ];
    }
    const stopIdle = slide => { slide.idleAnimations.forEach(animation => animation.kill()); slide.idleAnimations = []; };
    const queueNextSlide = () => {
      isAnimating = false;
      if (AUTOPLAY && slides.length > 1) autoplayTimer = gsap.delayedCall(SECONDS_PER_SLIDE, () => showSlide((currentIndex + 1) % slides.length));
    };

    function showSlide(nextIndex) {
      const outgoing = slides[currentIndex], incoming = slides[nextIndex];
      currentIndex = nextIndex; isAnimating = true; markActiveDot(nextIndex);
      stopIdle(outgoing);
      gsap.set(outgoing.element, { zIndex: 1 });
      gsap.set(incoming.element, { zIndex: 2, autoAlpha: 0 });
      if (prefersReducedMotion) {
        gsap.to(incoming.element, { autoAlpha: 1, duration: .6, onComplete() { gsap.set(outgoing.element, { autoAlpha: 0 }); queueNextSlide(); } });
        return;
      }
      gsap.set(incoming.background, { scale: 1.15, y: 40, transformOrigin: '50% 100%' });
      gsap.set(incoming.cutout, { y: '60%', scale: 1.04 });
      gsap.set(incoming.letters, { y: innerHeight * 0.35, rotationX: -70, opacity: 0 });
      gsap.timeline({ onComplete() { gsap.set(outgoing.element, { autoAlpha: 0 }); startIdle(incoming); queueNextSlide(); } })
        .to(outgoing.letters, { y: -80, opacity: 0, duration: .6, stagger: .04, ease: 'power2.in' }, 0)
        .to(incoming.element, { autoAlpha: 1, duration: .9, ease: 'power2.inOut' }, .3)
        .to(incoming.background, { scale: 1, y: 0, duration: 2, ease: 'power2.out' }, .3)
        .to(incoming.cutout, { y: 0, scale: 1, duration: 1.4, ease: 'expo.out' }, .4)
        .to(incoming.letters, { y: 0, rotationX: 0, opacity: 1, duration: 1.1, stagger: .07, ease: 'back.out(1.3)' }, .6);
    }

    /* first slide: the intro animation, then the slider starts */
    function playIntro() {
      layoutWords();
      const firstSlide = slides[0];
      if (prefersReducedMotion) { queueNextSlide(); return; }
      gsap.set(firstSlide.background, { scale: 1.2, y: 80, transformOrigin: '50% 100%' });
      gsap.set(firstSlide.letters, { y: innerHeight * 0.55, rotationX: -70, opacity: 0 });
      gsap.set(firstSlide.cutout, { y: '105%', scale: 1.06 });
      gsap.timeline({ onComplete() { startIdle(firstSlide); queueNextSlide(); } })
        .to(firstSlide.background, { scale: 1, y: 0, duration: 3.2, ease: 'power2.out' }, 0)
        .to(firstSlide.cutout, { y: 0, scale: 1, duration: 2.4, ease: 'expo.out' }, .2)
        .to(firstSlide.letters, { y: 0, rotationX: 0, opacity: 1, duration: 1.7, stagger: .1, ease: 'back.out(1.3)' }, .9);
    }
    addEventListener('resize', layoutWords);
    slides.forEach(slide => {
      const cutoutImage = slide.cutout.querySelector('img');
      if (!cutoutImage.complete) cutoutImage.addEventListener('load', layoutWords);
    });
    onPageLoad(layoutWords);
    document.fonts.ready.then(playIntro);
  })();

  /* =============== TRIP FINDER (location search + Find tours) =============== */
  (function () {
    const destinationField = document.getElementById('fDest');
    const destinationButton = document.getElementById('destBtn'), destinationLabel = document.getElementById('destVal');
    const searchInput = document.getElementById('q'), placeList = document.getElementById('list');
    const noResultMessage = document.getElementById('noPlace'), statusMessage = document.getElementById('status');
    const placeGroups = [...placeList.querySelectorAll('.list-group')];
    let chosenPlace = null;

    /* show only the places whose name or area contains the typed text */
    function filterPlaces(searchText = '') {
      const query = searchText.trim().toLowerCase();
      let anyVisible = false;
      placeGroups.forEach(group => {
        let groupHasMatch = false;
        group.querySelectorAll('button').forEach(placeButton => {
          const matches = placeButton.textContent.toLowerCase().includes(query);
          placeButton.hidden = !matches;
          if (matches) groupHasMatch = true;
        });
        group.hidden = !groupHasMatch;
        if (groupHasMatch) anyVisible = true;
      });
      noResultMessage.hidden = anyVisible;
    }

    function openPlaceList() {
      destinationField.classList.add('open');
      destinationButton.setAttribute('aria-expanded', 'true');
      searchInput.value = ''; filterPlaces();
      setTimeout(() => searchInput.focus(), 50);
    }
    function closePlaceList() {
      destinationField.classList.remove('open');
      destinationButton.setAttribute('aria-expanded', 'false');
    }
    function choosePlace(placeName) {
      chosenPlace = placeName;
      destinationLabel.textContent = placeName; destinationLabel.classList.remove('ph');
      closePlaceList();
      statusMessage.className = 'status'; statusMessage.textContent = '';
    }

    destinationButton.addEventListener('click', () => destinationField.classList.contains('open') ? closePlaceList() : openPlaceList());
    searchInput.addEventListener('input', () => filterPlaces(searchInput.value));
    placeList.addEventListener('click', event => {
      const placeButton = event.target.closest('[data-place]');
      if (placeButton) choosePlace(placeButton.dataset.place);
    });
    document.addEventListener('click', event => { if (!destinationField.contains(event.target)) closePlaceList(); });
    addEventListener('keydown', event => { if (event.key === 'Escape') closePlaceList(); });

    /* "Booking Now" on a recommended card fills in the place and scrolls back to the finder */
    document.querySelectorAll('.rfoot[data-place]').forEach(bookingButton => bookingButton.addEventListener('click', () => {
      choosePlace(bookingButton.dataset.place);
      const finder = document.querySelector('.finder');
      smoothTo(finder, -(innerHeight - finder.offsetHeight) / 2);
    }));

    /* Find tours (hook this up to your real search page later) */
    document.getElementById('go').addEventListener('click', () => {
      if (!chosenPlace) {
        statusMessage.className = 'status err';
        statusMessage.textContent = 'Please select a location first.';
        openPlaceList();
        return;
      }
      const flyingFrom = document.getElementById('from').value;
      const travelMonth = document.getElementById('month').value || 'any month';
      const travellerCount = +document.getElementById('pax').value;
      statusMessage.className = 'status';
      statusMessage.textContent = 'Looking for ' + chosenPlace + ' tours from ' + flyingFrom + ' · ' + travelMonth + ' · ' +
        travellerCount + ' traveller' + (travellerCount > 1 ? 's' : '') + '…';
    });
  })();

  /* =============== SIDEWAYS CARD SLIDERS (Recommended + Best Selling) =============== */
  /* arrows, mouse drag, and hiding an arrow at either end */
  function setUpCardSlider({ rail, previousButton, nextButton, cardSelector, gap, hideArrow }) {
    if (!rail || !rail.querySelector(cardSelector)) return;
    const cardStep = () => rail.querySelector(cardSelector).offsetWidth + gap;
    const updateArrows = () => {
      const atStart = rail.scrollLeft < 5, atEnd = rail.scrollLeft > rail.scrollWidth - rail.clientWidth - 5;
      hideArrow(previousButton, atStart); hideArrow(nextButton, atEnd);
    };
    previousButton.addEventListener('click', () => rail.scrollBy({ left: -cardStep() }));
    nextButton.addEventListener('click', () => rail.scrollBy({ left: cardStep() }));
    rail.addEventListener('scroll', updateArrows, { passive: true });
    addEventListener('resize', updateArrows);
    updateArrows();

    /* drag with the mouse */
    let isDragging = false, dragStartX = 0, scrollAtDragStart = 0, hasMoved = false;
    rail.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'mouse' || event.target.closest('button')) return;
      isDragging = true; hasMoved = false; dragStartX = event.clientX; scrollAtDragStart = rail.scrollLeft;
    });
    addEventListener('pointermove', event => {
      if (!isDragging) return;
      const dragDistance = event.clientX - dragStartX;
      if (Math.abs(dragDistance) > 5) { hasMoved = true; rail.classList.add('drag'); }
      rail.scrollLeft = scrollAtDragStart - dragDistance;
    });
    addEventListener('pointerup', () => { if (!isDragging) return; isDragging = false; rail.classList.remove('drag'); });
    /* a drag must not count as a click on the card link */
    rail.addEventListener('click', event => { if (hasMoved) { event.preventDefault(); hasMoved = false; } }, true);
  }

  setUpCardSlider({
    rail: document.getElementById('rail'),
    previousButton: document.getElementById('prev'), nextButton: document.getElementById('next'),
    cardSelector: '.rcard', gap: 20,
    hideArrow: (arrowButton, hidden) => arrowButton.disabled = hidden
  });
  setUpCardSlider({
    rail: document.getElementById('bRail'),
    previousButton: document.getElementById('bPrev'), nextButton: document.getElementById('bNext'),
    cardSelector: '.pcard', gap: 18,
    hideArrow: (arrowButton, hidden) => arrowButton.classList.toggle('off', hidden)
  });

  /* =============== HOLIDAY THEMES: grid that builds itself while you scroll =============== */
  (function () {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });

    const section = document.getElementById('themes'), board = document.getElementById('board');
    const bigCard = document.getElementById('tBig');
    const beachCard = document.getElementById('t1'), mountainCard = document.getElementById('t2');
    const adventureCard = document.getElementById('t3'), templeCard = document.getElementById('t4');

    /* startLayout = first look (big card + Beach Lovers), endLayout = final grid */
    function cardPositions(boardWidth, boardHeight) {
      const gap = Math.round(Math.max(10, Math.min(18, boardWidth * .014)));
      if (boardWidth >= 720) {
        const bigStartWidth = Math.round(boardWidth * .54), bigEndWidth = Math.round(boardWidth * .46);
        const smallWidth = (boardWidth - bigEndWidth - 2 * gap) / 2, smallHeight = (boardHeight - gap) / 2;
        const firstColumnX = bigEndWidth + gap, secondColumnX = bigEndWidth + gap + smallWidth + gap;
        return {
          startLayout: {
            big: { x: 0, y: 0, width: bigStartWidth, height: boardHeight },
            beach: { x: bigStartWidth + gap, y: 0, width: boardWidth - bigStartWidth - gap, height: boardHeight }
          },
          endLayout: {
            big: { x: 0, y: 0, width: bigEndWidth, height: boardHeight },
            beach: { x: firstColumnX, y: 0, width: smallWidth, height: smallHeight },
            mountain: { x: secondColumnX, y: 0, width: smallWidth, height: smallHeight },
            adventure: { x: firstColumnX, y: smallHeight + gap, width: smallWidth, height: smallHeight },
            temple: { x: secondColumnX, y: smallHeight + gap, width: smallWidth, height: smallHeight }
          }
        };
      }
      /* phones: stacked */
      const bigStartHeight = Math.round(boardHeight * .5), bigEndHeight = Math.round(boardHeight * .3);
      const halfWidth = (boardWidth - gap) / 2, rowHeight = (boardHeight - bigEndHeight - 2 * gap) / 2;
      const firstRowY = bigEndHeight + gap, secondRowY = bigEndHeight + gap + rowHeight + gap;
      return {
        startLayout: {
          big: { x: 0, y: 0, width: boardWidth, height: bigStartHeight },
          beach: { x: 0, y: bigStartHeight + gap, width: boardWidth, height: boardHeight - bigStartHeight - gap }
        },
        endLayout: {
          big: { x: 0, y: 0, width: boardWidth, height: bigEndHeight },
          beach: { x: 0, y: firstRowY, width: halfWidth, height: rowHeight },
          mountain: { x: halfWidth + gap, y: firstRowY, width: halfWidth, height: rowHeight },
          adventure: { x: 0, y: secondRowY, width: halfWidth, height: rowHeight },
          temple: { x: halfWidth + gap, y: secondRowY, width: halfWidth, height: rowHeight }
        }
      };
    }
    const placeCard = (card, box, extraProperties) => gsap.set(card, Object.assign({ x: box.x, y: box.y, width: box.width, height: box.height }, extraProperties || {}));

    let animationContext, lastBoardWidth = 0;
    function buildThemeAnimation() {
      const boardWidth = board.clientWidth, boardHeight = board.clientHeight;
      lastBoardWidth = boardWidth;
      const { startLayout, endLayout } = cardPositions(boardWidth, boardHeight);
      animationContext = gsap.context(() => {
        const hiddenBelow = box => ({ opacity: 0, y: box.y + 70, scale: .88 });
        placeCard(bigCard, startLayout.big);
        placeCard(beachCard, startLayout.beach);
        placeCard(mountainCard, endLayout.mountain, hiddenBelow(endLayout.mountain));
        placeCard(adventureCard, endLayout.adventure, hiddenBelow(endLayout.adventure));
        placeCard(templeCard, endLayout.temple, hiddenBelow(endLayout.temple));

        const timeline = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: prefersReducedMotion ? null : { trigger: section, start: 'top 84px', end: '+=320%', scrub: .7, pin: true, anticipatePin: 1, refreshPriority: 2 }
        });
        const beachEnd = endLayout.beach;
        timeline
          .to(bigCard, { width: endLayout.big.width, height: endLayout.big.height, duration: 2, ease: 'power2.inOut' }, 0)
          .to(beachCard, { x: beachEnd.x, y: beachEnd.y, width: beachEnd.width, height: beachEnd.height, duration: 2, ease: 'power2.inOut' }, 0)
          .to(mountainCard, { opacity: 1, y: endLayout.mountain.y, scale: 1, duration: 1, ease: 'power2.out' }, 2.2)
          .to(adventureCard, { opacity: 1, y: endLayout.adventure.y, scale: 1, duration: 1, ease: 'power2.out' }, 3.3)
          .to(templeCard, { opacity: 1, y: endLayout.temple.y, scale: 1, duration: 1, ease: 'power2.out' }, 4.4)
          .to({}, { duration: .9 }, 5.4);
        if (prefersReducedMotion) timeline.progress(1);
      }, section);
      /* this pin is created late (after fonts), so re-order all triggers top->bottom and recalc */
      ScrollTrigger.sort(); ScrollTrigger.refresh();
    }
    let resizeTimer;
    addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (board.clientWidth === lastBoardWidth) return;
        animationContext && animationContext.revert();
        buildThemeAnimation(); ScrollTrigger.refresh();
      }, 200);
    });
    document.fonts.ready.then(buildThemeAnimation);
  })();

  /* =============== HOW IT WORKS: real 3D cube rolls bottom -> top on scroll =============== */
  (function () {
    gsap.registerPlugin(ScrollTrigger);
    const section = document.getElementById('how'), cube = document.getElementById('cube');
    const cubeDepthOffset = () => -cube.offsetHeight / 2;   // cube is as deep as it is tall: keep its front face on the screen plane
    if (prefersReducedMotion) { if (innerWidth > 720) gsap.set(cube, { z: cubeDepthOffset }); return; }

    /* phones: no cube, no pin. The content face is shown as a normal card (see "HOW IT WORKS: mobile" in style.css) */
    gsap.matchMedia().add('(min-width: 721px)', () => {
      const resetDepth = () => gsap.set(cube, { z: cubeDepthOffset() });
      gsap.set(cube, { z: cubeDepthOffset, rotationX: -90, rotationY: 0 });
      ScrollTrigger.addEventListener('refreshInit', resetDepth);

      /* brand face -> rolls up from the bottom -> front (content) face */
      gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: section, start: 'center center', end: '+=160%', scrub: .8, pin: true, anticipatePin: 1, refreshPriority: 1, invalidateOnRefresh: true } })
        .to(cube, { rotationX: 0, duration: 2, ease: 'power1.inOut' }, 0)
        .to({}, { duration: .6 }, 2);   // hold on the content face

      return () => { ScrollTrigger.removeEventListener('refreshInit', resetDepth); gsap.set(cube, { clearProps: 'all' }); };
    });
  })();

  /* =============== TRAVELLERS' CHOICE: cards fade up when the section scrolls into view =============== */
  (function () {
    if (prefersReducedMotion) return;
    gsap.registerPlugin(ScrollTrigger);
    const visitGrid = document.getElementById('vGrid');
    if (!visitGrid || !visitGrid.children.length) return;
    gsap.from(visitGrid.children, {
      opacity: 0, y: 50, scale: .96, duration: .8, ease: 'power3.out', stagger: .1, clearProps: 'transform,opacity',
      scrollTrigger: { trigger: visitGrid, start: 'top 85%', once: true }
    });
  })();
}


/* #####################################################################
   ABOUT PAGE (about.html)
   runs only on the page that has collage
   ##################################################################### */
if (document.getElementById('collage')) {
  /* =====================================================================
     ABOUT PAGE  (main.js already runs smooth scroll, menu, icons, banner and count-up numbers)
     Only animations here: photos and text are written in about.html.
     ===================================================================== */
  (function () {
    gsap.registerPlugin(ScrollTrigger);
    if (prefersReducedMotion) return;

    /* collage pieces fly in from different sides */
    gsap.timeline({ scrollTrigger: { trigger: '#collage', start: 'top 80%', once: true } })
      .from('.ph-a', { y: -60, opacity: 0, scale: .9, duration: 1, ease: 'power3.out' })
      .from('.ph-b', { x: -60, opacity: 0, duration: .9, ease: 'power3.out' }, .2)
      .from('.ph-c', { x: 60, opacity: 0, duration: .9, ease: 'power3.out' }, .3)
      .from('.badge', { scale: 0, rotation: -120, duration: .9, ease: 'back.out(1.8)' }, .55);

    /* band: parallax photo, and the band opens out from rounded corners */
    gsap.to('#aBandBg', { yPercent: 16, ease: 'none', scrollTrigger: { trigger: '.aband', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.fromTo('.aband',
      { clipPath: 'inset(8% 6% 8% 6% round 36px)' },
      { clipPath: 'inset(0% 0% 0% 0% round 36px)', ease: 'none', scrollTrigger: { trigger: '.aband', start: 'top 95%', end: 'top 35%', scrub: true } });

    /* why-us: photo wipes up, the two small cards slide in, then float gently */
    gsap.timeline({ scrollTrigger: { trigger: '#wPics', start: 'top 78%', once: true } })
      .from('.ph-d', { clipPath: 'inset(100% 0 0 0 round 22px)', duration: 1.2, ease: 'power3.inOut' })
      .from('.m1', { x: 60, opacity: 0, duration: .8, ease: 'back.out(1.5)' }, .6)
      .from('.m2', { scale: .6, opacity: 0, duration: .8, ease: 'back.out(1.5)' }, .8);
    gsap.to('.m1', { y: -12, duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    gsap.to('.m2', { y: 10, duration: 3, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: .5 });

    onPageLoad(() => ScrollTrigger.refresh());
  })();
}


/* #####################################################################
   CONTACT PAGE (contact.html)
   runs only on the page that has cForm
   ##################################################################### */
if (document.getElementById('cForm')) {
  /* =====================================================================
     CONTACT PAGE  (main.js already runs the banner, smooth scroll, menu, icons)
     The form has no server: on send it checks the fields, then opens WhatsApp
     with the message filled in, addressed to the main Malappuram number.
     ===================================================================== */
  (function () {
    const WHATSAPP_NUMBER = '919876543210';          // change here to send to another number
    const contactForm = document.getElementById('cForm');
    const errorMessage = document.getElementById('cErr'), successMessage = document.getElementById('cOk');

    /* each rule returns true when the field is fine, or the error text to show */
    const fieldRules = {
      name: value => value.trim().length >= 2 || 'Please enter your name.',
      phone: value => /^[+]?[\d\s-]{10,15}$/.test(value.trim()) || 'Please enter a valid phone number.',
      email: value => !value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) || 'That email address doesn’t look right.',
      msg: value => value.trim().length >= 5 || 'Please write a short message.'
    };

    const checkField = field => {
      const rule = fieldRules[field.name];
      if (!rule) return true;
      const result = rule(field.value);
      field.closest('.f').classList.toggle('bad', result !== true);
      return result;
    };
    const formFields = [...contactForm.querySelectorAll('input, textarea')];
    /* once a field is marked wrong, re-check it while the visitor types */
    formFields.forEach(field => field.addEventListener('input', () => {
      if (field.closest('.f').classList.contains('bad')) checkField(field);
    }));

    contactForm.addEventListener('submit', event => {
      event.preventDefault();
      successMessage.textContent = '';
      let firstWrongField = null, firstError = '';
      formFields.forEach(field => {
        const result = checkField(field);
        if (result !== true && !firstWrongField) { firstWrongField = field; firstError = result; }
      });
      errorMessage.textContent = firstError;
      if (firstWrongField) { firstWrongField.focus(); return; }

      const formValues = Object.fromEntries(new FormData(contactForm));
      const detailLines = ['Name: ' + formValues.name.trim(), 'Phone: ' + formValues.phone.trim()];
      if (formValues.email.trim()) detailLines.push('Email: ' + formValues.email.trim());
      if (formValues.dest.trim()) detailLines.push('Destination: ' + formValues.dest.trim());
      const whatsappText = ['Hello Flyroots! I’d like to plan a trip.', '', ...detailLines, '', formValues.msg.trim()].join('\n');
      window.open('https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(whatsappText), '_blank', 'noopener');
      successMessage.textContent = 'Thanks, ' + formValues.name.trim().split(' ')[0] + '! WhatsApp has opened with your message. Just press send there, or call us on 98765 43210.';
      contactForm.reset();
    });

    /* cards: icon pops in after the card rises; the cards sit just under the banner, so play after the banner intro */
    if (prefersReducedMotion) return;
    gsap.from('.ccard .ci', { scale: 0, rotation: -90, duration: .8, ease: 'back.out(2)', stagger: .12, delay: .9, clearProps: 'transform' });
  })();
}


/* #####################################################################
   TOUR PACKAGES PAGE (packages.html)
   runs only on the page that has pkGrid
   ##################################################################### */
if (document.getElementById('pkGrid')) {
  /* =====================================================================
     TOUR PACKAGES PAGE  (main.js already runs the banner, smooth scroll, menu, icons, dropdowns)
     Every package card and its details popup is written in packages.html.
     To add a package: copy one <article class="pkc"> and edit it (its links open the package detail page).
     The card's data-* attributes are what the filters and sorting read:
       data-region="india | intl"   data-themes="beach mountain honeymoon adventure family culture"
       data-price="14500"           data-nights="5"           data-popularity="98" (higher = shown first)
     This script only shows / hides / re-orders the cards and opens the popups.
     ===================================================================== */
  (function () {
    gsap.registerPlugin(ScrollTrigger);

    const packageGrid = document.getElementById('pkGrid');
    const packageCards = [...packageGrid.querySelectorAll('.pkc')];
    const emptyMessage = document.getElementById('pkEmpty'), resultCount = document.getElementById('pkCount');
    const regionTabs = document.getElementById('pkTabs'), tabHighlight = document.getElementById('pkInk');
    const themeChips = document.getElementById('pkChips');
    const searchInput = document.getElementById('pkSearch'), sortInput = document.getElementById('pkSort');

    const filters = { region: 'all', theme: 'all', searchText: '', sortBy: 'popular' };

    /* a link like packages.html?theme=beach, ?region=intl or ?q=Kashmir opens the page already filtered */
    const urlParameters = new URLSearchParams(location.search);
    if (['india', 'intl'].includes(urlParameters.get('region'))) filters.region = urlParameters.get('region');
    if (themeChips.querySelector('[data-theme="' + urlParameters.get('theme') + '"]')) filters.theme = urlParameters.get('theme');
    if (urlParameters.get('q')) searchInput.value = filters.searchText = urlParameters.get('q').slice(0, 40);

    const sortComparers = {
      'popular': (first, second) => second.dataset.popularity - first.dataset.popularity,
      'price-low': (first, second) => first.dataset.price - second.dataset.price,
      'price-high': (first, second) => second.dataset.price - first.dataset.price,
      'shortest': (first, second) => first.dataset.nights - second.dataset.nights || first.dataset.price - second.dataset.price
    };

    function cardMatchesFilters(card) {
      const query = filters.searchText.trim().toLowerCase();
      const searchableText = (card.querySelector('h3').textContent + ' ' + card.querySelector('.pkc-where').textContent + ' ' + card.dataset.themes).toLowerCase();
      return (filters.region === 'all' || card.dataset.region === filters.region) &&
        (filters.theme === 'all' || card.dataset.themes.split(' ').includes(filters.theme)) &&
        (!query || searchableText.includes(query));
    }

    let isFirstUpdate = true;
    function updateCards() {
      /* re-order the existing cards, then show only the matching ones */
      packageCards.slice().sort(sortComparers[filters.sortBy]).forEach(card => packageGrid.appendChild(card));
      const visibleCards = packageCards.filter(card => {
        const isMatch = cardMatchesFilters(card);
        card.hidden = !isMatch;
        return isMatch;
      });
      emptyMessage.hidden = visibleCards.length > 0;
      resultCount.querySelector('b').textContent = visibleCards.length;
      resultCount.lastChild.textContent = visibleCards.length === 1 ? ' package found' : ' packages found';

      if (!prefersReducedMotion && visibleCards.length) {
        const orderedVisibleCards = [...packageGrid.querySelectorAll('.pkc:not([hidden])')];
        if (isFirstUpdate) {
          /* first time: cards rise in as the grid scrolls into view */
          gsap.set(orderedVisibleCards, { opacity: 0, y: 50 });
          ScrollTrigger.batch(orderedVisibleCards, {
            start: 'top 90%', once: true,
            onEnter: enteringCards => gsap.to(enteringCards, { opacity: 1, y: 0, duration: .8, ease: 'power3.out', stagger: .08, clearProps: 'transform' })
          });
        } else {
          gsap.fromTo(orderedVisibleCards, { opacity: 0, y: 30, scale: .96 }, { opacity: 1, y: 0, scale: 1, duration: .55, ease: 'power3.out', stagger: .05, clearProps: 'transform' });
        }
      }
      isFirstUpdate = false;
      ScrollTrigger.refresh();                 // page height changed: re-place the floating icons too
    }

    /* ---------- region tabs (with a sliding highlight) ---------- */
    const tabButtons = [...regionTabs.querySelectorAll('button')];
    const moveTabHighlight = () => {
      const activeTab = regionTabs.querySelector('[aria-selected="true"]');
      tabHighlight.style.width = activeTab.offsetWidth + 'px';
      tabHighlight.style.transform = 'translateX(' + (activeTab.offsetLeft - 5) + 'px)';
    };
    const selectTab = region => tabButtons.forEach(tabButton => tabButton.setAttribute('aria-selected', tabButton.dataset.region === region));
    regionTabs.addEventListener('click', event => {
      const tabButton = event.target.closest('button');
      if (!tabButton || tabButton.dataset.region === filters.region) return;
      filters.region = tabButton.dataset.region;
      selectTab(filters.region); moveTabHighlight(); updateCards();
    });
    /* arrow keys move between tabs */
    regionTabs.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const currentTabIndex = tabButtons.indexOf(document.activeElement);
      const step = event.key === 'ArrowRight' ? 1 : tabButtons.length - 1;
      const nextTab = tabButtons[(currentTabIndex + step) % tabButtons.length];
      nextTab.focus(); nextTab.click();
    });

    /* ---------- theme chips ---------- */
    const chipButtons = [...themeChips.querySelectorAll('button')];
    const selectChip = theme => chipButtons.forEach(chipButton => {
      chipButton.classList.toggle('on', chipButton.dataset.theme === theme);
      chipButton.setAttribute('aria-pressed', chipButton.dataset.theme === theme);
    });
    themeChips.addEventListener('click', event => {
      const chipButton = event.target.closest('button');
      if (!chipButton || chipButton.dataset.theme === filters.theme) return;
      filters.theme = chipButton.dataset.theme;
      selectChip(filters.theme); updateCards();
    });

    /* ---------- search + sort ---------- */
    let searchTimer;
    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { filters.searchText = searchInput.value; updateCards(); }, 220);
    });
    sortInput.addEventListener('change', () => { filters.sortBy = sortInput.value; updateCards(); });
    document.getElementById('pkReset').addEventListener('click', () => {
      Object.assign(filters, { region: 'all', theme: 'all', searchText: '' });
      searchInput.value = '';
      selectTab('all'); selectChip('all'); moveTabHighlight(); updateCards();
    });

    /* ---------- start ---------- */
    selectTab(filters.region); selectChip(filters.theme);
    updateCards();
    moveTabHighlight();
    document.fonts && document.fonts.ready.then(moveTabHighlight);
    addEventListener('resize', moveTabHighlight);

    /* banner inclusion icons pop in (the banner counters are animated by main.js) */
    if (prefersReducedMotion) return;
    gsap.from('.pkinc .ci', { scale: 0, rotation: -90, duration: .8, ease: 'back.out(2)', stagger: .12, delay: 1, clearProps: 'transform' });
  })();
}


/* #####################################################################
   DESTINATIONS PAGE (destinations.html)
   runs only on the page that has dGrid
   ##################################################################### */
if (document.getElementById('dGrid')) {
  /* =====================================================================
     DESTINATIONS PAGE  (main.js already runs the banner, smooth scroll, menu, icons)
     Everything you see is written in destinations.html:
       - featured spotlight: one .dspot-img + one .dspot-info panel + one .dspot-item button per place (same order)
       - mosaic: one <a class="dtile" data-group="himalaya | coast | islands | asia | europe"> per place
       - month picker: one .dpick per place, data-months="11 12 1" = the months it suits (1 = January)
     This script only switches, filters and animates them.
     ===================================================================== */
  (function () {
    gsap.registerPlugin(ScrollTrigger);

    /* =============== 1. FEATURED SPOTLIGHT (auto-rotates) =============== */
    const SECONDS_PER_PLACE = 6;
    const spotlightSection = document.querySelector('.dspot');
    const photoLayers = [...document.querySelectorAll('#dImgs .dspot-img')];
    const infoPanels = [...document.querySelectorAll('#dStage .dspot-info')];
    const placeTabs = [...document.querySelectorAll('#dList .dspot-item')];
    let activePlaceIndex = 0, progressAnimation = null, isPaused = false;
    if (placeTabs.length && infoPanels.length && photoLayers.length) {
    function showPlace(nextIndex, moveFocus = false) {
      if (nextIndex === activePlaceIndex && progressAnimation) return;
      const previousIndex = activePlaceIndex;
      activePlaceIndex = nextIndex;

      placeTabs.forEach((tab, tabIndex) => {
        const isActive = tabIndex === nextIndex;
        tab.classList.toggle('on', isActive);
        tab.setAttribute('aria-selected', isActive);
        tab.tabIndex = isActive ? 0 : -1;
      });
      if (moveFocus) placeTabs[nextIndex].focus();
      infoPanels.forEach((panel, panelIndex) => panel.hidden = panelIndex !== nextIndex);
      /* the old photo stays underneath while the new one opens over it */
      photoLayers.forEach((layer, layerIndex) => {
        layer.classList.toggle('on', layerIndex === nextIndex);
        layer.classList.toggle('was', layerIndex === previousIndex && previousIndex !== nextIndex);
      });

      if (!prefersReducedMotion && previousIndex !== nextIndex) {
        gsap.fromTo(photoLayers[nextIndex], { clipPath: 'circle(0% at 85% 85%)', scale: 1.15 }, { clipPath: 'circle(150% at 85% 85%)', scale: 1, duration: 1.3, ease: 'power3.inOut' });
        gsap.fromTo(infoPanels[nextIndex].children, { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: .7, ease: 'power3.out', stagger: .07, delay: .3, clearProps: 'transform' });
      }
      restartProgress();
    }

    /* the gold bar on the active place fills up, then the next place is shown */
    function restartProgress() {
      if (progressAnimation && progressAnimation !== true) progressAnimation.kill();
      placeTabs.forEach(tab => gsap.set(tab.querySelector('.bar i'), { scaleX: 0 }));
      if (prefersReducedMotion) { progressAnimation = true; return; }
      progressAnimation = gsap.to(placeTabs[activePlaceIndex].querySelector('.bar i'), {
        scaleX: 1, duration: SECONDS_PER_PLACE, ease: 'none',
        onComplete: () => showPlace((activePlaceIndex + 1) % placeTabs.length)
      });
      if (isPaused) progressAnimation.pause();
    }

    /* pause while the visitor is looking at / using it, or when it is off screen */
    const setPaused = shouldPause => {
      isPaused = shouldPause;
      if (progressAnimation && progressAnimation !== true) shouldPause ? progressAnimation.pause() : progressAnimation.resume();
    };
    spotlightSection.addEventListener('mouseenter', () => setPaused(true));
    spotlightSection.addEventListener('mouseleave', () => setPaused(false));
    spotlightSection.addEventListener('focusin', () => setPaused(true));
    spotlightSection.addEventListener('focusout', event => { if (!spotlightSection.contains(event.relatedTarget)) setPaused(false); });
    ScrollTrigger.create({
      trigger: spotlightSection, start: 'top bottom', end: 'bottom top',
      onToggle: trigger => { if (!spotlightSection.matches(':hover')) setPaused(!trigger.isActive); }
    });

    placeTabs.forEach((tab, tabIndex) => tab.addEventListener('click', () => showPlace(tabIndex)));
    document.getElementById('dList').addEventListener('keydown', event => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      showPlace((activePlaceIndex + step + placeTabs.length) % placeTabs.length, true);
    });
    restartProgress();
    }

    /* =============== 2. MOSAIC GRID with region filter =============== */
    const tileGrid = document.getElementById('dGrid');
    const tiles = [...tileGrid.querySelectorAll('.dtile')];
    const regionChips = [...document.querySelectorAll('#dChips button')];
    regionChips.forEach(chip => {
      const badge = chip.querySelector('small');
      if (!badge) return;
      const g = chip.dataset.group;
      badge.textContent = g === 'all' ? tiles.length : tiles.filter(tile => tile.dataset.group === g).length;
    });
    const destinationCount = document.getElementById('dCount');
    let activeGroup = 'all', isFirstGridShow = true;

    /* sizes follow the order of the visible tiles: every 7th is big, the 5th of each 7 is wide,
       then tiles near the end are widened until the last row is full (no gaps) */
    function sizeVisibleTiles() {
      const visibleTiles = tiles.filter(tile => !tile.hidden);
      visibleTiles.forEach((tile, position) => {
        tile.classList.toggle('big', position % 7 === 0);
        tile.classList.toggle('wide', position % 7 === 4);
        tile.classList.remove('fill');
      });
      tileGrid.classList.toggle('few', visibleTiles.length < 4);

      const columnCount = getComputedStyle(tileGrid).gridTemplateColumns.split(' ').length;
      if (columnCount < 2) return;
      const usedCells = visibleTiles.reduce((cells, tile) => cells + (tile.classList.contains('big') ? 4 : tile.classList.contains('wide') ? 2 : 1), 0);
      let missingCells = (columnCount - usedCells % columnCount) % columnCount;
      for (let position = visibleTiles.length - 1; position >= 0 && missingCells > 0; position--) {
        const tile = visibleTiles[position];
        if (!tile.classList.contains('big') && !tile.classList.contains('wide')) { tile.classList.add('fill'); missingCells--; }
      }
    }

    function showGroup(group) {
      activeGroup = group;
      regionChips.forEach(chip => {
        chip.classList.toggle('on', chip.dataset.group === group);
        chip.setAttribute('aria-pressed', chip.dataset.group === group);
      });
      tiles.forEach(tile => tile.hidden = group !== 'all' && tile.dataset.group !== group);
      const visibleTiles = tiles.filter(tile => !tile.hidden);
      destinationCount.querySelector('b').textContent = visibleTiles.length;
      destinationCount.lastChild.textContent = visibleTiles.length === 1 ? ' destination' : ' destinations';
      sizeVisibleTiles();

      if (!prefersReducedMotion) {
        if (isFirstGridShow) {
          gsap.set(visibleTiles, { opacity: 0, y: 60, scale: .94 });
          ScrollTrigger.batch(visibleTiles, {
            start: 'top 90%', once: true,
            onEnter: enteringTiles => gsap.to(enteringTiles, { opacity: 1, y: 0, scale: 1, duration: .9, ease: 'power3.out', stagger: .08, clearProps: 'transform' })
          });
        } else {
          gsap.fromTo(visibleTiles, { opacity: 0, scale: .9 }, { opacity: 1, scale: 1, duration: .6, ease: 'back.out(1.4)', stagger: .05, clearProps: 'transform' });
        }
      }
      isFirstGridShow = false;
      ScrollTrigger.refresh();
    }
    regionChips.forEach(chip => chip.addEventListener('click', () => { if (chip.dataset.group !== activeGroup) showGroup(chip.dataset.group); }));
    let resizeTimer;
    addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(sizeVisibleTiles, 150); });
    showGroup('all');

    /* gentle 3D tilt following the mouse (desktop only) */
    const hasMouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!prefersReducedMotion && hasMouse) {
      tiles.forEach(tile => {
        const photo = tile.querySelector('.pic');
        tile.addEventListener('mousemove', event => {
          const box = tile.getBoundingClientRect();
          const horizontal = (event.clientX - box.left) / box.width - .5, vertical = (event.clientY - box.top) / box.height - .5;
          gsap.to(tile, { rotationY: horizontal * 8, rotationX: -vertical * 8, transformPerspective: 900, duration: .5, ease: 'power2.out' });
          gsap.to(photo, { x: -horizontal * 18, y: -vertical * 18, duration: .6, ease: 'power2.out' });
        });
        tile.addEventListener('mouseleave', () => {
          gsap.to(tile, { rotationX: 0, rotationY: 0, duration: .7, ease: 'power3.out' });
          gsap.to(photo, { x: 0, y: 0, duration: .7 });
        });
      });
    }

    /* =============== 3. WHEN TO GO (month picker) =============== */
    const monthGroup = document.getElementById('dMonths');
    const monthButtons = [...monthGroup.querySelectorAll('button')];
    const monthPicks = [...document.querySelectorAll('#dPicks .dpick')];
    monthButtons.forEach(monthButton => {
      const badge = monthButton.querySelector('i');
      if (!badge) return;
      const m = monthButton.dataset.month;
      badge.textContent = monthPicks.filter(pick => (pick.dataset.months || '').split(/\s+/).includes(m)).length;
    });
    const pickCount = document.getElementById('dPickCount'), pickMonthName = document.getElementById('dPickMonth');
    let selectedMonth = 0;

    function selectMonth(monthNumber, animate) {
      selectedMonth = monthNumber;
      monthButtons.forEach(monthButton => {
        const isSelected = +monthButton.dataset.month === monthNumber;
        monthButton.classList.toggle('on', isSelected);
        monthButton.setAttribute('aria-checked', isSelected);
        monthButton.tabIndex = isSelected ? 0 : -1;
      });
      const matchingPicks = monthPicks.filter(pick => {
        const suitsMonth = pick.dataset.months.split(' ').includes(String(monthNumber));
        pick.hidden = !suitsMonth;
        return suitsMonth;
      });
      pickCount.textContent = matchingPicks.length;
      pickMonthName.textContent = monthButtons[monthNumber - 1].getAttribute('aria-label');
      if (animate && !prefersReducedMotion) {
        gsap.from(matchingPicks, { y: 24, opacity: 0, scale: .9, duration: .5, ease: 'back.out(1.6)', stagger: .04, clearProps: 'all' });
      }
    }
    monthButtons.forEach(monthButton => monthButton.addEventListener('click', () => {
      if (+monthButton.dataset.month !== selectedMonth) selectMonth(+monthButton.dataset.month, true);
    }));
    monthGroup.addEventListener('keydown', event => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const nextMonth = ((selectedMonth - 1 + step + 12) % 12) + 1;
      selectMonth(nextMonth, true);
      monthButtons[nextMonth - 1].focus();
    });
    selectMonth(new Date().getMonth() + 1, false);   // open on the current month

    if (prefersReducedMotion) return;
    /* month buttons pop in once, the picks follow */
    gsap.from(monthButtons, { scale: .4, opacity: 0, duration: .5, ease: 'back.out(2)', stagger: .035, clearProps: 'all', scrollTrigger: { trigger: monthGroup, start: 'top 85%', once: true } });
    gsap.from('.dpicks', { y: 30, opacity: 0, duration: .8, ease: 'power3.out', clearProps: 'all', scrollTrigger: { trigger: monthGroup, start: 'top 75%', once: true } });
    /* spotlight slides up as it enters (it starts right under the banner) */
    gsap.from('.dspot-stage', { y: 60, opacity: 0, duration: 1.1, ease: 'power3.out', delay: .5, clearProps: 'transform,opacity' });
    gsap.from('.dspot-item', { x: 40, opacity: 0, duration: .7, ease: 'power3.out', stagger: .08, delay: .8, clearProps: 'transform,opacity' });
  })();
}


/* #####################################################################
   PACKAGE DETAILS PAGE (package-kashmir.html and any copy of it)
   runs only on the page that has pdForm
   All text is in the HTML; the price comes from the form's data-price.
   ##################################################################### */
if (document.getElementById('pdForm')) {
  (function () {
    gsap.registerPlugin(ScrollTrigger);
    const WHATSAPP_NUMBER = '919876543210';
    const MIN_TRAVELLERS = 1, MAX_TRAVELLERS = 12;

    /* ---------- section tabs: highlight the section on screen ---------- */
    const sectionTabs = [...document.querySelectorAll('#pdTabs a')];
    const tabBar = document.getElementById('pdTabs');
    const markTab = activeTab => {
      sectionTabs.forEach(tab => tab.classList.toggle('on', tab === activeTab));
      /* keep the active tab visible when the bar scrolls sideways on phones */
      tabBar.scrollTo({ left: activeTab.offsetLeft - 20, behavior: 'smooth' });
    };
    sectionTabs.forEach(tab => {
      const section = document.querySelector(tab.getAttribute('href'));
      ScrollTrigger.create({
        trigger: section, start: 'top 45%', end: 'bottom 45%',
        onToggle: trigger => { if (trigger.isActive) markTab(tab); }
      });
    });

    /* ---------- itinerary: expand / collapse every day ---------- */
    const dayPanels = [...document.querySelectorAll('.pdday')];
    const toggleDaysButton = document.getElementById('pdToggleDays');
    const updateToggleLabel = () => {
      toggleDaysButton.textContent = dayPanels.every(day => day.open) ? 'Collapse all' : 'Expand all';
    };
    toggleDaysButton.addEventListener('click', () => {
      const openAll = !dayPanels.every(day => day.open);
      dayPanels.forEach(day => day.open = openAll);
      updateToggleLabel();
      ScrollTrigger.refresh();
    });
    /* a day that starts open fires 'toggle' while the page loads: only react to the visitor's own clicks,
       otherwise the refresh would cancel the fade-in animations that are just starting */
    let pageHasLoaded = false;
    onPageLoad(() => setTimeout(() => pageHasLoaded = true, 500));
    dayPanels.forEach(day => day.addEventListener('toggle', () => { updateToggleLabel(); if (pageHasLoaded) ScrollTrigger.refresh(); }));
    document.querySelectorAll('.pdfaq details').forEach(question => question.addEventListener('toggle', () => { if (pageHasLoaded) ScrollTrigger.refresh(); }));

    /* ---------- booking card: travellers, total, WhatsApp ---------- */
    const bookingForm = document.getElementById('pdForm');
    const pricePerPerson = +bookingForm.dataset.price;
    const travellerOutput = document.getElementById('pdPeople'), totalOutput = document.getElementById('pdTotal');
    const dateInput = document.getElementById('pdDate'), errorMessage = document.getElementById('pdErr');
    const lessButton = bookingForm.querySelector('[data-step="-1"]'), moreButton = bookingForm.querySelector('[data-step="1"]');
    let travellerCount = +travellerOutput.textContent;
    const formatRupees = amount => '₹' + amount.toLocaleString('en-IN');

    function updateTravellers() {
      travellerOutput.textContent = travellerCount;
      totalOutput.textContent = formatRupees(travellerCount * pricePerPerson);
      lessButton.disabled = travellerCount <= MIN_TRAVELLERS;
      moreButton.disabled = travellerCount >= MAX_TRAVELLERS;
    }
    [lessButton, moreButton].forEach(stepButton => stepButton.addEventListener('click', () => {
      travellerCount = Math.min(MAX_TRAVELLERS, Math.max(MIN_TRAVELLERS, travellerCount + +stepButton.dataset.step));
      updateTravellers();
      if (!prefersReducedMotion) gsap.fromTo(totalOutput, { scale: 1.15 }, { scale: 1, duration: .4, ease: 'back.out(2)' });
    }));
    updateTravellers();

    /* the earliest travel date is one week from today */
    const earliestDate = new Date(); earliestDate.setDate(earliestDate.getDate() + 7);
    dateInput.min = earliestDate.toISOString().slice(0, 10);
    dateInput.addEventListener('input', () => { dateInput.closest('.pdfield').classList.remove('bad'); errorMessage.textContent = ''; });

    bookingForm.addEventListener('submit', event => {
      event.preventDefault();
      if (!dateInput.value || dateInput.value < dateInput.min) {
        dateInput.closest('.pdfield').classList.add('bad');
        errorMessage.textContent = 'Please choose a travel date at least a week from today.';
        dateInput.focus();
        return;
      }
      const readableDate = new Date(dateInput.value + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
      const enquiryText = [
        'Hello Flyroots! I’d like to book this package:',
        bookingForm.dataset.package,
        'Travel date: ' + readableDate,
        'Travellers: ' + travellerCount,
        'Estimated total: ' + formatRupees(travellerCount * pricePerPerson)
      ].join('\n');
      window.open('https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(enquiryText), '_blank', 'noopener');
    });

    /* ---------- phones: hide the bottom bar while the booking card or footer is on screen ---------- */
    const bottomBar = document.getElementById('pdBar');
    const sectionsOnScreen = new Set();
    const updateBottomBar = () => bottomBar.classList.toggle('away', scrollY < 200 || sectionsOnScreen.size > 0);
    const coverWatcher = new IntersectionObserver(entries => {
      entries.forEach(entry => entry.isIntersecting ? sectionsOnScreen.add(entry.target) : sectionsOnScreen.delete(entry.target));
      updateBottomBar();
    });
    [document.getElementById('book'), document.querySelector('.foot')].forEach(section => section && coverWatcher.observe(section));
    addEventListener('scroll', updateBottomBar, { passive: true });
    updateBottomBar();

    /* ---------- entrance: quick facts and booking card ---------- */
    if (prefersReducedMotion) return;
    gsap.from('.pdfact .ci', { scale: 0, rotation: -90, duration: .8, ease: 'back.out(2)', stagger: .1, delay: 1, clearProps: 'transform' });
    gsap.from('.pdbook-card', { y: 50, opacity: 0, duration: 1, ease: 'power3.out', clearProps: 'transform,opacity', scrollTrigger: { trigger: '.pdbook', start: 'top 90%', once: true } });
  })();
}


/* #####################################################################
   FLIGHTS & HOTELS PAGE (flights-hotels.html)
   runs only on the page that has fhConsole
   All text is in the HTML; JS only switches forms, fills inputs and sends to WhatsApp.
   ##################################################################### */
if (document.getElementById('fhConsole')) {
  (function () {
    const WHATSAPP_NUMBER = '919876543210';
    const flightForm = document.getElementById('fhFlight');
    const hotelForm = document.getElementById('fhHotel');
    const tabButtons = document.querySelectorAll('.fhx-switch [role="tab"]');

    /* ---------- Flight / Hotel switch ---------- */
    function showPane(paneId) {
      tabButtons.forEach(tab => {
        const isActive = tab.dataset.pane === paneId;
        tab.setAttribute('aria-selected', isActive);
        document.getElementById(tab.dataset.pane).hidden = !isActive;
      });
    }
    tabButtons.forEach(tab => tab.addEventListener('click', () => showPane(tab.dataset.pane)));

    /* ---------- dates: never in the past, return after depart ---------- */
    const todayText = new Date().toISOString().slice(0, 10);
    document.querySelectorAll('.fhx-form input[type="date"]').forEach(dateInput => { dateInput.min = todayText; });
    function linkDates(firstInput, secondInput) {
      firstInput.addEventListener('change', () => {
        secondInput.min = firstInput.value || todayText;
        if (secondInput.value && secondInput.value < firstInput.value) secondInput.value = '';
      });
    }
    linkDates(flightForm.elements.depart, flightForm.elements.return);
    linkDates(hotelForm.elements.checkin, hotelForm.elements.checkout);

    /* ---------- one way turns the return date off ---------- */
    const returnField = document.getElementById('fhReturnField');
    flightForm.querySelectorAll('input[name="trip"]').forEach(tripRadio => tripRadio.addEventListener('change', () => {
      const isOneWay = flightForm.elements.trip.value === 'One way';
      returnField.classList.toggle('off', isOneWay);
      returnField.querySelector('input').disabled = isOneWay;
    }));

    /* ---------- swap from and to ---------- */
    const fromInput = document.getElementById('fhFrom');
    const toInput = document.getElementById('fhTo');
    const swapButton = document.getElementById('fhSwap');
    swapButton.addEventListener('click', () => {
      [fromInput.value, toInput.value] = [toInput.value, fromInput.value];
      swapButton.classList.toggle('spin');
    });

    /* ---------- travellers / guests counters (1 to 9) ---------- */
    document.querySelectorAll('.fhx-count').forEach(counter => {
      const countOutput = counter.querySelector('output');
      const [lessButton, moreButton] = counter.querySelectorAll('button');
      function refreshCount(newCount) {
        countOutput.value = newCount;
        lessButton.disabled = newCount <= 1;
        moreButton.disabled = newCount >= 9;
      }
      counter.addEventListener('click', event => {
        const stepButton = event.target.closest('[data-step]');
        if (stepButton) refreshCount(Math.min(9, Math.max(1, Number(countOutput.value) + Number(stepButton.dataset.step))));
      });
      refreshCount(Number(countOutput.value));
    });

    /* ---------- route tickets fill the flight form ---------- */
    document.querySelectorAll('.fhx-ticket[data-route-to]').forEach(routeTicket => routeTicket.addEventListener('click', event => {
      event.preventDefault();
      showPane('fhFlight');
      const airportCode = routeTicket.querySelector('.fhx-ticket-ends b').textContent;
      const startCities = { COK: 'Kochi (COK)', CCJ: 'Kozhikode (CCJ)', TRV: 'Thiruvananthapuram (TRV)' };
      fromInput.value = startCities[airportCode] || fromInput.value;
      toInput.value = routeTicket.dataset.routeTo;
      window.smoothTo(document.getElementById('fhConsole'), -120);
      setTimeout(() => flightForm.elements.depart.focus({ preventScroll: true }), 900);
    }));

    /* ---------- send to WhatsApp ---------- */
    function sendForm(form, buildLines) {
      form.addEventListener('submit', event => {
        event.preventDefault();
        const errorBox = form.querySelector('.fhx-err');
        const missingInputs = [...form.querySelectorAll('input[required]')].filter(input => !input.disabled && !input.value.trim());
        form.querySelectorAll('.fhx-field').forEach(field => field.classList.remove('bad'));
        missingInputs.forEach(input => input.closest('.fhx-field').classList.add('bad'));
        if (missingInputs.length) {
          errorBox.textContent = 'Please fill in the highlighted boxes.';
          missingInputs[0].focus();
          return;
        }
        errorBox.textContent = '';
        const messageText = ['Hello Flyroots! I’d like to book a ' + form.dataset.kind.toLowerCase() + '.', '', ...buildLines(form.elements)].join('\n');
        window.open('https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(messageText), '_blank', 'noopener');
      });
      form.addEventListener('input', event => event.target.closest('.fhx-field')?.classList.remove('bad'));
    }
    sendForm(flightForm, fields => [
      'Trip: ' + fields.trip.value,
      'From: ' + fields.from.value,
      'To: ' + fields.to.value,
      'Depart: ' + fields.depart.value,
      ...(fields.trip.value === 'Return' && fields.return.value ? ['Return: ' + fields.return.value] : []),
      'Cabin: ' + fields.cabin.value,
      'Travellers: ' + fields.people.value
    ]);
    sendForm(hotelForm, fields => [
      'City / hotel: ' + fields.city.value,
      'Check in: ' + fields.checkin.value,
      'Check out: ' + fields.checkout.value,
      'Hotel type: ' + fields.stars.value,
      'Guests: ' + fields.people.value
    ]);

    /* ---------- motion ---------- */
    if (prefersReducedMotion || typeof gsap === 'undefined') return;
    gsap.from('.fhx-console', { y: 60, opacity: 0, duration: 1, ease: 'power3.out', delay: .6, clearProps: 'transform,opacity' });
    // board rows flip down one by one like split-flap letters when the board scrolls into view
    if (document.querySelector('.fhx-board tbody td')) {
      gsap.from('.fhx-board tbody td', { rotationX: -90, opacity: 0, transformOrigin: '50% 0', duration: .5, ease: 'back.out(2)', stagger: .03, clearProps: 'transform,opacity', scrollTrigger: { trigger: '.fhx-board', start: 'top 80%', once: true } });
    }
    gsap.from('.fhx-hotel-check', { scale: 0, rotate: -120, duration: .9, ease: 'back.out(2)', scrollTrigger: { trigger: '.fhx-hotels', start: 'top 75%', once: true }, clearProps: 'transform' });
  })();
}

/* ============ TRAVEL MOMENTS: SEMICIRCLE AUTO SLIDER ============ */
if (document.querySelector('[data-arc-slider]')) {
  (() => {
    const arcSection = document.querySelector('[data-arc-slider]');
    const arcWheel = arcSection.querySelector('.arc-wheel');
    const cardCount = arcWheel ? arcWheel.querySelectorAll('.arc-card').length : 0;
    if (!arcWheel || !cardCount) return;
    arcWheel.style.setProperty('--card-count', String(cardCount));
    const stepDegrees = 360 / cardCount;
    const autoSlideDelay = 3000;
    let currentRotation = 0;
    let autoSlideTimer = null;

    const slideNext = () => {
      currentRotation -= stepDegrees; // keeps turning the same way, wheel loops forever
      arcWheel.style.setProperty('--arc-rotation', currentRotation + 'deg');
    };
    const startAutoSlide = () => {
      if (!autoSlideTimer) autoSlideTimer = setInterval(slideNext, autoSlideDelay);
    };
    const stopAutoSlide = () => {
      clearInterval(autoSlideTimer);
      autoSlideTimer = null;
    };

    /* manual slide: drag / swipe the wheel, it follows the pointer then snaps to the nearest card */
    const arcStage = arcSection.querySelector('.arc-stage');
    const degreesPerPixel = 0.08;
    let dragStartX = 0;
    let dragStartRotation = 0;
    let isDragging = false;
    let hasDragged = false;

    arcStage.addEventListener('pointerdown', event => {
      isDragging = true;
      hasDragged = false;
      dragStartX = event.clientX;
      dragStartRotation = currentRotation;
      stopAutoSlide();
      arcStage.classList.add('is-dragging');
    });
    window.addEventListener('pointermove', event => {
      if (!isDragging) return;
      const dragDistance = event.clientX - dragStartX;
      if (Math.abs(dragDistance) > 5) hasDragged = true;
      currentRotation = dragStartRotation + dragDistance * degreesPerPixel;
      arcWheel.style.setProperty('--arc-rotation', currentRotation + 'deg');
    });
    window.addEventListener('pointerup', () => {
      if (!isDragging) return;
      isDragging = false;
      arcStage.classList.remove('is-dragging');
      currentRotation = Math.round(currentRotation / stepDegrees) * stepDegrees;
      arcWheel.style.setProperty('--arc-rotation', currentRotation + 'deg');
      startAutoSlide();
    });
    // a drag must not open the card link
    arcStage.addEventListener('click', event => {
      if (hasDragged) event.preventDefault();
    }, true);
    arcStage.addEventListener('dragstart', event => event.preventDefault());

    // only run while the section is on screen
    new IntersectionObserver(entries => {
      entries[0].isIntersecting ? startAutoSlide() : stopAutoSlide();
    }).observe(arcSection);
  })();
}
