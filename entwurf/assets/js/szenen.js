/* Helvacı Yakub Efendi · Entwurf 4 · Szenen auf der Bühne des Taste Skills (assets/scenes/stage.js)
   bahn     Sechs Sorten: die Karten ziehen beim Scrollen nach links, die Draufsichten drehen sich (Vorlage 05)
   fenster  Mehr als Helva: ein Kreis öffnet sich zum ganzen Bild (Vorlage 05, „das Loch“)
   Ohne Skript, bei weniger Bewegung und auf dem Handy (bahn) zeigen beide ihre fertige Komposition. */
(() => {
  'use strict';
  if (!window.Stage) return;
  window.Scenes = window.Scenes || {};

  Scenes.bahn = (root, o = {}) => Stage.scene(root, {
    hold: o.hold ?? 3,
    scrub: 1,
    phone: 'rest',
    build(tl, { q }) {
      const bahn = q('[data-bahn]')[0]; const fenster = q('[data-bahn-fenster]')[0] || bahn.parentElement;
      const weg = () => -Math.max(0, bahn.scrollWidth - fenster.clientWidth);
      tl.fromTo(bahn, { x: 0 }, { x: weg, duration: 1, ease: 'none' }, 0);
      q('[data-drehen]').forEach((el, i) => tl.fromTo(el, { rotate: -26 + i * 5 }, { rotate: 34 + i * 5, duration: 1, ease: 'none' }, 0));
    },
  });

  const fenster = (phone) => (tl, { q }) => {
    const bild = q('[data-fenster-bild]')[0];
    const img = bild.querySelector('img');
    const text = q('[data-fenster-text]')[0];
    // feste Start- und Endwerte: nach einem Refresh liest GSAP Variablen sonst als 0 und der Kreis springt nach oben links
    const start = { '--cx': phone ? '50%' : '74%', '--cy': phone ? '72%' : '50%', '--r': phone ? '22%' : '15%' };
    // Im Kreis steht zuerst die Tasse: Das Foto ist dafür zur Seite geschoben und rückt schneller zurecht, als der Kreis wächst
    tl.to(text, { opacity: 0, y: -30, duration: 0.16, ease: 'power1.in' }, 0.06)
      .fromTo(bild, start, { '--r': '82%', '--cx': '50%', '--cy': '50%', duration: 0.62, ease: 'power2.inOut' }, 0.08)
      .fromTo(img, { x: 0, y: 0, xPercent: phone ? 20 : 29, yPercent: phone ? 0 : -6 }, { x: 0, y: 0, xPercent: 0, yPercent: 0, duration: 0.48, ease: 'power2.inOut' }, 0.08)
      .fromTo(img, { scale: 1.3 }, { scale: 1, duration: 0.92, ease: 'none' }, 0);
  };
  Scenes.fenster = (root, o = {}) => Stage.scene(root, {
    hold: o.hold ?? 2,
    scrub: 1,
    build: fenster(false),
    phone: { hold: 1.1, build: fenster(true) },
  });

  Stage.smooth();
  Stage.init();

  // Tastatur: bekommt eine Karte den Fokus, die noch rechts außerhalb der Bahn liegt, scrollt die Seite genau so weit,
  // dass die Bahn sie zeigt (die Bahn selbst ist abgeschnitten und kann nicht seitlich scrollen)
  const sorten = document.querySelector('.sorten.scene');
  if (sorten && window.ScrollTrigger) {
    sorten.addEventListener('focusin', (e) => {
      if (!sorten.classList.contains('is-live')) return;
      const karte = e.target.closest('.sk'); if (!karte) return;
      const bahn = sorten.querySelector('[data-bahn]'); const fenster = sorten.querySelector('[data-bahn-fenster]');
      const st = ScrollTrigger.getAll().find((t) => t.trigger === sorten); if (!st || !bahn || !fenster) return;
      const weg = bahn.scrollWidth - fenster.clientWidth; if (weg <= 0) return;
      const ziel = Math.min(weg, Math.max(0, karte.offsetLeft - (fenster.clientWidth - karte.offsetWidth) / 2));
      const y = st.start + (ziel / weg) * (st.end - st.start);
      if (Stage.lenis) Stage.lenis.scrollTo(y, { immediate: true }); else window.scrollTo(0, y);
    });
  }
})();
