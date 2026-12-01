"""Kodiert gerenderte Bildschirmkarten fernsehtauglich und baut die Wechselkarte Desserts + Spezialitäten.

  python3 tv-quelle/kodieren.py spezial          -> tv/media/spezial.mp4, spezial.jpg, spezial-klein.jpg
  python3 tv-quelle/kodieren.py desserts         -> tv/media/desserts.mp4, desserts.jpg, desserts-klein.jpg
  python3 tv-quelle/kodieren.py desserts-spezial -> tv/media/desserts-spezial.mp4, desserts-spezial.jpg (+ neue Kachel)

Einstellungen wie bei allen Fernsehvideos: H.264 High, Level 4.0, Schlüsselbild alle 2 s, Farben nach BT.709
umgerechnet und gekennzeichnet, CRF 20. Die Wechselkarte zusätzlich mit x264 fastdecode (ohne CABAC, Deblocking,
B-Bilder), weil ihr Fernseher stark gehangen hat.

Wechselkarte (20 s, 600 Bilder): Bild t zeigt von jeder Karte deren eigenes Bild k = (t + 24) mod 300.
Desserts für t < 276, dann 0,8 s lineare Überblendung zu Spezialitäten (t 276…299), Spezialitäten bis t 575,
dann 0,8 s Überblendung zurück (t 576…599). So war die bisherige Fassung gebaut. Beide Karten kommen seit dem
Nachbau der Desserts-Karte verlustfrei aus den PNG-Folgen (vorher Desserts aus dem fertigen desserts.mp4).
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


def png_bilder(karte):
    dateien = sorted(glob.glob(os.path.join(HIER, 'arbeit', karte, '*.png')))
    assert len(dateien) == 300, f'{karte}: {len(dateien)} Bilder statt 300 – erst render.cjs laufen lassen'
    return dateien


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
    # Kachel: hintere Karte Desserts (Innenfläche x 40–459, y 28–263), vordere Karte Spezialitäten (x 180–599, y 96–331).
    # Von der hinteren Karte nur den sichtbaren Winkel ersetzen, damit Rahmen und Schatten der vorderen bleiben.
    kachel = Image.open(os.path.join(MEDIA, 'desserts-spezial-klein.jpg')).convert('RGB')
    hinten = Image.fromarray(lade(de[150])).resize((420, 236), Image.LANCZOS)
    maske = Image.new('L', (420, 236), 255)
    maske.paste(0, (170 - 40, 86 - 28, 420, 236))          # Bereich unter der vorderen Karte samt 8 px Schatten
    kachel.paste(hinten, (40, 28), maske)
    vorn = Image.fromarray(lade(sp[90])).resize((420, 236), Image.LANCZOS)
    kachel.paste(vorn, (180, 96))
    kachel.save(os.path.join(MEDIA, 'desserts-spezial-klein.jpg'), quality=86, optimize=True)
    print('tv/media/desserts-spezial.mp4, desserts-spezial.jpg, desserts-spezial-klein.jpg')


if __name__ == '__main__':
    {'spezial': spezial, 'desserts': desserts, 'desserts-spezial': desserts_spezial}[sys.argv[1]]()
