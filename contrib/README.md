# Contributions de compositions

Chaque fichier `.json` de ce dossier est une contribution : des compositions d'armée trouvées par `node tools/build_comps.js` (compositions seulement, sans notes).
Elles sont fusionnées dans la base commune (`data/comps_state.json`, `data/comps_pool.json`) par le workflow `.github/workflows/merge-contribs.yml` quand la pull request est acceptée :
les armées sont validées (unités connues, dans le roster de la faction, quantités entières, budget), dédoublonnées, puis **rejouées** contre le pool commun, donc la note d'une contribution
ne peut pas être truquée. Le fichier est ensuite supprimé du dossier.

Produire une contribution : `node tools/build_comps.js --steps 20 --contribute` (ouvre la PR via `gh`), ou `--export mon_fichier.json` puis déposer le fichier ici par pull request.
