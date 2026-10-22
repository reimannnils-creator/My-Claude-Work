// Look development: presence shapes and the caption/HUD on a dark background.
V.register(["verse1","pre1","chorus1","verse2"], { draw(ctx, f) {
  V.background(ctx, f.pal.bg0, f.pal.bg1);
  const t = f.t, shapes = ["sphere", "torus", "cube", "helix", "plane", "ring"];
  for (let i = 0; i < 6; i++) V.Presence.draw(ctx, { x: 200 + (i % 3) * 760 * 0.5 + 280, y: 260 + Math.floor(i / 3) * 400, r: 150, t, shape: shapes[i], energy: f.a.rms, speak: f.a.vox, kick: f.kick, spec: f.spec, halo: i === 0 ? 1 : 0 });
  V.Presence.draw(ctx, { x: 1500, y: 300, r: 200, t, shape: "block", to: "sphere", k: (t % 6) / 6, speak: f.a.vox, kick: f.kick, halo: 1, glow: 1, spec: f.spec });
  V.Presence.draw(ctx, { x: 1500, y: 760, r: 220, t, shape: "pixels", to: "sphere", k: 0, flat: 1, energy: 0.1, dot: 1.2 });
}});
