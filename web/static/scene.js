// ── Happy Plant — living 3D plant scene ────────────────────────────────────
// A procedurally-built low-poly plant in a terracotta pot. One public method,
// setMoisture(pct), drives its mood: high moisture = upright & moss-green,
// low = drooping & dry-brown. Gentle idle sway keeps it feeling alive.
//
// Fully self-contained: no GLTF asset, no CDN. Three.js is vendored locally
// and resolved via the import map in index.html.

import * as THREE from 'three';

// Palette (kept in sync with style.css)
const COL = {
  moss:   new THREE.Color('#6b8e5a'),
  mossLo: new THREE.Color('#557046'),
  dry:    new THREE.Color('#b98a4b'),
  dryLo:  new THREE.Color('#8f6a38'),
  clay:   new THREE.Color('#c06b4c'),
  clayLo: new THREE.Color('#a9553a'),
  soil:   new THREE.Color('#5b4632'),
  soilDry:new THREE.Color('#8a6a45'),
};

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: true,
  });
  // Cap DPR so the Raspberry Pi / phones don't render at absurd resolutions.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 1.35, 6.2);
  camera.lookAt(0, 1.05, 0);

  // ── Lighting: soft ambient + warm key for a cozy, hand-made feel ──────
  scene.add(new THREE.HemisphereLight(0xfff6e6, 0x7a6a52, 0.9));
  const key = new THREE.DirectionalLight(0xfff1d6, 1.15);
  key.position.set(3, 6, 4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.35);
  fill.position.set(-4, 2, 2);
  scene.add(fill);

  // ── Root groups ───────────────────────────────────────────────────────
  const plant = new THREE.Group();      // whole plant, swayed as one
  scene.add(plant);

  // Pot (terracotta) — a slightly tapered cylinder + rim.
  const potMat = new THREE.MeshStandardMaterial({ color: COL.clay, roughness: 0.85, metalness: 0.0 });
  const rimMat = new THREE.MeshStandardMaterial({ color: COL.clayLo, roughness: 0.85 });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.7, 1.1, 24), potMat);
  pot.position.y = 0.55;
  plant.add(pot);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.9, 0.22, 24), rimMat);
  rim.position.y = 1.05;
  plant.add(rim);

  // Soil top — color shifts from dark & moist to pale & dry.
  const soilMat = new THREE.MeshStandardMaterial({ color: COL.soil, roughness: 1.0 });
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 24), soilMat);
  soil.position.y = 1.08;
  plant.add(soil);

  // ── Foliage: several stems, each ending in a leaf. Grouped so we can
  //    droop them and recolor them together. ─────────────────────────────
  const foliage = new THREE.Group();
  foliage.position.y = 1.1;
  plant.add(foliage);

  const leafMat = new THREE.MeshStandardMaterial({
    color: COL.moss, roughness: 0.6, metalness: 0.0,
    side: THREE.DoubleSide, flatShading: true,
  });
  const stemMat = new THREE.MeshStandardMaterial({ color: COL.mossLo, roughness: 0.7 });

  const leafGeo = makeLeafGeometry();
  const stems = [];
  const STEM_COUNT = 6;
  for (let i = 0; i < STEM_COUNT; i++) {
    const angle = (i / STEM_COUNT) * Math.PI * 2 + 0.4;
    const lean = 0.28 + (i % 3) * 0.06;          // outward lean of the stem
    const height = 1.1 + (i % 2) * 0.35;         // stem length
    const pivot = new THREE.Group();             // pivot at the soil
    pivot.rotation.y = angle;

    const stemGroup = new THREE.Group();         // tilted forward for droop
    stemGroup.rotation.z = lean;

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.06, height, 6), stemMat,
    );
    stem.position.y = height / 2;
    stemGroup.add(stem);

    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.y = height;
    leaf.rotation.x = -0.5;
    leaf.scale.setScalar(0.9 + (i % 3) * 0.15);
    stemGroup.add(leaf);

    pivot.add(stemGroup);
    foliage.add(pivot);
    stems.push({ pivot, stemGroup, baseLean: lean, phase: i * 1.7 });
  }

  // A central shoot so the middle isn't empty.
  {
    const stemGroup = new THREE.Group();
    const h = 1.7;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, h, 6), stemMat);
    stem.position.y = h / 2;
    stemGroup.add(stem);
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.y = h; leaf.rotation.x = -0.3; leaf.scale.setScalar(1.1);
    stemGroup.add(leaf);
    foliage.add(stemGroup);
    stems.push({ pivot: null, stemGroup, baseLean: 0, phase: 0.5, center: true });
  }

  // ── Mood state ────────────────────────────────────────────────────────
  let moisture = 0.6;        // current, animated (0..1)
  let target = 0.6;          // where we're heading (0..1)

  function applyMood(m) {
    // m: 0 (bone dry) .. 1 (well watered)
    const dry = 1 - m;

    // Leaf & stem color: moss when happy → brown when dry.
    leafMat.color.copy(COL.dry).lerp(COL.moss, m);
    stemMat.color.copy(COL.dryLo).lerp(COL.mossLo, m);
    // Soil: pale/dry → dark/moist.
    soilMat.color.copy(COL.soilDry).lerp(COL.soil, m);

    // Droop: when dry, stems fold outward/downward and foliage sags.
    for (const s of stems) {
      const droop = dry * (s.center ? 0.5 : 0.9);
      s.stemGroup.rotation.z = s.baseLean + droop;
    }
    // Whole canopy sinks a little and closes up when thriving.
    foliage.scale.setScalar(lerp(0.92, 1.06, m));
    foliage.position.y = lerp(1.0, 1.12, m);
  }
  applyMood(moisture);

  // ── Render loop with visibility pause ─────────────────────────────────
  const clock = new THREE.Clock();
  let running = true;
  let rafId = null;

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function frame() {
    if (!running) return;
    rafId = requestAnimationFrame(frame);
    const t = clock.getElapsedTime();

    // Ease current moisture toward target.
    moisture += (target - moisture) * 0.05;
    applyMood(moisture);

    // Idle life: whole-plant sway + a gentle per-leaf shimmer that's livelier
    // when healthy and sluggish when parched.
    const vigor = 0.4 + moisture * 0.6;
    plant.rotation.z = Math.sin(t * 0.7) * 0.02 * vigor;
    plant.rotation.x = Math.sin(t * 0.5 + 1.0) * 0.015 * vigor;
    for (const s of stems) {
      s.stemGroup.rotation.x = Math.sin(t * 1.3 + s.phase) * 0.03 * vigor;
    }
    plant.rotation.y += 0.0015; // slow turntable

    renderer.render(scene, camera);
  }

  function start() { if (!rafId) { running = true; clock.getDelta(); frame(); } }
  function stop() { running = false; if (rafId) { cancelAnimationFrame(rafId); rafId = null; } }

  // Pause when the tab is hidden or the canvas scrolls out of view.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop(); else start();
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      for (const e of entries) { if (e.isIntersecting) start(); else stop(); }
    }, { threshold: 0.05 }).observe(canvas);
  }
  window.addEventListener('resize', resize);

  resize();
  start();

  return {
    /** pct: 0..100 soil moisture */
    setMoisture(pct) {
      if (typeof pct !== 'number' || Number.isNaN(pct)) return;
      target = clamp01(pct / 100);
    },
    resize,
  };
}

// A simple leaf silhouette as an extruded-ish flat shape.
function makeLeafGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.35, 0.25, 0.42, 0.9, 0, 1.35);
  shape.bezierCurveTo(-0.42, 0.9, -0.35, 0.25, 0, 0);
  const geo = new THREE.ShapeGeometry(shape, 12);
  geo.translate(0, -0.1, 0);
  geo.scale(0.9, 0.9, 0.9);
  return geo;
}
