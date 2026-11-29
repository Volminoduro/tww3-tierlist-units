# Arbre technologique : éléments graphiques et notes de construction

Références pour refaire l'écran « Technologies » du site à l'image de celui de Total War: Warhammer III.
Sources : le dossier `ui/` extrait avec RPFM (data.pack et packs DLC) et le dump des tables Shazbot/wh3-dump (commit du 2026-11-04, 9.0.5 hotfix).
Ce dossier `ui_ref/` n'est pas servi par le site : il sert d'analyse.

## Contenu

| Emplacement | Contenu |
|---|---|
| `img/tech/<technology_key>.png` | 1749 icônes de technologies, 72×72, une par clé `technology_key` de `technology_nodes` (en minuscules) |
| `img/techui/…` | 262 éléments d'habillage. L'arborescence d'origine de `ui/` est conservée (espaces des noms de dossiers remplacés par `_`), car plusieurs skins ont des fichiers de même nom (ex. `skins/wh3_main_ksl_kislev/tech_tree_bg.png`). Noms de fichiers inchangés. |
| `ui_ref/layouts/` | layouts d'origine, copiés tels quels : `technology_panel.twui.xml` (la fenêtre), `tech_tooltip.twui.xml` et `tech_tooltip_context.twui.xml` (infobulle), `tooltip_technology_cost_breakdown.twui.xml` (détail du coût), `building_info_tech_effects.twui.xml`, `tooltip_dlc27_nor_ma_hunt_tech_locked.twui.xml`, `fontcategories.xml` (définition des polices) |
| `ui_ref/*.summary.md` | résumé lisible de chaque layout : arborescence des composants, états, tailles, calques d'image (décalage, marges, couleur, ancrage) |
| `ui_ref/manifest.tsv` | liste complète des fichiers copiés : origine dans `ui/` → chemin dans le dépôt, dimensions, raison |
| `ui_ref/loading_diagram_campaign_technology.png` | schéma de l'écran des technologies tiré des écrans de chargement du jeu (aide visuelle) |

Seul fichier converti : `effects/textures/mission_complete_title_heat_mask.dds` (DXT1, 600×140) → `img/techui/effects/textures/mission_complete_title_heat_mask.png`, dimensions et transparence conservées. Tout le reste était déjà en PNG.
Non copiés volontairement : les boutons de développement (`skins/default/dev/*`, visibles seulement dans les outils de CA), les icônes d'unités, de sorts, de bâtiments et d'objets.

## Construction de l'écran (d'après `technology_panel.twui.xml`)

**Fenêtre.** `panel_frame_wh3` fait 1600×900, centrée. Elle empile trois calques de fond pleine largeur (2673×900 pour le calque arrière) : `background_back_image`, `background_mid_image`, `background_front_image`. Ce sont les fichiers `tech_tree_bg.png`, `tech_tree_bg_mid.png` et `tech_tree_bg_front.png` (2800×943) du skin de la race jouée (`img/techui/skins/<skin>/`). Viennent ensuite des dégradés (`background_gradients`) et deux bandes de fumée (`line_smoke`, `mask_line_smoke.png` 400×71). Le titre `header_frame` (292×37) est centré en haut, à 15 px, sur `panel_title_large.png` (étiré à 722×69, marges 9 tranches 230 à gauche et à droite). Son texte `tx_technology` utilise `la_gioconda_uppercase` 18, couleur `#FFF8D7`.

**Orientation.** L'arbre se lit **de gauche à droite** : les paliers (`tier` de `technology_nodes`) sont des **colonnes**, l'indentation (`indent`) donne la **ligne**. Indices : la liste défile horizontalement (`hslider` en bas), le fond fait près de deux fois la largeur de la fenêtre, les liens « horizontaux » relient un palier au suivant et chaque onglet a un `tier_offset` (décalage de colonnes). `pixel_offset_x` / `pixel_offset_y` de `technology_nodes` ajustent un nœud à la main.

**Pas de la grille.** Le layout ne contient que des gabarits (`template_*`). Le pas exact est calculé par le code du jeu et n'apparaît dans aucun fichier. Estimation tirée des gabarits, à vérifier : colonne ≈ 230 (nœud) + 47 (lien horizontal le plus court) ≈ **277 px** ; ligne ≈ 67 (nœud) + 13 à 20 ≈ **80 à 85 px**. Le gabarit `template_slot_entry` est posé à (53, 125) dans la liste.

**Nœud** (`template_slot_entry` 230×61 → `technology_entry` **230×67**, rectangle horizontal type « bannière ») :
- fond : `tech_skills_tab_*.png` (185×67), étiré en 9 tranches avec `margin="0,40,0,60"` ; ornement `skills_tab_ornament.png` (220×67) ancré au centre gauche, décalé de −35 px ;
- icône : **72×72** ancrée au **centre gauche** (−3, −3), dans l'ordre `tech_frame_wh3.png` (cadre), `tech_frame_base_small_icons.png` (fond), puis l'icône `img/tech/<clé>.png`. Elle dépasse légèrement du bord gauche du nœud ;
- nom `dy_tech` : 137×44, ancré au **centre droit** (−28, −1), police `brand_header` 16, `#FFF8D7` ;
- tours de recherche `dy_time` : 50×24 en **haut à droite** (+14, −4) sur `turns_banner.png` (146×34, étiré à 67×34) ;
- coût `icon_list` (70×29, en bas à droite +5, +7) : `dy_cost` 80×29 = `icon_banner_bg.png` + `icon_treasury.png` 26×26, l'état `cant_afford` ajoute `red_text_banner_shadow.png` ; nourriture `dy_food_cost` 55×20 ; ressource commune `dy_pooled_res_cost` ;
- petits marqueurs : `type_icon` 24×24 en haut à gauche, `researching_icon` (`icon_currently_researching.png` 26×26) à (195, 48), `icon_technology_required` 24×24 teinté **#FF0000**, `icon_check` (`icon_check_green.png`) à droite pour une technologie déjà acquise, flèche `pointer` (`arrow.png`) teintée **#FFB900** au-dessus du nœud sélectionné.

**États du nœud** (calques de fond par état) :

| État | Fond | Ajout |
|---|---|---|
| `available` / `hover` | `tech_skills_tab_active` (+ `tech_skills_tab_hover`, invisible hors survol) | — |
| `locked` | `tech_skills_tab_active` + `tech_skills_tab_inactive` | `padlock.png` (32×40) |
| `locked_rank` | idem `locked` | `skill_locked_rank.png` (135×72) |
| `researching` | `tech_skills_tab_selected` (+ `_selected_hover`) | `icon_currently_researching.png` |
| `complete` / `complete_hover` / `maxed` | `tech_skills_tab_selected` (+ `_selected_hover`) | `icon_check_green.png` |
| `locked_upgrade_rank` | `tech_skills_tab_selected` | `skill_upgrade_locked_chains.png` |
| `query_matched` (recherche) | `tech_skills_tab_selected` | `tech_tree_slot_search_highlight.png` (222×96) |

Les thèmes de couleur du jeu ont leurs propres `tech_skills_tab_*` dans `img/techui/skins/wh3_main_theme_*/`.

**Liens entre nœuds.** Les liens sont faits de traits de parchemin étirés :
- horizontaux : `template_branch_horizontal`, hauteur 13, `parchment_divider_length.png` (52×13), marges `0,15,0,1`, longueur 47 ou 117 px selon le gabarit ;
- verticaux : `template_branch_vertical`, largeur 13, `parchment_divider_height.png` (13×52), marges `1,0,15,0` ;
- extrémités : `template_branch_end`, `parchment_divider_arrow_end.png` (15×13) tourné de 0, ±90° ou 180° selon le côté (états `left/right/top/bottom_active|inactive`).

L'état **inactif** est le même trait teinté **#FFFFFF96** (blanc à environ 59 % d'opacité). Sur un lien, `required_technologies_number` avec `icon_check` affiche le nombre de prérequis restants. Dans `technology_node_links`, `parent_link_position` et `child_link_position` (1 à 4) donnent le côté d'accroche ; les décalages et `initial_descent_tiers` donnent le coude.

**Groupes et modules.** `module_template` (314×336) encadre un groupe de nœuds avec `parchment_divider.png` en 9 tranches (marges `30,30,15,30`). Son bandeau `status_bar` (284×24, `tech_module_civic_header` ou `tech_module_military_header`) a les états civic/military × active/complete/inactive/locked, avec le coin `corner_module` (`tech_module_corner_civic|military`). Les bâtiments requis utilisent `template_building_background`, avec `tree_group_frame.png` (250×160, marges `30,30,15,30`, inactif teinté #FFFFFF96) et un filigrane `group_image` (`tech_watermark_*.png`, 195×617). Les groupes de `technology_ui_groups` ont une couleur (`colour_hex`) et parfois une image de fond.

**Barre d'information** (`info_holder`) : taux de recherche `label_research_rate` 194×34 (`icon_banner.png` + `icon_tech.png` 44×44), trésor `dy_treasury` (`icon_treasury.png`), ressources communes `template_pooled_resource`.

**Polices** (définies dans `ui_ref/layouts/fontcategories.xml`). Les fichiers de police ne sont pas dans l'extraction.

| Usage | Police | Taille |
|---|---|---|
| Titre de la fenêtre | `la_gioconda_uppercase` | 18 |
| Nom de technologie | `brand_header` | 16 |
| Titre de module, nom de bâtiment | `brand_header` | 14 |
| Autres titres | `brand_header` | 18 |
| Infobulle, description | `georgia_italic` | 12 |

La couleur de texte est partout **#FFF8D7**.

Couleurs relevées dans les layouts :
- `#FFF8D7` texte ;
- `#FFFFFF96` lien ou cadre inactif ;
- `#FF0000` technologie requise ;
- `#FFB900` flèche de sélection ;
- `#F33BFF` (4 fois, surbrillance de recherche) ;
- `#FFFFFF32` dégradé de survol ;
- `#000000B9` voile.

## Infobulle d'une technologie (`tech_tooltip_context.twui.xml`, 340 px de large)

De haut en bas :
1. titre (`dy_title`, 340×30) ;
2. effets actuels (`tx_current_fx`) ;
3. coût requis (`required_cost_text`), avec le détail dans `tooltip_technology_cost_breakdown.twui.xml` ;
4. désactivée par une autre technologie (`disabled_by_tech`) ;
5. bâtiments requis (`required_buildings`) ;
6. technologies parentes requises (`required_parents_technologies`) et technologies supplémentaires requises (`required_additional_technologies`), chacune avec un en-tête `dy_header` 340×22 ;
7. raison d'un verrou scripté (`script_locked_reason`) ;
8. description (`description_window`, `georgia_italic` 12) ;
9. objets accordés (`ancillaries_list`) ;
10. **liste des effets** (`effects_list`, une ligne = une icône + un texte) ;
11. traits ;
12. initiatives améliorées ;
13. traits de personnage ;
14. cartes des unités débloquées (`dy_unit_card_header` + `unit_card_list`) ;
15. barre de progression (`stick_progress_bar` : `completed_comp` / `in_progress_comp`).

Le cadre de l'infobulle est `tooltip_frame.png` (256×256, 9 tranches).

## Onglets

Quand une race a plusieurs arbres, chaque onglet a une image `img/techui/skins/default/tech_tree_tab_<onglet>.png` (60×60). Le nom de ce fichier est construit par le script du jeu à partir de la clé de l'onglet. Le fond d'onglet des Nains du Chaos est `tech_tree_chd_tab_bg.png` (151×514).

Les nœuds sont rattachés à un onglet par `technology_ui_tabs_to_technology_nodes_junctions` (969 liens) ; les races sans onglet n'ont qu'un arbre. Le nom affiché vient de la localisation `technology_ui_tabs__.loc` (anglais du dump).

| clé de l'onglet | ordre | tier_offset | nom (EN) | nœuds | image |
|---|---|---|---|---|---|
| chd_military | 0 | 0 | Military | 29 | img/techui/skins/default/tech_tree_tab_chd_military.png |
| chd_sorcery | 1 | 10 | Sorcery | 23 | img/techui/skins/default/tech_tree_tab_chd_sorcery.png |
| chd_industry | 2 | 20 | Industry | 24 | img/techui/skins/default/tech_tree_tab_chd_industry.png |
| cth_battle | 0 | 0 | Military | 37 | img/techui/skins/default/tech_tree_tab_cth_battle.png |
| cth_campaign | 1 | 10 | Provinces | 37 | img/techui/skins/default/tech_tree_tab_cth_campaign.png |
| dwf_civ | 0 | 0 | Guilds | 29 | img/techui/skins/default/tech_tree_tab_dwf_civ.png |
| dwf_mil | 1 | 10 | Clans | 39 | img/techui/skins/default/tech_tree_tab_dwf_mil.png |
| hef_military | 0 | 0 | The Hosts | 100 | img/techui/skins/default/tech_tree_tab_hef_military.png |
| hef_campaign | 1 | 10 | The Realms | 48 | img/techui/skins/default/tech_tree_tab_hef_campaign.png |
| hef_navy | 2 | 20 | Sea Patrol | 11 | img/techui/skins/default/tech_tree_tab_hef_navy.png |
| kho_campaign | 0 | 0 | Pillars | 36 | img/techui/skins/default/tech_tree_tab_kho_campaign.png |
| kho_battle | 1 | 10 | Armaments | 26 | img/techui/skins/default/tech_tree_tab_kho_battle.png |
| ksl_the_land | 0 | 0 | The Land | 25 | img/techui/skins/default/tech_tree_tab_ksl_the_land.png |
| ksl_people | 1 | 10 | The People | 22 | img/techui/skins/default/tech_tree_tab_ksl_people.png |
| ksl_the_state | 2 | 20 | The State | 31 | img/techui/skins/default/tech_tree_tab_ksl_the_state.png |
| lzd_the_plan | 0 | 0 | The Great Plan | 34 | img/techui/skins/default/tech_tree_tab_lzd_the_plan.png |
| lzd_cold_blooded | 1 | 20 | Cold Blooded | 30 | img/techui/skins/default/tech_tree_tab_lzd_cold_blooded.png |
| nor_mil | 100 | 0 | War Customs | 28 | img/techui/skins/default/tech_tree_tab_nor_mil.png |
| nor_cam | 101 | 12 | Tribal Strength | 36 | img/techui/skins/default/tech_tree_tab_nor_cam.png |
| nor_world | 102 | 25 | Conquests | 23 | img/techui/skins/default/tech_tree_tab_nor_world.png |
| nur_growth | 0 | 0 | Faction | 28 | img/techui/skins/default/tech_tree_tab_nur_growth.png |
| nur_decay | 1 | 10 | Military | 22 | img/techui/skins/default/tech_tree_tab_nur_decay.png |
| ogr_tribes | 0 | 0 | Tribes | 28 | img/techui/skins/default/tech_tree_tab_ogr_tribes.png |
| ogr_hordes | 1 | 20 | Hordes | 28 | img/techui/skins/default/tech_tree_tab_ogr_hordes.png |
| sla_campaign | 0 | 0 | Sensations | 48 | img/techui/skins/default/tech_tree_tab_sla_campaign.png |
| sla_battle | 1 | 20 | Disciples | 29 | img/techui/skins/default/tech_tree_tab_sla_battle.png |
| vmp_vampires | 1 | 0 | Vampirism | 33 | img/techui/skins/default/tech_tree_tab_vmp_vampires.png |
| vmp_necromancers | 2 | 20 | Necromancy | 30 | img/techui/skins/default/tech_tree_tab_vmp_necromancers.png |
| vmp_units | 3 | 40 | The Dead | 34 | img/techui/skins/default/tech_tree_tab_vmp_units.png |
| vmp_neferata | 4 | 60 | Web of Power | 21 | img/techui/skins/default/tech_tree_tab_vmp_neferata.png |

## Ensembles de nœuds par race (`technology_node_sets`)

Couleur `colour_hex` de chaque arbre et nombre de nœuds :

| ensemble | race / sous-culture | couleur | nœuds |
|---|---|---|---|
| brt_mil | wh_main_brt_bretonnia | #FFB62F | 75 |
| bst_mil_rework | wh_dlc03_bst_beastmen | #FFB62F | 28 |
| chd_mil | wh3_dlc23_chd_chaos_dwarfs | #FFFFFF | 78 |
| chs_mil | wh_main_chs_chaos | #FFB62F | 48 |
| chs_mil_azazel | wh_main_chs_chaos | #FFFFFF | 33 |
| chs_mil_belakor | wh_main_chs_chaos | #FFFFFF | 47 |
| chs_mil_festus | wh_main_chs_chaos | #FFFFFF | 33 |
| chs_mil_glottkin | wh_main_chs_chaos | #FFFFFF | 33 |
| chs_mil_sigvald | wh_main_chs_chaos | #FFFFFF | 33 |
| chs_mil_valkia | wh_main_chs_chaos | #FFFFFF | 33 |
| chs_mil_vilitch | wh_main_chs_chaos | #FFFFFF | 33 |
| cst_mil | wh2_dlc11_cst_vampire_coast | #B3B3CC | 48 |
| cth_mil | wh3_main_cth_cathay | #FFB62F | 74 |
| def_mil | wh2_main_def_dark_elves | #D200FF | 54 |
| dwf_mil | wh_main_dwf_dwarfs | #FFB62F | 68 |
| emp_civ_reworkd | wh_main_emp_empire | #FFB62F | 89 |
| emp_wulfhart | wh_main_emp_empire | #FFB62F | 42 |
| grn_new | wh_main_grn_greenskins | #FFB62F | 52 |
| hef_mil | wh2_main_hef_high_elves | #4BBEFF | 159 |
| kho_mil | wh3_main_kho_khorne | #FFFFFF | 62 |
| ksl_mil | wh3_main_ksl_kislev | #FFB62F | 78 |
| ksl_mil_pro | wh3_main_pro_ksl_kislev | #FFB62F | 22 |
| lzd_mil | wh2_main_lzd_lizardmen | #FF8C00 | 64 |
| lzd_nakai | wh2_main_lzd_lizardmen | #FF8C00 | 44 |
| nag_tech | wh3_dlc29_nag_undead_legions | #48D1CC | 0 |
| nor_mil | wh_dlc08_nor_norsca | #FFB62F | 87 |
| nur_mil | wh3_main_nur_nurgle | #FFFFFF | 50 |
| ogr_mil | wh3_main_ogr_ogre_kingdoms | #FFB62F | 56 |
| rogue_mil | wh2_main_rogue | #FFFFFF | 0 |
| skv_mil | wh2_main_skv_skaven | #82D400 | 60 |
| sla_mil | wh3_main_sla_slaanesh | #FFFFFF | 77 |
| tmb_mil | wh2_dlc09_tmb_tomb_kings | #FFB62F | 74 |
| tze_mil | wh3_main_tze_tzeentch | #FFFFFF | 45 |
| tze_the_changeling | wh3_main_tze_tzeentch | #FFFFFF | 69 |
| vmp_mil | wh_main_vmp_vampire_counts | #FFB62F | 118 |
| wef_civ | wh_dlc05_wef_wood_elves | #FFB62F | 35 |

## Groupes d'interface (`technology_ui_groups`, 139 groupes)

Couleur et image de fond optionnelle (`technology_ui_groups_to_technology_nodes_junctions` donne les nœuds des coins du cadre) :

| groupe | couleur | image de fond |
|---|---|---|
| brt_chivalry | #AF4B7D | — |
| brt_heraldry | #AF4B7D | — |
| chs_kho | #FF0000 | — |
| chs_nur | #00FF00 | — |
| chs_sla | #006464 | — |
| chs_tze | #0000FF | — |
| cst_1 | #AF4B7D | — |
| cst_2 | #AF4B7D | — |
| cst_3 | #AF4B7D | — |
| cst_5 | #AF4B7D | — |
| emp_aca | #AF96FA | — |
| emp_aca_wulfhart | #AF96FA | — |
| emp_art | #AF6464 | — |
| emp_cav | #AF6464 | — |
| emp_cav_wulfhart | #AF6464 | — |
| emp_com | #AF6464 | — |
| emp_dip | #AF5028 | — |
| emp_dip_wulfhart | #AF5028 | — |
| emp_eco | #AF96FA | — |
| emp_eco_wulfhart | #AF96FA | — |
| emp_enemies | #AF6464 | — |
| emp_machines | #AF6464 | — |
| emp_machines_wulfhart | #AF6464 | — |
| emp_mil | #AF6464 | — |
| emp_mil_wulfhart | #AF6464 | — |
| emp_missile_wulfhart | #AF6464 | — |
| emp_missiles | #AF6464 | — |
| emp_state_troops_boris | #AF6464 | — |
| emp_state_troops_elspeth | #AF6464 | — |
| emp_state_troops_gelt | #AF6464 | — |
| emp_state_troops_volkmar | #AF6464 | — |
| emp_unique | #AF5028 | — |
| emp_unique_boris | #2850AF | — |
| emp_unique_elspeth | #AF6464 | — |
| emp_unique_gelt | #AF6464 | — |
| emp_unique_volkmar | #AF5028 | — |
| emp_unique_wulfhart | #AF5028 | — |
| grn_scrap | #AFAFAF | — |
| hef_0 | #AF6464 | — |
| hef_0_tyrion | #AF6464 | — |
| hef_1 | #AF3296 | — |
| hef_10 | #AF3232 | — |
| hef_2 | #AF4B7D | — |
| hef_3 | #AF1E8C | — |
| hef_4 | #AF9632 | — |
| hef_5 | #AF5028 | — |
| hef_6 | #AFC8C8 | — |
| hef_7 | #AFFA32 | — |
| hef_8 | #AF96FA | — |
| hef_9 | #AF64C8 | — |
| hef_aislinn_0 | #AF6464 | — |
| hef_aislinn_1 | #AF3296 | — |
| hef_aislinn_10 | #AF3232 | — |
| hef_aislinn_11 | #AF0A14 | — |
| hef_aislinn_2 | #AF4B7D | — |
| hef_aislinn_3 | #AF1E8C | — |
| hef_aislinn_4 | #AF9632 | — |
| hef_aislinn_5 | #AF5028 | — |
| hef_aislinn_6 | #AFC8C8 | — |
| hef_aislinn_7 | #AFFA32 | — |
| hef_aislinn_8 | #AF96FA | — |
| hef_aislinn_9 | #AF64C8 | — |
| kho_1 | #FF0000 | — |
| kho_2 | #FF0000 | — |
| kho_3 | #FF0000 | — |
| kho_4 | #FF0000 | — |
| kho_5 | #FF0000 | — |
| kho_8 | #FF0000 | — |
| ksl_1_ostankya | #FF0000 | — |
| ksl_1_prologue | #AF96FA | — |
| ksl_2_ostankya | #FF0000 | — |
| ksl_2_prologue | #AF96FA | — |
| ksl_3_prologue | #AF96FA | — |
| ksl_9_ostankya | #FF0000 | — |
| ksl_cultural | #FF0000 | — |
| ksl_governance | #FF0000 | — |
| ksl_ice_court | #FF0000 | — |
| ksl_land | #FF0000 | — |
| ksl_military | #FF0000 | — |
| ksl_orthodoxy | #FF0000 | — |
| ksl_ostankya_unique | #AF96FA | — |
| lzd_agents | #AF96FA | — |
| lzd_beasts | #AF96FA | — |
| lzd_cavalry | #FFFFFF | — |
| lzd_creation | #AF96FA | — |
| lzd_guardians | #AF96FA | — |
| lzd_nakai_beasts | #FFFFFF | — |
| lzd_nakai_cavalry | #FFFFFF | — |
| lzd_nakai_expansion | #FFFFFF | — |
| lzd_nakai_guardians | #FFFFFF | — |
| lzd_nakai_skinks_saurus | #FFFFFF | — |
| lzd_nakai_war | #FFFFFF | — |
| lzd_order | #AF96FA | — |
| lzd_saurus | #AF96FA | — |
| lzd_skinks | #AF96FA | — |
| lzd_spawning | #AF96FA | — |
| lzd_war | #AF96FA | — |
| nor_chaos | #969696 | — |
| nor_east | #969696 | — |
| nor_middle | #969696 | — |
| nor_south | #969696 | — |
| nor_west | #969696 | — |
| sla_1 | #FF0000 | — |
| sla_2 | #FF0000 | — |
| sla_3 | #FF0000 | — |
| sla_4 | #FF0000 | — |
| sla_5 | #FF0000 | — |
| sla_6 | #FF0000 | — |
| sla_6_dechala | #FF0000 | — |
| sla_6_masque | #FF0000 | — |
| sla_7 | #FF0000 | — |
| the_changeling_army_buffs | #1919AF | — |
| the_changeling_changing_of_the_ways | #1919AF | — |
| the_changeling_cultists_ie | #1919AF | — |
| the_changeling_cultists_roc | #1919AF | — |
| the_changeling_rifts_ie | #1919AF | — |
| the_changeling_rifts_roc | #1919AF | — |
| the_changeling_unit_buffs | #1919AF | — |
| the_changeling_winds_of_magic | #1919AF | — |
| tmb_1 | #AF6464 | tech_watermark_dynasty_1.png |
| tmb_2 | #AF3296 | tech_watermark_dynasty_2.png |
| tmb_3 | #AF4B7D | tech_watermark_dynasty_3.png |
| tmb_4 | #AF1E8C | tech_watermark_dynasty_4.png |
| tmb_5 | #AF9632 | tech_watermark_dynasty_5.png |
| tmb_6 | #AF5028 | tech_watermark_dynasty_6.png |
| tmb_7 | #AF6464 | tech_watermark_dynasty_7.png |
| wh3_dlc27_bundle_sla_decadence_1 | #AF00AF | — |
| wh3_dlc27_bundle_sla_decadence_2 | #AF00AF | — |
| wh3_dlc27_bundle_sla_decadence_3 | #AF00AF | — |
| wh3_dlc27_bundle_sla_decadence_4 | #AF00AF | — |
| wh3_dlc27_bundle_sla_decadence_5 | #AF00AF | — |
| wh3_dlc29_nef_covens | #FF0000 | — |
| wh3_dlc29_nef_handmaidens | #FF0000 | — |
| wh3_dlc29_nef_high_mistress | #FF0000 | — |
| wh3_main_vmp_corpses | #00FF00 | — |
| wh3_main_vmp_dead_rise | #FF9696 | — |
| wh3_main_vmp_units_1 | #7EA07A | — |
| wh3_main_vmp_units_2 | #A020F0 | — |
| wh3_main_vmp_vampire | #FF0000 | — |

## Couverture des icônes

**1749 clés sur 1751** (clés distinctes de `technology_nodes.technology_key`) ont une icône dans `img/tech/` : 586 par leur nom exact, 1163 via `technologies.icon_name` (le fichier du jeu porte le nom de l'icône, copié ici sous le nom de la clé). Aucune autre variante (taille, minspec) n'existe dans `ui/` : `img/tech/_alt/` n'a pas été créé.

Sans icône (2) :
- `wh3_dlc23_tech_chd_second_carriage_hidden` (icon_name : `.`)
- `wh3_dlc23_tech_chd_third_carriage_hidden` (icon_name : `.`)

## Introuvable dans l'extraction

- `skins/default/tech_module_frame.png`, `tech_module_civic_header.png`, `tech_module_military_header.png`, `tech_module_corner_civic.png`, `tech_module_corner_military.png` : référencés par `module_template`, `status_bar` et `corner_module`, mais absents de `ui/`. Ce sont probablement des restes d'un ancien layout de Warhammer II.
- `skins/default/icon_tick.png`, `construction_positive.png`, `parchment_end_shadow.png` : référencés mais absents.
- Fichiers de police (`brand_header`, `la_gioconda`, `georgia_italic`) : seul `fontcategories.xml` est présent.
- Pas de grille (pas entre colonnes et lignes) dans les fichiers : elle est calculée par le code, voir l'estimation plus haut.
- Pas de barre de progression de recherche dédiée à la fenêtre : la progression n'apparaît que dans l'infobulle (`stick_progress_bar`) et via `icon_currently_researching`.
- Le seul dossier de `ui/` au nom technologique est `campaign ui/technologies`. Les fichiers liés se trouvent dans `skins/*/` (`tech_*`, `tree_group_frame`, `tech_watermark_*`), `campaign ui/effect_bundles` (`technology.png`, `emp_research.png`) et `campaign ui/message_icons` (`event_technology_*`). `skins/default/dlc29_nag_black_pyramid/` (nœuds `icon_node_*`) relève de la Pyramide noire de Nagash, pas de l'arbre technologique : non copié.

## Habillage copié (origine dans `ui/` → dépôt, dimensions)

| origine | dépôt | dimensions | raison |
|---|---|---|---|
| `battle ui/ability_icons/icon_spell_augment.png` | `img/techui/battle_ui/ability_icons/icon_spell_augment.png` | 32×32 | layout : technology_panel |
| `campaign ui/effect_bundles/emp_research.png` | `img/techui/campaign_ui/effect_bundles/emp_research.png` | 24×24 | icône de recherche / coût |
| `campaign ui/effect_bundles/resource_gemstones.png` | `img/techui/campaign_ui/effect_bundles/resource_gemstones.png` | 24×24 | layout : technology_panel |
| `campaign ui/effect_bundles/technology.png` | `img/techui/campaign_ui/effect_bundles/technology.png` | 24×24 | icône de recherche / coût |
| `campaign ui/message_icons/event_technology_negative.png` | `img/techui/campaign_ui/message_icons/event_technology_negative.png` | 55×55 | icône de recherche / coût |
| `campaign ui/message_icons/event_technology_neutral.png` | `img/techui/campaign_ui/message_icons/event_technology_neutral.png` | 55×55 | icône de recherche / coût |
| `campaign ui/message_icons/event_technology_positive.png` | `img/techui/campaign_ui/message_icons/event_technology_positive.png` | 55×55 | icône de recherche / coût |
| `campaign ui/technologies/placeholder_tech.png` | `img/techui/campaign_ui/technologies/placeholder_tech.png` | 72×72 | layout : technology_panel (icône par défaut) |
| `effects/textures/mission_complete_title_heat_mask.dds` | `img/techui/effects/textures/mission_complete_title_heat_mask.png` | 600×140 | layout : technology_panel |
| `skins/daemon/tech_tree_bg.png` | `img/techui/skins/daemon/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/daemon/tech_tree_bg_front.png` | `img/techui/skins/daemon/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/daemon/tech_tree_bg_mid.png` | `img/techui/skins/daemon/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/default/army.png` | `img/techui/skins/default/army.png` | 24×24 | layout : tech_tooltip_context |
| `skins/default/arrow.png` | `img/techui/skins/default/arrow.png` | 32×32 | layout : technology_panel |
| `skins/default/button_round_medium_active.png` | `img/techui/skins/default/button_round_medium_active.png` | 56×56 | layout : technology_panel |
| `skins/default/button_round_medium_hover.png` | `img/techui/skins/default/button_round_medium_hover.png` | 56×56 | layout : technology_panel |
| `skins/default/button_round_medium_inactive.png` | `img/techui/skins/default/button_round_medium_inactive.png` | 56×56 | layout : technology_panel |
| `skins/default/button_round_medium_pressed.png` | `img/techui/skins/default/button_round_medium_pressed.png` | 56×56 | layout : technology_panel |
| `skins/default/button_round_medium_underlay.png` | `img/techui/skins/default/button_round_medium_underlay.png` | 56×56 | layout : technology_panel |
| `skins/default/button_round_small_active.png` | `img/techui/skins/default/button_round_small_active.png` | 38×38 | layout : technology_panel |
| `skins/default/button_round_small_hover.png` | `img/techui/skins/default/button_round_small_hover.png` | 38×38 | layout : technology_panel |
| `skins/default/button_round_small_inactive.png` | `img/techui/skins/default/button_round_small_inactive.png` | 38×38 | layout : technology_panel |
| `skins/default/button_round_small_pressed.png` | `img/techui/skins/default/button_round_small_pressed.png` | 38×38 | layout : technology_panel |
| `skins/default/button_round_small_underlay.png` | `img/techui/skins/default/button_round_small_underlay.png` | 38×38 | layout : technology_panel |
| `skins/default/dlc23_chd_hell_forge/button_square_extra_large_active.png` | `img/techui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_active.png` | 122×82 | layout : technology_panel |
| `skins/default/dlc23_chd_hell_forge/button_square_extra_large_hover.png` | `img/techui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_hover.png` | 122×82 | layout : technology_panel |
| `skins/default/dlc23_chd_hell_forge/button_square_extra_large_inactive.png` | `img/techui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_inactive.png` | 122×82 | layout : technology_panel |
| `skins/default/dlc23_chd_hell_forge/button_square_extra_large_pressed.png` | `img/techui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_pressed.png` | 122×82 | layout : technology_panel |
| `skins/default/dlc23_chd_hell_forge/button_square_extra_large_selected.png` | `img/techui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_selected.png` | 122×82 | layout : technology_panel |
| `skins/default/dlc23_chd_hell_forge/button_square_extra_large_selected_hover.png` | `img/techui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_selected_hover.png` | 122×82 | layout : technology_panel |
| `skins/default/dlc23_chd_hell_forge/button_square_extra_large_selected_inactive.png` | `img/techui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_selected_inactive.png` | 122×82 | layout : technology_panel |
| `skins/default/dlc23_chd_hell_forge/button_square_extra_large_selected_pressed.png` | `img/techui/skins/default/dlc23_chd_hell_forge/button_square_extra_large_selected_pressed.png` | 122×82 | layout : technology_panel |
| `skins/default/icon_amber.png` | `img/techui/skins/default/icon_amber.png` | 26×26 | layout : technology_panel |
| `skins/default/icon_banner.png` | `img/techui/skins/default/icon_banner.png` | 126×34 | layout : technology_panel |
| `skins/default/icon_banner_bg.png` | `img/techui/skins/default/icon_banner_bg.png` | 127×29 | layout : technology_panel |
| `skins/default/icon_bonus_objective_1.png` | `img/techui/skins/default/icon_bonus_objective_1.png` | 55×55 | layout : technology_panel |
| `skins/default/icon_bonus_objective_2.png` | `img/techui/skins/default/icon_bonus_objective_2.png` | 55×55 | layout : technology_panel |
| `skins/default/icon_bonus_objective_3.png` | `img/techui/skins/default/icon_bonus_objective_3.png` | 55×55 | layout : technology_panel |
| `skins/default/icon_bonus_objective_4.png` | `img/techui/skins/default/icon_bonus_objective_4.png` | 55×55 | layout : technology_panel |
| `skins/default/icon_check.png` | `img/techui/skins/default/icon_check.png` | 56×56 | layout : technology_panel |
| `skins/default/icon_check_green.png` | `img/techui/skins/default/icon_check_green.png` | 31×28 | layout : technology_panel |
| `skins/default/icon_cross_small.png` | `img/techui/skins/default/icon_cross_small.png` | 38×38 | layout : technology_panel |
| `skins/default/icon_currently_researching.png` | `img/techui/skins/default/icon_currently_researching.png` | 26×26 | layout : technology_panel |
| `skins/default/icon_food.png` | `img/techui/skins/default/icon_food.png` | 26×26 | icône de recherche / coût |
| `skins/default/icon_marker_settlement.png` | `img/techui/skins/default/icon_marker_settlement.png` | 24×24 | layout : technology_panel |
| `skins/default/icon_province_details.png` | `img/techui/skins/default/icon_province_details.png` | 63×63 | layout : technology_panel |
| `skins/default/icon_question_mark.png` | `img/techui/skins/default/icon_question_mark.png` | 38×38 | layout : technology_panel |
| `skins/default/icon_tech.png` | `img/techui/skins/default/icon_tech.png` | 55×55 | layout : technology_panel |
| `skins/default/icon_technology_required.png` | `img/techui/skins/default/icon_technology_required.png` | 24×24 | layout : technology_panel |
| `skins/default/icon_treasury.png` | `img/techui/skins/default/icon_treasury.png` | 26×26 | layout : technology_panel |
| `skins/default/icon_turns_counter.png` | `img/techui/skins/default/icon_turns_counter.png` | 22×32 | icône de recherche / coût |
| `skins/default/icon_turns_counter_text.png` | `img/techui/skins/default/icon_turns_counter_text.png` | 32×32 | icône de recherche / coût |
| `skins/default/icon_yang.png` | `img/techui/skins/default/icon_yang.png` | 26×26 | layout : technology_panel |
| `skins/default/icon_yin.png` | `img/techui/skins/default/icon_yin.png` | 26×26 | layout : technology_panel |
| `skins/default/mask_line_smoke.png` | `img/techui/skins/default/mask_line_smoke.png` | 400×71 | layout : technology_panel |
| `skins/default/padlock.png` | `img/techui/skins/default/padlock.png` | 32×40 | layout : technology_panel |
| `skins/default/panel_back_border.png` | `img/techui/skins/default/panel_back_border.png` | 256×256 | layout : technology_panel |
| `skins/default/panel_search_bar.png` | `img/techui/skins/default/panel_search_bar.png` | 450×66 | layout : technology_panel |
| `skins/default/panel_subtitle.png` | `img/techui/skins/default/panel_subtitle.png` | 320×52 | layout : technology_panel |
| `skins/default/panel_title_large.png` | `img/techui/skins/default/panel_title_large.png` | 769×69 | layout : technology_panel |
| `skins/default/parchment_divider.png` | `img/techui/skins/default/parchment_divider.png` | 256×256 | layout : technology_panel |
| `skins/default/parchment_divider_arrow_end.png` | `img/techui/skins/default/parchment_divider_arrow_end.png` | 15×13 | layout : technology_panel |
| `skins/default/parchment_divider_height.png` | `img/techui/skins/default/parchment_divider_height.png` | 13×52 | layout : technology_panel |
| `skins/default/parchment_divider_length.png` | `img/techui/skins/default/parchment_divider_length.png` | 52×13 | layout : technology_panel |
| `skins/default/parchment_row_hover_underline.png` | `img/techui/skins/default/parchment_row_hover_underline.png` | 233×31 | layout : technology_panel |
| `skins/default/parchment_texture.png` | `img/techui/skins/default/parchment_texture.png` | 256×256 | layout : technology_panel |
| `skins/default/parchment_texture_row_selected_hover.png` | `img/techui/skins/default/parchment_texture_row_selected_hover.png` | 233×31 | layout : technology_panel |
| `skins/default/particle_star.png` | `img/techui/skins/default/particle_star.png` | 20×20 | layout : technology_panel |
| `skins/default/particle_star_inner.png` | `img/techui/skins/default/particle_star_inner.png` | 20×20 | layout : technology_panel |
| `skins/default/porthole_back.png` | `img/techui/skins/default/porthole_back.png` | 193×193 | layout : technology_panel |
| `skins/default/red_text_banner_shadow.png` | `img/techui/skins/default/red_text_banner_shadow.png` | 50×29 | layout : technology_panel |
| `skins/default/reward_flyer.png` | `img/techui/skins/default/reward_flyer.png` | 299×46 | layout : technology_panel |
| `skins/default/selectable_non_button_hover_gradient.png` | `img/techui/skins/default/selectable_non_button_hover_gradient.png` | 254×100 | layout : tech_tooltip_context |
| `skins/default/skill_locked_rank.png` | `img/techui/skins/default/skill_locked_rank.png` | 135×72 | layout : technology_panel |
| `skins/default/skill_upgrade_locked_chains.png` | `img/techui/skins/default/skill_upgrade_locked_chains.png` | 57×58 | layout : technology_panel |
| `skins/default/skills_tab_ornament.png` | `img/techui/skins/default/skills_tab_ornament.png` | 220×67 | layout : technology_panel |
| `skins/default/slider_horizontal_handle.png` | `img/techui/skins/default/slider_horizontal_handle.png` | 96×18 | layout : technology_panel |
| `skins/default/slider_horizontal_handle_underlay.png` | `img/techui/skins/default/slider_horizontal_handle_underlay.png` | 96×18 | layout : technology_panel |
| `skins/default/slider_horizontal_left.png` | `img/techui/skins/default/slider_horizontal_left.png` | 36×20 | layout : technology_panel |
| `skins/default/slider_horizontal_left_active.png` | `img/techui/skins/default/slider_horizontal_left_active.png` | 22×15 | layout : technology_panel |
| `skins/default/slider_horizontal_left_hover.png` | `img/techui/skins/default/slider_horizontal_left_hover.png` | 22×15 | layout : technology_panel |
| `skins/default/slider_horizontal_left_pressed.png` | `img/techui/skins/default/slider_horizontal_left_pressed.png` | 22×15 | layout : technology_panel |
| `skins/default/slider_horizontal_mid.png` | `img/techui/skins/default/slider_horizontal_mid.png` | 215×6 | layout : technology_panel |
| `skins/default/slider_horizontal_right.png` | `img/techui/skins/default/slider_horizontal_right.png` | 37×19 | layout : technology_panel |
| `skins/default/slider_horizontal_right_active.png` | `img/techui/skins/default/slider_horizontal_right_active.png` | 22×15 | layout : technology_panel |
| `skins/default/slider_horizontal_right_hover.png` | `img/techui/skins/default/slider_horizontal_right_hover.png` | 22×15 | layout : technology_panel |
| `skins/default/slider_horizontal_right_pressed.png` | `img/techui/skins/default/slider_horizontal_right_pressed.png` | 22×15 | layout : technology_panel |
| `skins/default/spell_dial_grudges_display.png` | `img/techui/skins/default/spell_dial_grudges_display.png` | 42×41 | layout : technology_panel |
| `skins/default/sticky_bar_fill.png` | `img/techui/skins/default/sticky_bar_fill.png` | 200×1 | layout : tech_tooltip_context |
| `skins/default/tech_frame_base_small_icons.png` | `img/techui/skins/default/tech_frame_base_small_icons.png` | 72×72 | layout : technology_panel |
| `skins/default/tech_frame_wh3.png` | `img/techui/skins/default/tech_frame_wh3.png` | 72×72 | famille de l'arbre (tous skins) |
| `skins/default/tech_skills_tab_active.png` | `img/techui/skins/default/tech_skills_tab_active.png` | 185×67 | layout : technology_panel |
| `skins/default/tech_skills_tab_hover.png` | `img/techui/skins/default/tech_skills_tab_hover.png` | 185×67 | layout : technology_panel |
| `skins/default/tech_skills_tab_inactive.png` | `img/techui/skins/default/tech_skills_tab_inactive.png` | 185×67 | layout : technology_panel |
| `skins/default/tech_skills_tab_selected.png` | `img/techui/skins/default/tech_skills_tab_selected.png` | 185×67 | layout : technology_panel |
| `skins/default/tech_skills_tab_selected_hover.png` | `img/techui/skins/default/tech_skills_tab_selected_hover.png` | 185×67 | layout : technology_panel |
| `skins/default/tech_tree_bg.png` | `img/techui/skins/default/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_bg_front.png` | `img/techui/skins/default/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_bg_mid.png` | `img/techui/skins/default/tech_tree_bg_mid.png` | 2800×943 | layout : technology_panel |
| `skins/default/tech_tree_chd_tab_bg.png` | `img/techui/skins/default/tech_tree_chd_tab_bg.png` | 151×514 | layout : technology_panel |
| `skins/default/tech_tree_chd_tab_chain.png` | `img/techui/skins/default/tech_tree_chd_tab_chain.png` | 25×622 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_slot_search_highlight.png` | `img/techui/skins/default/tech_tree_slot_search_highlight.png` | 222×96 | layout : technology_panel |
| `skins/default/tech_tree_tab_chd_industry.png` | `img/techui/skins/default/tech_tree_tab_chd_industry.png` | 60×60 | layout : technology_panel |
| `skins/default/tech_tree_tab_chd_military.png` | `img/techui/skins/default/tech_tree_tab_chd_military.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_chd_sorcery.png` | `img/techui/skins/default/tech_tree_tab_chd_sorcery.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_cth_battle.png` | `img/techui/skins/default/tech_tree_tab_cth_battle.png` | 84×84 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_cth_campaign.png` | `img/techui/skins/default/tech_tree_tab_cth_campaign.png` | 84×84 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_dwf_civ.png` | `img/techui/skins/default/tech_tree_tab_dwf_civ.png` | 72×72 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_dwf_mil.png` | `img/techui/skins/default/tech_tree_tab_dwf_mil.png` | 72×72 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_hef_campaign.png` | `img/techui/skins/default/tech_tree_tab_hef_campaign.png` | 72×72 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_hef_military.png` | `img/techui/skins/default/tech_tree_tab_hef_military.png` | 72×72 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_hef_navy.png` | `img/techui/skins/default/tech_tree_tab_hef_navy.png` | 72×72 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_kho_battle.png` | `img/techui/skins/default/tech_tree_tab_kho_battle.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_kho_blood_hosts.png` | `img/techui/skins/default/tech_tree_tab_kho_blood_hosts.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_kho_campaign.png` | `img/techui/skins/default/tech_tree_tab_kho_campaign.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_ksl_people.png` | `img/techui/skins/default/tech_tree_tab_ksl_people.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_ksl_the_land.png` | `img/techui/skins/default/tech_tree_tab_ksl_the_land.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_ksl_the_state.png` | `img/techui/skins/default/tech_tree_tab_ksl_the_state.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_lzd_cold_blooded.png` | `img/techui/skins/default/tech_tree_tab_lzd_cold_blooded.png` | 84×84 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_lzd_the_plan.png` | `img/techui/skins/default/tech_tree_tab_lzd_the_plan.png` | 84×84 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_nag_command.png` | `img/techui/skins/default/tech_tree_tab_nag_command.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_nag_shyish.png` | `img/techui/skins/default/tech_tree_tab_nag_shyish.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_nag_war.png` | `img/techui/skins/default/tech_tree_tab_nag_war.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_nor_cam.png` | `img/techui/skins/default/tech_tree_tab_nor_cam.png` | 84×84 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_nor_mil.png` | `img/techui/skins/default/tech_tree_tab_nor_mil.png` | 84×84 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_nor_world.png` | `img/techui/skins/default/tech_tree_tab_nor_world.png` | 84×84 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_nur_decay.png` | `img/techui/skins/default/tech_tree_tab_nur_decay.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_nur_growth.png` | `img/techui/skins/default/tech_tree_tab_nur_growth.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_ogr_hordes.png` | `img/techui/skins/default/tech_tree_tab_ogr_hordes.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_ogr_tribes.png` | `img/techui/skins/default/tech_tree_tab_ogr_tribes.png` | 60×60 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_sla_battle.png` | `img/techui/skins/default/tech_tree_tab_sla_battle.png` | 72×72 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_sla_campaign.png` | `img/techui/skins/default/tech_tree_tab_sla_campaign.png` | 72×72 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_vmp_necromancers.png` | `img/techui/skins/default/tech_tree_tab_vmp_necromancers.png` | 84×84 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_vmp_neferata.png` | `img/techui/skins/default/tech_tree_tab_vmp_neferata.png` | 84×84 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_vmp_units.png` | `img/techui/skins/default/tech_tree_tab_vmp_units.png` | 84×84 | famille de l'arbre (tous skins) |
| `skins/default/tech_tree_tab_vmp_vampires.png` | `img/techui/skins/default/tech_tree_tab_vmp_vampires.png` | 84×84 | famille de l'arbre (tous skins) |
| `skins/default/tech_watermark_dynasty_1.png` | `img/techui/skins/default/tech_watermark_dynasty_1.png` | 195×617 | layout : technology_panel |
| `skins/default/tech_watermark_dynasty_2.png` | `img/techui/skins/default/tech_watermark_dynasty_2.png` | 195×617 | famille de l'arbre (tous skins) |
| `skins/default/tech_watermark_dynasty_3.png` | `img/techui/skins/default/tech_watermark_dynasty_3.png` | 195×617 | famille de l'arbre (tous skins) |
| `skins/default/tech_watermark_dynasty_4.png` | `img/techui/skins/default/tech_watermark_dynasty_4.png` | 195×617 | famille de l'arbre (tous skins) |
| `skins/default/tech_watermark_dynasty_5.png` | `img/techui/skins/default/tech_watermark_dynasty_5.png` | 195×617 | famille de l'arbre (tous skins) |
| `skins/default/tech_watermark_dynasty_6.png` | `img/techui/skins/default/tech_watermark_dynasty_6.png` | 195×617 | famille de l'arbre (tous skins) |
| `skins/default/tech_watermark_dynasty_7.png` | `img/techui/skins/default/tech_watermark_dynasty_7.png` | 195×617 | famille de l'arbre (tous skins) |
| `skins/default/tech_watermark_khorne.png` | `img/techui/skins/default/tech_watermark_khorne.png` | 604×399 | layout : technology_panel |
| `skins/default/tech_watermark_nurgle.png` | `img/techui/skins/default/tech_watermark_nurgle.png` | 505×346 | famille de l'arbre (tous skins) |
| `skins/default/tech_watermark_slaanesh.png` | `img/techui/skins/default/tech_watermark_slaanesh.png` | 526×431 | famille de l'arbre (tous skins) |
| `skins/default/tech_watermark_tzeentch.png` | `img/techui/skins/default/tech_watermark_tzeentch.png` | 429×411 | famille de l'arbre (tous skins) |
| `skins/default/technology_positive.png` | `img/techui/skins/default/technology_positive.png` | 24×24 | layout : technology_panel |
| `skins/default/tooltip_frame.png` | `img/techui/skins/default/tooltip_frame.png` | 256×256 | layout : tech_tooltip, tech_tooltip_context, tooltip_technology_cost_breakdown |
| `skins/default/tree_group_frame.png` | `img/techui/skins/default/tree_group_frame.png` | 256×256 | layout : technology_panel |
| `skins/default/turns_banner.png` | `img/techui/skins/default/turns_banner.png` | 146×34 | layout : technology_panel |
| `skins/default/unit_card_build_frame.png` | `img/techui/skins/default/unit_card_build_frame.png` | 25×35 | layout : tech_tooltip_context |
| `skins/default/unit_card_ph.png` | `img/techui/skins/default/unit_card_ph.png` | 60×130 | layout : tech_tooltip_context |
| `skins/warhammer2/icon_tk_canopic_jar.png` | `img/techui/skins/warhammer2/icon_tk_canopic_jar.png` | 26×26 | layout : technology_panel |
| `skins/warhammer2/tech_tree_bg.png` | `img/techui/skins/warhammer2/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/warhammer2/tech_tree_bg_front.png` | `img/techui/skins/warhammer2/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/warhammer2/tech_tree_bg_mid.png` | `img/techui/skins/warhammer2/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/warhammer3/tech_frame_wh3.png` | `img/techui/skins/warhammer3/tech_frame_wh3.png` | 72×72 | layout : technology_panel |
| `skins/wh2_dlc09_tmb_tomb_kings/tech_tree_bg.png` | `img/techui/skins/wh2_dlc09_tmb_tomb_kings/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_dlc09_tmb_tomb_kings/tech_tree_bg_front.png` | `img/techui/skins/wh2_dlc09_tmb_tomb_kings/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_dlc09_tmb_tomb_kings/tech_tree_bg_mid.png` | `img/techui/skins/wh2_dlc09_tmb_tomb_kings/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_dlc11_cst_vampire_coast/tech_tree_bg.png` | `img/techui/skins/wh2_dlc11_cst_vampire_coast/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_dlc11_cst_vampire_coast/tech_tree_bg_front.png` | `img/techui/skins/wh2_dlc11_cst_vampire_coast/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_dlc11_cst_vampire_coast/tech_tree_bg_mid.png` | `img/techui/skins/wh2_dlc11_cst_vampire_coast/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_main_hef_high_elves/tech_tree_bg.png` | `img/techui/skins/wh2_main_hef_high_elves/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_main_hef_high_elves/tech_tree_bg_front.png` | `img/techui/skins/wh2_main_hef_high_elves/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_main_hef_high_elves/tech_tree_bg_mid.png` | `img/techui/skins/wh2_main_hef_high_elves/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_main_lzd_lizardmen/tech_tree_bg.png` | `img/techui/skins/wh2_main_lzd_lizardmen/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_main_lzd_lizardmen/tech_tree_bg_front.png` | `img/techui/skins/wh2_main_lzd_lizardmen/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_main_lzd_lizardmen/tech_tree_bg_mid.png` | `img/techui/skins/wh2_main_lzd_lizardmen/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_main_skv_skaven/tech_tree_bg.png` | `img/techui/skins/wh2_main_skv_skaven/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_main_skv_skaven/tech_tree_bg_front.png` | `img/techui/skins/wh2_main_skv_skaven/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh2_main_skv_skaven/tech_tree_bg_mid.png` | `img/techui/skins/wh2_main_skv_skaven/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dae_main_dae_daemons/tech_tree_bg.png` | `img/techui/skins/wh3_dae_main_dae_daemons/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dae_main_dae_daemons/tech_tree_bg_front.png` | `img/techui/skins/wh3_dae_main_dae_daemons/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dae_main_dae_daemons/tech_tree_bg_mid.png` | `img/techui/skins/wh3_dae_main_dae_daemons/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dae_main_kho_khorne/tech_tree_bg.png` | `img/techui/skins/wh3_dae_main_kho_khorne/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dae_main_kho_khorne/tech_tree_bg_front.png` | `img/techui/skins/wh3_dae_main_kho_khorne/tech_tree_bg_front.png` | 2800×943 | layout : technology_panel |
| `skins/wh3_dae_main_kho_khorne/tech_tree_bg_mid.png` | `img/techui/skins/wh3_dae_main_kho_khorne/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dae_main_nur_nurgle/tech_tree_bg.png` | `img/techui/skins/wh3_dae_main_nur_nurgle/tech_tree_bg.png` | 2800×943 | layout : technology_panel |
| `skins/wh3_dae_main_nur_nurgle/tech_tree_bg_front.png` | `img/techui/skins/wh3_dae_main_nur_nurgle/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dae_main_nur_nurgle/tech_tree_bg_mid.png` | `img/techui/skins/wh3_dae_main_nur_nurgle/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dae_main_sla_slaanesh/tech_tree_bg.png` | `img/techui/skins/wh3_dae_main_sla_slaanesh/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dae_main_sla_slaanesh/tech_tree_bg_front.png` | `img/techui/skins/wh3_dae_main_sla_slaanesh/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dae_main_sla_slaanesh/tech_tree_bg_mid.png` | `img/techui/skins/wh3_dae_main_sla_slaanesh/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dae_main_tze_tzeentch/tech_tree_bg.png` | `img/techui/skins/wh3_dae_main_tze_tzeentch/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dae_main_tze_tzeentch/tech_tree_bg_front.png` | `img/techui/skins/wh3_dae_main_tze_tzeentch/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dae_main_tze_tzeentch/tech_tree_bg_mid.png` | `img/techui/skins/wh3_dae_main_tze_tzeentch/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dlc20_chs_chaos/tech_tree_bg.png` | `img/techui/skins/wh3_dlc20_chs_chaos/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dlc20_chs_chaos/tech_tree_bg_front.png` | `img/techui/skins/wh3_dlc20_chs_chaos/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dlc20_chs_chaos/tech_tree_bg_mid.png` | `img/techui/skins/wh3_dlc20_chs_chaos/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dlc23_chd_chaos_dwarfs/tech_tree_bg.png` | `img/techui/skins/wh3_dlc23_chd_chaos_dwarfs/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dlc23_chd_chaos_dwarfs/tech_tree_bg_front.png` | `img/techui/skins/wh3_dlc23_chd_chaos_dwarfs/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dlc23_chd_chaos_dwarfs/tech_tree_bg_mid.png` | `img/techui/skins/wh3_dlc23_chd_chaos_dwarfs/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dlc29_nag_host_of_nagash/tech_tree_bg.png` | `img/techui/skins/wh3_dlc29_nag_host_of_nagash/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dlc29_nag_host_of_nagash/tech_tree_bg_front.png` | `img/techui/skins/wh3_dlc29_nag_host_of_nagash/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_dlc29_nag_host_of_nagash/tech_tree_bg_mid.png` | `img/techui/skins/wh3_dlc29_nag_host_of_nagash/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_main_cth_cathay/tech_tree_bg.png` | `img/techui/skins/wh3_main_cth_cathay/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_main_cth_cathay/tech_tree_bg_front.png` | `img/techui/skins/wh3_main_cth_cathay/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_main_cth_cathay/tech_tree_bg_mid.png` | `img/techui/skins/wh3_main_cth_cathay/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_main_ksl_kislev/ice_court_question_mark.png` | `img/techui/skins/wh3_main_ksl_kislev/ice_court_question_mark.png` | 38×38 | layout : technology_panel |
| `skins/wh3_main_ksl_kislev/tech_tree_bg.png` | `img/techui/skins/wh3_main_ksl_kislev/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_main_ksl_kislev/tech_tree_bg_front.png` | `img/techui/skins/wh3_main_ksl_kislev/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_main_ksl_kislev/tech_tree_bg_mid.png` | `img/techui/skins/wh3_main_ksl_kislev/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_main_ogr_ogre_kingdoms/tech_tree_bg.png` | `img/techui/skins/wh3_main_ogr_ogre_kingdoms/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_main_ogr_ogre_kingdoms/tech_tree_bg_front.png` | `img/techui/skins/wh3_main_ogr_ogre_kingdoms/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_main_ogr_ogre_kingdoms/tech_tree_bg_mid.png` | `img/techui/skins/wh3_main_ogr_ogre_kingdoms/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_badlands_green/tech_skills_tab_active.png` | `img/techui/skins/wh3_main_theme_badlands_green/tech_skills_tab_active.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_badlands_green/tech_skills_tab_hover.png` | `img/techui/skins/wh3_main_theme_badlands_green/tech_skills_tab_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_badlands_green/tech_skills_tab_inactive.png` | `img/techui/skins/wh3_main_theme_badlands_green/tech_skills_tab_inactive.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_badlands_green/tech_skills_tab_selected.png` | `img/techui/skins/wh3_main_theme_badlands_green/tech_skills_tab_selected.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_badlands_green/tech_skills_tab_selected_hover.png` | `img/techui/skins/wh3_main_theme_badlands_green/tech_skills_tab_selected_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_caledor_sky/tech_skills_tab_active.png` | `img/techui/skins/wh3_main_theme_caledor_sky/tech_skills_tab_active.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_caledor_sky/tech_skills_tab_hover.png` | `img/techui/skins/wh3_main_theme_caledor_sky/tech_skills_tab_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_caledor_sky/tech_skills_tab_inactive.png` | `img/techui/skins/wh3_main_theme_caledor_sky/tech_skills_tab_inactive.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_caledor_sky/tech_skills_tab_selected.png` | `img/techui/skins/wh3_main_theme_caledor_sky/tech_skills_tab_selected.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_caledor_sky/tech_skills_tab_selected_hover.png` | `img/techui/skins/wh3_main_theme_caledor_sky/tech_skills_tab_selected_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_khorne_red/tech_skills_tab_active.png` | `img/techui/skins/wh3_main_theme_khorne_red/tech_skills_tab_active.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_khorne_red/tech_skills_tab_hover.png` | `img/techui/skins/wh3_main_theme_khorne_red/tech_skills_tab_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_khorne_red/tech_skills_tab_inactive.png` | `img/techui/skins/wh3_main_theme_khorne_red/tech_skills_tab_inactive.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_khorne_red/tech_skills_tab_selected.png` | `img/techui/skins/wh3_main_theme_khorne_red/tech_skills_tab_selected.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_khorne_red/tech_skills_tab_selected_hover.png` | `img/techui/skins/wh3_main_theme_khorne_red/tech_skills_tab_selected_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_nagash_turquoise/tech_skills_tab_active.png` | `img/techui/skins/wh3_main_theme_nagash_turquoise/tech_skills_tab_active.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_nagash_turquoise/tech_skills_tab_hover.png` | `img/techui/skins/wh3_main_theme_nagash_turquoise/tech_skills_tab_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_nagash_turquoise/tech_skills_tab_inactive.png` | `img/techui/skins/wh3_main_theme_nagash_turquoise/tech_skills_tab_inactive.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_nagash_turquoise/tech_skills_tab_selected.png` | `img/techui/skins/wh3_main_theme_nagash_turquoise/tech_skills_tab_selected.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_nagash_turquoise/tech_skills_tab_selected_hover.png` | `img/techui/skins/wh3_main_theme_nagash_turquoise/tech_skills_tab_selected_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_nurgles_rot/tech_skills_tab_active.png` | `img/techui/skins/wh3_main_theme_nurgles_rot/tech_skills_tab_active.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_nurgles_rot/tech_skills_tab_hover.png` | `img/techui/skins/wh3_main_theme_nurgles_rot/tech_skills_tab_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_nurgles_rot/tech_skills_tab_inactive.png` | `img/techui/skins/wh3_main_theme_nurgles_rot/tech_skills_tab_inactive.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_nurgles_rot/tech_skills_tab_selected.png` | `img/techui/skins/wh3_main_theme_nurgles_rot/tech_skills_tab_selected.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_nurgles_rot/tech_skills_tab_selected_hover.png` | `img/techui/skins/wh3_main_theme_nurgles_rot/tech_skills_tab_selected_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_sigvald_burgundy/tech_skills_tab_active.png` | `img/techui/skins/wh3_main_theme_sigvald_burgundy/tech_skills_tab_active.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_sigvald_burgundy/tech_skills_tab_hover.png` | `img/techui/skins/wh3_main_theme_sigvald_burgundy/tech_skills_tab_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_sigvald_burgundy/tech_skills_tab_inactive.png` | `img/techui/skins/wh3_main_theme_sigvald_burgundy/tech_skills_tab_inactive.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_sigvald_burgundy/tech_skills_tab_selected.png` | `img/techui/skins/wh3_main_theme_sigvald_burgundy/tech_skills_tab_selected.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_sigvald_burgundy/tech_skills_tab_selected_hover.png` | `img/techui/skins/wh3_main_theme_sigvald_burgundy/tech_skills_tab_selected_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_slaanesh_grey/tech_skills_tab_active.png` | `img/techui/skins/wh3_main_theme_slaanesh_grey/tech_skills_tab_active.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_slaanesh_grey/tech_skills_tab_hover.png` | `img/techui/skins/wh3_main_theme_slaanesh_grey/tech_skills_tab_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_slaanesh_grey/tech_skills_tab_inactive.png` | `img/techui/skins/wh3_main_theme_slaanesh_grey/tech_skills_tab_inactive.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_slaanesh_grey/tech_skills_tab_selected.png` | `img/techui/skins/wh3_main_theme_slaanesh_grey/tech_skills_tab_selected.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_slaanesh_grey/tech_skills_tab_selected_hover.png` | `img/techui/skins/wh3_main_theme_slaanesh_grey/tech_skills_tab_selected_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_warpstone_glow/tech_skills_tab_active.png` | `img/techui/skins/wh3_main_theme_warpstone_glow/tech_skills_tab_active.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_warpstone_glow/tech_skills_tab_hover.png` | `img/techui/skins/wh3_main_theme_warpstone_glow/tech_skills_tab_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_warpstone_glow/tech_skills_tab_inactive.png` | `img/techui/skins/wh3_main_theme_warpstone_glow/tech_skills_tab_inactive.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_warpstone_glow/tech_skills_tab_selected.png` | `img/techui/skins/wh3_main_theme_warpstone_glow/tech_skills_tab_selected.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh3_main_theme_warpstone_glow/tech_skills_tab_selected_hover.png` | `img/techui/skins/wh3_main_theme_warpstone_glow/tech_skills_tab_selected_hover.png` | 185×67 | famille de l'arbre (tous skins) |
| `skins/wh_dlc03_bst_beastmen/tech_tree_bg.png` | `img/techui/skins/wh_dlc03_bst_beastmen/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_dlc03_bst_beastmen/tech_tree_bg_front.png` | `img/techui/skins/wh_dlc03_bst_beastmen/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_dlc03_bst_beastmen/tech_tree_bg_mid.png` | `img/techui/skins/wh_dlc03_bst_beastmen/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_dlc05_wef_wood_elves/tech_tree_bg.png` | `img/techui/skins/wh_dlc05_wef_wood_elves/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_dlc05_wef_wood_elves/tech_tree_bg_front.png` | `img/techui/skins/wh_dlc05_wef_wood_elves/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_dlc05_wef_wood_elves/tech_tree_bg_mid.png` | `img/techui/skins/wh_dlc05_wef_wood_elves/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_main_brt_bretonnia/tech_tree_bg.png` | `img/techui/skins/wh_main_brt_bretonnia/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_main_brt_bretonnia/tech_tree_bg_front.png` | `img/techui/skins/wh_main_brt_bretonnia/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_main_brt_bretonnia/tech_tree_bg_mid.png` | `img/techui/skins/wh_main_brt_bretonnia/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_main_grn_greenskins/tech_tree_bg.png` | `img/techui/skins/wh_main_grn_greenskins/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_main_grn_greenskins/tech_tree_bg_front.png` | `img/techui/skins/wh_main_grn_greenskins/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_main_grn_greenskins/tech_tree_bg_mid.png` | `img/techui/skins/wh_main_grn_greenskins/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_main_vmp_vampire_counts/tech_tree_bg.png` | `img/techui/skins/wh_main_vmp_vampire_counts/tech_tree_bg.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_main_vmp_vampire_counts/tech_tree_bg_front.png` | `img/techui/skins/wh_main_vmp_vampire_counts/tech_tree_bg_front.png` | 2800×943 | famille de l'arbre (tous skins) |
| `skins/wh_main_vmp_vampire_counts/tech_tree_bg_mid.png` | `img/techui/skins/wh_main_vmp_vampire_counts/tech_tree_bg_mid.png` | 2800×943 | famille de l'arbre (tous skins) |

Les 1 749 icônes de technologies sont listées dans `ui_ref/manifest.tsv` (72×72 chacune).
