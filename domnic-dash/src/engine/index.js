// DashGL – eigene WebGL-Engine von Domnic Dash. Einstieg: import * as E from '../engine/index.js'
export { Vector2, Vector3, Vector4, Quaternion, Matrix4, Color, MathUtils, Sphere, Box3, Frustum } from './math.js';
export { Node3D, Group, Mesh, InstancedMesh, Points, PerspectiveCamera, OrthographicCamera, DirectionalLight, PointLight, Scene } from './scene.js';
export { Geometry, Attribute, catmullRom } from './geometry.js';
export { Shape, Path, triangulate, signedArea } from './shapes.js';
export { Texture, RenderTarget } from './texture.js';
export { Material, LitMaterial, UnlitMaterial, PointsMaterial, ShaderMaterial } from './material.js';
export { Renderer, QUALITY } from './renderer.js';
export { bend, bendPoint } from './bend.js';
import { geoBasic } from './geometry.js';
import { extrude, shapeGeometry } from './shapes.js';
import { glsl as glslSnippets } from './glsl.js';

// Geometrie-Generatoren
export const geo = { ...geoBasic, extrude, shape: shapeGeometry };
// GLSL-Snippets für eigene Shader: bend (uBend + dd_bend), fog (applyFog), common (hash12/noise2/noise3/fbm3), output
export const glsl = glslSnippets;
