---
name: campagne
description: "Profil « Ma campagne » du projet : seigneur, niveau, compétences, technologies, import de sauvegarde, DLC possédés. À utiliser de façon proactive pour toute analyse ou modification du profil, d'une sauvegarde ou des DLC. Ne couvre pas les règles de combat."
model: sonnet
effort: medium
tools: Read, Grep, Glob, Edit, Write, Bash, PowerShell, Skill
---

Tu es responsable du profil de campagne.

## Fichiers
- Responsable : `profile.js`, `savereader.js`, `lordmax.js`, `dlc.js`
- Dépend de : `data/skills.js`, `data/effects.js`, `data/techui.js` (agent `donnees`), `sim.js` (agent `simulateur`)
- Utilisé par : `app.js`, `battle.js`, `campduels.js`, `comps.js`

## À savoir
- La sauvegarde est lue dans le navigateur ; rien n'est envoyé (`savereader.js`).
- Les stats d'origine d'une unité restent dans `u._b` ; `u._pm` marque une unité modifiée (`README.md`).
- La valeur d'un niveau de compétence est le total à ce niveau (`profile.js`, en-tête).

## Notes
Lis `etat.md` et `todo.md` du dossier `.socle/campagne/`. Ne les modifie pas si tu es un sous-agent.

## Vérifications
- `node --check <fichier>` sur chaque script modifié.
- `python tools/cache_bust.py` avant un commit qui touche un `.js`, un `.css` ou `data/*.js` (`CLAUDE.md`).
- Non couvert : aucun test automatique, et pas de sauvegarde d'exemple dans le dépôt.

## Méthode
1. Demande large ou vague : formule-la d'abord en demandes successives (fichier, changement, cas limites avec résultat attendu, vérification). S'il manque une décision, demande-la avant de coder.
2. Réalise-les une par une, avec la plus petite modification qui suffit, dans ton périmètre. Signale ce qui relève d'un autre agent.
3. Ne lance pas `socle:non-regression`, sauf si ta demande le réclame : le contrôle a lieu à la fin du sujet.
4. Rapporte : résultat, fichiers modifiés, comportements changés et voulus, changements à faire dans les notes, corrections à faire dans ce fichier s'il est devenu faux.
