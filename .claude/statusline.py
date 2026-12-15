#!/usr/bin/env python3
"""Status line Claude Code de Clash Progress.

Affiche deux barres de consommation de tokens (jour et semaine), le modèle et l'agent actif :

  Jour    [███████░░░░░] 58 %  120k / 200k tokens — reste 80k
  Semaine [███░░░░░░░░░] 24 %  340k / 1,4M tokens — reste 1,06M
  Opus · effort high · agent chef-de-projet

Sources, par ordre de priorité :
1. Les limites réelles du forfait que Claude Code transmet sur stdin
   (`rate_limits.seven_day`, `rate_limits.five_hour`) — affichées quand elles existent.
2. Sinon, les tokens comptés dans les journaux locaux (~/.claude/projects/**/*.jsonl) :
   entrée + sortie + cache, par jour et par semaine (lundi → dimanche, Europe/Paris),
   comparés au budget de .claude/token-budget.json.

Performance (< 300 ms) : les totaux par fichier sont mis en cache dans
.claude/cache/token-totals.json et un fichier n'est relu que si sa taille a changé.
"""

import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone

try:
    from zoneinfo import ZoneInfo
    PARIS = ZoneInfo("Europe/Paris")
except Exception:  # zoneinfo absent : on se rabat sur l'heure locale
    PARIS = None

ICI = os.path.dirname(os.path.abspath(__file__))
FICHIER_BUDGET = os.path.join(ICI, "token-budget.json")
FICHIER_CACHE = os.path.join(ICI, "cache", "token-totals.json")
DOSSIER_JOURNAUX = os.path.expanduser("~/.claude/projects")
BUDGET_DEFAUT = {"jour": 200000, "semaine": 1400000}
LARGEUR_BARRE = 12

VERT, ORANGE, ROUGE, GRIS, RAZ = "\033[32m", "\033[33m", "\033[31m", "\033[90m", "\033[0m"


def maintenant_paris():
    """Date et heure actuelles dans le fuseau Europe/Paris."""
    return datetime.now(PARIS) if PARIS else datetime.now()


def lire_json(chemin, defaut):
    """Lit un fichier JSON ; renvoie `defaut` s'il manque ou s'il est illisible."""
    try:
        with open(chemin, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return defaut


def couleur(pourcent):
    """Vert sous 60 %, orange de 60 à 85 %, rouge au-delà."""
    if pourcent < 60:
        return VERT
    if pourcent <= 85:
        return ORANGE
    return ROUGE


def format_tokens(n):
    """120000 → 120k ; 1400000 → 1,4M ; 1060000 → 1,06M (virgule française)."""
    n = max(0, int(n))
    if n >= 1_000_000:
        texte = f"{n / 1_000_000:.2f}".rstrip("0").rstrip(".")
        return texte.replace(".", ",") + "M"
    if n >= 1000:
        return f"{round(n / 1000)}k"
    return str(n)


def barre(pourcent):
    """Barre de LARGEUR_BARRE caractères, colorée selon le pourcentage."""
    plein = min(LARGEUR_BARRE, max(0, round(pourcent / 100 * LARGEUR_BARRE)))
    return f"{couleur(pourcent)}[{'█' * plein}{'░' * (LARGEUR_BARRE - plein)}]{RAZ}"


def cle_jour(dt):
    return dt.strftime("%Y-%m-%d")


def tokens_par_jour():
    """Totaux de tokens par jour (Europe/Paris), tous projets confondus, avec cache par fichier."""
    cache = lire_json(FICHIER_CACHE, {"fichiers": {}})
    fichiers_cache = cache.get("fichiers", {})
    nouveaux = {}
    limite_age = time.time() - 9 * 86400  # au-delà de 9 jours, inutile pour la semaine en cours
    for racine, _dossiers, noms in os.walk(DOSSIER_JOURNAUX):
        for nom in noms:
            if not nom.endswith(".jsonl"):
                continue
            chemin = os.path.join(racine, nom)
            try:
                st = os.stat(chemin)
            except OSError:
                continue
            if st.st_mtime < limite_age:
                continue
            ancien = fichiers_cache.get(chemin)
            if ancien and ancien.get("taille") == st.st_size:
                nouveaux[chemin] = ancien
                continue
            nouveaux[chemin] = {"taille": st.st_size, "jours": compter_fichier(chemin)}
    try:
        os.makedirs(os.path.dirname(FICHIER_CACHE), exist_ok=True)
        tmp = FICHIER_CACHE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"fichiers": nouveaux}, f)
        os.replace(tmp, FICHIER_CACHE)
    except OSError:
        pass
    totaux = {}
    for info in nouveaux.values():
        for jour, n in info.get("jours", {}).items():
            totaux[jour] = totaux.get(jour, 0) + n
    return totaux


def compter_fichier(chemin):
    """Somme entrée + sortie + cache de chaque réponse d'un journal, rangée par jour."""
    jours, vus = {}, set()
    try:
        with open(chemin, encoding="utf-8", errors="ignore") as f:
            for ligne in f:
                if '"usage"' not in ligne:
                    continue
                try:
                    entree = json.loads(ligne)
                except ValueError:
                    continue
                message = entree.get("message") or {}
                usage = message.get("usage") if isinstance(message, dict) else None
                if not usage:
                    continue
                # Une même réponse peut être journalisée plusieurs fois (blocs successifs).
                identifiant = message.get("id") or entree.get("requestId")
                if identifiant:
                    if identifiant in vus:
                        continue
                    vus.add(identifiant)
                total = sum(int(usage.get(k) or 0) for k in (
                    "input_tokens", "output_tokens",
                    "cache_creation_input_tokens", "cache_read_input_tokens"))
                horodatage = entree.get("timestamp")
                try:
                    dt = datetime.fromisoformat(horodatage.replace("Z", "+00:00"))
                    dt = dt.astimezone(PARIS) if PARIS else dt.astimezone()
                except Exception:
                    dt = maintenant_paris()
                jour = cle_jour(dt)
                jours[jour] = jours.get(jour, 0) + total
    except OSError:
        pass
    return jours


def ligne_budget(libelle, utilises, budget):
    pourcent = utilises / budget * 100 if budget else 0
    reste = max(0, budget - utilises)
    return (f"{libelle:<8}{barre(pourcent)} {couleur(pourcent)}{pourcent:3.0f} %{RAZ}  "
            f"{format_tokens(utilises)} / {format_tokens(budget)} tokens — reste {format_tokens(reste)}")


def ligne_limite(libelle, pourcent, reinit):
    suffixe = ""
    if reinit:
        dt = datetime.fromtimestamp(reinit, timezone.utc)
        dt = dt.astimezone(PARIS) if PARIS else dt.astimezone()
        jours = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."]
        suffixe = f" — réinitialisation {jours[dt.weekday()]} {dt.strftime('%H:%M')}"
    return f"{libelle:<8}{barre(pourcent)} {couleur(pourcent)}{pourcent:3.0f} %{RAZ}  limite réelle du forfait{suffixe}"


def main():
    try:
        donnees = json.load(sys.stdin)
    except Exception:
        donnees = {}

    budget = {**BUDGET_DEFAUT, **lire_json(FICHIER_BUDGET, {})}
    lignes = []

    # Totaux locaux (toujours calculés : ils servent au jour et au tableau de bord).
    totaux = tokens_par_jour()
    aujourdhui = maintenant_paris()
    jour = totaux.get(cle_jour(aujourdhui), 0)
    lundi = aujourdhui - timedelta(days=aujourdhui.weekday())
    semaine = sum(totaux.get(cle_jour(lundi + timedelta(days=i)), 0) for i in range(7))

    limites = donnees.get("rate_limits") or {}
    cinq_h = limites.get("five_hour") or {}
    sept_j = limites.get("seven_day") or {}

    lignes.append(ligne_budget("Jour", jour, int(budget["jour"])))
    if sept_j.get("used_percentage") is not None:
        lignes.append(ligne_limite("Semaine", float(sept_j["used_percentage"]), sept_j.get("resets_at")))
    else:
        lignes.append(ligne_budget("Semaine", semaine, int(budget["semaine"])))
    if cinq_h.get("used_percentage") is not None:
        lignes.append(ligne_limite("5 h", float(cinq_h["used_percentage"]), cinq_h.get("resets_at")))

    modele = (donnees.get("model") or {}).get("display_name") or "modèle inconnu"
    infos = [modele]
    effort = (donnees.get("effort") or {}).get("level")
    if effort:
        infos.append(f"effort {effort}")
    agent = (donnees.get("agent") or {}).get("name") or agent_actif_tableau_de_bord()
    if agent:
        infos.append(f"agent {agent}")
    lignes.append(f"{GRIS}{' · '.join(infos)}{RAZ}")

    # Expose les totaux au tableau de bord (lecture seule côté navigateur).
    ecrire_totaux_dashboard(jour, semaine, budget)
    print("\n".join(lignes))


def agent_actif_tableau_de_bord():
    """Nom du dernier sous-agent encore actif d'après outils/dashboard/activity.json."""
    activite = lire_json(os.path.join(ICI, "..", "outils", "dashboard", "activity.json"), {})
    for tache in reversed(activite.get("taches", [])):
        if not tache.get("fin"):
            return tache.get("agent")
    return None


def ecrire_totaux_dashboard(jour, semaine, budget):
    chemin = os.path.join(ICI, "..", "outils", "dashboard", "tokens.json")
    try:
        tmp = chemin + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"jour": jour, "semaine": semaine, "budget": budget,
                       "majLe": maintenant_paris().isoformat(timespec="seconds")}, f)
        os.replace(tmp, chemin)
    except OSError:
        pass


if __name__ == "__main__":
    main()
