// Minimaler Event-Bus. Alle Module kommunizieren über diese Instanz.
const handlers = new Map();
export const bus = {
  on(name, fn) {
    if (!handlers.has(name)) handlers.set(name, new Set());
    handlers.get(name).add(fn);
    return () => bus.off(name, fn);
  },
  off(name, fn) { handlers.get(name)?.delete(fn); },
  once(name, fn) { const off = bus.on(name, (p) => { off(); fn(p); }); return off; },
  emit(name, payload) {
    const set = handlers.get(name);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(payload); } catch (e) { console.error(`[bus] Fehler in Handler für "${name}":`, e); }
    }
  },
};
