#!/usr/bin/env node
/**
 * Bundle-Script: Erstellt eine vollständig offline Gleisflitzer-Version
 * Verwendung: node bundle-offline.js
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

console.log('🎮 Gleisflitzer Offline-Bundle');
console.log('================================\n');

const outDir = 'gleisflitzer-offline';
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);

// Download Three.js
function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    console.log(`📥 Lade herunter: ${url.split('/').pop()}`);
    const file = fs.createWriteStream(dest);
    https.get(url, resp => {
      resp.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve();
      });
    }).on('error', reject);
  });
}

async function main() {
  try {
    // Three.js herunterladen
    const threeUrl = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
    const threePath = path.join(outDir, 'three.min.js');

    if (!fs.existsSync(threePath)) {
      await downloadFile(threeUrl, threePath);
      const size = (fs.statSync(threePath).size / 1024).toFixed(1);
      console.log(`✅ Three.js: ${size}KB\n`);
    } else {
      console.log(`✅ Three.js vorhanden\n`);
    }

    // Original-HTML kopieren und anpassen
    console.log('🔨 Erstelle standalone HTML...');
    let html = fs.readFileSync('./gleisflitzer.html', 'utf-8');

    // Ändere den Import zu lokalem Script
    html = html.replace(
      /<script type="module">\s*\/\*[\s\S]*?\*\/\s*const \$ = \(id\) =>[\s\S]*?let THREE;\s*try\s*\{\s*THREE = await import\('https:\/\/cdn\.jsdelivr\.net\/npm\/three@[\d.]+\/build\/three\.module\.js'\);\s*\} catch \(e\) \{[\s\S]*?\}/,
      `<script src="three.min.js"></script>
<script>
/* Gleisflitzer – Offline-Version */
const $ = (id) => document.getElementById(id);
const loadingText = $('loadingText');

function fatal(msg) {
  loadingText.textContent = msg;
  $('loading').hidden = false;
}

let THREE = window.THREE;
if (!THREE) {
  fatal('Three.js wurde nicht geladen. Stelle sicher, dass three.min.js im gleichen Verzeichnis ist.');
  throw new Error('THREE not loaded');
}`
    );

    // Entferne den async iife-wrapper wenn vorhanden
    html = html.replace(/(const rand = \(a = 0.*?\}\);)/s,
      '$1\n(async function init() {');

    // Schließe die IIFE am Ende
    if (!html.includes('})();')) {
      html = html.replace(/<\/script>$/, '})();\n</script>');
    }

    fs.writeFileSync(path.join(outDir, 'gleisflitzer.html'), html);
    console.log('✅ gleisflitzer.html erstellt\n');

    console.log('✅ Bundle abgeschlossen!\n');
    console.log(`📁 Verzeichnis: ${outDir}/`);
    console.log('   - three.min.js');
    console.log('   - gleisflitzer.html\n');
    console.log('🎮 Zum Spielen:');
    console.log(`   1. Öffne ${outDir}/gleisflitzer.html im Browser`);
    console.log(`   2. Oder Server starten:\n`);
    console.log(`      cd ${outDir}`);
    console.log('      python3 -m http.server 8000');
    console.log('      # Dann: http://localhost:8000\n');
  } catch (err) {
    console.error('❌ Fehler:', err.message);
    process.exit(1);
  }
}

main();
