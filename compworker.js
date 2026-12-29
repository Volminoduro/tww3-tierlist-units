"use strict";
/* Web Worker de l'onglet Compositions (comps.js) : joue des batailles armée contre armée avec le même simulateur que l'onglet Combat (sim.js, resolve : stratégie automatique de chaque camp).
   Messages : {type: "init", units, panel} -> {type: "ready"} ; panel = armées de référence [[indice d'unité, nombre], …].
   lordA : indice du seigneur ajouté à chaque composition (−1 : aucun) ; les armées du panel contiennent déjà le leur.
   vsA : tables {indice d'unité : mods} des effets « race adverse » du camp cherché (une par signature d'étiquettes) ; vsOf[j] : table à utiliser contre l'armée de référence j (−1 : aucune). Absents si aucun effet ne s'applique.
   {type: "eval", id, comps: [[[indice, nombre], …], …], auto} -> {type: "done", id, out: Float32Array (comps × panel : marge de la composition contre chaque armée de référence)}.
   auto : stratégie automatique de chaque camp (charge, marche, tenir, garder ses distances : jusqu'à 8 batailles) ; sinon les deux camps chargent (1 bataille, pour la recherche).
   Marge = part du coût de départ encore en vie chez la composition − la même part chez l'adversaire (entre −1 et 1 ; > 0 = victoire). */
{ const q = new URLSearchParams(self.location.search), v = k => q.get(k) ? "?v=" + q.get(k) : "";   // versions (?v=) passées par comps.js : jamais un sim.js périmé du cache
  importScripts("sim.js" + v("sim")); }
let U = null, PANEL = null, LORD = -1, VSA = null, VSOF = null;
const OPTS = {dist: 400, acc: 0.4};                                    // mêmes réglages par défaut que l'onglet Combat et les duels précalculés
const army = spec => spec.map(([i, n, mods]) => mods ? {u: U[i], count: n, mods} : {u: U[i], count: n});   // mods : effets d'armée du seigneur adverse (panel)
/* Protection de l'arrière « Auto » de l'onglet Combat : 80 % si au moins autant d'unités de ligne que d'unités de tir (au prorata sinon) */
const prot = a => { let f = 0, b = 0; for (const e of a) (self.TWW3Sim.isBack(e.u) ? (b += e.count) : (f += e.count)); return 100; };
const bon = p => ({arm: 0, dmg: 0, hp: 0, mor: 0, up: 0, prot: p});
onmessage = e => {
  const m = e.data;
  if (m.type === "init") { U = m.units; LORD = m.lordA ?? -1; VSA = m.vsA || null; VSOF = m.vsOf || null; PANEL = m.panel.map(army); postMessage({type: "ready"}); }
  else if (m.type === "eval") {
    const P = PANEL.length, out = new Float32Array(m.comps.length * P), cut = m.cutoff, minN = m.minN || 6;
    let played = 0, pruned = 0;
    m.comps.forEach((c, k) => {
      const spec = LORD >= 0 ? [[LORD, 1]].concat(c) : c, A = army(spec), AV = [], pA = prot(A), off = k * P;   // seigneur de la composition (s'il combat) : toujours présent, hors recherche
      let sum = 0;
      for (let j = 0; j < P; j++) {
        const B = PANEL[j], t = VSOF ? VSOF[j] : -1;
        const r = self.TWW3Sim.resolve({A: t < 0 ? A : AV[t] ||= army(spec.map(([i, n]) => [i, n, VSA[t][i]])), B}, {A: bon(pA), B: bon(prot(B))}, {...OPTS, hold: m.auto ? {A: "auto", B: "auto"} : {A: false, B: false}});
        const v = (r.tot.A ? r.sA / r.tot.A : 0) - (r.tot.B ? r.sB / r.tot.B : 0);
        out[off + j] = v; sum += v; played++;
        if (cut != null && j + 1 >= minN && j + 1 < P && (sum / (j + 1)) < cut) {
          const avg = sum / (j + 1);
          for (let q = j + 1; q < P; q++) out[off + q] = avg;   // écartée tôt : moyenne partielle reconduite sur le reste du panel
          pruned++; break;
        }
      }
    });
    postMessage({type: "done", id: m.id, out, played, pruned}, [out.buffer]);
  }
};
