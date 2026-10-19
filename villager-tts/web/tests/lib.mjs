// Tiny test harness: collects OK/FAIL lines, supports numeric comparison helpers.

export class Report {
  constructor(label = "") {
    this.label = label;
    this.passed = 0;
    this.failed = 0;
    this.failures = [];
  }

  /** Record one result line. `info` is printed after the verdict. */
  check(name, ok, info = "") {
    if (ok) this.passed++;
    else {
      this.failed++;
      this.failures.push(name);
    }
    console.log(`${ok ? "OK  " : "FAIL"} ${name}${info ? "  " + info : ""}`);
    return ok;
  }

  /** Run `fn` as one test; exceptions are failures. */
  test(name, fn) {
    try {
      const r = fn();
      if (r && typeof r.then === "function") throw new Error("test() ist synchron; await verwenden: testAsync");
      if (r === undefined || r === true) return this.check(name, true);
      if (r === false) return this.check(name, false);
      return this.check(name, r.ok, r.info);
    } catch (e) {
      return this.check(name, false, `Ausnahme: ${e && e.message ? e.message : e}`);
    }
  }

  async testAsync(name, fn) {
    try {
      const r = await fn();
      if (r === undefined || r === true) return this.check(name, true);
      if (r === false) return this.check(name, false);
      return this.check(name, r.ok, r.info);
    } catch (e) {
      return this.check(name, false, `Ausnahme: ${e && e.message ? e.message : e}`);
    }
  }
}

/** Max absolute difference of two equally long numeric sequences (Infinity if lengths differ). */
export function maxAbsDiff(a, b) {
  if (a.length !== b.length) return Infinity;
  let m = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    if (!(d <= m)) m = Number.isNaN(d) ? Infinity : d;
  }
  return m;
}

/**
 * Deep comparison of JSON-like values: numbers within `tol` (absolute), everything else exact.
 * Returns null when equal, otherwise a description of the first difference.
 */
export function deepDiff(a, b, tol, path = "") {
  if (typeof a === "number" && typeof b === "number") {
    if (a === b) return null;
    return Math.abs(a - b) <= tol ? null : `${path}: ${a} != ${b}`;
  }
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    return a === b ? null : `${path}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return `${path}: Array/Objekt`;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return `${path}: Länge ${a.length} != ${b.length}`;
    for (let i = 0; i < a.length; i++) {
      const d = deepDiff(a[i], b[i], tol, `${path}[${i}]`);
      if (d) return d;
    }
    return null;
  }
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  if (ka.join() !== kb.join()) return `${path}: Schlüssel ${ka.join()} != ${kb.join()}`;
  for (const k of ka) {
    const d = deepDiff(a[k], b[k], tol, `${path}.${k}`);
    if (d) return d;
  }
  return null;
}

export const fmt = (x, d = 4) => (Number.isFinite(x) ? x.toPrecision(d) : String(x));
