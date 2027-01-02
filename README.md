# Speisekarte – Helvacı Yakub Efendi

Digitale Speisekarte für den QR-Code im Laden (Skyline Plaza Frankfurt). Fürs Handy gebaut,
auf Deutsch, Türkisch und Englisch, im Stil der Bildschirmkarten (Grün, Gold, Fraunces/Montserrat).

Online: https://oezcelik42.github.io/Speisekarte/

## Preise oder Texte ändern

1. `assets-src/menu_data.py` öffnen. Dort stehen alle Produkte, Preise und Erklärtexte (DE/TR/EN).
2. `python3 assets-src/build.py` ausführen (braucht Python 3 und Node.js). Das schreibt `index.html` neu.
3. Änderungen hochladen. GitHub Pages veröffentlicht sie nach etwa einer Minute; der QR-Code bleibt gleich.

`python3 assets-src/build.py --inline` erzeugt zusätzlich `Vorschau_Speisekarte.html`: eine einzelne Datei
mit allem drin, zum Verschicken (wird nicht hochgeladen).

## Änderungen per Handy: Menü-App

Unter https://oezcelik42.github.io/Speisekarte/app/ (oder als Android-App:
https://github.com/oezcelik42/Speisekarte/releases/download/app/helvaci-menue.apk) lassen sich Änderungen
sprechen oder tippen, mit Fotos, Videos und Dateien. Claude setzt sie in GitHub Actions um und schickt eine
Vorschau; live geht es erst nach „Freigeben“. Die App läuft auf Deutsch oder Türkisch, Claude antwortet in derselben
Sprache. Im Logbuch der App steht jeder erledigte Auftrag mit Datum, Änderung und Kosten. Einrichtung, Ablauf und
Kosten: `.github/auftrag/LIESMICH.md`. Auf dem iPhone die Seite in Safari über Teilen → „Zum Home-Bildschirm“ ablegen
und den Zugangsschlüssel erst im neuen Symbol eintragen: Safari und Home-Bildschirm haben getrennten Speicher.

## Aufbau

- `index.html` – die fertige Seite. Die deutsche Karte steht fest im HTML, deshalb ist sie auch ohne
  JavaScript lesbar (z. B. in Vorschauen von Messengern). Das Skript ergänzt Sprachwechsel,
  „Was ist das?“-Erklärungen, den Umschalter „mit Eis / ohne Eis“ und die Sorten-Fotos.
- `assets-src/render_core.js` – baut das HTML; läuft beim Bauen (Node) und im Browser (Sprachwechsel).
- `assets-src/template.html` – Gestaltung (CSS) und Bedienung (JS).
- `assets/` – Produktfotos (WebP), kurze Videos (MP4 + WebM, Standbilder), Schriften, Logo.
- `entwurf/` – Entwurf der eigentlichen Website: https://oezcelik42.github.io/Speisekarte/entwurf/. Für Suchmaschinen
  gesperrt. Er wird in einem eigenen Projekt gebaut und hier nur abgelegt, deshalb nichts von Hand ändern.
- Stempelkarte – läuft auf einem eigenen Server und zeigt dieselbe Speisekarte mit der Karte dazu. Ist sie an der Theke
  eingeschaltet, leitet `index.html` dorthin weiter; antwortet der Server nicht, bleibt die Speisekarte hier.
- `kamera/` – Kamera-App für die Produktfotos: https://oezcelik42.github.io/Speisekarte/kamera/. Sie stellt Zoom,
  Schärfe und Belichtung ein, sagt auf dem Bildschirm, wie das Handy zu halten ist, und löst aus, wenn alles passt. Die
  Seite läuft zum Ausprobieren im Browser; gute Fotos macht die Android-App `helvaci-kamera.apk` aus demselben Ordner.
  Gebaut wird beides in einem eigenen Projekt, deshalb auch hier nichts von Hand ändern.

Allergene stehen nur dort, wo sie auch auf den Bildschirmkarten stehen (Desserts, Spezialitäten).

## Bildschirmkarten im Fernseher-Browser

Ohne Mini-PC: Der Fernseher öffnet in seinem eigenen Browser https://oezcelik42.github.io/Speisekarte/tv/
und spielt die Karte in Dauerschleife ab. OK auf der Fernbedienung schaltet auf Vollbild.

- Je Bildschirm ein Ordner: `tv/helva/` (30 s alle Sorten, 10 s Videokarte Original und Pistazie),
  `tv/desserts-spezial/` und `tv/getraenke/` (je zwei Karten im Wechsel, 10 s, mit Überblendung).
  Die Einzelkarten liegen in `tv/desserts/`, `tv/spezial/`, `tv/warm/`, `tv/kalt/`.
  Die Videos liegen in `tv/media/` (H.264, FullHD, ohne Ton, CRF 20 mit höchstens 8 Mbit/s – klein genug, dass der
  Fernseher die ganze Datei in den Speicher lädt).
- `tv/aussen/` – Außen-TV im Hochformat (1080 × 1920, ungedreht). `tv/aussen-andersrum/` war eine gedrehte
  Fassung und leitet jetzt nur noch auf `tv/aussen/` weiter.
- `tv/getraenke-neu/` – Testfassung (52 s): Übersicht warme und kalte Getränke zusammen (29 s), danach je 10 s die
  warme und die kalte Karte. Quelle: Projekt `getraenke-heiss-kalt` (HyperFrames, nicht in diesem Repository). Seit
  05.12.2026 mit Sirup: unten in der Übersicht die Zeile „Sirup nach Wahl“, dazu die neue warme Karte mit Sirup-Leiste;
  umgebaut aus dem fertigen Video mit `tv-quelle/kodieren.py getraenke-neu`.
- `tv/tv.js` – lädt das Video einmal ganz in den Arbeitsspeicher und spielt es von dort (kein Ruckeln, wenn das WLAN
  schwankt), stößt hängende Wiedergabe in Stufen wieder an, hält den Bildschirm wach, zeigt Hinweise nur kurz und holt
  neue Videofassungen. In den Seiten steht die Videoadresse deshalb in `data-src`, nicht in `src`.
  Scheitert das Laden in den Speicher (schwaches WLAN beim Start), spielt die Seite aus dem Netz und versucht es alle
  5 Minuten erneut; vorher blieb sie dann dauerhaft beim Netz und hing bei schwachem Empfang.
- `tv-quelle/` – Vorlagen der Bildschirmkarten (Türkische Spezialitäten mit Linsen- und Tomatensuppe, Türkische Desserts mit den
  neuen Künefe- und Katmer-Fotos, Warme Getränke mit der Leiste „Sirup nach Wahl“) samt Render- und Kodierskript,
  siehe `tv-quelle/LIESMICH.md`. Dort steht auch, wie die Testfassung `tv/getraenke-neu/` zu ihrem Sirup kam.
- Fehlersuche am Fernseher: die Seite mit `?info` öffnen, z. B. `tv/desserts-spezial/?info`. Oben links steht dann,
  ob das Video aus dem Speicher oder dem Netz läuft, wie viele Bilder der Fernseher verliert, wie oft der Wächter
  eingreifen musste, die Fenstergröße und der Browser. `?netz` spielt zum Vergleich ohne Speicher direkt aus dem Netz.
- `tv/media/desserts-spezial.mp4` ist besonders leicht zu dekodieren kodiert (x264 `fastdecode`: ohne CABAC, ohne
  Deblocking, ohne B-Bilder, ein Referenzbild), weil der Fernseher mit Desserts und Spezialitäten stark hing.
- Neue Fassung einer Karte: Video in `tv/media/` ersetzen und die Zahl hinter `?v=` in `tv/karten.json`
  und in der Seite der Karte (`data-src`) erhöhen. Laufende Fernseher laden sie innerhalb von 30 Minuten im
  Hintergrund und übernehmen sie am Schleifenanfang. Nach einer Änderung an `tv.js` die Zahl hinter `tv.js?v=` in
  allen Seiten erhöhen und die Seiten auf den Fernsehern einmal neu öffnen.
