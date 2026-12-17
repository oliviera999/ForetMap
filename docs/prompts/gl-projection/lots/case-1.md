# Lot `case-1` — La carte de la case

Couloir `projection` · vague 2 · attend : `projection-4`, `cases-textes` · banc : fumée · migration : — · Opus, effort
élevé.
Décisions : `DEC-138`, `DEC-139` (O1), `DEC-143`. Audit : `sources/audit.md`, § 6 et § 7 (O1) ; maquette
`Projection_carte_de_la_case_voile_A.jpg`. Textes : `sources/textes.md`, section 2.

## Constat (code lu sur `1a8922c`, prod lue le 16/12)

- En « Tenir », aucun écran ne montre ce que dit une case : la projection avait seulement, six secondes, une phrase
  d'arrivée dans le bandeau (`GLProjectionEquipeActive`, `phraseDArrivee` dans `src/gl/utils/glProjectionColonne.js`) ;
  `projection-4` l'a retirée. La tablette dit « Vous avancez de… » (`retourDuJet`, `src/gl/utils/glTenirMoment.js`).
- La fenêtre de case du jeu classique (`GLMarkerEffectPopover`) est coupée partout en « Tenir »
  (`markerArrivalEnabled={false}`) ; elle applique des effets, elle ne sert pas ici.
- Les descriptions sont déjà servies à la projection (`state.markers[].description`, `lib/glMarkerRow.js`) ; l'effet
  appliqué est dans l'évènement `marker_effect` (`payload.effectSummary`, moteur, Sentier compris), suivi d'un `move`
  `source: 'marker_effect'` quand la case déplace l'équipe (`skipDestinationEffects`). **Ne lis jamais
  `effet_mecanique`** (champ d'auteur de l'ancien jeu, cœurs).

## Étapes

1. **Rang de surcouche** `case` dans `GL_OVERLAY_ORDER` (`src/gl/utils/glOverlayQueue.js`), entre `des` et `moment` :
   une aide (une question ou une péripétie la ferme d'office). `case` rejoint `OLU_SE_TAIT` (Olu se tait, sa file
   attend : lot `olu-1`).
2. **Composant** `src/gl/components/tenir/projection/GLProjectionCarteCase.jsx`, monté par `GLProjectionView`
   (lecture seule et pilotée, toutes surfaces) :
   - **quand** : à l'arrivée d'une équipe par son jet (`move` avec `fromDice`), par la case de plus d'une bonne réponse
     (`move` avec `bonus`) ou par le vent de la caravane (`vent_caravane`), **après** les dés et l'avance du pion
     (même attente que le geste suivant, `jetFiniJusqua` / `DEC-130`) ;
   - **pas de carte** : case question (`event_type` `quiz`, la question s'affiche elle-même), départ (`start`), arrivée
     au camp (`story` ou `arrivee_camp`), péripétie tirée (`peripetie` dans le même lot d'évènements), équipe posée par
     un sort, case sans description ni effet ;
   - **contenu** : symbole gravé de la case (`casesEnPastilles` / `GLSymboleGrave`) et libellé (1,3 em, gras),
     description (1 em, trois lignes au plus), effet = `effectSummary` du `marker_effect` de cette arrivée (1,1 em,
     gras ; rien s'il est vide), et, si un `move` `source: 'marker_effect'` a suivi, « Puis : {libellé de la case
     d'arrivée}. Cette case ne se joue pas. » ;
   - **où** : sur le plateau, accrochée à la case (anneau doré autour de la case et trait de rappel vers la carte),
     du côté opposé au pion qui vient d'arriver (case dans la moitié gauche : carte à droite, et l'inverse ; même
     règle verticale), jamais par-dessus un pion, jamais hors du plateau ; 18 em de large au plus ;
   - **durée** : 8 s, ou jusqu'au geste suivant de l'équipe (fouille ou sonde armée, question ouverte, « Nous avons
     fini ») ; en pilotée, un toucher la ferme ; mouvement réduit : même durée, sans animation.
3. **Tablette d'équipe** : sous la ligne « Vous avancez de… » de la carte du moment (`GLTenirMoment`), la description
   de la case en italique ; pas de seconde fenêtre. Modification minimale dans le couloir `ecrans`, dite dans ton
   rapport.
4. `phraseDArrivee` : supprime-la si plus rien ne l'utilise (et ses tests), sinon dis qui l'utilise.

## Ce qui ne change pas

Le moteur et l'effet des cases ; les textes du moteur (`formatTenirCaseEffet`) ; la question de case.

## Tests

`GLProjectionCarteCase.test` : carte présente sur une case à effet (nom, description, effet), sur une case qui
déplace (« Puis : … »), absente sur une case question, au départ, au camp, avec une péripétie ; placement opposé au
pion ; fermeture à 8 s et au geste suivant ; file des surcouches (une question la ferme). E2e projection en
1024 × 768, 1280 × 800 et 1920 × 1080 : un jet qui pose une équipe sur une case à effet → carte lisible, pion visible.
Test de la tablette : description sous « Vous avancez de… ». Captures `docs/captures/gl-projection/case-1/`.

## Fichiers

Peut toucher : `src/gl/components/tenir/projection/*`, `src/gl/components/tenir/GLProjectionView.jsx`,
`src/gl/utils/glOverlayQueue.js`, `src/gl/utils/glProjectionColonne.js`, `src/gl/components/tenir/GLTenirMoment.jsx`
(la description seulement), `src/gl/styles/gl-tenir.css` (règles de la carte), leurs tests, les e2e de projection,
`docs/GL_TENIR_A_DEUX_REGLES.md` (une phrase dans « La projection » et dans la carte du moment),
`docs/captures/gl-projection/case-1/`, ton rapport.

## Vérifications

`npm run test:ui`, `npm test`, `npm run build`, `npm run check:bundle`, e2e G&L de projection et de la tablette (sous
le verrou), banc fumée, relecture `gl-relecteur-garde-fous`.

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
- `cases-textes` : après la migration `412`, les descriptions des cases P2 à P4 sont au « vous ». Les libellés
  d'effet (`event_config_json.effects.*.label`) tutoient encore sur 16 textes (P1 à P4) : si la carte de la case les
  montre, signale-le dans « À relire par Oliv » avec une proposition au « vous » (ne les écris pas en base).
