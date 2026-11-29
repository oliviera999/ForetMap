# Rapport du lot moteur-3 — Escalier et règles de séance

**État** : `faite` — les cinq étapes sont livrées, testées, le banc est vert, et les cinq captures de la fiche
sont faites (reprise du 29/11 au soir, voir « Reprise »).

Branche `claude/gl-decisions-moteur-3`, partie de `origin/claude/gl-decisions-integration` (`0361818`), fusionnée
trois fois avec l'intégration, sans conflit : à `f33bc31` (lot `contenu-3`, migration `394`), à `b667f9a` (lot
`contenu-4`, migration `395`), puis à `d472609` (correction du test `gl-learning-gating-newtypes`).

## Commits

| Commit | Étape |
| --- | --- |
| `0852016` | moteur-3.1 et moteur-3.2 (même commit) — escalier en cinq marches, une par jour ; sort Relance éteint par un réglage |
| `6707be7` | moteur-3.3 — la page témoin derrière la dernière équipe |
| `d9f4ae3` | moteur-3.4 — journal regroupé, bandeau du tour resté ouvert |
| `9cb90b6` | moteur-3.5 — Progression : autant de cases que l'équipe en paie |
| `978c9b8` | tests du lot rendus indépendants du catalogue chargé avant eux |
| `364d17e` | fusion de l'intégration (`f33bc31`) |
| `670b314` | deux tests alignés (coût de Progression, jet à faces fixes) |
| `aeac915` | rapport, fragment de changelog |
| `2da0ecd` | seconde fusion de l'intégration (`b667f9a`) |
| `4d6e5b1` | rapport mis à jour après la seconde fusion |
| `0d978b3` | troisième fusion de l'intégration (`d472609`) |
| (ce commit) | reprise : captures, un test rendu sûr, rapport `faite` |

## Étapes livrées

### moteur-3.1 — Escalier en cinq marches, une par jour

- `src/shared/glTenirEscalierCore.js` (miroir `lib/shared/` régénéré et commité) : le tableau de la fiche, mot pour
  mot. `ESCALIER_DERNIERE_SEANCE` vaut 5 ; le validateur `escalier_pas` de `lib/glTenir.js` et `normaliserPas` le
  suivent sans changement (vérifiés).
- **Une marche par jour** (`lib/glEscalier.js`) : `avancerTx({ motif: 'tour_clos' })` ne monte rien si la dernière
  montée a moins de 12 h. Le calcul de la date de référence est dans **une seule fonction**,
  `derniereMonteeDePlusDUnJourTx` (dernier évènement `escalier_pas`, sinon `gl_games.created_at`), comparée en SQL
  à `NOW()`. `motif: 'prof'` (« Ouvrir la suite ») n'est pas bridé.
- **Parties neuves seulement** : aucun code de rattrapage, aucune migration, la phrase de l'ancien texte n'est
  nulle part.
- Journal : `escalier_pas` porte dans `sorts` les seuls sorts **réellement ouverts** (filtrés par `sortOuvert` à
  l'écriture) ; le libellé compte donc « 2 sorts de plus » à la marche 5 par défaut, 3 quand Relance est allumé ;
  « trois sorts » à la marche 4.
- `GLTenirProfilPanel.jsx` : « le Marché, les derniers sorts ».
- `olu-lignes.json` (et `exemple/` pour les lignes qu'il porte) : `seance_escalier` de `olu-pf-defi_case` (2),
  `-sorts` (4), `-lumiere` (4), `-marche` (5), `-comptes` (5).
- Compléments de relecture : `surchargesDuProf` aligné sur la règle du jour (voir « Choix ») ; les deux tests
  signalés (`e2e/gl-tenir-escalier.spec.js`, `tests/gl-ensemble-unifie-escalier.test.js`) mis à jour.

### moteur-3.2 — Relance éteint par un réglage

- Réglage `gameplay.tenir_relance` (booléen, défaut `false`) : `DEFAULT_GAMEPLAY`, `TENIR_SETTING_KEYS`, registre,
  `reglages-defaut.json` et `exemple/` (`"relance": false`), valeur résolue `resolved.relance`. Aucune migration.
- Un seul point de fermeture : `SORTS_A_REGLAGE = { SL005: 'relance' }` et `sortOuvert` dans le cœur (plus
  `sortEteintParReglage`, exporté).
- **Lecteurs trouvés** (`git grep "gl_chapter_spells\|statut = 'officiel'" -- lib routes`) :
  - `lib/glSpellCast.js` (lancement, liste des sorts proposés) et `lib/glArriveeSuspendue.js` : passaient déjà par
    `sortOuvert` ; rien à changer.
  - `lib/gl/gamesRuntime.js` (`game.chapter_spells` de l'état d'une partie, lu par le grimoire et l'assistant) :
    servait tous les sorts du chapitre, escalier ou non. **Filtré par `sortOuvert` en partie « Tenir »** : un sort
    fermé (réglage **ou marche pas montée**) n'y est plus. Voir « Choix ».
  - `lib/glCeQuiChange.js` (« Tes nouveaux sorts » du camp) : n'annonce plus un sort éteint par son réglage.
  - `lib/glButDeLAnnee.js` : ne lit que la Consécration ; rien à changer.
  - `routes/gl/spells.js` : `GET /api/gl/spells?spellCodes=` et `/spells/:code` servent la fiche d'un sort par son
    code (pas une liste lançable) — laissés tels quels ; les routes d'administration ne sont pas des écrans d'élève.
- `olu-41` : une ligne du moment `sort` est tirée au hasard parmi toutes celles du moment, quel que soit le sort.
  `GET …/tenir/olu` ne la sert donc que si `sortOuvert(resolved, 'SL005')` (`lignesServies`, `LIGNES_DE_SORT`).
- Textes posés mot pour mot : `olu-pf-marche`, libellé de la case des réglages, ligne de l'éditeur des sorts
  (le serveur sert `eteintParReglage` dans les réponses `…/admin/spells/:code/tenir`).
- Rien n'est supprimé (`glArriveeSuspendue`, effet `reroll`, « Garder ce jet », « Jets en attente »).

### moteur-3.3 — Page témoin

- `poserPageTemoinTx` : la zone endormie au plus grand `rang_case` inférieur ou égal au rang de la dernière équipe
  encore en route (`rangDeLaDerniereEquipeTx`, hors camp ; pion pas posé = départ) ; sinon la règle d'avant
  (`choisirZoneTemoin`, pur). Une seule page témoin par partie.
- Projection : rien d'ajouté. Elle porte déjà un libellé d'état « pâlie » (`GLProjectionView.jsx`, états des pages).

### moteur-3.4 — Journal et tour resté ouvert

- **Journal, à la présentation** (`regrouperJournal`, appelé par `routes/gl/journal.js` pour une partie « Tenir ») :
  les pages d'ouverture en une ligne, deux lectures de la même page par la même équipe à moins de 60 s en une.
  Choix de la présentation plutôt que de l'insertion : le replay, Olu et le diagnostic lisent ces évènements un par
  un.
- **Console** : `round.resteOuvert` et `round.ouvertLe`, calculés par la base dans `loadRoundRow` ; bandeau dans
  `GLTourScreen.jsx`, texte de la fiche, bouton « Clore le tour ». Rien d'automatique.

### moteur-3.5 — Progression

- Effet : `pas_libre`, `cout_par_case`, `max_cases` connus des quatre (validateur partagé par le chargeur et
  `lib/glSpellTenirEdit.js`, modèle `move_delta` de `glSpellTenirForm.js`, `effetPublic`). `SL002` dans `sorts.json`
  et dans la table de repli. `exemple/sorts.json` non touché.
- Application et coût comme la fiche : 400 `SPELL_PARAM_DELTA`, 409 `NO_PATH` (contrôlé à l'ouverture du pot **et**
  rejoué au lancement, la transaction annulant le débit), coût `cout_par_case × |delta|` par `resolveRequired(spell,
  params)`. Refus de bourse : 409 `SPELL_GEMMES_CASES`, avant tout pot.
- Liste des sorts proposés : `coutParCase`, `deltaMin`, `deltaMax`, `effetPublic` ; `cout` y vaut le prix d'une
  case ; le sort n'est proposé que si une case est payable.
- Écran : `GLSpellCastEffectParams.jsx` lit ses bornes sur `GET …/tenir/sorts` (l'assistant lui passe `gameId`,
  seul changement de `GLSpellCastWizard.jsx`). Sens, nombre (− et +), prix ; rien de grisé ; 44 px.
- Journal, `olu-40`, libellé du réglage, deux champs de l'éditeur des sorts : textes de la fiche.
- Tests du recalage : un `PUT …/SL002/tenir` garde les trois champs ; l'entrée copiée est complète ; le garde-fou
  « déplacer une autre équipe » ne refuse pas Progression.

## Étapes écartées

- Constat « le test de contenu compare les sorts de l'escalier à `ouverture_par_chapitre["1"]` (vers la l. 187) » :
  cette assertion n'existait pas. **Ajoutée** à `tests/content/gl-tenir-donnees.test.js` (elle était annoncée par le
  commentaire du cœur).
- `mig-relance` : sans objet (fiche).

## Reprise (29/11, soir)

- **Fusion** de `origin/claude/gl-decisions-integration` (`d472609`), sans conflit.
- **Captures** (`docs/captures/gl-decisions/moteur-3/`), prises sur le build de production de l'arbre fusionné,
  par un scénario Playwright temporaire (non versionné), sous le verrou :
  - `profil-escalier-cinq-marches.png` : console, « Jeu en direct », escalier à la séance 3 sur 5 ;
  - `bandeau-tour-reste-ouvert.png` : « Le tour du 28 novembre est resté ouvert. Le clore ? » et son bouton ;
  - `journal-partie-neuve.png` : la ligne « Les équipes reçoivent les pages d'ouverture. » ;
  - `progression-choix-des-cases.png` : compte d'élève, « Avancer », « Reculer », − et +, « 2 cases : 4 gemmes » ;
  - `reglages-sort-relance.png` : la case « Sort Relance (éteint par défaut ; …) ».
  Pas de capture « avant » : ces écrans n'avaient ni bandeau, ni choix de cases, ni case Relance.
- **Build** de production refait ; `check:bundle` : 509,9 Ko pour 510. **e2e** de la fiche rejoués sur ce build :
  3 passés.
- **`npm test` complet sur une base recréée** (`DROP` puis `CREATE DATABASE foretmap_moteur_3_test`, `DB_NAME` et
  `TEST_DB_NAME` forcés) : 7 215 tests, 7 205 passés, 8 rouges.
  - `remote-media` : 3 lignes rouges (plus leur suite), attendues.
  - **`api.test.js`, 3 rouges** (`GET /api/stats/me/:studentId` ×2, `GET /api/tasks/:id/logs`), ForêtMap. Rejoué seul,
    trois fois : ces trois-là passent, c'est un **autre** test du même fichier qui tombe à chaque fois (« GET
    /api/tasks côté élève expose assigned_count global »). Rejoué seul sur un instantané de l'intégration **sans ce
    lot** : même échec. Hors lot (aucun fichier ForêtMap touché), dépendant de l'état de la base.
  - **`gl-ensemble-unifie-souffle`, 1 rouge, du lot** : « tour suivant : un seul dé… ». Le dé unique est tiré au
    sort ; une fois sur six il mène à l'autre case Souffle, qui s'applique aussitôt depuis que Relance est éteint.
    J'avais corrigé l'attendu de `un_de_prochain_tour` (`0852016`) mais pas celui de `vue.unDe`, deux lignes plus bas.
    Corrigé dans ce commit ; rejoué seul dix fois : 0 échec.
  - `gl-learning-gating-newtypes` : vert (correction de l'intégration).
- **Banc** (instantané de `0d978b3`, graine 14, 5 exécutions) : `ensemble-unifie` et `multi-appareils` en code 0,
  0 violation, 0 erreur 5xx, 0 fuite. `ensemble-unifie` : les huit lignes du tableau « après 3.5 », à l'identique.
  `multi-appareils` : carnet 40 %, écart -0,82, gemmes 0,90, reculs 0,6, voile 25/40, pages 7,4.
- **Alertes de banc après 3.5** : acceptées par l'orchestratrice comme expliquées par `DEC-100` (trajectoires
  changées à graine égale ; Lumière + 0,2 sur une seule exécution, dans le bruit). Elles restent écrites plus bas.
- **Prod, lu par l'orchestratrice à 18 h 05** : `SL002` et `SL005` ont `modifie_interface_at` nul, aucun sort n'a
  été réglé depuis l'interface. La synchronisation posera donc le nouvel effet de Progression : la réserve de
  « À poser en prod » est levée.

## Choix faits sans demander

- **Escalier remis par le prof** (`surchargesDuProf`) : il repart de la séance que les clôtures de tour auraient
  atteinte **à une marche par jour** (`seanceParJoursTx` : + 1 par tour clos plus de 12 h après la montée
  précédente, la création d'abord), au lieu de « tours clos + 1 ». Les avances du prof ne se rejouent pas (c'était
  déjà le cas).
- **`game.chapter_spells` filtré par `sortOuvert`** : la fiche demande que tout lecteur qui montre un grimoire
  d'élève passe par `sortOuvert`. Conséquence au-delà de Relance : en partie « Tenir » avec escalier, l'onglet des
  sorts et le sélecteur de l'assistant ne listent plus les sorts d'une marche pas montée (ils étaient listés et
  refusés au lancement). Vaut aussi pour le prof.
- **Bandeau « tour resté ouvert »** : l'appui enchaîne les gestes existants jusqu'à `clos`. D'une phase `jeu` (ou
  `ouverture`), il passe au souffle avec « le voile dort » (aucun dé gris pour un tour oublié), puis clôt.
- **Relance dans les tests** : `exemple/reglages-defaut.json` porte `"relance": false`, comme le fichier réel ; les
  suites de l'arrivée en suspens allument le réglage dans leur préparation (`RELANCE_ALLUMEE`, passé à
  `createTenirGame({ settings })`).
- **Refus du lancement de Relance éteint** : même code que l'escalier (409 `SPELL_ESCALIER`, « Ce sort s'ouvre plus
  tard dans le chapitre. »). Aucun écran ne le propose : seul un appel forgé le lit.
- **Progression** : `NO_PATH` et le manque de gemmes sont refusés dès l'ouverture du pot (pas seulement au
  lancement) ; les bornes servies comptent les bourses des **présents** et la réserve ; un pot repris avec un autre
  nombre de cases est réaligné.
- **`tests/gl-tenir-economie-globale.test.js`** : le jet qui précède Progression passe de « tiré au sort » à des
  faces fixes (voir « Vérifications »).
- **Fixture des sorts** (`tests/helpers/glTenirFixtures.js`) : synchronisation forcée du catalogue réel à chaque
  suite (une suite qui importe `exemple/sorts.json` laissait `SL002` sous son ancienne forme, l'empreinte ne le
  voyait pas).
- **Banc** : le scénario `escalier` vieillit de 13 h la création de la partie et sa dernière montée avant chaque
  séance (`tools/gl-sim/chapitre.js › vieillirEscalier`), dans la base `_sim` seulement. Les robots lisent
  `deltaMax` sur `GET …/tenir/sorts` avant de lancer Progression.

## Fichiers d'un autre couloir touchés (minimal)

- `routes/gl/games/tenir.js` : l'appel de `surchargesDuProf`, et `GET …/tenir/olu` (filtre de `olu-41`).
- `routes/gl/spells.js` : champ `eteintParReglage` des quatre réponses `…/tenir`.
- `lib/gl/gamesRuntime.js`, `lib/glCeQuiChange.js`, `lib/glTenirOlu.js` : lecteurs de sorts (étape 3.2, point 3).
- `routes/gl/market.js`, `src/gl/hooks/useGlTenirEquipe.js`, `src/shared/glTenirPermissionsCore.js` : un numéro de
  séance dans un commentaire.
- `src/gl/styles/gl-tenir.css` : six lignes pour les boutons du choix de cases (44 px).
- `tests/gl-ensemble-unifie-souffle.test.js`, `tests/gl-tenir-demandes.test.js`, `tests/gl-tenir-seuil.test.js`,
  `tests/gl-tenir-economie-globale.test.js`, `tests/gl-journal-tenir-exhaustif.test.js`,
  `e2e/gl-tenir-tablettes.spec.js` : attendus qui supposaient Relance ouvert ou Progression à 1 gemme.
- `docs/GL_TENIR_A_DEUX.md` (ligne C1), `.claude/skills/gl-tenir-moteur/SKILL.md` (escalier, sort à réglage).

## Contrats de test changés

Ceux de la section 8 de la fiche, tels quels, plus :

| Contrat | Avant | Après |
| --- | --- | --- |
| `game.chapter_spells` (partie « Tenir ») | tous les sorts du chapitre | les sorts ouverts (`sortOuvert`) |
| `escalier_pas.sorts` (évènement, réponse de « Ouvrir la suite ») | sorts de la marche | sorts réellement ouverts |
| `surchargesDuProf(demandees, { actuelles, toursClos })` | `toursClos` | `{ actuelles, seance }` (`seanceParJoursTx`) |
| `GET …/admin/spells/:code/tenir` (et `PUT`, `POST`) | — | `eteintParReglage` |
| `GET …/tenir/sorts`, `SL002` | `cout: 1` | `cout: 2` (prix d'une case), `coutParCase`, `deltaMin`, `deltaMax`, `effetPublic` |
| Refus de Progression | 400 `SPELL_PARAM_DELTA` | + 409 `NO_PATH` (« Le chemin s'arrête avant. »), 409 `SPELL_GEMMES_CASES` |
| `spell_effect` `move_delta` au journal | « … : +1 case » | « … : le pion avance d'une case » |
| `round` (vue du tour) | — | `resteOuvert`, `ouvertLe` |
| Journal, `feuillet_discovered` d'ouverture | une ligne par page | une ligne, `teamId: null`, `payload: { source, regroupe, pages }` |
| `EFFECT_TEMPLATES.move_delta` (éditeur) | `choix: [-1, 1]` | `pas_libre`, `cout_par_case: 2`, `max_cases: 6` |
| test-id nouveaux | — | `gl-tour-reste-ouvert`, `gl-tour-reste-ouvert-clore`, `gl-spell-pas-libre`, `gl-spell-pas-prix`, `gl-spell-tenir-eteint` |
| Fixtures | — | `RELANCE_ALLUMEE` ; `enableTenirSettings` pose `gameplay.tenir_relance: false` |

## Migrations

Aucune. Le réglage prend son défaut dans le code et dans `reglages-defaut.json` ; l'effet de Progression arrive par
`sorts.json`.

## Banc

Régime **seuils**. Graine 14, 5 exécutions, base `foretmap_moteur_3_sim`, `gl:sim:db` avant chaque scénario. Les
passes « après » tournent sur un instantané du commit (hors de l'arbre de travail). Toutes : code 0, **0 violation,
0 erreur 5xx, 0 fuite de bourse**, aucun arrêt.

`ensemble-unifie` — avant (`0361818`) = mesures de départ du chantier, à l'identique. Après 3.1 + 3.2 (`0852016`) :
**identique à l'avant, exécution par exécution** (les robots du banc ne lancent jamais Relance : l'éteindre ne change
ni la dépense ni les trajectoires). Après 3.5 (`9cb90b6`) :

| Classe · plateau | carnet | écart L-G | gemmes sorts/élève | reculs Lumière | voile méd/moy % | pages trouvées |
| --- | --- | --- | --- | --- | --- | --- |
| moyenne · P1 | 20 % → 20 % | -0,10 → -0,10 | 0,83 → 0,90 | 0 → 0 | 25/15 → 25/15 | 7,4 → 7,4 |
| moyenne · P2 | 20 % → 20 % | 0,14 → 0,14 | 0,73 → 0,76 | 0 → 0 | 0/20 → 0/20 | 6,0 → 6,0 |
| moyenne · P3 | 20 % → 20 % | -3,05 → -2,29 | 0,68 → 0,69 | 0,2 → 0,2 | 50/50 → 50/55 | 8,6 → 8,8 |
| moyenne · P4 | 20 % → 0 % | 1,50 → **0,72** | 0,74 → 0,65 | 0 → 0 | 25/30 → 25/40 | 7,2 → 7,0 |
| difficulté · P1 | 20 % → 20 % | 2,28 → 2,28 | 0,70 → 0,79 | 0,4 → 0,4 | 50/40 → 50/40 | 6,0 → 6,0 |
| difficulté · P2 | 0 % → 0 % | -1,74 → -1,74 | 0,82 → 0,89 | 0 → 0 | 25/30 → 25/30 | 5,2 → 5,2 |
| difficulté · P3 | 0 % → 0 % | 0,80 → **-0,02** | 0,75 → 0,88 | 0,4 → **0,6** | 75/70 → 100/85 | 7,0 → 6,4 |
| difficulté · P4 | 0 % → 0 % | -0,02 → 0,00 | 0,82 → 0,92 | 0,2 → 0,2 | 75/70 → 75/70 | 5,8 → 6,0 |

Attendus manqués après 3.5 : ceux du départ (`partGnomes`, `equipesSousVoile` en moyenne P2 et P4, `doublePlafond`
en moyenne P4), plus `carnetComplet` en moyenne P4 (une exécution sur cinq perd son carnet complet) et
`equipesSousVoile` en difficulté P3 (100 %).

**Alertes, toutes dues à l'étape 3.5 (les deux premières passes sont identiques au départ)** :

- `ecartLicornesGnomes` à plus de 25 % du départ : moyenne P4 (1,50 → 0,72), difficulté P3 (0,80 → -0,02),
  difficulté P4 (-0,02 → 0,00, soit 0,02 case). Dans les trois cas l'écart **se rapproche de zéro**.
- `reculsLumiere` en hausse : difficulté P3, 0,4 → 0,6 — **une** exécution sur cinq (la première) gagne un recul.

Explication : la décision `DEC-100` change le prix et la portée de Progression (2 gemmes la case au lieu d'une,
plusieurs cases d'un coup). À graine égale, les exécutions où une équipe lance Progression changent de trajectoire à
partir de ce lancement (positions, bourses, donc les tours suivants et, en classe « difficulté » qui garde ses
bourses d'un plateau à l'autre, les plateaux suivants). En difficulté P3, quatre exécutions sur cinq gardent leurs
reculs de Lumière ; la première change en bloc (voile 50 → 100 %, pages 8 → 5, écart -0,4 → -4,5, un recul de
plus). Le lien avec la Lumière est donc **indirect** (une trajectoire différente, pas une règle de la Lumière
touchée) : je le tiens pour expliqué par la décision et je ne bloque pas, mais c'est à l'orchestratrice d'en juger.
Aucun réglage n'a été touché.

Demandes de la fiche pour la troisième passe : aucune baisse d'`equipesSousVoilePct` (il monte : moyenne P3 et P4,
difficulté P3) ; dépense en sorts au plus à +17 % (difficulté P3), loin du doublement. Progression ne devient pas
un moyen d'acheter sa sortie du voile : à 2 gemmes la case, les équipes en lancent un peu moins (sorts lancés par
chapitre : 9,8 → 9,2 en moyenne P1, 10,0 → 7,4 en moyenne P4).

Écart de cases entre l'équipe la plus avancée et la dernière au camp : le banc ne le mesure pas (`summary.json` ne
porte pas le rang des équipes) ; la mesure la plus proche est `ecartLicornesGnomes`, ci-dessus.

`multi-appareils` (moyenne P1 ; varie d'une passe à l'autre, même au départ) : avant, sur un instantané de `0361818`,
écart -0,65, gemmes 0,64, reculs 0,4, voile 50/45, pages 5,8 ; après 3.1 + 3.2 : -2,78, 0,59, 0,2, 25/35, 7,2 ;
après 3.5 : -1,63, 0,87, 0,4, 50/45, 6,6. Code 0 à chaque passe. (La première passe « avant » de ce scénario a
tourné pendant que j'éditais `lib/` : je l'ai refaite sur un instantané propre, c'est celle qui est donnée.)

`escalier` (`--runs 1 --seed 14`) : va au bout (4 séances, fin par le camp), code 0, et **atteint la marche 5** —
quatre évènements `escalier_pas` (`tour_clos`) aux marches 2, 3, 4, 5 ; la marche 5 annonce `SL036` et `SL004`.

Passe finale sur le commit de fusion (`364d17e`, avec `contenu-3`) : les trois scénarios en code 0, 0 violation,
0 erreur 5xx, 0 fuite. `ensemble-unifie` : les huit lignes du tableau « après 3.5 », à l'identique. `multi-appareils` :
écart 0,09, gemmes 0,65, reculs 0,6, voile 50/45, pages 7,4. `escalier` : au bout, marche 5.

Passe sur la seconde fusion (`2da0ecd`, avec `contenu-4`) : les trois scénarios en code 0, 0 violation, 0 erreur 5xx,
0 fuite ; `ensemble-unifie` encore identique au tableau « après 3.5 » ; `multi-appareils` : écart -1,81, gemmes 0,95,
reculs 0,2, voile 50/60, pages 7,0 ; `escalier` : au bout, marche 5.

## Vérifications

- `npm run lint` (0 erreur), `format:check`, `sync:shared-cores:check` : verts.
- `npm run test:ui` : 885 fichiers, 6 952 tests, verts (arbre fusionné).
- `npm test` (seconde fusion, `2da0ecd`, arbre livré) : 7 199 tests, 7 177 passés, 20 rouges, **aucun du lot** — quatorze tests ForêtMap (tâches, référents, inscrits, `api.test`, anti-LVE), les trois de `remote-media`, et `gl-learning-gating-newtypes` (intermittent sur l'intégration seule aussi). `test:content` (256 passés, 8 sautés) et `test:ui` (885 fichiers, 6 952 tests) rejoués sur cet arbre : verts. Les e2e n'ont pas été rejoués après cette seconde fusion (elle n'apporte à `src/` qu'un fichier de données, `src/gl/data/zones_feuillets.json`) ; `lint`, `format:check` et `sync:shared-cores:check` y sont verts.
- `npm test` (première fusion, `364d17e`) : 7 141 tests, 7 121 passés, 18 rouges.
  - **Deux du lot, corrigés ensuite (`670b314`) et rejoués seuls, verts** : `gl-tenir-simulation-7nov` (attendait
    Progression à 1 gemme) et `gl-tenir-economie-globale`, test E4 — devenu intermittent : le jet tiré au sort du
    test précédent, quand il tombait sur la Trame 2, l'appliquait aussitôt (Relance éteint), et E4 ne la recevait
    plus dans le même tour. 2 échecs sur 8 avant correction, 0 sur 8 sur l'intégration seule, 0 sur 10 après (jet
    à faces fixes). Je n'ai pas relancé la suite entière après ces deux corrections de test.
  - **Hors lot** : onze tests ForêtMap (tâches, référents, inscrits, `api.test` : instables sous charge, la liste
    change d'une passe à l'autre), les trois de `remote-media` (chemin de l'arbre de travail sous `.claude/`), et
    `gl-learning-gating-newtypes` (intermittent : rouge une fois sur deux sur l'intégration seule aussi).
  - Passes précédentes : `0852016` (10 rouges : 3 du lot corrigés dans le commit, 6 hors lot), `9cb90b6` (16 rouges
    : 7 du lot, dus à l'ordre des suites — le catalogue d'exemple restait chargé —, corrigés par `978c9b8`).
  - Une erreur de ma part : j'ai lancé trois essais d'un fichier de test pendant que la suite entière tournait
    sur la même base. Les tests de la fin de cette passe ont pu en être dérangés ; les fichiers du lot ont tous
    été rejoués seuls ensuite.
- `npm run test:content` : vert (arbre fusionné : 234 passés, 8 sautés faute de copie de prod).
- Import strict à blanc sur la base du banc : tous les catalogues passent (`reglages-defaut`, `sorts`,
  `olu-lignes` compris) ; seul `qcm-feedbacks-zones` est refusé, pour les écarts déjà connus du lot contenu-1.
- `npm run build` (production), `check:bundle` : 509,9 Ko pour 510 (inchangé : le lot ne touche pas l'entrée
  ForêtMap). `check:runtime` : « installation conforme ».
- e2e sous le verrou, rejoués sur le build de l'arbre fusionné : `gl-tenir-escalier.spec.js` et
  `gl-tenir-tablettes.spec.js`, 3 passés. Le parcours des
  tablettes allume Relance (il éprouve « Garder ce jet ») ; sans cela, une péripétie pouvait recouvrir l'écran
  entre deux gestes. Captures suivies par git restaurées.
- Relecteurs : je ne peux pas lancer de sous-agent ; grille de `gl-relecteur-garde-fous` appliquée à la main sur le
  diff (textes, JSON, routes). Rien relevé : aucun mot interdit, aucune ressource créée (Progression ne fait que
  débiter), bornes de Progression servies à la seule équipe concernée, aucun état d'attente nouveau, tableau
  inchangé, aucun type d'évènement nouveau. `gl-relecteur-science` : sans objet (aucun contenu scientifique).

## Pour le § 0 des règles

- « 23/11 : escalier en cinq marches, une marche par jour au plus. »
- « 23/11 : la page témoin se pose derrière la dernière équipe. »
- « 29/11 : le sort Relance est éteint par un réglage, rallumable ; 18 sorts ouverts par défaut. »
- « 29/11 : Progression avance ou recule du nombre de cases choisi, 2 gemmes la case. »
- « 24/11 : le nouvel escalier ne vaut que pour les parties neuves. »

## À relire par Oliv

Textes de la fiche, posés mot pour mot : `olu-pf-marche`, `olu-40`, `effet_court` de `SL002`, « Les équipes
reçoivent les pages d'ouverture. », « Le tour du {date} est resté ouvert. Le clore ? », « Avancer », « Reculer »,
« 1 case : 2 gemmes », « {n} cases : {prix} gemmes », « Le chemin s'arrête avant. », les quatre libellés du journal,
les libellés des réglages et de l'éditeur.

Textes que j'ai dû poser et qui ne sont pas dans la fiche :

- « Pas assez de gemmes pour 1 case. » : la fiche donne « … pour {n} cases. » ; j'accorde au singulier.
- Refus d'un nombre de cases invalide (400, appel forgé seulement, l'écran ne le propose jamais) :
  « Progression : un nombre de cases entier, de 1 à 6. » (ou « …, 1 au moins. » sans plafond).
- Étiquettes d'accessibilité des boutons − et + : « Une case de moins », « Une case de plus ».
- Bouton du bandeau : « Clore le tour » (libellé déjà présent sur la console).
- La date du bandeau s'écrit « 23 novembre » (jour et mois, jour lu par la base).

Points de règle :

- **Création et marche 1** (fiche, section 11) : codé tel quel. Une partie créée le matin même de la séance 1 ne
  monte pas à la clôture de son premier tour. Pour décider que la création ne bride pas, c'est une ligne dans
  `derniereMonteeDePlusDUnJourTx`.
- **Marche 2 au journal** : le défi de case s'ouvre maintenant à la séance 2, et la ligne « Séance 2 : du nouveau »
  ne le dit pas (aucun libellé donné). Proposition : ajouter « le défi de case » à `ESCALIER_LABELS`.
- **`olu-pf-erreur_du_jour`** (séance 2) dit « … et la jauge de Lumière monte », alors que la jauge ne se montre
  plus qu'à la séance 4. Hors fiche : non touché.
- **Plafond de 6 cases**, `max_cases` : choix de Claude (fiche).
- **Banc et Progression** : voir ci-dessus ; le voile recouvre un peu plus d'équipes, pas moins.

## À poser en prod

- Rien à écrire par connecteur. `gameplay.tenir_relance` n'a pas de ligne en base : le défaut du code (éteint)
  s'applique. Les catalogues `sorts`, `olu-lignes` et `reglages-defaut` se rechargent seuls au déploiement.
- **Si `SL002` porte `modifie_interface_at` en prod** (sort réglé depuis Contenus → Sortilèges), la synchronisation
  ne posera pas le nouvel effet : toucher « Revenir à la version du fichier » sur Progression, ou y saisir
  `{ "type": "move_delta", "pas_libre": true, "cout_par_case": 2, "max_cases": 6, "appliquer_case": false }` et un
  coût de 2. À vérifier par lecture avant la vague.
- De même pour `SL005` : s'il a été passé « proposé » en prod, il reste fermé même réglage allumé (les deux
  fermetures s'additionnent) ; ce lot n'y touche pas.

## À faire par Oliv après la vague

- Vérifier sur l'écran d'une équipe : Relance n'est pas proposé (18 sorts), Progression affiche « 2 💎 » et son
  texte « … 2 gemmes par case ».
- Clore le tour 3 de la partie 16 (le bandeau le proposera), ou ranger la partie. Les parties 16 et 17 relisent le
  nouveau tableau : créer une partie neuve pour la séance 1, **la veille** (ou toucher « Ouvrir la suite »).
- Un chapitre 1 joué en quatre séances : « Ouvrir la suite » à la séance 4 pour ouvrir le Marché.

## Ce que les lots suivants doivent savoir

- **moteur-4** : `sortOuvert(resolved, code)` ferme aussi un sort éteint par réglage ; une suite qui a besoin de
  l'arrivée en suspens passe `settings: RELANCE_ALLUMEE` à `createTenirGame`. `resolveRequired(spell, params)` et
  `requiredFor(game, spell, { teamId, params })` prennent les paramètres du pot. Le bonus d'une question de case ne
  s'ajoute pas à Progression (rien n'a été fait dans ce sens).
- **ecrans-4** : le bandeau `gl-tour-reste-ouvert` de `GLTourScreen.jsx` est à garder dans la refonte ; `round.resteOuvert`
  et `round.ouvertLe` sont dans toute vue du tour.
- **Tests à la date** : un test qui attend une montée de l'escalier à la clôture vieillit la création de la partie
  (`UPDATE gl_games SET created_at = created_at - INTERVAL 13 HOUR`) ou ses évènements `escalier_pas`.
- **fin-2** : les deux docs du prof (essentiel, déroulé) restent à aligner sur les cinq marches et la marche par
  jour ; `docs/reference/gl/` est à jour pour ce lot.
