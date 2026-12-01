# Quellen der Bildschirmkarten

Hier liegen die Vorlagen, aus denen die Videos in `tv/media/` entstehen. Bisher waren nur die fertigen Videos
gespeichert. Deshalb ist die Karte „Türkische Spezialitäten“ am 01.12.2026 als HTML-Bühne nachgebaut worden, mit
derselben Gestaltung wie vorher und neu mit der Linsensuppe.

- `spezial/index.html` – Türkische Spezialitäten, 1920 × 1080, 10 s Schleife: Gözleme, Gözleme-Teller,
  Linsensuppe (neu), Börek, Sandwiches. Ein Lichtband wandert alle 2,5 s weiter: Gözleme, Suppe, Börek, Sandwiches.
  Bilder kommen aus `assets/img/` (dieselben wie in der QR-Speisekarte).
  Im Browser über einen kleinen Server ansehen: `python3 -m http.server` im Repository, dann
  `http://localhost:8000/tv-quelle/spezial/`.
- `render.cjs` – rendert eine Karte als PNG-Folge nach `tv-quelle/arbeit/` (Playwright; `arbeit/` geht nicht ins Git).
- `kodieren.py` – kodiert fernsehtauglich: H.264 High, Level 4.0, Schlüsselbild alle 2 s, BT.709, CRF 20.
  Die Wechselkarte Desserts + Spezialitäten zusätzlich mit x264 fastdecode, weil ihr Fernseher stark hing.
  Der Desserts-Teil kommt aus `tv/media/desserts.mp4`, weil dessen Quelle noch fehlt.

## Neu bauen

```
node tv-quelle/render.cjs spezial                  # 300 Bilder, ca. 2 min
python3 tv-quelle/kodieren.py spezial              # tv/media/spezial.mp4, Standbild, Kachel
python3 tv-quelle/kodieren.py desserts-spezial     # tv/media/desserts-spezial.mp4, Kachel
```

Danach in `tv/karten.json` und in der Seite der Karte (`data-src`) die Zahl hinter `?v=` erhöhen.

Die Allergene der Linsensuppe fehlen noch. Sobald sie feststehen, in `spezial/index.html` hinter „Linsensuppe“
ein `<sup>…</sup>` setzen wie bei den anderen Gerichten und neu bauen.
