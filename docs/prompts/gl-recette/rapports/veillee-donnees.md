# Rapport du lot `veillee-donnees` — Détritivores consommateurs, indices de Réparer, lignes d'Olu

## État

`faite`.

## Commits

- `4fa59fe45` feat(gl): les détritivores sont des consommateurs dans « Le bon rôle » (DEC-131)
- `8371401e2` feat(gl): Réparer la trame, un indice par espèce à ranger (DEC-134)
- `347a75d3c` feat(gl): moment veillee d'Olu et ses deux lignes (DEC-133)
- (dernier) chore(gl): rapport du lot veillee-donnees

## Étapes livrées

1. **Détritivores consommateurs (`DEC-131`)** — `data/gl/tenir/trame-ranger.json`, famille `role` : aides
   « Consommateur » et « Décomposeur » de la section 5.1 ; les huit cartes de la section 5.2 passent en `consommateur`
   avec leur nouveau `pourquoi` ; deux cartes génériques ajoutées (section 5.3) : `DEC-BACTERIES` « Bactéries du
   sol » dans `role-savane`, `DEC-CHAMPIGNONS` « Champignons de la litière » dans `role-foret_caducifoliee` (codes au
   format des génériques existants, déjà employés dans d'autres jeux). Chaque jeu garde au moins une carte par
   catégorie (deux jeux passent à 9 cartes). `trame-reseaux.json` : `precision` de « Décomposeurs du sol » des sept
   réseaux = « champignons et bactéries du sol » ; `regle_decomposeurs` inchangée. Les mêmes changements sont
   appliqués à `exemple/trame-ranger.json` et `exemple/trame-reseaux.json` (lus par les tests d'import et de défis).
2. **Indice de Réparer (`DEC-134`)** — `trame-reparer.json` : champ `indice` (section 6, mot pour mot) des 24
   espèces. Aucune colonne JSON n'existait sur `gl_trame_reparer_a_classer` : colonne `indice VARCHAR(255) NULL`
   (migration ci-dessous). `lib/glTrameImport.js` lit l'indice (facultatif, 255 caractères au plus, mots interdits et
   termes secrets contrôlés) et l'écrit ; `lib/glTrameDefis.js` le charge et le sert dans la vue publique de Réparer
   (`aClasser[].indice`, `null` s'il manque ; la catégorie reste au serveur). `exemple/trame-reparer.json` reçoit les
   six indices du plateau 1. `docs/API.md` mis à jour.
3. **Lignes d'Olu de la veillée (`DEC-133`)** — `olu-lignes.json` : `olu-105` (`joie`) et `olu-106` (`pensif`),
   moment `veillee`. Le moment est déclaré dans `OLU_MOMENTS` (`lib/glTenirImport.js`). `src/shared/glOluQuandCore.js`
   ne contrôle pas la liste des moments (seulement `MOMENTS_A_QUAND`, où `veillee` n'a pas à figurer : ses lignes
   n'ont pas de `quand`) : pas touché, pas de miroir à régénérer. `GET /tenir/olu` sert déjà toutes les lignes
   actives par moment : l'écran de `veillee-1` n'a qu'à lire `moments.veillee`.
4. **Anecdotes `SP0181` et `SP0095`** (recalage de l'orchestratrice) : versées dans la même migration, chaque
   `UPDATE` gardé par `BINARY anecdote = BINARY '<Avant>'` (textes mot pour mot de `sources/textes.md` § 7 ; les
   « Avant » sont identiques octet pour octet à l'instantané `data/gl/sim/contenu-prod-2026-11-07.json`).

## Étapes écartées

Aucune.

## Choix faits sans demander

- Codes des deux cartes ajoutées : `DEC-BACTERIES` et `DEC-CHAMPIGNONS` (réemploi des codes génériques existants ;
  un code n'est unique que dans son jeu). Placées en fin de jeu.
- `exemple/` aligné sur le nouveau classement (savane et forêt équatoriale seulement : l'exemple n'a que trois jeux),
  pour qu'aucun fichier du dépôt ne range encore un termite parmi les décomposeurs.
- Une seule migration pour la colonne et les deux anecdotes (étiquette `mig-reparer-indice`).
- L'indice reste **facultatif à l'import** (chargeur tolérant) ; sa présence, sa longueur (≤ 120) et l'absence de
  « danger », « fragile », « menacé » sont exigées par le test de contenu.

## Contrats de test changés

- `tests/content/gl-trame-catalogues.test.js` : un jeu « Le bon rôle » a **8 ou 9 cartes** (au lieu de 8) ; une
  carte générique `DEC-…` est `decomposeur` **ou `consommateur`** (au lieu de `decomposeur` seulement).
- `tests/content/gl-tenir-donnees.test.js` : `olu-lignes` compte **126** lignes (au lieu de 124).
- `tests/gl-trame-import.test.js` : l'exemple verse **25** cartes de rangement (au lieu de 24) ; nouveaux contrôles :
  indices lus et gardés, indice > 255 ou portant une chaîne interdite écarté.
- `tests/gl-trame-core.test.js` : le nombre de cartes de `role-savane` se lit dans le catalogue (au lieu de 8).
- `tests/gl-trame-defis.test.js` : `aClasser[].indice` servi, égal au catalogue.
- Nouveau : `tests/content/gl-trame-veillee-donnees.test.js` (une carte par catégorie, aucun détritivore parmi les
  décomposeurs, aides et pourquoi de la section 5, précision des sept cartes `DEC`, 24 indices, lignes de la veillée).

## Migrations

Étiquette `mig-reparer-indice` → fichier `411_gl_trame_reparer_indice.sql` (premier numéro libre au-dessus de `410`
sur l'intégration au moment de la fusion). `sql/schema_fingerprint.json` régénéré sur base fraîche (`migration` =
`411_gl_trame_reparer_indice.sql` ; les tables `gl_*` sont hors empreinte, seule cette ligne change).

## Banc

Régime **fumée**, une passe à la fin, `--runs 5 --seed 14`.

**Vert.** `ensemble-unifie` 10/10 exécutions menées au bout (moyenne, difficulte), `multi-appareils` 5/5 ; `echecs`
0, aucune violation d'invariant, `erreurs5xx` 0, `fuitesBourses` 0 partout. Les défis de la Trame (dont « Le bon
rôle » à 9 cartes et Réparer avec indice) se jouent sans erreur.

Mots relevés dans le corpus servi (`motsCorpus`, non bloquant) : « corbeau » (pages de Sélène, permis) et
« ennemi » dans une page, venus de l'instantané de contenu du banc ; aucun ne vient d'un texte de ce lot.

Attendus manqués (avertissements, régime fumée) : ens.-unifié moyenne P1 8/11 (equipesSousVoile, carnetComplet,
partGnomes), P2 7/10 (idem), P3 9/10 (equipesSousVoile), P4 8/11 (equipesSousVoile, partGnomes, doublePlafond) ;
difficulte P1 10/10, P2 7/9, P3 7/9 (equipesSousVoile, partGnomes), P4 7/10 (+ doublePlafond) ; multi-appareils P1
10/12 (equipesSousVoile, partGnomes). Carnet complet à 60 % pile à moyenne P1 et P2 (seuil, pas dépassé). Le lot ne
touche ni au moteur ni aux réglages : écarts imputables à la variabilité connue d'`ensemble-unifie`.

## Vérifications

- `npm run lint` : 0 erreur (300 avertissements, déjà présents) ; `npm run format:check` : vert.
- `npm run test:content` : 297/297 vert. `npm run test:ui` : 8113/8113 vert. `npm run sync:shared-cores:check` : OK
  (aucun noyau partagé touché).
- `npm test` : 7844 réussis, 11 échecs, tous hors lot : `remote-media` et « Polices locales » (chemin du worktree
  sous `/.claude/`, connus, cf. `ETAT.md`) ; tests ForêtMap `api.test.js` (stats, tâches), `student-referents-
  visibility`, `tasks-group-visibility` : instables, l'ensemble qui casse change d'une passe à l'autre (sur la base de
  test réutilisée comme sur une base neuve), et `api.test.js` cassait déjà avant toute modification du lot. Les
  suites du lot (`gl-trame-import`, `gl-trame-defis`, `gl-trame-core`, `gl-trame-pages-concurrentes`,
  `gl-imports-pertes`, `schema-fingerprint`) : 62/62 vertes.
- `npm run build` et `npm run check:runtime` : verts. `npm run check:bundle` : non mesurable sur un build de
  développement (le lot ne touche pas au front).
- e2e : aucun nommé par la fiche ; non lancés.

Relectures : l'outil de lancement de sous-agents n'était pas disponible dans cette session ; j'ai appliqué moi-même
les grilles de `.claude/agents/gl-relecteur-garde-fous.md` et `gl-relecteur-science.md` au diff des textes et des
JSON. Garde-fous : aucun mot interdit (test `glGardeFousCore`), ni « Non », ni point médian, ni Souffle ni oiseau ;
les deux lignes d'Olu parlent avec « on » (ni « tu » ni « vous ») ; les indices ne nomment jamais la catégorie.
Science : classement conforme à `DEC-131` ; termite (*Macrotermes*) cultivateur de champignon (*Termitomyces*),
juste ; voir les deux points « douteux » ci-dessous.

## Pour les règles

Rien : `docs/GL_TENIR_A_DEUX_REGLES.md` ne dit pas qui est décomposeur.

## À relire par Oliv

Textes du lot (tous mot pour mot de `sources/textes.md`, sections 4.4, 5 et 6) : rien d'inventé.

Relecture science, deux points **douteux** (catégorie et textes viennent du catalogue, inchangés ici) :
- `SP0003` Addax : « Il en reste quelques centaines à peine dans le désert. » — l'UICN estime moins de 100 adultes à
  l'état sauvage ; « quelques dizaines à l'état sauvage » serait plus juste (la catégorie ne change pas).
- `SP0240` Damier de la succise : « Sa chenille ne mange qu'une plante des prés humides » — la succise est la plante
  principale, mais certaines populations pondent sur des scabieuses ou des gentianes, et il existe des formes de
  pelouses sèches. Proposition : « Sa chenille mange surtout une plante des prés humides : quand on les draine, il
  recule. » Les catégories de l'Azuré des mouillères et du Damier (signalées par la fiche) restent à trancher.

**Contrôle `DEC-131`** — textes qui rangent encore un détritivore parmi les décomposeurs (non changés : hors des deux
catalogues du lot) :

| Où | Texte actuel | Réécriture proposée |
| --- | --- | --- |
| `trame-reseaux.json`, réseau savane, `SP0109` Termite (Macrotermes) | `"role": "decomposeur"` (servi comme décomposeur dans Retisser ; `regle_decomposeurs` y accepte toute flèche vers lui) | `"role": "consommateur"`, avec les liens acceptés à écrire (herbe sèche → termite ; termite → pangolin/oryctérope s'ils sont au réseau). Touche les niveaux : à décider (fiche limitée à `precision`). |
| `olu-lignes.json`, `olu-64` (erreur du jour, plateau 1), `correction` | « Ils mangent du bois et des végétaux morts : ce sont des décomposeurs. » | « Ils mangent du bois et des végétaux morts : ce sont des consommateurs, qui aident les décomposeurs. » |
| `exemple/olu-lignes.json`, ligne d'erreur des termites, `correction` | « Elles mangent du bois et des végétaux morts ; ce sont des décomposeurs. » | aligner sur la réécriture de `olu-64`. |
| `defis-cases.json`, `d-p3-recycleurs`, `critere` (réservé au prof) | « Trois décomposeurs justes : ver de terre, champignons, bactéries, cloporte, collembole, larve de lucane… » | « Trois recycleurs justes : champignons, bactéries (décomposeurs), ver de terre, cloporte, collembole, larve de lucane (détritivores)… » ; `notion` : « décomposeurs et détritivores, recyclage de la matière ». |
| Base de questions (instantané du 07/11, à revérifier en prod) `QCM0010`, `feedback_correct` | « … C'est un décomposeur précieux. » | « … C'est un recycleur précieux : il mange les bouses, puis les décomposeurs du sol finissent le travail. » |
| `QCM0099`, `feedback_c` | « Non. Les termites ne produisent pas de sucre : ils aèrent le sol et décomposent le bois mort. » | « Pas encore. Les termites ne produisent pas de sucre : ils aèrent le sol et mangent le bois mort. » (retire aussi le « Non. », garde-fou). |
| `gl_species` `SP0081` Lucane cerf-volant, `role_ecologique` | « Décomposeur (larves dans le bois mort) » | « Consommateur de bois mort (larves) » |
| Pages de lore `page-savane` (texte) | « Ce que les chasseurs délaissent, les vautours puis les termites le ramènent à la terre (les *décomposeurs*). » | « … les vautours puis les termites le mangent, et les champignons et bactéries du sol (les *décomposeurs*) le ramènent à la terre. » |
| `page-jungle` (texte) | « … une feuille est dévorée par les champignons et les termites (la *décomposition*) … » | acceptable (« décomposition » désigne le processus) ; facultatif : « … mangée par les termites puis décomposée par les champignons … ». |
| Glossaire ForêtMap (`sql/biodiv_pedago_seed.sql`, entrée « auxiliaires ») | « … ou décomposeurs (vers). » | « … ou recycleurs du sol (vers de terre). » (ForêtMap, pas G&L.) |

Le reste du glossaire ForêtMap distingue déjà décomposeurs et détritivores ; `questions-vives.json` parle des
décomposeurs sans y ranger d'animal.

## À faire par Oliv après la vague

Rien à poser : le cron synchronise `trame-ranger`, `trame-reseaux`, `trame-reparer` et `olu-lignes` au déploiement ;
la migration `411` ajoute la colonne avant la synchronisation (les anecdotes sont déjà en prod : ses deux `UPDATE`
n'y changeront rien).

## Ce que les lots suivants doivent savoir

- `veillee-1` : l'indice de Réparer arrive dans `defi.aClasser[].indice` (chaîne ou `null`) ; les lignes de la
  veillée dans `GET /tenir/olu` → `moments.veillee` (`olu-105`, `olu-106`, sans variable).
- Deux jeux « Le bon rôle » ont désormais 9 cartes (savane, forêt caducifoliée) : une mise en page qui supposait 8
  cartes est à revoir.
- `npm test` : échecs connus hors lot (voir Vérifications).
