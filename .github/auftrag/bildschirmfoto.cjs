/* Bildschirmfoto einer Seite aus dem Repository (Vorschaubilder für Aufträge aus der Menü-App).
   node bildschirmfoto.cjs <seite> <ausgabe.jpg|png> [--breite 390] [--hoehe 844] [--auswahl "<CSS>"] [--warten 800] [--ganz]
   Wurzel ist das aktuelle Verzeichnis (das Repository). Chromium spielt kein H.264: TV-Videos mit ffmpeg abgreifen. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
if (args.includes('--hilfe') || args.length < 2) {
  console.log('node bildschirmfoto.cjs <seite> <ausgabe.jpg> [--breite 390] [--hoehe 844] [--auswahl "<CSS>"] [--warten 800] [--ganz]\n'
    + '  --auswahl  nur dieses Element (erstes Vorkommen), vorher hineingescrollt\n'
    + '  --ganz     ganze Seite statt nur des sichtbaren Ausschnitts');
  process.exit(args.includes('--hilfe') ? 0 : 1);
}
const opt = (name, std) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : std; };
const [seite, ausgabe] = args;
const breite = +opt('breite', 390), hoehe = +opt('hoehe', 844), warten = +opt('warten', 800);
const auswahl = opt('auswahl', null), ganz = args.includes('--ganz');
const WURZEL = process.cwd();
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.mp4': 'video/mp4', '.webm': 'video/webm' };

const server = () => new Promise((ok) => {
  const s = http.createServer((req, res) => {
    let datei = path.join(WURZEL, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!datei.startsWith(WURZEL)) { res.writeHead(403); res.end(); return; }
    if (fs.existsSync(datei) && fs.statSync(datei).isDirectory()) datei = path.join(datei, 'index.html');
    fs.readFile(datei, (err, data) => {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(datei)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  s.listen(0, '127.0.0.1', () => ok(s));
});

(async () => {
  const s = await server();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: breite, height: hoehe }, deviceScaleFactor: 2 });
  await page.goto(`http://127.0.0.1:${s.address().port}/${seite.replace(/^\/+/, '')}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(warten);
  const typ = ausgabe.toLowerCase().endsWith('.png') ? 'png' : 'jpeg';
  const extra = typ === 'jpeg' ? { quality: 85 } : {};
  if (auswahl) {
    const el = page.locator(auswahl).first();
    await el.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await el.screenshot({ path: ausgabe, type: typ, ...extra });
  } else {
    await page.screenshot({ path: ausgabe, type: typ, fullPage: ganz, ...extra });
  }
  await browser.close();
  s.close();
  console.log('geschrieben:', ausgabe);
})().catch((e) => { console.error(e); process.exit(1); });
