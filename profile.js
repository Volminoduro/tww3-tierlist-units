"use strict";
/* Profil de campagne GLOBAL (« Ma campagne »), voir TODO.md point 0.
   Un profil = une faction + son seigneur (niveau, compétences et technologies viendront s'y ajouter : points 1 et 3). Il produit des modificateurs PAR UNITÉ
   (ma, md, arm, ld, charge en points ; ws, ms, spd, hp, ammo, range en %), exactement ceux que le Combat applique déjà au seigneur d'une armée (data/effects.js).
   NIVEAU du seigneur (TODO point 1) : un curseur 1 à 40 donne N − 1 points de compétence, dépensés automatiquement (arbres de data/skills.js, voir allocate()). La valeur d'un niveau de compétence est le TOTAL à ce niveau (vérifié : rapport médian niveau 2 / niveau 1 = 2,0).
   Ici ils sont appliqués aux STATS des unités (D.units modifiées sur place, valeurs d'origine gardées dans u._b) : tier list, unités par faction, fiche d'unité et
   Combat lisent donc tous les stats modifiées, et les rangs « Top / Bottom % » se recalculent d'eux-mêmes. Seules les unités de la faction choisie sont touchées
   (un bonus « toutes les unités » ne gonfle pas les unités des autres factions). Les duels sont rejoués automatiquement pour le profil (campduels.js).
   Le Combat n'ajoute pas une seconde fois l'effet du même seigneur (u._pm = « déjà modifiée par le profil », lu par battle.js). État mémorisé (PREF « profile »). */
const PROFILE = {on: false, fac: null, lord: "auto", level: 1, st: null, n: 0, alloc: [], sv: null, fromSave: false, condEff: [], techList: [], techSig: ""};   // technologies : par faction (TECHST), voir plus bas
(() => {
  const FX = window.TWW3_EFFECTS || {leaders: {}, lords: {}};
  let SK = window.TWW3_SKILLS || {lords: {}, sets: []}, SK_LOADED = !!window.TWW3_SKILLS, _skP = null, _skInited = false;
  const UN = UNIT_BY_ID;   // table identifiant -> unité (util.js)
  const LAB = {ma: "Attaque", md: "Défense", arm: "Armure", ld: "Moral", charge: "Charge", ws: "Force d'arme", ms: "Force de tir", spd: "Vitesse", hp: "PV", ammo: "Munitions", range: "Portée", vig: "Perte de vigueur", pv: "Vigueur parfaite"};
  const esc = htmlEsc;
  /* Valeurs d'origine de chaque unité (avant tout profil) */
  for (const u of D.units) u._b = {ma: u.ma, md: u.md, armour: u.armour, ld: u.ld, charge: u.charge, speed: u.speed, hp: u.hp, m: {...u.melee}, r: u.ranged ? {...u.ranged} : null};

  const facs = Object.keys(FX.leaders).filter(f => D.facInfo[f]);                          // factions dont on connaît le seigneur de départ
  const inFac = (u, f) => u.factions.includes(f);                                          // périmètre : disponible dans cette faction (indépendant des filtres DLC / renom)
  const lordLabel = st => { const l = FX.lords[st], u = l && UN[l.unit]; return u ? u.name : st.replace(/^wh\d*_[a-z0-9]+_[a-z]{3}_/, "").replace(/_/g, " "); };
  const autoLord = f => (FX.leaders[f] || [])[0] || null;
  const lordChoices = f => Object.keys(FX.lords).filter(st => { const u = UN[FX.lords[st].unit]; return u ? inFac(u, f) : (FX.leaders[f] || []).includes(st); })
    .sort((a, b) => lordLabel(a).localeCompare(lordLabel(b), "fr"));
  const effOf = st => { const l = st && FX.lords[st]; return l ? l.effects.filter(e => e.stat && !e.cond) : []; };
  const hits = (e, u, lord) => e.units == null || (e.units === "lord" ? !!lord && u.id === lord.unit : (e.units instanceof Set ? e.units.has(u.id) : e.units.includes(u.id)));

  /* Modificateurs d'une unité (même conversion que le Combat : un effet en % sur une stat « en points » devient des points) */
  function modsFor(u, lord, eff) {
    const m = {};
    for (const x of eff) { if (!hits(x, u, lord)) continue;
      addEffect(m, x, u); }
    return m;
  }
  /* Seigneurs et héros au NIVEAU PvP (6, bataille personnalisée / multijoueur : 5 points de compétence dépensés automatiquement, lordmax.js) : stats de base de la tier list, des fiches et des duels précalculés.
     Un personnage réglé à part (seigneur d'une faction affichée, héros réglé, mode Max) reçoit à la place ses compétences selon ce réglage (pas de cumul). u._bb = stats de départ des duels (campduels.js). */
  const PVP_LV = 1;   // niveau par défaut des réglages « Seigneur… » / « Héros… » : aucune dépense de points supposée (règle du PvP ordinaire non établie ; 6 serait le niveau, voir README)
  function baseline(u, skip) {
    if (u.lmax && !skip) LordMax.apply(u);
    u._bb = {ma: u.ma, md: u.md, armour: u.armour, ld: u.ld, charge: u.charge, speed: u.speed, hp: u.hp, m: {...u.melee}, r: u.ranged ? {...u.ranged} : null};
  }
  function restore(u) {
    const b = u._b; u.ma = b.ma; u.md = b.md; u.armour = b.armour; u.ld = b.ld; u.charge = b.charge; u.speed = b.speed; u.hp = b.hp;
    u.melee = {...b.m}; u.ranged = b.r ? {...b.r} : null; u._pm = false; u._lm = false; u.vig = 0; u.pvx = false;
  }
  function modify(u, m) {
    const p = v => 1 + (v || 0) / 100;
    u.ma += m.ma || 0; u.md += m.md || 0; u.ld += m.ld || 0; u.charge += m.charge || 0; u.armour = u.armour >= 100 ? u.armour : Math.min(100, u.armour + (m.arm || 0));
    u.speed *= p(m.spd); u.hp *= p(m.hp);
    if (m.ws) { u.melee.dmg *= p(m.ws); u.melee.ap *= p(m.ws); u.melee.bvi *= p(m.ws); u.melee.bvl *= p(m.ws); }
    if (u.ranged) {
      if (m.ms) { u.ranged.dmg *= p(m.ms); u.ranged.ap *= p(m.ms); }
      if (m.range) u.ranged.range *= p(m.range);
      if (m.ammo && u.ranged.ammo) u.ranged.ammo *= p(m.ammo);
    }
    if (m.vig) u.vig = (u.vig || 0) + m.vig; if (m.pv) u.pvx = true;                          // fatigue : lu par sim.js (u.vig en %, u.pvx = vigueur parfaite)
    u._pm = true;
  }

  /* ---------- Compétences : dépense automatique des points ---------- */
  const SETS = {}, setOf = i => (SETS[i] ??= new Set(SK.sets[i]));
  const maxLv = t => Math.max(...Object.keys(t.L).map(Number));
  /* Valeur approximative d'une unité de chaque stat (en % de puissance) ; ×  la part de la faction touchée par l'effet. Heuristique : le but est d'ordonner les compétences, pas de mesurer leur gain exact. */
  const W = {ma: 1.5, md: 1.5, arm: 0.8, ld: 0.4, charge: 0.4, ws: 1, ms: 1, spd: 0.3, hp: 1, ammo: 0.2, range: 0.2, vig: -0.05, pv: 4}, BASE = {ma: 40, md: 35, arm: 45, ld: 65, charge: 35};
  const RANGED_ONLY = new Set(["ms", "ammo", "range"]);
  let pool = null, poolFac = null, ALLOC_FAC = null, ALLOC_SELF = false; const memo = {};
  const getPool = () => { if (poolFac !== ALLOC_FAC) { poolFac = ALLOC_FAC; pool = D.units.filter(u => inFac(u, ALLOC_FAC) && u.role !== "lord" && u.role !== "hero" && !u.ror); Object.keys(memo).forEach(k => delete memo[k]); } return pool; };
  const cover = e => {                                   // part de la faction qui profite de l'effet (héros : seuls ses propres effets comptent)
    if (ALLOC_SELF) return e.u === "lord" ? 1 : 0;
    if (e.u === "lord") return 0.04;                     // le seigneur seul : un modèle sur ~25
    const P = getPool(), ranged = RANGED_ONLY.has(e.s), key = (e.u === null ? "a" : e.u) + (ranged ? "r" : "m");
    return memo[key] ??= (P.filter(u => (e.u === null || setOf(e.u).has(u.id)) && (!ranged || u._b.r)).length / Math.max(1, P.length));
  };
  const effValue = effs => effs.reduce((a, e) => a + (e.c ? 0 : 1) * W[e.s] * (e.p && BASE[e.s] ? BASE[e.s] * e.v / 100 : e.v) * cover(e), 0);
  /* Valeur des seuls effets « contre une race » (étiquettes « vs:… » toutes connues) : même barème, multiplié par le nombre d'étiquettes de race */
  const vsValue = effs => effs.reduce((a, e) => { const n = e.c && !e.c.includes("?") ? e.c.filter(g => g.startsWith("vs:")).length : 0; return n ? a + n * effValue([{...e, c: undefined}]) : a; }, 0);
  const atLevel = (t, l) => (l > 0 ? t.L[l] || [] : []);
  /* Règles d'un arbre de compétences (seigneurs et héros, data/skills.js) :
     - les traits de personnalité (bg) sont tirés au hasard par le jeu : jamais achetables ;
     - prérequis : au moins required_num_parents parents avec un point (0 = tous les parents), comme pour les technologies ;
     - exclusivité (character_skill_nodes_skill_locks, champ lk = [[nœud verrouillé, niveau]]) : prendre une compétence à ce niveau verrouille l'autre. */
  const skNeed = t => t.rq > 0 ? Math.min(t.rq, t.pa.length) : t.pa.length;
  const skLockedBy = (tree, lv, i) => tree.findIndex((t, j) => j !== i && lv[j] > 0 && (t.lk || []).some(([x, l]) => x === i && lv[j] >= l));   // -1 : libre
  const skCanAdd = (tree, lv, i) => { const t = tree[i]; return !t.bg && lv[i] < maxLv(t) && !!t.L[lv[i] + 1] && t.pa.filter(j => lv[j] > 0).length >= skNeed(t) && skLockedBy(tree, lv, i) < 0; };
  const skInnate = tree => tree.map(t => (t.p0 > 0 && t.L[1] && !t.bg ? 1 : 0));                     // compétence innée : donnée à la création
  const skSpent = (tree, lv) => lv.reduce((a, l, i) => a + Math.max(0, l - (tree[i].p0 > 0 && !tree[i].bg ? 1 : 0)), 0);
  /* Dépense `points` points : à chaque étape on prend l'option qui apporte le plus par point dépensé (valeur ajoutée par rapport au niveau actuel).
     Une option est soit un niveau de plus d'une compétence accessible, soit une compétence encore bloquée avec les prérequis qui lui manquent
     (chacun au niveau 1) : ainsi une ligne dont la première compétence n'apporte rien à la faction (malus ennemi, effet hors stats) est quand même
     ouverte si la suite en vaut la peine.
     Quand plus aucune option n'améliore les stats permanentes, les points RESTANTS vont aux effets « contre une race » (utiles en Combat et dans les Compositions selon l'adversaire) :
     ils ne prennent donc jamais la place d'un bonus permanent, et une option qui ferait baisser une stat permanente est écartée. Pas pour un héros (ses effets conditionnels ne sont pas appliqués).
     fac : faction dont on mesure la part d'unités touchées ; self : héros (seuls ses propres effets comptent). Renvoie les niveaux par nœud. */
  function allocateLv(st, points, fac, self) {
    ALLOC_FAC = fac; if (ALLOC_SELF !== !!self) { ALLOC_SELF = !!self; Object.keys(memo).forEach(k => delete memo[k]); }
    const tree = SK.lords[st] || [], lv = skInnate(tree);
    /* Nœuds à prendre au niveau 1 pour débloquer i (i compris), ou null si c'est impossible (personnalité, verrou, pas de niveau 1) */
    const pathTo = (i, take, seen) => {
      if (lv[i] > 0 || take.has(i)) return true;
      const t = tree[i]; if (t.bg || !t.L[1] || seen.has(i) || skLockedBy(tree, lv, i) >= 0) return false;
      seen.add(i);
      let miss = skNeed(t) - t.pa.filter(j => lv[j] > 0 || take.has(j)).length;
      for (const j of t.pa) { if (miss <= 0) break; if (lv[j] > 0 || take.has(j)) continue;
        const tk = new Set(take); if (pathTo(j, tk, seen)) { tk.forEach(x => take.add(x)); miss--; } }
      if (miss > 0) return false;
      take.add(i); return true;
    };
    let val = effValue, vsPass = false;
    for (let left = points; left > 0;) {
      let best = null, br = 0;
      tree.forEach((t, i) => {
        if (skCanAdd(tree, lv, i)) {
          const g = val(t.L[lv[i] + 1]) - val(atLevel(t, lv[i]));
          if (g > br && (!vsPass || effValue(t.L[lv[i] + 1]) >= effValue(atLevel(t, lv[i])))) { br = g; best = [i]; }
        } else if (lv[i] === 0 && t.L[1] && !t.bg) {
          const take = new Set(); if (!pathTo(i, take, new Set()) || take.size > left || take.size < 2) return;
          const g = [...take].reduce((a, j) => a + val(tree[j].L[1]), 0) / take.size;
          if (g > br && (!vsPass || [...take].every(j => effValue(tree[j].L[1]) >= 0))) { br = g; best = [...take]; }
        }
      });
      if (!best) { if (vsPass || self) break; vsPass = true; val = vsValue; continue; }
      best.forEach(i => { lv[i]++; }); left -= best.length;
    }
    return lv;
  }
  /* Liste des compétences prises (affichage et effets) à partir des niveaux par nœud */
  const allocList = (st, lv) => { const tree = SK.lords[st] || [];
    return tree.map((t, i) => ({i, n: (window.LANG === "en" ? t.n : (t.nf || t.n)), lv: lv[i] || 0, max: maxLv(t), effs: atLevel(t, lv[i] || 0), innate: t.p0 > 0})).filter(x => x.lv > 0); };
  function allocate(st, points, fac, self) { return allocList(st, allocateLv(st, points, fac === undefined ? PROFILE.fac : fac, self)); }
  const toEff = (e, src, label) => ({stat: e.s, v: e.v, pct: !!e.p, units: e.u === null ? null : e.u === "lord" ? "lord" : setOf(e.u), cond: !!e.c, c: e.c, label: label || "", src: src || "compétence"});
  /* ---------- Technologies (TODO point 3) : arbre de la faction (un arbre propre à la faction remplace celui de sa culture), nœuds réservés à une autre faction écartés ----------
     Modes : « save » = technologies recherchées dans la sauvegarde importée (si c'est la même faction), « tier » = tout ce qu'on atteint en N étapes de recherche (techDepth : prérequis compris), « all » = tout l'arbre, « none ». « auto » = save si disponible, sinon aucune.
     Les prérequis ne sont pas vérifiés (palier ou arbre complet : meilleur cas). Seuls les effets de stats d'unités comptent ; les effets de campagne (économie, ordre public…) sont ignorés. */
  let TECH = SK.techs || {};
  const techSets = f => { const own = Object.keys(TECH).filter(k => TECH[k].f === f); return own.length ? own : Object.keys(TECH).filter(k => !TECH[k].f && TECH[k].c === (D.facInfo[f] || {}).culture); };
  /* Un nœud propre à la faction (faction_key) placé sur le même palier et la même ligne qu'un nœud générique le REMPLACE (ex. Chevaliers de Lyonesse :
     « Diplomatie bretonnienne » à la place de « Héraldique : Errance ») : le nœud générique est écarté, pour l'affichage comme pour les effets. */
  /* Le site suit la campagne des Royaumes Immortels : les nœuds propres au Royaume du Chaos (campaign_key wh3_main_chaos, clés en « _roc ») sont écartés. */
  const otherCampaign = n => { const o = window.TWW3_TECHUI && window.TWW3_TECHUI.nodes[n.id]; return o ? o.ck === "wh3_main_chaos" : /_roc$/.test(n.id); };
  const setNodesFor = (k, f) => { const pool = TECH[k].n.filter(n => !otherCampaign(n)), own = pool.filter(n => n.fk === f), taken = new Set(own.map(n => n.t + ":" + n.x));
    return pool.filter(n => n.fk ? n.fk === f : !taken.has(n.t + ":" + n.x)); };
  const techNodes = f => techSets(f).flatMap(k => setNodesFor(k, f));
  /* « Étape » d'une technologie = nombre de recherches pour l'atteindre depuis le début de l'arbre, prérequis compris (1 = aucun prérequis).
     Sert au préréglage « Jusqu'à N étapes » : marche pour tous les arbres (les paliers du jeu sont numérotés à la suite d'un onglet à l'autre
     et certains arbres partent du centre), et la sélection respecte toujours les prérequis. */
  const _depthMemo = new Map();
  function techDepth(f) {
    if (_depthMemo.has(f)) return _depthMemo.get(f);
    const d = new Map();
    for (const k of techSets(f)) {
      const all = TECH[k].n, keep = new Set(setNodesFor(k, f).map(n => n.id)), memo = new Map(), busy = new Set();
      const dep = n => { if (memo.has(n.id)) return memo.get(n.id); if (busy.has(n.id)) return 1; busy.add(n.id);
        const ps = n.pa.map(i => all[i]).filter(p => keep.has(p.id)), need = Math.min(nodeNeed(n), ps.length);
        const v = need ? 1 + ps.map(dep).sort((a, b) => a - b)[need - 1] : 1; busy.delete(n.id); memo.set(n.id, v); return v; };
      for (const n of all) if (keep.has(n.id)) d.set(n.id, dep(n));
    }
    _depthMemo.set(f, d); return d;
  }
  const techMaxTier = f => Math.max(1, ...techDepth(f).values());
  /* Sélection manuelle (arbre interactif, comme en jeu) : un nœud se recherche si assez de parents le sont (required_parents ; 0 = tous), en recherchant au besoin ses prérequis ;
     retirer un nœud retire ceux qui en dépendent. Les technologies recherchées dans la sauvegarde ou les préréglages (aucune / palier / toutes) remplissent la sélection, qu'on peut ensuite retoucher. */
  const nodeNeed = n => n.rq > 0 ? Math.min(n.rq, n.pa.length) : n.pa.length;
  /* ---------- Technologies PAR FACTION, indépendantes de « Ma campagne » ----------
     TECHST[faction] = {m: mode ("auto" | "none" | "save" | "tier" | "all" | "custom"), tier: N étapes, sel: [clés de nœuds] (mode custom)}, mémorisé (PREF « techs »).
     Appliquées aux unités de la ou des factions AFFICHÉES par la tier list / « Unités par faction » (sélecteur #faction : faction seule ou plusieurs ;
     une race entière ou « toutes » = pas de technologies), et à la faction de « Ma campagne » quand elle est active (Combat, duels recalculés). */
  const TECHST = {};
  const tState = f => (TECHST[f] ??= {m: "auto", tier: 3, sel: []});
  const saveTechs = () => PREF.set("techs", TECHST);
  function techSelNodes(f) { const ks = new Set(tState(f).sel); return techNodes(f).filter(n => ks.has(n.id)); }
  /* Technologies MUTUELLEMENT EXCLUSIVES (script du jeu, data/skills.js « techExcl » : groupes de clés de technologies) :
     rechercher l'une verrouille les autres du groupe. Les préréglages les laissent en suspens (avec ce qui n'est accessible qu'à travers elles) ;
     à la main, en choisir une retire les autres du groupe et ce qui en dépend. */
  const EXCL = new Map(); for (const g of (SK.techExcl || [])) for (const k of g) EXCL.set(k, g.filter(x => x !== k));
  const exclOf = n => EXCL.get(n.k) || [];
  /* Fermeture : nœuds qui passent le filtre ET dont les prérequis (selon required_parents) sont atteints par des nœuds retenus */
  function techClosure(f, ok) {
    const out = [];
    for (const k of techSets(f)) {
      const all = TECH[k].n, keep = setNodesFor(k, f), byId = new Map(keep.map(n => [n.id, n])), inc = new Set(); let ch = true;
      while (ch) { ch = false;
        for (const n of keep) { if (inc.has(n.id) || !ok(n)) continue;
          const ps = n.pa.map(i => all[i]).filter(p => byId.has(p.id));
          if (ps.filter(p => inc.has(p.id)).length >= Math.min(nodeNeed(n), ps.length)) { inc.add(n.id); ch = true; } } }
      out.push(...keep.filter(n => inc.has(n.id)));
    }
    return out;
  }
  function techToggle(f, id) {
    const nodes = techNodes(f), byId = new Map(nodes.map(n => [n.id, n])), all = TECH[techSets(f).find(k => TECH[k].n.some(n => n.id === id))].n;
    const sel = new Set(techMode(f) === "custom" ? tState(f).sel : techSelected(f).map(n => n.id)), node = byId.get(id); if (!node) return;
    const parentsOf = n => n.pa.map(i => all[i]).filter(p => byId.has(p.id));
    const prune = () => { let ch = true;                          // retire ce qui n'a plus ses prérequis
      while (ch) { ch = false; for (const n of nodes) if (sel.has(n.id) && parentsOf(n).filter(p => sel.has(p.id)).length < Math.min(nodeNeed(n), parentsOf(n).length)) { sel.delete(n.id); ch = true; } } };
    if (sel.has(id)) { sel.delete(id); prune(); }                 // retirer : et tout ce qui en dépend
    else {                                                        // ajouter : avec ses prérequis manquants ; une technologie exclusive remplace les autres de son groupe
      const add = n => { if (sel.has(n.id)) return;
        const rivals = new Set(exclOf(n)); if (rivals.size) { let any = false; for (const x of nodes) if (sel.has(x.id) && rivals.has(x.k)) { sel.delete(x.id); any = true; } if (any) prune(); }
        const ps = parentsOf(n), need = Math.min(nodeNeed(n), ps.length); let have = ps.filter(p => sel.has(p.id)).length;
        for (const p of ps) { if (have >= need) break; if (!sel.has(p.id)) { add(p); have++; } } sel.add(n.id); };
      add(node);
    }
    Object.assign(tState(f), {sel: [...sel], m: "custom"});
  }
  const hasSaveFor = f => !!(PROFILE.sv && PROFILE.sv.fac === f && PROFILE.sv.techs.length);
  const techMode = f => { const m = tState(f).m; return m !== "auto" ? m : (hasSaveFor(f) ? "save" : "none"); };
  function techSelected(f) {
    const m = techMode(f), nodes = techNodes(f);
    if (m === "custom") return techSelNodes(f);
    if (m === "save") { const got = new Set(hasSaveFor(f) ? PROFILE.sv.techs : []); return nodes.filter(n => got.has(n.k)); }
    if (m === "tier") { const d = techDepth(f), k = tState(f).tier; return techClosure(f, n => !EXCL.has(n.k) && (d.get(n.id) || 1) <= k); }   // exclusives laissées en suspens
    return m === "all" ? techClosure(f, n => !EXCL.has(n.k)) : [];
  }
  const techName = n => window.LANG === "en" ? n.n : (n.nf || n.n);
  const techEffs = f => techSelected(f).filter(n => n.e.length).flatMap(n => n.e.map(e => toEff(e, "technologie", techName(n))));
  /* Factions affichées par la tier list / « Unités par faction » (sélecteur partagé #faction) : seules les factions (pas les races ni « toutes ») */
  const viewFacs = () => { const el = document.getElementById("faction"); if (!el || typeof keysOf !== "function") return []; return keysOf(el.value).filter(k => D.facInfo[k]); };
  const TECHVIEW = {facs: [], n: 0};                                                // pour le bouton « Technologies… » (nombre d'unités modifiées par les technologies affichées)

  /* ---------- Seigneur PAR FACTION et compétences des HÉROS (indépendants de « Ma campagne », qui ne sert plus qu'à importer une sauvegarde) ----------
     LORDST[faction] = {st: "auto" | "none" | sous-type, lv: niveau 1-50, m: "auto" (points répartis par le site) | "custom" (à la main), al: {nœud: niveau}}, PREF « lords ».
     HEROST[sous-type] = {lv, al}, PREF « heroes » : compétences d'un héros, qui ne modifient QUE ses propres stats (toutes ses variantes d'unité).
     Le seigneur d'une faction s'applique quand la tier list / « Unités par faction » affiche cette faction (comme ses technologies). */
  let HEROES = SK.heroes || {};
  const LORDST = {}, HEROST = {};
  const lState = f => (LORDST[f] ??= {st: "auto", lv: PVP_LV, m: "auto", al: {}});
  const hState = st => (HEROST[st] ??= {lv: PVP_LV, al: {}});
  const saveLords = () => { PREF.set("lords", LORDST); PREF.set("heroes", HEROST); };
  const lordOf = f => { const s = lState(f).st; return s === "none" ? null : s === "auto" ? autoLord(f) : (FX.lords[s] ? s : autoLord(f)); };
  /* Niveaux par nœud : répartition automatique, ou réglage à la main revalidé (prérequis, exclusivités, points disponibles) */
  function sanitize(st, lvl, al) {
    const tree = SK.lords[st] || [], lv = skInnate(tree), want = tree.map((t, i) => Math.min(maxLv(t), Math.max(lv[i], +al[i] || 0))), pts = Math.max(0, lvl - 1);
    let ch = true;                                      // on rajoute les niveaux demandés dans l'ordre des paliers, tant que c'est permis et qu'il reste des points
    while (ch) { ch = false; for (let i = 0; i < tree.length; i++) if (lv[i] < want[i] && skSpent(tree, lv) < pts && skCanAdd(tree, lv, i)) { lv[i]++; ch = true; } }
    return lv;
  }
  const lordLv = f => { const st = lordOf(f), s = lState(f); if (!st) return []; return s.m === "custom" ? sanitize(st, s.lv, s.al) : allocateLv(st, Math.max(0, s.lv - 1), f, false); };
  const heroLv = st => { const s = HEROST[st]; return s ? sanitize(st, s.lv, s.al) : []; };
  const lordEffs = f => { const st = lordOf(f); return st ? effOf(st).concat(allocList(st, lordLv(f)).flatMap(x => x.effs.map(e => toEff(e)))) : []; };
  const heroEffs = st => allocList(st, heroLv(st)).flatMap(x => x.effs.map(e => toEff(e))).filter(e => e.units === "lord");   // héros : ses propres stats seulement
  const heroOfUnit = {}; for (const [st, h] of Object.entries(HEROES)) for (const id of h.units) heroOfUnit[id] ??= st;
  /* Onglet Compositions (comps.js, TODO point 4) : copies d'unités aux stats modifiées par le seigneur d'une faction, sans toucher D.units (ni aux réglages affichés).
     mode "none" : stats d'origine ; "max" : seigneur choisi pour la faction (ou celui de départ) au niveau 50, points répartis automatiquement, sans technologies ;
     "mine" : réglages de la faction (seigneur, niveau, répartition à la main, technologies) ; "start" : seigneur de DÉPART au niveau lvl, sans technologies (armées de référence).
     Héros (unités de rôle « hero ») : en plus, leurs propres compétences (niveau 50 au mieux en « max », leurs réglages en « mine »).
     Renvoie {st, name, level, sig, lord : copie de l'unité du seigneur avec ses propres effets (ou null), copy(u, force) : copie de u avec les effets d'armée
     (u de la faction, ou force = true pour toute une race), vs(c, tags) : modificateurs (mods de sim.js) que les effets conditionnels « race adverse » (étiquettes « vs:… ») du seigneur,
     de ses compétences et des technologies donnent à la copie c contre un adversaire portant les étiquettes tags (undefined : aucun), comme dans l'onglet Combat}.
     copy, lord et sig n'appliquent aucun effet conditionnel, comme la tier list ; les autres conditions (embuscade, terrain, siège, attaque, nuit…) ne sont jamais appliquées ; héros : pas d'effet conditionnel. */
  window.ArmyFX = (f, mode, lvl) => {
    if (mode === "site") mode = MAXON ? "maxtech" : "mine";                                         // « réglages du site » : l'option Max si elle est cochée, sinon les réglages de la faction (seigneur, niveau, technologies)
    const top = mode === "max" || mode === "maxtech";
    const st = !f || mode === "none" ? null : mode === "start" ? autoLord(f) : lordOf(f);
    const level = !st ? 0 : mode === "mine" ? lState(f).lv : top ? 50 : (lvl || 1);
    const lv = !st ? [] : mode === "mine" ? lordLv(f) : allocateLv(st, level - 1, f, false);
    const tech = mode === "mine" && f ? techEffs(f)
      : mode === "maxtech" && f && techSets(f).length ? techClosure(f, n => !EXCL.has(n.k)).filter(n => n.e.length).flatMap(n => n.e.map(e => toEff(e, "technologie", techName(n)))) : [];   // maxtech : toute l'arbre (exclusives laissées de côté), comme l'option Max
    const all = (st ? effOf(st).concat(allocList(st, lv).flatMap(x => x.effs.map(e => toEff(e)))) : []).concat(tech);
    const eff = all.filter(e => !e.cond);
    const vsE = (st ? FX.lords[st].effects.filter(e => e.stat && e.cond) : []).concat(all.filter(e => e.cond))             // effets conditionnels « race adverse » (effOf les écarte : repris du seigneur)
      .filter(e => e.c && !e.c.includes("?") && e.c.some(g => g.startsWith("vs:")));
    const L = st ? FX.lords[st] : null;
    /* Héros : leurs compétences ne modifient que leurs propres stats ; niveau 50 au mieux (« max »), au niveau lvl au mieux (« start » : armées de référence),
       réglages du héros (« mine »), sinon aucune */
    const hPts = top ? 49 : mode === "start" ? Math.max(0, (lvl || 1) - 1) : 0;
    const HE = {}, heroE = st => HE[st] ??= hPts ? allocList(st, allocateLv(st, hPts, f, true)).flatMap(x => x.effs.map(e => toEff(e))).filter(e => e.units === "lord" && !e.cond)
      : mode === "mine" && HEROST[st] ? heroEffs(st).filter(e => !e.cond) : [];
    const copy = (u, force) => { const c = {...u, melee: {...u.melee}, ranged: u.ranged ? {...u.ranged} : null}; restore(c);
      const hs = heroOfUnit[u.id]; if (hs) c._hs = hs;                                              // sous-type du héros (un seul de chaque par armée dans comps.js)
      const m = eff.length && (force || inFac(u, f) || (L && u.id === L.unit)) ? modsFor(c, L, eff) : {};
      if (hs && mode !== "none") { const he = heroE(hs); if (he.length) for (const [k, v] of Object.entries(modsFor(c, {unit: u.id}, he))) m[k] = (m[k] || 0) + v; }
      if (Object.keys(m).length) modify(c, m);
      return c; };
    const lu = L && UN[L.unit];
    const vs = (c, tags) => { const on = vsE.filter(e => e.c.some(g => tags.has(g))); if (!on.length) return undefined;
      const m = modsFor(c, L, on); return Object.keys(m).length ? m : undefined; };
    return {vs, st, level, name: st ? lordLabel(st) : "", lord: lu ? copy(lu, true) : null, copy, sig: (st ? st + ":" + level + ":" + lv.join("") + ":" + tech.length + ":" + tech.reduce((h, e) => (h * 31 + String(e.stat + e.v).split("").reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) | 0, 0) : "-") + "/" + mode + (mode === "mine" ? "|" + Object.keys(HEROST).map(h => h + heroLv(h).join("")).join(",") : "")};
  };
  /* Compétences optimales d'un seigneur à un niveau donné (utilisé par le bouton « Niv. 50 » de l'onglet Combat) */
  const _LSE = {};
  window.lordSkillEffects = (st, lvl, fac) => {
    if (!st || !(lvl > 1) || !(SK.lords && SK.lords[st])) return [];
    const k = `${st}|${lvl}|${fac || ""}`;
    return _LSE[k] ??= allocList(st, allocateLv(st, lvl - 1, fac || null, false)).flatMap(x => x.effs.map(e => toEff(e, "compétence", x.n)));
  };
  const spent = () => { const st = PROFILE.st, tree = SK.lords[st] || []; return st ? skSpent(tree, PROFILE.lv || []) : 0; };

  /* ---------- Option « Max » : seigneurs et héros au niveau 50 (compétences au mieux) et TOUTES les technologies, pour toutes les factions à la fois (réglage de la tier list, indépendant des boutons par faction) ----------
     Une unité prend l'arbre technologique complet (technologies exclusives laissées de côté) et le seigneur (celui choisi pour la faction, au niveau 50) de la faction, parmi celles qui la proposent, dont l'ensemble la renforce le plus (meilleur cas) ;
     un seigneur ou un héros reçoit en plus ses PROPRES compétences au niveau 50 (au mieux ; toutes les variantes de son unité). Les duels sont rejoués par campduels.js comme pour tout réglage (signature « max »). */
  let MAXON = false; try { MAXON = !!PREF.get("maxmode", false); } catch (e) { /* mémorisation indisponible */ }
  const baseId = id => id.replace(/_\d+$/, "");
  /* Factions retenues par la tier list : « Toutes » = toutes, une race = ses factions, sinon la sélection (le Max ne touche QUE les unités de ces factions) */
  const maxFacs = () => { const el = document.getElementById("faction"), v = el ? el.value : ALL; if (v === ALL) return new Set(Object.keys(D.facInfo));
    return new Set(keysOf(v).flatMap(k => k.startsWith(RACE) ? factionsOfRace(k.slice(RACE.length)) : [k]).filter(k => D.facInfo[k])); };
  const lordByBase = {};
  const clampLv = v => Math.min(50, Math.max(1, Math.round(+v) || PVP_LV));
  function initSkills() {
    if (_skInited || !window.TWW3_SKILLS) return;
    _skInited = true; SK_LOADED = true; SK = window.TWW3_SKILLS;
    TECH = SK.techs || {}; HEROES = SK.heroes || {};
    EXCL.clear(); for (const g of (SK.techExcl || [])) for (const k of g) EXCL.set(k, g.filter(x => x !== k));
    for (const k of Object.keys(SETS)) delete SETS[k];
    for (const k of Object.keys(_LSE)) delete _LSE[k];
    for (const k of Object.keys(memo)) delete memo[k];
    for (const [st, h] of Object.entries(HEROES)) for (const id of h.units) heroOfUnit[id] ??= st;
    for (const [st, l] of Object.entries(FX.lords)) if (SK.lords[st]) lordByBase[baseId(l.unit)] ??= st;
    const h = PREF.get("heroes", null);
    if (h && typeof h === "object") for (const [st, v] of Object.entries(h)) if (HEROES[st] && v && !HEROST[st]) HEROST[st] = {lv: clampLv(v.lv), al: v.al && typeof v.al === "object" ? v.al : {}};
  }
  window.loadSkills = () => {
    if (window.TWW3_SKILLS) { initSkills(); return Promise.resolve(); }
    return _skP ??= new Promise(done => {
      const l = document.getElementById("skillsrc"), s = document.createElement("script");
      s.src = l ? l.getAttribute("href") : "data/skills.js";
      s.onload = () => { initSkills(); done(); };
      s.onerror = () => done();
      document.head.appendChild(s);
    });
  };
  if (window.TWW3_SKILLS) initSkills();
  function applyMax() {
    const fe = new Map(), se = new Map();
    const facEff = f => { let r = fe.get(f); if (r) return r;
      const st = lordOf(f), lordE = st ? effOf(st).concat(allocList(st, allocateLv(st, 49, f, false)).flatMap(x => x.effs.map(e => toEff(e)))) : [];
      const techE = techSets(f).length ? techClosure(f, n => !EXCL.has(n.k)).filter(n => n.e.length).flatMap(n => n.e.map(e => toEff(e, "technologie", techName(n)))) : [];
      r = lordE.concat(techE).filter(e => !e.cond && e.units !== "lord"); fe.set(f, r); return r; };
    const selfEff = (st, f) => { let r = se.get(st); if (!r) { r = allocList(st, allocateLv(st, 49, f, true)).flatMap(x => x.effs.map(e => toEff(e))).filter(e => e.units === "lord" && !e.cond); se.set(st, r); } return r; };
    const sel = maxFacs();
    Object.assign(PROFILE, {on: false, st: null, lv: [], level: 1, alloc: [], fromSave: false, condEff: [], techList: [], techSig: "max", n: 0, custom: true, viewSig: "max:" + [...sel].sort().join(",")});
    TECHVIEW.facs = viewFacs(); TECHVIEW.n = 0;
    for (const u of D.units) {
      restore(u);
      const cands = (u.factions || []).filter(f => sel.has(f)); let best = null, bv = 0;
      baseline(u, cands.length && (heroOfUnit[u.id] || lordByBase[baseId(u.id)]));
      if (!cands.length) continue;                                                // hors des factions affichées : stats d'origine
      for (const f of cands) { const e = facEff(f); if (!e.length) continue; const m = modsFor(u, null, e), v = Object.keys(m).reduce((a, k) => a + (W[k] || 0) * m[k], 0); if (v > bv) { bv = v; best = m; } }
      const m = best ? {...best} : {}, st = heroOfUnit[u.id] || lordByBase[baseId(u.id)];
      if (st) { const e = selfEff(st, cands[0] || PROFILE.fac); if (e.length) for (const [k, v] of Object.entries(modsFor(u, {unit: u.id}, e))) m[k] = (m[k] || 0) + v; }
      if (Object.keys(m).length) { modify(u, m); TECHVIEW.n++; }
    }
    PROFILE.n = PROFILE.viewN = TECHVIEW.n;
  }
  function apply() {
    if (MAXON) return applyMax();
    const vf = viewFacs(), tEff = new Map(), lEff = new Map(), lords = new Map();
    for (const f of vf) { tEff.set(f, techEffs(f)); const st = lordOf(f); lords.set(f, st ? FX.lords[st] : null); lEff.set(f, lordEffs(f)); }
    // Compatibilité (Combat, duels recalculés, fiche) : PROFILE décrit le seigneur de la 1re faction affichée qui en a un
    const pf = vf.find(f => lords.get(f)) || null, pst = pf ? lordOf(pf) : null;
    Object.assign(PROFILE, {on: !!pf, fac: pf || PROFILE.fac, st: pst, lv: pf ? lordLv(pf) : [], level: pf ? lState(pf).lv : 1, alloc: pf ? allocList(pst, lordLv(pf)) : [], fromSave: false});
    PROFILE.condEff = pf ? lEff.get(pf).concat(tEff.get(pf)).filter(e => e.cond) : [];       // effets conditionnels : appliqués par le Combat selon le contexte (battle.js)
    PROFILE.techList = pf ? techSelected(pf).filter(n => n.e.length) : []; PROFILE.techSig = pf ? techMode(pf) + ":" + PROFILE.techList.length : "";
    PROFILE.n = 0; TECHVIEW.facs = vf; TECHVIEW.n = 0;
    const heroOn = Object.keys(HEROST).filter(st => HEROES[st] && heroEffs(st).length), hEff = new Map(heroOn.map(st => [st, heroEffs(st).filter(e => !e.cond)]));
    for (const u of D.units) {
      restore(u); baseline(u, vf.some(x => lords.get(x) && lords.get(x).unit === u.id) || hEff.has(heroOfUnit[u.id]));
      // une unité prend le seigneur et les technologies de la 1re faction affichée qui la contient (ou dont elle est le seigneur)
      const f = vf.find(x => inFac(u, x) || (lords.get(x) && u.id === lords.get(x).unit)), lord = f ? lords.get(f) : null;
      let eff = f ? lEff.get(f).concat(tEff.get(f)).filter(e => !e.cond) : [];
      const hs = heroOfUnit[u.id], he = hs && hEff.get(hs);
      if (!eff.length && !he) continue;
      let m = eff.length ? modsFor(u, lord, eff) : {};
      if (he) { const mh = modsFor(u, {unit: u.id}, he); for (const [k, v] of Object.entries(mh)) m[k] = (m[k] || 0) + v; }
      if (Object.keys(m).length) { modify(u, m); if (f === pf) PROFILE.n++; TECHVIEW.n++; }
    }
    // pour campduels.js : signature de tout ce qui change les duels (seigneurs, technologies, héros) et nombre d'unités modifiées
    PROFILE.viewN = TECHVIEW.n;
    /* Recalcul des duels seulement si l'utilisateur a RÉGLÉ quelque chose pour une faction affichée (seigneur choisi, niveau > 1, compétences à la main,
       technologies à effets) ou pour un de ses héros : le seigneur de départ au niveau 1 (traits de départ) s'applique aux stats, mais ne relance pas 40 s de duels
       à chaque changement de faction ; les duels restent alors ceux du précalcul (sans seigneur). */
    PROFILE.custom = heroOn.some(st => HEROES[st].units.some(id => UN[id] && vf.some(f => inFac(UN[id], f)))) || vf.some(f => { const s = LORDST[f]; return (s && (s.st !== "auto" || s.lv !== PVP_LV || s.m === "custom")) || techSelected(f).some(n => n.e.length); });
    PROFILE.viewSig = vf.map(f => f + ":" + (lordOf(f) || "-") + ":" + lordLv(f).join("") + ":" + techSelected(f).filter(n => n.e.length).map(n => n.id).join(",")).join(";") + "|" + heroOn.map(st => st + ":" + heroLv(st).join("")).join(";");
  }
  const save = () => PREF.set("profile", {sv: PROFILE.sv});
  const changed = () => { saveLords(); apply(); save(); drawBar(); drawTechBtn(); if (typeof CampDuels !== "undefined") CampDuels.schedule(); document.dispatchEvent(new Event("rorchange")); };

    { const s = PREF.get("profile", null), t = PREF.get("techs", null), l = PREF.get("lords", null), h = PREF.get("heroes", null);
    if (t && typeof t === "object") for (const [f, v] of Object.entries(t)) if (D.facInfo[f] && v && typeof v.m === "string") TECHST[f] = {m: v.m, tier: Math.max(1, +v.tier || 3), sel: Array.isArray(v.sel) ? v.sel : []};
    if (l && typeof l === "object") for (const [f, v] of Object.entries(l)) if (D.facInfo[f] && v) LORDST[f] = {st: typeof v.st === "string" ? v.st : "auto", lv: clampLv(v.lv), m: v.m === "custom" ? "custom" : "auto", al: v.al && typeof v.al === "object" ? v.al : {}};
    if (h && typeof h === "object") for (const [st, v] of Object.entries(h)) if (HEROES[st] && v) HEROST[st] = {lv: clampLv(v.lv), al: v.al && typeof v.al === "object" ? v.al : {}};
    if (s && s.sv && s.sv.lords) PROFILE.sv = s.sv;
    // reprise de l'ancienne « Ma campagne » (faction + seigneur + niveau + technologies) : devient le réglage de cette faction
    if (!l && s && s.fac && D.facInfo[s.fac] && s.on) { LORDST[s.fac] = {st: typeof s.lord === "string" ? s.lord : "auto", lv: clampLv(s.level), m: "auto", al: {}}; saveLords(); }
    if (!t && s && s.fac && typeof s.tech === "string") { TECHST[s.fac] = {m: s.tech, tier: Math.max(1, +s.techTier || 3), sel: Array.isArray(s.techSel) ? s.techSel : []}; saveTechs(); } }
  if (!facs.length) { document.querySelectorAll("[data-profui]").forEach(e => e.remove()); return; }

  /* ---------- Bandeau (sous les onglets) : import d'une sauvegarde, état du recalcul des duels ---------- */
  const bar = document.createElement("div"); bar.className = "profbar"; bar.dataset.profui = "1";
  const nav = document.getElementById("nav"); (nav ? nav.parentNode : document.body).insertBefore(bar, nav ? nav.nextSibling : null);
  function drawBar() {
    const v = PROFILE.sv;
    bar.className = "profbar" + (PROFILE.viewN ? " on" : "");
    bar.innerHTML = `<button type="button" data-pedit>${v ? "Ma sauvegarde…" : "Importer ma sauvegarde…"}</button>` +
      `<small>${v ? `${esc(v.name || "Sauvegarde")} · ${esc(D.factions[v.fac] || v.fac)}` : "Remplit le seigneur, ses compétences et les technologies de ta faction."}</small><small class="pbst">${esc(PROFILE.duelSt || "")}</small>`;
  }

  /* ---------- Fenêtre « Ma sauvegarde » (import seulement) ---------- */
  const dlg = document.createElement("dialog"); dlg.id = "profdlg"; dlg.dataset.profui = "1"; document.body.appendChild(dlg);
  const lordIcon = st => { const u = FX.lords[st] && UN[FX.lords[st].unit] || (HEROES[st] && UN[HEROES[st].unit]); return u && typeof portrait === "function" ? portrait(u, "pks") : ""; };
  const techPresets = (m, hasSave, mt) => { const btn = (v, t, dis, tip) => `<button type="button" data-tech="${v}" class="${m === v ? "on" : ""}" ${dis ? "disabled" : ""}${tip ? ` title="${tip}"` : ""}>${t}</button>`;
    return `${btn("none", "Aucune")}${btn("save", "Ma sauvegarde", !hasSave)}${btn("tier", "Jusqu'à N étapes…", false, "Recherche tout ce qu'on peut atteindre en N recherches depuis le début de l'arbre (prérequis respectés)")}${btn("all", "Toutes")}`; };
  /* Résumé des technologies d'une faction (mode, nombre recherché, effets de stats) */
  const techSummary = f => {
    const m = techMode(f), s = techSelected(f), fx = s.filter(n => n.e.length).length, k = tState(f).tier;
    const how = m === "save" ? " (recherchées dans ta sauvegarde)" : m === "custom" ? " (ta sélection)" : m === "tier" ? ` (jusqu'à ${k} étape${k > 1 ? "s" : ""} de recherche)` : m === "all" ? " (tout l'arbre)" : "";
    return s.length ? `${s.length} recherchée${s.length > 1 ? "s" : ""}${how}, ${fx} avec effets de stats d'unités` : "aucune recherchée";
  };
  /* ---------- Arbre technologique interactif (fenêtre à part), dessiné comme l'écran du jeu (ui_ref/NOTES.md, layout technology_panel) ----------
     Paliers = colonnes (gauche -> droite), indentation = lignes, + décalages en pixels du jeu ; nœud = bannière 230×67 avec icône ronde 72×72 à gauche,
     nom, coût en points de recherche ; liens en traits de parchemin avec flèche (estompés si inactifs) ; fond de la race sur 3 calques ; onglets ; zoom ;
     infobulle (description, prérequis, effets complets avec icônes). Données d'affichage : data/techui.js (tools/techui.py), chargé à la 1re ouverture.
     Clic = rechercher (avec les prérequis) / retirer (avec ce qui en dépend), comme avant. */
  const tdlg = document.createElement("dialog"); tdlg.id = "techdlg"; tdlg.dataset.profui = "1"; document.body.appendChild(tdlg);
  const statTxt = e => `${LAB[e.s]} ${e.v > 0 ? "+" : ""}${e.v}${e.p ? " %" : ""}${e.u === "lord" ? " (seigneur)" : ""}${e.c ? " (conditionnel)" : ""}`;
  const TUI_IMG = "img/techui/", NW = 230, NH = 67, COLW = 260, ROWH = 78, PAD = 28;
  let techTab = null, techZoom = 1, techZoomUser = false, _tuiP = null, techFac = null;            // techFac : faction dont on édite l'arbre
  const loadTechUI = () => window.TWW3_TECHUI ? Promise.resolve() : (_tuiP ??= new Promise(done => {
    const l = document.getElementById("techuisrc"), s = document.createElement("script");
    s.src = l ? l.getAttribute("href") : "data/techui.js"; s.onload = s.onerror = () => done(); document.head.appendChild(s); }));
  const tui = () => window.TWW3_TECHUI || {sets: {}, tabs: {}, nodes: {}};
  const tnm = n => window.LANG === "en" ? n.n : (n.nf || n.n);
  /* Onglets de la fenêtre : ceux du jeu (technology_ui_tabs) si l'arbre en a, sinon un par arbre de la faction */
  function techTabs(f) {
    const T = tui(), out = [];
    for (const sk of techSets(f)) {
      const nodes = setNodesFor(sk, f), keys = [...new Set(nodes.map(n => (T.nodes[n.id] || {}).tab || ""))];
      if (keys.length > 1 || keys[0]) for (const k of keys.sort((a, b) => ((T.tabs[a] || {}).o ?? 99) - ((T.tabs[b] || {}).o ?? 99)))
        out.push({id: sk + "|" + k, sk, tab: k, name: T.tabs[k] ? (window.LANG === "en" ? T.tabs[k].n : (T.tabs[k].nf || T.tabs[k].n)) : "Autres", img: (T.tabs[k] || {}).img || ""});
      else out.push({id: sk + "|", sk, tab: "", name: techSets(f).length > 1 ? sk.replace(/_/g, " ") : "", img: ""});
    }
    return out;
  }
  /* Ancres des liens : côtés 1 haut, 2 droite, 3 bas, 4 gauche (technology_node_links) ; la bannière commence après le socle de l'icône */
  const anchor = (p, side) => side === 1 ? [p.x + NW / 2 + 20, p.y] : side === 3 ? [p.x + NW / 2 + 20, p.y + NH] : side === 4 ? [p.x - 6, p.y + NH / 2] : [p.x + NW, p.y + NH / 2];
  function linkHTML(a, b, pp, cp, on) {
    const [x1, y1] = anchor(a, pp), [x2, y2] = anchor(b, cp), c = on ? "" : " off", seg = [];
    const H = (xa, xb, y) => { if (Math.abs(xb - xa) > 1) seg.push(`<i class="tl h${c}" style="left:${Math.min(xa, xb)}px;top:${y - 6.5}px;width:${Math.abs(xb - xa)}px"></i>`); };
    const V = (ya, yb, x) => { if (Math.abs(yb - ya) > 1) seg.push(`<i class="tl v${c}" style="left:${x - 6.5}px;top:${Math.min(ya, yb)}px;height:${Math.abs(yb - ya)}px"></i>`); };
    if ((pp === 2 || pp === 4) && (cp === 2 || cp === 4)) { const mx = Math.round((x1 + x2) / 2); H(x1, mx, y1); V(y1, y2, mx); H(mx, x2, y2); }
    else if ((pp === 1 || pp === 3) && (cp === 1 || cp === 3)) { const my = Math.round((y1 + y2) / 2); V(y1, my, x1); H(x1, x2, my); V(my, y2, x2); }
    else if (pp === 1 || pp === 3) { V(y1, y2, x1); H(x1, x2, y2); } else { H(x1, x2, y1); V(y1, y2, x2); }
    const rot = {4: 0, 2: 180, 1: 90, 3: -90}[cp] ?? 0;
    seg.push(`<img class="ta${c}" src="${TUI_IMG}skins/default/parchment_divider_arrow_end.png" alt="" style="left:${x2 - 7.5 + (cp === 4 ? -6 : cp === 2 ? 6 : 0)}px;top:${y2 - 6.5 + (cp === 1 ? -6 : cp === 3 ? 6 : 0)}px;transform:rotate(${rot}deg)">`);
    return seg.join("");
  }
  function tipHTML(n, st, all, ids, sel) {
    const T = tui(), x = T.nodes[n.id] || {}, en = window.LANG === "en", d0 = (en ? x.d : (x.df || x.d)) || "", d = /^\[[A-Z _]+\]$/.test(d0.trim()) ? "" : d0;   // « [HIDDEN] » : description vide côté jeu
    const ps = n.pa.map(i => all[i]).filter(p => ids.has(p.id)), need = Math.min(nodeNeed(n), ps.length);
    const stTxt = {tres: "Recherchée", av: "Disponible", lk2: "Verrouillée", "lk2 tex": "Verrouillée : une technologie exclusive a été recherchée"}[st];
    const rivals = exclOf(n), byK = new Map(all.map(x => [x.k, x])), rivalNames = rivals.map(k => byK.get(k)).filter(Boolean).map(tnm);
    const fx = (x.fx || []).map(e => `<li class="${e[2] ? "g" : "b"}">${e[3] ? `<img src="img/techfx/${e[3]}.png" alt="" onerror="this.remove()">` : ""}<span>${esc((en ? e[0] : (e[1] || e[0])))}</span></li>`).join("");
    return `<div class="tth">${esc(tnm(n))}</div><div class="tts ${st}">${stTxt} · étape ${techDepth(techFac).get(n.id) || 1} · <img src="${TUI_IMG}skins/default/icon_tech.png" alt="">${n.rp.toLocaleString("fr-FR")} points de recherche</div>
      ${ps.length ? `<div class="ttr"><b>${need < ps.length ? `Prérequis (${need} sur ${ps.length})` : "Prérequis"}</b>${ps.map(p => `<span class="${sel.has(p.id) ? "ok" : "ko"}">${sel.has(p.id) ? "✓" : "✗"} ${esc(tnm(p))}</span>`).join("")}</div>` : ""}
      ${rivalNames.length ? `<div class="ttx"><b>Exclusive avec</b>${rivalNames.map(x => `<span>${esc(x)}</span>`).join("")}<small>En rechercher une verrouille les autres${st === "lk2 tex" ? " ; clique pour changer de choix" : ""}.</small></div>` : ""}
      ${d ? `<p class="ttd">${esc(d)}</p>` : ""}${fx ? `<ul class="ttf">${fx}</ul>` : ""}
      ${n.e.length ? `<div class="ttu">Pris en compte par le site : ${esc(n.e.map(statTxt).join(" · "))}</div>` : `<div class="ttu dim">Effets de campagne : non pris en compte par le site</div>`}`;
  }
  function drawTree(fitN = 0) {
    if (!window.TWW3_TECHUI) { tdlg.innerHTML = `<div class="tt-load">Chargement de l'arbre technologique…</div>`; loadTechUI().then(() => drawTree()); return; }
    const old = tdlg.querySelector(".tt-scroll"), keep = old ? [old.scrollLeft, old.scrollTop] : null;
    const f = techFac, T = tui(), m = techMode(f), hasSave = hasSaveFor(f), ts = tState(f);
    const tabs = techTabs(f); if (!tabs.some(t => t.id === techTab)) techTab = tabs[0] && tabs[0].id;
    if (!tabs.length) { tdlg.innerHTML = `<div class="tt-head"><h2>Technologies — ${esc(D.factions[f] || f)}</h2><button class="x" type="button" data-tclose>✕</button></div><div class="tt-load">Pas d'arbre technologique pour cette faction.</div>`; return; }
    const cur = tabs.find(t => t.id === techTab), sk = cur.sk, all = TECH[sk].n, setNodes = setNodesFor(sk, f);
    const nodes = setNodes.filter(n => ((T.nodes[n.id] || {}).tab || "") === cur.tab), ids = new Set(setNodes.map(n => n.id)), vis = new Set(nodes.map(n => n.id));
    const sel = new Set(techSelected(f).map(n => n.id)), sinfo = T.sets[sk] || {bg: "skins/default", col: ""};
    // placement : palier -> colonne, indentation -> ligne (indentations « hors arbre » >= 100 : dernière ligne), + décalage en pixels du jeu
    const inTree = nodes.filter(n => n.x < 100), t0 = Math.min(...nodes.map(n => n.t)), x0 = Math.min(0, ...inTree.map(n => n.x)), xMax = Math.max(0, ...inTree.map(n => n.x));
    const raw = new Map(nodes.map(n => { const o = T.nodes[n.id] || {}; return [n.id, {x: (n.t - t0) * COLW + (o.px || 0), y: ((n.x < 100 ? n.x : xMax + 2) - x0) * ROWH + (o.py || 0)}]; }));
    { const placed = [];                                            // sécurité : une bannière qui en recouvre une autre descend d'un cran (rare : 1 cas chez les Lézards)
      for (const n of nodes) { const p = raw.get(n.id); while (placed.some(q => Math.abs(q.x - p.x) < NW - 10 && Math.abs(q.y - p.y) < NH - 10)) p.y += NH + 14; placed.push(p); } }
    const mx = Math.min(...[...raw.values()].map(p => p.x)), my = Math.min(...[...raw.values()].map(p => p.y));
    const TOP = 0;
    const pos = new Map([...raw].map(([k, p]) => [k, {x: p.x - mx + PAD, y: p.y - my + PAD + TOP}]));
    const W = Math.max(...[...pos.values()].map(p => p.x)) + NW + PAD, H = Math.max(...[...pos.values()].map(p => p.y)) + NH + PAD;
    const ok = n => { const ps = n.pa.map(i => all[i]).filter(p => ids.has(p.id)); return ps.filter(p => sel.has(p.id)).length >= Math.min(nodeNeed(n), ps.length); };
    const selK = new Set(setNodes.filter(n => sel.has(n.id)).map(n => n.k));
    const stOfN = n => sel.has(n.id) ? "tres" : exclOf(n).some(k => selK.has(k)) ? "lk2 tex" : ok(n) ? "av" : "lk2";   // tex : verrouillée par une technologie exclusive recherchée
    let lines = "";
    for (const n of nodes) {
      const ls = (T.nodes[n.id] || {}).l || n.pa.map(i => [all[i].id, 2, 4, 0]);
      for (const [pk, pp, cp] of ls) if (vis.has(pk)) lines += linkHTML(pos.get(pk), pos.get(n.id), pp || 2, cp || 4, sel.has(pk));
    }
    const cards = nodes.map(n => { const p = pos.get(n.id), st = stOfN(n), ic = `img/tech/${n.k.toLowerCase()}.png`;
      return `<button type="button" class="tt-n ${st}${n.e.length ? " fx" : ""}" data-tnode="${esc(n.id)}" style="left:${p.x}px;top:${p.y}px" aria-label="${esc(tnm(n))}">
        <span class="tt-orn"></span><span class="tt-ic"><img src="${ic}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${TUI_IMG}campaign_ui/technologies/placeholder_tech.png'"></span>
        <b class="tt-nm">${esc(tnm(n))}</b><span class="tt-cost"><img src="${TUI_IMG}skins/default/icon_tech.png" alt="">${n.rp.toLocaleString("fr-FR")}</span>
        ${st === "tres" ? `<img class="tt-ok" src="${TUI_IMG}skins/default/icon_check_green.png" alt="">` : st.startsWith("lk2") ? `<img class="tt-lock" src="${TUI_IMG}skins/default/padlock.png" alt="">` : ""}${n.e.length ? `<i class="tt-fx" title="Bonus de stats d'unités pris en compte par le site"></i>` : ""}</button>`; }).join("");
    const bg = TUI_IMG + sinfo.bg + "/", rp = techSelected(f).reduce((a, n) => a + n.rp, 0), nfx = techSelected(f).filter(n => n.e.length).length;
    tdlg.innerHTML = `<div class="tt-bgs" style="--bb:url('${bg}tech_tree_bg.png');--bm:url('${bg}tech_tree_bg_mid.png');--bf:url('${bg}tech_tree_bg_front.png')"></div>
      <div class="tt-head"><h2>Technologies — ${esc(D.factions[f] || f)}</h2><button class="x" type="button" data-tclose>✕</button></div>
      <div class="tt-bar"><div class="tt-fac"><span>Faction</span>${techFacDrop(f)}</div><div class="techsel" role="group">${techPresets(m, hasSave, 0)}</div>
        ${m === "tier" ? `<label class="techtier"><span>Jusqu'à <b data-ttxt>${ts.tier}</b> étape(s) de recherche sur ${techMaxTier(f)}</span><input type="range" min="1" max="${techMaxTier(f)}" value="${Math.min(ts.tier, techMaxTier(f))}" data-techtier></label>` : ""}
        <span class="tt-zoom"><button type="button" data-tzoom="-1" title="Dézoomer">−</button><button type="button" data-tzoom="0" title="Taille réelle">${Math.round(techZoom * 100)} %</button><button type="button" data-tzoom="1" title="Zoomer">+</button></span></div>
      ${tabs.length > 1 ? `<div class="tt-tabs" role="tablist">${tabs.map(t => `<button type="button" role="tab" class="${t.id === techTab ? "on" : ""}" data-ttab="${esc(t.id)}">${t.img ? `<img src="${TUI_IMG}${t.img}" alt="">` : ""}<span>${esc(t.name)}</span></button>`).join("")}</div>` : ""}
      <div class="tt-scroll"><div class="tt-zw" style="width:${W * techZoom}px;height:${H * techZoom}px"><div class="tt-canvas" style="width:${W}px;height:${H}px;transform:scale(${techZoom})${sinfo.col ? `;--tc:#${sinfo.col}` : ""}">${lines}${cards}</div></div></div>
      <div class="tt-info"><span class="tt-rate"><img src="${TUI_IMG}skins/default/icon_tech.png" alt=""><b>${sel.size}</b> recherchée${sel.size > 1 ? "s" : ""} · ${rp.toLocaleString("fr-FR")} points de recherche · ${nfx} avec effets de stats d'unités</span>
        <small>Clique une technologie pour la rechercher (ses prérequis le sont aussi) ou la retirer (ce qui en dépend aussi). Survole-la pour le détail.</small></div>
      <div class="tt-tip" hidden></div>`;
    const sc = tdlg.querySelector(".tt-scroll");
    if (keep) { sc.scrollLeft = keep[0]; sc.scrollTop = keep[1]; }
    if (!techZoomUser && fitN < 2 && sc.clientHeight > 0) {        // zoom automatique : tout l'arbre tient en hauteur (pas de défilement vertical), jamais au-delà de 100 %
      const fit = Math.max(0.5, Math.min(1, Math.floor((sc.clientHeight - 2) / H * 100) / 100));
      if (Math.abs(fit - techZoom) >= 0.01) { techZoom = fit; return drawTree(fitN + 1); }
    }
    tdlg._tip = {all, ids, sel, byId: new Map(nodes.map(n => [n.id, n])), st: stOfN};
  }
  /* Factions ayant un arbre, groupées par race (ordre alphabétique) */
  const techFacDrop = cur => { const by = {}; Object.keys(D.facInfo).filter(f => techSets(f).length).forEach(f => (by[D.facInfo[f].culture] ??= []).push(f));
    const list = Object.keys(by).sort((a, b) => D.cultures[a].localeCompare(D.cultures[b], "fr")).map(c => `<div class="fdd-g">${crest(mainFacOf(c), "xs", D.cultures[c])}<span>${esc(D.cultures[c])}</span></div>${by[c].sort((a, b) => D.factions[a].localeCompare(D.factions[b], "fr")).map(f => `<button type="button" class="fdd-it${f === cur ? " sel" : ""}" data-tfacv="${esc(f)}">${crest(f, "s")}<span>${esc(D.factions[f])}</span></button>`).join("")}`).join("");
    return `<div class="fdd"><button type="button" class="fdd-btn" data-fdd>${crest(cur, "s")}<span>${esc(D.factions[cur] || cur)}</span><i>▾</i></button><div class="fdd-pop" hidden>${list}</div></div>`; };
  /* Ouvre l'arbre d'une faction : celle demandée, sinon la 1re faction affichée, sinon celle de « Ma campagne », sinon la dernière ouverte */
  const openTree = f => {
    if (!SK_LOADED) { tdlg.innerHTML = `<div class="tt-load">Chargement de l'arbre technologique…</div>`; if (!tdlg.open) tdlg.showModal(); Promise.all([window.loadSkills(), loadTechUI()]).then(() => openTree(f)); return; }
    techFac = (f && D.facInfo[f] && techSets(f).length) ? f : viewFacs().find(x => techSets(x).length) || (PROFILE.fac && techSets(PROFILE.fac).length ? PROFILE.fac : techFac) || Object.keys(D.facInfo).find(x => techSets(x).length);
    techTab = null; if (!tdlg.open) tdlg.showModal(); drawTree(); };
  /* Après un changement de technologies : recalcul des stats, mémorisation, bandeaux, duels de la campagne si c'est sa faction, redessin des onglets */
  const techChanged = f => { saveTechs(); apply(); drawBar(); drawTechBtn(); if (typeof CampDuels !== "undefined") CampDuels.schedule(); document.dispatchEvent(new Event("rorchange")); };
  /* ---------- Import d'une sauvegarde (.save, voir savereader.js) : remplit, pour la faction jouée, son seigneur (niveau, compétences prises)
     et ses technologies recherchées ; tout reste ensuite modifiable (boutons « Seigneur… », « Héros… », « Technologies… » sous le choix de faction). ---------- */
  const svLord = st => PROFILE.sv && PROFILE.sv.lords[st];
  const alFromSave = st => { const tree = SK.lords[st] || [], got = (svLord(st) || {}).skills || {}, al = {}; tree.forEach((t, i) => { const l = Math.min(maxLv(t), got[t.k] || 0); if (l) al[i] = l; }); return al; };
  /* Seigneur de la sauvegarde -> réglage de sa faction ; puis la tier list affiche cette faction */
  function useSaveLord(st) {
    const v = PROFILE.sv; if (!v || !D.facInfo[v.fac] || !svLord(st)) return;
    if (!SK_LOADED) { window.loadSkills().then(() => useSaveLord(st)); return; }
    LORDST[v.fac] = {st, lv: Math.min(50, Math.max(1, svLord(st).rank)), m: "custom", al: alFromSave(st)};
    tState(v.fac).m = "save"; saveTechs();
    showFaction(v.fac); changed();
  }
  const showFaction = f => { const el = document.getElementById("faction"); if (!el || typeof setFac !== "function" || el.value === f) return; setFac(el, f); el.dispatchEvent(new Event("change")); };
  function drawImport() {
    const v = PROFILE.sv, lords = v ? Object.keys(v.lords).sort((a, b) => v.lords[b].rank - v.lords[a].rank) : [], armies = (v && v.armies) || [];
    const armyTxt = a => {
      const tot = a.units.reduce((s, [, n]) => s + n, 0), ld = a.units.find(([id]) => UN[id] && UN[id].role === "lord");
      const lbl = a.name || (ld && UN[ld[0]] ? UN[ld[0]].name : "Armée");
      const prev = a.units.slice(0, 4).map(([id, n]) => `${n > 1 ? n + "× " : ""}${UN[id] ? UN[id].name : id}`).join(", ") + (a.units.length > 4 ? "…" : "");
      return `<b>${esc(lbl)}</b> (${tot} unité${tot > 1 ? "s" : ""}) <small>${esc(prev)}</small>`;
    };
    dlg.innerHTML = `<div class="dlch"><h2>Ma sauvegarde</h2><button class="x" type="button" data-close>✕</button></div>
      <p class="dlcp">Importe une sauvegarde (.save) : elle est lue dans ton navigateur, rien n'est envoyé. Elle remplit, pour la faction jouée, <b>son seigneur</b> (niveau et compétences réellement prises), <b>ses technologies recherchées</b> et <b>ses armées</b> (chargeables dans « Combat d'armées »), puis la tier list affiche cette faction.</p>
      <div class="profsv"><input type="file" id="profsave" accept=".save,*/*" hidden><button type="button" data-svbtn>${v ? "Importer une autre sauvegarde…" : "Importer ma sauvegarde (.save)…"}</button><button type="button" data-svpath title="%AppData%\\The Creative Assembly\\Warhammer3\\save_games">Copier le dossier des sauvegardes</button><small data-svmsg>${v ? `${esc(v.name || "Sauvegarde")} · ${esc(D.factions[v.fac] || v.fac)} · ${lords.length} seigneur${lords.length > 1 ? "s" : ""}, ${v.techs.length} technologie${v.techs.length > 1 ? "s" : ""}${armies.length ? `, ${armies.length} armée${armies.length > 1 ? "s" : ""}` : ""}` : ""}</small></div>
      ${v && D.facInfo[v.fac] ? `<h3>Seigneurs de la sauvegarde</h3><ul class="proflist">${lords.map(st => `<li>${lordIcon(st)} ${esc(lordLabel(st))} — niv. ${v.lords[st].rank}${lState(v.fac).st === st && lState(v.fac).m === "custom" ? " · <b>utilisé</b>" : ""} <button type="button" data-svlord="${esc(st)}">Utiliser pour ${esc(D.factions[v.fac])}</button></li>`).join("") || `<li class="none">Aucun seigneur reconnu.</li>`}</ul>
        ${armies.length ? `<h3>Armées de la sauvegarde</h3><ul class="proflist">${armies.map((a, i) => `<li>${armyTxt(a)} <span class="sva-act"><button type="button" data-svarmy="A:${i}">⚔ Armée A</button><button type="button" data-svarmy="B:${i}">⚔ Armée B</button></span></li>`).join("")}</ul>` : ""}
        <p class="dlcp"><button type="button" data-svshow>Afficher ${esc(D.factions[v.fac])} dans la tier list</button></p>` : v ? `<p class="dlcp">Faction « ${esc(v.fac)} » inconnue du site.</p>` : ""}`;
  }
  async function importSave(file) {
    const msg = t => { const m = dlg.querySelector("[data-svmsg]"); if (m) m.textContent = t; };
    if (!window.SaveReader) { msg("Lecteur de sauvegarde indisponible."); return; }
    try {
      msg("Chargement des compétences et technologies…"); await window.loadSkills();
      msg("Lecture de " + file.name + " (" + (file.size / 1048576).toFixed(1) + " Mo)…"); await new Promise(r => setTimeout(r, 30));
      const buf = await file.arrayBuffer(); await new Promise(r => setTimeout(r, 30));
      const res = SaveReader.read(buf, t => msg(t));
      const hk = res.humans.find(k => res.factions[k].chars.length) || res.humans[0];
      if (!hk) { msg("Aucune faction jouée par un joueur dans cette sauvegarde."); return; }
      const f = res.factions[hk], lords = {};
      for (const c of f.chars) if (c.type === "general" && FX.lords[c.st] && !lords[c.st]) lords[c.st] = {rank: c.rank, xp: c.xp, unspent: c.unspent, skills: c.skills};
      const armies = (f.armies || []).map(a => ({name: a.name || "", units: a.units.filter(([id]) => UN[id])})).filter(a => a.units.length);
      const best = Object.keys(lords).sort((a, b) => lords[b].rank - lords[a].rank)[0];
      PROFILE.sv = {name: file.name.replace(/\.save$/i, "").replace(/_/g, " "), fac: hk, techs: f.techs, lords, armies};
      { const sf = Object.keys(D.facInfo).filter(k => k === hk || k.startsWith(hk + "__")).find(k => (FX.leaders[k] || []).includes(best)); if (sf) PROFILE.sv.fac = sf; }   // faction à plusieurs chefs (Sylvanie) : l'entrée du chef de la sauvegarde
      save();
      document.dispatchEvent(new Event("savechange"));
      if (D.facInfo[PROFILE.sv.fac]) { if (best) useSaveLord(best); else { tState(PROFILE.sv.fac).m = "save"; saveTechs(); showFaction(PROFILE.sv.fac); changed(); } }
      drawImport(); drawBar();
    } catch (e) { msg("Échec de lecture : " + (e && e.message || e)); console.error(e); }
  }
  document.addEventListener("click", e => { if (e.target.closest("[data-pedit]")) { drawImport(); dlg.showModal(); } });
  dlg.addEventListener("click", e => {
    if (e.target === dlg || e.target.closest("[data-close]")) { dlg.close(); return; }
    if (e.target.closest("[data-svbtn]")) {
      if (window.showOpenFilePicker) {                       // Chrome / Edge : le sélecteur retient le dernier dossier (id) ; un navigateur ne peut pas imposer un chemin
        showOpenFilePicker({id: "tww3save", startIn: "documents", types: [{description: "Sauvegarde Warhammer III", accept: {"application/octet-stream": [".save"]}}]})
          .then(h => h.getFile()).then(f => importSave(f)).catch(err => { if (!err || err.name !== "AbortError") dlg.querySelector("#profsave").click(); });
      } else dlg.querySelector("#profsave").click();
    }
    if (e.target.closest("[data-svpath]")) { const p = "%AppData%\\The Creative Assembly\\Warhammer3\\save_games", m = dlg.querySelector("[data-svmsg]");
      (navigator.clipboard ? navigator.clipboard.writeText(p) : Promise.reject()).then(() => { m.textContent = "Chemin copié : colle-le dans la barre d'adresse de la fenêtre de sélection."; }, () => { m.textContent = "Chemin : " + p; }); }
    const sl = e.target.closest("[data-svlord]"); if (sl) { useSaveLord(sl.dataset.svlord); drawImport(); }
    const sa = e.target.closest("[data-svarmy]"); if (sa && PROFILE.sv && PROFILE.sv.armies) {
      const [sd, idx] = sa.dataset.svarmy.split(":"), a = PROFILE.sv.armies[+idx];
      if (a && window.loadBattleArmy) { window.loadBattleArmy(sd, PROFILE.sv.fac, a.units, null, false); dlg.close(); const b = document.querySelector('#nav [data-tab="battle"]'); if (b) b.click(); }
    }
    if (e.target.closest("[data-svshow]") && PROFILE.sv) { showFaction(PROFILE.sv.fac); dlg.close(); }
  });
  dlg.addEventListener("change", e => { if (e.target.id === "profsave" && e.target.files[0]) importSave(e.target.files[0]); });

  /* ---------- Arbre de compétences (seigneur d'une faction, ou héros) : un clic = +1 niveau, « − » = −1 ; prérequis, exclusivités et points disponibles respectés ----------
     Lignes = lignes de compétences du jeu (indent), colonnes = paliers ; les traits de personnalité (tirés au hasard par le jeu) ne sont pas affichés. */
  const sdlg = document.createElement("dialog"); sdlg.id = "skilldlg"; sdlg.dataset.profui = "1"; document.body.appendChild(sdlg);
  let skCtx = null;                                     // {kind: "lord", fac} | {kind: "hero", fac, st}
  const heroesOf = f => Object.keys(HEROES).filter(st => SK.lords[st] && HEROES[st].units.some(id => UN[id] && inFac(UN[id], f))).sort((a, b) => lordLabel(a).localeCompare(lordLabel(b), "fr"));
  const skNm = t => window.LANG === "en" ? t.n : (t.nf || t.n);
  /* Sous-type, niveau du personnage et niveaux par nœud de l'arbre affiché */
  function skCur() {
    if (!skCtx) return null;
    if (skCtx.kind === "lord") { const st = lordOf(skCtx.fac), s = lState(skCtx.fac); return st ? {st, lvl: s.lv, lv: lordLv(skCtx.fac), auto: s.m === "auto"} : {st: null, lvl: s.lv, lv: [], auto: s.m === "auto"}; }
    const st = skCtx.st; if (!st) return {st: null, lvl: 1, lv: [], auto: false};
    const s = HEROST[st]; return {st, lvl: s ? s.lv : 1, lv: s ? heroLv(st) : skInnate(SK.lords[st] || []), auto: false};
  }
  /* Écrit des niveaux à la main (passe le seigneur en mode « à la main ») */
  function skSet(lv) {
    const al = {}; lv.forEach((l, i) => { if (l) al[i] = l; });
    if (skCtx.kind === "lord") Object.assign(lState(skCtx.fac), {m: "custom", al}); else hState(skCtx.st).al = al;
    changed(); drawSkills();
  }
  function skClick(i, minus) {
    const c = skCur(); if (!c || !c.st) return; const tree = SK.lords[c.st], lv = c.lv.slice(), inn = skInnate(tree);
    if (minus) { if (lv[i] <= inn[i]) return; lv[i]--; skSet(sanitize(c.st, c.lvl, Object.fromEntries(lv.map((l, j) => [j, l])))); return; }
    const lockBy = skLockedBy(tree, lv, i);
    if (lockBy >= 0) {                                   // verrouillée par une compétence exclusive prise : on change de choix
      lv[lockBy] = inn[lockBy]; const keep = sanitize(c.st, c.lvl, Object.fromEntries(lv.map((l, j) => [j, l]))); keep.forEach((l, j) => { lv[j] = l; });
    }
    if (skSpent(tree, lv) >= Math.max(0, c.lvl - 1)) { skFlash("Plus de point disponible : monte le niveau du personnage ou retire un point ailleurs."); return; }
    if (!skCanAdd(tree, lv, i)) { skFlash("Prérequis non remplis."); return; }
    lv[i]++; skSet(lv);
  }
  const skFlash = t => { const m = sdlg.querySelector("[data-skmsg]"); if (m) { m.textContent = t; m.classList.add("warn"); setTimeout(() => m.classList.remove("warn"), 1600); } };
  function drawSkills() {
    const c = skCur(), f = skCtx.fac, isLord = skCtx.kind === "lord";
    const tree = c && c.st ? SK.lords[c.st] : [], show = tree.map((t, i) => i).filter(i => !tree[i].bg);
    const lv = c ? c.lv : [], pts = c ? Math.max(0, c.lvl - 1) : 0, used = c && c.st ? skSpent(tree, lv) : 0;
    const t0 = Math.min(...show.map(i => tree[i].t)), rows = [...new Set(show.map(i => tree[i].x))].sort((a, b) => a - b), ri = new Map(rows.map((x, k) => [x, k]));
    const NW = 252, CW = NW + 14, CH = 66, PADS = 18, pos = new Map(show.map(i => [i, {x: PADS + (tree[i].t - t0) * CW, y: PADS + ri.get(tree[i].x) * CH}]));
    const W = show.length ? Math.max(...[...pos.values()].map(p => p.x)) + NW + PADS : 300, H = show.length ? Math.max(...[...pos.values()].map(p => p.y)) + 58 + PADS : 100;
    const links = show.flatMap(i => tree[i].pa.filter(j => pos.has(j)).map(j => { const a = pos.get(j), b = pos.get(i), x1 = a.x + NW, y1 = a.y + 29, x2 = b.x, y2 = b.y + 29, mx = (x1 + x2) / 2;
      return `<path d="M${x1} ${y1} H${mx} V${y2} H${x2}" class="${lv[j] > 0 ? "on" : ""}"/>`; })).join("");
    const cards = show.map(i => { const t = tree[i], p = pos.get(i), mx = maxLv(t), l = lv[i] || 0, lockBy = skLockedBy(tree, lv, i);
      const st = l >= mx ? "max" : l > 0 ? "has" : lockBy >= 0 ? "ex" : skCanAdd(tree, lv, i) && used < pts ? "av" : "lk";
      const next = t.L[Math.min(mx, l + 1)] || [], eff = (l ? t.L[l] : next) || [];
      return `<div class="sk-n ${st}${t.i ? " ic" : ""}" data-sk="${i}" style="left:${p.x}px;top:${p.y}px" title="${esc(skTip(t, l, lockBy >= 0 ? tree[lockBy] : null, tree))}">
        ${t.i ? `<img class="sk-ic" src="img/skills/${encodeURIComponent(t.i)}.png" alt="" loading="lazy" onerror="this.parentNode.classList.remove('ic');this.remove()">` : ""}<b>${esc(skNm(t))}</b><span class="sk-pips">${Array.from({length: mx}, (_, k) => `<i class="${k < l ? "on" : ""}"></i>`).join("")}</span>
        <small>${esc(eff.slice(0, 2).map(statTxt).join(" · "))}</small>${l > (t.p0 > 0 ? 1 : 0) ? `<button type="button" class="sk-minus" data-skminus="${i}" title="Retirer un point">−</button>` : ""}${lockBy >= 0 ? `<img class="sk-lock" src="${TUI_IMG}skins/default/padlock.png" alt="">` : ""}</div>`; }).join("");
    const opts = isLord ? [["auto", "Auto — " + (autoLord(f) ? lordLabel(autoLord(f)) : "aucun seigneur de départ connu")], ["none", "Aucun seigneur"]].concat(lordChoices(f).map(st => [st, lordLabel(st)]))
      : heroesOf(f).map(st => [st, lordLabel(st) + (HEROST[st] ? " ★" : "")]);
    const curSel = isLord ? lState(f).st : skCtx.st;
    sdlg.innerHTML = `<div class="tt-head"><h2>${isLord ? "Seigneur" : "Héros"} — ${esc(D.factions[f] || f)}</h2><button class="x" type="button" data-skclose>✕</button></div>
      <div class="sk-bar"><label><span>${isLord ? "Seigneur" : "Héros"}</span><select data-skwho>${opts.map(([v, t]) => `<option value="${esc(v)}"${v === curSel ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
        ${c && c.st ? `<label class="sk-lvl"><span>Niveau <b data-sklvtxt>${c.lvl}</b></span><input type="range" min="1" max="50" value="${c.lvl}" data-sklv></label>
        <span class="sk-pts ${used > pts ? "over" : ""}">Points : <b>${used}</b> / ${pts}</span>
        <button type="button" data-skauto ${isLord && c.auto ? 'class="on"' : ""}>Répartir automatiquement</button><button type="button" data-skclear>Tout retirer</button>` : ""}</div>
      <p class="dlcp" data-skmsg>${!c || !c.st ? (isLord ? "Aucun seigneur pour cette faction." : heroesOf(f).length ? "Choisis un héros." : "Aucun héros avec un arbre de compétences connu pour cette faction.")
        : isLord ? (c.auto ? "Points répartis automatiquement (ce qui apporte le plus à la faction). Clique une compétence pour passer à la main." : "Répartition à la main. Clique une compétence pour ajouter un point, « − » pour en retirer un.")
        : "Les compétences d'un héros ne modifient que ses propres stats. Clique une compétence pour ajouter un point, « − » pour en retirer un."}
        Compétences exclusives : en prendre une verrouille l'autre (cadenas) ; clique la verrouillée pour changer de choix.</p>
      <div class="sk-scroll"><div class="sk-canvas" style="width:${W}px;height:${H}px"><svg width="${W}" height="${H}">${links}</svg>${cards}</div></div>`;
  }
  const skTip = (t, l, lockT, tree) => [skNm(t) + (l ? ` — niveau ${l}/${maxLv(t)}` : ""), ...Object.keys(t.L).map(k => `Niveau ${k} : ${t.L[k].map(statTxt).join(", ")}`),
    lockT ? `Verrouillée : exclusive avec « ${skNm(lockT)} »` : "", (t.lk || []).length ? `Exclusive avec : ${t.lk.map(([x]) => skNm(tree[x])).join(", ")}` : "",
    t.pa.length ? `Prérequis : ${t.pa.map(j => skNm(tree[j])).join(", ")}` : ""].filter(Boolean).join("\n");
  function openSkills(kind, f) {
    f = f && D.facInfo[f] ? f : viewFacs()[0] || PROFILE.fac; if (!f) return;
    if (!SK_LOADED) { sdlg.innerHTML = `<div class="tt-load">Chargement des arbres de compétences…</div>`; if (!sdlg.open) sdlg.showModal(); window.loadSkills().then(() => openSkills(kind, f)); return; }
    const hs = heroesOf(f); skCtx = kind === "hero" ? {kind, fac: f, st: (skCtx && skCtx.kind === "hero" && hs.includes(skCtx.st) ? skCtx.st : hs.find(st => HEROST[st]) || hs[0] || null)} : {kind: "lord", fac: f};
    drawSkills(); if (!sdlg.open) sdlg.showModal();
  }
  document.addEventListener("click", e => { const b = e.target.closest("[data-skopen]"); if (b) { const [k, f] = b.dataset.skopen.split(":"); openSkills(k, f); } });
  sdlg.addEventListener("click", e => {
    if (e.target === sdlg || e.target.closest("[data-skclose]")) { sdlg.close(); return; }
    const mi = e.target.closest("[data-skminus]"); if (mi) { e.stopPropagation(); skClick(+mi.dataset.skminus, true); return; }
    const n = e.target.closest("[data-sk]"); if (n) { skClick(+n.dataset.sk, false); return; }
    if (e.target.closest("[data-skauto]")) { const c = skCur(); if (!c || !c.st) return;
      if (skCtx.kind === "lord") { lState(skCtx.fac).m = "auto"; changed(); drawSkills(); } else skSet(allocateLv(c.st, Math.max(0, c.lvl - 1), skCtx.fac, true)); return; }
    if (e.target.closest("[data-skclear]")) { const c = skCur(); if (c && c.st) skSet(skInnate(SK.lords[c.st])); }
  });
  sdlg.addEventListener("input", e => { if ("sklv" in e.target.dataset) sdlg.querySelector("[data-sklvtxt]").textContent = e.target.value; });
  sdlg.addEventListener("change", e => {
    const c = e.target;
    if ("sklv" in c.dataset) { const v = +c.value; if (skCtx.kind === "lord") lState(skCtx.fac).lv = v; else hState(skCtx.st).lv = v; changed(); drawSkills(); }
    else if ("skwho" in c.dataset) { if (skCtx.kind === "lord") { Object.assign(lState(skCtx.fac), {st: c.value, m: "auto", al: {}}); changed(); } else skCtx.st = c.value; drawSkills(); }
  });

  const applyPreset = m => { tState(techFac).m = m; techChanged(techFac); drawTree(); };
  document.addEventListener("click", e => { const b = e.target.closest("[data-techopen]"); if (b) openTree(b.dataset.techopen); });
  tdlg.addEventListener("click", e => {
    if (e.target === tdlg || e.target.closest("[data-tclose]")) { tdlg.close(); return; }
    const nd = e.target.closest("[data-tnode]"); if (nd) { const id = nd.dataset.tnode; techToggle(techFac, id); techChanged(techFac); drawTree(); showTip(tdlg.querySelector(`[data-tnode="${CSS.escape(id)}"]`)); return; }
    const tb = e.target.closest("[data-ttab]"); if (tb) { techTab = tb.dataset.ttab; drawTree(); const s2 = tdlg.querySelector(".tt-scroll"); s2.scrollLeft = s2.scrollTop = 0; return; }
    const z = e.target.closest("[data-tzoom]"); if (z) { const d = +z.dataset.tzoom; techZoomUser = true; techZoom = d ? Math.min(1.5, Math.max(0.4, Math.round((techZoom + d * 0.15) * 100) / 100)) : 1; drawTree(); return; }
    const fb = e.target.closest("[data-fdd]"); if (fb) { const pop = fb.nextElementSibling; pop.hidden = !pop.hidden; if (!pop.hidden) { const s = pop.querySelector(".sel"); if (s) s.scrollIntoView({block: "center"}); } return; }
    const fv = e.target.closest("[data-tfacv]"); if (fv) { techFac = fv.dataset.tfacv; techTab = null; drawTree(); return; }
    { const pop = tdlg.querySelector(".fdd-pop"); if (pop && !pop.hidden && !e.target.closest(".fdd")) pop.hidden = true; }    const b = e.target.closest("[data-tech]"); if (b && !b.disabled) { applyPreset(b.dataset.tech); }
  });
  /* Infobulle façon jeu : au survol (ou au focus clavier) d'une technologie, placée à côté du nœud et gardée dans la fenêtre */
  function showTip(nd) {
    const tip = tdlg.querySelector(".tt-tip"), ctx = tdlg._tip; if (!tip || !ctx) return;
    const n = nd && ctx.byId.get(nd.dataset.tnode); if (!n) { tip.hidden = true; return; }
    tip.innerHTML = tipHTML(n, ctx.st(n), ctx.all, ctx.ids, ctx.sel); tip.hidden = false;
    markRivals(n);
    const r = nd.getBoundingClientRect(), d = tdlg.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    /* Emplacement : à droite, à gauche, en dessous ou au-dessus du nœud, celui qui recouvre le moins les nœuds exclusifs (barrés) et le nœud lui-même ; toujours dans la fenêtre */
    const keep = [r, ...[...tdlg.querySelectorAll(".tt-n.rival")].map(e => e.getBoundingClientRect())];
    const clampX = x => Math.max(8, Math.min(d.width - tw - 8, x)), clampY = y => Math.max(8, Math.min(d.height - th - 8, y));
    const cand = [[r.right - d.left + 12, r.top - d.top - 10], [r.left - d.left - tw - 12, r.top - d.top - 10], [r.left - d.left, r.bottom - d.top + 12], [r.left - d.left, r.top - d.top - th - 12]].map(([x, y]) => [clampX(x), clampY(y)]);
    const ov = ([x, y]) => keep.reduce((a, k) => { const w = Math.min(x + tw, k.right - d.left) - Math.max(x, k.left - d.left), h = Math.min(y + th, k.bottom - d.top) - Math.max(y, k.top - d.top); return a + (w > 0 && h > 0 ? w * h : 0); }, 0);
    let best = cand[0], bo = ov(best); for (const c of cand.slice(1)) { const o = ov(c); if (o < bo) { best = c; bo = o; } }
    tip.style.left = best[0] + "px"; tip.style.top = best[1] + "px";
  }
  /* Technologies exclusives : au survol, les autres options du groupe sont barrées */
  function markRivals(n) {
    tdlg.querySelectorAll(".tt-n.rival").forEach(e => e.classList.remove("rival"));
    if (!n) return; const rk = new Set(exclOf(n)); if (!rk.size) return;
    const byId = tdlg._tip && tdlg._tip.byId; if (!byId) return;
    tdlg.querySelectorAll("[data-tnode]").forEach(e => { const m = byId.get(e.dataset.tnode); if (m && rk.has(m.k)) e.classList.add("rival"); });
  }
  tdlg.addEventListener("mouseover", e => { const nd = e.target.closest("[data-tnode]"); if (nd) showTip(nd); });
  tdlg.addEventListener("mouseout", e => { if (e.target.closest("[data-tnode]") && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("[data-tnode]"))) { const t = tdlg.querySelector(".tt-tip"); if (t) t.hidden = true; markRivals(null); } });
  /* Compétences exclusives (arbre des seigneurs et héros) : au survol, celles qui se verrouillent mutuellement sont barrées */
  sdlg.addEventListener("mouseover", e => { const nd = e.target.closest("[data-sk]"); sdlg.querySelectorAll(".sk-n.rival").forEach(x => x.classList.remove("rival")); if (!nd) return;
    const c = skCur(); if (!c || !c.st) return; const tree = SK.lords[c.st], i = +nd.dataset.sk, rv = new Set((tree[i].lk || []).map(x => x[0]));
    tree.forEach((t, j) => { if ((t.lk || []).some(x => x[0] === i)) rv.add(j); });
    rv.forEach(j => { const el = sdlg.querySelector(`[data-sk="${j}"]`); if (el && j !== i) el.classList.add("rival"); }); });
  sdlg.addEventListener("mouseleave", () => sdlg.querySelectorAll(".sk-n.rival").forEach(x => x.classList.remove("rival")));
  tdlg.addEventListener("focusin", e => { const nd = e.target.closest("[data-tnode]"); if (nd) showTip(nd); });
  tdlg.addEventListener("input", e => { if ("techtier" in e.target.dataset) tdlg.querySelector("[data-ttxt]").textContent = e.target.value; });
  tdlg.addEventListener("change", e => {
    if ("techtier" in e.target.dataset) { tState(techFac).tier = +e.target.value; applyPreset("tier"); }
 });

  /* ---------- Bouton « Technologies… » sous le choix de faction (tier list et « Unités par faction ») ----------
     Le sélecteur de faction est partagé par les deux onglets : quand il change, les stats sont recalculées AVANT que l'onglet se redessine (écoute en phase de capture). */
  /* Encadré sous le choix de faction : seigneur, héros et technologies de la faction affichée (réglés par faction, indépendamment de l'import de sauvegarde) */
  function drawTechBtn() {
    const vf = viewFacs(), one = vf.length === 1 ? vf[0] : null;
    let txt;
    if (!vf.length) txt = "Choisis une faction (pas une race entière) pour régler son seigneur, ses héros et ses technologies.";
    else if (one) {
      const st = lordOf(one), s = lState(one), nh = heroesOf(one).filter(h => HEROST[h] && heroLv(h).some((l, i) => l > (SK.lords[h][i].p0 > 0 ? 1 : 0))).length;
      txt = `<b>Seigneur</b> : ${st ? `${esc(lordLabel(st))}, niv. ${s.lv}${s.m === "custom" ? " (points à la main)" : ""}` : "aucun"} · <b>Technologies</b> : ${techSummary(one)}${nh ? ` · <b>Héros réglés</b> : ${nh}` : ""}${TECHVIEW.n ? ` · ${TECHVIEW.n} unité${TECHVIEW.n > 1 ? "s" : ""} modifiée${TECHVIEW.n > 1 ? "s" : ""}` : ""}.`;
    } else txt = `${vf.length} factions affichées, chacune avec son seigneur et ses technologies${TECHVIEW.n ? ` · ${TECHVIEW.n} unités modifiées` : ""}.`;
    const f = one || "", mx = MAXON ? " disabled" : "";
    if (MAXON) txt = `<b>Max</b> : pour les factions affichées, seigneurs et héros au niveau 50 (compétences au mieux) et toutes les technologies${TECHVIEW.n ? ` · ${TECHVIEW.n} unités modifiées` : ""}. Le seigneur choisi pour la faction (bouton « Seigneur… ») est pris au niveau 50 ; héros et technologies sont suspendus.`;
    document.querySelectorAll(".techbox").forEach(b => { b.innerHTML = `<label class="chk maxsw" title="Seigneurs et héros au niveau 50 avec leurs compétences au mieux, et toutes les technologies de la faction qui renforce le plus chaque unité (meilleur cas), pour toutes les factions"><input type="checkbox" data-maxmode ${MAXON ? "checked" : ""}> Max : niveau 50 et toutes les technologies</label><div class="tbb"><button type="button" data-skopen="lord:${esc(f)}" ${one ? "" : "disabled"}${MAXON ? ' title="Max actif : le seigneur choisi ici est pris au niveau 50, compétences au mieux"' : ""}>Seigneur…</button><button type="button" data-skopen="hero:${esc(f)}" ${one && !MAXON ? "" : "disabled"}>Héros…</button><button type="button" data-techopen="${esc(f)}" ${MAXON || (SK_LOADED && f && D.facInfo[f] && !techSets(f).length) ? `disabled title="${MAXON ? "Option Max active : décoche-la pour régler une faction" : "Pas d'arbre technologique pour cette faction"}"` : ""}><img src="${TUI_IMG}skins/default/icon_tech.png" alt="">Technologies…</button></div><small>${txt}</small><small class="duelst">${esc(PROFILE.duelSt || "")}</small>`; });
  }
  window.SiteBox = drawTechBtn;   // utilisé par comps.js (même encadré dans l'onglet Compositions)
  // « Unités par faction » recopie son choix dans #faction (événement change) : une seule écoute suffit pour les deux onglets
  const onSkillsReady = () => { apply(); drawTechBtn(); drawBar(); if (typeof CampDuels !== "undefined") CampDuels.schedule(); document.dispatchEvent(new Event("rorchange")); };
  document.addEventListener("change", e => { if ("maxmode" in e.target.dataset) { MAXON = e.target.checked; try { PREF.set("maxmode", MAXON); } catch (x) { /* ignoré */ } if (MAXON && !SK_LOADED) { drawTechBtn(); window.loadSkills().then(onSkillsReady); return; } onSkillsReady(); } });
  document.addEventListener("change", e => { if (e.target.id === "faction") { apply(); drawTechBtn(); drawBar(); if (typeof CampDuels !== "undefined") CampDuels.schedule(); } }, true);
  apply(); drawBar();
  const needsSkills = () => MAXON || !!PROFILE.sv
    || Object.values(LORDST).some(s => s && (s.lv > PVP_LV || s.m === "custom"))
    || Object.values(TECHST).some(s => s && s.m && s.m !== "auto" && s.m !== "none")
    || Object.keys(PREF.get("heroes", null) || {}).length > 0;
  // profile.js est chargé AVANT app.js / browse.js : boutons et 1er calcul une fois tous les scripts exécutés (sélecteurs construits, faction mémorisée restaurée)
  setTimeout(() => {
    for (const id of ["faction", "bfac"]) {
      const el = document.getElementById(id), root = el && el.nextElementSibling; if (!root) continue;
      const box = document.createElement("div"); box.className = "techbox"; box.dataset.profui = "1"; root.after(box);
    }
    apply(); drawTechBtn();
    if (TECHVIEW.n) { document.dispatchEvent(new Event("rorchange")); if (typeof CampDuels !== "undefined") CampDuels.schedule(); }   // technologies de la faction affichée : redessin et duels recalculés
    if (!SK_LOADED && needsSkills()) window.loadSkills().then(onSkillsReady);
  }, 0);
})();
