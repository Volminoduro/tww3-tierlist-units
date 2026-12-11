"use strict";
/* Onglet « Méthode » : provenance des données, valeurs de référence, formules (reprises de la fiche d'unité du jeu) et limites.
   Les numéros de commit / de build viennent de data/units.js (meta), écrits par tools/convert_rpfm.py. */
(() => {
  const m = D.meta || {}, src = m.sourceUrl || "https://github.com/Shazbot/wh3-dump", short = (m.commit || "").slice(0, 8);
  const commit = m.commit ? `<a href="${src}/commit/${m.commit}" target="_blank" rel="noopener"><code>${short}</code></a>` : "<em>inconnu</em>";
  const tbl = t => `<a href="${src}/blob/${m.commit || "master"}/db/${t}_tables/data__.tsv" target="_blank" rel="noopener"><code>${t}</code></a>`;
  const card = (t, b) => `<div class="mcard"><b>${t}</b><p>${b}</p></div>`;
  const d = m.commitDate ? new Date(m.commitDate).toLocaleDateString("fr-FR") : "";
  $("#method").innerHTML = `
  <h2>D'où viennent les chiffres</h2>
  <p>Chaque nombre vient des tables de base de données du jeu, telles que publiées en TSV (export RPFM) par le dépôt public
  <a href="${src}" target="_blank" rel="noopener">Shazbot/wh3-dump</a>. Ce site ne mesure rien en jeu : il lit ces tables, en tire les stats de la fiche d'unité et fait des calculs dessus.</p>
  <div class="mcard"><b>Version des données</b><p>
    Jeu : <b>${m.patch || "inconnu"}</b>${m.build ? `, build ${m.build}` : ""}${m.buildDate ? ` (${m.buildDate})` : ""}<br>
    Dump : commit ${commit}${d ? `, du ${d}` : ""}${m.commitSubject ? ` — « ${m.commitSubject} »` : ""}<br>
    ${m.units || D.units.length} unités importées. <small>Le workflow de génération (<code>.github/workflows/build-data.yml</code>) part d'un seul commit du dump et l'enregistre ici : une page ne mélange jamais deux versions.</small><br>
    <small>Attention : ce dump peut ne pas contenir les derniers correctifs (hotfixes) du jeu. En cas de doute, les tables ci-dessous permettent de retrouver chaque ligne (la clé technique d'une unité s'affiche en infobulle sur le titre de sa fiche).</small></p></div>

  <h2>Valeurs de référence</h2>
  <p>Les valeurs sont celles de la fiche d'unité du jeu à la <b>taille d'unité « Ultra »</b> (nombre d'hommes de la table), <b>rang 0, sans compétence, objet, technologie ni bonus</b>.
  Seuls les curseurs de bonus et le menu « Seigneur » de l'onglet Combat les modifient, et uniquement dans le simulateur.</p>

  <h2>Formules reprises de la fiche d'unité</h2>
  <p>Ces formules sont celles que décrit la page de méthode de <a href="https://twdatabase.com" target="_blank" rel="noopener">TW Database</a> (voir « Crédits » plus bas) ; nous les avons réimplémentées nous-mêmes à partir des tables du jeu.
  Certaines valeurs sont des cellules de table telles quelles (attaque, défense, moral, bonus de charge, coût, entretien) ; d'autres combinent plusieurs tables :</p>
  <div class="mgrid">
  ${card("Santé", "(PV du soldat + PV de la monture + bonus de PV) × modèles. Le simulateur utilise la valeur totale, répartie par modèle combattant.")}
  ${card("Santé de l'artillerie", "(équipage + pièces) × bonus + équipage × PV du soldat + pièces × PV de la pièce, avec équipage = hommes − pièces. La fiche compte les pièces.")}
  ${card("Santé des chars et véhicules", "(équipage + machines tractées) × PV du soldat + machines × (PV de la machine + bonus) + bêtes de trait × PV d'une bête. Les machines sont « tractées » quand il y a des bêtes de trait.")}
  ${card("Vitesse", "Vitesse de course (ou de vol si elle est plus élevée) de la monture, de la machine ou du soldat, × 10. Le simulateur la convertit en mètres par seconde (× 0,24) : cette conversion est une approximation.")}
  ${card("Force d'arme", "Dégâts de base + dégâts perforants de l'arme de mêlée principale ; les bonus contre l'infanterie et contre les grands sont indiqués à part.")}
  ${card("Munitions", "Munitions ÷ tirs par volée : la fiche compte des volées.")}
  ${card("Dégâts de tir", "Base + perforants par projectile, plus les dégâts d'explosion là où le projectile explose (table des explosions). Dans le simulateur, les dégâts d'explosion touchent des modèles voisins dans le rayon d'impact (densité calibrée, plafonnée à 20 cibles supplémentaires et aux PV d'un modèle ; sans effet sur les entités uniques).")}
  ${card("Dégâts par 10 s (calculé)", "Dégâts par projectile × (projectiles × tirs par volée × rafale) × 10 ÷ temps de rechargement. Ce n'est pas un nombre affiché par le jeu. Si la table n'a pas de temps de rechargement, l'arme à distance n'est pas modélisée plutôt qu'inventée.")}
  </div>

  <h2>Où vérifier chaque stat</h2>
  <p>Dans le dump : ${tbl("main_units")} (hommes, coût, entretien, temps de recrutement = <code>create_time</code>, caste), ${tbl("land_units")} (attaque, défense, moral, charge, armure, bonus de PV, munitions, arme),
  ${tbl("battle_entities")} (PV et vitesses), ${tbl("unit_armour_types")} (valeur d'armure), ${tbl("melee_weapons")} (dégâts de mêlée),
  ${tbl("missile_weapons")} et ${tbl("projectiles")} (tir), ${tbl("projectiles_explosions")} (explosions), ${tbl("battlefield_engines")} (artillerie et véhicules).
  Les groupes de recrutement viennent de ${tbl("units_to_groupings_military_permissions")} et les factions de ${tbl("custom_battle_factions")}.</p>

  <h2>Ce que le site ajoute (calculs propres, pas des nombres du jeu)</h2>
  <ul>
    <li><b>Puissance, tiers et typologies d'usage</b> : formules simplifiées (voir « Comment c'est calculé ? » dans l'onglet Tier list), réglables.</li>
    <li><b>Simulateur de combat et duels précalculés</b> (à coût de recrutement équivalent) : un même fichier (<code>sim.js</code>) pour le site et pour les calculs de duels. Modèle approximatif : pas de ciblage ni de flanquement, moral simplifié, précision des tirs fixe. <b>Moral</b> : modèle tiré des constantes du jeu (<code>_kv_morale_tables</code>) : le moral cible = moral de l'unité + pénalité de pertes totales (en PV) + pénalité de pertes récentes (fenêtre de 10 s supposée : la table ne la donne pas) + pénalité de pertes de l'armée + combat gagné (+3 à +8) ou perdu (−3 à −8) ; le moral courant rejoint la cible de 15 % par seconde et l'unité fuit à 0. Sur des duels types, elle fuit vers 50-60 % de pertes (ancienne règle de seuil 15 % + moral × 0,6 : mêmes ordres de grandeur, écart de résultat ≤ 0,03). Les unités <code>unbreakable</code> (indémoralisables) ne fuient jamais. <b>Peur et terreur</b> (<code>causes_fear</code>, <code>causes_terror</code>) : au contact, −8 de moral pour l'adversaire ; la terreur donne un choc de −50 et fait fuir 14 s les unités dont le moral − 50 est sous 13, qui sont ensuite insensibles 85 s. Constantes lues dans <code>_kv_morale_tables</code> du dump, interprétation non validée en jeu ; <code>immune_to_psychology</code> et <code>unbreakable</code> protègent. <b>Fatigue</b> : jauge selon l'activité, malus d'attaque, d'armure, de charge… par palier (tables du jeu ; échelle de temps supposée) ; <code>fatigue_immune</code> et <code>unyielding_assault</code> pris en compte. Non modélisés : flanc ou dos (−6 / −14), mort du général, ralliement, unités en fuite alentour, malus d'ennemis proches (−3 à −24 : unité de « puissance de combat » non définie).</li>
    <li><b>Effets par défaut du seigneur</b> : seuls les effets de stats d'unités, non conditionnels, de l'effet de départ et des compétences innées.</li>
  </ul>

  <h2>Crédits</h2>
  <ul>
    <li><b><a href="https://twdatabase.com" target="_blank" rel="noopener">TW Database</a></b> : la page de méthode de ce site nous a servi de modèle. Nous leur devons l'idée de présenter la provenance des chiffres, la valeur de référence (taille Ultra, rang 0, sans compétence, objet, technologie ni bonus),
    la liste des formules de la fiche d'unité (santé des unités, de l'artillerie et des véhicules, vitesse, munitions en volées, dégâts de tir avec explosions, dégâts par 10 s) et le principe de ne jamais mélanger deux versions du jeu.
    Cette méthode nous a aussi permis de repérer et corriger des erreurs dans notre import. Nous ne reprenons ni leurs pages, ni leurs données, ni leur code : tout est recalculé ici à partir des tables ci-dessous.</li>
    <li><b><a href="${src}" target="_blank" rel="noopener">Shazbot/wh3-dump</a></b> : les tables du jeu en TSV, sans lesquelles ce site n'existerait pas. Elles sont exportées avec <b>RPFM</b>, l'outil de la communauté pour les fichiers du jeu.</li>
    <li><b>Creative Assembly / SEGA / Games Workshop</b> : le jeu <i>Total War: Warhammer III</i> et son univers, dont ce projet de fan n'est pas affilié.</li>
  </ul>

  <h2>Limites connues</h2>
  <ul>
    <li>Pas de sorts, capacités actives, bâtiments, objets ni effets de faction hors seigneur, compétences de seigneur/héros et arbre technologique (réglables dans le profil de campagne et le mode Max). Seule la <b>régénération</b> passive et les passifs de stats sont modélisés (voir ci-dessous).</li>
    <li>Capacités passives : appliquées par le simulateur, pas aux stats affichées (la carte du jeu ne les compte pas). Bonus permanents dès le départ ; bonus à intensité (temps au contact, victimes, dégâts subis, morts alentour) qui montent au fil du combat jusqu'à leur maximum ; conditions de santé ; auras de soutien appliquées à 30 % des alliés / ennemis (hypothèse). Les unités qui portent de tels passifs peuvent donc gagner ou perdre des duels par rapport à leurs stats nues.</li>
    <li>Régénération : les 86 unités qui portent la capacité passive de régénération du jeu (<code>wh_main_unit_passive_regeneration</code> et variantes) récupèrent chaque seconde 0,1 % de leurs PV max (<code>heal_amount</code> ÷ <code>hp_change_frequency</code> de <code>special_ability_phases</code> ; nous lisons ce nombre comme une fraction des PV max, par modèle vivant, sans l'avoir vérifié en jeu). Le soin ne ressuscite pas : les modèles morts restent morts. Les autres soins passifs (conditionnels ou temporaires) et l'éventuel arrêt du soin quand l'unité brûle ne sont pas modélisés.</li>
    <li>Types de dégâts et résistances : chaque attaque est <b>physique</b> ou <b>magique</b> (<code>is_magical</code> de l'arme, du projectile ou de l'explosion), éventuellement <b>enflammée</b> (<code>ignition_amount</code> positif) et <b>missile</b> si c'est un tir. L'unité a des résistances en % (<code>damage_mod_physical</code>, <code>damage_mod_magic</code>, <code>damage_mod_flame</code>, <code>damage_mod_missile</code>, <code>damage_mod_all</code> = parade) ; une valeur négative est une vulnérabilité (la régénération ajoute −20 au feu, via <code>stat_weakness_flame</code> ; les autres capacités passives permanentes qui touchent la résistance au feu sont additionnées). Pour une attaque donnée, <b>s'additionnent</b> : la parade, la résistance magique (attaque magique) ou physique (sinon), la résistance au feu (attaque enflammée) et la résistance aux missiles (tir). Le total réduit les dégâts après l'armure, plafonné à 90 %. Le principe (addition, physique ignorée pour la magie, parade toujours) vient de l'explication des développeurs relayée par la communauté ; le plafond de 90 % et le cas des armes à la fois enflammées et physiques ne sont pas vérifiés. Non modélisés : sorts, brûlure dans le temps.</li>
    <li>Barres de la fiche d'unité : valeur ÷ 95ᵉ centile du groupe de comparaison ; une barre pleine (▸) veut dire « au moins au niveau du 95ᵉ centile ». Le rang « Top / Bottom % » donne la position exacte.</li>
    <li>Combats et duels : le <b>front de combat</b> et la <b>priorité de cible</b> sont approximés. Avec la priorité de cible active (couches mêlée → tireurs → artillerie), chaque régiment occupe sa propre largeur sur la longueur de contact disponible (front + flancs ; périmètre pour les grands modèles), seul le premier rang au contact se bat et les tireurs hors contact continuent de tirer. Sans priorité de cible (duels 1 contre 1), le nombre d'attaquants qui peuvent engager une unité est plafonné à 3 fois la largeur de son front (hommes ÷ nombre de rangs, largeur conservée tant qu'il reste assez de survivants ; coefficient 3 calé sur 11 mesures en jeu). Pour un grand modèle (6 modèles ou moins), la surface de contact est géométrique : périmètre de son corps ÷ largeur d'un attaquant + π. Flanquement, terrain, ciblage et déplacements ne sont pas modélisés.</li>
    <li>Charge et approche : seul le camp qui avance charge ; le bonus de charge (attaque et dégâts) décroît linéairement sur 13 s (valeur du jeu). Dans les batailles multi-unités, chaque unité avance à sa propre vitesse (heure d'arrivée, impact et bonus de charge propres ; les tireurs et l'artillerie s'arrêtent à portée tant qu'ils ont des munitions). Un camp qui tient sa position (réglage du Combat) ne charge pas et peut être en bracing : défense contre la charge, réflexion et Ogre Charge sont repris du jeu. Chaque camp choisit sa meilleure stratégie (charger, avancer sans charger, tenir sa position ou garder ses distances ; choix affiné unité par unité en Combat) : équilibre du jeu à deux joueurs, réglage « Auto » du Combat, utilisé aussi dans les duels précalculés ; si aucun n'a intérêt à attaquer, c'est une impasse résolue en bataille forcée au contact sans charge. Impact : à la charge, chaque modèle attaquant heurte le défenseur (dégâts selon masse et vitesse, plafonnés, avec pénétration dans les rangs selon le rapport de masse ; échelle calée sur 11 mesures en jeu). Renversement, recul, flanc et dos ne sont pas modélisés.</li>
    <li>Monstres portant un équipage : le bonus de PV va au monstre une seule fois et l'équipage est ajouté aux PV (formule de la fiche) ; seul le monstre combat dans le simulateur, les armes de l'équipage ne sont pas modélisées. Rangs et expérience : ignorés.</li>
    <li>Toutes les comparaisons de coût (duels, rendement et équilibrage des armées du Combat) se font sur le <b>coût de recrutement</b>, pour traiter toutes les unités de la même façon : certaines factions (Rois des Tombes, Hommes-Bêtes…) n'ont pas d'entretien dans les tables. L'entretien reste affiché à titre d'information.</li>
    <li>Ce site est généré par une IA : une erreur est possible, merci de recouper avec le jeu.</li>
  </ul>`;
  const f = $("#foot-meta");
  if (f && m.patch) f.innerHTML = `Données : ${m.patch}${m.build ? " build " + m.build : ""}, dump <a href="${src}" target="_blank" rel="noopener">wh3-dump</a>${short ? " commit " + short : ""}. Méthode inspirée de <a href="https://twdatabase.com" target="_blank" rel="noopener">TW Database</a> — <a href="#" data-goto="method">détails et crédits</a>`;
  document.addEventListener("click", e => { const g = e.target.closest("[data-goto]"); if (g) { e.preventDefault(); document.querySelector(`#nav [data-tab=${g.dataset.goto}]`).click(); scrollTo(0, 0); } });
})();
