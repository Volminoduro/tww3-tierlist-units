"use strict";
/* Section « Classement Elo des factions » de l'onglet Compositions (ex-onglet « Duels d'armées », fusionné : comps.js cherche les compositions du joueur et les situe dans ce classement) : présentation des données d'apprentissage des compositions (data/comps_pool.json, produit par tools/build_comps.js : meilleure réponse itérée, notes Elo, pool commun).
   Pour chaque faction (classe de factions aux unités identiques) : classement, meilleures compositions, grandes lignes (présence des unités, part du coût par rôle), et duels contre les champions de toutes
   les autres factions (stratégie automatique des deux camps, même simulateur sim.js que l'onglet Combat). Les données sont chargées à la première ouverture. Limites : celles du simulateur (pas de flanquement,
   ciblage ni terrain) ; les compositions sont celles qu'un algorithme a trouvées, pas des conseils de jeu. */
(() => {
  const $m = s => document.querySelector(s), E = htmlEsc;
  const tab = document.createElement("section"); tab.id = "cpmeta"; tab.className = "mtab";
  tab.innerHTML = `<h2 class="cp-h">Classement Elo des factions</h2><div class="mhead"><p class="mnote">Compositions d'armée trouvées par apprentissage (recherche évolutionnaire, notes de type Elo, plusieurs centaines de pas) : chaque faction a ses meilleures armées, jouées en bataille complète contre le champion de toutes les autres factions. Ce sont les adversaires des compositions cherchées ci-dessus. Cadre de budget : PvP (12 000 or) ou illimité si « Sans budget », avec 20 unités au plus, un seigneur (ses effets d'armée non conditionnels s'appliquent) et des héros (légendaires : un exemplaire), sans compétences ni niveau PvP. Même simulateur que « Combat d'armées » : <b>ses limites s'appliquent</b> ; ce sont des armées que le modèle juge fortes, pas des conseils de jeu.</p><div class="mstat" id="mstat"></div></div><div id="mbody"><p class="cp-empty">Chargement des données…</p></div>`;
  $m("#cpres").after(tab);
  let DATA = null, SEL = null, loading = false, BUD = "pvp", MINE = null;   // MINE : meilleure composition du joueur (comps.js), située dans le classement
  const CACHE = {};   // données déjà chargées, par cadre de budget
  const FILE = {pvp: "data/comps_pool.json", illimite: "data/comps_pool_illimite.json"};
  /* Synchronisation avec les réglages de l'onglet Compositions : cadre de budget (PvP, ou illimité sans budget) et faction affichée */
  function sync() {
    const bud = $m("#cpbud"), fac = $m("#cpfac"); if (!bud || !fac || $m("#tab-comps").hidden) return;
    const nb = +bud.value >= +bud.max ? "illimite" : "pvp", f = fac.value;
    const mf = f === ALL || isMulti(f) ? null : (isRace(f) ? mainFacOf(f.slice(RACE.length)) : f);
    if (nb !== BUD) { BUD = nb; SEL = null; if (mf) SEL = mf; load(); return; }
    if (mf && DATA) { const c = DATA.list.find(x => x.factions.includes(mf)); if (c && c.faction !== SEL) { SEL = c.faction; draw(); } }
    else if (!DATA) load();
    if (mf && !SEL) SEL = mf;
  }
  window.EloView = {sync, mine: m => { MINE = m; if (DATA) draw(); }};
  const pct = v => Math.round(v * 100);
  const clean = t => !t || /\{\{/.test(t) ? null : t;   // clé de traduction non résolue : repli sur la clé de la faction
  const facName = c => (clean(D.factions[c.faction]) || clean(c.nom) || c.faction.replace(/^wh\d?_(main|dlc\d+|pro\d+)_[a-z]{3}_/, "").replace(/_/g, " ")).replace(/ \(\+\d+\)$/, "") + (c.factions.length > 1 ? ` (+${c.factions.length - 1})` : "");
  const fcrest = c => crest(c.faction, "xs");
  const mcol = m => `hsl(${Math.round((Math.max(-1, Math.min(1, m)) + 1) / 2 * 125)},60%,${28 + Math.abs(m) * 14}%)`;   // rouge (perd) -> vert (gagne)
  const comp = c => c.filter(([id]) => UNIT_BY_ID[id]).map(([id, n]) => ({u: UNIT_BY_ID[id], n})).sort((a, b) => b.u.cost * b.n - a.u.cost * a.n);
  const cost = c => c.reduce((a, [id, n]) => a + (UNIT_BY_ID[id] ? UNIT_BY_ID[id].cost * n : 0), 0);
  const tile = ({u, n}) => `<div class="rt on" title="${E(u.name)} ×${n}"><span class="rpic">${portrait(u, "tile")}<b class="rn">×${n}</b></span><span class="rcap"><em>${E(u.name)}</em><i>${Math.round(u.cost)}</i></span></div>`;
  const chips = gl => Object.entries(gl.partCoutParRole).slice(0, 4).map(([r, v]) => `<span class="mchip" title="Part du coût en ${E(ROLES[r] || r)} : ${pct(v.min)} à ${pct(v.max)} %">${E(ROLES[r] || r)} ${pct(v.moy)} %</span>`).join("");

  /* Faction affichée : celle de l'onglet Compositions (sa classe de factions) */
  function pick() { const f = $m("#cpfac").value, mf = f === ALL || isMulti(f) ? null : (isRace(f) ? mainFacOf(f.slice(RACE.length)) : f), c = mf && DATA.list.find(x => x.factions.includes(mf)); if (c) SEL = c.faction; }
  function load() {
    if (CACHE[BUD]) { DATA = CACHE[BUD]; pick(); draw(); return; } if (loading) return; loading = true; const bud = BUD; DATA = null;
    $m("#mbody").innerHTML = '<p class="cp-empty">Chargement des données…</p>';
    fetch(FILE[bud], {cache: "no-cache"}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(o => { o.list = Object.values(o.classes).filter(c => c.top && c.top.length).sort((a, b) => b.top[0].elo - a.top[0].elo); o.idx = new Map(o.panelFinal.map((p, i) => [p.faction, i])); CACHE[bud] = o; })
      .catch(e => { if (bud === BUD) $m("#mbody").innerHTML = `<p class="cp-empty">Données indisponibles pour ce cadre de budget (${E(String(e.message || e))}). Elles sont produites par <code>node tools/build_comps.js --budget ${bud}</code>.</p>`; })
      .finally(() => { loading = false; if (CACHE[BUD]) { DATA = CACHE[BUD]; pick(); draw(); } else if (bud !== BUD) load(); });
  }
  const winShare = c => { const m = c.top[0].m.filter((v, i) => DATA.panelFinal[i].faction !== c.faction); return m.filter(v => v > 0).length / Math.max(1, m.length); };

  function draw() {
    const L = DATA.list; if (!SEL || !L.some(c => c.faction === SEL)) SEL = L[0].faction;
    $m("#mstat").innerHTML = `<span><b>${L.length}</b> factions (classes d'unités identiques)</span><span><b>${DATA.pas}</b> pas d'apprentissage</span><span>budget <b>${DATA.budget ? fmt(DATA.budget) + " or" : "illimité"}</b></span><span><b>${L.reduce((a, c) => a + (c.actives || 0), 0)}</b> armées actives</span>`;
    const maxElo = L[0].top[0].elo, minElo = L[L.length - 1].top[0].elo;
    $m("#mbody").innerHTML = `<div class="mgrid"><div class="mrank"><h3>Classement des factions</h3><p class="mhint">Elo de la meilleure armée de chaque faction (moyenne du pool = 1 500). Cliquez une faction.</p>
      <table class="mtable"><tr><th>#</th><th>Faction</th><th>Elo</th><th title="Part des autres factions dont le champion est battu par la meilleure armée">Bat</th><th>Armée type</th></tr>${L.map((c, i) => { const gl = c.grandesLignes, mk = MINE && MINE.elo <= c.top[0].elo && (i === L.length - 1 || MINE.elo > L[i + 1].top[0].elo) ? `<tr class="mmine"><td>★</td><td colspan="4">Ta meilleure composition (${E(MINE.name)}) : ≈ Elo <b>${MINE.elo}</b></td></tr>` : "";
        return `<tr data-f="${E(c.faction)}"${c.faction === SEL ? ' class="on"' : ""}><td>${i + 1}</td><td><span class="mfac">${fcrest(c)}<span>${E(facName(c))}</span></span></td><td class="melo"><i style="--w:${(c.top[0].elo - minElo + 40) / (maxElo - minElo + 40) * 100}%"></i><b>${c.top[0].elo}</b></td><td>${pct(winShare(c))} %</td><td class="mtype">${chips(gl)}</td></tr>${mk}`; }).join("")}</table></div>
      <div class="mdetail" id="mdetail"></div></div>
      <details class="mmatrix" id="mmatrix"><summary>Matrice des duels : la meilleure armée de chaque ligne contre le champion de chaque colonne</summary><div id="mmbody"></div></details>`;
    $m(".mtable").onclick = e => { const tr = e.target.closest("tr[data-f]"); if (!tr) return; SEL = tr.dataset.f; $m(".mtable tr.on") && $m(".mtable tr.on").classList.remove("on"); tr.classList.add("on"); detail(); };
    $m("#mmatrix").ontoggle = e => { if (e.target.open) matrix(); };
    detail();
  }

  function detail() {
    const c = DATA.list.find(x => x.faction === SEL), el = $m("#mdetail"), gl = c.grandesLignes, best = c.top[0], mm = best.m.map((v, i) => ({v, p: DATA.panelFinal[i]})).filter(x => x.p.faction !== c.faction);
    const byFac = f => DATA.list.find(x => x.faction === f), nm = x => { const k = byFac(x.p.faction); return k ? facName(k) : D.factions[x.p.faction] || x.p.faction; };
    const sorted = mm.slice().sort((a, b) => b.v - a.v), wins = mm.filter(x => x.v > 0).length;
    const bar = x => `<div class="mbar" title="${E(nm(x))} : marge ${x.v >= 0 ? "+" : ""}${Math.round(x.v * 100)}"><span>${E(nm(x))}</span><i style="--w:${Math.abs(x.v) * 100}%;--c:${mcol(x.v)}"></i><b>${x.v >= 0 ? "+" : ""}${Math.round(x.v * 100)}</b></div>`;
    const roles = Object.entries(gl.partCoutParRole);
    el.innerHTML = `<h3>${fcrest(c)} ${E(facName(c))}</h3>
      <p class="mhint">${c.unites} unités disponibles · ${c.actives} armées actives dans le pool · meilleure armée : <b>Elo ${best.elo}</b> · bat <b>${wins} / ${mm.length}</b> champions (stratégie automatique).</p>
      <h4>Meilleures compositions</h4>${c.top.slice(0, 6).map((t, i) => { const cc = comp(t.c), n = t.c.reduce((a, [, k]) => a + k, 0);
        return `<article class="cp-card"><header><b class="cp-rank">${i + 1}</b><span class="cp-score">Elo ${t.elo}</span><span class="cp-meta">${n} unités · ${fmt(cost(t.c))} or · ${t.m.filter((v, k) => v > 0 && DATA.panelFinal[k].faction !== c.faction).length} victoires sur ${mm.length}</span><button type="button" class="mgo" data-i="${i}" title="Charger cette armée dans « Combat d'armées » (armée A)">⚔ Combat</button></header><div class="mtiles">${cc.map(tile).join("")}</div></article>`; }).join("")}
      <h4>Grandes lignes (sur les ${c.top.length} meilleures armées)</h4>
      <div class="mroles">${roles.map(([r, v]) => `<div class="mbar" title="Part du coût : moyenne ${pct(v.moy)} %, de ${pct(v.min)} à ${pct(v.max)} %"><span>${E(ROLES[r] || r)}</span><i style="--w:${v.moy * 100}%;--c:#c9a45a"></i><b>${pct(v.moy)} %</b></div>`).join("")}</div>
      <div class="mpres">${gl.unites.slice(0, 12).map(u => { const un = UNIT_BY_ID[u.id]; return `<div class="mp" title="${E(u.nom)} : présente dans ${pct(u.presence)} % des armées, ${u.nbMoyen} exemplaires en moyenne (${u.nbMin} à ${u.nbMax})">${un ? portrait(un, "s") : ""}<span>${E(u.nom)}</span><b>${pct(u.presence)} %</b><em>×${u.nbMoyen}</em></div>`; }).join("")}</div>
      <div class="mvs"><div><h4>Bat le mieux</h4>${sorted.slice(0, 8).map(bar).join("")}</div><div><h4>Battue par</h4>${sorted.slice(-8).reverse().map(bar).join("")}</div></div>`;
    el.querySelectorAll(".mgo").forEach(b => b.onclick = () => toCombat(c, c.top[+b.dataset.i]));
  }

  /* Charge l'armée dans l'onglet Combat (armée A, faction de la classe) et ouvre l'onglet : l'adversaire se choisit là-bas */
  function toCombat(c, t) {
    try { const s = document.querySelector('.army[data-side="A"] .fac'); setFac(s, c.faction); s.dispatchEvent(new Event("change"));
      ARMY.A = t.c.filter(([id]) => UNIT_BY_ID[id]).map(([id, n]) => ({u: UNIT_BY_ID[id], count: n})); const lu = ARMY.A.find(e => e.u.role === "lord"), fx = (window.TWW3_EFFECTS || {}).lords || {}, st = lu && Object.keys(fx).find(k => fx[k].unit === lu.u.id);   // le seigneur de l'armée : ses effets d'armée (comme dans la recherche)
      LORD.A.sel = st || "auto"; draw("A"); renderLordOptions("A"); }
    catch (e) { console.error(e); }
    document.querySelector('#nav [data-tab="battle"]').click();
  }

  function matrix() {
    const L = DATA.list, P = DATA.panelFinal, body = $m("#mmbody"); if (body.dataset.done) return; body.dataset.done = "1";
    const cols = L, ci = new Map(P.map((p, i) => [p.faction, i]));
    body.innerHTML = `<div class="mmat" style="--n:${cols.length}"><div class="mc0"></div>${cols.map(c => `<div class="mch" title="${E(facName(c))}">${fcrest(c)}</div>`).join("")}${L.map(r => `<div class="mrh" title="${E(facName(r))}">${fcrest(r)}<span>${E(facName(r))}</span></div>${cols.map(c => { if (c.faction === r.faction) return `<div class="mcell self"></div>`; const v = r.top[0].m[ci.get(c.faction)]; return v === undefined ? `<div class="mcell"></div>` : `<div class="mcell" style="background:${mcol(v)}" title="${E(facName(r))} contre ${E(facName(c))} : ${v >= 0 ? "+" : ""}${Math.round(v * 100)}"></div>`; }).join("")}`).join("")}</div><p class="mhint">Vert : la ligne gagne ; rouge : la ligne perd ; marge = part du coût survivant de la ligne moins celle de la colonne (−100 à +100). Passez la souris sur une case.</p>`;
  }
  document.addEventListener("cpsync", sync); if (!$m("#tab-comps").hidden) sync();
})();
