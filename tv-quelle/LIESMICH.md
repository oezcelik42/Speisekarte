# Quellen der Bildschirmkarten

Hier liegen die Vorlagen, aus denen die Videos in `tv/media/` entstehen. Bisher waren nur die fertigen Videos
gespeichert. Deshalb sind am 01.12.2026 zwei Karten als HTML-Bühne nachgebaut worden, mit derselben Gestaltung wie
vorher (am alten Video nachgemessen, Abweichung 1–3 Pixel):

- `spezial/index.html` – Türkische Spezialitäten, 1920 × 1080, 10 s Schleife: Gözleme, Gözleme-Teller,
  Linsensuppe (mit Brot und Zitrone) und Tomatensuppe (neu) in einem Feld, Börek, Sandwiches. Ein Lichtband wandert alle 2,5 s weiter:
  Gözleme, Suppen, Börek, Sandwiches.
- `desserts/index.html` – Türkische Desserts, 1920 × 1080, 10 s Schleife: Katmer, Künefe, Baklava (vier Sorten),
  Extra Eis. Künefe und Katmer mit den Fotos des Kunden vom 01.12.2026 (`assets/img/kuenefe-foto.webp`,
  `katmer-foto.webp`, dieselben Freisteller wie im Außen-TV). Hervorhebung wie bisher alle 3⅓ s: Katmer, Künefe,
  Baklava – die Fläche hellt auf, die Überschrift wird gold, das Bild wächst ein wenig, auf dem Eis funkelt es.
- `warm/index.html` – Warme Getränke, 1920 × 1080, 12 s Schleife (nachgebaut am 05.12.2026): Kaffee, Mit Milchschaum,
  Espresso, Türkischer Kaffee, Spezialitäten, Tee, je 2 s hervorgehoben wie bisher (ab 0,2 s). Neu ist unten die
  Leiste „Sirup nach Wahl“: je Sirup + 0,50 €, Vanille, Karamell, Haselnuss. Sie liegt genau dort, wo auf der kalten
  Karte die Leiste „Milch nach Wahl“ liegt, damit die Überblendung in der Wechselkarte ruhig bleibt. Die Abschnitte
  sind dafür etwas zusammengerückt (Zeilenabstand 46 statt 54 px). Hintergrund, Kopf und Schriftgrößen sind an der
  alten Karte nachgemessen; der Hintergrund ist dort mittig ausgeleuchtet (anders als bei Desserts/Spezialitäten).
  Ein Lichtschein läuft bei 5–7 s einmal über die Sirup-Leiste.

Die kalte Getränkekarte hat weiterhin keine Quelle; für die Wechselkarte Getränke liest `kodieren.py` sie aus
`tv/media/kalt.mp4`.

### Testfassung „Getränke neu“ (`tv/getraenke-neu/`)

Ihre Vorlage (HyperFrames-Projekt `getraenke-heiss-kalt`) liegt nicht hier. Für den Sirup (05.12.2026) wird deshalb das
fertige Original umgebaut: das Video aus Commit `96aedbd` (vor der Neukodierung vom 02.11.). Der Ablauf darin ist aus dem
Video selbst vermessen:

| Bilder (30 fps) | Zeit | Was passiert |
|---|---|---|
| 0–870 | 0–29 s | Übersicht: links warme, rechts kalte Getränke |
| 870–906 | 29–30,2 s | die beiden Hälften gleiten wie Türen je 960 px nach außen (power3.inOut) und geben die warme Karte frei |
| 870–1230 | 29–41 s | warme Karte, ihr Bild k = f − 870 (alle 360 Bilder einmal) |
| 1200–1230 | 40–41 s | die kalte Karte schiebt sich von rechts darüber (1920 px), die warme weicht 320 px nach links |
| 1230–1524 | 41–50,8 s | kalte Karte |
| 1524–1560 | 50,8–52 s | die Türen schließen sich wieder über der kalten Karte, nahtlos zurück zu Bild 0 |

Türen und kalte Karte werfen weiche Schatten (am Rand halbe Helligkeit, nach 120 px keine mehr); deshalb sind auch im
Stand die Bildränder dunkler. Was `kodieren.py getraenke-neu` ändert:

- **Warme Karte:** Wo sie zu sehen ist, schätzt das Skript pro Bild und Spalte, wie hell die alte Karte (Commit
  `152ec0b`) dort im Original erscheint (Original ≈ g · alt + o, Schatten stecken in g), und setzt die neue Karte aus
  `arbeit/warm/` mit denselben Werten ein. Beim Schieben wird sie genauso um Bruchteile von Pixeln versetzt.
- **Übersicht:** unten links die Zeile „Sirup nach Wahl · je Sirup + 0,50 € · Vanille · Karamell · Haselnuss“
  (`getraenke-neu/index.html`, von `render.cjs` als PNG mit Alphakanal gespeichert). Sie sitzt bündig unter den Listen
  (x 45–915, y 1023–1047), unter der Hervorhebung von Spezialitäten und Tee (endet bei y 1007), und fährt mit der linken
  Tür mit.
- Alles andere (Übersicht, kalte Karte, Übergänge) bleibt das Original. Standbild und Kachel: Bild 90 (3 s).

Die übrigen Bilder kommen aus `assets/img/` (dieselben wie in der QR-Speisekarte; die QR-Speisekarte zeigt bei Künefe
und Katmer noch die alten Bilder). Im Browser über einen kleinen Server ansehen: `python3 -m http.server` im
Repository, dann `http://localhost:8000/tv-quelle/spezial/` bzw. `/tv-quelle/desserts/`.

- `render.cjs` – rendert eine Karte als PNG-Folge nach `tv-quelle/arbeit/` (Playwright; `arbeit/` geht nicht ins Git).
- `kodieren.py` – kodiert fernsehtauglich: H.264 High, Level 4.0, Schlüsselbild alle 2 s, BT.709, CRF 20.
  Die Wechselkarte Desserts + Spezialitäten zusätzlich mit x264 fastdecode, weil ihr Fernseher stark hing.
  Sie entsteht aus beiden PNG-Folgen und aktualisiert auch die Übersichtskachel (beide Karten).
  Die Wechselkarte Getränke (warm + kalt) ist wie bisher normal kodiert; in ihrer Kachel wird nur die hintere,
  warme Karte ersetzt. In beiden Kacheln wird die hintere Karte bis an den Rahmen der vorderen ersetzt (x 177,
  y 93); vorher blieb dort ein 7 px schmaler Streifen der alten Karte stehen.

## Neu bauen

```
node tv-quelle/render.cjs spezial                  # 300 Bilder, ca. 2 min
node tv-quelle/render.cjs desserts                 # 300 Bilder, ca. 2 min
python3 tv-quelle/kodieren.py spezial              # tv/media/spezial.mp4, Standbild, Kachel
python3 tv-quelle/kodieren.py desserts             # tv/media/desserts.mp4, Standbild, Kachel
python3 tv-quelle/kodieren.py desserts-spezial     # tv/media/desserts-spezial.mp4, Standbild, Kachel (braucht beide Folgen)
node tv-quelle/render.cjs warm                     # 360 Bilder, ca. 1 min
python3 tv-quelle/kodieren.py warm                 # tv/media/warm.mp4, Standbild, Kachel
python3 tv-quelle/kodieren.py getraenke            # tv/media/getraenke.mp4, Standbild, Kachel (warm aus PNG, kalt aus kalt.mp4)
node tv-quelle/render.cjs getraenke-neu            # nur die Sirup-Zeile, 1 Bild mit Alphakanal
python3 tv-quelle/kodieren.py getraenke-neu        # tv/media/getraenke-neu.mp4, Standbild, Kachel (braucht auch arbeit/warm/)
```

Danach in `tv/karten.json` und in der Seite der Karte (`data-src`) die Zahl hinter `?v=` erhöhen.

Das Bild der Tomatensuppe ist KI-erstellt (nach dem echten Foto der Linsensuppe, gleicher Teller) und soll durch ein
echtes Foto ersetzt werden: `assets/img/tomatensuppe.webp` und, nur die Schale, `tomatensuppe-schale.webp`.

Die Allergene von Linsensuppe und Tomatensuppe fehlen noch. Sobald sie feststehen, in `spezial/index.html` hinter „Linsensuppe“
ein `<sup>…</sup>` setzen wie bei den anderen Gerichten und neu bauen.
