// STUB – wird vom Grafik/Welt-Agenten ersetzt. API siehe ARCHITECTURE.md
import * as THREE from 'three';
export function createPipeline(canvas, quality = 'high') {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#87c9ff');
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);
  camera.position.set(0, 3.4, 7.2);
  const sun = new THREE.DirectionalLight('#fff', 2.5); sun.position.set(5, 10, 5); scene.add(sun, new THREE.HemisphereLight('#bde', '#432', 1));
  const api = {
    renderer, scene, camera, quality, sun,
    resize() { const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    setQuality(q) { api.quality = q; },
    setSpeedEffect(_a) {}, setFlash(_c, _a) {}, setSlowMo(_v) {},
    render(_dt) { renderer.render(scene, camera); },
    stats: { fps: 60, drawCalls: 0 },
  };
  window.addEventListener('resize', api.resize); api.resize();
  return api;
}
