"use strict";
/* Onglet « Compositions » (TODO point 2) : meilleures compositions d'armée (≤ 20 unités, avec ou sans budget) pour une faction ou une race.
   - Pas d'énumération (explosion combinatoire) : recherche guidée par un algorithme évolutionnaire (population, croisement, mutations, élitisme), dans le navigateur.
   - Unités candidates : celles de la faction (filtres bataillons de renom / DLC respectés), sans seigneurs ni héros ; le classement par duels (data/duels.js) sert à orienter
     les tirages (une unité qui gagne ses duels à coût égal est tirée plus souvent), jamais à noter une composition.
   - Note d'une composition : marge moyenne de batailles complètes (sim.js, comme l'onglet Combat, protection de l'arrière « Auto ») ; pendant la recherche les deux camps chargent
     (une bataille par adversaire), puis les FINAL meilleures sont rejouées avec la stratégie automatique de chaque camp (charge, marche, tenir, garder ses distances), qui donne la note affichée
     contre un panel d'adversaires de référence : une armée « type » par race (25), construite automatiquement à partir des meilleures unités de la race selon les duels,
     avec des parts fixes (infanterie de ligne, tir, choc, monstres). Le panel est le même pour toutes les factions : les notes se comparent d'une faction à l'autre.
   - Styles : la meilleure composition est retenue pour chaque style (part du budget en tir : mêlée, équilibrée, tir), pour ne pas montrer cinq variantes de la même armée.
   - Calcul réparti sur des Web Workers (compworker.js) ; résultat gardé dans le navigateur (localStorage) tant que les données et le simulateur ne changent pas.
   Limites : celles du simulateur (pas de flanquement, de ciblage ni de terrain), qui pèsent plus sur une armée que sur un duel ; pas de seigneur ni de héros (point 4 de TODO.md). */
(() => {
  const $c = s => document.querySelector(s), E = s => htmlEsc(s);
  const MAXN = 20, MAXCOPY = 8, POP = 20, GENS = 25, STALL = 6, FINAL = 16;
  const GROUPS = {front: ["inf_melee"], ranged: ["inf_ranged", "artillery", "cav_ranged"], shock: ["cav_melee", "chariot"], big: ["monster", "beast"]};
  const GSHARE = {front: 0.35, ranged: 0.25, shock: 0.15, big: 0.25};      // parts du budget des armées de référence
  const grp = u => Object.keys(GROUPS).find(g => GROUPS[g].includes(u.role));
  const STYLES = [["melee", "Mêlée", s => s < 0.15], ["mix", "Équilibrée", s => s >= 0.15 && s <= 0.4], ["ranged", "Tir", s => s > 0.4]];
  const verOf = name => { const u = [...document.scripts].map(x => x.src).concat([...document.querySelectorAll("link[href]")].map(x => x.href)).find(u => u.split("?")[0].endsWith("/" + name) && u.includes("?v="));
    return u ? u.split("?v=")[1] : ""; };
  const VER = ["units.js", "duels.js", "sim.js", "comps.js", "compworker.js"].map(verOf).join(".");

  /* ---------- Interface ---------- */
  const tab = document.createElement("section"); tab.id = "tab-comps"; tab.hidden = true;
  tab.innerHTML = `<div class="cp-ctl"><select id="cpfac"></select>
      <label class="cp-l"><span>Budget</span><select id="cpbud"><option value="0">Sans budget (20 unités)</option>${[6000, 8000, 10000, 12000, 15000, 20000].map(v => `<option value="${v}">${v.toLocaleString("fr-FR")} or</option>`).join("")}</select></label>
      <button type="button" id="cpgo" class="cp-go">Chercher les meilleures compositions</button><span id="cpst" class="cp-st"></span></div>
    <p class="cp-how">Recherche guidée (algorithme évolutionnaire) parmi les unités de la faction, sans seigneur ni héros. Chaque composition est jouée en <b>bataille complète</b> (même simulateur que « Combat d'armées » ; pendant la recherche les deux camps chargent, puis les meilleures sont rejouées avec la stratégie automatique des deux camps) contre <b>25 armées de référence</b>, une par race, construites à partir des meilleures unités de chaque race. Note = marge moyenne (part du coût encore en vie, la sienne moins celle de l'adversaire). Le simulateur n'a ni flanquement, ni ciblage, ni terrain : c'est un classement indicatif, à tester en jeu.</p>
    <div id="cpres"></div>`;
  $c("#tab-method").before(tab);
  const nb = document.createElement("button"); nb.dataset.tab = "comps"; nb.textContent = "Compositions";
  $c('#nav [data-tab="method"]').before(nb);
  nb.onclick = () => { PREF.set("tab", "comps"); document.querySelectorAll("#nav button").forEach(x => x.classList.toggle("on", x === nb));
    document.querySelectorAll("[id^=tab-]").forEach(e => e.hidden = e.id !== "tab-comps"); $c("#detail").hidden = true; show(); };
  const facEl = $c("#cpfac"), budEl = $c("#cpbud"), goEl = $c("#cpgo"), stEl = $c("#cpst"), resEl = $c("#cpres");
  const f0 = PREF.get("cp.fac", $c("#faction").value);
  initPicker(facEl, okFacKey(f0) && f0 !== ALL && !isMulti(f0) ? f0 : $c("#faction").value);
  budEl.value = String(PREF.get("cp.bud", 10000));
  const key = () => `${facEl.value}|${budEl.value}|${RORX.off ? 1 : 0}`;
  facEl.addEventListener("change", () => { PREF.set("cp.fac", facEl.value); stop(); show(); });
  budEl.addEventListener("change", () => { PREF.set("cp.bud", +budEl.value); stop(); show(); });
  document.addEventListener("rorchange", () => { stop(); show(); });

  /* ---------- Données ---------- */
  const modeOf = B => B ? "cost" : "count";
  const wrOf = (u, B) => { const d = window.TWW3_DUELS && window.TWW3_DUELS.modes[modeOf(B)]; return (d && d[u.id] && d[u.id].wr) || 0.2; };
  const capOf = u => u.ror ? 1 : MAXCOPY;                                  // un bataillon de renom n'existe qu'en un exemplaire par armée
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
      const ok = cand.filter(i => U[i].cost <= left && (m.get(i) || 0) < capOf(U[i])); if (!ok.length) break;
      const w = ok.map(i => Math.pow(U[i]._wr, k) * (m.has(i) ? 1.5 : 1)), s = w.reduce((a, b) => a + b, 0); let r = rnd() * s, j = 0;
      while (j < ok.length - 1 && (r -= w[j]) > 0) j++;
      m.set(ok[j], (m.get(ok[j]) || 0) + 1);
    }
    return canon([...m]);
  }
  /* Retire des exemplaires au hasard jusqu'à respecter le budget et les 20 unités */
  function trim(c, U, B, rnd) {
    const a = c.map(([i, n]) => [i, Math.min(n, capOf(U[i]))]);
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
  function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ---------- Workers ---------- */
  let ctl = null;
  function stop() { if (ctl) { ctl.cancelled = true; ctl.workers.forEach(w => w.terminate()); ctl = null; } goEl.textContent = "Chercher les meilleures compositions"; }
  function pool(U, panel) {
    const W = Math.max(1, Math.min(navigator.hardwareConcurrency || 4, 8)), workers = [], ready = [];
    for (let k = 0; k < W; k++) { const w = new Worker(`compworker.js?v=${verOf("compworker.js")}&sim=${verOf("sim.js")}`); workers.push(w);
      ready.push(new Promise((res, rej) => { w.onmessage = e => { if (e.data.type === "ready") res(); }; w.onerror = e => rej(new Error(e.message || "erreur du worker")); }));
      w.postMessage({type: "init", units: U, panel}); }
    let id = 0;
    /* Évalue une liste de compositions : renvoie pour chacune les marges contre chaque armée du panel */
    const evalAll = async (comps, auto) => { await Promise.all(ready); const P = panel.length, out = new Array(comps.length), per = Math.ceil(comps.length / W);
      await Promise.all(workers.map((w, k) => { const part = comps.slice(k * per, (k + 1) * per); if (!part.length) return null; const my = ++id;
        return new Promise((res, rej) => { w.onmessage = e => { if (e.data.type === "done" && e.data.id === my) { part.forEach((_, q) => { out[k * per + q] = Array.from(e.data.out.slice(q * P, (q + 1) * P)); }); res(); } };
          w.onerror = e => rej(new Error(e.message || "erreur du worker")); w.postMessage({type: "eval", id: my, comps: part, auto}); }); }));
      return out; };
    return {W, workers, evalAll};
  }

  /* ---------- Recherche ---------- */
  async function search() {
    stop();
    const fk = facEl.value, B = +budEl.value;
    if (fk === ALL || isMulti(fk)) { stEl.textContent = "Choisis une faction ou une race."; return; }
    const units = D.units.filter(usable), idx = new Map(units.map((u, i) => [u.id, i]));
    const U = units.map(u => ({...u, _wr: wrOf(u, B)}));
    const cand = units.filter(u => inScope(u, fk)).map(u => idx.get(u.id));
    if (!cand.length) { stEl.textContent = "Aucune unité disponible avec tes filtres."; return; }
    /* Panel : une armée de référence par race (unités de toute la race, mêmes filtres) */
    const cults = [...D.cultureOrder].filter(c => D.units.some(u => usable(u) && inScope(u, RACE + c)));
    const panel = cults.map(c => reference(units.filter(u => inScope(u, RACE + c)).map(u => idx.get(u.id)), U, B));
    // Unités envoyées aux workers : seulement celles qui servent (candidates + panel), réindexées
    const need = [...new Set(cand.concat(panel.flat().map(([i]) => i)))], re = new Map(need.map((i, k) => [i, k]));
    const UW = need.map(i => units[i]), UL = need.map(i => U[i]), candL = cand.map(i => re.get(i)), panelL = panel.map(c => c.map(([i, n]) => [re.get(i), n]));
    const my = ctl = {cancelled: false, workers: []}, P0 = pool(UW, panelL); my.workers = P0.workers;
    goEl.textContent = "Arrêter"; const t0 = Date.now(), rnd = mulberry(Date.now() & 0xffff);
    const seen = new Map();   // clé -> {c, m (marges), s (note)}
    const score = async cs => { const todo = []; const ks = new Set();
      for (const c of cs) { const k = ckey(c); if (!seen.has(k) && !ks.has(k)) { ks.add(k); todo.push(c); } }
      if (todo.length) { const res = await P0.evalAll(todo, false); if (my.cancelled) throw new Error("annulé");
        todo.forEach((c, q) => { const m = res[q]; seen.set(ckey(c), {c: canon(c), m, s: m.reduce((a, b) => a + b, 0) / m.length}); }); }
      return cs.map(c => seen.get(ckey(c))); };
    const randomComp = () => { const ws = Object.keys(GROUPS).map(() => rnd() + 0.05), sw = ws.reduce((a, b) => a + b, 0);
      let c = []; Object.keys(GROUPS).forEach((g, k) => { const cg = candL.filter(i => grp(UL[i]) === g); if (!cg.length) return;
        const sub = fill([], cg, UL, B ? B * ws[k] / sw : 0, rnd, 2); c = c.concat(B ? sub : sub.slice(0, Math.max(1, Math.round(MAXN * ws[k] / sw)))); });
      return fill(trim(canon(c), UL, B, rnd), candL, UL, B, rnd, 2); };
    const mutate = c => { const a = c.map(x => x.slice()), r = rnd();
      if (r < 0.4) { for (let k = 0, n = 1 + Math.floor(rnd() * 3); k < n && a.length; k++) { const j = Math.floor(rnd() * a.length); if (--a[j][1] <= 0) a.splice(j, 1); } }
      else if (r < 0.75 && a.length) { const j = Math.floor(rnd() * a.length), g = grp(UL[a[j][0]]), alt = candL.filter(i => grp(UL[i]) === g && i !== a[j][0]);
        if (alt.length) { const i = alt[Math.floor(rnd() * alt.length)], n = a[j][1]; a.splice(j, 1); const e = a.find(x => x[0] === i); if (e) e[1] += n; else a.push([i, n]); } }
      else { const j = Math.floor(rnd() * a.length); if (a.length) a.splice(j, 1); }
      return fill(trim(canon(a), UL, B, rnd), candL, UL, B, rnd, 2); };
    const cross = (x, y) => { const ids = new Set([...x, ...y].map(([i]) => i)), mx = new Map(x), my2 = new Map(y), c = [];
      ids.forEach(i => { const n = rnd() < 0.5 ? mx.get(i) || 0 : my2.get(i) || 0; if (n) c.push([i, n]); });
      return fill(trim(canon(c), UL, B, rnd), candL, UL, B, rnd, 2); };
    const say = t => { stEl.textContent = t; };
    try {
      say(`Préparation : ${cand.length} unités candidates, ${panel.length} armées de référence, ${P0.W} thread${P0.W > 1 ? "s" : ""}…`);
      let popc = [reference(candL, UL, B)]; while (popc.length < POP) popc.push(randomComp());
      let pop = await score(popc), best = -Infinity, stall = 0;
      for (let g = 1; g <= GENS && stall < STALL; g++) {
        pop.sort((a, b) => b.s - a.s);
        if (pop[0].s > best + 0.002) { best = pop[0].s; stall = 0; } else stall++;
        say(`Génération ${g} / ${GENS} · meilleure note ${fmt(pop[0].s)} · ${seen.size} compositions jouées (${(seen.size * panel.length).toLocaleString("fr-FR")} batailles) · ${Math.round((Date.now() - t0) / 1000)} s`);
        draw(results(seen, UL, B), UW, panelL, cults, B, false);
        const elite = pop.slice(0, 4), pick = () => { const a = pop[Math.floor(rnd() * pop.length)], b = pop[Math.floor(rnd() * pop.length)]; return a.s > b.s ? a : b; };
        const kids = []; while (kids.length < POP - elite.length) { const r = rnd(); kids.push(r < 0.5 ? cross(pick().c, pick().c) : r < 0.85 ? mutate(pick().c) : randomComp()); }
        pop = elite.concat(await score(kids));
      }
      /* Note finale : les meilleures compositions (différentes) sont rejouées avec la stratégie automatique des deux camps (la recherche fait charger les deux camps : 4 à 8 fois plus rapide) */
      const top = [], all = [...seen.values()].sort((a, b) => b.s - a.s);
      for (const [, , ok] of STYLES) { const b = all.find(x => ok(rangedShare(x.c, UL, B))); if (b && !top.includes(b)) top.push(b); }
      for (const x of all) { if (top.length >= FINAL) break; if (!top.includes(x)) top.push(x); }
      say(`Note finale : ${top.length} compositions rejouées avec la stratégie automatique des deux camps…`);
      const fin = await P0.evalAll(top.map(x => x.c), true); if (my.cancelled) throw new Error("annulé");
      const seenF = new Map(top.map((x, q) => [ckey(x.c), {c: x.c, m: fin[q], s: fin[q].reduce((a, b) => a + b, 0) / fin[q].length}]));
      const res = results(seenF, UL, B), secs = Math.round((Date.now() - t0) / 1000);
      const store = {ver: VER, secs, n: seen.size, cults, res: res.map(x => ({c: x.c.map(([i, n]) => [UW[i].id, n]), m: x.m.map(v => Math.round(v * 1000) / 1000), s: x.s, st: x.st})),
        panel: panelL.map(c => c.map(([i, n]) => [UW[i].id, n]))};
      PREF.set("cp:" + key(), store);
      say(`Terminé : ${seen.size} compositions jouées (${(seen.size * panel.length).toLocaleString("fr-FR")} batailles) en ${secs} s.`);
      my.done = true;
    } catch (err) { if (!(err && err.message === "annulé")) { say("Échec : " + (err && err.message || err)); console.error(err); } }
    finally { if (ctl === my) { my.workers.forEach(w => w.terminate()); ctl = null; goEl.textContent = "Relancer la recherche"; if (my.done) show(); } }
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
  function draw(res, U, panel, cults, B, final) {
    const name = c => D.cultures[c] || c;
    resEl.innerHTML = res.map((x, r) => {
      const n = countOf(x.c), cost = costOf(x.c, U), wins = x.m.filter(v => v > 0).length;
      const rows = x.c.slice().sort((a, b) => b[1] - a[1] || (U[b[0]].cost - U[a[0]].cost)).map(([i, k]) => { const u = U[i];
        return `<div class="cp-u" data-id="${E(u.id)}">${portrait(u)}<span><b>${k} × ${roricon(u)}${E(u.name)}</b><small>${E(ROLES[u.role] || u.role)} · ${u.cost.toLocaleString("fr-FR")} or</small></span></div>`; }).join("");
      const vs = cults.map((c, j) => { const v = x.m[j]; return `<span class="cp-vs ${v > 0 ? "w" : "l"}" title="${E(name(c))} : marge ${fmt(v)}">${crest(mainFacOf(c), "xs", D.cultures[c])}<i>${fmt(v)}</i></span>`; }).join("");
      const st = STYLES.find(s => s[0] === x.st);
      return `<article class="cp-card"><header><b class="cp-rank">${r + 1}</b><span class="cp-style ${x.st}">${st ? st[1] : ""}</span><span class="cp-score" title="Marge moyenne contre les ${cults.length} armées de référence (sur 100)">Note ${fmt(x.s)}</span>
        <span class="cp-meta">${wins} victoire${wins > 1 ? "s" : ""} sur ${cults.length} · ${n} unité${n > 1 ? "s" : ""} · ${cost.toLocaleString("fr-FR")} or${B ? ` sur ${B.toLocaleString("fr-FR")}` : ""}</span></header>
        <div class="cp-units">${rows}</div><div class="cp-vsl"><small>Contre :</small>${vs}</div></article>`;
    }).join("") || (final ? `<p class="cp-empty">Aucune composition trouvée.</p>` : "");
  }
  /* Résultat mémorisé pour les réglages actuels (s'il a été calculé avec les mêmes données et le même simulateur) */
  function show() {
    if (ctl) return;
    const s = PREF.get("cp:" + key(), null), fk = facEl.value;
    if (!s || s.ver !== VER) { resEl.innerHTML = `<p class="cp-empty">Lance la recherche pour ${E(fk === ALL || isMulti(fk) ? "une faction" : isRace(fk) ? D.cultures[fk.slice(RACE.length)] : D.factions[fk])} (de 10 à 60 s selon le processeur).</p>`;
      stEl.textContent = s ? "Les données ont changé depuis le dernier calcul : à relancer." : ""; goEl.textContent = "Chercher les meilleures compositions"; return; }
    const byId = new Map(D.units.map(u => [u.id, u])), ids = [...new Set(s.res.flatMap(x => x.c.map(([id]) => id)))].filter(id => byId.has(id)), re = new Map(ids.map((id, k) => [id, k]));
    const U = ids.map(id => byId.get(id)), res = s.res.filter(x => x.c.every(([id]) => re.has(id))).map(x => ({...x, c: x.c.map(([id, n]) => [re.get(id), n])}));
    draw(res, U, null, s.cults, +budEl.value, true);
    if (s.panel) resEl.insertAdjacentHTML("beforeend", `<details class="cp-panel"><summary>Les ${s.cults.length} armées de référence (une par race)</summary><ul>${s.cults.map((c, j) => { const a = (s.panel[j] || []).filter(([id]) => byId.has(id));
      return `<li>${crest(mainFacOf(c), "xs", D.cultures[c])}<b>${E(D.cultures[c])}</b> : ${a.map(([id, n]) => `${n} × ${E(byId.get(id).name)}`).join(", ")}</li>`; }).join("")}</ul></details>`);
    stEl.textContent = `Calcul mémorisé : ${s.n} compositions jouées en ${s.secs} s.`; goEl.textContent = "Relancer la recherche";
  }
  goEl.onclick = () => { if (ctl) { stop(); stEl.textContent = "Recherche arrêtée."; show(); } else search(); };
  if (PREF.get("tab", "tier") === "comps") nb.click();
})();
