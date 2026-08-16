/* =========================================================================================
 * HAMPI — THE STONE CHARIOT HERO
 * A procedural Three.js construction sequence: the Vittala Temple stone chariot rebuilds
 * itself from dust and darkness. No image tiles, no 2D reveal — every component below is
 * real 3D geometry, grouped the way the actual monument is built (foundation, wheels,
 * animal sculptures, pillars, tiered roof, finial), animated with GSAP.
 *
 * Three.js is loaded via dynamic import so a blocked/slow network, missing WebGL, or
 * prefers-reduced-motion all fall back to a static image WITHOUT ever executing 3D code.
 * ========================================================================================= */

const wrap = document.getElementById('hero-canvas-wrap');
const fallback = document.getElementById('hero-fallback');
const loader = document.getElementById('hero-loader');
const heroContent = document.getElementById('hero-content');
const siteNav = document.getElementById('site-nav');
const skipBtn = document.getElementById('hero-skip');
const soundBtn = document.getElementById('hero-sound');
const soundIconOff = document.getElementById('hero-sound-icon-off');
const soundIconOn = document.getElementById('hero-sound-icon-on');

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
const isSmallViewport = window.innerWidth < 820;
// Perf tier — fewer particles, no bloom, lower pixel ratio on mobile / low-core devices.
const lowPower = isCoarsePointer || isSmallViewport || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) {
    return false;
  }
}

/* -----------------------------------------------------------------------------------------
 * FALLBACK PATH — static photo hero. Used for: no WebGL, reduced-motion, or a failed/slow
 * Three.js load. No 3D code ever runs down this path.
 * ---------------------------------------------------------------------------------------- */
function activateFallback() {
  fallback.classList.add('is-active');
  loader.style.opacity = '0';
  window.setTimeout(() => { loader.style.display = 'none'; }, 650);
  if (window.gsap) {
    gsap.set(heroContent, { opacity: 1 });
    gsap.set(siteNav, { opacity: 1 });
  } else {
    heroContent.style.opacity = '1';
    siteNav.style.opacity = '1';
  }
  skipBtn.style.display = 'none';
  soundBtn.style.display = 'none';
}

if (prefersReducedMotion || !hasWebGL()) {
  activateFallback();
} else {
  // Dynamic import: Three.js is only fetched when we actually intend to use it, and any
  // network/module failure is caught and degrades to the same static fallback.
  Promise.all([
    import('three'),
    import('three/addons/postprocessing/EffectComposer.js'),
    import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'),
  ])
    .then(([THREE, { EffectComposer }, { RenderPass }, { UnrealBloomPass }]) => {
      try {
        initHeroScene(THREE, EffectComposer, RenderPass, UnrealBloomPass);
      } catch (err) {
        console.error('[hero-scene] failed to initialise, falling back to static hero:', err);
        activateFallback();
      }
    })
    .catch((err) => {
      console.error('[hero-scene] Three.js failed to load, falling back to static hero:', err);
      activateFallback();
    });
}

/* -----------------------------------------------------------------------------------------
 * MAIN 3D EXPERIENCE
 * ---------------------------------------------------------------------------------------- */
function initHeroScene(THREE, EffectComposer, RenderPass, UnrealBloomPass) {
  let skipped = false;

  /* ---------- renderer / scene / camera ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2));
  renderer.setSize(wrap.clientWidth, wrap.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !lowPower;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  wrap.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x1a130d, 0.05);

  const camera = new THREE.PerspectiveCamera(38, wrap.clientWidth / wrap.clientHeight, 0.1, 200);
  const lookTarget = new THREE.Vector3(0, 1.6, 0.2);

  /* ---------- lighting: dawn over Hampi ---------- */
  const hemi = new THREE.HemisphereLight(0x8a93a8, 0x241a0f, 0.7);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffd9a8, 0.35); // starts dim, warms up through the sequence
  sun.position.set(-7, 9, 6);
  sun.castShadow = !lowPower;
  if (sun.castShadow) {
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 34;
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    sun.shadow.bias = -0.0025;
  }
  scene.add(sun);

  const duskRim = new THREE.DirectionalLight(0x6f5a8a, 0.3); // cool counter-light, dawn haze
  duskRim.position.set(6, 3.5, -7);
  scene.add(duskRim);

  const warmFill = new THREE.PointLight(0xf2c879, 0.5, 18, 2);
  warmFill.position.set(0.5, 2.6, 3.5);
  scene.add(warmFill);

  /* ---------- procedural stone texture (single canvas, reused everywhere) ---------- */
  function makeStoneTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#c7a877';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = Math.random() * 1.6;
      const shade = Math.random() * 46 - 23;
      ctx.fillStyle = `rgba(${120 + shade},${101 + shade},${72 + shade},${Math.random() * 0.35})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 34; i++) {
      ctx.strokeStyle = `rgba(58,44,28,${Math.random() * 0.16})`;
      ctx.lineWidth = 1 + Math.random() * 2;
      const x = Math.random() * size;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (Math.random() * 30 - 15), size);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const stoneBaseTex = makeStoneTexture();

  // A small reused palette of stone materials (perf: don't create one material per mesh).
  const stoneMats = {
    warm: new THREE.MeshStandardMaterial({ map: stoneBaseTex, color: 0xd9be93, roughness: 0.92, metalness: 0.02 }),
    mid: new THREE.MeshStandardMaterial({ map: stoneBaseTex, color: 0xc2a87a, roughness: 0.94, metalness: 0.02 }),
    deep: new THREE.MeshStandardMaterial({ map: stoneBaseTex, color: 0x9c8362, roughness: 0.95, metalness: 0.02 }),
    ground: new THREE.MeshStandardMaterial({ map: stoneBaseTex, color: 0x6f5a3f, roughness: 1 }),
    boulder: new THREE.MeshStandardMaterial({ map: stoneBaseTex, color: 0x5c4a35, roughness: 1 }),
  };

  /* ---------- ground + Hampi boulder field (cheap atmosphere) ---------- */
  const ground = new THREE.Mesh(new THREE.CircleGeometry(34, 40), stoneMats.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = !lowPower;
  scene.add(ground);

  // Boulders are kept OUT of the camera-to-chariot corridor (positive Z, |x|<7) — the camera
  // travels through that whole space during the sequence, and a boulder placed by radius alone
  // can end up between camera and monument, looming in the foreground. Instead they're placed
  // either well behind the chariot or far out to the sides, beyond the framed shot.
  const boulderGeo = new THREE.IcosahedronGeometry(1, 1);
  const boulderCount = lowPower ? 9 : 16;
  for (let i = 0; i < boulderCount; i++) {
    const m = new THREE.Mesh(boulderGeo, stoneMats.boulder);
    let x, z;
    if (Math.random() < 0.4) {
      x = (Math.random() - 0.5) * 24;
      z = -9 - Math.random() * 9;
    } else {
      const sign = Math.random() < 0.5 ? -1 : 1;
      x = sign * (9 + Math.random() * 10);
      z = (Math.random() - 0.5) * 16 - 2;
    }
    m.position.set(x, 0, z);
    const s = 0.7 + Math.random() * 1.7;
    m.scale.set(s, s * (0.55 + Math.random() * 0.5), s);
    m.position.y = m.scale.y * 0.3;
    m.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    m.receiveShadow = m.castShadow = !lowPower;
    scene.add(m);
  }

  /* ---------- dust: soft radial sprite texture, reused for ambient field + impact bursts ---------- */
  function makeDustTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,235,200,0.95)');
    grad.addColorStop(1, 'rgba(255,235,200,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(canvas);
  }
  const dustTex = makeDustTexture();

  // Ambient drifting dust — present from the very first frame, continues forever (subtle).
  const AMBIENT_DUST_COUNT = lowPower ? 60 : 140;
  const ambientGeo = new THREE.BufferGeometry();
  const ambientPos = new Float32Array(AMBIENT_DUST_COUNT * 3);
  const ambientSpeed = new Float32Array(AMBIENT_DUST_COUNT);
  for (let i = 0; i < AMBIENT_DUST_COUNT; i++) {
    ambientPos[i * 3] = (Math.random() - 0.5) * 16;
    ambientPos[i * 3 + 1] = Math.random() * 5;
    ambientPos[i * 3 + 2] = (Math.random() - 0.5) * 12 - 1;
    ambientSpeed[i] = 0.04 + Math.random() * 0.07;
  }
  ambientGeo.setAttribute('position', new THREE.BufferAttribute(ambientPos, 3));
  const ambientMat = new THREE.PointsMaterial({
    size: 0.05, map: dustTex, transparent: true, opacity: 0.28,
    depthWrite: false, color: 0xe0c79a, blending: THREE.AdditiveBlending,
  });
  const ambientDust = new THREE.Points(ambientGeo, ambientMat);
  scene.add(ambientDust);

  // Impact dust burst: short-lived particle puff spawned when a component settles into place.
  function dustBurst(position, count) {
    if (skipped) return;
    const n = lowPower ? Math.round(count * 0.55) : count;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(n * 3);
    const velocities = [];
    for (let i = 0; i < n; i++) {
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;
      velocities.push({
        x: (Math.random() - 0.5) * 1.6,
        y: Math.random() * 1.3 + 0.5,
        z: (Math.random() - 0.5) * 1.6,
      });
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.09, map: dustTex, transparent: true, opacity: 0.85,
      depthWrite: false, color: 0xd9be93,
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    const posAttr = geo.attributes.position;
    const start = performance.now();
    const DURATION = 1.3;
    (function tick() {
      const t = (performance.now() - start) / 1000;
      if (t > DURATION) {
        scene.remove(points);
        geo.dispose();
        mat.dispose();
        return;
      }
      for (let i = 0; i < n; i++) {
        posAttr.array[i * 3] += velocities[i].x * 0.016;
        posAttr.array[i * 3 + 1] += (velocities[i].y - t * 2.4) * 0.016;
        posAttr.array[i * 3 + 2] += velocities[i].z * 0.016;
      }
      posAttr.needsUpdate = true;
      mat.opacity = Math.max(0, 0.85 * (1 - t / DURATION));
      requestAnimationFrame(tick);
    })();
  }

  /* ---------- the chariot: real architectural groups, each animated independently ----------
   * Coordinate system: chariot faces +Z (the animal sculptures / entrance face forward),
   * wheels sit left/right of centre, roof stacks upward from the base.
   */
  const chariotRoot = new THREE.Group();
  scene.add(chariotRoot);

  // 1. Foundation & stepped platform
  const foundationGroup = new THREE.Group();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.28, 3.7), stoneMats.deep);
  slab.position.y = 0.14;
  const step = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.26, 3.15), stoneMats.mid);
  step.position.y = 0.41;
  foundationGroup.add(slab, step);
  foundationGroup.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = !lowPower; } });
  chariotRoot.add(foundationGroup);

  // 2. Axle housing + the two great carved wheels
  function buildWheel() {
    const g = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.09, 8, 22), stoneMats.warm);
    rim.rotation.y = Math.PI / 2;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.09, 22), stoneMats.mid);
    disc.rotation.z = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.32, 12), stoneMats.deep);
    hub.rotation.z = Math.PI / 2;
    g.add(rim, disc, hub);
    for (let i = 0; i < 8; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.16, 0.055), stoneMats.warm);
      spoke.rotation.x = (i / 8) * Math.PI;
      g.add(spoke);
    }
    return g;
  }
  const wheelsGroup = new THREE.Group();
  // Positioned to protrude past the mandapa's half-width (1.95) — real chariot wheels are
  // visible at the sides, not tucked underneath where the pillars/base would hide them.
  const wheelL = buildWheel(); wheelL.position.set(-2.15, 0.74, 0.55);
  const wheelR = buildWheel(); wheelR.position.set(2.15, 0.74, 0.55);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.3, 8), stoneMats.deep);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0, 0.74, 0.55);
  wheelsGroup.add(wheelL, wheelR, axle);
  wheelsGroup.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = !lowPower; } });
  chariotRoot.add(wheelsGroup);

  // 3. Animal sculptures flanking the front (stylised, blocky — not a literal historical claim)
  function buildAnimal() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.5, 0.42), stoneMats.mid);
    body.position.y = 0.34;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.34), stoneMats.mid);
    head.position.set(0.56, 0.4, 0);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.42, 8), stoneMats.warm);
    trunk.position.set(0.72, 0.16, 0);
    trunk.rotation.z = Math.PI / 2.4;
    const legGeo = new THREE.BoxGeometry(0.15, 0.34, 0.15);
    g.add(body, head, trunk);
    [[-0.28, -0.14], [-0.28, 0.14], [0.28, -0.14], [0.28, 0.14]].forEach(([dx, dz]) => {
      const leg = new THREE.Mesh(legGeo, stoneMats.deep);
      leg.position.set(dx, 0.17, dz);
      g.add(leg);
    });
    return g;
  }
  const animalsGroup = new THREE.Group();
  const animalL = buildAnimal(); animalL.position.set(-0.9, 0, 1.55);
  const animalR = buildAnimal(); animalR.scale.x = -1; animalR.position.set(0.9, 0, 1.55);
  animalsGroup.add(animalL, animalR);
  animalsGroup.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = !lowPower; } });
  chariotRoot.add(animalsGroup);

  // 4. Pillars & walls forming the mandapa box
  const pillarsGroup = new THREE.Group();
  const hw = 1.95, hd = 1.25, pillarH = 1.85, pillarY = 0.67 + pillarH / 2;
  const perimeter = [];
  const perSide = 3;
  for (let i = 0; i <= perSide; i++) { const t = i / perSide; perimeter.push([-hw + t * hw * 2, -hd]); }
  for (let i = 1; i <= perSide; i++) { const t = i / perSide; perimeter.push([hw, -hd + t * hd * 2]); }
  for (let i = 1; i <= perSide; i++) { const t = i / perSide; perimeter.push([hw - t * hw * 2, hd]); }
  for (let i = 1; i < perSide; i++) { const t = i / perSide; perimeter.push([-hw, hd - t * hd * 2]); }
  perimeter.forEach(([x, z]) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, pillarH, 10), stoneMats.warm);
    pillar.position.set(x, pillarY, z);
    pillarsGroup.add(pillar);
  });
  // low carved wall panel between pillars for solidity
  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.2, 0.9, 0.08), stoneMats.mid);
  wallBack.position.set(0, 0.67 + 0.45, -hd);
  pillarsGroup.add(wallBack);
  pillarsGroup.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = !lowPower; } });
  chariotRoot.add(pillarsGroup);

  // 5. Cornice + tiered pyramidal roof
  const roofGroup = new THREE.Group();
  const roofBaseY = pillarY + pillarH / 2 + 0.05;
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 3.0), stoneMats.deep);
  cornice.position.y = roofBaseY + 0.08;
  roofGroup.add(cornice);
  const tiers = [
    { w: 4.2, d: 2.75, h: 0.22 },
    { w: 3.4, d: 2.2, h: 0.22 },
    { w: 2.65, d: 1.7, h: 0.22 },
    { w: 1.9, d: 1.2, h: 0.22 },
  ];
  let ty = roofBaseY + 0.16 + 0.11;
  tiers.forEach((t) => {
    const tier = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), stoneMats.warm);
    tier.position.y = ty;
    roofGroup.add(tier);
    ty += t.h + 0.16;
  });
  roofGroup.userData.topY = ty;
  roofGroup.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = !lowPower; } });
  chariotRoot.add(roofGroup);

  // 6. Finial / capstone
  const finialGroup = new THREE.Group();
  const finialY = roofGroup.userData.topY;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.4, 8), stoneMats.deep);
  stem.position.y = finialY + 0.2;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), stoneMats.warm);
  cap.position.y = finialY + 0.46;
  finialGroup.add(stem, cap);
  finialGroup.traverse((o) => { if (o.isMesh) { o.castShadow = !lowPower; } });
  chariotRoot.add(finialGroup);

  // Every group starts "buried" — it rises up through the ground into its resting place.
  const constructionGroups = [foundationGroup, wheelsGroup, animalsGroup, pillarsGroup, roofGroup, finialGroup];
  // Every group buries to the SAME absolute depth (not a fixed offset from its own resting
  // height) — otherwise tall components like the roof/finial would start only slightly below
  // their final position instead of truly underground, and be visible from frame one.
  constructionGroups.forEach((g) => { g.userData.restY = g.position.y; g.position.y = -3.4; });

  /* ---------- warrior memory-echoes: translucent silhouette sprites, background only ---------- */
  function makeWarriorTexture() {
    const w = 96, h = 176;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.translate(w / 2, h);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.quadraticCurveTo(-17, -55, -8, -100);
    ctx.quadraticCurveTo(-5, -128, 0, -138);
    ctx.quadraticCurveTo(5, -128, 8, -100);
    ctx.quadraticCurveTo(17, -55, 11, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -146, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(9, -118);
    ctx.lineTo(32, -168);
    ctx.stroke();
    return new THREE.CanvasTexture(canvas);
  }
  const warriorTex = makeWarriorTexture();

  function spawnWarriorEcho(kind) {
    if (skipped) return;
    if (kind === 'rider') {
      const mat = new THREE.SpriteMaterial({ map: warriorTex, color: 0xe0a458, transparent: true, opacity: 0, depthWrite: false });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(1.0, 1.55, 1);
      sprite.position.set(-10, 0.75, -6.5);
      scene.add(sprite);
      gsap.to(mat, { opacity: 0.24, duration: 1.3, ease: 'power1.out' });
      gsap.to(sprite.position, { x: 10, duration: 6, ease: 'none' });
      gsap.to(mat, { opacity: 0, duration: 1.6, delay: 4.3 });
      gsap.delayedCall(6.2, () => { scene.remove(sprite); mat.dispose(); });
    } else {
      const matA = new THREE.SpriteMaterial({ map: warriorTex, color: 0xe0a458, transparent: true, opacity: 0, depthWrite: false });
      const matB = matA.clone();
      const s1 = new THREE.Sprite(matA); s1.scale.set(0.85, 1.32, 1); s1.position.set(-3.4, 0.66, -4.8);
      const s2 = new THREE.Sprite(matB); s2.scale.set(-0.85, 1.32, 1); s2.position.set(3.4, 0.66, -4.8);
      scene.add(s1, s2);
      [matA, matB].forEach((m) => gsap.to(m, { opacity: 0.26, duration: 1, ease: 'power1.out' }));
      gsap.to(s1.position, { x: 0.5, duration: 2.4, ease: 'power1.inOut' });
      gsap.to(s2.position, { x: -0.5, duration: 2.4, ease: 'power1.inOut' });
      gsap.to([matA, matB], { opacity: 0, duration: 1.4, delay: 2.5 });
      gsap.delayedCall(4.2, () => { scene.remove(s1, s2); matA.dispose(); matB.dispose(); });
    }
  }

  /* ---------- bloom (skipped on low-power devices) ---------- */
  let composer = null;
  const renderPass = new RenderPass(scene, camera);
  if (!lowPower) {
    composer = new EffectComposer(renderer);
    composer.addPass(renderPass);
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(wrap.clientWidth, wrap.clientHeight), 0.32, 0.6, 0.86
    );
    composer.addPass(bloom);
  }

  /* ---------- camera: opens low, dark and distant; arrives at the composed hero frame ---------- */
  camera.position.set(0.4, 1.15, 11.5);

  /* -----------------------------------------------------------------------------------------
   * CONSTRUCTION TIMELINE — 0 to ~13s on first visit, GSAP-driven, plays once.
   * Beats match the brief: opening darkness -> ground remembers -> chariot forms in layers ->
   * memory echoes -> final reveal or camera settles into the hero frame.
   * ---------------------------------------------------------------------------------------- */
  const master = gsap.timeline({ paused: true });

  // 0.0 – 2.0s — Opening: near darkness, dust only, faint dawn outline.
  master.to(sun, { intensity: 0.5, duration: 0.1 }, 0);

  // 2.0 – 4.0s — The ground remembers: foundation + stepped platform rise out of the earth.
  master.to(foundationGroup.position, { y: foundationGroup.userData.restY, duration: 1.15, ease: 'power2.out' }, 1.9)
    .to(camera.position, { y: 1.35, z: 9.6, duration: 1.7, ease: 'power2.inOut' }, 1.9)
    .call(() => dustBurst(new THREE.Vector3(0, 0.3, 0), 24), null, 2.85);

  // 4.0 – 8.0s — The chariot physically forms, layer by layer.
  master
    .to(wheelsGroup.position, { y: wheelsGroup.userData.restY, duration: 0.85, ease: 'back.out(1.5)' }, 3.5)
    .call(() => { dustBurst(new THREE.Vector3(-1.65, 0.7, 0.55), 16); dustBurst(new THREE.Vector3(1.65, 0.7, 0.55), 16); }, null, 4.15)
    .to(animalsGroup.position, { y: animalsGroup.userData.restY, duration: 0.7, ease: 'back.out(1.4)' }, 4.5)
    .call(() => dustBurst(new THREE.Vector3(0, 0.4, 1.55), 14), null, 5.0)
    .to(pillarsGroup.position, { y: pillarsGroup.userData.restY, duration: 0.95, ease: 'power2.out' }, 5.2)
    .call(() => dustBurst(new THREE.Vector3(0, 1.6, 0), 20), null, 5.95)
    .to(roofGroup.position, { y: roofGroup.userData.restY, duration: 0.95, ease: 'power2.out' }, 6.3)
    .call(() => dustBurst(new THREE.Vector3(0, 3.0, 0), 18), null, 7.05)
    .to(finialGroup.position, { y: finialGroup.userData.restY, duration: 0.55, ease: 'back.out(2)' }, 7.35)
    .call(() => dustBurst(new THREE.Vector3(0, 3.9, 0), 10), null, 7.7);

  // Camera keeps arcing through the construction, from low/distant toward the composed 3/4 view.
  master.to(camera.position, { x: -5.4, y: 2.7, z: 13.4, duration: 3.4, ease: 'power2.inOut' }, 4.4);

  // 6.0 – 10.0s — Living memory: two brief, poetic warrior echoes in the far background.
  master.call(() => spawnWarriorEcho('rider'), null, 6.1)
    .call(() => spawnWarriorEcho('clash'), null, 7.9);

  // 10.0 – 13.0s — Final reveal: golden light, camera settles into the hero frame, overlay fades in.
  master
    .to(sun, { intensity: 2.7, duration: 2.1, ease: 'power2.out' }, 8.1)
    .to(warmFill, { intensity: 1.1, duration: 2.1, ease: 'power2.out' }, 8.1)
    .to(camera.position, { x: -5.5, y: 1.65, z: 14.2, duration: 2.7, ease: 'power3.inOut' }, 9.6)
    .to(lookTarget, { x: 0.3, y: 2.0, z: 0.2, duration: 2.7, ease: 'power3.inOut' }, 9.6)
    .call(() => onIntroComplete(), null, 11.6);

  /* ---------- render loop ---------- */
  // Lightweight debug hook (harmless in production) — lets QA/devtools inspect the live
  // scene graph, e.g. window.__hero.scene.children, without needing a build step.
  window.__hero = { scene, camera, renderer };

  const clock = new THREE.Clock();
  let heroVisible = true;
  let rafId = null;

  function updateAmbientDust(dt) {
    const pos = ambientGeo.attributes.position;
    for (let i = 0; i < AMBIENT_DUST_COUNT; i++) {
      pos.array[i * 3 + 1] += ambientSpeed[i] * dt;
      if (pos.array[i * 3 + 1] > 5) pos.array[i * 3 + 1] = 0;
    }
    pos.needsUpdate = true;
  }

  function render() {
    const dt = clock.getDelta();
    updateAmbientDust(dt);
    camera.lookAt(lookTarget);
    if (composer) composer.render(); else renderer.render(scene, camera);
    if (heroVisible) rafId = requestAnimationFrame(render);
  }

  // Pause the render loop entirely once the hero scrolls out of view (perf).
  const heroSection = document.getElementById('top');
  new IntersectionObserver((entries) => {
    heroVisible = entries[0].isIntersecting;
    if (heroVisible && rafId === null) render();
  }, { threshold: 0.01 }).observe(heroSection);

  function onResize() {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (composer) composer.setSize(w, h);
  }
  window.addEventListener('resize', onResize);

  /* ---------- loader: hide once the first frame has actually painted ---------- */
  requestAnimationFrame(() => requestAnimationFrame(() => {
    loader.style.opacity = '0';
    loader.setAttribute('aria-busy', 'false');
    window.setTimeout(() => { loader.style.display = 'none'; }, 650);
    render();
    master.play();
  }));

  /* ---------- skip intro ---------- */
  skipBtn.addEventListener('click', () => {
    skipped = true;
    master.progress(1);
  });

  /* ---------- called once the construction sequence completes (or is skipped) ---------- */
  let introDone = false;
  function onIntroComplete() {
    if (introDone) return;
    introDone = true;
    gsap.to('#hero-controls', { opacity: 0, duration: 0.4, onComplete: () => { document.getElementById('hero-controls').style.pointerEvents = 'none'; } });
    // keep sound toggle reachable; only hide the skip button once there's nothing left to skip
    gsap.set('#hero-sound', { opacity: 1, pointerEvents: 'auto', display: 'flex' });
    gsap.to(heroContent, { opacity: 1, duration: 1, ease: 'power2.out' });
    gsap.to(siteNav, { opacity: 1, duration: 0.8, ease: 'power2.out' });

    // Now — and only now — wire up the scroll-away fade, so its captured start value is
    // the correct post-intro opacity (avoids fighting the entrance tween above).
    gsap.timeline({ scrollTrigger: { trigger: '#top', start: 'top top', end: 'bottom top', scrub: 0.6 } })
      .to(heroContent, { opacity: 0, scale: 1.06, y: -50, ease: 'none' }, 0);

    enablePointerParallax();
  }

  /* ---------- post-intro: restrained pointer-driven camera parallax ---------- */
  function enablePointerParallax() {
    if (isCoarsePointer) return;
    const base = camera.position.clone();
    window.addEventListener('mousemove', (e) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      gsap.to(camera.position, {
        x: base.x + nx * 0.35, y: base.y - ny * 0.18,
        duration: 1.3, ease: 'power2.out', overwrite: 'auto',
      });
    });
  }

  /* ---------- ambient sound: procedural wind via Web Audio (placeholder for real recordings) ---------- */
  let audioCtx = null, windGain = null, lfo = null;
  function ensureAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const bufferSize = 2 * audioCtx.sampleRate;
    const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const windSource = audioCtx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    windGain = audioCtx.createGain();
    windGain.gain.value = 0;
    windSource.connect(filter).connect(windGain).connect(audioCtx.destination);
    windSource.start();
    lfo = audioCtx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
  }
  let soundOn = false;
  soundBtn.addEventListener('click', () => {
    ensureAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    soundOn = !soundOn;
    soundBtn.setAttribute('aria-pressed', String(soundOn));
    soundBtn.setAttribute('aria-label', soundOn ? 'Turn off ambient sound' : 'Turn on ambient sound');
    gsap.to(windGain.gain, { value: soundOn ? 0.05 : 0, duration: 0.7 });
    soundIconOff.classList.toggle('hidden', soundOn);
    soundIconOn.classList.toggle('hidden', !soundOn);
  });
}
