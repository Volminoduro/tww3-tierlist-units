# TODO

## Apprentissage des compositions par race (en cours, `tools/build_comps.js`)

**Fait (version 1)** : meilleure réponse itérée sans parts imposées par catégorie (panel = meilleures armées des 2 derniers tours de chaque race, départ = tirage pondéré par les duels), quantités par paliers (1, 2, 3, 4, 6, 8, 12, 16, 20), plus de plafond par unité (sauf bataillon de renom : 1), sortie JSON (matrice « contre X » et grandes lignes : présence, nombre moyen, part du coût par rôle). 3 tours × 25 races ≈ 9 min sur 4 cœurs. Pas encore branché sur l'onglet.
**Constats du premier essai** : (1) les notes baissent à chaque tour (le panel durcit) : ne se comparent qu'à l'intérieur d'un tour ; (2) dérive vers les artefacts du simulateur (Empire : 66 % du coût en chars au tour 3, Norsca 84 → 96 pendant que Tomb Kings tombe à −74) ; (3) une race n'est pas une armée : l'union des unités d'une race mélange des unités propres à une seule faction (Dwarfs avec Slayer Pirates, etc.) -> chercher par faction (ou classe de rosters identiques) ; (4) les noms de sortie sont en anglais (names_fr.js non chargé).
**Suite** : recherche par faction, mesure de stabilité entre graines, objectif moyenne / pire cas, branchement sur l'onglet Compositions.

## Passe autonome : optimisation, mutualisation, graphismes (faite)

**Fait** (mesures en Chromium headless / Node, 4 cœurs ; détail dans README « Performances et code partagé ») :
- Simulateur `sim.js` ≈ 2,2 × plus rapide, résultats identiques au bit près ; `data/duels.js` 5,7 → 2,2 Mo (format 4, `tools/build_duels.js` + `util.js`) ; recalcul des duels « Ma campagne » 70 → 31 s ; Compositions 29 → 13 s ; chargement de la page 5,0 → 1,0 s.
- Tier list, tableau, matrice et « Unités par faction » dessinés progressivement ; `content-visibility` sur les cartes ; écussons plus courts et au plus 12 par carte (« +N » au-delà) : 6,5 → 4,9 Mo de HTML pour 1 096 cartes ; onglet masqué non dessiné.
- Mutualisation : `util.js` (`htmlEsc`, `verOf`, `siteVer`, `hwThreads`, `workerUrl`, `WorkerPool`, `mulberry`, `addEffect`, `UNIT_BY_ID`), `DuelCalc.raceTags` / `CULT_TAGS` partagés par app.js et battle.js.
- Graphismes : cartes de la tier list en grille pleine largeur (bandeau de tier sur téléphone), focus clavier doré, cartes ouvrables au clavier (Entrée / Espace), transitions courtes, `prefers-reduced-motion`, Compositions (rang en médaillon, liseré par style).

**Reste / idées non faites** (par ordre d'intérêt) :
1. **Portraits en WebP** : `img/units/*.png` (2 286 fichiers, 53 Mo, ≈ 22 Ko chacun, RVB 60×130) tombent à ≈ 4 Ko en WebP qualité 88 (mesuré sur 39 fichiers) : ≈ 5 × moins d'octets quand on fait défiler « Toutes les factions ». Non fait : c'est une décision sur les fichiers du dépôt (et `tools/copy_icons.py` régénère des PNG).
2. **Tier list : cartes créées à la demande** (IntersectionObserver) : le DOM des 1 096 cartes (≈ 80 000 nœuds, dont ≈ 30 000 SVG) coûte encore ≈ 430 ms de CPU par rendu « Toutes les factions », réparties sur une quinzaine d'images ; la création à la demande les ramènerait à quelques dizaines de cartes, au prix de sauts de hauteur au défilement (hauteur estimée).
3. **`data/skills.js` (2,6 Mo) chargé au démarrage** alors qu'il ne sert qu'à `profile.js` : le charger à la demande demande de retoucher `profile.js` (il lit `SK` au chargement).
4. **Compositions** : évaluer d'abord sur une partie du panel (une armée de référence sur deux) et ne rejouer en entier que les meilleures diviserait ≈ par 2 le nombre de batailles ; à valider sur la qualité des résultats avant de l'adopter (la recherche est aléatoire, les notes ne sont pas reproductibles à l'unité).
5. **Simulateur** (non-régression : `node tools/simbench.js check` compare 4 950 valeurs à `tools/simbench_ref.json`, référence prise AVANT l'optimisation) : la boucle est à ≈ 1 µs par tick pour un duel 1 contre 1 (la plupart des gains faciles sont pris) ; sortir les termes par défenseur de la boucle des paires n'a rien donné de mesurable. Aller plus loin demande de changer le modèle (donc les résultats).
6. Pages à peaufiner : onglet « Combat d'armées » (hiérarchie d'affichage), colonne « Unité » du tableau trop large.

Chantiers décidés, pas encore commencés. Les notes ci-dessous viennent de l'exploration faite dans la conversation de conception.

## 0. Profil de campagne GLOBAL (cadre commun des points 1, 3 et 4)

**État : cadre fait** (`profile.js`, bandeau « Ma campagne » sous les onglets, fenêtre de réglage). Le profil = faction + seigneur ; ses effets de stats non conditionnels sont appliqués aux stats des unités de la faction partout (tier list, unités par faction, fiche, combat), mémorisé dans `localStorage` (`tww3.profile`), le Combat ne compte pas deux fois le même seigneur. Niveau / compétences (point 1) et technologies (point 3) branchés ; duels recalculés à la volée pour le profil actif (`campduels.js`, Web Workers) et gardés d'une visite à l'autre (IndexedDB, invalidés dès qu'un fichier de données ou de calcul change d'empreinte `?v=`). **Reste** : le seigneur de plein niveau (point 4).

**Décision** : le niveau du seigneur, ses compétences, les technologies de la faction et les autres bonus de faction ne sont **pas** un réglage de l'onglet Combat : c'est un **profil de campagne global**, appliqué à **tout** le site (tier list, matrice, unités par faction, fiche d'unité, combat). Exemple d'usage : dans une campagne Légion des Tertres, le tier list dit que le lancier et le squelette sont S ; avec les technologies et le seigneur de la campagne boosté, le classement peut changer (le Spectre de Cain peut devenir meilleur).

**Principe technique** : un profil = faction (ou seigneur choisi) + niveau + compétences + technologies. Il produit des modificateurs **par unité** (`mods` : ma, md, arm, ld, charge, ws, ms, spd, hp, ammo, range — déjà gérés par `sim.js` pour les effets de seigneur par défaut). Le tier list (`app.js`, `score()` et usages), les stats de la fiche (`browse.js`) et le combat appliquent ces `mods` aux stats avant de calculer ; les rangs « Top / Bottom % » se recalculent sur les stats modifiées. Les duels précalculés restent à profil par défaut (indiqué dans la page) ; à terme, calcul à la volée pour le profil actif.
**À décider** : où règle-t-on le profil (barre latérale, réglage « Ma campagne » mémorisé dans `localStorage`), et comment l'afficher pour qu'on sache toujours qu'il est actif.

## 1. Niveau et compétences des seigneurs / héros (profil global, voir point 0)

**Import de sauvegarde fait** (`savereader.js`, bouton « Importer ma sauvegarde (.save) » dans « Ma campagne ») : lit le `.save` dans le navigateur (ESF CBAB + LZMA1, ~4 s pour 14 Mo), reprend la faction jouée, les seigneurs (rang, compétences prises avec leur niveau) et la liste des **technologies recherchées** (conservée dans `PROFILE.sv.techs`, pas encore appliquée : voir point 3). Limites : seuls les seigneurs présents dans `data/effects.js` (ceux qui ont des effets de stats) sont repris ; unités, bâtiments et DLC possédés ne sont pas lus ; testé sur une seule sauvegarde (Légion du Tertre).

**État : fait pour les seigneurs** (curseur de niveau 1–40 dans « Ma campagne », dépense automatique des points, `data/skills.js` généré par `tools/effects_extract.py` / `tools/skills_only.py`). **Vérifié** : la valeur d'un niveau est le TOTAL à ce niveau (rapport médian niveau 2 / niveau 1 = 2,0, niveau 3 / niveau 1 = 3,0 sur 1 200 effets de stats) ; 1 point = 1 niveau de compétence ; `unlocked_at_rank` vaut 0 pour presque toutes les compétences (pas de seuil de niveau par compétence). Noms de compétences en français (`--loc-fr`) et icônes du jeu (`tools/skill_icons.py` → `img/skills/`, 198 icônes ; introuvables : `campaign_corruption`, `wh3_dlc26_character_passive_bloody_onslaught` ; à relancer à la main après une mise à jour du jeu, le workflow n'a pas les images) : **faits**. **Reste** : héros (arbres non extraits), valeurs de `W` (poids des stats dans l'allocation, heuristique non calibrée), effets de résistances / ward / rechargement non modélisés.

**Décision** : curseur automatique (pas de choix compétence par compétence).

**Idée** : réglage « Niveau du seigneur » (1 à 40), dans le profil global (et non plus seulement par armée du Combat). Le budget de points = niveau − 1 + points de départ. Le site dépense ces points automatiquement dans les bonus d'armée, en priorisant le gain par point. Bouton « Tout au max » = meilleur cas. Les duels précalculés restent au niveau et aux compétences par défaut. Même mécanisme pour les héros (leurs arbres sont dans le dump).

**Ce que contiennent les tables** (dump Shazbot/wh3-dump) :
- `character_skill_node_sets` (594 arbres, par `agent_subtype_key`) → `character_skill_node_set_items` → `character_skill_nodes` (`tier`, `indent`, `points_on_creation`) → `character_skills` (`unlocked_at_rank`) ;
- `character_skill_level_to_effects_junctions` : effet, `level` (1 à 3, rarement 4), `effect_scope` (`to_force_own` = armée, `character_own` = seigneur seul, ennemi…), `value` ;
- `character_skill_node_links` (prérequis entre nœuds) ;
- la portée sur les unités vient déjà de `effect_bonus_value_ids_unit_sets` (voir `tools/effects_extract.py`).

**Ordre de grandeur** : Karl Franz a 11 compétences d'armée à effet de stat = 21 points pour tout prendre au max (≈ +25 attaque, +20 armure, +20 % vitesse, +60 % munitions, +40 % force de tir en sommant sans tenir compte des unités ciblées).

**À vérifier d'abord** (risque principal) :
- la valeur d'un niveau est-elle le **total à ce niveau** ou un **supplément** ajouté aux niveaux précédents ? Les exemples lus sont ambigus ; vérifier avec les textes de localisation (`effects_description_*`) ;
- le lien entre `unlocked_at_rank`, `tier` du nœud et niveau du seigneur (la majorité des compétences sont à rang 0) ;
- prérequis (`character_skill_node_links`, `required_num_parents`) à respecter dans l'allocation automatique.

**Hors périmètre** : effets conditionnels (terrain, embuscade, race adverse), sorts, objets, capacités spéciales du seigneur.

**Fichiers concernés** : `tools/effects_extract.py` (extraction des niveaux), `data/effects.js`, `sim.js` (`mods` par unité, déjà en place), `battle.js` (UI).

## 2. Tier list des duels de compositions (par coût ou non)

**État : première version faite** (onglet « Compositions », `comps.js` + `compworker.js`, voir README « Classement de compositions ») : recherche évolutionnaire dans le navigateur, note = marge moyenne contre 25 armées de référence (une par race, gabarit par rôles), meilleure composition par style (mêlée / équilibrée / tir), budget au choix ou sans budget, résultat mémorisé. Seigneur et héros dans la composition : faits (point 4). Héros aussi dans les armées de référence. **Reste** : adversaires plus réalistes (hall of fame des meilleures compositions de chaque race, co-évolution) ; précalcul des K meilleures par faction (`data/comps.js`) si le calcul à la volée s'avère trop lent ; afficher les limites du modèle de combat (flanquement, ciblage, terrain) dans l'onglet Méthode ; ouvrir une composition dans l'onglet Combat.

**But** : classer des **compositions d'armée** (≤ 20 unités, protection de l'arrière, budget de recrutement ou sans budget), pas seulement des unités. À faire après le point 1 si la composition inclut un seigneur à un niveau donné.

**Contrainte centrale** : ne pas énumérer toutes les compositions faisables (explosion combinatoire, et poids des données). Pistes à étudier :
- **Réduire l'espace** : par faction, ne garder que les unités non dominées (front de Pareto coût / puissance / usage) à partir des duels d'unités déjà calculés ;
- **Gabarits de composition** : paramétrer par rôles (ligne de front, anti-large, tir, cavalerie…) et proportions, plutôt que par unité ;
- **Recherche guidée** plutôt qu'exhaustive : montée de colline, recuit simulé, algorithme évolutionnaire ou MAP-Elites (une meilleure composition par « style »), avec évaluation en tournoi contre un panel d'adversaires qui évolue (co-évolution / « hall of fame ») ;
- **Stockage minimal** : seulement les K meilleures compositions par faction et par budget, sous forme de listes `[id, nombre]` (quelques centaines d'octets chacune).

**Ordre de grandeur du coût de calcul** : les 2,7 millions de duels d'unités tournent en ≈ 4–5 min, soit ≈ 0,1 ms par simulation. Une recherche par faction de ≈ 600 000 simulations coûterait donc ≈ 1 min ; à répéter par pool d'unités distinct (moins de 359, beaucoup de factions partagent les mêmes unités).

**Questions ouvertes** :
- adversaires de référence : autres compositions de la recherche, compositions « types » écrites à la main, ou les deux ?
- mode « sans budget » : seul le plafond de 20 unités limite, donc seulement les meilleures unités ; utile surtout comme classement de styles ;
- la limite du modèle de combat (pas de flanquement, ciblage ni terrain) pèse davantage sur des compositions que sur des duels d'unités : l'afficher clairement dans la page.

**Fichiers concernés** (à créer) : `tools/build_comps.js`, `data/comps.js`, un onglet ou une vue dédiée ; `sim.js` reste le seul simulateur.

## 3. Arbre technologique et bonus de faction (à étudier ; profil global, voir point 0)

**État : technologies faites** (arbre interactif dans « Ma campagne » > « Ouvrir l’arbre technologique… » : nœuds placés par palier et colonne, liens, recherche d’un nœud avec ses prérequis, retrait avec ses dépendants, préréglages aucune / ma sauvegarde / palier / toutes ; `data/skills.js` clé `techs` : 34 arbres, 2 001 nœuds dont 471 avec effets de stats d’unités ; un arbre propre à la faction remplace celui de sa culture). **Reste** : exactitude des prérequis (`required_parents` : 0 lu comme « tous »), coût et rythme de recherche, liens technologie ↔ bâtiment, (autres bonus de faction : hors périmètre, voir « Hors périmètre »).

**Question** : peut-on tenir compte de l'arbre technologique propre à la faction, et des autres bonus de faction qui touchent les unités ? **Faisable**, comme les compétences de seigneur (point 1) ; l'exploration du dump donne :
- **Technologies** : `technology_node_sets` (36 arbres, par culture, sous-culture ou faction, parfois plusieurs par faction : ex. `chs_mil`, `chs_mil_azazel`, `chs_mil_belakor`) → `technology_nodes` (2 001 nœuds : `tier`, `research_points_required`, `cost_per_round`, `technology_node_set`) → `technologies` (2 098) → `technology_effects_junction` (4 079 effets : `effect`, `effect_scope`, `value`), prérequis dans `technology_node_links` (1 932 liens).
- **Effets utiles** : 733 lignes ont une stat de bataille (attaque, défense, armure, moral, charge, force d'arme, force de tir, vitesse, PV, munitions, portée), presque toutes en portée `faction_to_force_own_unseen` (706) ; médiane ≈ 15 technologies utiles par arbre (Bretonnie 27 sur 75, Nains du Chaos 13 sur 78). Certaines sont ciblées (« contre les Rois des Tombes », une unité précise : `effect_bonus_value_ids_unit_sets`, déjà utilisé pour les seigneurs).
- **Autres bonus de faction qui touchent les unités** : `faction_set_effect_bundles` (365 lots d'effets par ensemble de factions), `campaign_group_pooled_resource_effects` (736 : ressources propres aux factions, ex. corruption, nourriture, Waaagh), les bâtiments (`building_effects_junction` : 523 effets de stats de bataille sur 23 819), les rituels (`ritual…`, `effect_bonus_value_ritual_junctions`) et les traits de faction (`faction_starting_general_effects`, déjà pris en compte pour le seigneur de départ).

**Piste d'interface** : réglage « Technologies » du profil global (aucune / jusqu'au tier N / tout) avec dépense automatique des points dans les technologies qui touchent les unités ; mêmes `mods` par unité que les effets de seigneur. Il agit sur le tier list, la matrice, la fiche et le combat, pas seulement sur le Combat.

**À vérifier / décider** :
- l'arbre exact de chaque faction (clés `faction_key`, `culture`, `subculture` des `technology_node_sets` ; plusieurs arbres pour une faction à seigneurs multiples) ;
- le lien entre technologie et bâtiment (`technologies.building_level`) : certaines technologies exigent un bâtiment ;
- l'effet des technologies cumulées (valeurs additives ou non, plafonds) ;
- les bonus de ressources (corruption…) dépendent de l'état de la campagne : à ne pas appliquer par défaut ;
- les technologies conditionnelles (contre une race, terrain) : même règle que pour les seigneurs (non appliquées).

**Remplace en partie** les curseurs génériques « Technologies / bonus débloqués » du site (bonus de défense, de dégâts, de PV…) par des valeurs lues dans les tables, par faction.

## 4. Seigneur d'armée « full niveau » avec tous ses perks (duels avec le seigneur comme unité)

**État : fait.** Tier list / fiche / duels : réglage « Seigneur… » de la faction (niveau 1 à 50, répartition automatique ou à la main, choix exclusifs par cadenas), appliqué aux stats des unités de la faction affichée. Onglet Compositions : réglage « Seigneur » (sans / niveau 50 au mieux / mes réglages) : le seigneur prend une place, son coût entre dans le budget, il combat, ses compétences d'armée s'appliquent ; les armées de référence ont leur seigneur de départ au même niveau (`window.ArmyFX`, profile.js). Héros dans les compositions : faits (4 au plus, un de chaque type). Les armées de référence ont aussi leurs héros. **Reste** : onglet Combat : choisir le seigneur au niveau 50 en un clic ; effets conditionnels du seigneur dans les compositions.

**But** : choisir un seigneur au **niveau maximum**, le mettre comme **seigneur d'armée** pour renforcer une unité (ou une composition), et voir le résultat dans les duels et le tier list : par exemple, avec le seigneur de ma campagne entièrement monté, le Spectre de Cain devient-il meilleur ?
- **Un emplacement de moins** : le seigneur occupe 1 des 20 emplacements de l'armée (19 autres unités au plus) et son **coût de recrutement** entre dans le budget des duels à coût égal (donc parfois moins de 19 unités). **Deux usages distincts** :
  - **Tier list / matrice / fiche d'unité** : seuls ses **perks d'armée** s'appliquent aux unités (`mods`) ; il **ne combat pas** dans le calcul (on classe les unités, pas le seigneur).
  - **Duels d'armée contre armée** (onglet Combat, futurs duels de compositions) : il **combat** (ses PV, ses dégâts, ses compétences de personnage) en plus de ses bonus d'armée, et son emplacement et son coût comptent.
- **Tous ses perks** : toutes les compétences d'armée à effet de stat, sauf les **choix exclusifs** (deux options dont on ne peut prendre qu'une) : l'utilisateur choisit alors l'option. Données utiles : `character_skill_node_links` (types `REQUIRED` / `SUBSET_REQUIRED`, `required_num_parents`), `character_skill_nodes_skill_locks` (2 694 lignes : verrous, à interpréter), `character_experience_skill_tiers` (points de compétence par rang), `character_skill_level_details` (rang requis par niveau de compétence).
- **À identifier** : comment les choix exclusifs sont représentés dans les tables (nœuds frères sous un même parent, verrous…) ; l'interface les listerait pour que l'on tranche.
- **Dépend du point 1** (extraction des niveaux) et de la **tier list de compositions** (point 2) pour classer des compositions avec seigneur.

## 5. Charge réaliste dans le simulateur (`sim.js`)

**État actuel** : pendant 6 s après le contact, **toutes** les unités de mêlée des deux camps reçoivent leur bonus de charge en entier (touche + `1 + charge/200` sur les dégâts), même un camp immobile ; pas de défense contre la charge, pas de masse.

**Ce que disent les données du jeu** (`_kv_rules`, `unit_attributes`, loc) :
- **Bonus de charge** : « augmente l'attaque et les dégâts de mêlée en chargeant » ; il **décroît sur `charge_decay_duration` = 13 s** (probablement linéaire) ; l'aire sous la courbe ≈ 6,5 s de bonus plein, proche des 6 s fixes actuels, mais la forme diffère.
- **Charge Defence (`charge_defense`)** : « quand l'unité **est en position de défense (bracing)**, elle **annule le bonus de charge de tout attaquant** » ; **`charge_defense_vs_large`** : annule celui des **grands** attaquants seulement (lanciers contre cavalerie et monstres). **Ogre Charge** (`ogre_charge`, `ogre_charge_upgraded`) : face à un défenseur en bracing, l'unité ne perd que la moitié (`ogre_charge_factor` 0,5) ou le quart (0,25) de son bonus.
- **Charge Reflection (`charge_reflection`)** : en bracing, dégâts supplémentaires aux ennemis qui chargent (`charge_reflect_damage_multiplier` 2,0, seuil `charge_reflect_min_charge_factor_threshold` 0,7 = tant que le bonus restant dépasse 70 %).
- **Masse** : elle n'entre pas dans le bonus de charge mais dans les **dégâts d'impact / de collision** (vitesse × masse) : constantes `collision_damage_modifier` 0,6, `collision_damage_normaliser` 0,8, `collision_damage_maximum` 70, `collision_damage_armour_penetration_ratio` 0,7, seuils de renversement (`collision_speed_delta_threshold_*`) ; la formule exacte n'est pas dans les tables. La masse est dans `battle_entities.mass` (Hallebardier 100, Reiksguard 1 000, Stégadon 4 000). Selon la communauté, le bonus de charge ne compte plus dans les dégâts de collision depuis Warhammer II (source non officielle).
- **Bracing** : constantes `bracing_*` (`bracing_calibration_ranks` 8, `bracing_calibration_ranks_multiplier` 4, `bracing_max_multiplier_clamp` 10, `unit_braced_status_threshold` 0,75 : on est « en bracing » au-delà de 75 % de la valeur de référence, qui dépend du nombre de rangs et de l'immobilité).
- **Flanc / dos** : `devastating_flanker_charge_multiplier` 2,0, `melee_defence_direction_penalty_coefficient_flank` 0,6 et `_rear` 0,3 (non modélisés).

**À faire** :
1. ~~Seul le camp qui **avance** reçoit le bonus de charge~~ **fait** (`sim.js`, option `hold` par armée).
2. ~~Décroissance linéaire du bonus sur 13 s~~ **fait**.
3. ~~Extraire les attributs d'unité~~ **fait** (champ `at`) :  (`land_units.attribute_group` → `unit_attributes_groups`/`…_to_groups_junctions`) : `charge_defense`, `charge_defense_vs_large`, `charge_reflection`, `ogre_charge*` ; annuler le bonus de charge des attaquants (tous, ou grands seulement) quand l'unité est en bracing.
4. ~~Qui est en bracing~~ **décidé** : réglage par armée « Charge / Tient sa position » dans le Combat (**fait**) ; **fait** : choix automatique de l'option la plus rentable pour chaque camp (`resolve` dans `sim.js`), aussi dans les duels précalculés.
5. ~~Masse : dégâts d'impact~~ **fait** (approximation à calibrer : `IMPACT_E`, `IMPACT_PEN` dans `sim.js`).
6. Heure d'arrivée **par unité** (selon sa vitesse) au lieu d'une heure commune pour toute l'armée.
7. Documenter ces limites dans l'onglet Méthode tant que ce n'est pas fait.
8. **Charge à travers plusieurs rangs** : une charge de cavalerie ou de monstre ne se limite pas au premier rang (elle renverse et traverse des modèles, les rangs arrière subissent l'impact). Non modélisé : seule la largeur du front limite aujourd'hui le contact ; à lier aux dégâts d'impact (point 5) et aux rangs (`rank_depth`).

## 6. Impact, masse et charge à travers les rangs (première version faite ; reste : renversement, recul, calibrage)

**État** : impact au contact selon masse et vitesse, pénétration des rangs selon le rapport de masse et bracing (masse accrue) sont dans `sim.js` (voir README « Charge »). **Reste** : renversement / recul (modèles hors combat 1 à 2,7 s, `collision_speed_delta_threshold_*`), calibrage de `IMPACT_E` / `IMPACT_PEN` sur des repères en jeu, flancs et dos. Le plan d'origine est conservé ci-dessous.

**Souhait** : modéliser l'impact (dégâts de collision) des charges et leur pénétration dans les rangs, pour que la cavalerie lourde et les monstres aient leur valeur réelle dans les duels et le tier list (aujourd'hui seul le bonus de charge entre en jeu, voir point 5).

**Données disponibles** :
- **Masse** : `battle_entities.mass` (Hallebardier 100, Reiksguard 1 000, Géant 6 500, Stégadon 4 000) ; vitesse : `battle_entities.speed` (déjà extraite) ; attribut « grand » (`size`).
- **Constantes de collision** (`_kv_rules`) : `collision_damage_modifier` 0,6 ; `collision_damage_normaliser` 0,8 ; `collision_damage_maximum` 70 (PV max par modèle touché) ; `collision_damage_armour_penetration_ratio` 0,7 (part des dégâts perforants) ; `collision_damage_immunity_timer` 4 s (un modèle ne reçoit pas deux impacts de suite) ; `collision_restitution_coefficient` 0,3 ; seuils de **différence de vitesse** pour le recul (`collision_speed_delta_threshold_step_back` 3, `_knocked_back` 4, `_knocked_down` 7, `_knocked_flying` 10,5) ; délais de renversement (`knockdown_getting_up_delay_*` 1 à 2,7 s) ; `interrupt_mass_ratio_clamp_*` (rapport de masse qui borne le recul / le renversement) ; `impact_reflection_*` et `charge_reflect_*` (réflexion, déjà utilisée).
- **Formule exacte non fournie par les tables** : à poser à partir des constantes (dégâts ≈ `modifier` × f(masse attaquant, différence de vitesse) ÷ `normaliser`, plafonnés à `maximum`) et à **calibrer** sur des repères connus du jeu (une charge de cavalerie lourde fauche environ N modèles d'infanterie légère).

**Plan de modèle** :
1. **Impact au contact** : pour chaque modèle de l'attaquant qui charge (différence de vitesse suffisante), dégâts de collision aux modèles touchés (plafonnés, avec la part perforante 0,7 et l'armure), une fois par `immunity_timer`.
2. **Pénétration des rangs** : le nombre de modèles défenseurs touchés par l'impact dépend du rapport de masse (attaquant / défenseur) et de la profondeur (`rank_depth`) : une cavalerie lourde (masse 1 000) contre de l'infanterie légère (100) touche plusieurs rangs ; contre un monstre ou un char, le recul est borné par `interrupt_mass_ratio_clamp_*`.
3. **Renversement** : modèles renversés ou projetés = hors combat pendant `knockdown_getting_up_delay` (retire des attaquants du front pendant quelques secondes).
4. **Bracing** : les défenseurs en bracing augmentent leur masse effective (`bracing_calibration_ranks`, `bracing_calibration_ranks_multiplier`, `bracing_max_multiplier_clamp`) et peuvent annuler le renversement (`bracing_immovable_by_small_entity_mass` 600).
5. **Validation** : comparer à des repères en jeu (ex. combien de PV une charge de Reiksguard enlève à des lanciers en bracing / sans bracing), et à l'écart des résultats actuels des duels de cavalerie (aujourd'hui trop sévères : pas d'impact ni de flanc).
6. ~~Front de l'attaquant~~ **fait** (`RANK2`, `sim.js`) ; calé sur les mesures : effet nul jusqu'à 5 rangs.

**Dépend de** : point 5 (bracing et attributs déjà en place), flancs et dos (non modélisés : `devastating_flanker_charge_multiplier` 2,0, `melee_defence_direction_penalty_coefficient_flank` 0,6 / `_rear` 0,3).

## 7. Précision des projectiles et zones d'impact (à faire dans le modèle)

**Aujourd'hui** : la précision des tirs est UN réglage du site (« Précision des tirs », 40 % par défaut, `opts.acc` dans `sim.js`), la même pour tous les tireurs et toutes les distances ; ce n'est pas une valeur du jeu. L'artillerie touche comme n'importe quel tireur : ni dispersion, ni zone d'impact (rayon d'explosion), ni tir qui manque sa cible.

**À faire** :
- **Précision par projectile** : le champ `accuracy` des unités existe dans les données (`u.acc` : 10 pour 94 % des unités, 33 pour des archers elfes et quelques machines, 15 ou 20 pour d'autres, 200 pour le Luminark) mais n'est pas utilisé. Un essai proportionnel (33 → 100 % de tirs qui touchent) a été abandonné : il faisait bouger de plus de 40 points le taux de victoire de machines comme les Great Cannons, sans formule du jeu pour le justifier. Il faut la VRAIE règle : d'après un résumé de recherche web non vérifié à la source ([Tutorial: Missiles and You](https://tw-modding.com/wiki/Tutorial:Missiles_and_You), page inaccessible au moment de la recherche), la précision d'un projectile serait la somme de `projectiles.marksmanship_bonus` et de `land_units.accuracy` ; il manque comment elle devient une dispersion ou un taux de touche (et le rôle de la distance, de l'expérience, des capacités passives `stat_accuracy`, déjà lues dans `sim.js`).
- **Zones d'impact (artillerie)** : rayon de l'explosion (`explosion_*` de la table des projectiles), nombre de modèles touchés selon la densité de la cible (front, rangs, `rw` / `rd` / `per` déjà dans les données), dégâts selon la distance au centre, tirs qui manquent (dispersion à longue portée), tirs en cloche contre tirs directs (ligne de vue). Interaction avec le front de combat (`FRONT_K`) et les grands modèles.
- **État des dégâts d'explosion** : le dégât d'explosion d'un projectile est DÉJÀ ajouté au dégât de la cible touchée (un seul coup). Les **données de zone sont maintenant dans `data/units.js` / `units.json`** : `ranged.rad` (rayon en m, `projectiles_explosions.detonation_radius`, 153 unités), `ranged.xd` / `xa` (part « explosion » du dégât et du perforant), produits par `tools/rad_only.py DOSSIER_DU_DUMP` (dump public Shazbot/wh3-dump) sans régénérer le reste. **Le calcul des modèles touchés est prêt mais désactivé** (branche `claude/splash-option`, option `opts.splash` de `sim.js`) : modèles touchés = π·rad² ÷ (2·rw)², au plus l'effectif d'une unité, au moins 1. Avec cette densité MAXIMALE (modèles serrés), l'artillerie passe de −0,9 à +1,0 de marge contre toute l'infanterie (écrasement) : non crédible sans calibrage. À calibrer avec des mesures en jeu (nombre de modèles tués par un obus de mortier sur un bloc d'infanterie ; espacement réel des modèles), puis fusionner (attention : toute modification de `sim.js` invalide les parties déjà calculées par `build_comps.js`).
- **Données à extraire** (dump du jeu requis, non disponible dans ce dépôt) : tables `projectiles` (marksmanship_bonus, spread, rayon d'explosion, dégâts de zone), `missile_weapons`, `land_units.accuracy`, `battle_entities` ; puis colonnes dans `tools/convert_rpfm.py` et `data/units.js`.
- **Après** : recalibrer `opts.acc` (ou le supprimer), régénérer les duels (`node tools/build_duels.js`), re-vérifier `tools/simbench.js` et mettre à jour la note du README sur la précision.

## Autres pistes déjà évoquées

- **Duels recalculés** : seulement quand une faction affichée a des réglages (seigneur choisi, niveau > 1, compétences à la main, technologies, héros réglés) ; le seigneur de départ au niveau 1 s'applique aux stats mais pas aux duels (précalculés sans seigneur). Recalcul **incrémental** : on part du dernier calcul (en mémoire, par mode) et seules les paires d'une unité dont les stats ou les effets conditionnels ont changé sont rejouées (ex. une technologie qui touche 2 unités : 4 653 duels en 3 s au lieu de 313 699 en 38 s). Après un rafraîchissement, le premier calcul repart du précalcul.

- Onglet « Combat d'armées » : retravailler la hiérarchie d'affichage comme pour le tier list.
- Portraits : 18 seigneurs/héros n'ont toujours pas d'image (Hérauts de Slaanesh Ombres/Slaanesh, Valkia, Festus, Azrik, Kihar, Throgg…) : leur carte de jeu est un « placeholder » (pas d'image dans `ui/units/icons`) ou leur DLC n'est pas installé. 25 variantes réutilisent le portrait du même personnage (`ICON_ALIAS`, `icons.js`).
- Calibrer `ENGAGE` : non départageable avec les 11 mesures ; demande des essais dédiés (mêlée longue sans charge, par ex. infanterie contre infanterie à l'arrêt). `FRONT_K` calé à 3.
- **Moral** : modèle à la table fait (voir README) ; reste : flancs / dos (`was_attacked_in_flank/rear`), mort du général, voisins en fuite (`routing_*`), malus d'ennemis proches (`enemy_morale_penalty_*`), durée réelle de la fenêtre des pertes récentes ; l'unité de « puissance de combat » du malus d'ennemis proches (supposée : coût ÷ 125) (absente des tables), et calage sur des mesures en jeu.
- Factions « jouables au lancement de campagne » : 105 factions (table `frontend_faction_leaders`, hors variantes Royaume du Chaos) ; 11 clés de campagne diffèrent de la table de bataille personnalisée (alias dans `tools/effects_extract.py`) ; Khemri (Settra) n'a pas d'équivalent dans cette table. Filtre du sélecteur, coché par défaut.
- **Charge** : `devastating_flanker` (88 unités) demande un modèle de flanc / dos ; capacités actives qui touchent la charge (liste à établir via `unit_special_abilities`).
- **Fatigue** : fait (voir README), y compris vitesse d'approche et `fatigue_res` ; reste le terrain et la pluie ; échelle de temps des taux supposée (par 0,1 s).
- **Effets conditionnels** : fait pour le Combat (voir README) ; fait aussi pour les duels de la fiche (bouton « avec ma campagne », race de l'adversaire connue duel par duel) ; classement complet par duels fait aussi, automatique (seules les paires touchées sont rejouées, sur des Web Workers) et mémorisé (IndexedDB).
- **Capacités d'unités dans les duels** : passifs faits dans le simulateur (permanents, intensité, conditions, auras ; voir README). Reste : jauges `harmony` / `all_wom_spent` / `enemies_in_range`, instabilité (dégâts sur soi : condition de déclenchement absente des tables) ; capacités actives (~260 : bonus temporaires, souffles, bombardements, soins) ; sorts et mana des seigneurs ; instabilité des morts-vivants (peu d'effet : une unité en fuite compte déjà comme perdue).
- Workflow GitHub Actions (`.github/workflows/build-data.yml`) : jamais exécuté.

## Hors périmètre (décidé)
- **Bonus de campagne qui ne touchent pas les unités** (bâtiments, ressources propres aux factions, rituels, économie) : ils relèveraient d'une extension « tier list des campagnes », pas de ce site.
- **Contexte de bataille** (embuscade, terrain, météo, siège, nuit) : trop conditionnel pour une tier list qui se veut « à plat » ; les effets conditionnels restent limités à la race de l'adversaire.

## Retours Compositions (passe 1 faite, suite à traiter)

**Fait** : héros légendaire et sa monture = un seul personnage (comps.js, duelcalc.js) ; relance automatique à chaque changement (résultat mémorisé sinon recherche après 0,6 s) ; « point faible » par composition (3 pires adversaires, avec le type dominant de l'armée de référence) ; en-tête de carte recentré ; budget en curseur (dernier cran : sans budget) ; icônes entières.
**Fait aussi** : les adversaires sont les champions du classement Elo de l'onglet Duels d'armées (data/comps_pool*.json, avec leur seigneur), « ≈ Elo » estimé pour chaque composition ; les armées de référence par race sont supprimées.
**Fusion faite** : l'onglet « Duels d'armées » n'existe plus ; son classement Elo (meta.js) est une section de l'onglet Compositions, calée sur la faction et le budget choisis (PvP, ou illimité sans budget) et qui situe la meilleure composition trouvée (ligne ★).
**Réglages du site faits** : la faction de l'onglet Compositions est celle du site (même sélecteur que la tier list et « Unités par faction »), avec le même encadré Max / Seigneur… / Héros… / Technologies… ; menu Seigneur : sans seigneur, réglages du site (Max si coché, sinon seigneur, niveau et technologies de la faction), niveau 50 sans technologies, niveau 50 avec toutes les technologies (`ArmyFX` modes « site » et « maxtech », profile.js).
**Panel et mise en page faits** : adversaires = jusqu'à 3 armées par faction du classement Elo (champion + 2 de composition différente) ; recherche sur le champion d'une faction sur deux, reclassement de 12 compositions en stratégie automatique, puis 4 rejouées contre tout le panel (≈ 96 → 72 s sur 4 cœurs) ; icônes entières (tuiles), cartes en 2 colonnes, explication repliée, encadré de réglages sur une ligne.
**Recherche (mesures, 4 cœurs, Comtes Vampires 8 000 or)** : la qualité dépend surtout du nombre de compositions jouées. Mode rapide (charge, moitié des factions, reclassement) : ≈ 85 s, note finale ≈ −15 à +10 selon la graine ; mode précis (stratégie automatique dès la recherche, une faction sur quatre) : ≈ 230–300 s, note ≈ +20 à +37, plus stable. Un arrêt trop précoce (STALL) donne de mauvais résultats. Essais sans effet : départ à partir des armées du classement Elo (seeds), affinage en deux phases (charge puis automatique). Pistes : simulateur plus rapide en stratégie automatique (moins de batailles par couple), mutations plus ciblées, réutilisation des résultats entre budgets proches.

## Apprentissage des compositions : invalidation par unité

`tools/build_comps.js` : l'empreinte d'une partie est le code du simulateur (`sim.js`, `duelcalc.js`, réglages `OPTS`, version de construction d'armée) ; chaque unité a sa propre empreinte (données hors champs dérivés + effets du seigneur) enregistrée dans l'état (`ufp`). Si une unité change, seules les armées qui la contiennent sont à rejouer et seules les parties où elle figure (dans l'une ou l'autre armée) sont invalidées ; les notes Elo sont ensuite réajustées globalement sur l'ensemble des parties. Si le code change, tout est invalidé. Le budget et les paliers de quantité n'invalident plus rien (ils ne changent pas le résultat d'une partie).
