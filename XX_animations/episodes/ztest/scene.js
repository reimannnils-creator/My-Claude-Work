
let TER = null;
function setup() {
  if (VG.ready) return;
  VG.init(VG.collect([W3.grassTop(), W3.grassSide(), W3.pigAtlas()]));
  TER = VG.terrain({ top: IMG.grass_top, side: W3.grassSide(), dirt: IMG.dirt, tint: [.47, .75, .35], radius: 36, clear: 7 });
}
function draw(t) {
  ctx.imageSmoothingEnabled = false; setup();
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5aa9ff'); g.addColorStop(.55, '#bfe0ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const cam = { pos: [Math.sin(t * .3) * 2, 2.4, -3], yaw: Math.sin(t * .3) * .12, pitch: .14, fov: 62 };
  VG.begin(cam, undefined, [30, 70]);
  VG.draw(TER.mesh, 'terrain');
  VG.draw(VG.parts(W3.snowGolem({ pumpkin: true, arm: .7 }), { x: 1.4, y: 1, z: 5, yaw: Math.PI + .3 }));
  VG.draw(VG.parts(W3.creeper({ swing: Math.sin(t * 8) * .5 }), { x: -1.2, y: 1, z: 4.5, yaw: Math.PI - .4 }));
  VG.draw(VG.parts(W3.pig({ antlers: true }), { x: 0.2, y: 1, z: 8, yaw: Math.PI + .6 }));
  VG.blit();
  const p0 = VG.proj(-2.2, 1, 3), p1 = VG.proj(-2.2, 2.8, 3), s = (p0[1] - p1[1]) / 250;
  whiteStick({ x: p0[0], y: p0[1] - 48 * s, s, dir: 1, faceColor: '#111', pose: { lean: 0, armF: [40, 30], armB: [-30, 20], legF: [6, 0], legB: [-6, 0] }, face: { eyes: 'happy', mouth: 'big' } });
}
