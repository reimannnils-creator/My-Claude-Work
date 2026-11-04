// STUB – wird vom Kugel-Agenten ersetzt. API siehe ARCHITECTURE.md
import * as THREE from 'three';
import { SKIN_BY_ID } from '../../data/skins.js';
export function createBall(skinId = 'domnic') {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: SKIN_BY_ID[skinId]?.colors[0] || '#1f6bff', roughness: 0.3, metalness: 0.2 });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 24), mat); mesh.castShadow = true;
  group.add(mesh);
  return {
    object3d: group,
    setSkin(id) { mat.color.set(SKIN_BY_ID[id]?.colors[0] || '#1f6bff'); },
    update(dt, st) { mesh.rotation.x -= (st?.speed || 0) * dt / 0.55; },
    dispose() {},
  };
}
export async function renderSkinThumbnails(_renderer, _ids, _size) { return new Map(); }
