# Apple Liquid Glass, HIG und Creator-Studio-Layouts: Recherche und Web-Übersetzung

Abrufdatum aller Quellen: **2026-12-19**. Bearbeiter: Sonnet B (Recherche-Agent). Zweck: Open-Suite und OpenHarness eigenständig gestalten (kein Kopieren von Apple-Assets, keine Apple-Schriften, keine Apple-Icons).

Status je Aussage:
- **[V]** verifiziert: Text direkt aus der offiziellen Quelle gelesen (HIG-JSON von developer.apple.com, WWDC-Transkripte, Apple-Support-Guides, MDN, MDN-BCD, Electron-Repo).
- **[S]** Suchauszug oder Sekundärquelle (Presse, Blog), nicht selbst im Original geöffnet.
- **[B]** Bildbeobachtung: von mir an offiziellen Apple-Produktbildern gesehen (apple.com), ohne Zahlenmaße.
- **[U]** unverifiziert oder abgeleitet: Schätzwert, Modellwissen oder eigene Entscheidung. Nie als Apple-Maß lesen.

Zugriffsstand: developer.apple.com (HIG-Daten, Videos, Doku), support.apple.com, www.apple.com, developer.mozilla.org und raw.githubusercontent.com waren per Direktabruf lesbar. helpx.adobe.com war nicht lesbar (HTTP 403 vom Adobe-Edge beim Direktabruf, WebFetch-Host nicht auflösbar). Weitere Umgehungsversuche habe ich unterlassen.

Technische Abrufart: Die HIG-Seiten liefern ohne JavaScript nur den Titel. Der Text kommt aus `https://developer.apple.com/tutorials/data/design/human-interface-guidelines/<seite>.json`. Die Tabellen mit Farbwerten (Systemfarben) sind in diesem JSON leer, deshalb gibt es hier keine Apple-Hex-Werte.

---

## 1. Zeitlinie und Stand

| Datum | Ereignis | Status | Quelle |
|---|---|---|---|
| 2025-06-09 | Apple stellt Liquid Glass vor (iOS 26, iPadOS 26, macOS Tahoe 26, watchOS 26, tvOS 26). Alan Dye: "broadest software design update ever". | [V] | https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/ |
| 2025-09-09 | HIG "Materials": Liquid-Glass-Guidance aktualisiert. | [V] | HIG materials.json, Change log |
| 2025-12-16 | HIG "Toolbars": Liquid-Glass-Guidance aktualisiert. | [V] | HIG toolbars.json |
| 2026-01-13 / 01-28 | Apple Creator Studio angekündigt / im App Store. 12,99 USD pro Monat oder 129 USD pro Jahr, 1 Monat gratis. Studierende und Lehrende 2,99 USD pro Monat. | [V] | https://www.apple.com/newsroom/2026/01/introducing-apple-creator-studio-an-inspiring-collection-of-creative-apps/ |
| 2026-06-08 | WWDC26: macOS 27 "Golden Gate" angekündigt. HIG "Sidebars" und "Scroll views" mit neuem Stand "June 8, 2026" (Sidebar-Icon-Farben, adaptiver Sidebar-Stil, Scroll-Edge-Effekte). Presse: Glas stärker diffundierend, Schieberegler für Glas-Tönung, einheitliche Toolbar, Sidebar bis zum Fensterrand, einheitlichere Eckenradien. | HIG [V], Presse [S] | HIG sidebars.json, scroll-views.json; https://9to5mac.com/2026/06/08/apple-announces-macos-golden-gate-27/ (nur als Suchtreffer), https://www.cultofmac.com/news/liquid-glass-changes-ios-27-macos-27 |
| 2026-06-30 | Creator-Studio-Update: Pixelmator-Pro-Integration in Final Cut Pro, Keynote, Pages, Numbers; Auto Mask und Generate Captions in FCP; Bildgenerierung und Content Hub in Pixelmator Pro. | [V] | https://www.apple.com/newsroom/2026/06/apple-creator-studio-gets-smarter-faster-and-more-connected/ |
| 2026-09-09 | HIG "Layout": "Updated guidance to reflect current best practices". | [V] | HIG layout.json |

Konsequenz: Die Zielplattform ist macOS 26 (Tahoe) und macOS 27 (Fall 2026 erwartet). Die Creator-Studio-Seiten verlangen teils macOS 26.1 bis 26.6 (MainStage 5.0.1 ab 26.1, Compressor 6.0 und Final Cut Pro ab 26.6) [S]. Die Design-Aussagen unten gelten für Tahoe. Was macOS 27 ändert, ist nur aus Presse bekannt [S].

---

## 2. Liquid Glass: Material und Verhalten

### 2.1 Aussagen der HIG "Materials" (Stand 2025-09-09)
Quelle: https://developer.apple.com/design/human-interface-guidelines/materials (Daten: .../tutorials/data/design/human-interface-guidelines/materials.json) [V]

- Zwei Materialfamilien: **Liquid Glass** (Funktionsebene für Steuerung und Navigation, schwebt über dem Inhalt) und **Standard-Materialien** (Inhaltsebene).
- "Don't use Liquid Glass in the content layer." Ausnahme: transiente Steuerelemente in der Inhaltsebene (Slider, Toggle) nehmen Glas nur bei Interaktion an.
- Glas sparsam einsetzen, auf die wichtigsten Funktionselemente begrenzen.
- Zwei Varianten, **nie mischen**:
  - **Regular**: blurt und passt Luminanz des Hintergrunds an. Für viel Text (Alerts, Sidebars, Popovers). Die meisten Systemkomponenten.
  - **Clear**: hochtransluzent, nur über visuell reichen Hintergründen (Foto, Video).
- Clear über hellem Inhalt: dunkle Dimm-Schicht mit **35 % Deckkraft** erwägen. Über dunklem Inhalt nicht nötig.
- Scroll-Edge-Effekte verbessern die Lesbarkeit durch Blur und Reduktion der Deckkraft des Hintergrunds.
- Systemeinstellungen können beide Varianten verändern (bevorzugter Glas-Look, Transparenz reduzieren, Kontrast erhöhen).
- Standard-Materialien: iOS/iPadOS ultra-thin, thin, regular, thick. macOS: mehrere zweckgebundene Materialien, Vibrancy, Blending-Modi "behind window" und "within window". Dicke Materialien geben mehr Kontrast, dünne mehr Kontext.

### 2.2 WWDC25 "Meet Liquid Glass" (Session 219)
Quelle: https://developer.apple.com/videos/play/wwdc2025/219/ (Transkript gelesen) [V]

- Eigenschaft Nr. 1 ist **Lensing**: Licht wird gebeugt und gebündelt statt gestreut. Objekte erscheinen und verschwinden, indem das Lensing moduliert wird, nicht durch Ausblenden.
- Interaktion: Glas "flext" und leuchtet von innen ("illuminates from within"), die Wirkung geht auf nahe Glaselemente über. Ruhezustand bleibt ruhig, bei Berührung "kommt es zum Leben" (Controls heben sich zu Glas an).
- Zwischen Zuständen **morpht** Glas zwischen den Controls verschiedener Kontexte; Menüs "poppen" aus dem Button auf (inline, am Ursprung).
- Schichten des Materials: Highlights (reagieren auf Geometrie, Lichtquellen wandern bei Interaktion), Schatten (Deckkraft steigt über Text, sinkt über hellem Hintergrund), Tönung und Dynamikumfang (passen sich dem Hintergrund an), Hell/Dunkel-Wechsel **unabhängig** vom System-Modus.
- Größe ändert die Materialwirkung: größere Glasflächen (Menüs) bekommen dickere Anmutung: tiefere Schatten, stärkere Lichtbrechung, weichere Streuung.
- Kleine Elemente (Nav-, Tab-Leisten) wechseln hell/dunkel anhand des Hintergrunds. **Große** Elemente (Menüs, Sidebars) passen sich an, **wechseln aber nicht** zwischen hell und dunkel, weil der Wechsel auf großer Fläche stört. Symbole auf Regular-Glas drehen sich mit.
- Sidebars: Licht farbigen Inhalts "spillt" auf die Glasfläche, auch in den Schatten.
- Fensterfokus: Verliert ein Fenster den Fokus (Mac, iPad), tritt das Glas visuell zurück.
- **Kein Glas auf Glas**: obere Elemente nutzen Füllungen, Transparenz und Vibrancy, kein zweites Glas.
- Tönung: Eine Farbe erzeugt einen Tonbereich, der auf die Helligkeit dahinter abgebildet wird (wie farbiges Glas). Nur für primäre Aktionen, nicht für alle Elemente. Volle Fläche statt Tönung "bricht den Glascharakter".
- Clear nur, wenn alle drei Bedingungen gelten: Medienreicher Hintergrund, Inhalt verträgt eine Dimm-Schicht, Vordergrund ist kräftig und hell.
- Barrierefreiheit: **Reduce Transparency** macht das Glas "frostier" und verdeckt mehr Hintergrund. **Increase Contrast** macht Elemente überwiegend schwarz oder weiß mit kontrastierender Kontur. **Reduce Motion** senkt die Intensität und deaktiviert elastische Eigenschaften.
- Scroll-Edge-Effekt: Inhalt "löst sich" unter dem Glas auf. Bei dunklem Inhalt, der das Glas in den Dunkel-Stil zwingt, wechselt der Effekt zu leichter Abdunklung. Mit angeheftetem Zubehör (Spaltenköpfe) wird der **Hard-Stil** genutzt, gleichmäßig über Toolbar und Zubehör.

### 2.3 Presse-Aussagen
Newsroom 2025-06-09 [V]: "Liquid Glass uses real-time rendering and dynamically reacts to movement with specular highlights." Steuerelemente sind "concentric with the rounded corners of modern hardware and app windows" und "dynamically morph". Dock, Icons, Widgets bestehen aus mehreren Glas-Ebenen mit Specular-Highlights. Das Menüleisten-Material in Tahoe ist vollständig transparent (Aussage der Newsroom-Seite).

---

## 3. Formen und Konzentrizität

### 3.1 Regeln
Quelle WWDC25 "Get to know the new design system" (Session 356), https://developer.apple.com/videos/play/wwdc2025/356/ [V]:

- Drei Formtypen: **Fixed** (konstanter Radius), **Capsule** (Radius = halbe Höhe), **Concentric** (Radius = Radius des Containers minus Abstand).
- "By aligning radii and margins around a shared center, shapes can comfortably nest within each other."
- macOS: **Mini, Small, Medium** bleiben **Rounded Rectangle** (Dichte, z. B. Inspektoren). **Large und X-Large** sind **Capsule**. X-Large ist neu (macOS Tahoe) und für die wichtigste Aktion (Play, Anruf) gedacht.
- Auf iPad und Mac: Randnahe Buttons als Concentric-Form zur Fensterecke. Auf dem iPhone: Capsule mit zusätzlichem Rand. Konzept "concentric with fallback radius": Wert passt sich beim Verschachteln an, der Fallback gilt freistehend.
- Zu enge (pinched) oder ausgestellte (flared) Ecken in Verschachtelungen vermeiden.

Quelle WWDC25 "Build an AppKit app with the new design" (Session 310) [V]:
- Fenster haben "softer, more generous corner radius, which varies based on the style of window". **Fenster mit Toolbar haben einen größeren Radius** (umschließt konzentrisch die Glas-Toolbar-Elemente, skaliert mit der Toolbar). **Nur-Titelleisten-Fenster** behalten einen kleineren Radius.
- Größere Ecken können nahe Inhalte abschneiden. API `NSView.LayoutRegion` mit Ecken-Vermeidung (horizontal oder vertikal um den Radius eingerückt).
- Controls: Mini bis Large plus neu **Extra Large**. "Mini, small, and medium controls are now slightly taller". `prefersCompactControlSizeMetrics` stellt alte, dichtere Maße wieder her (Inspektoren, Popovers).
- `borderShape` überschreibt die Form von Buttons, Pop-up-Buttons, Segmented Controls (z. B. Capsule im Capsule-Container).
- Glas-Bezel-Stil für Buttons (`.glass`), `bezelColor` tönt. `tintProminence` (automatic, none, secondary, primary). Slider: Füllung kann an `neutralValue` verankert werden. Menüs: Icons in einer Spalte am Leading-Rand, auch macOS.

Quelle WWDC25 "Build a SwiftUI app with the new design" (Session 323) [V]:
- Bordered Buttons sind per Default Capsule. `ConcentricRectangle` mit `containerConcentric`-Corner folgt dem Container (Sheet, Fenster, Display).
- `glassEffect(_:in:)` (Default Capsule), `.tint`, `.interactive()`. `GlassEffectContainer(spacing:)`: nötig, weil Glas den Bereich **größer als sich selbst** abtastet und **Glas anderes Glas nicht abtasten kann**. `glassEffectID(_:in:)` + `@Namespace` für Morphing. `buttonStyle(.glass)` und `.glassProminent`.
- Detailfläche: `backgroundExtensionEffect()` spiegelt und blurt Randinhalt unter Sidebar/Inspektor.
- Toolbar: `ToolbarSpacer` (fixed/flexible) trennt Gruppen. `sharedBackgroundVisibility` löst Items aus der Gruppe. Icons in Toolbars werden monochrom gerendert, Tönung nur mit Bedeutung.
- Sheets: Teilhöhen-Sheets sind eingerückt mit Glas, beim Vollbild wird der Hintergrund opak.

Apple-Doku: `GlassEffectContainer`: "combines multiple Liquid Glass shapes into a single shape that can morph individual shapes into one another"; höherer `spacing`-Wert löst das Verschmelzen früher aus; ein Container "can improve performance by reducing the number of passes required". https://developer.apple.com/documentation/swiftui/glasseffectcontainer, https://developer.apple.com/documentation/appkit/nsglasseffectcontainerview [V]. Doku "Applying Liquid Glass to custom views": Glas blurt, reflektiert Farbe und Licht der Umgebung, reagiert in Echtzeit auf Touch und Zeiger. https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views [V].

### 3.2 Konkrete Radien
**Apple veröffentlicht keine Zahlenwerte** für Fenster-, Toolbar-, Button- oder Popover-Radien in HIG, Sessions oder Doku (geprüft: HIG layout/toolbars/sidebars/buttons/windows/sheets/popovers, Sessions 219/356/310/323/284, Doku Adopting Liquid Glass) [V für "nicht dokumentiert"]. Die Formel (Radius_innen = Radius_außen minus Abstand) ist dokumentiert, die Absolutwerte nicht. Alles Zahlenmäßige in Abschnitt 9 ist daher **[U] eigene Entscheidung**.

Presse: macOS-Nutzer beklagen uneinheitliche Fensterradien seit macOS 26, macOS 27 soll das angleichen [S] (https://www.cultofmac.com/news/liquid-glass-changes-ios-27-macos-27).

---

## 4. Toolbar, Sidebar, Inspektor, Scroll-Edge

### 4.1 Toolbars (HIG, Stand 2025-12-16) [V]
Quelle: https://developer.apple.com/design/human-interface-guidelines/toolbars

- Drei Bereiche: **Leading** (Zurück, Sidebar-Toggle, Titel, Dokumentmenü; nicht anpassbar), **Center** (häufige Controls, anpassbar, klappt in System-Überlauf), **Trailing** (wichtige Items, Inspektor-Toggles, Suche, More-Menü, Primäraktion wie "Fertig"; bleibt bei allen Größen sichtbar).
- **Maximal drei Gruppen**. Gruppierung nach Funktion und Häufigkeit. Navigation und kritische Aktionen in eigene Gruppen.
- Items mit Text nicht neben Symbol-Items auf gemeinsamem Hintergrund (wirkt wie ein kombinierter Button). Text-Buttons trennen mit festem Abstand.
- Eine Primäraktion (`.prominent`), getönt, **trailing**.
- Titel unter **15 Zeichen**, nie den App-Namen.
- Keine eigenen Toolbar-Hintergründe, wenig Tönung. Standardbuttons, Textfelder haben Radien konzentrisch zur Leiste.
- macOS: Items ohne Bezel. Jede Toolbar-Aktion muss auch als Menübefehl existieren.
- Icon-Items ohne eigene Umrandung ("section provides a visible container").

Aus Session 310 [V]: AppKit gruppiert mehrere Aktions-Buttons automatisch auf **einem** Glasstück. Segmented Controls, Pop-up-Buttons und das Suchfeld bekommen **eigenes** Glas. Nichtinteraktive Elemente (Titel, Status) ohne Glas (`isBordered = false`). `style = .prominent` tönt das Glas mit der Akzentfarbe. Badges über `NSItemBadge`. Toolbar-Glas wechselt hell/dunkel mit dem Inhalt darunter.

### 4.2 Sidebars und Inspektoren [V]
Quellen: HIG sidebars.json (Stand 2026-06-08), Sessions 310/323/356.

- Sidebars sind **eingerückt** und aus Glas, schweben über dem Inhalt ("inset and built with Liquid Glass"). **Inspektoren** liegen dagegen "edge-to-edge" neben dem Inhalt (AppKit-Session), in SwiftUI mit "subtler layering".
- Scroll-Views laufen standardmäßig unter die Sidebar. `backgroundExtensionEffect` spiegelt und blurt Hero-Bilder unter die Sidebar.
- Maximal zwei Hierarchieebenen. Sidebar ausblendbar (Menübefehl oder Button), nicht per Default verstecken. Nichts Kritisches am unteren Rand (Fenster werden dort aus dem Bild geschoben). macOS: Zeilenhöhe, Text- und Glyphgröße je nach Größe small/medium/large (Einstellung Allgemein).
- Sidebar-Icons nutzen Akzentfarbe, feste Farben nur sparsam (Änderung 2026-06-08).
- Alte Visual-Effect-Views in der Sidebar entfernen, sie verdecken das Glas.

### 4.3 Split Views [V]
HIG split-views.json: macOS-Divider "thin" = **1 pt**. Panes ausblendbar, mehrere Wege zum Wiederherstellen (Kürzel).

### 4.4 Scroll-Edge [V]
HIG scroll-views.json (Stand 2026-06-08) und Session 356:
- Nur einsetzen, wenn ein Scroll-View **hinter schwebenden Elementen** liegt. Nicht dekorativ, "they don't block or darken like overlays".
- Zwei Stile: **soft** (Default, v. a. iOS/iPadOS, Blur und Ausblenden) und **hard** (v. a. macOS, deckender; für interaktiven Text, Controls ohne Hintergrund, angeheftete Tabellenköpfe). Nicht mischen oder stapeln. Ein Effekt pro View, bei Split-Views je Pane (gleiche Höhe).
- Eigene Hintergründe hinter Bars entfernen, sie stören den Effekt.

### 4.5 Fenster [V]
HIG windows.json: macOS-Fenster = Frame + Body. Zustände Main, Key, Inactive. Inaktive Fenster nutzen **kein** Vibrancy (wirken gedämpft, "farther away"). Bottom-Bar nur für kleine Zusatzinfo. iPadOS: Fenster mit Fensterkontrollen am Leading-Rand der Toolbar, fließende Größenänderung, Toolbar-Buttons nicht unter die Fensterkontrollen legen. Keine eigenen Fensterrahmen bauen.

---

## 5. Steuerelemente, Typografie, Farbe, Bewegung

### 5.1 Control-Größen
- Stufen macOS: mini, small, medium, large, extra large [V Session 310]. Zahlenhöhen für Tahoe: **nicht dokumentiert** [V]. Nur Richtung dokumentiert: mini/small/medium sind in Tahoe "etwas höher" als zuvor.
- Zielfläche: Hit-Region mindestens **44 x 44 pt** (HIG buttons.json) [V].
- Die Tabelle "Mini 28 / Small 32 / Regular 44 / Large 52 / XL 64 pt" in der HIG ist **visionOS**-spezifisch und nicht auf Mac oder iPad übertragbar [V, Kontext geprüft].
- macOS-Standard-Texte: Default 13 pt, Minimum 10 pt. iOS/iPadOS: Default 17 pt, Minimum 11 pt [V].
- Bildbuttons: etwa 10 px Innenabstand (HIG buttons.json, macOS Image Buttons) [V].

### 5.2 Typografie (SF Pro) [V]
Quelle: HIG typography.json (macOS- und iOS/iPadOS-Tabellen, Standard "Large (default)" Dynamic Type).

**macOS built-in text styles**

| Stil | Gewicht | Größe pt | Zeilenhöhe pt | Betont |
|---|---|---|---|---|
| Large Title | Regular | 26 | 32 | Bold |
| Title 1 | Regular | 22 | 26 | Bold |
| Title 2 | Regular | 17 | 22 | Bold |
| Title 3 | Regular | 15 | 20 | Semibold |
| Headline | Bold | 13 | 16 | Heavy |
| Body | Regular | 13 | 16 | Semibold |
| Callout | Regular | 12 | 15 | Semibold |
| Subheadline | Regular | 11 | 14 | Semibold |
| Footnote | Regular | 10 | 13 | Semibold |
| Caption 1 | Regular | 10 | 13 | Medium |
| Caption 2 | Medium | 10 | 13 | Semibold |

**iOS/iPadOS (Dynamic Type "Large")**

| Stil | Gewicht | Größe pt | Zeilenhöhe pt | Betont |
|---|---|---|---|---|
| Large Title | Regular | 34 | 41 | Bold |
| Title 1 | Regular | 28 | 34 | Bold |
| Title 2 | Regular | 22 | 28 | Bold |
| Title 3 | Regular | 20 | 25 | Semibold |
| Headline | Semibold | 17 | 22 | Semibold |
| Body | Regular | 17 | 22 | Semibold |
| Callout | Regular | 16 | 21 | Semibold |
| Subhead | Regular | 15 | 20 | Semibold |
| Footnote | Regular | 13 | 18 | Semibold |
| Caption 1 | Regular | 12 | 16 | Semibold |
| Caption 2 | Regular | 11 | 13 | Semibold |

Weitere Fakten [V]: macOS unterstützt kein Dynamic Type. Die Systemschriften haben **dynamische optische Größen** (Text und Display verschmolzen, interpoliert). Das Tracking hängt von der Punktgröße ab (macOS-Tabelle): 10 pt +0,12; 11 pt +0,06; 12 pt 0; 13 pt -0,08; 15 pt -0,23; 17 pt -0,43; 22 pt -0,26; 26 pt +0,22 (Punktwerte). Tahoe-Typografie: "bolder and left-aligned" in Alerts und Onboarding (Session 356).

Hinweis Lizenz: SF Pro ist an Apple-Plattformen gebunden, Weitergabe als Webfont ist laut meinem Kenntnisstand nicht erlaubt [U, Lizenz nicht geprüft]. Open nutzt deshalb `system-ui` (liefert auf Apple-Geräten SF) plus eine frei lizenzierte Rückfallschrift.

### 5.3 Farbe [V]
- Farbe sparsam auf Glas: nur für Status und Primäraktionen. Primäraktion: Farbe auf den **Hintergrund** der Schaltfläche, nicht auf Symbol oder Text (HIG color.json).
- Bei bunten Hintergründen Toolbars monochrom halten. Bei monochromen Apps darf die Markenfarbe Akzent sein.
- Eigene Farben brauchen **Hell, Dunkel und erhöhten Kontrast** je Variante. Kontrast mindestens 4,5:1, bei kleinem Text 7:1 anstreben (HIG dark-mode.json und accessibility.json).
- macOS-App-Akzent: wirkt nur bei Systemakzent "Mehrfarbig", sonst überschreibt die Nutzerwahl die App (HIG color.json).
- Systemfarbwerte: in den Quelldaten leer, nicht verifiziert [U].

### 5.4 Bewegung [V/U]
- HIG motion.json (2025-09-09): Bewegung zweckgebunden, optional (Alternativen: Haptik, Ton), kurz, abbrechbar, nicht bei häufigen Interaktionen. Zahlenwerte stehen dort nicht.
- Federn: Apple-Doku nennt `Animation.smooth` (keine Federung), `.snappy` (kleine Federung), `.bouncy` (größere Federung), jeweils "predefined duration" ohne Zahl [V]. Die Zahlen **duration 0,5 s; bounce 0 / 0,15 / 0,3** sind Modellwissen [U].
- Glas reagiert auf Interaktion mit "scaling, bouncing, shimmering" (`.interactive()`, Session 323) [V].

---

## 6. Apple-Creator-Studio-Apps im Detail

**Umfang** [V] (Newsroom 2026-01-13): Final Cut Pro, Logic Pro, Pixelmator Pro (Mac und iPad); Motion, Compressor, MainStage (Mac); Premium-Inhalte und intelligente Funktionen in Keynote, Pages, Numbers und später Freeform (iPhone, iPad, Mac). Die Mac-Fassungen gibt es auch als Einmalkauf. Die Apps selbst sind nicht Teil dieser Arbeit, nur Referenz für das Layout.

**Wichtigster Befund [B/V]:** Die Pro-Apps sind **keine** durchgängigen Glas-Oberflächen. Das Glas liegt auf der **Funktionsschicht** (Toolbars, Sidebars, schwebende Panels), die **Arbeitsflächen** (Timeline, Spuren, Canvas, Mixer) bleiben flach und dicht. Das deckt sich mit der HIG-Regel "kein Glas in der Inhaltsebene".

| App | Fensteraufbau (Mac) | Was ist Glas, was fest? | Hell/Dunkel, Akzent | Quellen |
|---|---|---|---|---|
| **Final Cut Pro** (Mac) | Libraries-Sidebar und Browser, Viewer (rechts oben), **Magnetic Timeline** unten mit Timeline-Index links (Clips, Tags, Roles), Inspektor rechts, optional Event-Viewer, Videoscopes im Viewer, Audio-Meter [V]. Fünf Hauptbereiche (Browser, Viewer, Timeline, Sidebar, Inspektor), ein-/ausblendbar, nie Browser **und** Timeline zugleich aus [S]. | Screenshot: Toolbar oben mit kleinen Gruppen-Capsules, Timeline und Viewer **flach, dunkel, dicht** [B]. Spuren: Video blau, Audio grün, Titel violett, Rollen-Farben [B]. | Dunkles Arbeitsfenster [B]. Hell-Variante: nicht verifiziert [U]. Selektion gelb/blau [B]. | https://support.apple.com/guide/final-cut-pro/final-cut-pro-interface-ver92bd100a/mac; https://www.apple.com/creator-studio/ (Bilder) |
| **Final Cut Pro** (iPad) | **Edit-Screen**: Browser oben rechts (Media/Content), Viewer oben (Picture-in-Picture möglich), Magnetic Timeline unten mit Jog-Wheel, Inspektor links unten (Tippen), Kamera-Button in der Toolbar [V]. | Screenshot: Mittig oben **Glas-Capsule** (Import, Kamera, Mikro, Stift), rechts Undo/Redo-Capsule, **Segmented-Glas** "Clip / Range / Edge", schwebendes **Viewer-Panel mit großem Radius**, schwebende Capsules unten, Aufnahme-Leiste links [B]. | Dunkel, Akzent Violett für ausgewählte Clips, Rot für Aufnahme [B]. | https://support.apple.com/guide/final-cut-pro-ipad/dev3de99654f/ipados; Creator-Studio-Seite |
| **Logic Pro** (Mac, Guide Version 13.0) | **Tracks-Bereich** (Mitte), **Control-Bar** oben mit Transport und Bereichs-Buttons (anpassbar), **Toolbar**, **Browser** (ersetzt in 13 die Library), **Inspektor** (Kürzel I), Smart Controls, Mixer, Editoren, List-Editoren, Note Pad, Project Audio [V]. | Screenshot Mac: dichte, flache dunkle Panes. **Transport** als Capsule in der Control-Bar, Plugin-Fenster schwebt mit abgerundeten Ecken [B]. Kein Glas in Spuren oder Mixer [B]. | Dunkel. Spurfarben kräftig (Grün Play, Gelb Cycle, Rot Record, Spuren in Blau/Türkis/Violett) [B]. | https://support.apple.com/guide/logicpro/main-window-interface-lgcpe9cc403a/mac; Creator-Studio-Seite |
| **Logic Pro** (iPad) | Loops-Browser **links** (Suche, Filterchips), Spuren Mitte, Transport und Position **oben mittig**, Werkzeug-Leiste (Trim, Loop, Scissors u. a.) und Snap rechts oben, Tab-Leiste unten für Browser, Smart Controls, Mixer [B]. | Eher flach, Tönungen auf Chips und Transport. Glas vor allem in den Kopf- und Fußleisten [B, unsicher]. | Dunkel, farbige Regionen [B]. | Creator-Studio-Seite, Logic-Seite |
| **Pixelmator Pro** (Mac) | **Layers-Sidebar** (links), **Canvas**, **Tools-Sidebar** (rechts), **Tool-Pane** (daneben), Toolbar oben (Farbwähler, Hintergrund entfernen, Dokumentinfo), **Tab-Leiste** unter der Toolbar, optionale **Info-Bar** über dem Canvas [V]. **Workspaces** Default, Photography, Design, Painting, Illustration [B]. | **Layers-Sidebar schwebt als Glas-Insel** über dem Canvas, mit großem Radius und Abstand zum Rand; Toolbar mit **Capsule-Gruppen** (Sidebar-Toggle, Zoom-Slider) in der Titelzeile [B]. Canvas fest. | Dunkel im Marketing, system-folgend [U]. Akzent **Pink/Rot** (Sichtbarkeits-Häkchen, Opazitäts-Slider) [B]. | https://support.apple.com/guide/pixelmator-pro/pixelmator-pro-interface-pix96e754af4/mac; Creator-Studio-Seite |
| **Pixelmator Pro** (iPad) | Layers-Panel links (schwebend), Werkzeug-Streifen **rechts** (vertikale Capsule), Kopfleiste mit Capsule-Gruppen (Zurück, Titel, Undo/Redo, Teilen), **schwebende Werkzeug-Optionsleiste unten** [B]. | **Alles Funktionale ist schwebendes Glas**, Canvas füllt den ganzen Bildschirm [B]. Beste Referenz für OpenPics auf Touch. | Dunkel, Akzent Pink/Rot [B]. | Creator-Studio-Seite (iPad-Bild) |
| **Motion** | Canvas, Ebenenliste, Timeline, HUD, Inspektor. Keine eigene Layout-Doku abgerufen [U]. | nicht verifiziert [U]. | nicht verifiziert [U]. | – |
| **Compressor** | Drei Ansichten **Current / Active / Completed** (Buttons oben), Presets/Locations-Pane links (Button oben links), Inspektor rechts oben [S]. Compressor 6.0 braucht macOS 26.6 [S]. | nicht verifiziert [U]. | nicht verifiziert [U]. | https://support.apple.com/guide/compressor/compressor-interface-cpsr8747af64/mac |
| **MainStage** | Vollbild-Oberfläche für Live-Auftritte, Perform-Modus, Patches, Channel-Strips, Screen-Controls [S]. Version 5.0.1 braucht macOS 26.1 und Apple Silicon [S]. | nicht verifiziert [U]. | nicht verifiziert [U]. | MainStage-Guide |
| **Keynote** (Mac) | **Folien-Navigator links**, Folie in der Mitte, **Format-Sidebar rechts** (per Toolbar-Button), Toolbar mit Wiedergabe- und Insert-Gruppen. Arbeits-Ansichten: Navigator, Nur Folie [S]. HIG nennt Keynote explizit als Beispiel für **Split View mit 3 Panes** (Navigator, Notizen, Inspektor) und für **Toolbar-Gruppen** (Präsentation, Wiedergabe, Einfügen) [V]. | Screenshot: Toolbar-Capsules (Play usw.) oben, Navigator links flach [B]. | System-folgend; Folien-Ton frei [B]. | https://support.apple.com/guide/keynote/change-the-working-view-tanae4979928/mac; HIG toolbars, split-views |
| **Pages / Numbers** | nicht abgerufen. | – | – | – |
| **Freeform** | Sidebar mit Kategorien, Toolbar mit Neues Board und Einfügen (Text, Form, Notiz, Datei) [S]. Session 310 nennt "Freeform's inline editing controls" als Vorbild für **schwebende Glas-Bearbeitungsleisten über dem Inhalt** [V]. Neue Funktionen (Formgenerierung) erst mit OS 27 [S]. | Inline-Leisten schweben als Glas [V]. | – | https://support.apple.com/guide/freeform/frfm9474646a9/mac |

**Wo sitzen die Shortcuts?** Pro Apps halten sie in Menüleiste und Tooltips, FCP ergänzt den Befehls-Editor (Option-Command-K), Logic bietet Key-Command-Fenster mit Voreinstellungen. HIG verlangt: jede Toolbar-Aktion muss auch als Menübefehl existieren [V]. Vollständige Listen: `kreativ-shortcuts.md`.

**Übertragbare Muster für Open** (abgeleitet [U], begründet durch die obigen Befunde):
1. Zwei Ebenen: flache dunkle Arbeitsfläche, darüber schwebende Glas-Inseln für Werkzeuge, Layers, Inspektor, Transport.
2. Toolbar mit höchstens drei Capsule-Gruppen, Primäraktion rechts getönt.
3. Bei Dichte (Timeline, Mixer, Eigenschaften) Rounded Rectangle statt Capsule, kleinere Controls.
4. Workspaces als Voreinstellungen (Pixelmator) für Foto, Design, Malen.
5. Touch-Variante: Werkzeugstreifen als vertikale Capsule am Rand, Optionsleiste als schwebende Capsule unten.

---

## 7. Übersetzung ins Web (Chromium, Electron, Safari)

### 7.1 Browser-Unterstützung (MDN-BCD, Abruf 2026-12-19) [V]
Quelle: https://github.com/mdn/browser-compat-data (Dateien `css/properties/backdrop-filter.json`, `css/at-rules/media.json`, `css/properties/corner-shape.json`, `css/types/color.json`, `css/types/easing-function.json`)

| Feature | Chrome/Edge | Firefox | Safari |
|---|---|---|---|
| `backdrop-filter` | 76 (Edge 79) | 103 (vor 123 nicht bei unbekanntem GPU-Hersteller) | **18** unprefixed, `-webkit-` seit 9 |
| `@media (prefers-reduced-transparency)` | 118 (experimentell) | 113 hinter Flag | **nein** |
| `@media (prefers-contrast)` | 96 | 101 | 14.1 |
| `@media (prefers-reduced-motion)` | 74 | 63 | 10.1 |
| `@media (forced-colors)` | 89 | 89 | 16 |
| `light-dark()` | 123 | 120 | 17.5 |
| `color-mix()` | 111 | 113 | 16.2 |
| `linear()` Easing (Feder aus Stützpunkten) | 113 | 112 | 17.2 |
| `corner-shape` (squircle usw.) | 139 | Preview | **27.3** |

Folgerung: **Safari kennt `prefers-reduced-transparency` nicht.** Open braucht eine eigene Einstellung "Transparenz reduzieren" (Schalter in den Einstellungen, in `localStorage` und als `data-`Attribut am Root) und koppelt sie zusätzlich an `prefers-contrast: more`.

### 7.2 Regeln aus MDN [V]
Quelle: https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter (Stand "last modified Nov 10, 2026")
- `backdrop-filter` filtert nur bis zur nächsten **Backdrop Root**. Backdrop Roots sind: `<html>`, Element mit `filter`, mit `opacity < 1`, mit `mask`/`clip-path`/`mask-image`, mit eigenem `backdrop-filter`, mit `mix-blend-mode` und `will-change` auf eines davon.
- Folge 1: Ein Vorfahre mit `opacity: .9` oder `filter` **kappt** den Blur. Glas-Inseln dürfen keinen solchen Vorfahren haben.
- Folge 2: Ein Glas-Element **in** einem anderen Glas-Element sieht nur dessen Inhalt, nicht den Hintergrund dahinter. Das entspricht Apples Regel "Glas tastet kein Glas ab" und bestätigt "kein Glas auf Glas". Innenliegende Elemente bekommen Füllung statt zweitem `backdrop-filter`.
- Syntax erlaubt `backdrop-filter: url(filters.svg#f) blur(4px) saturate(150%)`.

`prefers-reduced-transparency` (MDN): `reduce` signalisiert die Systemeinstellung (macOS: Bedienungshilfen > Anzeige > Transparenz reduzieren; iOS analog) [V].

### 7.3 Rezept: Glasfläche (Stufe T1, alle Browser)
```css
.glass {
  --r: var(--r-island);
  position: relative;
  isolation: isolate;
  border-radius: var(--r);
  background: var(--glass-fill);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
          backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  box-shadow:
    var(--glass-shadow),
    inset 0 0 0 .5px var(--glass-edge-outer),    /* feine Außenkontur */
    inset 0 1px 0 var(--glass-edge-top),          /* Licht von oben */
    inset 0 -1px 0 var(--glass-edge-bottom);      /* Rückseite */
}
/* Specular-Kante: Verlaufsring */
.glass::before {
  content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px;
  background: var(--glass-specular);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
          mask-composite: exclude;
  pointer-events: none;
}
```
Pointer-abhängiges Glanzlicht (T2): zwei CSS-Variablen `--mx`, `--my` per `pointermove`, ein `radial-gradient(circle at var(--mx) var(--my), rgba(255,255,255,.35), transparent 40%)` als weitere Hintergrundschicht. Bei `prefers-reduced-motion: reduce` statisch lassen.

### 7.4 Rezept: Konzentrische Radien per CSS-Variablen
```css
:root {
  --r-window: 28px;         /* Außenform (Electron-Fenster, App-Stage) */
  --inset-island: 10px;     /* Abstand Insel zu Fensterrand */
  --r-island: max(calc(var(--r-window) - var(--inset-island)), 12px);
  --pad-island: 8px;        /* Innenabstand der Insel */
}
.island > .control-group { border-radius: max(calc(var(--r-island) - var(--pad-island)), 8px); }
.capsule { border-radius: calc(infinity * 1px); } /* oder 9999px als Fallback */
```
Dies bildet "Concentric with fallback radius" nach (Apple Session 356): der berechnete Wert gilt beim Verschachteln, `max(...)` liefert den Fallback. Optional zusätzlich `corner-shape: squircle` als Fortschrittsverbesserung (Chrome 139, Safari 27.3; Firefox nur Preview) [V BCD]. Hinweis: Mit `corner-shape` ändert sich die Optik des Radius, die Konzentrizitätsformel bleibt nur näherungsweise richtig [U].

### 7.5 Rezept: Scroll-Edge-Effekt
Soft: ein Streifen (Höhe = Toolbar-Höhe + 12 bis 24 px) oben am Scroll-Container, `mask-image: linear-gradient(#000 0 40%, transparent)` auf einer Kopie mit `backdrop-filter: blur(8px)`, dazu ein Farbverlauf aus der Hintergrundfarbe (Deckkraft 0,85 auf 0). Hard (angeheftete Spaltenköpfe, Tabellen): gleichmäßige, fast deckende Fläche über Toolbar und Zubehör, Haarlinie unten. Nur aktiv, wenn tatsächlich Inhalt unter dem Streifen liegt (IntersectionObserver oder `scrollTop > 0`). Entspricht der Apple-Regel "nicht dekorativ" [U Umsetzung, V Regel].

### 7.6 Rezept: Lichtbrechung per SVG (Stufe T3)
```html
<svg width="0" height="0" aria-hidden="true">
  <filter id="lens" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feImage href="data:image/png;base64,..." result="map"/>   <!-- Displacement-Map pro Formgröße -->
    <feDisplacementMap in="SourceGraphic" in2="map" scale="24" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
</svg>
```
```css
.glass--lens { backdrop-filter: url(#lens) blur(2px) saturate(1.8); }
```
Befund (Suchtreffer: Blogs, WebKit-Bug 245510, Mozilla-Idee, Mozilla-Bug 2085499, [S]):
- `backdrop-filter: url()` rendert zuverlässig nur in **Chromium** (und damit in **Electron**). Safari und Firefox rendern es **nicht** oder verwerfen den Filter.
- Safari parst die Deklaration, zeichnet aber nichts. `@supports (backdrop-filter: url(#x))` liefert deshalb ein **falsches Positiv**. Erkennung nur über Engine-Prüfung (`navigator.userAgentData?.brands` enthält "Chromium", Electron-Flag der Shell) plus Fallback auf T1.
- Die Displacement-Map ist **formabhängig** (feste Rechtecke mit Radius und Kreise). Bei Größenänderung muss die Map neu erzeugt werden.
- Safari cacht SVG-Filterergebnisse nach Filter-ID. Nach Änderung der Map **neue ID** vergeben.
- Chromium hat (laut Mozilla-Bug 2085499, Titel "Disable FEDisplacementMap for animated CSS backdrop-filter") `feDisplacementMap` für **animierte** Backdrop-Filter abgeschaltet. T3 nur **statisch** (Zustandswechsel per Klasse, nicht per Transition des Filters).
- Race: Wird die CSS-Referenz vor dem Einhängen des SVG ausgewertet, blitzt die Fläche transparent. Das SVG muss vor dem ersten Rendern im DOM stehen.
- Performance: keine belastbaren Messwerte gefunden. Praxisregel von mir [U]: höchstens 2 bis 3 T3-Elemente gleichzeitig, nur kleine Flächen (Schaltergruppen, Popovers), nie Sidebars oder Vollbild-Flächen.

### 7.7 Performance-Budget (abgeleitet [U])
- Blur-Radius ≤ 32 px, große Flächen (Sidebar über 600 px Höhe) mit ≤ 24 px.
- Gleichzeitig sichtbare Glasebenen: ≤ 6. Keine verschachtelten `backdrop-filter`.
- Keine `transition` auf `backdrop-filter` oder `blur()`. Stattdessen Deckkraft, `transform`, Hintergrundfarbe animieren.
- Elektron: GPU-Beschleunigung nicht abschalten. Transparente Fenster (`transparent: true`) nur bei Bedarf.
- Messung vor Release: Frame-Zeit bei 4K, Scrollen unter Glas, 120 Hz.

### 7.8 Fallbacks
```css
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .glass { background: var(--surface-solid); }
}
/* Variante A: Medienabfrage (Chromium, Firefox-Flag) und Kontrast */
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active) {
  .glass { background: var(--surface-solid); backdrop-filter: none; -webkit-backdrop-filter: none;
           box-shadow: 0 0 0 1px var(--edge-solid); }
  .glass::before { display: none; }
}
/* Variante B: In-App-Schalter (Pflicht, weil Safari die Medienabfrage nicht kennt) */
:root[data-reduce-transparency="true"] .glass {
  background: var(--surface-solid); backdrop-filter: none; -webkit-backdrop-filter: none;
  box-shadow: 0 0 0 1px var(--edge-solid);
}
:root[data-reduce-transparency="true"] .glass::before { display: none; }
@media (prefers-reduced-motion: reduce) {
  .glass, .glass * { transition-duration: .01ms !important; }
}
```
Beide Blöcke müssen denselben Inhalt haben. Einfacher: Tokens (`--glass-fill`, `--glass-blur`) auf dem Root umschalten, dann braucht `.glass` nur eine Regel. [U Umsetzungshinweis]

Apple-Entsprechungen [V]: Reduce Transparency = frostiger, verdeckt mehr; Increase Contrast = fast schwarz/weiß mit Kontur; Reduce Motion = weniger Intensität, keine Elastik.

### 7.9 Morphing und Federn im Web (abgeleitet [U])
- Apple-Idee: Glasformen in einem Container verschmelzen und trennen sich nach Abstand (`spacing`). Web: gemeinsame Hintergrundschicht je Gruppe, einzelne Items in `border-radius`-Capsule; Verschmelzen per **FLIP** (Größe, Position, Radius per Web Animations API). SVG-"Gooey"-Filter (Blur + Kontrast-Matrix) ist möglich, aber kollidiert mit Backdrop-Filter und ist teuer. Empfehlung: FLIP ohne Gooey.
- Federn: `linear()` (Chrome 113, Firefox 112, Safari 17.2 [V BCD]) mit vorberechneten Stützpunkten, oder JS-Feder (Masse 1, Steifigkeit k = (2π/T)², Dämpfung c = 2·ζ·√k; ζ = 1 − bounce) [U].
- Presets in Abschnitt 9.

---

## 8. Konsequenzen für Open-Suite und OpenHarness

1. Die **Struktur** (zwei Ebenen, Glas-Inseln, Capsule-Gruppen, ≤ 3 Gruppen) ist übertragbar und gewünscht. Die **Optik** bleibt eigenständig: eigene Akzentfarben je App, eigene Ikonografie (Suite-Icons), kein Apple-Logo, keine Apple-Symbole (SF Symbols sind nur für Apple-Plattformen lizenziert [U, nicht geprüft]).
2. Pro-Arbeitsflächen (Timeline in OpenVids, Spuren in OpenSounds, Canvas in OpenPics und OpenIcons) bleiben **flach und dicht**. Glas nur auf Werkzeug-, Layer- und Inspektor-Inseln.
3. Reduzierte Transparenz muss **ohne** `prefers-reduced-transparency` funktionieren (Safari). In-App-Schalter ist Pflicht.
4. Auf Touch (grober Zeiger, iPad-Safari, PWA): Werkzeugstreifen als vertikale Capsule am Rand, Optionsleiste als schwebende Capsule unten (Pixelmator-iPad-Muster), Hit-Fläche ≥ 44 px.
5. Electron-Desktop darf T3 (SVG-Lens) für wenige statische Elemente nutzen. Web-Safari bleibt bei T1/T2.

---

## 9. Design-Tokens für Open (abgeleitet und begründet)

Alle Zahlenwerte sind **[U] eigene Festlegungen**, abgeleitet aus den belegten Regeln (Konzentrizität, 35 % Dimmschicht, 44 pt Hit-Region, 1-pt-Divider, drei Toolbar-Gruppen, Text-Styles). Sie sind keine Apple-Maße. Begründung steht je Zeile.

### 9.1 Radien und Abstände
| Token | Wert | Begründung |
|---|---|---|
| `--r-window` | 28px | Fenster mit Toolbar sollen größer sein als Inselradien (Session 310). Zahl ist Schätzung. |
| `--inset-island` | 10px | Schwebende Inseln mit sichtbarem Abstand zum Rand (Sidebar "inset"). |
| `--r-island` | `max(var(--r-window) - var(--inset-island), 12px)` = 18px | Konzentrizitätsformel (Session 356). |
| `--pad-island` | 8px | Innenabstand, 8-pt-Raster (HIG nennt ihn nicht, übliche Praxis). |
| `--r-control-inner` | `max(var(--r-island) - var(--pad-island), 8px)` = 10px | Rounded-Rect für mini/small/medium in Inseln. |
| Capsule | `calc(infinity * 1px)` | Large/XL als Capsule (Session 310). |
| `--r-popover` | 16px | Größere Glasflächen runder (Material "dicker", Session 219). |
| `--r-sheet` | 24px | Sheets mit erhöhtem Radius (Doku "Adopting Liquid Glass"). |
| `--gap-group` | 8px | Fester Abstand zwischen Toolbar-Gruppen (`ToolbarSpacer` fixed). |
| `--gap-item` | 2px | Abstand innerhalb einer Gruppe (gemeinsamer Glasträger). |
| `--divider` | 1px | Thin Divider "1 point" (HIG split-views). |

### 9.2 Control-Höhen (Desktop-Zeiger) und Touch
| Größe | Desktop | Touch (`pointer: coarse`) | Form | Begründung |
|---|---|---|---|---|
| mini | 22px | 32px | Rounded Rect (r 6) | Dichte Inspektoren. |
| small | 26px | 36px | Rounded Rect (r 8) | Standard in Pro-Panels. |
| medium | 30px | 40px | Rounded Rect (r 9) | Standardbutton. |
| large | 36px | 44px | Capsule | Große Controls = Capsule (Session 310). |
| xlarge | 44px | 52px | Capsule, optional getönt | Wichtigste Aktion je Ansicht. |
Hit-Region mindestens 44x44 (HIG buttons). Kleinere Controls erhalten unsichtbare Polsterung per `::after`.

### 9.3 Typoskala (aus HIG-macOS-Tabelle, px = pt)
| Token | Größe/Zeilenhöhe | Gewicht | Einsatz |
|---|---|---|---|
| `--t-large-title` | 26/32 | 400 (betont 700) | Startseiten. |
| `--t-title-1` | 22/26 | 400 | Abschnittstitel. |
| `--t-title-2` | 17/22 | 400 | Panel-Titel. |
| `--t-title-3` | 15/20 | 400 (betont 600) | Gruppenüberschrift. |
| `--t-headline` | 13/16 | 700 | Label Fett. |
| `--t-body` | 13/16 | 400 | Standardtext Desktop. |
| `--t-callout` | 12/15 | 400 | Sekundär. |
| `--t-subhead` | 11/14 | 400 | Beschriftung in Inseln. |
| `--t-footnote` | 10/13 | 400 | Minimum (HIG macOS 10 pt). |
Touch-Skala (`pointer: coarse`): Body 17/22, Headline 17/22 (600), Callout 16/21, Subhead 15/20, Footnote 13/18, Caption 12/16 (iPad-Tabelle). Schrift: `font: 13px/16px system-ui, -apple-system, "Segoe UI", "Inter", sans-serif;` Tracking nur bei Display-Größen leicht negativ (Apple-Tabelle: 17 pt -0,43 pt, 13 pt -0,08 pt).

### 9.4 Glas: Hell und Dunkel
| Token | Hell | Dunkel | Begründung |
|---|---|---|---|
| `--glass-blur` (Regular, kleine Elemente) | 16px | 16px | Blur genug für Lesbarkeit, günstig. |
| `--glass-blur-large` (Sidebar, Inspektor, Popover) | 28px | 28px | Größere Fläche = "dicker" (Session 219). |
| `--glass-blur-clear` | 8px | 8px | Clear = möglichst durchsichtig. |
| `--glass-sat` | 180% | 160% | Farbdurchlass wie "Lensing" nachahmen, Dunkel weniger, sonst Banding. |
| `--glass-fill` (Regular) | `rgba(255,255,255,.52)` | `rgba(32,32,38,.52)` | Deckt Text-Kontrast ab (Ziel 4,5:1), Hintergrund bleibt sichtbar. |
| `--glass-fill-clear` | `rgba(255,255,255,.18)` | `rgba(255,255,255,.08)` | Clear nur über Medien. |
| `--dim-clear` | `rgba(0,0,0,.35)` | `rgba(0,0,0,.35)` | Apples dokumentierte 35 % Dimm-Schicht [V]. |
| `--glass-fill-tint` | Akzent 78 % über Regular | Akzent 70 % über Regular | Tönung nur Primäraktion (Session 219). |
| `--glass-edge-outer` | `rgba(0,0,0,.08)` | `rgba(255,255,255,.14)` | Haarkontur gegen Hintergrund. |
| `--glass-edge-top` | `rgba(255,255,255,.85)` | `rgba(255,255,255,.28)` | Lichtkante oben. |
| `--glass-edge-bottom` | `rgba(0,0,0,.06)` | `rgba(0,0,0,.35)` | Gegenkante unten. |
| `--glass-specular` | `linear-gradient(135deg,rgba(255,255,255,.9),rgba(255,255,255,0) 38%,rgba(255,255,255,.35))` | `linear-gradient(135deg,rgba(255,255,255,.45),rgba(255,255,255,0) 38%,rgba(255,255,255,.14))` | Verlaufsring als Lichtbrechung. |
| `--glass-shadow` | `0 8px 32px rgba(20,20,40,.14), 0 1px 3px rgba(20,20,40,.10)` | `0 10px 36px rgba(0,0,0,.48), 0 1px 3px rgba(0,0,0,.4)` | Tiefenstaffelung, über Text stärker (Session 219): bei Scroll unter der Insel Schattendeckkraft +30 %. |
| `--shadow-popover` | `0 18px 48px rgba(20,20,40,.22)` | `0 20px 56px rgba(0,0,0,.6)` | Größere Elemente = tiefere Schatten (Session 219). |
| `--surface-solid` (Reduce-Fallback) | `#f2f2f6` | `#1d1d22` | Opak ohne Blur, Kontrast ≥ 7:1 zu Text. |
| `--edge-solid` | `rgba(0,0,0,.35)` | `rgba(255,255,255,.45)` | Increase Contrast: sichtbare Kontur. |
| `--stage-bg` (Arbeitsfläche) | `#e9e9ee` | `#121216` | Flache Inhaltsebene hinter den Inseln. |
Arbeitsflächen (Canvas, Timeline) bekommen **kein** Glas: `--workspace-bg` Hell `#f6f6f9`, Dunkel `#16161a`; Pro-Apps sind im Referenzmaterial dunkel [B].

### 9.5 Scroll-Edge
| Token | Wert |
|---|---|
| `--edge-soft-height` | 28px (zusätzlich zur Leistenhöhe) |
| `--edge-soft-blur` | 8px |
| `--edge-hard-opacity` | 0,94 (Hell), 0,92 (Dunkel) |

### 9.6 Bewegung (Federn)
| Preset | Dauer | Bounce | ζ | Einsatz |
|---|---|---|---|---|
| `--spring-smooth` | 0,5 s | 0 | 1,0 | Panels öffnen, Inspektor ein/aus. |
| `--spring-snappy` | 0,5 s | 0,15 | 0,85 | Toolbar-Umschalten, Tab-Wechsel. |
| `--spring-bouncy` | 0,5 s | 0,30 | 0,70 | Glas-Morphing, Popover aus Button. |
| `--spring-press` | 0,18 s | 0 | 1,0 | Pressed-State (Skalierung 0,96). |
Formel: Steifigkeit k = (2π / Dauer)², Dämpfung c = 2·ζ·√k bei Masse 1. Bei `prefers-reduced-motion` Dauer ≤ 0,01 s, kein Skalieren.

### 9.7 Akzentfarben (Open-eigen, nicht Apple)
Die Akzentfarbe ist je App frei wählbar (Suite-Identität). Regeln: nur auf Primäraktion, Selektion und Fortschritt, nie flächig auf mehreren Glasinseln. Je Akzent drei Varianten (Hell, Dunkel, Hoher Kontrast), Kontrast mindestens 4,5:1 zu Text (HIG color/accessibility [V]).

---

## 10. Unsicherheiten und offene Punkte
1. **Absolute Radien und Control-Höhen von macOS Tahoe/27** sind nirgends offiziell dokumentiert. Alle Zahlen oben sind eigene Festlegungen. Vor Pixel-Review per Vergleichsscreenshot auf echter Hardware prüfen.
2. **macOS-27-Änderungen** (Tönungs-Schieberegler, Sidebar bis zum Rand, vereinheitlichte Radien) nur aus Presse bekannt [S]. Apple-Newsroom-Seite zu WWDC26 nicht abgerufen.
3. **Hell/Dunkel-Verhalten und Akzentfarben von Motion, Compressor, MainStage, Pages, Numbers, FCP-Hell** nicht verifiziert.
4. **Systemfarben** (Hex) in den HIG-Daten leer, bewusst nicht ergänzt.
5. **Federzahlen** (0,5 s, 0 / 0,15 / 0,3) sind Modellwissen, nicht aus der Apple-Doku.
6. **SF-Pro- und SF-Symbols-Lizenz** nicht geprüft, daher Systemschrift-Stack.
7. **SVG-Lens**: Performance nicht gemessen. Firefox-Verhalten ab Version 162 laut Mozilla-Bug möglicherweise geändert [S].
8. Creator-Studio-Screenshots stammen aus Marketing-Bildern. Sie zeigen idealisierte Zustände, nicht jeden Dialog.
9. **Adobe-Quellen** (helpx.adobe.com) waren nicht lesbar, siehe `kreativ-shortcuts.md`.

## 11. Quellenverzeichnis (Abruf 2026-12-19)
- HIG (JSON-Daten): materials, toolbars, layout, sidebars, typography, color, motion, buttons, windows, scroll-views, split-views, panels, popovers, sheets, accessibility, dark-mode unter https://developer.apple.com/design/human-interface-guidelines/
- WWDC25: https://developer.apple.com/videos/play/wwdc2025/219/ (Meet Liquid Glass), /356/ (Get to know the new design system), /323/ (Build a SwiftUI app with the new design), /310/ (Build an AppKit app with the new design), /284/ (UIKit; nicht ausgewertet)
- Apple-Doku: https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views, /glasseffectcontainer, /glass, /concentricrectangle, /toolbarspacer, https://developer.apple.com/documentation/appkit/nsglasseffectview, /nsglasseffectcontainerview, https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass
- Newsroom: https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/, https://www.apple.com/newsroom/2026/01/introducing-apple-creator-studio-an-inspiring-collection-of-creative-apps/, https://www.apple.com/newsroom/2026/06/apple-creator-studio-gets-smarter-faster-and-more-connected/
- Produktseiten und Bilder: https://www.apple.com/creator-studio/, https://www.apple.com/final-cut-pro/, https://www.apple.com/logic-pro/, https://www.apple.com/pixelmator-pro/
- Support-Guides: Final Cut Pro (Mac/iPad), Logic Pro 13.0, Pixelmator Pro, Keynote, Freeform, Compressor unter https://support.apple.com/guide/
- MDN: https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter, .../@media/prefers-reduced-transparency, .../prefers-contrast, .../corner-shape; BCD: https://github.com/mdn/browser-compat-data
- Sekundär [S]: WebKit-Bug 245510, Mozilla-Bug 1972363 und 2085499, Blogs zu Liquid Glass in CSS (ekino, dev.to), Cult of Mac und 9to5Mac zu macOS 27.
