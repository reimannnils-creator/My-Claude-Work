// Domnic Dash – Kugel/Charakter + Skins + Vorschaubilder (Besitzer: KUGEL). API siehe ARCHITECTURE.md:
//   createBall(skinId) → { object3d, setSkin(id), update(dt, st), dispose() }
//   renderSkinThumbnails(renderer, ids, size = 256) → Promise<Map<id, dataURL>>
// Zusätzlich (optional): ballRadius(shrink), SKIN_ART (Akzentfarben je Skin), ball.warmup(renderer, scene, camera)
export { createBall, ballRadius, SKIN_ART } from './ball.js';
export { renderSkinThumbnails } from './thumbs.js';
