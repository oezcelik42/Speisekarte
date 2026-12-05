/* Helvacı Menü-App: Aufträge an Claude schicken, Vorschau ansehen, freigeben.
   Jeder Auftrag ist ein GitHub-Issue mit dem Label „auftrag“ im Repository der Speisekarte. Die Automatik
   (.github/workflows/auftrag.yml) arbeitet ihn ab und antwortet als Kommentar. Live geht eine Änderung erst mit
   „Freigeben“: Dann führt die App den Zweig auftrag-<nr> in main zusammen. Ablauf und Marken:
   .github/auftrag/LIESMICH.md */
'use strict';

const REPO = 'oezcelik42/Speisekarte';
const BESITZER = 'oezcelik42';
const API = 'https://api.github.com';
const RAW = `https://raw.githubusercontent.com/${REPO}/anhaenge/`;
const VERSION = '1.0';
const MAX_DATEI = 45 * 1024 * 1024;
const MAX_ANHAENGE = 10;
const POLL_MS = 15000;
const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({
  name: 'Helvacı Menü-App',
  description: 'Aufträge aus der Menü-App an die Speisekarte schicken und freigeben',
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

const z = {
  token: speicher.hol('token'),
  login: speicher.hol('login'),
  sprache: speicher.hol('sprache', 'de-DE'),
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
};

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
const letztes = a => a[a.length - 1];
const labelsVon = i => new Set((i.labels || []).map(l => (typeof l === 'string' ? l : l.name)));
const chip = st => `<span class="chip ${STATUS[st].klasse}">${STATUS[st].text}</span>`;

function marke(text, name) {
  const m = String(text || '').match(new RegExp('<!--\\s*' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
    '\\s+(\\{[\\s\\S]*?\\})\\s*-->'));
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch (e) { return {}; }
}
const ohneMarken = t => String(t || '').replace(/<!--[\s\S]*?-->/g, '').trim();
const ohneAnhangListe = t => t.replace(/(?:^|\n+)📎 Anhänge:\n(?:- .*\n?)*/, '\n').trim();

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
  const uhr = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const tag = t => new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
  const diff = Math.round((tag(jetzt) - tag(d)) / 864e5);
  if (diff === 0) return 'heute ' + uhr;
  if (diff === 1) return 'gestern ' + uhr;
  const opt = { day: '2-digit', month: '2-digit' };
  if (d.getFullYear() !== jetzt.getFullYear()) opt.year = 'numeric';
  return d.toLocaleDateString('de-DE', opt) + ' ' + uhr;
}

function kurztitel(text) {
  let t = (text.split('\n').find(s => s.trim()) || 'Auftrag').trim().replace(/\s+/g, ' ');
  if (t.length > 70) t = t.slice(0, 70).replace(/\s+\S*$/, '') + ' …';
  return t;
}

// Nachricht an Claude: Text, sichtbare Liste der Anhänge und die Marke mit den Pfaden für die Automatik.
function nachrichtText(text, pfade) {
  let s = text.trim();
  if (pfade.length) {
    s += '\n\n📎 Anhänge:\n' + pfade.map(p =>
      `- [${anzeigeName(p)}](https://github.com/${REPO}/blob/anhaenge/${pfadUrl(p)})`).join('\n');
  }
  return s + `\n\n<!-- menue-app ${JSON.stringify({ v: 1, anhaenge: pfade })} -->`;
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

async function ghAlle(pfad) {
  let url = API + pfad, alle = [];
  for (let i = 0; url && i < 20; i++) {
    const { daten, link } = await anfrage(url);
    alle = alle.concat(daten);
    url = (link.match(/<([^>]+)>;\s*rel="next"/) || [])[1];
  }
  return alle;
}

function fehlerText(e) {
  const s = e && e.status;
  if (s === 0) return 'Keine Verbindung zum Internet. Prüft WLAN oder mobile Daten und versucht es nochmal.';
  if (s === 401) return 'Der Zugangsschlüssel gilt nicht mehr (abgelaufen oder gelöscht). Bitte einen neuen eintragen.';
  if (s === 403 && e.bremse) return 'GitHub bremst gerade, zu viele Anfragen. In ein paar Minuten geht es wieder.';
  if (s === 403) return 'Dem Zugangsschlüssel fehlt eine Berechtigung. Nötig sind „Contents“ und „Issues“, jeweils „Read and write“, für Speisekarte.';
  if (s === 404) return 'Nicht gefunden. Vielleicht fehlt dem Zugangsschlüssel der Zugriff auf Speisekarte.';
  if (s === 422) return 'GitHub hat das abgelehnt: ' + e.message;
  if (s >= 500) return 'GitHub hat gerade eine Störung. Bitte gleich nochmal versuchen.';
  return 'Das hat nicht geklappt: ' + ((e && e.message) || e);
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
    const vorher = eintraege.length > 1 ? `${f.name} (${i + 1} von ${eintraege.length})` : f.name;
    zeige(`Bereite vor: ${vorher}`);
    const inhalt = await base64(f);
    const body = new Blob([`{"message":${JSON.stringify(`Anhang zu Auftrag #${nr}`)},"branch":"anhaenge","content":"`, inhalt, '"}'],
      { type: 'application/json' });
    for (let versuch = 0; ; versuch++) {
      try {
        await hochladenXhr(`/repos/${REPO}/contents/${pfadUrl(pfad)}`, body,
          p => zeige(`Lade hoch: ${vorher} · ${Math.round(p * 100)} %`));
        break;
      } catch (e) {
        if (versuch >= 3 || !(e.status === 0 || e.status === 409 || e.status >= 500)) throw e;
        zeige(`Verbindung wackelt, neuer Versuch …`);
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
      if (login === BESITZER) nachrichten.push({ rolle: 'info', zeit: k.created_at, text: ohneMarken(body) });
      continue;
    }
    const meta = marke(body, 'menue-antwort');
    if (meta && k.user && k.user.type === 'Bot') {
      const text = ohneMarken(body).replace(/\n*!\[[^\]]*\]\([^)]*\)/g, '').replace(/\n*<sub>[\s\S]*?<\/sub>\s*$/, '').trim();
      nachrichten.push({ rolle: 'claude', zeit: k.created_at, meta, text });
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
  <button class="symbolknopf" data-aktion="zurueck" aria-label="Zurück">${icon('zurueck')}</button>
  <div class="kopftitel"><span class="kt">${titel}</span></div>${rechts}</div>`;
const neuladenKnopf = `<button class="symbolknopf" data-aktion="neuladen" aria-label="Aktualisieren">${icon('neuladen')}</button>`;

let toastTimer = 0;
function melde(text, art = '') {
  const t = $('#toast');
  t.textContent = text;
  t.className = 'toast zeigen ' + art;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast ' + art; }, art === 'fehler' ? 7000 : 3500);
}

function sperre(text) {
  const s = $('#sperre');
  if (text === false) { s.hidden = true; return; }
  $('#sperre-text').textContent = text;
  s.hidden = false;
}

function frage({ titel, text, ja, nein = 'Abbrechen', gefahr = false }) {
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
  } else if (teile[0] === 'einstellungen' || teile[0] === 'schluessel') ziel = teile[0];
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
  } finally {
    if (knopf) knopf.classList.remove('dreht');
  }
}

// ------------------------------------------------------------------ Einrichtung und Einstellungen

function zeigeEinrichtung() {
  const ersetzen = !!z.token;
  kopf(ersetzen ? kopfMitZurueck('Neuer Zugangsschlüssel') : `<div class="kopfzeile"><div>
    <div class="marke">Helvacı Yakub Efendi</div><h1>Menü-App einrichten</h1></div></div>`);
  inhalt(`<section class="karte">
    <p>Mit dieser App schickt ihr Änderungen für Speisekarte und Fernseher an Claude. Dafür braucht sie einmal
      einen Zugangsschlüssel von GitHub, der nur für die Speisekarte gilt.</p>
    <ol class="schritte">
      <li>Auf <b>Schlüssel bei GitHub erstellen</b> tippen und mit dem Konto <b>${BESITZER}</b> anmelden.</li>
      <li>Bei <b>Repository access</b>: <b>Only select repositories</b>, dann <b>Speisekarte</b> auswählen.</li>
      <li>Bei <b>Permissions</b> müssen <b>Contents</b> und <b>Issues</b> auf <b>Read and write</b> stehen.
        Fehlt einer, über <b>Add permissions</b> hinzufügen.</li>
      <li>Unten auf <b>Generate token</b> tippen und den Schlüssel kopieren. Er beginnt mit <code>github_pat_</code>.</li>
      <li>Hierher zurück, ins Feld lange drücken, <b>Einfügen</b>, dann speichern.</li>
    </ol>
    <a class="zweit breit" href="${esc(TOKEN_URL)}" target="_blank" rel="noopener">Schlüssel bei GitHub erstellen</a>
    <label class="feld"><span>Zugangsschlüssel</span>
      <input id="token" type="password" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"
        placeholder="github_pat_…" enterkeyhint="done"></label>
    <button class="haupt" data-aktion="token-speichern">Speichern und prüfen</button>
    <p class="hinweis">Der Schlüssel bleibt nur auf diesem Handy. Läuft er ab (nach einem Jahr), fragt die App nach einem neuen.</p>
  </section>`);
  fuss('');
}

async function tokenSpeichern() {
  const feld = $('#token');
  const t = feld.value.trim();
  if (!/^(github_pat_|ghp_)\w{20,}$/.test(t)) {
    melde('Das sieht nicht wie ein Zugangsschlüssel aus. Er beginnt mit github_pat_.', 'fehler');
    feld.focus();
    return;
  }
  const alt = z.token;
  z.token = t;
  etags.clear();
  sperre('Wird geprüft …');
  try {
    const ich = await gh('/user');
    if (ich.login.toLowerCase() !== BESITZER) {
      throw Object.assign(new Error(`Der Schlüssel gehört zum Konto „${ich.login}“. Aufträge nimmt die Automatik nur vom Konto ${BESITZER} an.`), { eigen: true });
    }
    await gh(`/repos/${REPO}/issues?per_page=1`);
    z.login = ich.login;
    speicher.setz('token', t);
    speicher.setz('login', ich.login);
    z.liste = null;
    melde('Gespeichert. Die App ist bereit.', 'ok');
    zurStartseite();
  } catch (e) {
    z.token = alt;
    melde(e.eigen ? e.message : e.status === 401 ? 'GitHub kennt diesen Schlüssel nicht. Bitte nochmal kopieren und einfügen.' : fehlerText(e), 'fehler');
  } finally {
    sperre(false);
  }
}

async function tokenLoeschen() {
  const ok = await frage({ titel: 'Schlüssel löschen?', text: 'Die App kann dann keine Aufträge mehr schicken, bis ihr einen neuen Schlüssel eintragt. Bei GitHub bleibt er bestehen, dort könnt ihr ihn unter Settings → Developer settings löschen.', ja: 'Löschen', gefahr: true });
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
  const tr = z.sprache === 'tr-TR';
  const huelle = huellenVersion();
  kopf(kopfMitZurueck('Einstellungen'));
  inhalt(`<section class="karte"><h2>Zugangsschlüssel</h2>
      <p>Gespeichert${z.login ? ` für das Konto ${esc(z.login)}` : ''}, endet auf „…${esc((z.token || '').slice(-4))}“.</p>
      <a class="zweit breit" href="#/schluessel">Neuen Schlüssel eintragen</a>
      <button class="text-knopf gefahr" data-aktion="token-loeschen">Schlüssel von diesem Handy löschen</button></section>
    <section class="karte"><h2>Spracheingabe</h2><p>In welcher Sprache sprecht ihr eure Aufträge?</p>
      <div class="knopfreihe"><button class="${tr ? 'zweit' : 'haupt'}" data-aktion="sprache-de">Deutsch</button>
      <button class="${tr ? 'haupt' : 'zweit'}" data-aktion="sprache-tr">Türkçe</button></div></section>
    <section class="karte"><h2>Kosten</h2><p id="kosten">Wird berechnet …</p></section>
    <section class="karte"><h2>Gut zu wissen</h2>
      <p>Aufträge, Anhänge und Antworten liegen öffentlich sichtbar auf GitHub. Keine privaten Daten und keine Fotos von Gästen schicken.</p>
      <p>Wenn Claude antwortet, schickt GitHub euch eine Benachrichtigung per E-Mail oder in der GitHub-App.</p>
      <a class="zweit breit" href="https://github.com/${REPO}/issues?q=label%3Aauftrag" target="_blank" rel="noopener">Alle Aufträge auf GitHub</a>
      ${window.MenueApp ? '' : `<a class="zweit breit" href="https://github.com/${REPO}/releases/download/app/helvaci-menue.apk">Android-App herunterladen</a>`}
      <p class="hinweis">Menü-App ${VERSION}${huelle ? ` · Android ${esc(huelle)}` : ''}</p></section>`);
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
    const monat = jetzt.toLocaleDateString('de-DE', { month: 'long' });
    let t = bezahlt
      ? `Im ${monat} bisher ≈ ${euro(summe)} $ für ${bezahlt} ${bezahlt === 1 ? 'Durchgang' : 'Durchgänge'}.`
      : `Im ${monat} noch keine bezahlten Durchgänge.`;
    if (abo) t += ` Dazu ${abo} über euer Claude-Abo.`;
    if ($('#kosten')) $('#kosten').textContent = t + ' Abgerechnet wird in der Claude Console.';
  } catch (e) {
    if ($('#kosten')) $('#kosten').textContent = fehlerText(e);
  }
}

function setzeSprache(s) {
  z.sprache = s;
  speicher.setz('sprache', s);
  document.querySelectorAll('[data-aktion="sprache"]').forEach(b => { b.textContent = s === 'tr-TR' ? 'TR' : 'DE'; });
  const de = $('[data-aktion="sprache-de"]'), tr = $('[data-aktion="sprache-tr"]');
  if (de && tr) { de.className = s === 'tr-TR' ? 'zweit' : 'haupt'; tr.className = s === 'tr-TR' ? 'haupt' : 'zweit'; }
  melde(s === 'tr-TR' ? 'Spracheingabe: Türkçe' : 'Spracheingabe: Deutsch');
}

// ------------------------------------------------------------------ Liste

function zeigeListe() {
  kopf(`<div class="kopfzeile"><div><div class="marke">Helvacı Yakub Efendi</div><h1>Aufträge</h1></div>
    <div class="kopfknoepfe">${neuladenKnopf}
    <a class="symbolknopf" href="#/einstellungen" aria-label="Einstellungen">${icon('zahnrad')}</a></div></div>`);
  inhalt(`<section class="karte"><h2>Neuer Auftrag</h2>
      ${komposer('neu', { platzhalter: 'Was soll geändert werden? Zum Beispiel: Künefe kostet ab sofort 8,90 €.', knopf: 'An Claude schicken' })}
      <p class="hinweis">Öffentlich sichtbar: Aufträge und Anhänge kann jeder auf GitHub sehen.</p></section>
    <div id="auftraege">${z.liste ? listeHtml() : '<div class="leer">Lade Aufträge …</div>'}</div>`);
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

function listeHtml() {
  if (!z.liste.length) return '<div class="leer">Noch keine Aufträge. Schreibt oder sprecht oben euren ersten.</div>';
  const offen = z.liste.filter(i => i.state === 'open'), zu = z.liste.filter(i => i.state !== 'open');
  let h = '';
  if (offen.length) h += '<h2 class="abschnitt">Offen</h2>' + offen.map(eintragHtml).join('');
  if (zu.length) h += '<h2 class="abschnitt">Erledigt</h2>' + zu.slice(0, 30).map(eintragHtml).join('');
  return h;
}

function eintragHtml(i) {
  return `<a class="auftrag" href="#/auftrag/${i.number}"><span class="titel">${esc(i.title)}</span>
    <span class="zeile">${chip(statusVon(i))}<span class="meta">Nr. ${i.number} · ${wann(i.updated_at)}</span></span></a>`;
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
    <button class="symbolknopf" data-aktion="zurueck" aria-label="Zurück">${icon('zurueck')}</button>
    <div class="kopftitel"><span class="kt">${d ? esc(d.issue.title) : 'Auftrag ' + nr}</span>${st ? chip(st) : ''}</div>
    ${neuladenKnopf}</div>`);
  if (!d) { inhalt('<div class="leer">Lade Auftrag …</div>'); fuss(''); return; }
  const amEnde = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 120;
  z.bilderListe = [];
  inhalt(`<div class="verlauf">${d.nachrichten.map(n => nachrichtHtml(n, nr)).join('')}</div>`);
  z.fussSchluessel = '';
  renderFuss(nr);
  if (z.kleben || amEnde) zumEnde();
}

function zumEnde() { window.scrollTo(0, document.documentElement.scrollHeight); }

function nachrichtHtml(n, nr) {
  if (n.rolle === 'info') return `<div class="info">${esc(n.text)} · ${wann(n.zeit)}</div>`;
  if (n.rolle === 'kunde') {
    const bilder = n.anhaenge.filter(istBild), andere = n.anhaenge.filter(p => !istBild(p));
    return `<div class="nachricht kunde"><div class="wer">Ihr · ${wann(n.zeit)}</div>` +
      (n.text ? `<div class="text">${markdown(n.text)}</div>` : '') +
      (bilder.length ? `<div class="bilder klein">${bilder.map(p => bildHtml(p, nr)).join('')}</div>` : '') +
      andere.map(p => `<a class="datei" href="https://github.com/${REPO}/blob/anhaenge/${pfadUrl(p)}" target="_blank" rel="noopener">${icon(istVideo(p) ? 'video' : 'datei')}<span>${esc(anzeigeName(p))}</span></a>`).join('') +
      '</div>';
  }
  const m = n.meta || {};
  const zeile = [];
  if (m.abo) zeile.push('über euer Claude-Abo');
  else if (typeof m.kosten === 'number') zeile.push(`≈ ${euro(m.kosten)} $`);
  if (m.dauer_s) zeile.push(`${Math.max(1, Math.round(m.dauer_s / 60))} Min`);
  const bilder = (m.bilder || []).filter(p => typeof p === 'string' && istBild(p));
  return `<div class="nachricht claude"><div class="wer">Claude · ${wann(n.zeit)}</div>` +
    `<div class="text">${markdown(n.text) || '<p>(ohne Text)</p>'}</div>` +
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
  const verwerfen = '<button class="text-knopf gefahr" data-aktion="verwerfen">Auftrag verwerfen</button>';
  if (LAEUFT.has(st)) {
    const lange = istLange(d, st);
    return `<div class="laeuft"><div class="punkte"><i></i><i></i><i></i></div><div>
      <b>${st === 'arbeit' ? 'Claude arbeitet' : 'Startet gleich'}</b>
      <span>${lange ? 'Das dauert ungewöhnlich lange.' : 'Meist 5 bis 15 Minuten. Ihr könnt die App solange schließen.'}</span></div></div>` +
      (lange ? '<button class="text-knopf" data-aktion="nochmal">Neu starten</button>' : '');
  }
  if (st === 'live') return '<p class="abschluss">Freigegeben, ist live.</p>';
  if (st === 'verworfen') return '<p class="abschluss">Verworfen. An der Website hat sich nichts geändert.</p>';
  if (st === 'rueckfrage' || z.antwortOffen === nr) {
    return komposer(String(nr), { platzhalter: st === 'rueckfrage' ? 'Eure Antwort …' : 'Was soll anders werden?', klein: true }) +
      (st === 'rueckfrage' ? verwerfen : '<button class="text-knopf" data-aktion="abbrechen">Abbrechen</button>');
  }
  if (st === 'vorschau') {
    return `<div class="knopfreihe"><button class="zweit" data-aktion="aendern">Ändern</button>
      <button class="haupt" data-aktion="freigeben">Freigeben</button></div>${verwerfen}`;
  }
  return `<div class="knopfreihe"><button class="zweit" data-aktion="aendern">Anders sagen</button>
    <button class="haupt" data-aktion="nochmal">Nochmal versuchen</button></div>${verwerfen}`;
}

// ------------------------------------------------------------------ Bildbetrachter

function oeffneBetrachter(i) {
  const liste = z.bilderListe, b = $('#betrachter');
  if (!liste.length || !b.hidden) return;
  i = Math.max(0, Math.min(i, liste.length - 1));
  b.innerHTML = `<button class="symbolknopf schliessen" data-aktion="schliessen" aria-label="Schließen">${icon('x')}</button>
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

function komposer(id, { platzhalter, knopf = 'Senden', klein = false }) {
  return `<div class="komposer${klein ? ' klein' : ''}" data-komposer="${esc(id)}">
    <textarea class="eingabe" rows="${klein ? 2 : 3}" placeholder="${esc(platzhalter)}" aria-label="${esc(platzhalter)}"
      autocapitalize="sentences">${esc(entwurf(id))}</textarea>
    <div class="anhaenge">${anhaengeHtml(id)}</div>
    <div class="werkzeuge">
      <button type="button" class="mikro${klein ? ' rund' : ''}" data-aktion="sprechen" aria-label="Sprechen">${icon('mikro')}${klein ? '' : '<span>Sprechen</span>'}</button>
      <button type="button" class="sprache" data-aktion="sprache" aria-label="Sprache der Spracheingabe wechseln">${z.sprache === 'tr-TR' ? 'TR' : 'DE'}</button>
      <span class="luecke"></span>
      <button type="button" class="werkzeug" data-aktion="foto" aria-label="Foto oder Video anhängen">${icon('kamera')}</button>
      <button type="button" class="werkzeug" data-aktion="datei" aria-label="Datei anhängen">${icon('klammer')}</button>
      ${klein ? `<button type="button" class="senden-rund" data-aktion="senden" aria-label="Senden">${icon('senden')}</button>` : ''}
    </div>
    ${klein ? '' : `<button type="button" class="haupt" data-aktion="senden">${icon('senden')}<span>${esc(knopf)}</span></button>`}
  </div>`;
}

const komposerEl = id => document.querySelector(`[data-komposer="${CSS.escape(String(id))}"]`);

function anhaengeHtml(id) {
  return (z.anhaenge.get(String(id)) || []).map((a, i) => `<div class="anhang">` +
    (a.url ? `<img src="${a.url}" alt="">` : `<span class="symbol">${icon(a.datei.type.startsWith('video/') ? 'video' : 'datei')}</span>`) +
    `<span class="name">${esc(a.datei.name)}</span>` +
    `<button type="button" class="weg" data-aktion="weg" data-i="${i}" aria-label="${esc(a.datei.name)} entfernen">${icon('x')}</button></div>`).join('');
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
    if (liste.length >= MAX_ANHAENGE) { melde(`Höchstens ${MAX_ANHAENGE} Anhänge pro Nachricht.`, 'fehler'); break; }
    if (/^image\/(jpeg|webp)$/.test(f.type) && f.size > 1.5e6) f = await verkleinere(f).catch(() => f);
    if (f.size > MAX_DATEI) {
      melde(`${f.name} ist zu groß (${mb(f.size)}, höchstens 45 MB). Videos lieber kürzer aufnehmen.`, 'fehler');
      continue;
    }
    if (!f.size) { melde(`${f.name} ist leer.`, 'fehler'); continue; }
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
  if (span) span.textContent = an ? 'Ich höre …' : 'Sprechen';
}

function sprechen(id) {
  if (z.hoerer) { stopHoeren(); return; }
  z.sprachZiel = id;
  if (window.MenueApp && MenueApp.sprich) {   // Android-App: Spracherkennung des Handys
    markiereMikro(id, true);
    try { MenueApp.sprich(z.sprache); } catch (e) { markiereMikro(id, false); melde('Spracheingabe ließ sich nicht starten.', 'fehler'); }
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { melde('Dieser Browser kann keine Spracheingabe. Nehmt das Mikrofon auf der Tastatur.', 'fehler'); return; }
  const k = komposerEl(id), ta = k && k.querySelector('textarea');
  if (!ta) return;
  const basis = ta.value;
  const r = new SR();
  r.lang = z.sprache;
  r.continuous = false;     // Chrome auf Android wiederholt im Dauermodus Teile; ein Satz pro Tippen ist verlässlich
  r.interimResults = true;
  r.onresult = ev => {
    let t = '';
    for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript;
    ta.value = verbinde(basis, t);
    setzeEntwurf(id, ta.value);
    autoHoehe(ta);
  };
  r.onerror = ev => {
    if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') melde('Das Mikrofon ist nicht erlaubt. In den Einstellungen des Browsers freigeben.', 'fehler');
    else if (ev.error === 'network') melde('Für die Spracheingabe braucht es Internet.', 'fehler');
  };
  r.onend = () => { if (z.hoerer === r) { z.hoerer = null; markiereMikro(id, false); } };
  try { r.start(); } catch (e) { melde('Spracheingabe ließ sich nicht starten.', 'fehler'); return; }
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
  if (code === 'fehlt') melde('Auf diesem Handy fehlt die Spracherkennung (Google-App). Nehmt das Mikrofon auf der Tastatur.', 'fehler');
  else if (code !== 'abgebrochen') melde('Nichts verstanden. Nochmal versuchen.', 'fehler');
};

// ------------------------------------------------------------------ Senden, Freigeben, Verwerfen

async function senden(id) {
  if (z.senden) return;
  const k = komposerEl(id);
  const ta = k.querySelector('textarea');
  const text = ta.value.trim();
  const anh = z.anhaenge.get(String(id)) || [];
  if (text.length < 3) {
    melde(anh.length ? 'Schreibt kurz dazu, was mit dem Anhang passieren soll.' : 'Schreibt oder sprecht kurz, was geändert werden soll.', 'fehler');
    ta.focus();
    return;
  }
  stopHoeren();
  z.senden = true;
  sperre('Wird gesendet …');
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
      const pfade = await ladeHoch(issue.number, anh, t => sperre(t));
      sperre('Wird gesendet …');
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
  melde('Gesendet. Claude fängt gleich an.', 'ok');
  geheZu('#/auftrag/' + issue.number);
}

async function nachtrag(nr, text, anh) {
  const pfade = anh.length ? await ladeHoch(nr, anh, t => sperre(t)) : [];
  sperre('Wird gesendet …');
  const k = await gh(`/repos/${REPO}/issues/${nr}/comments`, { method: 'POST', body: { body: nachrichtText(text, pfade) } });
  z.lokal.set(nr, Date.parse(k.created_at));
  leereKomposer(nr);
  z.antwortOffen = 0;
  melde('Gesendet. Claude macht weiter.', 'ok');
  await ladeDetail(nr);
}

async function sendeText(nr, text) {
  if (z.senden) return;
  z.senden = true;
  sperre('Wird gesendet …');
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
  const ok = await frage({ titel: 'Freigeben?', text: 'Die Änderung geht jetzt live. Die QR-Speisekarte zeigt sie nach etwa einer Minute, die Fernseher beim nächsten Abgleich.', ja: 'Ja, freigeben' });
  if (!ok) return;
  z.senden = true;
  sperre('Wird freigegeben …');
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
      await infoKommentar(nr, '✅ Freigegeben, ist in etwa einer Minute live.', { aktion: 'freigegeben', sha });
      await gh(`/repos/${REPO}/issues/${nr}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'completed' } });
      await gh(`/repos/${REPO}/issues/${nr}/labels/vorschau`, { method: 'DELETE' }).catch(() => {});
      await zweigLoeschen(nr);
      melde('Freigegeben. In etwa einer Minute ist es live.', 'ok');
    }
  } catch (e) {
    fehler(e);
  } finally {
    z.senden = false;
    sperre(false);
  }
  if (konflikt) {
    const ja = await frage({ titel: 'Passt nicht mehr zusammen', text: 'Seit dieser Vorschau wurde an der Website etwas anderes geändert, deshalb lässt sich die Änderung nicht automatisch übernehmen. Soll Claude sie an den neuen Stand anpassen? Danach kommt eine neue Vorschau.', ja: 'Ja, anpassen' });
    if (ja) await sendeText(nr, 'Beim Freigeben gab es einen Konflikt mit dem aktuellen Stand der Website. Bitte die Änderung daran anpassen und eine neue Vorschau schicken.');
  } else if (weg) {
    const ja = await frage({ titel: 'Änderung nicht gefunden', text: 'Die vorbereitete Änderung ist nicht mehr da. Soll Claude sie neu bauen? Danach kommt eine neue Vorschau.', ja: 'Neu bauen lassen' });
    if (ja) await sendeText(nr, 'Die vorbereitete Änderung war beim Freigeben nicht mehr da. Bitte neu bauen und eine neue Vorschau schicken.');
  } else {
    await ladeDetail(nr).catch(() => {});
  }
}

async function verwerfen(nr) {
  if (z.senden) return;
  const ok = await frage({ titel: 'Verwerfen?', text: 'Die vorbereitete Änderung wird gelöscht. An der Website ändert sich nichts.', ja: 'Verwerfen', gefahr: true });
  if (!ok) return;
  z.senden = true;
  sperre('Wird verworfen …');
  try {
    await infoKommentar(nr, '🗑 Verworfen.', { aktion: 'verworfen' });
    await gh(`/repos/${REPO}/issues/${nr}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'not_planned' } });
    await zweigLoeschen(nr);
    melde('Verworfen.', 'ok');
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
    case 'sprache-de': setzeSprache('de-DE'); break;
    case 'sprache-tr': setzeSprache('tr-TR'); break;
    case 'foto': case 'datei': z.dateiZiel = id; $('#f-' + el.dataset.aktion).click(); break;
    case 'weg': entferneAnhang(id, +el.dataset.i); break;
    case 'senden': senden(id); break;
    case 'freigeben': freigeben(nr); break;
    case 'verwerfen': verwerfen(nr); break;
    case 'nochmal': sendeText(nr, 'Bitte nochmal versuchen.'); break;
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
route();
