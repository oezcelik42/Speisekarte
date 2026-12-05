#!/usr/bin/env python3
"""Hilfsskript für .github/workflows/auftrag.yml (Aufträge aus der Menü-App, siehe LIESMICH.md).

  python3 auftrag.py vorbereiten   Issue und Kommentare lesen, Anhänge vom Zweig „anhaenge“ laden,
                                   Prompt ($A/prompt.md) und Regeln ($A/regeln.md) schreiben
  python3 auftrag.py protokoll     stream-json von Claude (stdin) als kurze Zeilen ins Log
  python3 auftrag.py einsammeln    Antwort, Kosten, Vorschaubilder und Git-Bündel nach $A/ergebnis
  python3 auftrag.py abliefern     Vorschaubilder auf „anhaenge“ hochladen, Kommentar schreiben, Labels setzen

Nur Standardbibliothek. Umgebung: GITHUB_REPOSITORY, NR, A, W, GH_TOKEN, GITHUB_ENV, GITHUB_OUTPUT, RUNNER_TEMP.
Sprache: Die App schreibt ihre Sprache („de“ oder „tr“) in die Marke jeder Nachricht. Claudes Antwort und die festen
Texte dieses Skripts folgen der letzten Nachricht des Kunden (Umgebungsvariable SPRACHE).
"""
import base64
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

REPO = os.environ.get('GITHUB_REPOSITORY', 'oezcelik42/Speisekarte')
API = os.environ.get('GITHUB_API_URL', 'https://api.github.com')
SERVER = os.environ.get('GITHUB_SERVER_URL', 'https://github.com')
NR = os.environ.get('NR', '')
LAUF = os.environ.get('GITHUB_RUN_ID', '0')
VERSUCH = os.environ.get('GITHUB_RUN_ATTEMPT', '1')

MARKE_APP = 'menue-app'           # <!-- menue-app {...} --> in Nachrichten aus der App (Anhänge)
MARKE_INFO = 'menue-app:info'     # Hinweise der App (Freigabe, Verwerfen): starten nichts
MARKE_ANTWORT = 'menue-antwort'   # <!-- menue-antwort {...} --> in Antworten von Claude
STATUS = ('vorschau', 'rueckfrage', 'fehler')
SPRACHEN = ('de', 'tr')
MAX_LOGBUCH = 200                 # Zeichen je Logbuch-Zeile
MAX_PROMPT = 90_000               # Zeichen; ein Argument darf unter Linux höchstens 128 KiB lang sein
MAX_VORSCHAU = 8
MAX_VORSCHAU_BYTES = 8 * 1024 * 1024
BILD = ('.jpg', '.jpeg', '.png', '.webp', '.gif')


# ---------------------------------------------------------------- Hilfen

def api(pfad, methode='GET', daten=None, roh=False, accept=None):
    url = pfad if pfad.startswith('http') else f'{API}/{pfad.lstrip("/")}'
    kopf = {'Authorization': f'Bearer {os.environ["GH_TOKEN"]}',
            'Accept': accept or 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'helvaci-menue-auftrag'}
    body = None
    if daten is not None:
        body = json.dumps(daten).encode()
        kopf['Content-Type'] = 'application/json'
    req = urllib.request.Request(url, data=body, headers=kopf, method=methode)
    with urllib.request.urlopen(req, timeout=180) as r:
        inhalt = r.read()
    if roh:
        return inhalt
    return json.loads(inhalt) if inhalt else None


def alle(pfad):
    seite, ergebnis = 1, []
    while True:
        teil = api(f'{pfad}{"&" if "?" in pfad else "?"}per_page=100&page={seite}')
        ergebnis += teil
        if len(teil) < 100:
            return ergebnis
        seite += 1


def git(*args, pruefen=True):
    r = subprocess.run(['git', *args], capture_output=True, text=True)
    if pruefen and r.returncode != 0:
        raise RuntimeError(f'git {" ".join(args)}: {r.stderr.strip()}')
    return r.stdout.strip()


def setze_env(**werte):
    with open(os.environ['GITHUB_ENV'], 'a', encoding='utf-8') as f:
        for k, v in werte.items():
            f.write(f'{k}={v}\n')


def setze_output(**werte):
    with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as f:
        for k, v in werte.items():
            f.write(f'{k}={v}\n')


def lies(pfad, standard=''):
    try:
        with open(pfad, encoding='utf-8') as f:
            return f.read()
    except OSError:
        return standard


def schreib(pfad, text):
    with open(pfad, 'w', encoding='utf-8') as f:
        f.write(text)


def marke(text, name):
    """JSON aus <!-- name {...} --> oder None."""
    m = re.search(r'<!--\s*' + re.escape(name) + r'\s+(\{.*?\})\s*-->', text or '', re.S)
    if not m:
        return None
    try:
        return json.loads(m.group(1))
    except ValueError:
        return {}


def ohne_marken(text):
    return re.sub(r'<!--.*?-->', '', text or '', flags=re.S).strip()


def zeit(iso):
    t = datetime.datetime.fromisoformat(iso.replace('Z', '+00:00'))
    try:
        from zoneinfo import ZoneInfo
        t = t.astimezone(ZoneInfo('Europe/Berlin'))
    except Exception:  # noqa: BLE001 – ohne Zeitzonendaten eben UTC
        pass
    return t.strftime('%d.%m.%Y %H:%M')


def sprache_von(bodies):
    """Sprache der App aus der letzten Kundennachricht mit Marke; ohne Angabe Deutsch."""
    sprache = 'de'
    for body in bodies:
        s = (marke(body, MARKE_APP) or {}).get('sprache')
        if s in SPRACHEN:
            sprache = s
    return sprache


def sprache_aus_issue():
    besitzer = REPO.split('/')[0].lower()
    issue = api(f'repos/{REPO}/issues/{NR}')
    bodies = [issue.get('body') or '']
    for k in alle(f'repos/{REPO}/issues/{NR}/comments'):
        if (k.get('user') or {}).get('login', '').lower() == besitzer and MARKE_INFO not in (k.get('body') or ''):
            bodies.append(k.get('body') or '')
    return sprache_von(bodies)


def je_sprache(sprache, de, tr):
    return tr if sprache == 'tr' else de


def sicherer_name(name):
    name = os.path.basename(name or 'datei')
    name = re.sub(r'[^A-Za-z0-9._-]+', '-', name).strip('-.') or 'datei'
    return name[-80:]


# ---------------------------------------------------------------- vorbereiten

def vorbereiten():
    a, w = os.environ['A'], os.environ['W']
    besitzer = REPO.split('/')[0].lower()
    issue = api(f'repos/{REPO}/issues/{NR}')
    kommentare = alle(f'repos/{REPO}/issues/{NR}/comments')
    labels = {l['name'] for l in issue.get('labels', [])}

    nachrichten = [{'rolle': 'kunde', 'zeit': issue['created_at'], 'body': issue.get('body') or ''}]
    for k in kommentare:
        body = k.get('body') or ''
        if MARKE_INFO in body:
            continue
        if marke(body, MARKE_ANTWORT) is not None and k['user'].get('type') == 'Bot':
            nachrichten.append({'rolle': 'claude', 'zeit': k['created_at'], 'body': body})
        elif k['user']['login'].lower() == besitzer:
            nachrichten.append({'rolle': 'kunde', 'zeit': k['created_at'], 'body': body})

    sprache = sprache_von(n['body'] for n in nachrichten if n['rolle'] == 'kunde')

    # Anhänge laden (Pfade stehen in der Marke der App-Nachricht)
    belegt = set()
    for n in nachrichten:
        n['anhaenge'] = []
        if n['rolle'] != 'kunde':
            continue
        for pfad in (marke(n['body'], MARKE_APP) or {}).get('anhaenge', []):
            name = sicherer_name(pfad)
            while name in belegt:
                name = '_' + name
            belegt.add(name)
            ziel = os.path.join(a, 'anhaenge', name)
            try:
                daten = api(f'repos/{REPO}/contents/{urllib.parse.quote(pfad)}?ref=anhaenge', roh=True,
                            accept='application/vnd.github.raw')
                with open(ziel, 'wb') as f:
                    f.write(daten)
                n['anhaenge'].append(f'{ziel} ({len(daten) / 1e6:.1f} MB)')
            except urllib.error.HTTPError as e:
                n['anhaenge'].append(f'{pfad} (konnte nicht geladen werden: HTTP {e.code})')

    # Neu ist alles nach der letzten Antwort von Claude
    letzte_antwort = max((i for i, n in enumerate(nachrichten) if n['rolle'] == 'claude'), default=-1)
    teile = []
    for i, n in enumerate(nachrichten):
        if n['rolle'] == 'claude':
            st = (marke(n['body'], MARKE_ANTWORT) or {}).get('status', '')
            kopf = f'### Claude · {zeit(n["zeit"])}' + (f' · Status: {st}' if st else '')
            text = ohne_marken(n['body'])
            text = re.sub(r'\n!\[[^\]]*\]\([^)]*\)', '', text)            # Vorschaubilder
            text = re.sub(r'\n<sub>.*?</sub>\s*$', '', text, flags=re.S)  # Kostenzeile
        else:
            kopf = f'### Kunde · {zeit(n["zeit"])}' + ('  ← NEU' if i > letzte_antwort else '')
            text = ohne_marken(n['body'])
            text = re.sub(r'(?:^|\n+)📎 Anhänge:\n(?:- .*\n?)*', '\n', text).strip()
        teil = f'{kopf}\n{text or "(kein Text)"}'
        if n['anhaenge']:
            teil += '\nAnhänge: ' + ', '.join(n['anhaenge'])
        teile.append(teil)

    stand = git('log', '--format=- %s', 'origin/main..HEAD', pruefen=False)
    stand = '\n'.join(stand.splitlines()[:15]) if stand else '(noch keine Änderungen in diesem Auftrag)'
    hinweise = []
    if os.environ.get('MERGE_KONFLIKT') == '1':
        hinweise.append('Achtung: Beim Aktualisieren dieses Auftrags auf den neuesten Stand der Website gab es '
                        'einen Git-Konflikt (siehe `git status`). Löse ihn zuerst und schließe den Merge mit einem '
                        'Commit ab; prüfe danach, ob die Änderung noch stimmt (Videos ggf. neu rendern).')

    def baue(abschnitte):
        return '\n\n'.join([
            f'Auftrag #{NR} aus der Menü-App: „{issue["title"]}“',
            'Verlauf (älteste Nachricht zuerst; Nachrichten mit „NEU“ sind noch unbeantwortet):',
            *abschnitte,
            f'Bisherige Änderungen in diesem Auftrag (Zweig auftrag-{NR}):\n{stand}',
            *hinweise,
            je_sprache(sprache, 'Die App des Kunden ist auf Deutsch eingestellt: Antworte auf Deutsch.',
                      'Die App des Kunden ist auf Türkisch eingestellt: Antworte auf Türkisch.'),
            'Arbeite jetzt die neuen Nachrichten ab und halte dich an die Regeln aus dem Systemprompt.',
        ])

    prompt = baue(teile)
    ausgelassen = False
    while len(prompt) > MAX_PROMPT and len(teile) > 3:   # sehr lange Verläufe: ältere Nachrichten weglassen
        if not ausgelassen:
            teile.insert(1, '(… ältere Nachrichten ausgelassen …)')
            ausgelassen = True
        del teile[2]
        prompt = baue(teile)
    schreib(os.path.join(a, 'prompt.md'), prompt[:MAX_PROMPT])

    regeln = lies(os.path.join(w, 'regeln.md'))
    for k, v in {'{A}': a, '{W}': w, '{NR}': NR, '{ANHAENGE}': os.path.join(a, 'anhaenge'),
                 '{VORSCHAU}': os.path.join(a, 'vorschau'), '{ANTWORT}': os.path.join(a, 'antwort.md'),
                 '{SPRACHE}': je_sprache(sprache, 'auf Deutsch',
                                        'auf Türkisch (die App des Kunden ist auf Türkisch eingestellt)'),
                 '{ANREDE}': je_sprache(sprache, 'Sprich den Kunden mit „ihr“ an.',
                                       'Sprich den Kunden mit „siz“ an.')}.items():
        regeln = regeln.replace(k, v)
    schreib(os.path.join(a, 'regeln.md'), regeln)

    testlauf = 'testlauf' in labels
    abo = os.environ.get('HAT_ABO_SCHLUESSEL') == 'true'
    schluessel = abo or os.environ.get('HAT_API_SCHLUESSEL') == 'true'
    setze_env(TESTLAUF='1' if testlauf else '0', CLAUDE='1' if (schluessel and not testlauf) else '0',
              ABO='1' if abo else '0', SPRACHE=sprache)
    if not testlauf and not schluessel:
        schreib(os.path.join(a, 'antwort.md'), 'STATUS: fehler\n\n' + je_sprache(sprache, FEHLT_SCHLUESSEL,
                                                                                  FEHLT_SCHLUESSEL_TR))
    print(prompt)


FEHLT_SCHLUESSEL = (
    'In GitHub fehlt noch der Claude-Schlüssel, deshalb konnte ich nicht anfangen.\n\n'
    'So hinterlegt ihr ihn: im Browser github.com/oezcelik42/Speisekarte öffnen → Settings → Secrets and '
    'variables → Actions → New repository secret. Name: `ANTHROPIC_API_KEY`, Secret: euer Schlüssel von '
    'platform.claude.com. Danach hier „Nochmal versuchen“ tippen.')
FEHLT_SCHLUESSEL_TR = (
    "GitHub'da Claude anahtarı henüz eksik, bu yüzden başlayamadım.\n\n"
    'Anahtarı şöyle eklersiniz: tarayıcıda github.com/oezcelik42/Speisekarte adresini açın → Settings → Secrets and '
    'variables → Actions → New repository secret. Name: `ANTHROPIC_API_KEY`, Secret: platform.claude.com '
    "adresindeki anahtarınız. Ardından burada “Tekrar dene”ye dokunun.")


# ---------------------------------------------------------------- protokoll

def protokoll():
    for zeile in sys.stdin:
        try:
            e = json.loads(zeile)
        except ValueError:
            continue
        if e.get('type') == 'assistant':
            for b in (e.get('message') or {}).get('content') or []:
                if b.get('type') == 'tool_use':
                    eingabe = b.get('input') or {}
                    kurz = eingabe.get('command') or eingabe.get('file_path') or eingabe.get('pattern') or ''
                    print(f'· {b.get("name")}: {str(kurz)[:160]}')
                elif b.get('type') == 'text' and b.get('text', '').strip():
                    print('» ' + b['text'].strip().replace('\n', ' ')[:300])
        elif e.get('type') == 'result':
            print(f'= {e.get("subtype")} · {e.get("num_turns")} Züge · {e.get("total_cost_usd")} $ · '
                  f'{round((e.get("duration_ms") or 0) / 1000)} s')


def letztes_ergebnis(pfad):
    ergebnis = None
    for zeile in lies(pfad).splitlines():
        try:
            e = json.loads(zeile)
        except ValueError:
            continue
        if e.get('type') == 'result':
            ergebnis = e
    return ergebnis


# ---------------------------------------------------------------- einsammeln

def einsammeln():
    a = os.environ['A']
    e = os.path.join(a, 'ergebnis')
    os.makedirs(e, exist_ok=True)
    nr_zweig = f'auftrag-{NR}'
    claude_lief = os.environ.get('CLAUDE') == '1'
    sprache = os.environ.get('SPRACHE') if os.environ.get('SPRACHE') in SPRACHEN else 'de'
    info = {'lauf': int(LAUF), 'versuch': int(VERSUCH), 'abo': os.environ.get('ABO') == '1', 'sprache': sprache}

    erg = letztes_ergebnis(os.path.join(a, 'verlauf.jsonl'))
    if erg:
        info.update(kosten=erg.get('total_cost_usd'), zuege=erg.get('num_turns'),
                    dauer_s=round((erg.get('duration_ms') or 0) / 1000), ergebnis=erg.get('subtype'))
    hinweise = []

    if os.path.exists('.git/MERGE_HEAD'):          # Konflikt nicht gelöst
        git('merge', '--abort', pruefen=False)
        hinweise.append(je_sprache(sprache, 'Der Abgleich mit dem aktuellen Stand der Website ist nicht gelungen.',
                                  'Sitenin güncel haliyle eşitleme başarısız oldu.'))

    start = os.environ.get('START') or 'HEAD'
    neue = int(git('rev-list', '--count', f'{start}..HEAD', pruefen=False) or 0)
    offen = git('status', '--porcelain', pruefen=False)
    if offen and claude_lief and neue == 0:
        git('add', '-A')
        git('commit', '-q', '-m', f'Auftrag #{NR}: Änderungen aus der Menü-App')
        neue = 1
    elif offen:
        info['nicht_uebernommen'] = offen.splitlines()[:30]
        print('Nicht übernommen (kein Commit):\n' + offen)

    text = lies(os.path.join(a, 'antwort.md')).strip()
    status = ''
    m = re.match(r'\s*STATUS:\s*(\w+)\s*\n?', text)
    if m:
        status = m.group(1).lower()
        text = text[m.end():].strip()
    text, logbuch = logbuch_zeilen(text)
    if logbuch:
        info['logbuch'] = logbuch
    if not text and erg and erg.get('result'):
        text = str(erg['result']).strip()

    fehlgeschlagen = claude_lief and (os.environ.get('CLAUDE_EXIT', '0') != '0' or not erg or erg.get('is_error'))
    if fehlgeschlagen and not lies(os.path.join(a, 'antwort.md')).strip():
        status = 'fehler'
        text = fehlertext(erg, lies(os.path.join(a, 'claude-fehler.log')), sprache)
    if status not in STATUS:
        status = 'vorschau' if neue else 'rueckfrage'

    vor = int(git('rev-list', '--count', 'origin/main..HEAD', pruefen=False) or 0)
    if status == 'vorschau' and vor == 0:
        status = 'rueckfrage'
    info['aenderungen'] = vor > 0
    info['commits'] = git('log', '--format=%s', 'origin/main..HEAD', pruefen=False).splitlines()[:20]
    if hinweise:
        text = (text + '\n\n' + ' '.join(hinweise)).strip()

    # Vorschaubilder (nur Bilder, begrenzt)
    vorschau_ziel = os.path.join(e, 'vorschau')
    os.makedirs(vorschau_ziel, exist_ok=True)
    quelle = os.path.join(a, 'vorschau')
    for name in sorted(os.listdir(quelle))[:MAX_VORSCHAU] if os.path.isdir(quelle) else []:
        pfad = os.path.join(quelle, name)
        if name.lower().endswith(BILD) and os.path.isfile(pfad) and os.path.getsize(pfad) <= MAX_VORSCHAU_BYTES:
            shutil.copy(pfad, os.path.join(vorschau_ziel, sicherer_name(name)))

    neu = 'false'
    if vor > 0:
        git('branch', '-f', nr_zweig, 'HEAD', pruefen=False)
        git('bundle', 'create', os.path.join(e, 'aenderung.bundle'), nr_zweig, '^origin/main')
        neu = 'true'

    schreib(os.path.join(e, 'status'), status)
    schreib(os.path.join(e, 'antwort.md'), text or je_sprache(sprache, '(Claude hat keine Antwort geschrieben.)',
                                                             '(Claude bir cevap yazmadı.)'))
    schreib(os.path.join(e, 'info.json'), json.dumps(info, ensure_ascii=False, indent=1))
    if os.path.exists(os.path.join(a, 'verlauf.jsonl')):
        shutil.copy(os.path.join(a, 'verlauf.jsonl'), os.path.join(e, 'verlauf.jsonl'))
    setze_output(neu=neu)
    print(f'Status {status}, Änderungen {vor}, neu {neue}, Bündel {neu}')


def logbuch_zeilen(text):
    """Zeilen „LOGBUCH: …“ (Deutsch) und „LOGBUCH-TR: …“ aus der Antwort lösen: (Rest, {'de': …, 'tr': …})."""
    logbuch = {}

    def nimm(m):
        wert = re.sub(r'\s+', ' ', m.group(2)).strip().strip('`*').strip()
        if wert:
            logbuch.setdefault((m.group(1) or 'de').lower(), wert[:MAX_LOGBUCH])
        return ''

    rest = re.sub(r'^[ \t]*\**LOGBUCH(?:-(DE|TR))?\**:\**[ \t]*(.*)(?:\n|$)', nimm, text, flags=re.M)
    return rest.strip(), logbuch


def fehlertext(erg, log, sprache='de'):
    gesamt = json.dumps(erg or {}, ensure_ascii=False) + '\n' + (log or '')
    if re.search(r'credit balance is too low|insufficient.*credit', gesamt, re.I):
        return je_sprache(sprache, 'Das Guthaben bei Claude ist aufgebraucht. Auf platform.claude.com unter Billing '
                         'Guthaben aufladen, dann hier „Nochmal versuchen“ tippen.',
                         "Claude'daki bakiye bitti. platform.claude.com adresinde Billing bölümünden bakiye yükleyin, "
                         'sonra burada “Tekrar dene”ye dokunun.')
    if re.search(r'invalid.{0,20}(x-)?api.?key|authentication_error|\b401\b.{0,40}(unauthori|auth)|'
                 r'(unauthori|auth).{0,40}\b401\b', gesamt, re.I):
        return je_sprache(sprache, 'Der Claude-Schlüssel wird nicht angenommen. Bitte in GitHub unter Settings → '
                         'Secrets and variables → Actions den Eintrag ANTHROPIC_API_KEY mit einem gültigen Schlüssel '
                         'ersetzen.',
                         "Claude anahtarı kabul edilmiyor. Lütfen GitHub'da Settings → Secrets and variables → "
                         'Actions altındaki ANTHROPIC_API_KEY kaydını geçerli bir anahtarla değiştirin.')
    if erg and 'budget' in str(erg.get('subtype', '')).lower():
        return je_sprache(sprache, 'Der Auftrag war aufwendiger als das Limit von 10 $ pro Durchgang erlaubt. Bitte '
                         'in kleinere Schritte aufteilen oder „Nochmal versuchen“, dann mache ich an der Stelle weiter.',
                         'Bu talep, çalışma başına 10 $ sınırının karşılayabileceğinden daha kapsamlıydı. Lütfen '
                         'daha küçük adımlara bölün ya da “Tekrar dene”ye dokunun, kaldığım yerden devam ederim.')
    if erg and 'max_turns' in str(erg.get('subtype', '')):
        return je_sprache(sprache, 'Ich bin nicht fertig geworden. Mit „Nochmal versuchen“ mache ich weiter.',
                         'İşi bitiremedim. “Tekrar dene” ile devam ederim.')
    return je_sprache(sprache, 'Bei der Arbeit ist ein technischer Fehler passiert. Mit „Nochmal versuchen“ starte '
                     'ich neu; die Einzelheiten stehen im Protokoll.',
                     'Çalışırken teknik bir hata oldu. “Tekrar dene” ile yeniden başlarım; ayrıntılar kayıtta.')


# ---------------------------------------------------------------- abliefern

def hochladen(pfad_im_zweig, datei):
    with open(datei, 'rb') as f:
        inhalt = base64.b64encode(f.read()).decode()
    for versuch in range(4):
        try:
            api(f'repos/{REPO}/contents/{urllib.parse.quote(pfad_im_zweig)}', 'PUT',
                {'message': f'Vorschau zu Auftrag #{NR}', 'content': inhalt, 'branch': 'anhaenge'})
            return True
        except urllib.error.HTTPError as e:
            print(f'Hochladen {pfad_im_zweig}: HTTP {e.code} {e.read()[:200]!r}')
            if e.code not in (409, 422, 500, 502, 503) or versuch == 3:
                return False
            time.sleep(2 + 3 * versuch)
    return False


def abliefern():
    e = os.path.join(os.environ['RUNNER_TEMP'], 'ergebnis')
    status = lies(os.path.join(e, 'status')).strip() or 'fehler'
    text = lies(os.path.join(e, 'antwort.md')).strip()
    try:
        info = json.loads(lies(os.path.join(e, 'info.json')) or '{}')
    except ValueError:
        info = {}
    arbeit = os.environ.get('ARBEIT', '')
    protokoll_url = f'{SERVER}/{REPO}/actions/runs/{LAUF}'
    sprache = info.get('sprache')
    if sprache not in SPRACHEN:           # kein Ergebnis aus „arbeiten“: Sprache selbst nachlesen
        try:
            sprache = sprache_aus_issue()
        except (urllib.error.URLError, ValueError, KeyError):
            sprache = 'de'

    if not text:
        status = 'fehler'
        text = je_sprache(sprache, 'Der Durchgang ist abgebrochen (Zeitlimit oder technischer Fehler). Mit „Nochmal '
                         'versuchen“ starte ich neu.',
                         'Çalışma yarıda kesildi (süre sınırı veya teknik hata). “Tekrar dene” ile yeniden başlarım.')
    elif arbeit == 'cancelled' and status != 'fehler':
        status = 'fehler'
        text += '\n\n' + je_sprache(sprache, 'Der Durchgang wurde vor dem Ende abgebrochen (Zeitlimit).',
                                   'Çalışma bitmeden durduruldu (süre sınırı).')
    if os.environ.get('NEU') == 'true' and os.environ.get('PUSH') != 'success':
        status = 'fehler'
        text += '\n\n' + je_sprache(sprache, 'Die Änderung konnte nicht gespeichert werden. Mit „Nochmal versuchen“ '
                                   'starte ich neu.',
                                   'Değişiklik kaydedilemedi. “Tekrar dene” ile yeniden başlarım.')
        info['aenderungen'] = False

    bilder = []
    ordner = os.path.join(e, 'vorschau')
    for name in sorted(os.listdir(ordner)) if os.path.isdir(ordner) else []:
        ziel = f'{NR}/vorschau-{LAUF}-{VERSUCH}/{name}'
        if hochladen(ziel, os.path.join(ordner, name)):
            bilder.append(ziel)

    meta = {'v': 1, 'status': status, 'lauf': int(LAUF), 'zweig': f'auftrag-{NR}',
            'aenderungen': bool(info.get('aenderungen')), 'bilder': bilder,
            'kosten': info.get('kosten'), 'abo': bool(info.get('abo')), 'dauer_s': info.get('dauer_s')}
    if status == 'vorschau' and isinstance(info.get('logbuch'), dict) and info['logbuch']:
        meta['logbuch'] = info['logbuch']
    roh = json.dumps(meta, ensure_ascii=False).replace('-->', '--\\u003e')   # „-->“ würde den Kommentar beenden
    zeilen = [f'<!-- {MARKE_ANTWORT} {roh} -->', text]
    for b in bilder:
        url = f'https://raw.githubusercontent.com/{REPO}/anhaenge/{urllib.parse.quote(b)}'
        zeilen.append(f'![{os.path.basename(b)}]({url})')
    fuss = []
    if info.get('abo'):
        fuss.append(je_sprache(sprache, 'über euer Claude-Abo', 'Claude aboneliğinizle'))
    elif isinstance(info.get('kosten'), (int, float)):
        fuss.append(f'≈ {info["kosten"]:.2f} $'.replace('.', ','))
    if info.get('dauer_s'):
        fuss.append(f'{max(1, round(info["dauer_s"] / 60))} ' + je_sprache(sprache, 'Min', 'dk'))
    fuss.append(f'[{je_sprache(sprache, "Protokoll", "Kayıt")}]({protokoll_url})')
    zeilen.append('<sub>' + ' · '.join(fuss) + '</sub>')

    api(f'repos/{REPO}/issues/{NR}/comments', 'POST', {'body': '\n\n'.join(zeilen)})
    try:
        api(f'repos/{REPO}/issues/{NR}/labels/in-arbeit', 'DELETE')
    except urllib.error.HTTPError:
        pass
    api(f'repos/{REPO}/issues/{NR}/labels', 'POST', {'labels': [status]})
    print(f'Abgeliefert: {status}, {len(bilder)} Bilder')


if __name__ == '__main__':
    befehl = sys.argv[1] if len(sys.argv) > 1 else ''
    {'vorbereiten': vorbereiten, 'protokoll': protokoll, 'einsammeln': einsammeln,
     'abliefern': abliefern}.get(befehl, lambda: sys.exit(__doc__))()
