// Rüstungssets (Helm, Brust, Beine, Stiefel). Eigene Namen und Designs. 10 Sets, davon 3 einzigartig.
// look.helm: {style:'helm'|'hood'|'hat'|'cap'|'crown'|'horns'|'mask'|'band'|'visor'|'antlers'|'turban'|'federhut'|'kranz'|'tiara'|'muetze'|'fluegel'|'schaedel'|'kapuzenhelm', col, col2, crest, mat, em, feather, tip}
// look.chest: {shirt, sleeve, mat, shoulders, shouldersMat, cape, capeEm, robe, plate, plateMat, belt, glow, pack, em}
// look.legs: {pants, mat}  look.boots: {shoes, mat}
// base: {red (0..0.4 Schutzgrad), hp, speed}   pool: erlaubte Zufallseffekte (sonst alle passenden)
// bonus2/bonus4: {desc, v, stat:(S,v)=>{}, onHit/onKill/...}
// Reihenfolge nach Macht: Wanderkleidung (Anfang) < Kundschafter/Schurke/Magier < Ritter/Frostjäger/Moordruide < Einzigartige.

regSet({ id: 'wanderer', name: 'Wanderkleidung', weight: 3, tags: ['bewegung'], base: { red: 0.1, hp: 8 },
  pieces: { helm: { name: 'Wanderkappe' }, chest: { name: 'Wanderjacke' }, legs: { name: 'Wanderhose' }, boots: { name: 'Wanderstiefel' } },
  look: { helm: { style: 'cap', col: '#6a4a2a' }, chest: { shirt: '#5a7a4a', sleeve: '#6a8a5a', mat: 'cloth', belt: '#4a3020', pack: '#7a5a3a' }, legs: { pants: '#4a3a2a', mat: 'cloth' }, boots: { shoes: '#3a2a1a', mat: 'leather' } },
  desc: 'Bequem für lange Wege.', bonus4: { desc: '+8% Lauftempo', v: 8, stat: (S, v) => { S.speed *= 1 + v / 100; } } });

regSet({ id: 'kundschafter', name: 'Kundschafterkluft', weight: 2, tags: ['jaeger', 'bewegung'], base: { red: 0.14, hp: 10, speed: 0.04 },
  pool: ['praezision', 'schnellladen', 'flink', 'akrobat', 'ausweichen', 'rollheilung', 'lebenskraft', 'schutz', 'essenzfluss'],
  pieces: { helm: { name: 'Kundschafterkapuze' }, chest: { name: 'Kundschafterweste' }, legs: { name: 'Kundschafterhose' }, boots: { name: 'Kundschafterstiefel' } },
  look: { helm: { style: 'hood', col: '#3f6a3a', col2: '#2a4a28', mat: 'cloth' }, chest: { shirt: '#4f7a4a', sleeve: '#3f6a3a', mat: 'leather', belt: '#5a3a2a', pack: '#6a4a2a' }, legs: { pants: '#3a3a2a', mat: 'leather' }, boots: { shoes: '#4a3020', mat: 'leather' } },
  desc: 'Leise Schritte, scharfe Augen.', bonus2: { desc: '+6 Pfeile', v: 6, stat: (S, v) => { S.ammoMax += v; } }, bonus4: { desc: '+20% Fernkampfschaden', v: 20, stat: (S, v) => { S.ranged += v / 100; } } });

regSet({ id: 'schurke', name: 'Nachtpirscher', weight: 1.6, tags: ['schatten'], base: { red: 0.12, hp: 8, speed: 0.06 },
  pool: ['kritisch', 'ausweichen', 'akrobat', 'flink', 'henker', 'rollheilung', 'schutz', 'essenzfluss'],
  pieces: { helm: { name: 'Nachtmaske' }, chest: { name: 'Nachtwams' }, legs: { name: 'Nachthose' }, boots: { name: 'Schleichstiefel' } },
  look: { helm: { style: 'mask', col: '#2e2840', col2: '#8a60d0', mat: 'cloth' }, chest: { shirt: '#322a46', sleeve: '#2a2438', mat: 'leather', belt: '#7a50b0', shoulders: '#3e3458', shouldersMat: 'leather', cape: '#241e34' }, legs: { pants: '#2a2438', mat: 'leather' }, boots: { shoes: '#1e1a2a', mat: 'leather' } },
  desc: 'Wer dich sieht, hat schon verloren.', bonus2: { desc: '+8% kritische Trefferchance', v: 8, stat: (S, v) => { S.crit += v / 100; } }, bonus4: { desc: '+12% Ausweichen und +10% kritischer Schaden', v: 12, stat: (S, v) => { S.evade += v / 100; S.critMult += 0.1; } } });

regSet({ id: 'magier', name: 'Sternenweber-Gewand', weight: 1.6, tags: ['magie'], base: { red: 0.08, hp: 12 },
  pool: ['abklingen', 'essenzfluss', 'lebenskraft', 'schutz', 'rollheilung', 'feuerfest', 'flink'],
  pieces: { helm: { name: 'Sternenhut' }, chest: { name: 'Sternenrobe' }, legs: { name: 'Sternenbeinkleid' }, boots: { name: 'Sternenschuhe' } },
  look: { helm: { style: 'hat', col: '#2e3a8a', col2: '#e0c060', mat: 'robe' }, chest: { shirt: '#3a4aa0', sleeve: '#2e3a8a', mat: 'robe', robe: '#33409a', belt: '#e0c060', cape: '#232c70', capeEm: 0.1, glow: '#9fc0ff' }, legs: { pants: '#2a3278', mat: 'robe' }, boots: { shoes: '#6a4a2a', mat: 'leather' } },
  desc: 'Gewebt aus Nachtblau und Sternenstaub.', bonus2: { desc: '−10% Artefakt-Abklingzeit', v: 10, stat: (S, v) => { S.cd += v / 100; } }, bonus4: { desc: '+25% Artefaktschaden und +25% Essenzgewinn', v: 25, stat: (S, v) => { S.artifact += v / 100; S.essGain += v / 100; } } });

regSet({ id: 'ritter', name: 'Ritterrüstung', weight: 1.4, tags: ['krieger', 'schutz'], base: { red: 0.3, hp: 30, speed: -0.05 },
  pool: ['schutz', 'lebenskraft', 'dornen', 'feuerfest', 'rollheilung', 'abklingen', 'essenzfluss'],
  pieces: { helm: { name: 'Ritterhelm' }, chest: { name: 'Ritterharnisch' }, legs: { name: 'Ritterbeinschienen' }, boots: { name: 'Rittersabatons' } },
  look: { helm: { style: 'helm', col: '#c8ccd4', col2: '#9aa0aa', crest: '#c03030' }, chest: { shirt: '#b8bcc4', sleeve: '#a8acb4', mat: 'plate', shoulders: '#d8dce4', shouldersMat: 'plate', cape: '#3a4a8a', belt: '#8a6a30' }, legs: { pants: '#9aa0aa', mat: 'plate' }, boots: { shoes: '#8a9098', mat: 'plate' } },
  desc: 'Glänzend und schwer.', bonus2: { desc: '−5% erlittener Schaden', v: 5, stat: (S, v) => { S.red += v / 100; } }, bonus4: { desc: '+15% Nahkampfschaden', v: 15, stat: (S, v) => { S.melee += v / 100; } } });

regSet({ id: 'frostjaeger', name: 'Frostjägerpelz', weight: 1.2, tags: ['frost', 'jaeger'], base: { red: 0.2, hp: 22 },
  pool: ['praezision', 'mehrfach', 'schnellladen', 'lebenskraft', 'schutz', 'dornen', 'akrobat', 'essenzfluss'],
  pieces: { helm: { name: 'Schädelhaube' }, chest: { name: 'Eisbärenmantel' }, legs: { name: 'Fellbeinlinge' }, boots: { name: 'Schneestiefel' } },
  look: { helm: { style: 'schaedel', col: '#e8e4d8', col2: '#7ac0e8', mat: 'bone' }, chest: { shirt: '#dcecf4', sleeve: '#c4d8e4', mat: 'fur', shoulders: '#f4f8fa', shouldersMat: 'fur', cape: '#6a8cb0', belt: '#4a3a2a', pack: '#7a5a3a' }, legs: { pants: '#b4c8d6', mat: 'fur' }, boots: { shoes: '#7a8aa0', mat: 'fur' } },
  desc: 'Warm genug für die letzte Eiswüste.', bonus2: { desc: '−30% Frostschaden', v: 30, stat: (S, v) => { S.frostRes += v / 100; } }, bonus4: { desc: '+22% Fernkampfschaden', v: 22, stat: (S, v) => { S.ranged += v / 100; } } });

regSet({ id: 'sumpfdruide', name: 'Moordruiden-Tracht', weight: 1.2, tags: ['natur', 'gift'], base: { red: 0.16, hp: 20 },
  pool: ['lebenskraft', 'rollheilung', 'giftbiss', 'dornen', 'schutz', 'ausweichen', 'essenzfluss', 'abklingen'],
  pieces: { helm: { name: 'Geweihkrone' }, chest: { name: 'Moosmantel' }, legs: { name: 'Rankenhose' }, boots: { name: 'Wurzelschuhe' } },
  look: { helm: { style: 'antlers', col: '#6a5a3a', col2: '#9ac86a', mat: 'wood' }, chest: { shirt: '#4a6a3a', sleeve: '#3a5a2e', mat: 'moss', robe: '#41603a', shoulders: '#5a8a3a', shouldersMat: 'leaf', belt: '#6a4a2a', glow: '#b8ff7a', cape: '#2e4a2a' }, legs: { pants: '#3a4a2a', mat: 'moss' }, boots: { shoes: '#5a4026', mat: 'bark' } },
  desc: 'Der Sumpf kennt seine Kinder.', bonus2: { desc: 'Lebensregeneration +1,5/s', v: 1.5, stat: (S, v) => { S.regen += v; } }, bonus4: { desc: 'Angreifer erleiden 40% Schaden zurück, +25% Giftresistenz', v: 40, stat: (S, v) => { S.thorns += v / 100; S.poisonRes += 0.25; } } });

// ---- Einzigartige Sets (feste Effekte) ----
regSet({ id: 'phoenix', name: 'Phönixrüstung', unique: true, tags: ['feuer'], base: { red: 0.28, hp: 30 },
  pieces: { helm: { name: 'Phönixkrone', fixed: [{ e: 'feuerfest', v: 40 }] }, chest: { name: 'Phönixharnisch', fixed: [{ e: 'lebenskraft', v: 60 }] }, legs: { name: 'Phönixschienen', fixed: [{ e: 'feuerfest', v: 30 }] }, boots: { name: 'Phönixschritte', fixed: [{ e: 'flink', v: 12 }] } },
  look: { helm: { style: 'crown', col: '#ffb040', col2: '#ff6030', em: 0.3, feather: '#ff6030' }, chest: { shirt: '#e06030', sleeve: '#f08040', mat: 'scale', shoulders: '#ffd060', shouldersMat: 'gold', cape: '#ff8030', capeEm: 0.3, glow: '#ffd060' }, legs: { pants: '#a04020', mat: 'scale' }, boots: { shoes: '#ffb040', mat: 'gold' } },
  desc: 'Aus der Asche geboren.', bonus2: { desc: '−25% Feuerschaden', v: 25, stat: (S, v) => { S.fireRes += v / 100; } }, bonus4: { desc: 'Bei tödlichem Treffer: einmal pro Level mit 30% Leben wiederauferstehen', stat: (S) => { S.flags.phoenix = true; } } });

regSet({ id: 'kristallweber', name: 'Kristallweber-Ornat', unique: true, tags: ['magie'], base: { red: 0.22, hp: 24 },
  pieces: { helm: { name: 'Prismakrone', fixed: [{ e: 'abklingen', v: 10 }] }, chest: { name: 'Prismagewand', fixed: [{ e: 'essenzfluss', v: 35 }] }, legs: { name: 'Prismabeinkleid', fixed: [{ e: 'schutz', v: 8 }] }, boots: { name: 'Prismasohlen', fixed: [{ e: 'akrobat', v: 25 }] } },
  look: { helm: { style: 'tiara', col: '#9ae8ff', col2: '#ff90e8', mat: 'crystal', em: 0.5 }, chest: { shirt: '#6ad0f0', sleeve: '#a890ff', mat: 'crystal', robe: '#7ab8f4', shoulders: '#c8f4ff', shouldersMat: 'crystal', cape: '#a080ff', capeEm: 0.35, glow: '#c8fff4', belt: '#ff90e8', em: 0.35 }, legs: { pants: '#6a9ae0', mat: 'crystal' }, boots: { shoes: '#9ae8ff', mat: 'crystal' } },
  desc: 'Jeder Faden bricht das Licht in neue Farben.', bonus2: { desc: '−12% Artefakt-Abklingzeit', v: 12, stat: (S, v) => { S.cd += v / 100; } }, bonus4: { desc: '+35% Artefaktschaden, +1 Rollladung', v: 35, stat: (S, v) => { S.artifact += v / 100; S.rollCharges += 1; } } });

regSet({ id: 'aschenlord', name: 'Aschenlord-Harnisch', unique: true, tags: ['feuer', 'schatten', 'krieger'], base: { red: 0.34, hp: 38, speed: -0.04 },
  pieces: { helm: { name: 'Aschenhörner', fixed: [{ e: 'feuerfest', v: 35 }] }, chest: { name: 'Aschenherz-Panzer', fixed: [{ e: 'aschenherz', v: 1 }] }, legs: { name: 'Kohlebeinschienen', fixed: [{ e: 'schutz', v: 8 }] }, boots: { name: 'Glutstapfen', fixed: [{ e: 'dornen', v: 30 }] } },
  look: { helm: { style: 'horns', col: '#2e2a2a', col2: '#c0b090', mat: 'plate', em: 0.4, crest: '#ff5a20' }, chest: { shirt: '#3a3434', sleeve: '#2e2828', mat: 'plate', shoulders: '#4a4040', shouldersMat: 'plate', cape: '#5a1e12', capeEm: 0.25, glow: '#ff7a30', belt: '#7a3a1a', em: 0.4 }, legs: { pants: '#2e2828', mat: 'plate' }, boots: { shoes: '#3a2e2a', mat: 'plate' } },
  desc: 'Aus Glut gehämmert, von Asche gekrönt.', bonus2: { desc: '+10% Nahkampfschaden', v: 10, stat: (S, v) => { S.melee += v / 100; } }, bonus4: { desc: 'Angreifer erleiden 60% Schaden zurück, −35% Feuerschaden', v: 60, stat: (S, v) => { S.thorns += v / 100; S.fireRes += 0.35; } } });
