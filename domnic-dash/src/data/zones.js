// Zonen (eigene Welten). Reihenfolge = Reihenfolge im Lauf (zyklisch).
// Die Optik baut src/world/ anhand der id. music = Track-Id für src/audio.
export const ZONES = [
  { id: 'sunreef', name: 'Sonnenriff',       subtitle: 'Türkise Lagune, weiße Sandsteinbrücken', music: 'sunreef', ui: ['#21d4fd', '#ffd36e'] },
  { id: 'crystal', name: 'Kristallschlucht', subtitle: 'Violette Dämmerung, leuchtende Kristalle', music: 'crystal', ui: ['#8b5cff', '#ff7ad9'] },
  { id: 'neon',    name: 'Neon-Boulevard',   subtitle: 'Nachtstadt in Neonlicht',                 music: 'neon',    ui: ['#ff2fd0', '#2ff3ff'] },
  { id: 'ember',   name: 'Glutwerk',         subtitle: 'Fabrik über einem Lavasee',               music: 'ember',   ui: ['#ff5a1f', '#ffc23a'] },
  { id: 'cloud',   name: 'Wolkenhain',       subtitle: 'Schwebende Inseln über den Wolken',       music: 'cloud',   ui: ['#9be7ff', '#ffb8e1'] },
  { id: 'frost',   name: 'Frostgipfel',      subtitle: 'Eisgrate unter Polarlicht',               music: 'frost',   ui: ['#7fd6ff', '#7dffb2'] },
];
export const ZONE_BY_ID = Object.fromEntries(ZONES.map((z) => [z.id, z]));
