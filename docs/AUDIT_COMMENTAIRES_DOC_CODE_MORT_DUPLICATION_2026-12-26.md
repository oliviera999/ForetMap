# Audit — Commentaires, documentation, code mort et duplication (26 décembre 2026)

> **Statut : audit en lecture seule, aucune modification de code.** Relevé sur `main`
> (`a578c83`, v1.294.3). Périmètre : `server.js`, `database.js`, `lib/`, `routes/`, `middleware/`,
> `src/` (toutes les entrées), `scripts/`, `tests/`, `tests-ui/`, `docs/`, `.claude/`, `.cursor/`.
>
> Il prolonge `AUDIT_SHARED_REFACTO_BUGS_2026-12-20.md` (duplication ForêtMap / G&L, traité le
> 24/12) et ne reprend pas ses points laissés ouverts. Il suit la grille de `PARTAGE_FM_GL.md` § 8.
>
> Niveaux de preuve : **rejoué** (reproduit par un script jetable), **lu** (confirmé à la lecture du
> code), **à confirmer** (sorti d'un outil, non vérifié un par un).

> **Suivi (26/12/2026) : D1 et D2 traités** (lots 1 et 2). D1 : contrôle commun `lib/zipGuard.js` ; la
> même archive ne prend plus que 20 Mo. D2 : `src/shared/fresque/fresqueMirror.js`, copie locale
> propre à chaque compte, retirée dès l'enregistrement et à la déconnexion. Les constats restent
> tels qu'ils ont été écrits.
>
> **Lot 6 traité** : 103 images supprimées d'abord (14 Mo : `gl-corrections-visuelles`,
> `gl-mascottes-affichage`, `ui-ux-lot6`), citées nulle part. **Le § 4.3 était trop large** : sur les
> images qu'aucun document ne cite par leur nom, 601 (environ 129 Mo) sont dans un dossier auquel un
> rapport de lot renvoie. Supprimées ensuite sur décision du propriétaire, avec une note dans chaque
> rapport et le chemin pour les retrouver (`docs/captures/README.md`).
>
> **Feuillet du visiteur G&L** (§ 3.1) : la fonction n'est pas abandonnée (décision du propriétaire,
> 26/12), et elle marche. La vitrine actuelle (`GLGuestDemoBoard`) fait trouver les pages par
> « Fouiller », plus en arrivant sur une zone ; `useGLGuestFeuilletArrival` est l'ancien mécanisme.
>
> **Lot 3 traité** : gardes, workflows, chemins, liens et variables corrigés ; `.cursor/` prime en cas
> d'écart avec `.claude/`. Les deux jeux de skills restent. L'entrée `POST /api/gl/tutorials/:id/read`
> citée au § 4.2 n'a pas été retrouvée dans `API.md`.
>
> **Lot 4 traité** : les 14 fichiers du § 3.1 avec leurs tests (`useGLGuestFeuilletArrival` compris), 69 fonctions
> et constantes sans appelant, le cache Python versionné. **Gardés, après relecture** : `listParuresForGame`
> (les règles disent qu'une parure achetée est portée par la mascotte ; aucun appelant trouvé, donc
> peut-être un oubli de branchement, à trancher) ; `queueGlRewardsForGame` (sans
> appelant parce que `routes/gl/games/status.js` refaisait le calcul sur place, en « Tenir » seulement ;
> branchée depuis à la clôture de toute partie) ; `isChampReserveProf` et
> `GARDE_FOUS_EXCEPTIONS` (cités par le skill des garde-fous) ; `staffPlanCacheKey` (garde
> documentée) ; les deux miroirs du § 3.1 et ce qui ne sert qu'à des tests. Le § 3.4 n'est pas traité.
>
> **Lot 5 traité (27/12)** : valeurs et libellés UICN / origine lus dans le référentiel partagé
> (`biodivEnums`), des deux côtés ; commentaires périmés corrigés (ceux qui racontent un retrait
> restent).
>
> **`spoilerMaxLevel` vérifié (27/12)** : les quatre `resolveLoreSettings` n'y sont pour rien (personne
> ne lit ce champ). Le vrai trou était dans les questions du récit posées **en partie** : leurs mots du
> lexique partaient vers l'élève sans aucun filtre. Corrigé (`lib/gl/loreAudience.js`).
>
> **§ 2.4, à ne pas suivre tel quel** : `LocationLinksFields` et `LocationNotesFields` ne sont pas à
> fusionner. Sans case cochée, un lien suit le lieu, une note reste à l'encadrement.

## 1. En bref

Le code est sain sur ces quatre sujets : 0 `TODO`/`FIXME`, aucun bloc de code laissé en commentaire,
moins de 1 % de lignes dupliquées, 0 erreur ESLint, 53 miroirs générés à jour. Quatre points
méritent quand même une action :

| #   | Constat                                                                                           | Preuve | Gravité |
| --- | ------------------------------------------------------------------------------------------------- | ------ | ------- |
| D1  | La protection « bombe ZIP » (AP9) manque dans l'import de la bibliothèque de contenus G&L         | rejoué | 🟠      |
| D2  | La copie locale des fresques reste sur l'appareil après la déconnexion                            | lu     | 🟠      |
| M1  | 14 fichiers sans importeur en production, dont 12 que seuls des tests font vivre (≈ 1 100 lignes) | lu     | 🟡      |
| O1  | `CLAUDE.md` demande `requireTeacher` sur toute route prof ; aucune route ne l'utilise             | lu     | 🟡      |

D1 et D2 sont de vrais défauts, trouvés en cherchant du code dupliqué et du code mort.

## 2. Duplication

### 2.1 Mesures

| Zone       | Lignes dupliquées | Clones |
| ---------- | ----------------- | ------ |
| Backend    | 0,99 %            | 131    |
| Front      | 0,74 %            | 113    |
| CSS        | 0,19 %            | —      |
| `scripts/` | 1,46 %            | —      |
| Tests      | 1,63 %            | 373    |

`jscpd`, seuil de 70 jetons et 8 lignes, miroirs générés exclus. Un second relevé, au niveau des
fonctions, trouve 196 groupes de fonctions identiques : 269 copies en trop, environ 1 700 lignes.

### 2.2 D1 — un correctif posé d'un seul côté (rejoué)

L'audit du 30/09 (AP9) demandait de contrôler la taille décompressée **déclarée** avant de
décompresser. C'est fait dans `lib/mascotPackArchive.js` et `lib/spreadsheet.js`. La troisième
lecture d'archives, `extractZipEntries` (`lib/contentLibraryBulk.js:81`), appelle encore
`entry.getData()` avant tout contrôle.

Même archive de 612 ko contenant 600 Mo de zéros :

| Lecteur                                | Réponse | Mémoire prise avant le refus |
| -------------------------------------- | ------- | ---------------------------- |
| `parseMascotPackZipBuffer` (packs)     | refusée | 6 Mo                         |
| `extractZipEntries` (bibliothèque G&L) | refusée | **1 234 Mo**                 |

Les routes concernées (`/api/gl/admin/content-library/*`) exigent `gl.content.manage` : le risque
est un plantage par un fichier mal fait ou un compte de gestion compromis, pas une attaque anonyme.

**Correctif proposé** : une fonction commune `assertZipWithinLimits(entries, limites)` appelée par les
trois lecteurs, avec un test par lecteur.

### 2.3 Jumeaux divergents examinés et écartés

Ces différences sont voulues ou sans effet. Elles sont notées pour ne pas être rouvertes.

| Paire                                                   | Pourquoi ce n'est pas un défaut                                               |
| ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `stripDisallowedImageUrls` (carnet FM / GL)             | `user-journal/` n'est jamais lu par URL signée : rien à retirer côté ForêtMap |
| `loadThreadForApi` (forum FM / GL)                      | `forum_threads` n'a pas de colonne `is_deleted`                               |
| `shouldSkipArchiveEntry` (packs, sans refus des `..`)   | le nom est réduit à `path.basename` ensuite                                   |
| `normalizeOriginStatus` front sans les alias du serveur | le front ne lit que la valeur déjà normalisée en base                         |

### 2.4 Grappes à regrouper

| Grappe                                                                             | Ampleur           | Avis                                         |
| ---------------------------------------------------------------------------------- | ----------------- | -------------------------------------------- |
| `glQcmImport` / `glQcmLoreImport` / `fmQuizImport`                                 | trois appelants   | à partager (règle des trois)                 |
| `fmUserJournal` / `glPlayerJournal`                                                | ≈ 110 lignes      | suite du travail du 24/12                    |
| `LocationLinksFields` / `LocationNotesFields`                                      | ≈ 143 lignes      | même produit : à fusionner                   |
| `UserJournalArticleCard` / `GLPlayerJournalArticleCard`                            | ≈ 123 lignes      | avec le carnet                               |
| `routes/visit/markers.js` / `zones.js`                                             | ≈ 86 lignes       | même produit : à fusionner                   |
| `LivingBeingsCatalogPanel` (répétition interne)                                    | ≈ 77 lignes       | à extraire                                   |
| `glLoreFeuillets` / `glLoreFeuilletsImport`                                        | bloc de 49 lignes | à extraire                                   |
| `FmField` / `FmButton` / `FmSelect` / `FmInput` recopiés dans les panneaux de quiz | petits composants | à sortir dans un module                      |
| Normalisation de chaîne ×16, `toFinite` ×8 (`src/shared/pct-map`), `parseArgs` ×5  | une à dix lignes  | au fil de l'eau                              |
| `resolveLoreSettings` ×4                                                           | une copie diffère | une seule lit `spoilerMaxLevel` : à vérifier |

`lib/glMarkerQuestionRetrigger.js` contient en plus une **copie morte** de
`lib/glZoneContentRetrigger.js` (`canPresentZoneContent`, `hasZoneContentEvent`,
`resolveZoneContentRetrigger`) : `routes/gl/games.js` n'utilise que le second. À supprimer sans risque.

### 2.5 Copies front / serveur tenues à la main

Cinq paires échappent à `scripts/sync-shared-cores.js` : `learnerLevel`, `biodivPedagoLevel`,
`groupNiveauFromName`, `plantIucnStatus`, `plantOriginStatus`. Les trois premières ont un test qui
charge les deux versions. Les deux dernières sont testées chacune de leur côté, mais **rien ne
compare** leurs listes de valeurs et de libellés : une valeur ajoutée d'un côté manquerait de
l'autre en silence. À passer en miroir généré, ou à couvrir par un test de parité.

## 3. Code mort

### 3.1 M1 — fichiers sans importeur en production (lu)

**Importés par personne** : `src/components/visit/VisitMarkersLayer.jsx`,
`src/gl/components/GLTabHelpPanel.jsx`.

**Importés seulement par des tests** (le test reste vert, l'écran n'existe plus) :

| Fichier                                                               | Lignes |
| --------------------------------------------------------------------- | ------ |
| `src/gl/components/GLQcmModal.jsx`                                    | 313    |
| `src/utils/profilesRolePrompts.js`                                    | 146    |
| `src/components/visit/VisitMapZoomControls.jsx`                       | 130    |
| `src/hooks/useMascotGpsFollow.js`                                     | 124    |
| `src/gl/hooks/useGLGuestFeuilletArrival.js`                           | 107    |
| `src/components/VisitMapMarkerButton.jsx` (avec `VisitMarkersLayer`)  | 52     |
| `src/gl/hooks/useGLZoneMusicArrival.js`                               | 51     |
| `src/gl/components/GLHelpDialog.jsx`                                  | 51     |
| `lib/glPackValidatorResolve.js`                                       | 32     |
| `src/gl/components/admin/GLQcmPreviewModal.jsx`                       | 18     |
| `src/components/map/MarkerModalTabBar.jsx`, `ZoneInfoModalTabBar.jsx` | 5 + 5  |

À supprimer **avec leurs tests**. `GLQcmModal` est encore cité dans `docs/GL_TESTS.md` et
`docs/GL_QCM_SETS.md`. Le suivi GPS a été remplacé par `useMapPosition` et la musique de zone retirée
du jeu (journal des versions) : ces deux hooks peuvent partir. Deux tests de montage de la carte
(`MapViewMount`, `MapViewImpl.mount`) simulent encore l'ancien hook GPS, sans effet. Aucune trace
d'abandon n'a été trouvée pour `useGLGuestFeuilletArrival` (feuillet du visiteur) : à confirmer avant
de le retirer.

Deux miroirs générés ne servent à aucun code serveur (`lib/shared/moodleSyncEnums.js`,
`lib/shared/glPagePalissementCore.js`) : retirer la ligne de `scripts/sync-shared-cores.js`, pas la
source. `src/constants/emojiFontCoverage.js` est une donnée de test : à laisser ou à déplacer.

### 3.2 M2 — `clearMirror`, une fonction morte qui révèle un oubli (D2, lu)

`src/shared/fresque/useFresqueBoardState.js` écrit chaque modification d'une fresque dans
`localStorage` (`fm:fresque:<id>`), textes des post-it et identifiant des auteurs compris.
`clearMirror` (ligne 59) existe pour l'effacer, mais **personne ne l'appelle**, et
`src/utils/localDataCleanup.js` ne connaît pas cette clé.

Conséquence sur une tablette partagée : après « Se déconnecter », les textes restent lisibles dans
le navigateur, alors que le réglage `privacy.clear_local_data_on_logout` (audit RGPD, S-8) promet de
les retirer. Autre effet possible, non rejoué : si un élève sort avant l'enregistrement et qu'un
camarade ouvre la même fresque, `pickInitialState` peut reprendre le travail non enregistré du
premier sous le compte du second. Le mode borne (`cache_storage`), qui vide le stockage, y échappe
en principe.

**Correctif proposé** : effacer les clés `fm:fresque:*` à la déconnexion, après l'avertissement
déjà prévu pour les travaux non envoyés, avec un test.

### 3.3 Fonctions et constantes jamais utilisées (lu pour la liste, à confirmer pour les totaux)

| Utilisation trouvée | Fonctions        | Constantes    |
| ------------------- | ---------------- | ------------- |
| Nulle part          | 67 (≈ 420 l.)    | 50 (≈ 210 l.) |
| Tests seulement     | 163 (≈ 1 140 l.) | 44 (≈ 370 l.) |

Relevé par arbre syntaxique, hors miroirs et hors fichiers du § 3.1. « Tests seulement » n'est pas
toujours mort : certaines fonctions sont exportées exprès pour être testées. Suppressions sûres,
vérifiées par recherche dans tout le dépôt :

- **Serveur** : `listParuresForGame`, `listGlQuestionStats`, `queueGlRewardsForGame`,
  `isProjectionAuth`, `purgeStudentForumAndComments`, `notifyUsersInBackground`, `bumpEditRevision`,
  `setGlPlayerMustReset`, `findGlPlayerByIdentifier`, `parseBooleanOuiNon`, `requireProduct` ; et
  la chaîne `listCatalog` → `buildFullCatalogRows` → `loadRelationsForAll` → `listAllPlants`,
  `listAllLookalikeRows`, `listPhotoRowsForPlants` (`lib/biodiv/`).
- **Front** : `TREE_LEGEND` et `TREE_DOTS` (`src/constants/garden.js`, 80 lignes),
  `readRenderedImageRect` et `pointToRenderedImagePct`, `toggleForumPostReaction`,
  `deleteSpeciesObservationPhoto`, `detachObservationEvidence`, `countGlMascots`,
  `getGlMascotsByType`, `getGlMascotCatalog`, `IconStudentView`, `IconTeacherView`.
- **Partagé** (modifier `src/shared/`, puis `npm run build`) : `isChampReserveProf`, `setLinkColor`,
  `parseLinkKey`, `LINK_CATEGORIES`, `VISIT_MASCOT_DIALOG_LEGACY`.

`GARDE_FOUS_EXCEPTIONS` n'est lu que par `isChampReserveProf`, mais sert aussi de relevé des exceptions
aux garde-fous : si la fonction part, garder l'explication en commentaire. `lib/glTenirBadges.js` (`evaluateBadges`,
`awardBadgeProfTx`, ≈ 150 lignes) est marqué « hérité » et attend le retrait de sa table.

### 3.4 Autres relevés

- **ESLint** : 247 avertissements, dont 53 variables inutilisées (32 dans `lib`, `routes` et `src`).
- **Routes sans appelant trouvé dans `src/`** (à confirmer : le connecteur Claude, un script ou un
  outil extérieur peut les appeler) : `/api/curriculum/niveaux`, `interaction-types` (FM et GL),
  `/api/gl/admin/plateaux/coherence`, exports QCM (GL, lore, ForêtMap), `charte/export`,
  `badges/evaluer`, `mascots/temoin`, `plants/me/discovered-ids`, `/api/gl/auth/staff/login`.
- **CSS** : 118 classes sur 4 804 introuvables dans le code (43 dans `index.css`, 23 dans
  `gl-theme.css`). À confirmer une par une : les noms composés à l'exécution échappent au relevé.
- **Scripts jamais cités** : `generate-school-calendar-migration.py`, `prepare-dist-deploy.ps1`,
  `prune-merged-branches.sh`. Un cache Python est versionné :
  `scripts/fresques/__pycache__/extraire_cartes.cpython-313.pyc`.
- **Dépendances** : aucune à retirer. Les polices signalées par `knip` (`bebas-neue`, `dm-mono`,
  `special-elite`) servent aux tutoriels (`lib/localFonts.js`), `noto-color-emoji` à un script.

## 4. Documentation

### 4.1 O1 — consignes fausses dans les guides (lu)

| Où                                                                                                                                | Écrit                                       | Réalité                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------- |
| `CLAUDE.md`, `foretmap-backend.mdc`, plusieurs skills `.cursor` et `.claude`                                                      | `requireTeacher` sur toute route prof       | la fonction n'est montée sur aucune route ; la garde réelle est `requirePermission` |
| `CLAUDE.md`                                                                                                                       | 4 workflows CI                              | 6 : manquent `e2e-gl-nightly.yml` et `health-check.yml`, tous deux quotidiens       |
| `docs/GL_ARCHITECTURE.md:74`                                                                                                      | `requireProduct`, `requireTeacher` en garde | aucun des deux n'est monté                                                          |
| skill `foretmap-gl`, `foretmap-gl.mdc`, `GL_TRANSPOSITION_EXECUTION.md`, `GL_ARCHITECTURE.md`, `EVOLUTION.md`, `API.md:2241,4021` | chemins de modules déplacés                 | 52 chemins introuvables dans la doc vivante, dont quelques modèles (`NNN_`, `YYYY`) |

Ces textes guident les sessions d'assistant à chaque tâche : une consigne fausse s'y paie plus cher
qu'ailleurs. Les skills `.cursor` et `.claude` couvrent les mêmes sujets et portent **les mêmes
chemins périmés** : n'en garder qu'un jeu, l'autre y renvoyant.

### 4.2 Liens, symboles, variables

- **52 liens relatifs cassés** dans la doc vivante. Une vingtaine sont dans
  `PLAN_CARNET_PARITE_GL.md` (`../` oublié), 23 dans des fichiers `.cursor` écrits depuis la racine
  (peut-être voulu). Autres : `MASCOT_NARRATEUR_OLU.md`, `MASCOT_PACK.md:206`, `README.md:44`
  (`.vscode/launch.json` n'est pas versionné).
- **Symboles disparus** : `MASCOT_ARCHITECTURE_CONVERGENCE.md` (8), `GL_ARCHITECTURE.md`
  (`GLAdventureView`, `GLJoueursView`, `GLMondeView`, `GLContextComments`).
- **7 variables d'environnement** lues mais décrites nulle part : `ALWAYSDATA_HTTPD_PORT`,
  `DB_CONNECT_TIMEOUT_MS`, `FORETMAP_BOOT_JOURNAL_RSS_STEP_MB`, `FORETMAP_SPECIES_READ_JUNCTION`,
  `FORETMAP_STATS_STUDENT_AGG_CONCURRENCY`, `FORETMAP_TX_MAX_MS`, `NODE_APP_INSTANCE`.
- **`API.md`** : la couverture des routes est gardée par `tests/api-doc-coverage.test.js`. Deux
  entrées à vérifier : `POST /api/gl/tutorials/:id/read` et `PATCH /api/auth/me`.

### 4.3 Volume

- `docs/` pèse 234 Mo sur les 395 Mo suivis par Git. **`docs/captures` en représente 218** :
  947 images, dont 701 (142 Mo) ne sont citées par leur nom dans aucun document. 34 groupes de
  fichiers sont strictement identiques, dont des paires « avant » = « après » (`gl-projection/css-1`,
  `mascottes-2`, `allege-2`), qui ne montrent donc rien.
- Chaque copie du dépôt, CI comprise, télécharge ces images. Les retirer allège les copies de
  travail ; l'historique Git, lui, garde son poids sauf réécriture, déconseillée ici.
- `CHANGELOG.md` fait 22 818 lignes (2 Mo) et `API.md` 6 686 lignes (1,5 Mo). Archiver les versions
  1.x du journal dans un second fichier suffirait.
- 8 documents ne sont cités nulle part : `GL_QCM_SETS.md`, `GL_UI_PROTO_BOARD_HUD.md`,
  `GL_UNIFIE_TABLETTE_SCIENCE_DEFIS_PROMPT.md`, `LOT4_PROMPT_CORPUS_OLU.md`, `MASCOT_AUDIT.md`,
  `PERIMETRE_FORETMAP_2026-09-22.md`, `REALTIME_AUDIT.md`, `TRACEURS_RGPD_PROMPT.md`.

## 5. Commentaires

| Mesure                                      | Résultat                                                            |
| ------------------------------------------- | ------------------------------------------------------------------- |
| `TODO` / `FIXME` / `HACK`                   | 0                                                                   |
| Code laissé en commentaire                  | 0 (11 candidats, tous de la prose)                                  |
| Densité                                     | `src/shared` 20 %, `lib` 17 %, `src` 13 %, `routes` 10 %, tests 6 % |
| Fonctions de premier niveau commentées      | 6 867 sur 10 829                                                    |
| Commentaires datés ou citant un lot, une PR | 1 789 sur 23 478 (7,6 %)                                            |

- **Fichiers cités qui n'existent plus** (7 en production) : `lib/glRoster.js:15`,
  `lib/mcp/health/rules.js:3`, `src/gl/hooks/useGlFeuilletZones.js:4`,
  `src/shared/pct-map/pctMapTransform.js:1`, `src/shared/pct-map/usePctMapViewport.js:29`,
  `src/utils/locationSurfaceVisibility.js:1`, `src/utils/progressionRecompute.js:1`.
- **Noms de fonctions disparus** : `ObservationNotebook`, `renderDrawing`, `renderEditPts`,
  `renderZonePoly`, `GLMascotPackManager`, `useGlBoardImageFit`, `useVisitMapTransform`,
  `useGlCompactNav`, `loadMapSpeciesMap`, `isGlProduct`, entre autres.
- **JSDoc posée sur la mauvaise fonction** : `lib/glSpeciesImport.js:398`, où la description de
  l'import des espèces précède `validationErrorsToDetails(errors)`.
- **Références d'audit** (« AP9 », « lot 3 », « S-8 ») : utiles quand elles donnent la raison,
  opaques quand elles la remplacent. Les plus chargés sont `lib/glTour.js` (39),
  `GLProjectionView.jsx` (38), `lib/glSpellCast.js` (35). Pas de campagne à mener : garder la raison
  et retirer le code d'audit en passant.

## 6. Lots proposés

| Lot | Contenu                                                                                     | Gain                   | Risque |
| --- | ------------------------------------------------------------------------------------------- | ---------------------- | ------ |
| 1   | D1 : contrôle ZIP commun aux trois lecteurs, avec tests                                     | stabilité du serveur   | faible |
| 2   | D2 : effacer les fresques locales à la déconnexion, avec tests                              | données d'élèves       | faible |
| 3   | O1 : corriger `CLAUDE.md`, règles, skills, chemins et liens ; dire quel jeu de skills prime | sessions mieux guidées | nul    |
| 4   | M1 et § 3.3 : retirer fichiers et fonctions morts avec leurs tests, plus la copie du § 2.4  | ≈ 1 700 lignes de code | faible |
| 5   | Test de parité UICN / origine ; commentaires périmés du § 5                                 | dérives évitées        | nul    |
| 6   | Captures : garder les images citées, retirer le reste                                       | jusqu'à 142 Mo         | faible |
| 7   | Regrouper les grappes du § 2.4, une PR par grappe                                           | ≈ 700 lignes           | moyen  |

**Deux décisions reviennent au propriétaire du dépôt** : supprimer ou non les captures non citées
(lot 6) ; abandonner ou rebrancher l'arrivée sur un feuillet pour un visiteur G&L (lot 4).

### Règles recopiées : ce qui reste (27 décembre 2026)

L'analyse préalable au lot 7 a relevé des règles écrites à plusieurs endroits qui ne disaient plus la
même chose. Les écarts visibles ou gênants sont corrigés (e-mail et effacement d'un joueur, tâches,
lectures directes, pages, modules éteints). Restent ceux-ci, lus dans le code, sans gravité connue :

- **Qui voit quoi (ForetMap)** : nom d'un lieu réservé visible par une tâche qui le cite (aucun cas en
  production) ; périmètre de cartes d'un groupe non appliqué aux tâches ni au réseau trophique ; public
  d'une catégorie de lieu ; un droit « tout voir » qui ne regarde pas le rang (statistiques, carnet,
  fresques) ; bouton de modération montré plus largement que le serveur ne l'accepte.
- **Comptes** : le lien de réinitialisation ne vérifie pas le rang de la même façon que la fiche
  (`routes/rbac.js`) ; périmètre de groupe sur les routes de rôle et d'export ; espaces en bord de mot de
  passe ; pas de trace de sécurité au changement de mot de passe G&L ; l'effacement d'un prof laisse ses
  images de carnet et d'observation (`lib/teacherDeletion.js`).
- **Temps réel** (`lib/realtime.js`) : la connexion G&L ne refuse pas un compte qui doit changer son mot de
  passe ; celle de ForetMap n'est pas revérifiée une fois ouverte.
- **Export RGPD** : des tables G&L récentes n'y figurent pas encore.
- **G&L** : un sort proposé à un absent qui ne pourra pas le payer (`lib/glSpellCast.js`) ;
  remboursement vers une réserve éteinte ; geste du prof et plafonds de bourse ; copie d'une partie au
  tableau et listes de champs copiés ; `apply-effects` accepté sur une partie finie ; modules lexique et
  carnet fermés en partie seulement ; 24 sorts « proposés » encore rattachés à deux chapitres du jeu
  classique, laissés lisibles.
- **Divers** : le plan sert encore les textes de visite d'un lieu coupé dans la Visite (choix à faire) ; tâches
  archivées comptées dans les statistiques mais pas par le connecteur ; contrôles faits avant l'écriture
  dans quelques `PUT`.

## 7. Méthode et limites

- Outils : `knip`, `jscpd`, ESLint, `check:cycles`, `sync-shared-cores --check`, plus des scripts
  jetables (graphe d'imports par arbre syntaxique, fonctions identiques, liens, chemins, symboles,
  variables). Les 53 « fichiers inutilisés » de `knip` sont en grande partie de fausses alertes
  (domaines du connecteur Claude) ; seuls ceux du § 3.1 sont retenus.
- **Non lancés** : `npm test`, `test:ui`, `test:content`, `test:e2e`. Aucun code n'a changé.
- La base et les journaux de production n'ont pas été consultés : l'usage réel des routes du § 3.4
  reste à y vérifier avant toute suppression.
