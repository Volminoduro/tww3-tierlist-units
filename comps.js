"use strict";
/* Onglet « Compositions » (TODO point 2) : meilleures compositions d'armée (≤ 20 unités, avec ou sans budget) pour une faction ou une race.
   - Pas d'énumération (explosion combinatoire) : recherche guidée par un algorithme évolutionnaire (population, croisement, mutations, élitisme), dans le navigateur.
   - Unités candidates : celles de la faction (filtres bataillons de renom / DLC respectés), sans seigneurs ni héros ; le classement par duels (data/duels.js) sert à orienter
     les tirages (une unité qui gagne ses duels à coût égal est tirée plus souvent), jamais à noter une composition.
   - Note d'une composition : marge moyenne de batailles complètes (sim.js, comme l'onglet Combat, priorité de cible mêlée > tireurs > artillerie) ; pendant la recherche les deux camps chargent
     (une bataille par adversaire), puis les FINAL meilleures sont reclassées en stratégie automatique et les FINALF premières rejouées contre le panel complet avec la stratégie automatique de chaque camp (charge, marche, tenir, garder ses distances), qui donne la note affichée
     contre un panel d'adversaires de référence : une armée « type » par race (25), construite automatiquement à partir des meilleures unités de la race selon les duels,
     avec des parts fixes (infanterie de ligne, tir, choc, monstres). Le panel est le même pour toutes les factions : les notes se comparent d'une faction à l'autre.
   - Styles : la meilleure composition est retenue pour chaque style (part du budget en tir : mêlée, équilibrée, tir), pour ne pas montrer cinq variantes de la même armée.
   - Calcul réparti sur des Web Workers (compworker.js) ; résultat gardé dans le navigateur (localStorage) tant que les données et le simulateur ne changent pas.
   Limites : celles du simulateur (pas de flanquement, de ciblage ni de terrain), qui pèsent plus sur une armée que sur un duel ; pas de seigneur ni de héros (point 4 de TODO.md). */
(() => {
  const $c = s => document.querySelector(s), E = htmlEsc;
  let MAXN = 20; const MAXCOPY = 8, POP = 20, GENS = 25, STALL = 6, FINAL = 12, FINALF = 4;
  const GROUPS = {front: ["inf_melee"], ranged: ["inf_ranged", "artillery", "cav_ranged"], shock: ["cav_melee", "chariot"], big: ["monster", "beast"]};
  const GSHARE = {front: 0.35, ranged: 0.25, shock: 0.15, big: 0.25};      // parts du budget des armées de référence
  const grp = u => Object.keys(GROUPS).find(g => GROUPS[g].includes(u.role));
  const STYLES = [["melee", "Mêlée", s => s < 0.15], ["mix", "Équilibrée", s => s >= 0.15 && s <= 0.4], ["ranged", "Tir", s => s > 0.4]];
  const VER = ["units.js", "duels.js", "sim.js", "comps.js", "compworker.js"].map(verOf).join(".");

  /* ---------- Interface ---------- */
  const tab = document.createElement("section"); tab.id = "tab-comps"; tab.hidden = true;
  tab.innerHTML = `<div class="cp-ctl"><select id="cpfac"></select>
      <label class="cp-l cp-bl"><span>Budget</span><input type="range" id="cpbud" min="4000" max="21000" step="500"><output id="cpbo"></output></label>
      <label class="cp-l"><span>Seigneur</span><select id="cplord"><option value="none">Sans seigneur</option><option value="site">Réglages du site (seigneur, niveau, technologies)</option><option value="max">Niveau 50 au mieux, sans technologies</option><option value="maxtech">Niveau 50 au mieux, toutes les technologies</option></select></label>
      <label class="cp-l" title="Rapide : exploration (les deux camps chargent, la moitié des factions) puis reclassement ; précis : toute la recherche en stratégie automatique (celle de la note affichée), 3 à 4 fois plus long mais des compositions bien meilleures et plus stables"><span>Précision</span><select id="cpq"><option value="fast">Rapide</option><option value="precise">Précise</option></select></label>
      <label class="cp-l cp-ck" title="Un héros occupe une des 20 places et son coût est payé sur le budget (plusieurs du même type permis, tous avec la configuration du type ; un héros légendaire n'existe qu'en un exemplaire)"><input type="checkbox" id="cphero"><span>Héros</span></label>
      <button type="button" id="cpgo" class="cp-go">Chercher les meilleures compositions</button><button type="button" id="cpcntgo" class="cp-cntbtn" title="Chercher une composition qui bat l'armée B actuellement configurée dans « Combat d'armées »">🎯 Contrer l'armée B</button><span id="cpst" class="cp-st"></span></div>
    <div id="cpcnt" class="cp-cnt" hidden></div>
    <div id="cpprog" class="cp-prog" hidden><div class="cp-pbar"><i id="cppfill"></i></div><span id="cpptxt" class="cp-ptxt"></span></div>
    <details class="cp-how"><summary>Comment ça marche ?</summary><p>Recherche guidée (algorithme évolutionnaire) parmi les unités de la faction (héros compris si la case est cochée). <b>Adversaires</b> : jusqu'à trois armées de chaque faction du classement Elo (section « Classement Elo des factions » plus bas ; le champion et deux armées du top de composition différente, cadre PvP à 12 000 or ou illimité si « Sans budget »), avec leur seigneur. Chaque composition est jouée en <b>bataille complète</b> (même simulateur que « Combat d'armées ») : <b>Précision</b> : en mode rapide la recherche fait charger les deux camps contre la moitié des factions, puis reclasse les meilleures en stratégie automatique ; en mode précis toute la recherche se fait en stratégie automatique (celle de la note affichée) contre une faction sur quatre (3 à 4 fois plus long, compositions meilleures et plus stables). Un pré-filtrage rapide écarte tôt les compositions nettement en retrait sur un échantillon réparti sur tout le classement Elo. Dans les deux cas, les quatre meilleures compositions sont enfin rejouées contre toutes ces armées ; la note est la marge moyenne (part du coût encore en vie, la sienne moins celle de l'adversaire) et « ≈ Elo » situe l'armée dans ce classement. <b>Mode Contre-armée</b> : clique « 🎯 Contrer l'armée B » (ou « 🎯 Trouver un contre » depuis Combat d'armées) pour chercher la meilleure composition contre une armée précise. <b>Avec seigneur</b> : il occupe une des 20 places, son coût entre dans le budget, il combat et ses compétences s'appliquent à ses unités. Les effets « contre telle race » (seigneurs des deux camps, compétences et technologies du camp cherché) sont appliqués selon l'adversaire ; les autres conditions (embuscade, terrain, siège, nuit…) ne le sont pas, et le « Classement Elo des factions » garde ses règles, sans effet conditionnel. Le simulateur n'a ni flanquement, ni ciblage, ni terrain : c'est un classement indicatif, à tester en jeu.</p></details>
    <div id="cpres"></div>`;
  $c("#tab-method").before(tab);
  const nb = document.createElement("button"); nb.dataset.tab = "comps"; nb.textContent = "Compositions";
  $c('#nav [data-tab="method"]').before(nb);
  nb.onclick = () => { PREF.set("tab", "comps"); /* faction du site -> ici ; si le site n'en a pas une seule (toutes, race, sélection), la nôtre -> site */ try { fromSite(); toSite(); } catch (e) { /* sélecteur pas encore prêt */ }
    document.querySelectorAll("#nav button").forEach(x => x.classList.toggle("on", x === nb));
    document.querySelectorAll("[id^=tab-]").forEach(e => e.hidden = e.id !== "tab-comps"); $c("#detail").hidden = true; if (!COUNTER) auto(); };
  const facEl = $c("#cpfac"), budEl = $c("#cpbud"), lordEl = $c("#cplord"), heroEl = $c("#cphero"), qEl = $c("#cpq"), goEl = $c("#cpgo"), cntGoEl = $c("#cpcntgo"), cntEl = $c("#cpcnt"), stEl = $c("#cpst"), resEl = $c("#cpres"), progEl = $c("#cpprog"), pfillEl = $c("#cppfill"), ptxtEl = $c("#cpptxt");
  let COUNTER = null;   // mode Contre-armée : {fac, name, cost, units: [{id, count, mods}], lord, bon} ou null (classement général Elo)
  const f0 = PREF.get("cp.fac", $c("#faction").value);
  initPicker(facEl, okFacKey(f0) && f0 !== ALL && !isMulti(f0) ? f0 : (() => { const g = $c("#faction").value; return okFacKey(g) && g !== ALL && !isMulti(g) ? g : (typeof PROFILE !== "undefined" && PROFILE.fac && D.facInfo[PROFILE.fac] ? PROFILE.fac : "wh_main_emp_empire"); })());   // faction du site, sinon celle de la sauvegarde importée, sinon l'Empire
  const BMAX = 21000, bset = v => { budEl.value = String(v ? Math.min(+v, BMAX) : BMAX); }, bget = () => +budEl.value >= BMAX ? 0 : +budEl.value;
  const blab = () => { $c("#cpbo").textContent = bget() ? bget().toLocaleString("fr-FR") + " or" : "Sans budget (20 unités)"; };
  bset(PREF.get("cp.bud", 10000)); blab(); budEl.addEventListener("input", blab);
  qEl.value = PREF.get("cp.q", "precise") === "fast" ? "fast" : "precise";
  lordEl.value = PREF.get("cp.lord", "site"); if (lordEl.value !== PREF.get("cp.lord", "site")) lordEl.value = "site"; heroEl.checked = PREF.get("cp.hero", true);
  const ownFac = fk => isRace(fk) ? mainFacOf(fk.slice(RACE.length)) : fk;
  /* Clé du résultat mémorisé ; avec « mes réglages », la signature du seigneur (sous-type, niveau, compétences, technologies) en fait partie */
  const key = () => { const fk = facEl.value, lm = lordEl.value;
    return `${fk}|${bget()}|${qEl.value}|${RORX.off ? 1 : 0}|${heroEl.checked ? "h" : ""}${lm}${lm !== "none" && fk !== ALL && !isMulti(fk) ? ":" + window.ArmyFX(ownFac(fk), lm).sig : ""}`; };
  /* La faction est celle du site (même sélecteur que la tier list et « Unités par faction ») : le choix ici est recopié dans #faction, ce qui montre l'encadré Seigneur / Héros / Technologies de cette faction */
  { const root = facEl.nextElementSibling; if (root && !root.nextElementSibling?.classList.contains("techbox")) { const box = document.createElement("div"); box.className = "techbox"; box.dataset.profui = "1"; root.after(box); if (window.SiteBox) window.SiteBox(); } }   // encadré Seigneur / Héros / Technologies (profile.js), le même que sous les sélecteurs de la tier list
  let syncing = false;
  const toSite = () => { const g = $c("#faction"); if (syncing || !g || g.value === facEl.value) return; syncing = true; try { setFac(g, facEl.value); g.dispatchEvent(new Event("change")); } finally { syncing = false; } };
  const fromSite = () => { const g = $c("#faction").value; if (syncing || g === facEl.value || g === ALL || isMulti(g) || !okFacKey(g)) return; syncing = true; try { setFac(facEl, g); facEl.dispatchEvent(new Event("change")); } finally { syncing = false; } };
  facEl.addEventListener("change", () => { PREF.set("cp.fac", facEl.value); toSite(); stop(); auto(); });
  budEl.addEventListener("change", () => { PREF.set("cp.bud", bget()); stop(); auto(); });
  lordEl.addEventListener("change", () => { PREF.set("cp.lord", lordEl.value); stop(); auto(); });
  qEl.addEventListener("change", () => { PREF.set("cp.q", qEl.value); stop(); auto(); });
  heroEl.addEventListener("change", () => { PREF.set("cp.hero", heroEl.checked); stop(); auto(); });
  document.addEventListener("rorchange", () => { stop(); auto(); });

  /* Relance automatique : à chaque changement de réglage, résultat mémorisé s'il existe, sinon recherche (après une courte pause, pour enchaîner plusieurs changements) */
  let autoT = 0;
  const auto = () => { clearTimeout(autoT); if (COUNTER) { drawCounterBanner(); if (!tab.hidden) { stEl.textContent = "Recherche du contre dans un instant…"; autoT = setTimeout(() => { if (!tab.hidden && !ctl && COUNTER) searchCounter(); }, 600); } return; } show(); document.dispatchEvent(new Event("cpsync")); if (tab.hidden) return; const s = PREF.get("cp:" + key(), null); if (s && s.ver === VER) return;
    stEl.textContent = "Recherche dans un instant…"; autoT = setTimeout(() => { if (!tab.hidden && !ctl) search(); }, 600); };

  /* ---------- Données ---------- */
  const modeOf = B => B ? "cost" : "count";
  const wrOf = (u, B) => { const d = window.TWW3_DUELS && window.TWW3_DUELS.modes[modeOf(B)]; return (d && d[u.id] && d[u.id].wr) || 0.2; };
  const MAXARMY = 20;
  const HMAX = 20, HSHARE = 0.35;                                                        // héros : pas de limite propre (20 places au total) ; plusieurs du même type permis (chaque héros est une instance du type, avec la configuration réglée pour le type)
  const charOf = u => u.name.replace(/\s*\(.*\)\s*$/, "");                           // personnage : le nom sans la monture entre parenthèses
  const UQ = new Set(D.units.filter(u => u.uniq).map(charOf)), isUniq = u => u.uniq || UQ.has(charOf(u));   // la variante montée d'un héros légendaire l'est aussi
  const capOf = u => u.ror || isUniq(u) ? 1 : MAXCOPY;                                    // bataillon de renom et héros légendaires : un seul exemplaire
  const isHero = u => u.role === "hero" && u.cost > 0 && u.men > 0 && u.hp > 0;
  const heroOk = (m, i, U) => { const u = U[i]; if (u.role !== "hero") return true; let n = 0;
    for (const [j, q] of m) if (U[j].role === "hero") { n += q; if (isUniq(u) && j !== i && isUniq(U[j]) && charOf(U[j]) === charOf(u)) return false; }   // un héros légendaire n'existe qu'une fois, avec ou sans monture
    return n < HMAX; };
  const usable = u => u.role !== "lord" && u.role !== "hero" && u.cost > 0 && u.men > 0 && u.hp > 0;
  const costOf = (c, U) => c.reduce((a, [i, n]) => a + U[i].cost * n, 0), countOf = c => c.reduce((a, [, n]) => a + n, 0);
  const canon = c => c.filter(([, n]) => n > 0).sort((a, b) => a[0] - b[0]);
  const ckey = c => canon(c).map(([i, n]) => i + "x" + n).join(",");
  const rangedShare = (c, U, B) => { const t = B ? costOf(c, U) : countOf(c); return t ? c.filter(([i]) => grp(U[i]) === "ranged").reduce((a, [i, n]) => a + (B ? U[i].cost * n : n), 0) / t : 0; };
  /* Ajoute des unités tant qu'il reste de la place et du budget : tirage pondéré par la qualité en duels (exposant k), parmi les unités abordables */
  function fill(c, cand, U, B, rnd, k = 3) {
    const m = new Map(c.map(([i, n]) => [i, n]));
    for (;;) {
      const n = [...m.values()].reduce((a, b) => a + b, 0); if (n >= MAXN) break;
      const left = B ? B - [...m].reduce((a, [i, q]) => a + U[i].cost * q, 0) : Infinity;
      const ok = cand.filter(i => U[i].cost <= left && (m.get(i) || 0) < capOf(U[i]) && heroOk(m, i, U)); if (!ok.length) break;
      const w = ok.map(i => Math.pow(U[i]._wr, k) * (m.has(i) ? 1.5 : 1)), s = w.reduce((a, b) => a + b, 0); let r = rnd() * s, j = 0;
      while (j < ok.length - 1 && (r -= w[j]) > 0) j++;
      m.set(ok[j], (m.get(ok[j]) || 0) + 1);
    }
    return canon([...m]);
  }
  /* Retire des exemplaires au hasard jusqu'à respecter le budget et les 20 unités */
  function trim(c, U, B, rnd) {
    let a = c.map(([i, n]) => [i, Math.min(n, capOf(U[i]))]); const hm = new Map();
    a = a.filter(([i]) => { if (!heroOk(hm, i, U)) return false; hm.set(i, 1); return true; });           // règle des héros (croisements, mutations)
    while (a.length && (countOf(a) > MAXN || (B && costOf(a, U) > B))) { const k = Math.floor(rnd() * a.length); if (--a[k][1] <= 0) a.splice(k, 1); }
    return canon(a);
  }
  /* Armée de référence d'une race : parts fixes du budget par groupe, les 2 meilleures unités du groupe en alternance, puis complément avec les meilleures unités */
  function reference(cand, U, B) {
    const m = new Map(), spent = () => [...m].reduce((a, [i, n]) => a + (B ? U[i].cost : 1) * n, 0), tot = B || MAXN, cnt = () => [...m.values()].reduce((a, b) => a + b, 0);
    for (const g of Object.keys(GROUPS)) {
      const best = cand.filter(i => grp(U[i]) === g).sort((a, b) => U[b]._wr - U[a]._wr).slice(0, 2); if (!best.length) continue;
      const cap = spent() + GSHARE[g] * tot;
      for (let k = 0; cnt() < MAXN; k++) { const i = best[k % best.length], c1 = B ? U[i].cost : 1;
        if (spent() + c1 > cap + 1e-6 || (m.get(i) || 0) >= capOf(U[i])) { if (best.every(j => spent() + (B ? U[j].cost : 1) > cap + 1e-6 || (m.get(j) || 0) >= capOf(U[j]))) break; continue; }
        m.set(i, (m.get(i) || 0) + 1); }
    }
    let c = canon([...m]); const top = cand.slice().sort((a, b) => U[b]._wr - U[a]._wr).slice(0, 6), r = mulberry(7);
    return fill(c, top, U, B, r, 6);
  }

  /* ---------- Workers ---------- */
  let ctl = null;
  const setProg = (pct, txt) => { if (!progEl) return; if (pct == null) { progEl.hidden = true; return; } progEl.hidden = false; pfillEl.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + "%"; if (txt !== undefined) ptxtEl.textContent = txt; };
  const fmtEta = sec => { sec = Math.max(0, Math.round(sec)); return sec >= 60 ? `${Math.floor(sec / 60)} min ${String(sec % 60).padStart(2, "0")} s` : `${sec} s`; };
  function stop() { if (ctl) { ctl.cancelled = true; ctl.workers.forEach(w => w.terminate()); ctl = null; } setProg(null); goEl.textContent = "Chercher les meilleures compositions"; }
  function pool(U, panel, lordA, vs) {
    const P = panel.length, wp = new WorkerPool(workerUrl("compworker.js", {sim: "sim.js"}), hwThreads(), {type: "init", units: U, panel, lordA, ...vs});
    /* Évalue une liste de compositions : renvoie pour chacune les marges contre chaque armée du panel (répartition dynamique, pré-filtrage optionnel cutoff/minN) */
    const evalAll = async (comps, auto, opt) => {
      const out = new Array(comps.length), {cutoff, minN, onItem} = opt || {};
      let played = 0, pruned = 0, done = 0;
      await wp.run(comps.length, i => ({msg: {type: "eval", comps: [comps[i]], auto, cutoff, minN}}), (i, d) => {
        out[i] = Array.from(d.out.slice(0, P)); played += d.played || P; pruned += d.pruned || 0; done++;
        if (onItem) onItem(done, comps.length, played, pruned);
      });
      return {out, played, pruned};
    };
    return {W: wp.W, workers: wp.workers, evalAll};
  }

  /* Effets « race adverse » (étiquettes « vs:… ») : ceux du camp cherché dépendent de l'armée d'en face (étiquettes de ses unités, comme dans l'onglet Combat) ; une table de mods par signature
     d'étiquettes, envoyée aux workers. ids : indices (dans UW) des unités cherchées et du seigneur. Renvoie undefined si aucun effet ne s'applique. */
  const tagsOf = us => { const t = new Set(); for (const u of us) for (const g of window.DuelCalc.raceTags(u)) t.add(g); return t; };
  const facTags = fk => tagsOf([{cultures: [(D.facInfo[ownFac(fk)] || {}).culture || ""]}]);
  function vsTables(own, U, ids, panel) {
    const vsA = [], sigs = new Map(), vsOf = panel.map(spec => { const tags = tagsOf(spec.map(([i]) => U[i])), sig = [...tags].sort().join();
      if (!sigs.has(sig)) { const t = {}; for (const i of ids) { const m = i < 0 ? undefined : own.vs(U[i], tags); if (m) t[i] = m; }
        sigs.set(sig, Object.keys(t).length ? vsA.push(t) - 1 : -1); }
      return sigs.get(sig); });
    return vsA.length ? {vsA, vsOf} : undefined;
  }
  /* Mode Contre-armée : les mods de l'armée cible viennent de l'onglet Combat, qui a évalué les effets « vs:… » de son seigneur contre l'armée A du moment. On les retire ici (à la réception de la cible)
     et on garde dans e.vs les effets « race adverse » seuls, à réévaluer contre la faction cherchée (cibleMods). Les effets à condition mixte (race ou contexte) restent ceux du Combat. */
  function prepareTarget(t) {
    if (!t || !t.units) return t;
    const sc = t.fac, fac = sc === ALL || isMulti(sc) ? null : isRace(sc) ? mainFacOf(sc.slice(RACE.length)) : sc;
    const FX = window.TWW3_EFFECTS || {leaders: {}, lords: {}}, sel = t.lord && t.lord.sel, lv50 = !!(t.lord && t.lord.lv50);
    const st = sel === "auto" ? (FX.leaders[fac] || [])[0] : sel === "none" ? null : sel, lord = st && FX.lords[st];
    if (!lord) return t;
    const inProf = PROFILE.on && PROFILE.st === st, sk = inProf ? PROFILE.condEff || [] : lv50 && window.lordSkillEffects ? window.lordSkillEffects(st, 50, fac) : [];
    const eff = lord.effects.concat(sk).filter(e => e.stat && e.cond && e.c && e.c.length && !e.c.includes("?") && e.c.every(g => g.startsWith("vs:")));
    const a = window.getBattleArmy && window.getBattleArmy("A"), was = tagsOf((a ? a.units : []).map(e => UNIT_BY_ID[e.id]).filter(Boolean));
    return {...t, units: t.units.map(e => { const u = UNIT_BY_ID[e.id];
      if (!u || (u._lm && u.id === lord.unit && !u._pm && !lv50)) return e;                                    // même règle que le Combat : seigneur au niveau PvP, rien à ajouter
      const vs = eff.filter(x => x.units == null || (x.units === "lord" ? u.id === lord.unit : x.units instanceof Set ? x.units.has(u.id) : x.units.includes(u.id)));
      if (!vs.length) return e;
      const base = {ma: u.ma, md: u.md, armour: u.armour, ld: u.ld, charge: u.charge}, m = {...e.mods};
      for (const x of vs) if (x.c.some(g => was.has(g))) addEffect(m, {...x, v: -x.v}, base);
      return {...e, mods: m, vs, base}; })};
  }
  const targetMods = (e, tags) => { const on = (e.vs || []).filter(x => x.c.some(g => tags.has(g))); if (!on.length) return e.mods;
    const m = {...e.mods}; for (const x of on) addEffect(m, x, e.base); return m; };

  /* Classement Elo des armées (section « Classement Elo des factions ») : par classe de factions, du meilleur au moins bon, le champion et jusqu'à NARM-1 autres armées du top, choisies pour leur composition différente
     (parts du coût par type), de sorte que le panel d'adversaires couvre plus de styles que les seuls champions */
  const NARM = 3, POOLS = {};
  const shareVec = c => { const v = {front: 0, ranged: 0, shock: 0, big: 0}; let t = 0; for (const [id, n] of c) { const u = UNIT_BY_ID[id], g = u && grp(u); if (!g) continue; v[g] += u.cost * n; t += u.cost * n; } for (const k in v) v[k] /= t || 1; return v; };
  const vdist = (x, y) => Object.keys(x).reduce((a, k) => a + Math.abs(x[k] - y[k]), 0);
  const domOf = c => { const v = shareVec(c), g = Object.keys(v).sort((x, y) => v[y] - v[x])[0]; return v[g] > 0 ? g : ""; };
  function diverse(top) { const ch = [top[0]], vs = [shareVec(top[0].c)];
    while (ch.length < NARM) { let best = -1, bi = -1; top.forEach((t, i) => { if (ch.includes(t)) return; const v = shareVec(t.c), d = Math.min(...vs.map(w => vdist(v, w))); if (d > best) { best = d; bi = i; } });
      if (bi < 0 || best < 0.12) break; ch.push(top[bi]); vs.push(shareVec(top[bi].c)); }
    return ch; }
  async function loadPool(B) { const k = B ? "pvp" : "illimite";
    if (!POOLS[k]) { try { const r = await fetch(k === "pvp" ? "data/comps_pool.json" : "data/comps_pool_illimite.json", {cache: "no-cache"}); if (!r.ok) throw new Error(r.status); const o = await r.json();
      const clean = t => !t || /\{\{/.test(t) ? null : t;
      POOLS[k] = Object.values(o.classes).filter(c => c.top && c.top.length).sort((a, b) => b.top[0].elo - a.top[0].elo).map(c => ({f: c.faction, elo: c.top[0].elo, arms: diverse(c.top).map(t => ({c: t.c, elo: t.elo, ty: domOf(t.c)})),
        name: (clean(D.factions[c.faction]) || clean(c.nom) || c.faction).replace(/ \(\+\d+\)$/, "") + (c.factions.length > 1 ? ` (+${c.factions.length - 1})` : "")})); } catch (e) { return null; } }
    return POOLS[k]; }
  /* Elo estimé : celui pour lequel le score attendu contre les armées du panel (ae : leurs Elo) égale les victoires observées (victoire = marge > 0) */
  function eloOf(m, ae) { const w = m.reduce((a, v) => a + (v > 0 ? 1 : v === 0 ? 0.5 : 0), 0); let lo = 600, hi = 2800;
    for (let k = 0; k < 40; k++) { const R = (lo + hi) / 2, e = ae.reduce((a, o) => a + 1 / (1 + Math.pow(10, (o - R) / 400)), 0); if (e < w) lo = R; else hi = R; }
    return Math.round((lo + hi) / 2); }
  /* Colonnes de marges -> classes d'adversaires : ctx = {cls: [{f, name, elo, ix: colonnes}], ae: Elo de chaque colonne, at: type dominant de chaque colonne} */
  const mkCtx = (classes, items) => ({cls: classes.map((o, k) => ({f: o.f, name: o.name, elo: o.elo, ix: items.map((it, i) => it.k === k ? i : -1).filter(i => i >= 0)})).filter(c => c.ix.length), ae: items.map(it => it.elo), at: items.map(it => it.ty)});
  /* Ordre stratifié sur l'échelle Elo : les premiers adversaires du panel couvrent déjà le haut, le milieu et le bas du classement (indispensable pour un pré-filtrage non biaisé) */
  const stratify = arr => { const out = [], used = new Set(), n = arr.length;
    for (let step = n; step >= 1; step = Math.floor(step / 2)) {
      for (let i = Math.floor(step / 2); i < n; i += step) if (!used.has(i)) { used.add(i); out.push(arr[i]); }
      if (step === 1) break;
    }
    for (let i = 0; i < n; i++) if (!used.has(i)) out.push(arr[i]);
    return out; };

  /* ---------- Recherche ---------- */
  async function search() {
    stop();
    const fk = facEl.value, B = bget();
    if (fk === ALL || isMulti(fk)) { stEl.textContent = "Choisis une faction ou une race."; return; }
    const lm = lordEl.value;
    if ((lm !== "none" || heroEl.checked) && window.loadSkills && !window.TWW3_SKILLS) { stEl.textContent = "Chargement des compétences et technologies…"; await window.loadSkills(); }
    /* Tables d'unités envoyées aux workers (UW) : copies aux stats d'origine, modifiées par le seigneur de chaque camp (ArmyFX, profile.js) ; une même unité
       peut donc y figurer deux fois (dans la composition avec les bonus de son seigneur, dans une armée de référence avec ceux d'un autre). UL : mêmes copies + _wr. */
    const FX0 = window.ArmyFX(null, "none"), own = window.ArmyFX(ownFac(fk), lm), UW = [], UL = [];
    const add = (c, wr) => { UW.push(c); UL.push({...c, _wr: wr}); return UW.length - 1; };
    const withLord = lm !== "none" && !!own.lord;
    MAXN = withLord ? MAXARMY - 1 : MAXARMY;
    const candL = D.units.filter(u => (usable(u) || (heroEl.checked && isHero(u))) && inScope(u, fk)).map(u => add(own.copy(u, true), wrOf(u, B)));
    if (!candL.length) { stEl.textContent = "Aucune unité disponible avec tes filtres."; return; }
    const lordA = withLord ? add(own.lord, 0) : -1, lordCost = withLord ? own.lord.cost : 0;
    const Bc = B ? Math.max(0, B - lordCost) : 0;                                   // budget des unités (le seigneur est payé d'abord)
    /* Adversaires : le champion (meilleure armée) de chaque classe de factions du classement Elo des factions (data/comps_pool*.json), avec les effets de son seigneur non conditionnels
       et ceux « contre la race » de la faction cherchée (le classement Elo lui-même n'applique que les premiers). Cadre de budget : 12 000 (PvP) ou illimité si « Sans budget ». */
    stEl.textContent = "Chargement du classement Elo…"; setProg(2, "Chargement du classement Elo…"); const my0 = ctl = {cancelled: false, workers: []};
    const opps = await loadPool(B); if (ctl !== my0) return; if (!opps) { ctl = null; setProg(null); stEl.textContent = "Classement Elo indisponible (data/comps_pool*.json)."; return; }
    const LF = (window.TWW3_EFFECTS || {}).lords || {}, STOF = {}; for (const [st, l] of Object.entries(LF)) STOF[l.unit] ??= st;
    const mine = facTags(fk);
    const armyOf = c => { const ids = c.filter(([id]) => UNIT_BY_ID[id]), lid = (ids.find(([id]) => UNIT_BY_ID[id].role === "lord") || [])[0], lf = lid && LF[STOF[lid]], eff = lf ? lf.effects.filter(e => e.stat && (!e.cond || (e.c && !e.c.includes("?") && e.c.some(g => mine.has(g))))) : [];
      return ids.map(([id, n]) => { const u = FX0.copy(UNIT_BY_ID[id], true), m = {};
        for (const x of eff) if (x.units == null || (x.units === "lord" ? id === lf.unit : x.units.includes(id))) addEffect(m, x, u);
        return [add(u, 0), n, Object.keys(m).length ? m : undefined]; }); };
    /* Panel complet (note finale) : toutes les armées retenues de chaque classe. Panel de recherche : stratifié sur l'échelle Elo pour un pré-filtrage rapide non biaisé */
    const fast = qEl.value === "fast", stride = fast ? 2 : 4, flat = []; opps.forEach((o, k) => o.arms.forEach((a, j) => flat.push({k, j, elo: a.elo, ty: a.ty, c: a.c})));
    const panelF = flat.map(f => armyOf(f.c)), sidx = stratify(flat.map((f, i) => i).filter(i => flat[i].j === 0 && flat[i].k % stride === 0)), panelL = sidx.map(i => panelF[i]);
    const ctxF = mkCtx(opps, flat), ctxS = mkCtx(opps, sidx.map(i => flat[i]));
    const ids = candL.concat(lordA);
    let my = ctl = {cancelled: false, workers: []}, P0 = pool(UW, panelL, lordA, vsTables(own, UW, ids, panelL)); my.workers = P0.workers;
    goEl.textContent = "Arrêter"; const t0 = Date.now(), rnd = mulberry(Date.now() & 0xffff);
    const seen = new Map();   // clé -> {c, m (marges), s (note)}
    let totalBattles = 0, totalPruned = 0;
    const minN = Math.max(5, Math.min(8, Math.floor(panelL.length * 0.4)));
    const score = async (cs, cutoff, onItem) => { const todo = []; const ks = new Set();
      for (const c of cs) { const k = ckey(c); if (!seen.has(k) && !ks.has(k)) { ks.add(k); todo.push(c); } }
      if (todo.length) { const {out, played, pruned} = await P0.evalAll(todo, !fast, {cutoff: panelL.length >= 10 ? cutoff : null, minN, onItem}); if (my.cancelled) throw new Error("annulé");
        totalBattles += played; totalPruned += pruned;
        todo.forEach((c, q) => { const m = out[q]; seen.set(ckey(c), {c: canon(c), m, s: m.reduce((a, b) => a + b, 0) / m.length}); }); }
      return cs.map(c => seen.get(ckey(c))); };
    const randomComp = () => { const ws = Object.keys(GROUPS).map(() => rnd() + 0.05), sw = ws.reduce((a, b) => a + b, 0);
      let c = []; Object.keys(GROUPS).forEach((g, k) => { const cg = candL.filter(i => grp(UL[i]) === g); if (!cg.length) return;
        const sub = fill([], cg, UL, Bc ? Bc * ws[k] / sw : 0, rnd, 2); c = c.concat(B ? sub : sub.slice(0, Math.max(1, Math.round(MAXN * ws[k] / sw)))); });
      return fill(trim(canon(c), UL, Bc, rnd), candL, UL, Bc, rnd, 2); };
    const mutate = c => { const a = c.map(x => x.slice()), r = rnd();
      if (r < 0.4) { for (let k = 0, n = 1 + Math.floor(rnd() * 3); k < n && a.length; k++) { const j = Math.floor(rnd() * a.length); if (--a[j][1] <= 0) a.splice(j, 1); } }
      else if (r < 0.75 && a.length) { const j = Math.floor(rnd() * a.length), g = grp(UL[a[j][0]]), alt = candL.filter(i => grp(UL[i]) === g && i !== a[j][0]);
        if (alt.length) { const i = alt[Math.floor(rnd() * alt.length)], n = a[j][1]; a.splice(j, 1); const e = a.find(x => x[0] === i); if (e) e[1] += n; else a.push([i, n]); } }
      else { const j = Math.floor(rnd() * a.length); if (a.length) a.splice(j, 1); }
      return fill(trim(canon(a), UL, Bc, rnd), candL, UL, Bc, rnd, 2); };
    const cross = (x, y) => { const ids = new Set([...x, ...y].map(([i]) => i)), mx = new Map(x), my2 = new Map(y), c = [];
      ids.forEach(i => { const n = rnd() < 0.5 ? mx.get(i) || 0 : my2.get(i) || 0; if (n) c.push([i, n]); });
      return fill(trim(canon(c), UL, Bc, rnd), candL, UL, Bc, rnd, 2); };
    const say = t => { stEl.textContent = t; };
    const maxStall = fast ? STALL : STALL + 2;
    const updProg = (frac, label) => {
      const pct = Math.max(2, Math.min(99, frac * 100)), elap = (Date.now() - t0) / 1000;
      const eta = frac > 0.04 ? ` · reste ≈ ${fmtEta(elap * (1 - frac) / frac)}` : "";
      setProg(pct, `${Math.round(pct)} % — ${label}${eta}`);
    };
    try {
      say(`Préparation : ${candL.length} unités candidates${withLord ? ` + ${own.name} (niveau ${own.level})` : ""}, ${panelL.length} adversaires (sur ${panelF.length} en note finale), ${P0.W} thread${P0.W > 1 ? "s" : ""}…`);
      let popc = [reference(candL, UL, Bc)]; while (popc.length < POP) popc.push(randomComp());
      let pop = await score(popc, null, (d, tot) => updProg(0.05 + 0.05 * d / Math.max(1, tot), `Génération 1/${GENS} (${d}/${tot})`)), best = -Infinity, stall = 0;
      for (let g = 1; g <= GENS && stall < maxStall; g++) {
        pop.sort((a, b) => b.s - a.s);
        if (pop[0].s > best + 0.002) { best = pop[0].s; stall = 0; } else stall++;
        const estG = Math.min(GENS, g + Math.max(1, maxStall - stall));
        const gFrac = 0.1 + 0.65 * (g / estG);
        updProg(gFrac, `Génération ${g}/${GENS} · meilleure note ${fmt(pop[0].s)}`);
        say(`Génération ${g} / ${GENS} · meilleure note ${fmt(pop[0].s)} · ${seen.size} compositions (${totalBattles.toLocaleString("fr-FR")} batailles${totalPruned ? `, ${totalPruned} écartées tôt` : ""}) · ${Math.round((Date.now() - t0) / 1000)} s`);
        draw(results(seen, UL, B), UW, ctxS, B, false, withLord ? {u: UW[lordA], lv: own.level} : null);
        const elite = pop.slice(0, 4), pick = () => { const a = pop[Math.floor(rnd() * pop.length)], b = pop[Math.floor(rnd() * pop.length)]; return a.s > b.s ? a : b; };
        const kids = []; while (kids.length < POP - elite.length) { const r = rnd(); kids.push(r < 0.5 ? cross(pick().c, pick().c) : r < 0.85 ? mutate(pick().c) : randomComp()); }
        const cutoff = g >= 2 && pop.length >= 8 ? pop[Math.min(7, pop.length - 1)].s - 0.16 : null;
        pop = elite.concat(await score(kids, cutoff, (d, tot) => updProg(0.1 + 0.65 * ((g + d / Math.max(1, tot)) / Math.max(estG, g + 1)), `Génération ${g + 1}/${GENS} (${d}/${tot})`)));
      }
      /* Note finale en deux temps (la recherche fait charger les deux camps : 4 à 8 fois plus rapide, mais pas la même stratégie que la note affichée) :
         1. les FINAL meilleures compositions (différentes, un de chaque style d'abord) sont rejouées avec la stratégie automatique des deux camps contre le panel de recherche, puis reclassées ;
         2. les FINALF premières sont rejouées, toujours en stratégie automatique, contre le panel complet (toutes les armées retenues de chaque faction), ce qui donne la note et l'Elo affichés. */
      let top;
      if (!fast) top = results(seen, UL, B).slice(0, FINALF);   // déjà en stratégie automatique
      else {
      const top0 = [], all = [...seen.values()].sort((a, b) => b.s - a.s);
      for (const [, , ok] of STYLES) { const b = all.find(x => ok(rangedShare(x.c, UL, B))); if (b && !top0.includes(b)) top0.push(b); }
      for (const x of all) { if (top0.length >= FINAL) break; if (!top0.includes(x)) top0.push(x); }
      say(`Reclassement : ${top0.length} compositions rejouées avec la stratégie automatique des deux camps…`);
      updProg(0.76, `Reclassement (${top0.length} compositions)…`);
      const {out: fin0, played: p0} = await P0.evalAll(top0.map(x => x.c), true, {onItem: (d, tot) => updProg(0.76 + 0.10 * d / Math.max(1, tot), `Reclassement (${d}/${tot})`)}); if (my.cancelled) throw new Error("annulé");
      totalBattles += p0;
      top = results(new Map(top0.map((x, q) => [ckey(x.c), {c: x.c, m: fin0[q], s: fin0[q].reduce((a, b) => a + b, 0) / fin0[q].length}])), UL, B).slice(0, FINALF);
      }
      say(`Note finale : ${top.length} compositions contre les ${panelF.length} armées du panel complet…`);
      updProg(0.86, `Note finale (${top.length} × ${panelF.length} armées)…`);
      P0.workers.forEach(w => w.terminate()); const P1 = pool(UW, panelF, lordA, vsTables(own, UW, ids, panelF)); my.workers = P1.workers;   // panel complet : nouveaux workers
      const {out: fin, played: p1} = await P1.evalAll(top.map(x => x.c), true, {onItem: (d, tot) => updProg(0.86 + 0.13 * d / Math.max(1, tot), `Note finale (${d}/${tot})`)}); if (my.cancelled) throw new Error("annulé");
      totalBattles += p1;
      const seenF = new Map(top.map((x, q) => [ckey(x.c), {c: x.c, m: fin[q], s: fin[q].reduce((a, b) => a + b, 0) / fin[q].length}]));
      const res = results(seenF, UL, B), secs = Math.round((Date.now() - t0) / 1000);
      const store = {ver: VER, secs, n: seen.size, ctx: ctxF, nsearch: panelL.length, lord: withLord ? {id: own.lord.id, lv: own.level} : null, nolord: lm !== "none" && !withLord, res: res.map(x => ({c: x.c.map(([i, n]) => [UW[i].id, n]), m: x.m.map(v => Math.round(v * 1000) / 1000), s: x.s, st: x.st})),
        champ: opps.map(o => o.arms[0].c)};
      PREF.set("cp:" + key(), store);
      setProg(null);
      say(`Terminé : ${seen.size} compositions jouées (${totalBattles.toLocaleString("fr-FR")} batailles${totalPruned ? `, ${totalPruned} écartées tôt` : ""}) en ${secs} s, puis ${top.length} rejouées contre ${panelF.length} armées.`);
      my.done = true;
    } catch (err) { setProg(null); if (!(err && err.message === "annulé")) { say("Échec : " + (err && err.message || err)); console.error(err); } }
    finally { if (ctl === my) { my.workers.forEach(w => w.terminate()); ctl = null; setProg(null); goEl.textContent = "Relancer la recherche"; if (my.done) show(); } }
  }
  /* Meilleure composition de chaque style, puis les suivantes (5 au plus, différentes d'au moins 4 exemplaires) */
  function results(seen, U, B) {
    const all = [...seen.values()].sort((a, b) => b.s - a.s), out = [];
    const dist = (x, y) => { const m = new Map(x.c); let d = 0; y.c.forEach(([i, n]) => { d += Math.abs((m.get(i) || 0) - n); m.delete(i); }); m.forEach(n => { d += n; }); return d; };
    for (const [st, , ok] of STYLES) { const b = all.find(x => ok(rangedShare(x.c, U, B))); if (b) out.push({...b, st}); }
    for (const x of all) { if (out.length >= 5) break; if (out.some(y => y.c === x.c || dist(x, y) < 4)) continue; out.push({...x, st: STYLES.find(([, , ok]) => ok(rangedShare(x.c, U, B)))[0]}); }
    return out.sort((a, b) => b.s - a.s);
  }
  const fmt = s => (s >= 0 ? "+" : "−") + Math.abs(Math.round(s * 100));

  /* ---------- Affichage ---------- */
  const TYPE = {front: "infanterie de ligne", ranged: "tir et artillerie", shock: "cavalerie et chars", big: "monstres et grandes bêtes"};
  const avg = (m, ix) => ix.reduce((a, i) => a + m[i], 0) / ix.length;
  /* Tuile d'unité : l'icône entière (format du jeu), quantité en haut à droite, nom et coût par-dessus avec un contour noir */
  const tile = (u, k, cap) => `<div class="rt on${u.ror ? " ror" : ""}" tabindex="0" data-id="${E(u.id)}" title="${E(u.name)}"><span class="rpic">${portrait(u, "tile")}${k ? `<b class="rn">×${k}</b>` : ""}</span><span class="rcap"><em>${cap || E(u.name)}</em><i>${u.cost.toLocaleString("fr-FR")}</i></span></div>`;
  let lastView = null;
  function draw(res, U, ctx, B, final, lord) {
    const {cls, ae, at} = ctx, N = ae.length;
    lastView = {res, U, ctx, B, lord};
    resEl.innerHTML = res.map((x, r) => {
      const n = countOf(x.c) + (lord ? 1 : 0), cost = costOf(x.c, U) + (lord ? lord.u.cost : 0), wins = x.m.filter(v => v > 0).length;
      const rows = x.c.slice().sort((a, b) => b[1] - a[1] || (U[b[0]].cost - U[a[0]].cost)).map(([i, k]) => tile(U[i], k)).join("");
      const lrow = lord ? tile(lord.u, 0, `<b>Seigneur</b> ${E(lord.u.name)}`).replace('class="rt on', 'class="rt on lord') : "";
      const cm = cls.map(c => avg(x.m, c.ix));
      const vs = cls.map((c, j) => { const v = cm[j]; return `<span class="cp-vs ${v > 0 ? "w" : "l"}" title="${E(c.name)} : ${c.ix.map(i => `Elo ${ae[i]} ${fmt(x.m[i])}`).join(" · ")}">${crest(c.f, "xs", c.name)}<i>${fmt(v)}</i></span>`; }).join("");
      const st = STYLES.find(s => s[0] === x.st);
      const worst = cm.map((v, j) => [v, j]).filter(([v]) => v < 0.1).sort((p, q) => p[0] - q[0]).slice(0, 3);
      const weak = worst.length ? `<p class="cp-weak"><b>Point faible :</b> ${worst.map(([v, j]) => { const c = cls[j], w = c.ix.reduce((a, i) => x.m[i] < x.m[a] ? i : a, c.ix[0]), ai = c.ix.indexOf(w), t = TYPE[at[w]];
        return `<button type="button" class="cp-wkbtn" data-ci="${r}" data-wf="${E(c.f)}" data-wai="${ai}" title="Tester ce duel dans « Combat d'armées » (ta composition en A contre cet adversaire en B)">${crest(c.f, "xs", c.name)} ${E(c.name)} <small>Elo ${ae[w]}</small>${t ? ` (armée à dominante ${t})` : ""} <i>${fmt(x.m[w])}</i> ⚔</button>`; }).join(" ")}</p>` : `<p class="cp-weak"><b>Point faible :</b> aucun, elle l'emporte en moyenne contre toutes les classes d'adversaires.</p>`;
      return `<article class="cp-card st-${x.st}"><header><b class="cp-rank">${r + 1}</b><span class="cp-style ${x.st}">${st ? st[1] : ""}</span><span class="cp-score" title="Marge moyenne contre les ${N} armées du panel (sur 100)">Note ${fmt(x.s)}</span><span class="cp-elo" title="Position estimée dans le classement Elo des factions (moyenne du pool = 1 500)">≈ Elo ${eloOf(x.m, ae)}</span>
        <span class="cp-meta">${wins} victoire${wins > 1 ? "s" : ""} sur ${N} armées · ${n} unité${n > 1 ? "s" : ""} · ${cost.toLocaleString("fr-FR")} or${B ? ` sur ${B.toLocaleString("fr-FR")}` : ""}</span>
        <button type="button" class="mgo cp-bat" data-ci="${r}" title="Charger cette armée dans « Combat d'armées » (armée A)">⚔ Combat</button></header>
        <div class="cp-units">${lrow}${rows}</div><div class="cp-vsl"><small>Contre (moyenne par faction) :</small>${vs}</div>${weak}</article>`;
    }).join("") || (final ? `<p class="cp-empty">Aucune composition trouvée.</p>` : "");
  }
  function drawCounterBanner() {
    if (!COUNTER) { cntEl.hidden = true; return; }
    cntEl.hidden = false;
    const tot = COUNTER.units.reduce((s, e) => s + e.count, 0);
    const list = COUNTER.units.map(e => { const u = UNIT_BY_ID[e.id]; return u ? `${e.count > 1 ? e.count + "× " : ""}${E(u.name)}` : ""; }).filter(Boolean).join(", ");
    cntEl.innerHTML = `<div class="cp-cnth"><b>🎯 Mode Contre-armée</b> — cible : ${crest(COUNTER.fac === ALL || isMulti(COUNTER.fac) ? ALL : isRace(COUNTER.fac) ? mainFacOf(COUNTER.fac.slice(RACE.length)) : COUNTER.fac, "xs")} <b>${E(COUNTER.name)}</b> (${tot} unité${tot > 1 ? "s" : ""} · ${Math.round(COUNTER.cost).toLocaleString("fr-FR")} or)<button type="button" id="cpcntx" class="cp-cntx">✕ Revenir au classement général</button></div><small class="cp-cntl">${list}</small>`;
    cntEl.querySelector("#cpcntx").onclick = () => { COUNTER = null; stop(); drawCounterBanner(); auto(); };
  }
  async function searchCounter() {
    stop();
    const fk = facEl.value, B = bget(), T = COUNTER;
    if (!T || !T.units.length) return;
    if (fk === ALL || isMulti(fk)) { stEl.textContent = "Choisis une faction ou une race."; return; }
    const lm = lordEl.value;
    if ((lm !== "none" || heroEl.checked) && window.loadSkills && !window.TWW3_SKILLS) { stEl.textContent = "Chargement des compétences et technologies…"; await window.loadSkills(); }
    const FX0 = window.ArmyFX(null, "none"), own = window.ArmyFX(ownFac(fk), lm), UW = [], UL = [];
    const add = (c, wr) => { UW.push(c); UL.push({...c, _wr: wr}); return UW.length - 1; };
    const withLord = lm !== "none" && !!own.lord;
    MAXN = withLord ? MAXARMY - 1 : MAXARMY;
    const candL = D.units.filter(u => (usable(u) || (heroEl.checked && isHero(u))) && inScope(u, fk)).map(u => add(own.copy(u, true), wrOf(u, B)));
    if (!candL.length) { stEl.textContent = "Aucune unité disponible avec tes filtres."; return; }
    const lordA = withLord ? add(own.lord, 0) : -1, lordCost = withLord ? own.lord.cost : 0;
    const Bc = B ? Math.max(0, B - lordCost) : 0;
    const mine = facTags(fk);
    const targetSpec = T.units.filter(e => UNIT_BY_ID[e.id]).map(e => [add(FX0.copy(UNIT_BY_ID[e.id], true), 0), e.count, targetMods(e, mine)]);
    if (!targetSpec.length) { stEl.textContent = "Armée cible vide."; return; }
    let my = ctl = {cancelled: false, workers: []}, P0 = pool(UW, [targetSpec], lordA, vsTables(own, UW, candL.concat(lordA), [targetSpec])); my.workers = P0.workers;
    goEl.textContent = "Arrêter"; const t0 = Date.now(), rnd = mulberry(Date.now() & 0xffff);
    const seen = new Map();
    const score = async cs => { const todo = []; const ks = new Set();
      for (const c of cs) { const k = ckey(c); if (!seen.has(k) && !ks.has(k)) { ks.add(k); todo.push(c); } }
      if (todo.length) { const {out} = await P0.evalAll(todo, true); if (my.cancelled) throw new Error("annulé");
        todo.forEach((c, q) => { const m = out[q]; seen.set(ckey(c), {c: canon(c), m, s: m[0]}); }); }
      return cs.map(c => seen.get(ckey(c))); };
    const randomComp = () => { const ws = Object.keys(GROUPS).map(() => rnd() + 0.05), sw = ws.reduce((a, b) => a + b, 0);
      let c = []; Object.keys(GROUPS).forEach((g, k) => { const cg = candL.filter(i => grp(UL[i]) === g); if (!cg.length) return;
        const sub = fill([], cg, UL, Bc ? Bc * ws[k] / sw : 0, rnd, 2); c = c.concat(B ? sub : sub.slice(0, Math.max(1, Math.round(MAXN * ws[k] / sw)))); });
      return fill(trim(canon(c), UL, Bc, rnd), candL, UL, Bc, rnd, 2); };
    const mutate = c => { const a = c.map(x => x.slice()), r = rnd();
      if (r < 0.4) { for (let k = 0, n = 1 + Math.floor(rnd() * 3); k < n && a.length; k++) { const j = Math.floor(rnd() * a.length); if (--a[j][1] <= 0) a.splice(j, 1); } }
      else if (r < 0.75 && a.length) { const j = Math.floor(rnd() * a.length), g = grp(UL[a[j][0]]), alt = candL.filter(i => grp(UL[i]) === g && i !== a[j][0]);
        if (alt.length) { const i = alt[Math.floor(rnd() * alt.length)], n = a[j][1]; a.splice(j, 1); const e = a.find(x => x[0] === i); if (e) e[1] += n; else a.push([i, n]); } }
      else { const j = Math.floor(rnd() * a.length); if (a.length) a.splice(j, 1); }
      return fill(trim(canon(a), UL, Bc, rnd), candL, UL, Bc, rnd, 2); };
    const cross = (x, y) => { const ids = new Set([...x, ...y].map(([i]) => i)), mx = new Map(x), my2 = new Map(y), c = [];
      ids.forEach(i => { const n = rnd() < 0.5 ? mx.get(i) || 0 : my2.get(i) || 0; if (n) c.push([i, n]); });
      return fill(trim(canon(c), UL, Bc, rnd), candL, UL, Bc, rnd, 2); };
    const CGENS = 16, CSTALL = 5;
    try {
      setProg(4, `Recherche d'un contre contre ${T.name}…`);
      let popc = [reference(candL, UL, Bc)]; while (popc.length < POP) popc.push(randomComp());
      let pop = await score(popc), best = -Infinity, stall = 0;
      for (let g = 1; g <= CGENS && stall < CSTALL; g++) {
        pop.sort((a, b) => b.s - a.s);
        if (pop[0].s > best + 0.002) { best = pop[0].s; stall = 0; } else stall++;
        const frac = g / Math.min(CGENS, g + Math.max(1, CSTALL - stall)), elap = (Date.now() - t0) / 1000;
        setProg(frac * 100, `${Math.round(frac * 100)} % — Contre-armée : gén. ${g}/${CGENS} · marge ${fmt(pop[0].s)} · reste ≈ ${fmtEta(elap * (1 - frac) / Math.max(0.05, frac))}`);
        stEl.textContent = `Contre-armée : génération ${g}/${CGENS} · meilleure marge ${fmt(pop[0].s)} · ${seen.size} compositions (${Math.round(elap)} s)`;
        drawCounterRes(results(seen, UL, B), UW, B, withLord ? {u: UW[lordA], lv: own.level} : null);
        const elite = pop.slice(0, 4), pick = () => { const a = pop[Math.floor(rnd() * pop.length)], b = pop[Math.floor(rnd() * pop.length)]; return a.s > b.s ? a : b; };
        const kids = []; while (kids.length < POP - elite.length) { const r = rnd(); kids.push(r < 0.5 ? cross(pick().c, pick().c) : r < 0.85 ? mutate(pick().c) : randomComp()); }
        pop = elite.concat(await score(kids));
      }
      const res = results(seen, UL, B), secs = Math.round((Date.now() - t0) / 1000);
      drawCounterRes(res, UW, B, withLord ? {u: UW[lordA], lv: own.level} : null);
      stEl.textContent = `Contre-armée trouvée : ${seen.size} compositions testées en ${secs} s (meilleure marge ${res[0] ? fmt(res[0].s) : "—"}).`;
    } catch (err) { if (!(err && err.message === "annulé")) { stEl.textContent = "Échec : " + (err && err.message || err); console.error(err); } }
    finally { if (ctl === my) { my.workers.forEach(w => w.terminate()); ctl = null; setProg(null); goEl.textContent = "Relancer la recherche"; } }
  }
  function drawCounterRes(res, U, B, lord) {
    lastView = {res, U, B, lord, counter: COUNTER};
    resEl.innerHTML = res.map((x, r) => {
      const n = countOf(x.c) + (lord ? 1 : 0), cost = costOf(x.c, U) + (lord ? lord.u.cost : 0);
      const rows = x.c.slice().sort((a, b) => b[1] - a[1] || (U[b[0]].cost - U[a[0]].cost)).map(([i, k]) => tile(U[i], k)).join("");
      const lrow = lord ? tile(lord.u, 0, `<b>Seigneur</b> ${E(lord.u.name)}`).replace('class="rt on', 'class="rt on lord') : "";
      const st = STYLES.find(s => s[0] === x.st);
      const verdict = x.s > 0 ? "Victoire" : x.s < 0 ? "Défaite" : "Égalité";
      return `<article class="cp-card st-${x.st}"><header><b class="cp-rank">${r + 1}</b><span class="cp-style ${x.st}">${st ? st[1] : ""}</span><span class="cp-score" title="Marge contre l'armée cible (sur 100)">${verdict} ${fmt(x.s)}</span>
        <span class="cp-meta">${n} unité${n > 1 ? "s" : ""} · ${cost.toLocaleString("fr-FR")} or${B ? ` sur ${B.toLocaleString("fr-FR")}` : ""}</span>
        <button type="button" class="mgo cp-bat" data-ci="${r}" title="Charger ce contre en Armée A face à l'armée cible en B et simuler">⚔ Tester ce contre</button></header>
        <div class="cp-units">${lrow}${rows}</div></article>`;
    }).join("") || `<p class="cp-empty">Aucune composition trouvée.</p>`;
  }
  window.startCounterSearch = (target, myFac) => {
    if (!target || !target.units || !target.units.length) return;
    COUNTER = prepareTarget(target);
    if (myFac && okFacKey(myFac) && myFac !== ALL && !isMulti(myFac)) { syncing = true; try { setFac(facEl, myFac); PREF.set("cp.fac", myFac); } finally { syncing = false; } }
    if (target.cost > 0) { const b = target.cost > 20500 ? 0 : Math.max(4000, Math.min(20500, Math.round(target.cost / 500) * 500)); bset(b); blab(); PREF.set("cp.bud", bget()); }
    drawCounterBanner();
    nb.click();
    searchCounter();
  };
  cntGoEl.onclick = () => {
    const t = window.getBattleArmy && window.getBattleArmy("B");
    if (!t || !t.units.length) { stEl.textContent = "Ajoute d'abord une armée B dans l'onglet « Combat d'armées »."; return; }
    COUNTER = prepareTarget(t); drawCounterBanner(); searchCounter();
  };
  async function sendToCombat(ci, foeFac, foeArmIdx) {
    if (!lastView || !lastView.res[ci] || !window.loadBattleArmy) return;
    const {res, U, B, lord, counter} = lastView, x = res[ci];
    const pairs = (lord ? [[lord.u.id, 1]] : []).concat(x.c.map(([i, n]) => [U[i].id, n]));
    const lv50 = !!(lord && lord.lv >= 50);
    window.loadBattleArmy("A", facEl.value, pairs, lord ? null : "none", lv50);
    if (counter) {
      window.loadBattleArmy("B", counter.fac, counter.units.map(e => [e.id, e.count]), counter.lord.sel, counter.lord.lv50);
    } else if (foeFac) {
      const opps = await loadPool(B), cls = opps && opps.find(o => o.f === foeFac), arm = cls && (cls.arms[foeArmIdx] || cls.arms[0]);
      if (arm) window.loadBattleArmy("B", foeFac, arm.c, null, false);
    }
    document.querySelector('#nav [data-tab="battle"]').click();
    if (foeFac || counter) { const sim = document.getElementById("sim"); if (sim) sim.click(); }
  }
  resEl.addEventListener("click", e => {
    const b = e.target.closest(".cp-bat"); if (b) { sendToCombat(+b.dataset.ci, null, 0); return; }
    const w = e.target.closest(".cp-wkbtn"); if (w) { sendToCombat(+w.dataset.ci, w.dataset.wf, +w.dataset.wai || 0); }
  });
  const facLabel = () => { const fk = facEl.value; return fk === ALL || isMulti(fk) ? "" : isRace(fk) ? D.cultures[fk.slice(RACE.length)] : D.factions[fk]; };
  /* Résultat mémorisé pour les réglages actuels (s'il a été calculé avec les mêmes données et le même simulateur) */
  function show() {
    if (ctl) return;
    if (COUNTER) { drawCounterBanner(); return; }
    const s = PREF.get("cp:" + key(), null), fk = facEl.value;
    if (!s || s.ver !== VER || !s.ctx) { if (window.EloView) window.EloView.mine(null); resEl.innerHTML = `<p class="cp-empty">Lance la recherche pour ${E(fk === ALL || isMulti(fk) ? "une faction" : isRace(fk) ? D.cultures[fk.slice(RACE.length)] : D.factions[fk])} (de 10 à 60 s selon le processeur).</p>`;
      stEl.textContent = s ? "Les données ont changé depuis le dernier calcul : à relancer." : ""; goEl.textContent = "Chercher les meilleures compositions"; return; }
    const byId = new Map(D.units.map(u => [u.id, u])), ids = [...new Set(s.res.flatMap(x => x.c.map(([id]) => id)))].filter(id => byId.has(id)), re = new Map(ids.map((id, k) => [id, k]));
    const U = ids.map(id => byId.get(id)), res = s.res.filter(x => x.c.every(([id]) => re.has(id))).map(x => ({...x, c: x.c.map(([id, n]) => [re.get(id), n])}));
    const lu = s.lord && byId.get(s.lord.id);
    if (window.EloView) window.EloView.mine(res[0] ? {elo: eloOf(res[0].m, s.ctx.ae), name: facLabel()} : null);
    draw(res, U, s.ctx, bget(), true, lu ? {u: lu, lv: s.lord.lv} : null);
    if (s.nolord) resEl.insertAdjacentHTML("afterbegin", `<p class="cp-empty">Pas de seigneur connu pour cette faction : compositions sans seigneur.</p>`);
    if (s.champ) resEl.insertAdjacentHTML("beforeend", `<details class="cp-panel"><summary>Les ${s.ctx.cls.length} classes d'adversaires (${s.ctx.ae.length} armées du classement Elo) : champion de chacune</summary><ul>${s.ctx.cls.map((c, j) => { const a = (s.champ[j] || []).filter(([id]) => byId.has(id));
      return `<li>${crest(c.f, "xs", c.name)}<b>${E(c.name)}</b> <small>Elo ${c.elo}</small> : ${a.map(([id, n]) => { const u = byId.get(id); return u.role === "lord" ? `seigneur ${E(u.name)}` : `${n} × ${E(u.name)}`; }).join(", ")}</li>`; }).join("")}</ul></details>`);
    stEl.textContent = `Calcul mémorisé : ${s.n} compositions jouées en ${s.secs} s.`; goEl.textContent = "Relancer la recherche";
  }
  goEl.onclick = () => { if (ctl) { stop(); stEl.textContent = "Recherche arrêtée."; show(); } else if (COUNTER) searchCounter(); else search(); };
  if (["comps", "meta"].includes(PREF.get("tab", "tier"))) nb.click();   // « meta » : ancien onglet « Duels d'armées », fusionné ici
})();
