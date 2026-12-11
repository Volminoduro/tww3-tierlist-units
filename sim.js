"use strict";
/* SIMULATEUR DE COMBAT PARTAGÉ : ce fichier unique est chargé par le navigateur (<script src="sim.js">) ET par Node (require),
   pour garantir des résultats strictement identiques sur le site et dans les calculs de duels précalculés.
/* Simulateur de combat (modèle agrégé, valeurs attendues, pas de 1 s).
   Formules reprises du jeu : touche = clamp(35 + MA − MD, 8, 90) % ; dégâts = base × (1 − armure/200) + perforants
   (jet d'armure uniforme 0..armure, plafonné à 100) ; bonus vs grands/infanterie répartis au prorata base/perforant ;
   intervalle d'attaque. Approximations : charge, moral, engagement, précision des tirs, vitesse → m/s.
   armies = {A:[{u, count}], B:[...]}, bonus = {A:{arm,dmg,hp,mor,up}, B:{...}} (en %), opts = {dist, acc, staticB, k?}. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.TWW3Sim = factory();
})(typeof self !== "undefined" ? self : this, function () {
const SIM = {SPEED_SCALE:0.24, TMAX:900, CHARGE_DECAY:13, CHARGE_DMG:200, REFLECT:2, REFLECT_MIN:0.7, ENGAGE:0.6, RANGED_LOS:0.55, KITE_GAP:40, KITE_ROOM:400, IMPACT_MOD:0.6, IMPACT_NORM:0.8, IMPACT_E:3500, RANK2:2, IMPACT_PEN:0.5, IMPACT_MAX:70, IMPACT_AP:0.7, MORALE_BASE:0.15, MORALE_K:0.6, RES_CAP:90, FEAR_LD:8, TERROR_LD:50, TERROR_THR:13, SHOCK_ROUT:14, SHOCK_IMMUNE:85, MORALE_MODEL:"table", RECENT_WIN:10, MORALE_UPD:0.15, MORALE_MINSTEP:1, ARMY_PEN_K:1, FLANK_PEN:6, FORMED_MD:5, ENEMY_PEN_K:1, ENEMY_POWER_UNIT:100, FATIGUE_RES:0.5, FATIGUE:true, FATIGUE_SCALE:10, CHARGE_RUN:4, PAS:true, AURA_COV:0.3, NEARBY_K:0.3,
  // Front de combat : nombre de modèles qui peuvent engager une unité adverse en même temps (approximation de la surface de contact)
  // FRONT_K : attaquants par modèle du front ; RANK_DEFAULT : nombre de rangs si la donnée manque ;
  // grands modèles (≤ 6) : surface de contact géométrique = périmètre du corps du défenseur ÷ (2 × demi-largeur de l'attaquant moyen) + π (formule de Steiner), voir plus bas ;
  // FRONT_LARGE : valeur de repli si les tailles de corps manquent dans les données
  FRONT_K:3, FRONT_LARGE:10, RANK_DEFAULT:5,
  // Zones d'impact (splash) : part effective de la surface π·rad² (espacement réel en formation + dispersion + atténuation radiale), plafond de cibles supplémentaires, facteur d'espacement des grandes unités (cavalerie)
  SPLASH:true, SPLASH_K:0.10, SPLASH_CAP:20, SPLASH_LARGE:2.5,
  // Heure d'arrivée par unité (selon sa propre vitesse) dans les batailles multi-unités
  UNIT_ARRIVAL:true};
const isLarge = u => ["monster","chariot","cav_melee","cav_ranged"].includes(u.role);
const isInf = u => u.role === "inf_melee" || u.role === "inf_ranged";
const isBack = u => u.role === "inf_ranged" || u.role === "artillery"; // « arrière » : protégé par la ligne de front
// Résistances (u.res, en % : > 0 résiste, < 0 vulnérable) : tout (parade magique) toujours ; magie si l'attaque est magique, sinon physique ; feu si elle est enflammée ;
// missile si c'est un tir. Elles s'additionnent (pas de produit), après l'armure, avec un plafond de 90 % (plafond non vérifié pour WH3).
const resMul = (d, atk, ranged) => { const r = d.rs; if (!r) return 1;
  const t = (r.all || 0) + (atk.mg ? r.ma || 0 : r.ph || 0) + (atk.fl ? r.fl || 0 : 0) + (ranged ? r.mi || 0 : 0);
  return 1 - clamp(t, -100, SIM.RES_CAP) / 100; };
/* Moral « table » : constantes de _kv_morale_tables (dump). Pénalités par pourcentage de pertes (interpolées linéairement entre les paliers, plafonnées au dernier) :
   total_casualties_penalty_* (pertes totales de l'unité, en PV : use_hitpoints_instead_of_casualties_prop_in_morale_calculation), recent_casualties_penalty_* (pertes sur la fenêtre RECENT_WIN,
   durée non fournie par les tables : 10 s supposées), extended_casualties_penalty_* (pertes de l'armée, interprétation). Combat gagné / perdu : winning_combat_* / losing_combat_*.
   Le moral courant rejoint la cible de MORALE_UPD (percent_update_per_tick = 0,15) par seconde, d'au moins MORALE_MINSTEP ; l'unité fuit à 0 (ums_broken_threshold_upper). */
const MTAB = {tot: [[10,-2],[20,-4],[30,-7],[40,-11],[50,-16],[60,-22],[70,-32],[80,-47],[90,-74]], rec: [[6,-6],[10,-12],[15,-20],[33,-44],[50,-80]], ext: [[10,-4],[15,-6],[33,-14],[50,-32],[80,-60]]};
/* Fatigue : taux d'activité (_kv_fatigue_tables) et effets par palier (unit_fatigue_effects : multiplicateurs de stats). ÉCHELLE DE TEMPS NON FOURNIE : on suppose des taux par 0,1 s (FATIGUE_SCALE = 10 par seconde),
   ce qui donne « fatigué » après ~65 s de mêlée. fatigue_immune : jamais fatigué ; unyielding_assault : l'attaque de mêlée ne baisse jamais. */
const FAT = {combat: 19, charging: 34, run: 4, runCav: 6, shoot: 18, walk: -1, idle: -18}, FMAX = 30000, FONE = {ma: 1, md: 1, arm: 1, ch: 1, ap: 1, rl: 1, sp: 1};
const FLV = [[27000, {ma: .7, md: .9, arm: .75, ch: .7, ap: .9, rl: .9, sp: .85}], [18000, {ma: .75, md: 1, arm: .9, ch: .75, ap: .9, rl: 1, sp: .85}], [12600, {ma: .85, md: 1, arm: 1, ch: .9, ap: .9, rl: 1, sp: .9}], [6600, {ma: .95, md: 1, arm: 1, ch: 1, ap: .9, rl: 1, sp: .95}], [2800, {ma: .95, md: 1, arm: 1, ch: 1, ap: 1, rl: 1, sp: 1}]];
const FLT = FLV.map(e => e[0]), FLM = FLV.map(e => e[1]);
const fatMul = f => { for (let i = 0; i < FLT.length; i++) if (f >= FLT[i]) return FLM[i]; return FONE; };
const UAF = new Map();   // multiplicateurs de fatigue avec « unyielding_assault » (attaque jamais réduite), un objet par palier
const mpen = (tab, pct) => { if (pct <= 0) return 0; let px = 0, py = 0; for (let i = 0; i < tab.length; i++) { const x = tab[i][0], y = tab[i][1]; if (pct <= x) return py + (y - py) * (pct - px) / (x - px); px = x; py = y; } return py; };
const clamp = (v,a,b) => Math.min(b, Math.max(a, v));
const upk = (BON, side, e) => e.u.cost * (1 - BON[side].up/100); // base de comparaison = COÛT DE RECRUTEMENT (le champ « up » du camp = réduction de ce coût, en %)

/* CAPACITÉS PASSIVES (u.pas, tools/passives.py) : appliquées ICI, pendant le combat, et non intégrées aux stats affichées. Chaque effet est {stat, valeur, add|mult} sur soi (« s »), les alliés (« f », part AURA_COV d'entre eux :
   l'aura n'a qu'une portée de 35-55 m) ou les ennemis (« e », idem). Capacités à INTENSITÉ (special_ability_intensity_settings) : l'effet croît linéairement de 0 à son plein effet quand la jauge va de 0 à son maximum ; jauges modélisées :
   time_in_melee (secondes au contact), kills_made (modèles tués, estimés d'après les dégâts infligés ÷ PV de la cible), damage_taken (PV perdus), nearby_all_deaths / nearby_enemy_deaths (morts sur le terrain × NEARBY_K) ;
   les autres sources (harmony, all_wom_spent, enemies_in_range…) ne sont pas modélisées : effet nul. Conditions d'usage : « moving » (inactive pendant l'approche), health_above_X% / health_below_X% (inactive si la santé est au-dessus / en dessous).
   « Blessures » (wh3_main_unit_passive_single_entity) : malus croissant avec les PV perdus. Les mêmes capacités d'unités identiques ne se cumulent pas. Résistance / faiblesse au feu : déjà dans u.res.fl (convert_rpfm), non recomptée. */
const PSUP = new Set(["stat_melee_attack","stat_morale","stat_melee_damage_ap","stat_melee_damage_base","stat_melee_defence","scalar_speed","stat_resistance_all","stat_resistance_physical","stat_resistance_magic","stat_resistance_missile",
  "stat_charge_bonus","stat_reloading","stat_armour","stat_accuracy","scalar_missile_damage_ap","scalar_missile_damage_base","scalar_missile_range","stat_damage_reflection"]);
const HEALTH_SCALED = new Set(["wh3_main_unit_passive_single_entity"]);
/* Optimisation : l'analyse d'une capacité (conditions, intensité, effets utiles) est faite UNE fois par capacité (WeakMap), et non à chaque tick.
   Les effets cumulés sont rangés dans deux tableaux réutilisés (PA : sommes des « add », PM : produits des « mult ») indexés par statistique : même ordre de cumul qu'avant, donc mêmes résultats au bit près. */
const PIDX = new Map([...PSUP].map((s, k) => [s, k])), PA = new Float64Array(PIDX.size), PM = new Float64Array(PIDX.size), PPARSE = new WeakMap();
const IK = {time_in_melee: 0, kills_made: 1, damage_taken: 2, nearby_all_deaths: 3, nearby_enemy_deaths: 4};
const ST = Object.fromEntries([...PSUP].map(s => [s, PIDX.get(s)]));
function parseP(p) {
  let q = PPARSE.get(p); if (q) return q;
  q = {moving: false, hab: [], hth: [], hs: HEALTH_SCALED.has(p.k), ik: -1, inv: false, imx: 0, e: []};
  if (p.c) for (const c of p.c) { if (c === "moving") q.moving = true; else { const r = /^health_(above|below)_(\d+)%/.exec(c); if (r) { q.hab.push(r[1] === "above"); q.hth.push(+r[2]); } } }
  if (p.i) { const [srcN, ty, mx] = p.i; q.ik = IK[srcN] ?? -2; q.inv = ty === "inverse_linear_multiplier"; q.imx = mx; }
  for (const [st, v, how] of p.e) { if (!PSUP.has(st)) continue; q.e.push(PIDX.get(st), v, how === "a" ? 1 : 0); }
  q.dyn = q.hab.length > 0 || q.hs || q.ik !== -1 || !!p.d;      // dépend de la santé / de l'intensité : à recalculer à chaque tick
  PPARSE.set(p, q); return q;
}
function passiveLists(S) {     // x.pl = effets qui s'appliquent à l'entrée x (soi, auras alliées, auras ennemies), dédoublonnés par capacité
  for (const side of ["A", "B"]) for (const x of S[side]) x.pl = new Map();
  const put = (x, p, w, src) => { const k = p.k + "|" + p.t, o = x.pl.get(k); if (!o || w > o.w) x.pl.set(k, {p, w, src, q: parseP(p)}); };
  for (const side of ["A", "B"]) { const foe = side === "A" ? "B" : "A";
    for (const src of S[side]) for (const p of (src.u.pas || [])) {
      if (!p.h && !p.d && !p.e.some(e => PSUP.has(e[0]))) continue;
      if (p.t.includes("s")) put(src, p, 1, src);
      if (p.t.includes("f")) for (const x of S[side]) if (x !== src) put(x, p, SIM.AURA_COV, src);
      if (p.t.includes("e")) for (const x of S[foe]) put(x, p, SIM.AURA_COV, src);
    } }
  for (const side of ["A", "B"]) for (const x of S[side]) {
    x.pl = [...x.pl.values()];
    const ext = []; let dyn = false; for (const en of x.pl) { if (en.q.dyn) dyn = true; if (en.src !== x && !ext.includes(en.src)) ext.push(en.src); }
    x.pdyn = dyn || ext.length > 48; x.pext = ext; x.psig = -1;   // statique : le résultat ne dépend que de « au contact ? » et des sources d'aura encore actives (signature)
  }
}
const pSig = (x, inC) => { let s = inC ? 1 : 0, w = 2; for (const e of x.pext) { if (e.out || e.flee) s += w; w *= 2; } return s; };
function applyPassives(x, inC, G) {
  PA.fill(0); PM.fill(1);
  let hf = 0, dot = 0; const pl = x.pl;
  for (let i = 0; i < pl.length; i++) {
    const en = pl[i], p = en.p, src = en.src, q = en.q;
    if (src !== x && (src.out || src.flee)) continue;
    let f = en.w;
    if (q.moving && !inC) continue;
    if (q.hab.length) { const h = x.pool / x.pool0 * 100; let off = false; for (let j = 0; j < q.hab.length; j++) if (q.hab[j] ? h > q.hth[j] : h < q.hth[j]) off = true; if (off) continue; }
    if (q.hs) f *= clamp(1 - x.pool / x.pool0, 0, 1);
    if (q.ik !== -1) {
      let amt = 0; const k = q.ik;
      if (k === 0) amt = x.tm; else if (k === 1) amt = x.kills; else if (k === 2) amt = x.pool0 - x.pool;
      else if (k === 3) amt = (G.dead.A + G.dead.B) * SIM.NEARBY_K; else if (k === 4) amt = G.dead[x.side === "A" ? "B" : "A"] * SIM.NEARBY_K;
      else continue;
      const r = q.imx > 0 ? clamp(amt / q.imx, 0, 1) : 0; f *= q.inv ? 1 - r : r;
    }
    if (f <= 0) continue;
    if (p.h) hf += p.h * f; if (p.d) dot += p.d[0] * Math.min(p.d[1] > 0 ? p.d[1] : 1, x.pool / x.hp) * f;
    const e = q.e; for (let j = 0; j < e.length; j += 3) { const s = e[j]; if (e[j + 2]) PA[s] = (PA[s] || 0) + e[j + 1] * f; else PM[s] = PM[s] * (1 + (e[j + 1] - 1) * f); }
  }
  const b = x.b;
  x.ma = (b.ma + (PA[ST.stat_melee_attack] || 0)) * PM[ST.stat_melee_attack]; x.md = b.md + (PA[ST.stat_melee_defence] || 0); x.ld = b.ld + (PA[ST.stat_morale] || 0);
  x.charge = (b.charge + (PA[ST.stat_charge_bonus] || 0)) * PM[ST.stat_charge_bonus]; x.arm = b.arm >= 100 ? 100 : Math.min(100, b.arm + (PA[ST.stat_armour] || 0));
  x.pdm = PM[ST.stat_melee_damage_base]; x.pap = PM[ST.stat_melee_damage_ap]; x.prd = PM[ST.scalar_missile_damage_base]; x.prap = PM[ST.scalar_missile_damage_ap];
  x.prl = 1 + (PA[ST.stat_reloading] || 0) / 100; x.pacc = 1 + (PA[ST.stat_accuracy] || 0) / 100; x.refl = (PA[ST.stat_damage_reflection] || 0) / 100;
  x.hf = hf; x.dot = inC ? dot : 0; x.spd = b.spd * PM[ST.scalar_speed]; x.range = b.range * PM[ST.scalar_missile_range];
  const r0 = x.u.res, ra = PA[ST.stat_resistance_all] || 0, rp = PA[ST.stat_resistance_physical] || 0, rm = PA[ST.stat_resistance_magic] || 0, rmi = PA[ST.stat_resistance_missile] || 0;
  if (ra || rp || rm || rmi) { const c = x.rsc;   // même objet réutilisé tant que les valeurs ne changent pas (évite une allocation par tick)
    if (c && c.all === ((r0 && r0.all) || 0) + ra && c.ph === ((r0 && r0.ph) || 0) + rp && c.ma === ((r0 && r0.ma) || 0) + rm && c.mi === ((r0 && r0.mi) || 0) + rmi) x.rs = c;
    else x.rs = x.rsc = {...(r0 || {}), all: ((r0 && r0.all) || 0) + ra, ph: ((r0 && r0.ph) || 0) + rp, ma: ((r0 && r0.ma) || 0) + rm, mi: ((r0 && r0.mi) || 0) + rmi}; }
  else x.rs = r0;
}

function simulate(ARMY, BON, opts) {
  const mk = side => ARMY[side].map(e => {
    // e.mods (optionnel) : modificateurs propres à l'unité, issus des effets de seigneur/faction : ma, md, arm, ld, charge (points) ; ws, ms, spd, hp, ammo, range (%)
    const u = e.u, b = BON[side], m = e.mods || {}, cnt = e.count * (opts.k?.[side] ?? 1);
    const hp = u.hp * (1 + b.hp/100) * (1 + (m.hp||0)/100), pool = cnt * u.men * hp;
    return {side, u, cnt, hp, pool, pool0: pool, arm: Math.min(100, u.armour*(1+b.arm/100) + (m.arm||0)), dm: 1 + b.dmg/100,
            mdm: (1 + b.dmg/100) * (1 + (m.ws||0)/100), rdm: (1 + b.dmg/100) * (1 + (m.ms||0)/100),
            ma: u.ma + (m.ma||0), md: u.md + (m.md||0) + ((u.at || []).includes("formed_attack") ? SIM.FORMED_MD : 0), charge: u.charge + (m.charge||0), spd: u.speed * (1 + (m.spd||0)/100),
            range: u.ranged ? u.ranged.range * (1 + (m.range||0)/100) : 0,
            vigK: Math.max(0, 1 + ((m.vig||0) + (u.vig||0))/100) * ((u.at || []).includes("fatigue_res") ? SIM.FATIGUE_RES : 1), pvOn: !!m.pv || !!u.pvx,   // perte de vigueur (% : −15 = 15 % de fatigue en moins) et vigueur parfaite (effets de seigneur, profil)
            ld: u.ld * (1 + b.mor/100) + (m.ld||0), dead: 0, at: new Set(u.at || []), up: upk(BON, side, e) * cnt, ammo: u.ranged ? (u.ranged.ammo || 30) * (1 + (m.ammo||0)/100) : 0, out: false, routed: false, flee: false, back: 0, imm: 0, M: u.ld * (1 + b.mor/100) + (m.ld||0), hist: [], fat: 0, fm: null, tm: 0, kills: 0, pl: [], b: null, rs: u.res, pdm: 1, pap: 1, prd: 1, prap: 1, prl: 1, pacc: 1, refl: 0, hf: 0, dot: 0,
            // indicateurs précalculés (évitent des recherches dans l'ensemble d'attributs et des regex à chaque tick) et champs d'accumulation par tick (remplacent les Map recréées à chaque seconde)
            cav: /^cav/.test(u.cls || ""), lg: isLarge(u), inf: isInf(u), isBk: isBack(u), fim: (u.at || []).includes("fatigue_immune") || !!m.pv || !!u.pvx, fUA: (u.at || []).includes("unyielding_assault"), fMFM: (u.at || []).includes("mounted_fire_move"),
            fCD: (u.at || []).includes("charge_defense"), fCDL: (u.at || []).includes("charge_defense_vs_large"), fOG: (u.at || []).includes("ogre_charge"), fOGU: (u.at || []).includes("ogre_charge_upgraded"), fCR: (u.at || []).includes("charge_reflection"),
            fGC: (u.at || []).includes("glorious_charge"), fFear: (u.at || []).includes("causes_fear"), fTerr: (u.at || []).includes("causes_terror"), fFree: (u.at || []).includes("immune_to_psychology") || (u.at || []).includes("unbreakable"), fUnb: (u.at || []).includes("unbreakable"),
            sI: side === "A" ? 0 : 1, outT: -1, din: 0, min: 0, ein: 0, rin: 0, mHas: false, cf: 1, raw: 0, pdyn: true, pext: null, psig: -1, rsc: null, dmgOut: 0, valOut: 0,
            pos: side === "A" ? 0 : (opts.dist || 0), inC: (opts.dist || 0) <= 0, tC: (opts.dist || 0) <= 0 ? 0 : Infinity, impDone: false};
  });
  const S = {A: mk("A"), B: mk("B")}, G = {dead: {A: 0, B: 0}};
  const ALL = S.A.concat(S.B);
  for (const x of ALL) x.b = {ma: x.ma, md: x.md, ld: x.ld, charge: x.charge, arm: x.arm, spd: x.spd, range: x.range};
  if (SIM.PAS) { passiveLists(S); for (const x of ALL) if (x.pl.length) { applyPassives(x, false, G); x.M = x.ld; if (!x.pdyn) x.psig = pSig(x, false); } }   // passifs permanents : appliqués dès le départ (vitesse et portée comprises)
  const spd = s => { let w=0, t=0; S[s].forEach(x => { w += x.cnt*x.u.men; t += x.cnt*x.u.men*x.spd; }); return w ? t/w*SIM.SPEED_SCALE : 0; };
  /* Charge (règles du jeu, voir TODO.md point 5) : seul le camp qui AVANCE charge ; un camp « tient sa position » (opts.hold.A / .B, ou opts.staticB pour B) ne reçoit pas de bonus de charge et
     peut être en bracing. Le bonus décroît linéairement sur CHARGE_DECAY = 13 s (charge_decay_duration). Attributs : charge_defense annule le bonus de tout attaquant face à un défenseur en bracing,
     charge_defense_vs_large celui des grands attaquants ; ogre_charge n'en perd que la moitié (le quart pour ogre_charge_upgraded) ; charge_reflection double les dégâts infligés aux ennemis qui chargent
     (tant que leur bonus restant dépasse REFLECT_MIN). */
  /* Mode de CHAQUE unité : « charge » (avance et charge), « walk » (avance sans courir : pas de bonus de charge, pas de bracing) ou « hold » (tient sa position : bracing, ne charge pas). Par défaut celui de son camp
     (opts.hold) ; opts.modes = {A: [...], B: [...]} (un mode par entrée de l'armée) le précise unité par unité, voir resolve. */
  for (const sd of ["A", "B"]) { const sm = opts.staticB && sd === "B" ? "hold" : opts.hold && opts.hold[sd] === true ? "hold" : opts.hold && opts.hold[sd] === "walk" ? "walk" : "charge";
    S[sd].forEach((x, i) => { const m = (opts.modes && opts.modes[sd] && opts.modes[sd][i]) || sm; x.hd = m === "hold"; x.wk = m === "walk"; }); }
  const hold = {A: S.A.length > 0 && S.A.every(x => x.hd), B: S.B.length > 0 && S.B.every(x => x.hd)};   // camp entier immobile
  /* Garder ses distances (hit and run, stratégie « kite » d'un camp de tireurs) : le camp K reste immobile et tire ; quand l'ennemi arrive à KITE_GAP m il recule (s'il est plus rapide que lui : vK > vE),
     puis s'arrête et tire de nouveau, jusqu'à avoir épuisé sa marge de recul (opts.room, KITE_ROOM = 400 m par défaut). Sur toute cette phase (qui dure room / vE) K ne tire qu'une fraction 1 − vE/vK du
     temps (reculer et tirer en alternance), sauf les unités à tir en mouvement (attribut mounted_fire_move) qui tirent en permanence. Le contact arrive à la fin. Si l'ennemi tient sa position, K avance
     jusqu'à sa portée et tire sans jamais engager ; si K n'est pas plus rapide que l'ennemi, il ne peut pas se dérober (il tient simplement sa position). Un seul camp peut garder ses distances. */
  const kiteReq = {A: !!(opts.hold && opts.hold.A === "kite"), B: !!(opts.hold && opts.hold.B === "kite")};
  const KS = kiteReq.A && !kiteReq.B ? "A" : kiteReq.B && !kiteReq.A ? "B" : null;
  const vRaw = {A: spd("A"), B: spd("B")};
  const spdEff = s => { let w = 0, t = 0; S[s].forEach(x => { w += x.cnt * x.u.men; if (!x.hd) t += x.cnt * x.u.men * x.spd; }); return w ? t / w * SIM.SPEED_SCALE : 0; };   // vitesse du camp : les unités qui tiennent ne comptent pas
  const vA = KS === "A" ? 0 : spdEff("A"), vB = KS === "B" ? 0 : spdEff("B");
  let closing = Math.max(0.5, vA + vB), T0 = opts.dist / closing, kiteT = null;
  if (KS) { const E = KS === "A" ? "B" : "A", vK = vRaw[KS], vE = spdEff(E);
    if (vE <= 0) { T0 = Infinity; closing = Math.max(0.5, vK); }
    else if (vK > vE) { const Tg = Math.max(0, (opts.dist - SIM.KITE_GAP) / vE); T0 = Tg + (opts.room ?? SIM.KITE_ROOM) / vE; kiteT = {side: KS, Tg, duty: 1 - vE / vK}; }
  }
  const walk = {A: S.A.length > 0 && S.A.every(x => x.wk), B: S.B.length > 0 && S.B.every(x => x.wk)};   // « marche » : avance sans courir = pas de bonus de charge, mais pas en bracing
  /* Heure d'arrivée PAR UNITÉ : active dans les batailles multi-unités hors tir-fuite (KS) ; chaque unité avance à sa propre vitesse jusqu'au front adverse,
     reçoit son propre impact et bonus de charge au moment de son contact, et les tireurs tirent dès que la distance entre les deux unités est à portée.
     En duel 1 contre 1, le chemin unique T0 donne le même instant de contact sans surcoût. */
  const UNIT_ARR = (opts.unitArrival ?? SIM.UNIT_ARRIVAL) && !KS && (S.A.length > 1 || S.B.length > 1) && opts.dist > 0;
  const SPLASH_ON = opts.splash ?? SIM.SPLASH;
  /* Vitesse et fatigue : pendant l'approche la jauge monte (course 4 / cavalerie 6, marche −1, immobile −18, par 0,1 s) et les paliers ralentissent (scalar_speed : ×0,95 essoufflé … ×0,85 épuisé) ;
     le temps de contact T0 est intégré seconde par seconde (par camp : moyenne des unités pondérée par les effectifs). Ignoré pour le tir-fuite (KS) et remplacé par l'avancée par unité en mode UNIT_ARR. */
  if (!UNIT_ARR && SIM.FATIGUE && !KS && opts.dist > 0 && Number.isFinite(T0) && (vA > 0 || vB > 0)) {
    const spAt = (side, tt) => { let w = 0, m = 0; for (const x of S[side]) { const n = x.cnt * x.u.men; if (x.fim) { w += n; m += n; continue; }
      const r = x.hd ? FAT.idle : x.wk ? FAT.walk : x.cav ? FAT.runCav : FAT.run;
      w += n; m += n * fatMul(clamp(r * SIM.FATIGUE_SCALE * (r > 0 ? x.vigK : 1) * tt, 0, FMAX)).sp; } return w ? m / w : 1; };
    let pos = 0, tt = 0, cl = 0; while (pos < opts.dist && tt < 600) { cl = Math.max(0.5, vA * spAt("A", tt) + vB * spAt("B", tt)); pos += cl; tt++; }
    T0 = Math.max(0, tt - (pos - opts.dist) / cl);
  }
  let firstC = UNIT_ARR ? Infinity : T0;
  const upTot = s => S[s].reduce((a,x) => a + x.up, 0);
  const meleeShoot = a => a.u.men <= 6 ? 0 : clamp((1 - 1 / (a.u.rd > 0 ? a.u.rd : SIM.RANK_DEFAULT)) * SIM.RANGED_LOS, 0, 1);   // tireurs au contact : les rangs arrière tirent encore, gênés par la ligne de mêlée (RANGED_LOS)
  /* Impact (collision) d'une charge : au premier contact, chaque modèle attaquant qui charge (ni « marche », ni « tient », ni « garde ses distances ») heurte le défenseur. Dégâts par modèle touché =
     min(IMPACT_MAX, IMPACT_MOD ÷ IMPACT_NORM × ½·masse·Δv² ÷ IMPACT_E) (IMPACT_MOD, IMPACT_NORM, IMPACT_MAX, IMPACT_AP viennent de _kv_rules ; IMPACT_E et IMPACT_PEN sont des échelles posées par nous, calibrées à vue : une charge de cavalerie lourde fauche de l'ordre de 20 à 30 fantassins légers, non vérifié), dont 70 % perforants (IMPACT_AP) ;
     Δv = vitesse de course de l'attaquant (+ celle du défenseur s'il avance : choc frontal). Pénétration : modèles heurtés par attaquant = 1 + IMPACT_PEN × log2(masse attaquant ÷ masse du défenseur), bornés par
     ses rangs ; un défenseur en bracing compte une masse accrue (jusqu'à ×4 à 8 rangs, ×2 de plus avec charge_defense). Ni renversement ni recul modélisés. */
  const impactDmg = (a, d, E) => {
    if (a.hd || a.wk || a.side === KS) return 0;
    const mA = a.u.mass || 0, rvD = (d.hd || d.side === KS) ? 0 : d.spd / 10, dv = a.spd / 10 + rvD;
    if (!(mA > 0 && dv > 0 && E > 0)) return 0;
    const rd = d.u.rd > 0 ? d.u.rd : 1, brace = d.hd ? 1 + 3 * Math.min(1, rd / 8) * (d.at.has("charge_defense") ? 2 : 1) : 1, mD = Math.max(1, (d.u.mass || 100) * brace);
    const dm = Math.min(SIM.IMPACT_MAX, SIM.IMPACT_MOD / SIM.IMPACT_NORM * 0.5 * mA * dv * dv / SIM.IMPACT_E) * (SIM.IMPACT_AP + (1 - SIM.IMPACT_AP) * (1 - d.arm / 200));
    const P = clamp(1 + SIM.IMPACT_PEN * Math.log2(Math.max(1, mA / mD)), 1, rd), wF = a.u.men <= 6 ? clamp((a.u.rw || 1) / (d.u.rw || 0.65), 1, 6) : 1, N = Math.min(d.pool / d.hp, E * P * wF);
    return N * dm * resMul(d, {}, false);
  };
  let impDone = false;
  const contactCap = (d, E, rbar) => {        // nombre maximal d'attaquants qui peuvent engager d en même temps (front de combat)
    if (d.u.men <= 6) return (d.u.per > 0 && rbar > 0 ? d.u.per / (2 * rbar) + Math.PI : SIM.FRONT_LARGE) * (d.pool / d.hp);
    const units = Math.max(1, d.cnt), w0 = d.u.men / (d.u.rd > 0 ? d.u.rd : SIM.RANK_DEFAULT); return SIM.FRONT_K * units * Math.min(w0, (d.pool / d.hp) / units);
  };
  const rawF = (a, t) => {
    if (a.hd || a.wk) return 0;
    const tc = UNIT_ARR ? a.tC : T0;
    if (UNIT_ARR ? !a.inC : t < T0) return 0;
    return Math.max(0, 1 - (t - tc) / (SIM.CHARGE_DECAY * (a.fGC ? 2 : 1)));      // glorious_charge : durée du bonus de charge doublée
  };
  const tot = {A: upTot("A"), B: upTot("B")}, timeline = [];
  const surv = s => S[s].reduce((a,x) => a + (x.out ? 0 : x.up * x.pool/x.pool0), 0);
  /* Boucle par seconde. Optimisée sans changer l'ordre des opérations flottantes (résultats identiques au bit près) : un seul tableau ALL, champs par entrée (din, min, ein, rin, cf)
     au lieu de Map recréées à chaque tick, enregistrements de contributions réutilisés, indicateurs d'attributs précalculés (x.f…), passifs statiques non recalculés. */
  const SIDES = ["A", "B"], flv = new Float64Array(2), armyCas = new Float64Array(2), enP = new Float64Array(2), glo = new Uint8Array(2), scary = new Uint8Array(2), terr = new Uint8Array(2), tgBuf = {A: [], B: []}, tgMBuf = {A: [], B: []}, cpool = [], tmax = opts.tmax ?? SIM.TMAX;
  /* PRIORITÉ DE CIBLE de la mêlée (active quand l'option « priorité de cible » du camp attaqué est cochée, BON.prot > 0) : couches mêlée (tout sauf tireurs et artillerie) > tireurs (infanterie et cavalerie à
     distance) > artillerie. Chaque régiment attaquant (hommes ÷ hommes par unité ; le dernier est fractionnaire) attaque UNE SEULE unité adverse, jamais deux. GÉOMÉTRIE (données du jeu : rw demi-largeur d'un modèle,
     rd rangs, men effectif, per périmètre d'un grand modèle) : la LONGUEUR DE CONTACT d'une cible est son front (hommes de front × 2·rw, unités côte à côte) plus ses deux flancs (rangs × 2·rw) ; l'arrière ne compte pas
     (grands modèles : tout le périmètre). Un régiment attaquant occupe sa propre largeur (hommes de front × 2·rw ; la largeur tient tant qu'il reste assez de survivants, les rangs arrière comblent les trous).
     Il va à la PREMIÈRE cible, dans l'ordre des couches, où il rentre ENTIER (parmi celles d'une couche, la plus libre). S'il ne rentre entier nulle part, il prend la première couche qui a un peu de place, la cible la
     plus libre, et n'y frappe qu'avec la fraction de son front qui rentre ; sans aucune place il attend. Les régiments les plus larges choisissent en premier. Refait chaque seconde. */
  const ordAtt = {A: null, B: null}, asgM = {A: new Float64Array(64), B: new Float64Array(64)}, asgF = {A: new Float64Array(64), B: new Float64Array(64)}, LAYON = {A: false, B: false}; let rem = new Float64Array(32), lay = new Uint8Array(32);
  /* Géométrie d'une unité : hommes (ou pièces) et rangs. Artillerie : l'effectif des données mêle pièces et équipages ; le nombre de PIÈCES est men × part de modèles qui tirent (ranged.share, produite par
     convert_rpfm.py), disposées côte à côte sur un seul rang. `sc` = pièces ÷ effectif (pour convertir les survivants). */
  const geo = u => { const sh = u.role === "artillery" && u.ranged && u.ranged.share > 0 && u.ranged.share < 1 ? u.ranged.share : 1, m = sh < 1 ? Math.max(1, Math.round(u.men * sh)) : u.men;
    return {m, rd: sh < 1 ? 1 : (u.rd > 0 ? u.rd : SIM.RANK_DEFAULT), sc: m / u.men}; };
  const frontW = (u, men) => { if (u.men <= 6) return men * 2 * (u.rw || 0.65); const g = geo(u); return Math.min(g.m / g.rd, men * g.sc) * 2 * (u.rw || 0.65); };   // largeur occupée par `men` hommes de l'unité u
  const frontN = (u, men) => { if (u.men <= 6) return men; const g = geo(u); return Math.min(g.m / g.rd, men * g.sc); };                                                                // hommes (pièces) du premier rang
  for (const s of SIDES) ordAtt[s] = S[s].map((x, i) => i).sort((i, j) => frontW(S[s][j].u, S[s][j].u.men) - frontW(S[s][i].u, S[s][i].u.men) || i - j);
  const contactLen = d => {                   // longueur de contact disponible autour d'une cible
    const Nd = d.pool / d.hp, u = d.u;
    if (u.men <= 6) return (u.per > 0 ? u.per : 2 * Math.PI * (u.rw || 0.65)) * Nd;
    const g = geo(u), Ng = Nd * g.sc, units = Math.max(1, d.cnt), wm = Math.min(g.m / g.rd, Ng / units), ranks = Ng / units / Math.max(wm, 1e-9), rw2 = 2 * (u.rw || 0.65);
    return units * wm * rw2 + 2 * ranks * rw2;
  };
  /* Ensuite, seul le PREMIER RANG au contact se bat : hommes engagés d'un régiment = hommes de son front qui rentrent dans la longueur de contact (asgM) ; les autres rangs ne frappent pas. Les hommes d'une unité de tir
     qui ne sont pas au contact (ni comme attaquants, ni sur la longueur attaquée de l'unité) continuent de tirer : voir `layerShoot`. */
  const layerAssign = (me, tg) => {
    const att = S[me], nT = tg.length, nA = att.length, AM = asgM[me], AF = asgF[me];
    if (AM.length < nA * nT) { asgM[me] = new Float64Array(nA * nT * 2); asgF[me] = new Float64Array(nA * nT * 2); }
    const M = asgM[me], F = asgF[me]; M.fill(0, 0, nA * nT); F.fill(0, 0, nA * nT);
    if (rem.length < nT) { rem = new Float64Array(nT * 2); lay = new Uint8Array(nT * 2); }
    for (let j = 0; j < nT; j++) { const d = tg[j], r = d.u.role; rem[j] = contactLen(d); lay[j] = r === "artillery" ? 2 : r === "inf_ranged" || r === "cav_ranged" ? 1 : 0; }
    if (opts.trace) opts.trace({t, me, ev: "cibles", cibles: tg.map((d, j) => ({id: d.u.id, role: d.u.role, couche: lay[j], longueur: rem[j], hommes: d.pool / d.hp}))});
    for (const ai of ordAtt[me]) { const a = att[ai]; if (a.out || a.flee || !(a.pool > 0) || (UNIT_ARR && !a.inC)) continue;
      const men = a.u.men, k = a.pool / a.hp / men;
      for (let left = k; left > 1e-9; left -= 1) { const f = Math.min(1, left), sz = frontW(a.u, f * men); let bj = -1;
        for (let l = 0; l < 3 && bj < 0; l++) { let br = -1; for (let j = 0; j < nT; j++) if (lay[j] === l && rem[j] >= sz - 1e-9 && rem[j] > br) { br = rem[j]; bj = j; } }   // rentre entier
        if (bj < 0) for (let l = 0; l < 3 && bj < 0; l++) { let br = 1e-9; for (let j = 0; j < nT; j++) if (lay[j] === l && rem[j] > br) { br = rem[j]; bj = j; } }   // sinon : la place restante, en partie
        if (bj < 0) break;
        const eff = Math.min(1, rem[bj] / sz), used = eff * sz, mm = frontN(a.u, f * men) * eff; rem[bj] = Math.max(0, rem[bj] - sz);
        M[ai * nT + bj] += mm; F[ai * nT + bj] += f / k * eff; a.am += mm; tg[bj].cl += used;
        if (opts.trace) opts.trace({t, me, ev: "régiment", unite: a.u.id, fraction: f, largeur: sz, cible: tg[bj].u.id, efficacite: eff, hommes_engages: mm, place_restante: rem[bj]}); } }
  };
  const layerShoot = a => { const n = a.pool / a.hp; if (!(n > 0)) return 0; if (a.u.men <= 6) return a.am > 0 || a.cl > 0 ? 0 : 1;
    return clamp(1 - Math.max(a.am, a.cl / (2 * (a.u.rw || 0.65))) / n, 0, 1); };   // hommes hors contact : ils tirent à plein régime
  let t = 0;
  for (; t < tmax; t++) {
    if (t % 5 === 0) timeline.push([t, surv("A"), surv("B")]);
    let actA = false, actB = false; for (const x of S.A) if (!x.out) { actA = true; break; } for (const x of S.B) if (!x.out) { actB = true; break; }
    if (!actA || !actB) break;
    let inC = t >= T0, fA = 0, fB = opts.dist;
    if (UNIT_ARR) {
      fA = -Infinity; fB = Infinity;
      for (const x of S.A) if (!x.out && !x.flee && x.pos > fA) fA = x.pos;
      for (const x of S.B) if (!x.out && !x.flee && x.pos < fB) fB = x.pos;
      if (fA === -Infinity) fA = 0; if (fB === Infinity) fB = opts.dist;
      if (t > 0) {
        let nA = fA, nB = fB;
        for (const x of S.A) {
          if (x.out || x.flee || x.hd || x.pos >= fB) continue;
          const stopR = x.isBk && x.ammo > 0 ? Math.max(x.pos, fB - x.range) : fB;
          const np = Math.min(stopR, x.pos + x.spd * SIM.SPEED_SCALE * ((x.fm || FONE).sp));
          if (np > nA) nA = np;
        }
        for (const x of S.B) {
          if (x.out || x.flee || x.hd || x.pos <= fA) continue;
          const stopR = x.isBk && x.ammo > 0 ? Math.min(x.pos, fA + x.range) : fA;
          const np = Math.max(stopR, x.pos - x.spd * SIM.SPEED_SCALE * ((x.fm || FONE).sp));
          if (np < nB) nB = np;
        }
        const cross = fA < fB && nA > nB;
        const meet = cross ? fA + (fB - fA) * Math.max(0, nA - fA) / Math.max(1e-9, (nA - fA) + (fB - nB)) : 0;
        const limA = cross ? meet : fB, limB = cross ? meet : fA;
        for (const x of S.A) {
          if (x.out || x.flee || x.hd || x.pos >= fB) continue;
          const stopR = x.isBk && x.ammo > 0 ? Math.max(x.pos, fB - x.range) : limA;
          x.pos = Math.min(Math.min(limA, stopR), x.pos + x.spd * SIM.SPEED_SCALE * ((x.fm || FONE).sp));
        }
        for (const x of S.B) {
          if (x.out || x.flee || x.hd || x.pos <= fA) continue;
          const stopR = x.isBk && x.ammo > 0 ? Math.min(x.pos, fA + x.range) : limB;
          x.pos = Math.max(Math.max(limB, stopR), x.pos - x.spd * SIM.SPEED_SCALE * ((x.fm || FONE).sp));
        }
        fA = -Infinity; fB = Infinity;
        for (const x of S.A) if (!x.out && !x.flee && x.pos > fA) fA = x.pos;
        for (const x of S.B) if (!x.out && !x.flee && x.pos < fB) fB = x.pos;
        if (fA === -Infinity) fA = 0; if (fB === Infinity) fB = opts.dist;
      }
      inC = false;
      for (const x of S.A) { x.inC = !x.out && !x.flee && x.pos >= fB - 1e-6; if (x.inC) { inC = true; if (x.tC === Infinity) x.tC = t; } }
      for (const x of S.B) { x.inC = !x.out && !x.flee && x.pos <= fA + 1e-6; if (x.inC) { inC = true; if (x.tC === Infinity) x.tC = t; } }
      if (inC && firstC === Infinity) firstC = t;
    } else {
      for (const x of ALL) x.inC = inC;
    }
    const FATON = SIM.FATIGUE;
    for (const x of ALL) {                                                                 // fatigue : taux selon l'activité de l'unité ce tick, puis multiplicateurs du palier atteint
      if (!FATON || x.fim) { x.fm = FONE; continue; }
      const xInC = UNIT_ARR ? x.inC : inC, idle = x.hd && !xInC, kite = x.side === KS;
      const gap = UNIT_ARR ? (x.side === "A" ? fB - x.pos : x.pos - fA) : 0;
      const bkFire = UNIT_ARR && !xInC && x.isBk && x.ammo > 0 && gap <= x.range + 1e-6;
      const chRun = UNIT_ARR ? (!xInC && !x.hd && !x.wk && !bkFire && x.spd > 0 && gap <= x.spd * SIM.SPEED_SCALE * SIM.CHARGE_RUN) : (t >= T0 - SIM.CHARGE_RUN && !kite);
      const rate = (xInC && !x.out && !x.flee) ? FAT.combat : bkFire ? FAT.shoot : idle ? FAT.idle : x.wk ? FAT.walk : (x.u.ranged && (kite || x.hd)) ? FAT.shoot : chRun ? FAT.charging : x.cav ? FAT.runCav : FAT.run;
      x.fat = clamp(x.fat + rate * SIM.FATIGUE_SCALE * (rate > 0 ? x.vigK : 1), 0, FMAX);
      const m = fatMul(x.fat); x.fm = x.fUA && m.ma < 1 ? (UAF.get(m) || (UAF.set(m, {...m, ma: 1}), UAF.get(m))) : m;
    }
    if (SIM.PAS) for (const x of ALL) if (x.pl.length && !x.out) {                         // passifs dynamiques (intensité, santé, conditions) ; les statiques ne sont recalculés que si leur signature change
      const xInC = UNIT_ARR ? x.inC : inC;
      if (x.pdyn) applyPassives(x, xInC, G); else { const sg = pSig(x, xInC); if (sg !== x.psig) { applyPassives(x, xInC, G); x.psig = sg; } } }
    for (const x of ALL) { x.din = 0; x.min = 0; x.ein = 0; x.rin = 0; x.mHas = false; x.cf = 1; x.raw = rawF(x, t); x.cl = 0; x.am = 0; }
    LAYON.A = inC && (BON.B.prot || 0) > 0; LAYON.B = inC && (BON.A.prot || 0) > 0;                       // priorité de cible : affectation des deux camps avant tout calcul de dégâts
    if (LAYON.A || LAYON.B) for (const me of SIDES) if (LAYON[me]) {
      const foe = me === "A" ? "B" : "A", tgp = tgMBuf[foe]; tgp.length = 0;
      for (const x of S[foe]) if (!x.out && !x.flee && (!UNIT_ARR || x.inC)) tgp.push(x);
      if (tgp.length) layerAssign(me, tgp);
    }
    let nc = 0;
    const T0f = T0, ENG = SIM.ENGAGE, RANK2 = SIM.RANK2, RDEF = SIM.RANK_DEFAULT, REFL = SIM.REFLECT, CDMG = SIM.CHARGE_DMG, ACC = opts.acc;
    for (const me of ["A","B"]) {
      const foe = me === "A" ? "B" : "A", tg = tgBuf[foe], tgM = UNIT_ARR ? tgMBuf[foe] : tg;
      tg.length = 0; for (const x of S[foe]) if (!x.out && !x.flee) tg.push(x);
      if (UNIT_ARR && !LAYON[me]) { tgM.length = 0; for (const x of tg) if (x.inC) tgM.push(x); }
      let W = 0; for (const x of tg) W += x.pool/x.hp;
      if (!W) continue;
      // Protection de l'arrière : tant qu'une unité de ligne du camp attaqué est debout, la mêlée adverse n'atteint les tireurs/artillerie qu'à (1 − protection)
      const protF = (BON[foe].prot || 0) / 100; let frontAlive = false; if (protF > 0) for (const x of tgM) if (!x.isBk) { frontAlive = true; break; }
      let Wm = 0; for (const x of tgM) Wm += (frontAlive && x.isBk ? 1 - protF : 1) * x.pool / x.hp;
      const LAYER = LAYON[me], nTM = tgM.length, AM = asgM[me], AF = asgF[me];
      let ai = -1;
      for (const a of S[me]) {
        ai++; if (a.out || a.flee) continue;
        const n = a.pool / a.hp, u = a.u, aInC = UNIT_ARR ? a.inC : inC;
        const kitingNow = kiteT && kiteT.side === me && t >= kiteT.Tg && t < T0;
        const rf = aInC ? (LAYON[me === "A" ? "B" : "A"] ? layerShoot(a) : meleeShoot(a)) : (kitingNow && !a.fMFM ? kiteT.duty : 1);     // part du temps / des modèles qui tirent
        const m = u.melee, eng = n * (u.men <= 6 ? 1 : ENG);
        const sh = u.men > 6 ? Math.min(1, (1 + RANK2) / (Math.max(1, u.rd || RDEF) * ENG)) : 1;   // part des modèles engagés qui chargent de plein fouet : seuls le 1er rang et une part du 2e (RANK2) heurtent à pleine vitesse
        const r = u.ranged, aHold = a.hd;
        if (aInC && nTM > 0) {
          let dj = -1;
          for (const d of tgM) {
            dj++; const wM = Wm > 0 ? (d.pool / d.hp) / Wm : 0;
            const fa = a.fm || FONE, fd = d.fm || FONE;
            let fr = a.raw; if (fr > 0 && d.hd && (d.fCD || (d.fCDL && a.lg))) fr *= a.fOGU ? 0.75 : a.fOG ? 0.5 : 0;
            const eP = LAYER ? AM[ai * nTM + dj] : eng, f = fr * (LAYER ? 1 : sh), ma = a.ma * fa.ma + f * a.charge * fa.ch, hit = clamp(35 + ma - d.md * fd.md, 8, 90) / 100;
            let dm = m.dmg, ap = m.ap, bonus = d.lg ? m.bvl : d.inf ? m.bvi : 0;
            if (bonus && dm + ap > 0) { const s = dm + ap; dm += bonus*dm/s; ap += bonus*ap/s; }
            const cm = 1 + f * a.charge * fa.ch / CDMG;
            const dpsM = eP * hit * ((dm*cm*a.mdm*a.pdm) * (1 - d.arm * fd.arm/200) + ap*fa.ap*cm*a.mdm*a.pap) / Math.max(1, m.interval) * resMul(d, m, false) * (aHold && a.fCR && d.raw >= SIM.REFLECT_MIN ? REFL : 1);
            const wm = LAYER ? AF[ai * nTM + dj] : frontAlive ? (d.isBk ? 1 - protF : 1) * d.pool / d.hp / Wm : wM;                       // part de la mêlée dirigée vers d
            const impYet = UNIT_ARR ? a.impDone : impDone;
            if (!impYet) { const Ee = Math.min(eng * wm * sh, contactCap(d, eng * wm * sh, u.rw || 0)), im = impactDmg(a, d, Ee); if (im > 0) { d.din += im; const impEff = Math.min(im, d.pool); a.dmgOut += impEff; if (d.pool0 > 0) a.valOut += impEff / d.pool0 * d.up; } }   // impact de la charge (une fois par unité)
            d.ein += eng * wm;                                                                              // attaquants qui cherchent à engager d
            d.rin += eng * wm * (u.rw || 0);                                                                // … et leur demi-largeur cumulée (pour la taille moyenne des attaquants)
            const shM = LAYER ? 1 : wm;
            if (dpsM * shM > 0) { const c = cpool[nc] || (cpool[nc] = {a: null, d: null, v: 0, m: false}); nc++; c.a = a; c.d = d; c.v = dpsM * shM; c.m = true; }
            if (dpsM) { d.min += dpsM * shM; d.mHas = true;
              if (d.refl > 0) a.din += dpsM * shM * d.refl; }
          }
          if (UNIT_ARR) a.impDone = true;
        }
        if (r && a.ammo > 0 && rf > 0) { // distance : portée atteinte quand |posA − posB| ≤ portée (ou dist − closing·t ≤ portée en 1v1 / kite)
          let Wr = 0;
          if (UNIT_ARR) { for (const d of tg) if (Math.abs(a.pos - d.pos) <= a.range) Wr += d.pool / d.hp; }
          else if (opts.dist - closing * t <= a.range || inC) Wr = W;
          if (Wr > 0) {
            const hasSp = SPLASH_ON && r.rad > 0 && ((r.xd || 0) > 0 || (r.xa || 0) > 0), rate = n * (r.share ?? 1) * r.shots * ACC * a.pacc * rf / (Math.max(1, r.reload) / ((a.fm || FONE).rl * a.prl));
            for (const d of tg) {
              if (UNIT_ARR && Math.abs(a.pos - d.pos) > a.range) continue;
              const w = (d.pool / d.hp) / Wr;
              let perShot = (r.dmg * a.rdm * a.prd) * (1 - d.arm / 200) + r.ap * a.rdm * a.prap;
              if (hasSp && d.u.men > 6) {   // dégâts de zone (explosion) sur les modèles voisins dans le rayon rad, calibrés sur l'espacement en formation et plafonnés aux PV d'un modèle
                const rw = d.u.rw || 0.65, cell = 4 * rw * rw * (d.lg ? SIM.SPLASH_LARGE : 1);
                const extra = clamp(SIM.SPLASH_K * Math.PI * r.rad * r.rad / cell - 1, 0, Math.min(SIM.SPLASH_CAP, Math.max(0, d.pool / d.hp - 1)));
                if (extra > 0) {
                  const xPer = Math.min(d.hp, ((r.xd || 0) * a.rdm * a.prd) * (1 - d.arm / 200) + (r.xa || 0) * a.rdm * a.prap);
                  perShot += extra * xPer;
                }
              }
              const dpsR = rate * perShot * resMul(d, r, true) * w;
              if (dpsR > 0) {
                d.din += dpsR;
                const c = cpool[nc] || (cpool[nc] = {a: null, d: null, v: 0, m: false}); nc++; c.a = a; c.d = d; c.v = dpsR; c.m = false;
              }
            }
            a.ammo -= rf / Math.max(1, r.reload);
          }
        }
      }
    }
    // Front de combat : la mêlée subie par une unité est réduite si plus d'attaquants cherchent à l'engager que la surface de contact ne le permet
    // Unités à effectif ≥ 7 : capacité = FRONT_K × largeur du front. Largeur d'une unité = hommes ÷ rangs (rank_depth du jeu), conservée tant qu'il reste assez de survivants (les rangs arrière comblent
    // les trous : la profondeur baisse, pas la largeur), puis égale au nombre de survivants. Grands modèles (≤ 6) : FRONT_LARGE attaquants chacun.
    for (const d of ALL) if (d.mHas) {
      const Nd = d.pool / d.hp, E = d.ein;
      let cap;
      if (d.u.men <= 6) { // grand modèle : attaquants qui tiennent autour de son corps (périmètre ÷ largeur d'un attaquant + π), selon la taille moyenne des attaquants
        const rbar = E > 0 ? d.rin / E : 0;
        cap = (d.u.per > 0 && rbar > 0 ? d.u.per / (2 * rbar) + Math.PI : SIM.FRONT_LARGE) * Nd;
      }
      else { const units = Math.max(1, d.cnt), w0 = d.u.men / (d.u.rd > 0 ? d.u.rd : SIM.RANK_DEFAULT); cap = SIM.FRONT_K * units * Math.min(w0, Nd / units); }
      const cf = E > cap && E > 0 && !(inC && BON[d.side].prot > 0) ? cap / E : 1; d.cf = cf;   // priorité de cible active : la place est déjà respectée par l'affectation (layerAssign)
      d.din += d.min * cf;
    }
    if (inC) impDone = true;
    for (let k = 0; k < nc; k++) { const c = cpool[k], tt = c.d.din; if (tt > 0) { const dealt = c.v * (c.m ? c.d.cf : 1) * Math.min(1, c.d.pool / tt); c.a.kills += dealt / c.d.hp; c.a.dmgOut += dealt; if (c.d.pool0 > 0) c.a.valOut += dealt / c.d.pool0 * c.d.up; } }   // victimes réelles + dégâts et valeur détruits (MVP)
    for (const d of ALL) if (d.din !== 0) d.pool = Math.max(0, d.pool - d.din);
    for (const x of ALL) if (x.dot > 0 && !x.out) x.pool = Math.max(0, x.pool - x.dot);                  // dégâts périodiques des auras ennemies (passifs)
    for (const s of ["A","B"]) { let dd = 0; for (const x of S[s]) { dd += (x.pool0 - x.pool) / x.hp; if ((UNIT_ARR ? x.inC : inC) && !x.out && !x.flee) x.tm++; } G.dead[s] = dd; }   // morts cumulées par camp ; secondes au contact
    // Régénération (capacité passive, u.regen = fraction des PV max par seconde, par modèle vivant). Le soin ne ressuscite personne : les modèles morts
    // (PV perdus ÷ PV d'un modèle, au pire moment) sont définitivement perdus, donc le total ne dépasse jamais (modèles vivants × PV d'un modèle).
    for (const x of ALL) {
      const rg = (x.u.regen || 0) + x.hf; if (!(rg > 0) || x.out) continue;
      x.dead = Math.max(x.dead, Math.floor((x.pool0 - x.pool) / x.hp + 1e-9));
      const maxPool = x.pool0 - x.dead * x.hp;
      if (x.pool > 0 && x.pool < maxPool) x.pool = Math.min(maxPool, x.pool + rg * maxPool);
    }
    /* Moral : seuil de pertes (voir MORALE_BASE / MORALE_K) + psychologie. PEUR (causes_fear) : −FEAR_LD de moral au contact (constante du jeu ume_concerned_unit_frightened = −8).
       TERREUR (causes_terror) : choc de panique −TERROR_LD (ume_concerned_panic = −50) à la première rencontre ; si moral − 50 < TERROR_THR (13, morale_shock_terror_morale_threshold) l'unité fuit
       SHOCK_ROUT s (14) puis revient, insensible au choc SHOCK_IMMUNE s (85). Immunisées : immune_to_psychology et unbreakable (qui ne fuit jamais). Interprétation des constantes du jeu, non validée en jeu. */
    for (const x of ALL) x.hist.push(x.pool);
    flv[0] = flv[1] = armyCas[0] = armyCas[1] = 0;                                         // pertes récentes et pertes cumulées par camp (part des PV de départ)
    for (let si = 0; si < 2; si++) { let p0 = 0, lost = 0, rec = 0; for (const x of S[SIDES[si]]) { p0 += x.pool0; lost += x.pool0 - x.pool; const W0 = Math.max(0, x.hist.length - 1 - SIM.RECENT_WIN); rec += Math.max(0, x.hist[W0] - x.pool); } flv[si] = p0 ? rec / p0 : 0; armyCas[si] = p0 ? lost / p0 : 0; }
    glo[0] = glo[1] = scary[0] = scary[1] = terr[0] = terr[1] = 0; enP[0] = enP[1] = 0;
    if (inC) {
      // glorious_charge : tant que son bonus dure, l'ennemi subit le malus de moral « attaqué de flanc » (was_attacked_in_flank = −6)
      /* Malus d'ennemis proches (enemy_morale_penalty_* : de −3 à −24 quand la « puissance de combat » des ennemis à moins de 70 m passe de 4 à 32). « Puissance de combat » = melee_cp + missile_cp de main_units (dump : colonnes cp, ≈ coût) ; E = somme des cp des ennemis restants ÷ ENEMY_POWER_UNIT (100 : un fantassin de 400 cp vaut 4 = le minimum de la table) ; actif au contact. Tous les ennemis sont « proches » dans ce modèle agrégé. */
      for (let si = 0; si < 2; si++) { let E = 0; for (const e of S[SIDES[1 - si]]) if (!e.out && !e.flee && e.pool > 0 && (!UNIT_ARR || e.inC)) E += (e.u.cp || e.u.cost || 0) * e.cnt * e.pool / e.pool0; E /= SIM.ENEMY_POWER_UNIT;
        enP[si] = -SIM.ENEMY_PEN_K * (E <= 4 ? 3 * E / 4 : E >= 32 ? 24 : 3 + 21 * (E - 4) / 28); }
      // le camp adverse compte-t-il des unités qui causent peur / terreur (actives au contact) ?
      for (const e of ALL) if (!e.out && !e.flee && e.pool > 0 && (!UNIT_ARR || e.inC)) { const o = 1 - e.sI; if (e.fGC && rawF(e, t) > 0) glo[o] = 1; if (e.fFear || e.fTerr) scary[o] = 1; if (e.fTerr) terr[o] = 1; }
    }
    for (const x of ALL) {
      if (x.out) continue;
      if (x.flee) { if (t >= x.back) { x.flee = false; x.imm = t + SIM.SHOCK_IMMUNE; } else continue; }
      const free = x.fFree, xInC = UNIT_ARR ? x.inC : inC;
      let ld = x.ld;
      if (xInC && !free && scary[x.sI]) ld -= SIM.FEAR_LD;
      if (xInC && !free && terr[x.sI] && t >= x.imm && x.ld - SIM.TERROR_LD < SIM.TERROR_THR && x.pool > 0.5) { x.flee = true; x.back = t + SIM.SHOCK_ROUT; continue; }
      const c = 1 - x.pool/x.pool0;
      if (x.pool <= 0.5) x.out = true;
      else if (!x.fUnb) {
        if (SIM.MORALE_MODEL === "threshold") { if (c >= SIM.MORALE_BASE + clamp(ld,0,100)/100 * SIM.MORALE_K) x.out = x.routed = true; }
        else {
          const W0 = Math.max(0, x.hist.length - 1 - SIM.RECENT_WIN), rec = (x.hist[W0] - x.pool) / x.pool0 * 100, o = 1 - x.sI;
          const own = flv[x.sI], foe = flv[o];                                                 // pertes récentes (part des PV de départ) de chaque camp : qui gagne le combat ?
          let cb = 0; if (own + foe > 0.01) { const r = foe / Math.max(own, 1e-6); cb = r >= 3 ? 8 : r >= 1.5 ? 6 : r >= 1.1 ? 3 : (1 / Math.max(r, 1e-6)) >= 3 ? -8 : (1 / Math.max(r, 1e-6)) >= 1.5 ? -3 : 0; }
          const target = clamp(ld, 0, 100) + mpen(MTAB.tot, c * 100) + mpen(MTAB.rec, rec) + SIM.ARMY_PEN_K * mpen(MTAB.ext, armyCas[x.sI] * 100) + cb + (xInC ? enP[x.sI] - (glo[x.sI] ? SIM.FLANK_PEN : 0) : 0);
          const diff = target - x.M, step = Math.max(Math.abs(diff) * SIM.MORALE_UPD, Math.min(Math.abs(diff), SIM.MORALE_MINSTEP));
          x.M += Math.sign(diff) * Math.min(Math.abs(diff), step);
          if (x.M <= 0) x.out = x.routed = true;
        }
      }
    }
    for (const x of ALL) if (x.out && x.outT < 0) x.outT = t;                              // seconde où l'unité est sortie du combat (détruite ou en déroute) : sert aux courbes par unité de l'onglet Combat ; sans effet sur le calcul
  }
  timeline.push([t, surv("A"), surv("B")]);
  return {S, tot, timeline, time: t, sA: surv("A"), sB: surv("B"), T0: Number.isFinite(firstC) ? firstC : T0, vA, vB};
}
/* Choix automatique de la stratégie de chaque camp : CHARGER, MARCHER (avancer sans charger : évite la réflexion et les défenses, mais sans bonus de charge) ou TENIR SA POSITION (bracing, seulement
   pour un camp qui compte des unités à défense contre la charge ou à réflexion). opts.hold.A / .B valent false (charge), "walk", true (tient) ou "auto". Chaque camp « auto » joue au mieux pour lui :
   on simule toutes les combinaisons utiles (au plus 8 batailles), la marge étant la survie en coût rapportée au coût de départ de A moins celle de B (A la maximise, B la minimise), et on retient le point selle
   (équilibre en stratégies pures : aucune des deux armées ne gagne à changer seule) ; sans point selle, le maximin de A et le minimax de B. Deux camps qui tiennent ne se rencontrent pas : c'est une IMPASSE (aucun n'a intérêt à attaquer) : le résultat renvoyé est alors celui d'une bataille FORCÉE au contact, sans charge (les deux avancent en marchant) ; elle est l'équilibre quand aucun des deux n'a intérêt à attaquer (deux armées de mêlée à réflexion, ex. des lanciers). Si l'un des camps compte des tireurs, la combinaison est exclue (ils peuvent tirer).
   « Marcher » n'est utile que face à un camp pouvant tenir (sinon dominé par « charger »). Renvoie le résultat de simulate() plus choice = {A, B} parmi "charge" | "walk" | "hold". */
const CAN_HOLD = e => !!(e.u.at && e.u.at.some(a => a === "charge_defense" || a === "charge_defense_vs_large" || a === "charge_reflection"));
function resolve(ARMY, BON, opts) {
  const w = opts.hold || {};
  const fixed = s => w[s] === "auto" ? null : ((s === "B" && opts.staticB) || w[s] === true) ? "hold" : w[s] === "walk" ? "walk" : w[s] === "kite" ? "kite" : "charge";
  const canH = {A: ARMY.A.some(CAN_HOLD), B: ARMY.B.some(CAN_HOLD)};
  const army = s => ARMY[s], spdOf = s => { let w = 0, t = 0; army(s).forEach(e => { const n = e.count * e.u.men; w += n; t += n * e.u.speed; }); return w ? t / w : 0; };
  const canKite = s => { const o = s === "A" ? "B" : "A"; return army(s).some(e => e.u.ranged) && (spdOf(s) > spdOf(o) || canH[o]); };    // garder ses distances : tireurs plus rapides que l'ennemi (ou ennemi qui tient)
  const optsOf = s => { const f = fixed(s); if (f) return [f]; const o = ["charge"]; if (canH[s === "A" ? "B" : "A"]) o.push("walk"); if (canH[s]) o.push("hold"); if (canKite(s)) o.push("kite"); return o; };
  const oa = optsOf("A"), ob = optsOf("B"), cache = {}, H = x => x === "hold" ? true : x === "walk" ? "walk" : x === "kite" ? "kite" : false,
    bad = (a, b) => (a === "kite" && b === "kite") || (a === "hold" && b === "hold" && (ARMY.A.some(e => e.u.ranged) || ARMY.B.some(e => e.u.ranged)));   // avec des tireurs, deux camps immobiles ne sont pas une impasse (ils peuvent tirer) : combinaison exclue
  const run = (a, b) => cache[a + "|" + b] ??= (() => { const r = simulate(ARMY, BON, {...opts, hold: {A: H(a), B: H(b)}, tmax: a === "hold" && b === "hold" ? 1 : opts.tmax}); return {r, m: (r.tot.A ? r.sA / r.tot.A : 0) - (r.tot.B ? r.sB / r.tot.B : 0)}; })();
  let eq = null; const EPS = 0.005;
  if (oa.length === 1 && ob.length === 1) eq = [oa[0], ob[0]];
  else {
    for (const a of oa) { for (const b of ob) { if (bad(a, b)) continue; const m = run(a, b).m;
      if (oa.every(a2 => bad(a2, b) || run(a2, b).m <= m + EPS) && ob.every(b2 => bad(a, b2) || run(a, b2).m >= m - EPS)) { eq = [a, b]; break; } } if (eq) break; }
    if (!eq) {
      let bA = null, vA = -Infinity, bB = null, vB = Infinity;
      for (const a of oa) { let mn = Infinity; for (const b of ob) if (!bad(a, b)) mn = Math.min(mn, run(a, b).m); if (mn > vA) { vA = mn; bA = a; } }
      for (const b of ob) { let mx = -Infinity; for (const a of oa) if (!bad(a, b)) mx = Math.max(mx, run(a, b).m); if (mx < vB) { vB = mx; bB = b; } }
      eq = bad(bA, bB) ? [bA, "charge"] : [bA, bB];
    }
  }
  const imp = eq[0] === "hold" && eq[1] === "hold";
  /* CHOIX PAR UNITÉ (camps réglés sur « auto », hors tir-fuite) : à partir de l'équilibre par camp, chaque unité peut changer de mode (charge, marche, tient) si cela améliore la marge de son camp (A la maximise, B la
     minimise), seule, les autres restant fixes ; deux passes au plus. Modes essayés : « marche » seulement si l'ennemi compte des unités qui peuvent tenir (une charge peut se faire punir), « tient » seulement pour
     les unités qui profitent du bracing ou de la réflexion (CAN_HOLD). Sans ces cas, une seule bataille est jouée comme avant. */
  let modes = null;
  if (!imp && opts.units !== false) {
    const sideOf = (s, e) => e === "kite" ? null : e, cur = {A: ARMY.A.map(() => sideOf("A", eq[0])), B: ARMY.B.map(() => sideOf("B", eq[1]))}, cacheM = {};
    const runM = mo => { const k = JSON.stringify(mo); return cacheM[k] ??= (() => { const r = simulate(ARMY, BON, {...opts, hold: {A: H(eq[0]), B: H(eq[1])}, modes: mo}); return (r.tot.A ? r.sA / r.tot.A : 0) - (r.tot.B ? r.sB / r.tot.B : 0); })(); };
    const alts = (s, i) => { const o = s === "A" ? "B" : "A", r = ["charge"]; if (canH[o]) r.push("walk"); if (CAN_HOLD(ARMY[s][i])) r.push("hold"); return r; };
    let curM = null;
    for (let pass = 0; pass < 2; pass++) { let improved = false;
      for (const sd of ["A", "B"]) { if (w[sd] !== "auto" || cur[sd][0] === null) continue;
        for (let i = 0; i < ARMY[sd].length; i++) { const al = alts(sd, i); if (al.length < 2) continue;
          if (curM === null) curM = runM(cur);
          for (const m of al) { if (m === cur[sd][i]) continue; const tr = {A: cur.A.slice(), B: cur.B.slice()}; tr[sd][i] = m; const v = runM(tr);
            if (sd === "A" ? v > curM + EPS : v < curM - EPS) { cur[sd] = tr[sd]; curM = v; improved = true; } } } }
      if (!improved) break; }
    if (cur.A.some(m => m !== eq[0]) || cur.B.some(m => m !== eq[1])) modes = cur;
  }
  const out = imp ? run("walk", "walk") : modes ? (() => { const r = simulate(ARMY, BON, {...opts, hold: {A: H(eq[0]), B: H(eq[1])}, modes}); return {r, m: 0}; })() : run(eq[0], eq[1]);       // impasse : on renvoie la bataille « forcée au contact » (les deux avancent sans charger), pour que le duel ait un vainqueur
  return {...out.r, impasse: imp, hold: {A: eq[0] === "hold", B: eq[1] === "hold"}, choice: {A: eq[0], B: eq[1]}, modes, auto: {A: w.A === "auto", B: w.B === "auto"}};
}
function equalK(ARMY, BON, opts) { // multiplicateur de l'armée A pour obtenir un match nul (survie en coût de recrutement absolu)
  const f = k => { const r = resolve(ARMY, BON, {...opts, k:{A:k,B:1}}); return r.sA - r.sB; };
  let lo = Math.log(1/40), hi = Math.log(40);
  if (f(Math.exp(lo)) > 0) return {k: Math.exp(lo), edge:"low"}; if (f(Math.exp(hi)) < 0) return {k: Math.exp(hi), edge:"high"};
  for (let i = 0; i < 30; i++) { const mid = (lo+hi)/2; f(Math.exp(mid)) > 0 ? hi = mid : lo = mid; }
  return {k: Math.exp((lo+hi)/2)};
}
return {SIM, isLarge, isInf, isBack, clamp, simulate, resolve, equalK, upk};
});
