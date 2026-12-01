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
   Usage : node tools/build_comps.js [--mode pool|rounds] [--steps 40] [--state data/comps_state.json] [--newseeds 2] [--import fichier_ou_dossier] [--export fichier] [--contribute : ouvre une PR avec vos nouvelles armées] [--reset] [--commit : commit local des deux fichiers de résultat] [--retired (garde la liste des armées retirées : très volumineux)] [--kids 16] [--budget 10000] [--rounds 3] [--history 2] [--panel race|class] [--only faction_ou_race,…] [--pop 20] [--gens 25] [--top 12] [--seed 1] [--out data/comps_samples.json] [--threads N] */
const fs = require("fs"), path = require("path"), os = require("os");
const {Worker, isMainThread, parentPort, workerData} = require("worker_threads");
const Sim = require("../sim.js");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
/* Cadres de budget : « pvp » (défaut, PVP_BUDGET : budget d'une bataille multijoueur, 12 000 confirmé par le propriétaire du site) et « illimite » (seules les 20 unités limitent l'armée). Un nombre est aussi accepté.
   Chaque cadre a ses fichiers : pvp = data/comps_pool.json + comps_state.json ; illimité = …_illimite.json ; autre budget = …_<n>.json (--out / --state restent prioritaires). */
const PVP_BUDGET = 12000, BARG = String(arg("budget", "pvp")).toLowerCase(), UNLIM = ["illimite", "illimité", "inf", "0"].includes(BARG);
const BUDGET = UNLIM ? Infinity : BARG === "pvp" ? PVP_BUDGET : +BARG, BSUF = UNLIM ? "_illimite" : BARG === "pvp" ? "" : "_" + BUDGET;
const ROUNDS = +arg("rounds", 3), HISTORY = +arg("history", 2), POP = +arg("pop", 20), GENS = +arg("gens", 25), STALL = 6, TOP = +arg("top", 12), SEED = +arg("seed", 1);
const MAXN = 20, QL = [1, 2, 3, 4, 6, 8, 12, 16, 20];                                   // paliers de quantité
const OPTS = {dist: 400, acc: 0.4};                                                         // mêmes réglages que les duels et l'onglet Combat
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const D = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "units.json"), "utf8"));
(() => { const byGroup = {}, byCulture = {};                                                  // mêmes règles que prep.js : factions et races de chaque unité
  for (const [f, i] of Object.entries(D.facInfo)) { (byGroup[i.group] ??= []).push(f); (byCulture[i.culture] ??= []).push(f); }
  for (const u of D.units) { const s = new Set(u.facs || []); (u.groups || []).forEach(g => (byGroup[g] || []).forEach(f => s.add(f))); (u.cultures || []).forEach(c => (byCulture[c] || []).forEach(f => s.add(f)));
    u.factions = [...s]; u.races = new Set(u.factions.map(f => D.facInfo[f].culture)); } })();
const isChar = u => u.role === "lord" || u.role === "hero";
const OKU = u => u.cost > 0 && u.men > 0 && u.hp > 0;
const UL = D.units.filter(u => !isChar(u) && OKU(u)).concat(D.units.filter(u => isChar(u) && OKU(u)));   // unités de l'armée : d'abord les unités ordinaires (indices historiques inchangés), puis seigneurs et héros
const NREG = UL.findIndex(isChar) < 0 ? UL.length : UL.findIndex(isChar);
/* Effets de seigneur appliqués à l'armée, comme l'onglet Combat (battle.js applyMods) : effets non conditionnels du seigneur de l'armée (data/effects.js), sans contexte ni niveau PvP.
   Seigneurs : un seul par armée (le général). Héros légendaires (u.uniq) et bataillons de renom : un exemplaire. Les autres héros : jusqu'à 20 (règle de duelcalc.js, pas de plafond de héros propre au jeu connu). */
const FXD = (() => { try { const w = {}; new Function("window", fs.readFileSync(path.join(__dirname, "..", "data", "effects.js"), "utf8"))(w); return w.TWW3_EFFECTS || {lords: {}}; } catch (e) { return {lords: {}}; } })();
const STOF = {}; for (const [st, l] of Object.entries(FXD.lords)) STOF[l.unit] ??= st;                  // seigneur (unité) -> clé de son arbre d'effets
const lordsOf = c => c.filter(([i]) => UL[i].role === "lord").length;
/* EMPREINTE PAR UNITÉ : ses données (hors champs dérivés) et, pour un seigneur, ses effets d'armée. Une partie entre deux armées ne dépend que du code du simulateur et des unités qu'elles contiennent : si une unité
   change, seules les parties où elle figure (dans l'une ou l'autre armée) sont invalidées ; le reste du registre garde ses résultats (voir l'état persistant plus bas). */
const sha = x => require("crypto").createHash("sha1").update(x).digest("hex").slice(0, 10);
const UFP = {}; for (const u of D.units) UFP[u.id] = sha(JSON.stringify(u, (k, v) => k === "factions" || k === "races" ? undefined : v) + (STOF[u.id] ? JSON.stringify(FXD.lords[STOF[u.id]]) : ""));
const UALL = sha(JSON.stringify(UFP));
const RACES = D.cultureOrder.filter(c => UL.some(u => u.races.has(c)));
const NF = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "names_fr.js"), "utf8").replace(/^window\.TWW3_NAMES_FR=/, "").replace(/;\s*$/, "")); } catch (e) { return {}; } })();
const unitName = u => (NF.units && NF.units[u.id]) || u.name, facName = f => { const t = (NF.factions && NF.factions[f]) || D.factions[f] || f; return /\{\{/.test(t) ? f.replace(/^wh\d?_(main|dlc\d+)_[a-z]{3}_/, "").replace(/_/g, " ") : t; };   // clé de traduction non résolue : repli sur la clé de la faction
/* Classes de rosters : factions dont la liste d'unités (hors seigneurs et héros) est strictement la même ; au moins 8 unités */
const CLASSES = (() => { const by = new Map();
  for (const f of Object.keys(D.facInfo)) { const r = UL.map((u, i) => i < NREG && u.factions.includes(f) ? i : -1).filter(i => i >= 0); if (r.length < 8) continue; const k = r.join(","); if (!by.has(k)) by.set(k, {roster: r, factions: []}); by.get(k).factions.push(f); }
  return [...by.values()].map(c => { c.factions.sort((a, b) => D.facInfo[a].sort - D.facInfo[b].sort); c.main = c.factions[0]; c.race = D.facInfo[c.main].culture; c.nreg = c.roster.length; c.roster = c.roster.concat(UL.map((u, i) => i >= NREG && u.factions.includes(c.main) ? i : -1).filter(i => i >= 0));  /* + seigneurs et héros de la race */ c.key = c.main; c.label = facName(c.main) + (c.factions.length > 1 ? ` (+${c.factions.length - 1})` : ""); return c; })
    .sort((a, b) => RACES.indexOf(a.race) - RACES.indexOf(b.race) || D.facInfo[a.main].sort - D.facInfo[b.main].sort); })();
const prot = (A) => { let f = 0, b = 0; for (const e of A) (Sim.isBack(e.u) ? (b += e.count) : (f += e.count)); return 100; };   // priorité de cible de la mêlée (sim.js) : active dès qu'il y a des tireurs ou de l'artillerie
const bon = p => ({arm: 0, dmg: 0, hp: 0, mor: 0, up: 0, prot: p});
const army = c => { const L = c.find(([i]) => UL[i].role === "lord"), st = L && STOF[UL[L[0]].id], lord = st ? FXD.lords[st] : null, eff = lord ? lord.effects.filter(e => e.stat && !e.cond) : [];
  return c.map(([i, n]) => { const u = UL[i], e = {u, count: n}; if (eff.length) { const m = {}; for (const x of eff) if (x.units == null || (x.units === "lord" ? u.id === lord.unit : x.units.includes(u.id))) addEffect(m, x, u); e.mods = m; } return e; }); };
const addEffect = (m, e, u) => { const base = {ma: u.ma, md: u.md, arm: u.armour, ld: u.ld, charge: u.charge}[e.stat]; m[e.stat] = (m[e.stat] || 0) + (e.pct && base !== undefined ? base * e.v / 100 : e.v); };   // même conversion que util.js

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
const capOf = u => u.ror || u.uniq || u.role === "lord" ? 1 : MAXN;
const up = (n, u) => { const l = QL.find(x => x > n); return Math.min(l ?? MAXN, capOf(u)); };            // palier suivant
const down = n => { const l = [...QL].reverse().find(x => x < n); return l ?? 0; };                      // palier précédent
const snap = (n, u) => { const l = [...QL].reverse().find(x => x <= n); return Math.min(l ?? 0, capOf(u)); };

/* Ajoute des unités (un palier à la fois) tant qu'il reste de la place et du budget ; tirage pondéré par le taux de victoire en duel (exposant k) parmi les unités de la race */
function fill(c, cand, wr, rnd, k = 3) {
  const m = new Map(c.map(([i, n]) => [i, n]));
  for (;;) {
    const total = [...m.values()].reduce((a, b) => a + b, 0), spent = [...m].reduce((a, [i, q]) => a + UL[i].cost * q, 0);
    const hasLord = [...m.keys()].some(i => UL[i].role === "lord");
    const ok = cand.filter(i => { const cur = m.get(i) || 0, nx = up(cur, UL[i]); return nx > cur && !(UL[i].role === "lord" && hasLord && !m.has(i)) && total + nx - cur <= MAXN && spent + (nx - cur) * UL[i].cost <= BUDGET; });
    if (!ok.length) break;
    const w = ok.map(i => Math.pow(wr(i), k) * (m.has(i) ? 1.5 : 1)), s = w.reduce((a, b) => a + b, 0); let r = rnd() * s, j = 0;
    while (j < ok.length - 1 && (r -= w[j]) > 0) j++;
    m.set(ok[j], up(m.get(ok[j]) || 0, UL[ok[j]]));
  }
  return canon([...m]);
}
function trim(c, rnd) {
  let a = c.map(([i, n]) => [i, snap(n, UL[i])]).filter(([, n]) => n > 0);
  { let seen = false; a = a.filter(([i]) => UL[i].role !== "lord" || (seen ? false : (seen = true))); }       // un seul seigneur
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
/* Ouvre une pull request avec le fichier de contribution (contrib/…json) via l'API REST de GitHub (`gh api`) : aucune modification de l'arbre de travail local. Il faut gh connecté et le droit
   d'écrire dans le dépôt ; sinon on explique quoi faire à la main. Le workflow .github/workflows/merge-contribs.yml fusionne les contributions quand la PR est acceptée. */
async function openPR(body, n, log) {
  const {execFileSync} = require("child_process"), gh = (...a) => execFileSync("gh", ["api", ...a], {encoding: "utf8", stdio: ["pipe", "pipe", "pipe"]});
  const rid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), file = `contrib/${new Date().toISOString().slice(0, 10)}-${rid}.json`;
  try {
    const url = execFileSync("git", ["-C", path.resolve(__dirname, ".."), "remote", "get-url", "origin"], {encoding: "utf8"}).trim(), m = /github\.com[:/]([^/]+\/[^/.]+)/.exec(url); if (!m) throw new Error("dépôt GitHub introuvable");
    const repo = m[1], base = JSON.parse(gh(`repos/${repo}/git/ref/heads/main`)).object.sha, branch = `contrib/${rid}`;
    gh("-X", "POST", `repos/${repo}/git/refs`, "-f", `ref=refs/heads/${branch}`, "-f", `sha=${base}`);
    execFileSync("gh", ["api", "-X", "PUT", `repos/${repo}/contents/${file}`, "--input", "-"], {input: JSON.stringify({message: `Contribution de compositions (${n} armées)`, content: Buffer.from(body).toString("base64"), branch}), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"]});   // corps par l'entrée standard : un gros fichier dépasserait la taille d'un argument
    const pr = JSON.parse(gh("-X", "POST", `repos/${repo}/pulls`, "-f", `title=Contribution de compositions (${n} armées)`, "-f", `head=${branch}`, "-f", "base=main",
      "-f", `body=Armées trouvées par tools/build_comps.js, compositions seulement (les notes sont rejouées à la fusion). Fichier : ${file}.`));
    log("pull request ouverte :", pr.html_url);
  } catch (e) { log("PR impossible (" + String(e.stderr || e.message).split("\n")[0] + ") ; utilisez --export contribution.json et envoyez le fichier (dans contrib/) par pull request"); }
}
async function poolMain() {
  const onlyArg = arg("only", ""), only = onlyArg ? CLASSES.filter(c => onlyArg.split(",").some(k => c.factions.includes(k) || c.race === k)) : CLASSES, STEPS = +arg("steps", 40), KIDS = +arg("kids", 16);
  const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(5)} s]`, ...a);
  const pool = new Map(CLASSES.map(c => [c, []])), keys = new Map(CLASSES.map(c => [c, new Set()])), retired = new Map(CLASSES.map(c => [c, []]));
  let uid = 0;
  const add = (cls, c, rating, step) => { keys.get(cls).add(ckey(c)); const a = {id: ++uid, cls, c: canon(c), rating, games: 0, wins: 0, losses: 0, born: step}; pool.get(cls).push(a); return a; };
  /* REGISTRE DES PARTIES PAR PAIRE : le simulateur est déterministe, une paire d'armées n'a donc qu'UN résultat ; on le garde (score de l'armée au plus petit id, dans [0, 1]).
     Il sert à l'AJUSTEMENT GLOBAL des notes (Bradley-Terry, comme les classements de moteurs d'échecs : toutes les parties d'un coup, moyenne fixée à 1 500 ; pas d'inflation) et il est
     conservé dans l'état (armées actives seulement, au plus PMAX paires par armée) : il garde les notes comparables d'un run, d'une contribution à l'autre. */
  const pairs = new Map(), PMAX = 60;
  const record = (a, b, scoreA) => { const [x, y, sx] = a.id < b.id ? [a, b, scoreA] : [b, a, 1 - scoreA]; pairs.set(x.id + "|" + y.id, sx); };
  /* ÉTAT PERSISTANT : les armées actives (et leurs notes) sont gardées d'un run à l'autre (--state, data/comps_state.json). Un nouveau run repart de l'état précédent : les meilleures armées sont conservées et
     ré-affrontent les nouveaux candidats ; seules des armées neuves (--newseeds par classe, tirées avec une graine propre au run) sont ajoutées. Si le MODÈLE a changé (sim.js, duelcalc.js, données, budget :
     empreinte fp), on garde les compositions (si elles sont encore valables) mais plus les notes : tout est recalibré. --reset ignore l'état. */
  const crypto = require("crypto"), STATE = path.resolve(__dirname, "..", arg("state", `data/comps_state${BSUF}.json`)), NEWSEEDS = +arg("newseeds", 2);
  const fread = f => fs.readFileSync(path.join(__dirname, "..", f));
  const FP = crypto.createHash("sha1").update(["sim.js", "duelcalc.js"].map(fread).join("\0") + JSON.stringify([OPTS, "armee:v2"])).digest("hex").slice(0, 16);   // code du simulateur et façon de bâtir une armée
  const FPR = FP + "." + UALL;   // résultat publié : code + toutes les données d'unités
  let saved = null; if (!process.argv.includes("--reset")) { try { saved = JSON.parse(fs.readFileSync(STATE, "utf8")); } catch (e) { saved = null; } }
  const sameModel = !!saved && saved.fp === FP && !!saved.ufp, changed = new Set(sameModel ? Object.keys(saved.ufp).filter(id => UFP[id] !== saved.ufp[id]) : []), dirtyIdx = new Set(), baseStep = saved ? saved.pas || 0 : 0, idIdx = new Map(UL.map((u, i) => [u.id, i]));
  let restored = 0, dropped = 0, imported = 0;
  const savedList = !saved ? [] : saved.armies ? saved.armies : Object.entries(saved.classes || {}).flatMap(([k, l]) => l.map(x => ({...x, cls: k})));   // v2 : liste à plat ; v1 : par classe
  const byIdx = new Map(), byCls = new Map(CLASSES.map(c => [c.key, c])), rndOf = new Map(CLASSES.map((c, k) => [c, mulberry(SEED * 1000 + k + baseStep * 65537)]));
  /* Valide une composition venue de l'extérieur (état ancien ou contribution) : unités connues et dans le roster de la classe, quantités entières, budget réparé ; renvoie null si inutilisable */
  const accept = (c, comp0) => { const ro = new Set(c.roster); if (!Array.isArray(comp0) || comp0.length < 1 || comp0.length > 40) return null;
    let comp = []; for (const e of comp0) { if (!Array.isArray(e) || !idIdx.has(e[0]) || !Number.isInteger(e[1]) || e[1] < 1 || e[1] > MAXN || !ro.has(idIdx.get(e[0]))) return null; comp.push([idIdx.get(e[0]), e[1]]); }
    if (countOf(comp) > MAXN || costOf(comp) > BUDGET || lordsOf(comp) > 1) comp = trim(comp, rndOf.get(c));                                       // budget plus bas : réparée plutôt qu'abandonnée
    return comp.length && !keys.get(c).has(ckey(comp)) ? comp : null; };
  savedList.forEach((a, i) => { const c = byCls.get(a.cls); const comp = c && accept(c, a.c); if (!comp) { dropped++; return; }
    const x = add(c, comp, sameModel ? a.rating : R0, a.born || 0), dirty = sameModel && (a.c || []).some(([id]) => changed.has(id));
    if (sameModel) { x.games = dirty ? 0 : a.games; x.wins = dirty ? 0 : a.wins; x.losses = dirty ? 0 : a.losses; } if (dirty) dirtyIdx.add(i); byIdx.set(i, x); restored++; });
  if (sameModel && saved.pairs) for (const [i, j, s] of saved.pairs) { const x = byIdx.get(i), y = byIdx.get(j); if (x && y && !dirtyIdx.has(i) && !dirtyIdx.has(j)) record(x, y, s); }
  /* Contributions (--import fichier_ou_dossier,…) : compositions seulement (les notes d'autrui ne comptent pas : tout est rejoué ici) ; validées une à une */
  const importArg = arg("import", "");
  if (importArg) { const files = importArg.split(",").flatMap(p => { const q = path.resolve(p); return fs.existsSync(q) && fs.statSync(q).isDirectory() ? fs.readdirSync(q).filter(f => f.endsWith(".json")).map(f => path.join(q, f)) : [q]; });
    for (const f of files) { let o; try { o = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { console.log("contribution illisible :", f); continue; }
      for (const [k, l] of Object.entries(o.classes || {})) { const c = byCls.get(k); if (!c || !Array.isArray(l)) continue;
        for (const x of l.slice(0, 200)) { const comp = accept(c, x && x.c); if (comp) { add(c, comp, R0, baseStep); imported++; } } } }
    console.log(`${imported} armées importées de ${files.length} fichier(s)`); }
  CLASSES.forEach(c => { const rnd = rndOf.get(c), fresh = pool.get(c).length ? NEWSEEDS : 4;
    for (let q = 0, tries = 0; q < fresh && tries < 20; tries++) { const comp = fill([], c.roster, i => WR(UL[i].id), rnd, 2 + (q + tries) % 4); if (!keys.get(c).has(ckey(comp))) { add(c, comp, R0, baseStep); q++; } } });
  log(saved ? `état repris : ${restored} armées (${dropped} abandonnées), modèle ${sameModel ? "inchangé" + (changed.size ? ` ; ${changed.size} unité(s) modifiée(s) : ${dirtyIdx.size} armée(s) à rejouer, parties concernées invalidées` : "") : "CHANGÉ : notes recalculées"}, ${baseStep} pas déjà joués` : "pas d'état : départ à neuf");
  const champion = c => pool.get(c).reduce((b, a) => a.rating > b.rating ? a : b);
  const rndAll = mulberry(SEED * 7919 + baseStep);
  const sampleOpp = cls => { const others = CLASSES.filter(c => c !== cls), opp = [champion(cls)];
    for (const c of others.slice().sort(() => rndAll() - 0.5).slice(0, SAMPLE_CH)) opp.push(champion(c));
    for (let q = 0; q < SAMPLE_RND; q++) { const m = pool.get(others[Math.floor(rndAll() * others.length)]); opp.push(m[Math.floor(rndAll() * m.length)]); }
    return opp; };
  const recenter = () => { const all = [...pool.values()].flat(); if (!all.length) return; const d = R0 - all.reduce((a, x) => a + x.rating, 0) / all.length; all.forEach(x => { x.rating += d; }); };   // les notes n'ont de sens que par différence : on recale la moyenne (pas d'inflation)
  const activeIds = () => new Set([...pool.values()].flat().map(a => a.id));
  const prunePairs = () => { const ok = activeIds(); for (const k of pairs.keys()) { const [x, y] = k.split("|"); if (!ok.has(+x) || !ok.has(+y)) pairs.delete(k); } };
  /* Ajustement GLOBAL (Bradley-Terry) : toutes les parties du registre d'un coup, itérations de Newton à pas amorti ; 2 parties virtuelles nulles contre 1 500 par armée (garde les notes finies pour une
     armée invaincue) ; moyenne ramenée à 1 500. Remplace les notes « au fil de l'eau » (qui dérivaient) par celles que l'ensemble des parties justifie. */
  const globalFit = () => {
    const all = [...pool.values()].flat(), ix = new Map(all.map((a, i) => [a.id, i])), n = all.length, L = Math.log(10) / ELO, r = Float64Array.from(all, a => a.rating), P = [];
    for (const [k, sc] of pairs) { const [x, y] = k.split("|"); if (ix.has(+x) && ix.has(+y)) P.push([ix.get(+x), ix.get(+y), sc]); }
    const has = new Uint8Array(n); for (const [a, b] of P) { has[a] = 1; has[b] = 1; }   // une armée sans aucune partie enregistrée (état ancien) garde sa note : rien ne la justifie ni ne la contredit
    for (let it = 0; it < 300; it++) { const num = new Float64Array(n), den = new Float64Array(n).fill(1e-9); let move = 0;
      for (let i = 0; i < n; i++) { const p = expected(r[i], R0); num[i] += 2 * (0.5 - p); den[i] += 2 * p * (1 - p) * L; }
      for (const [a, b, sc] of P) { const pa = expected(r[a], r[b]), w = pa * (1 - pa) * L; num[a] += sc - pa; den[a] += w; num[b] += pa - sc; den[b] += w; }
      for (let i = 0; i < n; i++) { if (!has[i]) continue; const d = Math.max(-50, Math.min(50, num[i] / den[i])); r[i] += d; move = Math.max(move, Math.abs(d)); }
      if (move < 0.01) break; }
    all.forEach((a, i) => { a.rating = r[i]; }); recenter(); return P.length; };
  /* Calibrage : armées sans partie (neuves, ou toutes si le modèle a changé) jouées contre un échantillon du pool ; plusieurs passes si tout est à refaire (les notes des adversaires se précisent) */
  const calibrate = async passes => {
    for (let p = 0; p < passes; p++) for (const cls of CLASSES) {
      const todo = pool.get(cls).filter(a => !sameModel || a.games === 0); if (!todo.length) continue;
      const opp = sampleOpp(cls).filter(o => !todo.includes(o)); if (!opp.length) continue;
      await setPanel(opp.map(a => a.c)); const res = await evalAll(todo.map(a => a.c), false);
      todo.forEach((a, q) => { const sc = res[q].map(m => (m + 1) / 2); a.rating = fitRating(opp.map(o => o.rating), sc);
        if (p === 0) { a.games = 0; a.wins = 0; a.losses = 0; } res[q].forEach((m, j) => { a.games++; m > 0 ? a.wins++ : a.losses++; record(a, opp[j], sc[j]); }); });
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
        opp.forEach((o, j) => { record(a, o, sc[j]); const win = res[q][j] > 0; a.games++; o.games++; if (win) { a.wins++; o.losses++; } else { a.losses++; o.wins++; } o.rating += KOPP * ((1 - sc[j]) - expected(o.rating, R)); });
        mean += R; nm++;
      });
      // retrait : trop faibles seulement (battues dans ≥ 90 % de leurs parties) ; borne de taille : les plus mal notées ; au moins MINACTIVE armées restent
      const sorted = pool.get(cls).sort((a, b) => b.rating - a.rating), keep = [];
      sorted.forEach((a, rank) => { const weak = a.games >= LOSS_MIN_GAMES && a.losses / a.games >= LOSS_MAX; if (rank < MINACTIVE || (!weak && keep.length < MAXACTIVE)) keep.push(a); else retired.get(cls).push({...a, retiredAt: step}); });
      pool.set(cls, keep);
    }
    recenter(); if ((step - baseStep) % 5 === 0) prunePairs();
    if ((step - baseStep) % 2 === 0 || step === baseStep + STEPS) { const ch = only.map(c => champion(c).rating).sort((a, b) => b - a); log(`pas ${step - baseStep}/${STEPS} : note moyenne des candidats ${nm ? (mean / nm).toFixed(0) : "-"}, champions ${ch[0].toFixed(0)} … ${ch[ch.length - 1].toFixed(0)}, ${[...pool.values()].reduce((a, l) => a + l.length, 0)} armées actives`); }
  }
  prunePairs(); const nPairs = globalFit(); log(`ajustement global des notes sur ${nPairs} parties (paires d'armées actives)`);
  // phase finale : meilleures compositions de chaque classe rejouées avec la stratégie automatique contre les champions de TOUTES les classes
  const champs = CLASSES.map(c => champion(c)); await setPanel(champs.map(a => a.c));
  const labels = CLASSES.map(c => ({faction: c.main, race: c.race})), classes = {};
  for (const cls of only) {
    const act = pool.get(cls).slice().sort((a, b) => b.rating - a.rating), found = act.map(a => ({c: a.c, m: null, s: a.rating})), top = await finalists(found, true), byKey = new Map(act.map(a => [ckey(a.c), a]));
    classes[cls.key] = {faction: cls.main, nom: cls.label, race: cls.race, factions: cls.factions, unites: cls.nreg,
      top: top.map(x => { const a = byKey.get(ckey(x.c)); return {c: x.c.map(([i, n]) => [UL[i].id, n]), noteAuto: +x.s.toFixed(4), m: x.m.map(v => +v.toFixed(3)), elo: Math.round(a.rating), parties: a.games, victoires: a.wins}; }),
      grandesLignes: outline(top), actives: act.length, retirees: retired.get(cls).length,
      retireesListe: !process.argv.includes("--retired") ? undefined : retired.get(cls).map(a => ({c: a.c.map(([i, n]) => [UL[i].id, n]), elo: Math.round(a.rating), parties: a.games, victoires: a.wins, ne: a.born, retire: a.retiredAt}))};
    log(`  ${cls.label} : elo ${Math.round(act[0].rating)}, ${act.length} actives / ${retired.get(cls).length} retirées, ${top[0].c.map(([i, n]) => n + "×" + unitName(UL[i])).join(", ")}`);
  }
  const out = path.resolve(__dirname, "..", arg("out", `data/comps_pool${BSUF}.json`));
  /* Un run partiel (--only) ne doit pas effacer les autres classes : on fusionne avec le résultat précédent s'il vient du même modèle (empreinte) */
  let prev = null; try { prev = JSON.parse(fs.readFileSync(out, "utf8")); } catch (e) { prev = null; }
  const keepOld = prev && prev.fp === FPR && prev.classes ? prev.classes : {};
  fs.writeFileSync(out, JSON.stringify({version: 3, mode: "pool", fp: FPR, budget: BUDGET, pas: baseStep + STEPS, graine: SEED, paliers: QL, panelFinal: labels, classes: {...keepOld, ...classes}}));
  const flat = [...pool.values()].flat(), idxOf = new Map(flat.map((a, i) => [a.id, i])), cnt = new Map(), pl = [];
  for (const [k, sc] of [...pairs].reverse()) { const [x, y] = k.split("|").map(Number); if (!idxOf.has(x) || !idxOf.has(y) || (cnt.get(x) || 0) >= PMAX || (cnt.get(y) || 0) >= PMAX) continue; cnt.set(x, (cnt.get(x) || 0) + 1); cnt.set(y, (cnt.get(y) || 0) + 1); pl.push([idxOf.get(x), idxOf.get(y), Math.round(sc * 1000) / 1000]); }
  const used = new Set(flat.flatMap(a => a.c.map(([i]) => UL[i].id))), state = {version: 3, fp: FP, ufp: Object.fromEntries([...used].map(id => [id, UFP[id]])), pas: baseStep + STEPS, budget: BUDGET,
    armies: flat.map(a => ({cls: a.cls.key, c: a.c.map(([i, n]) => [UL[i].id, n]), rating: Math.round(a.rating * 10) / 10, games: a.games, wins: a.wins, losses: a.losses, born: a.born})), pairs: pl};
  fs.writeFileSync(STATE, JSON.stringify(state)); log("écrit", out, "et l'état", STATE); workers.forEach(w => w.terminate());
  /* Contribution : les armées NEUVES de ce run (nées après l'état de départ) les mieux notées de chaque classe, compositions seulement (les notes sont rejouées par qui les reçoit) */
  const exportFile = arg("export", ""), contribute = process.argv.includes("--contribute");
  if (exportFile || contribute) {
    const cl = {}, topN = +arg("contrib-top", 12); for (const c of CLASSES) { const l = pool.get(c).filter(a => a.born > baseStep).sort((a, b) => b.rating - a.rating).slice(0, topN); if (l.length) cl[c.key] = l.map(a => ({c: a.c.map(([i, n]) => [UL[i].id, n])})); }
    const nC = Object.values(cl).reduce((a, l) => a + l.length, 0), body = JSON.stringify({version: 1, budget: BUDGET, pas: baseStep + STEPS, classes: cl});
    if (!nC) log("aucune armée neuve à exporter");
    else if (exportFile) { fs.writeFileSync(path.resolve(exportFile), body); log(`contribution écrite : ${exportFile} (${nC} armées)`); }
    if (contribute && nC) await openPR(body, nC, log);
  }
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
      next.set(cls, top[0]); (archive[cls.key] ??= {faction: cls.main, nom: cls.label, race: cls.race, factions: cls.factions, unites: cls.nreg, tours: []}).tours.push({tour: round, panel: labels,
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
