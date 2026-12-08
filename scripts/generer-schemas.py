#!/usr/bin/env python3
"""Génère les schémas de docs/ (HTML autonome + SVG en ligne), selon les principes du skill
diagram-design : densité ~4/10, 1 à 2 nœuds focaux (accent), chaque flèche porte une information.

Habillage « Clash Progress » (choix fait : jetons collés, option (d) de l'onboarding diagram-design) :
papier crème, encre brun foncé, accent or assombri pour passer 4,5:1 en texte.

Usage : python3 scripts/generer-schemas.py   → écrit docs/architecture.html,
        docs/parcours-utilisateur.html, docs/equipe-agents.html
"""

import html
import os

RACINE = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DOCS = os.path.join(RACINE, "docs")

JETONS = {
    "paper": "#f7f3ea", "paper2": "#efe8da", "ink": "#2b2118", "muted": "#5b5146",
    "soft": "#6b6052", "rule": "rgba(43,33,24,0.14)", "accent": "#8a5a00",
    "accentTint": "rgba(242,182,50,0.18)", "link": "#2f6b3a",
}

CSS = f"""
body {{ margin: 0; background: {JETONS['paper']}; color: {JETONS['ink']};
  font: 14px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }}
figure {{ margin: 0; padding: 18px; }}
figcaption {{ font-weight: 700; font-size: 15px; margin-bottom: 4px; }}
p.note {{ color: {JETONS['soft']}; margin: 0 0 10px; font-size: 12.5px; }}
svg {{ width: 100%; height: auto; display: block; }}
"""


def boite(x, y, l, h, titre, sous="", focal=False):
    """Un nœud : rectangle arrondi, titre et sous-libellé facultatif."""
    fond = JETONS["accentTint"] if focal else JETONS["paper"]
    bord = JETONS["accent"] if focal else JETONS["ink"]
    epaisseur = 2 if focal else 1.2
    t = html.escape(titre)
    s = html.escape(sous)
    cy = y + h / 2 + (-6 if sous else 5)
    out = (f'<rect x="{x}" y="{y}" width="{l}" height="{h}" rx="10" fill="{fond}" '
           f'stroke="{bord}" stroke-width="{epaisseur}"/>'
           f'<text x="{x + l / 2}" y="{cy}" text-anchor="middle" font-weight="700" '
           f'fill="{JETONS["accent"] if focal else JETONS["ink"]}">{t}</text>')
    if sous:
        out += (f'<text x="{x + l / 2}" y="{cy + 18}" text-anchor="middle" font-size="12" '
                f'fill="{JETONS["muted"]}">{s}</text>')
    return out


def fleche(x1, y1, x2, y2, libelle="", couleur=None, pointille=False):
    """Une flèche droite avec libellé centré facultatif."""
    c = couleur or JETONS["muted"]
    tiret = ' stroke-dasharray="5 4"' if pointille else ""
    out = (f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{c}" stroke-width="1.5"'
           f'{tiret} marker-end="url(#pointe)"/>')
    if libelle:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        out += (f'<text x="{mx + 6}" y="{my - 6}" font-size="11.5" fill="{JETONS["soft"]}">'
                f'{html.escape(libelle)}</text>')
    return out


def zone(x, y, l, h, libelle):
    """Une limite (périmètre) en pointillés avec son libellé."""
    return (f'<rect x="{x}" y="{y}" width="{l}" height="{h}" rx="14" fill="none" '
            f'stroke="{JETONS["rule"]}" stroke-width="1.5" stroke-dasharray="6 5"/>'
            f'<text x="{x + 12}" y="{y + 18}" font-size="11.5" letter-spacing="1" '
            f'fill="{JETONS["soft"]}">{html.escape(libelle.upper())}</text>')


def page(titre, note, largeur, hauteur, contenu):
    defs = (f'<defs><marker id="pointe" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" '
            f'markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" '
            f'fill="{JETONS["muted"]}"/></marker></defs>')
    return (f'<!DOCTYPE html>\n<html lang="fr"><head><meta charset="utf-8">'
            f'<meta name="viewport" content="width=device-width, initial-scale=1">'
            f'<title>{html.escape(titre)} — Clash Progress</title><style>{CSS}</style></head>'
            f'<body><figure><figcaption>{html.escape(titre)}</figcaption>'
            f'<p class="note">{html.escape(note)}</p>'
            f'<svg viewBox="0 0 {largeur} {hauteur}" role="img" aria-label="{html.escape(titre)}">'
            f'{defs}{contenu}</svg></figure></body></html>\n')


def architecture():
    c = ""
    c += zone(10, 10, 300, 330, "Navigateur")
    c += boite(30, 45, 260, 56, "Pages Next.js", "accueil · analyse · résultats")
    c += boite(30, 140, 260, 56, "Moteur de calcul", "lib/engine — recalcul instantané", focal=True)
    c += boite(30, 235, 260, 56, "Vérification guidée", "confiance × impact")
    c += zone(350, 10, 330, 330, "Serveur (routes API)")
    c += boite(370, 45, 290, 56, "/api/analyse", "contrôle image → VisionProvider")
    c += boite(370, 140, 290, 56, "Calibration + cohérence HDV", "scores mesurés, niveaux ≤ max")
    c += boite(370, 235, 290, 56, "/api/calcul · /api/joueur", "même moteur · API officielle")
    c += zone(720, 10, 270, 330, "Remplaçable / externe")
    c += boite(740, 45, 230, 56, "Fournisseur de vision", "Claude · démo · futur détecteur", focal=True)
    c += boite(740, 140, 230, 56, "data/game (versionné)", "niveaux, durées, bonus")
    c += boite(740, 235, 230, 56, "eval/ captures annotées", "mesure → table de calibration")
    c += fleche(290, 73, 370, 73, "capture")
    c += fleche(660, 73, 740, 73, "image")
    c += fleche(740, 90, 660, 160, "détections brutes", pointille=True)
    c += fleche(370, 168, 290, 252, "détections calibrées")
    c += fleche(160, 235, 160, 196, "niveaux validés")
    c += fleche(740, 168, 660, 178, "règles HDV")
    c += fleche(855, 235, 855, 196, "", pointille=True)
    c += fleche(740, 263, 660, 190, "table", pointille=True)
    return page("Architecture du site",
                "Le site ne dépend que de l'interface VisionProvider : changer de modèle ne touche ni "
                "aux pages ni au moteur. Le moteur tourne côté client (recalcul instantané) et serveur.",
                1000, 350, c)


def parcours():
    etapes = [
        ("1. Importer", "fichier · photo · tag"),
        ("2. Contrôle image", "netteté, résolution"),
        ("3. Analyse IA", "type, niveau, 2 scores"),
        ("4. Confirmer HDV", "si incertain"),
        ("5. Vérifier", "gris → rouge → orange"),
        ("6. Paramètres", "ouvriers, Pass Or"),
        ("7. Résultats", "estimation, limites"),
    ]
    c, x = "", 10
    for i, (t, s) in enumerate(etapes):
        c += boite(x, 40, 146, 70, t, s, focal=(i == 4))
        if i < len(etapes) - 1:
            c += fleche(x + 146, 75, x + 166, 75)
        x += 166
    c += (f'<path d="M {10 + 166 * 6 + 73} 110 C {10 + 166 * 6 + 73} 165, {10 + 166 * 4 + 73} 165, '
          f'{10 + 166 * 4 + 73} 112" fill="none" stroke="{JETONS["link"]}" stroke-width="1.5" '
          f'stroke-dasharray="5 4" marker-end="url(#pointe)"/>'
          f'<text x="{10 + 166 * 5 + 73}" y="172" text-anchor="middle" font-size="11.5" '
          f'fill="{JETONS["link"]}">corriger un niveau → recalcul instantané</text>')
    return page("Parcours utilisateur",
                "Accueil → capture → analyse → vérification guidée → résultats. La vérification "
                "présente d'abord les éléments inconnus et peu fiables qui pèsent le plus en temps.",
                1180, 190, c)


def equipe():
    c = boite(390, 20, 220, 60, "chef-de-projet", "classe S/M/L · délègue", focal=True)
    agents = [("expert-coc", "données du jeu"), ("ingenieur-ia", "vision, calibration"),
              ("designer-ui", "DESIGN.md, charte"), ("dev-frontend", "Next.js, moteur"),
              ("seo-marketing", "textes, SEO"), ("qa-testeur", "Playwright, audit")]
    x = 10
    for nom, role in agents:
        c += boite(x, 150, 150, 60, nom, role)
        c += fleche(500, 80, x + 75, 150)
        x += 165
    c += (f'<text x="500" y="250" text-anchor="middle" font-size="12" fill="{JETONS["soft"]}">'
          f'S → haiku · effort faible   |   M → sonnet · effort moyen   |   L → opus · effort élevé'
          f'   ·   deux échecs → niveau supérieur</text>')
    return page("Équipe d'agents",
                "Ordre habituel : expert-coc → ingenieur-ia → designer-ui → dev-frontend → "
                "seo-marketing → qa-testeur. Tout passe par qa-testeur avant d'être terminé.",
                1000, 265, c)


def main():
    os.makedirs(DOCS, exist_ok=True)
    for nom, contenu in (("architecture.html", architecture()),
                         ("parcours-utilisateur.html", parcours()),
                         ("equipe-agents.html", equipe())):
        with open(os.path.join(DOCS, nom), "w", encoding="utf-8") as f:
            f.write(contenu)
        print("écrit docs/" + nom)


if __name__ == "__main__":
    main()
