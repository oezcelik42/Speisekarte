# Aufträge aus der Menü-App

Der Inhaber spricht oder tippt in der Menü-App (`app/`, Android-Hülle in `app-android/`) eine Änderung, zum
Beispiel „Künefe kostet ab sofort 8,90 €“, und hängt bei Bedarf Fotos, Videos oder Dateien an. Claude setzt die
Änderung in GitHub Actions um und schickt Vorschaubilder zurück. Live geht erst etwas, wenn in der App
„Freigeben“ getippt wird.

## Ablauf

1. Die App legt ein Issue an. Anhänge lädt sie in den Zweig `anhaenge` (`<nr>/<zeitstempel>-<i>-<name>`), dann
   setzt sie das Label `auftrag`.
2. `.github/workflows/auftrag.yml` startet bei diesem Label oder bei jedem weiteren Kommentar des Inhabers:
   - `annehmen` setzt das Label `in-arbeit`.
   - `arbeiten` holt Issue, Kommentare und Anhänge (`auftrag.py vorbereiten`), dann arbeitet Claude Code auf dem
     Zweig `auftrag-<nr>`. Dieser Job hat **kein Schreibrecht** auf das Repository. Die Commits gehen als
     Git-Bündel an den nächsten Job, die Regeln für Claude stehen in `regeln.md`.
   - `abliefern` lädt den Zweig `auftrag-<nr>` hoch, legt die Vorschaubilder nach
     `anhaenge:<nr>/vorschau-<lauf>-<versuch>/` und antwortet mit einem Kommentar. Danach steht eines der Labels
     `vorschau`, `rueckfrage` oder `fehler`.
3. In der App:
   - **Freigeben** führt `auftrag-<nr>` über die Merges-API in `main` zusammen. GitHub Pages veröffentlicht nach
     etwa einer Minute, die Fernseher holen neue Videos über die `?v=`-Nummern. Danach löscht die App den Zweig und
     schließt das Issue als erledigt.
   - **Ändern** oder eine Antwort auf eine Rückfrage schickt einen Kommentar, Claude macht auf demselben Zweig weiter.
   - **Verwerfen** schließt das Issue als „not planned“ und löscht den Zweig.
   - Gab es beim Freigeben einen Konflikt, weil `main` inzwischen geändert wurde, bittet die App Claude per
     Kommentar, den Zweig anzupassen (der Workflow führt `origin/main` vorher hinein).

## Sprache

Die App gibt es auf Deutsch und Türkisch. Umschalten lässt sie sich in den Einstellungen und auf der
Einrichtungsseite; beim ersten Start nimmt sie die Sprache des Handys. Die Spracheingabe zieht mit, lässt sich im
Eingabefeld (DE/TR) aber getrennt umstellen. In `app/app.js` stehen die Texte deutsch in `t('…')`, die türkischen
Übersetzungen in `app/tr.js`; ein neuer Text braucht dort eine Zeile, sonst erscheint er auf Deutsch.

Jede Nachricht aus der App trägt ihre Sprache in der Marke. Claude antwortet in der Sprache der letzten Nachricht,
ebenso die festen Texte des Workflows (fehlender Schlüssel, Abbruch, Fußzeile). Die Website bleibt davon unberührt:
Die QR-Speisekarte bleibt dreisprachig.

## Logbuch

Das Buch-Symbol auf der Startseite öffnet das Logbuch: alle geschlossenen Aufträge nach Monaten, je mit Datum,
was sich geändert hat, ob freigegeben oder verworfen, und Kosten, dazu eine Suche. Testläufe fehlen. Die Zeile
„was sich geändert hat“ schreibt Claude bei jeder Vorschau mit (`LOGBUCH:` auf Deutsch, `LOGBUCH-TR:` auf
Türkisch, siehe `regeln.md`); `auftrag.py` nimmt sie aus der Antwort heraus und legt sie in die Marke. Bei
älteren Antworten ohne diese Zeile zeigt die App eine Kurzfassung des Antworttexts. Die Einträge bleiben im Handy
gespeichert; beim nächsten Öffnen lädt die App nur Aufträge nach, die sich seitdem geändert haben.

## Einmal einrichten

- **Schlüssel für Claude** als Repository-Secret unter Settings → Secrets and variables → Actions:
  - `ANTHROPIC_API_KEY`: API-Schlüssel aus der Claude Console (platform.claude.com), dort mit Guthaben und
    Ausgabenlimit. Abgerechnet wird pro Durchgang nach Verbrauch.
  - oder `CLAUDE_CODE_OAUTH_TOKEN`: mit `claude setup-token` auf einem Computer erzeugt, läuft über ein
    Claude-Abo. Ist er gesetzt, hat er Vorrang.
  Fehlt beides, antwortet der Workflow mit einer Anleitung statt mit einer Änderung.
- **Zugangsschlüssel für die App**: ein fine-grained Personal Access Token des Kontos `oezcelik42`, nur für dieses
  Repository, mit Contents und Issues jeweils „Read and write“. Die App führt durch die Erstellung und speichert ihn
  nur auf dem Handy. Weil die Freigabe mit diesem Schlüssel und nicht mit dem Actions-Token passiert, löst sie den
  Pages-Build aus.

## Marken in Issues und Kommentaren

- `<!-- menue-app {"v":1,"anhaenge":[...],"sprache":"de"} -->`: Nachricht aus der App mit den Pfaden der Anhänge
  im Zweig `anhaenge` und der Sprache der App (`de` oder `tr`). Darüber steht eine sichtbare Liste „📎 Anhänge:“
  für Menschen.
- `<!-- menue-app:info {...} -->`: Hinweise der App (freigegeben, verworfen). Sie starten keinen Durchgang.
- `<!-- menue-antwort {"v":1,"status":...,"bilder":[...],"kosten":...,"logbuch":{"de":...,"tr":...}} -->`: Antwort
  der Automatik. Die App liest daraus Status, Vorschaubilder, Kosten und die Logbuch-Zeile (nur bei Vorschauen).

## Sicherheit

- Das Repository ist öffentlich, also sind Aufträge, Anhänge und Antworten für alle sichtbar. Die App weist darauf hin.
- Nur der Inhaber löst Durchgänge aus: Das Label setzen können nur Mitglieder, und Kommentare zählen nur vom
  Repository-Besitzer. Kommentare anderer ignorieren Workflow und App.
- Claude läuft ohne Schreibrecht und ohne Zugriff auf Secrets außer seinem eigenen Schlüssel. Ein Durchgang darf
  höchstens 10 $ kosten (`--max-budget-usd`) und 90 Minuten dauern.

## Kosten

Claude Opus 5.5 kostet 4 $ je Million Eingabe- und 20 $ je Million Ausgabe-Tokens; wiederholte Eingaben aus dem
Cache 0,20 $. Ein Durchgang mit Preisänderung und neu gerenderten Videos liegt erfahrungsgemäß bei einigen Dollar.
Die tatsächlichen Kosten stehen unter jeder Antwort und als Monatssumme in den Einstellungen der App.

## Testen ohne Claude

Ein Issue mit den Labels `testlauf` und `auftrag` durchläuft alles außer Claude: Es entsteht `app/testlauf.txt` als
Änderung und ein Testbild als Vorschau. Danach in der App verwerfen, nicht freigeben.

## Fehlersuche

- Hängt ein Auftrag auf „Claude arbeitet“, unter Actions → Auftrag den Lauf öffnen. Das Protokoll zeigt jeden Schritt
  von Claude; das Ergebnis jedes Laufs liegt 14 Tage als Artefakt „ergebnis“ bereit.
- Die App zeigt nach fünf Minuten ohne Start bzw. nach 100 Minuten Arbeit „Neu starten“ an.
- Die Android-App baut `.github/workflows/app-apk.yml` bei Änderungen unter `app-android/`.
