// Umgebungs-Reflexionen pro Zone: kleine Szene (Zonen-Himmel + Bodenfarbe + Akzent-Lichtflächen)
// → PMREM → scene.environment. Damit spiegeln Chrom-/Gold-Kugeln die Zone.
import * as THREE from 'three';
import { createSkyMaterial, createSkyMesh, applySky } from './sky.js';
import { dirFromAzEl } from './sky.js';

export function createEnvSystem(renderer) {
  let pmrem = null;
  const scene = new THREE.Scene();
  const skyMat = createSkyMaterial({ env: true });
  scene.add(createSkyMesh(skyMat));
  const accents = new THREE.Group();
  scene.add(accents);
  const cache = new Map();
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  const tmp = new THREE.Vector3();

  return {
    has: (id) => cache.has(id),
    get(id, skyParams, accentDefs = [], size = 256) {
      if (cache.has(id)) return cache.get(id);
      if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
      applySky(skyMat, skyParams);
      skyMat.uniforms.uTime.value = 12.0;
      for (const c of [...accents.children]) { accents.remove(c); c.material.dispose(); }
      for (const a of accentDefs) {
        const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(a.color).multiplyScalar(a.intensity ?? 2), side: THREE.DoubleSide, fog: false, toneMapped: false });
        m.userData.noBend = true;
        const mesh = new THREE.Mesh(planeGeo, m);
        dirFromAzEl(a.az, a.el, tmp).multiplyScalar(a.dist ?? 30);
        mesh.position.copy(tmp);
        mesh.lookAt(0, 0, 0);
        mesh.scale.set(a.w ?? 10, a.h ?? 4, 1);
        accents.add(mesh);
      }
      const rt = pmrem.fromScene(scene, 0.0, 0.1, 100, { size });
      cache.set(id, rt.texture);
      return rt.texture;
    },
  };
}
