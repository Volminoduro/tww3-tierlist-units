"use strict";
/* Le simulateur lui-même est dans sim.js (partagé avec les calculs de duels en Node) ; ce fichier ne contient que l'interface. */
const {SIM, isLarge, isInf, isBack} = TWW3Sim;
const MAX_ARMY = 20; // limite du jeu : 20 unités par armée
const clamp = (v,a,b) => Math.min(b, Math.max(a, v));
const UNIT = UNIT_BY_ID;   // table identifiant -> unité (util.js)
const ARMY = {A:[], B:[]}, BON = {A:{arm:0,dmg:0,hp:0,mor:0,up:0,prot:0}, B:{arm:0,dmg:0,hp:0,mor:0,up:0,prot:0}};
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
const simulate = (_, opts) => { applyMods(); return TWW3Sim.resolve(ARMY, BON, opts); };
const equalK = opts => { applyMods(); return TWW3Sim.equalK(ARMY, BON, opts); };

/* ---------- Effets par défaut du seigneur et de son trait ----------
   Données : data/effects.js (tools/effects_extract.py). « Auto » = seigneur de départ de la faction. Seuls les effets de STATS d'unités
   non conditionnels sont appliqués ; les effets de campagne (entretien, mouvement…) n'ont pas d'effet en bataille et sont ignorés. */
const FX = window.TWW3_EFFECTS || {leaders: {}, lords: {}};
const LORD = {A: {sel: "auto"}, B: {sel: "auto"}};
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
const saveArmy = () => { if (!armyReady) return; const o = {}; for (const s of ["A","B"]) { const el = document.querySelector(`.army[data-side=${s}]`); o[s] = {f: el.querySelector(".fac").value, lord: LORD[s].sel, ctx: CTX[s], u: ARMY[s].map(e => [e.u.id, e.count])}; } PREF.set("army", o); };
const STAT_LABEL = {ma: "Attaque", md: "Défense", arm: "Armure", ld: "Moral", charge: "Charge", ws: "Force d'arme", ms: "Force de tir", spd: "Vitesse", hp: "PV", ammo: "Munitions", range: "Portée", vig: "Perte de vigueur", pv: "Vigueur parfaite"};
const scopeOf = side => document.querySelector(`.army[data-side=${side}] .fac`).value;
const lordLabel = st => { const l = FX.lords[st], u = l && UNIT[l.unit]; return u ? u.name : st.replace(/^wh\d*_[a-z0-9]+_[a-z]{3}_/, "").replace(/_/g, " "); };
const autoLord = sc => { if (sc === ALL) return null; const f = isRace(sc) ? mainFacOf(cultOf(sc)) : sc; return (FX.leaders[f] || [])[0] || null; };
const lordChoices = sc => Object.keys(FX.lords).filter(st => { if (sc === ALL) return true; const u = UNIT[FX.lords[st].unit]; return u ? inScope(u, sc) : Object.values(FX.leaders).some(l => l.includes(st)); })
  .sort((a, b) => lordLabel(a).localeCompare(lordLabel(b), "fr"));
function effectsOf(side) {
  const L = LORD[side], sc = scopeOf(side), st = L.sel === "auto" ? autoLord(sc) : L.sel === "none" ? null : L.sel, lord = st ? FX.lords[st] : null;
  return {st, lord, eff: lord ? lord.effects.filter(e => e.stat) : []};
}
const effHits = (e, u, lord) => e.units == null || (e.units === "lord" ? !!lord && u.id === lord.unit : e.units.includes(u.id));
function applyMods() { // calcule e.mods de chaque unité des armées (lus par sim.js)
  for (const side of ["A", "B"]) {
    const {st, lord, eff} = effectsOf(side), tags = ctxTags(side), inProf = PROFILE.on && !!st && PROFILE.st === st;   // même seigneur que le profil de campagne : ses effets sont déjà dans les stats (profile.js)
    const act = eff.filter(e => !e.cond).map(e => ({x: e, prof: inProf})), on = eff.filter(e => condOn(e, tags)).map(e => ({x: e, prof: false}));
    const sk = inProf ? (PROFILE.condEff || []).filter(e => condOn(e, tags)).map(e => ({x: e, prof: false})) : [];          // effets conditionnels des compétences du profil
    ARMY[side].forEach(e => { const m = {};
      if (e.u._lm && lord && e.u.id === lord.unit && !e.u._pm) { e.mods = m; return; }                 // ce seigneur est au niveau PvP : ses compétences (dont celles de départ) sont déjà dans ses stats (lordmax.js)
      for (const {x, prof} of act.concat(on, sk)) { if (!effHits(x, e.u, lord) || (prof && e.u._pm)) continue;
        addEffect(m, x, e.u); }   // stat « en points » mais effet en % : converti (util.js)
      e.mods = m; });
  }
}
function renderLordOptions(side) { // liste des seigneurs de la race / faction choisie
  const el = document.querySelector(`.army[data-side=${side}]`), sel = el.querySelector(".lsel"), sc = scopeOf(side), auto = autoLord(sc), cur = LORD[side].sel;
  sel.innerHTML = `<option value="auto">Auto — ${auto ? lordLabel(auto) : "aucun seigneur de départ connu"}</option><option value="none">Aucun seigneur</option>` +
    lordChoices(sc).map(st => `<option value="${st}">${lordLabel(st)}</option>`).join("");
  sel.value = [...sel.options].some(o => o.value === cur) ? cur : "auto"; LORD[side].sel = sel.value;
  renderLordList(side);
}
function renderLordList(side) {
  const el = document.querySelector(`.army[data-side=${side}]`), ul = el.querySelector(".lfxl"), {st, lord, eff} = effectsOf(side), army = ARMY[side];
  if (!ul) return;                                                  // appelée aussi pendant l'initialisation, avant la création de la boîte du seigneur
  if (!st) { ul.innerHTML = "<li class='none'>Aucun seigneur : aucun effet appliqué.</li>"; return; }
  const inProf = PROFILE.on && PROFILE.st === st;
  const act = eff.filter(e => !e.cond), cond = eff.filter(e => e.cond), tags = ctxTags(side);
  const tgt = e => { if (e.units === "lord") return "le seigneur seul"; if (e.units == null) return "toutes les unités";
    const m = e.label.match(/ for (.+)$/); return `pour ${m ? m[1] : "certaines unités"} (${e.units.length} type${e.units.length > 1 ? "s" : ""})`; };
  const line = e => { const on = army.some(a => effHits(e, a.u, lord));
    return `<li class="${on ? "" : "off"}" title="${e.label} (${e.src})">${STAT_LABEL[e.stat]} ${e.v > 0 ? "+" : ""}${e.v}${e.pct ? " %" : ""} — ${tgt(e)}${on ? "" : " (aucune unité de l'armée concernée)"}</li>`; };
  ul.innerHTML = (inProf ? "<li class='none'>Seigneur de « Ma campagne » : ses effets sont déjà dans les stats des unités.</li>" : "") + (act.length ? act.map(line).join("") : `<li class='none'>${lordLabel(st)} : aucun effet de stats par défaut (ses effets de départ sont surtout des effets de campagne).</li>`) +
    (cond.length ? cond.map(e => { const k = condOn(e, tags); return `<li class="${k ? "" : "off"}" title="${e.label} (${e.src})">${STAT_LABEL[e.stat]} ${e.v > 0 ? "+" : ""}${e.v}${e.pct ? " %" : ""} — ${tgt(e)} <i>si ${condTxt(e) || "condition inconnue"}</i>${k ? " : <b>actif</b>" : ""}</li>`; }).join("") : "");
}

/* ---------- UI ---------- */
const $$ = (s, r=document) => r.querySelector(s);
const ROLE_ORDER = ["lord", "hero", "inf_melee", "inf_ranged", "cav_melee", "cav_ranged", "monster", "beast", "chariot", "artillery"], ROSTER = {};   // ordre des catégories dans la grille ; ROSTER[camp].mark() met à jour les badges d'effectif
const unitsOf = f => D.units.filter(u => inScope(u, f)).sort((a,b) => a.name.localeCompare(b.name));
document.querySelectorAll("#nav button").forEach(b => b.onclick = () => {
  PREF.set("tab", b.dataset.tab);
  document.querySelectorAll("#nav button").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll("[id^=tab-]").forEach(e => e.hidden = e.id !== "tab-" + b.dataset.tab);
  $("#detail").hidden = true; }); // la fiche d'unité appartient à l'onglet Tier list
$("#bhow").innerHTML = "<b>Repris du jeu :</b> chance de toucher = 35 + attaque − défense (bornée 8–90 %) ; jet d'armure uniforme entre 0 et la valeur d'armure (plafond 100) qui réduit les dégâts de base, pas les perforants ; bonus contre grands/infanterie répartis entre base et perforants ; cadence d'attaque de l'arme ; munitions. <b>Approximé :</b> engagement (60 % des hommes au contact, 100 % pour monstres), élan de charge (+ attaque et dégâts, décroissant sur 13 s, pour le camp qui avance ; un camp « tient sa position » ne charge pas ; la défense contre la charge, la réflexion et « Ogre Charge » sont reprises ; impact de la charge selon la masse et la vitesse, avec pénétration des rangs, échelle calibrée à vue ; tireurs : « garde ses distances » modélisé simplement, les rangs arrière tirent encore au contact), précision des tirs (réglable), vitesse convertie en m/s (×0,2), cibles réparties au prorata des effectifs adverses (pas de ciblage ni de flanquement), <b>front de combat</b> (le nombre d'attaquants qui peuvent engager une unité est plafonné à 4 fois la largeur de son front, hommes ÷ rangs : une horde n'attaque plus avec tous ses hommes à la fois), <b>protection de l'arrière</b> (réglable ou « Auto » : tant que la ligne de front tient, la mêlée adverse n'atteint tireurs et artillerie qu'à (1 − protection) ; « Auto » = 80 % si au moins autant d'unités de ligne que d'unités de tir), <b>armée limitée à 20 unités</b>, <b>effets par défaut du seigneur</b> (menu « Seigneur » : « Auto » = seigneur de départ de la faction ; seuls les effets de stats d'unités non conditionnels sont appliqués, les effets de campagne, conditionnels, de compétences à choisir, de technologies, de bâtiments ou d'objets ne le sont pas), moral = déroute quand les pertes dépassent 15 % + 0,6 × moral. Résultat déterministe (valeurs attendues) : il sert à comparer des compositions, pas à prédire une bataille précise. Les unités doivent venir de ton export de données.";
document.querySelectorAll(".army").forEach(el => {
  const side = el.dataset.side, fs = $$(".fac", el);
  initPicker(fs, side === "A" ? "wh_main_emp_empire" : "wh_main_chs_chaos");
  /* Sélection des unités : grille d'icônes de TOUTES les unités de la faction (comme l'écran d'armée du jeu), groupées par catégorie. Clic : ajouter un exemplaire ; clic droit, Maj + clic, bouton « − » ou touche
     Suppr : en retirer un ; le badge « ×n » donne l'effectif dans l'armée. Filtres : catégories et recherche par nom. */
  const rost = $$(".roster", el); let rroles = new Set();
  rost.innerHTML = `<div class="rbar"><input type="search" class="rq" placeholder="Rechercher une unité…" aria-label="Rechercher une unité"><small class="rhint">Clic : ajouter · clic droit, Maj + clic ou « − » : retirer</small></div><div class="rchips"></div><div class="rgrid" role="group" aria-label="Unités disponibles"></div>`;
  const rq = $$(".rq", rost), rchips = $$(".rchips", rost), rgrid = $$(".rgrid", rost);
  const tip = u => `${u.name} — ${ROLES[u.role] || u.role} · ${Math.round(u.cost)} or${u.tier > 0 ? ` · tier ${u.tier}` : ""}${u.ror ? " · bataillon de renom" : ""}`;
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
      return `<div class="rh">${ROLES[r]} <small>${us.length}</small></div>` + us.map(u => `<button type="button" class="rt${u.ror ? " ror" : ""}" data-ru="${u.id}" title="${htmlEsc(tip(u))}" aria-label="${htmlEsc(tip(u))}" aria-pressed="false">${portrait(u, "tile")}<i class="rc">${Math.round(u.cost)}</i><b class="rn"></b><span class="rm" title="Retirer un exemplaire">−</span></button>`).join(""); }).join("")
      || `<p class="rnone">Aucune unité ne correspond.</p>`;
    mark(); };
  rgrid.onclick = e => { const t = e.target.closest(".rt"); if (!t) return; const u = UNIT[t.dataset.ru]; (e.target.closest(".rm") || e.shiftKey) ? delOne(u) : addOne(u); };
  rgrid.oncontextmenu = e => { const t = e.target.closest(".rt"); if (!t) return; e.preventDefault(); delOne(UNIT[t.dataset.ru]); };
  rgrid.onkeydown = e => { const t = e.target.closest && e.target.closest(".rt"); if (t && (e.key === "Delete" || e.key === "Backspace" || e.key === "-")) { e.preventDefault(); delOne(UNIT[t.dataset.ru]); } };
  rchips.onclick = e => { const b = e.target.closest("button[data-r]"); if (!b) return; const r = b.dataset.r; if (!r) rroles.clear(); else rroles.has(r) ? rroles.delete(r) : rroles.add(r); fill(); };
  rq.oninput = fill;
  ROSTER[side] = {mark, del: delOne};
  fs.onchange = () => { fill(); saveArmy(); }; fill(); document.addEventListener("rorchange", fill);
  // Protection de l'arrière (tireurs, artillerie) : réglage manuel ou automatique selon la composition
  $$("details", el).insertAdjacentHTML("beforebegin", `<div class="prot"><label class="sl"><span title="Part des coups de mêlée adverses détournés de vos tireurs/artillerie vers votre ligne de front, tant qu'elle tient">Protection de l'arrière (%)</span><b id="pr${side}v">0</b><input type="range" id="pr${side}" min="0" max="100" value="0"></label>
    <div class="ph"><small id="pr${side}h"></small><button class="auto" type="button">Auto</button></div></div>`);
  $$(".prot", el).insertAdjacentHTML("beforebegin", `<div class="lordbox"><label class="lab"><span>Seigneur (effets par défaut)</span><select class="lsel"></select></label><ul class="lfxl"></ul></div>`);
  $$(".lsel", el).onchange = e => { LORD[side].sel = e.target.value; renderLordList(side); saveArmy(); };
  $$(".lordbox", el).insertAdjacentHTML("afterend", `<details class="ctxbox"><summary>Conditions de bataille (effets conditionnels)</summary><div class="ctxg">${CTX_BOX.map(([k, l]) => `<label class="chk"><input type="checkbox" data-c="${k}"> ${l}</label>`).join("")}
    <label class="lab"><select data-c="terrain">${Object.entries(CTX_TERRAIN).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label></div></details>`);
  const cb = $$(".ctxbox", el); cb.onchange = e => { const k = e.target.dataset.c; if (!k) return; CTX[side][k] = e.target.type === "checkbox" ? e.target.checked : e.target.value; renderLordList("A"); renderLordList("B"); saveArmy(); };
  fs.addEventListener("change", () => renderLordOptions(side)); renderLordOptions(side);
  $$(`#pr${side}`, el).oninput = e => { BON[side].prot = +e.target.value; $(`#pr${side}v`).textContent = e.target.value; };
  $$(".auto", el).onclick = () => { const {f, b} = frontBack(side), v = b ? Math.round(80 * Math.min(1, f / b)) : 0;
    BON[side].prot = v; $(`#pr${side}`).value = v; $(`#pr${side}v`).textContent = v; };
  $$(".bon", el).innerHTML = Object.entries(BONLAB).map(([k,l]) => `<label class="sl"><span>${l}</span><b id="b${side}${k}">0</b><input type="range" min="0" max="50" value="0" data-k="${k}"></label>`).join("");
  $$(".bon", el).oninput = e => { const k = e.target.dataset.k; BON[side][k] = +e.target.value; $("#b"+side+k).textContent = e.target.value; draw(side); };
  $$(".match", el).onclick = () => { const o = side === "A" ? "B" : "A", target = ARMY[o].reduce((a,e) => a + upk(o,e)*e.count, 0), cur = ARMY[side].reduce((a,e) => a + upk(side,e)*e.count, 0);
    if (!cur || !target) return; const f = target/cur; ARMY[side].forEach(e => e.count = Math.max(1, Math.round(e.count*f))); capArmy(side); draw(side); };
  draw(side);
});
function draw(side) {
  const el = $$(`.army[data-side=${side}]`), a = ARMY[side];
  $$(".list", el).innerHTML = a.map((e,i) => `<div class="it"><span class="nm">${portrait(e.u,"s")}<span>${roricon(e.u)}${e.u.name} ${gtier(e.u)}<br><small>${ROLES[e.u.role]||e.u.role}</small></span></span>
    <input type="number" min="1" max="${MAX_ARMY - (countOf(side) - e.count)}" value="${e.count}" data-i="${i}"><span class="up" title="Coût de recrutement par unité">${Math.round(upk(side,e))} or<br><small>= ${fmt(upk(side,e)*e.count)}</small></span><button class="x" data-i="${i}">✕</button></div>`).join("") || "<small>Ajoute des unités ci-dessus.</small>";
  const nU = a.reduce((s,e) => s+e.count, 0), up = a.reduce((s,e) => s+upk(side,e)*e.count, 0), c = a.reduce((s,e) => s+e.u.upkeep*e.count, 0);
  $$(".tot", el).innerHTML = `<b>${nU}</b> unité(s)/${MAX_ARMY}${nU>=MAX_ARMY?' <span style="color:#ff9272">limite atteinte</span>':""} · coût de recrutement <b class="up">${fmt(up)} or</b> · entretien (info) <b>${fmt(c)}</b>`;
  $$(".list", el).querySelectorAll("input").forEach(i => i.onchange = () => { const e = ARMY[side][+i.dataset.i]; e.count = clamp(Math.floor(+i.value) || 1, 1, MAX_ARMY - (countOf(side) - e.count)); draw(side); });
  renderLordList(side); if (ROSTER[side]) ROSTER[side].mark();
  const {f, b} = frontBack(side), h = $(`#pr${side}h`); if (h) h.textContent = `Écran : ${f} unité(s) de ligne pour ${b} de tir/artillerie`;
  $$(".list", el).querySelectorAll(".x").forEach(b => b.onclick = () => { ARMY[side].splice(+b.dataset.i, 1); draw(side); });
  $$(".list", el).querySelectorAll(".nm").forEach((n, i) => { n.title = "Cliquer pour retirer un exemplaire"; n.style.cursor = "pointer"; n.onclick = () => ROSTER[side].del(ARMY[side][i].u); });   // comme dans le jeu : recliquer sur l'unité de l'armée en retire une
  renderLordList("A"); renderLordList("B");   // les races adverses changent avec l'armée d'en face : les effets conditionnels actifs aussi
  saveArmy();
}
(() => { // restauration des armées, factions et seigneurs
  if (SAVED_ARMY) for (const side of ["A","B"]) { const x = SAVED_ARMY[side]; if (!x) continue;
    const el = document.querySelector(`.army[data-side=${side}]`), fs = el.querySelector(".fac");
    if (x.f && (x.f === ALL || D.factions[x.f])) { fs.value = x.f; fs.dispatchEvent(new Event("change")); }
    ARMY[side] = (x.u || []).map(([id, c]) => UNIT[id] ? {u: UNIT[id], count: Math.max(1, +c || 1)} : null).filter(Boolean); capArmy(side);
    LORD[side].sel = x.lord || "auto"; CTX[side] = x.ctx || {};
    el.querySelectorAll(".ctxbox [data-c]").forEach(i => { const v = CTX[side][i.dataset.c]; if (i.type === "checkbox") i.checked = !!v; else i.value = v || ""; }); draw(side); }
  armyReady = true; saveArmy();
  const tab = PREF.get("tab", "tier"), tb = document.querySelector(`#nav [data-tab=${tab}]`); if (tab !== "tier" && tb) tb.click();   // onglet actif mémorisé
})();
$("#sim").onclick = () => {
  if (!ARMY.A.length || !ARMY.B.length) { $("#result").innerHTML = '<div class="res">Ajoute au moins une unité de chaque côté.</div>'; return; }
  const opts = {dist: +$("#dist").value || 0, acc: clamp(+$("#acc").value, 5, 100)/100, hold: {A: holdOf($("#holdA").value), B: holdOf($("#holdB").value)}};
  const r = simulate(null, opts), eq = equalK(opts);
  const win = r.sA > r.sB ? "A" : r.sB > r.sA ? "B" : null;
  const kill = (s, o) => r.tot[o] - (s === "A" ? r.sB : r.sA); // coût adverse détruit
  const rdA = kill("A","B")/r.tot.A, rdB = kill("B","A")/r.tot.B, eff = r.tot.B/(eq.k*r.tot.A);
  const effTxt = eq.edge === "high" ? "&lt; 1/40" : eq.edge === "low" ? "&gt; 40" : (eff >= 1 ? `A ×${eff.toFixed(2)}` : `B ×${(1/eff).toFixed(2)}`);
  const pct = (v, t) => t ? Math.round(v/t*100) : 0;
  const svg = (() => { const W = 600, H = 150, mx = r.time || 1, my = Math.max(r.tot.A, r.tot.B) || 1;
    const line = (i, col) => `<polyline fill="none" stroke="${col}" stroke-width="2" points="${r.timeline.map(p => `${p[0]/mx*W},${H-8-p[i]/my*(H-16)}`).join(" ")}"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${line(1,"#6aa9ff")}${line(2,"#ff8a6a")}</svg>`; })();
  const rows = ["A","B"].flatMap(s => r.S[s].map(x => `<tr><td>${s}</td><td>${x.u.name}</td><td>${fmt(x.cnt*x.u.men*(x.pool/x.pool0))} / ${fmt(x.cnt*x.u.men)}</td><td>${pct(x.pool,x.pool0)} %</td><td>${x.routed ? "en déroute" : x.out ? "détruite" : "debout"}</td><td>${fmt(x.up)}</td></tr>`)).join("");
  $("#result").innerHTML = `<div class="res"><div class="verdict ${win||""}">${win ? `Victoire de l'armée ${win}` : "Match nul"} <small style="font-weight:400;color:var(--m)">— après ${r.time} s (contact à ${Math.round(r.T0)} s)</small></div>
   <small style="color:var(--m)">${r.impasse ? "Impasse : aucune des deux armées n'a intérêt à attaquer (les deux tiennent leur position) ; résultat affiché = bataille forcée au contact, sans charge. " : ""}Choix retenus : armée A ${CHOICE_TXT[r.choice.A]}${r.auto.A ? " (auto)" : ""}, armée B ${CHOICE_TXT[r.choice.B]}${r.auto.B ? " (auto)" : ""}.</small>
   <div class="kpis"><div class="kpi"><small>Coût survivant A</small><b>${fmt(r.sA)} / ${fmt(r.tot.A)} or</b></div><div class="kpi"><small>Coût survivant B</small><b>${fmt(r.sB)} / ${fmt(r.tot.B)} or</b></div>
   <div class="kpi"><small>Rendement : coût adverse détruit ÷ coût propre</small><b>A ${rdA.toFixed(2)} · B ${rdB.toFixed(2)}</b></div>
   <div class="kpi"><small>Armée la plus efficace par or dépensé</small><b>${effTxt}</b></div></div>
   <small style="color:var(--m)">Efficacité : l'armée A devrait être multipliée par ×${eq.k.toFixed(2)} (coût ${fmt(eq.k*r.tot.A)} or) pour faire jeu égal avec B (${fmt(r.tot.B)} or).</small>
   ${BON.A.prot || BON.B.prot ? `<small style="color:var(--m)">Protection de l'arrière : A ${BON.A.prot} % · B ${BON.B.prot} %.</small>` : ""}
   ${["A","B"].some(s => effectsOf(s).eff.some(e => !e.cond)) ? `<small style="color:var(--m)">Effets par défaut du seigneur appliqués : ${["A","B"].map(s => { const {st, eff} = effectsOf(s), n = eff.filter(e => !e.cond).length; return `${s} ${st && n ? lordLabel(st) + " (" + n + " effet" + (n > 1 ? "s" : "") + ")" : "aucun"}`; }).join(" · ")}.</small>` : ""}
   ${svg}<small style="color:var(--m)">Coût restant au combat : A en bleu, B en orange (0 → ${r.time} s).</small>
   <table><tr><th>Camp</th><th>Unité</th><th>Hommes</th><th>PV restants</th><th>État</th><th>Coût</th></tr>${rows}</table></div>`;
};
