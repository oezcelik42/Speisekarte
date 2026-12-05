"""Kodiert gerenderte Bildschirmkarten fernsehtauglich und baut die Wechselkarte Desserts + Spezialitäten.

  python3 tv-quelle/kodieren.py spezial          -> tv/media/spezial.mp4, spezial.jpg, spezial-klein.jpg
  python3 tv-quelle/kodieren.py desserts         -> tv/media/desserts.mp4, desserts.jpg, desserts-klein.jpg
  python3 tv-quelle/kodieren.py desserts-spezial -> tv/media/desserts-spezial.mp4, desserts-spezial.jpg (+ neue Kachel)
  python3 tv-quelle/kodieren.py warm             -> tv/media/warm.mp4, warm.jpg, warm-klein.jpg (12 s, 360 Bilder)
  python3 tv-quelle/kodieren.py getraenke        -> tv/media/getraenke.mp4, getraenke.jpg (+ neue Kachel)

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


if __name__ == '__main__':
    {'spezial': spezial, 'desserts': desserts, 'desserts-spezial': desserts_spezial,
     'warm': warm, 'getraenke': getraenke}[sys.argv[1]]()
