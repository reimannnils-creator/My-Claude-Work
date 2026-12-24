// Long film 1, complete: the wall of frames, the ring book, the night by the lake, the wings.
import { reel } from '../reel.js'; import wall from '../shots/f1_wall.js'; import book from '../shots/f1_book.js'; import trident from '../shots/f1_trident.js'; import wings from '../shots/f1_wings.js';
export default reel([{ at: 0, scene: wall }, { at: 7.13, scene: book }, { at: 15.93, scene: trident }, { at: 29.27, scene: wings }], { title: 'Kurzfilm 1: Drops', dur: 29.65 });
