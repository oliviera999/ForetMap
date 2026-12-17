# Lot `projection-4` — La projection « le plateau d'abord »

Couloir `projection` · vague 2 · attend : `olu-1`, `flou-1` · banc : fumée · migration : — · Opus, effort élevé.
Décisions : `DEC-137` (titre, faits, jetons), `DEC-139` (Olu unique), `DEC-141` (flou en lecture seule), `DEC-143`
(pas de tablette au tableau, vidéoprojecteur non HD), `DEC-148` (indices de l'équipe active au tableau pendant sa fouille,
étape 11), `DEC-149` et `DEC-152` (règles, étape 10). D7 tient en lecture seule (aucun indice en projection quand les
équipes ont leur tablette). Audit : `sources/audit.md`,
§ 2 à 5, § 7 (O2, O4, O5), § 10.2 ; maquettes `Projection_carte_de_la_case_voile_A.jpg` (sans la carte, qui est
`case-1`) et `Projection_question_de_zone_flou.jpg`. Textes : `sources/textes.md`, sections 3 et 4.

## Constat (code et captures sur `1a8922c` ; captures `docs/captures/gl-recette/projection-3/`)

- **Plateau trop petit, de taille instable** : grille `7fr / 3fr` à rangées pleine largeur (bandeau, erreur d'Olu,
  pied « faits »), prises sur la hauteur du plateau (`src/gl/styles/gl-tenir.css`, `.gl-projection` vers la
  ligne 1578 et ses variantes `--olu`, `--pilotee`). Une peinture 16:9 occupe 32 à 46 % de l'écran en 1920 × 1080,
  13 à 28 % en 1280 × 720, et change de taille quand la ligne d'arrivée ou l'erreur d'Olu paraît.
- Police `clamp(20px, 1.4vw, 32px)` : plancher de 20 px, donc tout grossit sous 1080 px de haut ; en 720 p le bandeau
  passe sur trois ou quatre lignes (180 px).
- **Colonne qui déborde** : `.gl-projection__cote { overflow-y: auto }` ; en pilotée, Lumière, carnet et bulle d'Olu
  passent sous le bord (captures `commande-1`, `commande-2`) ; en 720 p, la quatrième équipe est coupée.
- **Question de lecture coupée en 720 p** : choix 3 et 4 et bouton « Tenir » hors champ (capture
  `lecture-2-question-1280x720`).
- **Bug de spécificité** : `.gl-projection .gl-btn { font-size: 0.75em }` (vers la ligne 1638) l'emporte sur
  `.gl-projection-commande__geste { font-size: 1.3em }` : les gestes de l'équipe sortent à 0,75 em, ceux du prof
  (sélecteur renforcé `.gl-projection .gl-appui-long__bouton.gl-btn`) à 1,2 em.
- Hiérarchie du bandeau inversée (titre du monde en 2 em) ; réglages du prof projetés ; pied « faits » vide en début
  de tour puis redondant ; textes à 0,6-0,75 em.
- **Deux Olu** (`ProjectionErreurOlu` avec `MascotSpeaker`, et `GLProjectionOlu` avec le médaillon) ; la file d'Olu
  continue quand il « se tait » et n'est pas vidée au changement de phase (le hook n'a ni `phaseDAbord` ni `round`
  ici).
- En lecture seule, la projection ne floute que pour une question de case (`questionsPoseesEnProjection`) : pas pour
  une question de zone ou de lecture posée sur une tablette.

## Étapes

1. **Grille** (paysage, largeur ≥ 1024 px **et** rapport ≥ 3:2) :
   `font-size: clamp(14px, min(1.4vw, 2.5vh), 32px)` ; colonnes `minmax(0, 1fr) 24vw` ; rangées
   `auto auto minmax(0, 1fr)` ; zones `'bandeau colonne' 'plateau colonne' 'sous colonne'`. Le plateau a le rapport
   de son image (`aspect-ratio` de l'image chargée, 1376 / 768 par défaut), `width: 100%`, `max-height` de la place
   restante, aligné en haut : **sa taille ne change plus pendant le tour**. Les variantes `--olu`, `--pilotee`,
   `--pilotee.--olu` disparaissent (plus de rangée qui pousse le plateau).
   **4:3 et 5:4** (`min-width: 1024px` et `max-aspect-ratio: 3/2`) : `font-size: clamp(14px, 2.5vh, 32px)` ; bandeau,
   plateau pleine largeur, bande d'Olu, puis une bande basse en grille : les quatre équipes côte à côte, puis Lumière
   et carnet. Sous 1024 px de large : l'empilement actuel.
2. **Bandeau d'une ligne**, au-dessus du plateau seulement, `white-space: nowrap`, points de suspension sur l'action :
   « Tour {n} · {phase} » (1 em), l'action de l'équipe active (1,5 em, gras, couleur d'accent ; textes actuels de
   `actionDeLEquipeActive`), « voile : case {n} » avec le pictogramme (1 em, couleur du texte, toutes phases), le
   sablier (1,35 em). **Sortent** : le titre du monde (`DEC-137` ; `titreDeProjection` reste utilisé par la carte du
   camp), « Puis : … », la ligne d'arrivée (`GLProjectionEquipeActive`, `phraseDArrivee` : la carte de la case la
   remplace au lot suivant ; d'ici là elle n'est plus affichée), et les outils du prof (étape 4).
3. **Sous le plateau, Olu seul** (2 lignes au plus, absent s'il se tait) : `GLProjectionOlu` passe à `useGlTenirOlu`
   `round` (la bêtise du jour devient sa ligne de fond, comme sur la tablette : `ligneErreurDuJour`, `GLOluBetise`),
   `phaseDAbord: true`, `enPause: masquee || surcouche de OLU_SE_TAIT` (lot `olu-1`) et le numéro de plateau (médaillon
   par monde). `ProjectionErreurOlu` disparaît ; en pilotée, « Qui l'a trouvée ? » et les boutons d'équipe (texte
   actuel `OLU_QUI_LA_TROUVEE`, geste `oluCorrige`) se placent sous la bulle. La bulle quitte la colonne.
4. **Colonne pleine hauteur**, quatre étages, `overflow: hidden`, **rien ne défile** : (1) la commande (pilotée
   seulement), gestes à 1,3 em réellement appliqués, « Nous avons fini » en bouton secondaire (contour), dernière puce,
   « Main à : … » dessous ; (2) les équipes dans l'ordre du tour (`round.ordre`), l'active cerclée, la suivante marquée
   « ensuite », une ligne mascotte + nom + case, une ligne de mentions et compteurs fusionnés à 0,85 em ; (3) un seul
   bloc élastique, coupé en fondu : les cases à venir de l'équipe active avant son jet (seulement les cases à effet ou
   à symbole, 5 lignes au plus, libellé 0,9 em, effet 0,85 em), sinon « Pages à faire tenir », sinon rien ;
   (4) toujours visibles : la Lumière sur une ligne, **le carnet en jetons** (`DEC-137` : un jeton par page ; pointillé
   = dort, vert = trouvée, bleu = tenue, gris = pâlie ; liseré à la couleur de l'équipe qui l'a trouvée ; nom
   accessible : `sources/textes.md` section 4) ; sous eux, en petit et sur le poste du prof seulement, « Activer le
   son » (tant qu'il n'est pas activé), l'interrupteur « Les élèves jouent au tableau » (surface tableau seulement) et
   le bouton qui ouvre la carte de la page.
5. **Pied « faits »** : retiré pendant le tour (`DEC-137`) ; « Ce qui change » (au camp) passe dans la carte du camp.
6. **Tailles** : plancher 0,85 em pour tout texte qu'un élève lit ; la règle `.gl-projection .gl-btn` ne vise plus que
   les outils du prof et « Voir le plateau ».
7. **Surcouches** : question de case, question de lecture et commande en mode question couvrent la cellule du plateau
   **et** la bande d'Olu ; à partir de 4 choix, sur deux colonnes quand la hauteur manque (`max-height: 800px`) ; le
   bouton de validation est toujours visible (en dernier recours, la liste des choix défile, jamais le bouton). Le
   moment fort se centre sur la cellule du plateau.
8. **Lecture seule, question de zone ou de lecture** (`DEC-141`) : le plateau prend `is-question-ouverte` (jeton
   `--gl-flou-question` de `flou-1`) tant qu'une question est ouverte, lue dans le journal : `fouille` au verdict
   `zone` d'une équipe, sans `page_trouvee` ni `pas_encore` (`kind: 'chasse'`) de cette équipe après ; `page_lue`
   sans `page_tenue` ni `pas_encore` (`kind: 'lecture'`) après ; borne de durée comme `QUESTION_POSEE_MAX_MS`. Une
   carte neutre par-dessus (`sources/textes.md`, section 3), **jamais le texte d'une question de zone** (il dirait où
   dort la page). En pilotée, rien ne change : la question s'affiche en grand, l'équipe y répond là.
9. **Carte « À la prochaine séance »** : un parchemin centré : titre, page du jour, « Les défis à préparer », puis en
   bas à droite le geste du prof (« Ouvrir le tour », appui long) et « Voir le plateau ». Sans page : la phrase de
   `sources/textes.md`, section 4. Aucun moment fort du voile ne reste par-dessus après le passage à `clos` (vérifie).
10. **Règles** : réécris `docs/GL_TENIR_A_DEUX_REGLES.md`, § 3, « La projection » (bandeau, colonne, Olu, jetons,
    plus de faits marquants, flou en lecture seule, plus la phrase « La projection et la console du prof ne changent
    pas » de `DEC-107` pour la projection) ; `docs/reference/gl/guide-du-mj.md`, « La projection ». Dans le même
    passage des règles : (a) les lignes l. 26 et 445 qui disent encore « Lancer 2 dés » / « Pas maintenant » prennent
    le texte de `rapports/des-1.md`, « Pour les règles » (chantier « recette », `DEC-149`) ; (b) § M9 et § 13 :
    `questions_spirale` **10** (« une question sur dix »), prod 10 ; `surface` prod **tableau** ; `chapardeur` prod
    **true** (« rallumé le 16/12/2026 ») ; `delai_fiche_secondes` prod 3 600 inchangé (`DEC-152`) ; (c) la règle D7
    (« pas d'indices en projection ») reçoit son exception de l'étape 11 (`DEC-148`).
11. **Indices au tableau pendant la fouille** (`DEC-148`, Oliv, 16/12 : « Indices dans la colonne ») : en surface
    **tableau** (pilotée), pendant la fouille ou la sonde de l'équipe active, l'étage (3) de la colonne montre, à la
    place des cases à venir, « Les indices de {équipe} », puis les indices des pages qui dorment encore, numérotés,
    texte entier, 0,9 em (la même liste que la carte du moment de la tablette, `DEC-106`, même source et même
    ordre) ; coupés en fondu si trop longs, jamais de défilement. La liste disparaît dès la fin de la fouille (geste
    « Arrêter de fouiller », fouilles épuisées, question de zone posée, changement d'équipe ou de phase). En 4:3, elle
    prend la place de la bande basse le temps de la fouille. **En lecture seule (surface tablette), rien ne change** :
    D7 tient, l'équipe a ses indices sur sa tablette. Aucun polygone, aucune zone, aucun état « chaud / froid » n'est
    ajouté à l'écran. Avec ces indices, la ligne d'Olu `olu-pf-chercher` (« … lisez un indice, puis touchez le paysage
    là où il vous mène ») devient juste au tableau : ne la change pas. Test e2e : surface tableau, fouille de l'équipe
    active → liste visible avec le bon nombre d'indices ; fin de fouille → liste partie ; surface tablette → jamais de
    liste ; captures 1024 × 768, 1280 × 800, 1920 × 1080.

## Ce qui ne change pas

Aucune route, aucun droit, aucune donnée ; la projection copiée sur un autre poste reste en lecture seule ; aucune
bourse, aucun indice, aucun nom d'élève ; les gestes et leurs portes (`commandeOuverte`, appui long du prof) ; la
console.

## Tests

Tests d'écran de `GLProjectionView` et de la commande (contrats changés à lister : bandeau sans titre, plus de
`gl-projection-faits` pendant le tour, carnet en jetons, `gl-projection-olu` remplacé par la bulle unique). E2e
`e2e/gl-tenir-projection*.spec.js` en **1024 × 768, 1280 × 800**, 1280 × 720 et 1920 × 1080 : en 16:9, la peinture
occupe au moins 50 % de la surface ; sa boîte ne change pas entre le début du tour et après un jet ; aucun débordement
de la colonne (`scrollHeight <= clientHeight`) ; le bouton de validation d'une question de lecture est dans la
fenêtre ; la taille calculée de `[data-geste]` vaut au moins 1,2 fois celle du corps ; un seul Olu à l'écran ; en
lecture seule, plateau flouté et carte neutre pendant une question de zone. Captures `docs/captures/gl-projection/
projection-4/` aux quatre tailles (tour ouvert, jet, question, fouille, fin de tour).

## Fichiers

Peut toucher : `src/gl/components/tenir/GLProjectionView.jsx`, `src/gl/components/tenir/projection/*`,
`src/gl/utils/glProjectionColonne.js`, `src/gl/styles/gl-tenir.css` et `src/gl/styles/gl-table.css` (règles
`.gl-projection*` seulement), leurs tests, les e2e de projection, `docs/GL_TENIR_A_DEUX_REGLES.md` (« La
projection »), `docs/reference/gl/guide-du-mj.md`, `docs/captures/gl-projection/projection-4/`, ton rapport.

## Vérifications

`npm run lint && npm run format:check`, `npm run test:ui`, `npm test`, `npm run build`, `npm run check:bundle`
(signale le dépassement CSS préexistant de `gl.html` plutôt que de le « corriger »), e2e G&L de projection (sous le
verrou), banc fumée, relecture `gl-relecteur-garde-fous` (textes).

## À poser en prod

Rien.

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
- `olu-1` : dans `GLProjectionOlu`, passer `enPause` à `useGlTenirOlu` (Olu se tait pendant une surcouche : dés,
  question, retour…) au lieu de seulement cacher la bulle, et `plateau={gameState?.game?.chapter_plateau_number}` à
  `GLOluBulle`. La pause n'a pas de sortie automatique : la condition doit être un état qui finit (garde-fou « aucun
  état d'attente sans sortie »). La projection n'a pas de `teamId` : « première fois » dite une fois d'office.
- `cases-textes` : trois phrases de `docs/GL_TENIR_A_DEUX_REGLES.md` à mettre à jour pour la spirale à 10 % (M9
  ligne 124, réglage `questions_spirale` ligne 312, annexe M9 ligne 396) : voir la section « Pour les règles » de
  `rapports/cases-textes.md`.
- `flou-1` : `.gl-projection__board.is-question-ouverte` lit déjà le jeton du flou.
- `css-1` : les commandes de la projection pilotée prennent désormais 1,3 em et 64 px de haut (l'allure de
  `gl-tenir.css`).
