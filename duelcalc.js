"use strict";
/* Calcul des duels « à coût de recrutement équivalent » et de leurs agrégats (taux de victoire, typologie « anti »…), partagé par tools/build_duels.js (Node) et par le navigateur
   (duelworker.js + profile duels de « Ma campagne »). Même simulateur (sim.js) partout. DuelCalc.make(Sim, units) -> {n, ROLES, duel, aggregate, units}. */
(function (root) {
  const BUDGET = 2000, MAX_ARMY = 20, OPTS = {dist: 400, acc: 0.4, staticB: false}; // mêmes réglages par défaut que l'onglet Combat
  const NO_BONUS = {A: {arm: 0, dmg: 0, hp: 0, mor: 0, up: 0}, B: {arm: 0, dmg: 0, hp: 0, mor: 0, up: 0}};
  const r3 = v => Math.round(v * 1000) / 1000;
  /* Race de l'adversaire -> étiquettes de condition (« vs:dwarf »…) ; clé = code de 3 lettres de la culture (wh_main_dwf_dwarfs -> dwf). */
  const CULT_TAGS = {emp: ["human"], brt: ["human", "bretonnia"], ksl: ["human"], cth: ["human"], dwf: ["dwarf"], hef: ["elf"], def: ["elf"], wef: ["elf"], grn: ["greenskin"], ogr: ["ogre"], skv: ["skaven", "corrupt"], lzd: ["lizardmen"],
    bst: ["beastmen"], vmp: ["undead", "vmp", "corrupt"], tmb: ["undead", "tmb"], nag: ["undead"], cst: ["undead"], chs: ["wc", "corrupt"], dae: ["daemons", "corrupt"], kho: ["khorne", "daemons", "corrupt"],
    nur: ["nurgle", "daemons", "corrupt"], sla: ["slaanesh", "daemons", "corrupt"], tze: ["tzeentch", "daemons", "corrupt"], chd: ["chd"], nor: ["norsca"]};
  const raceTags = u => { const t = new Set(); for (const c of (u.races ? [...u.races] : (u.cultures || []))) { const m = /_([a-z]{3})_/.exec(c); for (const g of (m && CULT_TAGS[m[1]]) || []) t.add("vs:" + g); } return t; };

  /* Modificateurs conditionnels d'un camp : prof = {fac, lord (id de l'unité du seigneur), cond: [{stat, v, pct, units, c}]} ; l'unité a doit appartenir à la faction du profil, b donne la race de l'adversaire. */
  function condMods(prof, a, b) {
    if (!prof || !prof.cond || !prof.cond.length) return undefined;
    if (!((a.factions || []).includes(prof.fac) || a.id === prof.lord)) return undefined;
    const t = raceTags(b), base = {ma: a.ma, md: a.md, arm: a.armour, ld: a.ld, charge: a.charge}, m = {}; let n = 0;
    for (const e of prof.cond) {
      if (!e.c || e.c.includes("?") || !e.c.some(g => t.has(g))) continue;
      if (!(e.units == null || (e.units === "lord" ? a.id === prof.lord : (e.units instanceof Set ? e.units.has(a.id) : e.units.includes(a.id))))) continue;
      n++; m[e.stat] = (m[e.stat] || 0) + (e.pct && base[e.stat] !== undefined ? base[e.stat] * e.v / 100 : e.v);
    }
    return n ? m : undefined;
  }

  function make(Sim, units) {
    const n = units.length, ROLES = [...new Set(units.map(u => u.role))].sort();
    /* ---------- Duels ---------- */
    /* Nombre maximal d'exemplaires dans une armée : un seul seigneur (le général) et un seul héros légendaire (u.uniq : un exemplaire dans toute la campagne) ; MAX_ARMY (20) pour le reste, héros ordinaires compris (chaque héros est une instance de son type).
       Mode « count » : autant d'exemplaires de chaque côté, le maximum commun (20 contre 20 ; 1 contre 1 avec un seigneur ou un héros légendaire).
       Mode « cost » (coût équivalent) : même budget de chaque côté, chacun entre 1 et son maximum d'exemplaires (fractionnaire) ; si c'est impossible : paire ignorée (unités ordinaires) ou 1 contre 1, coûts non alignés (seigneur ou héros légendaire). */
    const chn = u => u.name.replace(/\s*\(.*\)\s*$/, ""), UQ = new Set(units.filter(u => u.uniq).map(chn));   // la variante montée d'un héros légendaire l'est aussi
    const capOf = u => u.role === "lord" || u.uniq || UQ.has(chn(u)) ? 1 : MAX_ARMY;
    /* Plan d'un duel : exemplaires de chaque camp et ajustement éventuel au budget. Mode « count » : autant d'exemplaires de chaque côté, le maximum commun (20 contre 20 ; 1 contre 1 avec un seigneur ou un héros légendaire).
       Mode « cost » : même budget de chaque côté, chaque camp entre 1 et son maximum d'exemplaires ; si les deux budgets ne peuvent pas s'aligner (un seigneur ne se multiplie pas, un monstre coûte plus que lui), le budget retenu est celui
       du camp le moins cher possible et l'autre camp est AJUSTÉ pour tenir dedans : une unité de plus de 6 modèles est réduite à la fraction de modèles que le budget paie ; une unité de 6 modèles ou moins (monstre, char, seigneur…) garde ses dégâts
       mais démarre à cette fraction de ses PV (un monstre blessé frappe toujours aussi fort). En dessous de MIN_FRAC (10 %) de l'unité, la paire est ignorée. Retour : null (ignorée) ou {na, nb, ha, hb (facteurs de PV), fa, fb (fraction de l'unité, 1 = non ajusté)}. */
    const MIN_FRAC = 0.1;
    function plan(a, b, key) {
      const ca = capOf(a), cb = capOf(b);
      if (key === "count") { const n = Math.min(ca, cb); return {na: n, nb: n, ha: 1, hb: 1, fa: 1, fb: 1}; }
      const lo = Math.max(a[key], b[key]), hi = Math.min(ca * a[key], cb * b[key]);
      const budget = lo <= hi ? Math.max(lo, Math.min(BUDGET, hi)) : hi;
      const side = u => { const n = budget / u[key]; if (n >= 1) return {n, h: 1, f: 1}; if (n < MIN_FRAC) return null; return u.men > 6 ? {n, h: 1, f: n} : {n: 1, h: n, f: n}; };
      const A = side(a), B = side(b); if (!A || !B) return null;
      return {na: A.n, nb: B.n, ha: A.h, hb: B.h, fa: A.f, fb: B.f};
    }
    const withHp = (m, h) => h >= 1 ? m : {...(m || {}), hp: ((1 + ((m && m.hp) || 0) / 100) * h - 1) * 100};
    function duel(a, b, key, ma, mb) {   // ma / mb : modificateurs (mods du simulateur) de chaque camp, facultatifs
      const p = plan(a, b, key); if (!p) return NaN;
      const r = Sim.resolve({A: [{u: a, count: p.na, mods: withHp(ma, p.ha)}], B: [{u: b, count: p.nb, mods: withHp(mb, p.hb)}]}, NO_BONUS, {...OPTS, hold: {A: "auto", B: "auto"}});
      return (r.tot.A ? r.sA / r.tot.A : 0) - (r.tot.B ? r.sB / r.tot.B : 0);
    }
    /* Marge du duel a contre b avec les effets conditionnels du profil prof (facultatif) pour chaque camp. */
    function duelProf(a, b, key, prof) { return duel(a, b, key, condMods(prof, a, b), condMods(prof, b, a)); }

    const mean = (a, f) => a.reduce((s, x) => s + f(x), 0) / Math.max(1, a.length);
    const REF = Object.fromEntries(ROLES.map(r => { const us = units.filter(u => u.role === r); return [r, {role: r, armour: mean(us, u => u.armour), md: mean(us, u => u.md), men: mean(us, u => u.men), hp: mean(us, u => u.hp), rw: mean(us, u => u.rw || 0.65)}]; }));
    function dpsVs(u, d) { // dégâts/s d'un exemplaire de l'unité contre le défenseur de référence d (valeurs du simulateur, sans distance ni charge)
      const m = u.melee, r = u.ranged, arm = Math.min(100, d.armour), A = {role: d.role};
      let mel = 0, rng = 0;
      if (m.dmg + m.ap > 0) {
        const hit = Sim.clamp(35 + u.ma - d.md, 8, 90) / 100; let dm = m.dmg, ap = m.ap, bonus = Sim.isLarge(A) ? m.bvl : Sim.isInf(A) ? m.bvi : 0;
        if (bonus && dm + ap > 0) { const s = dm + ap; dm += bonus * dm / s; ap += bonus * ap / s; }
        mel = u.men * (u.men <= 6 ? 1 : Sim.SIM.ENGAGE) * hit * (dm * (1 - arm / 200) + ap) / Math.max(1, m.interval);
      }
      if (r && r.dmg + r.ap > 0) {
        let perShot = r.dmg * (1 - arm / 200) + r.ap;
        if (Sim.SIM.SPLASH && r.rad > 0 && ((r.xd || 0) > 0 || (r.xa || 0) > 0) && (d.men || 1) > 6) {
          const rw = d.rw || 0.65, cell = 4 * rw * rw * (Sim.isLarge(A) ? Sim.SIM.SPLASH_LARGE : 1);
          const extra = Sim.clamp(Sim.SIM.SPLASH_K * Math.PI * r.rad * r.rad / cell - 1, 0, Math.min(Sim.SIM.SPLASH_CAP, Math.max(0, (d.men || 1) - 1)));
          if (extra > 0) perShot += extra * Math.min(d.hp || 1e9, (r.xd || 0) * (1 - arm / 200) + (r.xa || 0));
        }
        rng = u.men * (r.share ?? 1) * r.shots * perShot * OPTS.acc / Math.max(1, r.reload);
      }
      return {mel, rng};
    }
    const isRanged = u => { if (["inf_ranged", "cav_ranged", "artillery"].includes(u.role)) return true; const d = dpsVs(u, {role: "inf_melee", armour: 40, md: 30}); return d.rng > 0 && d.rng >= d.mel; };
    
    function percentiles(vals) { // vals : tableau de nombres -> fonction valeur -> percentile 0..100 (100 = meilleur)
      const s = vals.slice().sort((a, b) => a - b);
      return v => { if (s.length < 2) return 100; let lo = 0, hi = s.length; while (lo < hi) { const m = (lo + hi) >> 1; s[m] < v ? lo = m + 1 : hi = m; } return Math.round(lo / (s.length - 1) * 100); };
    }

    /* Agrégats à partir de la matrice des marges M (n × n, M[i*n+j] = marge de i contre j, NaN = paire ignorée). */
    /* [identifiant, marge] ; si le duel a été ajusté au budget : [identifiant, marge, % de l'unité elle-même, % de l'adversaire] (100 = non ajusté) */
    function entry(i, j, m, key) { const p = key === "count" ? null : plan(units[i], units[j], key); return p && (p.fa < 1 || p.fb < 1) ? [units[j].id, r3(m), Math.round(p.fa * 100), Math.round(p.fb * 100)] : [units[j].id, r3(m)]; }
    function aggregate(key, M, skipped) {
      const roleIdx = Object.fromEntries(ROLES.map((r, k) => [r, k]));
      const rows = [];
      for (let i = 0; i < n; i++) {
        let w = 0, sum = 0, cnt = 0; const rw = new Float64Array(ROLES.length), rn = new Float64Array(ROLES.length), opp = [];
        for (let j = 0; j < n; j++) {
          const m = M[i * n + j]; if (i === j || Number.isNaN(m)) continue;
          const k = roleIdx[units[j].role], s = m > 0 ? 1 : m < 0 ? 0 : 0.5;
          w += s; sum += m; cnt++; rw[k] += s; rn[k]++; opp.push([j, m]);
        }
        opp.sort((x, y) => y[1] - x[1]);
        const dv = {}; ROLES.forEach((r, k) => dv[r] = rn[k] ? rw[k] / rn[k] : null);
        const dps = {}; ROLES.forEach(r => { const v = dpsVs(units[i], REF[r]); dps[r] = (v.mel + v.rng) / (key === "count" ? 100 : units[i][key]) * 100; }); // dégâts/s pour 100 de budget
        let adj = 0; if (key !== "count") for (const [j] of opp) { const p = plan(units[i], units[j], key); if (p && (p.fa < 1 || p.fb < 1)) adj++; }
        rows.push({i, wr: cnt ? w / cnt : 0, margin: cnt ? sum / cnt : 0, duels: cnt, dv, dps, opp, adj: cnt ? adj / cnt : 0});
      }
      // Typologie « anti » : percentiles dans chaque famille (mêlée / distance), sur la base adaptée à la famille
      const fam = units.map(isRanged), pct = {};
      for (const kind of [true, false]) for (const r of ROLES) {
        const sel = rows.filter(x => fam[x.i] === kind && (kind ? x.dps[r] > 0 : x.dv[r] != null));
        pct[kind + r] = percentiles(sel.map(x => kind ? x.dps[r] : x.dv[r]));
      }
      const out = {};
      for (const x of rows) {
        const u = units[x.i], ranged = fam[x.i];
        const scores = ROLES.map(r => [r, ranged ? (x.dps[r] > 0 ? pct[true + r](x.dps[r]) : 0) : (x.dv[r] != null ? pct[false + r](x.dv[r]) : 0)]);
        out[u.id] = {
          wr: r3(x.wr), margin: r3(x.margin), duels: x.duels,
          vs: Object.fromEntries(ROLES.map(r => [r, x.dv[r] == null ? null : r3(x.dv[r])])),
          dps: Object.fromEntries(ROLES.map(r => [r, Math.round(x.dps[r] * 10) / 10])),
          basis: ranged ? "dps" : "duels",
          anti: scores.filter(s => s[1] >= 75).sort((a, b) => b[1] - a[1]).slice(0, 3),
          adj: r3(x.adj),                                                           // part des duels où un des deux camps a dû être ajusté au budget
          best: x.opp.slice(0, 8).map(([j, m]) => entry(x.i, j, m, key)),
          worst: x.opp.slice(-8).reverse().map(([j, m]) => entry(x.i, j, m, key)),
        };
      }
      return {skipped, units: out};
    }
    return {n, ROLES, units, duel, duelProf, aggregate, plan, r3};
  }
  root.DuelCalc = {make, condMods, raceTags, CULT_TAGS, BUDGET, MAX_ARMY, OPTS};
  if (typeof module !== "undefined") module.exports = root.DuelCalc;
})(typeof window !== "undefined" ? window : globalThis);
