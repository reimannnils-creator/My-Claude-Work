// Rüstungssets (Helm, Brust, Beine, Stiefel). Eigene Namen und Designs.
// look.helm: {style:'helm'|'hood'|'hat'|'cap'|'crown'|'horns'|'mask'|'band'|'visor'|'antlers', col, col2, crest, mat, em, feather, tip}
// look.chest: {shirt, sleeve, mat, shoulders, shouldersMat, cape, capeEm, robe, plate, plateMat, belt, glow, pack, em}
// look.legs: {pants, mat}  look.boots: {shoes, mat}
// base: {red (0..0.4 Schutzgrad), hp, speed}
// bonus2/bonus4: {desc, v, stat:(S,v)=>{}, onHit/onKill/...}
regSet({ id: 'wanderer', name: 'Wanderkleidung', base: { red: 0.1, hp: 8 },
  pieces: { helm: { name: 'Wanderkappe' }, chest: { name: 'Wanderjacke' }, legs: { name: 'Wanderhose' }, boots: { name: 'Wanderstiefel' } },
  look: { helm: { style: 'cap', col: '#6a4a2a' }, chest: { shirt: '#5a7a4a', sleeve: '#6a8a5a', mat: 'cloth', belt: '#4a3020' }, legs: { pants: '#4a3a2a', mat: 'cloth' }, boots: { shoes: '#3a2a1a', mat: 'leather' } },
  desc: 'Bequem für lange Wege.', bonus4: { desc: '+8% Lauftempo', v: 8, stat: (S, v) => { S.speed *= 1 + v / 100; } } });
regSet({ id: 'ritter', name: 'Ritterrüstung', base: { red: 0.3, hp: 30, speed: -0.05 },
  pieces: { helm: { name: 'Ritterhelm' }, chest: { name: 'Ritterharnisch' }, legs: { name: 'Ritterbeinschienen' }, boots: { name: 'Rittersabatons' } },
  look: { helm: { style: 'helm', col: '#c8ccd4', crest: '#c03030' }, chest: { shirt: '#b8bcc4', sleeve: '#a8acb4', mat: 'plate', shoulders: '#d8dce4', cape: '#3a4a8a' }, legs: { pants: '#9aa0aa', mat: 'plate' }, boots: { shoes: '#8a9098', mat: 'plate' } },
  desc: 'Glänzend und schwer.', bonus2: { desc: '−5% erlittener Schaden', v: 5, stat: (S, v) => { S.red += v / 100; } }, bonus4: { desc: '+15% Nahkampfschaden', v: 15, stat: (S, v) => { S.melee += v / 100; } } });
regSet({ id: 'kundschafter', name: 'Kundschafterkluft', base: { red: 0.14, hp: 10, speed: 0.04 },
  pieces: { helm: { name: 'Kundschafterkapuze' }, chest: { name: 'Kundschafterweste' }, legs: { name: 'Kundschafterhose' }, boots: { name: 'Kundschafterstiefel' } },
  look: { helm: { style: 'hood', col: '#3f6a3a', mat: 'cloth' }, chest: { shirt: '#4f7a4a', sleeve: '#3f6a3a', mat: 'leather', belt: '#5a3a2a', pack: '#6a4a2a' }, legs: { pants: '#3a3a2a', mat: 'leather' }, boots: { shoes: '#4a3020', mat: 'leather' } },
  desc: 'Leise Schritte, scharfe Augen.', bonus2: { desc: '+6 Pfeile', v: 6, stat: (S, v) => { S.ammoMax += v; } }, bonus4: { desc: '+20% Fernkampfschaden', v: 20, stat: (S, v) => { S.ranged += v / 100; } } });
regSet({ id: 'phoenix', name: 'Phönixrüstung', unique: true, base: { red: 0.28, hp: 30 },
  pieces: { helm: { name: 'Phönixkrone', fixed: [{ e: 'feuerfest', v: 40 }] }, chest: { name: 'Phönixharnisch', fixed: [{ e: 'lebenskraft', v: 60 }] }, legs: { name: 'Phönixschienen', fixed: [{ e: 'feuerfest', v: 30 }] }, boots: { name: 'Phönixschritte', fixed: [{ e: 'flink', v: 12 }] } },
  look: { helm: { style: 'crown', col: '#ffb040', em: 0.3, feather: '#ff6030' }, chest: { shirt: '#e06030', sleeve: '#f08040', mat: 'scale', shoulders: '#ffd060', shouldersMat: 'gold', cape: '#ff8030', capeEm: 0.3, glow: '#ffd060' }, legs: { pants: '#a04020', mat: 'scale' }, boots: { shoes: '#ffb040', mat: 'gold' } },
  desc: 'Aus der Asche geboren.', bonus4: { desc: 'Bei tödlichem Treffer: einmal pro Level mit 30% Leben wiederauferstehen', stat: (S) => { S.flags.phoenix = true; } } });
