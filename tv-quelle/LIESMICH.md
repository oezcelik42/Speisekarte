# Quellen der Bildschirmkarten

Hier liegen die Vorlagen, aus denen die Videos in `tv/media/` entstehen. Bisher waren nur die fertigen Videos
gespeichert. Deshalb sind am 01.12.2026 zwei Karten als HTML-Bühne nachgebaut worden, mit derselben Gestaltung wie
vorher (am alten Video nachgemessen, Abweichung 1–3 Pixel):

- `spezial/index.html` – Türkische Spezialitäten, 1920 × 1080, 10 s Schleife: Gözleme, Gözleme-Teller,
  Linsensuppe (neu, Brot und Zitrone inklusive), Börek, Sandwiches. Ein Lichtband wandert alle 2,5 s weiter:
  Gözleme, Suppe, Börek, Sandwiches.
- `desserts/index.html` – Türkische Desserts, 1920 × 1080, 10 s Schleife: Katmer, Künefe, Baklava (vier Sorten),
  Extra Eis. Künefe und Katmer mit den Fotos des Kunden vom 01.12.2026 (`assets/img/kuenefe-foto.webp`,
  `katmer-foto.webp`, dieselben Freisteller wie im Außen-TV). Hervorhebung wie bisher alle 3⅓ s: Katmer, Künefe,
  Baklava – die Fläche hellt auf, die Überschrift wird gold, das Bild wächst ein wenig, auf dem Eis funkelt es.

Die übrigen Bilder kommen aus `assets/img/` (dieselben wie in der QR-Speisekarte; die QR-Speisekarte zeigt bei Künefe
und Katmer noch die alten Bilder). Im Browser über einen kleinen Server ansehen: `python3 -m http.server` im
Repository, dann `http://localhost:8000/tv-quelle/spezial/` bzw. `/tv-quelle/desserts/`.

- `render.cjs` – rendert eine Karte als PNG-Folge nach `tv-quelle/arbeit/` (Playwright; `arbeit/` geht nicht ins Git).
- `kodieren.py` – kodiert fernsehtauglich: H.264 High, Level 4.0, Schlüsselbild alle 2 s, BT.709, CRF 20.
  Die Wechselkarte Desserts + Spezialitäten zusätzlich mit x264 fastdecode, weil ihr Fernseher stark hing.
  Sie entsteht aus beiden PNG-Folgen und aktualisiert auch die Übersichtskachel (beide Karten).

## Neu bauen

```
node tv-quelle/render.cjs spezial                  # 300 Bilder, ca. 2 min
node tv-quelle/render.cjs desserts                 # 300 Bilder, ca. 2 min
python3 tv-quelle/kodieren.py spezial              # tv/media/spezial.mp4, Standbild, Kachel
python3 tv-quelle/kodieren.py desserts             # tv/media/desserts.mp4, Standbild, Kachel
python3 tv-quelle/kodieren.py desserts-spezial     # tv/media/desserts-spezial.mp4, Standbild, Kachel (braucht beide Folgen)
```

Danach in `tv/karten.json` und in der Seite der Karte (`data-src`) die Zahl hinter `?v=` erhöhen.

Die Allergene der Linsensuppe fehlen noch. Sobald sie feststehen, in `spezial/index.html` hinter „Linsensuppe“
ein `<sup>…</sup>` setzen wie bei den anderen Gerichten und neu bauen.
