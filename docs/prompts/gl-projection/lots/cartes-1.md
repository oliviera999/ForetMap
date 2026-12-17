# Lot `cartes-1` — Les cartes en papier visibles dans l'app (rôle, bilan, Lumière)

Couloir `projection` · vague 2 · attend : `case-1`, `medias-2` · banc : fumée · migration : — · Opus, effort élevé.
Décisions : `DEC-156` (rôle illustré), `DEC-157` (bilan Team Spirit en cartes), `DEC-158` (moment Lumière) — Oliv,
16/12 à 15 h 51 : « 1 à 4 », sur les options de Claude (le papier reste l'objet ; l'app montre le visuel là où il aide
un geste ou rend visible ce qui est réussi, jamais une équipe qui a perdu une carte).

## Constat (code lu sur `1a8922c` ; images versées le 16/12)

- Le rôle n'apparaît que sur la tablette : la plaque de la carte du moment (`GLTenirMoment.jsx`, `plaque`,
  `plaqueDeRole` de `src/gl/utils/glTableDeJeu.js`, libellés `ROLES_TENIR` et `roleDuGeste` de
  `src/shared/glSortMomentsCore.js`). **La projection ne montre aucun rôle** (`src/gl/components/tenir/projection/*`,
  commande pilotée comprise) : au tableau, sans tablette — la surface par défaut en prod depuis le 16/12 — rien ne dit
  qui agit.
- Le bilan Team Spirit (`src/gl/components/mj/GLTeamSpiritPanel.jsx`, ouvert par `GLTourScreen.jsx` en phase `souffle`
  ou `clos`) montre six cases numérotées 1 à 6 ; il enregistre `cartesGardees` et la liste `cartes` des numéros retirés.
- Les élèves ne voient jamais leurs cartes Team Spirit à l'écran ; la Lumière gagne 1 par carte gardée (règles v4.1,
  § 11) et sa jauge ne se montre qu'à partir de la séance 4 (escalier).
- Images dans `data/gl/medias-table/` (semées au déploiement) : `GL_carte_job_<peuple>_<rôle>` et
  `GL_carte_ts_<peuple>_<carte>` (README du dossier). Le peuple d'une équipe est connu de l'écran (mascotte, cadre).

## Étapes

1. **Rôle illustré** (`DEC-156`). Une fonction pure `carteDeRole(geste, effectif, peuple)` → clé d'image
   (`gestionnaire` pour `lancer`, `eclaireur` pour `fouiller`, `operateur` pour `repondre` et `sonder` — à quatre,
   `assistant`, comme `roleDuGeste` —, `secretaire` pour `lire`, `assistant` pour `jeter`), testée. Sur la **tablette**
   (carte du moment), la vignette (hauteur 3,2 em, coins arrondis, ombre légère) se pose à gauche de la plaque, qui
   garde son texte. Sur la **projection pilotée** (commande, au-dessus du geste principal), la vignette (hauteur 4,5 em)
   et le nom du rôle en 1,4 em, sans « à toi » (la projection parle à la classe) : « Gestionnaire », puis le geste. En
   lecture seule, la colonne marque l'équipe active de la même vignette, plus petite (2,4 em), quand un geste l'attend.
   Sans image (clé absente), le texte seul, comme aujourd'hui. `alt` = le nom du rôle. « Toute l'équipe » : pas de
   vignette.
2. **Bilan en cartes** (`DEC-157`). Dans `GLTeamSpiritPanel`, chaque case numérotée devient la vignette de la carte du
   peuple de l'équipe, dans l'ordre des règles : 1 et 2 `question`, 3 `ecoute`, 4 `orga`, 5 `regles`, 6 `equipe`
   (`DEC-160`, Oliv : « Les 6 »). Un toucher
   retire la carte : elle se grise (opacité 0,35, niveaux de gris) et porte « retirée » pour les lecteurs d'écran ; un
   second toucher la rend. Le format enregistré ne change pas (mêmes numéros) ; les anciens bilans s'affichent comme
   avant. Cibles ≥ 44 px ; tablette et poste du prof.
3. **Moment Lumière** (`DEC-158`). Quand le prof enregistre le bilan d'une séance (la route `teamSpirit`), un évènement
   public sans détail par équipe (`lumiere_bilan`, payload : `{ cartesGardees: <total de la classe>, seance }`) ; la
   projection le joue comme un moment fort de 6 s, avant la carte « À la prochaine séance » : les vignettes des cartes
   gardées (au plus 12, mélangées, des deux peuples) montent vers la jauge, puis « La caravane garde {n} cartes : la
   Lumière grandit. » ; tant que la jauge est cachée (séances 1 à 3), sans jauge : « La caravane garde {n} cartes. ».
   **Jamais** le nombre d'une équipe, jamais une carte retirée, jamais d'ordre entre équipes. Mouvement réduit : les
   cartes apparaissent sans voler. Un second enregistrement du même bilan ne rejoue pas le moment.
4. **Tests** : unitaires (`carteDeRole`, ordre des cartes du bilan) ; e2e : tablette avec vignette du rôle ; projection
   pilotée avec vignette au-dessus du geste ; bilan, un toucher grise une carte, l'enregistrement garde les mêmes numéros ;
   moment Lumière après le bilan, puis carte de fin. Captures 1024 × 768, 1280 × 800, 1920 × 1080.
5. **Règles et guide** : `docs/GL_TENIR_A_DEUX_REGLES.md` § 2 (rôles : la vignette), § 3 (projection), § 11 (bilan en
   cartes, moment Lumière) ; `docs/reference/gl/guide-du-mj.md`.

## Ce qui ne change pas

Le serveur ne lit jamais un rôle ; la Lumière se calcule comme avant ; les cartes restent en papier ; aucune carte n'est
montrée à une autre équipe ni en projection avec le nom d'une équipe.

## Fichiers

Peut toucher : `src/gl/components/tenir/GLTenirMoment.jsx`, `src/gl/components/tenir/projection/*`,
`src/gl/components/tenir/GLProjectionView.jsx`, `src/gl/components/mj/GLTeamSpiritPanel.jsx`, `src/gl/utils/`
(nouvelle fonction), `src/shared/glSortMomentsCore.js` (export seulement), `lib/glTour.js` et la route du bilan (évènement
`lumiere_bilan`), `src/gl/styles/gl-tenir.css`, `gl-table.css`, tests, règles, guide, `changelog.d/`, ton rapport.

## Recalé après la vague 1 (orchestratrice, 17/12/2026)

La vague 1 (`cases-textes`, `olu-1`, `voile-1`, `flou-1`, `css-1`, `medias-2`) est sur `main` (PR #881). Ses rapports
sont dans `docs/prompts/gl-projection/rapports/` ; lis la section « Ce que les lots suivants doivent savoir » de ceux
que ce lot touche. Pour tous :
- Un style du jeu connecté (projection, voile, carte de la case, flou, table) va dans `gl-tenir.css`, `gl-table.css`
  ou une feuille chargée à la demande, jamais dans ce que charge l'écran de connexion (`css-1`, plafond 228 Ko,
  223,8 Ko à la clôture). Ces deux feuilles l'emportent désormais sur les feuilles partagées (`.shared-btn`…) à
  précision égale, comme en développement. Les jetons de `.gl-table` sont à la fin de `gl-theme.css`.
- Le flou derrière une question est le jeton `var(--gl-flou-question)` : ne jamais réécrire sa valeur (`flou-1`).
- `check:bundle` : le JS de ForêtMap est à 510,9 Ko pour un plafond de 511 ; un lot qui y ajoute du code doit en
  retirer autant ou le charger à la demande.
- Le shell exporte `DB_NAME=foretmap_test`, que dotenv n'écrase pas : exporte `DB_NAME` et `TEST_DB_NAME` à tes bases
  dédiées. Le scratchpad est partagé entre sessions de lot : travaille dans un sous-dossier au nom de ton lot. Ne fais
  pas tourner `npm test` et le banc en même temps (interblocages MariaDB) ; restaure `docs/captures/` après les e2e
  (`git checkout -- docs/captures/gl-projection`) sauf tes propres captures.
- `medias-2` : les images de `data/gl/medias-table/` sont en WebP ; une image nouvelle s'ajoute en WebP,
  `empreintes-png.json` ne se touche pas.
- `css-1` : le gros bouton de la carte du moment et « Pas maintenant » ont pris l'allure de `gl-tenir.css`.
