/* Helvacı Yakub Efendi · Entwurf 4 · Grundfunktionen
   Sprachen, Öffnungsstatus, Kopf, Vollbild-Menü, Vorbestellung, Reservierung, Karte, Akkordeon, Seitenwechsel.
   Ohne dieses Skript bleibt alles lesbar: Texte stehen auf Deutsch im HTML, Links funktionieren normal. */
(() => {
  'use strict';
  const D = window.HY_DATEN || { texte: {}, sorten: [], baklava: [], zutaten: {} };
  const html = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const store = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* privat */ } },
    lang(v) { try { if (v) localStorage.setItem('hy-lang', v); return localStorage.getItem('hy-lang'); } catch { return null; } },
  };

  /* ---------------------------------------------------------------- Texte, die sich ändern */
  const DYN = {
    de: {
      time: (t) => `${t} Uhr`, open: (c) => `Jetzt geöffnet bis ${c}`, later: (o) => `Heute ab ${o} geöffnet`,
      closed: (when, o) => `Geschlossen, ${when} ab ${o} geöffnet`, today: 'Heute', tomorrow: 'morgen', tomorrowCap: 'Morgen',
      feiertag: 'Heute ist Feiertag: ruf vorher kurz an', kurz: 'Heute vielleicht kürzer offen: ruf vorher kurz an',
      onDay: (d) => `am ${d}`, days: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
      ort: 'de-DE', datum: { weekday: 'short', day: '2-digit', month: '2-digit' },
      size: { klein: 'klein', gross: 'groß' }, ice: { mit: 'mit Eis', ohne: 'ohne Eis' },
      price: (v) => `${v}\u00a0€`, kg: (k) => `${String(k).replace('.', ',')} kg`,
      noSlots: 'An diesem Tag ist nichts mehr frei',
      errEmpty: 'Wähle mindestens einen Becher oder Baklava.', errName: 'Bitte gib deinen Namen an.',
      errTel: 'Bitte gib eine Telefonnummer an, falls wir nachfragen müssen.', errTime: 'An diesem Tag ist nichts mehr frei. Wähle einen anderen Tag.',
      added: (n) => `${n} ist in der Bestellung.`,
      mail: { subject: (when, name) => `Vorbestellung ${when}, ${name}`, head: (when) => `Vorbestellung zur Abholung am ${when}`,
        helva: 'Helva im Becher', baklava: 'Baklava pro Kilo', sum: 'Summe', name: 'Name', tel: 'Telefon', note: 'Anmerkung',
        pay: 'Bezahlung beim Abholen.' },
      res: { subject: (when, n, name) => `Tischreservierung ${when}, ${n === '1' ? '1 Person' : `${n} Personen`}, ${name}`, head: (when, n) => `Bitte reserviert einen Tisch für ${n === '1' ? 'eine Person' : `${n} Personen`} am ${when}.` },
      errOrt: 'Bitte gib die Stadt oder Region an.',
      fr: { subject: (ort, name) => `Franchise-Anfrage: ${ort}, ${name}`, head: (ort) => `Ich interessiere mich für ein Franchise von Helvacı Yakub Efendi in ${ort}.`,
        flaeche: 'Fläche', fl: { ja: 'vorhanden', sicht: 'in Aussicht', nein: 'noch keine' } },
    },
    tr: {
      time: (t) => t.replace(':', '.'), open: (c) => `Şu an açığız, kapanış ${c}`, later: (o) => `Bugün açılış ${o}`,
      closed: (when, o) => `Şu an kapalıyız, ${when} açılış ${o}`, today: 'Bugün', tomorrow: 'yarın', tomorrowCap: 'Yarın',
      feiertag: 'Bugün resmî tatil: gelmeden önce arayın', kurz: 'Bugün erken kapanabiliriz: gelmeden önce arayın',
      onDay: (d) => d, days: ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'],
      ort: 'tr-TR', datum: { weekday: 'long', day: 'numeric', month: 'long' },
      size: { klein: 'küçük', gross: 'büyük' }, ice: { mit: 'dondurmalı', ohne: 'dondurmasız' },
      price: (v) => `${v}\u00a0€`, kg: (k) => `${String(k).replace('.', ',')} kg`,
      noSlots: 'Bu gün için boş saat kalmadı',
      errEmpty: 'En az bir bardak ya da baklava seçin.', errName: 'Lütfen adınızı yazın.',
      errTel: 'Sorularımız için lütfen bir telefon numarası yazın.', errTime: 'Bu gün için boş saat kalmadı. Başka bir gün seçin.',
      added: (n) => `${n} siparişe eklendi.`,
      mail: { subject: (when, name) => `Ön sipariş ${when}, ${name}`, head: (when) => `Teslim alma: ${when}`,
        helva: 'Bardakta helva', baklava: 'Kiloyla baklava', sum: 'Toplam', name: 'Ad', tel: 'Telefon', note: 'Not',
        pay: 'Ödeme teslimde.' },
      res: { subject: (when, n, name) => `Masa rezervasyonu ${when}, ${n} kişi, ${name}`, head: (when, n) => `${when} için ${n} kişilik bir masa ayırır mısınız?` },
      errOrt: 'Lütfen şehir ya da bölgeyi yazın.',
      fr: { subject: (ort, name) => `Franchise başvurusu: ${ort}, ${name}`, head: (ort) => `${ort} için Helvacı Yakub Efendi franchise’ı hakkında bilgi almak istiyorum.`,
        flaeche: 'Mekân', fl: { ja: 'var', sicht: 'görüşmede', nein: 'henüz yok' } },
    },
    en: {
      time: (t) => t, open: (c) => `Open now until ${c}`, later: (o) => `Opens today at ${o}`,
      closed: (when, o) => `Closed now, opens ${when} at ${o}`, today: 'Today', tomorrow: 'tomorrow', tomorrowCap: 'Tomorrow',
      feiertag: 'Public holiday today: please call first', kurz: 'We may close early today: please call first',
      onDay: (d) => `on ${d}`, days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      ort: 'en-GB', datum: { weekday: 'short', day: 'numeric', month: 'short' },
      size: { klein: 'small', gross: 'large' }, ice: { mit: 'with ice cream', ohne: 'no ice cream' },
      price: (v) => `€${v.replace(',', '.')}`, kg: (k) => `${k} kg`,
      noSlots: 'Nothing left on this day',
      errEmpty: 'Choose at least one cup or some baklava.', errName: 'Please enter your name.',
      errTel: 'Please add a phone number in case we have a question.', errTime: 'Nothing left on this day. Choose another day.',
      added: (n) => `${n} is in your order.`,
      mail: { subject: (when, name) => `Pre-order ${when}, ${name}`, head: (when) => `Pre-order for pickup on ${when}`,
        helva: 'Helva in a cup', baklava: 'Baklava by the kilo', sum: 'Total', name: 'Name', tel: 'Phone', note: 'Note',
        pay: 'Payment at pickup.' },
      res: { subject: (when, n, name) => `Table booking ${when}, ${n === '1' ? '1 guest' : `${n} guests`}, ${name}`, head: (when, n) => `Please book a table for ${n === '1' ? 'one guest' : `${n} guests`} on ${when}.` },
      errOrt: 'Please enter the city or region.',
      fr: { subject: (ort, name) => `Franchise enquiry: ${ort}, ${name}`, head: (ort) => `I’m interested in a Helvacı Yakub Efendi franchise in ${ort}.`,
        flaeche: 'Premises', fl: { ja: 'yes', sicht: 'in talks', nein: 'not yet' } },
    },
  };

  /* ---------------------------------------------------------------- Sprachen */
  const HY = window.HY = {
    lang: 'de',
    t(key) { const e = D.texte[key]; return e ? (e[HY.lang] ?? e.de) : ''; },
    d() { return DYN[HY.lang]; },
    on(fn) { document.addEventListener('hy:lang', fn); },
  };
  const applyLang = (lang, save) => {
    if (!DYN[lang]) lang = 'de';
    HY.lang = lang;
    html.lang = lang;
    for (const el of $$('[data-i18n]')) { const v = HY.t(el.dataset.i18n); if (v && el.innerHTML !== v) el.innerHTML = v; }
    for (const el of $$('[data-i18n-attr]')) {
      for (const pair of el.dataset.i18nAttr.split(';')) {
        const [attr, key] = pair.split(':'); const v = HY.t(key);
        if (v) el.setAttribute(attr, v);
      }
    }
    for (const el of $$('[data-p]')) el.textContent = DYN[lang].price(el.dataset.p);
    for (const b of $$('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
    if (save) store.lang(lang);
    document.dispatchEvent(new CustomEvent('hy:lang', { detail: lang }));
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-lang]'); if (b) applyLang(b.dataset.lang, true); });
  const wanted = store.lang() || ((navigator.language || '').toLowerCase().startsWith('tr') ? 'tr' : 'de');
  if (wanted !== 'de') applyLang(wanted, false);

  /* Riesenwörter: Ihre Breite wird in em gemessen, die Schriftgröße rechnet das CSS daraus (--em). So füllt „Topping“ die Wand
     genauso aus wie „Eis“, in jeder Sprache. Mehrere Runden, weil Fraunces kleinere Grade deutlich breiter zeichnet: erst alle messen,
     dann alle setzen, das kostet je Runde nur ein Layout. */
  const passend = () => {
    let offen = $$('[data-passend]').map((el) => ({ el, em: 0 }));
    for (let i = 0; i < 4 && offen.length; i++) {
      for (const w of offen) { const r = document.createRange(); r.selectNodeContents(w.el); w.neu = r.getBoundingClientRect().width / parseFloat(getComputedStyle(w.el).fontSize); }
      offen = offen.filter((w) => w.neu && Math.abs(w.neu - w.em) > 0.008);
      for (const w of offen) { w.em = w.neu; w.el.style.setProperty('--em', w.em.toFixed(3)); }
    }
  };
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(passend);
  addEventListener('load', passend, { once: true });
  let breite = innerWidth; // Handy gedreht, Fenster schmaler: neu messen. Die Adressleiste ändert nur die Höhe, die zählt nicht.
  addEventListener('resize', () => { if (innerWidth !== breite) { breite = innerWidth; requestAnimationFrame(passend); } });
  HY.on(passend);

  /* ---------------------------------------------------------------- Öffnungszeiten (Europe/Berlin) */
  const HOURS = { 0: ['13:30', '19:00'], 1: ['10:00', '20:00'], 2: ['10:00', '20:00'], 3: ['10:00', '20:00'], 4: ['10:00', '20:00'], 5: ['10:00', '21:00'], 6: ['10:00', '21:00'] };
  // Abweichende Tage: ['auf', 'zu'] oder null für geschlossen. Ein Eintrag hier gilt vor allem anderen.
  const SPECIAL = { '2026-10-03': ['13:00', '19:00'], '2026-10-04': ['13:00', '19:00'] };
  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const pad = (n) => String(n).padStart(2, '0'); // taste-skill-ignore: Uhrzeit, keine Nummerierung
  const hm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  const berlinNow = () => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(new Date()).map((x) => [x.type, x.value]));
    const iso = `${p.year}-${p.month}-${p.day}`;
    return { iso, weekday: new Date(`${iso}T12:00:00Z`).getUTCDay(), minutes: (Number(p.hour) % 24) * 60 + Number(p.minute) };
  };
  const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return { iso: d.toISOString().slice(0, 10), weekday: d.getUTCDay() }; };
  /* Feiertage in Hessen. Für sie gibt es keine bestätigten Zeiten: Die Seite behauptet dann nicht, dass offen ist, sondern
     bittet um einen Anruf, und bietet den Tag auch nicht zum Abholen an. Steht der Tag in SPECIAL, gelten die Zeiten dort. */
  const ostern = (j) => {
    const a = j % 19, b = Math.floor(j / 100), c = j % 100, d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7, g = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
    return `${j}-${pad(Math.floor(g / 31))}-${pad((g % 31) + 1)}`;
  };
  const jahre = {};
  const besonders = (iso) => {
    const j = Number(iso.slice(0, 4)); const tag = iso.slice(5);
    if (tag === '12-24' || tag === '12-31') return 'kurz';
    if (!jahre[j]) {
      // Karfreitag, Ostern, Himmelfahrt, Pfingsten, Fronleichnam hängen am Ostersonntag, die anderen haben ein festes Datum
      const o = ostern(j);
      jahre[j] = new Set([-2, 0, 1, 39, 49, 50, 60].map((n) => addDays(o, n).iso).concat(['01-01', '05-01', '10-03', '12-25', '12-26'].map((t) => `${j}-${t}`)));
    }
    return jahre[j].has(iso) ? 'feiertag' : '';
  };
  const eigen = (iso) => Object.prototype.hasOwnProperty.call(SPECIAL, iso);
  const hoursOn = (iso, wd) => (eigen(iso) ? SPECIAL[iso] : besonders(iso) ? null : HOURS[wd]);
  const nextOpening = (now) => { for (let i = 1; i <= 14; i++) { const d = addDays(now.iso, i); const h = hoursOn(d.iso, d.weekday); if (h) return { offset: i, weekday: d.weekday, open: h[0] }; } return null; };
  const updateStatus = () => {
    const t = HY.d(); const now = berlinNow(); const h = hoursOn(now.iso, now.weekday);
    let text; let offen = false; const frage = !eigen(now.iso) && besonders(now.iso);
    if (frage) text = t[frage];
    else if (h && now.minutes >= toMin(h[0]) && now.minutes < toMin(h[1])) { text = t.open(t.time(h[1])); offen = true; }
    else if (h && now.minutes < toMin(h[0])) text = t.later(t.time(h[0]));
    else { const n = nextOpening(now); text = n ? t.closed(n.offset === 1 ? t.tomorrow : t.onDay(t.days[n.weekday]), t.time(n.open)) : ''; }
    for (const el of $$('[data-status]')) {
      el.dataset.offen = String(offen);
      if (!frage) { el.textContent = text; continue; }
      const a = document.createElement('a'); a.href = 'tel:+496924705637'; a.textContent = text; el.replaceChildren(a);
    }
  };
  updateStatus(); setInterval(updateStatus, 60000); HY.on(updateStatus);
  // Öffnungszeiten: beginnt eine Zeit eine neue Zeile, verschwindet ihr Trennpunkt (siehe site.css)
  const zeitenZeile = $('.besuch__zeile--zeiten');
  if (zeitenZeile && window.ResizeObserver) {
    const tage = $$('.besuch__tage', zeitenZeile);
    const markieren = () => tage.forEach((el, i) => el.classList.toggle('is-zeilenanfang', i > 0 && el.offsetTop > tage[i - 1].offsetTop + 2));
    new ResizeObserver(markieren).observe(zeitenZeile);
    HY.on(markieren);
  }

  /* ---------------------------------------------------------------- Seitenwechsel mit Vorhang */
  const vorhang = $('[data-vorhang] .vorhang__tuch');
  const ZU = 'inset(0% 0% 100% 0% round 0 0 50% 50%)';
  const AUF = 'inset(0% 0% 0% 0% round 0 0 0% 0%)';
  const vorhangZu = (dauer, fertig) => {
    gsap.set('.vorhang__kopf', { opacity: 0 });
    gsap.fromTo(vorhang, { clipPath: ZU }, { clipPath: AUF, duration: dauer, ease: 'expo.inOut', onComplete: fertig });
    gsap.to('.vorhang__kopf', { opacity: 1, duration: 0.3, delay: dauer * 0.6 });
  };
  const vorhangAuf = (o) => {
    gsap.fromTo(vorhang, { clipPath: AUF }, { clipPath: ZU, duration: 0.9, ease: 'expo.inOut', onComplete: () => { vorhang.style.clipPath = ''; }, ...o });
    gsap.to('.vorhang__kopf', { opacity: 0, duration: 0.3 });
  };
  // Mit Ziel in der Adresse (…/index.html#feiern): Die Szenen sind eingerichtet, sobald das DOM steht (alle Skripte laufen mit defer
  // davor). Dann einmal nachmessen und hinspringen. Wartet ein Vorhang, geht er erst danach auf, sonst sähe man den Sprung.
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));
  const mitZiel = location.hash.length > 1;
  const domSteht = document.readyState === 'complete' ? null : new Promise((r) => addEventListener('DOMContentLoaded', r, { once: true }));
  const ansZiel = () => { if (!mitZiel) return; if (window.ScrollTrigger) ScrollTrigger.refresh(); spring(); };
  if (html.classList.contains('is-kommend') && vorhang) {
    const lift = () => {
      ansZiel();
      if (window.gsap) {
        // Klasse sofort weg: die Bühne beginnt ihren Auftritt, während sich der Vorhang hebt
        vorhangAuf({ delay: 0.05, onStart: () => html.classList.remove('is-kommend') });
      } else html.classList.remove('is-kommend');
    };
    const erstesBild = mitZiel ? null : $('.becher__bild.is-aktiv, .platz:has(input:checked) img');
    Promise.race([Promise.all([mitZiel ? domSteht : null, document.fonts ? document.fonts.ready : null, erstesBild && erstesBild.decode ? erstesBild.decode().catch(() => {}) : null]), warte(mitZiel ? 1500 : 700)]).then(lift);
    setTimeout(() => html.classList.remove('is-kommend'), 3200);
  } else if (mitZiel) Promise.all([domSteht, document.fonts ? document.fonts.ready : null]).then(ansZiel);
  const samePage = (url) => url.origin === location.origin && url.pathname.replace(/index\.html$/, '') === location.pathname.replace(/index\.html$/, '');
  const ziel = (hash) => (hash && hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null);
  // Ein Ziel in der Karte (Balken oder Zeile) ist nur zu sehen, wenn sein Balken offen ist
  const aufklappen = (el) => { const d = el && el.closest('details'); if (!d || d.open) return; d.open = true; if (window.ScrollTrigger) ScrollTrigger.refresh(); }; // die Seite ist jetzt länger
  const zeigeZeile = (el) => {
    el.tabIndex = -1; el.focus({ preventScroll: true }); // mit der Tastatur geht es am Ziel weiter
    if (!el.matches('.posten > li')) return;
    el.classList.add('is-gemeint'); setTimeout(() => el.classList.remove('is-gemeint'), 1800);
  };
  const adresse = (url) => { try { history.replaceState(null, '', url); } catch { /* in eingebetteten Vorschauen gesperrt */ } };
  const springe = (el) => {
    const lenis = window.Stage && Stage.lenis;
    if (lenis) {
      lenis.resize(); // sonst rechnet Lenis mit der Seitenlänge von eben und bleibt zu früh stehen
      lenis.scrollTo(el || 0, { immediate: true, force: true }); // scroll-margin-top gilt auch hier: Lenis zieht es selbst ab
    }
    else if (el) el.scrollIntoView({ behavior: 'instant' }); else scrollTo({ top: 0, behavior: 'instant' });
  };
  /* Zu einem Abschnitt derselben Seite (ohne el: ganz nach oben). In der Nähe rollt die Seite hin. Weit weg rollte sie in einer
     Sekunde an allen Szenen vorbei, deshalb fällt dort kurz der Vorhang. Am Handy deckt das offene Menü den Sprung. */
  const geheZu = (el) => {
    const amZiel = () => { if (!el) return; if (HY.kopfWeg) HY.kopfWeg(); zeigeZeile(el); };
    const weit = Math.abs(el ? el.getBoundingClientRect().top : scrollY) > innerHeight * 2;
    if (menu && menu.open) { springe(el); requestAnimationFrame(() => requestAnimationFrame(() => { closeMenu(); amZiel(); })); return; }
    if (reduce.matches || (weit && !(window.gsap && vorhang))) { springe(el); amZiel(); return; }
    if (weit) { vorhangZu(0.6, () => { springe(el); amZiel(); vorhangAuf({ duration: 0.8, delay: 0.08 }); }); return; }
    const lenis = window.Stage && Stage.lenis;
    if (lenis) { lenis.scrollTo(el || 0, { duration: 1, onComplete: amZiel }); return; }
    let da = false; const einmal = () => { if (!da) { da = true; amZiel(); } };
    if (el) el.scrollIntoView({ behavior: 'smooth' }); else scrollTo({ top: 0, behavior: 'smooth' });
    addEventListener('scrollend', einmal, { once: true }); setTimeout(einmal, 1300);
  };
  const scrollToHash = (hash) => {
    const el = ziel(hash);
    if (!el) return false;
    aufklappen(el); geheZu(el); adresse(hash);
    return true;
  };
  const nachOben = () => { geheZu(null); adresse(location.pathname + location.search); };
  // Direkt mit Ziel aufgerufen, zum Beispiel …/index.html#feiern: Der Browser rollt schon los, bevor die Szenen ihre Höhe
  // haben, und bleibt dann irgendwo hängen. Deshalb nach dem Laden noch einmal hinspringen, außer es rollt schon jemand selbst.
  const anfang = ziel(location.hash);
  let selbst = false;
  const spring = () => { if (anfang && !selbst) springe(anfang); };
  if (anfang) {
    aufklappen(anfang);
    for (const n of ['wheel', 'touchstart', 'keydown']) addEventListener(n, () => { selbst = true; }, { once: true, passive: true });
    addEventListener('load', () => { spring(); setTimeout(spring, 260); setTimeout(() => { spring(); zeigeZeile(anfang); }, 900); }, { once: true });
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-wechsel]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return;
    const roh = a.getAttribute('href'); const url = roh.startsWith('#') ? { hash: roh } : new URL(a.href, location.href);
    if (roh.startsWith('#') || samePage(url)) {
      // stopPropagation: Lenis hört am Fenster selbst auf solche Links und würde ein zweites Mal rollen
      e.preventDefault(); e.stopPropagation();
      if (!url.hash) nachOben(); else if (!scrollToHash(url.hash)) closeMenu();
      return;
    }
    if (reduce.matches || !window.gsap || !vorhang) return;
    e.preventDefault();
    store.set('hy-bestellung-offen', false);
    vorhangZu(0.75, () => { try { sessionStorage.setItem('hy-vorhang', '1'); } catch { /* egal */ } location.href = url.href; });
  });
  addEventListener('pageshow', (e) => { if (e.persisted && vorhang) { vorhang.style.clipPath = ''; html.classList.remove('is-kommend'); } });

  /* ---------------------------------------------------------------- Kopf und Leiste unten
     Computer: Der Kopf geht beim Scrollen nach unten aus dem Weg und kommt beim Hochscrollen zurück, nach dem Startbild in der
     Farbe des Abschnitts darunter. Handy und Tablet: Er bleibt oben am Startbild, dafür kommt danach die Leiste unten. */
  const kopf = $('[data-kopf]');
  const buehne = $('[data-buehne]');
  const dock = $('[data-dock]');
  if (kopf) {
    let last = scrollY, wende = scrollY, runter = false, wartend = false, ton = '';
    const themaMeta = $('meta[name="theme-color"]');
    const flaechen = $$('[data-ton]');
    const leer = (c) => !c || c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c);
    // welche Fläche liegt gerade unter der Leiste? Die oberste mit eigener Hintergrundfarbe
    // nur die Abschnitte selbst zählen, nicht Karten oder Bilder, die unter der Leiste durchlaufen
    const tonUnterKopf = () => {
      const y = kopf.offsetHeight / 2;
      let treffer = null;
      for (const f of flaechen) {
        const r = f.getBoundingClientRect();
        if (r.top <= y && r.bottom > y) treffer = f;
      }
      if (!treffer) return null;
      const cs = getComputedStyle(treffer);
      return leer(cs.backgroundColor) ? null : [cs.backgroundColor, cs.color];
    };
    const onScroll = () => {
      wartend = false;
      const y = scrollY;
      const grenze = buehne ? buehne.offsetHeight - kopf.offsetHeight : 40;
      const fest = y > grenze;
      kopf.classList.toggle('is-fest', fest);
      kopf.classList.toggle('is-gerollt', !fest && y > 4);
      if ((y > last) !== runter && y !== last) { runter = y > last; wende = last; }
      if (y < 40) kopf.classList.remove('is-runter');
      else if (Math.abs(y - wende) > 28) kopf.classList.toggle('is-runter', runter);
      if (dock) { dock.classList.toggle('is-da', y > (buehne ? buehne.offsetHeight * 0.62 : 200)); dock.classList.toggle('is-runter', kopf.classList.contains('is-runter')); }
      last = y;
      if (!fest) return;
      const t = tonUnterKopf();
      if (!t || t.join() === ton) return;
      ton = t.join();
      kopf.style.setProperty('--kf', t[0]); kopf.style.setProperty('--ks', t[1]);
      if (themaMeta) themaMeta.content = t[0];
    };
    addEventListener('scroll', () => { if (!wartend) { wartend = true; requestAnimationFrame(onScroll); } }, { passive: true });
    HY.kopfWeg = () => { if (scrollY < 40) return; last = wende = scrollY; runter = true; kopf.classList.add('is-runter'); if (dock) dock.classList.add('is-runter'); };
    HY.kopfZeigen = () => { last = wende = scrollY; runter = false; kopf.classList.remove('is-runter'); if (dock) dock.classList.remove('is-runter'); };
    onScroll();
  }

  /* ---------------------------------------------------------------- Vollbild-Menü */
  const menu = $('#vollmenue');
  function closeMenu() { if (menu && menu.open) menu.close(); }
  if (menu) {
    const opener = $$('[data-menu-auf]');
    for (const o of opener) o.addEventListener('click', () => { menu.showModal(); o.setAttribute('aria-expanded', 'true'); });
    menu.addEventListener('close', () => opener.forEach((o) => o.setAttribute('aria-expanded', 'false')));
    $('[data-menu-zu]', menu).addEventListener('click', closeMenu);
    const bilder = $$('.vollmenue__bild', menu);
    for (const a of $$('[data-bild]', $('.vollmenue__nav', menu))) {
      const show = () => bilder.forEach((b) => b.classList.toggle('is-aktiv', b.dataset.bild === a.dataset.bild));
      a.addEventListener('pointerenter', show); a.addEventListener('focus', show);
    }
  }

  /* ---------------------------------------------------------------- Dialoge allgemein */
  for (const dlg of $$('dialog.bestellung, dialog.blatt')) {
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    $$('[data-dialog-zu]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
    dlg.addEventListener('close', () => html.classList.remove('is-dialog'));
  }
  const openDialog = (dlg) => { closeMenu(); html.classList.add('is-dialog'); dlg.showModal(); const f = $('[data-fertig]', dlg); if (f) f.hidden = true; };

  /* ---------------------------------------------------------------- Bilder rechts außerhalb
     Was neben dem Bildschirm auf dem Brett steht, lädt der Browser erst, wenn man es schon sieht. Beim Wischen wäre das Brett
     dann kurz leer. Deshalb holt ein Abschnitt alle seine Bilder, sobald er noch gut einen Bildschirm entfernt ist. */
  if ('IntersectionObserver' in window) {
    const nah = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { nah.unobserve(e.target); $$('img[loading="lazy"]', e.target).forEach((b) => { b.loading = 'eager'; }); } }, { rootMargin: '130% 0px' });
    $$('.schicht, .sorten, .regal').forEach((el) => nah.observe(el));
  }

  /* ---------------------------------------------------------------- Schild zu einem Stück im Regal
     Tippen im Regal zeigt Bild, Erklärung, Preise und Allergene, ohne dass die Seite wegspringt. Die Daten kommen aus daten.js.
     Ohne Skript führt derselbe Link zur Zeile in der Karte. */
  const blatt = $('#blatt');
  if (blatt && D.blatt) {
    const teil = (n) => $(`[data-blatt-${n}]`, blatt);
    let stand = null; // { id, sorte, bild }
    const fuelle = () => {
      const b = stand && D.blatt[stand.id]; if (!b) return;
      const t = HY.d(); const sorte = b.sorten.find((x) => x.id === stand.sorte);
      blatt.style.setProperty('--wand', b.wand);
      const img = teil('bild'); const src = `assets/img/${sorte ? sorte.bild.pfad : stand.bild || b.bild.pfad}`;
      if (img.getAttribute('src') !== src) img.src = src;
      for (const n of ['name', 'sub', 'info', 'al']) teil(n).textContent = b[n] ? HY.t(b[n]) : '';
      teil('sorten').replaceChildren(...b.sorten.map((x) => {
        const k = document.createElement('button'); k.type = 'button'; k.textContent = HY.t(x.name); k.dataset.sorte = x.id;
        k.setAttribute('aria-pressed', String(x.id === stand.sorte)); return k;
      }));
      teil('preise').replaceChildren(...b.preise.map(([was, preis]) => {
        const z = document.createElement('div'); const dt = document.createElement('dt'); const dd = document.createElement('dd');
        dt.textContent = HY.t(was || 'hero.preis'); dd.textContent = t.price(preis); z.append(dt, dd); return z;
      }));
      teil('kilo').hidden = !b.kilo;
      teil('karte').setAttribute('href', `#k-${stand.id}`);
    };
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-blatt]');
      if (!a || !D.blatt[a.dataset.blatt] || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return;
      e.preventDefault(); e.stopPropagation();
      stand = { id: a.dataset.blatt, sorte: a.dataset.geschmack, bild: a.dataset.bild };
      fuelle(); openDialog(blatt);
      $('.blatt__rolle', blatt).scrollTop = 0; teil('name').focus({ preventScroll: true });
    }, true);
    teil('sorten').addEventListener('click', (e) => {
      const k = e.target.closest('[data-sorte]'); if (!k) return;
      stand.sorte = k.dataset.sorte; fuelle();
      const neu = $('[aria-pressed="true"]', teil('sorten')); if (neu) neu.focus();
    });
    teil('kilo').addEventListener('click', () => blatt.close()); // danach öffnet sich die Vorbestellung
    teil('karte').addEventListener('click', (e) => { e.preventDefault(); const hash = teil('karte').getAttribute('href'); blatt.close(); scrollToHash(hash); });
    HY.on(fuelle);
  }

  /* ---------------------------------------------------------------- Absenden
     Alle drei Formulare öffnen eine fertige E-Mail. Geht kein E-Mail-Programm auf, liegt derselbe Text zum Kopieren bereit. */
  const MAIL = 'info@goeren-gmbh.de';
  const beschrifte = (el, key) => { el.dataset.i18n = key; el.textContent = HY.t(key); };
  const sende = (form, betreff, zeilen) => {
    location.href = `mailto:${MAIL}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(zeilen.join('\r\n'))}`;
    const done = $('[data-fertig]', form); const text = $('[data-kopiertext]', done);
    text.value = `${betreff}\n\n${zeilen.join('\n')}`; text.hidden = true;
    beschrifte($('[data-kopieren]', done), 'best.kopieren');
    done.hidden = false; done.focus(); done.scrollIntoView({ block: 'nearest' });
  };
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-kopieren]');
    if (!b) return;
    const text = $('[data-kopiertext]', b.closest('[data-fertig]'));
    let ok = false;
    try { await navigator.clipboard.writeText(text.value); ok = true; } catch { /* gesperrt oder ohne https */ }
    if (!ok) { text.hidden = false; text.focus(); text.select(); try { ok = document.execCommand('copy'); } catch { /* dann von Hand */ } }
    beschrifte(b, ok ? 'best.kopiert' : 'best.markiert');
  });

  /* ---------------------------------------------------------------- Abholzeiten */
  const LEAD = 60; // frühestens eine Stunde ab jetzt (mit dem Laden abstimmen)
  const LAST = 15; // letzte Abholung eine Viertelstunde vor Schluss
  const datum = (iso, jahr) => { const t = HY.d(); return new Intl.DateTimeFormat(t.ort, { ...t.datum, ...(jahr && { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)); };
  const dayLabel = (iso, offset) => (offset === 0 ? HY.d().today : offset === 1 ? HY.d().tomorrowCap : datum(iso));
  // In der Mail steht immer das Datum: „Heute“ stimmt nicht mehr, wenn sie erst am nächsten Morgen gelesen wird.
  const wann = (tag, zeit) => `${datum(tag.value, true)}, ${HY.d().time(zeit.value)}`;
  const fillDays = (sel, step, lead, last) => {
    const keep = sel.value; const now = berlinNow(); sel.replaceChildren();
    for (let i = 0; i < 21; i++) {
      const day = i === 0 ? { iso: now.iso, weekday: now.weekday } : addDays(now.iso, i);
      const h = hoursOn(day.iso, day.weekday);
      if (!h) continue;
      if (i === 0 && toMin(h[1]) - last < now.minutes + lead) continue;
      sel.add(new Option(dayLabel(day.iso, i), day.iso, false, day.iso === keep));
      if (sel.options.length >= 14) break;
    }
  };
  const fillTimes = (daySel, timeSel, step, lead, last) => {
    const t = HY.d(); const iso = daySel.value; const keep = timeSel.value; timeSel.replaceChildren();
    if (!iso) return;
    const h = hoursOn(iso, new Date(`${iso}T12:00:00Z`).getUTCDay()); const now = berlinNow();
    const slots = [];
    if (h) for (let m = toMin(h[0]); m <= toMin(h[1]) - last; m += step) { if (iso === now.iso && m < now.minutes + lead) continue; slots.push(hm(m)); }
    if (!slots.length) { const o = new Option(t.noSlots, ''); o.disabled = true; o.selected = true; timeSel.add(o); return; }
    for (const s of slots) timeSel.add(new Option(t.time(s), s, false, s === keep));
  };

  /* ---------------------------------------------------------------- Vorbestellung */
  const SORTE = Object.fromEntries(D.sorten.map((s) => [s.slug, s]));
  const num = (s) => Number(String(s).replace(',', '.').replace(/[^\d.]/g, ''));
  const de2 = (n) => n.toFixed(2).replace('.', ',');
  const cupPrice = (it) => num(SORTE[it.sorte][it.eis][it.groesse === 'klein' ? 0 : 1]);
  const KG = [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5];
  const cart = store.get('hy-warenkorb') || { cups: [], kg: {} };
  const best = $('#bestellung');
  const saveCart = () => { store.set('hy-warenkorb', cart); renderCart(); };
  const sum = () => cart.cups.reduce((a, it) => a + it.n * cupPrice(it), 0) + D.baklava.reduce((a, b, i) => a + (cart.kg[i] || 0) * num(b.preis), 0);
  const count = () => cart.cups.reduce((a, it) => a + it.n, 0) + D.baklava.reduce((a, b, i) => a + ((cart.kg[i] || 0) > 0 ? 1 : 0), 0);
  const label = (it) => { const t = HY.d(); return `${t.size[it.groesse]}, ${t.ice[it.eis]}`; };
  const sorteName = (slug) => (SORTE[slug] ? SORTE[slug].name[HY.lang] || SORTE[slug].name.de : slug);
  const addCup = (sorte, groesse = 'gross', eis = 'mit', n = 1, onlyIfNew = false) => {
    if (!SORTE[sorte]) return;
    const hit = cart.cups.find((it) => it.sorte === sorte && it.groesse === groesse && it.eis === eis);
    if (hit) { if (!onlyIfNew) hit.n += n; } else cart.cups.push({ sorte, groesse, eis, n });
    saveCart();
  };
  HY.addCup = addCup;

  const renderCart = () => {
    const t = HY.d();
    for (const z of $$('[data-anzahl]')) z.textContent = count() ? String(count()) : '';
    const k = $('[data-kopf]'); if (k) k.classList.toggle('hat-bestellung', count() > 0);
    if (!best) return;
    const list = $('[data-liste]', best);
    const fokus = fokusMerken(list, $('[data-baklava]', best));
    list.replaceChildren(...cart.cups.map((it, i) => {
      const li = document.createElement('li'); li.className = 'best-zeile';
      li.innerHTML = `<span class="best-zeile__farbe${it.sorte === 'mix' ? ' ist-mix' : ''}" style="--wand:${SORTE[it.sorte].grund}" aria-hidden="true"><img src="${best.dataset.bilder}sorten/${it.sorte}-${it.groesse}-560.webp" data-groesse="${it.groesse}" alt="" decoding="async"></span>
        <span class="best-zeile__name">${sorteName(it.sorte)}<small>${label(it)} <b>${t.price(de2(cupPrice(it)))}</b></small></span><small class="best-zeile__al">${HY.t(`s.${it.sorte}.al`)}</small>
        <span class="stepper"><button type="button" data-minus aria-label="${HY.t('best.weniger')}">−</button><output>${it.n}</output><button type="button" data-plus aria-label="${HY.t('best.mehr')}">+</button></span>`;
      $('[data-minus]', li).addEventListener('click', () => { it.n -= 1; if (it.n <= 0) cart.cups.splice(i, 1); saveCart(); });
      $('[data-plus]', li).addEventListener('click', () => { it.n += 1; saveCart(); });
      return li;
    }));
    $('[data-leer]', best).hidden = cart.cups.length > 0;
    const bak = $('[data-baklava]', best);
    bak.replaceChildren(...D.baklava.map((b, i) => {
      const li = document.createElement('li'); const kg = cart.kg[i] || 0;
      li.innerHTML = `<span class="best-zeile__name">${b.name[HY.lang] || b.name.de}<small>${t.price(b.preis)} / kg</small></span>
        <span class="stepper"><button type="button" data-minus aria-label="${HY.t('best.weniger')}">−</button><output>${kg ? t.kg(kg) : '0'}</output><button type="button" data-plus aria-label="${HY.t('best.mehr')}">+</button></span>`;
      const step = (d) => { const idx = Math.max(0, Math.min(KG.length - 1, KG.indexOf(cart.kg[i] || 0) + d)); cart.kg[i] = KG[idx]; saveCart(); };
      $('[data-minus]', li).addEventListener('click', () => step(-1));
      $('[data-plus]', li).addEventListener('click', () => step(1));
      return li;
    }));
    fokus();
    $('[data-summe]', best).textContent = t.price(de2(sum()));
    const w = wahl(); const theke = $('[data-w-theke]', best);
    theke.style.setProperty('--wand', SORTE[w.sorte].grund); theke.classList.toggle('ist-mix', w.sorte === 'mix'); theke.dataset.groesse = w.groesse;
    beschrifte($('[data-w-al]', best), `s.${w.sorte}.al`); $('[data-w-preis]', best).textContent = t.price(SORTE[w.sorte][w.eis][w.groesse === 'klein' ? 0 : 1]);
  };
  // Plus und Minus bauen die Zeilen neu auf. Wer mit der Tastatur bestellt, soll dabei auf seinem Knopf stehen bleiben.
  const fokusMerken = (...listen) => {
    const a = document.activeElement; const liste = listen.find((l) => l.contains(a));
    if (!liste) return () => {};
    const nr = [...liste.children].findIndex((li) => li.contains(a)); const knopf = a.hasAttribute('data-plus') ? '[data-plus]' : '[data-minus]';
    return () => { const li = liste.children[Math.min(nr, liste.children.length - 1)]; (li ? $(knopf, li) : $('[data-w-add]', best)).focus({ preventScroll: true }); };
  };
  const wahl = () => { const f = $('[data-bestellform]'); return { sorte: f.elements['w-sorte'].value, groesse: f.elements['w-groesse'].value, eis: f.elements['w-eis'].value }; };

  if (best) {
    const form = $('[data-bestellform]', best);
    const tag = $('[data-tag]', form); const zeit = $('[data-zeit]', form);
    const mitte = (weich) => { // der gewählte Becher steht in der Mitte der Reihe
      const reihe = $('[data-w-reihe]', best); const p = $('input:checked', reihe).closest('.best-platz');
      reihe.scrollTo({ left: p.offsetLeft - (reihe.clientWidth - p.offsetWidth) / 2, behavior: weich && !reduce.matches ? 'smooth' : 'instant' });
    };
    form.addEventListener('change', (e) => { if (e.target === tag) fillTimes(tag, zeit, 15, LEAD, LAST); renderCart(); if (e.target.name === 'w-sorte') mitte(true); });
    $('[data-w-add]', form).addEventListener('click', () => { const w = wahl(); addCup(w.sorte, w.groesse, w.eis); });
    const err = $('[data-fehler]', form);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const t = HY.d();
      const fail = (msg, el) => { err.textContent = msg; if (el) el.focus(); };
      if (!count()) return fail(t.errEmpty, $('[name="w-sorte"]:checked', form));
      if (!zeit.value) return fail(t.errTime, tag);
      if (form.elements.name.value.trim().length < 2) return fail(t.errName, form.elements.name);
      if (form.elements.tel.value.replace(/\D/g, '').length < 6) return fail(t.errTel, form.elements.tel);
      err.textContent = '';
      const when = wann(tag, zeit);
      const lines = [t.mail.head(when), ''];
      if (cart.cups.length) { lines.push(`${t.mail.helva}:`); for (const it of cart.cups) lines.push(`${it.n} × ${sorteName(it.sorte)}, ${label(it)} · ${t.price(de2(it.n * cupPrice(it)))}`); lines.push(''); }
      const bk = D.baklava.map((b, i) => [b, cart.kg[i] || 0]).filter(([, kg]) => kg > 0);
      if (bk.length) { lines.push(`${t.mail.baklava}:`); for (const [b, kg] of bk) lines.push(`${t.kg(kg)} ${b.name[HY.lang] || b.name.de} · ${t.price(de2(kg * num(b.preis)))}`); lines.push(''); }
      lines.push(`${t.mail.sum}: ${t.price(de2(sum()))}`, t.mail.pay, '', `${t.mail.name}: ${form.elements.name.value.trim()}`, `${t.mail.tel}: ${form.elements.tel.value.trim()}`);
      if (form.elements.notiz.value.trim()) lines.push(`${t.mail.note}: ${form.elements.notiz.value.trim()}`);
      sende(form, t.mail.subject(when, form.elements.name.value.trim()), lines);
    });
    HY.on(() => { fillDays(tag, 15, LEAD, LAST); fillTimes(tag, zeit, 15, LEAD, LAST); renderCart(); });
    const openBest = (preset) => {
      fillDays(tag, 15, LEAD, LAST); fillTimes(tag, zeit, 15, LEAD, LAST);
      if (preset && SORTE[preset.sorte]) {
        form.elements['w-sorte'].value = preset.sorte;
        for (const r of form.elements['w-groesse']) r.checked = r.value === preset.groesse;
        for (const r of form.elements['w-eis']) r.checked = r.value === preset.eis;
        if (preset.add) addCup(preset.sorte, preset.groesse, preset.eis, 1, true);
      }
      renderCart(); openDialog(best); mitte(false);
    };
    HY.openBestellung = openBest;
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-bestellen]');
      if (!b) return;
      e.preventDefault();
      const v = b.dataset.bestellen;
      const hero = window.HY_BUEHNE && window.HY_BUEHNE.wahl();
      if ((v === 'buehne' || SORTE[v]) && hero) openBest({ ...hero, add: true });
      else openBest(null);
    });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-add]');
      if (!b) return;
      const hero = window.HY_BUEHNE && window.HY_BUEHNE.wahl();
      addCup(b.dataset.add, hero ? hero.groesse : 'klein', hero ? hero.eis : 'mit');
      b.setAttribute('aria-pressed', 'true');
      const sp = b.querySelector('[data-i18n]'); if (sp) { sp.dataset.i18n = 'sorten.added'; sp.textContent = HY.t('sorten.added'); }
      if (HY.kopfZeigen) HY.kopfZeigen(); // die Anzahl im Kopf soll man jetzt sehen
      const live = $('[data-anzahl]'); if (live) live.setAttribute('aria-label', HY.d().added(sorteName(b.dataset.add)));
    });
  }
  renderCart();

  /* ---------------------------------------------------------------- Reservierung */
  const res = $('#reservieren');
  if (res) {
    const form = $('[data-resform]', res); const tag = $('[data-tag]', form); const zeit = $('[data-zeit]', form); const err = $('[data-fehler]', form);
    const prep = () => { fillDays(tag, 30, 30, 60); fillTimes(tag, zeit, 30, 30, 60); };
    tag.addEventListener('change', () => fillTimes(tag, zeit, 30, 30, 60));
    const glaeser = () => { const n = Number(form.elements.personen.value); $$('[data-glas]', res).forEach((g, i) => { g.hidden = i >= n; }); };
    form.elements.personen.addEventListener('change', glaeser);
    document.addEventListener('click', (e) => { if (e.target.closest('[data-reservieren]')) { prep(); glaeser(); openDialog(res); } });
    HY.on(() => { if (res.open) prep(); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const t = HY.d();
      if (!zeit.value) { err.textContent = t.errTime; return; }
      if (form.elements.name.value.trim().length < 2) { err.textContent = t.errName; form.elements.name.focus(); return; }
      if (form.elements.tel.value.replace(/\D/g, '').length < 6) { err.textContent = t.errTel; form.elements.tel.focus(); return; }
      err.textContent = '';
      const when = wann(tag, zeit); const n = form.elements.personen.value;
      const lines = [t.res.head(when, n), '', `${t.mail.name}: ${form.elements.name.value.trim()}`, `${t.mail.tel}: ${form.elements.tel.value.trim()}`];
      if (form.elements.notiz.value.trim()) lines.push(`${t.mail.note}: ${form.elements.notiz.value.trim()}`);
      sende(form, t.res.subject(when, n, form.elements.name.value.trim()), lines);
    });
  }

  /* ---------------------------------------------------------------- Franchise
     Die Stadt aus dem großen Feld wandert in die Anfrage, der Cursor springt zum ersten leeren Feld.
     Abgeschickt wird wie bei Bestellung und Reservierung über das E-Mail-Programm. */
  const frDlg = $('#franchise-anfrage');
  const frStart = $('[data-frstart]');
  if (frDlg) {
    const form = $('[data-frform]', frDlg); const err = $('[data-fehler]', form);
    const oeffnen = (ort) => {
      err.textContent = '';
      if (ort) form.elements.stadt.value = ort;
      openDialog(frDlg);
      const leer = [form.elements.stadt, form.elements.name].find((el) => !el.value.trim());
      if (leer) leer.focus();
    };
    if (frStart) frStart.addEventListener('submit', (e) => { e.preventDefault(); oeffnen(frStart.elements.stadt.value.trim()); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const t = HY.d();
      const ort = form.elements.stadt.value.trim(); const name = form.elements.name.value.trim();
      if (ort.length < 2) { err.textContent = t.errOrt; form.elements.stadt.focus(); return; }
      if (name.length < 2) { err.textContent = t.errName; form.elements.name.focus(); return; }
      err.textContent = '';
      const fl = form.elements.flaeche.value; const tel = form.elements.tel.value.trim(); const notiz = form.elements.notiz.value.trim();
      const lines = [t.fr.head(ort), ''];
      if (fl) lines.push(`${t.fr.flaeche}: ${t.fr.fl[fl]}`);
      lines.push(`${t.mail.name}: ${name}`);
      if (tel) lines.push(`${t.mail.tel}: ${tel}`);
      if (notiz) lines.push('', notiz);
      sende(form, t.fr.subject(ort, name), lines);
    });
  }

  // Beispielstädte tippen sich ins leere Feld, solange es zu sehen ist und niemand hineinschreibt.
  // Bei „weniger Bewegung“, mit Fokus oder mit eigenem Text steht dort ruhig „Deine Stadt“.
  const frStadt = $('[data-frstadt]');
  const frSchild = $('[data-frschild]');
  // Das Schild auf dem Foto zeigt, was im Feld steht: getippte Beispiele erst, wenn sie fertig sind, eigene Eingaben sofort
  const zeigeOrt = (ort, weich) => {
    if (!frSchild) return;
    const neu = ort || HY.t('fr.stadt');
    if (frSchild.textContent === neu) return;
    frSchild.textContent = neu;
    if (weich && !reduce.matches) { frSchild.classList.remove('is-neu'); void frSchild.offsetWidth; frSchild.classList.add('is-neu'); }
  };
  if (frStadt) {
    frStadt.addEventListener('input', () => zeigeOrt(frStadt.value.trim(), false));
    HY.on(() => zeigeOrt(frStadt.value.trim(), false));
  }
  if (frStadt && 'IntersectionObserver' in window) {
    const orte = ['Mainz', 'Wiesbaden', 'Darmstadt', 'Hamburg', 'Stuttgart', 'Leipzig', 'Düsseldorf', 'Berlin'];
    let uhr = 0, sichtbar = false, i = 0, n = 0, weg = false;
    const ruhig = () => reduce.matches || !sichtbar || frStadt.value !== '' || document.activeElement === frStadt;
    const halt = () => { clearTimeout(uhr); uhr = 0; n = 0; weg = false; frStadt.placeholder = HY.t('fr.stadt'); zeigeOrt(frStadt.value.trim(), false); };
    const schritt = () => {
      if (ruhig()) { halt(); return; }
      const wort = orte[i % orte.length];
      n += weg ? -1 : 1;
      let pause = weg ? 45 : 90 + Math.random() * 70;
      if (!weg && n >= wort.length) { weg = true; pause = 1500; zeigeOrt(`${wort}?`, true); } // Fragezeichen: Beispiel, keine Ankündigung
      else if (weg && n <= 0) { weg = false; i += 1; pause = 400; }
      frStadt.placeholder = wort.slice(0, n);
      uhr = setTimeout(schritt, pause);
    };
    const los = () => { if (!uhr && !ruhig()) uhr = setTimeout(schritt, 1200); };
    new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; if (sichtbar) los(); else halt(); }, { threshold: 0.5 }).observe(frStadt);
    frStadt.addEventListener('focus', halt);
    frStadt.addEventListener('blur', los);
    HY.on(() => { if (!uhr) frStadt.placeholder = HY.t('fr.stadt'); });
  }

  /* ---------------------------------------------------------------- Karte: die Wand neben der offenen Kategorie
     Sie trägt die Farbe der Kategorie, davor steht ein Stück daraus auf dem Brett. Mit der Maus auf einer Zeile steht dort
     das gemeinte Produkt, danach wieder das der Kategorie. */
  const kb = $('[data-kartenbilder]');
  if (kb) {
    let kategorie = $('.karte__bild.is-aktiv', kb); let zurueck = 0; const produkte = new Map();
    let offen = $('.balken[open]');
    const zeige = (img, balken = offen) => {
      $$('.karte__bild', kb).forEach((i) => i.classList.toggle('is-aktiv', i === img));
      if (balken) kb.style.setProperty('--wand', getComputedStyle(balken).getPropertyValue('--band'));
    };
    for (const d of $$('.balken')) d.addEventListener('toggle', () => { const img = d.open && $(`[data-bild="${d.dataset.bild}"]`, kb); if (img) { kategorie = img; offen = d; zeige(img); } });
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
      for (const li of $$('[data-produkt]')) {
        li.addEventListener('pointerenter', () => {
          clearTimeout(zurueck);
          const src = li.dataset.produkt; let img = produkte.get(src);
          if (!img) { img = new Image(); img.alt = ''; img.decoding = 'async'; img.className = 'karte__bild'; img.src = src; kb.append(img); produkte.set(src, img); }
          img.dataset.gemeint = '1';
          img.decode().then(() => { if (img.dataset.gemeint) zeige(img, li.closest('.balken')); }).catch(() => {}); // ohne Bild bleibt die Kategorie stehen
        });
        li.addEventListener('pointerleave', () => { const img = produkte.get(li.dataset.produkt); if (img) delete img.dataset.gemeint; clearTimeout(zurueck); zurueck = setTimeout(() => zeige(kategorie), 260); });
      }
    }
  }

  /* ---------------------------------------------------------------- Bewegung mit GSAP: Satz und Tropfkanten */
  const motion = () => {
    if (!window.gsap || !window.ScrollTrigger || reduce.matches) return;
    gsap.registerPlugin(ScrollTrigger);
    // Satz: Wort für Wort heller, im Takt des Scrollens (Vorlage 05)
    const satz = $('[data-satz]');
    let satzTl = null;
    const split = () => {
      if (!satz) return;
      if (satzTl) { satzTl.scrollTrigger && satzTl.scrollTrigger.kill(); satzTl.kill(); }
      // Jedes Wort bekommt eine eigene Hülle; der Text bleibt für Screenreader ganz normal lesbar
      for (const z of $$('.satz__zeile', satz)) {
        const words = z.textContent.trim().split(/\s+/);
        z.replaceChildren(...words.flatMap((w, i) => { const sp = document.createElement('span'); sp.className = 'satz__wort'; sp.textContent = w; return i ? [' ', sp] : [sp]; }));
      }
      satzTl = gsap.timeline({ scrollTrigger: { trigger: satz, start: 'top 72%', end: 'center 38%', scrub: 0.6 } })
        .fromTo($$('.satz__wort', satz), { '--f': 0 }, { '--f': 1, stagger: 0.12, ease: 'none', duration: 0.5 });
    };
    split();
    HY.on(() => { split(); ScrollTrigger.refresh(); });
    // Tropfkanten: die Tropfen laufen beim Scrollen länger. Wo der Browser das selbst kann, macht es das CSS.
    if (!(window.CSS && CSS.supports('animation-timeline: view()'))) for (const svg of $$('.tropfen')) {
      gsap.fromTo($$('.tropfen__tropf', svg), { scaleY: 0.18 }, { scaleY: 1, ease: 'none', stagger: { each: 0.05, from: 'random' },
        scrollTrigger: { trigger: svg, start: 'top bottom', end: 'top 35%', scrub: 0.8 } });
    }
  };
  if (document.readyState === 'complete') motion(); else addEventListener('load', motion, { once: true });

  /* ---------------------------------------------------------------- Auftritte: einmal, beim ersten Erscheinen
     Versteckt wird ein Block erst, wenn er knapp unter dem Bildschirmrand liegt, und sofort wieder gezeigt,
     falls er diese Zone verlässt, ohne hereinzukommen. So bleibt nie ein Abschnitt leer stehen.
     Ohne Skript oder mit reduzierter Bewegung ist alles sofort sichtbar. */
  const auftritte = () => {
    if (reduce.matches || !('IntersectionObserver' in window)) return;
    const els = $$('.kopfzeile, [data-reveal], .karte__legende, .balken__bild, .fakt, .drin__lead, .weitere__karte, .besuch__zeile > *, .geschichte__text > *, .satz__notiz')
      .filter((el) => !el.closest('.scene.is-live') && !el.closest('.buehne'));
    const fertig = (el) => { vorne.unobserve(el); drin.unobserve(el); };
    const drin = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      if (el.classList.contains('wartet')) {
        el.classList.remove('wartet');
        setTimeout(() => { el.classList.remove('auftritt'); el.style.transitionDelay = ''; }, 1500);
      }
      fertig(el);
    }), { rootMargin: '0px 0px -6% 0px' });
    const vorne = new IntersectionObserver((es) => es.forEach((e) => {
      const el = e.target;
      if (e.isIntersecting) {
        if (e.boundingClientRect.top > innerHeight * 0.95) el.classList.add('auftritt', 'wartet');
      } else if (el.classList.contains('wartet')) {
        el.classList.remove('auftritt', 'wartet');
      }
    }), { rootMargin: '0px 0px 30% 0px' });
    // Theke: erst wenn ein gutes Stück vom Brett zu sehen ist, werden die Produkte daraufgestellt
    const brett = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.remove('wartet'); brett.unobserve(e.target); }
      else if (e.boundingClientRect.top > innerHeight) e.target.classList.add('wartet');
      else e.target.classList.remove('wartet');
    }), { threshold: 0.35 });
    $$('[data-regal]').forEach((el) => brett.observe(el));
    for (const el of els) {
      el.style.transitionDelay = `${([...el.parentElement.children].indexOf(el) % 5) * 70}ms`;
      vorne.observe(el); drin.observe(el);
    }
  };
  if (document.readyState === 'complete') auftritte(); else addEventListener('load', auftritte, { once: true });

  /* ---------------------------------------------------------------- Video: läuft nur, wenn sichtbar */
  for (const v of $$('[data-film]')) {
    const knopf = v.parentElement.querySelector('[data-film-knopf]');
    let angehalten = reduce.matches;
    const setKnopf = () => { if (!knopf) return; knopf.setAttribute('aria-pressed', String(angehalten)); knopf.setAttribute('aria-label', HY.t(angehalten ? 'film.play' : 'film.pause')); };
    const io = new IntersectionObserver((es) => { const sicht = es[0].isIntersecting; if (sicht && !angehalten) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.2 });
    io.observe(v);
    if (knopf) knopf.addEventListener('click', () => { angehalten = !angehalten; setKnopf(); if (angehalten) v.pause(); else v.play().catch(() => {}); });
    setKnopf(); HY.on(setKnopf);
  }
})();
