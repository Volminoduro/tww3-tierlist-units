#!/usr/bin/env node
/* Apprentissage hors navigateur des compositions d'armée par race : MEILLEURE RÉPONSE ITÉRÉE, sans répartition imposée par catégorie.
   Principe : à chaque tour, pour chaque race, une recherche évolutionnaire (même simulateur sim.js que le site) cherche les compositions qui battent le mieux, EN MOYENNE,
   les armées de référence du moment (une par race, jouées en bataille complète). Les meilleures compositions de chaque race deviennent les armées de référence du tour suivant :
   les adversaires sont ce qui marche réellement, pas un modèle posé à la main. Tout est gardé dans un ÉCHANTILLON (archive de tous les tours) : chaque tour remet en question les précédents
   (le panel contient les meilleures armées des `--history` derniers tours, pas seulement du dernier).
   Quantités : par paliers (QL) plutôt qu'au pas de 1 (18 ou 19 zombies, c'est la même armée) ; aucun plafond par unité autre que 20 unités et le budget (un bataillon de renom : 1 exemplaire).
   Pas de seigneur ni de héros dans cette première version. Départ (tour 0) : armées tirées au hasard pondéré par le taux de victoire en duel (data/duels.js), sans parts par catégorie.
   Sortie (JSON) : pour chaque race, les meilleures compositions finales (stratégie automatique des deux camps), les marges contre chaque race du panel (la matrice « contre X »), et les
   GRANDES LIGNES (présence et nombre moyen de chaque unité, part du coût par rôle, avec dispersion) sur les meilleures compositions.
   Usage : node tools/build_comps.js [--budget 10000] [--rounds 3] [--history 2] [--races a,b] [--pop 20] [--gens 25] [--top 12] [--seed 1] [--out data/comps_samples.json] [--threads N] */
const fs = require("fs"), path = require("path"), os = require("os");
const {Worker, isMainThread, parentPort, workerData} = require("worker_threads");
const Sim = require("../sim.js");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const BUDGET = +arg("budget", 10000), ROUNDS = +arg("rounds", 3), HISTORY = +arg("history", 2), POP = +arg("pop", 20), GENS = +arg("gens", 25), STALL = 6, TOP = +arg("top", 12), SEED = +arg("seed", 1);
const MAXN = 20, QL = [1, 2, 3, 4, 6, 8, 12, 16, 20];                                   // paliers de quantité
const OPTS = {dist: 400, acc: 0.4};                                                         // mêmes réglages que les duels et l'onglet Combat
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const D = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "units.json"), "utf8"));
(() => { const byGroup = {}, byCulture = {};                                                  // mêmes règles que prep.js : factions et races de chaque unité
  for (const [f, i] of Object.entries(D.facInfo)) { (byGroup[i.group] ??= []).push(f); (byCulture[i.culture] ??= []).push(f); }
  for (const u of D.units) { const s = new Set(u.facs || []); (u.groups || []).forEach(g => (byGroup[g] || []).forEach(f => s.add(f))); (u.cultures || []).forEach(c => (byCulture[c] || []).forEach(f => s.add(f)));
    u.factions = [...s]; u.races = new Set(u.factions.map(f => D.facInfo[f].culture)); } })();
const UL = D.units.filter(u => u.role !== "lord" && u.role !== "hero" && u.cost > 0 && u.men > 0 && u.hp > 0);   // unités de l'armée (indices stables)
const RACES = D.cultureOrder.filter(c => UL.some(u => u.races.has(c)));
const prot = (A) => { let f = 0, b = 0; for (const e of A) (Sim.isBack(e.u) ? (b += e.count) : (f += e.count)); return b ? Math.round(80 * Math.min(1, f / b)) : 0; };   // protection « Auto » de l'onglet Combat
const bon = p => ({arm: 0, dmg: 0, hp: 0, mor: 0, up: 0, prot: p});
const army = c => c.map(([i, n]) => ({u: UL[i], count: n}));

/* ---------- Worker : joue la composition contre chaque armée du panel ---------- */
if (!isMainThread) {
  let PANEL = [];
  parentPort.on("message", m => {
    if (m.type === "panel") { PANEL = m.panel.map(army); parentPort.postMessage({type: "ready"}); }
    else if (m.type === "eval") {
      const out = new Float64Array(PANEL.length), A = army(m.comp), pA = prot(A);
      PANEL.forEach((B, j) => { const r = Sim.resolve({A, B}, {A: bon(pA), B: bon(prot(B))}, {...OPTS, hold: m.auto ? {A: "auto", B: "auto"} : {A: false, B: false}});
        out[j] = (r.tot.A ? r.sA / r.tot.A : 0) - (r.tot.B ? r.sB / r.tot.B : 0); });
      parentPort.postMessage({type: "done", id: m.id, out});
    }
  });
  return;
}

/* ---------- Pool de workers (répartition dynamique) ---------- */
const NT = Math.max(1, +arg("threads", os.cpus().length));
const workers = Array.from({length: NT}, () => new Worker(__filename, {argv: process.argv.slice(2)}));
const setPanel = panel => Promise.all(workers.map(w => new Promise(res => { w.once("message", res); w.postMessage({type: "panel", panel}); })));
const evalAll = (comps, auto) => new Promise((res, rej) => {
  const out = new Array(comps.length); let next = 0, alive = workers.length, id = 0;
  if (!comps.length) return res(out);
  const feed = w => { if (next >= comps.length) { if (--alive === 0) res(out); return; }
    const k = next++, my = ++id;
    const on = m => { if (m.type === "done" && m.id === my) { w.off("message", on); out[k] = Array.from(m.out); feed(w); } };
    w.on("message", on); w.postMessage({type: "eval", id: my, comp: comps[k], auto}); };
  workers.forEach(feed);
});

/* ---------- Composition : [[indice d'unité, nombre]] trié ---------- */
const canon = c => c.filter(([, n]) => n > 0).sort((a, b) => a[0] - b[0]);
const ckey = c => canon(c).map(([i, n]) => i + "x" + n).join(",");
const costOf = c => c.reduce((a, [i, n]) => a + UL[i].cost * n, 0), countOf = c => c.reduce((a, [, n]) => a + n, 0);
const capOf = u => u.ror ? 1 : MAXN;
const up = (n, u) => { const l = QL.find(x => x > n); return Math.min(l ?? MAXN, capOf(u)); };            // palier suivant
const down = n => { const l = [...QL].reverse().find(x => x < n); return l ?? 0; };                      // palier précédent
const snap = (n, u) => { const l = [...QL].reverse().find(x => x <= n); return Math.min(l ?? 0, capOf(u)); };

/* Ajoute des unités (un palier à la fois) tant qu'il reste de la place et du budget ; tirage pondéré par le taux de victoire en duel (exposant k) parmi les unités de la race */
function fill(c, cand, wr, rnd, k = 3) {
  const m = new Map(c.map(([i, n]) => [i, n]));
  for (;;) {
    const total = [...m.values()].reduce((a, b) => a + b, 0), spent = [...m].reduce((a, [i, q]) => a + UL[i].cost * q, 0);
    const ok = cand.filter(i => { const cur = m.get(i) || 0, nx = up(cur, UL[i]); return nx > cur && total + nx - cur <= MAXN && spent + (nx - cur) * UL[i].cost <= BUDGET; });
    if (!ok.length) break;
    const w = ok.map(i => Math.pow(wr(i), k) * (m.has(i) ? 1.5 : 1)), s = w.reduce((a, b) => a + b, 0); let r = rnd() * s, j = 0;
    while (j < ok.length - 1 && (r -= w[j]) > 0) j++;
    m.set(ok[j], up(m.get(ok[j]) || 0, UL[ok[j]]));
  }
  return canon([...m]);
}
function trim(c, rnd) {
  let a = c.map(([i, n]) => [i, snap(n, UL[i])]).filter(([, n]) => n > 0);
  while (a.length && (countOf(a) > MAXN || costOf(a) > BUDGET)) { const k = Math.floor(rnd() * a.length), nn = down(a[k][1]); if (nn <= 0) a.splice(k, 1); else a[k][1] = nn; }
  return canon(a);
}

/* ---------- Taux de victoire en duel (data/duels.js) : sert seulement à orienter les tirages ---------- */
const WR = (() => { const t = fs.readFileSync(path.join(__dirname, "..", "data", "duels.js"), "utf8").replace(/^window\.TWW3_DUELS=/, "").replace(/;$/, ""), o = JSON.parse(t.startsWith("JSON.parse(") ? JSON.parse(t.slice(11, -1)) : t);
  return id => (o.modes.cost[id] && o.modes.cost[id].wr) || 0.2; })();

/* ---------- Recherche évolutionnaire pour une race contre un panel (déjà envoyé aux workers) ---------- */
async function search(race, rnd) {
  const cand = UL.map((u, i) => i).filter(i => UL[i].races.has(race)), wr = i => WR(UL[i].id), seen = new Map();
  const score = async cs => { const todo = [], ks = new Set();
    for (const c of cs) { const k = ckey(c); if (!seen.has(k) && !ks.has(k)) { ks.add(k); todo.push(c); } }
    const res = await evalAll(todo, false);
    todo.forEach((c, q) => seen.set(ckey(c), {c: canon(c), m: res[q], s: res[q].reduce((a, b) => a + b, 0) / res[q].length}));
    return cs.map(c => seen.get(ckey(c))); };
  const randomComp = () => fill([], cand, wr, rnd, 2 + Math.floor(rnd() * 3));
  const mutate = c => { const a = c.map(x => x.slice()), r = rnd();
    if (r < 0.35) { for (let k = 0, n = 1 + Math.floor(rnd() * 3); k < n && a.length; k++) { const j = Math.floor(rnd() * a.length), nn = down(a[j][1]); if (nn <= 0) a.splice(j, 1); else a[j][1] = nn; } }
    else if (r < 0.75 && a.length) { const j = Math.floor(rnd() * a.length), role = UL[a[j][0]].role, alt = cand.filter(i => UL[i].role === role && i !== a[j][0]);
      if (alt.length) { const i = alt[Math.floor(rnd() * alt.length)], n = a[j][1]; a.splice(j, 1); const e = a.find(x => x[0] === i); if (e) e[1] = Math.max(e[1], n); else a.push([i, n]); } }
    else if (a.length) a.splice(Math.floor(rnd() * a.length), 1);
    return fill(trim(canon(a), rnd), cand, wr, rnd, 2); };
  const cross = (x, y) => { const mx = new Map(x), my = new Map(y), c = []; new Set([...mx.keys(), ...my.keys()]).forEach(i => { const n = rnd() < 0.5 ? mx.get(i) || 0 : my.get(i) || 0; if (n) c.push([i, n]); }); return fill(trim(canon(c), rnd), cand, wr, rnd, 2); };
  let pop = await score(Array.from({length: POP}, randomComp)), best = -Infinity, stall = 0;
  for (let g = 1; g <= GENS && stall < STALL; g++) {
    pop.sort((a, b) => b.s - a.s);
    if (pop[0].s > best + 0.002) { best = pop[0].s; stall = 0; } else stall++;
    const elite = pop.slice(0, 4), pick = () => { const a = pop[Math.floor(rnd() * pop.length)], b = pop[Math.floor(rnd() * pop.length)]; return a.s > b.s ? a : b; };
    const kids = []; while (kids.length < POP - elite.length) { const r = rnd(); kids.push(r < 0.5 ? cross(pick().c, pick().c) : r < 0.85 ? mutate(pick().c) : randomComp()); }
    pop = elite.concat(await score(kids));
  }
  return [...seen.values()].sort((a, b) => b.s - a.s);
}

/* Meilleures compositions DIFFÉRENTES (au moins 4 exemplaires d'écart), rejouées avec la stratégie automatique des deux camps */
const dist = (x, y) => { const m = new Map(x); let d = 0; y.forEach(([i, n]) => { d += Math.abs((m.get(i) || 0) - n); m.delete(i); }); m.forEach(n => { d += n; }); return d; };
async function finalists(found) {
  const keep = []; for (const x of found) { if (keep.length >= TOP * 2) break; if (keep.every(y => dist(x.c, y.c) >= 4)) keep.push(x); }
  const fin = await evalAll(keep.map(x => x.c), true);
  return keep.map((x, q) => ({c: x.c, m: fin[q], s: fin[q].reduce((a, b) => a + b, 0) / fin[q].length})).sort((a, b) => b.s - a.s).slice(0, TOP);
}

/* Grandes lignes : présence, nombre moyen et part du coût par rôle sur les meilleures compositions */
function outline(top) {
  const pres = new Map(), roleShare = {};
  for (const x of top) { const cost = costOf(x.c), byRole = {};
    for (const [i, n] of x.c) { const p = pres.get(i) || {k: 0, n: 0, min: 99, max: 0}; p.k++; p.n += n; p.min = Math.min(p.min, n); p.max = Math.max(p.max, n); pres.set(i, p); byRole[UL[i].role] = (byRole[UL[i].role] || 0) + UL[i].cost * n / cost; }
    for (const r of new Set([...Object.keys(byRole), ...Object.keys(roleShare)])) (roleShare[r] ??= []).push(byRole[r] || 0); }
  const stat = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return {moy: +(a.reduce((x, y) => x + y, 0) / n).toFixed(3), min: +s[0].toFixed(3), max: +s[n - 1].toFixed(3)}; };
  return {
    unites: [...pres].map(([i, p]) => ({id: UL[i].id, nom: UL[i].name, role: UL[i].role, presence: +(p.k / top.length).toFixed(2), nbMoyen: +(p.n / p.k).toFixed(1), nbMin: p.min, nbMax: p.max})).sort((a, b) => b.presence - a.presence || b.nbMoyen - a.nbMoyen),
    partCoutParRole: Object.fromEntries(Object.entries(roleShare).map(([r, a]) => [r, stat(a)]).sort((a, b) => b[1].moy - a[1].moy))};
}

/* ---------- Boucle principale : meilleure réponse itérée ---------- */
(async () => {
  const only = arg("races", "") ? arg("races").split(",") : RACES, t0 = Date.now();
  const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(5)} s]`, ...a);
  const hist = {};                                                    // race -> [armée du tour 0, du tour 1, …] (la meilleure de chaque tour)
  RACES.forEach((r, k) => { const cand = UL.map((u, i) => i).filter(i => UL[i].races.has(r)); hist[r] = [fill([], cand, i => WR(UL[i].id), mulberry(SEED * 1000 + k), 6)]; });
  const archive = {};
  for (let round = 1; round <= ROUNDS; round++) {
    // panel : les meilleures armées des HISTORY derniers tours de chaque race
    const panel = [], labels = []; for (const r of RACES) hist[r].slice(-HISTORY).forEach((c, k, a) => { panel.push(c); labels.push({race: r, tour: hist[r].length - a.length + k}); });
    await setPanel(panel);
    log(`tour ${round}/${ROUNDS} : panel de ${panel.length} armées, recherche pour ${only.length} race(s)`);
    const next = {};
    for (const [k, race] of only.entries()) {
      const rnd = mulberry(SEED * 100003 + round * 1009 + RACES.indexOf(race));
      const found = await search(race, rnd), top = await finalists(found);
      next[race] = top[0].c; (archive[race] ??= []).push({tour: round, panel: labels, top: top.map(x => ({c: x.c.map(([i, n]) => [UL[i].id, n]), s: +x.s.toFixed(4), m: x.m.map(v => +v.toFixed(3))})), grandesLignes: outline(top), vues: found.length});
      log(`  ${race.replace(/^wh\d?_?(main_|dlc\d+_)?/, "")} : note ${(top[0].s * 100).toFixed(0)}, ${found.length} compositions jouées, ${top[0].c.map(([i, n]) => n + "×" + UL[i].name).join(", ")}`);
    }
    for (const r of only) hist[r].push(next[r]);                      // les races non recherchées gardent leur armée précédente
  }
  const out = path.resolve(__dirname, "..", arg("out", "data/comps_samples.json"));
  fs.writeFileSync(out, JSON.stringify({version: 1, budget: BUDGET, tours: ROUNDS, historique: HISTORY, graine: SEED, paliers: QL, races: RACES, archive}, null, 1));
  log("écrit", out);
  workers.forEach(w => w.terminate());
})();
