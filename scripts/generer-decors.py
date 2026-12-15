#!/usr/bin/env python3
"""Génère les décors originaux du site (public/decor/*.svg) : aucun asset de Supercell.

- vallee.svg          : paysage de l'accueil (ciel, îles flottantes, cascade, collines, sapins)
- bord-parchemin.svg  : bord bas de l'en-tête (parchemin découpé en lattes irrégulières)
- herbe.svg           : texture d'herbe discrète, répétée sur le fond du site
- lisiere.svg         : lisière d'herbe, sapins et palissade au-dessus du pied de page
- icone-*.svg         : pictogrammes des étapes (marteau, potion, sablier)

Le dessin est déterministe (graine fixe) : relancer le script redonne les mêmes fichiers.
    python3 -I scripts/generer-decors.py
"""
import math
import os
import random

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "decor")
os.makedirs(OUT, exist_ok=True)
R = random.Random(19)


def ecrire(nom, svg):
    with open(os.path.join(OUT, nom), "w", encoding="utf-8") as f:
        f.write(svg.strip() + "\n")


def pts(liste):
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in liste)


# ---------------------------------------------------------------- éléments réutilisables

def nuage(cx, cy, s, ombre="#cfe3fa", opacite=1.0):
    """Cumulus : boules blanches, dessous bleuté."""
    boules = [(-1.0, 0.15, 0.55), (-0.45, -0.25, 0.75), (0.25, -0.35, 0.85), (0.9, 0.0, 0.6), (0.2, 0.2, 0.7), (-0.6, 0.3, 0.5)]
    dessous = "".join(f'<circle cx="{cx + dx * s:.1f}" cy="{cy + dy * s + 0.12 * s:.1f}" r="{r * s:.1f}" fill="{ombre}"/>' for dx, dy, r in boules)
    dessus = "".join(f'<circle cx="{cx + dx * s:.1f}" cy="{cy + dy * s:.1f}" r="{r * s * 0.97:.1f}" fill="url(#nuage)"/>' for dx, dy, r in boules)
    return f'<g opacity="{opacite}">{dessous}{dessus}</g>'


def sapin(x, y, h, teinte=0):
    """Sapin stylisé : trois étages, côté ombré plus foncé. (x, y) = pied du tronc."""
    verts = [("#2f7d3a", "#246a30", "#3f9a46"), ("#3d8f45", "#2f7a38", "#56ad55"), ("#6f9fbf", "#5f8db0", "#86b3cf")][teinte]
    clair, fonce, reflet = verts
    w = h * 0.42
    tronc = f'<rect x="{x - w * 0.07:.1f}" y="{y - h * 0.14:.1f}" width="{w * 0.14:.1f}" height="{h * 0.14:.1f}" fill="#6b4524"/>'
    etages = ""
    for i, (haut, larg) in enumerate([(0.0, 0.55), (0.25, 0.8), (0.5, 1.0)]):
        sommet = y - h + haut * h * 0.9
        base = sommet + h * 0.42
        lx = w * larg / 2
        etages += f'<polygon points="{pts([(x, sommet), (x - lx, base), (x + lx, base)])}" fill="{clair}"/>'
        etages += f'<polygon points="{pts([(x, sommet), (x + lx, base), (x + lx * 0.15, base)])}" fill="{fonce}"/>'
        etages += f'<polygon points="{pts([(x - lx * 0.05, sommet + h * 0.06), (x - lx * 0.55, base - h * 0.04), (x - lx * 0.35, base - h * 0.04)])}" fill="{reflet}" opacity=".6"/>'
    return f"<g>{tronc}{etages}</g>"


def arbre_rond(x, y, r, c1="#5fae3c", c2="#478f2c"):
    return (f'<g><rect x="{x - r * 0.12:.1f}" y="{y - r * 0.6:.1f}" width="{r * 0.24:.1f}" height="{r * 0.6:.1f}" fill="#6b4524"/>'
            f'<circle cx="{x:.1f}" cy="{y - r * 1.2:.1f}" r="{r:.1f}" fill="{c2}"/>'
            f'<circle cx="{x - r * 0.25:.1f}" cy="{y - r * 1.35:.1f}" r="{r * 0.78:.1f}" fill="{c1}"/></g>')


def maisonnette(x, y, s):
    """Maisonnette originale : murs à colombages, toit rouge, cheminée, fenêtre éclairée."""
    def P(liste):
        return pts([(x + a * s, y + b * s) for a, b in liste])
    return f"""<g>
  <polygon points="{P([(-60, 0), (60, 0), (60, -58), (-60, -58)])}" fill="#ecc88f"/>
  <polygon points="{P([(20, 0), (60, 0), (60, -58), (20, -58)])}" fill="#d3a96d"/>
  <path d="M{x - 60 * s:.1f} {y - 30 * s:.1f} H{x + 60 * s:.1f} M{x - 20 * s:.1f} {y:.1f} V{y - 58 * s:.1f} M{x + 20 * s:.1f} {y:.1f} V{y - 58 * s:.1f}" stroke="#8a5a2b" stroke-width="{5 * s:.1f}"/>
  <rect x="{x - 12 * s:.1f}" y="{y - 30 * s:.1f}" width="{24 * s:.1f}" height="{30 * s:.1f}" rx="{10 * s:.1f}" fill="#6b4524"/>
  <rect x="{x + 30 * s:.1f}" y="{y - 48 * s:.1f}" width="{18 * s:.1f}" height="{14 * s:.1f}" fill="#ffd979"/>
  <rect x="{x - 48 * s:.1f}" y="{y - 48 * s:.1f}" width="{18 * s:.1f}" height="{14 * s:.1f}" fill="#ffe8a8"/>
  <rect x="{x + 22 * s:.1f}" y="{y - 112 * s:.1f}" width="{16 * s:.1f}" height="{34 * s:.1f}" fill="#9a8f8a"/>
  <polygon points="{P([(-74, -54), (0, -112), (74, -54)])}" fill="#d0543c"/>
  <polygon points="{P([(0, -112), (74, -54), (40, -54)])}" fill="#a8402e"/>
  <polygon points="{P([(-74, -54), (74, -54), (70, -46), (-70, -46)])}" fill="#7a2e22"/>
</g>"""


def tour(x, y, s):
    """Petite tour de pierre au toit rouge (originale)."""
    def P(liste):
        return pts([(x + a * s, y + b * s) for a, b in liste])
    return f"""<g>
  <polygon points="{P([(-22, 0), (22, 0), (18, -70), (-18, -70)])}" fill="#d9d2e8"/>
  <polygon points="{P([(4, 0), (22, 0), (18, -70), (4, -70)])}" fill="#b4aacb"/>
  <rect x="{x - 6 * s:.1f}" y="{y - 52 * s:.1f}" width="{10 * s:.1f}" height="{14 * s:.1f}" rx="{5 * s:.1f}" fill="#4a3f63"/>
  <polygon points="{P([(-28, -66), (0, -108), (28, -66)])}" fill="#d0543c"/>
  <polygon points="{P([(0, -108), (28, -66), (8, -66)])}" fill="#a8402e"/>
  <path d="M{x:.1f} {y - 108 * s:.1f} V{y - 124 * s:.1f}" stroke="#5a3a1e" stroke-width="{2.5 * s:.1f}"/>
  <polygon points="{P([(0, -124), (16, -119), (0, -114)])}" fill="#ffd34d"/>
</g>"""


def roc(x, y, s, c1="#b9c3d6", c2="#8d99b2", c3="#6c7891"):
    def P(liste):
        return pts([(x + a * s, y + b * s) for a, b in liste])
    return f"""<g>
  <polygon points="{P([(-90, 0), (-70, -60), (-20, -95), (40, -88), (85, -40), (95, 0)])}" fill="{c2}"/>
  <polygon points="{P([(-70, -60), (-20, -95), (40, -88), (10, -45), (-40, -35)])}" fill="{c1}"/>
  <polygon points="{P([(40, -88), (85, -40), (95, 0), (30, 0), (10, -45)])}" fill="{c3}"/>
  <path d="M{x - 60 * s:.1f} {y - 66 * s:.1f} q{30 * s:.1f} {-26 * s:.1f} {70 * s:.1f} {-20 * s:.1f} q{-20 * s:.1f} {14 * s:.1f} {-70 * s:.1f} {20 * s:.1f}z" fill="#6fb348"/>
</g>"""


# ---------------------------------------------------------------- îles flottantes

def ile_gauche():
    top = [(95, 175), (150, 160), (230, 168), (300, 150), (380, 162), (450, 150), (520, 170)]
    contour = top + [(540, 230), (505, 300), (470, 380), (420, 440), (360, 500), (320, 540), (280, 490), (220, 430), (170, 360), (120, 280), (90, 220)]
    facettes = [
        ([(120, 200), (230, 190), (200, 300), (150, 290)], "#e3be92"),
        ([(230, 190), (340, 185), (310, 330), (200, 300)], "#d4a97f"),
        ([(340, 185), (450, 180), (430, 320), (310, 330)], "#c49573"),
        ([(450, 180), (530, 200), (505, 300), (430, 320)], "#a97b5e"),
        ([(150, 290), (200, 300), (250, 420), (190, 380)], "#c9a27c"),
        ([(200, 300), (310, 330), (300, 470), (250, 420)], "#b88c6b"),
        ([(310, 330), (430, 320), (380, 450), (300, 470)], "#9c7258"),
        ([(430, 320), (505, 300), (470, 380), (380, 450)], "#86604d"),
        ([(250, 420), (300, 470), (320, 540), (280, 490)], "#8c6852"),
        ([(300, 470), (380, 450), (360, 500), (320, 540)], "#6f5144"),
    ]
    herbe = [(88, 182), (150, 152), (230, 160), (300, 142), (380, 154), (450, 142), (525, 162), (530, 186), (480, 192), (470, 210), (430, 196), (360, 204), (330, 222), (300, 204), (240, 206), (190, 222), (160, 204), (110, 210)]
    out = f'<polygon points="{pts(contour)}" fill="#b98d6d"/>'
    out += "".join(f'<polygon points="{pts(f)}" fill="{c}"/>' for f, c in facettes)
    out += f'<polygon points="{pts(herbe)}" fill="url(#herbeIle)"/>'
    out += f'<path d="M100 178 Q300 140 520 166" stroke="#a6e07a" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>'
    # tour de guet en bois
    out += """<g>
  <path d="M250 150 L262 70 M300 150 L288 70 M255 115 L295 115" stroke="#7a4e27" stroke-width="7" stroke-linecap="round"/>
  <rect x="246" y="58" width="58" height="16" rx="3" fill="#a86f3a"/>
  <polygon points="242,60 275,30 308,60" fill="#c98a4b"/><polygon points="275,30 308,60 288,60" fill="#9c6634"/>
</g>"""
    for x, h in [(150, 70), (180, 54), (345, 64), (372, 80), (405, 58), (205, 44)]:
        out += sapin(x, 165 - (5 if x > 330 else 0), h)
    return out


def cascade():
    return """<g>
  <path d="M470 192 C478 260 482 340 478 430 C476 470 470 520 466 560 L500 560 C500 520 506 470 508 430 C512 340 508 260 498 192 Z" fill="url(#eau)"/>
  <path d="M478 210 C484 300 486 380 482 470 M490 205 C496 300 497 400 492 520" stroke="#ffffff" stroke-width="3" opacity=".7" fill="none"/>
  <ellipse cx="484" cy="560" rx="70" ry="26" fill="url(#brume)"/>
  <path d="M410 610 A110 110 0 0 1 600 560" stroke="url(#arcenciel)" stroke-width="10" fill="none" opacity=".35"/>
</g>"""


def ile_droite():
    out = ""
    colonnes = [
        (1190, 120, 1260, 470, "#a99ad0", "#8a7ab8"),
        (1250, 80, 1350, 520, "#b6a8dc", "#9282c2"),
        (1340, 60, 1450, 560, "#a596d0", "#8170b0"),
        (1440, 90, 1560, 520, "#b3a5da", "#8f80bf"),
        (1550, 120, 1640, 480, "#a395cd", "#7f6fae"),
    ]
    for x0, y0, x1, y1, c1, c2 in colonnes:
        mid = (x0 + x1) / 2
        forme = [(x0, y0 + 20), (x1, y0 + 10), (x1 - 4, y1 - 90), (x1 - 22, y1 - 30), (mid + 8, y1), (x0 + 20, y1 - 40), (x0 + 6, y1 - 110)]
        out += f'<polygon points="{pts(forme)}" fill="{c1}"/>'
        out += f'<polygon points="{pts([(mid + 5, y0 + 15), (x1, y0 + 10), (x1 - 4, y1 - 90), (x1 - 22, y1 - 30), (mid + 8, y1)])}" fill="{c2}"/>'
        out += f'<path d="M{x0 + 12} {y0 + 70} L{x1 - 12} {y0 + 64} M{x0 + 16} {y0 + 170} L{x1 - 14} {y0 + 162} M{x0 + 20} {y0 + 270} L{x1 - 16} {y0 + 262}" stroke="#7a6aa6" stroke-width="3" opacity=".5"/>'
    herbe = [(1180, 140), (1250, 100), (1340, 80), (1450, 104), (1560, 132), (1640, 128), (1640, 160), (1570, 158), (1520, 172), (1450, 134), (1400, 150), (1340, 110), (1300, 128), (1250, 132), (1210, 166)]
    out += f'<polygon points="{pts(herbe)}" fill="url(#herbeIle)"/>'
    out += tour(1400, 100, 0.9)
    for x, y, h in [(1240, 128, 70), (1270, 120, 90), (1305, 118, 62), (1470, 120, 84), (1505, 132, 66), (1590, 140, 80), (1620, 138, 58)]:
        out += sapin(x, y, h)
    return out


# ---------------------------------------------------------------- paysage complet

def vallee():
    W, H = 1600, 900
    defs = """<defs>
  <linearGradient id="ciel" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#2a55b5"/><stop offset=".42" stop-color="#4b8ee0"/>
    <stop offset=".7" stop-color="#86c5f1"/><stop offset="1" stop-color="#c9ecfb"/>
  </linearGradient>
  <radialGradient id="halo" cx=".62" cy=".36" r=".45"><stop offset="0" stop-color="#fffbe6" stop-opacity=".75"/><stop offset="1" stop-color="#fffbe6" stop-opacity="0"/></radialGradient>
  <linearGradient id="nuage" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eaf4ff"/></linearGradient>
  <linearGradient id="herbeIle" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9bdc63"/><stop offset="1" stop-color="#5fae36"/></linearGradient>
  <linearGradient id="eau" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d6f4ff"/><stop offset="1" stop-color="#9fdcf7" stop-opacity=".85"/></linearGradient>
  <radialGradient id="brume"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
  <linearGradient id="arcenciel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff6b6b"/><stop offset=".3" stop-color="#ffd34d"/><stop offset=".6" stop-color="#6fd47b"/><stop offset="1" stop-color="#6b8cff"/></linearGradient>
  <linearGradient id="colLoin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8e07b"/><stop offset="1" stop-color="#86c95c"/></linearGradient>
  <linearGradient id="colMilieu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fcb4e"/><stop offset="1" stop-color="#55a834"/></linearGradient>
  <linearGradient id="colPres" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5cb23a"/><stop offset="1" stop-color="#3b8a26"/></linearGradient>
  <linearGradient id="chemin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8cb87"/><stop offset="1" stop-color="#c9a160"/></linearGradient>
</defs>"""
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice">', defs]
    s.append(f'<rect width="{W}" height="{H}" fill="url(#ciel)"/><rect width="{W}" height="{H}" fill="url(#halo)"/>')
    # traînées de lumière
    # nuages lointains et gros cumulus
    for cx, cy, sc, op in [(640, 520, 70, .9), (820, 545, 55, .85), (1000, 520, 80, .9), (1180, 540, 60, .85), (300, 470, 120, 1), (160, 560, 110, 1), (520, 420, 90, .95), (1450, 470, 110, 1), (1300, 560, 90, 1), (930, 300, 40, .6), (760, 190, 34, .55)]:
        s.append(nuage(cx, cy, sc, opacite=op))
    # montagnes bleutées à l'horizon
    s.append(f'<polygon points="{pts([(380, 640), (460, 590), (520, 610), (600, 560), (680, 600), (760, 575), (850, 610), (940, 580), (1030, 615), (1120, 585), (1220, 625), (1220, 680), (380, 680)])}" fill="#9db6e3"/>')
    s.append(ile_gauche())
    s.append(cascade())
    s.append(ile_droite())
    # nuages qui enveloppent le pied des îles
    for cx, cy, sc in [(250, 545, 80), (400, 575, 70), (1270, 520, 85), (1420, 560, 100), (1580, 520, 90)]:
        s.append(nuage(cx, cy, sc))
    # collines lointaines, moyennes, proches
    s.append('<path d="M0 640 C160 600 320 610 460 630 C620 655 760 600 920 610 C1080 620 1220 590 1400 600 C1500 606 1560 620 1600 625 V900 H0Z" fill="url(#colLoin)"/>')
    for x, y, h in [(600, 640, 28), (630, 645, 22), (880, 618, 26), (905, 622, 20), (1120, 612, 30), (1150, 618, 24), (1180, 610, 22)]:
        s.append(sapin(x, y, h, teinte=2))
    s.append('<path d="M0 700 C200 650 380 660 560 690 C700 712 860 660 1040 668 C1240 676 1400 640 1600 660 V900 H0Z" fill="url(#colMilieu)"/>')
    s.append(maisonnette(700, 690, 0.95))
    s.append(f'<polygon points="{pts([(612, 690), (790, 690), (800, 700), (602, 700)])}" fill="#4f9a2f" opacity=".6"/>')
    for x, r in [(560, 20), (830, 24), (870, 18)]:
        s.append(arbre_rond(x, 694, r))
    # chemin qui serpente vers la maison
    s.append('<path d="M0 780 C180 730 380 740 560 770 C760 802 980 760 1180 770 C1380 780 1500 750 1600 740 V900 H0Z" fill="url(#colPres)"/>')
    # chemin qui serpente de la maison jusqu'au premier plan
    s.append('<path d="M700 692 C780 716 900 728 980 756 C1060 786 1120 840 1170 900 L1290 900 C1230 836 1160 776 1060 744 C960 714 820 708 740 692Z" fill="url(#chemin)"/>')
    s.append('<path d="M760 700 C860 716 960 736 1040 770" stroke="#f3dca3" stroke-width="4" fill="none" opacity=".7" stroke-linecap="round"/>')
    # forêts des côtés (grands sapins au premier plan)
    for x, y, h in [(40, 760, 210), (120, 800, 250), (215, 770, 180), (290, 820, 150), (10, 860, 160)]:
        s.append(sapin(x, y, h))
    for x, y, h in [(1330, 760, 160), (1400, 735, 210), (1480, 770, 240), (1560, 740, 260), (1610, 800, 200), (1440, 820, 140)]:
        s.append(sapin(x, y, h))
    s.append(roc(620, 900, 1.1))
    s.append(roc(1000, 905, 0.5, "#c3ccdc", "#9aa6bd", "#7a86a0"))
    # touffes et fleurs
    rnd = random.Random(7)
    fleurs = ""
    for _ in range(70):
        x = rnd.uniform(300, 1350)
        y = rnd.uniform(800, 895)
        if 560 < x < 700 and y > 820:
            continue
        c = rnd.choice(["#ffffff", "#fff3a6", "#ffd0e6"])
        fleurs += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rnd.uniform(2, 4):.1f}" fill="{c}" opacity=".9"/>'
    for _ in range(50):
        x = rnd.uniform(0, 1600)
        y = rnd.uniform(790, 900)
        fleurs += f'<path d="M{x:.0f} {y:.0f} l-6 -16 M{x:.0f} {y:.0f} l2 -20 M{x:.0f} {y:.0f} l8 -14" stroke="#2f7a22" stroke-width="3" stroke-linecap="round"/>'
    s.append(fleurs)
    s.append("</svg>")
    return "\n".join(s)


# ---------------------------------------------------------------- bord de l'en-tête

def bord_parchemin():
    """Lattes de parchemin de largeurs et longueurs irrégulières, fibres verticales, ombre en bas."""
    W, H = 1140, 40
    rnd = random.Random(4)
    lattes = []
    x = 0
    while x < W:
        w = min(rnd.choice([48, 56, 64, 72, 88, 96, 104, 112]), W - x)
        if W - x - w < 40:
            w = W - x
        lattes.append((x, w, rnd.choice([20, 22, 24, 26, 28, 30])))
        x += w
    lattes[-1] = (lattes[-1][0], lattes[-1][1], lattes[0][2])  # raccord du motif répété
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" preserveAspectRatio="none">',
         '<defs><linearGradient id="latte" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9c5a7"/><stop offset=".7" stop-color="#d5c0a0"/><stop offset="1" stop-color="#c9b18c"/></linearGradient></defs>']
    for x0, w, h in lattes:
        # ombre portée sur le bandeau brun
        s.append(f'<rect x="{x0 + 1}" y="0" width="{w - 1}" height="{h + 3}" rx="2" fill="#1b0f06" opacity=".45"/>')
    for x0, w, h in lattes:
        s.append(f'<rect x="{x0}" y="0" width="{w}" height="{h}" fill="url(#latte)"/>')
        s.append(f'<rect x="{x0}" y="{h - 5}" width="{w}" height="5" fill="#bba27c"/>')
        s.append(f'<rect x="{x0}" y="{h - 1.5}" width="{w}" height="1.5" fill="#9c8462"/>')
        # fibres verticales
        for _ in range(int(w / 7)):
            fx = x0 + rnd.uniform(2, w - 2)
            s.append(f'<path d="M{fx:.1f} {rnd.uniform(0, h * 0.5):.1f} V{h - rnd.uniform(1, 6):.1f}" stroke="#c4ad8a" stroke-width="{rnd.uniform(.6, 1.6):.1f}" opacity="{rnd.uniform(.25, .6):.2f}"/>')
        # petite encoche sur certaines lattes
        if rnd.random() < 0.4:
            nx = x0 + rnd.uniform(10, w - 22)
            s.append(f'<rect x="{nx:.1f}" y="{h - 5}" width="{rnd.uniform(8, 16):.1f}" height="5" fill="#2a1809"/>')
    s.append("</svg>")
    return "\n".join(s)


def herbe():
    W = 220
    rnd = random.Random(11)
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {W}" width="{W}" height="{W}">']
    for _ in range(14):
        x, y = rnd.uniform(8, W - 8), rnd.uniform(12, W - 4)
        c = rnd.choice(["#3f8a34", "#2b6526", "#4a9a3c"])
        s.append(f'<path d="M{x:.0f} {y:.0f} l-4 -10 M{x:.0f} {y:.0f} l1 -12 M{x:.0f} {y:.0f} l5 -9" stroke="{c}" stroke-width="2" stroke-linecap="round" opacity=".55"/>')
    for _ in range(3):
        x, y = rnd.uniform(10, W - 10), rnd.uniform(10, W - 10)
        s.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="2.2" fill="{rnd.choice(["#e9f7c9", "#ffe9a6", "#f7cfe0"])}" opacity=".45"/>')
    s.append("</svg>")
    return "\n".join(s)


def lisiere():
    """Bande au-dessus du pied de page : sapins, palissade, herbe."""
    W, H = 1600, 140
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice">']
    for x, h in [(40, 110), (95, 80), (150, 120), (1430, 100), (1490, 130), (1550, 90), (1595, 115)]:
        s.append(sapin(x, H - 22, h))
    # palissade en bois
    for x in range(220, 1400, 46):
        s.append(f'<polygon points="{pts([(x, H - 20), (x, H - 64), (x + 9, H - 76), (x + 18, H - 64), (x + 18, H - 20)])}" fill="#a86f3a" stroke="#3b2412" stroke-width="3"/>')
    s.append(f'<rect x="210" y="{H - 58}" width="1200" height="9" fill="#8a5a2b" stroke="#3b2412" stroke-width="3"/>')
    s.append(f'<rect x="210" y="{H - 38}" width="1200" height="9" fill="#8a5a2b" stroke="#3b2412" stroke-width="3"/>')
    bord = []
    for i in range(0, W + 1, 20):
        bord.append((i, H - 26 - (6 if (i // 20) % 2 else 0)))
    s.append(f'<polygon points="{pts([(0, H)] + bord + [(W, H)])}" fill="#3a2414"/>')
    s.append(f'<polygon points="{pts([(0, H - 14)] + [(x, y + 2) for x, y in bord] + [(W, H - 14)])}" fill="#3f8a34"/>')
    s.append("</svg>")
    return "\n".join(s)


# ---------------------------------------------------------------- pictogrammes des étapes

ICONES = {
    "icone-marteau": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <path d="M18 50 L38 30" stroke="#140b04" stroke-width="11" stroke-linecap="round"/>
  <path d="M18 50 L38 30" stroke="#a86f3a" stroke-width="6" stroke-linecap="round"/>
  <g transform="rotate(45 42 22)"><rect x="28" y="13" width="28" height="18" rx="4" fill="#ffd34d" stroke="#140b04" stroke-width="3.5"/>
  <rect x="31" y="16" width="22" height="5" rx="2" fill="#fff0b0"/></g>
</svg>""",
    "icone-potion": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <path d="M26 8 H38 V22 C48 26 54 34 54 42 C54 52 44 58 32 58 C20 58 10 52 10 42 C10 34 16 26 26 22Z" fill="#f4f0ff" stroke="#140b04" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M13 40 C20 36 44 36 51 40 C51 50 43 55 32 55 C21 55 13 50 13 40Z" fill="#e05cc7"/>
  <circle cx="24" cy="46" r="3" fill="#ffb8f0"/><circle cx="36" cy="44" r="2" fill="#ffb8f0"/>
  <rect x="23" y="4" width="18" height="7" rx="2" fill="#a86f3a" stroke="#140b04" stroke-width="3"/>
</svg>""",
    "icone-sablier": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect x="12" y="6" width="40" height="8" rx="3" fill="#a86f3a" stroke="#140b04" stroke-width="3.5"/>
  <rect x="12" y="50" width="40" height="8" rx="3" fill="#a86f3a" stroke="#140b04" stroke-width="3.5"/>
  <path d="M18 14 H46 C46 26 36 30 36 32 C36 34 46 38 46 50 H18 C18 38 28 34 28 32 C28 30 18 26 18 14Z" fill="#e8f6ff" stroke="#140b04" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M22 46 C24 40 30 38 32 38 C34 38 40 40 42 46Z M26 20 H38 C37 25 33 27 32 29 C31 27 27 25 26 20Z" fill="#ffd34d"/>
</svg>""",
}


if __name__ == "__main__":
    ecrire("vallee.svg", vallee())
    ecrire("bord-parchemin.svg", bord_parchemin())
    ecrire("herbe.svg", herbe())
    ecrire("lisiere.svg", lisiere())
    for nom, svg in ICONES.items():
        ecrire(f"{nom}.svg", svg)
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)), "octets")
