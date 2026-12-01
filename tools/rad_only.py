#!/usr/bin/env python3
"""Ajoute (ou met à jour) la zone d'explosion `ranged.rad` (rayon, m) et sa part de dégâts `xd` / `xa` (zone d'explosion) et, pour tous les tireurs, `ca` (surface d'atterrissage, m²), `mv` (vitesse initiale), `gr` (gravité, −1 = défaut), `fe` (élévation fixe), `ts` (type de visée), `mr` (portée minimale) des unités dans data/units.json et data/units.js, SANS régénérer le reste.

Usage : python tools/rad_only.py DOSSIER_DU_DUMP          (dump public Shazbot/wh3-dump : db/*_tables/data__.tsv)

Principe : convert_rpfm.py est lancé vers un dossier temporaire ; seuls les champs `ranged.rad` / `xd` / `xa` / `ca` (projectiles_explosions : detonation_radius, detonation_damage, detonation_damage_ap ; projectiles : calibration_area) sont repris,
unité par unité. Les autres champs (dont les passifs `pas`, ajoutés par d'autres outils) ne sont pas touchés.
"""
import json, os, subprocess, sys, tempfile

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
if len(sys.argv) != 2:
    sys.exit(__doc__)
tmp = tempfile.mkdtemp(prefix="rad_only_")
subprocess.run([sys.executable, os.path.join(root, "tools", "convert_rpfm.py"), sys.argv[1], "--out", tmp], check=True, stdout=subprocess.DEVNULL)
new = {u["id"]: u for u in json.load(open(os.path.join(tmp, "units.json"), encoding="utf-8"))["units"]}
p_json, p_js = os.path.join(root, "data", "units.json"), os.path.join(root, "data", "units.js")
data = json.load(open(p_json, encoding="utf-8"))
n = 0
for u in data["units"]:
    r, src = u.get("ranged"), (new.get(u["id"]) or {}).get("ranged")
    if not r:
        continue
    for k in ("ca", "mv", "gr", "fe", "ts", "mr"):      # balistique : tous les tireurs
        if src and k in src and r.get(k) != src[k]:
            r[k] = src[k]
            n += 1
    rad = (src or {}).get("rad")
    if rad:
        for k in ("rad", "xd", "xa"):
            if r.get(k) != src.get(k):
                r[k] = src.get(k)
                n += 1
    else:
        for k in ("rad", "xd", "xa"):
            if k in r:
                del r[k]
                n += 1
with open(p_json, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=1)
with open(p_js, "w", encoding="utf-8") as f:
    f.write("window.TWW3_DATA=" + json.dumps(data, ensure_ascii=False) + ";")
print(f"{n} unité(s) mise(s) à jour ; rayon présent pour {sum(1 for u in data['units'] if (u.get('ranged') or {}).get('rad'))} unités")
