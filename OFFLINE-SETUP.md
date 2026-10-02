# 🎮 Gleisflitzer – Offline Setup

Die Datei `gleisflitzer.html` funktioniert jetzt in **zwei Modi**:

## 🌐 Online-Modus (Standard)
Einfach die `gleisflitzer.html` im Browser öffnen. Three.js wird automatisch vom CDN geladen.

```bash
# Beispiel: Lokaler Server für Web-Testing
python3 -m http.server 8000
# Dann: http://localhost:8000/gleisflitzer.html
```

---

## 🔌 Offline-Modus (Kein Internet nötig)

### Option 1: Manuelles Setup (einfach)

1. **Three.js herunterladen:**
   ```bash
   mkdir gleisflitzer-offline
   cd gleisflitzer-offline
   curl -L "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js" -o three.min.js
   ```

2. **Kopiere `gleisflitzer.html` in den Ordner:**
   ```bash
   cp /pfad/zu/gleisflitzer.html .
   ```

3. **Öffne die Datei im Browser:**
   ```bash
   # Mac/Linux
   open gleisflitzer.html
   # oder
   firefox gleisflitzer.html
   ```

---

### Option 2: Automatisches Setup (Node.js)

Wenn du Node.js hast, nutze das Bundle-Script:

```bash
node bundle-offline.js
```

Das erstellt einen `gleisflitzer-offline/` Ordner mit:
- `gleisflitzer.html` (Spiel)
- `three.min.js` (~600 KB)

---

### Option 3: Mit lokalem Server spielen

```bash
cd gleisflitzer-offline
python3 -m http.server 8000
# Öffne: http://localhost:8000/gleisflitzer.html
```

---

## ✅ Wie du merkst, ob Offline-Modus funktioniert

✅ **Offline lädt:** "Lädt drei.min.js..." wird angezeigt
✅ **CDN Fallback:** "Lade 3D-Engine..." wenn three.min.js fehlt

---

## 📥 Download Three.js

Falls der Download nicht funktioniert, lade es manuell herunter:
- **Three.js:** https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js

Speichere es als `three.min.js` im gleichen Ordner wie `gleisflitzer.html`.

---

## 🎮 Spielen

**Tastatur:**
- ← → : Spur wechseln
- ↑ oder Leerzeichen: Springen  
- ↓ : Rollen
- 1–9: Power-up aktivieren
- P: Pause
- M: Ton an/aus

**Touchscreen:**
- Swipen links/rechts: Spur wechseln
- Swipen oben: Springen
- Swipen unten: Rollen
- Antippen auf Power-up-Slot: Aktivieren

---

**Viel Spaß beim Spielen! 🚀**
