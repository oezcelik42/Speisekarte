/* Rendert eine Bildschirmkarte aus tv-quelle/ Bild für Bild als PNG-Folge (verlustfrei).
   node tv-quelle/render.cjs spezial            -> tv-quelle/arbeit/spezial/00000.png … (Länge aus window.DAUER, 30 fps)
   node tv-quelle/render.cjs spezial 3.0 7.5    -> nur Standbilder zu diesen Sekunden (tv-quelle/arbeit/spezial-probe/)
   Danach kodiert tv-quelle/kodieren.py die Videos fernsehtauglich (siehe LIESMICH.md). */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const WURZEL = path.resolve(__dirname, '..');            // Repository Speisekarte
const FPS = 30, W = 1920, H = 1080;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json' };

function server() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      const datei = path.join(WURZEL, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (!datei.startsWith(WURZEL)) { res.writeHead(403); res.end(); return; }
      fs.readFile(datei, (err, data) => {
        if (err) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(datei)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    s.listen(0, '127.0.0.1', () => ok(s));
  });
}

(async () => {
  const [karte, ...zeiten] = process.argv.slice(2);
  if (!karte) { console.log('node tv-quelle/render.cjs <karte> [sekunden …]'); process.exit(1); }
  const s = await server();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const fehler = [];
  page.on('pageerror', (e) => fehler.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') fehler.push(m.text()); });
  await page.goto(`http://127.0.0.1:${s.address().port}/tv-quelle/${karte}/index.html?render=1`);
  await page.evaluate(() => window.bereit);
  if (fehler.length) throw new Error('Fehler in der Seite:\n' + fehler.join('\n'));
  const dauer = await page.evaluate(() => window.DAUER);
  const durchsichtig = await page.evaluate(() => !!window.DURCHSICHTIG);   // z. B. getraenke-neu: nur eine Zeile mit Alphakanal
  const probe = zeiten.length > 0;
  const ordner = path.join(__dirname, 'arbeit', probe ? `${karte}-probe` : karte);
  fs.mkdirSync(ordner, { recursive: true });
  const liste = probe ? zeiten.map(Number) : Array.from({ length: Math.round(dauer * FPS) }, (_, f) => f / FPS);
  const start = Date.now();
  for (let i = 0; i < liste.length; i++) {
    await page.evaluate((x) => window.renderAt(x), liste[i]);
    const name = probe ? `t${liste[i].toFixed(2)}.png` : `${String(i).padStart(5, '0')}.png`;
    await page.screenshot({ path: path.join(ordner, name), omitBackground: durchsichtig });
    if (!probe && i % 60 === 0) console.log(`Bild ${i + 1}/${liste.length} (${((Date.now() - start) / 1000).toFixed(0)} s)`);
  }
  if (fehler.length) throw new Error('Fehler in der Seite:\n' + fehler.join('\n'));
  await browser.close();
  s.close();
  console.log('fertig:', ordner, `(${liste.length} Bilder, DAUER ${dauer} s)`);
})().catch((e) => { console.error(e); process.exit(1); });
