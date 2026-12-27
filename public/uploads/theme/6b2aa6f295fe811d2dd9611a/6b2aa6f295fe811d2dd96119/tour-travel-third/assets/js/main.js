
(function () {
  var THEME_ASSET_BASE = (function () {
    var scripts = document.querySelectorAll('script[src*="assets/js/"]');
    for (var i = 0; i < scripts.length; i++) {
      var idx = scripts[i].src.indexOf('assets/js/');
      if (idx >= 0) return scripts[i].src.slice(0, idx) + 'assets/';
    }
    return '/theme/assets/';
  })();

  window.__WANDERLY_ASSET__ = function (rel) {
    var s = String(rel || '');
    if (/^(https?:|data:|blob:|\/)/i.test(s)) return s;
    return THEME_ASSET_BASE + s.replace(/^\.?\/?assets\//i, '');
  };

  var $ = function (id) { return document.getElementById(id); };

  function esc(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* Hydrate cards, counters, journey steps, and slider items from MongoDB payload */
  (function hydrateWanderlyFromDb() {
    var db = window.__THEME_DATA__;
    if (!db || db.preview || !db.modules) return;

    var destRows = db.modules['wanderly-destinations'];
    if (Array.isArray(destRows) && destRows.length > 0) {
      var pcar = $('pcar');
      var pdots = $('pdots');
      if (pcar) {
        pcar.innerHTML = destRows.map(function (r) {
          var imgUrl = window.__WANDERLY_ASSET__(r.image || 'images/scene-3.webp');
          var cls = (r.css_class || '').trim();
          var city = r.title || '';
          var country = r.country || '';
          var dur = r.duration || '';
          var price = r.price_label || '';
          var desc = r.description || '';
          var link = r.link || '#explore';
          return '<article class="pc ' + esc(cls) + '" aria-label="' + esc(city + (country ? ', ' + country : '')) + '" style="--i:url(\'' + esc(imgUrl) + '\')">'
            + '<div class="f"><div class="ph"></div><div class="fg"><span class="pl">' + esc(country) + '</span>'
            + '<h4>' + esc(city) + '</h4><small>' + esc(dur) + '</small></div>'
            + '<span class="fp">' + esc(price) + '</span></div>'
            + '<div class="a"><span class="kick">' + esc(country) + '</span><div class="tt"><h3>' + esc(city) + '</h3></div>'
            + '<p>' + esc(desc) + '</p>'
            + '<div class="row2"><span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"></rect><path d="M3.5 10h17M8 3v4M16 3v4"></path></svg>' + esc(dur) + '</span>'
            + '<b>' + esc(price) + '</b></div><a class="more" href="' + esc(link) + '">Read More</a>'
            + '<div class="pic" role="img" aria-label="' + esc(city) + '"></div></div></article>';
        }).join('');
      }
      if (pdots) {
        pdots.innerHTML = destRows.map(function () { return '<i></i>'; }).join('');
      }

      var wdTrack = $('wdTrack');
      if (wdTrack) {
        var buildExploreCard = function (r, hidden) {
          var imgUrl = window.__WANDERLY_ASSET__(r.image || 'images/scene-3.webp');
          var cls = (r.css_class || '').trim();
          var label = r.title + (r.country ? ', ' + r.country : '');
          var attrs = hidden ? ' aria-hidden="true" tabindex="-1"' : '';
          return '<a class="wc ' + esc(cls) + '" href="' + esc(r.link || '/#dest') + '"' + attrs + ' style="--i:url(\'' + esc(imgUrl) + '\')">'
            + '<div class="wc-ph" role="img" aria-label="' + esc(label) + '"></div>'
            + '<div class="wc-cap"><h3>' + esc(label) + '</h3><span>' + esc(r.from_label || r.price_label || '') + '</span></div></a>';
        };
        var clones = destRows.slice(0, Math.min(3, destRows.length));
        wdTrack.innerHTML = destRows.map(function (r) { return buildExploreCard(r, false); }).join('')
          + clones.map(function (r) { return buildExploreCard(r, true); }).join('');
        wdTrack.setAttribute('data-db-count', String(destRows.length));
      }
    }

    var stepRows = db.modules['wanderly-steps'];
    var stepsUl = $('steps');
    if (Array.isArray(stepRows) && stepRows.length > 0 && stepsUl) {
      var defaultTops = ['74.83%', '33.50%', '54.17%', '66.33%'];
      stepsUl.innerHTML = stepRows.map(function (r, idx) {
        var xPct = ((idx + 0.5) / stepRows.length * 100).toFixed(2) + '%';
        var topPct = r.top_pct || defaultTops[idx % defaultTops.length];
        return '<li class="st" style="--x:' + xPct + '"><b class="nd" style="top:' + esc(topPct) + '">' + esc(r.step_number || String(idx + 1)) + '</b>'
          + '<h4>' + esc(r.title) + '</h4><p>' + esc(r.description) + '</p></li>';
      }).join('');
    }

    var counterRows = db.modules['wanderly-counters'];
    var statsUl = document.querySelector('.stats ul');
    if (Array.isArray(counterRows) && counterRows.length > 0 && statsUl) {
      statsUl.innerHTML = counterRows.map(function (r) {
        var val = String(r.target_value || r.value || '0');
        var dec = val.indexOf('.') >= 0 ? '1' : '0';
        var suf = r.suffix || '';
        return '<li><b data-to="' + esc(val) + '" data-dec="' + dec + '" data-suf="' + esc(suf) + '">' + esc(val + suf) + '</b><span>' + esc(r.title || r.label || '') + '</span></li>';
      }).join('');
    }
  })();

  /* ================= 3D Globe Banner + Plane Flythrough ================= */
  if ($('globe') && $('marks') && $('dots') && $('banner')) {
    (function () {
      var EIFFEL = '<img alt="Eiffel Tower" src="' + window.__WANDERLY_ASSET__("images/landmark-1.webp") + '">';
    var STATUE = '<img alt="Statue of Liberty" src="' + window.__WANDERLY_ASSET__("images/landmark-2.webp") + '">';
    var TAJ = '<img alt="Taj Mahal" src="' + window.__WANDERLY_ASSET__("images/landmark-3.webp") + '">';
    /* Add a new place = add one object here. k = height scale of the artwork. */
    var SLIDES = [
      { place: 'France', fs: 21, ty: 7, name: 'Paris', tag: 'Experience the timeless beauty of Paris, the City of Lights.', days: '8 days | 9 nights', price: '25000rs', art: EIFFEL, k: 1, gk: 1 },
      { place: 'New York', fs: 16.5, ty: 8, name: 'New York', tag: 'Meet Lady Liberty and the dazzling skyline of the Big Apple.', days: '7 days | 6 nights', price: '85000rs', art: STATUE, k: 1, gk: .65 },
      { place: 'India', fs: 31, ty: 0, name: 'Agra', tag: 'Witness the Taj Mahal, the timeless symbol of love.', days: '3 days | 2 nights', price: '12000rs', art: TAJ, k: .8, gk: 1.4 }
    ];
    var dbGlobe = window.__THEME_DATA__ && !window.__THEME_DATA__.preview && window.__THEME_DATA__.modules && window.__THEME_DATA__.modules['wanderly-globe'];
    if (Array.isArray(dbGlobe) && dbGlobe.length > 0) {
      SLIDES = dbGlobe.map(function (r) {
        return {
          place: r.title || 'Destination',
          fs: parseFloat(r.font_size) || 21,
          ty: parseFloat(r.title_offset) || 0,
          name: r.city || r.title || '',
          tag: '',
          days: r.duration || '',
          price: r.price_label || '',
          art: '<img alt="' + esc(r.city || r.title) + '" src="' + esc(window.__WANDERLY_ASSET__(r.image || 'images/landmark-1.webp')) + '">',
          k: parseFloat(r.scale_k) || 1,
          gk: parseFloat(r.ground_k) || 1
        };
      });
    }
    var $ = function (i) { return document.getElementById(i) }, STEP = 32, cur = 0, pos = 0, last = 0;
    var globe = $('globe'), marks = $('marks'), dots = $('dots');
    SLIDES.forEach(function (s, i) {
      var sh = document.createElement('div'); sh.className = 'mk sh' + (i === 0 ? ' on' : '');
      sh.innerHTML = '<div class="ground" style="--gk:' + s.gk + '"></div>'; marks.appendChild(sh);
      var m = document.createElement('div'); m.className = 'mk fg' + (i === 0 ? ' on' : '');
      m.innerHTML = '<div class="lm" style="height:calc(var(--lh)*' + s.k + ')"><div class="ground"></div>' + s.art + '</div>';
      marks.appendChild(m);
      var d = document.createElement('i'); d.className = i === 0 ? 'on' : ''; d.onclick = function () { go(i) }; dots.appendChild(d);
    });
    function text(i) {
      var s = SLIDES[i], h = $('name');
      h.setAttribute('aria-label', s.place); h.innerHTML = '';
      Array.from(s.place).forEach(function (c, k) {
        var e = document.createElement('span'); e.className = 'ch'; e.setAttribute('aria-hidden', 'true');
        e.style.setProperty('--i', k); e.textContent = c === ' ' ? '\u00A0' : c; h.appendChild(e)
      });
      h.style.fontSize = s.fs + 'cqw'; h.style.setProperty('--ty', s.ty + 'cqw');
      h.classList.remove('out'); void h.offsetWidth; h.classList.add('in')
    }
    function go(i) {
      var now = Date.now(); if (i === cur || now - last < 1100) return; last = now;
      var ms = marks.children, ds = dots.children;
      pos++;                                              /* earth always turns the same way (left) */
      var a = 'rotate(' + (pos * STEP) + 'deg)';                  /* new landmark waits on the right of the globe */
      ms[i * 2].style.transform = a; ms[i * 2 + 1].style.transform = a;
      for (var k = 0; k < SLIDES.length; k++) { ms[k * 2].classList.toggle('on', k === i); ms[k * 2 + 1].classList.toggle('on', k === i); ds[k].classList.toggle('on', k === i) }
      globe.style.setProperty('--rot', (-pos * STEP) + 'deg'); globe.style.setProperty('--n', pos);
      var t = $('name'); t.classList.remove('in'); t.classList.add('out');   /* old letters fly out */
      setTimeout(function () { text(i) }, 750);                               /* new letters rise in */
      cur = i;
    }
    /* autoplay */
    var DELAY = 3000, timer = null;
    function tick() { go((cur + 1) % SLIDES.length); timer = setTimeout(tick, DELAY) }
    function restart() { clearTimeout(timer); if (!banner0.classList.contains('hold')) timer = setTimeout(tick, DELAY) }
    var banner0 = document.getElementById('banner');
    document.addEventListener('visibilitychange', function () { document.hidden ? clearTimeout(timer) : restart() });
    Array.prototype.forEach.call(dots.children, function (d, i) { d.addEventListener('click', restart) });
    setTimeout(function () { text(0) }, 700);
    restart();
    
      if ($('fly') && $('stage') && $('clip') && $('plane') && $('fade')) {
        /* ================= SECTION 2 + 3 logic ================= */
    (function () {
      var wrap = $('fly'), stage = $('stage'), clip = $('clip'), plane = $('plane'), fade = $('fade'), banner = $('banner');
      var reduce = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
      var PH = 684 / 2124, OY = .56;                      /* plane aspect, zoom origin (nose area) */
      var L = {}, K = 1;
      /* same plane twice: "back" is behind the name + landmark, "plane" is in front of everything */
      var back = plane.cloneNode(false); back.removeAttribute('id'); back.alt = ''; $('flyBack').appendChild(back);
      /* photo of the plane from behind, for the flight back (scroll up). Again one copy behind the name and one in front */
      var rear = new Image(), rearBack = new Image(), rearOK = false;
      rear.alt = rearBack.alt = ''; rear.className = rearBack.className = 'fly-plane'; rear.style.visibility = rearBack.style.visibility = 'hidden';
      plane.parentNode.appendChild(rear); $('flyBack').appendChild(rearBack);
      rear.onload = function () { rearOK = true; shown = -1; render(cur) };
      rear.src = rearBack.src = window.__WANDERLY_ASSET__('images/plane-back.webp'); if (rear.decode) rear.decode().catch(function () { });
      var OUT0 = .4, OUT1 = .52;                         /* part of the flight in which it comes out to the front, nose first */
      function clamp(x, a, b) { return Math.max(a, Math.min(b, x)) }
      function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2 }

      function layout() {
        var vw = stage.clientWidth, vh = stage.clientHeight, mob = vw < 700 || vh > vw * 1.05;
        var pw = Math.min(vw * (mob ? .97 : .9), vh * .5 / PH), ph = pw * PH;
        var s0 = mob ? .16 : .11;                                         /* size at the start: far away */
        var horizon = globe.parentNode.offsetTop + globe.offsetTop;          /* top of the earth */
        var Y0 = horizon + OY * ph * s0 + vh * .03;                          /* start: hidden behind the earth, under the landmark */
        var Y1 = vh * .52 - (.5 - OY) * ph;
        var Ye = Y1 - vh * .1;                                           /* where the zoom ends: higher up on the screen */
        var S = Math.min(16, Math.max(9.5, 1.15 * Ye / (OY * ph)));          /* finally: so close that it leaves the screen */
        clip.style.top = '0px';
        K = Math.max(1, Math.min(2400 / pw, 5));                           /* photo is laid out large and scaled down: sharp in the zoom, prepared only once */
        [[plane, PH, OY], [back, PH, OY], [rear, 578 / 2120, .63], [rearBack, 578 / 2120, .63]].forEach(function (q) {      /* photo, its height / width, its turning point */
          var p = q[0], w = pw * K, y = w * q[1];
          p.style.width = w + 'px'; p.style.height = y + 'px'; p.style.willChange = 'transform';
          p.style.left = ((vw - w) / 2) + 'px'; p.style.top = (-q[2] * y) + 'px';
          p.style.transformOrigin = '50% ' + (q[2] * 100) + '%'
        });
        var st = parseFloat(getComputedStyle(stage).top) || 0, lm = globe.querySelector('.lm').offsetHeight;
        L = {
          vw: vw, vh: vh, pw: pw, ph: ph, yb: horizon - lm * (mob ? .85 : .54), s0: s0, Y0: Y0, Ye: Ye, S: S,
          top: wrap.getBoundingClientRect().top + scrollY - st,        /* where the whole effect starts (page coordinates) */
          E: wrap.offsetHeight - stage.offsetHeight
        };                /* total scroll distance of the effect */
        shown = -1; render(cur)
      }
      var held = false, tgt = 0, cur = 0, shown = -1, raf = 0, lastT = 0, vel = 0;

      /* which way is the visitor scrolling? small shakes are ignored. way: 0 = scrolling down, 1 = scrolling up */
      var way = 0, wayTo = 0, wayV = 0, edge = 0;
      function steer() {
        if (wayTo ? tgt < edge : tgt > edge) edge = tgt;
        if (Math.abs(tgt - edge) > .012) { edge = tgt; wayTo = 1 - wayTo }
        var t = cur / .8; if (t < .03 || t > 1.02) { way = wayTo; wayV = 0 }                  /* no plane on the screen: change at once */
      }
      function readG() { return (L.E <= 0 || reduce) ? 0 : clamp((scrollY - L.top) / L.E, 0, 1) }
      function smooth(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x) }
      var ROUND = .32, BANK = 10, TURN = 12;              /* width of the curve (part of the screen width), wing tilt and nose turn in degrees */
      /* scroll down: out from behind the landmark, one wide round curve behind the name, then straight at you */
      function down(t, v) {
        var near = v.s0 / v.S, far = Math.pow(1 - t, 2);                  /* distance to the viewer: 1 = far away, 0 = here */
        var arc = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, .8))), 1.3);      /* 0 -> 1 -> 0, one single soft curve */
        return {
          s: v.s0 / (near + (1 - near) * far),                            /* real perspective: size = 1 / distance */
          x: -arc * v.vw * ROUND, y: v.Y0 + (v.Ye - v.Y0) * (1 - Math.pow(1 - t, 2.4)),
          roll: arc * BANK, yaw: -TURN * (1 - smooth(.15, .75, t)), front: clamp((t - OUT0) / (OUT1 - OUT0), 0, 1), show: 1
        }
      }
      /* scroll up: comes in from below the screen, flies up to the landmark and disappears behind it and the name */
      var NEAR = 1.4, GONE = .14, SWING = .3, BACKTURN = 24, BACKBANK = 10;                          /* size when it comes in from below, size when it disappears */
      /* real flight: the plane flies away from you at a steady speed along one smooth curve.
         Its size, height and side position all come from its true distance (perspective), like a real airplane */
      var FAR = NEAR / GONE, PEAK = 0;
      for (var i = 1; i < 100; i++) PEAK = Math.max(PEAK, Math.sin(Math.PI * i / 100) / (1 + (FAR - 1) * Math.pow(i / 100, 2.2)));
      function up(t, v) {
        var u = clamp((.93 - t) / .87, 0, 1), d = 1 + (FAR - 1) * Math.pow(u, 2.2);          /* distance: 1 = close (below you), FAR = at the landmark */
        var arcA = Math.PI * (u < .5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)) * .5 + Math.PI * u * .5;      /* angle on the circle, gentle at both ends */                      /* sideways, seen in perspective: 0 -> 1 -> 0 */
        var y0 = v.vh + .12 * v.pw * NEAR, yb = v.yb, k = (1 / d - 1 / FAR) / (1 - 1 / FAR);      /* k: 1 close, 0 far */
        return {
          s: NEAR / d, x: (.12 + .2 * Math.sin(arcA) + .08 * u) * v.vw,      /* ends right of the landmark, never touching it */ y: (y0 + yb) / 2 + (y0 - yb) / 2 * Math.cos(arcA),      /* half a circle: from below, round out to the right, up to the landmark */
          roll: BACKBANK * Math.cos(arcA), yaw: BACKTURN * Math.cos(arcA),       /* turns and banks with the curve: right first, then back left to the landmark */ front: 1 - clamp((u - .5) / .14, 0, 1), show: 1 - smooth(.9, 1, u)
        }
      }
      function mix(a, b, t) { return a + (b - a) * t }
      function render(g) {
        var v = L, key = g + way * 10; if (!v.vw || key === shown) return; shown = key;
        var t = clamp(g / .8, 0, 1), a = down(t, v), b = up(t, v), w = clamp(way, 0, 1), p = {}, i;
        for (i in a) p[i] = mix(a[i], b[i], w);
        p.s = Math.exp(mix(Math.log(a.s), Math.log(b.s), w));
        plane.style.transform = back.style.transform = rear.style.transform = rearBack.style.transform =
          'translate(' + p.x + 'px,' + p.y + 'px) perspective(' + (v.vw * 1.4) + 'px) rotate(' + p.roll + 'deg) rotateY(' + p.yaw + 'deg) scale(' + p.s / K + ')';
        var out = p.front, m = 'none', R;                                 /* 0 = behind the name, 1 = in front */
        if (out > 0 && out < 1) {                                         /* changes from the nose to the wing tips: coming out (down) or going in (up) */
          R = (w > .5 ? 1 - out : out) * v.pw * K * .62;
          m = 'radial-gradient(circle at 50% ' + (w > .5 && rearOK ? 63 : 56) + '%,' + (w > .5 ? 'transparent ' : '#000 ') + (R * .8) + 'px,' + (w > .5 ? '#000 ' : 'transparent ') + R + 'px)'
        }
        /* coming: photo from the front. Going back: photo from behind */
        var b2 = rearOK ? smooth(.2, .6, w) : 0, f2 = rearOK ? 1 - smooth(.4, .8, w) : 1;
        [[plane, f2, out > 0], [back, f2, out < 1], [rear, b2, out > 0], [rearBack, b2, out < 1]].forEach(function (q) {
          q[0].style.opacity = p.show * q[1]; q[0].style.visibility = q[1] > 0 && q[2] && t > 0 ? 'visible' : 'hidden'
        });
        [plane, rear].forEach(function (q) { q.style.webkitMaskImage = q.style.maskImage = m });
        fade.style.opacity = clamp((g - .71) / .13, 0, 1)
      }
      function loop(now) {
        raf = 0; tgt = readG();
        var on = tgt > .003 || cur > .003;      /* also while it is still flying back */
        if (on && !held) { held = true; clearTimeout(timer); banner.classList.add('hold') }      /* banner rests while the plane flies */
        else if (!on && held) { held = false; banner.classList.remove('hold'); restart() }
        var dt = Math.min(now - (lastT || now - 16), 50) / 1000; lastT = now;
        steer();
        /* soft springs: the plane speeds up and slows down gently, same feel on 60Hz and 120Hz screens */
        for (var i = 0; i < 4; i++) {
          var h = dt / 4;
          vel += (49 * (tgt - cur) - 14 * vel) * h; cur += vel * h;
          wayV += (16 * (wayTo - way) - 8 * wayV) * h; way += wayV * h
        }
        cur = clamp(cur, 0, 1);
        if (Math.abs(tgt - cur) < .0002 && Math.abs(vel) < .002) { cur = tgt; vel = 0 }
        if (Math.abs(wayTo - way) < .001 && Math.abs(wayV) < .01) { way = wayTo; wayV = 0 }
        render(cur);
        if (cur === tgt && way === wayTo) { lastT = 0; return }
        raf = requestAnimationFrame(loop)
      }
      function onScroll() { if (!raf) raf = requestAnimationFrame(loop) }
      addEventListener('scroll', onScroll, { passive: true });
      addEventListener('resize', layout);
      layout(); cur = tgt = edge = readG(); shown = -1; render(cur);
      addEventListener('load', function () { layout(); cur = tgt = edge = readG(); shown = -1; render(cur) });

      /* play button: runs the plane scroll animation by itself, like a video */
      var playBtn = $('play'), playing = false, raf2 = 0, rootEl = document.documentElement;
      function playEnd() { var d = $('dest'); return Math.round(d.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(rootEl).getPropertyValue('--hh')) || 70) + 8) }
      function playVis() {
        var on = !playing && !reduce && stage.offsetParent !== null && L.E > 0 && scrollY < L.top + L.E * .45;
        playBtn.classList.toggle('hide', !on)
      }
      function playStop() { if (!playing) return; playing = false; cancelAnimationFrame(raf2); rootEl.style.scrollBehavior = ''; playVis() }
      function playStart() {
        if (playing) return;
        var from = scrollY, to = playEnd(); if (to - from < 80) return;
        var dur = Math.min(7000, Math.max(5600, (to - from) / .6)), t0 = null;
        playing = true; rootEl.style.scrollBehavior = 'auto'; playVis();
        function step(now) {
          if (!playing) return; if (t0 === null) t0 = now;
          var p = Math.min(1, (now - t0) / dur), e = .5 - Math.cos(Math.PI * p) / 2;
          window.scrollTo(0, from + (to - from) * e);
          if (p < 1) raf2 = requestAnimationFrame(step); else playStop()
        }
        raf2 = requestAnimationFrame(step)
      }
      playBtn.addEventListener('click', playStart);
      ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (ev) { addEventListener(ev, function (e) { if (playing && e.target !== playBtn) playStop() }, { passive: true }) });
      addEventListener('scroll', playVis, { passive: true }); addEventListener('resize', playVis); addEventListener('load', playVis); playVis();

      /* section 3 : slider behaviour (cards are plain HTML above) */
      var pcar = $('pcar'), pdots = $('pdots'), pcards = Array.prototype.slice.call(pcar.children), N = pcards.length, pc = 0, ptimer = null;
      pcards.forEach(function (c, i) { c.addEventListener('click', function (e) { e.preventDefault(); if (swiped) { swiped = false; return } if (window.openExplore) window.openExplore(i) }) });
      Array.prototype.forEach.call(pdots.children, function (d, i) { d.onclick = function () { pgo(i); prestart() } });
      function pgo(i) {
        pc = (i + N) % N;
        pcards.forEach(function (c, k) { var d = ((k - pc + 2 + N) % N) - 2; c.setAttribute('data-d', d); c.setAttribute('aria-hidden', d === 0 ? 'false' : 'true') });
        Array.prototype.forEach.call(pdots.children, function (x, k) { x.classList.toggle('on', k === pc) });
      }
      function prestart() { clearTimeout(ptimer); ptimer = setTimeout(function () { var b = pcar.getBoundingClientRect(); if (b.top < innerHeight && b.bottom > 0) pgo(pc + 1); prestart() }, 4500)      /* only slides while it is on the screen: does not disturb the flight */  }
      $('pprev').onclick = function () { pgo(pc - 1); prestart() };
      $('pnext').onclick = function () { pgo(pc + 1); prestart() };
      var sx = null, swiped = false;
      pcar.addEventListener('pointerdown', function (e) { sx = e.clientX });
      pcar.addEventListener('pointerup', function (e) { if (sx === null) return; var dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 40) { swiped = true; setTimeout(function () { swiped = false }, 80); pgo(pc + (dx < 0 ? 1 : -1)); prestart() } });
      pcar.addEventListener('mouseenter', function () { clearTimeout(ptimer) });
      pcar.addEventListener('mouseleave', prestart);
      pgo(0);
      new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { pcar.classList.add('in'); prestart() } else clearTimeout(ptimer) }) }, { threshold: .2 }).observe(pcar);

      /* pause banner autoplay while it is off screen */
      new IntersectionObserver(function (es) { es[0].isIntersecting ? restart() : clearTimeout(timer) }, { threshold: .1 }).observe($('banner'));
    })();

    
      }
    })();
  }

  /* ================= Explore the World Slider ================= */
  if ($('explore') && $('wdTrack') && $('wdView')) {
    /* ================= SECTION 5 logic: auto slider ================= */
    (function () {
      var wd = $('explore'), track = $('wdTrack'), view = $('wdView'), N = Number(track.getAttribute('data-db-count')) || 5, DUR = 900, idx = 0, timer = null, busy = false, hover = false;
      wd.classList.add('pre');
      function step() { var c = track.children; return c[1].offsetLeft - c[0].offsetLeft }
      function set(animate) { track.classList.toggle('jump', !animate); track.style.transform = 'translateX(' + (-idx * step()) + 'px)' }
      function unlock() {
        if (idx >= N) { idx -= N; set(false); void track.offsetWidth }
        busy = false
      }
      function next() { if (busy) return; busy = true; idx++; set(true); setTimeout(unlock, DUR + 60) }
      function prev() {
        if (busy) return; busy = true;
        if (idx === 0) { idx = N; set(false); void track.offsetWidth }
        idx--; set(true); setTimeout(unlock, DUR + 60)
      }
      function onScreen() { var r = wd.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && !document.hidden }
      function play() { clearInterval(timer); timer = setInterval(function () { if (!hover && onScreen()) next() }, 3200) }
      $('wdNext').addEventListener('click', function () { next(); play() });
      $('wdPrev').addEventListener('click', function () { prev(); play() });
      view.addEventListener('mouseenter', function () { hover = true });
      view.addEventListener('mouseleave', function () { hover = false });
      addEventListener('resize', function () { set(false) });
      addEventListener('load', function () { set(false) });
      new IntersectionObserver(function (es) { if (es[0].isIntersecting) wd.classList.add('in') }, { threshold: .1 }).observe(wd);
      play();
      /* Popular destinations cards scroll down to this section */
      window.openExplore = function () { window.scrollTo({ top: wd.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hh')) || 70), behavior: 'smooth' }) };
    })();

    
  }

  /* ================= Popular destinations fallback click-to-explore ================= */
  if (!window.openExplore) {
    window.openExplore = function () {
      var wd = $('explore');
      if (wd) {
        window.scrollTo({
          top: wd.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hh')) || 70),
          behavior: 'smooth',
        });
      }
    };
  }
  if (!$('fly') && $('dest') && $('pcar') && $('pdots')) {
    (function () {
      var pcar = $('pcar'), pdots = $('pdots'), pcards = Array.prototype.slice.call(pcar.children), N = pcards.length, pc = 0, ptimer = null;
      if (!N) return;
      function pgo(i) {
        pc = (i + N) % N;
        pcards.forEach(function (c, k) {
          var d = ((k - pc + 2 + N) % N) - 2;
          c.setAttribute('data-d', d);
          c.setAttribute('aria-hidden', d === 0 ? 'false' : 'true');
        });
        Array.prototype.forEach.call(pdots.children, function (x, k) { x.classList.toggle('on', k === pc); });
      }
      function prestart() {
        clearTimeout(ptimer);
        ptimer = setTimeout(function () {
          var b = pcar.getBoundingClientRect();
          if (b.top < innerHeight && b.bottom > 0) pgo(pc + 1);
          prestart();
        }, 4500);
      }
      Array.prototype.forEach.call(pdots.children, function (d, i) { d.onclick = function () { pgo(i); prestart(); }; });
      if ($('pprev')) $('pprev').onclick = function () { pgo(pc - 1); prestart(); };
      if ($('pnext')) $('pnext').onclick = function () { pgo(pc + 1); prestart(); };
      pgo(0);
      pcar.classList.add('in');
    })();
  }

  /* ================= About Stats Counters ================= */
  (function () {
    var els = document.querySelectorAll('.stats b');
    if (!els.length) return;
    var reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
    function run(el) {
      var raw = (el.textContent || '').trim();
      var to = parseFloat(el.dataset.to || raw);
      if (!Number.isFinite(to)) return;
      var dec = +(el.dataset.dec || (String(to).indexOf('.') >= 0 ? 1 : 0));
      var suf = el.dataset.suf || (raw.replace(/[0-9.]/g, '')) || '';
      var t0 = null;
      if (reduce) return;
      function f(t) {
        if (t0 === null) t0 = t;
        var p = Math.min(1, (t - t0) / 1600), e = 1 - Math.pow(1 - p, 3);
        el.textContent = (to * e).toFixed(dec) + (p >= 1 ? suf : '');
        if (p < 1) requestAnimationFrame(f);
      }
      requestAnimationFrame(f);
    }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { run(e.target); io.unobserve(e.target); } });
    }, { threshold: 0.6 });
    Array.prototype.forEach.call(els, function (el) { io.observe(el); });
  })();

  /* ================= About Journey Dotted Plane ================= */
  if ($('jr') && $('trk') && $('fpl') && $('steps')) {
    (function () {
      var PTS = [[0, 75.4], [10, 77.7], [20, 79.8], [30, 81.7], [40, 83.5], [50, 85.1], [60, 86.5], [70, 87.7], [80, 88.6], [90, 89.3], [100, 89.8], [110, 90.0], [120, 89.9], [130, 89.7], [140, 89.1], [150, 88.4], [160, 87.4], [170, 86.1], [180, 84.7], [190, 83.1], [200, 81.2], [210, 79.2], [220, 77.1], [230, 74.8], [240, 72.4], [250, 69.9], [260, 67.3], [270, 64.7], [280, 62.1], [290, 59.4], [300, 56.8], [310, 54.3], [320, 51.8], [330, 49.4], [340, 47.1], [350, 44.9], [360, 42.9], [370, 41.0], [380, 39.4], [390, 37.9], [400, 36.7], [410, 35.7], [420, 34.9], [430, 34.4], [440, 34.1], [450, 34.0], [460, 34.2], [470, 34.7], [480, 35.3], [490, 36.3], [500, 37.4], [510, 38.8], [520, 40.4], [530, 42.1], [540, 44.1], [550, 46.2], [560, 48.4], [570, 50.8], [580, 53.3], [590, 55.8], [600, 58.4], [610, 61.0], [620, 63.7], [630, 66.3], [640, 68.9], [650, 71.4], [660, 73.9], [670, 76.2], [680, 78.4], [690, 80.5], [700, 82.4], [710, 84.1], [720, 85.6], [730, 86.9], [740, 88.0], [750, 88.9], [760, 89.5], [770, 89.9], [780, 90.0], [790, 89.9], [800, 89.5], [810, 88.9], [820, 88.1], [830, 87.0], [840, 85.7], [850, 84.2], [860, 82.5], [870, 80.6], [880, 78.5], [890, 76.3], [900, 74.0], [910, 71.6], [920, 69.0], [930, 66.5], [940, 63.8], [950, 61.2], [960, 58.6], [970, 56.0], [980, 53.4], [990, 50.9], [1000, 48.6]];
      var trk = $('trk'), fpl = $('fpl'), steps = Array.prototype.slice.call(document.querySelectorAll('#steps .st')),
        reduce = matchMedia('(prefers-reduced-motion:reduce)').matches, done = false;
      var badges = steps.map(function (s) {
        var nd = s.querySelector('.nd'), b = document.createElement('b');
        b.className = 'nd tb';
        b.textContent = nd.textContent;
        b.style.top = nd.style.top;
        b.style.setProperty('--x', s.style.getPropertyValue('--x'));
        trk.appendChild(b);
        return b;
      });
      function mark(i) { steps[i].classList.add('on'); badges[i].classList.add('onb'); }
      function allOn() { steps.forEach(function (_, i) { mark(i); }); }
      var xs = [125, 375, 625, 875];
      function fly() {
        if (done) return; done = true;
        if (reduce || innerWidth <= 760) { allOn(); return; }
        var dur = 3600, t0 = null;
        fpl.style.opacity = 1;
        function f(t) {
          if (t0 === null) t0 = t;
          var p = Math.min(1, (t - t0) / dur), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          var k = Math.min(PTS.length - 2, Math.floor(e * (PTS.length - 1))), a = PTS[k], b = PTS[k + 1], fr = e * (PTS.length - 1) - k;
          var x = a[0] + (b[0] - a[0]) * fr, y = a[1] + (b[1] - a[1]) * fr;
          var ang = Math.atan2((b[1] - a[1]) * trk.offsetHeight / 120, (b[0] - a[0]) * trk.offsetWidth / 1000) * 180 / Math.PI;
          fpl.style.left = (x / 10) + '%'; fpl.style.top = (y / 120 * 100) + '%';
          fpl.style.transform = 'rotate(' + (ang + 90) + 'deg)';
          xs.forEach(function (sx, i) { if (x >= sx - 20 && !steps[i].classList.contains('on')) mark(i); });
          if (p < 1) requestAnimationFrame(f); else { fpl.style.transition = 'opacity .6s'; fpl.style.opacity = 0; }
        }
        requestAnimationFrame(f);
      }
      new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { o.disconnect(); fly(); } }, { threshold: 0.35 }).observe($('jr'));
    })();
  }

  /* ================= Footer Newsletter ================= */
  if ($('ftNews') && $('ftMail') && $('ftMsg')) {
    (function () {
      var f = $('ftNews'), m = $('ftMail'), msg = $('ftMsg');
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m.value.trim())) {
          msg.textContent = 'Enter a valid email address.'; m.focus(); return;
        }
        msg.textContent = 'Thanks, you are subscribed.'; m.value = '';
      });
    })();
  }

  /* ================= Header & Side Drawer Navigation ================= */
  if ($('hdr') && $('burger') && $('drawer') && $('scrim') && $('close')) {
    (function () {
      var html = document.documentElement, hdr = $('hdr'), burger = $('burger'), drawer = $('drawer'), scrim = $('scrim'), closeB = $('close');
      var isOpen = false, lastFocus = null;
      function open() {
        if (isOpen) return; isOpen = true; lastFocus = document.activeElement;
        drawer.removeAttribute('inert'); drawer.setAttribute('aria-hidden', 'false');
        burger.setAttribute('aria-expanded', 'true'); html.classList.add('nav-open');
        setTimeout(function () { closeB.focus({ preventScroll: true }); }, 60);
      }
      function close(refocus) {
        if (!isOpen) return; isOpen = false;
        html.classList.remove('nav-open'); burger.setAttribute('aria-expanded', 'false');
        drawer.setAttribute('aria-hidden', 'true'); drawer.setAttribute('inert', '');
        if (refocus !== false && lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
      }
      burger.addEventListener('click', open);
      closeB.addEventListener('click', function () { close(); });
      scrim.addEventListener('click', function () { close(); });
      drawer.addEventListener('click', function (e) {
        var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (a) close(false);
      });
      document.addEventListener('keydown', function (e) {
        if (!isOpen) return;
        if (e.key === 'Escape') { close(); return; }
        if (e.key === 'Tab') {
          var f = drawer.querySelectorAll('a[href],button:not([disabled])');
          if (!f.length) return;
          var a = f[0], z = f[f.length - 1];
          if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
          else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
        }
      });
      function upd() {
        var vh = window.innerHeight, wrap = $('fly'), stage = $('stage');
        var dark = false;
        if (wrap && stage && stage.offsetParent !== null) {
          var E = wrap.offsetHeight - stage.offsetHeight, top = wrap.getBoundingClientRect().top + scrollY;
          dark = E > 0 ? scrollY > top + E * 0.74 : scrollY > vh * 0.7;
        } else if (document.querySelector('.ab-banner')) {
          dark = scrollY > 200;
        } else {
          dark = true;
        }
        hdr.classList.toggle('dark', dark);
      }
      addEventListener('scroll', upd, { passive: true });
      addEventListener('resize', upd);
      addEventListener('load', upd);
      upd();
    })();
  }
})();
