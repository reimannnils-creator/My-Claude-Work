// Ersatz für Node-Module in der Browser-/iOS-Fassung
export const randomBytes = n => ({ toString: () => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('') });
export const isIPv6 = h => h.includes(':'); export const isIP = h => h.includes(':') ? 6 : /^\d+\.\d+\.\d+\.\d+$/.test(h) ? 4 : 0;
// Namensauflösung gibt es hier nicht; IP-Adressen und lokale Namen sperrt die native Schicht zusätzlich selbst
export const lookup = async () => [{ address: '192.0.2.1' }];
export const PY_LIMITS = { lines: 50, cols: 100, seconds: 10, memMB: 768 }; export const runPython = async () => { throw new Error('Python gibt es hier nicht.'); };
export default { randomBytes, isIPv6, isIP, lookup };
