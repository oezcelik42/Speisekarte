# Speisekarte Helvacı – Hinweise für Claude

Website von Helvacı Yakub Efendi (türkische Desserts und Kaffee, Skyline Plaza Frankfurt), veröffentlicht mit GitHub
Pages aus `main`: https://oezcelik42.github.io/Speisekarte/. Ein Push auf `main` ist nach etwa einer Minute live.

## Was wo steht

- **QR-Speisekarte** `index.html`: wird gebaut, nie von Hand bearbeiten. Produkte, Preise und Texte (Deutsch,
  Türkisch, Englisch) stehen in `assets-src/menu_data.py`, die Gestaltung in `assets-src/template.html`. Danach
  `python3 assets-src/build.py`. Neue Produkte brauchen alle drei Sprachen. Fotos liegen in `assets/img/` (WebP).
- **Bildschirmkarten** (Fernseher) unter `tv/`: je Bildschirm ein Ordner mit `index.html`, die Videos in `tv/media/`.
  Anleitung: README.md (Abschnitt Bildschirmkarten) und `tv-quelle/LIESMICH.md`.
  - Mit Quelle (HTML-Bühne `tv-quelle/<name>/index.html`): `spezial`, `desserts`, `warm`. Neu bauen mit
    `node tv-quelle/render.cjs <name>` und `python3 tv-quelle/kodieren.py <name>`. Danach auch die Wechselkarten neu
    kodieren, in denen die Karte steckt: `desserts-spezial` (spezial + desserts), `getraenke` (warm + kalt),
    `getraenke-neu` (Testfassung, braucht `tv-quelle/arbeit/warm/`).
  - Ohne Quelle, nur das fertige Video: `kalt`, `helva` (`helva-wechsel.mp4`), Außen-TV (`aussen-winter.mp4`) und die
    Übersicht am Anfang von `getraenke-neu`.
  - Neue Videofassung: die Zahl hinter `?v=` in `tv/karten.json` **und** im `data-src` der Seite erhöhen (Datum
    JJJJMMTT; steht dort schon heute oder ein späteres Datum, eins höher). Sonst holen die Fernseher sie nicht.
  - Fernsehtauglich kodieren (macht `kodieren.py`): H.264 High, Level 4.0, Schlüsselbild alle 2 s, BT.709, CRF 20,
    höchstens 8 Mbit/s, ohne Ton.
- **Website-Entwurf** `entwurf/`: fertige Seiten aus dem privaten Website-Projekt, für Suchmaschinen gesperrt
  (`noindex`). Hier nichts von Hand ändern, die nächste Kopie überschreibt es.
- **Kamera-App** `kamera/`: fertige Seite und Android-App (`helvaci-kamera.apk`) aus dem privaten Website-Projekt, für
  Suchmaschinen gesperrt. Nichts von Hand ändern: `version.json` enthält Prüfsummen, damit holt sich die App neue
  Fassungen. Passt eine Datei nicht dazu, bleibt sie bei der alten.
- **Preise kommen mehrfach vor**: in der QR-Speisekarte und auf der Bildschirmkarte des Produkts, Getränke zusätzlich
  in `getraenke` und `getraenke-neu`, manche im Außen-TV, alle im Website-Entwurf. Bei einer Preisänderung alle Stellen
  prüfen und sagen, welche Karten geändert sind und welche nicht.
- `app/`, `app-android/`, `.github/`: Menü-App und die Automatik dahinter. Nur auf ausdrücklichen Wunsch ändern.

## Werkzeuge

Python 3 mit numpy und Pillow, Node mit Playwright (Chromium), ffmpeg. Chromium spielt kein H.264: Standbilder aus
Videos mit ffmpeg ziehen, nicht im Browser.
