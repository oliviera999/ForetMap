# Rapport du lot `cartes-1` — Les cartes en papier visibles dans l'app (rôle, bilan, Lumière)

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : `faite`.

Branche `claude/gl-projection-cartes-1`, créée depuis `origin/claude/gl-projection-integration` (`5e93738`, `case-1`
fusionné). Aucune reprise.

## Commits

| Commit | Étape |
| --- | --- |
| `02a86c7` | 1 à 3 — rôle illustré, bilan en cartes, moment Lumière (code et tests unitaires, un module partagé) |
| `b1847a5` | 5 — règles (§ 2, § 3, § 11), guide du MJ, `docs/API.md`, `changelog.d/` |
| `5655066` | 4 — e2e et captures ; mise en page du rôle de la commande en 4:3 et en 1 280 × 720 |
| (fusion) | `origin/claude/gl-projection-integration` (`2de61ca`, `allege-2`, `coherence-1`, `mascottes-2`), sans conflit |
| (ce commit) | lecture seule en 4:3 : la petite carte tient dans la ligne de l'équipe (1,3 em) ; captures refaites ; rapport |

Les étapes 1 à 3 sont dans un seul commit : elles partagent `src/gl/utils/glCartesEnPapier.js`, `gl-tenir.css` et
`GLProjectionView.jsx`, et le dépôt n'offre pas d'ajout partiel non interactif.

## Étapes livrées

1. **Rôle illustré** (`DEC-156`).
   - `src/gl/utils/glCartesEnPapier.js` (pur) : `carteDeRole(geste, effectif, peuple)` → `GL_carte_job_<peuple>_<rôle>`
     (`lancer` gestionnaire, `fouiller` éclaireur, `repondre` et `sonder` opérateur — à quatre, assistant —, `lire`
     secrétaire, `jeter` assistant ; `unicorn` = licorne ; `null` sans rôle ou peuple `neutre`) ; `vignetteDeRole` (clé
     + nom du rôle, de `roleDuGeste`, pour `alt`) ; `gesteQuiAttendLEquipe` (lecture seule, même ordre que la phrase du
     bandeau `actionDeLEquipeActive`).
   - `momentDeLEquipe` (`src/gl/utils/glTenirMoment.js`) rend `gestePlaque` : le geste dont la plaque dit le rôle
     (`jeter` quand les sorts sont dépliés sous un autre geste).
   - **Tablette** (`GLTenirMoment.jsx`, prop `peuple`, passée par `GLTenirEcranEquipe.jsx`) : vignette de 3,2 em,
     coins arrondis, ombre légère (`.gl-carte-papier`), à gauche de la plaque, qui garde son texte. Effectif = nombre
     de membres (`membres`).
   - **Projection pilotée** (`GLProjectionCommande.jsx`) : au-dessus du geste principal (répondre, lancer, sonder,
     fouiller), la vignette de 4,5 em et le nom du rôle en 1,4 em, sans « à toi ». Sans image, le nom seul.
   - **Lecture seule** (`GLProjectionView.jsx`, `ProjectionEquipe`) : l'équipe active porte la carte du geste qui
     l'attend (2,4 em ; 1,3 em dans la bande basse du 4:3, où une équipe tient sur une ligne), à droite de sa ligne.
     Rien quand la commande est ouverte (la carte y est déjà).
   - « Toute l'équipe » : pas de vignette ; clé absente de la médiathèque : le texte seul.
2. **Bilan en cartes** (`DEC-157`, `DEC-160`) : `GLTeamSpiritPanel.jsx`, sous-composant `CarteDuBilan`. Ordre
   `CARTES_TEAM_SPIRIT` (1 et 2 Question, 3 Écoute, 4 Orga, 5 Règles, 6 Équipe) ; vignette de 88 px de haut (≥ 44 px de
   large) ; un toucher retire (opacité 0,35, niveaux de gris), un second rend. Nom du bouton inchangé
   (« Carte {n} retirée — {équipe} », `aria-pressed`), infobulle « Écoute · retirée ». Format enregistré inchangé ;
   anciens bilans et équipe sans peuple : les numéros, comme avant.
3. **Moment Lumière** (`DEC-158`).
   - Serveur (`lib/glTour.js`, `enregistrerTeamSpiritTx`) : au **premier** enregistrement du bilan de la séance (aucune
     ligne `gl_game_team_spirit` pour ce tour avant), évènement public `lumiere_bilan`
     `{ cartesGardees: <somme de la classe>, seance: <numéro du tour> }`, sans `teamId`, avant les évènements de
     Lumière. Un second enregistrement ne l'écrit pas. Calcul de la Lumière inchangé.
   - Journal (`lib/glJournalPresentTenir.js`, autre couloir, une entrée) : « Team Spirit » / « La caravane garde {n}
     cartes. » (le test d'exhaustivité l'exige).
   - Projection : `src/gl/components/tenir/projection/GLProjectionLumiere.jsx`, monté par `GLProjectionView` hors du
     plateau (par-dessus l'écran, la carte « À la prochaine séance » dessous). Première lecture vue ; séance jouée une
     fois ; file des surcouches, rang `moment` ; 6 s (`LUMIERE_MOMENT_MS`) ; oublié après 10 s sans place.
     `vignettesDuBilan(n, graine)` : `min(n, 12)` cartes, moitié de chaque peuple, mélange fixé par l'identifiant de
     l'évènement. Jauge (`tour.lumiere.active`) : les cartes montent vers elle et s'y fondent, puis la phrase ; sans
     jauge, elles montent et restent. Mouvement réduit : rien ne vole. `cartesGardees` à 0 : pas de moment.
4. **Tests** : `tests-ui/gl/glCartesEnPapier.test.js` (pur : `carteDeRole`, à quatre, ordre du bilan, toutes les clés
   existent dans `data/gl/medias-table/`, vignettes, phrases, dédoublonnage) ; `tests-ui/gl/glCartesEnPapierEcrans.test.jsx`
   (tablette, bilan, moment Lumière) ; deux cas dans `tests-ui/gl/GLProjectionCommande.test.jsx` ;
   `tests/gl-tenir-lumiere-bilan.test.js` (évènement, une seule fois, servi sans détail, libellé du journal) ;
   `e2e/gl-tenir-cartes-papier.spec.js` (écran d'équipe d'un élève — le même que la tablette —, bilan à la console,
   moment Lumière puis carte de fin, projection pilotée et lecture seule). Captures dans
   `docs/captures/gl-projection/cartes-1/` : `tablette-role-*` (1024 × 768, 1280 × 800, 390 × 844), `bilan-cartes-1024x768`,
   `lumiere-*` et `pilotee-role-*` et `lecture-seule-role-*` (1024 × 768, 1280 × 800, 1920 × 1080 ; pilotée aussi
   1280 × 720), `fin-apres-lumiere-1024x768`. Pas de captures « avant » : la scène n'existait pas (même écran sans
   carte : `docs/captures/gl-projection/projection-4/pilotee-tour-ouvert-*`).
5. **Règles et guide** : `docs/GL_TENIR_A_DEUX_REGLES.md` § 2 (la carte Job à l'écran), § 3 (commande, colonne, moment
   Lumière), § 11 (bilan en cartes, moment Lumière) ; `docs/reference/gl/guide-du-mj.md` (bilan, carte du moment,
   projection jouable) ; `docs/API.md` (route `team-spirit`).

## Étapes écartées

Aucune. Constats revérifiés sur le code : tous présents (aucun rôle à la projection, six cases numérotées, aucune
carte Team Spirit montrée).

## Choix faits sans demander

- **Effectif à la projection** : `GET /tenir/tour` ne sert pas l'effectif d'une équipe ; la projection (pilotée et
  lecture seule) prend le rôle d'une équipe de cinq. À quatre, elle dit « Opératrice ou Opérateur » pour répondre et
  sonder, la tablette « Assistante ou Assistant ». Voir « Ce que les lots suivants doivent savoir ».
- **Mise en page de la commande pilotée quand la place manque** : la fiche dit « au-dessus du geste ». En paysage
  (1280 × 800, 1920 × 1080), c'est le cas. Dans la bande basse du 4:3 (1024 × 768), la carte et le nom au-dessus
  coupaient le bouton : la carte se pose **à gauche**, sur toute la hauteur, le nom (1 em) puis le geste à droite,
  et la commande passe de 14 em à 18 em. En 1280 × 720 pilotée, la colonne n'a pas de place libre (lot
  `projection-4`) : le nom sur une ligne (0,95 em) en haut, la carte (3,3 em) à gauche du geste, « Nous avons fini »
  dessous sur toute la largeur. L'e2e `gl-tenir-projection-plateau` (colonne sans défilement aux quatre tailles) est
  vert.
- Vignettes indépendantes de l'interrupteur `table_de_jeu` (ce ne sont pas des matières).
- Moment Lumière : aucun moment quand la classe ne garde aucune carte ; le moment passe par-dessus la carte « À la
  prochaine séance » (fond assombri), qui se lit dès qu'il s'efface — que le bilan soit saisi au voile ou tour clos.
- Bilan : nom du bouton gardé tel quel (contrat de test), le nom de la carte en infobulle.
- E2e de la « tablette » : compte d'un élève (même écran d'équipe), pour ne pas rejouer l'acceptation des sessions.

## Contrats de test changés

- Nouveaux `data-testid` : `gl-tenir-carte-role` (`data-carte`), `gl-projection-commande-role`,
  `gl-projection-carte-role` (`data-carte`), `gl-projection-team-carte-role`, `gl-team-spirit-vignette`,
  `gl-projection-lumiere-moment` (`data-cartes`), `gl-projection-lumiere-jauge`, `gl-projection-lumiere-vignette`,
  `gl-projection-lumiere-texte`. Classe `gl-projection-commande--role`.
- `momentDeLEquipe` : champ `gestePlaque` en plus.
- Évènement `lumiere_bilan` nouveau ; textes attendus : « La caravane garde {n} cartes : la Lumière grandit. »,
  « La caravane garde {n} cartes. », « 1 carte ».
- Aucun contrat existant modifié (noms des boutons du bilan, `gl-tenir-plaque-role` inchangés), sauf l'ordre des
  blocs de la carte de fouille (voir « Reprise »).

## Migrations

Aucune.

## Banc

Régime **fumée**, une passe avant la fusion de l'intégration, une après (la fusion a apporté du code qui touche les
mêmes écrans). Les deux : **vert**. Après la fusion : `ensemble-unifie` 10/10 exécutions, `multi-appareils` 5/5, aucun
échec d'assertion, aucune réponse 5xx, aucune bourse d'une autre équipe servie, aucun mot interdit en mode strict.
Attendus manqués, plateau par plateau, identiques aux mesures de départ (`ETAT.md`) : moyenne P1 et P2 voile, carnet,
partGnomes ; P3 voile ; P4 voile, partGnomes, doublePlafond ; difficulté P1 aucun ; P2 et P3 voile, partGnomes ; P4
voile, partGnomes, doublePlafond ; `multi-appareils` voile, carnet, partGnomes. Aucune alerte.

`check:bundle` : écran de connexion G&L CSS **223,8 Ko** avant et après le lot (plafond 228 ; mes styles sont dans
`gl-tenir.css`, chargée par le shell connecté) ; 224,1 Ko après la fusion de l'intégration (les lots fusionnés depuis,
pas ce lot). Shell connecté : CSS 336,5 Ko (plafond 342), JS 917,3 Ko (plafond 950). ForêtMap JS 510,9 Ko, inchangé.

## Vérifications

Après la fusion de l'intégration :

- `npm run lint` (0 erreur), `npm run format:check`, `npm run test:ui` (970 fichiers, 8 231 tests, verts),
  `npm run test:content` (314 réussis, 11 ignorés, 0 échec), `NODE_ENV=production npm run build`,
  `npm run check:runtime` (conforme), `npm run check:bundle` (vert).
- `npm test` : 7 905 tests, 15 échecs, **tous hors G&L et connus instables** (famille « création de tâche 400 » de
  ForêtMap : `api.test.js`, `tasks-group-visibility`, `security-access-controls` R9, référents ; `remote-media` ;
  polices locales), présents aussi dans la passe de départ de cette session, sur aucun fichier de ce lot. Les tests
  G&L du lot (`gl-tenir-lumiere-bilan`, `gl-tenir-team-spirit`, `gl-journal-tenir-exhaustif`, `color-tokens-guard`)
  sont verts.
- E2e (sous le verrou) : `gl-tenir-cartes-papier`, `gl-tenir-projection-plateau`, `gl-tenir-projection-pilotee`,
  `gl-table-de-jeu` verts après la fusion ; avant elle, aussi `gl-tenir-projection-carte-case`, `gl-tenir-tableau`,
  `gl-tenir-projection`. Captures des autres lots restaurées.
- Relecture : pas de sous-agent lançable dans cette session ; grille de `gl-relecteur-garde-fous` appliquée au diff :
  aucun mot interdit (phrases testées par `findForbiddenString`), aucun « non » / « faux », aucune carte retirée ni
  compte d'équipe montrés aux élèves ou à la projection (l'évènement n'a pas de détail par équipe), parité des rôles
  (« Assistante ou Assistant » en texte alternatif), attente bornée (6 s, 10 s sans place), libellé du journal ajouté.
  Pas de contenu scientifique : `gl-relecteur-science` sans objet.

## Pour les règles

Rien : les phrases des § 2, § 3 et § 11 que la fiche demandait sont écrites. À noter : § 3 dit « au-dessus du geste
principal » pour la commande ; en 4:3 et en 1280 × 720, la carte est à gauche du geste (ci-dessus), ce que la règle ne
précise pas.

## À relire par Oliv

- Journal (nouveau, visible des élèves) : « Team Spirit » — « La caravane garde {n} cartes. » (forme de la fiche, sans
  la Lumière).
- Infobulle du bilan (prof) : « {Carte} · retirée » (« Écoute · retirée »).
- Moment Lumière : « Lumière de la caravane » au-dessus de la jauge (libellé déjà employé par la colonne).

## À faire par Oliv après la vague

Rien à poser en prod : les 20 vignettes `GL_carte_job_*` et `GL_carte_ts_*` sont semées au démarrage du serveur
(`lib/glMediasTableSeed.js`) ; vérifier une fois qu'elles sont dans la médiathèque G&L de prod (sans elles, le texte
seul, comme avant).

## Ce que les lots suivants doivent savoir

- `src/gl/utils/glCartesEnPapier.js` est la source des clés de cartes (Job et Team Spirit) et du moment Lumière.
- Pour un rôle juste à quatre à la projection, il faudrait servir l'effectif de chaque équipe dans
  `GET /tenir/tour` (`routes/gl/games/tenir-tour.js`, couloir hors de ce lot) et le passer à `vignetteDeRole` dans
  `GLProjectionCommande` et `ProjectionEquipe` (aujourd'hui `5`).
- La commande pilotée a la classe `gl-projection-commande--role` quand un rôle est montré ; en 4:3 elle fait 18 em de
  large (14 avant). Un étage de plus dans la commande, en 1280 × 720, doit encore prendre la place de l'étage élastique.
- `GLProjectionLumiere` prend le rang `moment` de la file : un moment fort (`GLMomentFort`) né en même temps attend.
- `e2e/gl-tenir-cartes-papier.spec.js` écrit ses captures dans `docs/captures/gl-projection/cartes-1/` à chaque
  passage.

## Reprise (17/12, après la fusion de `roles-1` dans l'intégration)

- Constat : `e2e/gl-tenir-indices.spec.js` (ordre des blocs de la carte de fouille) attendait `gl-tenir-plaque-role`
  en premier enfant de `gl-tenir-maintenant` ; depuis ce lot, l'image de la carte Job étant semée, le premier enfant
  est la ligne du rôle (vignette + plaque), un `DIV` sans `data-testid`.
- Choix : garder le balisage (la ligne est ce qui donne la vignette à gauche de la plaque) et le nommer.
  `GLTenirMoment` : `data-testid="gl-tenir-role-ligne"` sur `.gl-tenir-moment__role-ligne` (rien ne change à l'écran).
  Contrat de l'e2e : premier bloc `gl-tenir-role-ligne`, qui contient dans l'ordre `gl-tenir-carte-role` puis
  `gl-tenir-plaque-role` ; le reste de l'ordre (`gl-tenir-fouilles`, `gl-indices-caravane`, `fouiller`) ne change
  pas. Sans image, la plaque reste seule en tête, comme avant (test UI existant).
- Test UI : `tests-ui/gl/glCartesEnPapierEcrans.test.jsx` vérifie que la ligne est en tête de la carte, vignette puis
  plaque.
- Fusion de `origin/claude/gl-projection-integration` (`682aad3`) sans conflit.
- Vérifications : `npm run build` ; `npm run test:ui` vert (974 fichiers, 8 255 tests) ; lint et format des fichiers
  touchés. E2e sous le verrou : `gl-tenir-cartes-papier`, `gl-tenir-roles-du-jour`, `gl-tenir-projection-pilotee`,
  `gl-tenir-projection`, `gl-tenir-escalier`, `gl-tenir-tablettes`, `gl-tenir-tableau` verts ;
  `gl-tenir-indices` : 1 test sur 2 vert ; l'ordre des blocs passe désormais, et le test s'arrête plus loin, hors de
  ce lot (ci-dessous). Captures des autres lots restaurées.
- **Reste rouge, hors de ce lot (à trancher par l'orchestratrice)** : même test, ligne 382,
  `await expect(tiroir).not.toContainText('Secrétaire')` (DEC-106 : « plus de phrase de rôle » dans le tiroir
  « L'équipe »). Depuis `roles-1`, le tiroir montre « Les rôles du jour » (« Gestionnaire et Secrétaire … »), donc le
  mot y est. `roles-1` ne l'avait pas vu : le test tombait avant, sur l'ordre des blocs. Soit l'assertion vise la
  phrase de rôle de l'ancien tiroir et se resserre (par exemple hors du bloc des rôles du jour), soit les rôles du
  jour sortent du tiroir : c'est une décision sur `roles-1`, non prise ici.
