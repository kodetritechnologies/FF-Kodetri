/* ==========================================================================
   3D PILLOW BAG GEOMETRY, 3D CHIPS, 3D INGREDIENTS & RING BACKDROP SHADER
   ========================================================================== */
window.Bag3D = (function () {
  function buildPillowSideGeometry(isBack) {
    const width = 1.94;
    const height = 2.86;
    const segX = 36;
    const segY = 54;
    const geo = new THREE.PlaneGeometry(width, height, segX, segY);
    const pos = geo.attributes.position;

    const halfW = width * 0.5;
    const halfH = height * 0.5;

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      const u = x / halfW; // -1..1
      const v = y / halfH; // -1..1
      const absV = Math.abs(v);
      const absU = Math.abs(u);

      // Slight waist hourglass curve in the middle of the bag
      const waist = 1 - 0.045 * Math.pow(Math.max(0, 1 - absV * absV), 1.4);
      x *= waist;

      // Pillow puff profile (positive Z; back geometry is rotated PI around Y afterwards)
      let z = 0;
      const sealEdge = 0.875;

      if (absV >= sealEdge) {
        const crimp = Math.sin(u * 78) * 0.008;
        z = 0.012 + crimp;
      } else {
        const nv = v / sealEdge;
        const vProfile = Math.pow(Math.max(0, Math.cos(nv * Math.PI * 0.5)), 0.72);
        const uProfile = Math.pow(Math.max(0, Math.cos(u * Math.PI * 0.5)), 0.52);

        const shoulderFold = Math.sin(absV * 24 + absU * 5) * 0.012 * Math.pow(absV, 2);
        const microWrinkle = Math.sin(u * 14 + v * 10) * 0.007 * (1 - absU * 0.4);
        z = 0.43 * vProfile * uProfile + 0.012 + shoulderFold + microWrinkle;
      }

      pos.setXYZ(i, x, y, z);
    }

    if (isBack) {
      geo.rotateY(Math.PI);
    }

    geo.computeVertexNormals();
    return geo;
  }

  let sharedFrontGeo = null;
  let sharedBackGeo = null;
  let sharedShadowTex = null;

  function getShadowTexture() {
    if (sharedShadowTex) return sharedShadowTex;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 64, 8, 128, 64, 118);
    g.addColorStop(0, 'rgba(0,0,0,0.52)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
    sharedShadowTex = new THREE.CanvasTexture(c);
    return sharedShadowTex;
  }

  function createBagGroup(flavor, includeShadow) {
    if (!sharedFrontGeo) sharedFrontGeo = buildPillowSideGeometry(false);
    if (!sharedBackGeo) sharedBackGeo = buildPillowSideGeometry(true);

    const group = new THREE.Group();

    const frontTex = window.PackTextures.createFrontTexture(flavor);
    const backTex = window.PackTextures.createBackTexture(flavor);

    const frontMat = new THREE.MeshLambertMaterial({
      map: frontTex
    });

    const backMat = new THREE.MeshLambertMaterial({
      map: backTex
    });

    const frontMesh = new THREE.Mesh(sharedFrontGeo, frontMat);
    const backMesh = new THREE.Mesh(sharedBackGeo, backMat);

    group.add(frontMesh);
    group.add(backMesh);

    if (includeShadow) {
      const shadowGeo = new THREE.PlaneGeometry(2.15, 0.72);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: getShadowTexture(),
        transparent: true,
        opacity: 0.75,
        depthWrite: false
      });
      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.rotation.x = -Math.PI * 0.44;
      shadowMesh.position.set(0, -1.78, -0.05);
      shadowMesh.name = 'bagShadow';
      group.add(shadowMesh);
    }

    return group;
  }

  // Hyperbolic-paraboloid 3D potato chip geometry
  let sharedChipGeo = null;
  function getChipGeometry() {
    if (sharedChipGeo) return sharedChipGeo;
    const plane = new THREE.PlaneGeometry(0.46, 0.38, 18, 16);
    const pos = plane.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      const nx = x / 0.23;
      const ny = y / 0.19;
      const r = Math.sqrt(nx * nx + ny * ny);
      if (r > 1) {
        x /= r;
        y /= r;
      }
      // Natural saddle curl
      const z = 0.08 * (nx * nx - ny * ny) + 0.014 * Math.sin(nx * 6) * Math.cos(ny * 5);
      pos.setXYZ(i, x, y, z);
    }
    plane.computeVertexNormals();
    sharedChipGeo = plane;
    return sharedChipGeo;
  }

  function createChipMesh(hexColor) {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hexColor || '#f2c14e'),
      roughness: 0.56,
      metalness: 0.04,
      side: THREE.DoubleSide
    });
    return new THREE.Mesh(getChipGeometry(), mat);
  }

  function createIngredientMesh(type) {
    const group = new THREE.Group();
    if (type === 'chili') {
      const bodyGeo = new THREE.ConeGeometry(0.085, 0.42, 16);
      const pos = bodyGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const bend = Math.pow((0.21 - y) * 1.4, 2) * 0.12;
        pos.setX(i, pos.getX(i) + bend);
      }
      bodyGeo.computeVertexNormals();
      const body = new THREE.Mesh(
        bodyGeo,
        new THREE.MeshStandardMaterial({ color: '#d81622', roughness: 0.28, metalness: 0.1 })
      );
      body.rotation.z = Math.PI;
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.02, 0.12, 8),
        new THREE.MeshStandardMaterial({ color: '#2b7a2c', roughness: 0.6 })
      );
      stem.position.set(0.01, 0.24, 0);
      group.add(body, stem);
    } else if (type === 'onion') {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 18, 16),
        new THREE.MeshStandardMaterial({ color: '#a82952', roughness: 0.35 })
      );
      bulb.scale.set(1, 1.18, 1);
      const stalk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.032, 0.34, 10),
        new THREE.MeshStandardMaterial({ color: '#38b549', roughness: 0.45 })
      );
      stalk.position.y = 0.2;
      group.add(bulb, stalk);
    } else if (type === 'cheddar' || type === 'cheese-toast') {
      const shape = new THREE.Shape();
      shape.moveTo(-0.15, -0.1);
      shape.lineTo(0.16, -0.05);
      shape.lineTo(0.0, 0.14);
      shape.closePath();
      const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02 });
      extrudeGeo.center();
      const wedge = new THREE.Mesh(
        extrudeGeo,
        new THREE.MeshStandardMaterial({ color: '#ffb519', roughness: 0.42 })
      );
      group.add(wedge);
    } else if (type === 'vinegar') {
      const crystal = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.18, 0.18),
        new THREE.MeshStandardMaterial({ color: '#eaf6ff', roughness: 0.18, metalness: 0.1 })
      );
      crystal.rotation.set(0.5, 0.7, 0.2);
      group.add(crystal);
    } else {
      // Whole golden potato / chip fallback
      const potato = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 18, 16),
        new THREE.MeshStandardMaterial({ color: '#c8924d', roughness: 0.75 })
      );
      potato.scale.set(1.3, 0.92, 0.88);
      group.add(potato);
    }
    return group;
  }

  // Concentric Rings Shader Plane with outward feathered transition ripple
  function createRingsBackdrop(initialFlavor) {
    const uniforms = {
      uProgress: { value: 1.0 },
      uStoryMix: { value: 0.0 },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      uPrevColor: { value: new THREE.Color(initialFlavor.color) },
      uPrevDeep: { value: new THREE.Color(initialFlavor.deep) },
      uNextColor: { value: new THREE.Color(initialFlavor.color) },
      uNextDeep: { value: new THREE.Color(initialFlavor.deep) },
      uStoryGlow: { value: new THREE.Color('#9e2929') },
      uStoryDeep: { value: new THREE.Color('#3b0c10') }
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uProgress;
        uniform float uStoryMix;
        uniform vec2 uResolution;
        uniform vec3 uPrevColor;
        uniform vec3 uPrevDeep;
        uniform vec3 uNextColor;
        uniform vec3 uNextDeep;
        uniform vec3 uStoryGlow;
        uniform vec3 uStoryDeep;

        vec3 ringSample(float dist, vec3 colMain, vec3 colDeep) {
          float bands = floor(dist * 7.8);
          float parity = mod(bands, 2.0);
          float edgeGlow = smoothstep(0.0, 0.14, fract(dist * 7.8)) * 0.04;
          vec3 bandCol = mix(colDeep, colMain, parity * 0.85 + 0.15);
          float vig = smoothstep(0.15, 1.35, dist);
          return mix(bandCol + edgeGlow, colDeep * 0.62, vig * 0.65);
        }

        void main() {
          vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
          vec2 p = (vUv - vec2(0.5, 0.52)) * aspect;
          float dist = length(p) * 1.15;

          vec3 prevCol = ringSample(dist, uPrevColor, uPrevDeep);
          vec3 nextCol = ringSample(dist, uNextColor, uNextDeep);

          float front = uProgress * 1.85;
          float mask = 1.0 - smoothstep(front - 0.24, front + 0.04, dist);
          vec3 heroCol = mix(prevCol, nextCol, mask);

          vec2 storyCenter = (vUv - vec2(0.64, 0.5)) * aspect;
          float storyDist = length(storyCenter);
          vec3 storyCol = mix(uStoryGlow, uStoryDeep, smoothstep(0.08, 0.95, storyDist));

          gl_FragColor = vec4(mix(heroCol, storyCol, uStoryMix), 1.0);
        }
      `
    });

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    return { mesh, uniforms };
  }

  return {
    createBagGroup,
    createChipMesh,
    createIngredientMesh,
    createRingsBackdrop
  };
})();
