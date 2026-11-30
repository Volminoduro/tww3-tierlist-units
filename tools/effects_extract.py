"""Extraction des effets « par défaut » des seigneurs (et de leur trait de faction) qui modifient les stats des unités en bataille.

Pour chaque sous-type de seigneur (agent_subtype) on retient :
  - son effet de départ        : faction_starting_general_effects -> effect_bundles_to_effects_junctions ;
  - ses compétences innées     : nœuds de ses ensembles (character_skill_node_sets/_items) avec points_on_creation > 0, niveau 1
                                 -> character_skill_level_to_effects_junctions.
Seuls les effets de stats d'unités sont gardés (attaque, défense, armure, moral, vitesse, PV, force d'arme, force de tir, munitions, portée, charge).
Leur portée sur les unités vient de effect_bonus_value_ids_unit_sets -> unit_sets / unit_set_to_unit_junctions.
Les effets conditionnels (embuscade, désert, contre une race…) sont repérés par leur clé et marqués « cond » : ils ne sont pas appliqués.

Limites : les effets présents au démarrage d'une campagne mais définis dans les fichiers de départ de campagne (hors tables) sont inconnus ;
les effets de campagne (entretien, recrutement, mouvement) sont ignorés ; certains effets (résistances, sorts) ne sont pas modélisés.
"""
import re
from collections import defaultdict

# (motif de clé d'effet, stat du simulateur, en pourcentage ?) ; la nature % / points est confirmée par la localisation quand elle existe
STATS = [
    (r"stat_melee_attack", "ma", False), (r"stat_melee_defence", "md", False), (r"stat_armour", "arm", False),
    (r"stat_leadership", "ld", False), (r"stat_charge_bonus", "charge", False),
    (r"stat_weapon_strength", "ws", True), (r"stat_missile_damage", "ms", True), (r"stat_speed", "spd", True),
    (r"stat_unit_health", "hp", True), (r"stat_ammunition", "ammo", True), (r"stat_range", "range", True),
    (r"perfect_vigour", "pv", False), (r"vigour_loss|fatigue_res", "vig", True),                      # fatigue : attribut « vigueur parfaite » donné à des unités ; réduction de la perte de vigueur (valeur négative = moins de fatigue)
]
UNSUPPORTED = re.compile(r"stat_(physical_resistance|missile_resistance|magic_resistance|fire_resistance|ap_damage|miscast|reload|accuracy|damage_)")
COND = re.compile(r"(ambush|retreat|desert|forest|snow|jungle|vs_|_when_|_while_|during|siege|night|rain|underground|settlement|garrison|reinforc|naval|_sea|_in_[a-z]+$)")
ARMY_SCOPES = ("to_force",)       # effets qui touchent l'armée
CHAR_SCOPES = ("to_character",)   # effets qui touchent le seigneur seul


# Conditions d'un effet, lues dans son texte anglais (« Melee attack when fighting against Dwarfs and Greenskins », « during ambushes »…). Étiquettes : vs:<race>, ambush, retreat, terrain:<type>,
# siege, reinf, night, attack, naval, settlement. Plusieurs étiquettes = « l'une d'elles suffit ». Un effet à condition sans étiquette reconnue reçoit ["?"] (jamais appliqué).
RACE_TAGS = [("Warriors of Chaos", "wc"), ("Daemons of Chaos", "daemons"), ("Chaos Dwarfs", "chd"), ("Khornate", "khorne"), ("Nurglish", "nurgle"), ("Tzeentchian", "tzeentch"), ("Slaaneshi", "slaanesh"),
             ("armies that spread corruption", "corrupt"), ("Greenskins", "greenskin"), ("Dwarfs", "dwarf"), ("Elves", "elf"), ("Humans", "human"), ("Human", "human"), ("Ogres", "ogre"), ("Skaven", "skaven"),
             ("Lizardmen", "lizardmen"), ("Beastmen", "beastmen"), ("Bretonnia", "bretonnia"), ("Undead", "undead"), ("Norsca", "norsca"), ("Vampire Counts", "vmp"), ("Tomb Kings", "tmb"), ("Empire", "human"), ("Kislev", "human"), ("Cathay", "human")]
def cond_tags(key, label):
    L = label or ""; tags = []
    m = re.search(r"against (.+)$", L)
    if m:
        rest = m.group(1)
        for name, tag in RACE_TAGS:
            if name in rest: tags.append("vs:" + tag); rest = rest.replace(name, " ")
    for pat, tag in ((r"ambush", "ambush"), (r"retreat", "retreat"), (r"desert", "terrain:desert"), (r"snow", "terrain:snow"), (r"forest", "terrain:forest"), (r"jungle", "terrain:jungle"),
                     (r"underground|tunnel", "terrain:underground"), (r"siege|encircl", "siege"), (r"reinforc", "reinf"), (r"(?:at|during|in) night|night battle|nighttime", "night"), (r"when attacking|while attacking|when attacked", "attack"),
                     (r"naval|at sea|sea battle", "naval"), (r"settlement|garrison", "settlement")):
        if re.search(pat, L, re.I) and tag not in tags: tags.append(tag)
    if not tags and not L.strip() and COND.search(key): tags = ["?"]                       # pas de texte : on ne sait pas
    return tags


def build_effects(T, units, loc, facinfo, loc_fr=None):
    index = lambda rows, k: {r.get(k): r for r in rows if r.get(k)}
    ids = {u["id"] for u in units}

    # --- appartenance aux ensembles d'unités ---
    junc = defaultdict(list)
    for r in T.get("unit_set_to_unit_junctions", []): junc[r["unit_set"]].append(r)
    def matches(row, u):
        fields = (("unit_caste", "caste"), ("unit_category", "cat"), ("unit_class", "cls"), ("unit_record", "id"))
        if not any(row.get(f) for f, _ in fields): return False
        return all(not row.get(f) or row[f] == u.get(a) for f, a in fields)
    cache = {}
    def members(sk):
        if sk not in cache:
            rows = junc.get(sk, []); inc = [r for r in rows if r.get("exclude") != "true"]; exc = [r for r in rows if r.get("exclude") == "true"]
            cache[sk] = sorted(u["id"] for u in units if any(matches(r, u) for r in inc) and not any(matches(r, u) for r in exc))
        return cache[sk]
    eff_sets = defaultdict(set)
    for r in T.get("effect_bonus_value_ids_unit_sets", []): eff_sets[r["effect"]].add(r["unit_set"])

    def describe(effect, scope, value, src):
        key = effect
        stat = next(((s, p) for pat, s, p in STATS if re.search(pat, key)), None)
        if stat is None:
            return {"k": key, "stat": None, "unsupported": bool(UNSUPPORTED.search(key)), "src": src} if re.search(r"_stat_", key) else None
        if not (any(s in scope for s in ARMY_SCOPES) or any(s in scope for s in CHAR_SCOPES)): return None
        desc = loc.get("effects_description_" + key) or ""
        pct = ("%+n%" in desc) if desc else stat[1]
        try: v = float(value)
        except ValueError: return None
        units_ = None
        if eff_sets.get(key):
            lst = sorted({i for s in eff_sets[key] for i in members(s)})
            units_ = lst
        elif "_character_stat_" in key:
            units_ = "lord"                      # stat de personnage : le seigneur lui-même
        if any(s in scope for s in CHAR_SCOPES) and not any(s in scope for s in ARMY_SCOPES): units_ = "lord"
        if isinstance(units_, list) and len(units_) >= 0.98 * len(ids): units_ = None   # « toutes les unités » : inutile de répéter la liste
        lab = re.sub(r"\s+", " ", re.sub(r"\[\[[^\]]*\]\]", "", desc).replace("%+n%", "").replace("%+n", "").replace(":", "")).strip() or key
        tags = cond_tags(key, lab if lab != key else "")
        out = {"k": key, "stat": stat[0], "v": v, "pct": pct, "units": units_, "cond": bool(tags), "src": src, "label": lab}
        if tags: out["c"] = tags
        return out

    # --- effets par défaut de chaque sous-type de seigneur ---
    bundle_eff = defaultdict(list)
    for r in T.get("effect_bundles_to_effects_junctions", []): bundle_eff[r["effect_bundle_key"]].append(r)
    start = {r["agent_subtype"]: r["effect_bundle"] for r in T.get("faction_starting_general_effects", [])}
    skill_eff = defaultdict(list)
    for r in T.get("character_skill_level_to_effects_junctions", []):
        if r.get("level") == "1": skill_eff[r["character_skill_key"]].append(r)
    nodes = index(T.get("character_skill_nodes", []), "key")
    set_items = defaultdict(list)
    for r in T.get("character_skill_node_set_items", []): set_items[r["set"]].append(r["item"])
    sub_sets = defaultdict(list)
    for r in T.get("character_skill_node_sets", []):
        if r.get("agent_subtype_key"): sub_sets[r["agent_subtype_key"]].append(r["key"])
    agents = index(T.get("agent_subtypes", []), "key")

    lords, n_unsupported = {}, 0
    for st, ag in agents.items():
        unit = ag.get("associated_unit_override")
        raw = []
        for sk in sub_sets.get(st, []):
            for it in set_items.get(sk, []):
                n = nodes.get(it)
                if n and n.get("points_on_creation") not in ("0", "", None):
                    raw += [(r["effect_key"], r["effect_scope"], r["value"], "compétence innée") for r in skill_eff.get(n["character_skill_key"], [])]
        if st in start: raw += [(r["effect_key"], r["effect_scope"], r["value"], "trait de départ") for r in bundle_eff.get(start[st], [])]
        out, seen = [], set()
        for e, sc, v, src in raw:
            d = describe(e, sc, v, src)
            if d and (d["k"], d.get("v")) not in seen: seen.add((d["k"], d.get("v"))); out.append(d)
        if unit and (out or st in start or any(n for n in sub_sets.get(st, []))):
            lords[st] = {"unit": unit, "effects": out}
    # --- seigneurs de départ de chaque faction (choix « auto ») ---
    leaders = defaultdict(list)
    # Factions jouables au lancement de campagne (écran de sélection) dont la clé diffère de celle de la table de bataille personnalisée
    ALIAS = {"wh2_main_def_naggarond": "wh2_main_def_dark_elves", "wh2_main_hef_eataine": "wh2_main_hef_eataine_mp", "wh2_main_lzd_hexoatl": "wh2_main_lzd_lizardmen",
             "wh2_main_skv_clan_mors": "wh2_main_skv_skaven", "wh3_main_cth_the_northern_provinces": "wh3_main_cth_cathay_mp", "wh3_main_kho_exiles_of_khorne": "wh3_main_kho_khorne",
             "wh3_main_ksl_the_ice_court": "wh3_main_ksl_kislev", "wh3_main_nur_poxmakers_of_nurgle": "wh3_main_nur_nurgle", "wh3_main_ogr_goldtooth": "wh3_main_ogr_ogre_kingdoms",
             "wh3_main_sla_seducers_of_slaanesh": "wh3_main_sla_slaanesh", "wh3_main_tze_oracles_of_tzeentch": "wh3_main_tze_tzeentch"}
    for r in T.get("frontend_faction_leaders", []):
        if "political_party_chaos" in (r.get("key") or ""): continue          # variantes de la campagne Royaume du Chaos : factions croisées (Greasus sous Skrag…), ignorées
        f, st = ALIAS.get(r.get("faction"), r.get("faction")), r.get("agent_subtype_record")
        if f in facinfo and st in lords and st not in leaders[f]: leaders[f].append(st)
    # on ne garde que les seigneurs utiles (au moins un effet exploitable) ou désignés comme seigneur de départ
    keep = {st for fl in leaders.values() for st in fl} | {st for st, l in lords.items() if any(e.get("stat") for e in l["effects"])}
    lords = {st: l for st, l in lords.items() if st in keep}

    # --- arbres de compétences (niveau du seigneur, voir TODO.md point 1) ---
    # Vérifié sur les tables : la valeur d'un niveau est le TOTAL à ce niveau (rapport médian niveau 2 / niveau 1 = 2,0 ; niveau 3 / niveau 1 = 3,0 sur 1 200 effets de stats), pas un supplément.
    # Un point de compétence = un niveau de compétence ; un seigneur de niveau N dispose de N − 1 points (la compétence innée est donnée à la création : points_on_creation).
    parents = defaultdict(list)
    for r in T.get("character_skill_node_links", []): parents[r["child_key"]].append(r["parent_key"])
    by_level = defaultdict(lambda: defaultdict(list))
    for r in T.get("character_skill_level_to_effects_junctions", []): by_level[r["character_skill_key"]][r["level"]].append(r)
    sets_, set_idx = [], {}
    def sref(lst):
        key = tuple(lst)
        if key not in set_idx: set_idx[key] = len(sets_); sets_.append(list(lst))
        return set_idx[key]
    def tr_(v, L):                               # suit les renvois « {{tr:clé}} » ; une clé abrégée (« {{tr:vmp_power_name}} ») est cherchée, comme le fait le jeu, dans ui_text_replacements
        for _ in range(5):
            if not v.startswith("{{tr:"): break
            k = v[5:-2]; v = L.get(k) or L.get("ui_text_replacements_localised_text_" + k) or ""
        return v
    def nm_(k, L=None):                          # nom de la compétence (L : localisation, anglaise par défaut) ; certains noms sont des renvois « {{tr:autre_clé}} »
        L = loc if L is None else L
        v = tr_(L.get("character_skills_localised_name_" + k) or "", L)
        return v or ("" if L is not loc else k)
    # Héros : sous-types dont l'unité associée est un héros (rôle « hero ») ; leurs compétences ne modifient que leurs propres stats (profile.js).
    # Variantes de l'unité (montures, numérotées) : même base de clé, ou unité montée de units_custom_battle_mounts.
    role_of = {u["id"]: u.get("role") for u in units}
    base_ = lambda k: re.sub(r"_\d+$", "", k or "")
    mounted_of = defaultdict(list)
    for r in T.get("units_custom_battle_mounts", []):
        if r.get("base_unit") and r.get("mounted_unit"): mounted_of[r["base_unit"]].append(r["mounted_unit"])
    def variants(unit):
        b = base_(unit); out = {x for x in ids if base_(x) == b} | {x for x in mounted_of.get(unit, []) if x in ids}
        return sorted(out | ({unit} if unit in ids else set()))
    heroes = {}
    for st, ag in agents.items():
        unit = ag.get("associated_unit_override")
        if unit and role_of.get(unit) == "hero" and sub_sets.get(st): heroes[st] = {"unit": unit, "units": variants(unit)}
    # Verrous d'exclusivité : prendre la compétence K (au niveau N) verrouille tel nœud (character_skill_nodes_skill_locks)
    locks_of = defaultdict(list)
    for r in T.get("character_skill_nodes_skill_locks", []):
        if r.get("character_skill") and r.get("character_skill_node"): locks_of[r["character_skill"]].append((r["character_skill_node"], int(r.get("level") or 1)))
    bg_skill = {r["key"] for r in T.get("character_skills", []) if r.get("is_background_skill") == "true"}   # traits de personnalité tirés au hasard : pas achetables avec des points
    sk_img = {r["key"]: re.sub(r"\.png$", "", r.get("image_path") or "", flags=re.I) for r in T.get("character_skills", [])}   # icône (img/skills/<i>.png, copiée par tools/skill_icons.py)
    skills = {}
    for st in list(lords) + [h for h in heroes if h not in lords]:
        tree, pos = [], {}
        for ss in sub_sets.get(st, []):
            for it in set_items.get(ss, []):
                n = nodes.get(it)
                if not n: continue
                L = {}
                for lv, rows in by_level.get(n["character_skill_key"], {}).items():
                    effs = []
                    for r in rows:
                        d = describe(r["effect_key"], r["effect_scope"], r["value"], "")
                        if not d or not d.get("stat") or (d["cond"] and "?" in d["c"]): continue         # conditionnels sans étiquette reconnue : ignorés
                        u_ = d["units"]
                        e_ = {"s": d["stat"], "v": d["v"], "p": 1 if d["pct"] else 0, "u": sref(u_) if isinstance(u_, list) else u_}
                        if d["cond"]: e_["c"] = d["c"]
                        effs.append(e_)
                    if effs: L[lv] = effs
                if not L: continue
                pos[it] = len(tree)
                tree.append({"id": it, "k": n["character_skill_key"], "n": nm_(n["character_skill_key"]), **({"nf": nm_(n["character_skill_key"], loc_fr)} if loc_fr and nm_(n["character_skill_key"], loc_fr) else {}), "t": int(n.get("tier") or 0), "x": int(n.get("indent") or 0), "p0": int(n.get("points_on_creation") or 0), **({"bg": 1} if n["character_skill_key"] in bg_skill else {}), **({"i": sk_img[n["character_skill_key"]]} if sk_img.get(n["character_skill_key"]) else {}),
                             "rq": int(n.get("required_num_parents") or 0), "r": 0, "L": L})
        for t in tree:
            lk = [[pos[nd], lv] for nd, lv in locks_of.get(t["k"], []) if nd in pos and nd != t["id"]]
            if lk: t["lk"] = lk                                  # [index du nœud verrouillé, niveau qui verrouille]
        for t in tree: t["pa"] = [pos[p] for p in parents.get(t.pop("id"), []) if p in pos]
        if tree: skills[st] = tree

    # --- arbres technologiques (TODO.md point 3) ---
    # technology_node_sets (par culture, ou par faction : un arbre propre à la faction REMPLACE celui de la culture) -> technology_nodes (tier, prérequis, faction_key éventuelle : nœud réservé à une faction)
    # -> technology_effects_junction (effet, portée, valeur). Seuls les effets de stats d'unités sont gardés (même description que les compétences : stat, valeur, %, unités touchées, condition).
    tech_eff = defaultdict(list)
    for r in T.get("technology_effects_junction", []): tech_eff[r["technology"]].append(r)
    tparents = defaultdict(list)
    for r in T.get("technology_node_links", []): tparents[r["child_key"]].append(r["parent_key"])
    tnodes = defaultdict(list)
    for r in T.get("technology_nodes", []):
        if r.get("technology_node_set"): tnodes[r["technology_node_set"]].append(r)
    def tname(k, L=None):
        L = loc if L is None else L
        v = tr_(L.get("technologies_onscreen_name_" + k) or "", L)
        return v or ("" if L is not loc else k)
    techs = {}
    for ns in T.get("technology_node_sets", []):
        sk = ns.get("key")
        if not sk or not tnodes.get(sk): continue
        nl, pos = [], {}
        for n in tnodes[sk]:
            effs = []
            for r in tech_eff.get(n["technology_key"], []):
                d = describe(r["effect"], r["effect_scope"], r["value"], "")
                if not d or not d.get("stat") or (d["cond"] and "?" in d["c"]): continue
                u_ = d["units"]; e_ = {"s": d["stat"], "v": d["v"], "p": 1 if d["pct"] else 0, "u": sref(u_) if isinstance(u_, list) else u_}
                if d["cond"]: e_["c"] = d["c"]
                effs.append(e_)
            pos[n["key"]] = len(nl)
            nl.append({"id": n["key"], "k": n["technology_key"], "n": tname(n["technology_key"]), **({"nf": tname(n["technology_key"], loc_fr)} if loc_fr and tname(n["technology_key"], loc_fr) else {}),
                       "t": int(n.get("tier") or 0), "x": int(n.get("indent") or 0), "rp": int(n.get("research_points_required") or 0), "rq": int(n.get("required_parents") or 0), **({"fk": n["faction_key"]} if n.get("faction_key") else {}), "e": effs})
        for x in nl: x["pa"] = [pos[p] for p in tparents.get(x["id"], []) if p in pos]   # id = clé du nœud (sélection mémorisée)
        techs[sk] = {"f": ns.get("faction_key") or "", "c": ns.get("culture") or "", "n": nl}
    # --- seigneurs et héros au NIVEAU PvP (6) : compétences dépensées automatiquement (même heuristique que profile.js allocate(), mais le bénéficiaire est le personnage seul) ---
    # Chaque sous-type d'agent (seigneur ou héros) a son arbre (character_skill_node_sets) ; ses unités sont toutes les variantes <clé>_<n> de son unité associée (montures comprises).
    # Les effets conditionnels sont écartés (comme pour le profil) ; effets d'armée (portée « force ») et de personnage comptent : le personnage fait partie de son armée.
    # Résultat : lmax[id d'unité] (niveau PvP) = {stat: valeur} au format de profile.js modify() (points pour ma/md/arm/ld/charge ; % pour ws/ms/spd/hp/ammo/range/vig ; pv = 1).
    LMAX_POINTS = 0                          # points de compétence supposés pour un seigneur ou un héros SANS réglage : 0 = aucune dépense supposée (règle du PvP ordinaire non établie : niveau 6 annoncé, répartition inconnue) ; mettre 5 pour un niveau 6 réparti automatiquement
    W_ = {"ma": 1.5, "md": 1.5, "arm": 0.8, "ld": 0.4, "charge": 0.4, "ws": 1, "ms": 1, "spd": 0.3, "hp": 1, "ammo": 0.2, "range": 0.2, "vig": -0.05, "pv": 4}
    BASE_ = {"ma": 40, "md": 35, "arm": 45, "ld": 65, "charge": 35}
    uvars = defaultdict(list)
    for u in units: uvars[re.sub(r"_\d+$", "", u["id"])].append(u)
    setcache = {}
    def hits_(d, uid):
        u_ = d["units"]
        if u_ is None or u_ == "lord": return True
        if id(u_) not in setcache: setcache[id(u_)] = (u_, set(u_))
        return uid in setcache[id(u_)][1]
    lmax = {}
    for st, ag in agents.items():
        un = ag.get("associated_unit_override")
        if not un or un not in ids or not sub_sets.get(st): continue
        tree, pos = [], {}
        for ss in sub_sets[st]:
            for it in set_items.get(ss, []):
                n = nodes.get(it)
                if not n: continue
                L = {}
                for lv, rows in by_level.get(n["character_skill_key"], {}).items():
                    effs = [d for d in (describe(r["effect_key"], r["effect_scope"], r["value"], "") for r in rows) if d and d.get("stat") and not d["cond"]]
                    if effs: L[int(lv)] = effs
                if not L: continue
                pos[it] = len(tree); tree.append({"id": it, "L": L, "p0": int(n.get("points_on_creation") or 0), "rq": int(n.get("required_num_parents") or 0)})
        if not tree: continue
        for t in tree: t["pa"] = [pos[p] for p in parents.get(t["id"], []) if p in pos]
        val = lambda effs: sum(W_[d["stat"]] * (BASE_[d["stat"]] * d["v"] / 100 if d["pct"] and d["stat"] in BASE_ else d["v"]) for d in effs if d["units"] == "lord")   # comme profile.js allocateLv(…, self = true) : seuls les effets propres au personnage comptent dans le choix des compétences
        lv = [1 if t["p0"] > 0 and 1 in t["L"] else 0 for t in tree]
        for _ in range(LMAX_POINTS):
            best, bg = -1, 0
            for i, t in enumerate(tree):
                nxt = lv[i] + 1
                if nxt not in t["L"]: continue
                if t["rq"] > 0 and sum(1 for j in t["pa"] if lv[j] > 0) < t["rq"]: continue
                g = val(t["L"][nxt]) - val(t["L"].get(lv[i], []))
                if g > bg: bg, best = g, i
            if best < 0: break
            lv[best] += 1
        taken = [d for t, l in zip(tree, lv) if l > 0 for d in t["L"][l]]
        for uv in uvars.get(re.sub(r"_\d+$", "", un), []):
            m = defaultdict(float)
            for d in taken:
                if not hits_(d, uv["id"]): continue
                base = {"ma": uv["ma"], "md": uv["md"], "arm": uv["armour"], "ld": uv["ld"], "charge": uv["charge"]}.get(d["stat"])
                m[d["stat"]] += base * d["v"] / 100 if d["pct"] and base is not None else d["v"]
            m = {k: round(v, 3) for k, v in m.items() if v}
            if m: lmax[uv["id"]] = m

    if not LMAX_POINTS: lmax = {}
    return {"leaders": dict(leaders), "lords": lords, "skills": skills, "skillSets": sets_, "techs": techs, "lmax": lmax, "heroes": {st: h for st, h in heroes.items() if st in skills}}
