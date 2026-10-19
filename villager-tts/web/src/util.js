// Deterministic pseudo-randomness and the few Python/numpy semantics the port must reproduce
// exactly (banker's rounding, floored modulo, compensated sum).

const textEncoder = new TextEncoder();

/**
 * Stable 32-bit hash of `parts` (FNV-1a followed by the murmur3 finaliser) over the UTF-8 bytes
 * of the parts joined with U+001F. Only strings and integers may be hashed, never floats.
 */
export function hash32(...parts) {
  let h = 0x811c9dc5;
  const bytes = textEncoder.encode(parts.map(String).join("\x1f"));
  for (let i = 0; i < bytes.length; i++) {
    h = Math.imul(h ^ bytes[i], 0x01000193) >>> 0;
  }
  h = (h ^ (h >>> 16)) >>> 0;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h;
}

/** Stable hash mapped to [0, 1). */
export function hash01(...parts) {
  return hash32(...parts) / 4294967296.0;
}

/** Stable hash mapped to [-1, 1). */
export function hash_pm(...parts) {
  return 2.0 * hash01(...parts) - 1.0;
}

/** Python's round(): halves go to the even neighbour (Math.round rounds them up). */
export function roundHalfEven(x) {
  const f = Math.floor(x);
  const d = x - f;
  if (d < 0.5) return f;
  if (d > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

/** Python's `%` (result has the sign of the divisor), for numbers. */
export function pyMod(a, b) {
  const r = a % b;
  return r !== 0 && (r < 0) !== (b < 0) ? r + b : r;
}

/**
 * Python's sum() of floats (CPython >= 3.12 uses Neumaier compensated summation), so that
 * values like the track length agree with the reference to the last bit.
 */
export function pySum(values) {
  let s = 0.0;
  let c = 0.0;
  for (const x of values) {
    const t = s + x;
    if (Math.abs(s) >= Math.abs(x)) c += (s - t) + x;
    else c += (x - t) + s;
    s = t;
  }
  if (c !== 0 && Number.isFinite(c)) s += c;
  return s;
}

/** Run a generator to completion and return its result (the synchronous driver of the *Steps generators). */
export function drain(gen) {
  for (;;) {
    const r = gen.next();
    if (r.done) return r.value;
  }
}

/** Object.hasOwn (Safari < 15.4 lacks it). */
export function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

export function clip(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

/** Python's str.isspace() set, spelled out because JS `\s` differs (\x1c-\x1f, \x85, ﻿). */
export const PY_WS =
  "\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";

// ------------------------------------------------------------------ seedable generator
/**
 * xoshiro128** seeded through splitmix32. The noise in `synth.render` only needs to be
 * statistically right (it cannot be bit-identical to numpy's PCG64), but it must be repeatable.
 */
export class Rng {
  constructor(seed = 0) {
    let x = seed >>> 0;
    const next = () => {
      x = (x + 0x9e3779b9) >>> 0;
      let z = x;
      z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
      z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
      return (z ^ (z >>> 16)) >>> 0;
    };
    this.s0 = next();
    this.s1 = next();
    this.s2 = next();
    this.s3 = next();
    if ((this.s0 | this.s1 | this.s2 | this.s3) === 0) this.s0 = 1;
    this._spare = null;
  }

  /** Next raw 32-bit unsigned integer. */
  u32() {
    const s1 = this.s1;
    let r = Math.imul(s1, 5);
    r = ((r << 7) | (r >>> 25)) >>> 0;
    const result = Math.imul(r, 9) >>> 0;
    const t = s1 << 9;
    this.s2 ^= this.s0;
    this.s3 ^= s1;
    this.s1 ^= this.s2;
    this.s0 ^= this.s3;
    this.s2 ^= t;
    this.s3 = (this.s3 << 11) | (this.s3 >>> 21);
    return result;
  }

  /** Uniform in [0, 1). */
  random() {
    return this.u32() / 4294967296.0;
  }

  /** Standard normal (Box-Muller, both values of a pair are used). */
  normal() {
    if (this._spare !== null) {
      const v = this._spare;
      this._spare = null;
      return v;
    }
    const u1 = (this.u32() + 0.5) / 4294967296.0;
    const u2 = this.u32() / 4294967296.0;
    const r = Math.sqrt(-2.0 * Math.log(u1));
    const a = 2.0 * Math.PI * u2;
    this._spare = r * Math.sin(a);
    return r * Math.cos(a);
  }

  /** Array of `n` standard normals (like `rng.standard_normal(n)`). */
  standardNormal(n) {
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = this.normal();
    return out;
  }
}
