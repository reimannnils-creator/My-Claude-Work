// "Curved World" – dünne Hülle um die Biegung der DashGL-Engine (E.bend).
// Die Engine biegt alle Lit/Unlit/Points-Shader selbst (außer material.noBend bzw. userData.noBend).
// - setBend(h, v): Krümmung (macht die Welt), setBendReference(z, start): Referenz (Kamera-z) + Startabstand
// - bendVector(v3): CPU-Variante (mutiert), BEND_GLSL: Snippet für eigene Shader (uBend + dd_bend)
// Übergangsweise kann installBend(bibliothek) noch die Materialien der alten Bibliothek patchen,
// wenn deren Namensraum übergeben wird (ohne Argument: nichts zu tun).
import { bend, bendPoint } from '../engine/bend.js';
import { glsl } from '../engine/glsl.js';

export const BEND_GLSL = glsl.bend;

// Vector4-artiges Objekt, dessen x/y/z/w direkt auf E.bend zeigen (immer synchron)
const live = {
  get x() { return bend.h; }, set x(v) { bend.h = v; },
  get y() { return bend.v; }, set y(v) { bend.v = v; },
  get z() { return bend.refZ; }, set z(v) { bend.refZ = v; },
  get w() { return bend.start; }, set w(v) { bend.start = v; },
  set(x, y, z, w) { bend.h = x; bend.v = y; bend.refZ = z; bend.start = w; return this; },
  // Schnappschuss (falls eine Bibliothek Uniforms klont)
  clone() { const s = { x: bend.h, y: bend.v, z: bend.refZ, w: bend.start, isVector4: true }; s.clone = () => ({ ...s }); return s; },
  toArray(a = [], o = 0) { a[o] = bend.h; a[o + 1] = bend.v; a[o + 2] = bend.refZ; a[o + 3] = bend.start; return a; },
  isVector4: true,
};
export const bendUniform = { value: live };

const PROJECT_VERTEX_BENT = `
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

// Für Shader der alten Bibliothek (Übergang): fügt die Biegung in deren Vertex-Shader ein
export function patchShader(shader, material) {
  if (material && (material.userData?.noBend || material.isMeshDepthMaterial || material.isMeshDistanceMaterial)) return shader;
  if (!shader.vertexShader || !shader.vertexShader.includes('#include <project_vertex>')) return shader;
  shader.uniforms.uBend = bendUniform;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\n' + BEND_GLSL)
    .replace('#include <project_vertex>', PROJECT_VERTEX_BENT);
  return shader;
}

let installed = false;
/** Ohne Argument: No-op (DashGL biegt selbst). Mit Namensraum der alten Bibliothek: deren Materialien patchen. */
export function installBend(lib) {
  if (installed || !lib || !lib.Material) return;
  installed = true;
  const proto = lib.Material.prototype;
  proto.onBeforeCompile = function (shader) { patchShader(shader, this); };
  proto.customProgramCacheKey = function () {
    const nb = this.userData?.noBend || this.isMeshDepthMaterial || this.isMeshDistanceMaterial;
    return (nb ? 'nb|' : 'b|') + this.onBeforeCompile.toString();
  };
}

/** Setzt die Krümmung (horizontal, vertikal). Typisch: h in [-0.0035, 0.0035], v in [-0.0025, 0.0008] */
export function setBend(h, v) { bend.h = h; bend.v = v; }
export function setBendReference(cameraZ, startOffset = 5.0) { bend.refZ = cameraZ; bend.start = startOffset; }

/** CPU-Version der Biegung (z. B. um 3D-Positionen auf den Bildschirm zu projizieren). Verändert v. */
export function bendVector(v) { return bendPoint(v); }
