#!/usr/bin/env python3
"""Copie les icônes des compétences (seigneurs et héros) vers img/skills/<i>.png, où <i> est le champ « i »
des nœuds de data/skills.js (image_path de la table character_skills, sans .png). À lancer après skills_only.py
ou convert_rpfm.py.
  python tools/skill_icons.py DOSSIER_UI_EXTRAIT      # ex. le dossier ui/ extrait avec RPFM
Le jeu range la plupart de ces images dans ui/campaign ui/skills ; quelques-unes sont des icônes de capacités
(ui/battle ui/ability_icons) ou d'effets (ui/campaign ui/effect_bundles) : on cherche dans cet ordre.
Ces visuels appartiennent à Creative Assembly / SEGA (projet de fan non commercial).
"""
import json, os, shutil, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
ui = sys.argv[1]
s = open(os.path.join(root, "data", "skills.js"), encoding="utf-8").read()
js = json.loads(s[s.index("{"):s.rindex("}") + 1])
want = {n["i"].lower(): n["i"] for t in js["lords"].values() for n in t if n.get("i") and not n.get("bg")}
order = [os.path.join(ui, *p) for p in (("campaign ui", "skills"), ("battle ui", "ability_icons"), ("campaign ui", "effect_bundles"))]
found = {}
for d in order:
    for dp, _, fs in os.walk(d):
        for fn in fs:
            k, ext = os.path.splitext(fn)
            k = want.get(k.lower())
            if ext.lower() == ".png" and k and k not in found: found[k] = os.path.join(dp, fn)
out = os.path.join(root, "img", "skills"); os.makedirs(out, exist_ok=True)
for k, p in found.items(): shutil.copyfile(p, os.path.join(out, k + ".png"))
miss = sorted(set(want.values()) - set(found))
print(f"{len(found)} icônes copiées dans img/skills, {len(miss)} introuvables{' : ' + ', '.join(miss) if miss else ''}")
