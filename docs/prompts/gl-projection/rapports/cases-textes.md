# Rapport du lot `cases-textes` — Les descriptions des cases au « vous », corrections de contenu du 16/12

## État

`faite`. Deux des seize phrases de piste ne sont pas écrites : elles recopiaient la bonne réponse, et la source dit
de les signaler au lieu de les écrire (voir « À relire par Oliv »).

## Commits

- `e5db40cf1` feat(gl): descriptions des cases des plateaux 2 à 4 au « vous » (DEC-144) — étapes 1 et 2
- `259ce5159` fix(gl): termite consommateur, défi des recycleurs, indices de Réparer, correction d'Olu (DEC-149) —
  étape 4, partie catalogues
- `6304fb714` fix(gl): trois pistes de zone, la ressource qui porte la réponse en premier (DEC-150) — étape 5,
  partie catalogue
- `f6ffa866e` chore(gl): questions de la spirale à 10 % par défaut (DEC-152) — étape 7
- `c5f150341` feat(gl): migration des corrections de contenu du 16/12 en base (DEC-149 à DEC-151) — étapes 4 (base),
  5 (phrases), 6, 8 et 9
- `8df792370` chore(gl): retour juste de QCM0366 au niveau 6e, entrée du journal des versions
- (dernier) chore(gl): rapport du lot cases-textes

## Étapes livrées

1. **Migration `mig-cases-descriptions`** → `412_gl_cases_descriptions_vous.sql` : 35 `UPDATE` pour 40 cases (les six
   « Sentier de pisteur », même libellé et même ancien texte sur trois plateaux, en un seul), chacun gardé par
   `BINARY label` et `BINARY description` (ancien texte), jamais par l'identifiant. SQL généré depuis le JSON par un
   script jetable (non versionné), relu ; apostrophes doublées, espace insécable de « 2 000 » et tiret cadratin de
   l'ancien texte de « La tempête blanche » gardés. Les 40 anciens textes sont identiques, octet pour octet, à ceux de
   la base du banc (instantané du 07/11 + migrations) : les 40 cases y sont réécrites.
2. **Tests** : `tests/content/gl-cases-descriptions.test.js` lit le JSON **dans le kit**
   (`docs/prompts/gl-projection/sources/descriptions-cases-p2-p4.json`, pas de copie dans `data/gl/`) : chaque « après »
   passe `findForbiddenString`, ne tutoie pas, ne dit « caravane » que précédé de « la », sans point médian ni
   « Selene » ; chaque couple avant / après figure dans la migration sous la forme exacte de l'`UPDATE` gardé ; sur une
   base qui porte le corpus, plus aucun ancien texte et aucune description des plateaux 2 à 4 au « tu ».
   `tests/gl-projection-cases-textes-rejeu.test.js` : chapitre semé avec les 40 anciens textes, un passage les réécrit
   tous, un second ne change rien ; une case retouchée et l'ancien texte sous un autre libellé restent intacts.
3. **Instantané du banc** (`data/gl/sim/contenu-prod-2026-11-07.json`) : pas touché, comme demandé (le banc rejoue les
   migrations postérieures à l'instantané : les nouveaux textes y arrivent par la migration).
4. **Science (`DEC-149`)** :
   - catalogues : termite `SP0109` `consommateur` dans `trame-reseaux.json` (et `exemple/`) ; critère du défi
     `d-p3-recycleurs` (texte de la source) et sa `notion` (« décomposeurs et détritivores, recyclage de la matière »,
     réécriture du rapport `veillee-donnees`) ; indices de Réparer de l'addax et du damier ; correction d'Olu `olu-64`
     (et la ligne des termites de `exemple/olu-lignes.json`, alignée sur la même phrase) ;
   - base (migration de l'étape 8) : biocénose du plateau 1 (la phrase entière qui contient « vautours puis
     termites ») ; lion `SP0095` « fierté » → « troupe » dans `adaptations_cles`, `description_courte`, `mots_cles`
     (singulier et pluriel ; l'article ne change pas, les deux noms sont féminins) ; réécritures du rapport
     `veillee-donnees` : `QCM0010` `feedback_correct`, `QCM0099` `feedback_c`, `SP0081` `role_ecologique`, page
     `page-savane`.
5. **Pistes (`DEC-150`)** : trois inversions dans `chasse-zones.json` (`cz-p2-03` oryx d'abord, `cz-p2-08` « endémique »
   d'abord, `cz-p4-06` lemming d'abord) ; quatorze phrases ajoutées par la migration (fiche : fin de `anecdote` ; mot
   du glossaire : fin de `exemple`, créé s'il est vide).
6. **Six questions « attaqu… » (`DEC-151`)** : par la migration (aucune n'est dans un catalogue).
7. **Réglages (`DEC-152`)** : `questions_spirale` 20 → 10 et sa note (« 10 = une question sur dix ») dans
   `reglages-defaut.json` et `exemple/`, défaut du registre `lib/glSettings.js` (`tenirQuestionsSpirale: 10`), et la
   phrase du guide `docs/reference/gl/qcm-et-pedagogie.md` qui devenait fausse (« une question sur dix »).
8. **Migration `mig-contenus-corrections`** → `413_gl_contenus_corrections_2026_12_16.sql` (42 `UPDATE`). Gardes : un
   champ réécrit en entier, par son ancien texte exact (`BINARY`) ; une phrase remplacée dans un texte long
   (biocénose, page de la savane, retour de `QCM0010`), par `LOCATE(BINARY ancienne phrase) > 0` et `REPLACE` de
   cette seule phrase ; le lion, par la présence de « fierté » ; une phrase ajoutée, par son absence (`CONCAT_WS`,
   rien n'est écrasé). Passée deux fois sur la base du banc : au premier passage, toutes les corrections portent
   sauf les cinq mots du glossaire absents de cette base (`GL0162`, `GL0239`, `GL0070`, `GL0245`, `GL0015` ; la base
   du banc n'a que 12 termes) ; au second, aucune ligne ne change. Deux passages sur la base de test neuve : zéro
   erreur.
9. **Tests de contenu** `tests/content/gl-contenus-corrections-2026-12-16.test.js` : termite consommateur (catalogue
   et exemple) ; défi « recycleurs » ; indices de Réparer ; `olu-64` ; trois pistes réordonnées ; chaque phrase du § 2
   dans la migration (les deux écartées listées avec leur raison) ; aucune des six questions ne contient « attaqu »
   (ni chaîne interdite, ni « Non » en tête d'un retour neuf) ; `questions_spirale` vaut 10 (catalogue, exemple,
   registre) ; sur un corpus, plus de « fierté », de termites décomposeurs dans la biocénose, ni de « attaqu » dans les
   six questions.

## Étapes écartées

- **Pistes `cz-p3-06` (drosera) et `cz-p4-09` (pergélisol)** : la phrase de la source recopie la bonne réponse de la
  question de zone (« Avec la lumière du soleil. » de `QCM0636` ; « Elles s'enfoncent et se fissurent. » de
  `QCM0385`, au pronom près). La règle du § 2 dit de signaler au lieu d'écrire : rien n'est écrit (voir « À relire »).
- **Page `page-jungle`** : le rapport `veillee-donnees` la juge « acceptable » et sa réécriture « facultative », donnée
  en morceau (« … mangée par les termites puis décomposée par les champignons … ») : pas écrite.
- **Glossaire ForêtMap** (`sql/biodiv_pedago_seed.sql`, entrée « auxiliaires ») : réécriture du même rapport, mais
  ForêtMap et non G&L, dans un jeu SQL régénéré par script depuis un dump : hors de ce chantier et de mes fichiers.
- Effets des cases (`event_config_json.effects.*.label`, encore au « tu » sur 16 textes des plateaux 1 à 4 dans la
  base du banc) : hors fiche.

## Choix faits sans demander

- Le JSON des descriptions est lu dans le kit (pas de copie dans `data/gl/`) : il n'est la source d'aucun import.
- Les corrections d'un champ long (biocénose, page, retour) remplacent la seule phrase visée, gardée par sa présence,
  plutôt que d'exiger tout l'ancien champ : un autre passage du texte retouché en prod n'empêche pas la correction, et
  rien d'autre n'est écrasé. Même logique pour le lion (`REPLACE` du mot).
- Les phrases de piste s'ajoutent gardées par leur absence (l'ancien texte des mots du glossaire n'est ni dans le
  dépôt ni dans la base du banc ; le rapport `pistes-1` n'en donne qu'un extrait tronqué).
- `reponse_texte` de `QCM0295` et `QCM0366` suit le nouveau choix B (la bonne réponse), gardé par l'ancien texte.
- Retours des questions réécrites : seuls ceux qui reprenaient un ancien choix sont réécrits (`QCM0275` D,
  `QCM0197` D, `QCM0366` tous) ; ils commencent par « Pas encore : » et donnent une piste sans nommer la réponse. Les
  autres retours (y compris ceux qui commencent par « Non », retiré à l'affichage) ne bougent pas.
- `exemple/olu-lignes.json` : la correction des termites prend la même phrase que `olu-64` (« Ils mangent… »), comme
  le rapport le propose (« aligner »).
- `olu-lignes.json` est dans le couloir du lot `olu-1` : seule la ligne `correction` de `olu-64` change.
- Numéros des migrations pris à la fin, au-dessus de `411` (plus haute de l'intégration au moment de la fusion).

## Contrats de test changés

- `tests/gl-ensemble-unifie-questions.test.js` : `DEFAULT_GAMEPLAY.tenirQuestionsSpirale` vaut **10** (au lieu de 20).
  Le test pinçait le défaut que la décision change ; il ne l'interdisait pas.
- `tests/gl-ensemble-unifie-zones.test.js` : `cz-p2-08.glossaire` vaut **`['GL0082', 'GL0279']`** (au lieu de
  `['GL0279', 'GL0082']`).
- Nouveaux : `tests/content/gl-cases-descriptions.test.js`, `tests/content/gl-contenus-corrections-2026-12-16.test.js`,
  `tests/gl-projection-cases-textes-rejeu.test.js`.

## Migrations

- étiquette `mig-cases-descriptions` → fichier `412_gl_cases_descriptions_vous.sql`
- étiquette `mig-contenus-corrections` → fichier `413_gl_contenus_corrections_2026_12_16.sql`

`sql/schema_fingerprint.json` régénéré sur base neuve (`migration` = `413_gl_contenus_corrections_2026_12_16.sql` ;
seule cette ligne change, les tables `gl_*` sont hors empreinte). Si un autre lot de la vague prend `412` ou `413`
avant moi, renuméroter et régénérer l'empreinte ; les tests retrouvent les fichiers par leur suffixe.

## Banc

Régime **fumée**, une passe à la fin (`--runs 5 --seed 14`), base `foretmap_cases_textes_sim` reconstruite
(`refuses` vide). **Vert** : `ensemble-unifie` 10/10 exécutions menées au bout (moyenne, difficulte), `multi-appareils`
5/5 ; `echecs` 0, `erreurs5xx` 0, `fuitesBourses` 0 partout, aucune violation d'invariant. `motsCorpus` (non bloquant) :
« corbeau » (pages de Sélène, permis) et « ennemi » dans une page, venus de l'instantané ; aucun texte de ce lot.

Attendus manqués (avertissements) : moyenne P1 8/11 (equipesSousVoile, carnetComplet, partGnomes), P2 7/10 (idem),
P3 9/10 (equipesSousVoile), P4 8/11 (equipesSousVoile, partGnomes, doublePlafond) ; difficulte P1 10/10, P2 7/9, P3 7/9
(equipesSousVoile, partGnomes), P4 7/10 (+ doublePlafond) ; multi-appareils P1 11/12 (partGnomes). Carnet complet à
60 % pile à moyenne P1 et P2. Attendus manqués d'`ensemble-unifie` identiques, plateau par plateau, aux mesures de
départ (`ETAT.md`) ; `multi-appareils` en manque deux de moins (voile, carnet). Aucun manque en plus ; le lot ne
touche pas au moteur. Le défaut `questions_spirale` passe à 10, mais les scénarios jouent la prod par défaut et ce
changement ne joue qu'à partir du plateau 2 sur le tirage du biome des questions de case : aucun attendu n'y est lié.

Budget CSS de `gl.html` : 313 Ko avant et après (build de production), plafond 304 Ko, rouge connu au départ ; le lot
ne touche à aucun style ni composant.

## Vérifications

- `npm run lint` : 0 erreur (300 avertissements déjà présents) ; `npm run format:check` : vert ;
  `npm run sync:shared-cores:check` : OK (aucun noyau partagé touché).
- `npm run test:ui` : 963 fichiers, 8123 tests, verts.
- `npm test` : 7802 réussis, 7 échecs, tous **hors lot** et connus (`ETAT.md`, rapport `veillee-donnees`) :
  `api.test.js` (deux sur les stats, un sur les tâches), relais média `remote-media` et « Polices locales » (chemin du
  worktree sous `/.claude/`). Les suites du lot (`schema-fingerprint`, rejeu, `gl-ensemble-unifie-*`) sont vertes.
- `npm run test:content` : 311 réussis, 0 échec, 11 sautés. Les deux tests de base du lot sautent sur la base de test,
  où un autre test charge les fiches de l'instantané sans rejouer les migrations (témoin : l'anecdote du lion d'avant
  la 411) ; ils passent sur la base du banc.
- `npm run build` et `npm run check:runtime` : verts.
- Tests de contenu G&L sur la base du banc (corpus réel) : 152 réussis, 2 échecs **hors lot**, déjà là avant :
  `gl-cases-adresse` (plateau 1, la base du banc n'a pas les écritures de prod du 23/11 mais passe le témoin
  `QCM0009`) et `gl-zones-piste-reponse` (13 termes du glossaire absents de la base du banc).
- e2e : aucun nommé par la fiche ; non lancés.
- Relectures : l'outil de lancement de sous-agents n'est pas disponible dans cette session ; j'ai appliqué moi-même les
  grilles de `.claude/agents/gl-relecteur-garde-fous.md` et `gl-relecteur-science.md` au diff des textes, des JSON et
  des migrations. Garde-fous : aucun mot interdit (tests), aucun « Non » dans un texte neuf, ni point médian, ni
  oiseau nommé, Souffle non personnifié (« plus vite que le Souffle » est parti), « la caravane » seulement pour la
  classe, adresse « vous » sur les cases. Science : voir les points « douteux » ci-dessous. Correction faite après
  relecture : le retour juste de `QCM0366` ne dit plus « mustélidé » ni « forêts boréales » (niveau 6e).

## Pour les règles

`docs/GL_TENIR_A_DEUX_REGLES.md` (lot `projection-4`, qui porte aussi `DEC-152`) :
- § « Tirage de la question » (M9, ligne 124) : « (20 %, une question sur cinq) » → « (10 %, une question sur dix) ».
- Liste des réglages (ligne 312) : « `questions_spirale` 20 (%) » → « `questions_spirale` 10 (%) ».
- Annexe, tableau des décisions, ligne M9 (ligne 396) : « une question sur cinq vient d'un biome déjà traversé » →
  « une question sur dix … » (ou laisser l'historique de M9 tel quel et ajouter `DEC-152`).

## À relire par Oliv

**Pistes écartées (règle du § 2)** :
- `cz-p3-06`, fiche Drosera : « Comme toutes les plantes vertes, elle fabrique sa nourriture avec la lumière du
  soleil ; … » contient mot pour mot la bonne réponse de `QCM0636` (« Avec la lumière du soleil. »). Proposition :
  « Comme toutes les plantes vertes, elle fabrique son sucre grâce au soleil, qui éclaire ses feuilles ; les insectes
  lui apportent seulement l'azote qui manque au sol. »
- `cz-p4-09`, mot « pergélisol » : « … les routes et les maisons construites dessus s'enfoncent et se fissurent. »
  reprend la bonne réponse de `QCM0385` (« Elles s'enfoncent et se fissurent. »). Proposition : « Quand il dégèle, le
  sol devient mou comme de la boue : les routes et les maisons construites dessus penchent, et des fentes apparaissent
  dans leurs murs. » Si Oliv juge que la phrase d'origine convient (elle dit la même chose que la réponse, mais sur
  la page d'un mot), il suffit de l'ajouter à la migration.

**Textes écrits par le lot** (la source demandait de les écrire) :
- `cz-p4-07`, fiche Bœuf musqué (fin de l'anecdote) : « Au printemps, il perd son épais duvet : pendant le court été
  de la toundra, il fait assez doux pour qu'il s'en passe. » (idée de la réponse de `QCM0124`, sans la recopier).
- `cz-p3-07`, fiche Sphaigne (« à vérifier ») : vérifiée contre `GQCM9303` (« On draine une tourbière… Que deviennent
  les plantes qui y vivaient ? » ; réponse « Elles disparaissent peu à peu. ») : la phrase de la source porte l'idée
  par la sphaigne et la tourbière, sans recopier la réponse (« disparaît » au singulier) ; écrite telle quelle.
- `QCM0275` `feedback_d` : « Pas encore : le pique-bœuf ne cherche pas la chaleur. Ce qu'il picore sur le dos de
  l'animal est une piste. »
- `QCM0197` `feedback_d` : « Pas encore : aucun champignon ne colore les feuilles. Leur vert vient d'un pigment : que
  devient-il en automne ? »
- `QCM0366` : `feedback_correct` « Oui : le glouton (ou carcajou) est un cousin de la belette. Trapu et très fort, il
  peut chasser des proies bien plus grandes que lui. C'est un symbole de la taïga sauvage. » ; `feedback_a` « Pas
  encore : le glouton ne quitte pas la taïga, même au cœur de l'hiver. Son surnom de « petit ours » est une piste. » ;
  `feedback_c` « Pas encore : le glouton vit sur la terre ferme, pas sous l'eau. Son surnom… » ; `feedback_d` « Pas
  encore : la lune ne change rien pour lui, il sort de jour comme de nuit. Son surnom… » ; `feedback_e` « Pas encore :
  le glouton mange surtout de la viande. Son surnom… ».

**Réécritures du rapport `veillee-donnees` appliquées mot pour mot** : notion du défi « recycleurs » ; `olu-64` (et
l'exemple) « Ils mangent du bois et des végétaux morts : ce sont des consommateurs, qui aident les décomposeurs. » ;
`QCM0010` « C'est un recycleur précieux : il mange les bouses, puis les décomposeurs du sol finissent le travail. » ;
`QCM0099` `feedback_c` « Pas encore. Les termites ne produisent pas de sucre : ils aèrent le sol et mangent le bois
mort. » ; lucane « Consommateur de bois mort (larves) » ; page de la savane « Ce que les chasseurs délaissent, les
vautours puis les termites le mangent, et les champignons et bactéries du sol (les *décomposeurs*) le ramènent à la
terre. »

**Relecture science, points douteux** (textes mot pour mot, non changés) :
- Page de la savane : les termites ne mangent pas les restes des proies des chasseurs (*Macrotermes* mange du bois,
  de l'herbe sèche, des feuilles), et l'erreur du jour d'Olu `olu-64` corrige justement « Les termites mangent de la
  viande. ». Proposition, alignée sur la biocénose : « Ce que les chasseurs délaissent, les vautours le mangent (les
  *charognards*), et les champignons et bactéries du sol (les *décomposeurs*) le ramènent à la terre. »
- Case « Tapis de glands » : « ceux qu'il oublie germeront au printemps » — beaucoup de glands oubliés germent, pas
  tous ; « certains germeront » serait plus juste.
- Réseau « Forêt tempérée » de `trame-reseaux.json` : le lombric (`SP0262`) et le lucane (`SP0081`) y sont encore
  `decomposeur` (détritivores, comme le termite). Ce réseau n'a pas de carte générique « Décomposeurs du sol » : passer
  le lombric en consommateur casserait la règle « un décomposeur à chaque niveau ». Hors de `DEC-149` : à décider
  (ajouter la carte `DEC` au réseau, ou garder).

## À faire par Oliv après la vague

Rien à poser : les migrations `412` et `413` passent au déploiement ; le cron synchronise `trame-reseaux`,
`defis-cases`, `trame-reparer`, `chasse-zones`, `reglages-defaut` et `olu-lignes` par empreinte (le réglage
`tenir_questions_spirale` est déjà à 10 en prod depuis le 16/12 ; l'import sans `--forcer` n'écrase rien).
L'orchestratrice peut constater après déploiement : plus aucun ancien texte de case (`gl_chapter_markers`), et les
cinq mots du glossaire (`GL0162`, `GL0239`, `GL0070`, `GL0245`, `GL0015`) et `GL0280` portent leur phrase en fin
d'`exemple` (je n'ai pas pu lire leur texte de prod).

## Ce que les lots suivants doivent savoir

- `case-1` : les descriptions des cases des plateaux 2 à 4 sont au « vous » après la migration `412` ; les libellés
  d'effet (`event_config_json.effects.*.label`) tutoient encore sur 16 textes (plateaux 1 à 4) : si la carte de la
  case les montre, ils sont à réécrire (hors de ce lot).
- `projection-4` : trois phrases des règles à mettre à jour pour la spirale (section « Pour les règles »).
- `olu-1` : `olu-64.correction` a changé dans `olu-lignes.json` (et la ligne des termites de `exemple/olu-lignes.json`).
- `npm test` : échecs connus hors lot, voir « Vérifications ».
