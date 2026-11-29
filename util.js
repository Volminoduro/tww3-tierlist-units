"use strict";
/* Utilitaires partagés par les scripts du site (chargé juste après prep.js, avant icons.js / app.js…).
   Les constantes de premier niveau sont partagées entre scripts classiques ; les fonctions sont aussi regroupées dans window.TWW3U. */

/* data/duels.js au format compact (version 4, voir tools/build_duels.js) : les listes « best » / « worst » citent l'unité par son index dans matrix.ids, et « vs » / « dps » sont des tableaux
   dans l'ordre de « roles ». On les redéveloppe ici, une fois, en [identifiant, marge] et {rôle: valeur} : tout le reste du site (app.js, campduels.js, duelcalc.js) voit la même structure qu'avec le format 2. */
(function expandDuels(o) {
  if (!o || o.version < 3 || !o.matrix) return;
  const ids = o.matrix.ids, roles = o.roles, un = l => { for (let k = 0; k < l.length; k++) l[k][0] = ids[l[k][0]]; };
  const byRole = a => { const r = {}; for (let k = 0; k < roles.length; k++) r[roles[k]] = a[k]; return r; };
  for (const mode of Object.keys(o.modes)) for (const e of Object.values(o.modes[mode])) { un(e.best); un(e.worst); if (Array.isArray(e.vs)) { e.vs = byRole(e.vs); e.dps = byRole(e.dps); } }
  o.version = 2;
})(window.TWW3_DUELS);

/* Échappement HTML (texte et attributs) : une seule version pour tout le site (avant : htmlEsc, esc dans profile.js / icons.js, E dans comps.js). */
const htmlEsc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));

/* Empreinte (?v=, posée par tools/cache_bust.py) d'un fichier chargé par la page : script ou <link> (dont les workers, préchargés par un <link rel="prefetch">). */
const _srcs = () => [...document.scripts].map(x => x.src).concat([...document.querySelectorAll("link[href]")].map(x => x.href));
const verOf = name => { const u = _srcs().find(u => u.split("?")[0].endsWith("/" + name) && u.includes("?v=")); return u ? u.split("?v=")[1] : ""; };
/* Version du site entière (hachages ?v= de tous les scripts et feuilles de style) : clé de validité des caches du navigateur (IndexedDB, localStorage). */
const siteVer = () => _srcs().map(src => (src.match(/\/([^/?]+)\?v=([0-9a-f]+)/) || []).slice(1).join("=")).filter(Boolean).sort().join("&");

/* Web Workers : nombre de threads (un par cœur, 8 au plus) et adresse d'un worker avec les versions de ses dépendances
   (workerUrl("duelworker.js", {sim: "sim.js", calc: "duelcalc.js"}) -> duelworker.js?v=…&sim=…&calc=… : jamais un sim.js périmé du cache HTTP). */
const hwThreads = () => Math.max(1, Math.min(navigator.hardwareConcurrency || 4, 8));
const workerUrl = (file, deps = {}) => `${file}?v=${verOf(file)}` + Object.keys(deps).map(k => `&${k}=${verOf(deps[k])}`).join("");

/* Générateur pseudo-aléatoire déterministe (mulberry32) : tirage reproductible dans [0, 1). */
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* Effet de seigneur / compétence / technologie (e = {stat, v, pct}) ajouté aux modificateurs m d'une unité u : un effet en % sur une stat « en points » (ma, md, arm, ld, charge) devient des points
   d'après la valeur de l'unité (avant : même code recopié dans battle.js, profile.js, app.js et, pour Node, duelcalc.js). */
const addEffect = (m, e, u) => { const base = {ma: u.ma, md: u.md, arm: u.armour, ld: u.ld, charge: u.charge}[e.stat]; m[e.stat] = (m[e.stat] || 0) + (e.pct && base !== undefined ? base * e.v / 100 : e.v); };

/* Table identifiant -> unité, une seule pour tout le site (les unités sont modifiées sur place par profile.js : la table reste valable). */
const UNIT_BY_ID = Object.fromEntries(D.units.map(u => [u.id, u]));

/* Pool de Web Workers à répartition dynamique (avant : deux versions dans campduels.js et comps.js).
   new WorkerPool(url, n, init) : crée n workers (un par cœur par défaut), leur envoie le message init et attend leur {type: "ready"}.
   run(count, task, done) : `count` tâches ; task(i) -> {msg, transfer?} (le pool ajoute msg.id = i), chaque worker prend la suivante dès qu'il est libre ;
   done(i, data) reçoit le message {type: "done", id: i, …} du worker. Le pool est réutilisable (comps.js enchaîne les générations) ;
   cancel() annule le calcul en cours (run rejette « annulé »), terminate() arrête seulement les workers. */
class WorkerPool {
  constructor(url, n = hwThreads(), init = null) {
    this.workers = [];
    this.cancelP = new Promise((_, rej) => { this.abort = rej; }); this.cancelP.catch(() => {});
    this.ready = Promise.all(Array.from({length: n}, () => new Promise((res, rej) => {
      const w = new Worker(url); this.workers.push(w);
      w.onmessage = e => { if (e.data.type === "ready") res(); };
      w.onerror = e => rej(new Error(e.message || "erreur du worker"));
      if (init) w.postMessage(init);
    })));
    this.ready.catch(() => {});
  }
  get W() { return this.workers.length; }
  async run(count, task, done) {
    const body = async () => {
      await this.ready;
      await new Promise((res, rej) => {
        let next = 0, alive = this.workers.length;
        const feed = w => {
          if (next >= count) { if (--alive === 0) res(); return; }
          const i = next++, t = task(i); t.msg.id = i;
          w.onmessage = e => { if (e.data.type === "done" && e.data.id === i) { done(i, e.data); feed(w); } };
          w.onerror = e => { this.terminate(); rej(new Error(e.message || "erreur du worker")); };
          w.postMessage(t.msg, t.transfer || []);
        };
        this.workers.forEach(feed);
      });
    };
    await Promise.race([body(), this.cancelP]);
  }
  cancel() { this.terminate(); this.abort(new Error("annulé")); }   // arrête les workers ; run() en cours (ou à venir) rejette « annulé »
  terminate() { this.workers.forEach(w => w.terminate()); }
}
window.TWW3U = {htmlEsc, verOf, siteVer, hwThreads, workerUrl, mulberry, WorkerPool, UNIT_BY_ID, addEffect};
