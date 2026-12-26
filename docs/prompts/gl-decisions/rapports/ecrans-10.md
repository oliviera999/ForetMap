# Rapport du lot ecrans-10 — La fouille et l'oiseau

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite`.

## Commits

| Commit      | Étape                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------- |
| `72d422748` | ecrans-10.1 — plaque de l'Éclaireuse ou l'Éclaireur, phrase d'invitation, reflet doré       |
| `2c34518e0` | ecrans-10.2 — la lanterne                                                                   |
| `4742be5c6` | ecrans-10.3 — l'oiseau se pose, la plume, le pack du témoin hors du choix (un seul commit)  |
| `7d55bf444` | ecrans-10.4 — la page s'arrache du paysage                                                  |
| `0d863c7a5` | correctif 10.4 : style de la feuille en propriétés personnalisées seules (cliquet en ligne) |
| `ff643a8e2` | ecrans-10.5 — la loupe de précision                                                         |
| `ba816a08c` | ecrans-10.6 — ce que voit la projection (test)                                              |
| `b05988f74` | doc de la table de jeu (§ 13), API, référence, `changelog.d`                                |
| suivants    | captures en replis, fusion de l'intégration (`0d0a42a14`, `ETAT.md` seul), rapport          |

Branche créée depuis `origin/claude/gl-decisions-integration` (`14b4d2d5a`). Le commit `7d55bf444`
laissait tomber `tests/inline-style-guard.test.js` (un commentaire dans l'objet `style`) : corrigé
au commit suivant.

## Étapes livrées

- **10.1** — `TEXTES_DU_MOMENT.fouille` = « Touchez le paysage là où l’indice vous mène. » ; carte
  du moment, table allumée : la phrase, puis le compte dans `.gl-tenir-moment__compte`
  (« · 2 fouilles »). La plaque « …, à toi » existait déjà (ecrans-7, `plaqueDeRole`) : elle dit
  « Éclaireuse ou Éclaireur, à toi » en fouille et « Opératrice ou Opérateur, à toi » en sonde
  (rôle servi, non recalculé). `GLRefletDore` (dans `GLLanterne.jsx`) : un passage de 0,8 s par
  armement, rien en mouvement réduit, jamais au tableau. Interrupteur coupé : « Touchez la carte ·
  2 fouilles ».
- **10.2** — `GLLanterne` : ombre `rgba(10,8,5,.28)`, halo `rgba(255,214,140,.18)` de rayon 9 % de
  la largeur, qui suit `pointermove` / naît au `pointerdown` sur le cadre du plateau ; posée 1 s au
  toucher qui fouille (`lanternePosee` dans `GLGameBoard`) ; `pointer-events: none`. Montée
  seulement table allumée, hors projection.
- **10.3** — A. `GLKraaWitness` (`table`) : phases `vol` (0,9 s, ailes battantes, ombre), `pose`
  (1,6 s, l'état), `perche` ; déjà posé au premier rendu ; réduit : posé. Avec le pack : sprite
  (`GLMascotRenderer`, 4,2 %), état par la table de la fiche (`KRAA_ETATS_DU_PACK`). B. Pack hors du
  choix (voir plus bas). C. `GLPlume` (posture, ruban, titre, image ou repli dessiné, éventail
  `eventailDesPlumes`, pâlie sous le voile `plumeSousLeVoile`, envol autour d'une page tenue) ;
  légende du tiroir ; sonde rendue en plume. Interrupteur coupé : disque et silhouette d'avant.
- **10.4** — `GLPageArrachee` (portail, position fixe), cible `data-gl-cible-page`.
- **10.5** — `useGlLoupeDePrecision` (dans `useGlPctMapGestures.js`).
- **10.6** — rien à monter : tests (`GLProjectionView`, `GLGameBoard` en projection).

## Comment le choix et le rendu du pack sont séparés

- `lib/glUnifiedMascotCatalog.js` : `getGlMascotCatalogParts()` rend `{ choix, temoin }` (le
  réglage `gameplay.oiseau_temoin_pack_id` lu par `getGameplaySettings`). `getGlUnifiedMascotCatalog`
  (appelé par `GET /api/gl/mascots` et par la composition automatique, `lib/glTeamComposition.js`,
  inchangé) rend `choix` ; `getGlUnifiedMascotById` (affectation à la main) cherche dans `choix` :
  `POST /assign` répond donc 404, comme pour un pack inconnu.
- Le rendu : `GET /api/gl/mascots` ajoute `temoin` (l'entrée, ou `null`) à côté de `mascots`.
  La tablette d'équipe et la projection ne peuvent pas lire cette route (`requireGlAuth`, ce qui
  est déjà la raison du `token={null}` de `GLTeamSessionView`) : nouvelle route
  `GET /api/gl/mascots/temoin` (`requireGlAuthOrProjection`), qui ne sert que `{ temoin }`.
- `GLMascotCatalogContext` expose `temoin` et `temoinCatalogEntries`, jamais mêlés à `mascots` /
  `extraCatalogEntries` (les listes de choix) ; prop nouvelle `temoinToken` pour la tablette
  (`GLTeamSessionView`) et la projection (`GLProjectionView` enveloppe son plateau d'un
  fournisseur). `GLChasseLayer` passe `temoin` et ses entrées à `GLKraaWitness`, qui les donne à
  `GLMascotRenderer` (`extraCatalogEntries`).
- Le staff : la liste de choix du prof n'a pas non plus le pack (c'est une liste de choix) ; il le
  lit par `temoin` (et au studio ForêtMap, inchangé).

## La cible de la page arrachée sur la tablette

Il n'y a aucun bouton du carnet dans le bandeau (ni ecrans-7 ni ecrans-8 n'en ont posé) : la
cible est le bouton du tiroir « L'équipe » (`gl-tenir-tiroir-bouton`, qui contient le carnet),
marqué `data-gl-cible-page="carnet"`. Au tableau : la section `gl-projection-carnet`. Sans cible
trouvée (compte d'un élève hors écran d'équipe), la feuille monte et s'efface sur place.

## Ce que la loupe fait au pan et au pincement

Un doigt qui bouge de plus de 10 px avant 450 ms fait un pan, comme avant (la loupe ne s'ouvre
pas, et le clic qui suit un glisser reste ignoré par le moteur). Un second doigt annule la loupe
(le pincement continue comme avant). Pendant la loupe, les `pointermove` / `touchmove` du doigt
sont retenus en capture sur le cadre, avant le moteur de la carte : le plateau ne bouge pas, le
doigt vise. Le relâcher n'est pas retenu (le moteur garde un état cohérent) ; le clic que le
navigateur envoie ensuite est avalé (700 ms), d'où une seule fouille. La vue revient telle
qu'elle était. Vérifié en e2e tactile (CDP `Input.dispatchTouchEvent`, appui de 650 ms, petit
glissé, relâcher) : **une seule** requête `POST …/chasse/fouiller` (spec temporaire, non
versionnée).

## Étapes écartées

- 10.1, « la plaque » : déjà posée par ecrans-7 (`plaqueDeRole`) et moteur-4 (plaque en sonde) ;
  seul le texte sous la plaque a changé.

## Fichiers d'un autre couloir touchés (modification minimale)

- `lib/gl/adminRouteHelpers.js` : la clé dans `ALLOWED_GAMEPLAY_SETTINGS` (sinon le PUT du prof la
  refuse et `tests/gl-admin-helpers.test.js` tombe).
- `src/gl/components/settings/GLMascotMoveSettings.jsx` : le champ du réglage (libellé et aide
  dans `glSettingsForm.js`, `OISEAU_TEMOIN_SETTING`) ; nouveau test
  `tests-ui/gl/settings/GLMascotMoveSettings.test.jsx`.
- `src/gl/components/tenir/GLTeamSessionView.jsx` : `temoinToken={token}` sur le fournisseur.
- `routes/gl/mascots.js` est dans la liste de la fiche ; `GLProjectionView.jsx` : fournisseur du
  témoin, `useGlOverlay('question', questionOuverte)`, repère du carnet ; `GLTenirBandeau.jsx` :
  le repère seul.

## Choix faits sans demander

1. Apostrophe typographique dans la phrase (« l’indice ») et la légende (« l’oiseau »), comme les
   autres textes de `glTenirMoment.js`.
2. La page arrachée prend le rang `gain` de la file des surcouches : elle attend la fin d'une
   question **et** d'un retour (le retour de la page trouvée s'affiche d'abord sur la tablette ;
   la feuille vole après « Continuer »). Une question qui arrive en plein vol la fait disparaître ;
   elle rejoue ensuite (la file ne peut pas faire attendre une question).
3. L'oiseau, table allumée, n'anime rien au premier rendu (une page rechargée ne rejoue pas son
   vol) ; interrupteur coupé, le comportement d'avant (il joue l'état au montage).
4. Plume peinte : pas de rotation (l'image porte la posture) ; l'éventail s'y applique.
5. « Sous le voile » pour une plume : à moins de 7 unités du chemin recouvert (moitié du trait de
   14 d'ecrans-9) ou de 6 d'une page pâlie.
6. Couleurs nouvelles passées en propriétés personnalisées depuis le composant (ombre et halo de
   la lanterne, or `FIL_COULEUR` de la plume, parchemin de la feuille) : le cliquet des couleurs
   CSS (648 / 579) ne bouge pas.
7. L'éclat doré de la plume « une page » joue à chaque montage de la plume (pas seulement à sa
   création).
8. Une équipe qui avait le pack du témoin affecté avant le réglage le garde en base ; ses écrans
   le dessineront en avatar de repli (il n'est plus dans le catalogue de choix), et la reprise de
   composition ne le garde plus.

## Contrats de test changés

| Contrat                                 | Avant                             | Après (table allumée)                                                                  |
| --------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------- |
| `gl-tenir-fouilles`                     | « Touchez la carte · 2 fouilles » | « Touchez le paysage là où l’indice vous mène. · 2 fouilles » (`.gl-tenir-moment__compte`) |
| Empreinte                               | `.gl-chasse-empreinte`            | `gl-plume` (`data-verdict`, `data-posture`, `<title>`), dans `gl-plumes`               |
| `gl-kraa`                               | silhouette                        | `.gl-kraa--table`, `data-phase`, `data-rendu` (`silhouette` / `pack`), `data-etat-pack` |
| `GET /api/gl/mascots`                   | `{ mascots, assignments }`        | `+ temoin` ; réglage posé, le pack sort de `mascots`                                   |
| `POST /api/gl/mascots/assign`           | tout pack publié                  | 404 pour le pack du témoin                                                             |
| nouveaux                                | —                                 | `gl-lanterne`, `gl-reflet-dore`, `gl-page-arrachee`, `gl-tenir-legende-plumes`, `GET /api/gl/mascots/temoin`, `data-gl-cible-page`, `.is-loupe` |

Tests réécrits : `GLTenirEcranEquipe.test.jsx` (deux attentes de texte),
`tenir-chaines-interdites.test.jsx`, `e2e/gl-tenir-escalier.spec.js` (l. 186, texte et plaque),
`tests/gl-settings-registry.test.js` (liste des clés). `e2e/gl-tenir-tableau.spec.js` lit encore
« Touchez la carte » : c'est la console du prof (pas de table), inchangée.
`tests/content/gl-mots-du-voyage.test.js` couvre déjà les nouveaux composants
(`lister('src/gl/components/tenir')`) : rien à ajouter.

## Migrations

Aucune.

## Banc

Régime fumée, une passe à la fin, base `foretmap_ecrans10_sim`, `gl:sim:db` relancé avant chaque
scénario, graine 14. **Vert.**

- `ensemble-unifie` : 10 / 10 exécutions « ok », 0 échec, 0 réponse 5xx, 0 bourse d'une autre
  équipe servie, 0 violation d'invariant.
- `multi-appareils` : 5 / 5 « ok », 0 échec, 0 5xx, 0 fuite.
- Mots interdits (mode « souple ») : seul « corbeau », des pages de Sélène (alerte connue de
  `ETAT.md`) ; rien de ce lot.
- Attendus (avertissements) : `partGnomes`, `equipesSousVoile`, `doublePlafond` comme au départ ;
  `carnetComplet` manqué à « moyenne » P1 et P2 (80 % et 60 %), comme au rapport d'ecrans-9.
  Ce lot ne touche ni au moteur ni au banc.

## Vérifications

- `npm run lint` : 0 erreur ; `npm run format:check` : propre.
- `npm run test:ui` (G&L) : 1 841 / 1 842, seul `MusicPlayer` (instable connu).
- `npm test` : au départ, 4 échecs (relais média, polices). À la fin, 13 échecs, tous hors G&L :
  relais média et polices, `api.test` (`assigned_count`), `mcp-domain-tasks`, `tasks-importance`,
  `student-referents-visibility`, `tasks-group-visibility`. Rejoués seuls après `db:init` :
  `student-referents-visibility` et `tasks-group-visibility` verts ; `api.test`,
  `tasks-importance`, `mcp-domain-tasks` toujours rouges (ils cherchent leurs tâches dans une liste
  paginée que les passes précédentes ont remplie). Ce lot ne touche à aucune tâche.
- `npm run test:content` : 262 / 262 (9 sautés).
- `NODE_ENV=production npm run build`, `check:runtime` : conformes ; `check:bundle` : 509,9 Ko de
  JS, 356,8 Ko de CSS, inchangés (tout est sous `src/gl/`).
- e2e sous le verrou : `gl-tenir-tablettes` (2), `gl-tenir-projection`, `gl-tenir-escalier`,
  `gl-mascots` : verts à la première passe. Captures suivies remises à l'état du dépôt.
- Relecture : pas d'outil de sous-agent dans cette session ; grille de
  `gl-relecteur-garde-fous` appliquée à mon diff. Textes nouveaux : la phrase, la légende, le
  libellé et l'aide du réglage (prof), passés à `findForbiddenString` (rien). L'oiseau n'est
  nommé nulle part (`kraa` reste technique), muet, sans bulle ; le voile ne se montre que par la
  pâleur des plumes ; aucune bourse, aucun évènement nouveau ; la projection ne voit jamais la
  visée. Pas de contenu scientifique : `gl-relecteur-science` sans objet.
- Captures (`docs/captures/gl-decisions/ecrans-10/`, fond de plateau des e2e) : plumes (couchée,
  penchée, éventail de deux plumes proches, dorée), fouille armée (plaque, phrase, lanterne), loupe
  ouverte, après la loupe, tiroir avec la légende, projection avec l'oiseau posé et les plumes,
  interrupteur coupé.

## Pour le § 0 des règles

- Table de jeu en « Tenir » (lot ecrans-10) : fouille armée, plaque « Éclaireuse ou Éclaireur, à
  toi » et « Touchez le paysage là où l’indice vous mène. », lanterne ; chaque fouille ou sonde
  laisse une plume de l'oiseau (posture = verdict, ruban = équipe) ; l'oiseau vole et se pose ;
  la page trouvée vole au carnet ; loupe à l'appui long. Réglage
  `gameplay.oiseau_temoin_pack_id` : pack qui anime l'oiseau, jamais proposé à une équipe.

## À relire par Oliv

- « Touchez le paysage là où l’indice vous mène. » et la légende « Les plumes de l’oiseau :
  couchée, froid ; penchée, tiède ; droite, chaud ; dorée, une page dort ici. » (mot pour mot,
  apostrophe typographique).
- Réglages du prof : « Pack de l’oiseau témoin (identifiant du studio) » ; aide : « Le pack publié
  qui anime l’oiseau posé sur le plateau « Tenir à deux ». Il n’est alors plus proposé aux
  équipes. Vide : l’oiseau garde sa silhouette, et le pack reste proposé. »
- À quatre, la plaque de la sonde est « Assistante ou Assistant, à toi » (rôle servi).
- La loupe (ajoutée sans décision), et les choix 2, 3 et 8 ci-dessus.
- Taille des plumes : 3,2 % de la largeur, petites sur la tablette (environ 19 px à 600 px de
  plateau) ; lisibilité au fond de la salle non vérifiée. Sprite du pack à 4,2 % non vérifié (pas
  de pack en local).

## À poser en prod

- `gl_settings` : `gameplay.oiseau_temoin_pack_id` = identifiant de catalogue du pack « Oiseau
  noir » (la fiche donne `srv-c45f4983-ae08-4607-8e75-dd5659bc2793`, lu le 24/11 : à revérifier),
  pour que l'oiseau prenne le sprite et que le pack ne soit plus proposé. Tant qu'il est vide,
  rien ne change.
- Question : le pack « Oiseau noir » est-il affecté aujourd'hui à une équipe d'une partie en
  cours ? Si oui, réaffecter cette équipe avant de poser le réglage (choix 8).
- `modeApparition: 'corbeau'` (alerte de `ETAT.md`) : ce lot n'y touche pas.

## À faire par Oliv après la vague

- Téléverser `GL_plume_froid`, `GL_plume_tiede`, `GL_plume_chaud`, `GL_plume_page` (clés réelles
  `plume_*`), plumes vues de face, pied en bas au centre, chacune déjà dans sa posture. Sans elles,
  la plume dessinée.
- Renommer au studio les fichiers `kraavoleur_*.png` du pack si zéro risque est voulu.
- Regarder plumes et oiseau au fond de la salle.

## Ce que les lots suivants doivent savoir

- **ecrans-11** (sons, moments forts) : le vol de l'oiseau est `data-phase="vol"` puis `pose`
  (`KRAA_VOL_MS` = 900, puis 1 600) ; la page arrachée prend le rang `gain` de la file ; la
  projection tient maintenant le rang `question` (`useGlOverlay('question', questionOuverte)`).
  Un moment fort de projection qui passerait par la file attendra la question.
- `GLMascotCatalogProvider` accepte `temoinToken` ; la projection enveloppe son plateau d'un
  fournisseur (sans catalogue de choix : les mascottes d'équipe y restent en avatar de repli,
  comme avant).
- **fin-2** : docs du prof (« les plumes de l'oiseau », lecture du plateau) ; `GL_TABLE_DE_JEU.md`
  § 13 décrit tout. `guide-du-mj.md` n'a reçu que la phrase de la fouille.
