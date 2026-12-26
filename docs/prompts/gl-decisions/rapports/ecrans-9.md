# Rapport du lot ecrans-9 — Le plateau : symboles gravés, figurines, voile qui pâlit, fil doré

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite`.

## Commits

| Commit      | Étape                                                                                  |
| ----------- | -------------------------------------------------------------------------------------- |
| `ca9d5d752` | ecrans-9.1 — les cases gravées dans la pierre                                          |
| `cda7e2781` | ecrans-9.2 — les équipes en figurines sur socle, fanion qui pâlit sous le voile        |
| `4eb449f3e` | ecrans-9.3 — le tour sort du dessin en « Tenir »                                       |
| `63b11c1ff` | ecrans-9.4 — le voile pâlit la peinture du plateau                                     |
| `2b0476647` | ecrans-9.5 — le fil doré de la Trame                                                   |
| `b7f682a33` | doc de la table de jeu (§ 12), règles, référence, e2e de projection, `changelog.d`     |
| `2bc5b31fc` | correctif : case `quiz` gravée en Question, diamètre de case, largeur du fanion        |
| `3d5696190` | correctif : couleurs par les jetons de la table (cliquets de couleur)                  |
| suivants    | captures en replis, rapport                                                            |

Branche partie de `origin/claude/gl-decisions-integration` (`951f10597`, relance d'ecrans-9),
travaillée en tête détachée : la branche locale `claude/gl-decisions-ecrans-9` était encore prise
par la copie de travail de la première session arrêtée (elle n'avait rien poussé). Poussée par
`git push origin HEAD:claude/gl-decisions-ecrans-9`. L'intégration n'a pas bougé depuis.

Le commit 9.1 laissait tomber la garde `tests/inline-style-guard.test.js` (un `style={{ color }}`
dans le glyphe gravé) ; corrigé au commit 9.2.

## Étapes livrées

- **9.1** — `glTenirMoment.js` : clé `symbole` dans `CASES`, `sorteDeCase()` exportée (rend
  `icone`, `mot`, `symbole`), `SYMBOLES_DE_CASE` ; `casesEnPastilles` gagne `symbole`. Nouveau
  `tenir/glSymbolesGraves.jsx` : onze glyphes de repli, filtre « gravure », `GLSymboleGrave`
  (pierre gravée de la médiathèque par `useIconePeinte`, relue quand l'index est chargé, sinon le
  glyphe). `GLBoardMarkers` prend `graves` : symbole de la sorte (la tonalité lue par
  `markerTonaliteCore` prime sur `event_type`), classe `gl-board-marker--grave`, numéro en chiffre
  d'encre (Caudex 11 px). Le tiroir montre le symbole (l'emoji au poste du prof et interrupteur
  coupé).
- **9.2** — `GLBoardMascot` prend `figurine`, `sousVoile`, `tourEnCours`, `tailleMinPx` : socle
  (`GL_socle` ou ellipse), fanion SVG sur hampe (couleur de l'équipe, nom coupé à 12, encre noire
  ou blanche choisie pour l'AA, lisible quand la mascotte se retourne), fanion pâli sous le voile,
  liseré d'or pour l'équipe dont c'est le tour. Plus de pilules en « Tenir ». Taille minimale :
  7 % de la largeur du calque du plateau (mesurée par `onFitLayout`).
- **9.3** — `GLGameBoard` ne passe plus `turnsEnabled` au compteur du plateau quand la table est
  allumée en « Tenir », sauf au prof (`canManageTurn`).
- **9.4** — `GLVoileLayer` prend `table`, `imageUrl`, `carnet`, `prefersReducedMotion` : couche
  pâlie de l'image du plateau sous un masque SVG (trait 14, `feTurbulence` 0,9, `feGaussianBlur`
  2,5), pages pâlies (rayon 6), fils dorés au bord, glissement en 1,6 s (`stroke-dashoffset` sur
  une polyligne `pathLength="100"`), direct en mouvement réduit. Interrupteur coupé : la bande.
- **9.5** — Nouveau `tenir/GLTrameFils.jsx` (`filsDeLaTrame`, `caseLaPlusProche`), monté par le
  plateau, table allumée : un fil par page tenue, halo de zone 0,18, tracé 1,2 s, scintillement
  au camp (`chapter.status === 'ended'`).
- **L'interrupteur** : prop nouvelle `tableDeJeu` de `GLGameBoard` (effective seulement avec
  `tenirLayers`), transmise par `GLMapView`. Posée par `AppGL` (`tableCompte.active` : élève,
  jamais staff ni invité, la même valeur que la racine `.gl-table`), `GLTeamSessionView`
  (`tableDeJeuActive(modules)`) et `GLProjectionView` (`table.active`).

## Étapes écartées

- **9.3, bandeau d'équipe et bandeau de projection** : écarté : déjà corrigé. `GLTenirBandeau`
  dit « Tour 3 — À vous de jouer » (`gl-tenir-phase`, `titreDuTour`), `GLProjectionView` aussi
  (`gl-projection-tour`), et leurs tests l'affirment déjà (`GLTenirBandeau.test.jsx` l. 19,
  `GLProjectionView.test.jsx` l. 150 et 362). Avec `masque={epure}`, le compteur ne se rendait
  déjà pas en présentation `tenir` ni `projection`. Reste traité : la présentation `standard`
  d'une partie « Tenir » vue par un élève.
- **9.2, l'icône `GL_icone_voile`** : aucun texte ne nomme plus le voile sur le plateau (les
  pilules sont retirées, « sous le voile » et « voile à N cases » ne sont plus que lus par un
  lecteur d'écran) : pas d'icône à poser.

## Ce que je n'ai touché que pour passer la prop (fichiers hors liste « à toi »)

Une ligne chacun : `src/gl/AppGL.jsx` (`tableDeJeu={tableCompte.active}`),
`src/gl/components/tenir/GLTeamSessionView.jsx` (import et `tableDeJeu`),
`src/gl/components/tenir/GLProjectionView.jsx` (`tableDeJeu={table.active}` sur le plateau ; rien
d'autre n'y est monté), `src/gl/components/GLMapView.jsx` (prop transmise, permis par la fiche).
Sans cela, l'interrupteur coupé n'aurait pas pu rendre l'affichage d'avant.

## Choix faits sans demander

1. **`team.titre`** (que la pilule affichait) : il n'est plus écrit à l'écran. Il reste dans le
   nom de l'épingle de l'équipe pour un lecteur d'écran (`.gl-visually-hidden`), dans l'infobulle
   de l'épingle (« Les Racines — Gardiennes du gué ») et dans le nom du bouton de sélection de la
   mascotte.
2. **« voile à N cases »** (distance au voile, équipe non recouverte) : plus écrit sous la
   figurine ; lu par un lecteur d'écran au même endroit que le titre. Ce qui se voit : la peinture
   pâlie jusqu'au voile, et le bandeau (« le voile est à la case N » en projection).
3. **Le nom écrit deux fois** : l'épingle reste (sélection, `data-team-id`, nom pour un lecteur
   d'écran) mais devient transparente en « Tenir » (`gl-board-team-pin--figurine` : cible de 44 px,
   sans cadre, nom masqué visuellement, contour au focus clavier). Le nom ne se lit que sur le
   fanion. La sélection reste montrée par le halo existant de la mascotte.
4. **« sous le voile » pour un lecteur d'écran** : le conteneur de la mascotte est `aria-hidden`
   hors sélection ; l'étiquette est donc posée sur l'épingle (lue, bouton ou `span` en projection)
   et dans le nom du bouton « Sélectionner … » quand la mascotte est sélectionnable.
5. **Encre du fanion** : noir ou blanc pur, le plus contrasté. Avec une encre teintée (l'encre de
   la table `#2a2018`), un gris moyen tombe sous 4,5:1 ; noir et blanc purs garantissent l'AA sur
   toute couleur (test sur sept couleurs dont `#777777`).
6. **Le tour de l'équipe** : l'épingle perdant son cadre vert, le tissu du fanion prend un liseré
   d'or (`#c9a227`) pour l'équipe active.
7. **Le compteur du prof** (« Nouveau tour », `canManageTurn`) : gardé tel quel en présentation
   standard (outil de la console, décision 34). La console (bloc « Équipe active »,
   `GLTourEquipeActive`) ne reçoit pas `tableDeJeu` : son plateau garde l'affichage d'avant, comme
   le reste de la console (ecrans-7 n'y pose pas `.gl-table` non plus).
8. **Le nom du repère gravé** : il garde son libellé ; le mot de la case s'y ajoute entre
   parenthèses quand le libellé ne le porte pas (« Repère 2 — Le gué (Question) »), pour qu'un
   lecteur d'écran et l'infobulle disent ce que le symbole montre.
9. **Diamètre de la case** : 2,6 fois la taille d'emoji réglée pour le plateau
   (`--map-overlay-emoji-font-size`), mis à l'échelle comme les repères ; le glyphe en fait 58 %.
   La « pierre peinte » est celle de l'image du plateau : son diamètre réel n'est pas connu du code.
10. **Case `quiz`** : lue comme une Question (`ALIAS_DE_TYPE`). Les plateaux en portent (13 repères
    `quiz` dans la base de test) ; sans cela, elles auraient eu le point de l'étape. Effet de bord :
    dans le tiroir au poste du prof, une case `quiz` à venir montre ❓ au lieu de 📍.
11. **Filtre du voile** : la chaîne CSS demandée est composée en une seule matrice
    `feColorMatrix` (formules du Filter Effects Module, § 13), parce qu'un filtre CSS sur un élément
    SVG `<image>` n'est pas rendu partout ; le test vérifie la matrice (blanc reste clair, un vert
    franc perd sa couleur).
12. **Fils au bord du voile** : quatre brins dorés courts au bord avant du voile (case de rang
    `position`), qui glissent avec lui (transition de `transform`, 1,6 s).
13. **Au camp** : `chapter.status === 'ended'`, comme la projection le lit déjà.
14. **Glyphe des deux mains** : dessiné au plus simple (deux avant-bras qui se rejoignent, doigts
    en trois traits) ; c'est le moins lisible des onze à petite taille.

## Coût de rendu du voile sur tablette (étape 4, point 7)

Mesuré dans Chromium sans tête (Playwright), 1024 × 768, processeur ralenti ×4 (émulation CDP),
sur l'écran d'équipe réel, pendant un glissement du masque de 30 % du chemin : images de
`requestAnimationFrame` sur 1,8 s.

| Mesure                  | Avec le voile pâli | Sans (calque masqué) |
| ----------------------- | ------------------ | -------------------- |
| images                  | 107                | 108                  |
| moyenne                 | 16,8 ms            | 16,7 ms              |
| 95ᵉ centile             | 16,7 ms            | 16,7 ms              |
| pire image              | 33,3 ms            | 16,8 ms              |

Une seule image manquée sur un glissement ; rien au repos (le calque ne change pas). Limite : la
mesure dit le fil principal ; le coût de la rastérisation (filtre de turbulence, masque, image
peinte deux fois) dépend du processeur graphique d'une vraie tablette, non mesuré. Sur quatre
passes, zéro ou une image manquée par glissement.

## Contrats de test changés

Tous en « Tenir », interrupteur allumé ; interrupteur coupé et jeu classique : inchangés.

| Contrat                                                    | Avant                       | Après                                                                                                            |
| ---------------------------------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Repère du plateau                                          | `.gl-board-marker__emoji`   | `.gl-board-marker--grave` et `.gl-symbole-grave[data-symbole]` (image `.gl-symbole-grave__pierre` ou glyphe SVG) |
| `.gl-board-marker__path-number`                            | pastille noire              | toujours présent, chiffre d'encre                                                                                |
| `gl-board-mascot-titre`, `gl-board-mascot-voile`           | pilules                     | absents ; `gl-board-mascot-fanion` (`data-sous-voile="true"`), `gl-board-mascot-socle`                           |
| `.gl-board-team-pin`                                       | pastille au nom             | même élément, `gl-board-team-pin--figurine`, nom masqué visuellement + `.gl-visually-hidden` (titre, voile)      |
| `.gl-voile-bande`, `.gl-voile-case`, `.gl-voile-contour`   | bande, disques, contour     | absents ; `gl-voile-layer` avec `data-mode="palir"`, `image.gl-voile-palir`, `aria-label`, `data-position`       |
| `gl-board-turn-hud`, `gl-board-turn-counter`               | plateau standard            | absents pour un élève ; le prof le garde                                                                         |
| `casesEnPastilles`                                         | `{ cle, numero, icone, … }` | plus `symbole`                                                                                                   |
| `.gl-tenir-case__icone` (tiroir)                           | emoji                       | `.gl-symbole-grave` ; l'emoji au poste du prof                                                                   |
| `gl-trame-fils` (nouveau)                                  | —                           | un `.gl-trame-fil` par page tenue                                                                                |

Tests réécrits : `GLTenirTiroir.test.jsx` (pastilles), `GLChasseLayer.test.jsx` (ses tests du
voile décrivent maintenant l'interrupteur coupé, inchangés), `GLGameBoardPresentation.test.jsx`
(le test du contour décrit l'interrupteur coupé ; s'y ajoutent la table, les figurines, le
compteur, le voile pâli, les fils), `e2e/gl-tenir-projection.spec.js` (voile pâli, cases gravées,
fanions). Nouveaux : `glSymbolesGraves.test.jsx`, `GLVoileLayer.test.jsx`, `GLTrameFils.test.jsx`.
`tests/content/gl-mots-du-voyage.test.js` couvre `GLBoardMarkers.jsx` et `GLBoardMascot.jsx`
(les trois calques sont sous `tenir/`, déjà listé).

## Migrations

Aucune.

## Banc

Régime fumée, une passe à la fin, les deux scénarios des règles communes.

**Vert.** Base `foretmap_ecrans9_sim`, `gl:sim:db` relancé avant chaque scénario, graine 14.

- `ensemble-unifie`, 5 exécutions × 2 classes : 10/10 « ok », aucun échec, 0 réponse 5xx,
  0 bourse d'une autre équipe servie, 0 violation d'invariant.
- `multi-appareils`, 5 exécutions : 5/5 « ok », 0 échec, 0 5xx, 0 fuite de bourse.
- Mots interdits (mode « souple », non bloquant) : 200 relevés par exécution, tous dans le corpus
  servi (« corbeau » des pages de Sélène, `/api/gl/learning/species/…`, légitime en page de
  Sélène ; l'alerte « corbeau » de `ETAT.md` est connue). Aucun ne vient de ce lot (front seul).
- Attendus (avertissements) : `partGnomes`, `equipesSousVoile`, `doublePlafond` comme au
  départ ; `carnetComplet` manqué en plus à « moyenne » P1 et P2 (carnet 80 % et 60 %).
  Ce lot ne touche ni au moteur ni au banc : la dérive vient des lots moteur déjà fusionnés.

## Vérifications

- `npm run lint` : 0 erreur (avertissements existants) ; `npm run format:check` : propre.
- `npm run test:ui` : 7 218 / 7 219, seul `MusicPlayer` (instable connu) tombe.
- `npm test` : 7 297 passés, 13 en échec, tous hors de ce lot — le lot ne touche aucun fichier
  serveur (`lib/`, `routes/`). Connus : `remote-media`, polices des tutoriels, `api.test`,
  `tasks-importance`, `security-access-controls`. En plus, sur ma base, rejoués seuls après
  `db:init` et toujours rouges : `gl-page-temoin-rang` (1), `mcp-domain-tasks` (1),
  `student-referents-visibility` (3) ; la passe complète tournait en même temps que le banc. Le
  cliquet de couleur (`color-tokens-guard`), rouge à cette passe, est corrigé par `3d5696190` et
  vert rejoué seul, comme `inline-style-guard`.
- `npm run test:content` : 262 / 262.
- `NODE_ENV=production npm run build` et `npm run check:runtime` : conformes ;
  `npm run check:bundle` : 509,9 Ko de JS, 356,8 Ko de CSS, inchangés.
- e2e sous le verrou : `gl-tenir-projection`, `gl-tenir-tablettes` (2), `gl-game-flow` (4) :
  verts à la première passe ; à la seconde, `gl-tenir-tablettes` « quatre tablettes » instable
  (vert au nouvel essai). Captures suivies remises à l'état du dépôt.
- Captures en replis (`docs/captures/gl-decisions/ecrans-9/`) : `apres-tablette-grave`,
  `apres-tablette-voile` (voile à la case 4, la première équipe recouverte), `apres-projection-fils`
  (deux pages tenues), et l'interrupteur coupé, qui montre l'avant : `avant-tablette`,
  `avant-tablette-voile`, `avant-projection`. Fond de plateau de substitution des e2e (très pâle).

Relecture : je n'ai pas d'outil pour lancer un sous-agent dans cette session ; j'ai appliqué la
grille de `.claude/agents/gl-relecteur-garde-fous.md` à mon diff. Aucun texte d'élève nouveau ;
les seules chaînes nouvelles sont des étiquettes pour lecteur d'écran (« Sélectionner X, titre,
sous le voile », « , voile à 3 cases », « (Question) »), passées à `findForbiddenString` (rien).
Le voile ne se montre que par une perte de couleur (couche plus claire, masque blanc, fils
dorés) : ni forme, ni visage, ni teinte sombre, ni pictogramme sur le plateau. Le Souffle a pour
symbole une feuille qui s'efface. Aucun fil n'a de couleur d'équipe ; aucune bourse touchée ;
l'oiseau n'est pas dessiné. Pas de contenu scientifique : `gl-relecteur-science` sans objet.

## Pour le § 0 des règles

- Table de jeu en « Tenir » (lot ecrans-9) : cases gravées (`GL_symbole_*`), figurines sur socle
  avec fanion qui pâlit sous le voile, voile qui pâlit la peinture du plateau (plus de bande
  grise), fil doré des pages tenues ; le tour se lit dans le bandeau. Interrupteur
  `modules.table_de_jeu_enabled` coupé : l'affichage d'avant.

## À relire par Oliv

- Aucun texte d'élève nouveau. Étiquettes pour lecteur d'écran seulement (voir « Choix »,
  points 1, 2, 4, 8).
- `team.titre` et « voile à N cases » ne s'écrivent plus sous la figurine (choix 1 et 2) : à
  confirmer, ou à remettre sous le socle.
- La taille des symboles gravés sur la tablette : sur les captures (plateau de 600 px de large),
  le glyphe fait environ 15 px, à peu près la taille de l’emoji d’avant. Il suit le réglage
  « taille des repères » du plateau ; à revoir quand les pierres gravées existeront.
- Les onze glyphes de repli (`docs/captures/gl-decisions/ecrans-9/`), surtout les deux mains
  (choix 14) et le Souffle (feuille dont la moitié droite est en pointillés).
- Le fanion est en Caudex 11 px, comme la fiche le demande, aussi en projection : sur la capture à
  1920 × 1080 il est petit ; lisible à 8 m ? (non vérifié).
- Sur le fond de plateau de test (très pâle), la perte de couleur du voile se voit peu ; sur une
  vraie peinture elle devrait se lire nettement (non vérifié).

## À faire par Oliv après la vague

- Téléverser dans la médiathèque `GL_symbole_depart`, `_question`, `_peripetie`, `_souffle`,
  `_trame`, `_defi`, `_raccourci`, `_frontiere`, `_camp`, `_recit`, `_etape` (clés réelles
  `symbole_*`), `GL_socle` et `GL_icone_voile`. Sans elles, tout marche en replis.
- Regarder la projection au fond de la salle (symboles gravés, fanions) et la tablette en vrai.

## À poser en prod

Rien (aucun réglage, aucune donnée, aucun catalogue).

## Ce que les lots suivants doivent savoir

- **ecrans-10** : les plumes se branchent sur `GLTrameFils` (`filsDeLaTrame(carnet, markers)`
  rend, par page tenue, `zoneKey`, `depart`, `arrivee`, `markerId` et le tracé `d`) et sur le
  voile (`GLVoileLayer` : `partRecouverte`, `VOILE_GLISSEMENT_MS`, le masque
  `.gl-voile-masque-chemin` et `--gl-voile-reste`). Pour pâlir une plume sous le voile, le même
  filtre que le fanion (`grayscale(.85) brightness(1.1)`) ou la matrice `matricePalir()`. Le plateau
  sait la table par `table` (= `tenirLayers && tableDeJeu`) dans `GLGameBoard`.
- **ecrans-11** : la projection reçoit le plateau gravé par `tableDeJeu={table.active}` ; « Le
  voile avance » y glisse déjà en 1,6 s, le scintillement des fils au camp aussi.
- **fin-2** (captures, docs du prof) : `docs/GL_TABLE_DE_JEU.md` § 12 décrit tout ; la carte du
  royaume (`docs/reference/gl/carte-du-royaume.md`) n'a reçu que la phrase du voile.
- La console du prof garde l'ancien plateau (choix 7) ; un lot qui voudrait l'habiller devra passer
  `tableDeJeu` à `GLTourEquipeActive`.
- Captures e2e : la passe a réécrit des captures suivies (`docs/captures/tenir-v2/`,
  `ecrans-de-seance/`), remises à l'état du dépôt.
