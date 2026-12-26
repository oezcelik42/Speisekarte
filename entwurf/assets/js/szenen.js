/* Helvacı Yakub Efendi · Entwurf 4 · Szenen auf der Bühne des Taste Skills (assets/scenes/stage.js)
   becher   So kommt sie in den Becher: Der aufgeschnittene Becher füllt sich, hinter ihm steigt je Schritt eine neue Farbe hoch
   bahn     Sechs Sorten: Die Farbtafeln ziehen beim Scrollen nach links, die Draufsichten rollen auf dem Brett mit (Vorlage 05)
   fenster  Mehr als Helva: Ein Kreis öffnet sich langsam zum ganzen Bild (Vorlage 05, „das Loch“)
   Alles hängt am Scrollen, nichts läuft von selbst. Ohne Skript und bei weniger Bewegung zeigen alle ihre fertige Komposition. */
(() => {
  'use strict';
  if (!window.Stage) return;
  window.Scenes = window.Scenes || {};

  /* ---------------------------------------------------------------- Der Becher füllt sich
     Anteile der gehaltenen Strecke: Ab „ab“ gilt der Schritt (Satz, Farbe), zu „ziel“ springt sein Knopf auf dem Brett. */
  const STUFEN = [{ ab: 0, ziel: 0.155 }, { ab: 0.215, ziel: 0.405 }, { ab: 0.455, ziel: 0.622 }, { ab: 0.675, ziel: 0.785 }, { ab: 0.835, ziel: 0.97 }];
  const fuellen = (phone) => (tl, { root, q }) => {
    const lage = Object.fromEntries(q('[data-lage]').map((el) => [el.dataset.lage, el]));
    const waende = q('[data-wand]'); const stapel = q('.stapel')[0]; const tee = q('[data-tee]')[0];
    const steigt = (i, p) => tl.fromTo(waende[i], { yPercent: 100, y: 64 }, { yPercent: 0, y: 0, duration: 0.1, ease: 'sine.inOut' }, p);

    // Eis: fällt in den leeren Becher und federt einmal nach
    tl.fromTo(lage.eis, { yPercent: -210, scaleX: 0.96, scaleY: 1.05, transformOrigin: '50% 100%' }, { yPercent: 0, scaleX: 1, scaleY: 1, duration: 0.09, ease: 'power2.in' }, 0.03)
      .to(lage.eis, { scaleX: 1.05, scaleY: 0.92, duration: 0.018, ease: 'power1.out' }, 0.12)
      .to(lage.eis, { scaleX: 1, scaleY: 1, duration: 0.03, ease: 'sine.inOut' }, 0.138);

    // Brösel fallen von oben in den Becher, bis zur Höhe „ziel“. Die Streuung ist gerechnet, damit sie bei jedem Aufruf gleich fällt.
    const regen = (ab, breite, ziel) => q('[data-broesel]').forEach((el, i) => {
      const x = Math.sin(i * 12.9898 + ab * 40) * 43758.5453; const u = x - Math.floor(x); const v = ((i * 7) % 18) / 18; const p = ab + v * 0.1;
      tl.fromTo(el, { xPercent: -50, x: () => (u - 0.5) * stapel.offsetWidth * breite, y: () => -stapel.offsetHeight * (0.75 + u * 0.3), rotate: u * 300, opacity: 0 },
        { y: () => stapel.offsetHeight * ziel(v), rotate: u * 300 + 220, duration: 0.07, ease: 'power1.in', immediateRender: false }, p)
        .to(el, { opacity: 1, duration: 0.012 }, p)
        .to(el, { opacity: 0, duration: 0.012 }, p + 0.066);
    });

    // Helva: steigt im Becher hoch, die Oberfläche fährt mit. Bogen und Breite rechnen aus dem Stand, so passen vorn und oben immer zusammen.
    steigt(1, 0.17);
    const masse = q('[data-masse]')[0]; const spiegel = q('[data-spiegel]')[0]; let hoch = 0;
    const BOGEN = Array.from({ length: 17 }, (_, i) => -Math.cos(i / 16 * Math.PI));
    const stand = { get hoch() { return hoch; }, set hoch(v) {
      hoch = v; const tief = 0.92 * (1 - v); const s = 1 - 0.28 * tief; const pz = (n) => `${(n * 100).toFixed(2)}%`;
      spiegel.style.transform = `translate3d(0, ${pz(tief)}, 0) scaleX(${s.toFixed(4)})`;
      masse.style.clipPath = v >= 1 ? 'none' : `polygon(0% ${pz(0.186 + tief)}, ${BOGEN.map((k) => `${pz(0.4985 + 0.47 * s * k)} ${pz(0.186 + tief + 0.098 * Math.sqrt(Math.max(0, 1 - k * k)))}`).join(', ')}, 100% ${pz(0.186 + tief)}, 100% 101%, 0% 101%)`;
    } };
    tl.fromTo(stand, { hoch: 0 }, { hoch: 1, duration: 0.17, ease: 'sine.inOut' }, 0.225);
    regen(0.2, 0.6, (v) => 0.62 - v * 0.4);

    // Topping: Brösel regnen, aus ihnen wächst der Berg
    steigt(2, 0.41);
    regen(0.45, 0.78, (v) => 0.07 + v * 0.05);
    tl.fromTo(lage.berg, { clipPath: 'inset(0% 0% 100% 0%)', yPercent: 34, scale: 0.86, transformOrigin: '50% 100%' },
      { clipPath: 'inset(0% 0% 0% 0%)', yPercent: 0, scale: 1, duration: 0.11, ease: 'power1.out' }, 0.5);

    // Löffel: senkrecht von oben hinein, der Becher gibt kurz nach
    steigt(3, 0.63);
    tl.fromTo(lage.loeffel, { yPercent: -190, rotate: 9, opacity: 0 }, { yPercent: 0, rotate: 0, duration: 0.09, ease: 'power2.in' }, 0.67)
      .to(lage.loeffel, { opacity: 1, duration: 0.015 }, 0.67)
      .to(stapel, { y: 5, duration: 0.012, ease: 'power1.out' }, 0.757)
      .to(stapel, { y: 0, duration: 0.02, ease: 'sine.inOut' }, 0.769);

    // Çay: Der Becher schließt sich und macht Platz, das Glas rückt daneben
    steigt(4, 0.79);
    tl.fromTo(lage.wand, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.07, ease: 'sine.inOut' }, 0.79)
      .fromTo(stapel, { xPercent: 0, scale: 1, transformOrigin: '50% 100%' }, { xPercent: phone ? -17 : -14, scale: phone ? 0.84 : 0.94, duration: 0.09, ease: 'power2.inOut' }, 0.84)
      .fromTo(tee, { x: () => innerWidth * (phone ? 0.6 : 0.5), rotate: 5, transformOrigin: '50% 100%' }, { x: 0, rotate: 0, duration: 0.1, ease: 'power2.out' }, 0.85);

    // Schritt, Farbe und Sprungmarke folgen dem Stand der Zeitleiste
    const marken = q('[data-zu-stufe]'); let jetzt = 0;
    const melde = () => {
      const p = tl.progress(); let n = 0; STUFEN.forEach((s, i) => { if (p >= s.ab) n = i; });
      if (n + 1 === jetzt) return;
      jetzt = n + 1; root.dataset.jetzt = jetzt;
      const cs = getComputedStyle(waende[n]); root.style.backgroundColor = cs.backgroundColor; root.style.color = cs.color; // liest auch der Kopf
      marken.forEach((m, i) => { if (i === n) m.setAttribute('aria-current', 'step'); else m.removeAttribute('aria-current'); });
    };
    tl.eventCallback('onUpdate', melde);
    melde();
  };
  Scenes.becher = (root, o = {}) => Stage.scene(root, {
    hold: o.hold ?? 4,
    scrub: 0.6,
    build: fuellen(false),
    phone: { hold: o.hold ?? 4, build: fuellen(true) },
    rest() { root.style.backgroundColor = ''; root.style.color = ''; root.querySelectorAll('[data-masse], [data-spiegel]').forEach((el) => el.removeAttribute('style')); },
  });

  /* ---------------------------------------------------------------- Sechs Sorten
     Die Tafeln ziehen nach links. Die Draufsicht rollt dabei auf ihrem Brett voraus: Weg geteilt durch Radius ergibt die Drehung,
     in der Bildmitte liegt sie genau so da wie fotografiert. */
  const ziehen = (tl, { q }) => {
    const bahn = q('[data-bahn]')[0]; const fenster = q('[data-bahn-fenster]')[0];
    const weg = () => Math.max(0, bahn.scrollWidth - fenster.clientWidth);
    tl.fromTo(bahn, { x: 0 }, { x: () => -weg(), duration: 1 }, 0);
    for (const rad of q('[data-rad]')) {
      const tafel = rad.closest('.tafel');
      const vor = (p) => (tafel.offsetLeft + tafel.offsetWidth / 2 - p * weg() - fenster.clientWidth / 2) * 0.42;
      const grad = (p) => (vor(p) / (rad.offsetWidth / 2)) * (180 / Math.PI);
      // Es dreht sich nur das Bild: Der Schatten am Rand und der auf dem Brett ziehen mit, fallen aber immer nach unten
      tl.fromTo([rad, tafel.querySelector('[data-schatten]')], { x: () => vor(0) }, { x: () => vor(1), duration: 1 }, 0)
        .fromTo(rad.querySelector('img'), { rotate: () => grad(0) }, { rotate: () => grad(1), duration: 1 }, 0);
    }
  };
  Scenes.bahn = (root, o = {}) => Stage.scene(root, { hold: o.hold ?? 4, scrub: 0.6, build: ziehen, phone: { hold: 3.6, build: ziehen } });

  /* ---------------------------------------------------------------- Mehr als Helva
     Der Kreis wächst über zwei Drittel der Strecke, danach bleibt das Bild noch stehen und der Satz kommt dazu. */
  const oeffnen = (phone) => (tl, { q }) => {
    const bild = q('[data-fenster-bild]')[0]; const img = bild.querySelector('img'); const satz = q('[data-fenster-satz]')[0];
    // feste Start- und Endwerte: nach einem Refresh liest GSAP Variablen sonst als 0 und der Kreis springt nach oben links
    const hoch = phone || matchMedia('(max-width: 1023px) and (orientation: portrait)').matches; // Tablet hochkant: Überschrift oben, Kreis darunter
    const start = { '--cx': hoch ? '50%' : '73%', '--cy': hoch ? '69%' : '52%', '--r': hoch ? '24%' : '21%' };
    tl.fromTo(bild, start, { '--r': '74%', '--cx': '50%', '--cy': '50%', duration: 0.66, ease: 'sine.inOut' }, 0.08)
      // Im kleinen Kreis steht zuerst die Tasse: Das Foto ist dafür verschoben und rückt zurecht, während der Kreis wächst
      .fromTo(img, { xPercent: hoch ? 19 : 28, yPercent: hoch ? 5 : -5, scale: 1.34 }, { xPercent: 0, yPercent: hoch ? -6 : 0, scale: hoch ? 1.13 : 1, duration: 0.66, ease: 'sine.inOut' }, 0.08)
      .fromTo(satz, { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 0.12, ease: 'power2.out' }, 0.7);
  };
  Scenes.fenster = (root, o = {}) => Stage.scene(root, { hold: o.hold ?? 2.6, scrub: 0.6, build: oeffnen(false), phone: { hold: o.hold ?? 2.6, build: oeffnen(true) } });

  Stage.smooth();
  Stage.init();

  const strecke = (root) => window.ScrollTrigger && ScrollTrigger.getAll().find((t) => t.trigger === root);
  const rolle = (y, sofort) => {
    if (Stage.lenis) Stage.lenis.scrollTo(y, sofort ? { immediate: true } : { duration: 1.6 });
    else window.scrollTo({ top: y, behavior: sofort ? 'instant' : 'smooth' });
  };

  // Die fünf Schritte auf dem Brett sind auch Sprungmarken
  const ablauf = document.querySelector('.schicht.scene');
  if (ablauf) ablauf.addEventListener('click', (e) => {
    const marke = e.target.closest('[data-zu-stufe]'); const st = marke && strecke(ablauf); if (!st) return;
    rolle(st.start + STUFEN[marke.dataset.zuStufe - 1].ziel * (st.end - st.start));
  });

  // Tastatur: Bekommt eine Tafel den Fokus, die noch rechts außerhalb der Bahn liegt, scrollt die Seite genau so weit,
  // dass die Bahn sie zeigt (die Bahn selbst ist abgeschnitten und kann nicht seitlich scrollen)
  const sorten = document.querySelector('.sorten.scene');
  if (sorten) sorten.addEventListener('focusin', (e) => {
    const tafel = sorten.classList.contains('is-live') && e.target.closest('.tafel'); const st = tafel && strecke(sorten); if (!st) return;
    if (!e.target.matches(':focus-visible')) return; // ein Tipp mit dem Finger soll nichts verschieben
    const bahn = sorten.querySelector('[data-bahn]'); const fenster = sorten.querySelector('[data-bahn-fenster]');
    const weg = bahn.scrollWidth - fenster.clientWidth; if (weg <= 0) return;
    const ziel = Math.min(weg, Math.max(0, tafel.offsetLeft - (fenster.clientWidth - tafel.offsetWidth) / 2));
    rolle(st.start + (ziel / weg) * (st.end - st.start), true);
  });
})();
