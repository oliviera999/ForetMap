# Rapport du lot `olu-1` — Olu : médaillon par monde, file en pause, « première fois » dite une fois

**État** : `faite`.

Branche `claude/gl-projection-olu-1`, créée depuis `origin/claude/gl-projection-integration` (`fc166b5`), fusionnée
avec `c75b5fe` (mesures de départ, documentation seule).

## Commits

| Commit | Étape |
| --- | --- |
| `8e2e0c9` | 1 — la file d'Olu se met en pause (`enPause`) |
| `35baee2` | 2 — une ligne « première fois » dite une fois sur un écran sans équipe |
| `edc62d9` | 3 — catalogue : variante `olu-pf-sous_le_voile-plusieurs`, `olu-96` et `olu-97` éteintes |
| `21c6155` | 4 — médaillon d'Olu par monde (prop `plateau`), branché sur la tablette d'équipe |
| `dd0f860` | fusion de l'intégration |
| `80f214a` | rapport, entrée `changelog.d/`, compte du catalogue dans `tests/content/gl-tenir-donnees.test.js` |
| `79098d6` | fusion de l'intégration (`cfaf413`, lot `cases-textes`) |

## Étapes livrées

1. **Pause** (`src/gl/hooks/useGlTenirOlu.js`) : nouvelle option `enPause`. Au début de la pause, le temps restant de
   la ligne en cours est gardé (`pauseRef`), la minuterie s'arrête et la ligne tient la bulle (si elle avait encore du
   temps) ; `lancerLaFile` ne fait rien en pause ; les évènements continuent d'alimenter la file (et `DEC-128` la
   filtre comme d'habitude). À la reprise : le temps restant repart, puis la file ; une ligne en cours ou en file
   dépassée pendant la pause tombe (`ligneDepassee`). L'instant `at` de la ligne avance de la durée de la pause (le
   retour à l'erreur du jour garde son compte). Sans `enPause` (ou `false`), aucun chemin ne change : tablette et
   console inchangées.
2. **Une fois** : fonction pure exportée `premieresFoisUneFois(designees, lignes, peutDire)`. Sur un écran sans
   `teamId`, les lignes « première fois » du lot sont groupées par identifiant ; une ligne qui nomme l'équipe,
   désignée pour au moins deux équipes, et dont la variante `<id>-plusieurs` est au catalogue, est remplacée par la
   variante (`{n}` = nombre d'équipes distinctes) ; sinon la première occurrence que l'écran sait dire. Écran
   d'équipe : rien ne change. Constante `SUFFIXE_PLUSIEURS = '-plusieurs'`.
3. **Catalogue** `data/gl/tenir/olu-lignes.json` et `exemple/olu-lignes.json` : ligne
   `olu-pf-sous_le_voile-plusieurs` ajoutée mot pour mot (`sources/textes.md`, § 5) ; `olu-96`, `olu-97` :
   `"actif": false` (l'exemple n'a que `olu-96`). Le serveur ne désigne jamais la variante : `clesPremiereFois` ne rend
   pas la clé `sous_le_voile_plusieurs` (assertion ajoutée : trois équipes sous le voile → trois `sous_le_voile`).
4. **Médaillon par monde** (`src/gl/components/tenir/GLOluBulle.jsx`) : prop `plateau`, fonction exportée
   `cleOluPortrait(plateau)` → `GL_olu_portrait_p1` … `_p4` ; repli sur `GL_olu_portrait`, puis sur `MascotSpeaker`.
   Le médaillon du monde vaut pour la note, la bêtise du jour et la bulle repliée. Branché sur la tablette :
   `GLTenirEcranEquipe` ajoute `plateau` (`gameState.game.chapter_plateau_number`) à l'objet `olu` passé à
   `GLTenirMoment`, qui le transmet à la bulle. Vérifié sur la base locale : après
   `GL_MEDIAS_TABLE_SEED=1 npm run db:migrate`, les quatre clés (et `GL_olu_portrait`, `_p4_taiga`) se résolvent
   (`resolveMediaByStableKey`). Sans `GL_MEDIAS_TABLE_SEED=1`, le semis ne tourne pas sous `NODE_ENV=test`, que la
   session exporte : c'est attendu.

## Étapes écartées

Aucune. Les constats O1, O3, O4 (b) et (c) ont été revérifiés sur le code : tous présents au départ.

## Choix faits sans demander

- **`lib/glTenirOlu.js` modifié (une ligne de liste)** : l'import refuse une ligne `premiere_fois` dont la `cle` n'est
  pas dans `PREMIERE_FOIS_CLES` (`lib/glTenirImport.js`, « cle inconnue »). Pour que l'import accepte la variante,
  `sous_le_voile_plusieurs` est ajoutée à `PREMIERE_FOIS_CLES`, sur le modèle de `comptes` (clé qu'aucun évènement ne
  désigne). `clesPremiereFois` n'est pas touchée : le serveur ne la désigne jamais (test). La fiche disait « une
  modification seulement si la variante était désignée » ; sans cette ligne, l'étape 3 n'était pas faisable.
- **Branchement tablette via `GLTenirMoment.jsx`** (hors liste de la fiche) : la bulle d'Olu de la tablette est rendue
  par `GLTenirMoment`, pas par `GLTenirEcranEquipe`. Modification minimale : une prop `plateau={olu?.plateau ?? null}`
  et le commentaire de la prop `olu`.
- **Pause sans ligne tenue** : si rien ne tenait la bulle au début de la pause, une ligne ordinaire peut encore
  remplacer la ligne affichée pendant la pause (comportement d'habitude, la bulle est cachée par l'écran) ; une ligne
  « première fois » arrivée pendant la pause attend la reprise et passe alors aussitôt.
- **`{n}`** compte les équipes distinctes désignées, même celles dont l'écran ne connaît pas le nom.
- **Doc de référence** : `docs/reference/gl/guide-du-mj.md`, § « Olu, l'aide et les visites guidées » — la phrase
  « Son portrait … se règlent une seule fois, côté ForetMap » devenait fausse sur la table : ajout du médaillon par
  monde, « portrait de repli » pour le réglage ForetMap.

## Contrats de test changés

- `tests/gl-ensemble-unifie-olu-premiere-fois.test.js` : 25 → 26 lignes « première fois » (catalogue et
  `GET /tenir/olu`) ; l'identifiant de la variante fait exception à la règle `olu-pf-<cle>` ; clés sans déclencheur :
  `['comptes', 'sous_le_voile_plusieurs']`.
- `tests/content/gl-olu-lignes-quand.test.js` : le moment `arrivee` n'est plus exigé (≥ 2 lignes) ; il doit au
  contraire n'avoir aucune ligne active ; nouveau test de la variante dans les deux fichiers.
- `tests/content/gl-tenir-donnees.test.js` : `olu-lignes` 126 → 127 lignes.
- Nouveaux : `tests-ui/gl/useGlTenirOlu.test.jsx` (« la file en pause », « une première fois dite une fois »),
  `tests-ui/gl/GLOluBulle.test.jsx` (« le médaillon du monde »). Aucun `data-testid` changé.

## Migrations

Aucune.

## Banc

Régime **fumée**, une passe à la fin (`GL_SIM_DB=foretmap_olu_1_sim`, graine 14), pendant qu'une suite `npm test`
tournait sur le même serveur MariaDB (interblocages rejoués, aucun fatal) :

- `ensemble-unifie` : 10/10 exécutions `ok`, `echecs` 0 ; aucune violation, aucun 5xx, aucune bourse d'une autre
  équipe, aucun mot interdit servi. Attendus manqués identiques à la mesure de départ (moyenne P1-P2 : voile, carnet,
  partGnomes ; P3 : voile ; P4 : voile, partGnomes, doublePlafond ; difficulté P1 : aucun ; P2-P3 : voile,
  partGnomes ; P4 : + doublePlafond).
- `multi-appareils` : 5/5 `ok`, `echecs` 0 ; attendus manqués : voile, partGnomes (un de moins qu'au départ).

**Banc vert.** Aucune alerte.

Deuxième passe après la fusion de `cfaf413` (lot `cases-textes`, migrations 412-413, `lib/glSettings.js`), sur une base
du banc refaite : `ensemble-unifie` 10/10 `ok`, mêmes attendus ; `multi-appareils` 5/5 `ok`, un seul attendu manqué
(equipesSousVoile). Après cette fusion : tests Olu backend et `schema-fingerprint` (49), `test:content` (324, 0
échec), `tests-ui/gl` (2 716) verts ; `npm test` complet non relancé (la fusion n'apporte rien sur le chemin d'Olu).

## Vérifications

- `npm run lint`, `npm run format:check` : verts.
- `npm run test:ui` : 963 fichiers, 8 139 tests, verts.
- `npm test` (après les changements) : 7 807 tests, 6 échecs, tous hors G&L et hors des fichiers du lot —
  `remote-media` (2), polices des tutoriels, `api.test.js` « assigned_count », et `security-access-controls.test.js`
  « R9 — tâche proposée par un élève » (« la tâche reste listée » : liste des tâches limitée, base de test locale
  chargée par deux passes complètes ; passait à la passe de départ). Départ : 7 échecs du même ordre (mesure de départ
  du chantier : 7 instables hors G&L). Tous les tests Olu / G&L verts.
- `npm run test:content` : vert après correction du compte de `gl-tenir-donnees` (309 tests, 13 ignorés).
- `NODE_ENV=production npm run build`, `npm run check:runtime` : verts.
- `npm run check:bundle` : rouge comme au départ, **CSS de `gl.html` 313 Ko avant et après** (aucune feuille touchée ;
  réparé par `css-1`). JS de connexion G&L 358,3 Ko.
- E2E : aucun nommé par la fiche, aucun lancé.
- Relecture : pas d'outil de sous-agent dans cette session ; grille de `gl-relecteur-garde-fous` appliquée à la main
  sur la ligne nouvelle et la phrase de doc : aucun mot interdit (`findForbiddenString` nul, testé), voile non
  personnifié (« sont sous le voile »), pas de point médian, pas de mélange tu/vous, mots du voyage respectés. Aucun
  contenu scientifique changé (pas de relecture science).

## Pour les règles

Rien : aucune phrase de `docs/GL_TENIR_A_DEUX_REGLES.md` ne devient fausse.

## À relire par Oliv

- Ligne nouvelle (texte fourni par la fiche, recopié mot pour mot) : `olu-pf-sous_le_voile-plusieurs` — « {n} équipes
  sont sous le voile. Il leur reste une fouille, et elles avancent encore : on en ressort vite. »
- Phrase ajoutée au guide du prof (`docs/reference/gl/guide-du-mj.md`) : « Sur la table de jeu, son médaillon change
  avec le monde du chapitre : otocyon (plateau 1), fennec (2), renard roux (3), renard polaire (4). »

## À faire par Oliv après la vague

Rien : le cron synchronise `olu-lignes` au déploiement (la variante et les deux lignes éteintes) ; le semis de la
médiathèque pose les quatre médaillons au démarrage quand la clé manque.

## Ce que les lots suivants doivent savoir

- **`projection-4`** : passer `enPause={masquee || OLU_SE_TAIT.has(surcouche)}` (ou l'équivalent) à `useGlTenirOlu`
  dans `GLProjectionOlu`, au lieu de seulement cacher la bulle ; et `plateau={gameState?.game?.chapter_plateau_number}`
  à `GLOluBulle`. La pause n'a pas de sortie propre : c'est l'écran qui la lève ; tant qu'il ne la lève pas, rien ne
  se dit (garde-fou « aucun état d'attente sans sortie » : la condition de pause doit être un état qui finit, dés,
  question, retour). La projection n'a pas de `teamId` : la règle « une fois » s'y applique d'office.
- `premieresFoisUneFois` groupe par lot d'évènements reçus ensemble ; deux lots séparés (deux relectures) ne sont pas
  fusionnés.
- Les lignes d'arrivée sont éteintes : le moment `arrivee` (`EVENT_MOMENTS.marker_arrival`) reste au moteur, sans
  ligne active.
