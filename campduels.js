"use strict";
/* Classement COMPLET par duels avec « Ma campagne » (automatique). Les duels précalculés (data/duels.js) se jouent sans seigneur ; la matrice des marges (data/duels_matrix*.bin, une par mode de duels : « cost » à coût
   équivalent, « count » 20 contre 20) permet de ne rejouer que les paires où au moins une unité appartient à la faction du profil (stats du profil déjà dans les unités, effets conditionnels du seigneur selon la
   race de l'adversaire), réparties sur des Web Workers (duelworker.js, un par cœur). Le reste vient de la matrice précalculée ; les agrégats (taux de victoire, typologie « anti », meilleurs adversaires) sont
   ensuite recalculés avec le même code que le précalcul (duelcalc.js) et remplacent les duels précalculés (setDU, app.js) jusqu'au prochain changement du profil. Seul le mode affiché est recalculé ; l'autre
   l'est quand on bascule « Avec coût / Sans coût ». Marges de la matrice quantifiées à 1/127 : écart ≤ 0,004 sur les paires non rejouées. */
const CampDuels = (() => {
  const matrices = {}, CACHE = new Map(); let running = false, ctl = null, timer = null;
  /* Dernier calcul par mode (en mémoire) : matrice complète + empreinte de chaque unité (stats et effets conditionnels qui la touchent). Le calcul suivant part de
     cette matrice et ne rejoue que les paires dont une unité a changé depuis : une technologie qui ne touche que les Zombies ne rejoue que les duels des Zombies. */
  const LAST = {};
  const condKey = (prof, u) => prof.cond.filter(e => e.c && !e.c.includes("?") && (e.units == null || (e.units === "lord" ? u.id === prof.lord : (e.units instanceof Set ? e.units.has(u.id) : e.units.includes(u.id)))))
    .map(e => e.stat + ":" + e.v + ":" + (e.pct ? "%" : "") + ":" + e.c.join(",")).sort().join(";");
  const statKey = s => [s.ma, s.md, s.armour, s.ld, s.charge, s.speed, s.hp, JSON.stringify(s.melee), JSON.stringify(s.ranged), s.vig || 0, !!s.pvx].join("|");
  /* Empreinte d'une unité dans le calcul en cours ; base = celle qu'elle a dans le précalcul (stats d'origine u._b, sans effet conditionnel) */
  const unitKey = (prof, u) => statKey(u) + "#" + ((u.factions || []).includes(prof.fac) || u.id === prof.lord ? condKey(prof, u) : "");
  const baseKey = u => { const b = u._b; return b ? statKey({ma: b.ma, md: b.md, armour: b.armour, ld: b.ld, charge: b.charge, speed: b.speed, hp: b.hp, melee: b.m, ranged: b.r, vig: 0, pvx: false}) + "#" : ""; };
  /* Cache persistant (IndexedDB) : les duels recalculés survivent au rafraîchissement. Clé = signature des réglages + mode + version du site
     (hachages ?v= de tous les scripts, dont les données) : une mise à jour du site ou des données invalide tout. 12 résultats au plus. */
  /* Empreinte (?v=, posée par tools/cache_bust.py) d'un fichier chargé par la page (script ou <link>, dont duelworker.js) */
  const verOf = name => { const u = [...document.scripts].map(x => x.src).concat([...document.querySelectorAll("link[href]")].map(x => x.href)).find(u => u.split("?")[0].endsWith("/" + name) && u.includes("?v="));
    return u ? u.split("?v=")[1] : ""; };
  const VER = [...document.scripts].map(x => x.src).concat([...document.querySelectorAll("link[href]")].map(x => x.href)).map(src => (src.match(/\/([^/?]+)\?v=([0-9a-f]+)/) || []).slice(1).join("=")).filter(Boolean).sort().join("&");
  const IDB = (() => { let dbp = null;
    const db = () => dbp ??= new Promise((res, rej) => { const q = indexedDB.open("tww3-campduels", 1); q.onupgradeneeded = () => q.result.createObjectStore("r"); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction("r", mode), st = t.objectStore("r"), q = fn(st); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
    return {
      async get(k) { try { const v = await tx("readonly", st => st.get(k)); return v && v.ver === VER ? v.r : null; } catch (e) { return null; } },
      async set(k, r) { try { await tx("readwrite", st => st.put({ver: VER, t: Date.now(), r}, k));
        const all = await tx("readonly", st => st.getAll()), keys = await tx("readonly", st => st.getAllKeys());
        const old = keys.map((k2, i) => [k2, all[i]]).filter(([, v]) => v.ver !== VER).map(([k2]) => k2)
          .concat(keys.map((k2, i) => [k2, all[i].t]).filter(([, t], i) => all[i].ver === VER).sort((x, y) => y[1] - x[1]).slice(12).map(([k2]) => k2));
        if (old.length) await tx("readwrite", st => { old.forEach(k2 => st.delete(k2)); });
      } catch (e) { /* stockage indisponible (navigation privée, quota) : cache en mémoire seulement */ } } };
  })();
  const modeNow = () => (typeof duelMode === "function" ? duelMode() : "cost");
  async function loadMatrix(DU0, mode) {   // ?v= : même version que duels.js (générés ensemble par build_duels.js) : jamais une matrice périmée du cache HTTP
    if (matrices[mode]) return matrices[mode];
    const file = DU0.matrix.files && DU0.matrix.files[mode]; if (!file) throw new Error("matrice « " + mode + " » absente (relancer tools/build_duels.js)");
    const r = await fetch("data/" + file + "?n=" + DU0.matrix.n + "&v=" + verOf("duels.js")); if (!r.ok) throw new Error("matrice des duels introuvable (" + r.status + ")");
    const tri = new Int8Array(await r.arrayBuffer()), n = DU0.matrix.n, M = new Float32Array(n * n); let p = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const v = tri[p++], m = v === -128 ? NaN : v / DU0.matrix.scale; M[i * n + j] = m; M[j * n + i] = -m; }
    return matrices[mode] = M;
  }
  async function run(progress, ctl, mode) {
    running = true;
    try {
      const DU0 = window.TWW3_DUELS; if (!DU0 || !DU0.matrix) throw new Error("matrice des duels absente (relancer tools/build_duels.js)");
      const units = D.units.filter(u => u.cost > 0 && u.men > 0 && u.hp > 0), n = units.length;
      if (n !== DU0.matrix.n || units.some((u, i) => u.id !== DU0.matrix.ids[i])) throw new Error("les unités ont changé depuis le précalcul : relancer tools/build_duels.js");
      const FX = window.TWW3_EFFECTS || {lords: {}}, lord = FX.lords[PROFILE.st], lordUnit = lord ? lord.unit : null;
      const prof = PROFILE.on ? {fac: PROFILE.fac, lord: lordUnit, cond: ((lord && lord.effects) || []).filter(e => e.cond).concat(PROFILE.condEff || [])} : {fac: null, lord: null, cond: []};
      // point de départ : le dernier calcul de ce mode s'il existe (mêmes unités), sinon la matrice précalculée ; copie dans les deux cas
      const prev = LAST[mode] && LAST[mode].ids === DU0.matrix.ids ? LAST[mode] : null;
      if (!prev) progress("Téléchargement de la matrice des duels…");
      const M = prev ? prev.M.slice() : (await loadMatrix(DU0, mode)).slice(); if (ctl.cancelled) throw new Error("annulé");
      // paires à rejouer : celles d'une unité dont les stats ou les effets conditionnels diffèrent du point de départ
      const K = units.map(u => unitKey(prof, u)), K0 = prev ? prev.K : units.map(baseKey);
      const touched = units.map((u, i) => K[i] !== K0[i]);
      const pairs = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if ((touched[i] || touched[j]) && !Number.isNaN(M[i * n + j])) pairs.push(i, j);
      const total = pairs.length / 2, W = Math.max(1, Math.min(navigator.hardwareConcurrency || 4, 8)), CH = 3000;
      progress(`${total.toLocaleString("fr-FR")} duels à rejouer (${touched.filter(Boolean).length} unité${touched.filter(Boolean).length > 1 ? "s" : ""} modifiée${touched.filter(Boolean).length > 1 ? "s" : ""} depuis ${prev ? "le dernier calcul" : "le précalcul"}) sur ${W} thread${W > 1 ? "s" : ""}…`);
      let next = 0, done = 0; const t0 = Date.now(), workers = [];
      await new Promise((resolve, reject) => {
        let alive = W; ctl.stop = () => { workers.forEach(x => x.terminate()); reject(new Error("annulé")); };
        const feed = (w) => {
          if (next >= total) { if (--alive === 0) resolve(); w.terminate(); return; }
          const a = next, b = Math.min(total, a + CH); next = b;
          const chunk = Int32Array.from(pairs.slice(2 * a, 2 * b)); w.postMessage({type: "run", id: a, pairs: chunk}, [chunk.buffer]);
        };
        for (let k = 0; k < W; k++) {
          const w = new Worker(`duelworker.js?v=${verOf("duelworker.js")}&sim=${verOf("sim.js")}&calc=${verOf("duelcalc.js")}`); workers.push(w);
          w.onerror = e => { workers.forEach(x => x.terminate()); reject(new Error(e.message || "erreur du worker")); };
          w.onmessage = e => { const m = e.data;
            if (m.type === "ready") feed(w);
            else if (m.type === "done") {
              const a = m.id; for (let q = 0; q < m.out.length; q++) { const i = pairs[2 * (a + q)], j = pairs[2 * (a + q) + 1]; M[i * n + j] = m.out[q]; M[j * n + i] = -m.out[q]; }
              done += m.out.length; const el = (Date.now() - t0) / 1000, eta = done ? Math.round(el / done * (total - done)) : 0;
              progress(`Duels rejoués : ${Math.round(done / total * 100)} % (${done.toLocaleString("fr-FR")} / ${total.toLocaleString("fr-FR")}) · reste ~${eta} s`); feed(w);
            } };
          w.postMessage({type: "init", units, prof, mode});
        }
      });
      if (ctl.cancelled) throw new Error("annulé");
      progress("Calcul du classement…"); await new Promise(r => setTimeout(r, 20));
      let skipped = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Number.isNaN(M[i * n + j])) skipped++;
      LAST[mode] = {ids: DU0.matrix.ids, M, K};                              // pour le prochain réglage : on repartira d'ici
      const DC = DuelCalc.make(window.TWW3Sim, units), out = DC.aggregate(mode, M, skipped);
      return {units: out.units, pairs: total, secs: Math.round((Date.now() - t0) / 1000)};
    } finally { running = false; }
  }
  /* Signature de ce qui change les duels : faction, seigneur, compétences, nombre d'unités modifiées, effets conditionnels. */
  const sig = () => [PROFILE.fac, PROFILE.st, (PROFILE.alloc || []).map(x => x.i + ":" + x.lv).join(","), PROFILE.n, (PROFILE.condEff || []).length, PROFILE.techSig, PROFILE.on, PROFILE.viewSig || ""].join("|");
  const say = t => { PROFILE.duelSt = t; document.querySelectorAll(".profbar .pbst, .techbox .duelst").forEach(el => { el.textContent = t; }); };
  const who = () => "les réglages de la faction affichée";
  const MODE_TXT = {cost: "à coût équivalent", count: "20 contre 20"};
  /* Duels affichés : précalculés, avec les modes déjà recalculés pour ce profil (ceux du cache) à leur place. */
  function apply(s) {
    const DU0 = window.TWW3_DUELS, modes = {...DU0.modes}; let any = false;
    for (const m of Object.keys(modes)) { const h = CACHE.get(s + "|" + m); if (h) { modes[m] = h.units; any = true; } }
    window.setDU(any ? {...DU0, modes, matrix: undefined, forProfile: true} : null);
  }
  /* À appeler après tout changement du profil (profile.js), du mode « coût » (app.js) et au chargement : annule le calcul en cours, puis (après 0,7 s sans nouveau changement) rejoue les duels du profil pour le mode affiché. */
  function schedule() {
    clearTimeout(timer); if (ctl) { ctl.cancelled = true; if (ctl.stop) ctl.stop(); ctl = null; }
    PROFILE.duelsOk = false;
    if (!PROFILE.custom || !window.setDU) { window.setDU && window.setDU(null); say(""); return; }   // rien de réglé (seigneur de départ niveau 1, sans technologies) : duels précalculés (profile.js, PROFILE.custom)
    const s = sig(), mode = modeNow(), hit = CACHE.get(s + "|" + mode);
    apply(s);
    if (hit) { PROFILE.duelsOk = true; say(`Duels recalculés pour ${who()} ✓ (${MODE_TXT[mode]}, en cache)`); return; }
    say(`Duels (${MODE_TXT[mode]}) : calcul pour ${who()}…`);                                    // en attendant : duels précalculés (sans seigneur)
    const my = ctl = {cancelled: false, stop: null};
    IDB.get(s + "|" + mode).then(saved => {
      if (my.cancelled) return;
      if (saved) { ctl = null; CACHE.set(s + "|" + mode, saved); if (CACHE.size > 6) CACHE.delete(CACHE.keys().next().value);
        PROFILE.duelsOk = true; apply(s); say(`Duels recalculés pour ${who()} ✓ (${MODE_TXT[mode]}, gardés d'une visite précédente)`); return; }
      timer = setTimeout(go, 700);
    });
    const go = async () => {
      if (my.cancelled) return;
      try {
        const r = await run(t => { if (!my.cancelled) say(t); }, my, mode);
        if (my.cancelled) return;
        CACHE.set(s + "|" + mode, r); if (CACHE.size > 6) CACHE.delete(CACHE.keys().next().value); IDB.set(s + "|" + mode, r);
        PROFILE.duelsOk = true; apply(s); say(`Duels recalculés pour ${who()} ✓ (${MODE_TXT[mode]} : ${r.pairs.toLocaleString("fr-FR")} paires rejouées en ${r.secs} s)`);
      } catch (err) { if (!my.cancelled && !(err && err.message === "annulé")) { say("Duels : échec du recalcul (" + (err && err.message || err) + ") ; duels précalculés affichés"); console.error(err); } }
      finally { if (ctl === my) { ctl = null; running = false; } }
    };
  }
  return {run, schedule, isRunning: () => running};
})();
setTimeout(() => CampDuels.schedule(), 300);   // au chargement : recalcul automatique si « Ma campagne » est active ou si la faction affichée a des technologies (sinon : rien)
