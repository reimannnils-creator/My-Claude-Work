# DashGL – eigene WebGL-Engine von Domnic Dash (Spezifikation)

Pflicht-Regeln (vom Nutzer, ohne Ausnahme):
- **Kein three.js, keine Bibliotheken, kein Fremdcode** – jede Zeile selbst geschrieben (auch Mathe/Triangulierung).
  Nichts aus three.js, gl-matrix, twgl, regl o. ä. kopieren oder nachtippen.
- **Keine URLs/Links** – auch nicht in Kommentaren/Strings. Keine Netzwerk-APIs.
- Keine Lizenz-/Copyright-Kommentare. Verbotene Bezeichner (Prüfskript schlägt an): `THREE.`,
  `WebGLRenderer`, `BufferGeometry`, `MeshStandardMaterial`, `mat4.create(`, `glMatrix`, `twgl`, `regl`.
- WebGL2 mit **WebGL1-Fallback**. Shader in **GLSL ES 1.00** (`attribute`/`varying`/`gl_FragColor`,
  `precision mediump float;` im Fragment-Shader; highp nur wo nötig per `#ifdef GL_FRAGMENT_PRECISION_HIGH`).
  Instancing: WebGL2 `vertexAttribDivisor` bzw. WebGL1 `ANGLE_instanced_arrays`; VAOs über
  WebGL2 bzw. `OES_vertex_array_object` (optional).
- `webglcontextlost` → `preventDefault()` + Flag; `webglcontextrestored` → alle GPU-Ressourcen lazy aus den
  CPU-Daten neu anlegen (Geometrien/Texturen behalten ihre CPU-Kopie; Ressourcen tragen eine Kontext-Generation).
- Keine Allokationen pro Frame im Renderer (Listen/Matrizen wiederverwenden), Uniform-/State-Caching.

Import: `import * as E from '../engine/index.js'` (Pfad relativ). Ordner: `src/engine/`.

## Mathe (`math.js`)
- `Vector2`, `Vector3`, `Vector4` – Felder x,y,(z,w). Vector3-Methoden: `set, setScalar, copy, clone, add, sub,
  addScaledVector, multiplyScalar, divideScalar, length, lengthSq, distanceTo, distanceToSquared, normalize,
  lerp, lerpVectors, dot, cross, crossVectors, negate, applyMatrix4, equals, toArray`. (Alle mutierend, `return this`.)
- `Matrix4` (`elements` = Float32Array(16), spaltenweise): `identity, copy, clone, multiply, premultiply,
  multiplyMatrices, makeTranslation, makeRotationX/Y/Z, makeScale, compose(pos, rot, scale), invert, transpose,
  makePerspective(fovDeg, aspect, near, far), makeOrthographic(l, r, t, b, n, f), makeLookAt(eye, target, up),
  getMaxScaleOnAxis`.
- `Color` – intern **linear** (r,g,b Floats). Konstruktor/`set` akzeptiert `0xRRGGBB`, `'#rrggbb'`, `'#rgb'`,
  `'rgb(…)'`, `(r,g,b)` in sRGB bzw. linear über `setLinear(r,g,b)`; `setHSL(h,s,l)`, `lerp(c,t)`, `copy`, `clone`,
  `multiplyScalar`, `getHex()`, `getStyle()`.
- `MathUtils`: `clamp, lerp, damp(a, b, lambda, dt), smoothstep(x, a, b), degToRad, radToDeg, randFloat, randInt, fract, hash(n)`.

## Szene (`scene.js`)
- `Node3D`: `name, position (V3), rotation (V3, Euler in Radiant, Reihenfolge XYZ: M = T·Rx·Ry·Rz·S), scale (V3),
  visible, castShadow, receiveShadow, frustumCulled=true, renderOrder=0, userData, parent, children,
  add(...nodes), remove(...nodes), clear(), traverse(fn), lookAt(x|V3, y, z), updateMatrixWorld(force),
  matrixWorld, getWorldPosition(out), matrixAutoUpdate=true, matrix`.
- `Group extends Node3D`.
- `Mesh(geometry, material) extends Node3D`.
- `InstancedMesh(geometry, material, maxCount)`: `count`, `setTransformAt(i, x,y,z, rx,ry,rz, sx,sy,sz)`,
  `setMatrixAt(i, Matrix4)`, `getMatrixAt(i, out)`, `setColorAt(i, Color)` (multipliziert Material-Farbe),
  `needsUpdate = true` nach Änderungen (lädt nur geänderte Bereiche hoch, wenn möglich), `computeBounds()`.
- `Points(geometry, material)` – Partikel; Attribute `position` (3), optional `color` (3), `size` (1), `alpha` (1).
- `PerspectiveCamera(fov, aspect, near, far)`: `fov, aspect, near, far, up, updateProjectionMatrix(),
  projectionMatrix, viewMatrix, lookAt(...)`, `project(v3)` → NDC (mutiert), `zoom`.
- `Scene extends Node3D`: `background` (Color | null), `fog` (`{ color: Color, near, far }` linear oder
  `{ color, density }` exp2 | null), `ambient` (`{ sky: Color, ground: Color, intensity }` Hemisphäre),
  `env` (analytische Umgebung für Reflexionen/IBL-Ersatz: `{ top: Color, horizon: Color, bottom: Color,
  sunColor: Color, sunSize, intensity }` – Reflexionen spiegeln diesen Himmelsverlauf + Sonnenglanz; Rauheit
  verwischt Richtung Mittelwert), `sun` (`DirectionalLight` | null), `pointLights` (max. 4 `PointLight`).
- `DirectionalLight(color, intensity)`: `direction` (V3 zur Lichtquelle hin, normiert), `castShadow`,
  `shadow: { mapSize: 2048, extent: 24 (halbe Kantenlänge), near, far, center (V3 Weltpunkt), bias, normalBias, radius (PCF) }`.
- `PointLight(color, intensity, distance)` – `position`.

## Geometrie (`geometry.js`, `shapes.js`)
- `Geometry`: `setAttribute(name, Float32Array, itemSize)`, `getAttribute(name)`, `setIndex(Uint16Array|Uint32Array|Array)`,
  `computeVertexNormals()`, `computeBounds()` (→ `boundingSphere {center, radius}`, `boundingBox`), `translate(x,y,z)`,
  `rotateX/Y/Z(a)`, `scale(x,y,z)`, `applyMatrix4(m)`, `clone()`, `toNonIndexed()`, `setColor(Color)` (füllt
  Vertex-Farben), `static merge(list)` (gleiche Attribute), `dispose()`, `needsUpdate` (Attribute neu hochladen).
  Uint32-Indizes nur mit `OES_element_index_uint` (WebGL1) – sonst automatisch in Uint16-Teile splitten oder Fehler melden.
- Generatoren `E.geo.*` (alle mit Normalen + UVs, Ursprung mittig):
  `box(w,h,d, sx=1,sy=1,sz=1)`, `roundedBox(w,h,d, radius, smoothness=3)`, `sphere(r, wSeg=32, hSeg=16, phiStart, phiLen, thetaStart, thetaLen)`,
  `icosphere(r, detail, flat=false)`, `cylinder(rTop, rBottom, h, radial=24, heightSeg=1, openEnded=false, thetaStart, thetaLen)`,
  `cone(r, h, radial)`, `torus(R, tube, radialSeg, tubularSeg, arc=2π)`, `plane(w, d, wSeg, dSeg)` (XZ-Ebene, Normale +Y),
  `planeXY(w, h, wSeg, hSeg)` (Normale +Z), `disc(r, seg)` (XZ), `ring(inner, outer, seg)` (XZ), `capsule(r, len, capSeg, radial)`,
  `lathe(points [[r,y],…], segments, phiStart, phiLen)`, `extrude(shape|shapes, { depth, bevel, bevelSize, bevelThickness, bevelSegments, curveSegments })`
  (Extrusion entlang +Z, mittig), `tube(fn(t)→V3, tubularSeg, radius, radialSeg, closed)`, `octahedron(r)`, `crystal(r, h, sides)`.
- `Shape`: `moveTo, lineTo, quadraticCurveTo, bezierCurveTo, arc(cx, cy, r, a0, a1, ccw), closePath`, `holes: Shape[]`,
  `getPoints(curveSegments)`. Triangulierung: eigenes Ear-Clipping inkl. Löchern (Brücken-Kanten).

## Materialien (`material.js`)
Alle mit: `opacity, transparent, blending ('normal'|'additive'|'multiply'), side ('front'|'back'|'double'),
depthWrite, depthTest, fog=true, noBend=false, vertexColors, visible, polygonOffset (factor/units), alphaTest`.
- `LitMaterial({ color, emissive, emissiveIntensity, roughness, metalness, map, emissiveMap, normalMap, normalScale,
  roughnessMap, envIntensity=1, flatShading, rim: { color, power, intensity } , clearcoat (0..1), sheen (0..1), hooks })`
  Beleuchtung: Lambert-Diffus + GGX-Spekular (Schlick-Fresnel), Hemisphären-Ambient, analytische Umgebungs-Reflexion
  aus `scene.env` (rauheitsabhängig), Sonne mit Schatten (PCF weich), bis 4 Punktlichter, Nebel, Rim-Licht.
  Ausgabe linear HDR (Tonemapping erst im Composite).
- `UnlitMaterial({ color, map, hooks, … })`.
- `PointsMaterial({ color, size (Welt-Einheiten), sizeAttenuation=true, map (optional, sonst weicher runder Sprite),
  blending, softness, … })`.
- `ShaderMaterial({ vertex, fragment, uniforms, defines, … })` – eigene GLSL-ES-1.00-Shader. Engine stellt
  Snippets bereit: `E.glsl.bend` (uniform `uBend` + `vec4 dd_bend(vec4 worldPos)`), `E.glsl.fog`
  (`vec3 applyFog(vec3 col, float depth)` + Uniforms), `E.glsl.common` (hash/noise-Helfer: `hash12`, `noise2`, `noise3`, `fbm3`).
  Standard-Attribute/Uniforms automatisch: `position, normal, uv, color`, `modelMatrix, viewMatrix, projectionMatrix,
  normalMatrix (als mat4), cameraPosition, uTime`.
- **hooks** (für prozedurale/animierte Oberflächen, ohne ganze Shader zu schreiben):
  `{ uniforms: { name: { value } }, vertexHead, vertex, fragmentHead, fragment }`
  - `vertex`: darf `vec3 pos` und `vec3 nrm` (Objektraum, vor Modellmatrix) ändern.
  - `fragment`: darf `vec3 albedo, vec3 emissive, float rough, float metal, float alpha, vec3 N` (Welt-Normale) ändern;
    verfügbar: `vObjPos, vWorldPos, vObjNormal, vUv, vColor, vViewDir, uTime, cameraPosition`.
  - Uniform-Werte: Zahl, `Vector2/3/4`, `Color`, `Texture` – Änderungen an `.value` wirken sofort.
  - Programme werden nach Material-Typ + Defines + Hook-Quelltext gecacht.

## Texturen (`texture.js`)
- `Texture.fromCanvas(canvas, { wrap: 'repeat'|'clamp'|'mirror', filter: 'linear'|'nearest', mipmaps: true,
  anisotropy: 4, srgb: true })`, `Texture.fromData(typedArray, w, h, opts)`, `tex.repeat (V2)`, `tex.offset (V2)`,
  `tex.needsUpdate = true` (Canvas neu hochladen). sRGB-Farbtexturen werden im Shader linearisiert.
  WebGL1: nicht-Zweierpotenzen automatisch clamp/ohne Mipmaps.
- `RenderTarget(w, h, { float, msaa, depth })`.

## Renderer (`renderer.js`, `post.js`)
```
const r = new E.Renderer(canvas, { quality: 'high' })
r.setSize(cssW, cssH, pixelRatio)        // Canvas-Puffer = css × pixelRatio (pixelRatio max 2, dynamisch)
r.setQuality('low'|'medium'|'high'|'ultra')
r.render(scene, camera)                  // Schatten-Pass → Szene (HDR, MSAA) → Bloom → Composite → Canvas
r.post = { exposure, bloomStrength, bloomThreshold, bloomRadius, saturation, contrast, vignette, vignetteColor,
           speed (0..1 Speedlines/radiale Unschärfe), aberration, flashColor, flashAlpha, tint, grain }
r.renderToDataURL(scene, camera, w, h, { transparent: true }) → string   // Offscreen, z. B. Skin-Vorschaubilder
r.compile(scene, camera); r.info = { drawCalls, triangles, programs, textures, geometries }
r.webglVersion (2|1); r.contextLost; r.dispose()
```
- Qualitätsstufen: low (pixelRatio ≤ 0.85, keine Schatten, kein Bloom/MSAA, einfaches Composite), medium (Schatten 1024,
  Bloom halbe Auflösung, kein MSAA), high (Schatten 2048, Bloom, MSAA 4× wenn WebGL2), ultra (pixelRatio bis 2,
  Schatten 4096 oder weichere PCF, MSAA 4×, Bloom volle Qualität).
- HDR-Ziel: WebGL2 + `EXT_color_buffer_float` → RGBA16F; sonst RGBA8 (Bloom-Schwelle angepasst).
  MSAA: WebGL2 `renderbufferStorageMultisample` + `blitFramebuffer`. WebGL1: ohne MSAA, notfalls direkt auf Canvas
  (antialias) ohne Post.
- Bloom: Hell-Pass mit weichem Knie → Downsample-Kette (5–6 Stufen) → Upsample mit Addition (eigene Filter).
- Composite: Exposure, eigene ACES-ähnliche Tonemapping-Kurve, Sättigung/Kontrast/Tint, Vignette, Speedlines/radiale
  Unschärfe zum Rand, chromatische Aberration (Rand), Flash-Overlay, leichtes Dithering gegen Banding, sRGB-Ausgabe.
- Sortierung: Opak nach Programm/Material (vorn nach hinten grob), Transparent hinten nach vorn, `renderOrder` zuerst.
- Frustum-Culling über Bounding-Spheres **mit gebogenem Mittelpunkt** (siehe Bend), damit gekrümmt sichtbare Objekte
  nicht fälschlich verschwinden.
- Schatten: Tiefe aus Sicht der Sonne (orthografisch um `shadow.center`), **ungebogen** (Empfänger nutzen ungebogene
  Weltposition für die Abfrage → konsistent); Tiefe gepackt in RGBA8 (überall lauffähig) oder Depth-Texture wo vorhanden.

## Curved World (`bend.js` in der Engine)
`E.bend = { h: 0, v: -0.0011, refZ: 7.2, start: 5 }` global. Alle Lit/Unlit/Points-Shader (außer `noBend`) biegen
die Weltposition: `d = max(0, (refZ - z) - start); x += h·d²; y += v·d²`. CPU: `E.bendPoint(v3)` (mutiert).
`src/core/bend.js` bleibt als dünne Hülle mit `setBend(h, v)`, `setBendReference(z, start)`, `bendVector(v)`,
`BEND_GLSL` (= `E.glsl.bend`), `installBend()` (No-op) bestehen.

## Demo & Tests
- `src/dev/engine-demo.js`: alle Features sichtbar (PBR-Kugelraster Rauheit×Metall, alle Generatoren, Extrude mit Loch,
  2000 Instanzen, Partikel, Schatten, Bloom mit Emissives, Nebel, Bend, Hook-Beispiel „Lava-Risse“, Transparenz,
  Additiv, Rim-Licht), Umschalter `window.__q('low'|'medium'|'high'|'ultra')`, `window.__webgl1` per URL-Hash `#gl1`.
- `tools/engine-test.mjs`: Node-Tests für Mathe (Matrix-Inverse, compose/Euler, lookAt, Projektion) und
  Triangulierung (Flächensumme, Löcher).
