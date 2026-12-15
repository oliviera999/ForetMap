# Lot `veillee-donnees` — Détritivores consommateurs, indices de Réparer, lignes d'Olu

Couloir `donnees` · vague 3 · attend : — · banc : fumée · migration : — · Opus, effort moyen.
Décisions : `DEC-131`, `DEC-134`, `DEC-133` (lignes d'Olu). Textes : `sources/textes.md`, sections 4.4, 5 et 6, **mot
pour mot**.

## 1. Les détritivores sont des consommateurs (`DEC-131`)

`data/gl/tenir/trame-ranger.json`, famille `role` :
- aides des catégories `consommateur` et `decomposeur` : section 5.1 ;
- les huit cartes de la section 5.2 passent en `consommateur`, avec leur nouveau `pourquoi` ;
- les deux cartes de la section 5.3 s'ajoutent (`role-savane`, `role-foret_caducifoliee`), cartes génériques
  (`generique: true`), codes au format des cartes génériques existantes (cherche-le : `DEC` dans
  `trame-reseaux.json`) ; chaque jeu garde au moins une carte par catégorie.

`data/gl/tenir/trame-reseaux.json` : `precision` de la carte « Décomposeurs du sol » des sept réseaux (section 5.4) ;
la règle `regle_decomposeurs` (« toute carte peut pointer vers une carte de rôle decomposeur ») ne change pas.

**Contrôle** : `git grep -n -i "décomposeur"` dans `data/gl/`, `docs/GL_TENIR_A_DEUX_REGLES.md`, les fiches du
glossaire et les questions servies (`questions-vives.json`, et la base de questions par le contenu de prod de
`data/gl/sim/contenu-prod-*.json`) : tout texte qui range un ver, un cloporte, un termite, un bousier ou une petite bête
de la litière parmi les décomposeurs va dans le rapport, section « À relire par Oliv », avec une réécriture proposée.
Tu ne changes que les deux catalogues ci-dessus.

## 2. Réparer : un indice par espèce (`DEC-134`)

`data/gl/tenir/trame-reparer.json`, `chapitres[].a_classer[]` : un champ `indice` (texte de la section 6) pour les 24
espèces. L'import (`lib/glTrameImport.js`) le lit et le garde (colonne ou JSON de la table `gl_trame_*` qui porte
`a_classer` ; une colonne nouvelle demande une migration, étiquette `mig-reparer-indice` ; préfère le JSON existant
s'il y en a un) ; `lib/glTrameDefis.js`, `vuePublique` de Réparer, le sert avec la carte (`aClasser[].indice`). L'écran
l'affiche dans `veillee-1` ; ce lot s'arrête à la donnée servie.

## 3. Lignes d'Olu de la veillée (`DEC-133`)

`data/gl/tenir/olu-lignes.json` : `olu-105` et `olu-106` (section 4.4), moment nouveau `veillee` déclaré là où les
moments sont listés (import, `src/shared/glOluQuandCore.js` si les moments y sont contrôlés, miroir `lib/shared/`).
L'écran les dit dans `veillee-1`.

## Tests

`tests/content/` : chaque jeu de `role` a au moins une carte par catégorie ; aucune carte `decomposeur` dont le nom
contient « ver », « lombric », « cloporte », « termite », « bousier », « ténébrion », « lucane » ou « petites bêtes » ;
les 24 indices présents, 120 caractères au plus, sans « danger », « fragile », « menacé » ; mots interdits
(`glGardeFousCore`). `tests/` de l'import (indice lu et servi). Ajuste les tests existants qui attendaient l'ancien
classement (contrats changés à lister).

## Fichiers

Peut toucher : `data/gl/tenir/trame-ranger.json`, `trame-reseaux.json`, `trame-reparer.json`, `olu-lignes.json`,
`data/gl/tenir/exemple/` si un test y lit ces textes, `lib/glTrameImport.js`, `lib/glTrameDefis.js` (le champ `indice`
servi seulement), `src/shared/glOluQuandCore.js` et son miroir (via `npm run sync:shared-cores`), une migration si
nécessaire, leurs tests, `data/gl/tenir/README.md`.

## Vérifications

`npm run test:content`, `npm test`, `npm run sync:shared-cores:check`, banc fumée (le banc joue les défis : il doit
rester vert avec le nouveau classement), relectures `gl-relecteur-garde-fous` **et** `gl-relecteur-science` (classement,
pourquoi, indices).

## À poser en prod

Rien : le cron synchronise `trame-ranger`, `trame-reseaux`, `trame-reparer` et `olu-lignes` au déploiement.
L'orchestratrice constate l'absence d'écart (section 7 bis).

> Recalé (orchestratrice, 15/12, fin de la vague 1) : les deux anecdotes de `sources/textes.md` section 7
> (`gl_species.anecdote` de `SP0181` et `SP0095`) ont été écrites en prod par le connecteur à 15 h 35. Pour qu'une base
> neuve (`db:init`) ne diverge pas de la prod, verse-les dans une migration idempotente (étiquette
> `mig-reparer-indice` ou une migration à toi, numérotée selon `REGLES_COMMUNES.md` section 4), chaque `UPDATE` gardé
> par l'ancienne valeur : `UPDATE gl_species SET anecdote = '<Après>' WHERE species_code = 'SP0181' AND BINARY anecdote
> = BINARY '<Avant>';` (idem `SP0095`), textes mot pour mot de la section 7.
