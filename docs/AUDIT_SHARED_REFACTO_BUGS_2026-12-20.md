# Audit — Refactorisation vers `src/shared/`, duplication entre apps et bugs potentiels (toutes apps, 20 décembre 2026)

> **Statut : audit en lecture seule, aucune modification de code.** Relevé sur la tête de `main`
> (`c3034e3`, `package.json` 1.286.0). Périmètre : les six entrées front (ForêtMap + Visite
> `src/main.jsx`, Gnomes & Licornes `src/gl/`, Plan `src/plan/`, Staff `src/staff/`, Enov
> `src/enov/`, outil `src/mascot-pack-tool.jsx`), `src/shared/`, et le backend (`routes/`,
> `routes/gl/`, `lib/`).
>
> **Méthode.** Mesures reproductibles :
>
> - `node scripts/audit-duplication-fm-gl.mjs --top 80` : 33 paires front et 20 paires backend
>   au-dessus du seuil ;
> - `node scripts/import-boundaries-baseline.js` : 53 imports `src/gl → src/components|utils|hooks`
>   encore tolérés ;
> - un graphe complet des imports relatifs (3 877 fichiers, `src/`, `tests/`, `tests-ui/`, `e2e/`,
>   entrées HTML) ;
> - la lecture des deux côtés de chaque paire, puis des greps ciblés.
>
> Les bugs marqués **rejoué** ont été reproduits par un test jetable, hors dépôt. Ceux marqués
> **lu** sont confirmés à la lecture du code ; ceux marqués **plausible** restent à confirmer.
> Chaque constat porte une référence `fichier:ligne`.
>
> **Ce document s'appuie sur** `docs/AUDIT_CONVERGENCE_APPS_2026-09.md` (convergence des apps),
> `docs/PARTAGE_FM_GL.md` §8 (grille de partage : trois appelants, ou deux et un troisième
> annoncé ; l'axe C « ce qu'on ne partage pas »), ainsi que les audits de bugs du 19/11 (ForêtMap)
> et du 01 au 03/12 (G&L). Il ne les réécrit pas : il dit ce qui a bougé depuis et ce qu'ils ne
> couvraient pas.

> **Suivi (24/12/2026) : traité**, sauf les points listés au § 8. Les constats ci-dessous restent tels qu'ils ont été
> écrits le 20/12.

---

## 1. En une page

**Trois questions, trois réponses.**

1. **Qu'est-ce qui peut passer dans `src/shared/` sans aucun changement de comportement ?**
   Beaucoup, et à faible risque. Les 53 imports G&L → ForêtMap de la baseline ESLint
   correspondent à **21 modules**. On y ajoute 4 modules importés par Plan, Staff et Enov.
   - **Déplaçables tels quels** (fermeture d'imports déjà propre) : `ErrorBoundary` (5 apps),
     les trois utilitaires temps réel, `TotpChallenge`, la typographie de carte, la famille
     `FoodWebGraph` (11 fichiers) et le lot mascotte (16 modules, avec trois pièges de chemin).
   - **À supprimer** : 2 shims de réexportation encore utilisés (`DialogShell`,
     `MediaLibraryMenu`, 41 imports) et 5 shims morts.
   - **Copies serveur faites à la main**, à ranger dans `scripts/sync-shared-cores.js` (PAIRS) :
     6 copies identiques sans test de parité, dont `glPointInPolygon`, présentée comme « au
     caractère près » sans que rien ne le vérifie.
   - **À ranger dans `src/gl/utils/` et non dans shared** : deux modules propres à G&L,
     `glGlossaryAutolink` et `glLoreGlossaryAutolink`.
2. **Qu'est-ce qui est écrit deux fois ?** La duplication restante est surtout de la mécanique :
   - la coque des quatre popovers de fiche ;
   - trois fabriques d'auto-liens de glossaire ;
   - le noyau pur du carnet (`lib/fmUserJournal.js` ↔ `lib/glPlayerJournal.js`, identiques au
     caractère près, sauf une fonction) ;
   - les lecteurs d'archive de pack mascotte ;
   - les chargeurs paresseux `sharp` et `adm-zip` ;
   - les lecteurs de cookies et de retour OAuth.

   **Le vrai coût de cette duplication, ce sont les bugs qu'elle cache** : un correctif posé sur
   une copie et pas sur l'autre. Sur les 21 bugs de la §2, 10 sont exactement cela.

3. **Que possède une surface et qui servirait aux autres ?**
   - le service worker (enregistré par ForêtMap seul, voir B3) ;
   - la reprise des imports paresseux de G&L ;
   - le parseur d'identifiant de requête de G&L ;
   - la recherche classée du Plan et de la Visite, pour la carte de travail ;
   - le `HelpDock` partagé, pour ForêtMap ;
   - `AdminSection`, pour les consoles G&L ;
   - `ImportPanel`, pour les imports G&L ;
   - `copyTextToClipboard` partout.

   Les recommandations de septembre sont **largement traitées** (voir la §6).

### Chiffres qui comptent

| Mesure                                                                            | Valeur                                         |
| --------------------------------------------------------------------------------- | ---------------------------------------------- |
| Imports G&L → ForêtMap tolérés (baseline ESLint)                                  | 53 (21 modules)                                |
| … dont résorbables sans changement de comportement (déplacement ou shim supprimé) | 18 modules, dont 2 shims (43 imports)          |
| … dont propres à G&L, rangés côté ForêtMap                                        | 2 modules (9 imports)                          |
| … dont nécessitant une injection de dépendance (`useAppVersion`)                  | 1                                              |
| Modules ForêtMap importés par Plan / Staff / Enov                                 | 4                                              |
| Shims de réexportation restants (vivants / morts)                                 | 5 / 5                                          |
| Copies front ↔ serveur faites à la main, hors `sync-shared-cores`                 | 11 (6 identiques sans test de parité)          |
| Noyaux ESM/CJS générés et vérifiés en CI                                          | 34 paires (contre 6 copies manuelles en sept.) |
| Bugs relevés (§2) : moyens et plus / faibles                                      | 12 / 9                                         |
| … dont divergences entre jumeaux FM ↔ G&L (correctif posé d'un seul côté)         | 10                                             |
| Appels `navigator.clipboard` directs, sans repli                                  | 13 (4 G&L, 9 ForêtMap)                         |
| Entrées front qui enregistrent leur service worker                                | 1 sur 5                                        |
| `npm run lint` (erreurs / avertissements, aucun `no-use-before-define`)           | 0 / 300                                        |

---

## 2. Bugs potentiels

Classés par sévérité. Colonne « Jumeau » : ✔ quand le correctif existe déjà dans l'autre
produit. La correction consiste alors à **reprendre la version correcte**, et l'extraction en
partagé de la §4 empêche la récidive.

### 2.1 Sévérité haute ou moyenne-haute

| #   | App(s)                 | Constat                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Où                                                                                                                       | Preuve | Jumeau                                                                         |
| --- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------ |
| B1  | G&L → FM               | **Réinitialisation du mot de passe enseignant passée par G&L.** Le plancher de longueur enseignant est vérifié **après** `consumePasswordResetToken` : un mot de passe de 8 à 11 caractères grille le lien. Aucun contrôle `typeof password` : un nombre passe, puis `bcrypt.hash` lève une erreur, d'où un 500 alors que le jeton est déjà consommé. `password_must_reset` n'est pas remis à 0 (A10), et aucun `logSecurityEvent`.                                                     | `routes/gl/auth.js:660-707` (branche enseignant `:688-706`)                                                              | lu     | ✔ `routes/auth.js:1271-1306` (A9, A10)                                         |
| B2  | G&L → FM               | **Verrou anti-force-brute de `/api/gl/auth/staff/login` indexé sur l'identifiant saisi**, et non sur le compte résolu. Cette route vérifie le mot de passe **du compte enseignant ForêtMap**. En alternant pseudo, e-mail (et casse) et produit, on multiplie le budget d'échecs d'un même compte. Même motif sur `/api/gl/auth/login`.                                                                                                                                                 | `routes/gl/auth.js:515`, `:721`                                                                                          | lu     | ✔ `routes/auth.js:727-732` (CDG-13)                                            |
| B3  | G&L, Plan, Staff, Enov | **Aucun service worker enregistré hors ForêtMap.** Le build produit un service worker et un manifest par produit, et `lib/pwaRoutes.js` les sert, mais seul `src/main.jsx:44` appelle `registerServiceWorker`. Le Plan affiche pourtant « Hors ligne — plan mémorisé sur cet appareil » (`src/plan/AppPlan.jsx:1374`) : la promesse n'est jamais tenue, et les profils hors ligne du lot 8 sont inactifs.                                                                               | `src/gl/main.jsx`, `src/plan/main.jsx`, `src/staff/main.jsx`, `src/enov/main.jsx`                                        | lu     | —                                                                              |
| B4  | G&L                    | **Boucle de rendu à chaque narration du professeur.** `useGLNotificationCenter()` renvoie un objet neuf à chaque rendu. `GLAppShell` le met dans les dépendances d'un effet qui appelle `push`, et `push` crée un identifiant aléatoire, donc sans déduplication. Résultat : boucle tant que `narrationToast` est posé (≈ 6 s), avertissement « Maximum update depth exceeded », et 50 copies de la narration écrites dans `localStorage`.                                              | `src/gl/hooks/useGLNotificationCenter.js:23-49`, `src/gl/components/app/GLAppShell.jsx:817-827`                          | rejoué | —                                                                              |
| B5  | FM (Plan, Visite)      | **Une révocation de droits peut ne jamais prendre effet.** Les caches versionnés lisent la version d'écriture **au moment du `set`**, après l'`await` du SELECT. Scénario : le SELECT des rôles de X part, un admin rétrograde X (version v+1), puis la réponse revient et l'ancien rôle est mis en cache **avec la version v+1**. X garde ses droits jusqu'à la prochaine écriture RBAC, quelle qu'elle soit. Même défaut pour le périmètre de groupe d'un prof et l'accès aux cartes. | `lib/rbac.js:24-27`, `lib/groupScope.js:18-21`, `lib/mapAccess.js` (`cacheSet`), `lib/shared/writeVersionCache.js:57-61` | lu     | ✔ `lib/shared/settingsStore.js:111-113` (« version relevée AVANT la requête ») |

### 2.2 Sévérité moyenne

| #   | App(s)                                      | Constat                                                                                                                                                                                                                                                                                                                                                                                                                       | Où                                                                                                             | Preuve | Jumeau                                                                      |
| --- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------- |
| B6  | FM                                          | **Réglages de validation des lectures : un champ vidé enregistre 0 ou le minimum.** `clampInt('')` vaut `Number('')`, soit 0, puis la valeur est bornée. L'enregistrement se fait à chaque frappe. Vider « Délai en heures » donne « aucun délai » ; vider « Questions posées d'affilée » donne 1. Le champ « délai libre » n'a pas de `key` : passer de « 24 h » au champ ré-enregistre 6 h sans rien dire. Écran sans test. | `src/components/settings/FMLearningGatingSettings.jsx:46-54`, `:221`, `:241`, `:268`, `:313`                   | rejoué | ✔ `src/gl/components/settings/GLGatingSettings.jsx:31-37`, `:293-297` (E12) |
| B7  | FM, G&L, Plan                               | **Accents corrompus dans la charge du retour OAuth.** Le serveur encode en UTF-8 (`lib/authRouteHelpers.js:67`, `Buffer…toString('base64url')`) ; les fronts décodent avec `atob` puis `JSON.parse`, sans `TextDecoder`. « Hélène » devient « HÃ©lÃ¨ne ». ForêtMap se rattrape probablement à l'hydratation par `/api/auth/me` ; pour G&L et le Plan, **à vérifier**.                                                         | `src/utils/appShellHelpers.js:73-78`, `src/gl/utils/glAppShellHelpers.js:32-38`, `src/plan/staffSession.js:28` | lu     | —                                                                           |
| B8  | Plan, Staff, Enov, Visite, carte de travail | **La reprise d'un parcours est effacée quand on change de carte.** L'effet de purge appelle `persistResume(null)` alors que la clé de stockage et la liste `routes` ne désignent pas encore la même carte : la reprise de la **nouvelle** carte est supprimée. Scénario : on quitte un parcours sur B, on passe par A (qui a au moins un parcours), on revient sur B → « Reprendre » a disparu.                               | `src/shared/map-routes/useMapRouteMode.js:231-236`                                                             | rejoué | —                                                                           |
| B9  | Staff                                       | **« Signaler un problème » garde la saisie d'un lieu à l'autre.** `<PlaceSuggestionForm>` est rendu sans `key` dans une fiche qui reste ouverte quand on touche un autre lieu : un texte écrit pour la salle A est envoyé sur la salle B. Après un envoi, toutes les fiches suivantes affichent « Message envoyé ». Correction : `key={\`${place.kind}:${place.id}\`}`.                                                       | `src/plan/components/PlanPlaceSheet.jsx:278`                                                                   | rejoué | —                                                                           |
| B10 | Plan, Staff, Enov                           | **Changer de plan quand le chargement échoue ne fait rien**, sans message ni nouvel essai. B est enregistré dans le stockage et l'adresse, mais A reste affiché ; re-choisir B ne relance rien (`mapId` vaut déjà B). Cas typique : hors ligne avec B absent du cache. `useLatestRequest` (shared) est l'outil adapté.                                                                                                        | `src/plan/AppPlan.jsx:1048-1076`, `:1155`                                                                      | lu     | —                                                                           |
| B11 | G&L                                         | **Carnet du joueur : trois correctifs ForêtMap non reportés.** (a) Un PUT sans `bodyMarkdown` vide l'article. (b) Le plafond d'illustrations est compté hors verrou : deux envois simultanés le dépassent. (c) Le nom de fichier `${articleId}-${Date.now()}-${current}` peut se répéter dans la même milliseconde (écrasement, puis suppression croisée). Il n'y a ni transaction ni nettoyage si l'INSERT échoue.           | `routes/gl/player-journal.js:185`, `:249-301`                                                                  | lu     | ✔ `routes/user-journal.js:253-260`, `:357-395` (T10)                        |
| B12 | FM                                          | **Profil : l'ancienne photo est supprimée avant le contrôle d'unicité.** `applyAvatarUpdate` écrit le nouveau fichier et efface l'ancien, **puis** `findProfileUniquenessConflict` répond 409. La base pointe alors vers un fichier supprimé (avatar en 404), et le nouveau fichier reste orphelin, hors de tout effacement RGPD.                                                                                             | `routes/students.js:412`, `routes/auth.js:480`                                                                 | lu     | ✔ `routes/gl/auth.js:1240` (unicité d'abord)                                |

### 2.3 Sévérité moyenne-basse à basse

| #   | App(s)          | Constat                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Où                                                                                                                                                                                                        | Preuve                               | Jumeau                                                        |
| --- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------- |
| B13 | FM, G&L         | **Célébration de récompense perdue pour l'élève suivant sur une tablette partagée.** `celebratedKeys` est un `Set` au niveau du module ; `resetCelebratedRewards()` n'est jamais appelé à la déconnexion.                                                                                                                                                                                                                                                                                                                                                          | `src/shared/rewards/useRewardsCelebration.js:8-12`                                                                                                                                                        | rejoué                               | —                                                             |
| B14 | G&L, connecteur | **Export CSV des joueurs sans neutralisation des formules** : seuls des guillemets sont ajoutés. Les autres exports passent par `lib/shared/csvCell.js` (AP3). `lib/glTenirExports.js:12-19` a sa propre copie, qui préfixe aussi les nombres négatifs (`'-1`).                                                                                                                                                                                                                                                                                                    | `routes/gl/admin.js:1164`, `lib/mcp/tools/data.js:185`, `lib/glTenirExports.js:12-19`                                                                                                                     | lu                                   | ✔ `lib/shared/csvCell.js`                                     |
| B15 | G&L             | **Import d'archive de pack mascotte** : écriture directe par `fs.promises.writeFile`, sans contrôle de signature d'image ni d'extension, `image/png` en dur. Risque atténué par le téléchargement forcé des extensions non sûres (`server.js`).                                                                                                                                                                                                                                                                                                                    | `routes/gl/mascots.js:88-133`                                                                                                                                                                             | lu                                   | ✔ `routes/visit/mascot.js:297-310`                            |
| B16 | G&L             | **Éditeur riche** : ni `divBlocksToParagraphs`, ni `defaultParagraphSeparator`, ni restauration du curseur. L'invite de lien préremplie `https://` insère un lien vide si on valide sans saisir. Le libellé visible est « Delier », sans accent.                                                                                                                                                                                                                                                                                                                   | `src/gl/components/ui/GLRichTextEditor.jsx:206-215`, `:362`, `:388`                                                                                                                                       | lu (comportement Chrome à confirmer) | ✔ `src/components/RichTextEditor.jsx:281-288`, `:350`, `:432` |
| B17 | G&L             | **Popover du glossaire** : `biomeSlugs = []` par défaut figure dans les dépendances de l'effet, d'où deux requêtes par ouverture. Pendant le chargement, le `h3` est remplacé par un squelette et le dialogue perd son nom accessible. L'erreur n'a pas de `role="alert"`.                                                                                                                                                                                                                                                                                         | `src/gl/components/GLGlossaryPopover.jsx:52`, `:159`, `:224`, `:231`                                                                                                                                      | rejoué                               | ✔ `GLLoreGlossaryPopover.jsx:91-92`, `GlossaryPopover.jsx`    |
| B18 | FM, G&L         | **Texte visible faux** : « 6 h par défaut » alors que `DEFAULT_RETRY_COOLDOWN_HOURS = 1`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `FMLearningGatingSettings.jsx:305`, `GLGatingSettings.jsx:287` ; constante `src/shared/utils/cooldownDuration.js:18`                                                                                      | lu                                   | —                                                             |
| B19 | FM (fresques)   | **« Recommencer » simultané → 500** : pas de contrôle de `affectedRows`, et l'erreur `ER_DUP_ENTRY` sur `uq_fresque_boards_active_owner` n'est pas rattrapée. Le diff du journal de gestes est calculé sur un état lu avant `claimEditRevision` (plausible).                                                                                                                                                                                                                                                                                                       | `lib/fresqueBoards.js:376-464`                                                                                                                                                                            | lu / plausible                       | —                                                             |
| B20 | Staff, Enov     | **Fragilités de démarrage.** `window.sessionStorage?.setItem` est appelé sans `try` au chargement du module, d'où une page blanche si le stockage est bloqué. `StaffMfaGate` appelle `fetch` sans `withAppBase`, ce qui casse un déploiement en sous-dossier. L'impression e-nov retire sans le dire une carte en erreur réseau.                                                                                                                                                                                                                                   | `src/staff/main.jsx:42-45`, `src/plan/StaffMfaGate.jsx:10`, `src/enov/print/EnovPrintPage.jsx:410-418`                                                                                                    | lu                                   | —                                                             |
| B21 | divers          | **Autres points.** `AppDialogsProvider` fait des effets de bord (empiler, résoudre la promesse) dans une fonction de mise à jour `setState`, et sa `key={queueRef.current.length}` fait remonter un prompt ouvert. `useLearningGatingSummary` n'a pas de garde de réponse périmée. `useQuizSession` (remédiation) n'a pas de `catch`. La purge LTI des nonces se fait avec `NOW()` sur des valeurs UTC (P10 du 19/11, toujours présent). Le `Set` `classesPurgees` de `lib/glMarket.js:34-63` n'est jamais vidé. `requireBuildiotAuth` ignore `passwordMustReset`. | `src/shared/components/AppDialogsProvider.jsx:127-142`, `:164` ; `src/shared/hooks/useLearningGatingSummary.js` ; `src/hooks/useQuizSession.js` ; `lib/lti/oidc.js` (`rememberNonce`) ; `lib/glMarket.js` | lu / plausible                       | —                                                             |

**À arbitrer (décision produit, pas un bug sûr).**

- Le mot de passe enseignant seul ouvre une session MJ/admin G&L, sans second facteur
  (`routes/gl/auth.js:195-252`). La doc dit pourtant « le mot de passe seul n'ouvre plus le
  compte » (`docs/reference/foretmap/double-authentification.md:12`).
- La connexion Google G&L ignore `integration.google.enabled`. Les domaines autorisés y sont en
  dur (`routes/gl/auth.js:169-172`).
- La clé `gl_notifications` et la clé `foretmap_place_messages_last_seen` sont communes à tous
  les comptes de l'appareil : sur une tablette partagée, l'élève suivant voit les narrations ou les
  « déjà vu » du précédent.
- Les champs photo du quiz ForêtMap acceptent toute adresse (`http://`, `javascript:` à
  l'affichage), et l'ancien crédit reste après un changement de photo. G&L applique E13 et E36
  (`glQcmEditorForm.js:117-166`).
- Journal d'audit G&L : 5 routeurs sur 30 appellent `logAudit`. Réseau trophique, réglages,
  modération et connexions G&L ne sont pas journalisés.
- Marque écrite en dur dans du texte visible, contre la convention de `CLAUDE.md` :
  - « Ouvrir la console ForetMap » (`PlanPlaceSheet.jsx:282`) ;
  - « Plan Lyautey » et « Plan personnels — Lyautey » (`src/plan/utils/planVariants.js:23,50`) ;
  - « Quitter ForetMap proprement » (`src/constants/help.js:26`) ;
  - « Médiathèque ForetMap » (`media-library-views.jsx:63,67,79`) ;
  - « Liaison ForetMap » et « Compte ForetMap » (`GLForetmapLinkPanel.jsx`) ;
  - `GLPlayerJournalView.jsx:51`.

  `tests/brand.test.js` ne balaie pas `src/` : aucune garde automatique.

**Vérifié et écarté** :

- injection HTML : tout passe par DOMPurify ou est échappé ;
- `target=_blank` : tous les liens ont un `rel` ;
- SQL : aucune valeur utilisateur interpolée ;
- `res` jamais envoyé deux fois ;
- isolement produit : il tient en HTTP comme en socket ;
- `exhaustive-deps` : les 22 avertissements ont été relus, aucun ne cache un bug ;
- trois fausses alertes : la purge 401 d'`apiGL`, `hasQcmAnswerFeedback`, et les avertissements
  de la médiathèque ForêtMap.

---

## 3. Ce qui peut passer dans `src/shared/` sans aucun changement de comportement

Définition retenue : **déplacement pur et réécriture des imports**. Pas de renommage d'export, pas
d'injection, pas de changement de CSS. Un module n'est promu que si **toute sa fermeture
d'imports** est déjà dans shared ou externe : la règle ESLint d'étanchéité de `src/shared/` le
garantit.

### 3.1 Lots classés du meilleur au moins bon rapport gain / risque

| Lot | Contenu                                                                                                                                                                                                                                                                                    | Imports à réécrire                             | Entrées de baseline résorbées                  | Pièges                                                                                                                                                                                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **Supprimer le shim `src/components/DialogShell.jsx`** (1 ligne) au profit de `shared/components/DialogShell.jsx`                                                                                                                                                                          | 32 (24 FM, 8 G&L)                              | 8                                              | aucun test ne le cite                                                                                                                                                                                                                                                                                                                                                   |
| R2  | **`components/ErrorBoundary.jsx` → `shared/components/`** (44 l., fermeture vide)                                                                                                                                                                                                          | 5 entrées (fm, gl, plan, staff, enov) + 1 test | 1, et coupe le lien Plan/Staff/Enov → ForêtMap | régénérer `tests/fixtures/inline-style-baseline.json` (indexé par chemin). Il est stylé `.btn-primary`, classe absente de G&L et du Plan (voir §5)                                                                                                                                                                                                                      |
| R3  | **Temps réel** : `realtimeRefreshDelay`, `realtimeAuthRejection`, `socketIoClientOptions` → `shared/realtime/`                                                                                                                                                                             | 10                                             | 7                                              | 4 `vi.mock` à faire suivre                                                                                                                                                                                                                                                                                                                                              |
| R4  | **Auto-liens G&L** : `utils/glGlossaryAutolink.js`, `utils/glLoreGlossaryAutolink.js` → **`src/gl/utils/`** (propres à G&L)                                                                                                                                                                | 9 + 4 tests (dont des imports par chemin)      | 9                                              | commentaire `lib/shared/termAutolinkCore.js:13` à mettre à jour                                                                                                                                                                                                                                                                                                         |
| R5  | **Supprimer le shim `components/MediaLibraryMenu.jsx`**                                                                                                                                                                                                                                    | 9 + 5 tests                                    | 6                                              | 4 `vi.mock`                                                                                                                                                                                                                                                                                                                                                             |
| R6  | **Shims morts**, importés par des tests seulement : `utils/mapWheelZoom`, `utils/forumHelpers`, `utils/glTermAutolink`, `components/rewards/rewardsUi`, `RewardCelebration`. Shims encore vivants mais triviaux : `attachment-images-picker`, `hooks/useGeolocation`, `utils/zoneGeometry` | tests                                          | —                                              | —                                                                                                                                                                                                                                                                                                                                                                       |
| R7  | **Typographie de carte** : `mapOverlayTypography`, `useMapOverlayTextSizePreference` (+ `mapOverlayTextSizePreference`), `useIsCoarsePointer`                                                                                                                                              | 7                                              | 3                                              | `tests/map-overlay-typography.test.js` importe par chemin. `NavPoles.jsx:31` et `usePctMapViewport.js:621` refont la requête de `useIsCoarsePointer`                                                                                                                                                                                                                    |
| R8  | **`utils/appPublicSettings.js`** : rapatrier d'abord `DEFAULT_VISIT_MASCOT_ALLOWED_IDS` (un `[]` de `constants/app-runtime.js:113`, que ce module est seul à lire), puis déplacer. `app-runtime.js` reste côté ForêtMap.                                                                   | 2                                              | 1                                              | commentaire `lib/publicSettingsScope.js:19`                                                                                                                                                                                                                                                                                                                             |
| R9  | **Auth partagée avec le Plan** : `components/auth/TotpChallenge.jsx` (428 l., fermeture `react` seul) ; `components/auth/startGoogleAuth.js`, dont on repointe l'import `withAppBase` de `services/api.js` (réexportation) vers `shared/appBase.js`, puis on déplace                       | ≥ 5                                            | —                                              | 4 `vi.mock` sur `startGoogleAuth`                                                                                                                                                                                                                                                                                                                                       |
| R10 | **Extraire `purgeCachedPlanApi` et `PLAN_CACHED_API_PATHS`** de `utils/localDataCleanup.js:109-114`, `:178-200` vers `shared/pwa/`, en gardant une réexportation. Le Plan cesse alors de traîner 12 modules de files hors ligne ForêtMap.                                                  | 1                                              | —                                              | gain réel sur le bundle **à mesurer** (rollup élimine peut-être déjà ces imports). Liste recopiée de `scripts/build-pwa.js:144,175`                                                                                                                                                                                                                                     |
| R11 | **Texte riche** : `MarkdownTextarea` + `RichTextEditor` + `richTextFormatting` → `shared/richtext/` (où vit déjà `richTextCore.js`)                                                                                                                                                        | 18 + 6 tests                                   | 1                                              | leur CSS est dans `src/index.css` (ForêtMap seul) : la descendre dans une feuille shared est un déplacement de CSS, à vérifier visuellement dans G&L                                                                                                                                                                                                                    |
| R12 | **`FoodWebGraph`** et sa famille (11 fichiers, 3 488 l.) → `shared/food-web/`                                                                                                                                                                                                              | 7 importeurs FM + G&L                          | 1                                              | listes de chemins de `tests/gl-shell-lazy.test.js:31` et `tests/gl-login-entry-lazy.test.js:33` (elles échouent bruyamment, c'est voulu) ; 4 `vi.mock` ; CSS répartie en trois endroits                                                                                                                                                                                 |
| R13 | **Lot mascotte** (16 modules, ≈ 2 140 l., 15 entrées) : `visitMascotState`, `mapViewMascotMotion`, `visitMascotCatalog`, `mascotBehaviorEngine`, `useMascotTransientState`, `VisitMapMascotRenderer` (+ Rive, Spritesheet, SpriteCut…)                                                     | ≈ 50                                           | 15                                             | **trois pièges** : `scripts/sync-visit-pack-server-lib.js` (miroir plat `lib/visit-pack/`) ; repli runtime `lib/visitMascotRegistry.js:45` vers `../src/utils/visitMascotCatalog.js` ; **`scripts/auto-deploy-cron.sh:591-596` surveille `src/utils/visitMascotState.js` et ne verrait plus rien, sans erreur**. Ne pas renommer `visit*` → `mascot*` dans le même lot. |

Hors lots, **non zéro-changement** : `hooks/useAppVersion.js` fait charger à G&L tout
`services/api.js` (669 l.) pour un `GET /api/version`. Ce module a un effet de bord à l'import :
`configureReachabilityProbe(withAppBase('/api/health'))` (`services/api.js:24`) réécrit la sonde
du `shared/networkStatus.js` qu'utilise aussi G&L. Sans effet visible aujourd'hui (même URL), mais
le couplage est silencieux. La correction (injecter le client HTTP) touche le comportement de
chargement et contredit `PARTAGE_FM_GL.md` §7.4.

### 3.2 Pièges communs à tout déplacement

- **`vi.mock` par chemin** : 23 mocks visent un ancien chemin. Ils doivent suivre, sinon ils
  risquent de ne plus rien intercepter sans échec visible (non vérifié sur la version de Vitest du
  dépôt).
- **`tests/fixtures/inline-style-baseline.json`** est indexé par chemin : il faut le régénérer.
- **La règle d'étanchéité ESLint** (`eslint.config.cjs:281-310`) ne couvre que
  `src/shared/*.{js,jsx}` et `src/shared/*/*.{js,jsx}`. Un module promu à trois niveaux
  (`shared/food-web/graph/…`) échapperait au contrôle : rester à deux niveaux, ou étendre le
  motif.
- **`src/plan`, `src/staff` et `src/enov`** ne figurent pas dans la liste des dossiers produit
  interdits à shared (`eslint.config.cjs:9-18`) : à ajouter (zéro changement, garde
  supplémentaire).
- **Chaque lot** : à la fin, `node scripts/import-boundaries-baseline.js --write` doit seulement
  **retirer** des entrées.

### 3.3 Copies front ↔ serveur à verser dans `scripts/sync-shared-cores.js`

Les 34 paires actuelles sont générées et vérifiées en CI (`--check`). Restent tenues à la main :

| Front                                      | Serveur                              | État                                                            | Action                                   |
| ------------------------------------------ | ------------------------------------ | --------------------------------------------------------------- | ---------------------------------------- |
| `src/gl/utils/glPointInPolygon.js`         | `lib/shared/glPointInPolygon.js`     | identique ; l'en-tête CJS dit « miroir au caractère près »      | **PAIRS** (aucun test de parité)         |
| `src/gl/utils/glMarkerEffects.js`          | `lib/glMarkerEffects.js`             | 5 fonctions identiques                                          | PAIRS                                    |
| `src/utils/foretmapGlossaryAutolink.js`    | `lib/foretmapGlossaryAutolink.js`    | 6 fonctions identiques                                          | PAIRS                                    |
| `src/shared/utils/csvCell.js`              | `lib/shared/csvCell.js`              | identiques (le CJS a `csvCell` en plus) — règle de sécurité AP3 | PAIRS                                    |
| `src/shared/utils/cooldownDuration.js`     | `lib/shared/cooldownDurationCore.js` | identiques aux commentaires près                                | PAIRS                                    |
| `src/utils/pseudoValidation.js`            | `lib/shared/pseudo.js`               | identiques aux commentaires près                                | PAIRS                                    |
| `src/shared/brand/brandThemeCore.js`       | `lib/glBrand.js`                     | un seul écart : G&L met les couleurs en minuscules              | noyau commun avec option, **à vérifier** |
| `parseReactionEmojiList` ×3                | `lib/shared/reactionEmojiCore.js:7`  | la version forum accepte en plus un tableau                     | un noyau, contrat le plus large          |
| `src/shared/ui/LocationLinksFields.jsx:25` | `lib/locationLinks.js:48-63`         | mêmes regex en ligne contre constantes                          | extraire `locationLinksCore`             |

Les copies sous test de parité (`pedagoScales`, `learnerLevel`, `groupNiveauFromName`,
`foodWebTypes`, `biodivPedagoLevel`) sont correctes. Les basculer en PAIRS supprimerait le test au
profit de la génération : c'est optionnel.

---

## 4. Duplication factorisable

### 4.1 Front

| #   | Candidat                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Appelants                                                                                                 | Zéro changement ?                                                                                   | Gain / risque  | Remarque                                                                                                                               |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | **Coque de popover de fiche** `useAnimatedDialog` : fermeture animée, `useDialogA11y`, blocage du défilement, nettoyage                                                                                                                                                                                                                                                                                                                                                                                                                                                | `GlossaryPopover`, `GLGlossaryPopover`, `GLSpellPopover`, `GLSpellCastResultPopover`                      | oui                                                                                                 | élevé / faible | 4 appelants, 5 tests UI. Recommandé en septembre, pas fait. Corrige B17 au passage si l'on prend la version FM                         |
| E2  | **Fabrique de rendus d'auto-liens** (3 copies quasi identiques)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `foretmapGlossaryAutolink`, `glGlossaryAutolink`, `glLoreGlossaryAutolink`                                | oui                                                                                                 | moyen / faible | à faire après R4                                                                                                                       |
| E3  | **Index d'auto-liens mis en cache**, avec déduplication des requêtes en vol                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 3 appelants                                                                                               | non (G&L gagne la déduplication)                                                                    | moyen / faible | —                                                                                                                                      |
| E4  | **Hook `useAutoSavedAdminDocument`** pour les panneaux d'aide et d'introduction                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `ForetMapHelpContentAdminPanel`, `HelpNarratorAdminPanel`, `GLHelpContentAdminPanel`, `GLIntroAdminPanel` | presque (FM : la réinitialisation n'incrémente pas `loadRevision`, `:126-128`, d'où un PUT inutile) | moyen / faible | —                                                                                                                                      |
| E5  | **Feuilles CSS communes des trois `main.jsx` du Plan** (18 imports identiques)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | plan, staff, enov                                                                                         | oui                                                                                                 | faible / nul   | Une amorce d'entrée **commune à tous les produits** est déconseillée : il faudrait un drapeau par produit                              |
| E6  | **Éditeur d'article de carnet** (pendant de `shared/journal/JournalArticleReadCard`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `UserJournalArticleCard` ↔ `GLPlayerJournalArticleCard` (ratio 0,65)                                      | non                                                                                                 | moyen / moyen  | 2 appelants seulement (hors grille stricte). Apporterait à G&L `AutoSaveStatus`/`aria-live` et l'accès clavier à « Ajouter une image » |
| E7  | **Formulaire d'éditeur de quiz** : `fmQuizEditorForm` ↔ `glQcmEditorForm` ↔ `glQcmLoreEditorForm` (ratio 0,87)                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 3                                                                                                         | non : G&L a E13/E36 (photo), FM non                                                                 | moyen / moyen  | décider d'abord du point « photo du quiz FM » (§2, à arbitrer)                                                                         |
| E8  | **Petites fonctions identiques** :<br>• `estimateDataUrlBytes` (`GLProfileAvatar.jsx:7`, `studentProfileFields.js:11`)<br>• `canUseClipboard` (`glContentLibraryDisplay.js:15`, `media-library-views.jsx:7`)<br>• `normalizeHexInput` (`ForetBrandEditor.jsx:20`, `GLBrandColorEditor.jsx:12`)<br>• `isLoreQcmCode` ×3 (`GLQcmModal.jsx:15`, `GLQcmPopover.jsx:18`, `QcmPreviewModal.jsx:6`)<br>• `styleObjectToString` (`GLRichTextEditor.jsx:72`, `shared/platform/markdown.js:171`)<br>• `isValidHexColor` (réutiliser l'export de `glMarkerBackgroundsCore.js:24`) | 2–3 chacune                                                                                               | oui                                                                                                 | faible / nul   | —                                                                                                                                      |
| E9  | **Lecture du retour OAuth dans l'adresse** : base64url en 5 copies, fragment en 3 (`useOauthRedirectSession`, `AppGL.jsx:111`, `staffSession.js`) → `shared/platform/oauthHash.js`                                                                                                                                                                                                                                                                                                                                                                                     | FM, G&L, Plan                                                                                             | oui à contrat égal ; **corriger B7 en même temps** change l'affichage des accents (souhaité)        | moyen / faible | Les deux `decodeBase64UrlJson` n'ont pas le même contrat : FM lève une erreur, G&L renvoie `null`. Prérequis du lot 10 (OAuth partagé) |

**Homonymes à ne pas fusionner aveuglément** : `clampPct` (4 contrats, dont un qui renvoie
`null`), `plural`/`pluriel` (5 signatures, dont une qui gère les négatifs), `clamp` (dans
`glDicePopoverPosition.js:3`, c'est `min` qui l'emporte si `min > max`), `isOfflineError` (2),
`formatDate` (7 variantes, plus 84 `toLocale*String('fr-FR')` en ligne), `normalizeSearchText`
(deux normalisations différentes dans shared même : `search/placeSearch.js:44` et
`media/mediaLibraryView.js:18`). Un `pluralFr` et un module de dates français **uniques** sont
souhaitables, mais ce sont des changements de comportement fins : un lot à part, avec tests.

### 4.2 Backend

| #   | Candidat                                                                                                                                                                                                                                                                                                             | Zéro changement ?                         | Tests existants                                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------- |
| F1  | **Noyau pur du carnet** : `lib/fmUserJournal.js:46-115` ↔ `lib/glPlayerJournal.js:34-100`, identiques sauf `parseEmbedAttrs`. Stockage paramétré par tables, colonne propriétaire et regex ; on y ajoute `parseArticleId`, `parsePinned`, `normalizeImportTitle`. Grain : des fonctions, pas une fabrique de routes. | oui                                       | `fm-user-journal-lib`, `gl-player-journal-lib`, `user-journal`, `gl-player-journal` |
| F2  | **Lecture d'archive de pack** : `readGlArchiveBufferFromRequest` (`routes/gl/mascots.js:70`) = `readVisitArchiveBufferFromRequest` (`routes/visit/mascot.js:279`) → `lib/mascotPackArchive.js`                                                                                                                       | oui                                       | tests mascotte                                                                      |
| F3  | **Chargeurs paresseux** : `getSharp()` ×4 (`imageMetadata:57`, `imageThumb:20`, `glBrandImages:42`, `visitMascotPackThumbnail:50`), `getAdmZip()` ×3                                                                                                                                                                 | oui                                       | —                                                                                   |
| F4  | **Lecture des cookies** (4 implémentations). `routes/auth.js:136` et `routes/gl/auth.js:180` n'entourent pas `decodeURIComponent` d'un `try` : un cookie mal encodé donne un 500, à vérifier                                                                                                                         | non, si l'on garde le `try` (souhaitable) | —                                                                                   |
| F5  | **Signalement de commentaire** : même SQL (`routes/context-comments.js:600-618` ↔ `routes/gl/context-comments.js:302-313`) ; `getActor` G&L (`:93`) équivaut à `participationGuards.getActor`                                                                                                                        | oui                                       | `context-comments`, `gl-context-comments`                                           |
| F6  | **Doublons internes** : `currentLocalDateOnly` (exportée par `lib/taskRouteHelpers.js:452`, recopiée dans `routes/tasks/extras.js:28` et `routes/task-projects.js:657`) ; `normalizeHeaderKey` = `normalizeImportHeader` ; `placeholders` ×5 ; `resolveLoreSettings` ×3 (à vérifier)                                 | oui                                       | —                                                                                   |
| F7  | **Identifiants entiers** : `parseGlId`, `toPositiveInt`, `parsePositiveInt` (`gbifMatch`) → un `parsePositiveId`. **Piège** : quatre `parsePositiveInt` ont des contrats différents, ne pas les fusionner                                                                                                            | oui pour les trois cités                  | —                                                                                   |
| F8  | **Caches versionnés** : un seul helper « version relevée avant la requête » pour `rbac`, `groupScope`, `mapAccess`, `writeVersionCache` (corrige B5)                                                                                                                                                                 | non (c'est le correctif)                  | `rbac`, `settings-store`                                                            |
| F9  | **Mise à jour d'avatar** : `lib/profileUpdate.js` et sa copie en ligne ×2 dans `routes/gl/auth.js` (corrige B12 si l'on prend l'ordre G&L)                                                                                                                                                                           | non                                       | profils                                                                             |
| F10 | **`csvCell`** : remplacer les copies de `lib/glTenirExports.js`, `lib/importRows.js`, `lib/mcp/tools/data.js` et l'`escapeCsv` de `routes/gl/admin.js` par `lib/shared/csvCell.js` (corrige B14)                                                                                                                     | non (c'est le correctif)                  | `csv-cell`                                                                          |

**Pas « zéro changement », à décider** : réunir l'échange OAuth Google (désormais en **deux**
copies : `lib/googleOAuthShared.js` et `lib/auth/googleAuthService.js`) changerait les codes
d'erreur G&L. Le CRUD des liens d'apprentissage G&L pourrait passer par
`lib/pedago/learningLinks.js`, mais seulement après arbitrage d'un point : l'import QCM G&L purge
les liens `origin='import'` (`lib/glQcmImport.js:523-567`), alors que ForêtMap ne purge que
`origin='keyword'`. Des liens de glossaire repris par migration (145, 186) pourraient sauter :
**à vérifier en base**.

---

## 5. Ce qu'une surface possède et qui servirait aux autres

« **P** » = promouvoir dans `src/shared/` (zéro changement). « **A** » = adopter dans une autre
surface (changement visible, à décider). La plupart des éléments demandent P puis A.

| #   | Élément                                                                                                                                                                                                                                                                  | Origine                                                                                                                      | Bénéficiaires                                                                                                                  | État actuel                                                                                                          | Type, effort     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ---------------- |
| O1  | **Enregistrement du service worker**                                                                                                                                                                                                                                     | `src/main.jsx:44` + `shared/pwa/registerServiceWorker.js`                                                                    | G&L, Plan, Staff, Enov                                                                                                         | service worker et manifest générés par produit, jamais enregistrés (B3)                                              | A, M             |
| O2  | **Reprise des imports paresseux** `importerAvecReprise` (2 essais, délai ≤ 20 s)                                                                                                                                                                                         | `src/gl/utils/lazyAvecReprise.jsx:34`                                                                                        | ForêtMap (`shared/lazyScreen.jsx` ne réessaie jamais), Plan                                                                    | G&L seul                                                                                                             | P puis A, S      |
| O3  | **Retrait de « [requête …] » des messages d'erreur**                                                                                                                                                                                                                     | `src/gl/utils/glErreurTexte.js` ; le format vient de `shared/apiTransport.js:269`                                            | ForêtMap, Plan (affichent l'identifiant brut)                                                                                  | G&L seul — le parseur devrait vivre à côté de son producteur                                                         | P + A, S         |
| O4  | **Point dans un polygone** (« dans quelle zone suis-je ? »)                                                                                                                                                                                                              | `src/gl/utils/glPointInPolygon.js`                                                                                           | ForêtMap, Plan, Visite (position)                                                                                              | copie serveur tenue à la main (§3.3)                                                                                 | P, S             |
| O5  | **Fusion de thème (emplacements, thème de chapitre) dans `useBrandTheme`**                                                                                                                                                                                               | `src/gl/hooks/useGLBrandTheme.js:104-154`, qui réécrit l'injection des polices et du favicon de `shared/brand/useBrandTheme` | G&L (dédoublonnage), Plan                                                                                                      | deux implémentations                                                                                                 | P, S             |
| O6  | **Recherche classée, chips, « Y aller »**                                                                                                                                                                                                                                | `shared/search/`, `shared/map-discover/` (Plan, Visite)                                                                      | carte de travail ForêtMap (garde `utils/mapLocationFilters.js`, sans classement, alias ni synonymes)                           | partiel                                                                                                              | A, M             |
| O7  | **Presse-papiers avec repli** `copyTextToClipboard` et **`CopyDeepLinkButton`**                                                                                                                                                                                          | `shared/platform/clipboardText.js`, `shared/components/CopyDeepLinkButton.jsx`                                               | 13 appels directs (4 G&L, 9 FM) ; fiche de lieu du Plan, qui affiche « Lien direct : URL » en texte (`PlanPlaceSheet.jsx:259`) | partiel                                                                                                              | A, S             |
| O8  | **`HelpDock`** (bouton, modale, pulsation, visite guidée, variante par rôle)                                                                                                                                                                                             | `shared/help/HelpDock.jsx` (issu de G&L)                                                                                     | ForêtMap (`HelpPanel` suit le même modèle) — porter « Ne plus afficher » et les métriques                                      | G&L seul                                                                                                             | A, M             |
| O9  | **`AdminSection`** (accordéon mémorisé, `forceOpen` pendant une recherche)                                                                                                                                                                                               | `shared/components/AdminSection.jsx`                                                                                         | 9 panneaux G&L + `QcmCatalogPanel` (`.gl-admin-section` en dur)                                                                | il faut d'abord descendre `.plant-more` de `src/index.css` vers une feuille partagée (G&L ne charge pas `index.css`) | P (CSS) + A, S+M |
| O10 | **`ImportPanel`** (modèle, simulation, rapport)                                                                                                                                                                                                                          | `shared/components/ImportPanel.jsx`                                                                                          | `GLPlayersImportPanel` (réimplémentation)                                                                                      | FM seul                                                                                                              | A, M             |
| O11 | **Cadre d'image et visionneuse**                                                                                                                                                                                                                                         | `shared/image-frame/ImageFrameEditor.jsx` (préfixe `gl` encore dans le noyau), `ImageLightbox`                               | Plan (photo d'un lieu sans visionneuse), ForêtMap                                                                              | promu, seul G&L l'utilise                                                                                            | A, M             |
| O12 | **Habillage neutre de la fiche d'erreur racine**                                                                                                                                                                                                                         | `ErrorBoundary` (stylé `.btn-primary`, classe ForêtMap)                                                                      | G&L, Plan, Staff, Enov (bouton non stylé)                                                                                      | à traiter avec R2 en passant par `shared-controls.css`                                                               | A, S             |
| O13 | **Garde-fous serveur ForêtMap → G&L** : recherche de glossaire insensible aux accents (`lib/glossarySearch.js:19` ; G&L fait un `includes`, `routes/gl/glossary.js:103`) ; avertissement « question inactive » sur un lien bloquant (`routes/learning-links.js:105-112`) | ForêtMap                                                                                                                     | G&L                                                                                                                            | FM seul                                                                                                              | A, S             |
| O14 | **Garde-fous serveur G&L → ForêtMap** : normalisation serveur du thème (`lib/glBrand.js:112` ; `ui.foret.brand` est stocké en JSON brut) ; URL signées des médias de carnet                                                                                              | G&L                                                                                                                          | ForêtMap                                                                                                                       | G&L seul                                                                                                             | A, M             |

**Gains rapides divers** :

- `useGlCompactNav` → `useMediaQuery(MEDIA.phone)` (même valeur) ;
- un générateur de QR commun (3 implémentations) ;
- `scheduleIdle(fn)` partagé (`src/App.jsx:72`, `src/gl/AppGL.jsx:41`) ;
- `mapWithConcurrency` côté front (`runPool` ×2, contrats différents ; le serveur a déjà
  `lib/shared/mapWithConcurrency.js`).

**À ne pas promouvoir** (axe C de `PARTAGE_FM_GL.md`, ou un seul appelant réel) :

- `glSocketClient` refcompté : ForêtMap n'a qu'un consommateur ;
- les icônes partagées côté G&L : G&L a choisi des icônes peintes ;
- les schémas de pack mascotte ;
- les panneaux de liens d'apprentissage ;
- les récompenses ;
- le cycle QCM, à différer ;
- les deux écrans de réglage du verrou, tant que B6 n'est pas corrigé ;
- les moteurs Fresque (FM) et Trame (G&L), même exercice mais deux modèles : chantier à cadrer,
  pas un déplacement.

---

## 6. Suivi de `AUDIT_CONVERGENCE_APPS_2026-09.md`

- **Traité depuis septembre** :
  - retour Android dans G&L (`useDialogA11y`, `useOverlayHistoryBack`) ;
  - dialogues applicatifs ;
  - noyau du centre de notifications (composant volontairement non partagé) ;
  - gestes de carte unifiés (`usePctMapViewport`, 4 surfaces), transformation et cadrage de la
    Visite absorbés ;
  - géolocalisation ; caches versionnés (`writeVersionCache`) ; registre de réglages
    (`settingsStore`, validation G&L déclarative) ;
  - thème de marque ForêtMap et Plan ; `MapActionButton`, `DataList`, `Button` ;
  - jetons d'espacement, d'encres, de typographie et de couleur ;
  - `BottomSheet` et `useCompactPanelState` ; fixtures de test ForêtMap ;
  - garde d'accès, compteur d'usage, registre de produits, `logAudit` dans `lib/auditLog.js` ;
  - forum sur `forumCore` ; recherche, guidage et parcours dans la Visite ;
  - transport injecté dans `QcmPreviewModal` et `MascotPackArchiveImportDialog` ;
  - `markdown`, `apiTransport`, `useDialogA11y`, `image`, `browserStorage`, `glImageFrame`,
    `glMascot*` promus ;
  - **noyaux ESM/CJS générés** (34 paires) ; garde-fou ESLint passé en erreur.
- **Partiel** :
  - dock d'aide (absent de ForêtMap) ;
  - primitives `GLField`, `GLSurface`, `GLBadge` ;
  - navigation mobile (patron repris, code distinct) ;
  - cadre d'image (promu, préfixe `gl`, un seul consommateur) ;
  - recherche (absente de la carte de travail) ;
  - couches de carte (G&L n'utilise que les gestes) ;
  - shims `DialogShell` et `MediaLibraryMenu`.
- **Ouvert** :
  - `AdminSection` côté G&L ;
  - service worker de G&L et du Plan (**non enregistrés**, B3) ;
  - coque de popover commune (E1) ;
  - auto-liens G&L rangés dans `src/utils/` (R4) ;
  - `ErrorBoundary` et les modules « partagés de fait » (§3) ;
  - garde d'accès de la Visite invitée ;
  - points de bascule G&L (21 occurrences de `640px`) ;
  - `PctPathsLayer` (lot 10) ;
  - désencombrement des plateaux G&L (lot 5) ;
  - gestionnaire d'erreurs central sans `recordRouteError()` (`server.js:771`) ;
  - G&L qui écrit encore dans `app_settings` (`routes/gl/admin.js:1241`).

---

## 7. Plan proposé

Ordre : **les bugs d'abord**, car plusieurs se corrigent en reprenant la version jumelle. Ensuite
les déplacements purs, en petits lots (une PR = un lot de la §3.1, avec ses tests et la baseline
réécrite). Enfin les extractions et les adoptions, qui demandent une décision.

1. **Lot sécurité (B1, B2, B5, B14, B15)** : reprendre les versions ForêtMap (ou `settingsStore`
   pour B5), avec un test par constat. Arbitrer en parallèle le second facteur via G&L.
2. **Lot bugs front (B4, B6, B7, B8, B9, B10, B13, B18)** : chacun est local. B6 prend
   `clampInt` de G&L ; B7 se règle avec E9.
3. **Lot jumeaux serveur (B11, B12, B19, B20, B21)**.
4. **Déplacements purs R1 → R13**, dans l'ordre du tableau. R13 (mascotte) en dernier, avec une
   mise à jour explicite de `scripts/auto-deploy-cron.sh` et de `lib/visitMascotRegistry.js`.
   Étendre la règle d'étanchéité à `plan`/`staff`/`enov` dès R2.
5. **PAIRS** (§3.3) : un lot, avec le test `tests/shared-cores-sync.test.js` déjà en place.
6. **Extractions E1, E2, E8, E9, F1–F7**.
7. **Adoptions O1–O14** : chacune est une décision produit, avec mise à jour de `docs/reference/`
   quand elle est visible des utilisateurs.

Chaque lot de déplacement se vérifie par : `npm run lint` (baseline des frontières en baisse
seulement), `npm run test:ui`, `npm test`, `npm run build`, et les tests `*-lazy` (listes de
chemins).

---

## 8. Suivi du chantier (24 décembre 2026)

| Étape          | Constats                                                                                                                | Statut                                      |
| -------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Première salve | B1 à B14, B17, B18, O1 ; temps réel, auto-liens G&L et premières paires générées                                        | Traité — PR #885, #887 à #896, #898 et #899 |
| Vague A        | B19 à B21, E9, F1 à F7, § 3.3 (paires), marque en dur ; échéances comparées à `NOW()`, trouvées en chemin               | Traité — PR #910, v1.289.5                  |
| Vague B        | B15, B16, E1 à E4, E8, R1, R2, R5 à R13, O12                                                                            | Traité — PR #911, v1.289.6                  |
| Vague C        | O2, O3, O5 à O11, O13 ; Google dans G&L, journal d'audit G&L, photos des questions de quiz, liens effacés par un import | Traité — PR #912, v1.289.7                  |

**Arbitrages d'Oliv (23/12)** : l'entrée des MJ dans G&L reste sans second facteur, et la documentation le dit ; Google dans
G&L suit le réglage de ForêtMap.

**Laissés hors plan** :

- E5 (feuilles CSS des trois plans), E6 (éditeur d'article de carnet), E7 (formulaires d'éditeur de quiz) ;
- O4 (« dans quelle zone suis-je ? ») et O14 (normalisation serveur du thème ForêtMap) ;
- un `pluralFr` et un module de dates uniques (§ 4.1) : changements de comportement fins, à faire à part ;
- la réunion des deux échanges OAuth Google et du CRUD des liens d'apprentissage (§ 4.2), qui demandent une décision.

Les défauts trouvés pendant le chantier et non corrigés sont dans
[`docs/prompts/audit-shared-suite/ETAT.md`](prompts/audit-shared-suite/ETAT.md).
