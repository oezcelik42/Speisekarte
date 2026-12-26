/* Helvacı Yakub Efendi · Entwurf 4 · Das Startbild (Theke mit sechs Bechern) und der Kopf jeder Sortenseite
   Sorte, Größe und Eis wählen: Wand und Preis ziehen mit (grünes Logo klein, braunes Logo groß). Auf dem Handy zählt der Becher,
   der beim Wischen in der Mitte steht. Dazu steigt Dampf aus der warmen Helva, und bei Pistazie, Lotus und Mix schweben Zutaten
   aus den Fotos in mehreren Tiefen. Nichts wechselt von selbst, deshalb braucht es auch keinen Pause-Knopf.
   Ohne Skript: alle Becher stehen da, ein Preis, alles lesbar. Bei „weniger Bewegung“: kein Dampf, kein Schweben. */
(() => {
  'use strict';
  const root = document.querySelector('[data-buehne]');
  if (!root) return;
  const D = window.HY_DATEN; const HY = window.HY;
  const $ = (s, r = root) => r.querySelector(s);
  const $$ = (s, r = root) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const phoneMq = matchMedia('(max-width: 767px)');
  const fine = matchMedia('(pointer: fine)');
  const css = document.querySelector('link[href*="site.css"]');
  const ROOT = css ? css.getAttribute('href').replace(/assets\/css\/site\.css.*$/, '') : '';
  const SORTE = Object.fromEntries(D.sorten.map((s) => [s.slug, s]));
  const seite = root.hasAttribute('data-seite'); // Sortenseite: ein Becher, zwei Größen
  const wand = $('.buehne__wand') || root;
  const gs = () => window.gsap && !reduce.matches;
  if (window.gsap) root.classList.add('is-gsap');

  const state = { sorte: root.dataset.sorte, groesse: root.dataset.groesse || 'gross', eis: root.dataset.eis || 'mit' };
  const plaetze = $$('[data-platz]');
  const bilder = $$('.becher__bild');
  const preisOuts = $$('[data-preis]');
  const bahn = $('[data-leiste]');
  const wischbar = () => Boolean(bahn) && bahn.scrollWidth > bahn.clientWidth + 8 && getComputedStyle(bahn).overflowX === 'auto';

  const platz = () => plaetze.find((p) => p.dataset.platz === state.sorte) || plaetze[0];
  // Startseite: die Größe, die gerade auf dem Brett steht. Nach einem Tipp auf „Klein“ ist das noch „gross“, bis die kleinen Becher da sind.
  const bild = () => (seite ? bilder.find((b) => b.dataset.groesse === state.groesse) || bilder[0] : platz().querySelector(`[data-groesse="${root.dataset.groesse || state.groesse}"]`));
  const preis = () => SORTE[state.sorte][state.eis][state.groesse === 'klein' ? 0 : 1];

  /* -------------------------------------------------------------- Becher nachladen
     Mit der Seite kommt nur der Becher, der zu sehen ist. Den Rest holt die Bühne, sobald die Seite steht, oder sofort,
     wenn jemand vorher wählt. So teilt sich das erste Bild die Leitung mit niemandem. */
  const holen = (img) => {
    if (!img) return Promise.resolve();
    if (img.dataset.src) {
      if (img.dataset.srcset) img.srcset = img.dataset.srcset;
      img.src = img.dataset.src;
      img.removeAttribute('data-src'); img.removeAttribute('data-srcset');
    }
    img.loading = 'eager';
    if (img.complete && img.naturalWidth) return Promise.resolve();
    return new Promise((res) => {
      img.addEventListener('load', res, { once: true });
      img.addEventListener('error', res, { once: true });
      setTimeout(res, 3000); // nie auf ein Bild warten, das nicht kommt
    });
  };
  const vorladen = (beide) => {
    // Alle Sorten in der gewählten Größe, immer zwei zugleich. Die andere Größe nur vom gewählten Becher, von allen erst, wenn jemand nach
    // dem Schalter greift: Die meisten tippen nie auf „Klein“, das spart ihnen rund 300 KB. Wer Daten spart, lädt nur, was er auswählt.
    if (navigator.connection && navigator.connection.saveData) return;
    const rang = (b) => (b.dataset.groesse === state.groesse ? 0 : 1);
    const liste = (seite ? bilder : $$('.platz__bild')).filter((b) => beide === true || seite || !rang(b) || b.closest('[data-platz]') === platz()).sort((a, b) => rang(a) - rang(b));
    const weiter = () => { const img = liste.shift(); if (img) holen(img).then(weiter); };
    weiter(); weiter();
  };

  /* -------------------------------------------------------------- Kopf färbt sich mit der Sorte */
  const kopfFarbe = () => {
    const s = SORTE[state.sorte];
    const tinte = s.schrift === 'creme' ? '#F7EFDF' : '#10241B';
    document.documentElement.style.setProperty('--kopf-tinte', tinte);
    document.documentElement.style.setProperty('--kopf-grund', s.grund);
    // Mix: auch die Kopfleiste ist halb Original, halb Pistazie
    document.documentElement.style.setProperty('--kopf-flaeche', state.sorte === 'mix' ? 'linear-gradient(90deg, var(--f-original) 50%, var(--f-pistazie) 50%)' : 'var(--grund)');
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = s.grund;
  };

  /* -------------------------------------------------------------- Preis */
  const zeigePreis = (animiert) => {
    const text = HY.d().price(preis());
    for (const out of preisOuts) {
      if (out.textContent === text) continue;
      out.textContent = text;
      if (animiert && gs()) gsap.fromTo(out, { yPercent: 45, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.45, ease: 'expo.out' });
    }
  };

  /* -------------------------------------------------------------- Titel passt sich der Breite an
     Die Breite des Worts in em messen, die Größe rechnet das CSS daraus. Handy: „Warm“ allein, sonst beide Wörter in einer Zeile.
     Auf den Sortenseiten erledigt das app.js (data-passend). */
  const titel = $('.buehne__titel');
  const fit = () => {
    if (!titel || seite) return;
    const [eins, zwei] = $$('.zeile', titel);
    const em = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width / parseFloat(getComputedStyle(el).fontSize); };
    for (let i = 0; i < 2; i++) titel.style.setProperty('--em', (wischbar() ? em(eins) : em(eins) + em(zwei) + 0.2).toFixed(3));
  };

  /* -------------------------------------------------------------- Dampf */
  const dampfCanvas = $('[data-dampf]');
  const Dampf = (() => {
    if (!dampfCanvas) return null;
    const ctx = dampfCanvas.getContext('2d');
    const sprite = document.createElement('canvas'); sprite.width = sprite.height = 128;
    const sc = sprite.getContext('2d');
    const g = sc.createRadialGradient(64, 64, 0, 64, 64, 64); // taste-skill-ignore: weicher Dampf auf Canvas, kein Flächenverlauf
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.45, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    sc.fillStyle = g; sc.fillRect(0, 0, 128, 128);
    let W = 0; let H = 0; let dpr = 1; let parts = []; let acc = 0;
    const resize = () => { const r = dampfCanvas.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, phoneMq.matches ? 1.5 : 2); W = r.width; H = r.height; dampfCanvas.width = Math.round(W * dpr); dampfCanvas.height = Math.round(H * dpr); };
    const quelle = () => {
      const img = bild(); if (!img) return null;
      const c = dampfCanvas.getBoundingClientRect(); const r = img.getBoundingClientRect();
      const m = (SORTE[state.sorte].mass || {})[state.groesse] || { top: 0.03, rim: 0.15 };
      return { x: r.left - c.left + r.width / 2, y: r.top - c.top + r.height * (m.top + (m.rim - m.top) * 0.55), w: r.width };
    };
    const dunkel = () => SORTE[state.sorte].schrift === 'creme';
    return {
      resize,
      tick(dt, now) {
        if (!W) resize();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
        const q = quelle(); if (!q) return;
        acc += dt;
        const every = phoneMq.matches ? 0.07 : 0.045;
        while (acc > every) {
          acc -= every;
          const s = q.w / 420;
          parts.push({ x: q.x + (Math.random() - 0.5) * q.w * 0.42, y: q.y + Math.random() * 6, vx: (Math.random() - 0.5) * 8, vy: -(42 + Math.random() * 36) * Math.max(0.7, s),
            r0: (5 + Math.random() * 9) * Math.max(0.7, s), life: 2.4 + Math.random() * 1.6, born: now, ph: Math.random() * 6.28 });
        }
        const peak = dunkel() ? 0.17 : 0.12;
        parts = parts.filter((p) => {
          const a = (now - p.born) / p.life; if (a >= 1) return false;
          p.x += (p.vx + Math.sin(now * 1.6 + p.ph) * (6 + a * 26)) * dt; p.y += p.vy * dt; p.vy *= 0.996;
          const r = p.r0 * (1 + a * 3.4);
          const fade = a < 0.15 ? a / 0.15 : 1 - (a - 0.15) / 0.85;
          ctx.globalAlpha = Math.pow(Math.max(0, fade), 1.2) * peak;
          ctx.drawImage(sprite, p.x - r * 0.8, p.y - r * 1.4, r * 1.6, r * 2.8);
          return true;
        });
        ctx.globalAlpha = 1;
      },
      clear() { parts = []; if (W) ctx.clearRect(0, 0, dampfCanvas.width, dampfCanvas.height); },
    };
  })();

  /* -------------------------------------------------------------- Zutaten: echte Stücke aus den Fotos */
  const zCanvas = $('[data-zutaten]');
  const Zutaten = (() => {
    if (!zCanvas || !D.zutaten) return null;
    const ctx = zCanvas.getContext('2d');
    let W = 0; let H = 0; let dpr = 1; let parts = []; const cache = {};
    const canBlur = 'filter' in ctx;
    const resize = () => { const r = zCanvas.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, phoneMq.matches ? 1.5 : 2); W = r.width; H = r.height; zCanvas.width = Math.round(W * dpr); zCanvas.height = Math.round(H * dpr); };
    const blurred = (img, px) => {
      if (!px || !canBlur) return img;
      const pad = Math.ceil(px * 3); const c = document.createElement('canvas'); c.width = img.naturalWidth + pad * 2; c.height = img.naturalHeight + pad * 2;
      const x = c.getContext('2d'); x.filter = `blur(${px}px)`; x.drawImage(img, pad, pad); c.pad = pad; return c;
    };
    const load = (kind) => {
      if (cache[kind]) return cache[kind];
      cache[kind] = Promise.all((D.zutaten[kind] || []).map((z) => new Promise((res) => {
        const img = new Image(); img.decoding = 'async'; img.src = `${ROOT}assets/img/zutaten/${z.file}`;
        img.onload = () => res({ img, w: img.naturalWidth, h: img.naturalHeight, v: [img, blurred(img, 2.5), blurred(img, 7)] }); img.onerror = () => res(null);
      }))).then((a) => a.filter(Boolean));
      return cache[kind];
    };
    const mitte = () => {
      const f = seite ? $('[data-becherfeld]') : bild(); if (!f) return { x: W * 0.7, y: H * 0.42 };
      const c = zCanvas.getBoundingClientRect(); const r = f.getBoundingClientRect();
      return { x: r.left - c.left + r.width / 2, y: r.top - c.top + r.height * 0.45, rx: r.width, ry: r.height };
    };
    const SIZE = { pistachios: 74, crumbs: 34, lotus: 38 };
    // Flächen der großen Wörter und der Texte, in Leinwand-Koordinaten
    let sperre = [];
    const sperren = () => {
      const c = zCanvas.getBoundingClientRect();
      sperre = [...root.querySelectorAll('.zeile, .status, .buehne__text, .buehne__wahl')].map((el) => {
        const r = el.getBoundingClientRect(); return { l: r.left - c.left - 14, r: r.right - c.left + 14, t: r.top - c.top - 10, b: r.bottom - c.top + 10 };
      });
    };
    const frei = (x, y, rad) => !sperre.some((q) => x + rad > q.l && x - rad < q.r && y + rad > q.t && y - rad < q.b);
    let token = 0;
    const spawn = async (slug, now) => {
      const my = ++token;
      const kinds = (SORTE[slug].zutat || '').split(',').filter(Boolean);
      if (!kinds.length) return;
      const sets = await Promise.all(kinds.map(load));
      if (my !== token) return;
      if (!W) resize(); // liegen die Bilder schon im Zwischenspeicher, kommt das hier vor dem ersten tick()
      const m = mitte(); const phone = phoneMq.matches; const n = phone ? 9 : 16; const k = phone ? 0.72 : 1;
      sperren();
      for (let i = 0; i < n; i++) {
        const ki = kinds.length > 1 && Math.random() < 0.3 ? 1 : 0; const set = sets[ki]; if (!set || !set.length) continue;
        const sp = set[Math.floor(Math.random() * set.length)];
        const u = Math.random(); const z = u < 0.3 ? 0.55 + Math.random() * 0.25 : u < 0.75 ? 0.85 + Math.random() * 0.25 : 1.2 + Math.random() * 0.3;
        const ang = Math.random() * Math.PI * 2;
        const dist = 0.62 + Math.random() * 0.75 * (z > 1.15 ? 1.35 : 1);
        const base = SIZE[kinds[ki]] * k * z;
        const oben = (document.querySelector('.kopf') || { offsetHeight: 80 }).offsetHeight + 24;
        // nie hinter die großen Wörter: Plätze in deren Fläche werden neu gewürfelt
        let hx = 0; let hy = 0;
        for (let tries = 0; tries < 12; tries++) {
          const an = tries ? Math.random() * Math.PI * 2 : ang; const di = tries ? 0.62 + Math.random() * 0.8 : dist;
          hx = m.x + Math.cos(an) * (m.rx || W * 0.3) * 0.5 * di; hy = m.y + Math.sin(an) * (m.ry || H * 0.5) * 0.48 * di;
          if (!frei(hx, hy, base * 0.6)) continue;
          break;
        }
        parts.push({ sp, z, hx: Math.max(-20, Math.min(W + 20, hx)), hy: Math.max(oben, Math.min(H + 20, hy)), sx: m.x, sy: m.y,
          s: base / Math.max(sp.w, sp.h), rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.5, amp: 5 + Math.random() * 10,
          sp1: 0.35 + Math.random() * 0.5, ph: Math.random() * 6.28, born: now + i * 0.045, dying: 0 });
      }
    };
    const ease = (t) => 1 - Math.pow(1 - t, 4);
    return {
      resize,
      wechsel(slug, now) {
        for (const p of parts) if (!p.dying) p.dying = now;
        spawn(slug, now + (reduce.matches ? 0 : 0.35));
      },
      tick(dt, now, mx, my) {
        if (!W) resize();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
        const m = mitte();
        parts = parts.filter((p) => !(p.dying && now - p.dying > 0.75));
        parts.sort((a, b) => a.z - b.z);
        for (const p of parts) {
          if (now < p.born) continue;
          const a = Math.min(1, (now - p.born) / 1.15); const e = ease(a);
          const still = reduce.matches;
          let x = p.sx + (p.hx - p.sx) * e + (still ? 0 : Math.sin(now * p.sp1 + p.ph) * p.amp * 0.6) + mx * p.z * 16;
          let y = p.sy + (p.hy - p.sy) * e + (still ? 0 : Math.cos(now * p.sp1 * 0.8 + p.ph) * p.amp) + my * p.z * 10;
          let s = p.s * (0.25 + 0.75 * e); let alpha = Math.min(1, a * 2.2); let lvl = p.z < 0.78 ? 1 : p.z > 1.22 ? 2 : 0;
          if (p.dying) {
            const d = ease(Math.min(1, (now - p.dying) / 0.75));
            const dx = x - m.x; const dy = y - m.y; const len = Math.hypot(dx, dy) || 1;
            x += (dx / len) * d * 180 * p.z; y += (dy / len) * d * 140 * p.z; s *= 1 + d * 1.1; alpha *= 1 - d; lvl = 2;
          }
          if (!still) p.rot += p.vr * dt;
          const v = p.sp.v[lvl]; const pad = v.pad || 0;
          ctx.globalAlpha = alpha * (p.z < 0.78 ? 0.8 : 1);
          ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.scale(s, s);
          ctx.drawImage(v, -p.sp.w / 2 - pad, -p.sp.h / 2 - pad);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      },
    };
  })();

  /* -------------------------------------------------------------- Farbflut
     Die neue Sorte malt das Plakat vom Becher aus neu: ein Kreis in ihrer Farbe wächst, bis er alles bedeckt.
     Die Bühne hält so lange die alte Farbe. Ohne GSAP oder bei „weniger Bewegung“ wechselt die Farbe sofort. */
  const flut = $('[data-flut]');
  let flutTw = null;
  const flutFertig = () => { if (flutTw) flutTw.progress(1); return getComputedStyle(wand).backgroundColor; };
  /* Wo der gewählte Becher steht, wenn alles zur Ruhe gekommen ist: auf dem Handy in der Mitte, sonst auf seinem Platz in der Reihe */
  const becherMitte = (b) => {
    const h = bild().offsetHeight || b.height * 0.6; const y = Math.round(b.height - h * 0.45);
    if (wischbar()) return { x: Math.round(b.width / 2), y };
    const p = platz(); const r = bahn.getBoundingClientRect(); return { x: Math.round(r.left - b.left + p.offsetLeft + p.offsetWidth / 2), y };
  };
  const malen = (altFarbe) => {
    const mix = state.sorte === 'mix'; // zwei Farben: die Flut trägt beide, danach übernimmt .buehne__halb die rechte Hälfte
    if (!flut || !gs()) {
      if (!seite) root.style.setProperty('--schnitt', `${becherMitte(wand.getBoundingClientRect()).x}px`);
      root.classList.toggle('hat-halb', mix); kopfFarbe(); return;
    }
    const b = wand.getBoundingClientRect(); const { x, y } = becherMitte(b);
    const r = Math.ceil(Math.hypot(Math.max(x, b.width - x), Math.max(y, b.height - y))) + 4;
    root.style.setProperty('--schnitt', `${x}px`); // Mix: die Farbgrenze läuft genau durch den Becher
    wand.style.backgroundColor = altFarbe;
    flut.style.backgroundColor = SORTE[state.sorte].grund;
    flut.classList.toggle('is-mix', mix);
    flutTw = gsap.fromTo(flut, { clipPath: `circle(0px at ${x}px ${y}px)` }, {
      clipPath: `circle(${r}px at ${x}px ${y}px)`, duration: 1, ease: 'power3.inOut',
      onComplete: () => { root.classList.toggle('hat-halb', mix); wand.style.backgroundColor = ''; flut.style.backgroundColor = ''; flut.classList.remove('is-mix'); gsap.set(flut, { clearProps: 'clipPath' }); flutTw = null; },
    });
    gsap.delayedCall(0.42, kopfFarbe); // die Kopfleiste färbt sich, wenn die Flut oben ankommt
  };

  /* -------------------------------------------------------------- Becher tauschen (Zoom und Unschärfe wie in Vorlage 06)
     Der alte geht sofort, der neue kommt, sobald sein Bild da ist. Unsichtbare Becher sind für Screenreader stumm. */
  let clock = performance.now() / 1000;
  const tausch = (alt, neu, raus, rein) => {
    if (alt === neu) return;
    alt.setAttribute('aria-hidden', 'true');
    neu.removeAttribute('aria-hidden');
    if (gs()) { gsap.killTweensOf([alt, neu]); raus(alt); } else alt.classList.remove('is-aktiv');
    holen(neu).then(() => {
      if (bild() !== neu) return; // inzwischen weitergewählt
      neu.classList.add('is-aktiv');
      if (gs()) rein(neu);
    });
  };
  const weg = (el, vars) => gsap.to(el, { ...vars, onComplete: () => { el.classList.remove('is-aktiv'); gsap.set(el, { clearProps: 'transform,opacity,filter' }); } });

  /* -------------------------------------------------------------- Die Reihe auf der Theke
     Handy: Der Becher, der beim Wischen der Mitte am nächsten ist, wird gewählt. Rollt die Reihe nach einem Tipp von selbst los,
     zählen die Becher unterwegs nicht mit. */
  let unterwegs = '';
  const zurMitte = (weich) => {
    if (!wischbar()) return;
    const p = platz(); const left = p.offsetLeft - (bahn.clientWidth - p.offsetWidth) / 2;
    if (Math.abs(bahn.scrollLeft - left) < 2) return;
    unterwegs = state.sorte;
    bahn.scrollTo({ left, behavior: weich && !reduce.matches ? 'smooth' : 'instant' });
  };
  if (bahn) {
    let warte = 0;
    const mitteVon = (p) => Math.abs(p.offsetLeft + p.offsetWidth / 2 - bahn.scrollLeft - bahn.clientWidth / 2);
    bahn.addEventListener('scroll', () => {
      if (warte) return;
      warte = requestAnimationFrame(() => {
        warte = 0; if (!wischbar()) return;
        const p = plaetze.reduce((a, b) => (mitteVon(b) < mitteVon(a) ? b : a));
        if (unterwegs) { if (p.dataset.platz === unterwegs && mitteVon(p) < 8) unterwegs = ''; return; }
        wechsel(p.dataset.platz, true);
      });
    }, { passive: true });
    for (const ereignis of ['touchstart', 'wheel', 'scrollend']) bahn.addEventListener(ereignis, () => { unterwegs = ''; }, { passive: true });
  }

  const wechsel = (slug, gewischt) => {
    if (!SORTE[slug] || slug === state.sorte) return;
    const altFarbe = flutFertig();
    state.sorte = slug; root.dataset.sorte = slug;
    holen(bild());
    malen(altFarbe); zeigePreis(true);
    for (const r of $$('input[name="b-sorte"]')) r.checked = r.value === slug;
    if (!gewischt) zurMitte(true);
    if (Zutaten) Zutaten.wechsel(slug, clock);
  };
  const groesse = (g) => {
    if (g === state.groesse) return;
    const alt = bild(); state.groesse = g;
    zeigePreis(true); vorladen();
    if (seite) {
      root.dataset.groesse = g;
      tausch(alt, bild(),
        (el) => weg(el, { opacity: 0, scale: 0.94, duration: 0.25, ease: 'power1.in' }),
        (el) => gsap.fromTo(el, { opacity: 0, scale: g === 'gross' ? 0.86 : 1.12 }, { opacity: 1, scale: 1, duration: 0.7, ease: 'back.out(1.6)', delay: 0.1, clearProps: 'transform' }));
      return;
    }
    // Umgeschaltet wird, sobald die Becher im Blick in der neuen Größe da sind. So steht das Brett nie leer.
    const imBlick = plaetze.filter((p) => { const r = p.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth; });
    Promise.all(imBlick.map((p) => holen(p.querySelector(`[data-groesse="${g}"]`)))).then(() => {
      if (state.groesse !== g || root.dataset.groesse === g) return; // inzwischen zurückgetippt
      root.dataset.groesse = g;
      if (!gs()) return;
      // alle sechs wachsen oder schrumpfen auf dem Brett, der gewählte zuerst
      const i = plaetze.indexOf(platz());
      plaetze.forEach((p, n) => {
        const el = p.querySelector(`[data-groesse="${g}"]`); gsap.killTweensOf(el);
        gsap.fromTo(el, { scale: g === 'gross' ? 0.83 : 1.2, transformOrigin: '50% 100%' }, { scale: 1, duration: 0.7, ease: 'back.out(2)', delay: Math.abs(n - i) * 0.05, clearProps: 'transform' });
      });
    });
  };
  const schalter = $('input[name="b-groesse"]')?.closest('fieldset');
  if (schalter && !seite) for (const ereignis of ['pointerover', 'focusin']) schalter.addEventListener(ereignis, () => vorladen(true), { once: true });

  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'b-sorte') wechsel(t.value);
    else if (t.name === 'b-groesse') groesse(t.value);
    else if (t.name === 'b-eis') { state.eis = t.value; root.dataset.eis = t.value; zeigePreis(true); }
  });

  /* -------------------------------------------------------------- Zeiger: der Becher und die Zutaten folgen leicht */
  let mx = 0; let my = 0; let tmx = 0; let tmy = 0;
  root.addEventListener('pointermove', (e) => {
    if (!fine.matches || reduce.matches) return;
    const r = root.getBoundingClientRect();
    tmx = ((e.clientX - r.left) / r.width - 0.5) * 2; tmy = ((e.clientY - r.top) / r.height - 0.5) * 2;
    root.style.setProperty('--mx', tmx.toFixed(3)); root.style.setProperty('--my', tmy.toFixed(3));
  });

  /* -------------------------------------------------------------- Eine Schleife für Dampf und Zutaten */
  let raf = 0; let last = 0; let sichtbar = true;
  const loop = (t) => {
    const now = t / 1000; const dt = Math.min(0.05, last ? now - last : 0.016); last = now; clock = now;
    mx += (tmx - mx) * 0.06; my += (tmy - my) * 0.06;
    if (Dampf && !reduce.matches) Dampf.tick(dt, now);
    if (Zutaten) Zutaten.tick(dt, now, mx, my);
    raf = requestAnimationFrame(loop);
  };
  const start = () => { if (!raf && sichtbar && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  new IntersectionObserver((es) => { sichtbar = es[0].isIntersecting; if (sichtbar) start(); else stop(); }, { threshold: 0.02 }).observe(root);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  const ro = new ResizeObserver(() => { Dampf && Dampf.resize(); Zutaten && Zutaten.resize(); fit(); zurMitte(false); });
  ro.observe(root);

  /* -------------------------------------------------------------- Start */
  window.HY_BUEHNE = { wahl: () => ({ ...state }) };
  kopfFarbe();
  zeigePreis(false);
  HY.on(() => { zeigePreis(false); requestAnimationFrame(fit); });
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(fit);
  fit();
  const go = () => {
    // Die Zutaten fliegen erst los, wenn Wort und Becher an ihrem Platz stehen: Sie weichen dem Wort aus und brauchen seine Lage
    if (Zutaten) setTimeout(() => Zutaten.wechsel(state.sorte, performance.now() / 1000), reduce.matches ? 0 : 900);
    start();
    (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(vorladen, { timeout: 2000 });
  };
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
})();
