# Paquets de modèles

Le détecteur propre au site lit son paquet dans `modeles/detecteur/` (ou `MODELE_DETECTION_DIR`) :
`modele.json`, `detection.onnx` et, si entraîné, `niveaux.onnx`. Ces fichiers sont produits par
`entrainement/entrainer.py` et ne sont pas versionnés dans git (trop lourds).
Voir `entrainement/README.md`.
