// Shared 3D helpers for the Minecraft episodes (episode 19 and later): textured box models drawn with an orthographic
// yaw/pitch camera.  Load after mckit.js.  (Episode 18 carries its own copy of the same code.)
//
//   rot3(p, roll, yaw, pitch)        rotate a model point [x,y,z]
//   drawBoxes(ox, oy, T, parts, o)   parts = [{x0,y0,z0,w,h,d, u,v, region?, img?, swingX?, swingZ?}]  (model units = texels, y up, front = +z)
//       o = {img, yaw, pitch, scale, cm, flash, shade}   (ox,oy) = screen position of the model point (0, cm, 0), T = pixels per texel
//       region = [sx,sy,sw,sh] maps that texture rectangle onto every face (item-like parts)
//       faceTex = {front|back|left|right|top: {img, r:[sx,sy,sw,sh]}} per-face texture (a negative sw / sh mirrors); needed for block models
//       swingX = {cy,cz,a} rotates the part about the x axis through (cy,cz); swingZ = {cx,cy,a} about the z axis through (cx,cy)
//       returns {proj(x,y,z) -> [screenX, screenY, depth]} for overlays (tears, mouth ...)
function rot3(p, roll, yaw, pitch) {
  let [x, y, z] = p, c = Math.cos(roll), s = Math.sin(roll); [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(yaw); s = Math.sin(yaw); [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(pitch); s = Math.sin(pitch); [y, z] = [y * c - z * s, y * s + z * c];
  return [x, y, z];
}
function boxFaces(x0, y0, z0, w, h, d, u, v, region) {
  const r = (a, b, c, e) => region || [a, b, c, e];
  return [
    { name: 'front', O: [x0, y0 + h, z0 + d], U: [w, 0, 0], V: [0, -h, 0], r: r(u + d, v + d, w, h), sh: .10 },
    { name: 'back', O: [x0 + w, y0 + h, z0], U: [-w, 0, 0], V: [0, -h, 0], r: r(u + 2 * d + w, v + d, w, h), sh: .32 },
    { name: 'right', O: [x0, y0 + h, z0], U: [0, 0, d], V: [0, -h, 0], r: r(u, v + d, d, h), sh: .22 },
    { name: 'left', O: [x0 + w, y0 + h, z0 + d], U: [0, 0, -d], V: [0, -h, 0], r: r(u + d + w, v + d, d, h), sh: .22 },
    { name: 'top', O: [x0, y0 + h, z0], U: [w, 0, 0], V: [0, 0, d], r: r(u + d, v, w, d), sh: 0 },
  ];
}
function drawBoxes(ox, oy, T, parts, o) {
  const yaw = rad(o.yaw ?? -35), pitch = rad(o.pitch ?? 12), k = o.scale ?? 1, cm = o.cm ?? 0, roll = o.roll ?? 0;
  const faces = [];
  const place = (p, part) => {
    let [x, y, z] = p;
    if (part.swingX) { const { cy, cz, a } = part.swingX, c = Math.cos(a), s = Math.sin(a), yy = y - cy, zz = z - cz; y = cy + yy * c - zz * s; z = cz + yy * s + zz * c; }
    if (part.swingZ) { const { cx, cy, a } = part.swingZ, c = Math.cos(a), s = Math.sin(a), xx = x - cx, yy = y - cy; x = cx + xx * c - yy * s; y = cy + xx * s + yy * c; }
    if (part.swingZ2) { const { cx, cy, a } = part.swingZ2, c = Math.cos(a), s = Math.sin(a), xx = x - cx, yy = y - cy; x = cx + xx * c - yy * s; y = cy + xx * s + yy * c; }   // second rotation (wing tip after wing)
    return rot3([x * k, y * k, z * k], roll, yaw, pitch);
  };
  for (const part of parts) {
    for (const f of boxFaces(part.x0, part.y0, part.z0, part.w, part.h, part.d, part.u || 0, part.v || 0, part.region)) {
      const ft = part.faceTex && part.faceTex[f.name]; if (ft) { f.r = ft.r; f.img = ft.img; }
      const P = place(f.O, part), PU = place(f.O.map((q, i) => q + f.U[i]), part), PV = place(f.O.map((q, i) => q + f.V[i]), part);
      const U = PU.map((q, i) => q - P[i]), V = PV.map((q, i) => q - P[i]);
      if (U[0] * V[1] - U[1] * V[0] > 0) continue;           // mirrored = seen from behind
      faces.push({ P, U, V, f, part, z: P[2] + (U[2] + V[2]) / 2 });
    }
  }
  faces.sort((a, b) => a.z - b.z);
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.lineJoin = 'round';
  for (const { P, U, V, f, part } of faces) {
    let [sx, sy, sw, sh] = f.r; const px = ox + P[0] * T, py = oy - (P[1] - cm * k) * T, ux = U[0] * T, uy = -U[1] * T, vx = V[0] * T, vy = -V[1] * T;
    let fu = 1, fv = 1; if (sw < 0) { sw = -sw; sx -= sw; fu = -1; } if (sh < 0) { sh = -sh; sy -= sh; fv = -1; }   // mirrored uv
    ctx.save(); ctx.transform(fu * ux / sw, fu * uy / sw, fv * vx / sh, fv * vy / sh, px + (fu < 0 ? ux : 0) + (fv < 0 ? vx : 0), py + (fu < 0 ? uy : 0) + (fv < 0 ? vy : 0));
    ctx.drawImage(f.img || part.img || o.img, sx, sy, sw, sh, 0, 0, sw, sh);
    if (f.sh && o.shade !== false) { ctx.fillStyle = `rgba(20,0,40,${f.sh})`; ctx.fillRect(0, 0, sw, sh); }
    if (o.flash) { ctx.fillStyle = `rgba(255,255,255,${o.flash})`; ctx.fillRect(0, 0, sw, sh); }
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + ux, py + uy); ctx.lineTo(px + ux + vx, py + uy + vy); ctx.lineTo(px + vx, py + vy); ctx.closePath();
    ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(2, T * (o.outline ?? .34)); ctx.stroke();
  }
  ctx.restore();
  return { proj: (x, y, z) => { const p = rot3([x * k, y * k, z * k], roll, yaw, pitch); return [ox + p[0] * T, oy - (p[1] - cm * k) * T, p[2]]; } };
}
