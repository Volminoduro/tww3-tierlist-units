#!/usr/bin/env python3
"""Génère data/skills.js (arbres de compétences des seigneurs) SANS relancer tout convert_rpfm.py : lit data/units.json (unités, factions) et le dump.
Usage : python tools/skills_only.py DOSSIER_DU_DUMP [--effects] [--loc-fr DOSSIER_FR]   (--loc-fr : localisation française, .loc binaire ou TSV de RPFM : noms de compétences en français)   (ex. wh3-dump)   -- vérifie aussi que data/effects.js n'a pas dérivé (mêmes seigneurs et effets)."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from collections import defaultdict
import convert_rpfm as C
from effects_extract import build_effects
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
src = sys.argv[1]
T = C.load_tables(src, only_needed=True)
loc = {}
for t, rows in T.items():
    if t.startswith("text") or "loc" in t:
        for r in rows:
            if r.get("key"): loc[r["key"]] = r.get("text", "")
D = json.load(open(os.path.join(root, "data", "units.json"), encoding="utf-8"))
loc_fr = None
if "--loc-fr" in sys.argv:
    loc_fr = {}
    for dp, _, fs in os.walk(sys.argv[sys.argv.index("--loc-fr") + 1]):
        for fn in fs:
            path = os.path.join(dp, fn)
            if fn.endswith(".tsv"):
                for r_ in C.read_tsv(path):
                    if r_.get("key"): loc_fr[r_["key"]] = r_.get("text", "")
            elif fn.endswith(".loc"):
                for k_, t_ in C.read_loc_binary(path): loc_fr[k_] = t_
    print("localisation française :", len(loc_fr), "entrées")
eff = build_effects(T, D["units"], loc, D["facInfo"], loc_fr)
lmax = eff.pop("lmax")
skills = {"sets": eff.pop("skillSets"), "lords": eff.pop("skills"), "techs": eff.pop("techs"), "heroes": eff.pop("heroes")}   # « lords » : arbres de compétences (seigneurs ET héros) ; « heroes » : unités de chaque héros
# Technologies mutuellement exclusives : déclarées dans le script de campagne (pas dans la base) ; rechercher l'une verrouille les autres
# du même groupe (script/campaign/wh3_campaign_mutually_exclusive_techs.lua). Groupes de clés de technologies, lus par profile.js.
lua = os.path.join(src, "script", "campaign", "wh3_campaign_mutually_exclusive_techs.lua")
if os.path.exists(lua):
    body = open(lua, encoding="utf-8", errors="replace").read()
    body = body[body.find("data"):body.find("function")]
    skills["techExcl"] = [re.findall(r"\"([^\"]+)\"", g) for g in re.findall(r"\{\s*(\"[^\"]+\"(?:\s*,\s*\"[^\"]+\")+)\s*\}", body)]
    print("technologies exclusives :", len(skills["techExcl"]), "groupes")
if "--effects" in sys.argv: open(os.path.join(root, "data", "effects.js"), "w", encoding="utf-8").write("window.TWW3_EFFECTS=" + json.dumps(eff, ensure_ascii=False) + ";")   # régénère aussi effects.js (leaders, lords)
old = json.loads(open(os.path.join(root, "data", "effects.js"), encoding="utf-8").read().split("=", 1)[1].rstrip(";\n"))
print("seigneurs : nouveau", len(eff["lords"]), "ancien", len(old["lords"]), "| identiques :", sorted(eff["lords"]) == sorted(old["lords"]))
open(os.path.join(root, "data", "skills.js"), "w", encoding="utf-8").write("window.TWW3_SKILLS=" + json.dumps(skills, ensure_ascii=False, separators=(",", ":")) + ";")
# héros LÉGENDAIRES = sous-types d'agent limités à 1 exemplaire dans la campagne (agent_subtypes.cap = 1 : Felix, Gotrek, Dieter Helsnicht…) : champ `uniq` des unités (toutes variantes), lu par duelcalc.js
base_ = lambda k: re.sub(r"_\d+(_boss)?$", "", k or "")
uq = {base_(r.get("associated_unit_override")) for r in T.get("agent_subtypes", []) if r.get("cap") == "1" and r.get("associated_unit_override")}
jp = os.path.join(root, "data", "units.json"); J = json.load(open(jp, encoding="utf-8"))
sp = os.path.join(root, "data", "units.js"); tx = open(sp, encoding="utf-8").read(); pre = "window.TWW3_DATA="; tail = ";" if tx.rstrip().endswith(";") else ""
DJ = json.loads(tx[len(pre):].rstrip().rstrip(";"))
for L_ in (J["units"], DJ["units"]):
    for u in L_:
        u.pop("uniq", None); u.pop("lmax", None)
        if base_(u["id"]) in uq: u["uniq"] = True
        if u["id"] in lmax: u["lmax"] = lmax[u["id"]]
open(jp, "w", encoding="utf-8").write(json.dumps(J, ensure_ascii=False, indent=1))
open(sp, "w", encoding="utf-8").write(pre + json.dumps(DJ, ensure_ascii=False) + tail + ("\n" if tx.endswith("\n") else ""))
print("niveau PvP : stats ajoutées à", len(lmax), "unités de seigneurs et héros")
print("héros légendaires (uniques) :", sum(1 for u in J["units"] if u.get("uniq")), "unités")
print("technologies :", len(skills["techs"]), "arbres,", sum(len(v["n"]) for v in skills["techs"].values()), "nœuds dont", sum(1 for v in skills["techs"].values() for x in v["n"] if x["e"]), "avec effets de stats")
print("skills.js :", len(skills["lords"]), "seigneurs avec arbre,", sum(len(v) for v in skills["lords"].values()), "compétences,", len(skills["sets"]), "listes d'unités")
