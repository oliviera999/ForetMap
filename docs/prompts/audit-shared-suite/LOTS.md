# Fiches de lot

Chaque section est une fiche. L'orchestrateur transmet à la session de lot `REGLES_COMMUNES.md`, sa fiche et la liste
des fichiers que les autres lots de la vague modifient. Les numéros (B…, R…, E…, F…, O…) renvoient à
[`docs/AUDIT_SHARED_REFACTO_BUGS_2026-12-20.md`](../../AUDIT_SHARED_REFACTO_BUGS_2026-12-20.md). Les lignes citées
datent du 20/12 : relis le code avant de t'y fier.

---

## Vague A : tout de suite (aucun fichier du chantier G&L « pages »)

### `a-tests-base` : tests indépendants de l'état de la base

- **Constat.** Sur une base de test réutilisée (plus de 200 tâches), neuf tests de tâches et de référents échouent.
  La liste `GET /api/tasks` a 200 éléments par défaut (`routes/tasks.js:50-52`) : la tâche créée par le test n'y
  figure pas. Tests touchés :
  - `tests/api.test.js` (vers la l. 1099) ;
  - `tests/audit-fm-lot5-visibilite.test.js` ;
  - `tests/mcp-domain-tasks.test.js` (`overdue`) ;
  - `tests/security-access-controls.test.js` ;
  - `tests/student-referents-visibility.test.js` ;
  - `tests/tasks-group-visibility.test.js`.

  Autre test touché : `tests/gl-brand-images.test.js:157` (« une image douce de 2 400 px ») renvoie `existante` au
  lieu de `creee` quand un fichier d'un lancement précédent reste sur le disque.

- **À faire.** Rendre ces tests indépendants de l'état laissé par d'autres : filtrer par carte ou par identifiant,
  paginer, nettoyer ce qu'ils créent, nommer leurs fichiers de façon unique. **Ne pas** changer la limite de la
  route.
- **Preuve.** Les faire échouer sur une base gonflée (insère 300 tâches), puis passer.

### `a-identite` : une seule identité de compte côté front

- **Constat.**
  - `src/utils/sessionAccountIdentity.js` (PR #890) et `currentAccountKey`, avec son abonnement à
    `foretmap_session_changed`, dans `src/hooks/usePlaceMessagesInbox.js` (PR #888) font la même chose.
  - Le décodeur base64url de `src/utils/ltiArrivee.js` double celui de `src/shared/platform/base64UrlJson.js`.
  - La lecture du retour OAuth dans le fragment existe en trois copies (E9) :
    - `src/hooks/useOauthRedirectSession.js` ;
    - `src/plan/staffSession.js` ;
    - `src/gl/AppGL.jsx:111` : **pas dans ce lot**, c'est la vague B.
- **À faire.** Un seul utilitaire d'identité et un seul abonnement. `ltiArrivee` passe par le décodeur partagé. Un
  module `src/shared/platform/oauthHash.js` sert ForêtMap et le Plan, chaque appelant gardant son contrat d'erreur.
  Aucun changement de comportement.

### `a-serveur` : bugs serveur restants

- **Constats.**
  - **B19** : « Recommencer » une fresque deux fois en même temps donne un 500 (`ER_DUP_ENTRY` non rattrapé,
    `affectedRows` non vérifié, `lib/fresqueBoards.js:447-464`). Le diff du journal de gestes est calculé avant
    `claimEditRevision` (`:376-445`).
  - **B21 / P10** : `lib/lti/oidc.js` (`rememberNonce`) écrit en UTC mais purge avec `NOW()`. Il faut
    `UTC_TIMESTAMP()`.
  - **B21** : le `Set` `classesPurgees` de `lib/glMarket.js:34-63` n'est jamais vidé. Une classe qui sort de
    « Tenir » puis y revient n'est plus purgée.
  - **F4** : `decodeURIComponent` sans `try` dans la lecture des cookies (`routes/auth.js:136`,
    `routes/gl/auth.js:180`). Un cookie mal encodé donne probablement un 500 : à confirmer.
- **Hors lot.** `requireBuildiotAuth` ignore `passwordMustReset` : n'y touche pas tant que la PR #861 (buildiot) est
  ouverte, et signale-le.

### `a-front` : bugs front restants (ForêtMap, Plan, Staff, Enov)

- **Constats.**
  - **B20.**
    - `src/staff/main.jsx:42-45` appelle `sessionStorage.setItem` sans `try` au chargement : page blanche si le
      stockage est bloqué.
    - `src/plan/StaffMfaGate.jsx:10` fait un `fetch` sans `withAppBase`. Même défaut pour `labelLogo.url` dans
      `src/plan/utils/planVariants.js`.
    - `src/enov/print/EnovPrintPage.jsx:410-418` retire une carte en erreur sans le dire.
  - **B21.**
    - `src/shared/components/AppDialogsProvider.jsx:127-142` fait des effets de bord dans une fonction de mise à jour
      `setState`.
    - `key={queueRef.current.length}` (`:164`) remonte un prompt ouvert, qui perd sa saisie.
    - `src/shared/hooks/useLearningGatingSummary.js` n'a pas de garde de réponse périmée.
    - `src/hooks/useQuizSession.js` n'a pas de `catch` sur la remédiation.
  - **Rapport du lot service worker (#894)** : la déconnexion Staff ne purge que la charge du plan, pas les photos
    `/uploads/`. Reprendre la purge de `src/shared/pwa/swCachePurge.js`.

### `a-marque` : marque jamais en dur (ForêtMap et Plan)

- **Constat.** Des noms de logiciel et d'établissement sont écrits en dur dans du texte visible, ce qui viole
  `CLAUDE.md` :
  - « Ouvrir la console ForetMap » (`src/plan/components/PlanPlaceSheet.jsx`) ;
  - « Plan Lyautey » et « Plan personnels — Lyautey » (`src/plan/utils/planVariants.js:23,50`) ;
  - « Quitter ForetMap proprement » (`src/constants/help.js:26`) ;
  - « Médiathèque ForetMap » (`src/components/media-library-views.jsx:63,67,79`) ;
  - les messages OAuth de `src/utils/appShellHelpers.js:19-40` ;
  - les onglets « Plan Lyautey » et « Marque ForetMap » des réglages ;
  - des libellés Moodle.

  `tests/brand.test.js` ne balaie pas `src/`.

- **À faire.** Passer par `src/shared/brand/brandNames.js` côté front et par `lib/brand.js` côté serveur. Étendre
  `tests/brand.test.js` à `src/**` hors `src/gl/**`, avec une liste d'exceptions justifiées. **Ne renomme aucun
  identifiant technique homonyme** (id produit, `X-Foretmap-Product`, `FORETMAP_*`). Les chaînes G&L sont pour la
  vague B.

### `a-paires` : noyaux front ↔ serveur générés

- **Recalé (23/12)** : le chantier G&L « pages » a ajouté des paires à `scripts/sync-shared-cores.js` (`glRecitCore`,
  `glPagePhrasesCore`, `glPagePalissementCore`, `glPrologueCore`). Pars de l'état actuel du script et ne touche pas à ces
  paires.

- **Constat (§3.3).** Ces copies sont encore tenues à la main, hors `scripts/sync-shared-cores.js` :
  - `csvCell` : `src/shared/utils/csvCell.js` ↔ `lib/shared/csvCell.js`. Le CJS a `csvCell` en plus : porte-le dans
    la source ESM.
  - `foretmapGlossaryAutolink`.
  - `parseReactionEmojiList`, en trois copies : un seul noyau, le contrat le plus large.
  - `locationLinksCore` (`src/shared/ui/LocationLinksFields.jsx:25` ↔ `lib/locationLinks.js:48-63`).
  - `presenceCore` et `placeStatus`.
  - `brandThemeCore` ↔ `lib/glBrand.js`, qui met les couleurs en minuscules : vérifie, puis unifie avec une option.
- **À faire.** Les verser dans PAIRS, en vérifiant par script l'équivalence de l'ancien et du nouveau CJS (exports,
  constantes, sorties sur un jeu d'entrées). Mettre à jour l'inventaire de `tests/shared-cores-sync.test.js`.

### `a-factorisation` : factorisation serveur sans changement de comportement

- **Constats (§4.2).**
  - **F1** : le noyau pur du carnet, `lib/fmUserJournal.js:46-115` ↔ `lib/glPlayerJournal.js:34-100`, identiques
    sauf `parseEmbedAttrs`.
  - **F2** : la lecture d'archive de pack mascotte, `routes/gl/mascots.js:70` = `routes/visit/mascot.js:279`.
  - **F3** : `getSharp()` en quatre copies, `getAdmZip()` en trois.
  - **F5** : le SQL de signalement de commentaire (`routes/context-comments.js:600-618` ↔
    `routes/gl/context-comments.js:302-313`) et `getActor`.
  - **F6** : `currentLocalDateOnly` en trois endroits, `normalizeHeaderKey` = `normalizeImportHeader`,
    `placeholders` en cinq copies.
  - **F7** : `parseGlId`, `toPositiveInt` et `parsePositiveInt` (`gbifMatch`) → `parsePositiveId`. **Piège** : quatre
    `parsePositiveInt` ont des contrats différents, ne les fusionne pas.
- **À faire.** Même SQL, mêmes codes HTTP, mêmes messages, mêmes journaux. Les tests existants (carnet, mascotte,
  commentaires) passent sans modification d'assertion.

### `a-cliquet` : abaisser le plafond de poids (dernier lot de la vague A)

- **Constat.** La PR #890 a allégé l'écran de connexion ForêtMap : 510,3 Ko pour un plafond de 512. La règle du
  cliquet (en-tête de `scripts/check-bundle-budget.js`) veut que le plafond suive.
- **À faire.** Lancer ce lot **après** que tous les autres lots de la vague A sont dans l'intégration. Mesurer
  (`NODE_ENV=production npm run build`, puis `node scripts/check-bundle-budget.js --report`), puis abaisser
  `BUNDLE_BUDGETS` à la valeur mesurée arrondie au Ko supérieur, pour chaque entrée qui a baissé. Laisser un
  commentaire daté, comme les précédents.

---

## Vague B : après la fusion du chantier G&L « pages » sur `main`

### `b-racine` : redirections, `ErrorBoundary`, étanchéité

- **R1** : supprimer la redirection `src/components/DialogShell.jsx` (32 imports, dont 8 G&L).
- **R5** : supprimer la redirection `src/components/MediaLibraryMenu.jsx` (9 imports et 5 tests, dont 4 `vi.mock`).
- **R6** : redirections vivantes triviales (`attachment-images-picker`, `hooks/useGeolocation`,
  `utils/zoneGeometry`).
- **R2** : `ErrorBoundary` passe dans `src/shared/components/` (5 entrées). Son bouton prend une classe partagée
  (`shared-controls.css`) au lieu de `.btn-primary`, absente de G&L et du Plan : c'est **O12**, un changement visible
  léger à signaler.
- **R8** : `appPublicSettings`, en rapatriant d'abord `DEFAULT_VISIT_MASCOT_ALLOWED_IDS`.
- **R9** : `TotpChallenge` et `startGoogleAuth`, après avoir repointé `withAppBase` vers `shared/appBase.js`.
- **R10** : vérifie d'abord ce que la #894 a déjà fait (`src/shared/pwa/swCachePurge.js`).
- **Étanchéité** : ajouter `src/plan`, `src/staff` et `src/enov` aux dossiers produit interdits à `src/shared/`
  (`eslint.config.cjs:9-18`). La règle ne couvre que deux niveaux sous `src/shared/` : ne range rien plus bas, ou
  étends le motif.

### `b-carte-texte-reseau` : typographie de carte, texte riche, réseau trophique

- **R7** : `mapOverlayTypography`, `useMapOverlayTextSizePreference` (+ `mapOverlayTextSizePreference`),
  `useIsCoarsePointer`.
- **R11** : `MarkdownTextarea`, `RichTextEditor` et `richTextFormatting` vont dans `shared/richtext/`. Leur CSS vit
  dans `src/index.css` : la descendre dans une feuille partagée chargée par G&L, et vérifier visuellement G&L.
- **R12** : la famille `FoodWebGraph` (11 fichiers) va dans `shared/food-web/`. Fais suivre les listes de chemins de
  `tests/gl-shell-lazy.test.js` et `tests/gl-login-entry-lazy.test.js`.

### `b-mascotte` : le lot mascotte (R13)

- 16 modules à déplacer, environ 2 140 lignes. Ne les renomme **pas** de `visit*` en `mascot*` dans ce lot.
- **Trois pièges.**
  - `scripts/sync-visit-pack-server-lib.js` produit le miroir plat `lib/visit-pack/`.
  - `lib/visitMascotRegistry.js:45` se replie à l'exécution sur `../src/utils/visitMascotCatalog.js`.
  - `scripts/auto-deploy-cron.sh:591-596` surveille `src/utils/visitMascotState.js` : après le déplacement, cette
    garde ne verrait plus rien, **sans erreur**. Mets-la à jour et prouve qu'elle déclenche encore.

### `b-popovers-autoliens` : mécanique commune et petites copies

- **E1** : le hook `useAnimatedDialog` (fermeture animée, `useDialogA11y`, blocage du défilement) pour
  `GlossaryPopover`, `GLGlossaryPopover`, `GLSpellPopover` et `GLSpellCastResultPopover`.
  - Reliquats de B17 à reprendre ici : `openFullGlossary` appelle `onOpenFullGlossary(code)` même quand `code` est
    nul.
  - `GLLoreGlossaryPopover` ne bloque pas le défilement.
- **E2** : une fabrique de rendus d'auto-liens pour les trois copies.
- **E3** : un index d'auto-liens mis en cache, avec déduplication des requêtes en vol. G&L y gagne la déduplication,
  qu'il faut signaler.
- **E4** : le hook `useAutoSavedAdminDocument` pour les quatre panneaux d'aide et d'introduction. Corrige au passage le
  `loadRevision` de `ForetMapHelpContentAdminPanel.jsx:126-128`.
- **E8** : les petites fonctions identiques (`estimateDataUrlBytes`, `canUseClipboard`, `normalizeHexInput`,
  `isLoreQcmCode`, `styleObjectToString`, `isValidHexColor`).

### `b-gl-restants` : reliquats G&L

- **B15** : l'import d'archive de pack mascotte G&L (`routes/gl/mascots.js:88-133`) doit passer par
  `writeBufferToDisk`, avec contrôle de signature et d'extension, comme la Visite (`routes/visit/mascot.js:297-310`).
- **B16** : `GLRichTextEditor`.
  - Il lui manque `divBlocksToParagraphs`, `defaultParagraphSeparator` et la restauration du curseur.
  - Valider sans saisie insère un lien `https://` vide.
  - Le libellé est « Delier » : corriger en « Délier ».
  - La version ForêtMap est correcte.
- **Marque en dur côté G&L** : `GLForetmapLinkPanel.jsx` et `GLPlayerJournalView.jsx:51`. Retire aussi l'exception
  de `tests/brand.test.js` posée par `a-marque`.
- **E9, partie G&L** : `src/gl/AppGL.jsx:111` passe par `shared/platform/oauthHash.js`.
- `useGlCompactNav` → `useMediaQuery(MEDIA.phone)` (même valeur).

---

## Vague C : adoptions et arbitrages (les décisions d'Oliv d'abord)

Les lots de la vague C ne partent qu'une fois les réponses d'Oliv reçues (`ORCHESTRATION.md`, section 6). Chaque fiche
dit ce qui change pour l'utilisateur : la doc de `docs/reference/` suit dans le même lot.

### `c-securite-gl` : second facteur et Google dans G&L

- **D3** : le mot de passe enseignant seul ouvre une session MJ ou admin G&L (`routes/gl/auth.js:195-252`), alors que
  `docs/reference/foretmap/double-authentification.md:12` dit l'inverse. Selon la décision d'Oliv : exiger le second
  facteur, ou corriger la doc.
- **D6** : la connexion Google G&L ignore `integration.google.enabled`, et ses domaines autorisés sont en dur
  (`routes/gl/auth.js:169-172`).

### `c-adoptions-fm` : ce que ForêtMap prend aux autres

- **O2** : reprise des imports paresseux (`importerAvecReprise` de G&L) dans `shared/lazyScreen.jsx`.
- **O3** : le parseur `glErreurTexte` va à côté de `shared/apiTransport.js:269`, pour ForêtMap et le Plan.
- **O6** : recherche classée, chips et « Y aller » pour la carte de travail.
- **O7** : `copyTextToClipboard` à la place des 9 appels directs de ForêtMap.
- **O8** : `HelpDock` pour ForêtMap. Porte « Ne plus afficher » et les métriques.

Seuls les éléments choisis par Oliv entrent dans le lot.

### `c-adoptions-gl` : ce que G&L prend aux autres

- **O9** : `AdminSection` dans les 9 panneaux G&L et dans `QcmCatalogPanel`. Il faut d'abord descendre `.plant-more`
  dans une feuille partagée.
- **O10** : `ImportPanel` pour `GLPlayersImportPanel`.
- **O5** : `useGLBrandTheme` fusionne dans `shared/brand/useBrandTheme`.
- **O7** : `copyTextToClipboard` à la place des 4 appels directs de G&L.
- **O13** : recherche de glossaire insensible aux accents (`lib/glossarySearch.js:19`), et avertissement « question
  inactive » sur un lien bloquant (`routes/learning-links.js:105-112`).
- **D8** : journal d'audit G&L pour le réseau trophique, les réglages, la modération et les connexions.

Seuls les éléments choisis par Oliv entrent dans le lot.

### `c-adoptions-plan-donnees` : Plan et données de quiz

- **O11** : cadre d'image et visionneuse pour la photo d'un lieu du Plan.
- **O7** : `CopyDeepLinkButton` dans `PlanPlaceSheet.jsx`, à la place de « Lien direct : URL » en texte.
- **E13 et E36 côté ForêtMap** : vider le crédit et la licence au changement de photo d'une question de quiz, et
  n'accepter que les adresses `https://` ou `/uploads/`, comme G&L (`glQcmEditorForm.js:117-166`).
- **O14** : normalisation serveur du thème ForêtMap (`lib/glBrand.js:112` ; `ui.foret.brand` est stocké en JSON
  brut).
- **D9** : l'import QCM G&L purge les liens `origin='import'` (`lib/glQcmImport.js:523-567`), alors que ForêtMap ne
  purge que `origin='keyword'`. Vérifie d'abord en base (base de test, jamais la prod) si des liens repris par les
  migrations 145 et 186 sautent.

Seuls les éléments choisis par Oliv entrent dans le lot.
