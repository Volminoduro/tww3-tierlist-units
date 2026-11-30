#!/usr/bin/env node
/* Apprentissage hors navigateur des compositions d'armée par race : MEILLEURE RÉPONSE ITÉRÉE, sans répartition imposée par catégorie.
   Principe : à chaque tour, pour chaque race, une recherche évolutionnaire (même simulateur sim.js que le site) cherche les compositions qui battent le mieux, EN MOYENNE,
   les armées de référence du moment (une par race, jouées en bataille complète). Les meilleures compositions de chaque race deviennent les armées de référence du tour suivant :
   les adversaires sont ce qui marche réellement, pas un modèle posé à la main. Tout est gardé dans un ÉCHANTILLON (archive de tous les tours) : chaque tour remet en question les précédents
   (le panel contient les meilleures armées des `--history` derniers tours, pas seulement du dernier).
   Quantités : par paliers (QL) plutôt qu'au pas de 1 (18 ou 19 zombies, c'est la même armée) ; aucun plafond par unité autre que 20 unités et le budget (un bataillon de renom : 1 exemplaire).
   Pas de seigneur ni de héros dans cette première version. Départ (tour 0) : armées tirées au hasard pondéré par le taux de victoire en duel (data/duels.js), sans parts par catégorie.
   Recherche PAR FACTION : une armée ne vient que d'une faction (les unités d'une race entière mélangeraient des unités propres à une seule faction). Les factions dont la liste d'unités est strictement
   identique forment une CLASSE (64 classes pour 359 factions) ; une recherche par classe. Panel adverse (--panel) : « race » (défaut) = pour chaque race, l'armée de sa meilleure classe du tour ;
   « class » = l'armée de chaque classe (une armée par faction adverse, ≈ 2,5 fois plus lourd).
   Sortie (JSON) : pour chaque classe, les meilleures compositions finales (stratégie automatique des deux camps), les marges contre chaque race du panel (la matrice « contre X »), et les
   GRANDES LIGNES (présence et nombre moyen de chaque unité, part du coût par rôle, avec dispersion) sur les meilleures compositions.
   Mode (--mode) : « pool » (défaut, battle royale continu avec notes Elo, voir poolMain) ou « rounds » (meilleure réponse par tours, ci-dessus).
   Usage : node tools/build_comps.js [--mode pool|rounds] [--steps 40] [--state data/comps_state.json] [--newseeds 2] [--reset] [--commit : commit local des deux fichiers de résultat] [--retired (garde la liste des armées retirées : très volumineux)] [--kids 16] [--budget 10000] [--rounds 3] [--history 2] [--panel race|class] [--only faction_ou_race,…] [--pop 20] [--gens 25] [--top 12] [--seed 1] [--out data/comps_samples.json] [--threads N] */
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
const NF = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "names_fr.js"), "utf8").replace(/^window\.TWW3_NAMES_FR=/, "").replace(/;\s*$/, "")); } catch (e) { return {}; } })();
const unitName = u => (NF.units && NF.units[u.id]) || u.name, facName = f => { const t = (NF.factions && NF.factions[f]) || D.factions[f] || f; return /\{\{/.test(t) ? f.replace(/^wh\d?_(main|dlc\d+)_[a-z]{3}_/, "").replace(/_/g, " ") : t; };   // clé de traduction non résolue : repli sur la clé de la faction
/* Classes de rosters : factions dont la liste d'unités (hors seigneurs et héros) est strictement la même ; au moins 8 unités */
const CLASSES = (() => { const by = new Map();
  for (const f of Object.keys(D.facInfo)) { const r = UL.map((u, i) => u.factions.includes(f) ? i : -1).filter(i => i >= 0); if (r.length < 8) continue; const k = r.join(","); if (!by.has(k)) by.set(k, {roster: r, factions: []}); by.get(k).factions.push(f); }
  return [...by.values()].map(c => { c.factions.sort((a, b) => D.facInfo[a].sort - D.facInfo[b].sort); c.main = c.factions[0]; c.race = D.facInfo[c.main].culture; c.key = c.main; c.label = facName(c.main) + (c.factions.length > 1 ? ` (+${c.factions.length - 1})` : ""); return c; })
    .sort((a, b) => RACES.indexOf(a.race) - RACES.indexOf(b.race) || D.facInfo[a.main].sort - D.facInfo[b.main].sort); })();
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
async function search(cls, rnd) {
  const cand = cls.roster, wr = i => WR(UL[i].id), seen = new Map();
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
async function finalists(found, byFound = false) {   // byFound : on garde l'ordre de « found » (mode pool : par note Elo) ; la stratégie automatique ne sert alors qu'à calculer les marges « contre X »
  const keep = []; for (const x of found) { if (keep.length >= TOP * 2) break; if (keep.every(y => dist(x.c, y.c) >= 4)) keep.push(x); }
  const fin = await evalAll(keep.map(x => x.c), true);
  const out = keep.map((x, q) => ({c: x.c, m: fin[q], s: fin[q].reduce((a, b) => a + b, 0) / fin[q].length, r: x.s}));
  return (byFound ? out.sort((a, b) => b.r - a.r) : out.sort((a, b) => b.s - a.s)).slice(0, TOP);
}

/* Grandes lignes : présence, nombre moyen et part du coût par rôle sur les meilleures compositions */
function outline(top) {
  const pres = new Map(), roleShare = {};
  for (const x of top) { const cost = costOf(x.c), byRole = {};
    for (const [i, n] of x.c) { const p = pres.get(i) || {k: 0, n: 0, min: 99, max: 0}; p.k++; p.n += n; p.min = Math.min(p.min, n); p.max = Math.max(p.max, n); pres.set(i, p); byRole[UL[i].role] = (byRole[UL[i].role] || 0) + UL[i].cost * n / cost; }
    for (const r of new Set([...Object.keys(byRole), ...Object.keys(roleShare)])) (roleShare[r] ??= []).push(byRole[r] || 0); }
  const stat = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return {moy: +(a.reduce((x, y) => x + y, 0) / n).toFixed(3), min: +s[0].toFixed(3), max: +s[n - 1].toFixed(3)}; };
  return {
    unites: [...pres].map(([i, p]) => ({id: UL[i].id, nom: unitName(UL[i]), role: UL[i].role, presence: +(p.k / top.length).toFixed(2), nbMoyen: +(p.n / p.k).toFixed(1), nbMin: p.min, nbMax: p.max})).sort((a, b) => b.presence - a.presence || b.nbMoyen - a.nbMoyen),
    partCoutParRole: Object.fromEntries(Object.entries(roleShare).map(([r, a]) => [r, stat(a)]).sort((a, b) => b[1].moy - a[1].moy))};
}

/* ---------- Mode « pool » (défaut) : battle royale continu, classement Elo ----------
   Un seul pool d'armées pour toutes les factions, sans tours. À chaque pas, pour chaque classe de factions : des candidats (croisements, mutations, tirages) issus des armées actives de la classe
   (tournoi sur la note) sont joués contre un échantillon d'adversaires du pool (le champion de la classe, des champions d'autres classes, quelques membres au hasard). La note du candidat est celle
   qui explique ses résultats contre ces adversaires (maximum de vraisemblance, échelle Elo, score d'une bataille = (marge + 1) / 2) ; les adversaires bougent un peu (facteur K faible) : le système
   reste cohérent et les notes se comparent dans le temps. Un candidat entre toujours dans le pool. Une armée est RETIRÉE seulement quand elle est trop faible (battue dans ≥ 90 % de ses parties,
   au moins 30 jouées) ou pour borner la taille du pool d'une classe (les plus mal notées) ; jamais pour son âge, jamais un meilleur. Une classe garde au moins 3 armées actives. Les armées retirées
   restent dans la sortie avec leur note finale. */
const R0 = 1500, ELO = 400, KOPP = 6, MAXACTIVE = 24, MINACTIVE = 3, LOSS_MAX = 0.9, LOSS_MIN_GAMES = 30, SAMPLE_CH = 19, SAMPLE_RND = 10;
const expected = (r, ro) => 1 / (1 + Math.pow(10, (ro - r) / ELO));
function fitRating(ros, sc) {                                              // note R telle que la somme des scores attendus = somme des scores obtenus (bissection)
  const target = sc.reduce((a, b) => a + b, 0); let lo = 300, hi = 3300;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; ros.reduce((a, ro) => a + expected(mid, ro), 0) < target ? lo = mid : hi = mid; }
  return (lo + hi) / 2;
}
async function poolMain() {
  const onlyArg = arg("only", ""), only = onlyArg ? CLASSES.filter(c => onlyArg.split(",").some(k => c.factions.includes(k) || c.race === k)) : CLASSES, STEPS = +arg("steps", 40), KIDS = +arg("kids", 16);
  const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(5)} s]`, ...a);
  const pool = new Map(CLASSES.map(c => [c, []])), keys = new Map(CLASSES.map(c => [c, new Set()])), retired = new Map(CLASSES.map(c => [c, []]));
  let uid = 0;
  const add = (cls, c, rating, step) => { keys.get(cls).add(ckey(c)); const a = {id: ++uid, cls, c: canon(c), rating, games: 0, wins: 0, losses: 0, born: step}; pool.get(cls).push(a); return a; };
  /* ÉTAT PERSISTANT : les armées actives (et leurs notes) sont gardées d'un run à l'autre (--state, data/comps_state.json). Un nouveau run repart de l'état précédent : les meilleures armées sont conservées et
     ré-affrontent les nouveaux candidats ; seules des armées neuves (--newseeds par classe, tirées avec une graine propre au run) sont ajoutées. Si le MODÈLE a changé (sim.js, duelcalc.js, données, budget :
     empreinte fp), on garde les compositions (si elles sont encore valables) mais plus les notes : tout est recalibré. --reset ignore l'état. */
  const crypto = require("crypto"), STATE = path.resolve(__dirname, "..", arg("state", "data/comps_state.json")), NEWSEEDS = +arg("newseeds", 2);
  const FP = crypto.createHash("sha1").update(["sim.js", "duelcalc.js", "data/units.json"].map(f => fs.readFileSync(path.join(__dirname, "..", f))).join("\0") + JSON.stringify([BUDGET, QL, MAXN])).digest("hex").slice(0, 16);
  let saved = null; if (!process.argv.includes("--reset")) { try { saved = JSON.parse(fs.readFileSync(STATE, "utf8")); } catch (e) { saved = null; } }
  const sameModel = !!saved && saved.fp === FP, baseStep = saved ? saved.pas || 0 : 0, idIdx = new Map(UL.map((u, i) => [u.id, i]));
  let restored = 0, dropped = 0;
  CLASSES.forEach((c, k) => {
    const ro = new Set(c.roster), mine = saved && saved.classes && saved.classes[c.key] || [];
    const rnd = mulberry(SEED * 1000 + k + baseStep * 65537);
    for (const a of mine) { let comp = a.c.map(([id, n]) => [idIdx.get(id), n]);
      if (comp.some(([i, n]) => i === undefined || !ro.has(i) || !(n >= 1))) { dropped++; continue; }                         // unité disparue ou hors roster : abandonnée
      if (countOf(comp) > MAXN || costOf(comp) > BUDGET) comp = trim(comp, rnd);                                              // budget plus bas : réparée (retire des exemplaires) plutôt qu'abandonnée
      if (!comp.length || keys.get(c).has(ckey(comp))) { dropped++; continue; }
      const x = add(c, comp, sameModel ? a.rating : R0, a.born || 0); if (sameModel) { x.games = a.games; x.wins = a.wins; x.losses = a.losses; } restored++; }
    const fresh = mine.length ? NEWSEEDS : 4;
    for (let q = 0, tries = 0; q < fresh && tries < 20; tries++) { const comp = fill([], c.roster, i => WR(UL[i].id), rnd, 2 + (q + tries) % 4); if (!keys.get(c).has(ckey(comp))) { add(c, comp, R0, baseStep); q++; } }
  });
  log(saved ? `état repris : ${restored} armées (${dropped} abandonnées), modèle ${sameModel ? "inchangé" : "CHANGÉ : notes recalculées"}, ${baseStep} pas déjà joués` : "pas d'état : départ à neuf");
  const champion = c => pool.get(c).reduce((b, a) => a.rating > b.rating ? a : b);
  const rndAll = mulberry(SEED * 7919 + baseStep);
  const sampleOpp = cls => { const others = CLASSES.filter(c => c !== cls), opp = [champion(cls)];
    for (const c of others.slice().sort(() => rndAll() - 0.5).slice(0, SAMPLE_CH)) opp.push(champion(c));
    for (let q = 0; q < SAMPLE_RND; q++) { const m = pool.get(others[Math.floor(rndAll() * others.length)]); opp.push(m[Math.floor(rndAll() * m.length)]); }
    return opp; };
  const recenter = () => { const all = [...pool.values()].flat(); if (!all.length) return; const d = R0 - all.reduce((a, x) => a + x.rating, 0) / all.length; all.forEach(x => { x.rating += d; }); };   // les notes n'ont de sens que par différence : on recale la moyenne (pas d'inflation)
  /* Calibrage : armées sans partie (neuves, ou toutes si le modèle a changé) jouées contre un échantillon du pool ; plusieurs passes si tout est à refaire (les notes des adversaires se précisent) */
  const calibrate = async passes => {
    for (let p = 0; p < passes; p++) for (const cls of CLASSES) {
      const todo = pool.get(cls).filter(a => !sameModel || a.games === 0); if (!todo.length) continue;
      const opp = sampleOpp(cls).filter(o => !todo.includes(o)); if (!opp.length) continue;
      await setPanel(opp.map(a => a.c)); const res = await evalAll(todo.map(a => a.c), false);
      todo.forEach((a, q) => { const sc = res[q].map(m => (m + 1) / 2); a.rating = fitRating(opp.map(o => o.rating), sc);
        if (p === 0) { a.games = 0; a.wins = 0; a.losses = 0; } res[q].forEach(m => { a.games++; m > 0 ? a.wins++ : a.losses++; }); });
    }
    recenter(); };
  const need = [...pool.values()].flat().some(a => a.games === 0);
  if (need) { await calibrate(sameModel ? 1 : 3); log("calibrage fait"); }
  for (let step = baseStep + 1; step <= baseStep + STEPS; step++) {
    let mean = 0, nm = 0;
    for (const cls of only) {
      const rnd = mulberry(SEED * 100003 + step * 1009 + CLASSES.indexOf(cls)), mine = pool.get(cls), cand = cls.roster, wr = i => WR(UL[i].id);
      const pick = () => { const a = mine[Math.floor(rnd() * mine.length)], b = mine[Math.floor(rnd() * mine.length)]; return a.rating > b.rating ? a : b; };
      const mutate = c => { const a = c.map(x => x.slice()), r = rnd();
        if (r < 0.35) { for (let k = 0, n = 1 + Math.floor(rnd() * 3); k < n && a.length; k++) { const j = Math.floor(rnd() * a.length), nn = down(a[j][1]); if (nn <= 0) a.splice(j, 1); else a[j][1] = nn; } }
        else if (r < 0.75 && a.length) { const j = Math.floor(rnd() * a.length), role = UL[a[j][0]].role, alt = cand.filter(i => UL[i].role === role && i !== a[j][0]);
          if (alt.length) { const i = alt[Math.floor(rnd() * alt.length)], n = a[j][1]; a.splice(j, 1); const e = a.find(x => x[0] === i); if (e) e[1] = Math.max(e[1], n); else a.push([i, n]); } }
        else if (a.length) a.splice(Math.floor(rnd() * a.length), 1);
        return fill(trim(canon(a), rnd), cand, wr, rnd, 2); };
      const cross = (x, y) => { const mx = new Map(x), my = new Map(y), c = []; new Set([...mx.keys(), ...my.keys()]).forEach(i => { const n = rnd() < 0.5 ? mx.get(i) || 0 : my.get(i) || 0; if (n) c.push([i, n]); }); return fill(trim(canon(c), rnd), cand, wr, rnd, 2); };
      const kids = [], parent = new Map();
      for (let tries = 0; kids.length < KIDS && tries < KIDS * 4; tries++) { const r = rnd(); const p = pick(), q = pick(); const c = r < 0.5 ? cross(p.c, q.c) : r < 0.85 ? mutate(p.c) : fill([], cand, wr, rnd, 2 + Math.floor(rnd() * 3));
        const k = ckey(c); if (!c.length || keys.get(cls).has(k)) continue; keys.get(cls).add(k); kids.push(c); parent.set(c, p); }
      if (!kids.length) continue;
      // adversaires : le champion de la classe, des champions d'autres classes, quelques membres au hasard d'autres classes
      const opp = sampleOpp(cls);
      await setPanel(opp.map(a => a.c));
      const res = await evalAll(kids, false);
      kids.forEach((c, q) => {
        const sc = res[q].map(m => (m + 1) / 2), R = fitRating(opp.map(a => a.rating), sc), a = add(cls, c, R, step);
        opp.forEach((o, j) => { const win = res[q][j] > 0; a.games++; o.games++; if (win) { a.wins++; o.losses++; } else { a.losses++; o.wins++; } o.rating += KOPP * ((1 - sc[j]) - expected(o.rating, R)); });
        mean += R; nm++;
      });
      // retrait : trop faibles seulement (battues dans ≥ 90 % de leurs parties) ; borne de taille : les plus mal notées ; au moins MINACTIVE armées restent
      const sorted = pool.get(cls).sort((a, b) => b.rating - a.rating), keep = [];
      sorted.forEach((a, rank) => { const weak = a.games >= LOSS_MIN_GAMES && a.losses / a.games >= LOSS_MAX; if (rank < MINACTIVE || (!weak && keep.length < MAXACTIVE)) keep.push(a); else retired.get(cls).push({...a, retiredAt: step}); });
      pool.set(cls, keep);
    }
    recenter();
    if ((step - baseStep) % 2 === 0 || step === baseStep + STEPS) { const ch = only.map(c => champion(c).rating).sort((a, b) => b - a); log(`pas ${step - baseStep}/${STEPS} : note moyenne des candidats ${nm ? (mean / nm).toFixed(0) : "-"}, champions ${ch[0].toFixed(0)} … ${ch[ch.length - 1].toFixed(0)}, ${[...pool.values()].reduce((a, l) => a + l.length, 0)} armées actives`); }
  }
  // phase finale : meilleures compositions de chaque classe rejouées avec la stratégie automatique contre les champions de TOUTES les classes
  const champs = CLASSES.map(c => champion(c)); await setPanel(champs.map(a => a.c));
  const labels = CLASSES.map(c => ({faction: c.main, race: c.race})), classes = {};
  for (const cls of only) {
    const act = pool.get(cls).slice().sort((a, b) => b.rating - a.rating), found = act.map(a => ({c: a.c, m: null, s: a.rating})), top = await finalists(found, true), byKey = new Map(act.map(a => [ckey(a.c), a]));
    classes[cls.key] = {faction: cls.main, nom: cls.label, race: cls.race, factions: cls.factions, unites: cls.roster.length,
      top: top.map(x => { const a = byKey.get(ckey(x.c)); return {c: x.c.map(([i, n]) => [UL[i].id, n]), noteAuto: +x.s.toFixed(4), m: x.m.map(v => +v.toFixed(3)), elo: Math.round(a.rating), parties: a.games, victoires: a.wins}; }),
      grandesLignes: outline(top), actives: act.length, retirees: retired.get(cls).length,
      retireesListe: !process.argv.includes("--retired") ? undefined : retired.get(cls).map(a => ({c: a.c.map(([i, n]) => [UL[i].id, n]), elo: Math.round(a.rating), parties: a.games, victoires: a.wins, ne: a.born, retire: a.retiredAt}))};
    log(`  ${cls.label} : elo ${Math.round(act[0].rating)}, ${act.length} actives / ${retired.get(cls).length} retirées, ${top[0].c.map(([i, n]) => n + "×" + unitName(UL[i])).join(", ")}`);
  }
  const out = path.resolve(__dirname, "..", arg("out", "data/comps_pool.json"));
  /* Un run partiel (--only) ne doit pas effacer les autres classes : on fusionne avec le résultat précédent s'il vient du même modèle (empreinte) */
  let prev = null; try { prev = JSON.parse(fs.readFileSync(out, "utf8")); } catch (e) { prev = null; }
  const keepOld = prev && prev.fp === FP && prev.classes ? prev.classes : {};
  fs.writeFileSync(out, JSON.stringify({version: 3, mode: "pool", fp: FP, budget: BUDGET, pas: baseStep + STEPS, graine: SEED, paliers: QL, panelFinal: labels, classes: {...keepOld, ...classes}}));
  const state = {version: 1, fp: FP, pas: baseStep + STEPS, budget: BUDGET, classes: Object.fromEntries(CLASSES.map(c => [c.key, pool.get(c).map(a => ({c: a.c.map(([i, n]) => [UL[i].id, n]), rating: Math.round(a.rating * 10) / 10, games: a.games, wins: a.wins, losses: a.losses, born: a.born}))]))};
  fs.writeFileSync(STATE, JSON.stringify(state)); log("écrit", out, "et l'état", STATE); workers.forEach(w => w.terminate());
  if (process.argv.includes("--commit")) {   // les résultats vivent dans le dépôt : commit local (le push reste à faire à la main)
    const {execFileSync} = require("child_process"), root = path.resolve(__dirname, ".."), git = (...a) => execFileSync("git", ["-C", root, ...a], {encoding: "utf8"});
    try { git("add", "--", out, STATE); git("commit", "-m", `Compositions : ${STEPS} pas de plus (${baseStep + STEPS} au total), ${only.length} classe(s) de factions\n\nRésultat : ${path.relative(root, out)} ; état : ${path.relative(root, STATE)}`, "--", out, STATE); log("commit fait (à pousser)"); }
    catch (e) { log("commit impossible :", String(e.stderr || e.message).split("\n")[0]); }
  }
}

/* ---------- Boucle principale : meilleure réponse itérée ---------- */
(async () => {
  if (arg("mode", "pool") === "pool") return poolMain();
  const onlyArg = arg("only", ""), only = onlyArg ? CLASSES.filter(c => onlyArg.split(",").some(k => c.factions.includes(k) || c.race === k)) : CLASSES, t0 = Date.now(), PANEL = arg("panel", "race");
  const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(5)} s]`, ...a);
  const hist = new Map(), last = new Map();                           // classe -> [armée du tour 0, du tour 1, …] (la meilleure de chaque tour) ; note du dernier tour
  CLASSES.forEach((c, k) => { hist.set(c, [fill([], c.roster, i => WR(UL[i].id), mulberry(SEED * 1000 + k), 6)]); last.set(c, 0); });
  const archive = {};
  for (let round = 1; round <= ROUNDS; round++) {
    // panel : « race » = l'armée de la meilleure classe de chaque race ; « class » = l'armée de chaque classe ; HISTORY derniers tours de chacune
    const panel = [], labels = [], units = PANEL === "class" ? CLASSES : RACES.map(r => CLASSES.filter(c => c.race === r).sort((a, b) => last.get(b) - last.get(a))[0]);
    for (const c of units) hist.get(c).slice(-HISTORY).forEach((a, k, h) => { panel.push(a); labels.push({faction: c.main, race: c.race, tour: hist.get(c).length - h.length + k}); });
    await setPanel(panel);
    log(`tour ${round}/${ROUNDS} : panel de ${panel.length} armées (${PANEL}), recherche pour ${only.length} classe(s) de factions`);
    const next = new Map();
    for (const cls of only) {
      const rnd = mulberry(SEED * 100003 + round * 1009 + CLASSES.indexOf(cls));
      const found = await search(cls, rnd), top = await finalists(found);
      next.set(cls, top[0]); (archive[cls.key] ??= {faction: cls.main, nom: cls.label, race: cls.race, factions: cls.factions, unites: cls.roster.length, tours: []}).tours.push({tour: round, panel: labels,
        top: top.map(x => ({c: x.c.map(([i, n]) => [UL[i].id, n]), s: +x.s.toFixed(4), m: x.m.map(v => +v.toFixed(3))})), grandesLignes: outline(top), vues: found.length});
      log(`  ${cls.label} : note ${(top[0].s * 100).toFixed(0)}, ${found.length} compositions, ${top[0].c.map(([i, n]) => n + "×" + unitName(UL[i])).join(", ")}`);
    }
    for (const [c, x] of next) { hist.get(c).push(x.c); last.set(c, x.s); }   // les classes non recherchées gardent leur armée précédente
  }
  const out = path.resolve(__dirname, "..", arg("out", "data/comps_samples.json"));
  fs.writeFileSync(out, JSON.stringify({version: 2, budget: BUDGET, tours: ROUNDS, historique: HISTORY, panel: PANEL, graine: SEED, paliers: QL, panelRaces: RACES, classes: archive}));
  log("écrit", out);
  workers.forEach(w => w.terminate());
})();
