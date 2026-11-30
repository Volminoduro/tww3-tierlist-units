"use strict";
/* Seigneurs et héros au NIVEAU PvP (6 : bataille personnalisée / multijoueur) : leurs compétences (5 points dépensés automatiquement, tools/effects_extract.py) sont ajoutées à leurs stats, champ `lmax` de data/units.json
   (format de modify() : points pour ma/md/arm/ld/charge, % pour ws/ms/spd/hp/ammo/range/vig, pv = vigueur parfaite). Chargé par le navigateur et par Node (tools/build_duels.js) : même calcul partout. Commandement plafonné à 100. */
(function (root, factory) { if (typeof module === "object" && module.exports) module.exports = factory(); else root.LordMax = factory(); })(typeof self !== "undefined" ? self : this, function () {
  const p = v => 1 + (v || 0) / 100;
  function modify(u, m) {
    u.ma += m.ma || 0; u.md += m.md || 0; u.ld = Math.min(100, u.ld + (m.ld || 0)); u.charge += m.charge || 0; u.armour = u.armour >= 100 ? u.armour : Math.min(100, u.armour + (m.arm || 0));
    u.speed *= p(m.spd); u.hp *= p(m.hp);
    if (m.ws) { u.melee.dmg *= p(m.ws); u.melee.ap *= p(m.ws); u.melee.bvi *= p(m.ws); u.melee.bvl *= p(m.ws); }
    if (u.ranged) {
      if (m.ms) { u.ranged.dmg *= p(m.ms); u.ranged.ap *= p(m.ms); }
      if (m.range) u.ranged.range *= p(m.range);
      if (m.ammo && u.ranged.ammo) u.ranged.ammo *= p(m.ammo);
    }
    if (m.vig) u.vig = (u.vig || 0) + m.vig; if (m.pv) u.pvx = true;
  }
  /* Ajoute au personnage ses compétences de niveau PvP (u.lmax, drapeau u._lm) ; à appeler sur des stats « de la carte », une seule fois par jeu de stats. */
  function apply(u) { if (u.lmax && !u._lm) { u.melee = {...u.melee}; if (u.ranged) u.ranged = {...u.ranged}; modify(u, u.lmax); u._lm = true; } return u; }
  return {modify, apply};
});
