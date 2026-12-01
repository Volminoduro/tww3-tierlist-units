# Consignes pour Claude (dépôt tww3-tierlist-units)

## Pull requests

- **Fusionner les PR par défaut**, sans attendre : le propriétaire ne peut pas vérifier le résultat avant la fusion, il le fait sur `main` (déploiement) après coup. Mode : **squash**.
- S'il y a des conflits : fusionner `main` dans la branche (jamais de réécriture d'historique ni de force-push), puis relancer `python tools/cache_bust.py` (régénère les `?v=` d'`index.html`, qui est presque toujours le fichier en conflit), commit, push, et attendre que l'état de la PR soit `clean` avant de fusionner.
- La branche de PR est supprimée **à la main par le propriétaire** : les environnements cloud n'ont pas le droit de supprimer des branches (le proxy refuse). Ne pas insister, ne pas toucher aux branches des autres (en particulier celles qu'il dit être en cours de travail).
- Une fois une PR fusionnée, repartir d'une nouvelle branche depuis `main` plutôt que de réutiliser l'ancienne.

## Avant chaque commit

- `python tools/cache_bust.py` dès qu'un `.js`, un `.css` ou un `data/*.js` change (sinon un navigateur peut mélanger anciens et nouveaux fichiers ; les résultats mémorisés de l'onglet Compositions dépendent de ces empreintes).
- `node --check fichier.js` sur chaque script modifié.
- Vérifier le rendu dans un navigateur headless (Playwright est installé) en servant le dépôt avec `python3 -m http.server`, quand le changement est visuel ou touche l'interface.

## Conventions

- Interface, commentaires et messages de commit en **français** ; les nouveaux textes d'interface n'ont pas forcément leur traduction dans `i18n_en.js` : le signaler.
- Pas de dépendance ni de build : pages statiques, scripts chargés par `index.html`.
- Les restes à faire sont dans `TODO.md` ; le détail technique est dans `README.md`.
