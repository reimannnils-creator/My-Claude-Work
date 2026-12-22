// .mcstructure (little-endian NBT) -> { size, palette, blocks: Int32Array, entities }
export function readNBT(u8) {
  const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), td = new TextDecoder(); let o = 0;
  const str = () => { const n = d.getUint16(o, true); o += 2; const s = td.decode(u8.subarray(o, o + n)); o += n; return s; };
  const val = t => {
    switch (t) {
      case 1: return d.getInt8(o++); case 2: o += 2; return d.getInt16(o - 2, true); case 3: o += 4; return d.getInt32(o - 4, true);
      case 4: o += 8; return Number(d.getBigInt64(o - 8, true)); case 5: o += 4; return d.getFloat32(o - 4, true); case 6: o += 8; return d.getFloat64(o - 8, true);
      case 7: { const n = d.getInt32(o, true); o += 4 + n; return u8.subarray(o - n, o); } case 8: return str();
      case 9: { const e = u8[o++], n = d.getInt32(o, true); o += 4; if (n < 0 || n > 5e7) throw new Error('NBT-Liste beschädigt'); const a = new Array(n); for (let i = 0; i < n; i++) a[i] = val(e); return a; }
      case 10: { const r = {}; for (let e; (e = u8[o++]) !== 0;) { if (e === undefined) throw new Error('NBT abgeschnitten'); const k = str(); r[k] = val(e); } return r; }
      case 11: { const n = d.getInt32(o, true); o += 4; const a = []; for (let i = 0; i < n; i++, o += 4) a.push(d.getInt32(o, true)); return a; }
      case 12: { const n = d.getInt32(o, true); o += 4 + 8 * n; return []; }
      default: throw new Error(`Unbekannter NBT-Typ ${t}`);
    }
  };
  const t = u8[o++]; str(); return val(t);
}
export function readStructure(u8) {
  const n = readNBT(u8), [sx, sy, sz] = n.size, s = n.structure, pal = s.palette?.default || {};
  const extra = pal.block_position_data || {};
  return { nbt: (x, y, z) => extra[x * sy * sz + y * sz + z]?.block_entity_data, size: [sx, sy, sz], palette: (pal.block_palette || []).map(b => ({ id: b.name, states: b.states || {} })), layers: s.block_indices || [[]],
    entities: (s.entities || []).map(e => ({ id: e.identifier, pos: (e.Pos || [0, 0, 0]).map((v, i) => v - (n.structure_world_origin?.[i] || 0)), yaw: e.Rotation?.[0] || 0, query: { variant: e.Variant ?? 0, mark_variant: e.MarkVariant ?? 0, skin_id: e.SkinID ?? 0, is_baby: e.IsBaby ? 1 : 0, is_sitting: e.Sitting ? 1 : 0 } })),
    at(x, y, z, l = 0) { return x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz ? -1 : this.layers[l]?.[x * sy * sz + y * sz + z] ?? -1; } };
}
