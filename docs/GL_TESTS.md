# Couverture tests GL

Ce document centralise les commandes et la matrice de couverture pour Gnomes & Licornes.

**Inventaire (octobre 2026)** : **201** fichiers `tests/gl-*.test.js`, **177** fichiers
`tests-ui/gl/**`, **22** scénarios `e2e/gl-*.spec.js`.

## Commandes

- Backend GL ciblé : `node --test --test-concurrency=1 --test-force-exit tests/gl-*.test.js`
- Révocation / RBAC GL ciblé : `node --test --test-concurrency=1 --test-force-exit tests/gl-auth-revocation.test.js tests/gl-permissions-catalog-alignment.test.js`
- Suite backend globale : `npm test`
- UI (Vitest, ForetMap + GL) : `npm run test:ui` — **exécuté en CI** après la suite backend
- E2E GL : `npx playwright test e2e/gl-*.spec.js`
- Snapshot GL : `npm run test:snapshot:gl`
- Charge GL (Artillery) : `npm run test:load:gl`

## Backend API (`tests/gl-*.test.js`)

### Auth et session

- `gl-auth.test.js`, `gl-auth-config-me.test.js`, `gl-auth-forgot-password.test.js`, `gl-auth-helpers.test.js`
- `gl-staff-login.test.js`, `gl-staff-auth.test.js`, `gl-staff-auth-unit.test.js`
- `gl-guest-mode.test.js` — Mode Découverte invité (`POST /api/gl/auth/guest`, demo-feuillets)
- `gl-guest-vitrine-audit.test.js` — audit « Découvrir sans compte » (28/12/2026) : lot de questions d'essai, quiz du récit fermé, un seul chapitre servi, pages sans coût ni gain
- `gl-guest-decouverte-audit.test.js` — audit « Découvrir sans compte » (14/12/2026) : flux de validation refusé à l'invité de découverte (`LOGIN_REQUIRED`, aucun verrou écrit), `platform.guest_mode_enabled` booléen strict, jeton de deux heures au plus, plafond `/guest` à part ; `rate-limit-key.test.js` (jetons de découverte comptés par IP) ; UI : `tests-ui/gl/gl-decouverte-sans-compte.test.jsx` (lexique absent en invité, interrupteur des réglages, démo fermée, ré-entrée automatique de la borne)
- `gl-demo-game.test.js` — partie de démonstration (`POST /api/gl/admin/demo/reset`, `GET /api/gl/admin/demo`, drapeaux `is_demo`, exclusion des exports, refus joueur / invité, pseudo de démo pris ailleurs → 409) ; UI : `tests-ui/gl/glDemoMode.test.js` (URL `?demo=parents`, `?kiosque=1`, `?inactivite=`, onglets invité par profil), `useKioskIdleReset.test.js`, `GLParentsDemoView.test.jsx` (chemin, quiz d'essai sans route de partie, repli sur tous les biomes), `GLKioskAttractOverlay.test.jsx`, `GLAppBanners.test.jsx` (bandeaux parents / borne)
- `gl-player-google-auth.test.js`, `gl-profile.test.js`, `gl-intro.test.js`, `gl-intro-lib.test.js`
- `gl-auth-revocation.test.js` — droits effectifs relus en base à chaque requête : rétrogradation
  admin/MJ, désactivation ou suppression d'un compte prises en compte sans attendre l'expiration
  du JWT (y compris sur les sockets temps réel)

### Gameplay et parties

- `gl-game-actions.test.js`, `gl-game-turns.test.js`, `gl-game-lifecycle.test.js`, `gl-game-status.test.js`, `gl-game-access.test.js`, `gl-game-start-resume.test.js`
- `gl-games.test.js`, `gl-games-roster.test.js`, `gl-games-runtime.test.js`, `gl-games-query-validation.test.js`
- **Équipes — appartenance par partie** : `gl-player-membership.test.js` (lot 0 : `gl_players.team_id`
  n'est plus écrit ni lu ; `/auth/me`, hydratation, gating d'équipe et liste admin suivent
  `gl_team_members` de la partie active)
- **Composition automatique des équipes** (`docs/GL_EQUIPES_AUTO_CONCEPTION.md`) :
  `gl-team-composition.test.js` (moteur pur : graine, coût, recherche locale, verrous, épingles),
  `gl-team-naming.test.js` (noms / couleurs / mascottes, pur), `gl-team-composition-history.test.js`
  (historique des paires, taux de brassage), `gl-games-teams-compose.test.js` (routes
  `compose/preview` et `compose/apply` : 401/403/404/400/409, aperçu sans écriture, application,
  remplacement, `carry_over`, un seul événement `teams_composed`),
  `gl-team-profile-axes.test.js` (lot v2 : normalisation pure avec shrinkage, joueur sans donnée
  = moyenne de classe, rôle dominant ; chargement SQL sur fixtures ; `mixed` réduit la variance
  inter, `homogeneous` l'intra, `roles` couvre les rôles ; `409 HOMOGENEOUS_WITH_SCORING`,
  `409 PROFILE_RECIPES_DISABLED`, aucune clé de profil dans la réponse),
  `gl-class-pairing-locks.test.js` (lot v3 : verrous `together` / `apart` respectés sur 40 graines
  et épingles fixes, verrous incompatibles comptés sans plantage, plancher de vitalité, rotation des
  peuples `buildPeopleStreaks` / `choosePeopleStart`, `resolveDefaultRecipe` par politique ; routes
  `GET/POST/DELETE /admin/classes/:id/pairing-locks` — 401/403/404, CRUD, idempotence, remplacement
  de type, `409 LOCK_CONFLICT`, refus hors classe ; aperçu avec verrous appliqués et `LOCKS_IGNORED`,
  `pins` respectées + `400 INVALID_PINS`, `startWith` / `PEOPLE_ROTATION`, `mixing` avant/après et
  `GET .../compose/mixing-rate` ; `PUT /admin/classes/:id` `teamPolicy` / `teamSizeDefault` et
  recette par défaut selon politique) ; UI : `tests-ui/gl/GLTeamComposeDialog.test.jsx` (aperçu
  sans recette = politique, épingles, contraintes de classe, peuple de départ),
  `tests-ui/gl/GLTeamMixingRate.test.jsx`, `tests-ui/gl/GLGameMasterConsoleTeams.test.jsx` (miroir
  Moodle) ; gabarits `gl-team-templates.test.js` ; miroirs Moodle `moodle-teams-mirror.test.js`
- `gl-game-events-replay.test.js`, `gl-journal.test.js`, `gl-journal-query-validation.test.js`
- `gl-vitality.test.js`, `gl-virtual-dice.test.js`, `gl-market.test.js`, `gl-market-query-validation.test.js`
- `gl-spell-cast.test.js`, `gl-feuillet-zone-present.test.js`, `gl-feuillet-zones-loader.test.js`
- `gl-concurrence-double-clic.test.js` — anti-double-clic : un seul effet de repère, un seul jet de
  dés et une seule présentation de zone feuillet par action, même sur requêtes simultanées
- `gl-feuillet-zone-present-authz.test.js`, `gl-marker-present-arrival-authz.test.js` — anti-farm :
  l'équipe doit réellement être sur place

### Chapitres, contenus, lore

- `gl-chapters-admin.test.js`, `gl-chapters-admin-mutations.test.js`, `gl-chapter-detail.test.js`
- `gl-chapters-helpers.test.js`, `gl-chapters-import.test.js`, `gl-chapters-validation.test.js`
- `gl-chapter-biomes.test.js`, `gl-chapter-biomes-lib.test.js`, `gl-chapter-charte-import.test.js`, `gl-chapter-spells.test.js`
- `gl-content.test.js`, `gl-content-import-export.test.js`, `gl-import-wp.test.js`
- `gl-lore-helpers.test.js`, `gl-lore-feuillets.test.js`, `gl-lore-feuillet-species-reveal.test.js`, `gl-lore-import.test.js`, `gl-lore-query-validation.test.js`
- **Accès & acquisition feuillets** : `gl-lore-feuillet-preview.test.js` (aperçu verrouillé), `gl-lore-feuillet-access.test.js` (scoping biomes joués, masquage, réglage aperçu), `gl-feuillet-acquisition-pure.test.js` (pool chapitre / pays, canaux), `gl-feuillet-acquisition.test.js` (attribution + pool ③)
- `gl-media-chapter-link.test.js` — scènes récit, métas `_keys.json`, collisions clé stable

### Glossaire, QCM, espèces, sorts

- `gl-glossary-catalog.test.js`, `gl-glossary-admin-crud.test.js`, `gl-glossary-import-lib.test.js`, `gl-glossary-validation.test.js`, `gl-glossary-autolink.test.js`
- `gl-qcm-catalog.test.js`, `gl-qcm-choices.test.js`, `gl-qcm-import-lib.test.js`, `gl-qcm-mj-only.test.js`, `gl-qcm-question-query.test.js`, `gl-qcm-query-validation.test.js`
- `gl-qcm-lore-catalog.test.js`, `gl-qcm-lore-import.test.js`
- `gl-species-catalog.test.js`, `gl-species-admin-crud.test.js`, `gl-species-import-lib.test.js`, `gl-species-validation.test.js`
- `gl-spells-catalog.test.js`, `gl-spells-admin-crud.test.js`, `gl-spells-import-lib.test.js`, `gl-spells-validation.test.js`
- `gl-spell-options-lib.test.js` (normalisation ENUM + patch de lot, sans DB), `gl-spell-caster-kind.test.js` (restriction de peuple : admin, lot, lancement)

### Mascottes, médias, carte

- `gl-mascots.test.js`, `gl-mascots-errors.test.js`, `gl-mascots-query-validation.test.js`
- `gl-mascot-catalog.test.js`, `gl-visit-map-mascot-css.test.js`
- `gl-image-frame.test.js`, `gl-image-frame-parity.test.js`, `gl-asset-manifest.test.js`
- `gl-zone-content.test.js`, `gl-zone-content-detect.test.js`, `gl-map-zone-detect.test.js`, `gl-zone-at-pct.test.js`
- `gl-kingdom-map-query-validation.test.js`, `gl-biomes-registry.test.js`, `gl-plateau-board-slug.test.js`, `gl-plateau-audio-slug.test.js`

### Admin, réglages, RBAC

- `gl-admin-classes-players.test.js`, `gl-admin-helpers.test.js`, `gl-admin-query-validation.test.js`
- `gl-players-admin.test.js`, `gl-players-import.test.js`, `gl-player-journal.test.js`, `gl-player-journal-lib.test.js`, `gl-journal-access.test.js`, `gl-player-stats.test.js`
- `gl-settings.test.js`, `gl-settings-cache.test.js`, `gl-rbac.test.js`, `gl-permissions-catalog-alignment.test.js`, `gl-brand.test.js`
- `gl-diagnostics.test.js`, `gl-realtime.test.js`, `gl-product-routing.test.js`

### Le Seuil / voyageur

- `gl-voyageur.test.js` — règles pures (`pointsForLevel`, `levelForPoints`, penchant, charge),
  route `GET /api/gl/voyageur/me`, refus sans jeton / MJ, module coupé (`503`), expédition active,
  joueur sans équipe, sortilèges `seconde_chance` et `memoire`, erreurs de cible sans consommation
  de charge.
- `gl-voyageur-suite.test.js` — suite S1-S6 : `voyageurGainFor`, premier acquis et première bonne
  réponse seulement, module coupé, traversées terminées, sortilège `loupe` sans consommation du
  jeton de présentation, niveau visible dans les stats classe, gestes de mascotte.
- UI : `GLSeuilView.test.jsx` (deux regards, expédition, traversées, suggestions, lancement,
  célébration, sons, Loupe ; lot compte-2 : les trois cartes, une seule ligne « Au niveau {n} »,
  aucun « 🔒 », aucun sort de l'autre peuple ni Messager, la Consécration en jauge),
  `GLSeuilBadges.test.jsx` (« Mes badges » en une ligne, les trois plus proches, la vitrine dans
  une feuille), `GLSortPrix.test.jsx` (le prix par `cout` et la gemme, Progression « par case »),
  `GLVoyageurGainToast.test.jsx` (pastilles `+1`),
  `GLLoupeButton.test.jsx` (cache court, lancement, état déchargé) et
  `glVoyageurSounds.test.js` (partitions Web Audio, coupures admin / élève).
- E2E : `e2e/gl-seuil.spec.js` — accueil joueur, niveau du voyageur, expédition, sortilège
  lancé depuis le Seuil et affichage du `+1` immédiat.

### Validation Zod (O7) et utilitaires

- `gl-learning.test.js`, `gl-learning-validation.test.js`
- `gl-forum-query-validation.test.js`, `gl-stats-query-validation.test.js`
- `gl-marker-appearance.test.js`, `gl-marker-effects.test.js`, `gl-marker-lore-question-pool.test.js`, `gl-marker-present-question.test.js`, `gl-marker-question-pool.test.js`
- `gl-norm-map-coords.test.js`, `gl-point-in-polygon.test.js`, `gl-pack-lib-mirror.test.js`, `gl-collab-extensions.test.js`

## UI Vitest (`tests-ui/gl/` — 177 fichiers)

Principales zones :

- **Session / shell** : `useGLSession.test.jsx`, `GLAuthView.test.jsx`, `GLTopBar.test.jsx`, `glAppShellHelpers.test.js`, `GLAppBanners.test.jsx`, `useGLOverlays.test.jsx`
- **Plateau / carte** : `GLGameBoard.test.jsx`, `GLBoardMascot.test.jsx`, `GLBoardMarkers.test.jsx`, `useGLBoardMascotMotion.test.js`, `useGlBoardImageFit.test.js`, `useGLMarkerArrival.test.js`, `useGLKingdomZones.test.js`
- **Glossaire / QCM** : `GLGlossaryView.test.jsx`, `GLGlossaryTermList.test.jsx`, `GLGlossaryTermForm.test.jsx`, `glGlossaryEditorForm.test.js`, `GLGlossaryPopover.test.jsx`, `GLGlossaryPopoverChargement.test.jsx` (une requête par ouverture, nom accessible pendant le chargement, erreur annoncée), `glQcmCatalogPanel.test.js`, `glQcmDisplay.test.js`
- **Espèces / sorts** : `GLSpeciesCatalog.test.jsx`, `GLSpeciesDetailModal.test.jsx`, `glSpeciesEditorForm.test.js`, `GLSpellCastWizard.test.jsx`, `glSpellsEditorForm.test.js`
- **Admin contenus** : `GLContentLibraryView.test.jsx`, `GLContentLibraryAuditPanel.test.jsx`, `GLChapterMapStudio.test.jsx`, `glChapterRecitConvention.test.js`, `glStorySceneRefs.test.js`, `glChapterIllustration.test.js`
- **MJ / feuillets** : `GLGameMasterConsole.test.jsx`, `GLFeuilletDiscoveryPopover.test.jsx`, `GLSeleneCarnetView.test.jsx`, `GLVirtualDicePopover.test.jsx`
- **Le Seuil / voyageur** : `GLSeuilView.test.jsx`, `GLSeuilBadges.test.jsx`,
  `GLSortPrix.test.jsx`, `GLVoyageurGainToast.test.jsx`,
  `GLLoupeButton.test.jsx`, `glVoyageurSounds.test.js`
- **Notifications** : `useGLNotificationCenter.test.jsx` (narration MJ dédupliquée par id stable,
  absence de boucle de rendu, identité stable du hook, stockage par compte),
  `useGLServerNotifications.test.jsx` (fusion avec le serveur, sans doublon ; signal, « lu », « Vider »)
  et, côté serveur, `tests/gl-notifications.test.js` (occasions, isolement, purge, cascade)
- **API client** : `apiGL.test.js`

Liste complète : `Get-ChildItem tests-ui/gl -Recurse -Include *.test.js,*.test.jsx`.

## E2E Playwright GL (`e2e/gl-*.spec.js`)

- `gl-foundations.spec.js` — socle navigation GL
- `gl-content.spec.js` — contenus / chapitres
- `gl-game-flow.spec.js` — parcours partie
- `gl-mascots.spec.js` — mascottes
- `gl-player-full-cycle.spec.js` — cycle joueur complet
- `gl-mj-console.spec.js` — console maître du jeu
- `gl-users-admin.spec.js` — admin utilisateurs / impersonate
- `gl-socket-reconnect.spec.js` — reconnexion temps réel
- `gl-responsive-accessibility.spec.js` — responsive / a11y
- `gl-player-journal.spec.js` — carnet personnel
- `gl-seuil.spec.js` — Le Seuil : niveau du voyageur, expédition, sortilège lancé hors séance
- `gl-guest-discovery.spec.js` — Mode Découverte (API invité, onglets, dés → pages → mur de fin et « Recommencer », gestes visibles sur téléphone)
- `gl-demo-modes.spec.js` — modes de démonstration : vitrine `?demo=parents` (session invitée automatique, onglet « Pour les parents », quiz d'essai, retour au plateau), borne `?kiosque=1` (écran d'accueil, aucune sortie, bandeau), console du prof « Préparer / réinitialiser la démo »
- `gl-intro.spec.js` — overlay intro
- `gl-profile.spec.js` — profil joueur
- `gl-stats.spec.js` — statistiques joueur
- `gl-media-assets.spec.js` — liaison médias médiathèque
- `gl-virtual-dice.spec.js` — dés virtuels (joueur connecté)
- `gl-market.spec.js`, `gl-zone-music.spec.js`, `gl-marker-question.spec.js`
- `gl-chapters-map-editor.spec.js`, `gl-kingdom-map-editor.spec.js`

Base fraîche pour les parcours « Tenir » : avant de lancer une suite GL e2e complète sur une
base reconstruite, initialiser avec **`GL_TENIR_SYNC=1 npm run db:init`**. En `NODE_ENV=test`,
`db:init` saute sinon les vrais catalogues `data/gl/tenir/*.json` ; les scénarios qui attendent
le défi du soir, les lignes d'Olu ou le contenu des plateaux échouent alors avec une base pourtant
valide côté schéma. Les workflows **`e2e-gl-nightly.yml`** et **`e2e-full.yml`** appliquent déjà
ce réglage à l'étape « Initialize test database ».

## E2E Playwright ForetMap (hors GL)

- `e2e/plants-biodiversity.spec.js` — onglet Biodiversité (prof)
- `e2e/stats-foretmap.spec.js` — onglet Stats (prof)
- `e2e/admin-impersonation.spec.js` — prise de contrôle admin
- `e2e/observations-notebook.spec.js` — carnet observations élève
- `e2e/pedago-quiz.spec.js`, `e2e/pedago-food-web.spec.js`, `e2e/pedago-glossary.spec.js` — pédagogie biodiversité élève

## Charge et snapshots

- Artillery GL : `load/artillery-gl.yml`
- Snapshot DB GL : `tests/snapshot-gl.test.js`

## QA personae

- Skill : `.cursor/skills/foretmap-gl-qa-personae/SKILL.md`
- Prompt : `docs/QA_GL_PERSONAE_PROMPT.md`

## « Tenir à deux » v2 (novembre 2026)

Fixtures anonymes : `tests/helpers/glTenirFixtures.js` (`createTenirGame`, `importExempleChasse`,
`ouvrirTourEnJeu`, `attachTenirSpells`) ; jeu d'exemple `data/gl/tenir/exemple/`.

| Fichier                                                                                                                                                                                                | Couvre                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gl-tenir-settings`, `gl-tenir-permissions-pure`                                                                                                                                                       | réglages `tenir_*`, profils, surcharges ; permissions par surface / phase / acteur                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `gl-tenir-import`, `gl-chasse-zones-admin`                                                                                                                                                             | chargeurs idempotents, chaînes interdites, géométrie des zones                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `gl-tenir-une-monnaie`, `gl-ensemble-unifie-une-monnaie`, `gl-market-place`                                                                                                                            | une seule monnaie (M1) : bourses de gemmes privées et sans cœurs, geste du prof, bourse de départ, conversion (migration 373 rejouée), invariant `COEURS_HORS_JEU`, coût des sorts, but de l'année, chapardeur, journal ; annonces, dons, parures gardées et garde-robe (M19), retrait                                                                                                                                                                                                                                |
| `gl-tour-phases`, `gl-tenir-des`, `gl-tenir-question-case`, `gl-tenir-seuil`, `gl-tenir-projection`, `gl-tenir-team-spirit`                                                                            | tour à phases, dés, +1 case et relance, clôture, projection, Team Spirit                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `gl-chasse-pure`, `gl-chasse`, `gl-tenir-a-deux`, `gl-voile`, `gl-tenir-chapardeur`, `gl-tenir-pistes`                                                                                                 | chasse, pages tenues, voile, chapardeur, pistes de veillée                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `gl-spell-effects-pure`, `gl-grimoire-v2`                                                                                                                                                              | pot, fenêtres, limites, chaque effet du grimoire v2, file du prof, Nommer                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `gl-tenir-honneurs`, `gl-tenir-badges`, `gl-tenir-chimeres`, `gl-tenir-olu`, `gl-voyageur-tenir`, `gl-tenir-exports`, `gl-tenir-economie-globale`                                                      | honneurs / titres / missions, badges, Bestiaire / plumes, Olu, voyageur, CSV, économie globale                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `tests/content/gl-tenir-donnees`, `gl-plateaux-cases-quiz`                                                                                                                                             | corpus `data/gl/tenir/` (job « Contenu pédagogique » ; géométrie des 36 zones, planches `docs/captures/tenir-v2/zones-plateau-N.jpg`)                                                                                                                                                                                                                                                                                                                                                                                 |
| UI : `GLTenirSettings`, `GLTourScreen`, `GLTourEquipeActive`, `GLTenirEcranEquipe`, `GLCarnetClasseView`, `GLChasseLayer`, `GLPeripetieOverlay`, `tenir-chaines-interdites`                            | écrans ; aucune chaîne interdite au rendu                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `gl-tenir-sync`, `gl-import-scripts-dry-run`, `auth-rate-limit-default`                                                                                                                                | import tolérant / strict, synchronisation idempotente des catalogues, route admin MJ ; scripts xlsx en `--dry-run` ; limiteur 300/15 min                                                                                                                                                                                                                                                                                                                                                                              |
| `gl-tenir-simulation-7nov`, `gl-tenir-economie-globale` (étendu), `gl-journal-tenir-exhaustif`                                                                                                         | C1-C6 (fenêtre après le jet, relances, cases positives, péripéties, pistes par espèces, retrait, Olu par plateau) ; journal sans type sans libellé                                                                                                                                                                                                                                                                                                                                                                    |
| `gl-random`, `gl-clock`, `gl-bourses-ledger`, `gl-tenir-invariants`                                                                                                                                    | aléa centralisé (anti-régression), horloge injectable, grand livre (anti-littéral), invariants                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `gl-tenir-plusieurs-appareils`, `gl-tenir-charge-30-appareils`, `gl-tenir-session-equipe` ; e2e `gl-tenir-tablettes` ; banc `multi-appareils`                                                          | **plusieurs appareils par équipe** (M13) : version d'état, la main, sessions à accepter, bourses au propriétaire, absent spectateur, 30 appareils sans 429                                                                                                                                                                                                                                                                                                                                                            |
| `tests/content/gl-markers-coherence`                                                                                                                                                                   | cases de déplacement sans description interrogative, `order_index` uniques par chapitre                                                                                                                                                                                                                                                                                                                                                                                                                               |
| UI : `GLGameMasterConsoleTenirEcrans`, `GLProjectionView`, `glChapterOptions`                                                                                                                          | console du prof (pas de PUT parasite, onglet « Jouer le tour », repli des réglages hérités), projection avec plateau, sélecteur de chapitres                                                                                                                                                                                                                                                                                                                                                                          |
| `gl-tenir-case-effet-core`, `gl-marker-promise-audit` (étendu), `tests/content/gl-marker-promises`, `mcp-audits` / `mcp-ops` (étendus)                                                                 | vérité des cases : noyau partagé (Trame, Souffle, Sentier, C4, péripétie), texte calculé case par case et peuple par peuple sur les plateaux 1-4, promesses non tenues et pertes en cas d'échec, contrôle `gl_marker_promises` et règle de santé                                                                                                                                                                                                                                                                      |
| `gl-tenir-equilibrage`, `gl-tenir-economie-globale` (étendu), `gl-tenir-invariants`                                                                                                                    | E1 (voile, migration conditionnelle), E2 (fouille de réparation, `FOUILLE_REPARATION_SEULEMENT`), E3 (plancher), E4 (réserve : visibilité, pot, Seuil, invariants), E5 (Olu une fois par séance, jamais en projection) — activé / désactivé                                                                                                                                                                                                                                                                           |
| `gl-tenir-niveaux-questions`, `gl-photo-credits-extract`, `boot-journal-rss`, `tests/content/gl-grimoire-legacy`, `gl-cases-quiz-plateau-4-bornes`, `gl-chapitres-essai`                               | niveaux admis en tenir (cases, fouille de secours, audit), extraction Wikimedia Commons, RSS avant arrêt brutal, sorts hérités en `propose`, bornes du plateau 4, chapitres d'essai hors plateau                                                                                                                                                                                                                                                                                                                      |
| UI : `GLMarketPlaceRegles` ; e2e : `gl-market` (La place, capture), `gl-seuil` ; CI : `e2e-gl-nightly.yml`                                                                                             | encart « Comment fonctionne le marché ? », parcours GL rejoués chaque nuit (non bloquant)                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `gl-rewards-engine`, `gl-rewards-backfill`, `rewards-new-badges` (contrat commun) ; UI : `GLRewardsPanel`, `GLSeuilBadges`, `GLTenirRewardsPanel`, `GLSeuilView`                                       | badges G&L sur le moteur commun : catalogue, chaque mesure sur fixtures anonymes, idempotence, jamais de retrait, aucune ressource, aucune clé de classement, mot obligatoire, module éteint → 503, rattrapage ; célébration absente en projection. `gl-tenir-question-case` dépend des péripéties en base (à importer sur une base neuve)                                                                                                                                                                            |
| `gl-sim-pur` ; `npm run test:sim` (fumée du banc : `hybride-reference` + `tablette-reference`, 1 exécution, 3 séances, graine fixe)                                                                    | banc de simulation `tools/gl-sim/` : garde-fou base `_sim` / `_test`, personas, stats (Spearman, Gini), attendus, grille ; chapitres entiers contre le vrai moteur, invariants à chaque geste, crible de ce qui est servi aux élèves (`docs/GL_SIMULATION.md`)                                                                                                                                                                                                                                                        |
| `gl-tenir-correctifs-banc`, `db-transaction-deadlock-retry`                                                                                                                                            | bogues relevés par le banc : tour réellement passé (`TOUR_PASSE`), `spell_cast` privé en tenir et replay expurgé, `seuil_clos.honneurs`, import des questions de lecture tolérant                                                                                                                                                                                                                                                                                                                                     |
| `mcp-domain-gl` ; `mcp-audits`, `mcp-tools`, `mcp-api-bridge`, `mcp-prompts` (étendus)                                                                                                                 | outils MCP G&L : prof sans rôle G&L refusé, domaine `gl` désactivable, `bourses_eleves` nominatif (bypass + journal), `gl_tour` en portée write avec effet en base et `audit_log`, payloads privés expurgés, aucun pseudo ni clé de classement, terme `secret` masqué ; audits tenir ; prompt `diagnostiquer_partie_gl` ; séquentiel, fixture `createTenirGame` + `importExempleChasse`                                                                                                                               |
| `gl-trame-core`, `gl-trame-import`, `gl-trame-defis`, `tests/content/gl-trame-catalogues` ; UI : `GLTrameBoard`, `GLDefiPlayer`, `GLDefisEntree`, `GLDefisConsolePanel` ; e2e : `gl-tenir-defis-trame` | défis de la Trame (lot 3) : cœur pur à 100 % des branches (classement des flèches, 24 cascades de référence, fils cachés, Réparer, indices), chargeurs tolérant et strict, routes (droits, peuple, solutions jamais servies, 409 de révision), récompense (première réussite, plafond hebdomadaire, jamais un feuillet de chasse, aucune ressource), mode équipe, suivi ; écrans (appui départ puis arrivée, mode liste, « Pas encore », plein écran) ; Retisser niveau 5 sur tablette et trame altérée sur téléphone |
