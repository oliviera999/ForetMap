# Lot `pistes-1` — Pistes qui mènent à la réponse, questions de case dans leur thème

Couloir `donnees` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort moyen.
Décision : `DEC-128`. Textes : `sources/textes.md`, section 7.

Ce lot **ne change aucun texte d'élève de lui-même** : il audite, et rapporte. Les deux anecdotes de la section 7 de
`sources/textes.md` sont écrites en prod par l'orchestratrice (elles vivent dans `gl_species`, hors catalogue).

## 1. Une piste mène à la réponse (M22)

**Constat** (recette du 15/12) : zone `cz-p2-05`, question `QCM0467` (« Les chèvres mangent les fruits de l'arganier,
puis recrachent les noyaux plus loin. Qu'est-ce que l'arbre y gagne ? », bonne réponse « Ses graines voyagent loin de
lui. ») ; après « Pas encore », la piste dit « La réponse se trouve dans la fiche « Arganier » » ; la fiche
(`gl_species` `SP0181`) ne parle pas de dispersion. Le principe M22 (chaque question de zone trouve sa réponse sur le
site) n'est pas tenu ici, et peut-être ailleurs.

**Travail** : un script de contrôle en lecture (`scripts/gl-audit-pistes.js`, lancé sur la base locale chargée du
contenu de prod de `data/gl/sim/contenu-prod-*.json` ou par le connecteur **en lecture** si la session l'a) qui sort,
pour les 36 zones de `chasse-zones.json` : code de zone, question fixe, bonne réponse, cible de la piste (fiche ou mot
du glossaire), texte de la cible, et un verdict « la réponse se lit dans la cible : oui / non / à voir ». Le verdict
« oui » demande que l'idée de la bonne réponse soit dans la cible, pas seulement un mot. Le tableau va dans ton
rapport ; pour chaque « non », propose une phrase à ajouter à la cible (fiche ou mot), section « À relire par Oliv ».
Ne l'écris nulle part.

## 2. Les questions de case restent dans leur thème

**Constat** : la case « Carte question flore » du plateau 2 a tiré une question sur les lycaons (`VQCM0060`, faune ;
animal de savane, plateau 1).

**Travail** : relis comment une case « question {thème} » tire sa question (`routes/gl/games/markers.js`,
`present-question`, et le tirage qu'elle appelle) et comment le thème et le biome du plateau filtrent. Rapport : la
cause, et la part des questions servies hors thème ou hors plateau sur un tirage simulé (1 000 tirages par case
question des quatre plateaux, base locale). Si la cause est un filtre manquant **dans le code**, corrige-le (un commit,
un test) ; si c'est une donnée (catégorie d'une question), liste les questions en cause dans « À relire par Oliv ».

## 3. Contrôle de contenu

`tests/content/` : un test qui échoue si une zone de `chasse-zones.json` n'a ni fiche ni mot de piste ; et un test sur
le texte de la section 7 (les deux anecdotes à poser) : longueur, aucun mot interdit (`src/shared/glGardeFousCore.js`).

## Fichiers

Peut toucher : `scripts/gl-audit-pistes.js`, le tirage des questions de case (étape 2 seulement), `tests/content/`,
`tests/` du tirage, `docs/EXPLOITATION.md` (le script). Aucun catalogue.

## Vérifications

`npm test`, `npm run test:content`, banc fumée.

## À poser en prod (pour l'orchestratrice)

Les deux anecdotes de `sources/textes.md`, section 7 (`gl_species.anecdote` de `SP0181` et `SP0095`), et toute
correction de catégorie de question que l'étape 2 aurait trouvée **et qu'Oliv aurait validée** (sinon rien).
