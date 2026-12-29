#!/usr/bin/env node
/* Banc d'essai de NON-RÉGRESSION du simulateur (sim.js) : rejoue un jeu fixe de duels (coût équivalent, 20 contre 20) et de batailles d'armées, mesure le temps et
   compare chaque valeur à la référence tools/simbench_ref.json (marges et survies, bit pour bit). Les matrices précalculées data/duels_matrix*.bin sont mélangées aux duels recalculés dans le navigateur :
   une optimisation de sim.js ne doit donc changer AUCUN résultat.
   Données : « check » rejoue les unités (data/units.json) du commit où la référence a été enregistrée, pas celles du moment : la régénération hebdomadaire des données ne fait donc pas échouer le contrôle, seul un changement
   du CODE le fait. Avec --data courant : unités actuelles. Si la référence a été modifiée sans être commitée, ou sans historique Git complet : unités actuelles (indiqué à l'écran).
   Usage : node tools/simbench.js check [--data courant]    (défaut : compare à la référence)
           node tools/simbench.js save     (réenregistre la référence : seulement après un changement VOULU du modèle, puis relancer tools/build_duels.js) */
const fs = require("fs"), path = require("path");
const R = path.resolve(__dirname, ".."), MODE = process.argv[2] || "check";
const Sim = require(path.join(R, "sim.js")), DuelCalc = require(path.join(R, "duelcalc.js"));
const REF = "tools/simbench_ref.json", git = (...a) => require("child_process").execFileSync("git", a, {cwd: R, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"]});
const refUnits = () => { if (MODE === "save" || process.argv.includes("courant")) return null;
  try { if (git("status", "--porcelain", "--", REF).trim()) return null; const c = git("log", "-1", "--format=%h", "--", REF).trim(); return c ? {c, t: git("show", `${c}:data/units.json`)} : null; } catch (e) { return null; } };
const RU = refUnits(), D = JSON.parse(RU ? RU.t : fs.readFileSync(path.join(R, "data", "units.json"), "utf8"));
console.log(RU ? `unités du commit de la référence (${RU.c})` : "unités actuelles (data/units.json)");
const units = D.units.filter(u => u.cost > 0 && u.men > 0 && u.hp > 0);
const DC = DuelCalc.make(Sim, units), n = units.length;
let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pairs = []; for (let k = 0; k < 3000; k++) pairs.push([Math.floor(rnd() * n), Math.floor(rnd() * n)]);
const NB = {A: {arm: 0, dmg: 0, hp: 0, mor: 0, up: 0, prot: 80}, B: {arm: 0, dmg: 0, hp: 0, mor: 0, up: 0, prot: 60}};
const armies = []; for (let k = 0; k < 150; k++) { const mk = () => Array.from({length: 2 + Math.floor(rnd() * 7)}, () => ({u: units[Math.floor(rnd() * n)], count: 1 + Math.floor(rnd() * 4)})); armies.push({A: mk(), B: mk()}); }
const out = []; let t = process.hrtime.bigint();
for (const [i, j] of pairs) out.push(DC.duel(units[i], units[j], "cost"));
const tCost = Number(process.hrtime.bigint() - t) / 1e6; t = process.hrtime.bigint();
for (const [i, j] of pairs.slice(0, 1500)) out.push(DC.duel(units[i], units[j], "count"));
const tCount = Number(process.hrtime.bigint() - t) / 1e6; t = process.hrtime.bigint();
for (const a of armies) { const r = Sim.resolve(a, NB, {dist: 400, acc: 0.4, hold: {A: "auto", B: "auto"}}); out.push(r.sA, r.sB, r.time); }
const tArmy = Number(process.hrtime.bigint() - t) / 1e6;
console.log(`duels cost ${tCost.toFixed(0)} ms (3000), count ${tCount.toFixed(0)} ms (1500), armées ${tArmy.toFixed(0)} ms (150)`);
const F = path.join(__dirname, "simbench_ref.json");
if (MODE === "save") { fs.writeFileSync(F, JSON.stringify(out)); console.log("référence enregistrée", out.length); }
else { const ref = JSON.parse(fs.readFileSync(F, "utf8")); let bad = 0, maxd = 0;
  out.forEach((v, k) => { const r = ref[k]; const same = v === r || (Number.isNaN(v) && (r === null || Number.isNaN(r))); if (!same) { bad++; maxd = Math.max(maxd, Math.abs(v - r)); } });
  console.log(bad ? `DIFFÉRENT : ${bad} / ${out.length} (écart max ${maxd})` : `identique (${out.length} valeurs)`); }
