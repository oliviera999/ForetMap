# Rapport du lot `allege-2` — Alléger ce que la tablette charge après le lien de classe

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : `faite`.

Décision : `DEC-155`. Branche : `claude/gl-projection-allege-2`, partie de
`origin/claude/gl-projection-integration` (`1cd6af1d1`).

## Mesure avant (étape 1)

Build de production local (`NODE_ENV=production`, Vite 8.4.2 / Rolldown) sur l'intégration
`1cd6af1d1`. Fermeture statique de l'entrée, tirée de `dist/.vite/manifest.json` (l'entrée et ses
`imports`, récursivement, avec leurs feuilles), poids décodé des fichiers. Le module dominant de
chaque morceau vient d'un build de mesure à part (un greffon `generateBundle` qui relève le
`renderedLength` de chaque module, avant minification : ces Ko-là ne s'additionnent pas aux Ko
des fichiers). Le nom d'un morceau partagé est celui que Rolldown lui donne, souvent sans
rapport avec ce qu'il contient (`visitMascotInteractionEvents-*.js` est surtout Zod,
`GLSpellCastEffectParams-*.js` surtout le moteur de la carte du moment).

La fermeture de `GLAppShell` **comprend** celle de l'écran de connexion (React, icônes, `gl-*.js`) :
358 Ko de JS que la tablette a déjà quand elle ouvre le lien de classe.

Le détail, fichier par fichier, est en fin de rapport.

## Mesure après (étapes 2 et 3)

Même méthode, sur la branche (`npm run build` de production) :

| Fermeture statique | Avant | Après | Écart |
| --- | ---: | ---: | ---: |
| `GLAppShell` — JS | 1 474,6 Ko, 72 fichiers | **912,7 Ko, 61 fichiers** | −561,9 Ko (−38 %) |
| `GLAppShell` — CSS | 325,4 Ko, 9 fichiers | 321,8 Ko, 9 fichiers | −3,6 Ko (`FoodWebGraph.css`) |
| `GLClassLinkEntry` — JS | 372,0 Ko, 16 fichiers | 371,6 Ko, 16 fichiers | −0,4 Ko |
| Écran de connexion G&L (`gl.html`) — JS | 358,3 Ko | 357,9 Ko | −0,4 Ko |
| Écran de connexion G&L (`gl.html`) — CSS | 223,8 Ko | 223,8 Ko | inchangé |
| Écran de connexion ForêtMap — JS | 510,9 Ko, 16 fichiers | 511,3 Ko, 18 fichiers | +0,4 Ko (voir « Choix ») |

Après la fusion de l'intégration (lot `projection-4`, `fe0b1fe34`) : 912,6 Ko de JS et
**329,4 Ko de CSS** (les styles de la projection vont dans `gl-table.css`, que le shell charge) ;
les plafonds sont posés sur ces mesures-là.

Ce qui a quitté la fermeture du shell : le rendu Markdown (`marked` + DOMPurify, 86 Ko, et
`markdown.js`, 7,5 Ko), Zod (≈ 83 Ko : il était presque tout le morceau
`visitMascotInteractionEvents-*.js`, 101 Ko), le réseau trophique (`FoodWebGraph` 37 Ko et son
modèle 13,4 Ko), les paramètres d'effets des sorts (avec l'assistant de sort), la projection
(`GLProjectionView` et ses panneaux), l'éditeur riche (`turndown`, `GLRichTextEditor`), la
médiathèque, l'éditeur du plateau, les onglets d'un compte (Nature, Carnet, Caravane, Stats,
« Comprendre le jeu »), les panneaux par-dessus la table (question de case, contenu de zone,
pages, fiche, mot du glossaire, sort, profil, intro).

Sur réseau bridé (Wi-Fi faible simulé : 4 Mbit/s, 60 ms, cache vidé), tablette d'équipe
rechargée en plein tour (`e2e/gl-allege-2-captures.spec.js`, mesures relevées par CDP) :

| | Avant | Après |
| --- | ---: | ---: |
| JS reçu (compressé) avant le plateau | 580,6 Ko, 72 fichiers | **395,0 Ko, 61 fichiers** (−32 %) |
| Temps jusqu'au plateau et à la carte du moment | 2,43 s | **2,00 s** (−18 %) |
| JS reçu 8 s après le plateau (préchargement au repos compris) | 580,6 Ko | 508,7 Ko |

Le temps mesuré comprend la session, l'API et l'image du plateau ; sur le Wi-Fi réel du lycée
(5 à 15 s de retard à la recette du 15/12), le gain en octets est le même, le gain en temps
d'autant plus grand que le débit est faible.

### Flash de contenu vide (étape 4)

- **Une fois préchargé** (1,5 s après l'arrivée du plateau, au repos), un panneau se rend sans
  détour par `Suspense` (`morceauADemande`, test « préchargé, il se rend tout de suite, sans repli
  d'attente ») : **0 ms** d'attente, aucune image vide.
- **Ouvert « à froid »** (avant la fin du préchargement, donc dans les ~2 s qui suivent l'arrivée
  du plateau), sur le réseau bridé : chaque morceau arrive en 83 à 499 ms depuis le début de sa
  requête (31 fichiers, 113,7 Ko au total, tous reçus moins de 0,5 s après le départ du
  préchargement). Le pire cas est l'assistant de sort (499 ms, morceau le plus profond) ; la
  question de case (`GLQcmPopover` et le Markdown) arrive en 243 ms, la fiche en 295 ms, le mot
  du glossaire en 428 ms. Un geste qui ouvre ces panneaux (jet, déplacement, réponse) ne tombe
  pas dans ces deux secondes en pratique ; je n'ai pas mesuré de flash de plus de 300 ms sur le
  parcours capturé.
- Le texte d'une page (carnet, péripétie) ne laisse jamais de vide : en attendant le rendu, le
  texte se lit sans mise en forme dans le même conteneur (`GLPageTexteADemande`).
- Les onglets d'un compte gardent le repli existant (`gl-tab-loading`) ; ils se préchargent au
  repos eux aussi pour un compte (`MORCEAUX_DU_COMPTE`), pas sur la tablette d'équipe.

### Captures (étape 4)

`docs/captures/gl-projection/allege-2/avant/` (build de `1cd6af1d1`) et `apres/` (cette branche),
mêmes noms : tablette d'équipe (premier écran, fouille, question de zone, question de case) en
1024 × 768 et 1280 × 800, projection en 1024 × 768, 1280 × 800, 1280 × 720 et 1920 × 1080,
console du prof en 1280 × 800, « Mon sac » et le Marché en 1024 × 768 et 390 × 844. Comparaison
pixel à pixel : identiques au pixel près pour le premier écran, la fouille, « Mon sac » et le
Marché ; les autres ne diffèrent que par le contenu tiré au hasard de la partie fraîche (phrase
fausse d'Olu, question tirée, nom et numéro de la partie) — même mise en page, mêmes styles.

## Commits

- `fe841abc6` chore(gl): allege-2 — mesure de la fermeture statique du shell connecté (avant)
- `c1e9a974d` feat(gl): allege-2 — la tablette charge à la demande ce qui ne sert pas au plateau
- `2c6f0f191` chore(gl): allege-2 — plafond « shell connecté G&L » dans check:bundle
- `f7fc37070` chore(gl): allege-2 — captures avant / après, mesures sur réseau bridé, rapport
- `e63b858df` fix(gl): allege-2 — un panneau monté avant son chargement n'est plus remonté
- (dernier) chore(gl): allege-2 — rapport final (banc, vérifications)

## Étapes livrées

1. Mesure avant (ci-dessus).
2. Chargement à la demande : `src/gl/components/glMorceauxADemande.js` (que des `import()`),
   `morceauADemande`, `GLMonteQuandOuvert` et `useGlPrechargeAuRepos` dans
   `src/gl/utils/lazyAvecReprise.jsx` (mêmes reprises que `lazyAvecReprise`). Points de
   chargement : `GLAppShell` (onglets, projection, panneaux, zones feuillet), `GLGameBoard`
   (question de case, contenu de zone, pages de zone, éditeur du plateau), `GLTeamSessionView`
   (assistant de sort, préchargement de la tablette), `GLTenirPiste` (fiche, mot), `GLHelpDock`
   (« Comprendre le jeu »), `GLPeripetieOverlay` et `GLCarnetClasseView` (texte des pages).
3. Plafond « Gnomes & Licornes (shell connecté) » dans `scripts/check-bundle-budget.js` :
   950 Ko de JS, 342 Ko de CSS ; tests dans `tests/bundle-budget.test.js`.
4. Captures, mesures, e2e `gl-*` (voir « Vérifications »).

## Étapes écartées

Aucune. Constats revérifiés sur le code : tous présents au départ (chunk du shell 476,1 Ko, 72
fichiers, 1 474,6 Ko — la fiche disait 472 Ko et 1 471 Ko sur `1a8922c`).

## Choix faits sans demander

- **Zod et les mascottes de la Visite (fichiers ForêtMap, autre couloir)** : le morceau
  `visitMascotInteractionEvents-*.js` (≈ 100 Ko) était surtout Zod, amené par trois chemins :
  `mapViewMascotMotion.js` → `visitMascotInteractionEvents.js`, `visitMascotState.js` (et
  `visitMascotDialogApply.js`, `visitMascotCustomBehaviors.js`) → `visitMascotDialogEvents.js`,
  et les zones feuillet. Les constantes sans Zod sont **déplacées, pas réécrites**, dans
  `src/utils/visitMascotDialogEventsCore.js` et `src/utils/visitMascotInteractionEventIds.js` ;
  les fichiers d'origine les réexportent (mêmes objets, contrôlé par
  `tests/gl-shell-lazy.test.js`), leurs importeurs ForêtMap ne changent pas. Quatre fichiers
  `src/utils/` ne changent que d'import. Le miroir serveur suit : deux lignes dans
  `scripts/sync-visit-pack-server-lib.js`, deux fichiers de plus dans `lib/visit-pack/`, deux
  lignes dans la liste obligatoire de `scripts/prepare-runtime-deploy.js`, une phrase dans
  `docs/EXPLOITATION.md` (« 10 fichiers »). Testé côté ForêtMap : `npm run test:ui` entier,
  `tests/visit-mascot-dialog.test.js`, `tests/mascot-pack-validator-resolve.test.js`, import du
  miroir sous Node.
- **Zones feuillet** : `useGlFeuilletZones` (nouveau hook) charge `glFeuilletZonesBundle.js` et
  son validateur à la demande, une fois le plateau du chapitre connu ; aucune zone d'ici là
  (comme avant la lecture de la partie). La tablette d'équipe ne s'en sert pas.
- **`questionsPoseesEnProjection`** (fonction pure) et `QUESTION_POSEE_MAX_MS` passent de
  `GLProjectionView.jsx` à `src/gl/utils/glProjectionMoments.js` : l'écran d'équipe les lisait
  et ramenait toute la projection. `GLProjectionView.jsx` les réexporte (test inchangé).
- **Montage à la première ouverture** (`GLMonteQuandOuvert`) : un panneau qui était monté fermé
  en permanence n'est monté qu'à sa première ouverture, puis reste monté (les animations de
  fermeture restent). Fermé, aucun de ces panneaux ne rendait rien ; seul l'assistant de sort
  recopie un brouillon de contributions quand il est fermé : il le recopie à son premier
  montage, même résultat.
- **Rendu choisi au montage** (`e63b858df`) : un panneau monté avant la fin de son chargement
  garde son chemin (`React.lazy`) ; en changer sur un rendu suivant l'aurait remonté (état
  perdu). Trouvé à la relecture du diff, après les e2e et les captures, qui passent par le
  chemin direct (panneaux préchargés) et ne sont pas concernés.
- **Préchargement au repos** : 1,5 s après le premier écran, puis `requestIdleCallback`
  (délai 3 s au plus). Tablette : `MORCEAUX_DE_LA_TABLETTE` (huit morceaux) ; compte d'élève :
  `MORCEAUX_DU_COMPTE` ; projection : rien de plus.
- **Plafond du shell à + 4 % environ** (950 / 912,6 Ko ; 342 / 329,4 Ko, mesures après fusion
  de projection-4), sous les 5 % de la fiche : les lots de la vague 2 ajoutent du code à la tablette (`cartes-1`, `roles-1`,
  `charte-1`).
- **Plafond de l'écran de connexion de ForêtMap 511 → 512 Ko**, justifié dans le script :
  aucun code ForêtMap ajouté. Le shell de G&L ne charge plus d'emblée la fiche ni le bouton
  d'accusé de lecture ; Rolldown sort alors `biodivEnums`/`enumCore` et `learningGatingEvents`
  du morceau de la visionneuse (commun aux deux produits) en deux petits morceaux, et l'écran de
  connexion de ForêtMap paie 0,4 Ko d'imports en plus (510,9 → 511,3 Ko). Les y garder coûtait
  8,4 Ko à la tablette ; quatre essais de `manualChunks` les faisaient tomber, avec leurs
  dépendances, dans l'écran de connexion de G&L (+19 à +35 Ko). **À trancher par
  l'orchestratrice** si ce relèvement ne convient pas : l'autre issue est d'importer
  statiquement ces deux petits modules depuis le shell (+8,4 Ko à la tablette).

## Contrats de test changés

- `tests-ui/gl/GLPageTexte.test.jsx` : « carnet de la caravane : la page ouverte » et
  « péripétie » attendent la mise en forme (`waitFor`) ; le carnet vérifie d'abord que le texte
  se lit tout de suite (« Un mot et deux. »). Textes attendus inchangés.
- Nouveaux : `tests/gl-shell-lazy.test.js` (32 tests), `tests-ui/gl/useGlFeuilletZones.test.jsx`,
  six tests dans `tests-ui/gl/lazyAvecReprise.test.jsx`, deux dans `tests/bundle-budget.test.js`.
- `e2e/gl-allege-2-captures.spec.js` : relevé hors suite (`GL_ALLEGE2_PHASE=avant|apres`).

## Migrations

Aucune.

## Banc

Régime : fumée (le lot ne touche pas au moteur). Une passe, à la fin, sur la base
`foretmap_allege_2_sim` (`gl:sim:db` : `refuses` vide).

- `ensemble-unifie --runs 5 --seed 14` : **vert** — 10 exécutions sur 10 menées au bout,
  0 échec, 0 réponse 5xx, 0 bourse d'une autre équipe servie, aucun mot interdit (le relevé
  « corpus » ne trouve que « corbeau » dans les pages de Sélène, permis). Attendus manqués
  (avertissements) : `equipesSousVoile` partout, `partGnomes` à presque tous les plateaux,
  `carnetComplet` (moyenne P1, P2), `doublePlafond` (P4) — ceux déjà manqués au départ du
  chantier ; le lot ne touche ni au moteur ni aux réglages.
- `multi-appareils --runs 5 --seed 14` : **vert** — 5 sur 5, 0 échec, 0 5xx, 0 fuite ;
  attendus 10/12 (manqués : `equipesSousVoile`, `partGnomes`). Interblocages InnoDB rejoués
  par le serveur (attendus dans ce scénario).
- Rejoué après la fusion de `projection-4` : mêmes résultats (10 + 5 exécutions, 0 échec, 0 5xx,
  0 fuite ; attendus manqués identiques).

## Vérifications

- `npm run lint` (0 erreur), `npm run format:check` : verts.
- `npm run test:ui` : 963 fichiers, 8 146 tests au départ ; **964 fichiers, 8 155 tests, tous
  verts** à la fin.
- `npm test` : au départ, 7 851 tests, 7 échecs déjà là (`tests/api.test.js` : trois créations
  de tâche en 400 ; relais média et polices locales : réseau sortant). À la fin : 7 896 tests,
  6 échecs, des mêmes familles (relais média, polices locales, deux listes de tâches de
  ForêtMap). Les deux tests de listes de tâches (`tests/api.test.js` « assigned_count global »,
  `tests/security-access-controls.test.js` « R9 ») passent sur une base de test neuve, où
  retombent à leur place les trois échecs du départ : instables selon l'état de la base, sans
  lien avec ce lot (aucun code serveur touché hors miroir `lib/visit-pack/`).
- `tests/gl-shell-lazy.test.js` (32), `tests/bundle-budget.test.js` (7) : verts.
- **Après la fusion de l'intégration** (`projection-4`, commit `c6cd409d9`), tout est rejoué :
  `npm run test:ui` 964 fichiers, 8 169 tests verts ; `check:bundle` vert (912,6 Ko / 329,4 Ko
  pour le shell) ; e2e de la projection, des tablettes, du flou, du carnet et du voile
  (8 fichiers) : 14 réussis, 1 instable réussi au second essai (`gl-tenir-tablettes`, « quatre
  tablettes… » : la carte du moment encore sur `geste` au lieu de `jet_suspens`, temps réel sous
  charge, sans panneau chargé à la demande en jeu ; il avait réussi du premier coup dans la passe
  complète) ; `npm test` : 7 900 tests, 15 échecs, tous des listes de tâches de ForêtMap et le
  réseau sortant ; rejoués sur une base de test neuve, les six fichiers concernés
  (`api`, `audit-fm-lot5-visibilite`, `mcp-domain-tasks`, `security-access-controls`,
  `student-referents-visibility`, `tasks-group-visibility`) ne gardent que les trois échecs du
  départ : la base `foretmap_allege_2_test`, remplie par trois passes, dépasse la limite des
  listes de tâches des tests. Banc rejoué : vert, mêmes attendus manqués (voir « Banc »).
- **Seconde fusion** (`case-1`, commit `c0bc9fc08`) : `npm run lint` (0 erreur),
  `format:check`, `test:ui` (965 fichiers, 8 192 tests) verts ; `check:bundle` vert (shell :
  912,8 Ko de JS, 331,7 Ko de CSS sous 950 / 342) ; `npm test` sur une base de test recréée :
  7 918 tests, **exactement les 7 échecs du départ** (trois créations de tâche en 400, relais
  média, polices locales) ; banc rejoué, vert (10 + 5 exécutions, 0 échec, 0 5xx, 0 fuite,
  mêmes attendus manqués).
- **Troisième fusion** (`coherence-1`, `444d81a07`), faite en partant : pas de conflit ;
  `lint`, `format:check`, `test:ui` (968 fichiers, 8 204 tests), `tests/gl-shell-lazy.test.js`
  et `check:bundle` (shell : 914,1 Ko de JS en 62 fichiers, 332,1 Ko de CSS) verts. `npm test`,
  le banc et les e2e n'ont **pas** été rejoués après celle-ci (ils l'avaient été après les deux
  précédentes) : à rejouer à la fusion du lot si l'intégration a encore bougé.
- `npm run build` (avec `NODE_ENV=production` : le shell de session exporte `NODE_ENV=test`, et
  `check:bundle` refuse un build de développement) et `npm run check:runtime` : verts.
- `npm run check:bundle` : vert (trois plafonds).
- e2e `gl-*` (48 fichiers, sous le verrou) : **99 réussis, 3 ignorés, 0 échec** en 11 min.

## Pour les règles

Rien : aucune phrase des règles ne devient fausse.

## À relire par Oliv

Aucun texte d'élève nouveau ni changé. Relecture garde-fous faite par moi (pas d'outil de
sous-agent dans cette session) : le seul texte montré nouvellement est celui d'une page, sans
ses marques d'emphase, le temps que le rendu arrive.

## À faire par Oliv après la vague

Rien à poser en prod (aucun réglage, aucun catalogue, aucune donnée).

## Ce que les lots suivants doivent savoir

- **Un panneau qui s'ouvre par-dessus la table, un onglet, un écran d'un autre appareil** :
  l'ajouter à `src/gl/components/glMorceauxADemande.js` (un `import()`, jamais un import
  statique) et le monter dans `GLMonteQuandOuvert` s'il est toujours dans l'arbre. Le placer dans
  `MORCEAUX_DE_LA_TABLETTE` si la tablette l'ouvre d'elle-même. `tests/gl-shell-lazy.test.js`
  nomme le chemin d'un module lourd revenu (Markdown, Zod, réseau trophique, projection…).
- **Une fonction pure** lue par l'écran d'équipe ne vit pas dans le fichier d'un composant lourd
  (piège de `questionsPoseesEnProjection`).
- **Tests UI** : un composant servi par un morceau n'est pas là au premier rendu tant qu'il n'a
  pas été chargé ; attendre (`findBy…`, `waitFor`) ou appeler `Morceau.precharger()` avant.
- **Plafond « shell connecté G&L »** : 950 Ko de JS, 342 Ko de CSS (912,6 / 329,4 à la clôture de
  ce lot). La CSS du shell comprend `gl-table.css` et `gl-tenir.css` : un style de projection
  (règle de `css-1`) y compte aussi. Un lot qui ajoute au premier écran de la tablette le mesure
  (`node scripts/check-bundle-budget.js --report`).
- **Plafond ForêtMap** : 512 Ko (511,3 Ko à la clôture).
- Les zones feuillet se lisent par `useGlFeuilletZones(plateau)`, plus par
  `glFeuilletZonesBundle.js` en import statique dans le shell.
- Ordre des feuilles vérifié en prod : `gl-tenir.css` et `gl-table.css` gardent leur place ;
  `GLAppShell-*.css` devient `GLOluBulle-*.css` + `gl-rewards-*.css` (mêmes 57 règles, même ordre),
  `FoodWebGraph-*.css` (sélecteurs `pedago-foodweb*` seuls) part avec la vue Nature.

## Mesure avant, fichier par fichier (étape 1)

#### `src/gl/components/app/GLAppShell.jsx` — JS 1474.6 Ko en 72 fichiers · CSS 325.4 Ko en 9 fichiers

| Ko | Fichier | Module source dominant (Ko rendus) |
| ---: | --- | --- |
| 476.1 | `GLAppShell-DLflwO-A.js` | `src/gl/components/app/GLAppShell.jsx (44.3)` |
| 205.4 | `react-vendor-CHwikKxE.js` | `node_modules/react-dom/cjs/react-dom-client.production.js (516.9)` |
| 101.0 | `visitMascotInteractionEvents-CR9NDjjN.js` | `node_modules/zod/v4/core/schemas.js (50.5)` |
| 86.0 | `markdown-DAO4t7-Y.js` | `node_modules/marked/lib/marked.esm.js (70.9)` |
| 71.5 | `gl-BD_Lvlgw.js` | `src/gl/components/GLAuthView.jsx (15.5)` |
| 66.9 | `GLSpellCastEffectParams-Boijuhm4.js` | `src/gl/utils/glTenirMoment.js (16.8)` |
| 44.9 | `DialogShell-ClaxQSG9.js` | `src/shared/components/LearningAcknowledgeButton.jsx (19.3)` |
| 41.1 | `socket-io-BhTzzx1W.js` | `node_modules/engine.io-client/build/esm/socket.js (12.3)` |
| 40.8 | `icons-BHoLWBGt.js` | `node_modules/react/cjs/react.production.js (15.6)` |
| 37.0 | `FoodWebGraph-mBxPIwBg.js` | `src/components/pedago/FoodWebGraph.jsx (39.1)` |
| 26.7 | `usePctMapViewport-BLUiOyPu.js` | `src/shared/pct-map/usePctMapViewport.js (36.8)` |
| 23.5 | `AppDialogsProvider-CgC_pu-t.js` | `src/shared/mascot/VisitMascotFallbackSvg.jsx (30.1)` |
| 21.9 | `ImageLightboxProvider-ZRMHOz7d.js` | `src/shared/enums/biodivEnums.js (9.3)` |
| 20.7 | `appBase-BU5rYukw.js` | `node_modules/zod/v4/core/util.js (15.1)` |
| 19.2 | `MediaLibraryMenu-3gsjmXqO.js` | `src/shared/components/MediaLibraryMenu.jsx (15.7)` |
| 15.0 | `useDialogA11y-DGT3oVTo.js` | `src/services/api.js (14.2)` |
| 13.4 | `foodWebGraphModel-CwqcP7bN.js` | `src/components/pedago/foodWebGraphModel.js (19.5)` |
| 11.3 | `Tooltip-BHUbxUgE.js` | `src/shared/ui/BottomSheet.jsx (9.5)` |
| 11.1 | `richTextCore-JaxTtAmg.js` | `node_modules/turndown/lib/turndown.browser.es.js (18.5)` |
| 9.5 | `presenceListPatch-doQ73G8u.js` | `src/shared/journal/JournalReadModal.jsx (10.3)` |
| 9.4 | `GLRichTextEditor-B6Hh2ZUf.js` | `src/gl/components/ui/GLRichTextEditor.jsx (12.7)` |
| 9.3 | `JournalBookView-pthkK9t2.js` | `src/shared/journal/JournalBookView.jsx (10.1)` |
| 7.9 | `usePlaceFocusFx-B_f-Tx3R.js` | `src/shared/pct-map/usePlaceFocusSequence.js (4.8)` |
| 7.5 | `version-badge-xlVI4X7W.js` | `src/shared/utils/oluRewardsVoice.js (3.3)` |
| 7.5 | `markdown-br0IdGk9.js` | `src/shared/platform/markdown.js (12.8)` |
| 7.4 | `gl-table-CaZXZRBC.js` | `src/gl/utils/glMascotCatalog.js (3.7)` |
| 6.3 | `glVoyageurSounds-zhGEUsYn.js` | `src/gl/utils/glVoyageurSounds.js (7.9)` |
| 5.7 | `dragReleaseClickGuard-BuSERV-4.js` | `src/shared/brand/brandThemeCore.js (3.3)` |
| 5.5 | `AutoSaveStatus-CWeTm9mS.js` | `src/shared/hooks/useDebouncedAutoSave.js (10.9)` |
| 5.2 | `MapFullscreenShell-BBPmZ4X-.js` | `src/utils/mapOverlayTypography.js (4.8)` |
| 4.0 | `oluLearningVoice--ImbQNBd.js` | `src/shared/utils/oluLearningVoice.js (5.4)` |
| 3.8 | `glSocketClient-DMfNsjY_.js` | `src/gl/realtime/glSocketClient.js (7.6)` |
| 3.8 | `glImageFrame-DOXZ97Ta.js` | `src/shared/image-frame/glImageFrameCore.js (3.5)` |
| 3.7 | `GLImageFrameEditor-EQNiLHNl.js` | `src/shared/image-frame/ImageFrameEditor.jsx (5.2)` |
| 3.5 | `RewardsPanel-CxPGi5Ph.js` | `src/shared/rewards/RewardsPanel.jsx (5.9)` |
| 3.1 | `GLLearningAcknowledgeButton-CDVz6l-M.js` | `src/gl/components/GLLoupeButton.jsx (2.8)` |
| 2.8 | `GLImageInlineInsertControls-ibGMKSin.js` | `src/gl/components/GLImageInlineInsertControls.jsx (4.3)` |
| 2.7 | `mapViewMascotMotion-Cpgatayv.js` | `src/utils/mapViewMascotMotion.js (1.8)` |
| 2.7 | `AppStatusSticky-DbuFzefu.js` | `src/shared/components/AppStatusSticky.jsx (3.7)` |
| 2.5 | `glMainCore-DfZtT4mL.js` | `src/gl/constants/tenirTextes.js (2.3)` |
| 2.2 | `useScrollReveal-C-0t-JzQ.js` | `src/shared/utils/motionMath.js (2.5)` |
| 2.1 | `image-DpvAvKZp.js` | `src/shared/platform/image.js (3.4)` |
| 2.0 | `pctPolygon-DmUw3jU5.js` | `src/shared/pct-map/pctPolygon.js (3.9)` |
| 2.0 | `glStorySceneRefs-CwDkMn0I.js` | `src/gl/utils/glStorySceneRefs.js (3.5)` |
| 1.7 | `preload-helper-DdBB-4Xk.js` | `vite/preload-helper.js (3.4)` |
| 1.6 | `VisitMapMascotRenderer-DOEXis0a.js` | `src/components/VisitMapMascotRenderer.jsx (1.9)` |
| 1.3 | `FallbackImage-DM6yFO1I.js` | `src/shared/components/FallbackImage.jsx (1.3)` |
| 1.1 | `spriteCutCatalogEntry-8ItNRTqz.js` | `src/shared/mascot-pack/spriteCutCatalogEntry.js (1.8)` |
| 1.1 | `downloadAuthedFile-BRkwVwdZ.js` | `src/shared/downloadAuthedFile.js (1.7)` |
| 1.0 | `classNames-BbNYxRS4.js` | `src/shared/hooks/usePrefersReducedMotion.js (1.6)` |
| 1.0 | `useGlNarrator-BIHhqg2z.js` | `src/gl/hooks/useGlNarrator.js (1.1)` |
| 0.9 | `journalUi-CC1tDWhz.js` | `src/gl/components/journalUi.js (0.8)` |
| 0.8 | `bodyScrollLock-kwQEPmMD.js` | `src/shared/platform/bodyScrollLock.js (0.9)` |
| 0.8 | `Button-aca1Xfmr.js` | `src/shared/ui/Button.jsx (1.1)` |
| 0.8 | `rolldown-runtime-BLXQ4ufn.js` | `rolldown/runtime.js (1.4)` |
| 0.7 | `GlMapOverlaySettingsContext-youER529.js` | `src/gl/context/GlMapOverlaySettingsContext.jsx (1.2)` |
| 0.7 | `glossaryCardCore-DNaUlWyW.js` | `src/shared/glossary/glossaryCardCore.js (1.3)` |
| 0.6 | `EmptyState-k54OFA2M.js` | `src/shared/components/EmptyState.jsx (1.1)` |
| 0.6 | `brandNames-fFT31nUf.js` | `src/shared/brand/brandNames.js (0.9)` |
| 0.6 | `GLGemme-D2ZSRzX-.js` | `src/gl/components/GLGemme.jsx (0.8)` |
| 0.5 | `GLJournalImportButton-pcE6Rh4C.js` | `src/gl/components/GLJournalImportButton.jsx (0.7)` |
| 0.5 | `mascotBehaviorEngine-DmIwyiTG.js` | `src/utils/mascotBehaviorEngine.js (0.9)` |
| 0.5 | `GLIconePeinte-DBslygTa.js` | `src/gl/components/GLIconePeinte.jsx (0.7)` |
| 0.4 | `emojiMojibakeCore-C60Iin2f.js` | `src/shared/emojiMojibakeCore.js (1.2)` |
| 0.4 | `glLearningFields-BhwZy2bl.js` | `src/gl/utils/glLearningFields.js (0.6)` |
| 0.4 | `FloatingDock-Cm_u_xg5.js` | `src/shared/components/FloatingDock.jsx (0.5)` |
| 0.3 | `GLSelect-G8_aZE2Z.js` | `src/gl/components/ui/GLSelect.jsx (0.4)` |
| 0.3 | `useTimedToastState-CM8y0Vg0.js` | `src/shared/hooks/useTimedToastState.js (0.5)` |
| 0.3 | `useLatestRequest-CPZb4V9O.js` | `src/shared/hooks/useLatestRequest.js (0.4)` |
| 0.2 | `personalDataExport-DBtF4p8D.js` | `src/shared/personalDataExport.js (0.3)` |
| 0.2 | `fileToDataUrl-I_hyAROY.js` | `src/shared/platform/fileToDataUrl.js (0.3)` |
| 0.0 | `glQcmDisplay-DF2fxgjZ.js` | `src/gl/utils/glQcmDisplay.js (0.0)` |
| 184.4 | `gl-DfAdZE3B.css` | feuille de style |
| 90.6 | `gl-table-bmPl0nvP.css` | feuille de style |
| 35.7 | `map-action-CQU45_pt.css` | feuille de style |
| 4.8 | `GLAppShell-Dp4N6P1n.css` | feuille de style |
| 3.6 | `FoodWebGraph-CvGVOH1h.css` | feuille de style |
| 2.8 | `dragReleaseClickGuard-DKelHO6a.css` | feuille de style |
| 2.1 | `usePlaceFocusFx-DAIf9iDP.css` | feuille de style |
| 1.0 | `AppStatusSticky-DK8W7_8X.css` | feuille de style |
| 0.6 | `version-badge-Bi1a0lIo.css` | feuille de style |

#### `src/gl/components/tenir/GLClassLinkEntry.jsx` — JS 372.0 Ko en 16 fichiers · CSS 314.4 Ko en 5 fichiers

| Ko | Fichier | Module source dominant (Ko rendus) |
| ---: | --- | --- |
| 205.4 | `react-vendor-CHwikKxE.js` | `node_modules/react-dom/cjs/react-dom-client.production.js (516.9)` |
| 71.5 | `gl-BD_Lvlgw.js` | `src/gl/components/GLAuthView.jsx (15.5)` |
| 40.8 | `icons-BHoLWBGt.js` | `node_modules/react/cjs/react.production.js (15.6)` |
| 20.7 | `appBase-BU5rYukw.js` | `node_modules/zod/v4/core/util.js (15.1)` |
| 7.4 | `gl-table-CaZXZRBC.js` | `src/gl/utils/glMascotCatalog.js (3.7)` |
| 5.7 | `dragReleaseClickGuard-BuSERV-4.js` | `src/shared/brand/brandThemeCore.js (3.3)` |
| 5.1 | `GLClassLinkEntry-C9osuRjW.js` | `src/gl/components/tenir/GLClassLinkEntry.jsx (9.3)` |
| 3.8 | `glImageFrame-DOXZ97Ta.js` | `src/shared/image-frame/glImageFrameCore.js (3.5)` |
| 2.7 | `AppStatusSticky-DbuFzefu.js` | `src/shared/components/AppStatusSticky.jsx (3.7)` |
| 2.2 | `useScrollReveal-C-0t-JzQ.js` | `src/shared/utils/motionMath.js (2.5)` |
| 1.7 | `preload-helper-DdBB-4Xk.js` | `vite/preload-helper.js (3.4)` |
| 1.3 | `FallbackImage-DM6yFO1I.js` | `src/shared/components/FallbackImage.jsx (1.3)` |
| 1.1 | `spriteCutCatalogEntry-8ItNRTqz.js` | `src/shared/mascot-pack/spriteCutCatalogEntry.js (1.8)` |
| 1.0 | `classNames-BbNYxRS4.js` | `src/shared/hooks/usePrefersReducedMotion.js (1.6)` |
| 0.8 | `Button-aca1Xfmr.js` | `src/shared/ui/Button.jsx (1.1)` |
| 0.8 | `rolldown-runtime-BLXQ4ufn.js` | `rolldown/runtime.js (1.4)` |
| 184.4 | `gl-DfAdZE3B.css` | feuille de style |
| 90.6 | `gl-table-bmPl0nvP.css` | feuille de style |
| 35.7 | `map-action-CQU45_pt.css` | feuille de style |
| 2.8 | `dragReleaseClickGuard-DKelHO6a.css` | feuille de style |
| 1.0 | `AppStatusSticky-DK8W7_8X.css` | feuille de style |

## Mesure après, fichier par fichier

#### `src/gl/components/app/GLAppShell.jsx` — JS 912.7 Ko en 61 fichiers · CSS 321.8 Ko en 9 fichiers

| Ko | Fichier | Module source dominant (Ko rendus) |
| ---: | --- | --- |
| 205.4 | `react-vendor-CHwikKxE.js` | `node_modules/react-dom/cjs/react-dom-client.production.js (516.9)` |
| 141.5 | `GLAppShell-B2Lf9kn7.js` | `src/gl/components/app/GLAppShell.jsx (45.5)` |
| 96.4 | `GLPeripetieOverlay-C-C7aGMX.js` | `src/gl/components/GLGameBoard.jsx (34.2)` |
| 71.0 | `gl-C6uvWaC9.js` | `src/gl/components/GLAuthView.jsx (15.5)` |
| 41.1 | `socket-io-BhTzzx1W.js` | `node_modules/engine.io-client/build/esm/socket.js (12.3)` |
| 40.8 | `icons-BHoLWBGt.js` | `node_modules/react/cjs/react.production.js (15.6)` |
| 36.1 | `glBoardPath-KbkiY_a0.js` | `src/gl/utils/glTenirMoment.js (16.8)` |
| 26.7 | `usePctMapViewport-BLUiOyPu.js` | `src/shared/pct-map/usePctMapViewport.js (36.8)` |
| 23.5 | `AppDialogsProvider-CgC_pu-t.js` | `src/shared/mascot/VisitMascotFallbackSvg.jsx (30.1)` |
| 20.7 | `appBase-BU5rYukw.js` | `node_modules/zod/v4/core/util.js (15.1)` |
| 15.2 | `visitMascotInteractionEventIds-Cg6XkP0K.js` | `src/utils/visitMascotCatalog.js (13.8)` |
| 15.1 | `GLPageTexteADemande-CiZoICfe.js` | `src/gl/components/glMorceauxADemande.js (4.9)` |
| 15.1 | `useGlTourSons-Du8McTVD.js` | `src/gl/utils/glProjectionMoments.js (6.5)` |
| 15.0 | `useDialogA11y-DGT3oVTo.js` | `src/services/api.js (14.2)` |
| 13.5 | `ImageLightboxProvider-DXw_aaB8.js` | `src/shared/components/ImageLightbox.jsx (5.5)` |
| 12.6 | `DialogShell-DOXjq1R9.js` | `src/shared/components/GuidedTourOverlay.jsx (9.2)` |
| 11.3 | `Tooltip-BHUbxUgE.js` | `src/shared/ui/BottomSheet.jsx (9.5)` |
| 9.6 | `useGlTenirOlu-Bcjb_l4i.js` | `src/gl/hooks/useGlTenirOlu.js (15.0)` |
| 7.9 | `usePlaceFocusFx-B_f-Tx3R.js` | `src/shared/pct-map/usePlaceFocusSequence.js (4.8)` |
| 7.4 | `gl-table-CKvfqQtN.js` | `src/gl/utils/glMascotCatalog.js (3.7)` |
| 7.3 | `version-badge-B5GsIoPA.js` | `src/shared/utils/oluRewardsVoice.js (3.3)` |
| 5.7 | `dragReleaseClickGuard-BuSERV-4.js` | `src/shared/brand/brandThemeCore.js (3.3)` |
| 5.2 | `MapFullscreenShell-BBPmZ4X-.js` | `src/utils/mapOverlayTypography.js (4.8)` |
| 4.7 | `glVoyageurSounds-uWw9HyiW.js` | `src/gl/utils/glVoyageurSounds.js (7.9)` |
| 4.0 | `GLCeQuiChange-DH31nctn.js` | `src/shared/glSortMomentsCore.js (2.9)` |
| 3.9 | `GLVitalityDisplay-BuT3HStF.js` | `src/gl/components/GLVitalityDisplay.jsx (6.6)` |
| 3.8 | `glSocketClient-DTMvX_6Y.js` | `src/gl/realtime/glSocketClient.js (7.6)` |
| 3.8 | `glImageFrame-DOXZ97Ta.js` | `src/shared/image-frame/glImageFrameCore.js (3.5)` |
| 3.7 | `GLCarnetClasseView-C6Zo0bi8.js` | `src/gl/components/tenir/GLCarnetClasseView.jsx (6.2)` |
| 3.6 | `glSpellCastRules-BBoJPi_D.js` | `src/gl/utils/glSpellCastRules.js (6.3)` |
| 3.6 | `veilleeTextes-CKJN8IhD.js` | `src/gl/components/defis/veilleeTextes.js (4.1)` |
| 3.5 | `RewardsPanel-CAAH5hPm.js` | `src/shared/rewards/RewardsPanel.jsx (5.9)` |
| 3.3 | `GLOluBulle-BBfZL0r1.js` | `src/gl/components/tenir/GLOluBulle.jsx (5.3)` |
| 2.7 | `mapViewMascotMotion-CmnNoE_u.js` | `src/utils/mapViewMascotMotion.js (1.8)` |
| 2.7 | `AppStatusSticky-DbuFzefu.js` | `src/shared/components/AppStatusSticky.jsx (3.7)` |
| 2.5 | `tenirTextes-DPbkeUS2.js` | `src/gl/constants/tenirTextes.js (2.3)` |
| 2.2 | `useScrollReveal-C-0t-JzQ.js` | `src/shared/utils/motionMath.js (2.5)` |
| 2.0 | `pctPolygon-DmUw3jU5.js` | `src/shared/pct-map/pctPolygon.js (3.9)` |
| 1.7 | `preload-helper-DdBB-4Xk.js` | `vite/preload-helper.js (3.4)` |
| 1.6 | `VisitMapMascotRenderer-D7dlbstq.js` | `src/components/VisitMapMascotRenderer.jsx (1.9)` |
| 1.4 | `GLSortPrix-zj-qFUXb.js` | `src/gl/components/GLSortPrix.jsx (2.3)` |
| 1.4 | `GLFeuilletZoneOverlay-CK8nDtIw.js` | `src/gl/components/GLFeuilletZoneOverlay.jsx (2.4)` |
| 1.3 | `FallbackImage-DM6yFO1I.js` | `src/shared/components/FallbackImage.jsx (1.3)` |
| 1.2 | `GLMascotRenderer-h3Ef9bqj.js` | `src/gl/components/GLMascotRenderer.jsx (2.1)` |
| 1.1 | `spriteCutCatalogEntry-8ItNRTqz.js` | `src/shared/mascot-pack/spriteCutCatalogEntry.js (1.8)` |
| 1.0 | `classNames-BbNYxRS4.js` | `src/shared/hooks/usePrefersReducedMotion.js (1.6)` |
| 1.0 | `useGlNarrator-Bxe491G3.js` | `src/gl/hooks/useGlNarrator.js (1.1)` |
| 0.8 | `bodyScrollLock-kwQEPmMD.js` | `src/shared/platform/bodyScrollLock.js (0.9)` |
| 0.8 | `Button-aca1Xfmr.js` | `src/shared/ui/Button.jsx (1.1)` |
| 0.8 | `rolldown-runtime-BLXQ4ufn.js` | `rolldown/runtime.js (1.4)` |
| 0.7 | `GlMapOverlaySettingsContext-zH72X-rQ.js` | `src/gl/context/GlMapOverlaySettingsContext.jsx (1.2)` |
| 0.6 | `EmptyState-k54OFA2M.js` | `src/shared/components/EmptyState.jsx (1.1)` |
| 0.6 | `GLGemme-B583KaeD.js` | `src/gl/components/GLGemme.jsx (0.8)` |
| 0.5 | `mascotBehaviorEngine-C03ZSaI3.js` | `src/utils/mascotBehaviorEngine.js (0.9)` |
| 0.5 | `GLIconePeinte-BJLIKehU.js` | `src/gl/components/GLIconePeinte.jsx (0.7)` |
| 0.4 | `emojiMojibakeCore-C60Iin2f.js` | `src/shared/emojiMojibakeCore.js (1.2)` |
| 0.4 | `glLearningFields-BhwZy2bl.js` | `src/gl/utils/glLearningFields.js (0.6)` |
| 0.4 | `FloatingDock-Cm_u_xg5.js` | `src/shared/components/FloatingDock.jsx (0.5)` |
| 0.3 | `useTimedToastState-CM8y0Vg0.js` | `src/shared/hooks/useTimedToastState.js (0.5)` |
| 0.2 | `tempsReel-DGgBPDKk.js` | `src/gl/constants/tempsReel.js (0.3)` |
| 0.1 | `glGuillemets-D7baSoTx.js` | `src/gl/utils/glGuillemets.js (0.3)` |
| 184.4 | `gl-DfAdZE3B.css` | feuille de style |
| 90.6 | `gl-table-bmPl0nvP.css` | feuille de style |
| 35.7 | `map-action-CQU45_pt.css` | feuille de style |
| 4.1 | `gl-rewards-DfQQhqyP.css` | feuille de style |
| 2.8 | `dragReleaseClickGuard-DKelHO6a.css` | feuille de style |
| 2.1 | `usePlaceFocusFx-DAIf9iDP.css` | feuille de style |
| 1.0 | `AppStatusSticky-DK8W7_8X.css` | feuille de style |
| 0.6 | `GLOluBulle-CcZ-UWA4.css` | feuille de style |
| 0.6 | `version-badge-Bi1a0lIo.css` | feuille de style |

#### `src/gl/components/tenir/GLClassLinkEntry.jsx` — JS 371.6 Ko en 16 fichiers · CSS 314.4 Ko en 5 fichiers

| Ko | Fichier | Module source dominant (Ko rendus) |
| ---: | --- | --- |
| 205.4 | `react-vendor-CHwikKxE.js` | `node_modules/react-dom/cjs/react-dom-client.production.js (516.9)` |
| 71.0 | `gl-C6uvWaC9.js` | `src/gl/components/GLAuthView.jsx (15.5)` |
| 40.8 | `icons-BHoLWBGt.js` | `node_modules/react/cjs/react.production.js (15.6)` |
| 20.7 | `appBase-BU5rYukw.js` | `node_modules/zod/v4/core/util.js (15.1)` |
| 7.4 | `gl-table-CKvfqQtN.js` | `src/gl/utils/glMascotCatalog.js (3.7)` |
| 5.7 | `dragReleaseClickGuard-BuSERV-4.js` | `src/shared/brand/brandThemeCore.js (3.3)` |
| 5.1 | `GLClassLinkEntry-15uH6xHX.js` | `src/gl/components/tenir/GLClassLinkEntry.jsx (9.3)` |
| 3.8 | `glImageFrame-DOXZ97Ta.js` | `src/shared/image-frame/glImageFrameCore.js (3.5)` |
| 2.7 | `AppStatusSticky-DbuFzefu.js` | `src/shared/components/AppStatusSticky.jsx (3.7)` |
| 2.2 | `useScrollReveal-C-0t-JzQ.js` | `src/shared/utils/motionMath.js (2.5)` |
| 1.7 | `preload-helper-DdBB-4Xk.js` | `vite/preload-helper.js (3.4)` |
| 1.3 | `FallbackImage-DM6yFO1I.js` | `src/shared/components/FallbackImage.jsx (1.3)` |
| 1.1 | `spriteCutCatalogEntry-8ItNRTqz.js` | `src/shared/mascot-pack/spriteCutCatalogEntry.js (1.8)` |
| 1.0 | `classNames-BbNYxRS4.js` | `src/shared/hooks/usePrefersReducedMotion.js (1.6)` |
| 0.8 | `Button-aca1Xfmr.js` | `src/shared/ui/Button.jsx (1.1)` |
| 0.8 | `rolldown-runtime-BLXQ4ufn.js` | `rolldown/runtime.js (1.4)` |
| 184.4 | `gl-DfAdZE3B.css` | feuille de style |
| 90.6 | `gl-table-bmPl0nvP.css` | feuille de style |
| 35.7 | `map-action-CQU45_pt.css` | feuille de style |
| 2.8 | `dragReleaseClickGuard-DKelHO6a.css` | feuille de style |
| 1.0 | `AppStatusSticky-DK8W7_8X.css` | feuille de style |
