// Smaller copies of block textures for the distance, like the game keeps them. Holes stay as large as they are and take no black into the picture.
const HOLE = .5; // below this a texel is not drawn (cut-out materials)
/** t: {w, h, data}; frames: pictures below each other; cut: alpha means holes; dark: what lies behind the holes is seen in the shade (leaves). Returns the levels below the full size. */
export function mips(t, { frames = 1, cut = false, dark = 1 } = {}) {
  const fh = t.h / frames, n = Math.min(4, Math.log2(Math.min(t.w, fh))); if (!Number.isInteger(Math.log2(t.w)) || !Number.isInteger(Math.log2(fh)) || n < 1) return [];
  const N = t.w * t.h, a = new Float32Array(N * 4); let open = 0; for (let i = 0; i < N * 4; i++) a[i] = t.data[i] / 255; for (let i = 3; i < N * 4; i += 4) if (a[i] >= HOLE) open++; const share = open / N, out = [];
  if (cut) for (let i = 0; i < N * 4; i += 4) for (let k = 0; k < 3; k++) a[i + k] *= a[i + 3]; // colour counts by how much of it is there
  let w = t.w, h = t.h, A = a; while (out.length < n) {
    const W = w >> 1, H = h >> 1, B = new Float32Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 4; k++) B[(y * W + x) * 4 + k] = (A[(y * 2 * w + x * 2) * 4 + k] + A[(y * 2 * w + x * 2 + 1) * 4 + k] + A[((y * 2 + 1) * w + x * 2) * 4 + k] + A[((y * 2 + 1) * w + x * 2 + 1) * 4 + k]) / 4;
    let s = 1; if (cut && share > 0 && share < 1) { const l = []; for (let i = 3; i < B.length; i += 4) l.push(B[i]); l.sort((p, q) => q - p); const at = Math.min(l.length - 1, Math.max(0, Math.round(share * l.length) - 1)); let edge = l[at]; const up = l.indexOf(edge), down = l.lastIndexOf(edge); if (up > 0 && at + 1 - up < down - at) edge = l[up - 1]; s = HOLE / Math.max(edge, 1e-3) * 1.001; }
    const d = new Uint8Array(W * H * 4); for (let i = 0; i < d.length; i += 4) { const al = B[i + 3], m = cut ? (al > 1e-4 ? (1 - (1 - dark) * (1 - al)) / al : 0) : 1; for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, B[i + k] * m * 255 + .5); d[i + 3] = Math.min(255, al * s * 255 + .5); }
    out.push({ w: W, h: H, data: d }); A = B; w = W; h = H;
  }
  return out;
}
