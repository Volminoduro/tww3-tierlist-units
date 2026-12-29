"use strict";
/* Le simulateur lui-même est dans sim.js (partagé avec les calculs de duels en Node) ; ce fichier ne contient que l'interface. */
const {SIM, isLarge, isInf, isBack} = TWW3Sim;
const MAX_ARMY = 20; // limite du jeu : 20 unités par armée
const clamp = (v,a,b) => Math.min(b, Math.max(a, v));
const UNIT = UNIT_BY_ID;   // table identifiant -> unité (util.js)
const ARMY = {A:[], B:[]}, BON = {A:{arm:0,dmg:0,hp:0,mor:0,up:0,prot:100}, B:{arm:0,dmg:0,hp:0,mor:0,up:0,prot:100}};   // prot : priorité de cible de la mêlée adverse (100 = oui, 0 = coups répartis au prorata des hommes), voir sim.js
const countOf = side => ARMY[side].reduce((s,e) => s + e.count, 0);
function capArmy(side) { // ramène l'armée à 20 unités max (réduit d'abord les plus gros effectifs, jamais sous 1)
  let n = countOf(side);
  while (n > MAX_ARMY) { const e = ARMY[side].reduce((m,x) => x.count > m.count ? x : m); if (e.count <= 1) break; e.count--; n--; }
}
const frontBack = side => { let f = 0, b = 0; ARMY[side].forEach(e => isBack(e.u) ? b += e.count : f += e.count); return {f, b}; };
const BONLAB = {arm:"Armure +%",dmg:"Dégâts +%",hp:"PV +%",mor:"Moral +%",up:"Coût de recrutement −%"};
const upk = (side, e) => e.u.cost * (1 - BON[side].up/100); // coût de recrutement (après réduction éventuelle)
const fmt = n => Math.round(n).toLocaleString("fr-FR");

const holdOf = v => v === "auto" ? "auto" : v === "walk" ? "walk" : v === "kite" ? "kite" : v === "hold";   // menu -> option du simulateur
const CHOICE_TXT = {charge: "charge", walk: "avance sans charger", hold: "tient sa position", kite: "garde ses distances"};
/* Choix par unité (sim.js resolve) : les unités qui font autre chose que le choix de leur camp */
const modesTxt = r => { if (!r.modes) return ""; const out = [];
  for (const sd of ["A", "B"]) r.modes[sd].forEach((m, i) => { if (m && m !== r.choice[sd]) { const e = ARMY[sd][i]; if (e) out.push(`${htmlEsc(e.u.name)} (${sd}) ${CHOICE_TXT[m]}`); } });
  return out.length ? ` Choix par unité : ${out.join(", ")}.` : ""; };
const simulate = (_, opts) => { applyMods(); return TWW3Sim.resolve(ARMY, BON, opts); };
const equalK = opts => { applyMods(); return TWW3Sim.equalK(ARMY, BON, opts); };

/* ---------- Effets par défaut du seigneur et de son trait ----------
   Données : data/effects.js (tools/effects_extract.py). « Auto » = seigneur de départ de la faction. Seuls les effets de STATS d'unités
   non conditionnels sont appliqués ; les effets de campagne (entretien, mouvement…) n'ont pas d'effet en bataille et sont ignorés. */
const FX = window.TWW3_EFFECTS || {leaders: {}, lords: {}};
const LORD = {A: {sel: "auto", lv50: false}, B: {sel: "auto", lv50: false}};
/* Conditions de bataille par armée (effets conditionnels des seigneurs et compétences : « contre les Nains », « en embuscade », « en forêt »…). Les races adverses se déduisent de l'armée d'en face ;
   le reste se coche à la main. Étiquettes lues dans data/effects.js / skills.js (champ c : l'une d'elles suffit). */
const CTX = {A: {}, B: {}};
const CTX_BOX = [["attack", "Cette armée attaque"], ["ambush", "Embuscade tendue"], ["retreat", "Après une retraite"], ["siege", "Siège / encerclement"], ["settlement", "Bataille de colonie"], ["reinf", "Renforts en cours"], ["night", "Bataille de nuit"]];
const CTX_TERRAIN = {"": "Terrain : sans effet", desert: "Désert", snow: "Neige", forest: "Forêt", jungle: "Jungle", underground: "Souterrain"};
const {raceTags} = DuelCalc;   // race de l'adversaire -> étiquettes de condition « vs:… » (une seule table, celle des duels : duelcalc.js)
const TAG_TXT = {"vs:human": "Humains", "vs:elf": "Elfes", "vs:dwarf": "Nains", "vs:greenskin": "Peaux-Vertes", "vs:ogre": "Ogres", "vs:skaven": "Skavens", "vs:lizardmen": "Hommes-Lézards", "vs:beastmen": "Hommes-Bêtes",
  "vs:bretonnia": "Bretonnie", "vs:undead": "Mort-vivants", "vs:wc": "Guerriers du Chaos", "vs:daemons": "Démons", "vs:chd": "Nains du Chaos", "vs:norsca": "Norsca", "vs:khorne": "Khorne", "vs:nurgle": "Nurgle",
  "vs:tzeentch": "Tzeentch", "vs:slaanesh": "Slaanesh", "vs:corrupt": "armées de corruption", "vs:vmp": "Comtes Vampires", "vs:tmb": "Rois des Tombes", "vs:contract": "ennemi sous contrat", ambush: "embuscade", retreat: "après retraite",
  attack: "en attaque", siege: "siège", reinf: "renforts", night: "nuit", settlement: "colonie", naval: "bataille navale", "terrain:desert": "désert", "terrain:snow": "neige", "terrain:forest": "forêt", "terrain:jungle": "jungle", "terrain:underground": "souterrain"};
const enemyTags = side => { const t = new Set(), o = side === "A" ? "B" : "A";
  for (const e of ARMY[o]) for (const g of raceTags(e.u)) t.add(g);
  return t; };
const ctxTags = side => { const t = enemyTags(side), c = CTX[side] || {}; for (const [k] of CTX_BOX) if (c[k]) t.add(k); if (c.terrain) t.add("terrain:" + c.terrain); return t; };
const condOn = (e, tags) => !!e.cond && !!e.c && !e.c.includes("?") && e.c.some(g => tags.has(g));
const condTxt = e => (e.c || []).map(g => TAG_TXT[g] || g).join(" / ");
/* Composition des armées, factions et seigneurs mémorisés (PREF « army ») ; on ne sauvegarde qu'une fois la restauration faite, pour ne pas écraser l'état enregistré avec des armées vides. */
const SAVED_ARMY = PREF.get("army", null); let armyReady = false;
const saveArmy = () => { if (!armyReady) return; const o = {}; for (const s of ["A","B"]) { const el = document.querySelector(`.army[data-side=${s}]`); o[s] = {f: el.querySelector(".fac").value, lord: LORD[s].sel, lv50: !!LORD[s].lv50, ctx: CTX[s], u: ARMY[s].map(e => [e.u.id, e.count])}; } PREF.set("army", o); };
const STAT_LABEL = {ma: "Attaque", md: "Défense", arm: "Armure", ld: "Moral", charge: "Charge", ws: "Force d'arme", ms: "Force de tir", spd: "Vitesse", hp: "PV", ammo: "Munitions", range: "Portée", vig: "Perte de vigueur", pv: "Vigueur parfaite"};
const scopeOf = side => document.querySelector(`.army[data-side=${side}] .fac`).value;
const lordLabel = st => { const l = FX.lords[st], u = l && UNIT[l.unit]; return u ? u.name : st.replace(/^wh\d*_[a-z0-9]+_[a-z]{3}_/, "").replace(/_/g, " "); };
const autoLord = sc => { if (sc === ALL) return null; const f = isRace(sc) ? mainFacOf(cultOf(sc)) : sc; return (FX.leaders[f] || [])[0] || null; };
const lordChoices = sc => Object.keys(FX.lords).filter(st => { if (sc === ALL) return true; const u = UNIT[FX.lords[st].unit]; return u ? inScope(u, sc) : Object.values(FX.leaders).some(l => l.includes(st)); })
  .sort((a, b) => lordLabel(a).localeCompare(lordLabel(b), "fr"));
function effectsOf(side) {
  const L = LORD[side], sc = scopeOf(side), st = L.sel === "auto" ? autoLord(sc) : L.sel === "none" ? null : L.sel, lord = st ? FX.lords[st] : null;
  const fac = sc === ALL || isMulti(sc) ? null : isRace(sc) ? mainFacOf(cultOf(sc)) : sc;
  const inProf = PROFILE.on && !!st && PROFILE.st === st;
  const base = lord ? lord.effects.filter(e => e.stat) : [];
  const sk = st && L.lv50 && !inProf && window.lordSkillEffects ? window.lordSkillEffects(st, 50, fac) : [];
  return {st, lord, eff: base.concat(sk), lv50: !!(st && L.lv50 && !inProf)};
}
const effHits = (e, u, lord) => e.units == null || (e.units === "lord" ? !!lord && u.id === lord.unit : (e.units instanceof Set ? e.units.has(u.id) : e.units.includes(u.id)));
function applyMods() { // calcule e.mods de chaque unité des armées (lus par sim.js)
  for (const side of ["A", "B"]) {
    const {st, lord, eff} = effectsOf(side), tags = ctxTags(side), inProf = PROFILE.on && !!st && PROFILE.st === st;   // même seigneur que le profil de campagne : ses effets sont déjà dans les stats (profile.js)
    const act = eff.filter(e => !e.cond).map(e => ({x: e, prof: inProf})), on = eff.filter(e => condOn(e, tags)).map(e => ({x: e, prof: false}));
    const sk = inProf ? (PROFILE.condEff || []).filter(e => condOn(e, tags)).map(e => ({x: e, prof: false})) : [];          // effets conditionnels des compétences du profil
    ARMY[side].forEach(e => { const m = {};
      if (e.u._lm && lord && e.u.id === lord.unit && !e.u._pm && !LORD[side].lv50) { e.mods = m; return; }                 // ce seigneur est au niveau PvP : ses compétences (dont celles de départ) sont déjà dans ses stats (lordmax.js)
      for (const {x, prof} of act.concat(on, sk)) { if (!effHits(x, e.u, lord) || (prof && e.u._pm)) continue;
        addEffect(m, x, e.u); }   // stat « en points » mais effet en % : converti (util.js)
      e.mods = m; });
  }
}
function renderLordOptions(side) { // liste des seigneurs de la race / faction choisie
  const el = document.querySelector(`.army[data-side=${side}]`), box = el.querySelector(".lpick"), sc = scopeOf(side), auto = autoLord(sc), list = lordChoices(sc);
  if (!box) return;
  if (!(LORD[side].sel === "auto" || LORD[side].sel === "none" || list.includes(LORD[side].sel))) LORD[side].sel = "auto";
  const cb50 = el.querySelector(".lv50"); if (cb50) { cb50.checked = !!LORD[side].lv50; cb50.disabled = LORD[side].sel === "none"; }
  /* Icônes des seigneurs (comme les unités) : un seigneur par monture est un portrait presque identique, d'où le nom sur chaque icône */
  const tile = (v, label, u, mark) => `<button type="button" class="rt lt${LORD[side].sel === v ? " on" : ""}" data-lv="${v}" data-tip="${htmlEsc(label)}" aria-label="${htmlEsc(label)}" aria-pressed="${LORD[side].sel === v}"><span class="rpic">${u ? portrait(u, "tile") : `<span class="lnone">${mark}</span>`}</span><span class="rcap"><em>${htmlEsc(label)}</em></span></button>`;
  const lu = st => UNIT[FX.lords[st].unit];
  if (!box.nextElementSibling || !box.nextElementSibling.classList.contains("rinfo")) box.insertAdjacentHTML("afterend", `<div class="rinfo" aria-live="polite"></div>`);
  box.innerHTML = tile("auto", auto ? `Auto : ${lordLabel(auto)}` : "Auto : aucun seigneur de départ connu", auto ? lu(auto) : null, "✦") + tile("none", "Aucun seigneur", null, "∅") + list.map(st => tile(st, lordLabel(st), lu(st), "?")).join("");
  renderLordList(side);
}
function renderLordList(side) {
  const el = document.querySelector(`.army[data-side=${side}]`), ul = el.querySelector(".lfxl"), {st, lord, eff, lv50} = effectsOf(side), army = ARMY[side];
  if (!ul) return;                                                  // appelée aussi pendant l'initialisation, avant la création de la boîte du seigneur
  if (!st) { ul.innerHTML = "<li class='none'>Aucun seigneur : aucun effet appliqué.</li>"; return; }
  const inProf = PROFILE.on && PROFILE.st === st;
  const act = eff.filter(e => !e.cond), cond = eff.filter(e => e.cond), tags = ctxTags(side);
  const tgt = e => { if (e.units === "lord") return "le seigneur seul"; if (e.units == null) return "toutes les unités";
    const m = (e.label || "").match(/ for (.+)$/), n = e.units instanceof Set ? e.units.size : e.units.length; return `pour ${m ? m[1] : "certaines unités"} (${n} type${n > 1 ? "s" : ""})`; };
  const line = e => { const on = army.some(a => effHits(e, a.u, lord));
    return `<li class="${on ? "" : "off"}" title="${htmlEsc(e.label || "")} (${htmlEsc(e.src || "")})">${STAT_LABEL[e.stat]} ${e.v > 0 ? "+" : ""}${e.v}${e.pct ? " %" : ""} — ${tgt(e)}${on ? "" : " (aucune unité de l'armée concernée)"}</li>`; };
  ul.innerHTML = (inProf ? "<li class='none'>Seigneur de « Ma campagne » : ses effets sont déjà dans les stats des unités.</li>" : lv50 ? "<li class='none'><b>Seigneur au niveau 50</b> : compétences optimales appliquées automatiquement.</li>" : "") + (act.length ? act.map(line).join("") : `<li class='none'>${lordLabel(st)} : aucun effet de stats par défaut (ses effets de départ sont surtout des effets de campagne).</li>`) +
    (cond.length ? cond.map(e => { const k = condOn(e, tags); return `<li class="${k ? "" : "off"}" title="${htmlEsc(e.label || "")} (${htmlEsc(e.src || "")})">${STAT_LABEL[e.stat]} ${e.v > 0 ? "+" : ""}${e.v}${e.pct ? " %" : ""} — ${tgt(e)} <i>si ${condTxt(e) || "condition inconnue"}</i>${k ? " : <b>actif</b>" : ""}</li>`; }).join("") : "");
}

/* ---------- UI ---------- */
const $$ = (s, r=document) => r.querySelector(s);
const ROLE_ORDER = ["lord", "hero", "inf_melee", "inf_ranged", "cav_melee", "cav_ranged", "monster", "beast", "chariot", "artillery"], ROSTER = {};   // ordre des catégories dans la grille ; ROSTER[camp].mark() met à jour les badges d'effectif
/* Récapitulatif de chaque armée dans la barre ancrée en haut de l'onglet : faction choisie, effectif et coût total (mis à jour par draw) */
const SUMV = {A: {n: 0, up: 0}, B: {n: 0, up: 0}};
function updateSum(side, n, up) {
  SUMV[side] = {n, up}; const el = document.querySelector(`#bstick .bsum[data-side="${side}"]`); if (!el) return;
  const k = scopeOf(side), name = k === ALL ? "Toutes les factions" : isMulti(k) ? "Sélection de factions" : isRace(k) ? D.cultures[cultOf(k)] + " (race entière)" : D.factions[k] || k;
  el.innerHTML = `<span class="bs-n">Armée ${side}</span><span class="bs-f">${crest(k === ALL || isMulti(k) ? ALL : isRace(k) ? mainFacOf(cultOf(k)) : k, "xs")}<span>${htmlEsc(name)}</span></span><span class="bs-c"><b>${n}</b> / ${MAX_ARMY} unités · <b>${fmt(up)} or</b></span>`;
}
/* Tier (S à F) d'une unité dans la tier list du site avec les réglages actuels : table recalculée après chaque changement de réglage (« tierchange ») */
let TIERMAP = null;
const tierOf = u => { if (!TIERMAP) { try { TIERMAP = new Map(compute(true).map(x => [x.u.id, x.tier])); } catch (e) { TIERMAP = new Map(); } } return (u && TIERMAP.get(u.id)) || ""; };
document.addEventListener("tierchange", () => { TIERMAP = null; });
const unitsOf = f => D.units.filter(u => inScope(u, f)).sort((a,b) => a.name.localeCompare(b.name));
document.querySelectorAll("#nav button").forEach(b => b.onclick = () => {
  PREF.set("tab", b.dataset.tab);
  document.querySelectorAll("#nav button").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll("[id^=tab-]").forEach(e => e.hidden = e.id !== "tab-" + b.dataset.tab);
  $("#detail").hidden = true; }); // la fiche d'unité appartient à l'onglet Tier list
$("#bhow").innerHTML = "<b>Repris du jeu :</b> chance de toucher = 35 + attaque − défense (bornée 8–90 %) ; jet d'armure uniforme entre 0 et la valeur d'armure (plafond 100) qui réduit les dégâts de base, pas les perforants ; bonus contre grands/infanterie répartis entre base et perforants ; résistances (parade, physique, magique, feu, missile, plafond 90 %) ; cadence d'attaque et munitions ; capacités passives et régénération ; moral selon les tables du jeu (pertes totales, récentes, d'armée, peur et terreur, indémoralisable) ; fatigue par paliers. <b>Approximé :</b> charge (bonus décroissant sur 13 s, défense contre la charge, réflexion, Ogre Charge, impact selon masse et vitesse avec pénétration des rangs calés sur 11 mesures en jeu ; choix automatique par camp et par unité), <b>heure d'arrivée par unité</b> en multi-unités (chaque unité avance à sa propre vitesse ; tireurs et artillerie s'arrêtent à portée de tir tant qu'ils ont des munitions), <b>zones d'impact d'artillerie calibrées</b> (rayon d'explosion sur les formations serrées, plafonné à 20 cibles supplémentaires), <b>priorité de cible de la mêlée</b> (couches mêlée → tireurs → artillerie selon la longueur de contact front + flancs, seul le premier rang au contact se bat, les tireurs hors contact continuent de tirer ; sinon front plafonné à 3 × largeur), tireurs (« garde ses distances » simplifié), précision des tirs (réglable, 40 % par défaut), vitesse convertie en m/s (×0,24), <b>armée limitée à 20 unités</b>, <b>effets du seigneur</b> (défaut ou niveau 50, effets conditionnels selon la race adverse ou les conditions cochées). Non modélisés : flanquement, terrain réel, ciblage, sorts et capacités actives. Résultat déterministe : il sert à comparer des compositions, pas à prédire une bataille exacte.";
document.querySelectorAll(".army").forEach(el => {
  const side = el.dataset.side, fs = $$(".fac", el);
  initPicker(fs, side === "A" ? "wh_main_emp_empire" : "wh_main_chs_chaos");
  /* Sélection des unités : grille d'icônes de TOUTES les unités de la faction (comme l'écran d'armée du jeu), groupées par catégorie. Clic : ajouter un exemplaire ; clic droit, Maj + clic, bouton « − » ou touche
     Suppr : en retirer un ; le badge « ×n » donne l'effectif dans l'armée. Filtres : catégories et recherche par nom. */
  const rost = $$(".roster", el); let rroles = new Set();
  rost.innerHTML = `<div class="rbar"><input type="search" class="rq" placeholder="Rechercher une unité…" aria-label="Rechercher une unité"><small class="rhint">Clic : ajouter · clic droit, Maj + clic ou « − » : retirer</small></div><div class="rchips"></div><div class="rinfo" aria-live="polite">Survolez une icône pour lire son nom complet.</div><div class="rgrid" role="group" aria-label="Unités disponibles"></div>`;
  const rq = $$(".rq", rost), rchips = $$(".rchips", rost), rgrid = $$(".rgrid", rost);
  const tip = u => `${u.name} — ${ROLES[u.role] || u.role} · ${Math.round(u.cost)} or${u.tier > 0 ? ` · tier jeu ${u.tier}` : ""}${tierOf(u) ? ` · tier de la liste ${tierOf(u)}` : ""}${u.ror ? " · bataillon de renom" : ""}`;
  const addOne = u => { if (!u || countOf(side) >= MAX_ARMY) return; const e = ARMY[side].find(x => x.u.id === u.id); e ? e.count++ : ARMY[side].push({u, count: 1}); draw(side); };
  const delOne = u => { const i = ARMY[side].findIndex(x => x.u.id === (u && u.id)); if (i < 0) return; if (--ARMY[side][i].count <= 0) ARMY[side].splice(i, 1); draw(side); };
  const mark = () => { const cnt = new Map(ARMY[side].map(e => [e.u.id, e.count]));
    rgrid.classList.toggle("full", countOf(side) >= MAX_ARMY);
    rgrid.querySelectorAll(".rt").forEach(t => { const n = cnt.get(t.dataset.ru) || 0, on = n > 0; if (t.classList.contains("on") !== on) t.classList.toggle("on", on); t.setAttribute("aria-pressed", on); t.querySelector(".rn").textContent = on ? "×" + n : ""; }); };
  const fill = () => {
    const list = unitsOf(fs.value), q = rq.value.trim().toLowerCase(), cnt = {}; list.forEach(u => { cnt[u.role] = (cnt[u.role] || 0) + 1; });
    const present = ROLE_ORDER.filter(r => cnt[r]); rroles = new Set([...rroles].filter(r => cnt[r]));
    rchips.innerHTML = roleChips(present, rroles, r => r === null ? list.length : cnt[r] || 0);
    const shown = list.filter(u => (!rroles.size || rroles.has(u.role)) && (!q || u.name.toLowerCase().includes(q)));
    rgrid.innerHTML = ROLE_ORDER.map(r => { const us = shown.filter(u => u.role === r).sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name)); if (!us.length) return "";
      return `<div class="rh">${ROLES[r]} <small>${us.length}</small></div>` + us.map(u => `<button type="button" class="rt${u.ror ? " ror" : ""}" data-ru="${u.id}" data-tip="${htmlEsc(tip(u))}" aria-label="${htmlEsc(tip(u))}" aria-pressed="false"><span class="rpic">${portrait(u, "tile")}<b class="rn"></b><i class="rtier" data-t="${tierOf(u)}"${tierOf(u) ? "" : " hidden"}>${tierOf(u)}</i><span class="rinf" data-id="${htmlEsc(u.id)}" title="Voir la fiche de l'unité" role="button" tabindex="0">i</span></span><span class="rcap"><em>${htmlEsc(u.name)}</em><i>${Math.round(u.cost)}</i></span><span class="rm" title="Retirer un exemplaire">−</span></button>`).join(""); }).join("")
      || `<p class="rnone">Aucune unité ne correspond.</p>`;
    mark(); };
  /* Pastille de tier (S à F) en haut à droite de chaque icône : position de l'unité dans la tier list du site avec les réglages ACTUELS (coût, métrique, mode…) ; mise à jour à chaque changement de réglage (événement « tierchange », app.js) */
  let tierT = 0; const refreshTiers = () => { rgrid.querySelectorAll(".rt[data-ru]").forEach(t => { const u = UNIT[t.dataset.ru], tr = tierOf(u), b = t.querySelector(".rtier"); if (b) { b.textContent = tr; b.dataset.t = tr; b.hidden = !tr; } t.dataset.tip = tip(u); t.setAttribute("aria-label", tip(u)); }); };
  document.addEventListener("tierchange", () => { clearTimeout(tierT); tierT = setTimeout(refreshTiers, 30); });
  /* Nom complet au survol (ou au focus) dans une ligne fixe au-dessus de la grille : plus d'infobulle du navigateur par-dessus l'icône */
  const info = $$(".rinfo", rost), showTip = e => { const t = e.target.closest && e.target.closest(".rt"); if (t && t.dataset.tip) info.textContent = t.dataset.tip; };
  rgrid.addEventListener("mouseover", showTip); rgrid.addEventListener("focusin", showTip);
  rgrid.onclick = e => { if (e.target.closest(".rinf")) return; const t = e.target.closest(".rt"); if (!t) return; const u = UNIT[t.dataset.ru]; (e.target.closest(".rm") || e.shiftKey) ? delOne(u) : addOne(u); };
  rgrid.oncontextmenu = e => { const t = e.target.closest(".rt"); if (!t) return; e.preventDefault(); delOne(UNIT[t.dataset.ru]); };
  rgrid.onkeydown = e => { const t = e.target.closest && e.target.closest(".rt"); if (t && (e.key === "Delete" || e.key === "Backspace" || e.key === "-")) { e.preventDefault(); delOne(UNIT[t.dataset.ru]); } };
  rchips.onclick = e => { const b = e.target.closest("button[data-r]"); if (!b) return; const r = b.dataset.r; if (!r) rroles.clear(); else rroles.has(r) ? rroles.delete(r) : rroles.add(r); fill(); };
  rq.oninput = fill;
  ROSTER[side] = {mark, del: delOne};
  fs.onchange = () => { fill(); saveArmy(); }; fill(); document.addEventListener("rorchange", fill);
  // Protection de l'arrière (tireurs, artillerie) : réglage manuel ou automatique selon la composition
  $$(".bonbox", el).insertAdjacentHTML("beforebegin", `<div class="prot"><label class="sl ck"><input type="checkbox" id="pr${side}" checked><span title="Chaque unité adverse au contact n'attaque qu'UNE de vos unités : d'abord votre ligne de front, puis vos tireurs, puis votre artillerie, seulement quand la couche précédente est détruite ou que sa surface de contact (largeur du front, rangs) est saturée. Décochée : les coups sont répartis au prorata des hommes de chaque unité.">Priorité de cible : mêlée, puis tireurs, puis artillerie</span></label>
    <div class="ph"><small id="pr${side}h"></small></div></div>`);
  $$(".advbox", el).insertAdjacentHTML("beforebegin", `<div class="lordbox"><div class="lbl-row"><div class="lbl">Seigneur (effets par défaut)</div><label class="lv50-chk" title="Appliquer automatiquement les compétences optimales de ce seigneur au niveau 50"><input type="checkbox" class="lv50"> Niv. 50</label></div><div class="lpick" role="group" aria-label="Seigneur"></div><ul class="lfxl"></ul></div>`);
  $$(".lpick", el).addEventListener("mouseover", e => { const t = e.target.closest(".rt"), box = $$(".lpick", el).nextElementSibling; if (t && box && box.classList.contains("rinfo")) box.textContent = t.dataset.tip; });
  $$(".lpick", el).onclick = e => { const b = e.target.closest("button[data-lv]"); if (!b) return; LORD[side].sel = b.dataset.lv; renderLordOptions(side); saveArmy(); scheduleAuto(); };
  $$(".lv50", el).onchange = e => { LORD[side].lv50 = e.target.checked; if (e.target.checked && window.loadSkills && !window.TWW3_SKILLS) { window.loadSkills().then(() => { renderLordList(side); scheduleAuto(); }); } renderLordList(side); saveArmy(); scheduleAuto(); };
  /* Conditions de bataille : n'activent QUE les bonus de stats conditionnels du seigneur et des compétences (« +X en attaque pendant une embuscade »…) ; le simulateur ne modélise pas la situation elle-même (embuscade, siège, terrain, nuit) */
  $$(".prot", el).insertAdjacentHTML("beforebegin", `<div class="ctxbox"><div class="lbl">Conditions de bataille (bonus conditionnels du seigneur)</div><p class="ctxnote">Ces cases n'activent que les <b>bonus de stats conditionnels du seigneur</b> et de ses compétences ; le simulateur ne modélise pas la situation elle-même (embuscade, siège, terrain, nuit : aucun effet sur le déroulement).</p><div class="ctxg">${CTX_BOX.map(([k, l]) => `<label class="chk"><input type="checkbox" data-c="${k}"> ${l}</label>`).join("")}
    <label class="lab"><select data-c="terrain">${Object.entries(CTX_TERRAIN).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label></div></div>`);
  const cb = $$(".ctxbox", el); cb.onchange = e => { const k = e.target.dataset.c; if (!k) return; CTX[side][k] = e.target.type === "checkbox" ? e.target.checked : e.target.value; markAdv(side); renderLordList("A"); renderLordList("B"); saveArmy(); scheduleAuto(); };
  fs.addEventListener("change", () => { renderLordOptions(side); updateSum(side, SUMV[side].n, SUMV[side].up); }); renderLordOptions(side);
  $$(`#pr${side}`, el).onchange = e => { BON[side].prot = e.target.checked ? 100 : 0; markAdv(side); scheduleAuto(); };
  $$(".bon", el).innerHTML = Object.entries(BONLAB).map(([k,l]) => `<label class="sl"><span>${l}</span><b id="b${side}${k}">0</b><input type="range" min="0" max="50" value="0" data-k="${k}"></label>`).join("");
  $$(".bon", el).oninput = e => { const k = e.target.dataset.k; BON[side][k] = +e.target.value; $("#b"+side+k).textContent = e.target.value; draw(side); };
  const mb = $$(".match", el), other = side === "A" ? "B" : "A";
  const actBar = document.createElement("div"); actBar.className = "army-act";
  mb.before(actBar); actBar.appendChild(mb);
  actBar.insertAdjacentHTML("beforeend", `<button type="button" class="acopy" title="Copier cette armée vers l'armée ${other} (match miroir)">Copier → ${other}</button><button type="button" class="aclr" title="Retirer toutes les unités de cette armée">Vider</button>${side === "B" ? `<button type="button" class="acnt" title="Chercher la meilleure composition de la faction de l'armée A pour battre cette armée B">🎯 Trouver un contre</button>` : ""}`);
  mb.onclick = () => { const target = ARMY[other].reduce((a,e) => a + upk(other,e)*e.count, 0), cur = ARMY[side].reduce((a,e) => a + upk(side,e)*e.count, 0);
    if (!cur || !target) return; const f = target/cur; ARMY[side].forEach(e => e.count = Math.max(1, Math.round(e.count*f))); capArmy(side); draw(side); };
  $$(".aclr", actBar).onclick = () => { if (!ARMY[side].length) return; ARMY[side] = []; draw(side); };
  if (side === "B") $$(".acnt", actBar).onclick = () => {
    if (!ARMY.B.length) { $("#result").innerHTML = '<div class="res">Ajoute au moins une unité dans l\'armée B pour chercher un contre.</div>'; return; }
    if (window.startCounterSearch) window.startCounterSearch(window.getBattleArmy("B"), scopeOf("A"));
  };
  $$(".acopy", actBar).onclick = () => {
    const oEl = document.querySelector(`.army[data-side=${other}]`), oFs = oEl.querySelector(".fac");
    setFac(oFs, fs.value); oFs.dispatchEvent(new Event("change"));
    ARMY[other] = ARMY[side].map(e => ({u: e.u, count: e.count}));
    LORD[other] = {sel: LORD[side].sel, lv50: LORD[side].lv50};
    CTX[other] = {...CTX[side]};
    BON[other] = {...BON[side]};
    oEl.querySelectorAll(".bon input").forEach(i => { i.value = BON[other][i.dataset.k] || 0; $("#b" + other + i.dataset.k).textContent = i.value; });
    oEl.querySelector(`#pr${other}`).checked = BON[other].prot > 0;
    oEl.querySelectorAll(".ctxbox [data-c]").forEach(i => { const v = CTX[other][i.dataset.c]; if (i.type === "checkbox") i.checked = !!v; else i.value = v || ""; });
    renderLordOptions(other); draw(other);
  };
  draw(side);
});
/* Bouton d'inversion A ↔ B dans la barre de paramètres */
{ const simBtn = $("#sim"); if (simBtn && !$("#bswap")) {
  simBtn.insertAdjacentHTML("beforebegin", `<button type="button" id="bswap" class="bswap" title="Inverser l'armée A et l'armée B (factions, unités, seigneurs, bonus, stratégies)">⇄ A ↔ B</button>`);
  $("#bswap").onclick = () => {
    const fA = scopeOf("A"), fB = scopeOf("B"), uA = ARMY.A, uB = ARMY.B, lA = {...LORD.A}, lB = {...LORD.B}, cA = {...CTX.A}, cB = {...CTX.B}, bA = {...BON.A}, bB = {...BON.B};
    const hA = $("#holdA").value, hB = $("#holdB").value;
    const apply = (sd, f, u, l, c, b) => {
      const el = document.querySelector(`.army[data-side=${sd}]`), fs = el.querySelector(".fac");
      setFac(fs, f); fs.dispatchEvent(new Event("change"));
      ARMY[sd] = u; LORD[sd] = l; CTX[sd] = c; BON[sd] = b;
      el.querySelectorAll(".bon input").forEach(i => { i.value = b[i.dataset.k] || 0; $("#b" + sd + i.dataset.k).textContent = i.value; });
      el.querySelector(`#pr${sd}`).checked = b.prot > 0;
      el.querySelectorAll(".ctxbox [data-c]").forEach(i => { const v = c[i.dataset.c]; if (i.type === "checkbox") i.checked = !!v; else i.value = v || ""; });
      renderLordOptions(sd);
    };
    $("#holdA").value = hB; $("#holdB").value = hA;
    apply("A", fB, uB, lB, cB, bB); apply("B", fA, uA, lA, cA, bA);
    draw("A"); draw("B");
  };
} }
/* Accès lecture à une armée du Combat (utilisé par le mode Contre-armée de comps.js) */
window.getBattleArmy = side => {
  applyMods();
  const fac = scopeOf(side), cost = ARMY[side].reduce((s, e) => s + upk(side, e) * e.count, 0);
  const name = fac === ALL ? "Toutes les factions" : isMulti(fac) ? "Sélection" : isRace(fac) ? D.cultures[cultOf(fac)] : (D.factions[fac] || fac);
  return {fac, name, cost, lord: {...LORD[side]}, bon: {...BON[side]}, units: ARMY[side].map(e => ({id: e.u.id, count: e.count, mods: e.mods ? {...e.mods} : undefined}))};
};
/* Bandeau « Armées de ma sauvegarde » (si un .save contenant des armées a été importé) */
{ const tabB = document.getElementById("tab-battle"), svBar = document.createElement("div");
  svBar.id = "bsvbar"; svBar.className = "svbar"; svBar.hidden = true;
  if (tabB) tabB.insertBefore(svBar, tabB.firstChild);
  function drawSaveBar() {
    const v = typeof PROFILE !== "undefined" && PROFILE.sv, list = (v && v.armies) || [];
    if (!list.length) { svBar.hidden = true; return; }
    svBar.hidden = false;
    svBar.innerHTML = `<span class="svb-t">Armées de « ${htmlEsc(v.name || "Ma sauvegarde")} » :</span>` + list.map((a, i) => {
      const tot = a.units.reduce((s, [, n]) => s + n, 0), ld = a.units.find(([id]) => UNIT[id] && UNIT[id].role === "lord");
      const nm = a.name || (ld && UNIT[ld[0]] ? UNIT[ld[0]].name : `Armée ${i + 1}`);
      return `<span class="svb-it"><b>${htmlEsc(nm)}</b> <small>(${tot})</small><button type="button" data-bsva="A:${i}" title="Charger cette armée de sauvegarde en Armée A">→ A</button><button type="button" data-bsva="B:${i}" title="Charger cette armée de sauvegarde en Armée B">→ B</button></span>`;
    }).join("");
  }
  svBar.addEventListener("click", e => {
    const b = e.target.closest("[data-bsva]"); if (!b || !PROFILE.sv || !PROFILE.sv.armies) return;
    const [sd, idx] = b.dataset.bsva.split(":"), a = PROFILE.sv.armies[+idx];
    if (a) window.loadBattleArmy(sd, PROFILE.sv.fac, a.units, null, false);
  });
  document.addEventListener("savechange", drawSaveBar);
  setTimeout(drawSaveBar, 0);
}
/* Helper partagé pour charger une armée (depuis Compositions, Classement Elo, sauvegarde…) */
window.loadBattleArmy = (side, facKey, pairs, lordSel, lv50) => {
  const el = document.querySelector(`.army[data-side=${side}]`), s = el && el.querySelector(".fac");
  if (!el || !s) return;
  if (facKey && okFacKey(facKey)) { setFac(s, facKey); s.dispatchEvent(new Event("change")); }
  ARMY[side] = (pairs || []).filter(([id, n]) => UNIT[id] && n > 0).map(([id, n]) => ({u: UNIT[id], count: Math.max(1, Math.round(n))}));
  capArmy(side);
  if (lordSel !== undefined && lordSel !== null) LORD[side].sel = lordSel;
  else {
    const lu = ARMY[side].find(e => e.u.role === "lord"), st = lu && Object.keys(FX.lords).find(k => FX.lords[k].unit === lu.u.id);
    LORD[side].sel = st || "auto";
  }
  if (lv50 !== undefined) LORD[side].lv50 = !!lv50;
  if (LORD[side].lv50 && window.loadSkills && !window.TWW3_SKILLS) window.loadSkills().then(() => { renderLordList(side); scheduleAuto(); });
  draw(side); renderLordOptions(side);
};
/* « Réglages avancés » (replié par défaut) : le titre signale qu'au moins un réglage diffère du défaut (condition ou terrain, priorité de cible décochée, bonus) */
function markAdv(side) {
  const on = Object.values(CTX[side] || {}).some(Boolean) || !BON[side].prot || Object.keys(BONLAB).some(k => BON[side][k] > 0);
  $$(`.army[data-side=${side}] .advmod`).hidden = !on;
}
function draw(side) {
  markAdv(side);
  const el = $$(`.army[data-side=${side}]`), a = ARMY[side];
  $$(".list", el).innerHTML = a.map((e,i) => `<div class="it"><span class="nm">${portrait(e.u,"s")}<span>${roricon(e.u)}${e.u.name} ${gtier(e.u)}<br><small>${ROLES[e.u.role]||e.u.role}</small></span></span>
    <input type="number" min="1" max="${MAX_ARMY - (countOf(side) - e.count)}" value="${e.count}" data-i="${i}"><span class="up" title="Coût de recrutement par unité">${Math.round(upk(side,e))} or<br><small>= ${fmt(upk(side,e)*e.count)}</small></span><button type="button" class="rinf-l" data-id="${htmlEsc(e.u.id)}" title="Voir la fiche de l'unité">i</button><button class="x" data-i="${i}">✕</button></div>`).join("") || "<small>Ajoute des unités ci-dessus.</small>";
  const nU = a.reduce((s,e) => s+e.count, 0), up = a.reduce((s,e) => s+upk(side,e)*e.count, 0), c = a.reduce((s,e) => s+e.u.upkeep*e.count, 0);
  $$(".tot", el).innerHTML = `<b>${nU}</b> unité(s)/${MAX_ARMY}${nU>=MAX_ARMY?' <span style="color:#ff9272">limite atteinte</span>':""} · coût de recrutement <b class="up">${fmt(up)} or</b> · entretien (info) <b>${fmt(c)}</b>`;
  $$(".list", el).querySelectorAll("input").forEach(i => i.onchange = () => { const e = ARMY[side][+i.dataset.i]; e.count = clamp(Math.floor(+i.value) || 1, 1, MAX_ARMY - (countOf(side) - e.count)); draw(side); });
  updateSum(side, nU, up); { const br = document.querySelector("#bstick .bres"); if (br) br.classList.add("stale"); }   // armée modifiée depuis la dernière simulation : verdict grisé
  renderLordList(side); if (ROSTER[side]) ROSTER[side].mark();
  const {f, b} = frontBack(side), h = $(`#pr${side}h`); if (h) h.textContent = `Écran : ${f} unité(s) de ligne pour ${b} de tir/artillerie`;
  $$(".list", el).querySelectorAll(".x").forEach(b => b.onclick = () => { ARMY[side].splice(+b.dataset.i, 1); draw(side); });
  $$(".list", el).querySelectorAll(".nm").forEach((n, i) => { n.title = "Cliquer pour retirer un exemplaire"; n.style.cursor = "pointer"; n.onclick = () => ROSTER[side].del(ARMY[side][i].u); });   // comme dans le jeu : recliquer sur l'unité de l'armée en retire une
  renderLordList("A"); renderLordList("B");   // les races adverses changent avec l'armée d'en face : les effets conditionnels actifs aussi
  saveArmy(); scheduleAuto();
}
(() => { // restauration des armées, factions et seigneurs
  if (SAVED_ARMY) for (const side of ["A","B"]) { const x = SAVED_ARMY[side]; if (!x) continue;
    const el = document.querySelector(`.army[data-side=${side}]`), fs = el.querySelector(".fac");
    if (x.f && okFacKey(x.f)) { setFac(fs, x.f); fs.dispatchEvent(new Event("change")); }
    ARMY[side] = (x.u || []).map(([id, c]) => UNIT[id] ? {u: UNIT[id], count: Math.max(1, +c || 1)} : null).filter(Boolean); capArmy(side);
    LORD[side].sel = x.lord || "auto"; LORD[side].lv50 = !!x.lv50; CTX[side] = x.ctx || {}; renderLordOptions(side);
    el.querySelectorAll(".ctxbox [data-c]").forEach(i => { const v = CTX[side][i.dataset.c]; if (i.type === "checkbox") i.checked = !!v; else i.value = v || ""; }); draw(side); }
  armyReady = true; saveArmy();
  if ((LORD.A.lv50 || LORD.B.lv50) && window.loadSkills && !window.TWW3_SKILLS) window.loadSkills().then(() => { renderLordList("A"); renderLordList("B"); scheduleAuto(); });
  const tab = PREF.get("tab", "tier"), tb = document.querySelector(`#nav [data-tab=${tab}]`); if (tab !== "tier" && tb) tb.click();   // onglet actif mémorisé
})();
/* Simulation : « ▶ Simuler » défile jusqu'au résultat ; en mode « Auto » (case à côté du bouton) elle se relance toute seule à chaque modification (armées, seigneurs, réglages), SANS défiler. */
$("#sim").onclick = () => runSim(true);
var AUTO_T = 0;   // var + function : appelées par draw() dès l'initialisation, avant cette ligne
function scheduleAuto() { clearTimeout(AUTO_T); const c = document.getElementById("autosim"); if (c && c.checked && armyReady) AUTO_T = setTimeout(() => runSim(false), 350); }
function runSim(scroll) {
  if (!ARMY.A.length || !ARMY.B.length) { if (scroll) $("#result").innerHTML = '<div class="res">Ajoute au moins une unité de chaque côté.</div>'; return; }
  const opts = {dist: +$("#dist").value || 0, acc: clamp(+$("#acc").value, 5, 100)/100, hold: {A: holdOf($("#holdA").value), B: holdOf($("#holdB").value)}};
  const r = simulate(null, opts), eq = equalK(opts);
  const win = r.sA > r.sB ? "A" : r.sB > r.sA ? "B" : null;
  const kill = (s, o) => r.tot[o] - (s === "A" ? r.sB : r.sA); // coût adverse détruit
  const rdA = kill("A","B")/r.tot.A, rdB = kill("B","A")/r.tot.B, eff = r.tot.B/(eq.k*r.tot.A);
  const effTxt = eq.edge === "high" ? "&lt; 1/40" : eq.edge === "low" ? "&gt; 40" : (eff >= 1 ? `A ×${eff.toFixed(2)}` : `B ×${(1/eff).toFixed(2)}`);
  const pct = (v, t) => t ? Math.round(v/t*100) : 0;
  const bc = battleChart(r);
  /* MVP par camp : unité ayant détruit la plus grande valeur adverse (puis meilleur rendement) */
  const mvpOf = s => { const list = r.S[s].filter(x => x.valOut > 0); if (!list.length) return null; return list.reduce((b, x) => x.valOut > b.valOut || (x.valOut === b.valOut && (x.valOut / (x.up || 1)) > (b.valOut / (b.up || 1))) ? x : b); };
  const mvp = {A: mvpOf("A"), B: mvpOf("B")};
  const mvpTxt = s => { const x = mvp[s]; if (!x) return `${s} —`; const rd = x.up > 0 ? x.valOut / x.up : 0; return `${s} : ${htmlEsc(x.u.name)} (${fmt(x.valOut)} or · ×${rd.toFixed(2)})`; };
  const rows = ["A","B"].flatMap(s => r.S[s].map(x => {
    const rd = x.up > 0 ? x.valOut / x.up : 0, isMvp = mvp[s] === x;
    const rdCls = rd >= 1.1 ? "rd-hi" : rd < 0.7 ? "rd-lo" : "";
    const tcTip = Number.isFinite(x.tC) ? `Contact mêlée à ${Math.round(x.tC)} s` : "Hors mêlée (à distance)";
    return `<tr class="brow-u${isMvp ? " mvp-row" : ""}" data-id="${htmlEsc(x.u.id)}" tabindex="0"><td>${s}</td><td>${htmlEsc(x.u.name)}${x.cnt > 1 ? ` <small>×${Math.round(x.cnt * 100) / 100}</small>` : ""}${isMvp ? ` <span class="mvp-tag" title="Meilleure valeur adverse détruite dans son armée">★ MVP</span>` : ""}</td><td>${fmt(x.cnt*x.u.men*(x.pool/x.pool0))} / ${fmt(x.cnt*x.u.men)}</td><td>${pct(x.pool,x.pool0)} %</td><td title="${tcTip}">${x.routed ? "en déroute" : x.out ? "détruite" : "debout"}</td><td>${fmt(x.dmgOut)}</td><td>${fmt(x.valOut)} or</td><td class="${rdCls}">×${rd.toFixed(2)}</td><td>${fmt(x.up)}</td></tr>`;
  })).join("");
  $("#result").innerHTML = `<div class="res"><div class="verdict ${win||""}">${win ? `Victoire de l'armée ${win}` : "Match nul"} <small style="font-weight:400;color:var(--m)">— après ${r.time} s (contact à ${Math.round(r.T0)} s)</small></div>
   <small style="color:var(--m)">${r.impasse ? "Impasse : aucune des deux armées n'a intérêt à attaquer (les deux tiennent leur position) ; résultat affiché = bataille forcée au contact, sans charge. " : ""}Choix retenus : armée A ${CHOICE_TXT[r.choice.A]}${r.auto.A ? " (auto)" : ""}, armée B ${CHOICE_TXT[r.choice.B]}${r.auto.B ? " (auto)" : ""}.${modesTxt(r)}</small>
   <div class="kpis"><div class="kpi"><small>Coût survivant A</small><b>${fmt(r.sA)} / ${fmt(r.tot.A)} or</b></div><div class="kpi"><small>Coût survivant B</small><b>${fmt(r.sB)} / ${fmt(r.tot.B)} or</b></div>
   <div class="kpi"><small>Rendement : coût adverse détruit ÷ coût propre</small><b>A ${rdA.toFixed(2)} · B ${rdB.toFixed(2)}</b></div>
   <div class="kpi"><small>Armée la plus efficace par or dépensé</small><b>${effTxt}</b></div>
   <div class="kpi kpi-mvp"><small>★ MVP (valeur adverse détruite)</small><b>${mvpTxt("A")}</b><small>${mvpTxt("B")}</small></div></div>
   <small style="color:var(--m)">Efficacité : l'armée A devrait être multipliée par ×${eq.k.toFixed(2)} (coût ${fmt(eq.k*r.tot.A)} or) pour faire jeu égal avec B (${fmt(r.tot.B)} or).</small>
   ${!BON.A.prot || !BON.B.prot ? `<small style="color:var(--m)">Priorité de cible désactivée pour ${["A", "B"].filter(x => !BON[x].prot).join(" et ")} (coups répartis au prorata des hommes).</small>` : ""}
   ${["A","B"].some(s => effectsOf(s).eff.some(e => !e.cond)) ? `<small style="color:var(--m)">Effets par défaut du seigneur appliqués : ${["A","B"].map(s => { const {st, eff} = effectsOf(s), n = eff.filter(e => !e.cond).length; return `${s} ${st && n ? lordLabel(st) + " (" + n + " effet" + (n > 1 ? "s" : "") + ")" : "aucun"}`; }).join(" · ")}.</small>` : ""}
   ${bc.html}
   <table><tr><th>Camp</th><th>Unité</th><th>Hommes</th><th>PV restants</th><th>État</th><th title="Total des PV infligés à l'adversaire">Dégâts</th><th title="Part du coût de recrutement adverse détruite par cette unité">Valeur détruite</th><th title="Valeur adverse détruite ÷ coût de cette unité (≥ 1 = rentabilisée)">Rendement</th><th>Coût</th></tr>${rows}</table></div>`;
  bc.init($("#result .bchart"));
  /* Verdict dans la barre ancrée (cliquable) et défilement jusqu'au résultat : on lance depuis le haut et on arrive sur le détail */
  const bres = document.querySelector("#bstick .bres");
  if (bres) { bres.hidden = false; bres.className = `bres ${win || ""}`; bres.innerHTML = `<b>${win ? `Victoire de l'armée ${win}` : "Match nul"}</b><span>après ${r.time} s · A ${fmt(r.sA)} / ${fmt(r.tot.A)} or · B ${fmt(r.sB)} / ${fmt(r.tot.B)} or</span><em>voir le détail ↓</em>`; }
  { const bar = document.getElementById("bstick"); if (bar) document.documentElement.style.setProperty("--bh", bar.offsetHeight + "px"); }   // la barre vient de grandir (verdict) : marge à jour AVANT de défiler
  if (scroll) $("#result").scrollIntoView({behavior: "smooth", block: "start"});
}
/* Frise du combat : coût survivant de chaque armée seconde par seconde (courbes A bleu / B orange). Le curseur (souris ou doigt) lit la seconde survolée : coût de chaque armée et, pour la courbe LA PLUS PROCHE
   du pointeur, la composition de l'armée à cet instant (coût et part restante de chaque unité, hommes debout, unités détruites ou en déroute). Valeurs reconstruites depuis les PV de chaque unité à chaque
   seconde (S[].hist) et la seconde de sortie du combat (S[].outT) : leur somme redonne exactement la courbe de coût survivant du simulateur. */
function battleChart(r) {
  const T = Math.max(1, r.time), W = 1000, H = 260, my = Math.max(r.tot.A, r.tot.B) || 1;
  const poolAt = (x, t) => t <= 0 ? x.pool0 : x.hist[Math.min(t - 1, x.hist.length - 1)];
  const alive = (x, t) => !(x.outT >= 0 && t > x.outT);
  const val = (x, t) => alive(x, t) ? x.up * poolAt(x, t) / x.pool0 : 0;
  const tot = {A: [], B: []}; for (const s of ["A", "B"]) for (let t = 0; t <= T; t++) tot[s].push(r.S[s].reduce((a, x) => a + val(x, t), 0));
  const X = t => (t / T * W).toFixed(1), Y = v => (H - 6 - v / my * (H - 12)).toFixed(1), step = Math.max(1, Math.ceil(T / 400));
  const ts = []; for (let t = 0; t <= T; t += step) ts.push(t); if (ts[ts.length - 1] !== T) ts.push(T);
  const COL = {A: "#6aa9ff", B: "#ff8a6a"};
  const lines = ["A", "B"].map(s => `<polyline class="bl ${s}" fill="none" stroke="${COL[s]}" stroke-width="2.5" vector-effect="non-scaling-stroke" points="${ts.map(t => `${X(t)},${Y(tot[s][t])}`).join(" ")}"/>`).join("");
  const tick = T <= 40 ? 5 : T <= 90 ? 10 : T <= 200 ? 20 : T <= 450 ? 50 : 100, ticks = []; for (let t = 0; t <= T; t += tick) ticks.push(t);
  const html = `<div class="bchart" tabindex="0" aria-label="Frise du combat : survolez ou déplacez le curseur pour lire chaque seconde"><div class="bpanels"><div class="bpanel" data-p="tot"><b class="bt">Coût survivant · armée A (bleu) et armée B (orange)</b><span class="by">${fmt(my)} or</span>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${ticks.map(t => `<line x1="${X(t)}" x2="${X(t)}" y1="0" y2="${H}" class="bg"/>`).join("")}${lines}</svg><i class="bdot A"></i><i class="bdot B"></i></div>
    <div class="bcur"></div><div class="btip"></div></div><div class="bax">${ticks.map(t => `<span style="left:${t / T * 100}%">${t} s</span>`).join("")}</div><small class="bhint">Survolez une courbe (ou touchez-la) : la composition de l'armée la plus proche du pointeur s'affiche pour la seconde lue.</small></div>`;
  const init = root => {
    if (!root) return; const area = root.querySelector(".bpanels"), cur = root.querySelector(".bcur"), tip = root.querySelector(".btip"), dots = {A: root.querySelector(".bdot.A"), B: root.querySelector(".bdot.B")};
    const compo = (s, t) => r.S[s].map(x => { const v = val(x, t), f = alive(x, t) ? poolAt(x, t) / x.pool0 : 0, men = x.cnt * x.u.men * f, state = !alive(x, t) ? (x.routed ? " · en déroute" : " · détruite") : (t >= r.T0 && t < x.tC) ? (x.isBk ? " · à distance" : " · approche") : "";
      return {v, html: `<div class="br"><span>${htmlEsc(x.u.name)}${x.cnt > 1 ? ` ×${Math.round(x.cnt * 100) / 100}` : ""}${state}</span><b>${fmt(v)} or</b><em>${Math.round(f * 100)} % · ${fmt(men)} h.</em></div>`}; }).sort((a, b) => b.v - a.v).map(o => o.html).join("");
    const show = e => { const rc = area.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientX - rc.left) / rc.width)), t = Math.round(f * T), yPx = e.clientY - rc.top;
      const py = s => (+Y(tot[s][t]) / H) * rc.height, near = Math.abs(py("A") - yPx) <= Math.abs(py("B") - yPx) ? "A" : "B";   // courbe la plus proche du pointeur
      const head = `<div class="bh">${t} s${t < r.T0 ? " · approche" : ""}</div>`;
      const line = s => `<div class="br tt ${s}${s === near ? " near" : ""}"><span>Armée ${s}</span><b>${fmt(tot[s][t])} / ${fmt(r.tot[s])} or</b><em>${Math.round(tot[s][t] / (r.tot[s] || 1) * 100)} % · ${r.S[s].filter(x => alive(x, t)).length} / ${r.S[s].length} unités</em></div>`;
      tip.innerHTML = head + line("A") + line("B") + `<div class="bsub ${near}">Composition de l'armée ${near}</div>` + compo(near, t);
      for (const s of ["A", "B"]) { dots[s].style.left = f * 100 + "%"; dots[s].style.top = py(s) + "px"; dots[s].style.display = "block"; dots[s].classList.toggle("near", s === near); }
      cur.style.left = f * 100 + "%"; cur.style.display = tip.style.display = "block";
      const tw = tip.offsetWidth; tip.style.left = (f > 0.55 ? Math.max(4, f * rc.width - tw - 14) : Math.min(rc.width - tw - 4, f * rc.width + 14)) + "px"; tip.style.top = Math.max(0, Math.min(yPx - 10, rc.height - tip.offsetHeight)) + "px"; };
    const hide = () => { cur.style.display = tip.style.display = "none"; dots.A.style.display = dots.B.style.display = "none"; };
    area.addEventListener("pointermove", show); area.addEventListener("pointerdown", show); area.addEventListener("pointerleave", hide);
  };
  return {html, init};
}
/* Barre ANCRÉE en haut de l'onglet : faction, effectif et coût de chaque armée, et toute la barre de simulation (distance, précision, stratégies, ▶ Simuler) : on règle et on lance sans remonter.
   Sur un écran étroit, seule une barre compacte (récapitulatifs + ▶ Simuler) reste ancrée ; les réglages restent sous les armées. */
(() => {
  const tab = document.getElementById("tab-battle"), params = document.getElementById("bparams"), result = document.getElementById("result"), bar = document.createElement("div");
  bar.id = "bstick"; bar.innerHTML = `<div class="bsum" data-side="A"></div><div class="bmid"><button type="button" class="bsim" title="Lancer la simulation">▶ Simuler</button><label class="bauto" title="Relancer la simulation automatiquement à chaque modification (sans défiler)"><input type="checkbox"> Auto</label></div><div class="bsum" data-side="B"></div><button type="button" class="bres" hidden title="Aller au résultat détaillé"></button>`;
  tab.insertBefore(bar, document.getElementById("armies"));
  bar.querySelector(".bsim").onclick = () => document.getElementById("sim").click();
  bar.querySelector(".bres").onclick = () => result.scrollIntoView({behavior: "smooth", block: "start"});
  new ResizeObserver(() => document.documentElement.style.setProperty("--bh", bar.offsetHeight + "px")).observe(bar);   // hauteur de la barre : marge de défilement du résultat
  const mid = bar.querySelector(".bmid"), mq = matchMedia("(min-width: 1280px)");
  const place = () => { if (mq.matches) mid.appendChild(params); else tab.insertBefore(params, result); };
  mq.addEventListener("change", place); place();
  updateSum("A", SUMV.A.n, SUMV.A.up); updateSum("B", SUMV.B.n, SUMV.B.up);
  /* Option « Auto » : deux cases synchronisées (barre complète / barre compacte), mémorisée ; un réglage de la barre relance aussi la simulation */
  const autoA = document.getElementById("autosim"), autoB = bar.querySelector(".bauto input");
  autoA.checked = autoB.checked = !!PREF.get("autosim", false);
  const setAuto = v => { autoA.checked = autoB.checked = v; PREF.set("autosim", v); if (v) scheduleAuto(); };
  autoA.onchange = () => setAuto(autoA.checked); autoB.onchange = () => setAuto(autoB.checked);
  params.addEventListener("input", scheduleAuto); params.addEventListener("change", e => { if (e.target !== autoA) scheduleAuto(); });
  /* Pas de doublon : quand le récapitulatif du résultat est à l'écran, le verdict n'est pas répété dans la barre */
  const bres = bar.querySelector(".bres");
  new IntersectionObserver(es => { bres.classList.toggle("seen", es.some(e => e.isIntersecting)); }, {rootMargin: "-140px 0px 0px 0px", threshold: 0}).observe(result);
})();
