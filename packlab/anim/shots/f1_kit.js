// What the shots of the long films share.
export * from '../index.js';
export { gentleman, E, suit } from '../parts/people.js';
export { FrameWall, bushes, place, toss } from '../parts/framewall.js';
export { iso } from '../parts/scroll.js';
export { hud, HUD, board3d, handbook, words } from '../parts/props.js';
export { LOOT, MOBS } from '../parts/lists.js';
import { draw } from '../index.js';
export const moonface = () => draw(8, 8, x => { x.fillStyle = '#dfeaff'; x.fillRect(0, 0, 8, 8); x.fillStyle = '#b3c6ee'; for (const r of [[1, 1, 2, 2], [5, 1, 2, 1], [4, 4, 2, 2], [1, 5, 2, 1], [6, 6, 1, 1], [3, 3, 1, 1]]) x.fillRect(...r); });
