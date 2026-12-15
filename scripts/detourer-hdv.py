# Détoure les images d'Hôtel de Ville fournies (« Hdv coc/thN_min.jpg », fond clair uni) et les
# enregistre en public/hdv/thN.webp (fond transparent, carré recadré). Usage : python3 scripts/detourer-hdv.py
import os, re
import numpy as np
from PIL import Image, ImageFilter

SRC, DST, C = "Hdv coc", "public/hdv", 160
os.makedirs(DST, exist_ok=True)

def detourer(im):
    a = np.asarray(im.convert("RGB")).astype(int)
    h, w, _ = a.shape
    bord = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    fond = np.median(bord, axis=0)
    d = np.abs(a - fond).max(axis=2)
    proche = d < 34
    zone = np.zeros((h, w), bool)
    zone[0], zone[-1], zone[:, 0], zone[:, -1] = proche[0], proche[-1], proche[:, 0], proche[:, -1]
    while True:  # remplissage depuis les bords, limité aux pixels proches du fond
        n = zone.copy()
        n[1:] |= zone[:-1]; n[:-1] |= zone[1:]; n[:, 1:] |= zone[:, :-1]; n[:, :-1] |= zone[:, 1:]
        n &= proche
        if (n == zone).all(): break
        zone = n
    alpha = np.where(zone, 0, 255).astype(np.uint8)
    m = Image.fromarray(alpha).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    out = im.convert("RGBA"); out.putalpha(m)
    return out

for f in os.listdir(SRC):
    n = re.match(r"th(\d+)", f)
    if not n: continue
    im = detourer(Image.open(os.path.join(SRC, f)))
    im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())
    k = C / max(im.size); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    t = Image.new("RGBA", (C, C)); t.paste(im, ((C - im.width) // 2, C - im.height), im)
    t.save(os.path.join(DST, f"th{n.group(1)}.webp"), "WEBP", quality=90, method=6)
    print(f, "→", f"th{n.group(1)}.webp")
