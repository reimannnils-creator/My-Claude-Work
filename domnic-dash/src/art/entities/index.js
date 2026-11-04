// STUB – wird vom Entities-Agenten ersetzt. API siehe ARCHITECTURE.md
import * as THREE from 'three';
const COLORS = { shard: '#5ff', prism: '#f5f' };
export function createEntity(kind, _opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: COLORS[kind] || '#f44' }));
  if (kind === 'shard') m.scale.setScalar(0.4);
  return { kind, object3d: m, update() {}, reset() {}, dispose() {} };
}
