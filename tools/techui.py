#!/usr/bin/env python3
"""Données d'AFFICHAGE de l'arbre technologique (écran façon jeu, profile.js) -> data/techui.js ; icônes d'effets -> img/techfx/.
Complète data/skills.js (« techs » : nœuds, paliers, prérequis, effets de stats appliqués) sans le modifier.

  python tools/techui.py DOSSIER_TABLES [--loc-fr DOSSIER_LOC_FR] [--icons DOSSIER_UI]
    DOSSIER_TABLES : dump (wh3-dump : db/*_tables + text/db pour l'anglais)
    --loc-fr       : localisation française exportée avec RPFM (localisation__.loc.tsv)
    --icons        : dossier « ui » extrait avec RPFM (icônes d'effets : campaign ui/effect_bundles)

Par nœud (clé de technology_nodes) : onglet, décalage en pixels, liens vers les parents (côtés d'accroche), description courte/longue FR/EN,
effets complets (texte FR/EN avec valeur et portée, icône, effet bénéfique ou non). Par arbre (technology_node_sets) : couleur, dossier du fond
(img/techui/skins/<culture>/tech_tree_bg*.png, sinon skins/default) et onglets (technology_ui_tabs : ordre, décalage de paliers, nom, image).
"""
import argparse, csv, json, os, re, shutil, sys
csv.field_size_limit(10**8)
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")

def read_tsv(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        lines = [l for l in f.read().splitlines() if l and not l.startswith("#")]
    return list(csv.DictReader(lines, delimiter="\t", quoting=csv.QUOTE_NONE)) if lines else []
def table(dump, name):
    d, out = os.path.join(dump, "db", name), []
    for fn in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        if fn.endswith(".tsv"): out += read_tsv(os.path.join(d, fn))
    return out
def loc_dir(d):
    out = {}
    for dp, _, fs in os.walk(d):
        for fn in fs:
            if fn.endswith(".tsv"):
                for r in read_tsv(os.path.join(dp, fn)):
                    if r.get("key"): out[r["key"]] = r.get("text") or ""
    return out
def resolver(L):
    def res(k):
        v = L.get(k, "")
        for _ in range(6):                           # renvois « {{tr:clé}} », y compris au milieu d'un texte ; clé abrégée -> ui_text_replacements (comme le jeu)
            w = re.sub(r"\{\{tr:([^}]+)\}\}", lambda m: L.get(m.group(1)) or L.get("ui_text_replacements_localised_text_" + m.group(1)) or "", v)
            if w == v: break
            v = w
        return v
    return res
def clean(s):
    s = re.sub(r"\[\[img:[^\]]*\]\]\[\[/img\]\]", "", s or "")
    s = re.sub(r"\[\[/?[a-z_]+(:[^\]]*)?\]\]", "", s)
    s = re.sub(r"\{\{[^}]*\}\}", "", s)
    s = re.sub(r"\\+n", "\n", s)
    return re.sub(r"[ \t]+", " ", re.sub(r"\n\s*\n+", "\n", s)).strip()
def num(v):
    try: f = float(v)
    except (TypeError, ValueError): return 0.0
    return f
def fmt(v): return str(int(v)) if float(v).is_integer() else f"{v:g}"
def fill(tpl, v):                                    # %+n -> +5 ; %n -> 5 (la valeur du jeu, déjà signée)
    tpl = tpl.replace("%+n", ("+" if v >= 0 else "") + fmt(v)).replace("%n", fmt(v))
    return tpl

ap = argparse.ArgumentParser()
ap.add_argument("dump"); ap.add_argument("--loc-fr"); ap.add_argument("--icons")
a = ap.parse_args()
en = loc_dir(os.path.join(a.dump, "text")); fr = loc_dir(a.loc_fr) if a.loc_fr else {}
ren, rfr = resolver(en), resolver(fr)
def tx(key):                                         # (anglais, français ; vide si absent)
    return clean(ren(key)), clean(rfr(key)) if fr else ""

units = json.load(open(os.path.join(root, "data", "units.json"), encoding="utf-8"))
facinfo = units.get("facInfo", {})
nodes = table(a.dump, "technology_nodes_tables")
tab_of = {r["node"]: r["tab"] for r in table(a.dump, "technology_ui_tabs_to_technology_nodes_junctions_tables")}
links = {}
for r in table(a.dump, "technology_node_links_tables"):
    if r.get("visible_in_ui") == "false": continue
    links.setdefault(r["child_key"], []).append([r["parent_key"], int(num(r.get("parent_link_position"))), int(num(r.get("child_link_position"))),
                                                 int(num(r.get("initial_descent_tiers")))])
fx_rows = {}
for r in table(a.dump, "technology_effects_junction_tables"): fx_rows.setdefault(r["technology"], []).append(r)
eff = {r["effect"]: r for r in table(a.dump, "effects_tables")}
icons_dir = os.path.join(a.icons, "campaign ui", "effect_bundles") if a.icons else None
copied = set()
def fx_icon(name):
    n = os.path.basename((name or "").replace("\\", "/"))
    if not n or not icons_dir: return ""
    src = os.path.join(icons_dir, n)
    if not os.path.exists(src): return ""
    if n not in copied:
        os.makedirs(os.path.join(root, "img", "techfx"), exist_ok=True); shutil.copy(src, os.path.join(root, "img", "techfx", n)); copied.add(n)
    return os.path.splitext(n)[0]

techs = {r["key"]: r for r in table(a.dump, "technologies_tables")}
N = {}
for r in nodes:
    k, tk = r["key"], r["technology_key"]
    fxs = []
    for e in sorted(fx_rows.get(tk, []), key=lambda e: int(num((eff.get(e["effect"]) or {}).get("priority")) or 9999)):
        v = num(e.get("value")); er = eff.get(e["effect"], {})
        if "mutually_exclusive" in e["effect"] or e["effect"] == "blank_effect": continue   # effet factice d'exclusivité (bloc dédié dans l'infobulle) et espaceur du jeu
        de, df = tx("effects_description_" + e["effect"])
        if not re.search(r"\w", de) and not re.search(r"\w", df): continue
        se, sf = tx("campaign_effect_scopes_localised_text_" + e.get("effect_scope", ""))
        good = (v >= 0) == ((er.get("is_positive_value_good") or "true") != "false")
        ic = fx_icon(er.get("icon") if v >= 0 or not er.get("icon_negative") else er.get("icon_negative"))
        fxs.append([fill(de, v) + (" " + se if se else ""), (fill(df, v) + (" " + sf if sf else "")) if df else "", 1 if good else 0, ic])
    de, df = tx("technologies_long_description_" + tk)
    if re.fullmatch(r"\[[A-Z _]+\]", de): de, df = "", ""          # « [HIDDEN] » : pas de description côté jeu
    if not de: de, df = tx("technologies_short_description_" + tk)
    o = {"tab": tab_of.get(k, ""), "ck": r.get("campaign_key") or "", "px": int(num(r.get("pixel_offset_x"))), "py": int(num(r.get("pixel_offset_y"))),
         "l": links.get(k, []), "d": de, "df": df, "fx": fxs}
    N[k] = {x: y for x, y in o.items() if y not in ("", [], 0)}

skins = os.path.join(root, "img", "techui", "skins")
def bg_of(culture):
    for c in (culture, culture.replace("wh3_main_", "wh3_dae_main_")):
        if c and os.path.exists(os.path.join(skins, c, "tech_tree_bg.png")): return "skins/" + c
    return "skins/default"
tabs = {}
for r in table(a.dump, "technology_ui_tabs_tables"):
    ne, nf = tx("technology_ui_tabs_localised_name_" + r["key"])
    img = f"skins/default/tech_tree_tab_{r['key']}.png"
    tabs[r["key"]] = {"o": int(num(r.get("sort_order"))), "off": int(num(r.get("tier_offset"))), "n": ne, "nf": nf,
                      "img": img if os.path.exists(os.path.join(root, "img", "techui", img)) else ""}
S = {}
for r in table(a.dump, "technology_node_sets_tables"):
    cul = r.get("culture") or (facinfo.get(r.get("faction_key") or "", {}) or {}).get("culture", "")
    S[r["key"]] = {"col": r.get("colour_hex") or "", "bg": bg_of(cul)}
out = {"sets": S, "tabs": tabs, "nodes": N}
with open(os.path.join(root, "data", "techui.js"), "w", encoding="utf-8") as f:
    f.write("window.TWW3_TECHUI=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(f"{len(N)} nœuds ({sum(1 for v in N.values() if v.get('fx'))} avec effets, {sum(len(v.get('fx', [])) for v in N.values())} effets, "
      f"{sum(1 for v in N.values() if v.get('df'))} descriptions FR) ; {len(S)} arbres ({sum(1 for v in S.values() if v['bg'] != 'skins/default')} avec fond de race) ; "
      f"{len(tabs)} onglets ; {len(copied)} icônes d'effets copiées")
