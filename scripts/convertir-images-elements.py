# Convertit les images fournies (dossier « Batiments clash of clans ») en public/elements/<id>.webp :
# recadrage des bords transparents, carré de 96 px, WebP. Ajouter chaque nouvelle image dans M.
import os, sys
from PIL import Image
SRC = "Batiments clash of clans"; DST = "public/elements"; C = 96
M = {
 "100px-Builder_Hut.webp":"builders_hut", "Air_Defense15.webp":"air_defense", "Arc_X_Niv_11_Sol.webp":"x_bow",
 "AtelierSiege.webp":"siege_workshop", "Camp_militaire_niv8.webp":"army_camp", "Canon_Niveau_21.webp":"cannon",
 "Caserne_niv12.webp":"barracks", "Caserne_noire_niv7.webp":"dark_barracks", "Chateau_de_clan_niv8.webp":"clan_castle",
 "Dragon_Duke.webp":"dragon_duke", "Eagle_Artillery7_Head_Down.webp":"eagle_artillery",
 "Extracteur_d%27%3Flixir_niv14.webp":"elixir_collector", "Foreuse_delixir_noir_niv6.webp":"dark_elixir_drill",
 "Giga_Bomb3.webp":"giga_bomb", "Grand_gardien.webp":"grand_warden", "Inferno_Tower10_Single.webp":"inferno_tower",
 "Laboratoire_niv9.webp":"laboratory", "Mine_d%27or_niv14.webp":"gold_mine", "Monolithe_Niv_3.webp":"monolith",
 "Mortier_Niv_16.webp":"mortar", "PrinceMinion.png":"minion_prince", "Propulseur_d%27air.webp":"air_sweeper",
 "R%3FserveBlack.webp":"dark_elixir_storage", "R%3FserveOR.webp":"gold_storage", "R%3FserveRose.webp":"elixir_storage",
 "Reine_des_archeres.webp":"archer_queen", "Roi_des_barbares.webp":"barbarian_king", "Royal_Champion.webp":"royal_champion",
 "Scattershot5.webp":"scattershot", "Tesla_Niv_15_%282%29.webp":"hidden_tesla", "Tour_%3F_Bombe_Niv_12.webp":"bomb_tower",
 "Tour_Archers_Niv_21.webp":"archer_tower", "Tour_Sorciers_niv_17.webp":"wizard_tower",
 "Usine_de_sorts_niv5.webp":"spell_factory", "Usine_de_sorts_noirs_niv4.webp":"dark_spell_factory", "Wall-18.webp":"wall",
}
fichiers = set(os.listdir(SRC)); assert fichiers == set(M), fichiers ^ set(M)
for f, i in M.items():
    im = Image.open(os.path.join(SRC, f)).convert("RGBA")
    im = im.crop(im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox())
    k = C / max(im.size); im = im.resize((max(1, round(im.width*k)), max(1, round(im.height*k))), Image.LANCZOS)
    t = Image.new("RGBA", (C, C)); t.paste(im, ((C-im.width)//2, (C-im.height)//2), im)
    t.save(os.path.join(DST, i + ".webp"), "WEBP", quality=88, method=6)
print(sorted(M.values()))
