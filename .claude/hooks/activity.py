#!/usr/bin/env python3
"""Hook Claude Code : journalise l'activité des agents pour le tableau de bord.

Événements écoutés (déclarés dans .claude/settings.json) :
- PreToolUse  (outil Agent) : une délégation commence → tâche créée (agent, tâche, niveau S/M/L,
                              modèle, effort, début).
- SubagentStart             : rattache l'identifiant du sous-agent à la tâche en attente.
- SubagentStop              : fin de tâche + tokens consommés lus dans le journal du sous-agent.
- PostToolUse (outil Agent) : filet de sécurité pour clore une tâche lancée au premier plan.
- Stop                      : heure de dernière activité de la session principale (chef-de-projet).

Écrit dans outils/dashboard/activity.json. Ne bloque jamais Claude : toute erreur est ignorée.
Le niveau est lu dans le préfixe de la description de la délégation : « [M] page de vérification ».
"""

import fcntl
import json
import os
import re
import sys
from datetime import datetime

RACINE = os.environ.get("CLAUDE_PROJECT_DIR") or os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", ".."))
FICHIER = os.path.join(RACINE, "outils", "dashboard", "activity.json")
VERROU = FICHIER + ".lock"
MAX_TACHES = 500


def horodatage():
    return datetime.now().astimezone().isoformat(timespec="seconds")


def lire():
    try:
        with open(FICHIER, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {"taches": [], "session": {}}


def ecrire(donnees):
    donnees["taches"] = donnees.get("taches", [])[-MAX_TACHES:]
    tmp = FICHIER + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(donnees, f, ensure_ascii=False, indent=1)
    os.replace(tmp, FICHIER)


def niveau_depuis(description):
    m = re.match(r"\s*\[(S|M|L)\]", description or "")
    return m.group(1) if m else None


def tokens_du_journal(chemin):
    """Somme entrée + sortie + cache des réponses d'un journal de sous-agent."""
    total, vus = 0, set()
    try:
        with open(os.path.expanduser(chemin), encoding="utf-8", errors="ignore") as f:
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
                ident = message.get("id")
                if ident in vus:
                    continue
                vus.add(ident)
                total += sum(int(usage.get(k) or 0) for k in (
                    "input_tokens", "output_tokens",
                    "cache_creation_input_tokens", "cache_read_input_tokens"))
    except OSError:
        return None
    return total


def traiter(evt, donnees):
    nom = evt.get("hook_event_name")
    taches = donnees.setdefault("taches", [])

    if nom == "PreToolUse":
        entree = evt.get("tool_input") or {}
        description = entree.get("description") or ""
        taches.append({
            "id": evt.get("tool_use_id") or f"t{len(taches) + 1}",
            "agent": entree.get("subagent_type") or "general-purpose",
            "tache": re.sub(r"^\s*\[(S|M|L)\]\s*", "", description),
            "niveau": niveau_depuis(description),
            "modele": entree.get("model") or "défaut de l'agent",
            "effort": entree.get("effort"),
            "arrierePlan": entree.get("run_in_background", None),
            "debut": horodatage(),
            "fin": None,
            "tokens": None,
        })

    elif nom == "SubagentStart":
        agent_type = evt.get("agent_type")
        for t in reversed(taches):
            if not t.get("fin") and not t.get("agentId") and t.get("agent") in (agent_type, "general-purpose", None):
                t["agentId"] = evt.get("agent_id")
                t["agent"] = agent_type or t["agent"]
                break
        else:
            taches.append({"id": evt.get("agent_id"), "agentId": evt.get("agent_id"),
                           "agent": agent_type, "tache": "(délégation sans description)",
                           "niveau": None, "modele": None, "debut": horodatage(),
                           "fin": None, "tokens": None})

    elif nom == "SubagentStop":
        for t in reversed(taches):
            if t.get("agentId") == evt.get("agent_id") and not t.get("fin"):
                t["fin"] = horodatage()
                t["tokens"] = tokens_du_journal(evt.get("agent_transcript_path") or "")
                break

    elif nom == "PostToolUse":
        for t in reversed(taches):
            if t.get("id") == evt.get("tool_use_id") and not t.get("fin") and t.get("arrierePlan") is not True:
                t["fin"] = horodatage()
                break

    elif nom == "Stop":
        donnees.setdefault("session", {})["derniereActivite"] = horodatage()


def main():
    try:
        evt = json.load(sys.stdin)
        os.makedirs(os.path.dirname(FICHIER), exist_ok=True)
        with open(VERROU, "w") as verrou:
            fcntl.flock(verrou, fcntl.LOCK_EX)
            donnees = lire()
            traiter(evt, donnees)
            donnees["majLe"] = horodatage()
            ecrire(donnees)
    except Exception:
        pass  # un hook de suivi ne doit jamais gêner le travail
    sys.exit(0)


if __name__ == "__main__":
    main()
