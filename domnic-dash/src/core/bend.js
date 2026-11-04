// "Curved World": Alle Standard-Materialien von three.js werden im Vertex-Shader
// abhängig von der Entfernung vor der Kamera seitlich/vertikal verbogen.
// So entstehen Kurven, Hügel und ein abfallender Horizont, während die
// Spiel-Logik auf einer geraden Strecke (x = Spur, z = Distanz) bleibt.
//
// - installBend() einmal beim Start aufrufen (VOR dem Erzeugen von Materialien
//   ist nicht nötig, aber vor dem ersten Rendern).
// - Material ausnehmen:   material.userData.noBend = true   (z. B. Himmel, UI-Sprites)
// - Eigener onBeforeCompile? Dann darin  patchShader(shader, material)  aufrufen.
// - Eigene ShaderMaterials: BEND_GLSL in den Vertex-Shader einfügen und
//   worldPos = dd_bend(worldPos) vor viewMatrix anwenden.
import * as THREE from 'three';

// x = horizontale Krümmung, y = vertikale Krümmung, z = Referenz-z (Kamera-z), w = Start-Offset
export const bendUniform = { value: new THREE.Vector4(0, -0.0011, 7.2, 5.0) };

export const BEND_GLSL = /* glsl */ `
uniform vec4 uBend;
vec4 dd_bend(vec4 wp) {
  float d = max(0.0, (uBend.z - wp.z) - uBend.w);
  wp.x += uBend.x * d * d;
  wp.y += uBend.y * d * d;
  return wp;
}
`;

const PROJECT_VERTEX_BENT = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 ddWorld = dd_bend( modelMatrix * mvPosition );
mvPosition = viewMatrix * ddWorld;
gl_Position = projectionMatrix * mvPosition;
`;

export function patchShader(shader, material) {
  if (material && (material.userData?.noBend || material.isMeshDepthMaterial || material.isMeshDistanceMaterial)) return shader;
  if (!shader.vertexShader.includes('#include <project_vertex>')) return shader;
  shader.uniforms.uBend = bendUniform;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\n' + BEND_GLSL)
    .replace('#include <project_vertex>', PROJECT_VERTEX_BENT);
  return shader;
}

let installed = false;
export function installBend() {
  if (installed) return;
  installed = true;
  const proto = THREE.Material.prototype;
  proto.onBeforeCompile = function (shader) { patchShader(shader, this); };
  // Programm-Cache muss gebogene/ungebogene Varianten unterscheiden.
  proto.customProgramCacheKey = function () {
    const nb = this.userData?.noBend || this.isMeshDepthMaterial || this.isMeshDistanceMaterial;
    return (nb ? 'nb|' : 'b|') + this.onBeforeCompile.toString();
  };
}

/** Setzt die Krümmung (horizontal, vertikal). Typisch: h in [-0.0035, 0.0035], v in [-0.0025, 0.0008] */
export function setBend(h, v) { bendUniform.value.x = h; bendUniform.value.y = v; }
export function setBendReference(cameraZ, startOffset = 5.0) { bendUniform.value.z = cameraZ; bendUniform.value.w = startOffset; }

/** CPU-Version der Biegung (z. B. um 3D-Positionen auf den Bildschirm zu projizieren). Verändert v. */
export function bendVector(v) {
  const b = bendUniform.value;
  const d = Math.max(0, (b.z - v.z) - b.w);
  v.x += b.x * d * d;
  v.y += b.y * d * d;
  return v;
}
