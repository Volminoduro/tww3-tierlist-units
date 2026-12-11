"use strict";
/* Emblèmes de rôle (SVG originaux) + portraits optionnels extraits du jeu (img/units/<id>.webp, repli .png, listés dans data/icons.js). */
const ROLE_ICON = {
  inf_melee: '<path d="M24 5 38 10v13c0 9-6 16-14 20C16 39 10 32 10 23V10z"/><path d="M24 13v22M18 20h12"/>',
  inf_ranged: '<path d="M17 7c19 8 19 26 0 34M17 7v34"/><path d="M8 24h31M39 24l-6-4v8z"/>',
  cav_melee: '<path d="M13 41h22v-5c0-7 3-12-1-19l4-6-7-2-3-4-2 4c-8 2-13 9-11 18l5-2c0 4-3 8-6 10z"/><circle cx="29" cy="15" r="1"/>',
  cav_ranged: '<path d="M12 41h20v-5c0-7 3-10-1-17l3-5-6-2-3-4-2 4c-8 2-11 8-9 16l5-2c0 4-3 8-7 10z"/><path d="M36 10c6 6 6 16 0 22M36 10v22M30 21h14"/>',
  monster: '<path d="M11 6c0 9 4 11 7 14M37 6c0 9-4 11-7 14"/><path d="M15 20h18l2 10-7 11h-8L13 30z"/><path d="M19 28l3 2M29 28l-3 2M21 36h6"/>',
  chariot: '<circle cx="22" cy="29" r="12"/><circle cx="22" cy="29" r="3"/><path d="M22 17v24M10 29h24M13.5 20.5l17 17M30.5 20.5l-17 17"/><path d="M34 29h9M6 12h20"/>',
  artillery: '<path d="M7 27 33 14l5 9L12 35z"/><circle cx="17" cy="37" r="6"/><circle cx="17" cy="37" r="1.5"/><path d="M38 18l5-3M40 24l4-1"/>',
  beast: '<ellipse cx="24" cy="32" rx="9" ry="7"/><circle cx="12" cy="23" r="3.5"/><circle cx="20" cy="15" r="3.5"/><circle cx="30" cy="15" r="3.5"/><circle cx="38" cy="23" r="3.5"/>',
  lord: '<path d="M8 35 11 15l9 9 4-14 4 14 9-9 3 20z"/><path d="M9 40h30"/>',
  hero: '<path d="M24 5l5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1z"/>',
  _: '<path d="M24 6 42 24 24 42 6 24z"/><path d="M24 14 34 24 24 34 14 24z"/>',
};
/* Petite icône de catégorie (puces de filtre) : même tracé que l'emblème de rôle */
/* Icônes des grandes catégories du jeu (onglets de recrutement, table ui_unit_group_parents ; img/cats/, copiées par tools/copy_icons.py),
   utilisées à la place du tracé pour les puces de catégorie ; le tracé reste en secours (et pour « Toutes »). */
const ROLE_GAME = {lord: "commander", hero: "hero", inf_melee: "infantry_sword", inf_ranged: "missile_infantry_bow", cav_melee: "cavalry",
  cav_ranged: "missile_cavalry_bow", chariot: "chariot", artillery: "artillery_field_gun", monster: "monstrous_infantry", beast: "war_beast"};
const roleIc = r => ROLE_GAME[r] ? `<img class="ri rig" src="img/cats/${ROLE_GAME[r]}.png" alt="" onerror="this.replaceWith(document.createRange().createContextualFragment(roleSvg('${r}')))">` : roleSvg(r);
const roleSvg = r => `<svg class="ri" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${r ? (ROLE_ICON[r] || ROLE_ICON._) : '<rect x="8" y="8" width="13" height="13" rx="2"/><rect x="27" y="8" width="13" height="13" rx="2"/><rect x="8" y="27" width="13" height="13" rx="2"/><rect x="27" y="27" width="13" height="13" rx="2"/>'}</svg>`;
const ICON_SET = new Set(window.TWW3_ICONS || []), FLAG_SET = new Set(window.TWW3_FLAGS || []);
/* Tier de l'unité DANS LE JEU (colonne « tier » de main_units, 1 à 5) : indicatif, distinct du tier S→F calculé par le site. 0 = non applicable (seigneurs, héros, unités sans tier) : rien n'est affiché. */
/* Icône du jeu seule (img/tiers/unit_tier_N.png, ui/skins/default de ui2.pack) ; le texte « Tier jeu N » est dans l'infobulle et
   l'étiquette d'accessibilité, et revient à la place de l'icône si l'image manque. */
function gtier(u) {
  if (!(u && u.tier > 0)) return "";
  const t = `Tier jeu ${u.tier}`;
  return `<i class="gt gto" title="${t} : tier de l'unité dans le jeu (indicatif) ; distinct du tier S–F du site" aria-label="${t}"><img class="gti" src="img/tiers/unit_tier_${u.tier}.png" alt="" onerror="this.parentNode.classList.remove('gto');this.replaceWith(this.parentNode.getAttribute('aria-label'))"></i>`;
}
/* Bataillon de renom (unité à part dans le jeu, recrutée sur condition) : laurier doré, cadre et bandeau dorés repris du style « Regiment of Renown » du jeu */
const ROR_SVG = '<svg class="rori" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5V8.5"/><path d="M12 5l1.3 2.6 2.9.4-2.1 2 .5 2.9L12 11.5 9.4 12.9l.5-2.9-2.1-2 2.9-.4z" fill="currentColor" stroke="none"/><path d="M8.5 20c-3.5-1-5.5-4-5.5-8M15.5 20c3.5-1 5.5-4 5.5-8"/><path d="M5 15.5l-2-1.2M5.8 11.5L3.7 10.5M7.6 8L5.8 6.6M19 15.5l2-1.2M18.2 11.5l2.1-1M16.4 8l1.8-1.4"/></svg>';
/* Icône d'effet « bataillon de renom » du jeu (img/stats/icon_effect_ror.png) ; le laurier dessiné revient si l'image manque */
const ROR_IC = `<img class="rori rorg" src="img/stats/icon_effect_ror.png" alt="" onerror="this.outerHTML=ROR_SVG">`;
function rortag(u) { return u && u.ror ? `<i class="rortag" title="Bataillon de renom : unité à part, recrutée sous condition (campagne)">${ROR_IC}Bataillon de renom</i>` : ""; }
function roricon(u) { return u && u.ror ? `<span class="rormark" title="Bataillon de renom">${ROR_IC}</span>` : ""; }
/* Portrait à utiliser pour une unité : le sien s'il existe, sinon celui du même personnage sans la monture ou la variante (ex. wh3_dlc29_vmp_cha_neferata_zombie_dragon -> …_neferata), sinon celui d'une unité de même nom de base. */
const _ICON_MEMO = {};
/* Variantes de magie (Ombres, Mort…) sans portrait propre dans les packs fournis : on réutilise celui du même personnage dans l'autre voie ; capitaines, généraux et mages de Tilée / Estalie / Princes Frontaliers : leur carte de jeu est celle de l'Empire. */
const ICON_ALIAS = {"wh3_dlc27_chs_cha_sorcerer_lord_shadows_msla": "wh3_dlc27_chs_cha_sorcerer_lord_slaanesh_msla_chaos_steed", "wh3_dlc27_chs_cha_sorcerer_lord_shadows_msla_chaos_steed": "wh3_dlc27_chs_cha_sorcerer_lord_slaanesh_msla_chaos_steed", "wh3_dlc27_chs_cha_sorcerer_lord_shadows_msla_daemonic_steed": "wh3_dlc27_chs_cha_sorcerer_lord_slaanesh_msla_chaos_steed", "wh3_dlc27_chs_cha_sorcerer_lord_shadows_msla_warshrine": "wh3_dlc27_chs_cha_sorcerer_lord_slaanesh_msla_chaos_steed", "wh3_dlc27_chs_cha_sorcerer_lord_slaanesh_msla": "wh3_dlc27_chs_cha_sorcerer_lord_slaanesh_msla_chaos_steed", "wh3_dlc27_chs_cha_sorcerer_lord_slaanesh_msla_warshrine": "wh3_dlc27_chs_cha_sorcerer_lord_slaanesh_msla_chaos_steed", "wh3_dlc27_sla_cha_alluress_shadow_daemonic_steed": "wh3_main_sla_cha_alluress_slaanesh_0", "wh3_main_sla_cha_alluress_shadow_0": "wh3_main_sla_cha_alluress_slaanesh_0", "wh3_main_sla_cha_alluress_shadow_1": "wh3_main_sla_cha_alluress_slaanesh_0", "wh3_main_sla_cha_alluress_shadow_2": "wh3_main_sla_cha_alluress_slaanesh_0", "wh3_main_sla_cha_alluress_shadow_3": "wh3_main_sla_cha_alluress_slaanesh_0", "wh3_main_nur_cha_exalted_great_unclean_one_death_0": "wh3_main_nur_cha_exalted_great_unclean_one_nurgle_0", "wh3_main_nur_cha_herald_of_nurgle_death_0": "wh3_main_nur_cha_herald_of_nurgle_nurgle_0", "wh3_main_nur_cha_herald_of_nurgle_death_1": "wh3_main_nur_cha_herald_of_nurgle_nurgle_0", "wh3_main_nur_cha_herald_of_nurgle_death_2": "wh3_main_nur_cha_herald_of_nurgle_nurgle_0", "wh3_main_sla_cha_exalted_keeper_of_secrets_shadow_0": "wh3_main_sla_cha_exalted_keeper_of_secrets_slaanesh_0", "wh_main_teb_cha_captain_0": "wh_main_emp_cha_captain_0", "wh_main_teb_cha_general_0": "wh_main_emp_cha_general_0", "wh_main_teb_cha_captain_1": "wh_main_emp_cha_captain_1", "wh_main_teb_cha_general_1": "wh_main_emp_cha_general_1", "wh_main_teb_cha_captain_2": "wh_main_emp_cha_captain_2", "wh_main_teb_cha_general_2": "wh_main_emp_cha_general_2", "wh_main_teb_cha_wizard_0": "wh_main_emp_cha_wizard_fire_0", "wh_main_teb_cha_wizard_1": "wh_main_emp_cha_wizard_fire_1"};
function iconId(u) {
  if (!u) return null;
  if (ICON_SET.has(u.id)) return u.id;
  if (ICON_ALIAS[u.id]) return ICON_ALIAS[u.id];
  if (u.id in _ICON_MEMO) return _ICON_MEMO[u.id];
  let found = null; const t = u.id.split("_");
  for (let n = t.length - 1; n >= 4 && !found; n--) {                      // on retire des mots de la fin de la clé : …_neferata_zombie_dragon -> …_neferata_zombie -> …_neferata
    const pre = t.slice(0, n).join("_");
    found = [pre, pre + "_0", pre + "_1"].find(k => ICON_SET.has(k)) || null;
  }
  if (!found) {                                                            // même nom de base (avant la parenthèse de variante) et même race : une autre version du personnage
    const nb = u.name.replace(/ \(.*$/, ""), key = x => (x.cultures || []).concat(x.groups || []).join("|");
    if (!_ICON_BY_NAME) { _ICON_BY_NAME = {}; for (const x of D.units) if (ICON_SET.has(x.id)) (_ICON_BY_NAME[x.name.replace(/ \(.*$/, "")] ??= []).push(x); }
    const c = (_ICON_BY_NAME[nb] || []).filter(x => key(x) === key(u) || x.role === u.role)[0];
    found = c ? c.id : null;
  }
  return _ICON_MEMO[u.id] = found;
}
let _ICON_BY_NAME = null;
function portrait(u, cls = "") {
  const svg = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ROLE_ICON[u.role] || ROLE_ICON._}</svg>`;
  const ic = iconId(u), img = ic ? `<img src="img/units/${ic}.webp" alt="" loading="lazy" onload="if(this.naturalWidth/this.naturalHeight>.8)this.classList.add('sq')" onerror="if(this.src.endsWith('.webp'))this.src=this.src.slice(0,-5)+'.png';else this.remove()">` : "";
  return `<span class="pt ${cls}${u.ror ? " ror" : ""}"${ic ? ` style="--pi:url('img/units/${ic}.webp')"` : ""}>${svg}${img}</span>`;
}

/* Images du jeu associées aux unités et aux races par tools/copy_icons.py (data/icons.js). Chaque image est retirée si elle manque. */
const CATS = window.TWW3_CATS || {}, INFO = window.TWW3_INFO || {}, MOUNTS = window.TWW3_MOUNTS || {}, RACE_SET = new Set(window.TWW3_RACES || []);
/* Icône de catégorie des cartes d'unité du jeu (lanciers, cavalerie de choc, monstre…) */
function catIc(u) { const c = u && CATS[u.id]; return c ? `<img class="cati" src="img/cats/${c}.png" alt="" onerror="this.remove()">` : ""; }
/* Icône de la monture (variantes montées des seigneurs et héros) */
function mountIc(u) { const m = u && MOUNTS[u.id]; return m ? `<img class="mnti" src="img/mounts/${m}.png" alt="" title="Monture" onerror="this.remove()">` : ""; }
/* Attributs d'attaque, avec les icônes de modificateurs du jeu : magique, enflammé, perforant (dégâts perforants ≥ dégâts de base), bonus contre l'infanterie / les grandes cibles */
function attrs(u) {
  if (!u) return "";
  const m = u.melee || {}, r = u.ranged || {}, a = [];
  const add = (ic, t) => a.push(`<i class="attr" title="${t}"><img src="img/stats/modifier_icon_${ic}.png" alt="" onerror="this.remove()">${t}</i>`);
  if (m.mg || r.mg) add("magical", "Attaques magiques");
  if (m.fl || r.fl) add("flaming", "Attaques enflammées");
  if (m.dmg > 0 && m.ap >= m.dmg) add("armour_piercing", "Perforant (mêlée)");
  if (r.dmg > 0 && r.ap >= r.dmg) add("armour_piercing_ranged", "Perforant (tir)");
  if (m.bvi > 0) add("bonus_vs_infantry", `Bonus contre l'infanterie (+${Math.round(m.bvi)})`);
  if (m.bvl > 0) add("bonus_vs_large", `Bonus contre les grandes cibles (+${Math.round(m.bvl)})`);
  return a.length ? `<div class="attrs">${a.join("")}</div>` : "";
}
/* Fiche d'unité : grande illustration du panneau d'information du jeu (ui/units/infopics, WebP avec repli PNG) si elle existe, sinon le portrait entier */
function fullPic(u) { const i = u && INFO[u.id]; return i ? `<span class="pt full info"><img src="img/info/${i}.webp" alt="" loading="lazy" onerror="if(this.src.endsWith('.webp'))this.src=this.src.slice(0,-5)+'.png';else this.remove()"></span>` : portrait(u, "full"); }

/* Capacités, sorts et attributs (data/abilities.js, produit par tools/abilities.py) : fichier lourd (~1,7 Mo), chargé seulement à la
   première ouverture d'une fiche. Son adresse versionnée (?v=) est dans <link id="abilsrc"> de index.html (tenue à jour par cache_bust.py). */
let _abilP = null;
function loadAbil() {
  if (window.TWW3_ABIL) return Promise.resolve();
  return _abilP ??= new Promise(done => {
    const l = document.getElementById("abilsrc"), s = document.createElement("script");
    s.src = l ? l.getAttribute("href") : "data/abilities.js"; s.onload = s.onerror = () => done(); document.head.appendChild(s);
  });
}
function abilItem(a, isAttr, extra = "") {
  const en = window.LANG === "en", n = (en ? a.ne : a.n) || a.ne || a.n, d = (en ? a.de : a.d) || a.de || a.d || "";
  const L = en ? {sp: "Spell", pa: "Passive", ac: "Active", cd: "cooldown", u: "uses"} : {sp: "Sort", pa: "Passif", ac: "Actif", cd: "recharge", u: "util."};   // ligne assemblée : écrite directement dans la langue
  const meta = isAttr ? [] : [a.sp ? `${L.sp}${a.mana ? ` · ${a.mana} mana` : ""}` : a.pa ? L.pa : L.ac,
    a.dur > 0 && !a.pa ? `${Math.round(a.dur)} s` : "", a.cd > 0 ? `${L.cd} ${Math.round(a.cd)} s` : "", a.uses > 0 ? `${a.uses} ${L.u}` : ""].filter(Boolean);
  const ic = a.ic ? `<img src="img/abilities/${a.ic}.png" alt="" loading="lazy" onerror="this.remove()">` : "";
  return `<div class="ab${a.sp ? " sp" : ""}${a.pa ? " pa" : ""}" title="${htmlEsc(d)}">${ic}<div><b>${htmlEsc(n)}</b>${meta.length ? `<small>${meta.join(" · ")}</small>` : ""}${d ? `<p>${htmlEsc(d)}</p>` : ""}${extra}</div></div>`;
}
/* Marques du Chaos : le texte du jeu dit seulement « points de vie augmentés, attaque réduite… ». Les tables n'ont pas de valeurs : la marque est
   déjà comprise dans les stats de l'unité. On montre donc l'écart avec la même unité sans marque (clé sans _mkho/_mnur/_msla/_mtze), et sinon
   l'écart le plus fréquent pour cette marque sur toutes les paires trouvées (« en général »). */
const MARK_RE = /_m(kho|nur|sla|tze)(?=_|$)/, markNorm = k => k.replace(/^wh\d?_(main|dlc\d+|pro\d+|twa\d+)_/, "").replace(/_0$/, "");
const MARK_F = [["hp", "PV", u => u.hp, 1], ["ma", "attaque de mêlée", u => u.ma], ["md", "défense de mêlée", u => u.md], ["armour", "armure", u => u.armour], ["ld", "commandement", u => u.ld],
  ["charge", "charge", u => u.charge], ["speed", "vitesse", u => u.speed, 1], ["dmg", "dégâts de mêlée", u => u.melee && u.melee.dmg, 1], ["ap", "dégâts perforants", u => u.melee && u.melee.ap, 1],
  ["rph", "résistance physique", u => u.res && u.res.ph], ["rma", "résistance aux sorts", u => u.res && u.res.ma], ["rmi", "résistance aux projectiles", u => u.res && u.res.mi], ["rall", "résistance (tout)", u => u.res && u.res.all]];
const MARK_EN = {PV: "HP", "attaque de mêlée": "melee attack", "défense de mêlée": "melee defence", armure: "armour", commandement: "leadership", charge: "charge bonus", vitesse: "speed", "dégâts de mêlée": "melee damage", "dégâts perforants": "AP damage", "résistance physique": "physical resistance", "résistance aux sorts": "spell resistance", "résistance aux projectiles": "missile resistance", "résistance (tout)": "ward save"};
let MARK_IDX = null;
const markBase = u => { if (!MARK_IDX) { MARK_IDX = {}; D.units.forEach(x => { if (!MARK_RE.test(x.id)) (MARK_IDX[markNorm(x.id)] ??= []).push(x); }); }
  const k = markNorm(u.id); return MARK_RE.test(k) ? (MARK_IDX[k.replace(MARK_RE, "")] || [])[0] || null : null; };
const markDiff = (u, b) => MARK_F.map(([k, l, g, pc]) => { const x = g(u), y = g(b); if (x == null || y == null || x === y || (pc && !y)) return null;
  return [k, l, pc ? Math.round((x / y - 1) * 100) : Math.round((x - y) * 10) / 10, pc]; }).filter(d => d && d[2]);
let MARK_TYP = null;
const markTypical = mk => { if (!MARK_TYP) { MARK_TYP = {}; const A = window.TWW3_ABIL, cnt = {};
    D.units.forEach(u => { const m = (A.ua[u.id] || []).find(a => /^mark_/.test(a)), b = m && markBase(u); if (!b) return; const c = cnt[m] ??= {n: 0, d: {}}; c.n++;
      const ds = markDiff(u, b); MARK_F.forEach(([k]) => { const d = ds.find(x => x[0] === k), v = d ? d[2] : 0; (c.d[k] ??= {})[v] = (c.d[k][v] || 0) + 1; }); });
    for (const [m, c] of Object.entries(cnt)) MARK_TYP[m] = c.n < 3 ? [] : MARK_F.map(([k, l, , pc]) => { const [v, n] = Object.entries(c.d[k] || {}).sort((a, b) => b[1] - a[1])[0] || [0, 0];
      return +v && n * 2 > c.n ? [k, l, +v, pc] : null; }).filter(Boolean); }
  return MARK_TYP[mk] || []; };
function markNote(u, mk) {
  if (!/^mark_/.test(mk)) return "";
  const en = window.LANG === "en", b = markBase(u), ds = b ? markDiff(u, b) : markTypical(mk); if (!ds.length) return "";
  const txt = ds.map(([, l, v, pc]) => `${en ? MARK_EN[l] || l : l} ${v > 0 ? "+" : "−"}${Math.abs(v)}${pc ? " %" : ""}`).join(", ");
  const who = b ? (en ? `Compared with ${b.nameEn || b.name} (no mark)` : `Par rapport à ${b.name} (sans marque)`) : (en ? "Usually" : "En général");
  return `<p class="mk"><b>${htmlEsc(who)} :</b> ${htmlEsc(txt)}</p>`;
}
/* Passifs (tools/passives.py) : la carte de jeu n'affiche pas leurs bonus (Frénésie +10 d'attaque…) ; la fiche indique donc seulement ce qu'ils font. Ils sont appliqués par le simulateur (duels, calcul d'armée) avec leurs conditions :
   permanents dès le départ, à intensité (temps en mêlée, victimes, dégâts subis…) au fil du combat, auras sur une part des alliés / ennemis. Les stats affichées sont celles de la carte du jeu. */
const PAS_ST = {stat_melee_attack: "attaque de mêlée", stat_melee_defence: "défense de mêlée", stat_morale: "commandement", stat_melee_damage_base: "dégâts de mêlée", stat_melee_damage_ap: "dégâts perforants de mêlée", scalar_speed: "vitesse",
  stat_charge_bonus: "bonus de charge", stat_armour: "armure", stat_resistance_all: "résistance (tout)", stat_resistance_physical: "résistance physique", stat_resistance_magic: "résistance magique", stat_resistance_missile: "résistance aux projectiles",
  stat_resistance_flame: "résistance au feu", stat_weakness_flame: "faiblesse au feu", stat_reloading: "rechargement", stat_accuracy: "précision", scalar_missile_damage_base: "dégâts de tir", scalar_missile_damage_ap: "perforants de tir",
  scalar_missile_range: "portée", stat_damage_reflection: "réflexion des dégâts", stat_mass: "masse", scalar_charge_speed: "vitesse de charge", stat_healing_power: "soins", scalar_spell_mastery: "maîtrise des sorts"};
const PAS_SRC = {time_in_melee: "temps au contact", kills_made: "victimes faites", damage_taken: "dégâts subis", nearby_all_deaths: "morts alentour", nearby_enemy_deaths: "morts ennemies alentour", harmony: "harmonie", all_wom_spent: "vents de magie dépensés", enemies_in_range: "ennemis proches", allies_in_range: "alliés proches", enemy_in_range_low_morale: "ennemis proches au moral bas"};
function passiveNote(u) {
  if (!u.pas || !u.pas.length) return "";
  const A = window.TWW3_ABIL, en = window.LANG === "en", r1 = v => Math.round(v * 10) / 10, seen = new Set(), rows = [];
  for (const p of u.pas) {
    const k = p.k + "|" + p.t; if (seen.has(k)) continue; seen.add(k);
    const a = A && A.ab[p.k], nm = a ? (en ? a.ne || a.n : a.n) : p.k;
    const effs = p.e.map(([st, v, how]) => `${PAS_ST[st] || st} ${how === "a" ? (v > 0 ? "+" : "") + r1(v) : "×" + r1(v)}`).join(", ");
    const tg = p.t === "s" ? "" : p.t.includes("e") ? " · ennemis proches" : p.t === "sf" ? " · soi et alliés proches" : " · alliés proches";
    const cond = (p.i ? ` · croît avec : ${PAS_SRC[p.i[0]] || p.i[0]} (max ${r1(p.i[2])})` : "") + (p.c ? " · conditionnel" : "");
    rows.push(`<li><b>${htmlEsc(nm)}</b> : ${htmlEsc(effs)}<small>${tg}${cond}</small></li>`);
  }
  return `<h4>Passifs</h4><p class="dn">La carte du jeu n'affiche pas ces bonus ; ils sont pris en compte par le simulateur (duels et calcul d'armée), pas dans les stats ci-dessus.</p><ul class="pasl">${rows.join("")}</ul>`;
}
function abilHTML(u) {
  const A = window.TWW3_ABIL; if (!A) return `<p class="abmsg">Capacités indisponibles.</p>`;
  const list = (ks, isAttr) => (ks || []).filter(k => (isAttr ? A.at : A.ab)[k]).map(k => abilItem((isAttr ? A.at : A.ab)[k], isAttr, isAttr ? markNote(u, k) : "")).join("");
  const base = list(A.u[u.id]), sk = list(A.sk[u.id]), at = list(A.ua[u.id], true);
  return passiveNote(u) + (base ? `<h4>Capacités</h4><div class="abl">${base}</div>` : "")
    + (sk ? `<h4>Sorts et capacités par compétences</h4><div class="abl">${sk}</div>` : "")
    + (at ? `<h4>Attributs</h4><div class="abl at">${at}</div>` : "") || `<p class="abmsg">Aucune capacité.</p>`;
}
/* Bloc de la fiche : rendu vide puis rempli une fois les données chargées (si la fiche montre encore la même unité). */
function abilBlock(u) { return `<details class="more abil" data-u="${u.id}"><summary>Capacités, sorts et attributs</summary><div class="abc">${window.TWW3_ABIL ? abilHTML(u) : `<p class="abmsg">Chargement…</p>`}</div></details>`; }
function fillAbil(root, u) {
  loadAbil().then(() => { const el = root.querySelector(`details.abil[data-u="${u.id}"] .abc`); if (el) el.innerHTML = abilHTML(u); });
}

/* Emblème de faction : drapeau extrait du jeu (img/factions/<clé>.png) ou écusson avec initiales. */
const _crestMemo = new Map();   // le même écusson revient des milliers de fois dans la tier list : chaîne construite une seule fois
function crest(key, cls = "", labelOverride = "") {
  const mk = key + "|" + cls + "|" + labelOverride, hit = _crestMemo.get(mk); if (hit !== undefined) return hit;
  const name = (labelOverride || D.factions[key] || key).replace(/^(the|les?|la) /i, ""), ini = key === ALL ? "✦" : name.split(/[\s'’-]+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("");
  const svg = `<svg viewBox="0 0 48 56" aria-hidden="true"><path d="M24 3 43 9v20c0 12-8 20-19 24C13 49 5 41 5 29V9z"/><text x="24" y="35">${ini}</text></svg>`;   // style du tracé et du texte : style.css (.crest path / .crest text)
  const fk = FAC_FLAG[key] || key, img = FLAG_SET.has(fk) ? `<img src="img/factions/${fk}.png" alt="" loading="lazy" onerror="this.remove()">` : "";
  const out = `<span class="crest ${cls}">${svg}${img}</span>`; _crestMemo.set(mk, out); return out;
}
function factionBanner(key, n) {
  if (isMulti(key)) {   // sélection multiple : factions et races combinées
    const ks = keysOf(key), MAX = 12, esc = htmlEsc;
    const nm = k => k.startsWith(RACE) ? D.cultures[k.slice(RACE.length)] : D.factions[k] || k;
    const ic = k => `<span class="fi" title="${esc(nm(k))}">${k.startsWith(RACE) ? crest(mainFacOf(k.slice(RACE.length)), "", D.cultures[k.slice(RACE.length)]) : crest(k)}</span>`;
    const more = ks.length > MAX ? `<span class="fbmore" title="${esc(ks.slice(MAX).map(nm).join(", "))}">+${ks.length - MAX}</span>` : "";
    return `<div class="fb">${crest(ALL)}<div><div class="fbn">${ks.length} sélections</div></div><div class="fbcr">${ks.slice(0, MAX).map(ic).join("")}${more}</div></div>`;
  }
  const c = cultOf(key), race = isRace(key), icon = race ? crest(mainFacOf(c), "", D.cultures[c]) : crest(key);
  const nm = race ? D.cultures[c] + " — toute la race" : D.factions[key] || key;
  const sub = key === ALL ? "Toutes les races" : race ? `${factionsOfRace(c).length} factions` : D.cultures[c];
  const rb = key !== ALL && RACE_SET.has(c) ? ` hasrb" style="--rb:url('img/races/${c}.png')` : "";   // bandeau de race du jeu (écran de choix de race)
  return `<div class="fb${rb}">${icon}<div><div class="fbn">${nm}</div><small>${sub}</small></div></div>`;
}

/* Icônes des factions d'où vient l'unité dans le périmètre choisi (nom en infobulle). Si l'unité est disponible dans TOUTES les factions d'une race,
   on ne donne que la race (icône de sa faction principale, nom de la race). max : au-delà, les icônes restantes sont résumées en « +N » (noms en infobulle) : une unité disponible dans 50 factions
   noyait sa carte sous les écussons (la fiche d'unité, elle, les montre tous). */
function facIcons(u, key, max = Infinity) {
  const fl = facsInScope(u, key), set = new Set(fl), out = [], names = [], done = new Set();
  const esc = htmlEsc;
  const cults = [...new Set(fl.map(f => D.facInfo[f].culture))].sort((a, b) => D.cultures[a].localeCompare(D.cultures[b], "fr"));
  for (const c of cults) {
    const all = factionsOfRace(c);
    if (all.every(f => set.has(f))) { out.push(`<span class="fi" title="${esc(D.cultures[c])}">${crest(mainFacOf(c), "xs", D.cultures[c])}</span>`); names.push(D.cultures[c]); }
    else fl.filter(f => D.facInfo[f].culture === c).forEach(f => { out.push(`<span class="fi" title="${esc(D.factions[f])}">${crest(f, "xs")}</span>`); names.push(D.factions[f]); });
  }
  if (out.length > max) return out.slice(0, max).join("") + `<span class="fbmore" title="${esc(names.slice(max).join(", "))}">+${out.length - max}</span>`;
  return out.join("");
}
