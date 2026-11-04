// STUB – wird vom Grafik/Welt-Agenten ersetzt. API siehe ARCHITECTURE.md
import * as THREE from 'three';
import { ZONES } from '../data/zones.js';
export function createWorld(pipeline) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 400, 1, 100), new THREE.MeshStandardMaterial({ color: '#d9c8a0' }));
  ground.rotation.x = -Math.PI / 2; ground.position.z = -180; ground.receiveShadow = true;
  pipeline.scene.add(ground);
  let zone = ZONES[0];
  return {
    get zone() { return zone; },
    setZone(id) { zone = ZONES.find((z) => z.id === id) || zone; },
    reset() {},
    update(_dt, _ctx) {},
    zoneAt(s) { return ZONES[Math.floor(s / 1500) % ZONES.length]; },
  };
}
