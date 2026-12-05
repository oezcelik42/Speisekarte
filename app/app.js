/* Helvacı Menü-App: Aufträge an Claude schicken, Vorschau ansehen, freigeben, im Logbuch nachsehen.
   Oberfläche Deutsch oder Türkisch: Die Texte stehen deutsch im Code, die türkischen in tr.js (siehe t()).
   Jeder Auftrag ist ein GitHub-Issue mit dem Label „auftrag“ im Repository der Speisekarte. Die Automatik
   (.github/workflows/auftrag.yml) arbeitet ihn ab und antwortet als Kommentar. Live geht eine Änderung erst mit
   „Freigeben“: Dann führt die App den Zweig auftrag-<nr> in main zusammen. Ablauf und Marken:
   .github/auftrag/LIESMICH.md */
'use strict';

const REPO = 'oezcelik42/Speisekarte';
const BESITZER = 'oezcelik42';
const API = 'https://api.github.com';
const RAW = `https://raw.githubusercontent.com/${REPO}/anhaenge/`;
const VERSION = '1.1';
const MAX_DATEI = 45 * 1024 * 1024;
const MAX_ANHAENGE = 10;
const POLL_MS = 15000;
const LOG_CACHE = 'logbuch.v1';   // Logbuch-Einträge im Handy, damit die Seite sofort aufgeht
const tokenUrl = () => 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({
  name: 'Helvacı Menü-App',
  description: t('Aufträge aus der Menü-App an die Speisekarte schicken und freigeben'),
  target_name: BESITZER, expires_in: '366', contents: 'write', issues: 'write',
});
const LIESMICH_ANHAENGE = '# Anhänge und Vorschaubilder\n\nDie Menü-App legt hier Fotos, Videos und Dateien zu Aufträgen ab ' +
  '(`<nr>/...`), die Automatik ihre Vorschaubilder (`<nr>/vorschau-.../`). Nicht löschen.\n';

const STATUS = {
  wartet: { text: 'Startet gleich', klasse: 'arbeit' },
  arbeit: { text: 'Claude arbeitet', klasse: 'arbeit' },
  vorschau: { text: 'Vorschau bereit', klasse: 'vorschau' },
  rueckfrage: { text: 'Frage an euch', klasse: 'frage' },
  fehler: { text: 'Fehler', klasse: 'fehler' },
  live: { text: 'Live', klasse: 'live' },
  verworfen: { text: 'Verworfen', klasse: '' },
};
const LAEUFT = new Set(['wartet', 'arbeit']);

const speicher = {
  hol(k, std = null) {
    try { const v = localStorage.getItem('menue.' + k); return v === null ? std : v; } catch (e) { return std; }
  },
  setz(k, v) {
    try {
      if (v === null || v === '') localStorage.removeItem('menue.' + k); else localStorage.setItem('menue.' + k, v);
    } catch (e) { /* privates Fenster: dann eben ohne Speichern */ }
  },
};

// Sprache der Oberfläche: gespeichert, sonst die des Handys (die erste Fassung kannte nur die Spracheingabe).
// Gewählte Sprache; wer die App schon vor der Umstellung benutzt hat, bleibt bei Deutsch; ein neues Handy startet
// in seiner Systemsprache.
function startSprache() {
  const s = speicher.hol('ui');
  if (s === 'de' || s === 'tr') return s;
  if (speicher.hol('token')) return 'de';
  return /^tr\b/i.test(navigator.language || '') ? 'tr' : 'de';
}
const SPRACHEN = { de: 'Deutsch', tr: 'Türkçe' };

const z = {
  token: speicher.hol('token'),
  login: speicher.hol('login'),
  ui: startSprache(),     // Oberfläche und Sprache von Claudes Antworten: 'de' oder 'tr'
  sprache: '',            // Spracheingabe 'de-DE' oder 'tr-TR': folgt der Oberfläche, im Eingabefeld umschaltbar
  liste: null,            // Issues mit Label „auftrag“
  details: new Map(),     // nr → {issue, nachrichten, schluessel}
  lokal: new Map(),       // nr → Serverzeit der eigenen Nachricht, bis die Automatik sie annimmt
  anhaenge: new Map(),    // Komposer-ID → [{datei, url}]
  ansicht: '',
  tiefe: undefined,       // wie weit wir in der App navigiert sind (für „Zurück“)
  antwortOffen: 0,
  fussSchluessel: '',
  bilderListe: [],
  kleben: false,          // Verlauf beim Laden der Bilder unten halten
  pollTimer: 0,
  senden: false,
  hoerer: null,
  sprachZiel: null,
  dateiZiel: null,
  dialogZu: null,
  zweigOk: false,
  logbuch: null,          // abgeschlossene Aufträge fürs Logbuch, neueste zuerst
  logSuche: '',
};
z.sprache = speicher.hol('sprache') || (z.ui === 'tr' ? 'tr-TR' : 'de-DE');

// Texte stehen auf Deutsch im Code, t() holt die türkische Fassung aus tr.js. {name} sind Platzhalter.
function t(text, werte) {
  let s = (z.ui === 'tr' && typeof TR !== 'undefined' && TR[text]) || text;
  if (werte) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in werte ? String(werte[k]) : m));
  return s;
}
const ort = () => (z.ui === 'tr' ? 'tr-TR' : 'de-DE');

const ICON = {
  mikro: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  kamera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/>',
  klammer: '<path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L14 7"/>',
  zurueck: '<path d="M15 5l-7 7 7 7"/>',
  zahnrad: '<path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  datei: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  senden: '<path d="M4 12 20 4l-6 16-3-7z"/><path d="m11 13 9-9"/>',
  neuladen: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  buch: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/><path d="M6 8h2M6 12h2M16 8h2M16 12h2"/>',
  weiter: '<path d="M9 5l7 7-7 7"/>',
  lupe: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

// ------------------------------------------------------------------ kleine Helfer

const $ = (s, w = document) => w.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pause = ms => new Promise(r => setTimeout(r, ms));
const pfadUrl = p => String(p).split('/').map(encodeURIComponent).join('/');
const rawUrl = p => RAW + pfadUrl(p);
const anzeigeName = p => String(p).split('/').pop().replace(/^\d{14}-\d+-/, '');
const istBild = p => /\.(jpe?g|png|webp|gif|avif)$/i.test(p);
const istVideo = p => /\.(mp4|mov|webm|3gp|mkv|m4v)$/i.test(p);
const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',') + ' MB';
const euro = n => n.toFixed(2).replace('.', ',');
const fest = s => s.replace(/≈ (\S+) \$/g, '≈\u00a0$1\u00a0$$');   // „≈ 1,87 $“ bleibt in einer Zeile
const letztes = a => a[a.length - 1];
// iPhone oder iPad (iPadOS meldet sich als Mac mit Touchscreen). Nur für die iPhone-Hinweise: kein APK-Knopf, Home-Bildschirm,
// Diktierfunktion. Vom Home-Bildschirm gestartet hat die App eigenen Speicher, den Safari nicht nach 7 Tagen löscht.
const istIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const alsSymbol = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const labelsVon = i => new Set((i.labels || []).map(l => (typeof l === 'string' ? l : l.name)));
const chip = st => `<span class="chip ${STATUS[st].klasse}">${t(STATUS[st].text)}</span>`;

function marke(text, name) {
  const m = String(text || '').match(new RegExp('<!--\\s*' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
    '\\s+(\\{[\\s\\S]*?\\})\\s*-->'));
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch (e) { return {}; }
}
const ohneMarken = s => String(s || '').replace(/<!--[\s\S]*?-->/g, '').trim();
const ohneAnhangListe = s => s.replace(/(?:^|\n+)📎 Anhänge:\n(?:- .*\n?)*/, '\n').trim();
// Antwort von Claude ohne Marke, Vorschaubilder und Kostenzeile (die zeigt die App selbst)
const claudeText = body => ohneMarken(body).replace(/\n*!\[[^\]]*\]\([^)]*\)/g, '').replace(/\n*<sub>[\s\S]*?<\/sub>\s*$/, '').trim();

function sichererName(name) {
  let n = String(name || 'datei').split(/[\\/]/).pop().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i').replace(/ß/g, 'ss').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '');
  return (n || 'datei').slice(-80);
}

function zeitstempel() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function wann(iso) {
  const d = new Date(iso), jetzt = new Date();
  const uhr = d.toLocaleTimeString(ort(), { hour: '2-digit', minute: '2-digit' });
  const tag = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((tag(jetzt) - tag(d)) / 864e5);
  if (diff === 0) return t('heute {uhr}', { uhr });
  if (diff === 1) return t('gestern {uhr}', { uhr });
  const opt = z.ui === 'tr' ? { day: 'numeric', month: 'short' } : { day: '2-digit', month: '2-digit' };
  if (d.getFullYear() !== jetzt.getFullYear()) opt.year = 'numeric';
  return d.toLocaleDateString(ort(), opt) + ' ' + uhr;
}

function kurztitel(text) {
  let s = (text.split('\n').find(l => l.trim()) || t('Auftrag')).trim().replace(/\s+/g, ' ');
  if (s.length > 70) s = s.slice(0, 70).replace(/\s+\S*$/, '') + ' …';
  return s;
}

// Nachricht an Claude: Text, sichtbare Liste der Anhänge und die Marke mit den Pfaden für die Automatik.
function nachrichtText(text, pfade) {
  let s = text.trim();
  if (pfade.length) {
    s += '\n\n📎 Anhänge:\n' + pfade.map(p =>
      `- [${anzeigeName(p)}](https://github.com/${REPO}/blob/anhaenge/${pfadUrl(p)})`).join('\n');
  }
  return s + `\n\n<!-- menue-app ${JSON.stringify({ v: 1, anhaenge: pfade, sprache: z.ui })} -->`;
}

function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
}

// Kleines Markdown für Claudes Antworten: Absätze, Listen, fett, Code, Links. Alles andere bleibt Text.
function markdown(text) {
  const out = [];
  let absatz = [], liste = null;
  const absatzZu = () => { if (absatz.length) out.push('<p>' + absatz.map(inline).join('<br>') + '</p>'); absatz = []; };
  const listeZu = () => {
    if (liste) out.push(`<${liste.typ}>` + liste.punkte.map(p => `<li>${inline(p)}</li>`).join('') + `</${liste.typ}>`);
    liste = null;
  };
  for (const zeile of String(text || '').replace(/\r/g, '').split('\n')) {
    let m;
    if (!zeile.trim()) { absatzZu(); listeZu(); continue; }
    if ((m = zeile.match(/^\s*[-*•]\s+(.*)/)) || (m = zeile.match(/^\s*\d+[.)]\s+(.*)/))) {
      const typ = /^\s*\d/.test(zeile) ? 'ol' : 'ul';
      absatzZu();
      if (!liste || liste.typ !== typ) { listeZu(); liste = { typ, punkte: [] }; }
      liste.punkte.push(m[1]);
      continue;
    }
    listeZu();
    if ((m = zeile.match(/^#{1,6}\s+(.*)/))) { absatzZu(); out.push(`<p><strong>${inline(m[1])}</strong></p>`); continue; }
    absatz.push(zeile);
  }
  absatzZu(); listeZu();
  return out.join('');
}

// ------------------------------------------------------------------ GitHub

class GhFehler extends Error {
  constructor(status, text, bremse) { super(text); this.status = status; this.bremse = !!bremse; }
}
const etags = new Map();

async function anfrage(pfad, opt = {}) {
  const { method = 'GET', body, roh = false } = opt;
  const url = pfad.startsWith('http') ? pfad : API + pfad;
  const kopf = { Authorization: 'Bearer ' + z.token, Accept: roh ? 'application/vnd.github.raw' : 'application/vnd.github+json' };
  if (body !== undefined) kopf['Content-Type'] = 'application/json';
  const merk = method === 'GET' && !roh ? etags.get(url) : null;
  if (merk) kopf['If-None-Match'] = merk.etag;
  let r;
  try {
    r = await fetch(url, { method, headers: kopf, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' });
  } catch (e) {
    throw new GhFehler(0, 'Keine Verbindung');
  }
  if (r.status === 304 && merk) return merk;
  if (r.status === 204) return { daten: null, link: '' };
  if (!r.ok) {
    let text = r.statusText;
    try { text = (await r.json()).message || text; } catch (e) { /* kein JSON */ }
    throw new GhFehler(r.status, text, r.headers.get('x-ratelimit-remaining') === '0');
  }
  const erg = { daten: roh ? await r.blob() : await r.json(), link: r.headers.get('Link') || '' };
  const etag = r.headers.get('ETag');
  if (method === 'GET' && !roh && etag) etags.set(url, { etag, daten: erg.daten, link: erg.link });
  return erg;
}
const gh = async (pfad, opt) => (await anfrage(pfad, opt)).daten;

async function ghAlle(pfad, seiten = 20) {
  let url = API + pfad, alle = [];
  for (let i = 0; url && i < seiten; i++) {
    const { daten, link } = await anfrage(url);
    alle = alle.concat(daten);
    url = (link.match(/<([^>]+)>;\s*rel="next"/) || [])[1];
  }
  return alle;
}

function fehlerText(e) {
  const s = e && e.status;
  if (s === 0) return t('Keine Verbindung zum Internet. Prüft WLAN oder mobile Daten und versucht es nochmal.');
  if (s === 401) return t('Der Zugangsschlüssel gilt nicht mehr (abgelaufen oder gelöscht). Bitte einen neuen eintragen.');
  if (s === 403 && e.bremse) return t('GitHub bremst gerade, zu viele Anfragen. In ein paar Minuten geht es wieder.');
  if (s === 403) return t('Dem Zugangsschlüssel fehlt eine Berechtigung. Nötig sind „Contents“ und „Issues“, jeweils „Read and write“, für Speisekarte.');
  if (s === 404) return t('Nicht gefunden. Vielleicht fehlt dem Zugangsschlüssel der Zugriff auf Speisekarte.');
  if (s === 422) return t('GitHub hat das abgelehnt: {grund}', { grund: e.message });
  if (s >= 500) return t('GitHub hat gerade eine Störung. Bitte gleich nochmal versuchen.');
  return t('Das hat nicht geklappt: {grund}', { grund: (e && e.message) || e });
}

function fehler(e) {
  console.error(e);
  melde(fehlerText(e), 'fehler');
  if (e && e.status === 401) {
    z.token = null;
    speicher.setz('token', null);
    geheZu('#/', true);
  }
}

// Zweig „anhaenge“ (ohne gemeinsame Geschichte mit main) anlegen, falls ihn jemand gelöscht hat.
async function sichereZweig() {
  if (z.zweigOk) return;
  try {
    await gh(`/repos/${REPO}/git/ref/heads/anhaenge`);
  } catch (e) {
    if (e.status !== 404) throw e;
    const baum = await gh(`/repos/${REPO}/git/trees`, { method: 'POST', body: {
      tree: [{ path: 'LIESMICH.md', mode: '100644', type: 'blob', content: LIESMICH_ANHAENGE }] } });
    const commit = await gh(`/repos/${REPO}/git/commits`, { method: 'POST', body: {
      message: 'Zweig für Anhänge und Vorschaubilder', tree: baum.sha, parents: [] } });
    await gh(`/repos/${REPO}/git/refs`, { method: 'POST', body: { ref: 'refs/heads/anhaenge', sha: commit.sha } });
  }
  z.zweigOk = true;
}

function base64(datei) {
  return new Promise((ok, nein) => {
    const r = new FileReader();
    r.onload = () => { const s = String(r.result); ok(s.slice(s.indexOf(',') + 1)); };
    r.onerror = () => nein(r.error);
    r.readAsDataURL(datei);
  });
}

// PUT mit Fortschrittsanzeige (fetch kennt keinen Upload-Fortschritt).
function hochladenXhr(pfad, body, fortschritt) {
  return new Promise((ok, nein) => {
    const x = new XMLHttpRequest();
    x.open('PUT', API + pfad);
    x.setRequestHeader('Authorization', 'Bearer ' + z.token);
    x.setRequestHeader('Accept', 'application/vnd.github+json');
    x.setRequestHeader('Content-Type', 'application/json');
    x.upload.onprogress = e => { if (e.lengthComputable) fortschritt(e.loaded / e.total); };
    x.onload = () => {
      let d = null;
      try { d = JSON.parse(x.responseText); } catch (e) { /* leer */ }
      if (x.status >= 200 && x.status < 300) ok(d);
      else nein(new GhFehler(x.status, (d && d.message) || x.statusText, x.getResponseHeader('x-ratelimit-remaining') === '0'));
    };
    x.onerror = () => nein(new GhFehler(0, 'Keine Verbindung'));
    x.send(body);
  });
}

async function ladeHoch(nr, eintraege, zeige) {
  await sichereZweig();
  const stempel = zeitstempel(), pfade = [];
  for (let i = 0; i < eintraege.length; i++) {
    const f = eintraege[i].datei;
    const pfad = `${nr}/${stempel}-${i + 1}-${sichererName(f.name)}`;
    const vorher = eintraege.length > 1 ? `${f.name} (${i + 1}/${eintraege.length})` : f.name;
    zeige(t('Bereite vor: {datei}', { datei: vorher }));
    const inhalt = await base64(f);
    const body = new Blob([`{"message":${JSON.stringify(`Anhang zu Auftrag #${nr}`)},"branch":"anhaenge","content":"`, inhalt, '"}'],
      { type: 'application/json' });
    for (let versuch = 0; ; versuch++) {
      try {
        await hochladenXhr(`/repos/${REPO}/contents/${pfadUrl(pfad)}`, body,
          p => zeige(t('Lade hoch: {datei} · {prozent} %', { datei: vorher, prozent: Math.round(p * 100) })));
        break;
      } catch (e) {
        if (versuch >= 3 || !(e.status === 0 || e.status === 409 || e.status >= 500)) throw e;
        zeige(t('Verbindung wackelt, neuer Versuch …'));
        await pause(2500 * (versuch + 1));
      }
    }
    pfade.push(pfad);
  }
  return pfade;
}

// ------------------------------------------------------------------ Status

function statusVon(i) {
  if (i.state !== 'open') return i.state_reason === 'not_planned' ? 'verworfen' : 'live';
  const l = labelsVon(i);
  if (l.has('in-arbeit')) { z.lokal.delete(i.number); return 'arbeit'; }
  const lokal = z.lokal.get(i.number);
  if (lokal) {
    if (Date.parse(i.updated_at) <= lokal + 5000) return 'wartet';
    z.lokal.delete(i.number);
  }
  for (const s of ['vorschau', 'rueckfrage', 'fehler']) if (l.has(s)) return s;
  return 'wartet';
}

function detailStatus(d) {
  const i = d.issue;
  if (i.state !== 'open') return i.state_reason === 'not_planned' ? 'verworfen' : 'live';
  if (labelsVon(i).has('in-arbeit')) return 'arbeit';
  const letzte = letztes(d.nachrichten.filter(n => n.rolle !== 'info'));
  if (!letzte || letzte.rolle === 'kunde') return 'wartet';
  const s = letzte.meta && letzte.meta.status;
  return ['vorschau', 'rueckfrage', 'fehler'].includes(s) ? s : 'fehler';
}

function istLange(d, st) {
  const letzte = letztes(d.nachrichten.filter(n => n.rolle === 'kunde'));
  if (!letzte) return false;
  const alter = Date.now() - Date.parse(letzte.zeit);
  return st === 'wartet' ? alter > 5 * 60e3 : alter > 100 * 60e3;
}

function baueDetail(issue, kommentare) {
  const kunde = (body, zeit) => ({
    rolle: 'kunde', zeit,
    text: ohneAnhangListe(ohneMarken(body)),
    anhaenge: ((marke(body, 'menue-app') || {}).anhaenge || []).filter(p => typeof p === 'string'),
  });
  const nachrichten = [kunde(issue.body, issue.created_at)];
  for (const k of kommentare) {
    const body = k.body || '';
    const login = ((k.user && k.user.login) || '').toLowerCase();
    if (body.includes('<!-- menue-app:info')) {
      if (login === BESITZER) {
        nachrichten.push({ rolle: 'info', zeit: k.created_at, text: ohneMarken(body),
          aktion: (marke(body, 'menue-app:info') || {}).aktion });
      }
      continue;
    }
    const meta = marke(body, 'menue-antwort');
    if (meta && k.user && k.user.type === 'Bot') {
      nachrichten.push({ rolle: 'claude', zeit: k.created_at, meta, text: claudeText(body) });
    } else if (login === BESITZER) {
      nachrichten.push(kunde(body, k.created_at));
    }
  }
  return { issue, nachrichten, schluessel: `${issue.updated_at}|${issue.state}|${kommentare.length}` };
}

// ------------------------------------------------------------------ Oberfläche: Grundgerüst

const kopf = h => { $('#kopf').innerHTML = h; };
const inhalt = h => { $('#inhalt').innerHTML = h; };
const fuss = h => { $('#fuss').innerHTML = h; };
const kopfMitZurueck = (titel, rechts = '') => `<div class="kopfzeile">
  <button class="symbolknopf" data-aktion="zurueck" aria-label="${t('Zurück')}">${icon('zurueck')}</button>
  <div class="kopftitel"><span class="kt">${titel}</span></div>${rechts}</div>`;
const neuladenKnopf = () => `<button class="symbolknopf" data-aktion="neuladen" aria-label="${t('Aktualisieren')}">${icon('neuladen')}</button>`;

let toastTimer = 0;
function melde(text, art = '') {
  const el = $('#toast');
  el.textContent = text;
  el.className = 'toast zeigen ' + art;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast ' + art; }, art === 'fehler' ? 7000 : 3500);
}

function sperre(text) {
  const s = $('#sperre');
  if (text === false) { s.hidden = true; return; }
  $('#sperre-text').textContent = text;
  s.hidden = false;
}

function frage({ titel, text, ja, nein = t('Abbrechen'), gefahr = false }) {
  return new Promise(ok => {
    const d = $('#dialog');
    d.innerHTML = `<div class="dialog-box" role="alertdialog" aria-modal="true" aria-labelledby="dlg-titel">
      <h2 id="dlg-titel">${esc(titel)}</h2><p>${esc(text)}</p>
      <div class="knopfreihe"><button class="zweit" data-dlg="0">${esc(nein)}</button>
      <button class="haupt${gefahr ? ' gefahr' : ''}" data-dlg="1">${esc(ja)}</button></div></div>`;
    d.hidden = false;
    z.dialogZu = wert => { d.hidden = true; d.innerHTML = ''; z.dialogZu = null; ok(wert); };
    d.querySelector('[data-dlg="1"]').focus();
  });
}
const schliesseDialog = () => { if (z.dialogZu) z.dialogZu(false); };

// ------------------------------------------------------------------ Navigation

function merkeTiefe() {
  if (history.state && typeof history.state.tiefe === 'number') z.tiefe = history.state.tiefe;
  else {
    z.tiefe = z.tiefe === undefined ? 0 : z.tiefe + 1;
    history.replaceState({ tiefe: z.tiefe }, '');
  }
}

function geheZu(hash, ersetzen) {
  if (ersetzen) { history.replaceState({ tiefe: z.tiefe || 0 }, '', hash); route(); }
  else location.hash = hash;
}

function zurueck(standard = '#/') {
  if (z.tiefe > 0) history.back(); else geheZu(standard, true);
}

// Zurück zum ersten Eintrag der Sitzung (dort zeigt die App ohne Schlüssel die Einrichtung, sonst die Liste).
function zurStartseite() {
  if (z.tiefe > 0) history.go(-z.tiefe); else geheZu('#/', true);
}

function aktuelleNr() { return z.ansicht.startsWith('detail:') ? +z.ansicht.slice(7) : 0; }

function route() {
  merkeTiefe();
  const teile = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  let ziel = 'liste', nr = 0, bild = -1;
  if (!z.token) ziel = 'einrichtung';
  else if (teile[0] === 'auftrag' && /^\d+$/.test(teile[1] || '')) {
    nr = +teile[1];
    ziel = 'detail:' + nr;
    if (teile[2] === 'bild') bild = +teile[3] || 0;
  } else if (['einstellungen', 'schluessel', 'logbuch'].includes(teile[0])) ziel = teile[0];
  if (ziel !== z.ansicht) {
    clearTimeout(z.pollTimer);
    stopHoeren();
    schliesseDialog();
    schliesseBetrachter();
    z.antwortOffen = 0;
    z.fussSchluessel = '';
    z.ansicht = ziel;
    window.scrollTo(0, 0);
    if (ziel === 'liste') zeigeListe();
    else if (ziel === 'einrichtung' || ziel === 'schluessel') zeigeEinrichtung();
    else if (ziel === 'einstellungen') zeigeEinstellungen();
    else if (ziel === 'logbuch') zeigeLogbuch();
    else zeigeDetail(nr);
  }
  if (bild >= 0) oeffneBetrachter(bild); else schliesseBetrachter();
}

// Zurück-Taste der Android-App: erst Dialog, Spracheingabe, Bild und Antwortfeld schließen, dann zurück.
window.menueZurueck = () => {
  if (z.dialogZu) { z.dialogZu(false); return true; }
  if (z.hoerer) { stopHoeren(); return true; }
  if (!$('#betrachter').hidden) { zurueck('#/auftrag/' + aktuelleNr()); return true; }
  if (z.antwortOffen) { z.antwortOffen = 0; renderFuss(aktuelleNr()); return true; }
  if (z.tiefe > 0) { history.back(); return true; }
  if (z.ansicht !== 'liste' && z.ansicht !== 'einrichtung') { geheZu('#/', true); return true; }
  return false;
};

function planePoll() {
  clearTimeout(z.pollTimer);
  if (document.hidden || !z.token) return;
  let ms = 0;
  const nr = aktuelleNr();
  if (nr) {
    const d = z.details.get(nr);
    if (d && LAEUFT.has(detailStatus(d))) ms = POLL_MS;
  } else if (z.ansicht === 'liste' && z.liste && z.liste.some(i => LAEUFT.has(statusVon(i)))) ms = 2 * POLL_MS;
  if (ms) z.pollTimer = setTimeout(() => aktualisiere(true), ms);
}

async function aktualisiere(still) {
  const knopf = still ? null : $('[data-aktion="neuladen"]');
  if (knopf) knopf.classList.add('dreht');
  try {
    const nr = aktuelleNr();
    if (nr) await ladeDetail(nr, still);
    else if (z.ansicht === 'liste') await ladeListe(still);
    else if (z.ansicht === 'einstellungen') await ladeKosten();
    else if (z.ansicht === 'logbuch') await ladeLogbuch(still);
  } finally {
    if (knopf) knopf.classList.remove('dreht');
  }
}

// ------------------------------------------------------------------ Einrichtung und Einstellungen

function zeigeEinrichtung() {
  const ersetzen = !!z.token;
  kopf(ersetzen ? kopfMitZurueck(t('Neuer Zugangsschlüssel')) : `<div class="kopfzeile"><div>
    <div class="marke">Helvacı Yakub Efendi</div><h1>${t('Menü-App einrichten')}</h1></div>${sprachUmschalter()}</div>`);
  // Safari und das Symbol auf dem Home-Bildschirm teilen keinen Speicher: der Schlüssel gehört gleich ins Symbol.
  const iphone = istIOS() && !alsSymbol() ? `<section class="karte tipp"><p>${t('<b>iPhone:</b> Erst die App auf den Home-Bildschirm legen (in Safari Teilen → „Zum Home-Bildschirm“), dann über das neue Symbol öffnen und den Schlüssel dort eintragen. Was ihr hier eintragt, kommt dort nicht an.')}</p></section>` : '';
  inhalt(`${iphone}<section class="karte">
    <p>${t('Mit dieser App schickt ihr Änderungen für Speisekarte und Fernseher an Claude. Dafür braucht sie einmal einen Zugangsschlüssel von GitHub, der nur für die Speisekarte gilt.')}</p>
    <ol class="schritte">
      <li>${t('Auf <b>Schlüssel bei GitHub erstellen</b> tippen und mit dem Konto <b>{konto}</b> anmelden.', { konto: BESITZER })}</li>
      <li>${t('Bei <b>Repository access</b>: <b>Only select repositories</b>, dann <b>Speisekarte</b> auswählen.')}</li>
      <li>${t('Bei <b>Permissions</b> müssen <b>Contents</b> und <b>Issues</b> auf <b>Read and write</b> stehen. Fehlt einer, über <b>Add permissions</b> hinzufügen.')}</li>
      <li>${t('Unten auf <b>Generate token</b> tippen und den Schlüssel kopieren. Er beginnt mit <code>github_pat_</code>.')}</li>
      <li>${t('Hierher zurück, ins Feld lange drücken, <b>Einfügen</b>, dann speichern.')}</li>
    </ol>
    <a class="zweit breit" href="${esc(tokenUrl())}" target="_blank" rel="noopener">${t('Schlüssel bei GitHub erstellen')}</a>
    <label class="feld"><span>${t('Zugangsschlüssel')}</span>
      <input id="token" type="password" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"
        placeholder="github_pat_…" enterkeyhint="done"></label>
    <button class="haupt" data-aktion="token-speichern">${t('Speichern und prüfen')}</button>
    <p class="hinweis">${t('Der Schlüssel bleibt nur auf diesem Handy. Läuft er ab (nach einem Jahr), fragt die App nach einem neuen.')}</p>
  </section>`);
  fuss('');
}

async function tokenSpeichern() {
  const feld = $('#token');
  const wert = feld.value.trim();
  if (!/^(github_pat_|ghp_)\w{20,}$/.test(wert)) {
    melde(t('Das sieht nicht wie ein Zugangsschlüssel aus. Er beginnt mit github_pat_.'), 'fehler');
    feld.focus();
    return;
  }
  const alt = z.token;
  z.token = wert;
  etags.clear();
  sperre(t('Wird geprüft …'));
  try {
    const ich = await gh('/user');
    if (ich.login.toLowerCase() !== BESITZER) {
      throw Object.assign(new Error(t('Der Schlüssel gehört zum Konto „{login}“. Aufträge nimmt die Automatik nur vom Konto {konto} an.',
        { login: ich.login, konto: BESITZER })), { eigen: true });
    }
    await gh(`/repos/${REPO}/issues?per_page=1`);
    z.login = ich.login;
    speicher.setz('token', wert);
    speicher.setz('login', ich.login);
    z.liste = null;
    melde(t('Gespeichert. Die App ist bereit.'), 'ok');
    zurStartseite();
  } catch (e) {
    z.token = alt;
    melde(e.eigen ? e.message : e.status === 401 ? t('GitHub kennt diesen Schlüssel nicht. Bitte nochmal kopieren und einfügen.') : fehlerText(e), 'fehler');
  } finally {
    sperre(false);
  }
}

async function tokenLoeschen() {
  const ok = await frage({ titel: t('Schlüssel löschen?'), text: t('Die App kann dann keine Aufträge mehr schicken, bis ihr einen neuen Schlüssel eintragt. Bei GitHub bleibt er bestehen, dort könnt ihr ihn unter Settings → Developer settings löschen.'), ja: t('Löschen'), gefahr: true });
  if (!ok) return;
  z.token = null;
  speicher.setz('token', null);
  etags.clear();
  zurStartseite();
}

function huellenVersion() {
  try { return window.MenueApp && MenueApp.version ? String(MenueApp.version()) : ''; } catch (e) { return ''; }
}

function zeigeEinstellungen() {
  const huelle = huellenVersion(), ende = '\u2060' + esc((z.token || '').slice(-4));
  kopf(kopfMitZurueck(t('Einstellungen')));
  inhalt(`<section class="karte"><h2>${t('Sprache')}</h2>
      <p>${t('Gilt für die App, die Spracheingabe und Claudes Antworten.')}</p>${sprachUmschalter(true)}</section>
    <section class="karte"><h2>${t('Zugangsschlüssel')}</h2>
      <p>${z.login ? t('Gespeichert für das Konto {konto}, endet auf „…{ende}“.', { konto: esc(z.login), ende })
        : t('Gespeichert, endet auf „…{ende}“.', { ende })}</p>
      ${istIOS() && !alsSymbol() ? `<p>${t('Auf dem iPhone die App besser über Teilen → „Zum Home-Bildschirm“ ablegen und den Schlüssel dort einmal neu eintragen. In Safari kann er nach einer Woche ohne Nutzung verschwinden.')}</p>` : ''}
      <a class="zweit breit" href="#/schluessel">${t('Neuen Schlüssel eintragen')}</a>
      <button class="text-knopf gefahr" data-aktion="token-loeschen">${t('Schlüssel von diesem Handy löschen')}</button></section>
    <section class="karte"><h2>${t('Kosten')}</h2><p id="kosten">${t('Wird berechnet …')}</p></section>
    <section class="karte"><h2>${t('Gut zu wissen')}</h2>
      <p>${t('Aufträge, Anhänge und Antworten liegen öffentlich sichtbar auf GitHub. Keine privaten Daten und keine Fotos von Gästen schicken.')}</p>
      <p>${t('Wenn Claude antwortet, schickt GitHub euch eine Benachrichtigung per E-Mail oder in der GitHub-App.')}</p>
      <a class="zweit breit" href="https://github.com/${REPO}/issues?q=label%3Aauftrag" target="_blank" rel="noopener">${t('Alle Aufträge auf GitHub')}</a>
      ${window.MenueApp || istIOS() ? '' : `<a class="zweit breit" href="https://github.com/${REPO}/releases/download/app/helvaci-menue.apk">${t('Android-App herunterladen')}</a>`}
      <p class="hinweis">${t('Menü-App {version}', { version: VERSION })}${huelle ? ` · Android ${esc(huelle)}` : ''}</p></section>`);
  fuss('');
  ladeKosten();
}

async function ladeKosten() {
  const el = $('#kosten');
  if (!el) return;
  const jetzt = new Date(), start = new Date(jetzt.getFullYear(), jetzt.getMonth(), 1);
  try {
    const kommentare = await ghAlle(`/repos/${REPO}/issues/comments?since=${start.toISOString()}&per_page=100`);
    let summe = 0, bezahlt = 0, abo = 0;
    for (const k of kommentare) {
      if (!k.user || k.user.type !== 'Bot' || Date.parse(k.created_at) < start.getTime()) continue;
      const m = marke(k.body, 'menue-antwort');
      if (!m) continue;
      if (m.abo) abo++;
      else if (typeof m.kosten === 'number') { summe += m.kosten; bezahlt++; }
    }
    const monat = jetzt.toLocaleDateString(ort(), { month: 'long' });
    let satz = bezahlt
      ? t(bezahlt === 1 ? 'Im {monat} bisher ≈ {summe} $ für 1 Durchgang.' : 'Im {monat} bisher ≈ {summe} $ für {n} Durchgänge.',
        { monat, summe: euro(summe), n: bezahlt })
      : t('Im {monat} noch keine bezahlten Durchgänge.', { monat });
    if (abo) satz += ' ' + t('Dazu {n} über euer Claude-Abo.', { n: abo });
    if ($('#kosten')) $('#kosten').textContent = fest(satz) + ' ' + t('Abgerechnet wird in der Claude Console.');
  } catch (e) {
    if ($('#kosten')) $('#kosten').textContent = fehlerText(e);
  }
}

// Sprache der Spracheingabe (Knopf DE/TR im Eingabefeld), unabhängig von der Oberfläche
function setzeSprache(s) {
  z.sprache = s;
  speicher.setz('sprache', s);
  document.querySelectorAll('[data-aktion="sprache"]').forEach(b => { b.textContent = s === 'tr-TR' ? 'TR' : 'DE'; });
  melde(t('Spracheingabe: {sprache}', { sprache: s === 'tr-TR' ? SPRACHEN.tr : SPRACHEN.de }));
}

// Sprache der Oberfläche. Die Spracheingabe zieht mit; Claude antwortet ab der nächsten Nachricht in dieser Sprache.
function setzeUi(s) {
  if (!SPRACHEN[s] || s === z.ui) return;
  z.ui = s;
  speicher.setz('ui', s);
  z.sprache = s === 'tr' ? 'tr-TR' : 'de-DE';
  speicher.setz('sprache', z.sprache);
  sprachHuelle();
  const y = window.scrollY, schluessel = $('#token') ? $('#token').value : '';
  z.ansicht = '';
  route();
  if (schluessel && $('#token')) $('#token').value = schluessel;   // schon eingefügter Schlüssel bleibt stehen
  window.scrollTo(0, y);
}

// lang am Dokument (für İ/I bei Großbuchstaben und Vorlesen) und Sprache der Android-Hülle (Offline-Seite)
function sprachHuelle() {
  document.documentElement.lang = z.ui;
  try { if (window.MenueApp && MenueApp.sprache) MenueApp.sprache(z.ui); } catch (e) { /* ältere Android-App */ }
}

function sprachUmschalter(gross) {
  return `<div class="umschalter${gross ? ' gross' : ''}" role="group" aria-label="Sprache · Dil">` +
    Object.entries(SPRACHEN).map(([k, name]) => `<button type="button" data-aktion="ui" data-sprache="${k}" lang="${k}"
      aria-pressed="${z.ui === k}"${gross ? '' : ` aria-label="${name}"`}>${gross ? name : k.toUpperCase()}</button>`).join('') +
    '</div>';
}

// ------------------------------------------------------------------ Liste

function zeigeListe() {
  kopf(`<div class="kopfzeile"><div><div class="marke">Helvacı Yakub Efendi</div><h1>${t('Aufträge')}</h1></div>
    <div class="kopfknoepfe">${neuladenKnopf()}
    <a class="symbolknopf" href="#/logbuch" aria-label="${t('Logbuch')}">${icon('buch')}</a>
    <a class="symbolknopf" href="#/einstellungen" aria-label="${t('Einstellungen')}">${icon('zahnrad')}</a></div></div>`);
  inhalt(`<section class="karte"><h2>${t('Neuer Auftrag')}</h2>
      ${komposer('neu', { platzhalter: t('Was soll geändert werden? Zum Beispiel: Künefe kostet ab sofort 8,90 €.'), knopf: t('An Claude schicken') })}
      <p class="hinweis">${t('Öffentlich sichtbar: Aufträge und Anhänge kann jeder auf GitHub sehen.')}</p></section>
    <div id="auftraege">${z.liste ? listeHtml() : `<div class="leer">${t('Lade Aufträge …')}</div>`}</div>`);
  fuss('');
  autoHoehe($('[data-komposer="neu"] textarea'));
  ladeListe();
}

async function ladeListe(still) {
  try {
    const liste = await gh(`/repos/${REPO}/issues?labels=auftrag&state=all&per_page=50&sort=created&direction=desc`);
    z.liste = liste.filter(i => !i.pull_request);
    if (z.ansicht === 'liste') $('#auftraege').innerHTML = listeHtml();
  } catch (e) {
    if (!still || e.status === 401) fehler(e);
    if (z.ansicht === 'liste' && !z.liste) $('#auftraege').innerHTML = `<div class="leer">${esc(fehlerText(e))}</div>`;
  } finally {
    planePoll();
  }
}

// Startseite: offene Aufträge, die letzten erledigten, der Rest steht im Logbuch. Erledigte Testläufe bleiben weg.
function listeHtml() {
  const offen = z.liste.filter(i => i.state === 'open');
  const zu = z.liste.filter(i => i.state !== 'open' && !labelsVon(i).has('testlauf'));
  if (!offen.length && !zu.length) return `<div class="leer">${t('Noch keine Aufträge. Schreibt oder sprecht oben euren ersten.')}</div>`;
  let h = '';
  if (offen.length) h += `<h2 class="abschnitt">${t('Offen')}</h2>` + offen.map(eintragHtml).join('');
  if (zu.length) {
    h += `<h2 class="abschnitt">${t('Zuletzt erledigt')}</h2>` + zu.slice(0, 5).map(eintragHtml).join('') +
      `<a class="mehr" href="#/logbuch">${icon('buch')}<span>${t('Alles im Logbuch ansehen')}</span>${icon('weiter')}</a>`;
  }
  return h;
}

function eintragHtml(i) {
  return `<a class="auftrag" href="#/auftrag/${i.number}"><span class="titel">${esc(i.title)}</span>
    <span class="zeile">${chip(statusVon(i))}<span class="meta">${t('Nr. {nr}', { nr: i.number })} · ${wann(i.updated_at)}</span></span></a>`;
}

// ------------------------------------------------------------------ Logbuch

// Alle abgeschlossenen Aufträge, neueste zuerst: wann, was sich geändert hat, wie es ausging, was es gekostet hat.
// Kommentare lädt die App nur für Aufträge, die sich seit dem letzten Öffnen geändert haben; der Rest kommt aus
// dem Zwischenspeicher im Handy.
function zeigeLogbuch() {
  if (!z.logbuch) {
    const gemerkt = Object.values(logZwischenspeicher());
    if (gemerkt.length) z.logbuch = sortiereLog(gemerkt);
  }
  kopf(kopfMitZurueck(t('Logbuch'), neuladenKnopf()));
  inhalt(`<label class="suche">${icon('lupe')}<input id="log-suche" type="search" value="${esc(z.logSuche)}"
      placeholder="${esc(t('Suchen, z. B. Künefe'))}" aria-label="${esc(t('Im Logbuch suchen'))}" enterkeyhint="search"
      autocomplete="off" spellcheck="false"></label>
    <div id="logbuch">${z.logbuch ? logbuchHtml() : `<div class="leer">${t('Lade Logbuch …')}</div>`}</div>`);
  fuss('');
  ladeLogbuch();
}

function logZwischenspeicher() {
  try { return JSON.parse(speicher.hol(LOG_CACHE) || '{}') || {}; } catch (e) { return {}; }
}

const sortiereLog = eintraege => eintraege.sort((a, b) => Date.parse(b.zu) - Date.parse(a.zu));

async function ladeLogbuch(still) {
  try {
    const issues = (await ghAlle(`/repos/${REPO}/issues?labels=auftrag&state=closed&per_page=100&sort=created&direction=desc`, 50))
      .filter(i => !i.pull_request && !labelsVon(i).has('testlauf'));
    const alt = logZwischenspeicher(), kommentare = new Map();
    const aktuell = i => alt[i.number] && alt[i.number].u === i.updated_at;
    const fehlt = issues.filter(i => !aktuell(i));
    if (fehlt.length > 8) {       // viele auf einmal (neues Handy): alle Kommentare des Repositorys seitenweise
      for (const k of await ghAlle(`/repos/${REPO}/issues/comments?per_page=100&sort=created&direction=asc`, 100)) {
        const nr = +((String(k.issue_url || '').match(/\/issues\/(\d+)$/) || [])[1] || 0);
        if (!kommentare.has(nr)) kommentare.set(nr, []);
        kommentare.get(nr).push(k);
      }
    } else {
      await Promise.all(fehlt.map(async i => {
        kommentare.set(i.number, await ghAlle(`/repos/${REPO}/issues/${i.number}/comments?per_page=100`));
      }));
    }
    const neu = {};
    for (const i of issues) neu[i.number] = aktuell(i) ? alt[i.number] : logEintrag(i, kommentare.get(i.number) || []);
    speicher.setz(LOG_CACHE, JSON.stringify(neu));
    z.logbuch = sortiereLog(Object.values(neu));
    if (z.ansicht === 'logbuch') zeigeLogTreffer();
  } catch (e) {
    if (!still || e.status === 401) fehler(e);
    if (z.ansicht === 'logbuch' && !z.logbuch) $('#logbuch').innerHTML = `<div class="leer">${esc(fehlerText(e))}</div>`;
  }
}

// Ein Eintrag je Auftrag. Was sich geändert hat, steht in der Logbuch-Zeile der letzten Vorschau-Antwort
// ({de, tr}, die App zeigt die passende Sprache); ältere Antworten ohne diese Zeile liefern eine Kurzfassung.
function logEintrag(i, kommentare) {
  let kosten = 0, abo = 0, zeile = {};
  for (const k of kommentare) {
    if (!k.user || k.user.type !== 'Bot') continue;
    const m = marke(k.body, 'menue-antwort');
    if (!m) continue;
    if (m.abo) abo++;
    else if (typeof m.kosten === 'number') kosten += m.kosten;
    if (m.status === 'vorschau') {
      const lb = m.logbuch, sauber = v => (typeof v === 'string' ? v.trim() : '');
      if (lb && typeof lb === 'object') zeile = { de: sauber(lb.de), tr: sauber(lb.tr) };
      else zeile = { de: sauber(lb) };
      if (!zeile.de && !zeile.tr) zeile = { text: kurzfassung(claudeText(k.body)) };
    }
  }
  return { nr: i.number, titel: i.title, zu: i.closed_at || i.updated_at, live: i.state_reason !== 'not_planned',
    zeile, kosten: Math.round(kosten * 100) / 100, abo, u: i.updated_at };
}

function kurzfassung(text, max = 180) {
  let s = String(text || '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '')
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, '').split('\n').map(l => l.trim()).filter(Boolean).join(' · ')
    .replace(/:\s·\s/g, ': ').replace(/\s+/g, ' ');
  if (s.length > max) s = s.slice(0, max).replace(/\s+\S*$/, '') + ' …';
  return s;
}

const zeileVon = e => (typeof e.zeile === 'string' ? e.zeile
  : e.zeile ? e.zeile[z.ui] || e.zeile.de || e.zeile.tr || e.zeile.text || '' : '');
const alleZeilen = e => (typeof e.zeile === 'string' ? e.zeile : Object.values(e.zeile || {}).join(' '));

function zeigeLogTreffer() {
  const el = $('#logbuch');
  if (el && z.logbuch) el.innerHTML = logbuchHtml();
}

function logbuchHtml() {
  const alle = z.logbuch;
  if (!alle.length) return `<div class="leer">${t('Noch nichts erledigt. Hier steht später alles, was freigegeben oder verworfen wurde.')}</div>`;
  const suche = z.logSuche.trim(), q = suche.toLocaleLowerCase(ort());
  const treffer = q ? alle.filter(e => `${e.titel} ${alleZeilen(e)} ${e.nr}`.toLocaleLowerCase(ort()).includes(q)) : alle;
  if (!treffer.length) return `<div class="leer">${esc(t('Nichts gefunden für „{suche}“.', { suche }))}</div>`;
  const monate = [];
  for (const e of treffer) {
    const d = new Date(e.zu), nr = d.getFullYear() * 12 + d.getMonth();
    let m = letztes(monate);
    if (!m || m.nr !== nr) {
      m = { nr, name: d.toLocaleDateString(ort(), { month: 'long', year: 'numeric' }), eintraege: [], kosten: 0 };
      monate.push(m);
    }
    m.eintraege.push(e);
    m.kosten += e.kosten;
  }
  const live = treffer.filter(e => e.live).length, summe = treffer.reduce((s, e) => s + e.kosten, 0);
  const teile = [t(live === 1 ? '1 Änderung freigegeben' : '{n} Änderungen freigegeben', { n: live })];
  if (treffer.length > live) teile.push(t('{n} verworfen', { n: treffer.length - live }));
  if (summe > 0) teile.push(t('zusammen ≈ {summe} $', { summe: euro(summe) }));
  return `<p class="log-summe">${esc(fest(teile.join(' · ')))}</p>` + monate.map(m =>
    `<section><h2 class="log-kopf"><span>${esc(m.name)}</span>${m.kosten > 0 ? `<small>${fest(`≈ ${euro(m.kosten)} $`)}</small>` : ''}</h2>` +
    m.eintraege.map(logEintragHtml).join('') + '</section>').join('');
}

function logEintragHtml(e) {
  const d = new Date(e.zu);
  const uhr = d.toLocaleTimeString(ort(), { hour: '2-digit', minute: '2-digit' }), zeile = zeileVon(e);
  return `<a class="log-eintrag${e.live ? '' : ' verworfen'}" href="#/auftrag/${e.nr}">
    <span class="log-tag"><b>${d.getDate()}</b><small>${esc(d.toLocaleDateString(ort(), { weekday: 'short' }).replace('.', ''))}</small></span>
    <span class="log-text"><span class="titel">${esc(e.titel)}</span>${zeile ? `<span class="was">${esc(zeile)}</span>` : ''}
      <span class="zeile">${chip(e.live ? 'live' : 'verworfen')}<span class="meta">${uhr} · ${t('Nr. {nr}', { nr: e.nr })}` +
    `${e.kosten > 0 ? fest(` · ≈ ${euro(e.kosten)} $`) : ''}</span></span></span></a>`;
}

// ------------------------------------------------------------------ Detail

function zeigeDetail(nr) {
  z.kleben = true;
  renderDetail(nr);
  ladeDetail(nr);
}

async function ladeDetail(nr, still) {
  try {
    const [issue, kommentare] = await Promise.all([
      gh(`/repos/${REPO}/issues/${nr}`),
      ghAlle(`/repos/${REPO}/issues/${nr}/comments?per_page=100`),
    ]);
    const alt = z.details.get(nr);
    const d = baueDetail(issue, kommentare);
    z.details.set(nr, d);
    const letzte = letztes(d.nachrichten.filter(n => n.rolle !== 'info'));
    if (letzte && letzte.rolle === 'claude') z.lokal.delete(nr);
    if (z.liste) {
      const k = z.liste.findIndex(i => i.number === nr);
      if (k >= 0) z.liste[k] = issue;
    }
    if (z.ansicht === 'detail:' + nr && (!alt || alt.schluessel !== d.schluessel || !$('.verlauf'))) {
      renderDetail(nr);
      const m = location.hash.match(/\/bild\/(\d+)$/);
      if (m) oeffneBetrachter(+m[1]);
    } else if (z.ansicht === 'detail:' + nr) {
      renderFuss(nr);
    }
  } catch (e) {
    if (!still || e.status === 401) fehler(e);
    if (z.ansicht === 'detail:' + nr && !z.details.has(nr)) inhalt(`<div class="leer">${esc(fehlerText(e))}</div>`);
  } finally {
    planePoll();
  }
}

function renderDetail(nr) {
  const d = z.details.get(nr);
  const st = d ? detailStatus(d) : null;
  kopf(`<div class="kopfzeile">
    <button class="symbolknopf" data-aktion="zurueck" aria-label="${t('Zurück')}">${icon('zurueck')}</button>
    <div class="kopftitel"><span class="kt">${d ? esc(d.issue.title) : esc(t('Auftrag {nr}', { nr }))}</span>${st ? chip(st) : ''}</div>
    ${neuladenKnopf()}</div>`);
  if (!d) { inhalt(`<div class="leer">${t('Lade Auftrag …')}</div>`); fuss(''); return; }
  const amEnde = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 120;
  z.bilderListe = [];
  inhalt(`<div class="verlauf">${d.nachrichten.map(n => nachrichtHtml(n, nr)).join('')}</div>`);
  z.fussSchluessel = '';
  renderFuss(nr);
  if (z.kleben || amEnde) zumEnde();
}

function zumEnde() { window.scrollTo(0, document.documentElement.scrollHeight); }

function nachrichtHtml(n, nr) {
  if (n.rolle === 'info') {
    const text = n.aktion === 'freigegeben' ? t('✅ Freigegeben') : n.aktion === 'verworfen' ? t('🗑 Verworfen') : n.text;
    return `<div class="info">${esc(text)} · ${wann(n.zeit)}</div>`;
  }
  if (n.rolle === 'kunde') {
    const bilder = n.anhaenge.filter(istBild), andere = n.anhaenge.filter(p => !istBild(p));
    return `<div class="nachricht kunde"><div class="wer">${t('Ihr')} · ${wann(n.zeit)}</div>` +
      (n.text ? `<div class="text">${markdown(n.text)}</div>` : '') +
      (bilder.length ? `<div class="bilder klein">${bilder.map(p => bildHtml(p, nr)).join('')}</div>` : '') +
      andere.map(p => `<a class="datei" href="https://github.com/${REPO}/blob/anhaenge/${pfadUrl(p)}" target="_blank" rel="noopener">${icon(istVideo(p) ? 'video' : 'datei')}<span>${esc(anzeigeName(p))}</span></a>`).join('') +
      '</div>';
  }
  const m = n.meta || {};
  const zeile = [];
  if (m.abo) zeile.push(t('über euer Claude-Abo'));
  else if (typeof m.kosten === 'number') zeile.push(`≈ ${euro(m.kosten)} $`);
  if (m.dauer_s) zeile.push(t('{n} Min', { n: Math.max(1, Math.round(m.dauer_s / 60)) }));
  const bilder = (m.bilder || []).filter(p => typeof p === 'string' && istBild(p));
  return `<div class="nachricht claude"><div class="wer">Claude · ${wann(n.zeit)}</div>` +
    `<div class="text">${markdown(n.text) || `<p>${t('(ohne Text)')}</p>`}</div>` +
    (bilder.length ? `<div class="bilder">${bilder.map(p => bildHtml(p, nr)).join('')}</div>` : '') +
    (zeile.length ? `<div class="kosten">${zeile.join(' · ')}</div>` : '') +
    '</div>';
}

function bildHtml(p, nr) {
  const i = z.bilderListe.push(p) - 1;
  return `<a class="bild" href="#/auftrag/${nr}/bild/${i}"><img src="${rawUrl(p)}" alt="${esc(anzeigeName(p))}" data-pfad="${esc(p)}" decoding="async"></a>`;
}

function renderFuss(nr) {
  const d = z.details.get(nr);
  if (!d || z.ansicht !== 'detail:' + nr) return;
  const st = detailStatus(d);
  const schluessel = `${nr}|${st}|${z.antwortOffen === nr}|${LAEUFT.has(st) && istLange(d, st)}`;
  if (schluessel === z.fussSchluessel) return;
  z.fussSchluessel = schluessel;
  const chipEl = $('.kopftitel .chip');
  if (chipEl) chipEl.outerHTML = chip(st);
  fuss(fussHtml(nr, st, d));
  const ta = $('#fuss textarea');
  if (ta) autoHoehe(ta);
}

function fussHtml(nr, st, d) {
  const verwerfen = `<button class="text-knopf gefahr" data-aktion="verwerfen">${t('Auftrag verwerfen')}</button>`;
  if (LAEUFT.has(st)) {
    const lange = istLange(d, st);
    return `<div class="laeuft"><div class="punkte"><i></i><i></i><i></i></div><div>
      <b>${t(STATUS[st].text)}</b>
      <span>${lange ? t('Das dauert ungewöhnlich lange.') : t('Meist 5 bis 15 Minuten. Ihr könnt die App solange schließen.')}</span></div></div>` +
      (lange ? `<button class="text-knopf" data-aktion="nochmal">${t('Neu starten')}</button>` : '');
  }
  if (st === 'live') return `<p class="abschluss">${t('Freigegeben, ist live.')}</p>`;
  if (st === 'verworfen') return `<p class="abschluss">${t('Verworfen. An der Website hat sich nichts geändert.')}</p>`;
  if (st === 'rueckfrage' || z.antwortOffen === nr) {
    return komposer(String(nr), { platzhalter: st === 'rueckfrage' ? t('Eure Antwort …') : t('Was soll anders werden?'), klein: true }) +
      (st === 'rueckfrage' ? verwerfen : `<button class="text-knopf" data-aktion="abbrechen">${t('Abbrechen')}</button>`);
  }
  if (st === 'vorschau') {
    return `<div class="knopfreihe"><button class="zweit" data-aktion="aendern">${t('Ändern')}</button>
      <button class="haupt" data-aktion="freigeben">${t('Freigeben')}</button></div>${verwerfen}`;
  }
  return `<div class="knopfreihe"><button class="zweit" data-aktion="aendern">${t('Anders sagen')}</button>
    <button class="haupt" data-aktion="nochmal">${t('Nochmal versuchen')}</button></div>${verwerfen}`;
}

// ------------------------------------------------------------------ Bildbetrachter

function oeffneBetrachter(i) {
  const liste = z.bilderListe, b = $('#betrachter');
  if (!liste.length || !b.hidden) return;
  i = Math.max(0, Math.min(i, liste.length - 1));
  b.innerHTML = `<button class="symbolknopf schliessen" data-aktion="schliessen" aria-label="${t('Schließen')}">${icon('x')}</button>
    <div class="streifen">${liste.map(p => `<div class="folie"><img src="${rawUrl(p)}" alt="${esc(anzeigeName(p))}" data-pfad="${esc(p)}"></div>`).join('')}</div>
    ${liste.length > 1 ? '<div class="zaehler"></div>' : ''}`;
  b.hidden = false;
  document.body.classList.add('ohne-scroll');
  const s = b.querySelector('.streifen'), zaehler = b.querySelector('.zaehler');
  const zaehle = () => { if (zaehler) zaehler.textContent = `${Math.round(s.scrollLeft / s.clientWidth) + 1} / ${liste.length}`; };
  s.addEventListener('scroll', zaehle, { passive: true });
  requestAnimationFrame(() => { s.scrollLeft = i * s.clientWidth; zaehle(); });
}

function schliesseBetrachter() {
  const b = $('#betrachter');
  if (b.hidden) return;
  b.hidden = true;
  b.innerHTML = '';
  document.body.classList.remove('ohne-scroll');
}

// ------------------------------------------------------------------ Komposer: Text, Sprache, Anhänge

function entwurf(id) { return speicher.hol('entwurf.' + id, ''); }
function setzeEntwurf(id, text) { speicher.setz('entwurf.' + id, text || null); }

function autoHoehe(ta) {
  if (!ta) return;
  ta.style.height = 'auto';
  ta.style.height = Math.min(ta.scrollHeight + 3, 260) + 'px';
}

function komposer(id, { platzhalter, knopf = t('Senden'), klein = false }) {
  return `<div class="komposer${klein ? ' klein' : ''}" data-komposer="${esc(id)}">
    <textarea class="eingabe" rows="${klein ? 2 : 3}" placeholder="${esc(platzhalter)}" aria-label="${esc(platzhalter)}"
      autocapitalize="sentences">${esc(entwurf(id))}</textarea>
    <div class="anhaenge">${anhaengeHtml(id)}</div>
    <div class="werkzeuge">
      <button type="button" class="mikro${klein ? ' rund' : ''}" data-aktion="sprechen" aria-label="${t('Sprechen')}">${icon('mikro')}${klein ? '' : `<span>${t('Sprechen')}</span>`}</button>
      <button type="button" class="sprache" data-aktion="sprache" aria-label="${t('Sprache der Spracheingabe wechseln')}">${z.sprache === 'tr-TR' ? 'TR' : 'DE'}</button>
      <span class="luecke"></span>
      <button type="button" class="werkzeug" data-aktion="foto" aria-label="${t('Foto oder Video anhängen')}">${icon('kamera')}</button>
      <button type="button" class="werkzeug" data-aktion="datei" aria-label="${t('Datei anhängen')}">${icon('klammer')}</button>
      ${klein ? `<button type="button" class="senden-rund" data-aktion="senden" aria-label="${t('Senden')}">${icon('senden')}</button>` : ''}
    </div>
    ${klein ? '' : `<button type="button" class="haupt" data-aktion="senden">${icon('senden')}<span>${esc(knopf)}</span></button>`}
  </div>`;
}

const komposerEl = id => document.querySelector(`[data-komposer="${CSS.escape(String(id))}"]`);

function anhaengeHtml(id) {
  return (z.anhaenge.get(String(id)) || []).map((a, i) => `<div class="anhang">` +
    (a.url ? `<img src="${a.url}" alt="">` : `<span class="symbol">${icon(a.datei.type.startsWith('video/') ? 'video' : 'datei')}</span>`) +
    `<span class="name">${esc(a.datei.name)}</span>` +
    `<button type="button" class="weg" data-aktion="weg" data-i="${i}" aria-label="${esc(t('{name} entfernen', { name: a.datei.name }))}">${icon('x')}</button></div>`).join('');
}

function zeigeAnhaenge(id) {
  const k = komposerEl(id);
  if (k) k.querySelector('.anhaenge').innerHTML = anhaengeHtml(id);
}

async function verkleinere(f) {
  const bmp = await createImageBitmap(f);
  const s = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
  if (!blob || blob.size >= f.size) return f;
  return new File([blob], f.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: f.lastModified });
}

async function fuegeAnhaengeHinzu(id, dateien) {
  id = String(id);
  const liste = z.anhaenge.get(id) || [];
  for (let f of dateien) {
    if (liste.length >= MAX_ANHAENGE) { melde(t('Höchstens {n} Anhänge pro Nachricht.', { n: MAX_ANHAENGE }), 'fehler'); break; }
    if (/^image\/(jpeg|webp)$/.test(f.type) && f.size > 1.5e6) f = await verkleinere(f).catch(() => f);
    if (f.size > MAX_DATEI) {
      melde(t('{name} ist zu groß ({groesse}, höchstens 45 MB). Videos lieber kürzer aufnehmen.', { name: f.name, groesse: mb(f.size) }), 'fehler');
      continue;
    }
    if (!f.size) { melde(t('{name} ist leer.', { name: f.name }), 'fehler'); continue; }
    liste.push({ datei: f, url: f.type.startsWith('image/') ? URL.createObjectURL(f) : '' });
  }
  z.anhaenge.set(id, liste);
  zeigeAnhaenge(id);
}

function entferneAnhang(id, i) {
  const liste = z.anhaenge.get(String(id)) || [];
  const [weg] = liste.splice(i, 1);
  if (weg && weg.url) URL.revokeObjectURL(weg.url);
  zeigeAnhaenge(id);
}

function leereKomposer(id) {
  id = String(id);
  (z.anhaenge.get(id) || []).forEach(a => a.url && URL.revokeObjectURL(a.url));
  z.anhaenge.delete(id);
  setzeEntwurf(id, '');
  const k = komposerEl(id);
  if (k) {
    const ta = k.querySelector('textarea');
    ta.value = '';
    autoHoehe(ta);
    k.querySelector('.anhaenge').innerHTML = '';
  }
}

function verbinde(basis, neu) {
  neu = String(neu || '').trim();
  if (!neu) return basis;
  const b = basis.replace(/\s+$/, '');
  const gross = !b || /[.!?:]$/.test(b);
  if (gross) neu = neu.charAt(0).toLocaleUpperCase(z.sprache) + neu.slice(1);
  return b ? b + (/\n$/.test(basis) ? '\n' : ' ') + neu : neu;
}

function textEinsetzen(id, text) {
  const k = komposerEl(id);
  if (!k) return;
  const ta = k.querySelector('textarea');
  ta.value = verbinde(ta.value, text);
  setzeEntwurf(id, ta.value);
  autoHoehe(ta);
}

function markiereMikro(id, an) {
  const k = id == null ? null : komposerEl(id);
  const m = k && k.querySelector('.mikro');
  if (!m) return;
  m.classList.toggle('hoert', an);
  const span = m.querySelector('span');
  if (span) span.textContent = an ? t('Ich höre …') : t('Sprechen');
}

function sprechen(id) {
  if (z.hoerer) { stopHoeren(); return; }
  z.sprachZiel = id;
  if (window.MenueApp && MenueApp.sprich) {   // Android-App: Spracherkennung des Handys
    markiereMikro(id, true);
    try { MenueApp.sprich(z.sprache); } catch (e) { markiereMikro(id, false); melde(t('Spracheingabe ließ sich nicht starten.'), 'fehler'); }
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { melde(t('Dieser Browser kann keine Spracheingabe. Nehmt das Mikrofon auf der Tastatur.'), 'fehler'); return; }
  const k = komposerEl(id), ta = k && k.querySelector('textarea');
  if (!ta) return;
  const basis = ta.value;
  const r = new SR();
  r.lang = z.sprache;
  r.continuous = false;     // Chrome auf Android wiederholt im Dauermodus Teile; ein Satz pro Tippen ist verlässlich
  r.interimResults = true;
  r.onresult = ev => {
    let satz = '';
    for (let i = 0; i < ev.results.length; i++) satz += ev.results[i][0].transcript;
    ta.value = verbinde(basis, satz);
    setzeEntwurf(id, ta.value);
    autoHoehe(ta);
  };
  r.onerror = ev => {
    // Auf dem iPhone heißt das meist: Diktierfunktion aus. Das Mikrofon der Tastatur braucht keine Freigabe von Safari.
    if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') melde(istIOS()
      ? t('Die Spracheingabe geht hier nicht. Nehmt das Mikrofon auf der Tastatur. Fehlt es, auf dem iPhone unter Einstellungen → Allgemein → Tastatur die Diktierfunktion einschalten.')
      : t('Das Mikrofon ist nicht erlaubt. In den Einstellungen des Browsers freigeben.'), 'fehler');
    else if (ev.error === 'network') melde(t('Für die Spracheingabe braucht es Internet.'), 'fehler');
  };
  r.onend = () => { if (z.hoerer === r) { z.hoerer = null; markiereMikro(id, false); } };
  try { r.start(); } catch (e) { melde(t('Spracheingabe ließ sich nicht starten.'), 'fehler'); return; }
  z.hoerer = r;
  markiereMikro(id, true);
}

function stopHoeren() {
  const r = z.hoerer;
  z.hoerer = null;
  if (r) { try { r.stop(); } catch (e) { /* schon aus */ } }
  markiereMikro(z.sprachZiel, false);
}

// Rückrufe der Android-App (MainActivity) nach der Spracherkennung
window.sprachErgebnis = text => { markiereMikro(z.sprachZiel, false); textEinsetzen(z.sprachZiel, text); };
window.sprachFehler = code => {
  markiereMikro(z.sprachZiel, false);
  if (code === 'fehlt') melde(t('Auf diesem Handy fehlt die Spracherkennung (Google-App). Nehmt das Mikrofon auf der Tastatur.'), 'fehler');
  else if (code !== 'abgebrochen') melde(t('Nichts verstanden. Nochmal versuchen.'), 'fehler');
};

// ------------------------------------------------------------------ Senden, Freigeben, Verwerfen

async function senden(id) {
  if (z.senden) return;
  const k = komposerEl(id);
  const ta = k.querySelector('textarea');
  const text = ta.value.trim();
  const anh = z.anhaenge.get(String(id)) || [];
  if (text.length < 3) {
    melde(anh.length ? t('Schreibt kurz dazu, was mit dem Anhang passieren soll.') : t('Schreibt oder sprecht kurz, was geändert werden soll.'), 'fehler');
    ta.focus();
    return;
  }
  stopHoeren();
  z.senden = true;
  sperre(t('Wird gesendet …'));
  try {
    if (id === 'neu') await neuerAuftrag(text, anh);
    else await nachtrag(+id, text, anh);
  } catch (e) {
    fehler(e);
  } finally {
    z.senden = false;
    sperre(false);
  }
}

async function neuerAuftrag(text, anh) {
  if (anh.length) await sichereZweig();
  const issue = await gh(`/repos/${REPO}/issues`, { method: 'POST', body: { title: kurztitel(text), body: nachrichtText(text, []) } });
  try {
    if (anh.length) {
      const pfade = await ladeHoch(issue.number, anh, text => sperre(text));
      sperre(t('Wird gesendet …'));
      await gh(`/repos/${REPO}/issues/${issue.number}`, { method: 'PATCH', body: { body: nachrichtText(text, pfade) } });
    }
    await gh(`/repos/${REPO}/issues/${issue.number}/labels`, { method: 'POST', body: { labels: ['auftrag'] } });
  } catch (e) {
    // Halb Gesendetes schließen, damit es nicht als Auftrag herumliegt. Text und Anhänge bleiben im Formular.
    await gh(`/repos/${REPO}/issues/${issue.number}`, { method: 'PATCH',
      body: { state: 'closed', state_reason: 'not_planned', title: '[nicht gesendet] ' + issue.title } }).catch(() => {});
    throw e;
  }
  leereKomposer('neu');
  z.liste = null;
  melde(t('Gesendet. Claude fängt gleich an.'), 'ok');
  geheZu('#/auftrag/' + issue.number);
}

async function nachtrag(nr, text, anh) {
  const pfade = anh.length ? await ladeHoch(nr, anh, text => sperre(text)) : [];
  sperre(t('Wird gesendet …'));
  const k = await gh(`/repos/${REPO}/issues/${nr}/comments`, { method: 'POST', body: { body: nachrichtText(text, pfade) } });
  z.lokal.set(nr, Date.parse(k.created_at));
  leereKomposer(nr);
  z.antwortOffen = 0;
  melde(t('Gesendet. Claude macht weiter.'), 'ok');
  await ladeDetail(nr);
}

async function sendeText(nr, text) {
  if (z.senden) return;
  z.senden = true;
  sperre(t('Wird gesendet …'));
  try {
    const k = await gh(`/repos/${REPO}/issues/${nr}/comments`, { method: 'POST', body: { body: nachrichtText(text, []) } });
    z.lokal.set(nr, Date.parse(k.created_at));
    z.antwortOffen = 0;
    await ladeDetail(nr);
  } catch (e) {
    fehler(e);
  } finally {
    z.senden = false;
    sperre(false);
  }
}

async function infoKommentar(nr, text, daten) {
  await gh(`/repos/${REPO}/issues/${nr}/comments`, { method: 'POST',
    body: { body: `${text}\n\n<!-- menue-app:info ${JSON.stringify(daten)} -->` } });
}

async function zweigLoeschen(nr) {
  await gh(`/repos/${REPO}/git/refs/heads/auftrag-${nr}`, { method: 'DELETE' }).catch(() => {});
}

async function freigeben(nr) {
  const d = z.details.get(nr);
  if (!d || z.senden) return;
  const ok = await frage({ titel: t('Freigeben?'), text: t('Die Änderung geht jetzt live. Die QR-Speisekarte zeigt sie nach etwa einer Minute, die Fernseher beim nächsten Abgleich.'), ja: t('Ja, freigeben') });
  if (!ok) return;
  z.senden = true;
  sperre(t('Wird freigegeben …'));
  let konflikt = false, weg = false;
  try {
    let sha = null;
    try {
      const erg = await gh(`/repos/${REPO}/merges`, { method: 'POST',
        body: { base: 'main', head: `auftrag-${nr}`, commit_message: `Auftrag #${nr} freigegeben: ${d.issue.title}` } });
      sha = erg && erg.sha;   // 204 ohne Inhalt: war schon in main
    } catch (e) {
      if (e.status === 409) konflikt = true;
      else if (e.status === 404) weg = true;
      else throw e;
    }
    if (!konflikt && !weg) {
      await infoKommentar(nr, t('✅ Freigegeben, ist in etwa einer Minute live.'), { aktion: 'freigegeben', sha });
      await gh(`/repos/${REPO}/issues/${nr}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'completed' } });
      await gh(`/repos/${REPO}/issues/${nr}/labels/vorschau`, { method: 'DELETE' }).catch(() => {});
      await zweigLoeschen(nr);
      melde(t('Freigegeben. In etwa einer Minute ist es live.'), 'ok');
    }
  } catch (e) {
    fehler(e);
  } finally {
    z.senden = false;
    sperre(false);
  }
  if (konflikt) {
    const ja = await frage({ titel: t('Passt nicht mehr zusammen'), text: t('Seit dieser Vorschau wurde an der Website etwas anderes geändert, deshalb lässt sich die Änderung nicht automatisch übernehmen. Soll Claude sie an den neuen Stand anpassen? Danach kommt eine neue Vorschau.'), ja: t('Ja, anpassen') });
    if (ja) await sendeText(nr, t('Beim Freigeben gab es einen Konflikt mit dem aktuellen Stand der Website. Bitte die Änderung daran anpassen und eine neue Vorschau schicken.'));
  } else if (weg) {
    const ja = await frage({ titel: t('Änderung nicht gefunden'), text: t('Die vorbereitete Änderung ist nicht mehr da. Soll Claude sie neu bauen? Danach kommt eine neue Vorschau.'), ja: t('Neu bauen lassen') });
    if (ja) await sendeText(nr, t('Die vorbereitete Änderung war beim Freigeben nicht mehr da. Bitte neu bauen und eine neue Vorschau schicken.'));
  } else {
    await ladeDetail(nr).catch(() => {});
  }
}

async function verwerfen(nr) {
  if (z.senden) return;
  const ok = await frage({ titel: t('Verwerfen?'), text: t('Die vorbereitete Änderung wird gelöscht. An der Website ändert sich nichts.'), ja: t('Verwerfen'), gefahr: true });
  if (!ok) return;
  z.senden = true;
  sperre(t('Wird verworfen …'));
  try {
    await infoKommentar(nr, t('🗑 Verworfen.'), { aktion: 'verworfen' });
    await gh(`/repos/${REPO}/issues/${nr}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'not_planned' } });
    await zweigLoeschen(nr);
    melde(t('Verworfen.'), 'ok');
  } catch (e) {
    fehler(e);
  } finally {
    z.senden = false;
    sperre(false);
  }
  await ladeDetail(nr).catch(() => {});
}

// ------------------------------------------------------------------ Ereignisse

document.addEventListener('click', e => {
  if (e.target.id === 'dialog' && z.dialogZu) { z.dialogZu(false); return; }
  const el = e.target.closest('[data-aktion],[data-dlg]');
  if (!el) return;
  if (el.dataset.dlg !== undefined) { if (z.dialogZu) z.dialogZu(el.dataset.dlg === '1'); return; }
  const k = el.closest('[data-komposer]');
  const id = k ? k.dataset.komposer : null;
  const nr = aktuelleNr();
  switch (el.dataset.aktion) {
    case 'zurueck': e.preventDefault(); zurueck(); break;
    case 'neuladen': aktualisiere(false); break;
    case 'sprechen': sprechen(id); break;
    case 'sprache': setzeSprache(z.sprache === 'tr-TR' ? 'de-DE' : 'tr-TR'); break;
    case 'ui': setzeUi(el.dataset.sprache); break;
    case 'foto': case 'datei': z.dateiZiel = id; $('#f-' + el.dataset.aktion).click(); break;
    case 'weg': entferneAnhang(id, +el.dataset.i); break;
    case 'senden': senden(id); break;
    case 'freigeben': freigeben(nr); break;
    case 'verwerfen': verwerfen(nr); break;
    case 'nochmal': sendeText(nr, t('Bitte nochmal versuchen.')); break;
    case 'aendern': {
      z.antwortOffen = nr;
      renderFuss(nr);
      const ta = $('#fuss textarea');
      if (ta) ta.focus();
      break;
    }
    case 'abbrechen': z.antwortOffen = 0; renderFuss(nr); break;
    case 'schliessen': zurueck('#/auftrag/' + nr); break;
    case 'token-speichern': tokenSpeichern(); break;
    case 'token-loeschen': tokenLoeschen(); break;
  }
});

document.addEventListener('input', e => {
  const ta = e.target;
  if (ta.id === 'log-suche') { z.logSuche = ta.value; zeigeLogTreffer(); return; }
  if (ta.matches && ta.matches('[data-komposer] textarea')) {
    setzeEntwurf(ta.closest('[data-komposer]').dataset.komposer, ta.value);
    autoHoehe(ta);
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && z.dialogZu) z.dialogZu(false);
  if (e.key === 'Enter' && e.target.id === 'token') { e.preventDefault(); tokenSpeichern(); }
});

for (const art of ['foto', 'datei']) {
  $('#f-' + art).addEventListener('change', e => {
    const dateien = Array.from(e.target.files || []);
    e.target.value = '';
    if (dateien.length && z.dateiZiel != null) fuegeAnhaengeHinzu(z.dateiZiel, dateien);
  });
}

// Bilder einblenden, sobald sie da sind; was raw.githubusercontent.com nicht liefert, über die API holen.
document.addEventListener('load', e => {
  if (e.target.tagName !== 'IMG') return;
  e.target.classList.add('da');
  if (z.kleben && aktuelleNr() && e.target.closest('.verlauf')) zumEnde();
}, true);
document.addEventListener('error', async e => {
  const img = e.target;
  if (img.tagName !== 'IMG' || !img.dataset.pfad || img.dataset.versucht) return;
  img.dataset.versucht = '1';
  try {
    const blob = await gh(`/repos/${REPO}/contents/${pfadUrl(img.dataset.pfad)}?ref=anhaenge`, { roh: true });
    img.src = URL.createObjectURL(blob);
  } catch (err) { /* bleibt leer */ }
}, true);

// Sobald jemand selbst scrollt, nicht mehr nach unten springen.
window.addEventListener('touchstart', () => { z.kleben = false; }, { passive: true });
window.addEventListener('wheel', () => { z.kleben = false; }, { passive: true });

document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearTimeout(z.pollTimer);
  else if (z.token) aktualisiere(true);
});

window.addEventListener('beforeunload', e => {
  if (z.senden) { e.preventDefault(); e.returnValue = ''; }
});

window.addEventListener('hashchange', route);
if (window.MenueApp) document.documentElement.classList.add('in-app');
sprachHuelle();
route();
