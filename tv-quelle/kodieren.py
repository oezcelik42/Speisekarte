"""Kodiert gerenderte Bildschirmkarten fernsehtauglich und baut die Wechselkarte Desserts + Spezialitäten.

  python3 tv-quelle/kodieren.py spezial          -> tv/media/spezial.mp4, spezial.jpg, spezial-klein.jpg
  python3 tv-quelle/kodieren.py desserts-spezial -> tv/media/desserts-spezial.mp4 (+ neue Kachel)

Einstellungen wie bei allen Fernsehvideos: H.264 High, Level 4.0, Schlüsselbild alle 2 s, Farben nach BT.709
umgerechnet und gekennzeichnet, CRF 20. Die Wechselkarte zusätzlich mit x264 fastdecode (ohne CABAC, Deblocking,
B-Bilder), weil ihr Fernseher stark gehangen hat.

Wechselkarte (20 s, 600 Bilder): Bild t zeigt von jeder Karte deren eigenes Bild k = (t + 24) mod 300.
Desserts für t < 276, dann 0,8 s lineare Überblendung zu Spezialitäten (t 276…299), Spezialitäten bis t 575,
dann 0,8 s Überblendung zurück (t 576…599). So war die bisherige Fassung gebaut.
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


def mp4_bilder(datei):
    """Alle Bilder eines Videos als RGB (BT.709 ausdrücklich, sonst nimmt swscale BT.601)."""
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', datei, '-vf', 'scale=in_color_matrix=bt709:in_range=tv,format=rgb24',
                          '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    n = W * H * 3
    while True:
        b = p.stdout.read(n)
        if len(b) < n:
            break
        yield np.frombuffer(b, np.uint8).reshape(H, W, 3)
    p.wait()


def standbild(rgb, name):
    Image.fromarray(rgb).save(os.path.join(MEDIA, name + '.jpg'), quality=86, optimize=True, progressive=True)
    Image.fromarray(rgb).resize((640, 360), Image.LANCZOS).save(os.path.join(MEDIA, name + '-klein.jpg'), quality=86, optimize=True)


def spezial():
    dateien = png_bilder('spezial')
    ff = kodierer(os.path.join(MEDIA, 'spezial.mp4'))
    for d in dateien:
        ff.stdin.write(lade(d).tobytes())
    ff.stdin.close(); ff.wait()
    standbild(lade(dateien[90]), 'spezial')       # 3 s: die Linsensuppe ist hervorgehoben
    print('tv/media/spezial.mp4, spezial.jpg, spezial-klein.jpg')


def desserts_spezial():
    sp = png_bilder('spezial')
    desserts = os.path.join(MEDIA, 'desserts.mp4')
    ff = kodierer(os.path.join(MEDIA, 'desserts-spezial.mp4'), leicht=True)
    d_anfang, s_anfang = [], []
    for k, bild in enumerate(mp4_bilder(desserts)):          # t 0…275: Desserts k 24…299
        if k < 24:
            d_anfang.append(bild.copy())
        else:
            ff.stdin.write(bild.tobytes())
    assert len(d_anfang) == 24
    s_anfang = [lade(sp[k]).astype(np.float32) for k in range(24)]
    for i in range(24):                                      # t 276…299: Desserts -> Spezialitäten
        w = 1 - (i + 1) / 25
        mix = w * d_anfang[i].astype(np.float32) + (1 - w) * s_anfang[i]
        ff.stdin.write(np.clip(mix + 0.5, 0, 255).astype(np.uint8).tobytes())
    for k in range(24, 300):                                 # t 300…575: Spezialitäten k 24…299
        ff.stdin.write(lade(sp[k]).tobytes())
    for i in range(24):                                      # t 576…599: Spezialitäten -> Desserts
        w = (i + 1) / 25
        mix = w * d_anfang[i].astype(np.float32) + (1 - w) * s_anfang[i]
        ff.stdin.write(np.clip(mix + 0.5, 0, 255).astype(np.uint8).tobytes())
    ff.stdin.close(); ff.wait()
    # Kachel: hintere Karte Desserts, vordere Karte Spezialitäten (wie bisher), vordere neu
    kachel = Image.open(os.path.join(MEDIA, 'desserts-spezial-klein.jpg')).convert('RGB')
    vorn = Image.fromarray(lade(sp[90])).resize((420, 236), Image.LANCZOS)
    kachel.paste(vorn, (180, 96))      # Innenfläche der vorderen Karte (Rahmen x 178–601, y 94–333)
    kachel.save(os.path.join(MEDIA, 'desserts-spezial-klein.jpg'), quality=86, optimize=True)
    print('tv/media/desserts-spezial.mp4, desserts-spezial-klein.jpg')


if __name__ == '__main__':
    {'spezial': spezial, 'desserts-spezial': desserts_spezial}[sys.argv[1]]()
