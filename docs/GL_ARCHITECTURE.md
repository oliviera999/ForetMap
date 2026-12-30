# Gnomes & Licornes — Architecture

Ce document décrit l'architecture du second mode **Gnomes & Licornes** (GL) dans la codebase ForetMap.

## Objectif

- Garder un seul dépôt et un seul serveur Node.
- Servir deux produits séparés :
  - `foretmap.<domaine>` (ForetMap historique)
  - `gl.<domaine>` (Gnomes & Licornes)
- Isoler les sessions, permissions et données GL sans modifier le métier ForetMap.

## Code partagé ForetMap ↔ GL (mutualisation)

Couches **autorisées** (sans fusionner auth, thème `gl-theme` ni catalogues métier) :

| Couche                | Emplacement                                                                                                                                     | Usage                                                                                                                                                                                                                                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Infra                 | `server.js`, `database.js`, `lib/productResolver.js`                                                                                            | Un serveur, isolation JWT `product`                                                                                                                                                                                                                                                                      |
| Base d'URL front      | `src/shared/appBase.js` (`API`, `withAppBase`)                                                                                                  | Résolution neutre du `base` Vite ; importable par ForetMap et GL sans tirer une session ni une logique 401 produit                                                                                                                                                                                       |
| Chargement ressource  | `src/hooks/useApiResource.js`                                                                                                                   | Hook générique `data/loading/error/reload` avec garde anti-course ; le `fetcher` reste local au produit (`api` ou `apiGL`)                                                                                                                                                                               |
| Utilitaires           | `src/shared/platform/image.js` (`IMAGE_COMPRESSION_PRESETS`), `markdown.js` ; `src/shared/mascot/visitMascotState.js`, `mapViewMascotMotion.js` | ForetMap + imports depuis `src/gl/`                                                                                                                                                                                                                                                                      |
| Géométrie carte       | `src/shared/pct-map/pctPolygon.js`, `pctMapFit.js` + alias `visitMapGeometry.js`, `mapImageFit.js`                                              | Parsing des polygones en % et rectangle `object-fit: contain` partagés visite/biodiversité, alias historiques conservés                                                                                                                                                                                  |
| Auto-liens GL         | `src/shared/glossary/termAutolinkCore.js` (via `src/gl/utils/glGlossaryAutolink.js`, `glLoreGlossaryAutolink.js`)                               | Fabrique commune glossaire SVT / glossaire lore ; rendu markdown, désinfection et classes CSS restent dans chaque module appelant                                                                                                                                                                        |
| Noyaux                | `src/shared/*`, `lib/shared/*Core.js`                                                                                                           | Parité front/back (cadres image, repères, etc.)                                                                                                                                                                                                                                                          |
| OAuth pur             | `lib/shared/oauthCommon.js`                                                                                                                     | Fonctions Google OAuth strictement pures (listes de domaines/e-mails, configuration, autorisation) ; aucune session, cookie, redirection ni claim                                                                                                                                                        |
| Helpers tâches        | `lib/tasks/taskQueries.js`                                                                                                                      | Cluster ForetMap partagé entre routes tâches / propositions / inscriptions ; les helpers d'écriture acceptent `dbx`/`tx` pour une transaction                                                                                                                                                            |
| Tirage QCM / lore     | `lib/gl/questionDrawShared.js`                                                                                                                  | Sélection commune des questions GL biome et lore, sans dupliquer la logique de pool                                                                                                                                                                                                                      |
| Packs mascotte        | `src/shared/mascot-pack/`, schéma `src/gl/utils/glMascotPack.js` (miroir `lib/gl-pack/mascotPack.js`)                                           | Catalogue = packs publiés du studio ForêtMap ; studio GL et pont `glMascotPackToVisit` retirés (audits du 30/11 et du 01/12/2026)                                                                                                                                                                        |
| Miroir serveur GL     | `lib/gl-pack/mascotPack.js` via **`npm run sync:gl-pack-lib`** (enchaîné par **`npm run build`**)                                               | Validation Zod `/api/gl/mascots/packs*` sans `src/`                                                                                                                                                                                                                                                      |
| Miroir serveur visite | `lib/visit-pack/` via **`npm run sync:visit-pack-lib`**                                                                                         | Validation packs visite                                                                                                                                                                                                                                                                                  |
| Renderer mascotte     | `src/shared/mascot/VisitMapMascotRenderer.jsx` via `GLMascotRenderer`                                                                           | Mascottes `foretmap` dans le plateau GL                                                                                                                                                                                                                                                                  |
| Collab                | `lib/shared/contextCommentsCore.js` (qui s'appuie sur `lib/shared/reactionEmojiCore.js`, lui-même aussi requis par `routes/forum.js`)           | Routeur fin `routes/context-comments.js` (ForetMap) et `routes/staff-plan.js` (Plan)                                                                                                                                                                                                                     |
| Progression lecture   | `lib/shared/learningAckCore.js`, `src/shared/components/LearningAcknowledgeButton.jsx`                                                          | Accusés « lu / appris / étudié » (ForêtMap tutos + GL espèces, glossaire via `routes/gl/learning.js` et table `gl_learning_acknowledgements`)                                                                                                                                                            |
| Statistiques joueurs  | `lib/glPlayerStats.js`, `routes/gl/stats.js`, `src/gl/components/GLStatsView.jsx`                                                               | Stats perso (`GET /api/gl/stats/me`) et collectives classe (`GET /api/gl/stats/class`, permission `gl.players.manage`) — vitalité + apprentissages                                                                                                                                                       |
| Identité / groupes    | `lib/glGroupBridge.js`, `lib/glPlayerIdentity.js`, `lib/glIdentityReconcile.js`, `groups` + `group_members`, `gl_classes.foretmap_group_id`     | **Identités unifiées** (migration 211) : chaque joueur GL a un compte `users` lié (FK `fk_gl_players_user`), qui porte mot de passe, e-mail, `google_sub`, `password_must_reset`, `token_epoch` ; `gl_players` ne garde que le gameplay. Classe GL ↔ groupe ForetMap miroir. Rapport / rattrapage : `GET | POST /api/gl/admin/players/reconcile` |

**À ne pas mutualiser** : tables gameplay `gl_*` (hors lien groupe), RBAC JWT GL, sessions, cookies, redirections OAuth, claims, palette de repli `glMascotCatalog.js` (ids `gl-*`, plus proposée au choix), styles couleur GL.

**Commentaires contextuels** : G&L n'en a plus (décision du 29/12/2026, aucun écran ne s'en servait).
Le noyau `contextCommentsCore` sert ForetMap et le Plan. La table commune `context_comments` peut
garder d'anciennes lignes `gl_*` : aucune route ne les sert, et la purge comme l'export d'un compte
joueur continuent de les traiter. Un ancien réglage `modules.context_comments_enabled` resté dans
`gl_settings` est ignoré.

**Tutoriels** : G&L n'en a plus (T21 de l'audit des transferts, 29/12/2026 : module coupé en production,
aucune ligne). La table `gl_tutorials` (migration 086) **reste en place, sans migration de
suppression** : revenir à une version antérieure du code doit rester possible. Une ancienne valeur
`tutorial` (accusé, lien ou politique de conditionnement, verrou, import du journal, canal de
feuillets, réglage `modules.tutorials_enabled`) est ignorée ou affichée avec son libellé figé ; elle
ne se crée plus. Test : `tests/gl-tutoriels-retires.test.js`. Les tutoriels de ForetMap
(`/api/tutorials`) ne sont pas concernés.

## Routage produit

- **Registre des produits** : `lib/products.js` (lot 1 du plan de convergence) déclare chaque
  produit — `foret`, `gl`, `plan` (Plan Lyautey, host `planlyautey.*`) — avec ses préfixes de
  host, son entrée HTML Vite, son dossier d'assets `public/<dir>/`, son préfixe d'API, ses
  chemins d'authentification soumis au limiteur strict et les noms de ses fichiers PWA
  générés. Ajouter un produit = ajouter une entrée ici.
- La résolution de produit se fait via `lib/productResolver.js`, qui lit le registre.
- Source de vérité :
  - `req.hostname` normalisé (minuscules, sans port, sans `www.`) : premier préfixe de host du
    registre qui correspond (`gl.` => `gl`, `planlyautey.` => `plan`), sinon `foret` ;
  - surcharge possible via header `X-Foretmap-Product` (tests/e2e), limitée aux identifiants du
    registre.
- Ce que le host décide (et rien d'autre) : l'index SPA servi (`lib/spaFallback.js`, entrée
  du produit si présente dans `dist/`, sinon `index.vite.html`), le favicon (`public/<dir>/`),
  le service worker et le manifest PWA (`/sw.js`, `/manifest.json` → `dist/sw-<produit>.js`,
  `dist/manifest-<produit>.webmanifest`, générés par `scripts/build-pwa.js`), et la garde qui
  redirige vers `/` l'entrée HTML d'un produit demandée sur le host d'un autre.
- L'isolement des sessions reste porté par le claim JWT `product` et le préfixe `/api/gl`,
  orthogonaux au host (ci-dessous).

### Pipeline JWT et frontière produit

- Les routeurs `/api/gl/*` sont montés **avant** la garde ForetMap. Toute route GL doit rester
  sous ce préfixe et utiliser l'auth GL dédiée (`middleware/requireGlAuth.js`).
- La garde `/api` ForetMap vérifie le jeton Bearer quand il existe : un JWT `product:"gl"` reçoit
  un **403**, tandis qu'un JWT ForetMap vérifié est mémorisé sur `req.verifiedForetJwt`.
- Les middlewares ForetMap (`requireAuth`, `requirePermission`) réutilisent ces claims si le jeton
  est identique. Montés directement (test, hors garde globale), ils retombent sur une
  vérification JWT complète.
- **Signature et vérification passent exclusivement par `lib/auth/jwtPipeline.js`**
  (`signJwtToken` / `verifyJwtToken`), qui épingle l'algorithme **HS256** à la vérification. Ne pas
  rappeler `jsonwebtoken` ailleurs : sans liste d'algorithmes explicite, un jeton forgé avec un
  autre algorithme reste recevable.
- Rappel : un JWT est **signé, pas chiffré** — son contenu est lisible par le porteur. Ne jamais y
  placer de secret (bonne réponse d'un QCM, etc.).
- Gardes de régression : `tests/jwt-pipeline.test.js` (cache de claims, isolement GL, épinglage
  d'algorithme).

## Build frontend

- `vite.config.js` expose trois entrées :
  - `main` (`index.vite.html`)
  - `mascotPackTool` (`mascot-pack-tool.html`)
  - `gl` (`gl.html`)
- Le mode GL est implémenté sous `src/gl/`.

## API GL

Préfixe : `/api/gl`

- Auth : `routes/gl/auth.js` (écran unique : `POST /login` avec `identifier`+mot de passe — joueur (pseudo de jeu, ou e-mail / pseudo du compte `users` lié ; mot de passe = celui du compte lié, `lib/glPlayerIdentity.js`, hash hérité adopté à sa première utilisation) puis MJ/Admin ForetMap ; OAuth Google `google/start` mode `auto` par défaut ; alias `staff/login` MJ-only (sous limiteur strict) ; joueur Google : `users.email` / `users.google_sub` du compte lié ; admins ForetMap RBAC `admin` → synchro auto `gl_admins` ; profil self-service `PATCH /api/gl/auth/me/profile` (e-mail écrit sur `users`), rattachement d'un compte élève `POST/DELETE /api/gl/auth/link-foretmap` (fusion / scission), changement mot de passe `POST /api/gl/auth/change-password` et staff `POST /api/gl/auth/staff/change-password` — tous deux incrémentent `users.token_epoch` (révocation) et renvoient un jeton neuf ; verrou par compte `lib/loginThrottle.js`)
- Contenus éditoriaux (pages éditoriales `gl_content_pages`) : `routes/gl/content.js`
- Chapitres et repères (`gl_chapters`, `gl_chapter_markers`) : `routes/gl/chapters.js`
- Gameplay : `routes/gl/games.js`
- Mascottes (catalogue + assignation, `gl_mascot_assignments`) : `routes/gl/mascots.js`
- Admin GL : `routes/gl/admin.js`

### « Mon sac » (module Seuil / voyageur)

« Mon sac » est l'espace personnel de l'élève (décision du 24/11/2026 : « Le Seuil » n'est plus un nom
d'écran ; le code garde `seuil`, `GLSeuilView`, `lib/glSeuil.js`). C'est l'accueil joueur GL : il donne une progression personnelle hors séance, sans action
du MJ, et reste isolé sous `/api/gl/voyageur/*`.

| Couche         | Emplacement                                                                                                                                                                               | Rôle                                                                                                                                                                                                                                              |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module serveur | `lib/glVoyageur.js`                                                                                                                                                                       | Calcule le niveau à chaque lecture. Les points viennent des acquis `gl_learning_acknowledgements`, des QCM réussis distincts (`gl_qcm_attempts`), des feuillets possédés et des articles de journal comptés avec plafond hebdomadaire.            |
| Routes joueur  | `routes/gl/voyageur.js`                                                                                                                                                                   | `GET /me`, `GET /spells/:code/targets`, `POST /spells/:code/cast` ; JWT GL requis, profil `gl_player` obligatoire, module `modules.voyageur_enabled` obligatoire (`503` si coupé).                                                                |
| Persistance    | `migrations/317_gl_voyageur.sql`, table `gl_voyageur_spell_uses`                                                                                                                          | Aucune table de points ni monnaie. Seuls les usages de sortilèges sont stockés : `(player_id, spell_code)`, compteur, points au dernier lancer, cible courte. Suppression en cascade avec le joueur.                                              |
| Branches gain  | `routes/gl/learning.js`, `routes/gl/qcm.js`, `routes/gl/lore.js`, `routes/gl/games/qcm.js`, `lib/glQcmAttempts.js`                                                                        | Le premier acquis ou la première bonne réponse renvoie `voyageurGain: { proche, loin }` quand la source compte et que le module est activé. Les MJ/admins et les sources hors Seuil ne produisent pas de gain.                                    |
| Front Seuil    | `src/gl/components/GLSeuilView.jsx`, `src/gl/hooks/useGLVoyageur.js`, `src/gl/styles/gl-seuil.css`                                                                                        | Affiche les deux regards, l'expédition active, les traversées terminées, le grimoire, les suggestions et les gestes de mascotte.                                                                                                                  |
| Front global   | `src/gl/services/apiGL.js`, `src/gl/services/glVoyageurEvents.js`, `src/gl/components/GLVoyageurGainToast.jsx`, `src/gl/components/GLLoupeButton.jsx`, `src/gl/utils/glVoyageurSounds.js` | `apiGL` transforme `voyageurGain` en événement `gl:voyageur-gain`; les pastilles et sons restent côté client. La Loupe lit l'état du grimoire avec un cache court et lance le sort pendant une question, sans consommer le jeton de présentation. |
| Stats classe   | `lib/glVoyageur.js` (`loadVoyageurCountsForPlayers`, `summarizeVoyageur`), `routes/gl/stats.js`                                                                                           | Le MJ voit un résumé par joueur dans `GET /api/gl/stats/class`, calculé par requêtes groupées pour éviter une requête par élève.                                                                                                                  |

Invariants à préserver :

- deux regards seulement : **proche** (`species`, `glossary`, `ecosystem`, `qcm`) et **loin**
  (`feuillets_found`, `feuillet`, `lore_glossary`, `content_page`, `qcm_lore`, `journal`) ;
- paliers de niveau triangulaires (`pointsForLevel`) ; les points ne baissent pas ;
- sortilèges personnels hors catalogue de chapitre : `seconde_chance`, `memoire`, `loupe` ;
- une charge revient après `SPELL_RECHARGE_POINTS` nouveaux points, pas après un délai ;
- un lancer de sort se fait en transaction avec verrou de ligne ; une cible absente ou invalide ne
  consomme pas la charge ;
- sons du voyageur : synthèse Web Audio uniquement, sans fichier audio ni dépendance. Deux coupures
  s'appliquent : réglage admin `modules.voyageur_sounds_enabled` et préférence élève
  `gl_voyageur_sfx_muted` dans `localStorage`.

Gardes principales : `tests/gl-voyageur.test.js`, `tests/gl-voyageur-suite.test.js`,
`tests-ui/gl/GLSeuilView.test.jsx`, `tests-ui/gl/GLVoyageurGainToast.test.jsx`,
`tests-ui/gl/GLLoupeButton.test.jsx`, `tests-ui/gl/glVoyageurSounds.test.js`,
`e2e/gl-seuil.spec.js`.

Ajouts phase post-fondation :

- `GET /api/gl/admin/content` : listing éditorial (slug, titre, mise à jour), réservé `gl.content.manage`.
- Édition inline des pages `world/rules` via `GLContentPage` (PUT `/api/gl/content/:slug`) ; l’onglet joueur **Sortilèges** utilise le catalogue `gl_spells` filtré par `gl_chapter_spells` (popover fiche, intro `sortileges_markdown`).

Ajouts Lot 2A (gameplay paramétrable) :

- `GET /api/gl/gameplay-settings` : snapshot des toggles de gameplay (joueur + admin).
- `POST /api/gl/games/:id/turn/next` : avance le tour cyclique (refus `409` si `gameplay.turns_enabled=false`).
- `POST /api/gl/games/:id/actions` (joueur) + `POST /api/gl/games/:id/actions/:actionId/resolve` (MJ) : flux d'actions joueurs validées par le MJ.
- `POST /api/gl/games/:id/events` accepte deux nouveaux types : `narration` (texte diffusé) et `score` (delta + raison, persisté dans `gl_team_scores`).

Ajouts Lot 2B (contenus & chapitres) :

- `GET /api/gl/chapters/:slug` : détail d'un chapitre (champs `gl_chapters`) + ses `markers` triés.
- `POST/PUT/DELETE /api/gl/chapters/admin[/:id]` : CRUD chapitres (permission `gl.content.manage` ; refus `409` à la suppression si une partie référence le chapitre).
- `POST /api/gl/chapters/admin/:id/markers`, `PUT/DELETE /api/gl/chapters/admin/markers/:markerId` : CRUD repères de chapitre. La suppression détache d'abord les équipes positionnées sur ce marker (`gl_teams.position_marker_id` → `NULL`) avant l'effacement.
- Front admin `GLChaptersAdminView` : aperçu de la carte chapitre et éditeur visuel des repères (clic pour positionner, glisser pour ajuster), avec persistance via `POST/PUT /api/gl/chapters/admin/.../markers`.
- Repères événements (Lot QCM repères) : `event_config_json` sur `gl_chapter_markers` (type `question` : mode fixe ou pool aléatoire ; **`question.set`** `biome` ou `lore` — biomes filtrés par slug biome, lore par scope chapitre `ch0`…`ch5`/`tous` et `tier_lore`). Admin : `GLMarkerEventEditor` + aperçu pool (`GET /api/gl/qcm/pool-preview` ou `GET /api/gl/lore/qcm/pool-preview`). Catalogues parallèles : tables `gl_qcm_*` (biomes SVT, codes `QCM…`) et `gl_qcm_lore_*` (histoire, codes `LQCM…`). Jeu : `POST /api/gl/games/:id/markers/:markerId/present-question`, popover `GLQcmPopover` à l'arrivée (`useGLMarkerArrival`), re-déclenchement via `gameplay.marker_question_retrigger`.
- Affichage carte repères : colonnes `display_mode`, `emoji`, `icon_url` sur `gl_chapter_markers` ; normalisation partagée `glMarkerAppearanceCore` ; rendu via `GLBoardMarkers` (texte, emoji ou icône favicon). Défaut question/quiz : emoji `❓`.

Ajouts Lot 2D (édition visuelle carte) :

- `GLChapterMapStudio` : studio admin **Contenus → Chapitres** — carte unique avec repères (`GLBoardMarkers`) et zones polygonales (`GLKingdomZoneMapOverlay` + `useGLKingdomZones` / `useGLKingdomZoneEditor`) ; musique de zone si `modules.zone_music_enabled` ; **popover texte/images** par zone (`popoverMarkdown`, `popoverImages`) affiché en partie via `POST /api/gl/games/:id/zones/:zoneId/present-content` et `GLZoneContentPopover` (re-déclenchement `gameplay.zone_content_retrigger` / `gl_games.zone_content_retrigger`).
- Socle frontend partagé : `useGlPctMapGestures`, `GLPctMapCanvas`, `GLBoardMarkers` pour homogénéiser les interactions carte GL.

### Onglet Contenus : bibliothèque, médiathèque et doc de référence

L'onglet admin **Contenus** (`GLContentsAdminView`) agrège pages éditoriales, chapitres,
catalogues XLSX, médiathèque et documentation de référence. Il est réservé à `gl.content.manage` ;
les joueurs ne voient que ce que publient les routes de lecture GL.

#### Bibliothèque de contenus (import en masse)

1. `GET /api/gl/admin/content-library/limits` expose les plafonds effectifs.
2. `POST /api/gl/admin/content-library/analyze` classe les fichiers et exécute les imports en
   **dry-run**, sans écriture en base.
3. L'interface ne coche que les entrées `canApply` sans erreur.
4. `POST /api/gl/admin/content-library/apply` renvoie les fichiers retenus et applique réellement.

Contraintes :

- Transport recommandé : `multipart/form-data`. Le JSON hérité reste réservé aux petits tests et
  subit `FORETMAP_JSON_BODY_LIMIT`.
- Plafonds par défaut : ZIP **50 Mo**, fichier **32 Mo**, décompressé **100 Mo**, **200** fichiers ;
  ajustables par `FORETMAP_CONTENT_LIBRARY_MAX_*` (voir `.env.example`).
- Une sélection contenant un ZIP passe en mode **archive** : le premier ZIP est envoyé, les autres
  fichiers sélectionnés sont ignorés avec un avertissement.
- Une archive est refusée si deux entrées portent le même nom de fichier final (`basename`,
  comparé sans tenir compte de la casse) : l'`apply` référence les fichiers par nom, une collision
  serait ambiguë.
- Natures (`kind`) applicables : `media`, `species`, `glossary`, `lore_glossary`, `spells`, `qcm`,
  `qcm_lore`, `chapters`, `chapter_charte`, `lore_feuillets`. La classification XLSX repose sur les
  noms de feuilles et quelques en-têtes discriminants (QCM lore vs QCM biomes, glossaire lore vs
  glossaire scientifique).
- Les médias appliqués sont écrits dans `uploads/media-library/`, étiquetés `app: 'gl'` dans
  `_keys.json`, puis les manifestes d'assets sont resynchronisés.

Gardes : `tests/content-library-*.test.js` et `tests-ui/gl/GLContentLibrary*.test.jsx`.

#### Médiathèque GL et conventions de fichiers

Le dossier physique est partagé (`uploads/media-library/`), mais l'API le découpe en deux
médiathèques **logiques**, séparées par la seule étiquette `app` de `_keys.json` : les routes GL
listent les médias `app: 'gl'` **et** les fichiers hérités sans étiquette ; les routes ForetMap
masquent ces hérités. Une suppression est refusée si la cible n'appartient pas à la médiathèque de
l'appelant (`assertMediaItemInScope`).

- `GET /api/gl/admin/media-library/usage` — références en base (chapitres, zones, espèces, QCM,
  pages, journaux, intro) ; alimente les badges « Utilisée / Inutilisée ».
- `GET /api/gl/admin/media-library/audit` — conventions attendues : plateaux, biomes, feuillets,
  images d'intro, audio de plateaux, scènes de récit et clés `recit_*` suspectes ; en facultatif
  (`optionalMissing`), les images de la table de jeu et de « Mon sac » (`TABLE_DE_JEU_IMAGE_KEYS` de `lib/glImagesDesEcrans.js`,
  cf. `docs/GL_TABLE_DE_JEU.md`) et le fond `plateau-4_fond`. Équivalent en ligne de commande :
  `npm run gl:audit:media-keys`.
- `GET /api/gl/admin/media-library/chapter-scenes?chapter=0..5` — scènes de récit d'un chapitre,
  d'après les clés stables `recit_…`.
- `PATCH /api/gl/admin/media-library/scene-meta` — légende, ordre et drapeau de couverture dans
  `_keys.json`. Avec `cover: true`, les autres couvertures du même chapitre sont retirées.

#### Documentation de référence éditable

`routes/gl/reference-docs.js` expose `docs/reference/gl/*.md` dans **Contenus → Doc de référence** :

- le fichier Markdown versionné dans Git reste la base ;
- une édition faite depuis l'application est une **surcouche** en table `gl_reference_docs` ;
- le serveur ne réécrit jamais les fichiers du dépôt ;
- `reset` supprime la surcouche et revient au fichier Git — si le déploiement d'exécution ne
  contient pas `docs/reference/gl`, une surcouche reste lisible, mais un `reset` sans fichier rend
  le document introuvable (**404**) ;
- les slugs sont limités au nom de fichier Markdown (`^[a-z0-9]+(-[a-z0-9]+)*$`, 80 caractères max),
  sans création ni traversée de chemin.

Gardes : `tests/gl-reference-docs.test.js` et `tests-ui/gl/GLReferenceDocsPanel.test.jsx`.

Ajouts Lot 2C (mascottes & équipes) :

- `GET /api/gl/mascots[?gameId=]` : retourne le catalogue (`mascots`) + les `assignments` actuels pour la partie demandée.
- `POST /api/gl/mascots/assign` : assignation transactionnelle d'une mascotte à une équipe. Met à jour `gl_teams.mascot_id` ET upsert dans `gl_mascot_assignments`. Refuse `409` si la mascotte est déjà utilisée par une autre équipe de la même partie ; `404` si la mascotte n'est pas un pack publié du catalogue.

Catalogue de mascottes (novembre 2026) : **les packs publiés du studio ForêtMap, et rien d'autre** (`visit_mascot_packs.is_published = 1`, ids `srv-…`), lus à chaque appel par `lib/glUnifiedMascotCatalog.js` (aucun cache). Publier ou dépublier un pack au studio suffit à le faire apparaître ou disparaître dans G&L au rechargement suivant, sans redéploiement. Les anciennes sources sont retirées de l'offre : mascottes SVG `gl-*` codées en dur (`src/gl/utils/glMascotCatalog.js`, gardé comme simple **palette du rendu de repli**), mascottes livrées ForêtMap (supprimées au studio), table `gl_mascot_packs` (studio de packs GL, vidé par la migration `343` et masqué de l'écran Mascottes ; tables et routes `/api/gl/mascots/packs*` conservées).

- **Peuple** : chaque entrée porte `type` = `pack_json.type` s'il est fixé au studio (menu « Peuple Gnomes & Licornes », champ facultatif du schéma v1/v2), sinon déduit du libellé (`/gnome/i` → `gnome`, `/licorne|unicorn/i` → `unicorn`), sinon `null` — fonction pure `lib/glMascotType.js`. Un pack sans peuple (Olu, Kraa…) reste assignable à la main, mais n'est jamais choisi par défaut ni par la composition automatique.
- **Console du prof** : le menu ne montre que les packs du peuple de l'équipe ; la case « Tous les packs mascotte » ajoute l'autre peuple et les packs sans peuple. Défaut d'une nouvelle équipe = premier pack du bon peuple non porté par une autre équipe de la partie, sinon le premier du bon peuple, sinon aucun.
- **Composition automatique** (`lib/glTeamComposition.js`) : tire dans les packs publiés typés, sans doublon dans la partie. Le vivier **ne borne plus le nombre d'équipes** : une équipe sans pack disponible reste sans mascotte (avertissement `MASCOT_POOL_TOO_SMALL`). La reprise (`carry_over`) garde la mascotte précédente si son pack est toujours publié.
- **Pack dépublié plus tard** : l'équipe garde son id en base. `GLMascotAvatar` / `GLMascotRenderer` retombent sur `GLMascotFallbackSvg` au type de l'équipe, sans erreur ; la console affiche l'id suivi de « (pack dépublié) ».
- **Rendu** : un pack du catalogue est animé par `VisitMapMascotRenderer` (plateau, barre du haut) ; `GLMascotAvatar` affiche sa première image `idle`.

Voir aussi `docs/MASCOT_PACK.md` (§ Divergence ForetMap vs G&L).

Les endpoints GL exigent un JWT avec claim `product = "gl"`.

#### Droits relus à chaque requête (pas de permissions figées dans le jeton)

Le JWT GL ne porte que l'**identité** (`userType` + `userId`) et le contexte de partie. Les
**droits effectifs sont recalculés à chaque requête** par `middleware/requireGlAuth.js`
(via `lib/auth/glHydration.js`), exactement comme `hydrateAuthFromTokenClaims` côté ForetMap :

1. l'identité est relue dans `gl_players` / `gl_admins` — compte **supprimé ou désactivé** →
   `401` immédiat ; le rôle staff (`gl_admins.role`) fait foi, pas le `roleSlug` du jeton ;
2. les permissions viennent du **catalogue RBAC partagé** (`lib/rbac.js` →
   `buildAuthzPayloadForRoleSlug`), et non plus d'une liste codée en dur côté GL.

Conséquence : retirer un rôle, rétrograder un admin en MJ ou désactiver un joueur prend effet
**à la requête suivante**, sans attendre l'expiration du jeton. Le tableau `permissions` inscrit
dans le JWT à l'émission (`getGlRolePermissions`) n'est plus qu'un affichage pour le client ;
son alignement avec le catalogue est verrouillé par
`tests/gl-permissions-catalog-alignment.test.js`.

Une panne BDD pendant l'hydratation renvoie **`503`** (jamais `401`), pour ne pas provoquer de
boucle de reconnexion côté client. L'invité (`gl_guest`) n'a pas de ligne en base : son identité
reste portée par le jeton, mais ses permissions sont celles du rôle `gl_observateur`.

Historique : cf. `docs/AUDIT_BUGS_2026-07.md` (constat B6).

### Gameplay paramétrable (toggles `gl_settings`)

Chaque toggle est une clé dans `gl_settings` (modifiable via `PUT /api/gl/admin/settings/:key`, permission `gl.settings.manage`). Tous **désactivés par défaut** → comportement minimal (déplacement de mascotte uniquement, comme avant Lot 2A).

| Toggle (clé `gl_settings`)        | Effet quand `true`                                                                                                                                                                                                                                               |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gameplay.turns_enabled`          | Active la rotation cyclique des équipes (`current_team_id` sur `gl_games`, événement `turn_change`). Les actions joueurs (si activées) ne sont autorisées que pour l'équipe du tour courant.                                                                     |
| `gameplay.narration_enabled`      | Le MJ peut envoyer un événement `narration` (texte affiché en bandeau temporaire chez les joueurs).                                                                                                                                                              |
| `gameplay.player_actions_enabled` | Les joueurs peuvent soumettre une demande d'action sur un marker via la modale carte ; insérée dans `gl_action_requests` (`status=pending`).                                                                                                                     |
| `gameplay.scoring_enabled`        | Activation du tableau de scores par équipe (`gl_team_scores`) ; bonus possible à la résolution d'une action acceptée.                                                                                                                                            |
| `gameplay.vitality_enabled`       | Points de vie (❤️) et points de pouvoir (💎) **persistants par joueur** (`gl_players`) ; ajustements MJ par joueur ou par équipe (`POST .../vitality/player`, `POST .../vitality/team`), événement `vitality_change`. Pas de réinitialisation entre les parties. |
| `gameplay.default_health_points`  | PV initiaux des **nouveaux** joueurs (entier 0–99, défaut `3`).                                                                                                                                                                                                  |
| `gameplay.default_power_points`   | PP initiaux des **nouveaux** joueurs (entier 0–99, défaut `3`).                                                                                                                                                                                                  |
| `gameplay.qcm_mj_only`            | Seul le staff MJ peut présenter et valider les QCM en partie (`present-question`, `qcm/answer`) ; les joueurs n’ont plus le popover à l’arrivée sur un repère.                                                                                                   |
| `gameplay.spell_cast_mj_only`     | Seul le staff MJ peut ouvrir l’assistant de lancement de sortilèges.                                                                                                                                                                                             |

**Profils de séance** : combinaisons recommandées applicables en un clic dans Réglages GL — voir [GL_GAMEPLAY_PRESETS.md](GL_GAMEPLAY_PRESETS.md).

Côté serveur : module `lib/glSettings.js` (cache mémoire 30 s, invalidé à chaque PUT `gameplay.*`). Côté client : `apiGL('/api/gl/gameplay-settings')` au login et au déclenchement de chaque event reçu côté MJ ; UI conditionnelle dans `GLGameMasterConsole` et `GLMapView`.

### Équipes : appartenance par partie et composition automatique

L'appartenance d'un joueur à une équipe est **toujours scopée à une partie** (`gl_team_members`,
une ligne par `(game_id, player_id)`). La colonne historique `gl_players.team_id` n'est **plus
écrite ni lue** ; `lib/glPlayerMembership.js` (`resolveGlPlayerActiveMembership`) désigne l'équipe
« active » d'un joueur (partie ciblée par le jeton, sinon `live` > `paused` > `draft` > `ended`,
puis la plus récente) pour `/auth/me`, l'hydratation JWT, le gating d'équipe et la liste admin.

Composition automatique (conception : [GL_EQUIPES_AUTO_CONCEPTION.md](GL_EQUIPES_AUTO_CONCEPTION.md)) :

| Couche          | Emplacement                                                                                                                                                                                                                                    | Rôle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Moteur pur      | `lib/shared/teamCompositionCore.js` (commun avec ForetMap), `lib/gl/teamComposition.js` (recettes, rôles, vitalité, peuples)                                                                                                                   | Graine déterministe (FNV-1a + xorshift), fonction de coût pondérée par recette (`RECIPE_WEIGHTS`), recherche locale par échanges (`computeComposition`), verrous/épingles                                                                                                                                                                                                                                                                                                                     |
| Nommage pur     | `lib/gl/teamNaming.js`                                                                                                                                                                                                                         | Noms tirés du vocabulaire du chapitre (titre, biomes, plateau, repli « Équipe N »), palette de couleurs, mascottes parmi les packs publiés typés (gnome/licorne) sans doublon, alternance des peuples                                                                                                                                                                                                                                                                                         |
| Profils (v2)    | `lib/gl/teamProfileAxes.js`                                                                                                                                                                                                                    | Six axes (savoir, exploration, échange, générosité, initiative, assiduité) : `loadProfileSignals` (une requête par table source existante) puis `normalizeAxes` pur — scores 0–1 relatifs à la classe, shrinkage k = 10, rôle dominant. Calcul à la volée, jamais persisté ni renvoyé ; recettes `mixed` / `roles` / `homogeneous`, réglage `gameplay.team_composition_profile_recipes_enabled`                                                                                               |
| Historique      | `lib/glTeamCompositionHistory.js`                                                                                                                                                                                                              | Paires de coéquipiers des parties passées de la classe (`gl_team_members ⋈ gl_games ⋈ gl_teams`, pondération `0.8^rang`, 12 parties max), taux de brassage (`computeMixingRate`)                                                                                                                                                                                                                                                                                                              |
| Verrous (v3)    | `lib/glClassPairingLocks.js`                                                                                                                                                                                                                   | Table `gl_class_pairing_locks` (migration 218) : paires ordonnées `together` / `apart` par classe, CRUD (`listPairingLocks`, `upsertPairingLock` idempotent + remplacement de type, `deletePairingLock` refus cross-classe), `loadLocksForEngine` (verrous hors pool ignorés et comptés). Staff uniquement                                                                                                                                                                                    |
| Orchestration   | `lib/glTeamComposition.js`                                                                                                                                                                                                                     | `buildCompositionProposal` (chargement partie/classe/joueurs/historique, recette explicite ou déduite de `gl_classes.team_policy` — migration 217 —, verrous, épingles `pins`, rotation des peuples `buildPeopleStreaks`/`choosePeopleStart`, plancher de vitalité, avertissements, `explain` factuel, brassage avant/après), `applyComposition` (transaction : `SELECT gl_games … FOR UPDATE` puis remplacement optionnel, INSERT équipes + membres, événement unique), `getClassMixingRate` |
| API             | `routes/gl/games/teams.js` — `POST .../teams/compose/preview`, `/apply`, `GET .../compose/mixing-rate` ; `routes/gl/admin.js` — `PUT /admin/classes/:id` (`teamPolicy`, `teamSizeDefault`), `GET/POST/DELETE /admin/classes/:id/pairing-locks` | `gl.team.manage` + `gl.players.manage`, partie `draft` uniquement ; codes détaillés dans `docs/API.md`                                                                                                                                                                                                                                                                                                                                                                                        |
| Journal         | `lib/glJournalPresent.js`                                                                                                                                                                                                                      | Événement `teams_composed` (« Le MJ a composé N équipes (recette …) »), sans score individuel                                                                                                                                                                                                                                                                                                                                                                                                 |
| Console du prof | `src/gl/components/mj/GLTeamComposeDialog.jsx`, `GLTeamMixingRate.jsx`, `GLGameMasterConsoleTeams` ; `src/gl/components/admin/GLClassesPanel.jsx`                                                                                              | Bouton « Composer automatiquement » (désactivé hors `draft`), aperçu retouchable (sélecteur « déplacer vers… » par joueur = épingle, bouton épingle, renommage), section repliable « Contraintes de la classe » (verrous CRUD, épingles), peuple de la première équipe, indicateur de brassage en tête de l'onglet Équipes ; **Simuler / Pousser le miroir Moodle** ; politique + taille par défaut dans la fiche classe (admin)                                                              |
| Gabarits        | `lib/gl/teamTemplates.js`, réglage `gl.classes.team_templates`                                                                                                                                                                                 | Noms d’équipes par classe amorcés à la création de partie ; type gnome/licorne déduit du premier mot du nom                                                                                                                                                                                                                                                                                                                                                                                   |
| Miroirs Moodle  | `lib/moodle/teamsMirror.js` ; `POST /api/gl/games/:id/teams/mirror` ; option `teams` de `POST /api/admin/integrations/moodle/runs` ; `POST …/moodle/mirrors` (sous-groupe ForetMap)                                                            | Groupes de cours `FM#…` uniquement (I-7) ; collision de nom hors `FM#` → arrêt ; joueur sans identité Moodle listé ; partie hors `draft` : pas de recomposition des affectations G&L. Spec : `docs/AUDIT_MOODLE_IDENTITES_2026-09.md` §10 ; contrat : `docs/API.md`                                                                                                                                                                                                                           |

## Isolation de sécurité

- Guard serveur global : un token GL est refusé sur les routes `/api/*` ForetMap.
- Auth GL dédiée via `middleware/requireGlAuth.js`.
- Permissions GL dédiées (`gl.*`) enregistrées dans RBAC (`lib/rbac.js`).
- CORS multi-origines :
  - `FRONTEND_ORIGINS` (CSV) prioritaire
  - fallback `FRONTEND_ORIGIN` (legacy)

## Base de données

Tables GL préfixées `gl_` :

- Fondations (`migrations/080_gl_foundations.sql`)
  - `gl_admins`
  - `gl_classes`
  - `gl_players`
  - `gl_settings`
  - `gl_content_pages`
- Gameplay (`migrations/081_gl_gameplay.sql`)
  - `gl_chapters`
  - `gl_chapter_markers`
  - `gl_games`
  - `gl_teams`
  - `gl_team_members`
  - `gl_game_events`
  - `gl_mascot_assignments`
- Gameplay paramétrable (`migrations/082_gl_gameplay_settings.sql`)
  - `gl_games.current_team_id` (colonne) — équipe dont c'est le tour
  - `gl_team_scores` — score cumulé par équipe et par partie
  - `gl_action_requests` — demandes d'action joueurs (pending / accepted / refused)
  - Seed des toggles `gameplay.*` dans `gl_settings` (tous `false`)
- Marché (`migrations/106_gl_market.sql`, module `modules.market_enabled`)
  - `gl_market_trades` — négociation bilatérale entre deux joueurs d’une classe
  - `gl_market_trade_sides` — offre par joueur + case « J’accepte »
  - `gl_market_trade_messages` — fil de discussion par échange
  - Routes `/api/gl/market/*`, logique `lib/glMarket.js`, UI `GLMarketView`
- Lancement de sortilèges (`migrations/109_gl_spell_cast.sql`, `110_gl_spell_cast_mj_only.sql`, `113_gl_spell_cast_game_scope.sql`, module `modules.spell_cast_enabled`)
  - Après déploiement d’un lot touchant les sortilèges : vérifier `schema_version >= 113` et la colonne `gl_spell_cast_drafts.roster_scope` (redémarrage Node pour appliquer les migrations au boot).
  - `gl_spell_cast_drafts` / `gl_spell_cast_contributions` — pool collaboratif ; `roster_scope` : `team` (joueur, une équipe) ou `game` (staff MJ, toutes équipes via `gl_team_members`)
  - Coût : `cout_gemmes` → PP (💎), `cout_coeurs` → PV (❤️) sur `gl_players` ; débit au `launch`, stats via événement `spell_cast`. Les cœurs ne valent que pour l'ancien jeu classique : en « Tenir à deux », tout sort se paie en gemmes (`docs/GL_TENIR_A_DEUX_REGLES.md`, § 8 et § 10)
  - Réglages : `gameplay.spell_cast_contribution_mode`, `gameplay.spell_cast_team_scope`, `gameplay.spell_cast_mj_only` (G8 — défaut `false` : les joueurs lancent ; le profil de séance « MJ + tours » le passe à `true` pour un lancement réservé au MJ, cf. `docs/GL_GAMEPLAY_PRESETS.md`)
  - Routes `/api/gl/games/:id/spell-casts/*`, logique `lib/glSpellCast.js`, UI `GLSpellCastWizard` (Sortilèges, carte, popover, **console du prof → Sortilèges**)
  - Événement `spell_cast` (+ `teamId` par contribution) + Socket.IO `gl:spell_cast:draft`
  - **L'effet du sort n'est pas exécuté** : `effet_court`/`effet_detaille`/`portee`/`cible`/`timing`/`limite_usage`/`cumul` sont du texte affiché, jamais interprété — seul le coût est joué, l'effet est appliqué à la main par le MJ. Chaîne complète et points d'attention : [`docs/AUDIT_SORTILEGES.md`](AUDIT_SORTILEGES.md)

## Temps réel

- Socket.IO conserve le canal historique ForetMap.
- Ajout GL :
  - abonnement client `subscribe:gl-game`
  - room `gl:game:{id}`
  - émission serveur `gl:game:event` via `emitGlGameEvent()`
  - abonnement client `subscribe:gl-class` (marché)
  - room `gl:class:{id}`
  - émission serveur `gl:market:trade-changed` via `emitGlMarketTradeChanged()`
  - room `gl:forum` (`GL_FORUM_ROOM`) : **rejointe d'office** par toute socket GL à la
    connexion (pas d'abonnement client) ; émission `gl:forum:changed` via
    `emitGlForumChanged({ reason, threadId, postId? })` à chaque écriture du forum
    (sujet, réponse, modification, réaction, signalement, épinglage, verrouillage,
    suppression). Le client (`GLForumView`) recharge sans « Chargement… », après un
    délai aléatoire (`jitteredRefreshDelay`) pour étaler la charge. Les sockets ForetMap ne
    rejoignent pas cette room, et une socket GL ne reçoit pas `forum:changed` ForetMap.
  - room `gl:player:{id}` : salle personnelle, rejointe d'office par la socket d'un **compte
    joueur** seulement ; émission `gl:notifications:new` via `emitGlNotificationToPlayers()`
- **Revérification des sockets GL** (audit G&L du 30/11, A13) : le middleware garde les claims
  vérifiés (`socket.data.claims`). `revalidateGlSocket(socket)` ré-hydrate le compte
  (`hydrateGlAuthFromClaims`) : `null` → `disconnect(true)` ; sinon `socket.data.auth` est
  remplacé, puis `canAccessGlGame` (tablette : `peekValidTeamSession`, lecture seule sans
  `last_seen_at`) et `canAccessGlClass` sont rejoués — refus → sortie de la salle et
  `gl:game:subscription-refused` / `gl:class:subscription-refused`. Passe périodique toutes les
  60 s (`setInterval` en `unref`, arrêté par `shutdownRealtime`), passe immédiate après une
  reprise de session (`socket.recovered`), et `revalidateGlGameRoom(gameId)` appelé par
  `routes/gl/class-link.js` après « Déconnecter », un refus ou une régénération du lien, et par
  `POST /games/:id/projection-token` après « nouveau lien » ou la révocation (audit du 01/12, A19).
  Un jeton expiré (`claims.exp` dépassé) coupe la socket avant toute hydratation (A20).
- **Retour en salle côté client** (audit du 01/12, A18, `src/gl/realtime/glSocketClient.js`) : le
  client écoute `gl:game:subscription-refused` / `gl:class:subscription-refused`, marque la salle
  « refusée » sans perdre son compteur de références, prévient les abonnés (option
  `onRefused` de `subscribeGlGame` / `subscribeGlClass`) et réémet l'abonnement après 15 s, 30 s,
  puis 60 s au plus, tant que la salle a des abonnés ; un autre abonnement ne contourne pas ce
  délai, une salle libérée l'annule, un évènement reçu de la salle (ou une reconnexion) le remet à
  zéro. Le serveur rejouant le droit à chaque abonnement, un élève remis dans son équipe revient
  sans rechargement. `resubscribeGlGame(token, gameId)` réabonne tout de suite ;
  `isGlGameSubscriptionRefused(token, gameId)` dit si la salle est refusée.

## Forum commun ForetMap / GL

- Serveur : `lib/shared/forumCore.js`, piloté par un descripteur produit (`FORETMAP_FORUM`,
  `GL_FORUM` : tables, préfixe d'upload `forum-posts` / `gl-forum-posts`, UUID contre
  AUTO_INCREMENT, bornes de saisie, nom d'auteur). Les gardes propres à chaque produit
  (périmètre de groupe et RBAC ForetMap, invité et `gl_admin` côté GL) restent dans
  `routes/forum.js` et `routes/gl/forum.js`.
- Front : `src/shared/forum/` (`SharedForumView`, `ForumPostCard`, composeurs, panneau des
  signalements, non-lus par sujet) derrière `createForumAdapter({ request, basePath,
capabilities })`. `GLForumView` fournit `apiGL`, `/api/gl/forum/config` et le temps
  réel ; capacité `moderatorCanReplyLocked` (le MJ répond dans un sujet verrouillé).
- Styles : `src/shared/styles/forum.css`, importé par `src/index.css` et `src/gl/main.jsx`.
- Schéma : migration `288_gl_forum_parity.sql` (épinglage, `last_post_at`, images,
  `edited_at`, tables `gl_forum_post_reactions` et `gl_forum_reports`).

## Frontend GL (lot actuel)

- Shell : `src/gl/AppGL.jsx`
- Habillage des écrans d'élève (« table de jeu » : bois, parchemin, laiton, jetons de verre,
  interrupteur `modules.table_de_jeu_enabled`) : voir `docs/GL_TABLE_DE_JEU.md`
- Navigation d'un élève en cinq onglets (lot ecrans-8) : `src/gl/constants/app-runtime.js` et
  `src/gl/utils/glAppShellHelpers.js` (table de correspondance des anciens identifiants) ; vues
  `GLCarnetView.jsx` (« Le carnet »), `GLCaravaneView.jsx` (« La caravane ») et
  `GLComprendrePanel.jsx` (« Comprendre le jeu » : le panneau du dock et ses pages), qui ont
  remplacé `GLAdventureView`, `GLJoueursView` et `GLMondeView` ; barre de sous-onglets
  `GLSousOnglets.jsx` ; file des surcouches `src/gl/utils/glOverlayQueue.js`
- Auth commune (identifiant + mot de passe) et OAuth Google (mode auto)
- Onglets joueur : Cartes, La nature (Écosystèmes / Biodiversité / Glossaire scientifique), L’aventure (Histoire / Carnet Sélène / Sortilèges), Le monde G&L, Les joueurs, Journaux
- Onglets admin : utilisateurs, reglages, mascottes, console du prof
- Réutilisation renderer mascotte via `VisitMapMascotRenderer`
- Onglet admin `Contenus` pour piloter les pages éditoriales.

### Surcouches UI transverses : notifications et fiches

Ces surcouches ne doivent pas contourner les droits rejoués par les routes `/api/gl/*`.

#### Centre de notifications

Le centre de notifications GL est monté par `GLAppShell` seulement si le module
`modules.notifications_enabled` est actif et si l'utilisateur n'est pas un invité. Il réunit deux
sources, triées par date.

**Serveur** (`gl_notifications`, migrations 450 et 453 ; `lib/glNotifications.js`, `GET /api/gl/notifications`,
`useGLServerNotifications`) : ce qui est adressé à **un joueur** et reste utile hors séance.

| Gardé (`kind`)                                                 | Pourquoi                                                                                  |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `badge`                                                        | il arrive souvent la nuit, à la clôture ou de la main du prof                             |
| `don`                                                          | celui qui reçoit n'est pas forcément là                                                   |
| `page_offerte`                                                 | l'offre se fait tour clos ; l'absent la découvre ainsi                                    |
| `lettre`, `mentorat`, `chimere`, `forum`                       | le prof relit et répond après la séance                                                   |
| **Non gardé**                                                  |                                                                                           |
| narration, dés, Souffle, page lue par le Passeur ou page tenue | moments de la classe entière : direct, journal de partie, « pages neuves » de « Mon sac » |
| page ou chimère non retenue                                    | rien à annoncer : l'état se lit là où l'élève peut agir                                   |
| annonces et échanges à deux du Marché                          | éteints par défaut, et suivis dans le Marché                                              |

Une annonce s'écrit **après** la transaction, par `fireAndForget` : jamais bloquante. Rien pour une
tablette d'équipe, la projection ou un invité. Le rangement (liste, « lu », purge) est commun avec
ForetMap (`lib/shared/notificationStore.js`). Le signal `gl:notifications:new`, dans la salle
personnelle `gl:player:{id}`, ne porte que le genre : l'écran relit la liste.

`cible` (migration 453) dit l'écran à ouvrir, « onglet » ou « onglet#endroit » (`selene-carnet`,
`seuil#badges`, `seuil#sorts`). Elle s'écrit avec le texte (`lib/glNotificationTextes.js`) et se résout à
l'écran par `resolveGlNotificationCible`, sur les onglets de la session : un écran fermé n'a pas de bouton.

**Direct** : la narration du prof, sur l'appareil. Un avis local dont l'`id` est la `key` d'un avis du
serveur s'efface devant lui. Ces éléments locaux sont stockés dans `localStorage` **par compte**, sous `gl_notifications:<userType>:<userId>`, par
`useGLNotificationCenter(glNotificationAccountKey(auth))`. Sur une tablette partagée, un élève ne voit donc pas les
notifications du précédent. Sans compte ou en session invitée, rien n'est écrit sur l'appareil. L'ancienne clé commune
`gl_notifications` est supprimée au premier montage, sans être attribuée à personne :

- format attendu : `id`, `category`, `title`, `body`, `ts`, `read` ;
- limite : 50 entrées par source, les plus récentes en tête ;
- « Tout marquer lu » et « Vider » agissent sur les deux sources ;
- rendu : `GLNotificationsCenter`, regroupement et dates relatives via
  `src/shared/notifications/notificationCenterCore.js`.

Quand un effet pousse une notification, il doit fournir un `id` stable si l'événement source est
stable. Exemple : la narration du MJ utilise `narration-${ts}`. Le hook déduplique l'entrée de tête
et renvoie un objet mémoïsé ; un appelant peut donc dépendre de `push` (ou, par tolérance, de
l'objet complet) sans boucle de rendu.

#### Mots soulignés selon le niveau

`glGlossaryDepthMax(staff)` (`src/gl/utils/glGlossaryDepth.js`) lit la règle partagée
`glossary_depth_max` (`src/shared/pedagoVisibilityCore.js`) pour une classe de 6e : `base` pour un
joueur ou un invité, `null` (tout) pour le prof hors « vue joueur ». Le filtre
(`src/shared/glossary/glossaryDepthCore.js`, commun à ForetMap) s'applique à l'index d'auto-lien et
au menu « Niveau » par défaut, jamais aux fiches ni aux liens directs vers un terme. Le lexique du
lore n'est pas concerné.

#### Popovers de fiche glossaire

`GLGlossaryPopover` charge le détail via `/api/gl/glossary/:code`, avec un cache par code + liste de
biomes. Les contraintes à conserver :

- ne pas mettre `[]` directement comme valeur par défaut de `biomeSlugs` : utiliser une constante
  stable ;
- dépendre d'une clé textuelle de biomes (`biomeKey`) plutôt que de l'identité du tableau, sinon une
  ouverture peut relancer la requête à chaque rendu ;
- garder un nom accessible pendant le chargement (`aria-label="Les mots de la nature"` quand le
  titre est remplacé par un squelette) ;
- annoncer les erreurs avec `role="alert"` ;
- en mode `lectureSeule` (piste « Tenir à deux »), n'afficher que le retour au jeu : pas d'accusé
  « J'ai lu », pas d'import journal, pas de termes liés ni lien vers le glossaire complet.

### Cohérence esthétique avec ForetMap

- GL charge directement la couche partagée puis le thème local (sans tout `index.css`) :
  - [`src/shared/styles/motion.css`](../src/shared/styles/motion.css)
  - [`src/shared/styles/modal-shell.css`](../src/shared/styles/modal-shell.css)
  - [`src/shared/styles/toast-shell.css`](../src/shared/styles/toast-shell.css)
  - [`src/shared/styles/visit-map-mascot.css`](../src/shared/styles/visit-map-mascot.css)
  - [`src/gl/styles/gl-base.css`](../src/gl/styles/gl-base.css)
  - [`src/gl/styles/gl-theme.css`](../src/gl/styles/gl-theme.css)
- ForetMap importe les mêmes fichiers `src/shared/styles/*` via [`src/index.css`](../src/index.css).
- Les couleurs GL restent locales (hex dans `gl-theme.css`), sans bascule vers la palette ForetMap.

#### Quand utiliser quoi (effets visuels)

| Besoin        | Classe / composant                                                       |
| ------------- | ------------------------------------------------------------------------ |
| Entrée de vue | `.fade-in` sur un wrapper (ex. `.gl-main-inner`, pas sur `<main>` fixed) |
| Liste décalée | `.stagger`                                                               |
| Modale        | `DialogShell` + `fm-modal-overlay` / `fm-modal-panel`                    |
| Toast fixe    | `FixedToast` ou `.fm-toast-anchor` + `.fm-toast`                         |
| Pulse aide    | `.is-attention-pulse`                                                    |
| Stats animées | keyframe `statPop` via `.stat-card` / `.gl-stat-card`                    |

- Hook partagé : [`src/shared/hooks/usePrefersReducedMotion.js`](../src/shared/hooks/usePrefersReducedMotion.js) (popovers, plateau, etc.).
- Variables modale/toast thématisées sous `.gl-app` : `--fm-modal-*`, `--fm-toast-*`.
- Les modules GL (forum, journal de partie, **carnet personnel** `my-journal`, musique de zones, notifications, aide) ont des styles dédiés dans `gl-theme.css` pour rester homogènes avec le shell GL. (Les styles `.gl-context-comments` ont été retirés en v1.90.1 avec le composant jamais monté ; à réécrire le jour où l’UI sera câblée.)

### Carnet personnel joueur

> Documentation dédiée : **[docs/GL_CARNET_JOUEUR.md](GL_CARNET_JOUEUR.md)** (« Mon journal » — vue d'ensemble, articles, imports d'éléments appris, API, composants).

- Carnet organisé en **articles** (titre optionnel + texte markdown et/ou illustrations ; article « média seul » possible). Module `modules.player_journal_enabled`.
- Plafonds `gameplay.player_journal_max_chars` / `player_journal_max_assets` (défaut `0` = illimité, plafond optionnel **par article** réglable par le MJ/admin).
- Tables `gl_player_journal_articles`, `gl_player_journal_article_assets`, `gl_player_journal_imports` ; API `routes/gl/player-journal.js` (CRUD articles + médias + imports).
- UI `GLPlayerJournalView` (fil chronologique articles + imports) avec `GLPlayerJournalArticleCard` (éditeur) et `GLPlayerJournalImportCard` (élément importé), lecture MJ via `GLPlayerJournalReadModal` (statistiques classe, `gl.players.manage`).

#### Import d'éléments appris

- Le joueur peut **importer dans son carnet** un élément du site une fois **marqué appris/lu/découvert** (`gl_learning_acknowledgements`), marquage éventuellement **quiz-gaté** (`gl_resource_question_links` / `gl_resource_gating_policy`). Types couverts : espèce, glossaire, **glossaire lore, feuillet, page de contenu, écosystème (biome)**.
- Backend : accusé générique `POST /api/gl/learning/mark/:resourceType/:ref` (types étendus dans `GL_MARKABLE`, `GL_RESOURCE_TYPES`, `LEARNING_TARGET_TYPES`) ; registre d'existence/titre `lib/glLearnableResources.js` ; import gaté sur l'acquisition (`POST /api/gl/player-journal/me/imports`).
- Front : contrôle réutilisable `GLLearnAndImport` (marquer + importer) et `GLJournalImportButton`, déposés sur les pages d'éléments (écosystèmes, biodiversité, glossaires, feuillets, pages de contenu). L'onglet cible du lien « Voir » est mappé dans `utils/glJournalImportMeta.js`.

### Lore — Carnet de Sélène et glossaire narratif

Deux lexiques **distincts** : glossaire SVT (`gl_glossary_*`, routes `/api/gl/glossary/*`) et glossaire lore (`gl_lore_glossary_*`, routes `/api/gl/lore/glossary/*`). Seul le rendu des feuillets combine les auto-liens (SVT sur `ancrage_scientifique`, lore sur `texte`).

| Couche      | Emplacement                                                                                                    | Rôle                                                                                                                                                                                                                                                                                                                                                             |
| ----------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schéma      | migrations `117_gl_lore_carnet.sql`, `157_gl_feuillet_attribution.sql`                                         | `gl_lore_plateaux`, `gl_lore_feuillets`, `gl_lore_glossary_terms`, `gl_lore_glossary_relations`, `gl_game_feuillet_states` (+ `discovered_by_player_id` / `discovered_by_name` / `discovered_source`) ; surcharges partie sur `gl_games` (`lore_*`)                                                                                                              |
| Import      | `lib/glLoreFeuilletsImport.js`, `lib/glLoreGlossaryImport.js`                                                  | XLSX `data/gl/corpus-feuillets-selene.xlsx`, `glossaire-lore-gnomes-et-licornes.xlsx` ; scripts `npm run gl:import:lore-feuillets`, `gl:import:lore-glossary`                                                                                                                                                                                                    |
| Runtime     | `lib/glLoreFeuillets.js`, `glLoreFeuilletRetrigger.js`, `glLoreFeuilletEffects.js`, `glLoreGlossaryMatch.js`   | Progression, re-déclenchement, effacement/gemmes/cœurs, filtre spoiler                                                                                                                                                                                                                                                                                           |
| Accès       | `routes/gl/lore.js`, `lib/glLoreFeuilletPreview.js`                                                            | **Feuillets non lisibles par défaut** : la liste d'un joueur ne sert que les pages de son carnet ; **aperçu verrouillé** (titre + `lore_feuillet_preview_fields`) d'une page non trouvée d'un biome joué par `/feuillets/:code` et la route de zone ; MJ intégral                                                                                                |
| Acquisition | `lib/glFeuilletAcquisition.js`, `glFeuilletChapterPool.js`, `glBiomePays.js`                                   | **Stratégie ③** : consultation gatée (QCM) → attribution d'un feuillet du pool du chapitre à l'équipe, avec découvreur ; branché sur `routes/gl/learning.js` (`feuilletRevealed`) + canal espèce (`glLoreFeuilletSpeciesReveal.js`)                                                                                                                              |
| API         | `routes/gl/lore.js` (`/api/gl/lore/*`)                                                                         | Lecture feuillets/glossaire, `present`/`read`/`hold`, admin import/export                                                                                                                                                                                                                                                                                        |
| Réglages    | `lib/glSettings.js`, `GLSettingsView`, console du prof                                                         | Modules `lore_carnet_enabled`, `lore_glossary_enabled` ; gameplay `lore_feuillet_retrigger`, `lore_feuillet_preview_fields`, `lore_feuillet_acquisition_enabled`, `lore_feuillet_acquisition_channels`, `lore_effacement_enabled`, `lore_gemme_costs_enabled`, `lore_heart_rewards_enabled`, `lore_spoiler_max_level` ; cascade NULL sur `gl_games` → plateforme |
| Carte       | `useGLLoreFeuilletArrival`, `GLFeuilletDiscoveryPopover`                                                       | Déclenchement à l’entrée zone (`kingdom_zone_id` ou heuristique `zone_label` / `plateau_number` / `biome_slug`)                                                                                                                                                                                                                                                  |
| UI joueur   | `GLSeleneCarnetView`, `GLLoreGlossaryView`, `GLLoreGlossaryPopover`, `GLLoreGlossaryMarkdown`, `GLPageFeuille` | Onglets `selene-carnet`, `lore-glossary` ; une page se lit toujours dans `GLPageFeuille` (feuille à la demande, `gl-page-feuille.css`) ; pâlissement : `src/shared/glPagePalissementCore.js`                                                                                                                                                                     |
| Admin       | `GLContentsAdminView` (sous-onglets Carnet Sélène / Glossaire lore), `GLKingdomZoneFeuilletLinker`             | Import XLSX, liaison feuillet ↔ zone polygonale                                                                                                                                                                                                                                                                                                                  |
| Journal     | `lib/glJournalPresent.js`                                                                                      | Types `feuillet_discovered`, `feuillet_read`, `feuillet_held`, `feuillet_effaced`                                                                                                                                                                                                                                                                                |

**Zone narrative vs zone carte** : le champ Excel `zone` alimente `zone_label` / `plateau_number` ; la FK `kingdom_zone_id` reste NULL jusqu’à assignation admin (studio carte).

**Accessibilité** : le texte de Sélène (`texte`) est servi d'abord, à l'élève comme au prof ; `texte_accessible`, quand il existe, part à côté, et `GLPageFeuille` le montre par « Lire en plus simple » (choix gardé sur l'appareil, `DEC-172`). L'appareil d'un élève ne reçoit ni `visageLabel`, ni `usageNote`, ni `lienNote`, ni `modeApparition` (`DEC-184`, `DEC-188`).

**Pages en « Tenir »** (chantier « pages ») : une page, une voie (contrôle : `tests/content/gl-pages-une-voie.test.js`, banc `une-voie`). Le pool du chapitre (stratégie ③ ci-dessus) ne sert plus qu'au jeu classique ; une page qui **arrive** sans être trouvée passe par `recevoirPage` (`lib/glLoreFeuillets.js`, sources `passeur`, `caravane`, `offerte`, `prologue`), sans récompense. Offre : `lib/glPageOfferte.js` ; phrase gardée : `lib/glPagePhrases.js` ; prologue : `src/shared/glPrologueCore.js` et `lib/glPrologue.js` ; récit en planches : `src/shared/glRecitCore.js`, `lib/glRecit.js`, `data/gl/tenir/recit-planches.json` ; mots d'état : `src/shared/glPageEtats.js`.

Tests : `tests/gl-lore-import.test.js`, `tests/gl-lore-feuillets.test.js`, `tests/gl-lore-feuillet-preview.test.js`, `tests/gl-lore-feuillet-access.test.js`, `tests/gl-feuillet-acquisition-pure.test.js`, `tests/gl-feuillet-acquisition.test.js`, `tests-ui/gl/GLSeleneCarnetView.test.jsx`. Accès & acquisition détaillés dans `docs/AUDIT_FEUILLETS_ACCES.md`. Doc API section `/api/gl/lore/*`, données `data/gl/README.md`.

### Cadres d'image configurables

- Modèle partagé : `src/shared/image-frame/glImageFrame.js` (`lib/glImageFrame.js` côté serveur).
- Éditeur visuel : `GLImageFrameEditor` (charte, markdown, chapitre, avatar).
- Charte : `platform.brand.slots.*.frame` (via `PUT /api/gl/admin/settings/platform.brand`).
- Chapitres : `mapImageFrame` persisté en base (`gl_chapters.map_image_frame_json`).
- Markdown : attribut `data-gl-frame` normalisé côté `renderMarkdownToSafeHtml`.
- Détails et exemples : `docs/GL_IMAGE_FRAMES.md`.

## Migration de contenu WordPress

Ordre des commandes (XLSX + WP + médias) : [SCRIPTS.md](SCRIPTS.md) §2.

Source recommandée : API publique WordPress de `yo.<domaine>` (avec canonical `www.yo.<domaine>`).

- Config : `scripts/gl-import-wp.config.json`
- Script : `scripts/gl-import-wp.js`
- Commande : `npm run gl:import:wp`

Modes disponibles :

- `--dry-run` (défaut) : export markdown dans `tmp/gl-wp-import/*.md`.
- `--apply` : UPSERT direct dans la table cible.
- `--target=brand` : cible `gl_settings` (`platform.title`, `platform.subtitle`, `platform.brand`).
- `--target=pages` (défaut) : cible `gl_content_pages` (mapping `slugMap`).
- `--target=chapters` (Lot 2B) : cible `gl_chapters`, en utilisant la clé `chapterMap` de la config pour ne retenir que les pages WP référencées comme chapitres GL (`slug`, `biome`, `mapImageUrl`, `orderIndex`).
- `--target=all` : enchaîne `brand` puis `pages` et, si `chapterMap` est renseigné, `chapters`.

Le mapping de slugs est configurable (ex. `le-monde-de-gnomes-licornes -> world` pour les pages, et `chapitre-1-la-foret-magique -> { slug: foret-magique, ... }` pour les chapitres). La config accepte aussi `canonicalHost` (URL canonique WordPress, ex. `www.yo.<domaine>`) et `brandMap` (fallback logo).

## Variables d'environnement utiles

- `FRONTEND_ORIGINS`
- `GL_FRONTEND_ORIGIN`
- `GL_GOOGLE_OAUTH_CLIENT_ID`
- `GL_GOOGLE_OAUTH_REDIRECT_URI` — doit pointer **le rappel G&L** `https://<hôte gl>/api/gl/auth/google/callback`
  (et cette URI doit figurer parmi les URI de redirection autorisées du client Google) ; une valeur
  dont le chemin est autre (ex. le rappel ForetMap `/api/auth/google/callback`) est ignorée au
  profit de l'URI dérivée de la requête, avec un avertissement au journal (incident du 8 novembre 2026).
- `GL_GOOGLE_OAUTH_ALLOWED_DOMAINS`
- `GL_GOOGLE_OAUTH_ALLOWED_EMAILS`
- `GL_PROD_BASE_URL`
- `MOODLE_BASE_URL` / `MOODLE_WS_TOKEN` / `MOODLE_SYNC_ENABLED` (sync d’annuaire + miroirs)
- `LTI_*` + `GL_FRONTEND_ORIGIN` (entrée depuis un cours Moodle)

## Vérification rapide

- Build : `npm run build` (doit générer `dist/gl.html`)
- API : `GET /api/gl/chapters`
- Santé : `npm run deploy:check:prod` (check ForetMap + GL si `GL_PROD_BASE_URL`)
