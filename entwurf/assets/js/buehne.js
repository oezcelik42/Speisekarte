/* Helvacı Yakub Efendi · Entwurf 4 · Die Sortenbühne im Startbild (und auf jeder Sortenseite)
   Sorte, Größe und Eis wählen: Der Becher wechselt (grünes Logo klein, braunes Logo groß), der Preis stimmt.
   Dazu steigt Dampf aus der warmen Helva, und bei Pistazie, Lotus und Mix schweben Zutaten aus den Fotos in mehreren Tiefen.
   Ohne Skript: ein Becher, ein Preis, alles lesbar. Bei „weniger Bewegung“: kein Wechsel von selbst, kein Schweben. */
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
  const seite = root.hasAttribute('data-seite');
  const gs = () => window.gsap && !reduce.matches;
  if (window.gsap) root.classList.add('is-gsap');

  const state = { sorte: root.dataset.sorte, groesse: root.dataset.groesse || 'gross', eis: root.dataset.eis || 'mit' };
  const reihe = seite ? [state.sorte] : $$('input[name="b-sorte"]').map((i) => i.value);
  const bilder = $$('.becher__bild');
  const preisOuts = $$('[data-preis]');

  const bild = () => bilder.find((b) => (!b.dataset.sorte || b.dataset.sorte === state.sorte) && (!b.dataset.groesse || b.dataset.groesse === state.groesse))
    || bilder[0];
  const preis = () => SORTE[state.sorte][state.eis][state.groesse === 'klein' ? 0 : 1];

  /* -------------------------------------------------------------- Becher nachladen
     Mit der Seite kommt nur der Becher, der zu sehen ist. Die anderen holt die Bühne, sobald die Seite steht,
     oder sofort, wenn jemand vorher wählt. So teilt sich das erste Bild die Leitung mit niemandem. */
  const holen = (img) => {
    if (!img) return Promise.resolve();
    if (img.dataset.src) {
      if (img.dataset.srcset) img.srcset = img.dataset.srcset;
      img.src = img.dataset.src;
      img.removeAttribute('data-src'); img.removeAttribute('data-srcset');
    }
    if (img.complete && img.naturalWidth) return Promise.resolve();
    return new Promise((res) => {
      img.addEventListener('load', res, { once: true });
      img.addEventListener('error', res, { once: true });
      setTimeout(res, 3000); // nie auf ein Bild warten, das nicht kommt
    });
  };
  const vorladen = () => {
    // alle Sorten in der gewählten Größe, in der Reihenfolge des Wechsels, danach die andere Größe der jetzigen Sorte;
    // immer zwei zugleich. Wer Daten spart, lädt nur, was er auswählt.
    if (navigator.connection && navigator.connection.saveData) return;
    const i = reihe.indexOf(state.sorte); const folge = reihe.slice(i + 1).concat(reihe.slice(0, i + 1));
    const rang = (b) => (b.dataset.groesse === state.groesse ? 0 : 100) + Math.max(0, folge.indexOf(b.dataset.sorte));
    const liste = bilder.filter((b) => b.dataset.src && (b.dataset.groesse === state.groesse || b.dataset.sorte === state.sorte)).sort((a, b) => rang(a) - rang(b));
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
     Zwei Durchgänge genügen nicht immer: Fraunces zeichnet kleinere Grade breiter, deshalb wird nachgemessen. */
  const titel = $('.buehne__titel');
  const deskMq = matchMedia('(min-width: 1024px)');
  const stapelMq = matchMedia('(max-width: 767px), (orientation: portrait)'); // Sortenseite: Name, Becher und Text untereinander
  const fit = () => {
    if (!titel) return;
    const feld = $('[data-becherfeld]');
    const zeilen = $$('.zeile', titel);
    const gross = bilder.find((b) => b.dataset.groesse === 'gross'); const breit = gross ? gross.offsetWidth : 0;
    let messen; let platz = titel.clientWidth;
    if (seite) {
      // Sortenseite: das längste Wort des Namens passt in die Spalte und endet vor dem Becher
      messen = () => {
        const z = zeilen[0]; const probe = document.createElement('span');
        probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;left:0;top:0'; z.appendChild(probe);
        let max = 0; for (const w of z.firstChild.textContent.trim().split(/\s+/)) { probe.textContent = w; max = Math.max(max, probe.offsetWidth); }
        probe.remove(); return max;
      };
      if (feld && !stapelMq.matches) platz = Math.min(platz, feld.offsetLeft + feld.offsetWidth / 2 - breit * 0.52 - 24 - titel.offsetLeft);
    } else if (deskMq.matches) {
      // eine Reihe: Wort, Becher, Wort. Links und rechts vom Becher bleibt Luft (auf Worthöhe misst er 94 % seiner Bildbreite).
      messen = () => zeilen.reduce((acc, z) => acc + z.scrollWidth, 0);
      platz -= Math.max(Math.min(platz * 0.34, 560) + 48, breit * 0.94 + 56);
    } else messen = () => Math.max(...zeilen.map((z) => z.scrollWidth));
    let f = 1;
    for (let i = 0; i < 4; i++) {
      titel.style.setProperty('--fit', f.toFixed(3));
      const ist = messen();
      if (ist <= platz) break;
      f *= (platz / ist) * 0.995;
    }
    // Startseite: Bei Mix verläuft die Farbgrenze genau durch die Mitte des Bechers
    if (feld && !seite) root.style.setProperty('--schnitt', `${Math.round(feld.offsetLeft + feld.offsetWidth / 2)}px`);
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
      const f = $('[data-becherfeld]'); if (!f) return { x: W * 0.7, y: H * 0.42 };
      const c = zCanvas.getBoundingClientRect(); const r = f.getBoundingClientRect();
      return { x: r.left - c.left + r.width / 2, y: r.top - c.top + r.height * 0.45, rx: r.width, ry: r.height };
    };
    const SIZE = { pistachios: 74, crumbs: 34, lotus: 38 };
    // Flächen der großen Wörter und der Texte, in Leinwand-Koordinaten
    let sperre = [];
    const sperren = () => {
      const c = zCanvas.getBoundingClientRect();
      sperre = [...root.querySelectorAll('.zeile, .buehne__text, .buehne__wahl, .buehne__sorten, .rund--ring')].map((el) => {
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
  const flutFertig = () => { if (flutTw) flutTw.progress(1); return getComputedStyle(root).backgroundColor; };
  const malen = (altFarbe) => {
    const mix = state.sorte === 'mix'; // zwei Farben: die Flut trägt beide, danach übernimmt .buehne__halb die rechte Hälfte
    if (!flut || !gs()) { root.classList.toggle('hat-halb', mix); kopfFarbe(); return; }
    const b = root.getBoundingClientRect(); const c = ($('[data-becherfeld]') || root).getBoundingClientRect();
    const x = Math.round(c.left - b.left + c.width / 2); const y = Math.round(c.top - b.top + c.height * 0.55);
    const r = Math.ceil(Math.hypot(Math.max(x, b.width - x), Math.max(y, b.height - y))) + 4;
    root.style.backgroundColor = altFarbe;
    flut.style.backgroundColor = SORTE[state.sorte].grund;
    flut.classList.toggle('is-mix', mix);
    flutTw = gsap.fromTo(flut, { clipPath: `circle(0px at ${x}px ${y}px)` }, {
      clipPath: `circle(${r}px at ${x}px ${y}px)`, duration: 1, ease: 'power3.inOut',
      onComplete: () => { root.classList.toggle('hat-halb', mix); root.style.backgroundColor = ''; flut.style.backgroundColor = ''; flut.classList.remove('is-mix'); gsap.set(flut, { clearProps: 'clipPath' }); flutTw = null; },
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
  // Handy: die Sorten stehen in einer Reihe zum Wischen, die gewählte rückt in die Mitte
  const leiste = $('[data-leiste]');
  const zeigeChip = () => {
    const chip = leiste && leiste.scrollWidth > leiste.clientWidth + 2 && leiste.querySelector('.chip:has(input:checked)');
    if (chip) leiste.scrollTo({ left: chip.offsetLeft - (leiste.clientWidth - chip.offsetWidth) / 2, behavior: reduce.matches ? 'auto' : 'smooth' });
  };
  const weg = (el, vars) => gsap.to(el, { ...vars, onComplete: () => { el.classList.remove('is-aktiv'); gsap.set(el, { clearProps: 'transform,opacity,filter' }); } });
  const wechsel = (slug, vonHand) => {
    if (!SORTE[slug] || slug === state.sorte) return;
    const altFarbe = flutFertig();
    const alt = bild();
    state.sorte = slug; root.dataset.sorte = slug;
    const neu = bild();
    malen(altFarbe); zeigePreis(true);
    for (const r of $$('input[name="b-sorte"]')) r.checked = r.value === slug;
    zeigeChip();
    tausch(alt, neu,
      (el) => weg(el, { scale: 1.3, y: -36, opacity: 0, filter: 'blur(18px)', duration: 0.55, ease: 'power2.in' }),
      (el) => gsap.fromTo(el, { scale: 0.78, y: 46, rotate: -8, opacity: 0, filter: 'blur(16px)' },
        { scale: 1, y: 0, rotate: 0, opacity: 1, filter: 'blur(0px)', duration: 1.05, ease: 'expo.out', delay: 0.22, clearProps: 'filter,transform' }));
    if (Zutaten) Zutaten.wechsel(slug, clock);
    if (vonHand) stopAuto(true);
  };
  const groesse = (g) => {
    if (g === state.groesse) return;
    const alt = bild(); state.groesse = g; root.dataset.groesse = g; const neu = bild();
    zeigePreis(true); vorladen();
    tausch(alt, neu,
      (el) => weg(el, { opacity: 0, scale: 0.94, duration: 0.25, ease: 'power1.in' }),
      (el) => gsap.fromTo(el, { opacity: 0, scale: g === 'gross' ? 0.86 : 1.12 }, { opacity: 1, scale: 1, duration: 0.7, ease: 'back.out(1.6)', delay: 0.1, clearProps: 'transform' }));
  };

  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'b-sorte') wechsel(t.value, true);
    else if (t.name === 'b-groesse') { groesse(t.value); stopAuto(true); }
    else if (t.name === 'b-eis') { state.eis = t.value; root.dataset.eis = t.value; zeigePreis(true); stopAuto(true); }
  });

  /* -------------------------------------------------------------- Wechsel von selbst, mit Pause */
  const pauseBtn = $('[data-pause]');
  let timer = 0; let userPause = false; let hover = false; let sichtbar = true;
  const laeuft = () => !seite && reihe.length > 1 && !reduce.matches && !userPause && !hover && sichtbar && !document.hidden;
  const next = (d = 1) => { const i = reihe.indexOf(state.sorte); wechsel(reihe[(i + d + reihe.length) % reihe.length], false); };
  // Der Ring um den Pause-Knopf läuft in der Zeit bis zur nächsten Sorte einmal herum
  const DAUER = 6500;
  if (pauseBtn) pauseBtn.style.setProperty('--dauer', `${DAUER}ms`);
  const plan = () => {
    clearTimeout(timer);
    const an = laeuft();
    if (pauseBtn) { pauseBtn.classList.remove('is-laeuft'); if (an) { void pauseBtn.offsetWidth; pauseBtn.classList.add('is-laeuft'); } }
    if (an) timer = setTimeout(() => { next(1); plan(); }, DAUER);
  };
  const setPauseBtn = () => {
    if (!pauseBtn) return;
    const paused = userPause || reduce.matches;
    pauseBtn.setAttribute('aria-pressed', String(paused));
    pauseBtn.setAttribute('aria-label', HY.t(paused ? 'hero.play' : 'hero.pause'));
    pauseBtn.dataset.i18nAttr = `aria-label:${paused ? 'hero.play' : 'hero.pause'}`;
  };
  function stopAuto(dauerhaft) { if (dauerhaft) userPause = true; setPauseBtn(); plan(); }
  if (pauseBtn) pauseBtn.addEventListener('click', () => { userPause = !userPause; setPauseBtn(); plan(); });
  root.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hover = true; plan(); } });
  root.addEventListener('pointerleave', () => { hover = false; plan(); });
  root.addEventListener('focusin', () => { hover = true; plan(); });
  root.addEventListener('focusout', () => { hover = false; plan(); });
  document.addEventListener('visibilitychange', plan);
  // Wer die Sorten mit dem Finger verschiebt, sucht selbst aus: dann soll der Wechsel nicht dazwischenfunken
  if (leiste) leiste.addEventListener('scroll', () => { if (leiste.dataset.finger) stopAuto(true); }, { passive: true });
  if (leiste) for (const [ereignis, an] of [['touchstart', '1'], ['touchend', ''], ['touchcancel', '']]) leiste.addEventListener(ereignis, () => { leiste.dataset.finger = an; }, { passive: true });

  /* -------------------------------------------------------------- Zeiger: der Becher und die Zutaten folgen leicht */
  let mx = 0; let my = 0; let tmx = 0; let tmy = 0;
  root.addEventListener('pointermove', (e) => {
    if (!fine.matches || reduce.matches) return;
    const r = root.getBoundingClientRect();
    tmx = ((e.clientX - r.left) / r.width - 0.5) * 2; tmy = ((e.clientY - r.top) / r.height - 0.5) * 2;
    root.style.setProperty('--mx', tmx.toFixed(3)); root.style.setProperty('--my', tmy.toFixed(3));
  });

  /* -------------------------------------------------------------- Eine Schleife für Dampf und Zutaten */
  let raf = 0; let last = 0;
  const loop = (t) => {
    const now = t / 1000; const dt = Math.min(0.05, last ? now - last : 0.016); last = now; clock = now;
    mx += (tmx - mx) * 0.06; my += (tmy - my) * 0.06;
    if (Dampf && !reduce.matches) Dampf.tick(dt, now);
    if (Zutaten) Zutaten.tick(dt, now, mx, my);
    raf = requestAnimationFrame(loop);
  };
  const start = () => { if (!raf && sichtbar && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  new IntersectionObserver((es) => { sichtbar = es[0].isIntersecting; if (sichtbar) start(); else stop(); plan(); }, { threshold: 0.02 }).observe(root);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  const ro = new ResizeObserver(() => { Dampf && Dampf.resize(); Zutaten && Zutaten.resize(); fit(); });
  ro.observe(root);

  /* -------------------------------------------------------------- Start */
  window.HY_BUEHNE = { wahl: () => ({ ...state }) };
  kopfFarbe();
  zeigePreis(false);
  setPauseBtn();
  HY.on(() => { zeigePreis(false); setPauseBtn(); requestAnimationFrame(fit); });
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(fit);
  fit();
  const go = () => {
    if (Zutaten) Zutaten.wechsel(state.sorte, performance.now() / 1000);
    start(); plan();
    (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(vorladen, { timeout: 2000 });
  };
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
})();
