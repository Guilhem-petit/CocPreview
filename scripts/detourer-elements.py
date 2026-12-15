# Détoure les images de bâtiments fournies dans « Batiment_restant/ » (fond blanc, gris, noir ou
# faux damier de transparence) et les enregistre en public/elements/<id>.webp (carré 96 px).
# Usage : python3 scripts/detourer-elements.py
import os
import numpy as np
from PIL import Image, ImageFilter

SRC, DST, C = "Batiment_restant", "public/elements", 96
# fichier → (identifiant, fond) ; fond : "clair" (blanc, gris, damier), "blanc" (blanc pur seulement,
# pour un bâtiment gris clair), "noir" ou "png" (déjà détouré)
M = {
    "Animalerie.jpeg": ("pet_house", "clair"), "Artilleuse.jpeg": ("longshot", "clair"),
    "Bûcheur.jpeg": ("logger", "clair"), "CC-Squad-Barracks.png": ("squad_barracks", "png"),
    "Cabane_de_B.O.B.jpeg": ("bob_hut", "noir"), "Canon_à_ricochet.jpeg": ("ricochet_cannon", "clair"),
    "Cracheur_de_feu.jpeg": ("firespitter", "clair"), "Destructeur.jpeg": ("smasher", "clair"),
    "Forgeron.jpeg": ("blacksmith", "clair"), "Hall_des_héros.jpeg": ("hero_hall", "clair"),
    "Tour_artificière.jpeg": ("firecracker_tower", "clair"), "Tour_de_super_sorciers.jpeg": ("super_wizard_tower", "clair"),
    "Tour_multi-équipée.jpeg": ("multi_gear_tower", "clair"), "Tour_vengeuse.jpeg": ("revenge_tower", "clair"),
    "Tour_à_piques.jpeg": ("spiky_tower", "clair"), "bombe_aerienne.jpeg": ("air_bomb", "clair"),
    "bombe_geante.jpeg": ("giant_bomb", "clair"), "bombes.jpeg": ("bomb", "clair"),
    "cabane_des_assistants.jpeg": ("helper_hut", "clair"), "mine_chercheuse.jpeg": ("seeking_air_mine", "clair"),
    "piege_a_ressort.jpeg": ("spring_trap", "clair"), "piege_squelettique.jpeg": ("skeleton_trap", "clair"),
    "piege_tornade.jpeg": ("tornado_trap", "blanc"), "tour_multi_archere.jpeg": ("multi_archer_tower", "clair"),
    "tour_runique.jpeg": ("spell_tower", "clair"), "Établi_de_défenses.jpeg": ("crafting_station", "clair"),
}

def remplir_depuis_bords(candidat):
    zone = np.zeros_like(candidat)
    zone[0], zone[-1], zone[:, 0], zone[:, -1] = candidat[0], candidat[-1], candidat[:, 0], candidat[:, -1]
    while True:
        n = zone.copy()
        n[1:] |= zone[:-1]; n[:-1] |= zone[1:]; n[:, 1:] |= zone[:, :-1]; n[:, :-1] |= zone[:, 1:]
        n &= candidat
        if (n == zone).all(): return zone
        zone = n

def garder_principal(opaque):
    """Retire les petits morceaux détachés (filigrane, poussières) : garde les zones d'au moins 4 % de la plus grande."""
    h, w = opaque.shape
    etiq = np.zeros((h, w), int); tailles = [0]
    for y in range(h):
        for x in range(w):
            if opaque[y, x] and not etiq[y, x]:
                k = len(tailles); pile = [(y, x)]; etiq[y, x] = k; n = 0
                while pile:
                    cy, cx = pile.pop(); n += 1
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and opaque[ny, nx] and not etiq[ny, nx]:
                            etiq[ny, nx] = k; pile.append((ny, nx))
                tailles.append(n)
    t = np.array(tailles); garde = t >= 0.04 * t.max(); garde[0] = False
    return garde[etiq]

def poches_blanches(a, sat, lum, zone):
    """Fond enfermé par le bâtiment (entre deux fils, sous une arche) : blanc presque pur, assez grand
    pour ne pas être un reflet. Les zones blanches dessinées (crânes, toiles) sont plus grises ou plus petites."""
    blanc = (sat <= 8) & (lum >= 242) & ~zone
    h, w = blanc.shape
    vu = np.zeros_like(blanc); trous = np.zeros_like(blanc); seuil = 0.002 * h * w
    for y, x in zip(*np.nonzero(blanc)):
        if vu[y, x]: continue
        pile, comp = [(y, x)], []
        vu[y, x] = True
        while pile:
            cy, cx = pile.pop(); comp.append((cy, cx))
            for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                if 0 <= ny < h and 0 <= nx < w and blanc[ny, nx] and not vu[ny, nx]:
                    vu[ny, nx] = True; pile.append((ny, nx))
        if len(comp) >= seuil:
            ys, xs = zip(*comp); trous[list(ys), list(xs)] = True
    return trous

def detourer(im, fond):
    if fond == "png":
        return im.convert("RGBA")
    a = np.asarray(im.convert("RGB")).astype(int)
    sat, lum = a.max(axis=2) - a.min(axis=2), a.mean(axis=2)
    candidat = (lum < 40) if fond == "noir" else ((sat <= 10) & (lum >= 238)) if fond == "blanc" else ((sat <= 22) & (lum >= 150))
    zone = remplir_depuis_bords(candidat)
    if fond != "noir":
        zone |= poches_blanches(a, sat, lum, zone)
    opaque = garder_principal(~zone)
    m = Image.fromarray(np.where(opaque, 255, 0).astype(np.uint8))
    m = m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    out = im.convert("RGBA"); out.putalpha(m)
    return out

if __name__ == "__main__":
    assert set(os.listdir(SRC)) == set(M), set(os.listdir(SRC)) ^ set(M)
    for f, (ident, fond) in M.items():
        im = Image.open(os.path.join(SRC, f))
        if max(im.size) > 400: im.thumbnail((400, 400), Image.LANCZOS)
        im = detourer(im, fond)
        im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())
        k = C / max(im.size); im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        t = Image.new("RGBA", (C, C)); t.paste(im, ((C - im.width) // 2, (C - im.height) // 2), im)
        t.save(os.path.join(DST, ident + ".webp"), "WEBP", quality=88, method=6)
        print(f, "→", ident)
