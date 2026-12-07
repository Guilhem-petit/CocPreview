#!/usr/bin/env python3
"""Génère data/game/buildings.json (village principal) à partir des données du jeu.

SOURCE PRINCIPALE (extraite des fichiers du client Clash of Clans)
    Dépôt public ClashKingInc/ClashKingAssets, dossier assets/static_data/
    (buildings.json, traps.json, heroes.json, guardians.json) et
    assets/translations/FR.json + EN.json (noms officiels du jeu par TID).
    Ces JSON sont produits par leur script update_static.py à partir des CSV
    du client (buildings.csv, traps.csv, heroes.csv, townhall_levels.csv...).
    Version utilisée : commit 996a639 (main, 2026-11-23) ; données statiques
    mises à jour pour l'HDV 19 le 2026-11-15 (commit 6212ddd), dernière
    modification des données statiques le 2026-11-16 (commit 6da8ce8).

SOURCE DE CONTRÔLE (indépendante, saisie manuelle d'après le wiki)
    Dépôt public chiefpansancolt/clash-of-clans-data, dossier data/home/
    (v0.19.1 du 2026-10-29, données jusqu'à l'HDV 18, AVANT la mise à jour
    HDV 19). Sert uniquement à positionner "verified".

RÈGLE "verified" (par niveau)
    true  si durée (secondes) ET HDV requis de la source principale sont
          identiques à ceux de la source de contrôle (héros : durée + niveau
          de Hall des héros requis), OU si la valeur a été recoupée
          manuellement avec une source web listée dans CORROBORATIONS.
    false sinon (valeur présente dans une seule source, ou désaccord).

COMMANDE (à relancer après chaque mise à jour du jeu)
    mkdir -p /tmp/coc-src && cd /tmp/coc-src
    git clone --depth 1 --filter=blob:none --sparse \
        https://github.com/ClashKingInc/ClashKingAssets
    git -C ClashKingAssets sparse-checkout set assets/static_data assets/translations
    git clone --depth 1 https://github.com/chiefpansancolt/clash-of-clans-data
    python3 -I scripts/build-game-data.py \
        --ck /tmp/coc-src/ClashKingAssets/assets \
        --chief /tmp/coc-src/clash-of-clans-data/data/home \
        --out data/game/buildings.json

    Le script n'utilise que la bibliothèque standard. Il affiche des
    statistiques (taux de vérification, désaccords) et des avertissements
    pour tout bâtiment inconnu de ID_MAP (nouveau bâtiment => compléter
    ID_MAP à la main). Penser aussi à mettre à jour CORROBORATIONS
    (valeurs recoupées sur le web) et meta.json.
"""
import argparse
import glob
import json
import os
import re
import sys

# game _id -> (id stable, catégorie, file)
ID_MAP = {
    1000001: ("town_hall", "utilitaire", "builder"),
    # défenses
    1000008: ("cannon", "defense", "builder"),
    1000009: ("archer_tower", "defense", "builder"),
    1000011: ("wizard_tower", "defense", "builder"),
    1000012: ("air_defense", "defense", "builder"),
    1000013: ("mortar", "defense", "builder"),
    1000015: ("builders_hut", "defense", "builder"),
    1000019: ("hidden_tesla", "defense", "builder"),
    1000021: ("x_bow", "defense", "builder"),
    1000027: ("inferno_tower", "defense", "builder"),
    1000028: ("air_sweeper", "defense", "builder"),
    1000031: ("eagle_artillery", "defense", "builder"),
    1000032: ("bomb_tower", "defense", "builder"),
    1000067: ("scattershot", "defense", "builder"),
    1000072: ("spell_tower", "defense", "builder"),
    1000077: ("monolith", "defense", "builder"),
    1000079: ("multi_gear_tower", "defense", "builder"),
    1000084: ("multi_archer_tower", "defense", "builder"),
    1000085: ("ricochet_cannon", "defense", "builder"),
    1000086: ("revenge_tower", "defense", "builder"),
    1000089: ("firespitter", "defense", "builder"),
    1000097: ("crafting_station", "defense", "builder"),
    1000102: ("super_wizard_tower", "defense", "builder"),
    1000107: ("spiky_tower", "defense", "builder"),
    1000108: ("firecracker_tower", "defense", "builder"),
    1000010: ("wall", "defense", "none"),
    # gardiens (unités défensives améliorées par un ouvrier)
    107000000: ("longshot", "defense", "builder"),
    107000001: ("smasher", "defense", "builder"),
    107000008: ("logger", "defense", "builder"),
    # ressources
    1000002: ("elixir_collector", "ressource", "builder"),
    1000003: ("elixir_storage", "ressource", "builder"),
    1000004: ("gold_mine", "ressource", "builder"),
    1000005: ("gold_storage", "ressource", "builder"),
    1000023: ("dark_elixir_drill", "ressource", "builder"),
    1000024: ("dark_elixir_storage", "ressource", "builder"),
    1000014: ("clan_castle", "ressource", "builder"),
    # armée
    1000000: ("army_camp", "armee", "builder"),
    1000006: ("barracks", "armee", "builder"),
    1000026: ("dark_barracks", "armee", "builder"),
    1000020: ("spell_factory", "armee", "builder"),
    1000029: ("dark_spell_factory", "armee", "builder"),
    1000059: ("siege_workshop", "armee", "builder"),
    1000106: ("squad_barracks", "armee", "builder"),
    # utilitaires
    1000007: ("laboratory", "utilitaire", "builder"),
    1000068: ("pet_house", "utilitaire", "builder"),
    1000070: ("blacksmith", "utilitaire", "builder"),
    1000071: ("hero_hall", "utilitaire", "builder"),
    1000105: ("guardian_shrine", "utilitaire", "builder"),
    1000093: ("helper_hut", "utilitaire", "builder"),
    1000064: ("bob_hut", "utilitaire", "builder"),
    # pièges
    12000000: ("bomb", "piege", "builder"),
    12000001: ("spring_trap", "piege", "builder"),
    12000005: ("air_bomb", "piege", "builder"),
    12000002: ("giant_bomb", "piege", "builder"),
    12000006: ("seeking_air_mine", "piege", "builder"),
    12000008: ("skeleton_trap", "piege", "builder"),
    12000016: ("tornado_trap", "piege", "builder"),
    12000020: ("giga_bomb", "piege", "builder"),
    # héros
    28000000: ("barbarian_king", "heros", "builder"),
    28000001: ("archer_queen", "heros", "builder"),
    28000002: ("grand_warden", "heros", "builder"),
    28000004: ("royal_champion", "heros", "builder"),
    28000006: ("minion_prince", "heros", "builder"),
    28000007: ("dragon_duke", "heros", "builder"),
}

RESOURCE_KEY = {"Gold": "gold", "Elixir": "elixir", "Dark Elixir": "darkElixir", "Gems": "gems"}

# Recoupements manuels (2e source = web, consulté le 2026-12-07 via recherche web).
# (id, niveau): (secondes, coût, source)
CORROBORATIONS = {
    ("town_hall", 18): (864000, 20000000, "clashclock.com / clash.ninja : HDV18 20 M d'or, 10 j après la MAJ HDV19"),
    ("town_hall", 19): (1123200, 27000000, "clashrecord.com, coc.tools, gamsgo.com : HDV19 27 M d'or, 13 j"),
    ("spiky_tower", 1): (1296000, 500000, "clashrecord.com / goblinsfarm.com : 500 000 ÉN, 15 j"),
    ("spiky_tower", 2): (1339200, 510000, "clashrecord.com / goblinsfarm.com : 510 000 ÉN, 15 j 12 h"),
    ("laboratory", 17): (1296000, 30500000, "clashrecord.com : 30,5 M d'élixir, 15 j"),
    ("air_defense", 17): (1209600, 28500000, "clashrecord.com : 28,5 M d'or, 14 j"),
    ("x_bow", 14): (1209600, 28000000, "clashrecord.com : 28 M d'or, 14 j"),
    ("builders_hut", 9): (1209600, 26000000, "clashrecord.com : 26 M d'or, 14 j"),
    ("firecracker_tower", 1): (1252800, 31000000, "cocbasedrop.com : fusion 31 M d'or, 14 j 12 h"),
}

# Bâtiments dont le nombre par HDV est douteux / non recoupé
COUNT_NOTES = {
    "cannon": "Source principale : 1 canon à l'HDV1 ; source de contrôle : 2. Valeur HDV1 à confirmer en jeu.",
    "bob_hut": "La Cabane de B.O.B se débloque via la progression de la base des ouvriers, pas via l'HDV ; le jeu la liste dès l'HDV1 (6e ouvrier).",
    "hero_hall": "Le Hall des héros est disponible dès l'HDV4 dans les données actuelles (la source de contrôle, plus ancienne, indiquait HDV7).",
    "eagle_artillery": "L'Aigle artilleur (niveau 7) est fusionné dans l'HDV17 : il disparaît du village après la fusion, bien que le jeu le compte encore aux HDV17+.",
    "crafting_station": "Le jeu ne liste l'Établi de défenses qu'à l'HDV19 dans la table de l'HDV alors que son niveau 1 demande l'HDV17 et que la source de contrôle le place à l'HDV18. Les modules des défenses fabriquées (saisonniers) ne sont pas modélisés.",
    "longshot": "Aucun décompte dans la source principale ; valeur HDV18 issue de la source de contrôle, HDV19 non confirmée (Autel des gardiens à l'HDV19).",
    "smasher": "Aucun décompte dans la source principale ; valeur HDV18 issue de la source de contrôle, HDV19 non confirmée (Autel des gardiens à l'HDV19).",
    "logger": "Aucun décompte dans la source principale ; valeur HDV18 issue de la source de contrôle, HDV19 non confirmée (Autel des gardiens à l'HDV19).",
    "guardian_shrine": "Nouveau bâtiment de l'HDV19 (un seul niveau, 0 s).",
}
# Comptes de secours (source de contrôle) quand le jeu n'en donne pas
COUNT_FALLBACK = {"longshot": {"18": 1, "19": 1}, "smasher": {"18": 1, "19": 1}, "logger": {"18": 1, "19": 1}}


def snake(name):
    return re.sub(r"[^a-z0-9]+", "_", name.lower().replace("'", "")).strip("_")


def secs(t):
    if t is None:
        return None
    if isinstance(t, (int, float)):
        return int(t)
    return t.get("days", 0) * 86400 + t.get("hours", 0) * 3600 + t.get("minutes", 0) * 60 + t.get("seconds", 0)


def load_items(path):
    return json.load(open(path, encoding="utf-8"))["items"]


def load_chief(chief_dir):
    out = {}
    if not chief_dir:
        return out
    for f in glob.glob(os.path.join(chief_dir, "**", "*.json"), recursive=True):
        try:
            d = json.load(open(f, encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if isinstance(d, dict) and "dataId" in d:
            out[d["dataId"]] = d
    return out


def chief_levels(d):
    """level -> (secondes, hdv ou niveau de hall des héros)."""
    r, sc = {}, {}
    for l in d.get("levels") or []:
        t = secs(l.get("buildTime", l.get("upgradeTime")))
        req = l.get("townHallRequired", l.get("heroHallLevelRequired"))
        if l.get("supercharge"):
            sc[l["level"]] = (t, req)
        else:
            r[l["level"]] = (t, req)
    return r, sc


def costs_of(resource, amount, alt=None):
    if amount is None or resource not in RESOURCE_KEY:
        return None
    c = {RESOURCE_KEY[resource]: amount}
    if alt in RESOURCE_KEY:
        c[RESOURCE_KEY[alt]] = amount
        c["anyOf"] = True  # payable avec l'une OU l'autre ressource (murs)
    return c


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ck", required=True, help="dossier assets/ de ClashKingAssets")
    ap.add_argument("--chief", help="dossier data/home de clash-of-clans-data (contrôle)")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    sd = os.path.join(a.ck, "static_data")
    fr = json.load(open(os.path.join(a.ck, "translations", "FR.json"), encoding="utf-8"))
    en = json.load(open(os.path.join(a.ck, "translations", "EN.json"), encoding="utf-8"))
    chief = load_chief(a.chief)

    src = []
    for fn in ("buildings", "traps", "heroes", "guardians"):
        for x in load_items(os.path.join(sd, fn + ".json")):
            if x.get("village", "home") not in (None, "home"):
                continue
            src.append((fn, x))

    name_to_id = {}
    for fn, x in src:
        name_to_id[x["name"]] = ID_MAP.get(x["_id"], (snake(x["name"]),))[0]

    # Nombre par HDV : cumul des "unlocks" de chaque niveau d'HDV (townhall_levels.csv)
    th = next(x for fn, x in src if x["_id"] == 1000001)
    cum, count_by_th = {}, {}
    for l in th["levels"]:
        for u in l.get("unlocks", []):
            cum[u["_id"]] = cum.get(u["_id"], 0) + u["quantity"]
        for gid, c in cum.items():
            count_by_th.setdefault(gid, {})[str(l["level"])] = c
    th_unlock_level = {}
    for l in th["levels"]:
        for u in l.get("unlocks", []):
            th_unlock_level.setdefault(u["_id"], l["level"])

    out, stats = [], {"levels": 0, "verified": 0, "mismatch": []}
    for fn, x in src:
        gid = x["_id"]
        if gid not in ID_MAP:
            print(f"AVERTISSEMENT: bâtiment inconnu {gid} {x['name']} ({fn}) -> ignoré, compléter ID_MAP", file=sys.stderr)
            continue
        bid, cat, queue = ID_MAP[gid]
        tid = (x.get("TID") or {}).get("name")
        c = chief.get(gid)
        cl, csc = chief_levels(c) if c else ({}, {})
        res = x.get("upgrade_resource")
        lv_src = x.get("levels", [])
        levels = []
        shifted = fn in ("heroes", "guardians")  # upgrade_time du niveau L = durée L -> L+1
        for i, l in enumerate(lv_src):
            L = l["level"]
            if shifted:
                prev = lv_src[i - 1] if i > 0 else None
                seconds = prev.get("upgrade_time", 0) if prev else 0
                cost = prev.get("upgrade_cost") if prev else 0
            else:
                seconds = l.get("build_time") or 0
                cost = l.get("build_cost")
            thr = l.get("required_townhall")
            if bid == "town_hall":
                thr = max(1, L - 1)  # niveau N de l'HDV = amélioration lancée depuis l'HDV N-1
            inferred_th = False
            if thr is None:
                thr = th_unlock_level.get(gid)
                inferred_th = True
            elif bid not in ("town_hall", "crafting_station") and gid in th_unlock_level:
                # un niveau ne peut pas précéder l'apparition du bâtiment dans la table de l'HDV
                # (ex. pièges : niveau 1 noté HDV1 dans le CSV, mais la Bombe n'apparaît qu'à l'HDV3)
                thr = max(thr, th_unlock_level[gid])
            entry = {"level": L, "th": thr, "seconds": int(seconds)}
            # vérification
            ok = False
            ref = cl.get(L)
            if ref is not None and ref[0] == entry["seconds"] and not inferred_th:
                if fn == "heroes":
                    ok = ref[1] == l.get("required_hero_tavern_level")
                elif bid == "town_hall":
                    ok = True  # la source de contrôle ne donne pas d'HDV requis pour l'HDV
                else:
                    ok = ref[1] == thr
            if not ok and (bid, L) in CORROBORATIONS:
                s, co, _ = CORROBORATIONS[(bid, L)]
                ok = s == entry["seconds"] and co == cost
            if ref is not None and ref[0] != entry["seconds"]:
                stats["mismatch"].append((bid, L, ref[0], entry["seconds"]))
            entry["verified"] = ok
            if fn == "heroes":
                entry["heroHallLevel"] = l.get("required_hero_tavern_level")
            co = costs_of(res, cost, l.get("alt_upgrade_resource"))
            if co and cost:
                entry["costs"] = co
            if l.get("merge_requirement"):
                merged = {}
                for m in l["merge_requirement"]:
                    k = (name_to_id.get(m["name"], snake(m["name"])), m["level"])
                    merged[k] = merged.get(k, 0) + 1
                entry["mergeFrom"] = [{"id": k[0], "level": k[1], "count": n} for k, n in merged.items()]
            levels.append(entry)
            stats["levels"] += 1
            stats["verified"] += ok

        b = {
            "id": bid,
            "nameFr": fr.get(tid) or x["name"],
            "nameEn": en.get(tid) or x["name"],
            "category": cat,
            "queue": queue,
            "gameId": gid,
        }
        cbt = {k: v for k, v in count_by_th.get(gid, {}).items() if v}
        count_verified = True
        if not cbt and bid in COUNT_FALLBACK:
            cbt = dict(COUNT_FALLBACK[bid])
            count_verified = False
        if c and c.get("availablePerTownHall"):
            min_th = min(l["th"] for l in levels)
            ch = {str(e["townHallLevel"]): e["count"] for e in c["availablePerTownHall"]
                  if e["townHallLevel"] >= min_th}
            for k, v in cbt.items():
                if k in ch and ch[k] != v:
                    count_verified = False
            for k, v in ch.items():
                if v and k not in cbt:
                    count_verified = False
        elif bid != "town_hall" and fn != "heroes":
            count_verified = False
        if fn == "heroes":
            # un exemplaire dès que le niveau 1 est accessible
            first = levels[0]["th"]
            cbt = {str(t): 1 for t in range(first, len(th["levels"]) + 1)}
            count_verified = True
        if bid == "town_hall":
            cbt = {str(t): 1 for t in range(1, len(levels) + 1)}
        b["countByTh"] = dict(sorted(cbt.items(), key=lambda kv: int(kv[0])))
        b["countVerified"] = count_verified and bid not in COUNT_NOTES
        b["levels"] = levels
        # supercharges (sur le dernier niveau)
        for l in lv_src:
            sc = l.get("supercharge")
            if isinstance(sc, dict) and sc.get("levels"):
                sres = sc.get("upgrade_resource", res)
                scl = []
                for s in sc["levels"]:
                    ref = csc.get(s["level"])
                    ok = bool(ref and ref[0] == s["build_time"] and ref[1] == sc.get("required_townhall"))
                    e = {"level": s["level"], "seconds": s["build_time"], "verified": ok}
                    co = costs_of(sres, s.get("build_cost"))
                    if co:
                        e["costs"] = co
                    scl.append(e)
                b["supercharge"] = {"baseLevel": l["level"], "th": sc.get("required_townhall"), "levels": scl}
        if bid in COUNT_NOTES:
            b["notes"] = COUNT_NOTES[bid]
        out.append(b)

    order = ["utilitaire", "defense", "ressource", "armee", "piege", "heros"]
    out.sort(key=lambda b: (b["id"] != "town_hall", order.index(b["category"]), b["gameId"]))
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"{len(out)} bâtiments, {stats['levels']} niveaux, {stats['verified']} vérifiés "
          f"({100*stats['verified']/stats['levels']:.1f} %)")
    print(f"{len(stats['mismatch'])} niveaux en désaccord avec la source de contrôle")


if __name__ == "__main__":
    main()
