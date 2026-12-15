#!/usr/bin/env python3
"""Génère data/game/research.json : troupes, sorts, engins de siège, brigades (laboratoire)
et familiers (maison des familiers) du village principal.

SOURCES : les mêmes que scripts/build-game-data.py.
    Principale : ClashKingInc/ClashKingAssets, assets/static_data/{troops,spells,pets}.json
                 et assets/translations/FR.json + EN.json (noms officiels).
    Contrôle   : chiefpansancolt/clash-of-clans-data, data/home/{troops,spells,
                 siege-machines,pets} (d'après le wiki, AVANT la mise à jour HDV 19).

LECTURE DES FICHIERS DU JEU
    - upgrade_time du niveau L = durée de la recherche L -> L+1 (le dernier niveau vaut 0) :
      on réaligne, comme pour les héros : seconds(L) = upgrade_time(L-1).
      Contrôlé sur le Barbare (niv. 3 = 1 h), le Sort de foudre (niv. 2 = 2 h) et
      L.A.S.S.I (niv. 2 = 1 j) dans la source de contrôle.
    - required_townhall du niveau L = HDV requis pour atteindre L (non décalé).
    - Niveau 1 = déblocage par la caserne / l'usine / l'atelier / la maison des familiers
      (amélioration d'un bâtiment par un ouvrier, déjà comptée dans buildings.json) : 0 s.
      HDV de déblocage = max(HDV requis du niveau 1, premier HDV où le bâtiment de production
      atteint le niveau demandé, d'après buildings.json).
    - Exclus : super troupes (boost temporaire, pas de recherche), troupes et sorts
      saisonniers ou d'événement (aucune durée), base des ouvriers.

RÈGLE "verified" : durée ET HDV requis identiques dans la source de contrôle.

COMMANDE (après scripts/build-game-data.py, mêmes dossiers source)
    python3 -I scripts/build-research-data.py \
        --ck /tmp/coc-src/ClashKingAssets/assets \
        --chief /tmp/coc-src/clash-of-clans-data/data/home \
        --buildings data/game/buildings.json \
        --out data/game/research.json
"""
import argparse
import glob
import json
import os
import re
import sys

PRODUCTION = {
    "Barracks": "barracks",
    "Dark Barracks": "dark_barracks",
    "Spell Factory": "spell_factory",
    "Dark Spell Factory": "dark_spell_factory",
    "Workshop": "siege_workshop",
    "Squad Barracks": "squad_barracks",
    "Pet House": "pet_house",
}

# Groupe d'affichage selon le bâtiment de production.
GROUPE = {
    "barracks": "troupe",
    "dark_barracks": "troupe_noire",
    "spell_factory": "sort",
    "dark_spell_factory": "sort_noir",
    "siege_workshop": "engin",
    "squad_barracks": "brigade",
    "pet_house": "familier",
}

RESOURCE_KEY = {"Elixir": "elixir", "Dark Elixir": "darkElixir", "Gold": "gold"}


def snake(s):
    s = re.sub(r"[^A-Za-z0-9]+", "_", s.replace(".", "")).strip("_").lower()
    return s


def load_items(path):
    d = json.load(open(path, encoding="utf-8"))
    return d if isinstance(d, list) else next(iter(d.values()))


def duree(t):
    if not t:
        return 0
    return ((t.get("days", 0) * 24 + t.get("hours", 0)) * 60 + t.get("minutes", 0)) * 60 + t.get("seconds", 0)


def load_chief(root):
    out = {}
    if not root:
        return out
    for f in glob.glob(os.path.join(root, "*", "*.json")):
        if os.path.basename(os.path.dirname(f)) not in ("troops", "spells", "siege-machines", "pets"):
            continue
        d = json.load(open(f, encoding="utf-8"))
        lv = {}
        for l in d.get("levels", []):
            t = l.get("researchTime") or l.get("upgradeTime")
            lv[l["level"]] = (duree(t), l.get("townHallRequired"))
        out[d.get("dataId")] = lv
    return out


def premier_hdv(buildings, bid, niveau):
    b = next((x for x in buildings if x["id"] == bid), None)
    if not b:
        return None
    ths = [l["th"] for l in b["levels"] if l["level"] >= niveau]
    return min(ths) if ths else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ck", required=True)
    ap.add_argument("--chief")
    ap.add_argument("--buildings", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    sd = os.path.join(a.ck, "static_data")
    fr = json.load(open(os.path.join(a.ck, "translations", "FR.json"), encoding="utf-8"))
    en = json.load(open(os.path.join(a.ck, "translations", "EN.json"), encoding="utf-8"))
    buildings = json.load(open(a.buildings, encoding="utf-8"))
    chief = load_chief(a.chief)

    out, ids = [], set()
    stats = {"items": 0, "levels": 0, "verified": 0, "controle": 0}
    for fn in ("troops", "spells", "pets"):
        for x in load_items(os.path.join(sd, fn + ".json")):
            if x.get("village", "home") not in (None, "home") or x.get("is_seasonal"):
                continue
            prod = PRODUCTION.get(x.get("production_building"))
            if not prod:
                continue
            lv = sorted(x.get("levels", []), key=lambda l: l["level"])
            if len(lv) < 2 or sum(l.get("upgrade_time") or 0 for l in lv) == 0:
                continue  # super troupe ou unité d'événement : aucune recherche
            unlock = premier_hdv(buildings, prod, x.get("production_building_level") or 1)
            if unlock is None:
                print(f"AVERTISSEMENT: {x['name']} : bâtiment {prod} introuvable -> ignoré", file=sys.stderr)
                continue
            unlock = max(unlock, lv[0].get("required_townhall") or 1)
            ref = chief.get(x["_id"], {})
            levels = []
            res = RESOURCE_KEY.get(x.get("upgrade_resource"))
            for i, l in enumerate(lv):
                L = l["level"]
                if i == 0:
                    entry = {"level": L, "th": unlock, "seconds": 0}
                else:
                    prev = lv[i - 1]
                    entry = {"level": L, "th": max(unlock, l.get("required_townhall") or unlock),
                             "seconds": int(prev.get("upgrade_time") or 0)}
                    cost = prev.get("upgrade_cost")
                    if res and cost:
                        entry["costs"] = {res: cost}
                r = ref.get(L)
                ok = i == 0 or (r is not None and r[0] == entry["seconds"] and r[1] == entry["th"])
                if r is not None and i > 0:
                    stats["controle"] += 1
                entry["verified"] = bool(ok)
                levels.append(entry)
                stats["levels"] += 1
                stats["verified"] += bool(ok)
            tid = (x.get("TID") or {}).get("name")
            bid = snake(en.get(tid) or x["name"])
            if bid in ids:
                bid = f"{bid}_{x['_id']}"
            ids.add(bid)
            queue = "pet" if prod == "pet_house" else "lab"
            out.append({
                "id": bid,
                "nameFr": fr.get(tid) or x["name"],
                "nameEn": x["name"],
                "category": "familier" if queue == "pet" else "recherche",
                "queue": queue,
                "group": GROUPE[prod],
                "gameId": x["_id"],
                "countByTh": {str(unlock): 1},
                "levels": levels,
            })
            stats["items"] += 1

    out.sort(key=lambda b: (list(GROUPE.values()).index(b["group"]), b["levels"][0]["th"], b["gameId"]))
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"{stats['items']} recherches, {stats['levels']} niveaux, {stats['verified']} vérifiés "
          f"({100 * stats['verified'] / max(1, stats['levels']):.1f} %), {stats['controle']} niveaux présents dans la source de contrôle")


if __name__ == "__main__":
    main()
