# Convertit les images déjà détourées (fond transparent) des dossiers « Animalerie » et « Troupes »
# en public/elements/<id>.webp : recadrage sur le dessin, carré de 96 px, WebP.
# Usage : python3 scripts/convertir-familiers-troupes.py
import importlib.util
import os
import numpy as np
from PIL import Image

# garder_principal : retire les poussières détachées du dessin (voir scripts/detourer-elements.py).
_s = importlib.util.spec_from_file_location("detourer", os.path.join(os.path.dirname(__file__), "detourer-elements.py"))
_d = importlib.util.module_from_spec(_s); _s.loader.exec_module(_d)

DST, C = "public/elements", 96
M = {
    "Animalerie": {
        "Avatar_Unicorn.webp": "unicorn", "Corbutin-png.png": "greedy_raven", "Diggy_info_2-768x551.webp": "diggy",
        "Electro_Owl_info_2.webp": "electro_owl", "Frosty_info_3-768x726.webp": "frosty",
        "L.A.S.S.I._spielt_ohne_Gras.webp": "lassi", "Mighty_Yak_info_2.webp": "mighty_yak", "Phoenix1.webp": "phoenix",
        "Poison_Lizard_info_2-724x1024.webp": "poison_lizard", "RageJelly_marketingRender03_4k-scaled.png": "angry_jelly",
        "Sneezy_info.webp": "sneezy", "Spirit_Fox_info.webp": "spirit_fox",
    },
    "Troupes": {
        "Apprenti-Gardien-768x768.png": "apprentice_warden", "Archer_info.webp": "archer", "Baby_Dragon_info.webp": "baby_dragon",
        "Balloon_info.webp": "balloon", "Barbarian_info.webp": "barbarian", "Bouliste.png": "bowler",
        "Chasseuse-de-tete-768x768.png": "headhunter", "Chevaucheur-de-Cochon.png": "hog_rider",
        "Dragon_Rider_info.webp": "dragon_rider", "Dragon_info.webp": "dragon", "Druide-768x768.png": "druid",
        "Electro_Dragon_info.webp": "electro_dragon", "Electro_Titan_info.webp": "electro_titan",
        "Fournaise-768x768.png": "furnace", "Gargouille.png": "minion", "Giant_info-1.webp": "giant",
        "Goblin_info.webp": "goblin", "Golem-de-glace-767x699.png": "ice_golem", "Golem.png": "golem",
        "Healer_info.webp": "healer", "MeteoriteGolem_withGrassbase_f61_layered_3k-1-768x768.png": "meteor_golem",
        "Miner_info.webp": "miner", "Molosse-de-lave.png": "lava_hound", "P.E.K.K.A_info.webp": "pekka",
        "Root_Rider_info-691x1024.webp": "root_rider", "Sorciere-768x768.png": "witch",
        "Sorciere-des-ruines-768x768.png": "ruin_witch", "Thrower_info-768x915.webp": "thrower",
        "Valkyrie.png": "valkyrie", "Wall_Breaker_info.webp": "wall_breaker", "Wizard_info.webp": "wizard", "Yeti_info.webp": "yeti",
    },
}

# Images dont une poussière isolée fausse le cadrage ; ailleurs, les petits morceaux (terre, éclats,
# chauves-souris) font partie du dessin et restent.
POUSSIERES = {"lassi"}

for dossier, images in M.items():
    assert set(os.listdir(dossier)) == set(images), set(os.listdir(dossier)) ^ set(images)
    for f, ident in images.items():
        im = Image.open(os.path.join(dossier, f)).convert("RGBA")
        im.thumbnail((400, 400), Image.LANCZOS)
        if ident in POUSSIERES:
            a = np.asarray(im.getchannel("A"))
            im.putalpha(Image.fromarray(np.where(_d.garder_principal(a > 24), a, 0).astype(np.uint8)))
        im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox())
        im.thumbnail((C, C), Image.LANCZOS)
        t = Image.new("RGBA", (C, C)); t.paste(im, ((C - im.width) // 2, (C - im.height) // 2), im)
        t.save(os.path.join(DST, ident + ".webp"), "WEBP", quality=88, method=6)
        print(dossier, f, "→", ident)
