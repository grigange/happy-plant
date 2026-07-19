// ── Happy Plant — living 3D plant scene (framework-agnostic) ───────────────
// A minimal procedurally-built potted sprout. createScene(canvas) returns an
// imperative handle; the React <PlantScene> component owns its lifecycle.
//   setState('sad'|'medium'|'healthy') drives the mood; dispose() tears the
//   scene down cleanly on unmount so we don't leak WebGL contexts / listeners.

import * as THREE from 'three';

// Palette (kept in sync with styles/index.css)
const COL = {
  moss:   new THREE.Color('#6b8e5a'),
  mossLo: new THREE.Color('#557046'),
  medium: new THREE.Color('#9caf5a'),  // yellow-green, the mid mood
  dry:    new THREE.Color('#b98a4b'),
  dryLo:  new THREE.Color('#8f6a38'),
  clay:   new THREE.Color('#c06b4c'),
  clayLo: new THREE.Color('#a9553a'),
  soil:   new THREE.Color('#5b4632'),
  soilDry:new THREE.Color('#8a6a45'),
};

// Discrete mood → animated "level" (0 = sad/dry, 0.5 = medium, 1 = healthy).
const LEVELS = { sad: 0.0, medium: 0.5, healthy: 1.0 };

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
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
  const plant = new THREE.Group();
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

  // ── A single central shoot ────────────────────────────────────────────
  const stemMat = new THREE.MeshStandardMaterial({ color: COL.mossLo, roughness: 0.7 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: COL.moss, roughness: 0.6, metalness: 0.0,
    side: THREE.DoubleSide, flatShading: true,
  });

  const STEM_H = 1.25;
  const SOIL_Y = 1.1;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, STEM_H, 8), stemMat);
  stem.position.y = SOIL_Y + STEM_H / 2;
  plant.add(stem);

  // ── Foliage: a few leaves radiating from the top of the shoot ─────────
  const foliage = new THREE.Group();
  foliage.position.y = SOIL_Y + STEM_H;
  plant.add(foliage);

  const leafGeo = makeLeafGeometry();
  const leaves = [];
  const LEAF_COUNT = 5;
  for (let i = 0; i < LEAF_COUNT; i++) {
    const angle = (i / LEAF_COUNT) * Math.PI * 2 + 0.3;
    const baseTilt = 0.32 + (i % 2) * 0.12;
    const pivot = new THREE.Group();
    pivot.rotation.y = angle;

    const arm = new THREE.Group();
    arm.rotation.z = baseTilt;
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.scale.setScalar(0.85 + (i % 3) * 0.12);
    arm.add(leaf);

    pivot.add(arm);
    foliage.add(pivot);
    leaves.push({ arm, baseTilt, phase: i * 1.7 });
  }
  {
    const arm = new THREE.Group();
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.scale.setScalar(1.05);
    arm.add(leaf);
    foliage.add(arm);
    leaves.push({ arm, baseTilt: 0, phase: 0.5, center: true });
  }

  // ── Mood state ────────────────────────────────────────────────────────
  let level = 1.0;
  let target = 1.0;

  function applyMood(m) {
    const dry = 1 - m;
    if (m < 0.5) {
      leafMat.color.copy(COL.dry).lerp(COL.medium, m / 0.5);
    } else {
      leafMat.color.copy(COL.medium).lerp(COL.moss, (m - 0.5) / 0.5);
    }
    stemMat.color.copy(COL.dryLo).lerp(COL.mossLo, m);
    soilMat.color.copy(COL.soilDry).lerp(COL.soil, m);
    for (const s of leaves) {
      const droop = dry * (s.center ? 0.5 : 0.9);
      s.arm.rotation.z = s.baseTilt + droop;
    }
    foliage.scale.setScalar(lerp(0.9, 1.06, m));
  }
  applyMood(level);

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

    level += (target - level) * 0.05;
    applyMood(level);

    const vigor = 0.4 + level * 0.6;
    plant.rotation.z = Math.sin(t * 0.7) * 0.02 * vigor;
    plant.rotation.x = Math.sin(t * 0.5 + 1.0) * 0.015 * vigor;
    for (const s of leaves) {
      s.arm.rotation.x = Math.sin(t * 1.3 + s.phase) * 0.03 * vigor;
    }
    plant.rotation.y += 0.0015;

    renderer.render(scene, camera);
  }

  function start() { if (!rafId) { running = true; clock.getDelta(); frame(); } }
  function stop() { running = false; if (rafId) { cancelAnimationFrame(rafId); rafId = null; } }

  // Pause when the tab is hidden or the canvas scrolls out of view.
  const onVisibility = () => { if (document.hidden) stop(); else start(); };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('resize', resize);
  let io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver((entries) => {
      for (const e of entries) { if (e.isIntersecting) start(); else stop(); }
    }, { threshold: 0.05 });
    io.observe(canvas);
  }

  resize();
  start();

  return {
    /** state: 'sad' | 'medium' | 'healthy' (unknown values hold the current mood) */
    setState(state) {
      const v = LEVELS[state];
      if (typeof v === 'number') target = clamp01(v);
    },
    resize,
    dispose() {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
      if (io) io.disconnect();
      leafGeo.dispose();
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
      renderer.dispose();
    },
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
