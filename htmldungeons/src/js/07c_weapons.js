// Waffenmodelle (Handkoordinaten) – Boxen oder echte Meshes (mx).

// ---------- Waffen (in Handkoordinaten: Griff am Ursprung, Klinge entlang +Z) ----------
// Erweiterbar: WEAPON_MODELS[kind] = (col) => [bx(...)|mx(...), ...] überschreibt eine Art komplett (Register für andere Pakete).
// Standard: echte Meshes aus 12c_mesh_weapons*.js (weaponMeshParts). col: {metal, wood, acc, glow, em, variant, id}.
// ICON_PAINT[kind] = (P) => {...} (P: px, line, rect, col, metal, wood, acc, glow, dark)
const WEAPON_MODELS = {};
const ICON_PAINT = {};
function weaponBoxes(kind, col = {}) {
  if (WEAPON_MODELS[kind]) return WEAPON_MODELS[kind](col);
  if (typeof weaponMeshParts === 'function') {
    try { const parts = weaponMeshParts(kind, col); if (parts && parts.length) return parts; } catch (e) { console.warn('Waffenmodell ' + kind + ': ' + e.message); }
  }
  return weaponBoxesLegacy(kind, col);
}
// Drehung der Waffe in der Hand beim Zielen (Bogen/Armbrust): Sehne/Schaft zeigen dann richtig nach vorn.
function weaponAimRot(kind) { return kind === 'bogen' || kind === 'langbogen' || kind === 'armbrust' ? [Math.PI / 2, 0, 0] : [0, 0, 0]; }
// Alte Boxmodelle (Rückfall, falls die Mesh-Waffen fehlen)
function weaponBoxesLegacy(kind, col = {}) {
  const metal = col.metal || '#cfd6de', wood = col.wood || '#6b4a2b', acc = col.acc || '#e0b040', em = col.em || 0, glow = col.glow || metal;
  switch (kind) {
    case 'schwert': return [bx([0, 0, 0], [0.09, 0.09, 0.28], wood), bx([0, 0, 0.17], [0.34, 0.08, 0.07], acc), bx([0, 0, 0.62], [0.12, 0.05, 0.84], metal, em), bx([0, 0, 1.06], [0.08, 0.05, 0.1], metal, em)];
    case 'axt': return [bx([0, 0, 0.3], [0.08, 0.08, 1.0], wood), bx([0.16, 0, 0.72], [0.3, 0.06, 0.34], metal, em), bx([0.3, 0, 0.72], [0.06, 0.06, 0.46], glow, em)];
    case 'hammer': return [bx([0, 0, 0.35], [0.09, 0.09, 1.1], wood), bx([0, 0, 0.95], [0.46, 0.34, 0.3], metal, em), bx([0, 0, 0.95], [0.5, 0.12, 0.12], acc, em)];
    case 'dolche': return [bx([0, 0, 0], [0.07, 0.07, 0.18], wood), bx([0, 0, 0.1], [0.18, 0.06, 0.05], acc), bx([0, 0, 0.36], [0.08, 0.04, 0.44], metal, em)];
    case 'speer': return [bx([0, 0, 0.5], [0.07, 0.07, 1.9], wood), bx([0, 0, 1.55], [0.14, 0.05, 0.3], metal, em), bx([0, 0, 1.36], [0.18, 0.06, 0.06], acc)];
    case 'sense': return [bx([0, 0, 0.45], [0.07, 0.07, 1.6], wood), bx([-0.3, 0, 1.2], [0.62, 0.05, 0.12], metal, em), bx([-0.62, 0, 1.08], [0.1, 0.05, 0.22], metal, em)];
    case 'stab': return [bx([0, 0, 0.45], [0.08, 0.08, 1.5], wood), bx([0, 0, 1.25], [0.22, 0.22, 0.22], glow, 1.2 + em), bx([0, 0, 1.08], [0.16, 0.16, 0.08], acc)];
    case 'klauen': return [bx([0, 0, 0.05], [0.16, 0.12, 0.2], metal), bx([-0.06, 0, 0.3], [0.03, 0.03, 0.34], glow, em), bx([0.06, 0, 0.3], [0.03, 0.03, 0.34], glow, em), bx([0, 0, 0.32], [0.03, 0.03, 0.38], glow, em)];
    case 'bogen': return [bx([0, 0, 0], [0.06, 0.06, 0.16], wood), bx([0, 0.32, 0.06], [0.06, 0.5, 0.06], wood), bx([0, -0.32, 0.06], [0.06, 0.5, 0.06], wood), bx([0, 0.58, 0.14], [0.05, 0.12, 0.05], acc), bx([0, -0.58, 0.14], [0.05, 0.12, 0.05], acc), bx([0, 0, -0.12], [0.02, 1.2, 0.02], '#eeeeee', em)];
    case 'armbrust': return [bx([0, 0, 0.2], [0.1, 0.1, 0.6], wood), bx([0, 0, 0.45], [0.7, 0.06, 0.08], metal), bx([0, 0.04, 0.3], [0.03, 0.03, 0.5], '#dddddd', em)];
    case 'langbogen': return [bx([0, 0, 0], [0.06, 0.06, 0.18], wood), bx([0, 0.45, 0.08], [0.06, 0.7, 0.06], wood), bx([0, -0.45, 0.08], [0.06, 0.7, 0.06], wood), bx([0, 0, -0.1], [0.02, 1.7, 0.02], '#eeeeee', em)];
    case 'schild': return [bx([0, 0, 0.05], [0.55, 0.65, 0.08], wood), bx([0, 0, 0.1], [0.2, 0.2, 0.06], metal)];
    case 'fackel': return [bx([0, 0, 0.25], [0.08, 0.08, 0.5], wood), bx([0, 0, 0.55], [0.14, 0.14, 0.14], '#ffb040', 1.6)];
    case 'keule': return [bx([0, 0, 0.3], [0.1, 0.1, 0.8], wood), bx([0, 0, 0.72], [0.24, 0.24, 0.34], wood)];
    default: return [bx([0, 0, 0.4], [0.1, 0.1, 0.8], metal)];
  }
}
