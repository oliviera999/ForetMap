# Rapport du lot ecrans-11 — Les moments forts et les sons du tour

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

**faite** (branche `claude/gl-decisions-ecrans-11`, partie de `c899f49be`).

## Commits

| Commit      | Étape                                                                                  |
| ----------- | -------------------------------------------------------------------------------------- |
| `a2a8e68b9` | ecrans-11.1 — quatre moments forts du tour en projection                               |
| `423715134` | ecrans-11.2 — Olu en portrait : médaillon peint et note épinglée                       |
| `7bef445e9` | ecrans-11.3 — la couleur du monde, et la nuit polaire                                  |
| `2eaac74d0` | ecrans-11.4 — la péripétie illustrée par la scène du monde                             |
| `a4c769514` | ecrans-11.5 — les sons du tour, la musique qui pâlit, « Sons du jeu » (+ changelog)    |
| `5593a73f2` | correctif 11.1 — le premier pas du voile (hors du chemin → case 1) fait son moment fort |
| `e1b4a637d` | correctif 11.1/11.5 — le camp se lit à l'arrivée des équipes (voir « Choix »)          |
| `e2383c1d1` | correctif 11.3 — boutons secondaires lisibles la nuit ; docs du camp                   |
| `3e859c5b7` | captures en replis                                                                     |
| suivant     | rapport                                                                                |

## Étapes livrées

- **11.1** — `src/gl/components/tenir/GLMomentFort.jsx`, monté par `GLProjectionView` seul. Quatre
  moments, 3 s au plus, un à la fois par la file des surcouches (nouveau rang `moment`, entre
  `retour` et `gain`), jamais au-dessus d'une question (né pendant une question : oublié ; une
  question qui s'ouvre le ferme), oublié s'il attend plus de 10 s, bandeau immobile de 2 s en
  mouvement réduit, rien table éteinte. Décoratif (`aria-hidden`). Module du monde :
  `src/gl/utils/glMondeDeLaTable.js` (monde en cours, scènes, teintes, nuit).
- **11.2** — `GLOluBulle` avec `table` : médaillon `GL_olu_portrait` (72 px tablette, 112 px
  projection ; repli `MascotSpeaker` dans un cercle de laiton), note épinglée (−1,5°, posée en
  0,35 s, rien d'animé en mouvement réduit). Console du prof : rendu d'avant (aucune prop).
- **11.3** — `data-biome`, `data-sous-biome`, `data-nuit` et `--gl-biome-ambient` sur la racine de
  la tablette, de l'écran d'équipe du compte et de la projection (`racineDuMonde`). Teinte sur le
  filet du bandeau, les bords des cartes et des lignes, le halo de la carte du moment et du
  plateau de la projection. Nuit polaire : parchemin → `#0f1d2e`, encre → `#eef2f6`, plateau
  `brightness(0.85)`.
- **11.4** — `GLPeripetieOverlay` avec `table` et `monde` : scène en fond assombrie à 35 %
  (`--gl-ombre`), texte sur carte de parchemin ; parchemin sans scène ; sans table, l'affichage
  d'avant.
- **11.5** — `glVoyageurSounds.js` : sons du tour (`playTourSound`, bruit filtré, bois / verre,
  motifs), `glTourSons.js` (rattachements, pur), `useGlTourSons` (projection, tablette),
  `useGLPlateauMusic` + `MusicPlayer` (`palir` : la musique pâlit), libellé « Sons du jeu ».

## Étapes écartées

Aucune.

## Choix faits sans demander

1. **Le camp se lit à l'arrivée des équipes, pas à la fin de la partie.** La fiche proposait
   `auCamp` (partie `ended`) « à vérifier » : vérifié en e2e, la projection se ferme quand la
   partie finit (« Cette projection est fermée. ») et ne voit jamais `ended`. Le moment « Le
   camp » naît donc quand une équipe de plus arrive au camp (`tour.teams[].auCamp`), avec les
   figurines des équipes déjà au camp ; le son du camp à l'arrivée de la première équipe
   (évènement `arrivee_camp`, `payload.premiere`). `auCamp` reste lu, au cas où.
2. **Il n'existe pas de carte « Au camp »** (ni ecrans-7 ni ecrans-8) : la scène du camp est posée
   dans le moment fort, par-dessus la projection, à chaque arrivée d'équipe.
3. **« Le tour s'ouvre »** : `round.number` qui augmente, tour non clos (pas seulement la phase
   `ouverture` : la projection peut lire le tour déjà passé en jeu). **« Le voile avance »** :
   `voilePosition` qui augmente, y compris son premier pas (−1 → 0).
4. **Le monde en cours** : celui de la musique (case la plus avancée jamais atteinte), comme la
   fiche le proposait ; il sert à la teinte, à la nuit, au camp et à la péripétie (« le biome » de
   la péripétie = le monde en cours, pas la case de la péripétie).
5. **Les teintes et la nuit vivent dans le JS, pas dans la feuille.** La fiche voulait les teintes
   dans `gl-table.css` ; le cliquet des couleurs (`tests/color-tokens-guard.test.js`, 648 littéraux
   hexadécimaux en CSS, déjà atteint) refuse tout nouveau littéral. Les valeurs sont dans
   `glMondeDeLaTable.js` (seule source, test AA), posées en variables CSS sur la racine
   (`styleDuMonde`) ; la feuille ne fait que les lire. Même raison : les fils et le feu des moments
   forts empruntent des jetons existants (`--accent-warning-solid`, `--accent-bark`,
   `--accent-sparkle`, `--accent-warning-deep`).
6. **Images clés à part** : `src/gl/styles/gl-table-anim.css` (importée par `GLMomentFort` et
   `GLOluBulle`), car chaque règle de `gl-table.css` doit être sous `.gl-table`
   (`tests-ui/gl/gl-table-typographie.test.jsx`).
7. **Olu en projection** : la projection ne monte pas `GLOluBulle` (l'erreur du jour d'Olu y a son
   bloc, lot ecrans-2, que je n'ai pas le droit de toucher à l'étape 2). La taille 112 px est prête
   (`surface="projection"`), testée, non montée.
8. **Sons au tableau seulement après « Activer le son »** (même condition que la musique) ; le
   geste crée aussi le contexte audio. Sur la tablette, le premier toucher débloque le contexte.
9. **Rafales** : quatre sons au plus par lecture, espacés de 450 ms ; la première lecture ne sonne
   jamais ; l'oiseau ne « se pose » pas au premier chargement du carnet.
10. **La musique pâlit** : le filtre (`MediaElementSource` + `BiquadFilter`) n'est branché que si le
    contexte audio tourne et que la piste vient de la même origine (sinon la musique se tairait) ;
    autrement, le volume pâlit seul. Descente en 0,4 s, tenue jusqu'à 3 s, retour en 2 s.
11. **La nuit polaire** : un bouton secondaire posé sur la nuit (carte du moment, tiroir,
    péripétie, projection) prend l'encre claire — vu sur capture : « Activer le son » et les puces
    de la carte du moment étaient sombres sur sombre.
12. **Biome sans teinte** (`mangrove`, `prairie_steppe`, `desert_froid`, `transition`) : `data-biome`
    posé, aucune teinte, les accents gardent leur couleur de base (replis des `var()`).

## Contrats de test changés

| Contrat                                       | Avant                    | Après                                                                                     |
| --------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------- |
| `GL_OVERLAY_ORDER`                            | sept rangs               | `moment` ajouté entre `retour` et `gain` (`tests-ui/gl/glOverlayQueue.test.jsx`, une ligne) |
| Libellé de `modules.voyageur_sounds_enabled`  | « Sons du voyageur »     | « Sons du jeu » (aide : coupe aussi les sons du tour)                                     |
| `gl-olu-bulle`                                | paragraphe « OLU : … »   | gardé, dans une note épinglée (`gl-olu-note`) avec `gl-olu-medaillon` ; console inchangée |
| `gl-peripetie-overlay`                        | panneau clair            | gardé ; `gl-peripetie-scene` (`data-scene` image / parchemin) et `gl-peripetie-carte`     |
| `soundScore`                                  | huit sortes              | + `des`, `bonne-reponse`, `pas-encore`, `oiseau-pose`, `page-trouvee`, `page-tenue`, `lumiere-palier`, `chapardeur`, `camp` |
| Racine tablette / projection                  | —                        | `data-biome`, `data-sous-biome`, `data-nuit`, `--gl-biome-ambient`, `--gl-nuit-*`         |
| `MusicPlayer`                                 | —                        | prop `palir`, attribut `data-palir` ; `GL_PROJECTION_SON_KEY` vit dans `glVoyageurSounds.js` (réexporté) |
| Nouveaux test-id                              | —                        | `gl-moment-fort` (`data-moment`, `data-duree`), `gl-moment-fort-tour/-voile/-page/-camp`, `gl-moment-fort-vignette`, `gl-moment-fort-titre-page`, `gl-moment-fort-fils`, `gl-olu-portrait`, `gl-olu-medaillon` |

Nouveaux tests : `GLMomentFort.test.jsx`, `GLOluBulle.test.jsx`, `glMondeDeLaTable.test.js`,
`glTourSons.test.js`, `useGLPlateauMusicPalir.test.jsx` ; complétés : `GLProjectionView`,
`GLTenirEcranEquipe`, `GLPeripetieOverlay`, `glVoyageurSounds`, `glSettingsForm`,
`glOverlayQueue` ; `tests/content/gl-mots-du-voyage.test.js` lit aussi `glMondeDeLaTable.js` et
`glVoyageurSounds.js` (les composants nouveaux sont sous `tenir/`, déjà lus).

## Migrations

Aucune.

## Banc

Régime **fumée**, une passe (les correctifs suivants ne touchent que le client) :

- `ensemble-unifie` (5 exécutions × 2 classes, graine 14) : 10/10 `ok`, `echecs` 0,
  `erreurs5xx` 0, `fuitesBourses` 0. Attendus manqués : `partGnomes`, `equipesSousVoile`,
  `doublePlafond` (déjà au départ) et `carnetComplet` à « moyenne » P1 et P2 (80 % et 60 %), comme
  aux rapports d'ecrans-9 et ecrans-10. `motsCorpus` 200 (« corbeau » dans le titre d'une page de
  Sélène, mode souple, permis par les règles) : sans lien avec ce lot.
- `multi-appareils` (5 exécutions, graine 14) : 5/5 `ok`, `echecs` 0, 5xx 0, fuites 0 ; attendus
  10/12 (`equipesSousVoile`, `carnetComplet`).

**Banc vert.** Le banc n'écoute pas et ne regarde pas : aucun son, aucune animation n'y est
vérifié.

## Vérifications

- `npm run lint` (0 erreur), `npm run format:check` : verts.
- `npm run test:ui` : 7 336 verts, 1 rouge préexistant (`zLayers`, ci-dessous).
- `npm test` (base `foretmap_ecrans11_test`, après `db:init`) : 7 318 verts, 14 rouges, tous de la
  liste connue hors lot (`api.test`, `gl-page-temoin-rang`, `mcp-domain-tasks`, `remote-media`,
  polices des tutoriels, `student-referents-visibility`, `tasks-group-visibility`,
  `tasks-importance`) ; avant le lot, sur la même base, 4 rouges (relais média, polices) : les
  autres dépendent de l'état de la base partagée ; ce lot ne touche aucun fichier serveur.
- `npm run test:content` : 262 verts.
- `NODE_ENV=production npm run build`, `check:runtime` : verts. `check:bundle` : JS 509,9 Ko
  (inchangé), CSS 358 Ko (plafond 360) ; aucune feuille de ce lot n'est dans l'entrée de ForêtMap
  (vérifié dans `dist/assets` : `gl-moment`, `gl-olu-note` n'apparaissent que dans `gl-*.css`).
- e2e sous le verrou : `gl-tenir-projection`, `gl-tenir-tablettes` (deux scénarios),
  `gl-zone-music` : 5/5 verts, deux fois (avant et après les correctifs du camp et de la nuit).
- Relecture : pas d'outil de sous-agent dans cette session ; grille de `gl-relecteur-garde-fous`
  appliquée au diff. Textes nouveaux : « Tour {n} » (fiche), libellé et aide du réglage (prof),
  passés à `findForbiddenString` : rien. L'oiseau n'est nommé nulle part, n'a ni bulle ni texte ;
  ses deux sons n'ont que du bruit filtré (testé : aucune fréquence, aucune note tenue). Le voile
  ne se montre que par la phase écrite et l'icône fixe ; aucune forme qui avance. Aucune bourse
  dans un moment fort (testé). Aucune attente sans sortie (moment oublié à 10 s). Aucun évènement,
  aucune route, aucun réglage nouveau côté serveur. Aucun contenu scientifique :
  `gl-relecteur-science` sans objet.
- Échec préexistant de `test:ui`, hors lot : `tests-ui/utils/zLayers.test.js` (« z-index 40 » dans
  `src/gl/styles/gl-tenir.css`, déjà rouge sur l'intégration avant ce lot) ; `MusicPlayer` instable
  (connu).

## Captures (`docs/captures/gl-decisions/ecrans-11/`, replis, fond de plateau des e2e)

Projection : teinte jungle, « Le voile avance », « Tour 2 » (parchemin), le camp (parchemin, feu,
figurine de l'équipe arrivée), nuit polaire, interrupteur coupé ; écran d'équipe d'un compte en
nuit polaire, avec Olu en médaillon (repli) et sa note. **Non capturés** : « Une page tient » (il
faut une page tenue par deux équipes dans une partie e2e : couvert par les tests UI) et une
péripétie sur la tablette (tirage d'une case évènement ; couvert par les tests UI).

## Pour le § 0 des règles

- Table de jeu en « Tenir » (lot ecrans-11) : au tableau, quatre moments forts (le tour s'ouvre,
  le voile avance, une page tient, une équipe arrive au camp), 3 s au plus, jamais par-dessus une
  question ; Olu en médaillon sur une note épinglée (tablette et compte) ; la couleur du monde sur
  les accents, la nuit polaire en bleu nuit (sous-biome `toundra_hiver`) ; la péripétie sur la
  scène du monde ; les sons du tour (bois pour les Gnomes, verre pour les Licornes, l'oiseau en
  battements d'ailes, la musique qui pâlit quand le voile avance) ; le module s'appelle « Sons du
  jeu ».

## À relire par Oliv

- **Les huit teintes** (sur parchemin `#f2e8d5`) : jungle `#1e5a3c` (6,69:1), savane `#8a5a12`
  (4,86:1), Sahara `#7d5a2a` (5,13:1), Méditerranée `#56662a` (5,19:1), caducifoliée `#8e3b17`
  (6,20:1), landes `#743a6c` (6,74:1), taïga `#1e5f5f` (6,05:1), toundra été `#6b5e14` (5,34:1).
  **Nuit polaire** : fond `#0f1d2e`, texte `#eef2f6` (15,1:1), encre douce `#b8c6d4` (9,8:1),
  filet `#6f88a3` (4,6:1), accent `#8fd4c4` (10:1), plateau assombri de 15 %.
- **Les motifs** (un par plateau) : P1 do5 ré5 mi5 sol5 mi5 la5 sol5 do6 ; P2 ré5 mi5 fa#5 la5 si5
  la5 ré6 mi6 ; P3 sol4 la4 si4 ré5 mi5 ré5 sol5 la5 ; P4 la4 do5 ré5 mi5 sol5 mi5 la5 do6. La
  neuvième page reprend le motif au début, une octave au-dessus, et y reste.
- **Les rattachements des sons** : dés ← `dice_roll` (peuple de l'équipe) ; bonne réponse ←
  `qcm_answer` `correct: true` ; « Pas encore » ← `pas_encore` ; l'oiseau se pose ← `carnet.kraa.at`
  qui change (l'équipe : dernière `fouille`, `chasse_sonde`, `page_trouvee` ou `page_reparee`) ;
  page trouvée ← `page_trouvee` (rang = pages déjà trouvées du carnet) ; page tenue ← `page_tenue`
  ; le voile ← `voile_avance` (aucun son, la musique pâlit) ; palier ← `lumiere_palier` ;
  chapardeur ← `chapardeur` (l'équipe : `teamId`, ou le membre chapardé si le serveur le sert ;
  sinon la tablette se tait) ; camp ← `arrivee_camp` `premiere`.
- **Le camp** : moment fort à chaque arrivée d'équipe (voir « Choix » 1). À garder ?
- **Les fils de « Une page tient »** : doré (Licornes) et brun (Gnomes), alors que le fil du plateau
  est doré pour tous (tension signalée par la fiche, codée telle qu'écrite).
- **La scène de la forêt caducifoliée** : aucune (image réservée) ; parchemin. Quelle image ?
- **Les trois scènes « joie »** (jungle, savane, Sahara) : à regarder pour la parité.
- **Le médaillon de repli** : le portrait actuel d'Olu reste petit dans son cercle (le cadrage
  `face` de `MascotSpeaker`) ; il grandira avec `GL_olu_portrait`.
- **Non vérifié** : la projection et la tablette en vrai ; le son en classe (volumes, timbres) ; le
  filtre de la musique dans chaque navigateur (certains n'appliquent plus le volume de l'élément
  `Audio` une fois branché sur Web Audio : la musique pourrait alors ne plus s'atténuer pendant une
  question, à écouter).

## À faire par Oliv après la vague

- Téléverser `GL_olu_portrait` (et `GL_icone_voile` si absente) dans la médiathèque ; sans elles,
  tout marche en replis.
- Vérifier en prod que les huit scènes sont dans la médiathèque sous leurs clés.
- Écouter la projection : volumes, la musique qui pâlit quand le voile avance.

## À poser en prod

Rien.

## Ce que les lots suivants doivent savoir

- `glMondeDeLaTable.js` est la source du monde en cours, des scènes, des teintes et de la nuit ;
  `racineDuMonde(table, monde)` donne attributs et style d'une racine.
- La file des surcouches a un rang `moment` (aide : fermée d'office par une question).
- `playTourSound(kind, { surface })` ne joue que pour `projection` ou `tablette`.
- `GL_PROJECTION_SON_KEY` / `readProjectionSonActive` vivent dans `glVoyageurSounds.js`
  (réexportés par `MusicPlayer.jsx`).
- La projection se ferme quand la partie finit : rien ne s'y lit à `ended`.
- `docs/GL_TABLE_DE_JEU.md` § 14 décrit tout le lot.
