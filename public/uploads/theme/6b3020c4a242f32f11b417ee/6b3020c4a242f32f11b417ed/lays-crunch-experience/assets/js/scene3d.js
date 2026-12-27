/* ==========================================================================
   UNIFIED WEBGL EXPERIENCE SCENE (One Canvas, Many Sections)
   Manages Hero Arc Carousel, Story Scroll Choreography, Chip Storm,
   3D Ingredient Parallax, Hotspot Projection, & Bag Cut-Out Snapshots.
   ========================================================================== */
window.CrunchScene = (function () {
  let renderer, scene, camera;
  let backdrop = null;
  let heroGroup, storyGroup, stormGroup, ingredientsGroup;
  let heroBags = [];
  let storyBag = null;
  let storyChips = [];
  let stormChips = [];
  let floatingIngredients = [];

  const FLAVORS = window.LAYS_FLAVORS;
  const N = FLAVORS.length;

  let activeIndex = window.DEFAULT_FLAVOR_INDEX;
  let storyFlavorIndex = window.STORY_FLAVOR_INDEX;
  let isZoomed = false;
  let zoomRotX = 0;
  let zoomRotY = 0;

  let storyProgress = 0;
  let modeWeightStory = 0; // 0 = Hero, 1 = Story
  let stormProgress = 0;
  let canvasVisibility = 1;

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let clock = null;
  let lastViewportW = window.innerWidth;
  let lastViewportH = window.innerHeight;

  function updateCameraForViewport(w, h) {
    if (!camera) return;
    const aspect = w / Math.max(1, h);
    camera.aspect = aspect;
    // Pull camera gracefully back on portrait mobile so center bag & arc never clip horizontally
    camera.position.z = aspect < 1 ? 9.2 + Math.min(4.8, (1 - aspect) * 6.8) : 9.2;
    camera.updateProjectionMatrix();
    if (backdrop) {
      backdrop.uniforms.uResolution.value.set(w, h);
    }
  }

  function wrapDelta(i, active, len) {
    let d = ((i - active) % len + len) % len;
    if (d > len / 2) d -= len;
    return d;
  }

  function rebuildIngredientsForFlavor(flavor) {
    while (ingredientsGroup.children.length > 0) {
      ingredientsGroup.remove(ingredientsGroup.children[0]);
    }
    floatingIngredients = [];

    const anchors = [
      { pos: [-2.35, 1.35, 0.45], scale: 0.78, speed: 1.1 },
      { pos: [2.25, 1.48, 0.2], scale: 0.72, speed: 0.9 },
      { pos: [-2.55, -1.25, 0.65], scale: 0.68, speed: 1.3 }
    ];

    anchors.forEach((a, idx) => {
      const mesh = idx === 1 ? window.Bag3D.createChipMesh(flavor.chipTint) : window.Bag3D.createIngredientMesh(flavor.ingredientType);
      mesh.position.set(a.pos[0], a.pos[1], a.pos[2]);
      mesh.scale.setScalar(a.scale);
      mesh.userData = { base: new THREE.Vector3(...a.pos), phase: idx * 2.1, speed: a.speed };
      ingredientsGroup.add(mesh);
      floatingIngredients.push(mesh);
    });
  }

  function init(canvasEl, onReadyProgress) {
    if (!window.THREE || !canvasEl) {
      if (onReadyProgress) onReadyProgress(100);
      return Promise.resolve();
    }
    try {
      clock = new THREE.Clock();
      renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, alpha: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.NoToneMapping;
    } catch (_) {
      renderer = null;
      if (onReadyProgress) onReadyProgress(100);
      return Promise.resolve();
    }

    scene = new THREE.Scene();

    camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 100);
    updateCameraForViewport(window.innerWidth, window.innerHeight);

    // Pure balanced lighting without white specular glare or envMap washout
    const keyLight = new THREE.DirectionalLight('#ffffff', 0.16);
    keyLight.position.set(2, 3, 5);
    const ambient = new THREE.AmbientLight('#ffffff', 0.88);
    scene.add(keyLight, ambient);

    // Concentric Ring Backdrop
    backdrop = window.Bag3D.createRingsBackdrop(FLAVORS[activeIndex]);
    scene.add(backdrop.mesh);

    // Hero Arc Bags
    heroGroup = new THREE.Group();
    scene.add(heroGroup);
    FLAVORS.forEach((fl, i) => {
      const bag = window.Bag3D.createBagGroup(fl, true);
      bag.userData = { index: i };
      heroGroup.add(bag);
      heroBags.push(bag);
    });

    // Floating 3D Ingredients around Center Hero Bag
    ingredientsGroup = new THREE.Group();
    scene.add(ingredientsGroup);
    rebuildIngredientsForFlavor(FLAVORS[activeIndex]);

    // Story Mode Bag & Drifting Chipfield
    storyGroup = new THREE.Group();
    storyGroup.visible = false;
    scene.add(storyGroup);

    storyBag = window.Bag3D.createBagGroup(FLAVORS[storyFlavorIndex], false);
    storyGroup.add(storyBag);

    for (let i = 0; i < 16; i++) {
      const chip = window.Bag3D.createChipMesh('#f1c24c');
      const px = (Math.random() - 0.5) * 10.5;
      const py = (Math.random() - 0.5) * 6.2;
      const pz = -1.5 + Math.random() * 2.8;
      chip.position.set(px, py, pz);
      chip.scale.setScalar(0.55 + Math.random() * 0.55);
      chip.userData = {
        baseX: px,
        baseY: py,
        baseZ: pz,
        rx: Math.random() * 0.8 + 0.3,
        ry: Math.random() * 0.9 + 0.4,
        phase: Math.random() * Math.PI * 2
      };
      storyGroup.add(chip);
      storyChips.push(chip);
    }

    // Post-Story Chip Storm
    stormGroup = new THREE.Group();
    stormGroup.visible = false;
    scene.add(stormGroup);
    for (let i = 0; i < 30; i++) {
      const chip = window.Bag3D.createChipMesh('#f3c146');
      chip.scale.setScalar(0.65 + Math.random() * 0.7);
      chip.userData = {
        laneY: (Math.random() - 0.5) * 5.2,
        z: -0.5 + Math.random() * 2.8,
        delay: (i / 30) * 0.65,
        spin: 1.5 + Math.random() * 2.5
      };
      stormGroup.add(chip);
      stormChips.push(chip);
    }

    window.addEventListener('resize', handleResize);
    window.addEventListener('pointermove', (e) => {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = -(e.clientY / window.innerHeight) * 2 + 1;
    }, { passive: true });

    requestAnimationFrame(animate);

    return window.PackTextures.preloadAll(FLAVORS, (pct) => {
      if (onReadyProgress) onReadyProgress(pct);
    }).then(() => {
      heroBags.forEach((bag) => {
        if (bag.children[0] && bag.children[0].material && bag.children[0].material.map) {
          bag.children[0].material.map.needsUpdate = true;
        }
      });
      if (storyBag && storyBag.children[0] && storyBag.children[0].material && storyBag.children[0].material.map) {
        storyBag.children[0].material.map.needsUpdate = true;
      }
      if (onReadyProgress) onReadyProgress(100);
    });
  }

  function handleResize() {
    if (!renderer || !camera) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Ignore tiny mobile URL bar height-only resize jitters
    if (w === lastViewportW && Math.abs(h - lastViewportH) < 120) return;
    lastViewportW = w;
    lastViewportH = h;
    renderer.setSize(w, h);
    updateCameraForViewport(w, h);
  }

  function setFlavor(idx, immediate) {
    const prev = FLAVORS[activeIndex];
    activeIndex = ((idx % N) + N) % N;
    const next = FLAVORS[activeIndex];

    if (backdrop) {
      backdrop.uniforms.uPrevColor.value.set(prev.color);
      backdrop.uniforms.uPrevDeep.value.set(prev.deep);
      backdrop.uniforms.uNextColor.value.set(next.color);
      backdrop.uniforms.uNextDeep.value.set(next.deep);
      backdrop.uniforms.uProgress.value = immediate ? 1.0 : 0.0;
    }

    rebuildIngredientsForFlavor(next);
  }

  function setZoomMode(zoomState) {
    isZoomed = zoomState;
    if (!isZoomed) {
      zoomRotX = 0;
      zoomRotY = 0;
    }
  }

  function addZoomRotation(dx, dy) {
    if (!isZoomed) return;
    zoomRotY += dx * 0.01;
    zoomRotX = Math.max(-0.55, Math.min(0.55, zoomRotX + dy * 0.008));
  }

  function pickBagAtScreenPoint(clientX, clientY) {
    if (!camera || modeWeightStory > 0.35) return null;
    const ndc = new THREE.Vector2(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(heroBags, true);
    if (hits.length > 0) {
      let obj = hits[0].object;
      while (obj && obj.userData.index === undefined && obj.parent) {
        obj = obj.parent;
      }
      if (obj && obj.userData.index !== undefined) {
        return obj.userData.index;
      }
    }
    return null;
  }

  function updateScrollState({ storyProg, storyBlend, stormProg, visibleWeight }) {
    storyProgress = storyProg;
    modeWeightStory = storyBlend;
    stormProgress = stormProg;
    canvasVisibility = visibleWeight;
    if (backdrop) {
      backdrop.uniforms.uStoryMix.value = storyBlend;
    }
    if (renderer && renderer.domElement) {
      renderer.domElement.style.opacity = String(visibleWeight);
    }
  }

  // Project story 3D hotspot anchors into 2D screen space
  let hotspotCallback = null;
  function onHotspotsUpdate(fn) {
    hotspotCallback = fn;
  }

  function animate() {
    requestAnimationFrame(animate);
    if (!renderer || canvasVisibility <= 0.02) return;

    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;

    // Smooth pointer parallax
    pointer.x += (pointer.tx - pointer.x) * 0.08;
    pointer.y += (pointer.ty - pointer.y) * 0.08;

    // Advance ring radial wipe transition
    if (backdrop && backdrop.uniforms.uProgress.value < 1.0) {
      backdrop.uniforms.uProgress.value = Math.min(1.0, backdrop.uniforms.uProgress.value + dt * 1.9);
    }

    // ------------------------------------------------------------------
    // 1. HERO CAROUSEL ARC
    // ------------------------------------------------------------------
    const showHero = modeWeightStory < 0.98;
    heroGroup.visible = showHero;
    ingredientsGroup.visible = showHero && !isZoomed;

    if (showHero) {
      const isNarrow = window.innerWidth <= 860;
      const baseHeroY = isNarrow ? 0.52 : 0.24;
      const heroYOffset = baseHeroY + modeWeightStory * 5.2;
      heroGroup.position.y = heroYOffset;

      const arcStepX = isNarrow ? 2.05 : 2.28;

      heroBags.forEach((bag, i) => {
        const offset = wrapDelta(i, activeIndex, N);
        const absOff = Math.abs(offset);

        let tx = offset * arcStepX;
        let ty = -Math.pow(absOff, 1.35) * 0.08 + Math.sin(t * 1.4 + i) * 0.03;
        let tz = -absOff * 1.05;
        let tScale = Math.max(0.54, (isNarrow ? 0.94 : 1.04) - absOff * 0.14);
        let ry = -offset * 0.22 + pointer.x * 0.08;
        let rx = pointer.y * 0.05;
        let rz = -offset * 0.055;

        if (isZoomed) {
          if (offset === 0) {
            tx = 0;
            ty = isNarrow ? -0.35 : -0.15;
            tz = isNarrow ? 2.2 : 2.6;
            tScale = isNarrow ? 1.04 : 1.24;
            rx = zoomRotX;
            ry = zoomRotY;
            rz = 0;
          } else {
            tx = offset * 4.2;
            tz = -5.5;
            tScale = 0.45;
          }
        } else if (offset === 0) {
          ty += 0.1;
          tz = 0.55;
        }

        // Snap cleanly across far offscreen circular wrap boundary so bags never fly across center
        if (Math.abs(tx - bag.position.x) > arcStepX * (N - 2.5)) {
          bag.position.set(tx, ty, tz);
          bag.rotation.set(rx, ry, rz);
          bag.scale.setScalar(tScale);
        } else {
          const damp = 1 - Math.exp(-8.5 * dt);
          bag.position.x += (tx - bag.position.x) * damp;
          bag.position.y += (ty - bag.position.y) * damp;
          bag.position.z += (tz - bag.position.z) * damp;
          bag.rotation.x += (rx - bag.rotation.x) * damp;
          bag.rotation.y += (ry - bag.rotation.y) * damp;
          bag.rotation.z += (rz - bag.rotation.z) * damp;
          const sc = bag.scale.x + (tScale - bag.scale.x) * damp;
          bag.scale.setScalar(sc);
        }

        const shadow = bag.getObjectByName('bagShadow');
        if (shadow) {
          shadow.material.opacity = isZoomed ? 0 : Math.max(0.15, 0.72 - absOff * 0.15);
        }
      });

      // Float 3D ingredients gently around center bag (clamped horizontally on portrait mobile)
      const ingSpreadX = Math.min(1, camera.aspect * 0.72);
      floatingIngredients.forEach((mesh) => {
        const { base, phase, speed } = mesh.userData;
        mesh.position.x = base.x * ingSpreadX + pointer.x * 0.22 + Math.sin(t * speed + phase) * 0.08;
        mesh.position.y = base.y + pointer.y * 0.18 + Math.cos(t * speed * 1.1 + phase) * 0.12 + heroYOffset;
        mesh.rotation.x = t * 0.45 + phase;
        mesh.rotation.y = t * 0.6 + phase;
      });
    }

    // ------------------------------------------------------------------
    // 2. STORY SECTION BAG + HOTSPOTS + CHIPFIELD
    // ------------------------------------------------------------------
    const showStory = modeWeightStory > 0.02;
    storyGroup.visible = showStory;

    if (showStory && storyBag) {
      const isNarrow = window.innerWidth <= 860;
      const targetX = isNarrow ? 0.0 : 1.55;
      const targetY = isNarrow ? -1.48 : 0.05;
      const dollyZ = isNarrow ? 0.2 : 0.75 + Math.sin(storyProgress * Math.PI) * 0.65;

      storyBag.position.set(
        targetX + pointer.x * 0.12,
        targetY + Math.sin(t * 1.4) * 0.05 + (1 - modeWeightStory) * -2.2,
        dollyZ
      );
      storyBag.scale.setScalar(isNarrow ? 0.84 : 1.12);

      // Scrub rotation subtly across 4 chapters
      const chapterSpin = storyProgress * Math.PI * 0.65;
      storyBag.rotation.set(
        0.08 + pointer.y * 0.08,
        -0.28 + Math.sin(chapterSpin) * 0.36 + pointer.x * 0.1,
        -0.16 + Math.cos(storyProgress * Math.PI) * 0.06
      );

      // Animate floating chips in depth
      storyChips.forEach((chip) => {
        const d = chip.userData;
        chip.position.x = d.baseX + Math.sin(t * 0.45 + d.phase) * 0.25 + pointer.x * 0.18;
        chip.position.y = d.baseY + Math.cos(t * 0.55 + d.phase) * 0.22 - storyProgress * 0.8;
        chip.rotation.x = t * d.rx + d.phase;
        chip.rotation.y = t * d.ry;
      });

      // Project chapter hotspots onto screen coordinates
      if (hotspotCallback) {
        const chIdx = Math.min(3, Math.floor(storyProgress * 3.999));
        const chapter = window.STORY_CHAPTERS[chIdx];
        storyBag.updateMatrixWorld(true);

        const projected = chapter.hotspots.map((hs) => {
          const v = new THREE.Vector3(hs.local[0], hs.local[1], hs.local[2]);
          v.applyMatrix4(storyBag.matrixWorld);
          v.project(camera);
          return {
            x: (v.x * 0.5 + 0.5) * window.innerWidth,
            y: (-v.y * 0.5 + 0.5) * window.innerHeight,
            title: hs.title,
            desc: hs.desc
          };
        });
        hotspotCallback(chIdx, projected);
      }
    }

    // ------------------------------------------------------------------
    // 3. POST-STORY CHIP STORM TRANSITION
    // ------------------------------------------------------------------
    const showStorm = stormProgress > 0.01 && stormProgress < 0.99;
    stormGroup.visible = showStorm;
    if (showStorm) {
      stormChips.forEach((chip) => {
        const d = chip.userData;
        const p = Math.max(0, Math.min(1, (stormProgress - d.delay) * 2.2));
        chip.visible = p > 0 && p < 1;
        chip.position.x = -7.5 + p * 15.0;
        chip.position.y = d.laneY + Math.sin(p * 6 + d.delay * 10) * 0.35;
        chip.position.z = d.z;
        chip.rotation.set(p * d.spin * 4, p * d.spin * 5, p * 3);
      });
    }

    renderer.render(scene, camera);
  }

  return {
    init,
    setFlavor,
    setZoomMode,
    addZoomRotation,
    pickBagAtScreenPoint,
    updateScrollState,
    onHotspotsUpdate,
    getSnapshot(index) {
      const fl = FLAVORS[index];
      if (!fl) return '';
      return fl.cutoutImage
        || fl.packImage
        || (window.REAL_BAG_CUTOUTS && window.REAL_BAG_CUTOUTS[fl.slug])
        || (window.REAL_PACK_ASSETS && window.REAL_PACK_ASSETS[fl.slug])
        || '';
    }
  };
})();
