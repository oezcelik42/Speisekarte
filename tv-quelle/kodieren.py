"""Kodiert gerenderte Bildschirmkarten fernsehtauglich und baut die Wechselkarte Desserts + Spezialitäten.

  python3 tv-quelle/kodieren.py spezial          -> tv/media/spezial.mp4, spezial.jpg, spezial-klein.jpg
  python3 tv-quelle/kodieren.py desserts         -> tv/media/desserts.mp4, desserts.jpg, desserts-klein.jpg
  python3 tv-quelle/kodieren.py desserts-spezial -> tv/media/desserts-spezial.mp4, desserts-spezial.jpg (+ neue Kachel)
  python3 tv-quelle/kodieren.py warm             -> tv/media/warm.mp4, warm.jpg, warm-klein.jpg (12 s, 360 Bilder)
  python3 tv-quelle/kodieren.py getraenke        -> tv/media/getraenke.mp4, getraenke.jpg (+ neue Kachel)
  python3 tv-quelle/kodieren.py getraenke-neu    -> tv/media/getraenke-neu.mp4, getraenke-neu.jpg, getraenke-neu-klein.jpg

Einstellungen wie bei allen Fernsehvideos: H.264 High, Level 4.0, Schlüsselbild alle 2 s, Farben nach BT.709
umgerechnet und gekennzeichnet, CRF 20. Die Wechselkarte zusätzlich mit x264 fastdecode (ohne CABAC, Deblocking,
B-Bilder), weil ihr Fernseher stark gehangen hat.

Wechselkarte (20 s, 600 Bilder): Bild t zeigt von jeder Karte deren eigenes Bild k = (t + 24) mod 300.
Desserts für t < 276, dann 0,8 s lineare Überblendung zu Spezialitäten (t 276…299), Spezialitäten bis t 575,
dann 0,8 s Überblendung zurück (t 576…599). So war die bisherige Fassung gebaut. Beide Karten kommen seit dem
Nachbau der Desserts-Karte verlustfrei aus den PNG-Folgen (vorher Desserts aus dem fertigen desserts.mp4).

Getränke-Wechselkarte (20 s, 600 Bilder) genauso wie die bisherige Fassung: warm k = 24…323 (t 0…299), kalt
k = 0…323 (t 276…599), warm k = 0…23 (t 576…599); Gewicht der hinzukommenden Karte in der Überblendung j/24.
Die warme Karte (12 s) kommt aus der PNG-Folge, die kalte hat keine Quelle und wird aus tv/media/kalt.mp4 gelesen.

Testfassung „Getränke neu“ (52 s, 1560 Bilder): Ihre Vorlage (HyperFrames-Projekt) liegt nicht im Repository. Darum wird
das fertige Original aus Commit 96aedbd umgebaut (vor der Neukodierung vom 02.11.). Ablauf darin, aus dem Video vermessen:
Übersicht bis Bild 870; dann gleiten die beiden Hälften wie Türen je 960 px nach außen (Bild 870…906, Kurve power3.inOut)
und geben die warme Karte frei (deren Bild k = f − 870); ab Bild 1200 schiebt sich die kalte Karte von rechts darüber
(1920 px, 30 Bilder), die warme weicht dabei 320 px nach links; ab Bild 1524 schließen sich die Türen wieder über der kalten.
Türen und kalte Karte werfen weiche Schatten auf die warme Karte. Wo die warme Karte zu sehen ist, wird pro Bild und
Spalte geschätzt, wie hell die alte Karte (Commit 152ec0b) dort erscheint (Original ≈ g · alt + o, Schatten stecken in g);
dann kommt die neue Karte mit denselben Werten hinein. Angeschnittene Randspalten bekommen nur die Differenz neu − alt.
Auf die linke Tür kommt die Zeile „Sirup nach Wahl“ (getraenke-neu/index.html, mit render.cjs als PNG mit Alphakanal)
und fährt mit ihr. Übersicht, kalte Karte und alle Übergänge bleiben sonst wie im Original.
"""
import glob
import os
import subprocess
import sys

import numpy as np
from PIL import Image

HIER = os.path.dirname(os.path.abspath(__file__))
WURZEL = os.path.dirname(HIER)
MEDIA = os.path.join(WURZEL, 'tv', 'media')
W, H, FPS = 1920, 1080, 30
TV = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-maxrate', '8M', '-bufsize', '16M',
      '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
      '-profile:v', 'high', '-level', '4.0', '-r', str(FPS), '-g', str(FPS * 2), '-keyint_min', str(FPS),
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-movflags', '+faststart', '-an']


def kodierer(ziel, leicht=False):
    extra = ['-tune', 'fastdecode', '-bf', '0', '-refs', '1', '-x264-params', 'aq-mode=3:scenecut=0'] if leicht else \
        ['-x264-params', 'aq-mode=3:scenecut=0']
    return subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
                             '-i', '-'] + TV + extra + [ziel], stdin=subprocess.PIPE)


def png_bilder(karte, anzahl=300):
    dateien = sorted(glob.glob(os.path.join(HIER, 'arbeit', karte, '*.png')))
    assert len(dateien) == anzahl, f'{karte}: {len(dateien)} Bilder statt {anzahl} – erst render.cjs laufen lassen'
    return dateien


def video_bilder(datei):
    """Liest ein fertiges Fernsehvideo Bild für Bild als RGB (Farben nach BT.709 zurückgerechnet)."""
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', datei, '-vf', 'scale=in_color_matrix=bt709:in_range=tv,format=rgb24',
                           '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    n = W * H * 3
    try:
        while True:
            b = ff.stdout.read(n)
            if len(b) < n:
                break
            yield np.frombuffer(b, np.uint8).reshape(H, W, 3)
    finally:                                        # vorzeitig beendet: Dekoder still beenden
        if ff.poll() is None:
            ff.kill()
        ff.stdout.close(); ff.wait()


def lade(datei):
    return np.asarray(Image.open(datei).convert('RGB'))


def standbild(rgb, name, kachel=None):
    """Standbild (Poster, solange das Video lädt) und Kachel für die Übersicht; die Kachel auf Wunsch aus einem anderen Bild."""
    Image.fromarray(rgb).save(os.path.join(MEDIA, name + '.jpg'), quality=86, optimize=True, progressive=True)
    Image.fromarray(rgb if kachel is None else kachel).resize((640, 360), Image.LANCZOS).save(
        os.path.join(MEDIA, name + '-klein.jpg'), quality=86, optimize=True)


def spezial():
    dateien = png_bilder('spezial')
    ff = kodierer(os.path.join(MEDIA, 'spezial.mp4'))
    for d in dateien:
        ff.stdin.write(lade(d).tobytes())
    ff.stdin.close(); ff.wait()
    standbild(lade(dateien[90]), 'spezial')       # 3 s: die Linsensuppe ist hervorgehoben
    print('tv/media/spezial.mp4, spezial.jpg, spezial-klein.jpg')


def desserts():
    dateien = png_bilder('desserts')
    ff = kodierer(os.path.join(MEDIA, 'desserts.mp4'))
    for d in dateien:
        ff.stdin.write(lade(d).tobytes())
    ff.stdin.close(); ff.wait()
    standbild(lade(dateien[0]), 'desserts', kachel=lade(dateien[150]))   # Kachel: 5 s, Künefe hervorgehoben
    print('tv/media/desserts.mp4, desserts.jpg, desserts-klein.jpg')


def desserts_spezial():
    sp, de = png_bilder('spezial'), png_bilder('desserts')
    ff = kodierer(os.path.join(MEDIA, 'desserts-spezial.mp4'), leicht=True)
    for k in range(24, 300):                                 # t 0…275: Desserts k 24…299
        ff.stdin.write(lade(de[k]).tobytes())
    d_anfang = [lade(de[k]).astype(np.float32) for k in range(24)]
    s_anfang = [lade(sp[k]).astype(np.float32) for k in range(24)]
    for i in range(24):                                      # t 276…299: Desserts -> Spezialitäten
        w = 1 - (i + 1) / 25
        ff.stdin.write(np.clip(w * d_anfang[i] + (1 - w) * s_anfang[i] + 0.5, 0, 255).astype(np.uint8).tobytes())
    for k in range(24, 300):                                 # t 300…575: Spezialitäten k 24…299
        ff.stdin.write(lade(sp[k]).tobytes())
    for i in range(24):                                      # t 576…599: Spezialitäten -> Desserts
        w = (i + 1) / 25
        ff.stdin.write(np.clip(w * d_anfang[i] + (1 - w) * s_anfang[i] + 0.5, 0, 255).astype(np.uint8).tobytes())
    ff.stdin.close(); ff.wait()
    Image.fromarray(lade(de[24])).save(os.path.join(MEDIA, 'desserts-spezial.jpg'), quality=86, optimize=True, progressive=True)
    desserts_spezial_kachel(sp, de)
    print('tv/media/desserts-spezial.mp4, desserts-spezial.jpg, desserts-spezial-klein.jpg')


def desserts_spezial_kachel(sp=None, de=None):
    """Kachel: hintere Karte Desserts (Innenfläche x 40–459, y 28–263), vordere Karte Spezialitäten (x 180–599, y 96–331).
    Von der hinteren Karte den sichtbaren Winkel bis an den Rahmen der vorderen (x 177, y 93) ersetzen; die vordere
    Karte wirft dorthin keinen Schatten. Rahmen und Schatten der vorderen Karte bleiben."""
    sp, de = sp or png_bilder('spezial'), de or png_bilder('desserts')
    kachel = Image.open(os.path.join(MEDIA, 'desserts-spezial-klein.jpg')).convert('RGB')
    hinten = Image.fromarray(lade(de[150])).resize((420, 236), Image.LANCZOS)
    maske = Image.new('L', (420, 236), 255)
    maske.paste(0, (177 - 40, 93 - 28, 420, 236))
    kachel.paste(hinten, (40, 28), maske)
    vorn = Image.fromarray(lade(sp[90])).resize((420, 236), Image.LANCZOS)
    kachel.paste(vorn, (180, 96))
    kachel.save(os.path.join(MEDIA, 'desserts-spezial-klein.jpg'), quality=86, optimize=True)


def warm():
    dateien = png_bilder('warm', 360)
    ff = kodierer(os.path.join(MEDIA, 'warm.mp4'))
    for d in dateien:
        ff.stdin.write(lade(d).tobytes())
    ff.stdin.close(); ff.wait()
    standbild(lade(dateien[0]), 'warm')           # wie bisher das erste Bild
    print('tv/media/warm.mp4, warm.jpg, warm-klein.jpg')


def getraenke():
    wa = png_bilder('warm', 360)
    ka = video_bilder(os.path.join(MEDIA, 'kalt.mp4'))
    ff = kodierer(os.path.join(MEDIA, 'getraenke.mp4'))
    for k in range(24, 300):                                 # t 0…275: warm k 24…299
        ff.stdin.write(lade(wa[k]).tobytes())
    for j in range(24):                                      # t 276…299: warm k 300…323 -> kalt k 0…23
        a = lade(wa[300 + j]).astype(np.float32); b = next(ka).astype(np.float32)
        ff.stdin.write(np.clip(a + (b - a) * (j / 24) + 0.5, 0, 255).astype(np.uint8).tobytes())
    for k in range(24, 300):                                 # t 300…575: kalt k 24…299
        ff.stdin.write(np.ascontiguousarray(next(ka)).tobytes())
    for j in range(24):                                      # t 576…599: kalt k 300…323 -> warm k 0…23
        a = next(ka).astype(np.float32); b = lade(wa[j]).astype(np.float32)
        ff.stdin.write(np.clip(a + (b - a) * (j / 24) + 0.5, 0, 255).astype(np.uint8).tobytes())
    ka.close()
    ff.stdin.close(); ff.wait()
    Image.fromarray(lade(wa[24])).save(os.path.join(MEDIA, 'getraenke.jpg'), quality=86, optimize=True, progressive=True)
    getraenke_kachel(wa)
    print('tv/media/getraenke.mp4, getraenke.jpg, getraenke-klein.jpg')


def getraenke_kachel(wa=None):
    """Kachel: hintere Karte warm (Innenfläche x 40–459, y 28–263) neu, vordere Karte kalt (Rahmen ab x 177, y 93) bleibt.
    Die vordere Karte wirft nach links und oben keinen Schatten, darum wird bis an ihren Rahmen ersetzt."""
    wa = wa or png_bilder('warm', 360)
    kachel = Image.open(os.path.join(MEDIA, 'getraenke-klein.jpg')).convert('RGB')
    hinten = Image.fromarray(lade(wa[0])).resize((420, 236), Image.LANCZOS)
    maske = Image.new('L', (420, 236), 255)
    maske.paste(0, (177 - 40, 93 - 28, 420, 236))
    kachel.paste(hinten, (40, 28), maske)
    kachel.save(os.path.join(MEDIA, 'getraenke-klein.jpg'), quality=86, optimize=True)



GN_VORLAGE = '96aedbd'        # Original der Testfassung (vor der Neukodierung vom 02.11.)
GN_WARM_ALT = '152ec0b'       # warme Karte, die in diesem Original steckt
GN_FARBE = (np.array([0.989, 1.002, 1.006], np.float32), np.array([0.62, -0.18, -0.27], np.float32))  # Original ≈ g·Quelle + o


def aus_git(commit, pfad, name):
    ziel = os.path.join(HIER, 'arbeit', name)
    if not os.path.exists(ziel):
        os.makedirs(os.path.dirname(ziel), exist_ok=True)
        with open(ziel + '.tmp', 'wb') as f:
            subprocess.run(['git', '-C', WURZEL, 'show', f'{commit}:{pfad}'], stdout=f, check=True)
        os.replace(ziel + '.tmp', ziel)
    return ziel


def power3_inout(u):
    u = min(max(u, 0.0), 1.0)
    return 8 * u ** 4 if u < 0.5 else 1 - 8 * (1 - u) ** 4


def gn_lage(f):
    """Bild f der Testfassung -> (Weg der Türen in px, sichtbare warme Karte (von, bis, Verschiebung) oder None)."""
    if f < 870:
        tuer = 0.0
    elif f <= 906:
        tuer = 960 * power3_inout((f - 870) / 36)
    elif f < 1524:
        tuer = 960.0
    else:
        tuer = 960 * power3_inout((1560 - f) / 36)
    warm = None
    if 870 <= f < 906:
        warm = (960 - tuer, 960 + tuer, 0.0)
    elif 906 <= f < 1200:
        warm = (0.0, float(W), 0.0)
    elif 1200 <= f < 1230:
        e = power3_inout((f - 1200) / 30)
        warm = (0.0, W * (1 - e), -320 * e)
    return tuer, warm


def schiebe_x(bild, dx):
    """Verschiebt ein Bild (H × B × K, float32) um dx Pixel nach rechts, bilinear wie der Browser; außen 0."""
    if dx == 0:
        return bild
    b = bild.shape[1]
    q = np.arange(b, dtype=np.float64) - dx
    i0 = np.floor(q).astype(np.int64); t = (q - i0).astype(np.float32)[None, :, None]
    gueltig0 = (i0 >= 0) & (i0 < b); gueltig1 = (i0 + 1 >= 0) & (i0 + 1 < b)
    a0 = bild[:, np.clip(i0, 0, b - 1)] * gueltig0[None, :, None]
    a1 = bild[:, np.clip(i0 + 1, 0, b - 1)] * gueltig1[None, :, None]
    return a0 * (1 - t) + a1 * t


def gn_modell(orig, alt, von, bis):
    """Wie erscheint die alte warme Karte im Original? Pro Spalte und Farbkanal Faktor g und Versatz o mit
    Original ≈ g · alt + o (kleinste Quadrate über alle Zeilen; der Versatz wird leicht zur Gesamtfarbe GN_FARBE gezogen,
    damit Spalten ohne Schrift stabil bleiben), danach über 5 Spalten geglättet. Die Schatten von Türen und kalter Karte
    stecken in g. Ergebnis gilt für voll sichtbare Spalten; angeschnittene Randspalten erben vom Nachbarn.
    Rückgabe: g, o (je B × 3) und der sichtbare Anteil jeder Spalte (0…1)."""
    g0, o0 = GN_FARBE
    x = np.arange(W)
    deckung = np.clip(np.minimum(x + 1 - von, bis - x), 0, 1).astype(np.float32)
    voll = np.nonzero(deckung >= 1)[0]
    g = np.broadcast_to(g0, (W, 3)).copy(); o = np.broadcast_to(o0, (W, 3)).copy()
    if len(voll):
        x0, x1 = voll[0], voll[-1] + 1
        a = orig[:, x0:x1].astype(np.float64); b = alt[:, x0:x1].astype(np.float64); n = a.shape[0]; lam = 0.05
        sb, sa, sbb, sab = b.sum(0), a.sum(0), (b * b).sum(0), (a * b).sum(0)
        a22 = n * (1 + lam); r2 = sa + lam * n * o0
        det = sbb * a22 - sb * sb
        gg = (sab * a22 - sb * r2) / det; oo = (sbb * r2 - sb * sab) / det
        i = np.arange(x1 - x0); lo = np.maximum(i - 2, 0); hi = np.minimum(i + 3, x1 - x0)
        for roh, ziel in ((gg, g), (oo, o)):
            summe = np.concatenate([np.zeros((1, 3)), np.cumsum(roh, 0)])
            ziel[x0:x1] = (summe[hi] - summe[lo]) / (hi - lo)[:, None]
            ziel[:x0] = ziel[x0]; ziel[x1:] = ziel[x1 - 1]
    return g.astype(np.float32), o.astype(np.float32), deckung


def gn_bild(f, bild, wa, wn_datei, zeile):
    """Baut Bild f der Testfassung um (bild: Original als float32, wird verändert). wa: alte warme Karte, Bild f − 870."""
    tuer, warm = gn_lage(f)
    if warm is not None and warm[1] - warm[0] > 0:
        von, bis, dx = warm
        wa_s = schiebe_x(wa, dx)
        wn_s = schiebe_x(lade(wn_datei).astype(np.float32), dx)
        gs, os_, deckung = gn_modell(bild, wa_s, von, bis)
        voll = deckung >= 1; teil = (deckung > 0) & ~voll
        bild[:, voll] = gs[voll][None] * wn_s[:, voll] + os_[voll][None]      # neue Karte, so hell wie die alte erschien
        if teil.any():                                                         # angeschnittene Randspalte: nur die Differenz
            bild[:, teil] += (deckung[teil, None] * gs[teil])[None] * (wn_s[:, teil] - wa_s[:, teil])
    if tuer < 960:                                            # linke Tür (Übersicht) zu sehen: Sirup-Zeile fährt mit
        y0, y1, za, zp = zeile
        g, o = GN_FARBE
        a = schiebe_x(za, -tuer); p = schiebe_x(zp, -tuer)
        bild[y0:y1] = bild[y0:y1] * (1 - a) + p * g + a * o
    return bild


def gn_zeile():
    z = np.asarray(Image.open(os.path.join(HIER, 'arbeit', 'getraenke-neu', '00000.png')).convert('RGBA')).astype(np.float32) / 255
    y0, y1 = 1010, 1060                                       # die Zeile liegt in y 1023…1047
    assert z[:y0, :, 3].max() == 0 and z[y1:, :, 3].max() == 0, 'Sirup-Zeile liegt nicht in y 1010…1060'
    za = z[y0:y1, :, 3:4]
    return y0, y1, za, z[y0:y1, :, :3] * 255 * za             # Farbe vormultipliziert


def getraenke_neu():
    vorlage = aus_git(GN_VORLAGE, 'tv/media/getraenke-neu.mp4', 'getraenke-neu-original.mp4')
    warm_alt = aus_git(GN_WARM_ALT, 'tv/media/warm.mp4', 'warm-152ec0b.mp4')
    neu = png_bilder('warm', 360)
    zeile = gn_zeile()
    orig = video_bilder(vorlage); alt = video_bilder(warm_alt)
    ff = kodierer(os.path.join(MEDIA, 'getraenke-neu.mp4'))
    poster = None
    for f in range(1560):
        bild = next(orig).astype(np.float32)
        wa = next(alt).astype(np.float32) if 870 <= f < 1230 else None    # alte Karte läuft ab Bild 870 mit
        bild = gn_bild(f, bild, wa, neu[f - 870] if wa is not None else None, zeile)
        rgb = np.clip(bild + 0.5, 0, 255).astype(np.uint8)
        ff.stdin.write(rgb.tobytes())
        if f == 90:
            poster = rgb                                          # wie bisher: Übersicht nach 3 s
        if f % 120 == 0:
            print(f'Bild {f}/1560', flush=True)
    orig.close(); alt.close()
    ff.stdin.close(); ff.wait()
    standbild(poster, 'getraenke-neu')
    print('tv/media/getraenke-neu.mp4, getraenke-neu.jpg, getraenke-neu-klein.jpg')

if __name__ == '__main__':
    {'spezial': spezial, 'desserts': desserts, 'desserts-spezial': desserts_spezial,
     'warm': warm, 'getraenke': getraenke, 'getraenke-neu': getraenke_neu}[sys.argv[1]]()
