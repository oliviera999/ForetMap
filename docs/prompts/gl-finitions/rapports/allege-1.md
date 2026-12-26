# Rapport du lot `allege-1` — L'écran de connexion G&L allégé, un plafond de poids

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : faite.

## Étape 1 — Mesure de départ

Branche partie de `origin/claude/gl-finitions-integration` = `5e885ceec` (v1.277.0). Build de production
(`NODE_ENV=production npm run build`), mesure par `collectStaticClosure` de `scripts/check-bundle-budget.js` sur le
manifeste Vite (Ko décodés, 1 Ko = 1 024 octets).

| Entrée | JS avant le premier écran | Fichiers JS | CSS |
| --- | --- | --- | --- |
| `index.vite.html` (ForêtMap) | 510,1 Ko | 12 | 358,6 Ko |
| `gl.html` (G&L) | **1 424,4 Ko** | **52** | 309,6 Ko |

La fiche mesurait 1 415,6 Ko sur `main` = `5340789` ; la vague 1 (`tablette-4`, `zones-1`) en a ajouté 8,8.

Les quinze plus gros fichiers de la fermeture statique de `gl.html`, et le chemin d'imports statiques qui les amène
depuis `src/gl/main.jsx` (Rolldown nomme un chunk partagé d'après l'un de ses modules) :

| Ko | Fichier | Chemin depuis `src/gl/main.jsx` |
| --- | --- | --- |
| 553,9 | `gl-*.js` (paquet principal) | l'entrée : tout `AppGL` et ses vues, importés statiquement |
| 205,4 | `react-vendor` | `main.jsx` → `react-dom/client` (nécessaire) |
| 102,2 | `spriteCutCatalogEntry` (Zod, packs de mascotte) | `AppGL.jsx` → `context/GLMascotCatalogContext.jsx` → `utils/glMascotCatalogExtras.js` → `shared/mascot-pack/spriteCutCatalogEntry.js` |
| 86,0 | `markdown` (`marked`, DOMPurify) | `AppGL.jsx` → `GLSpellsView.jsx` → `GLGlossaryMarkdown.jsx` → `shared/platform/markdown.js` |
| 45,9 | `useGuidedTour` | `AppGL.jsx` → `context/GLTourContext.jsx` → `shared/hooks/useGuidedTour.js` |
| 41,1 | `socket-io` | `AppGL.jsx` → `hooks/useGlGameRuntime.js` → `realtime/glSocketClient.js` → `socket.io-client` (aussi `GLAuthView.jsx` → `glSocketClient.js`) |
| 40,8 | `icons` (`lucide-react`) | `main.jsx` → `shared/components/ImageLightboxProvider.jsx` → `ImageLightbox.jsx` → `shared/icons.jsx` |
| 37,0 | `FoodWebGraph` | `AppGL.jsx` → `GLNatureView.jsx` → `GLBiodiversityView.jsx` → `GLFoodWebPanel.jsx` → `components/pedago/FoodWebGraph.jsx` |
| 35,8 | `useDialogA11y` | `AppGL.jsx` → `GLGlossaryPopover.jsx` → `shared/platform/useDialogA11y.js` |
| 26,7 | `MapActionButton` | `AppGL.jsx` → `GLGuestDemoBoard.jsx` → `GLVirtualDiceDock.jsx` → `GLBoardActionButton.jsx` → `shared/ui/MapActionButton.jsx` |
| 24,4 | `AppDialogsProvider` | `main.jsx` → `shared/components/AppDialogsProvider.jsx` |
| 24,0 | `ImageLightboxProvider` | `main.jsx` → `shared/components/ImageLightboxProvider.jsx` |
| 22,1 | `GLFeuilletIllustration` | `AppGL.jsx` → `utils/glTableDeJeu.js` → `components/GLFeuilletIllustration.jsx` (un utilitaire qui importe un composant) |
| 20,4 | `PrivacyNoticePage` | `main.jsx` → `shared/privacy/PrivacyNoticePage.jsx` |
| 19,1 | `MediaLibraryMenu` | `AppGL.jsx` → `GLComprendrePanel.jsx` → `GLWorldView.jsx` → `GLContentPage.jsx` → `ui/GLRichTextEditor.jsx` → `GLImageInlineInsertControls.jsx` → `components/MediaLibraryMenu.jsx` |

CSS : `gl-*.css` 263,9 Ko (toutes les feuilles importées par `main.jsx`), `useTimedToastState-*.css` 35,7 Ko.

## Commits

- `18b253108` chore(gl): allege-1 — mesure de départ de l'écran de connexion G&L (étape 1)
- `57c4f24ec` feat(gl): écran de connexion allégé — le jeu connecté chargé à la demande (étapes 2 et 3)
- `15cc2f714` chore(gl): garde-fou tests/gl-login-entry-lazy.test.js (étape 4)
- `f5822b1d9` chore(gl): cliquet de poids de gl.html dans check-bundle-budget (étape 5)
- `3e944516f` fix(gl): l'échec de chargement du jeu sur le fond de la table, captures et journal (étape 3, captures)
- ce rapport (étape 6 et bilan)

## Étapes livrées

### Étapes 2 et 3 — Charger à la demande, aucune attente sans sortie (un seul commit : la limite d'erreur et le repli sont le branchement même du chargement)

Méthode reprise du lot K de ForêtMap (audit UI/UX du 19/11/2026, U1 : `src/App.jsx`, `src/shared/lazyScreen.jsx`,
`tests/login-entry-lazy.test.js`), citée dans les en-têtes.

- `src/gl/AppGL.jsx` est devenu l'entrée légère : il ne garde que ce qui précède une session — `useGLSession` (une
  seule instance, passée au shell), le lien de classe (`?classe=`), le jeton de projection (`?projection=`), le retour
  OAuth (`#oauth=`), l'écran de connexion (`GLAuthView`, avec l'intro et la quatrième de couverture). Il précharge le
  jeu quand le navigateur est inactif (1,5 s après l'affichage, `requestIdleCallback`), comme
  `preloadAuthenticatedShell` de ForêtMap.
- Tout l'ancien corps d'`AppGL` est dans `src/gl/components/app/GLAppShell.jsx` (`GLAppShell`, inchangé à part
  l'arrivée de la session par `sessionApi`, l'onglet d'arrivée par `initialTab` et la réouverture de l'entrée d'équipe
  par `onOpenClassLink`), chargé par `import()` via `lazyScreen` (rechargeable après un échec). `GLConnectedApp`, son
  point d'entrée, monte `AppDialogsProvider` et `ImageLightboxProvider`, qui enveloppaient tout le jeu dans
  `src/gl/main.jsx` : l'écran de connexion n'en consomme aucun (vérifié par le parcours d'imports).
- L'entrée d'une tablette d'équipe (`GLClassLinkEntry`, choix d'équipe avec ses mascottes : elle amenait le catalogue
  de découpe des sprites) et la notice « Vos données » (`PrivacyNoticePage`) partent aussi à la demande.
- Le piège du lot K, ici : `GLAuthView` importait `setGlSocketIoAllowWebsocket` depuis le client temps réel, ce qui
  ramenait `socket.io-client`. Le drapeau vit maintenant dans `src/gl/utils/glSocketIoTransport.js` ;
  `src/gl/realtime/glSocketClient.js` le relit à l'ouverture d'une socket et le réexporte.
- Attente : le fond de la table (`.gl-table` sur `.gl-auth.auth-wrap`) et le « Chargement… » des onglets d'`AppGL`
  (`.gl-tab-loading`) — `GLShellLoading` dans `src/gl/components/app/GLLoginFrame.jsx`. Échec :
  `GLShellLoadBoundary` (même mécanique que `ScreenLoadBoundary` de ForêtMap) affiche, sur la table et dans la
  présentation d'un contenu G&L qui ne se charge pas (`gl-panel gl-error`, `GLContentPage`), « Le jeu n’a pas pu
  s’ouvrir. Vérifiez le réseau, puis touchez « Réessayer ». » et « Réessayer » ; il réessaie seul au retour du réseau
  (`online`). Une autre erreur remonte à la limite d'erreur globale. Aucun texte équivalent n'existait dans `src/gl`.
- Captures : `docs/captures/gl-finitions/allege-1/` — `connexion-{tablette,telephone}-{avant,apres}.png` (identiques
  au pixel près, sauf l'accroche tirée au hasard à chaque chargement), `chargement-tablette.png`,
  `echec-chargement-{tablette,telephone}.png`.

### Étape 4 — Garde-fou

`tests/gl-login-entry-lazy.test.js` : suit les imports statiques depuis `src/gl/main.jsx` et refuse `socket.io-client`,
`marked`, `dompurify`, `isomorphic-dompurify`, et quinze modules (shell connecté, client temps réel, Markdown, réseau
trophique, catalogue des sprites et contexte des mascottes, entrée d'équipe, visite guidée, visionneuse, dialogues,
notice de confidentialité), en nommant le chemin fautif ; vérifie aussi que le shell, l'entrée d'équipe et la notice
partent par `import()` et `lazyScreen`. Éprouvé : remettre l'ancien import de `GLAuthView` fait échouer deux tests,
avec le chemin `src/gl/main.jsx → src/gl/AppGL.jsx → src/gl/components/GLAuthView.jsx → src/gl/realtime/glSocketClient.js → socket.io-client`.

### Étape 5 — Cliquet

`BUNDLE_BUDGETS['gl.html']` (`label: 'Gnomes & Licornes (écran de connexion)'`) : JS 363 Ko, CSS 304 Ko (mesure
d'arrivée 357,6 / 298,6 + 5 Ko), objectif 600 Ko en commentaire et en champ `targetJsKb`, lu par le message du script.
`tests/bundle-budget.test.js` suit. Objectif atteint (sous 600 Ko, et loin sous 900 Ko).

### Étape 6 — PWA

- `scripts/build-pwa.js` : le profil `gl` ne précache que la fermeture **statique** de `gl.html`
  (`precacheDynamicImports` absent, contrairement à ForêtMap). Le service worker G&L passe de 65 adresses précachées
  (59 bundles) à 23 (17 bundles) : il ne précharge rien de ce qui vient de sortir, le gain n'est pas perdu au premier
  chargement.
- Hors ligne : `gl.html` et toute la fermeture de l'écran de connexion sont précachés, l'écran de connexion s'affiche
  toujours hors ligne. Les morceaux chargés à la demande (`/assets/*`) sont servis en « cache d'abord » et mis en cache
  à leur premier téléchargement (préchargement d'inactivité compris, dès que le service worker contrôle la page).
  Un appareil qui n'a jamais ouvert le jeu et qui est hors ligne voit, après la connexion, le message d'échec et
  « Réessayer » (relancé seul au retour du réseau) — le jeu demande de toute façon le réseau.
- `lib/pwaRoutes.js` : inchangé, il sert toujours `sw-gl.js` et `manifest-gl.webmanifest` selon l'hôte.
  `tests/build-pwa.test.js` reste vert.

## Avant / après

| Entrée | JS avant le premier écran | Fichiers JS | CSS |
| --- | --- | --- | --- |
| `gl.html` avant (`5e885ceec`) | 1 424,4 Ko | 52 | 309,6 Ko |
| `gl.html` après | **357,7 Ko** | **13** | 298,6 Ko |
| `index.vite.html` avant | 510,1 Ko | 12 | 358,6 Ko |
| `index.vite.html` après | 510,9 Ko | 16 | 358,6 Ko |

Fermeture de `gl.html` après : `react-vendor` 205,4 Ko, `gl-*.js` 70,8 Ko (l'entrée : `AppGL`, `GLAuthView`, l'intro,
la marque, l'API), `icons` 40,8 Ko, `appBase` 20,7 Ko, puis neuf fichiers de moins de 6 Ko. CSS : `gl-*.css`
259,1 Ko, `map-action-*.css` 35,7 Ko.

Temps d'affichage du formulaire de connexion (bouton « Franchir le miroir » visible), Chromium sans cache, profil
« Fast 3G » des DevTools (562,5 ms de latence, 1,44 Mbit/s descendant) par le protocole DevTools de Playwright,
fenêtre 1024 × 768, `dist/` servi en gzip par un petit serveur statique (API simulée, identique avant et après), trois
essais :

| | Médiane | Essais | Octets servis avant le formulaire (gzip, polices et images comprises) |
| --- | --- | --- | --- |
| Avant | 7,9 s | 7,5 / 7,9 / 7,9 s | ~550 Ko |
| Après | **2,9 s** | 2,9 / 2,9 / 2,9 s | ~207 Ko |

## Étapes écartées

Aucune.

## Choix faits sans demander

- **ForêtMap +0,8 Ko** (510,1 → 510,9 Ko, 12 → 16 fichiers, plafond 511 tenu) : aucun module ForêtMap n'a changé ;
  Rolldown regroupe les modules partagés par les deux entrées selon les entrées qui les importent statiquement. Comme
  `gl.html` n'importe plus statiquement le gros du code partagé, l'ancien chunk commun `useDialogA11y` (35,8 Ko) se
  scinde en `appBase`, `useDialogA11y`, `AppStatusSticky`, `bodyScrollLock`, `brandNames` : le surcoût est la colle
  d'import et d'export entre chunks. Le reprendre demanderait un `manualChunks` dans `vite.config.js`, hors de ma
  fiche. Le cliquet ForêtMap n'est pas relevé : il reste à 0,1 Ko de marge (à surveiller par le prochain lot qui
  touche l'écran de connexion de ForêtMap).
- `targetJsKb: 600` ajouté à l'entrée `gl.html` et lu par le message du script (`objectif ${budget.targetJsKb ?? TARGET_JS_KB}`),
  sinon le script annonçait « objectif 400 » pour G&L. C'est la seule ligne de `check-bundle-budget.js` hors de
  l'entrée.
- Apostrophes typographiques (’) dans le texte d'échec, comme les autres textes de `src/gl`.
- Les modes de démonstration (`?demo=parents`, `?kiosque=1`) montent le shell dès le chargement : il ouvre lui-même
  la session invitée et garde, après « Quitter la découverte », son propre écran de connexion (comportement
  d'avant).
- L'entrée d'équipe et le shell ne sont plus montés ensemble : ouvrir « J'ai le code de la classe » démonte le shell
  (avant, il restait monté derrière). Annuler le remonte, frais.
- Les deux fichiers nommés de façon fixe ailleurs dans le dépôt suivent le déplacement : la ligne de base des
  frontières d'import (`scripts/data/import-boundaries-baseline.json`, régénérée par son script) et l'inventaire des
  styles en ligne (`tests/fixtures/inline-style-baseline.json`, par `INLINE_STYLE_BASELINE_UPDATE=1`).

## Fichiers hors de la liste de la fiche (modifications minimales)

- `src/gl/components/GLAuthView.jsx` : une ligne (import du drapeau WebSocket depuis `utils/glSocketIoTransport.js`).
- `src/gl/realtime/glSocketClient.js` : le drapeau lu depuis `utils/glSocketIoTransport.js`, réexporté.
- `scripts/data/import-boundaries-baseline.json`, `tests/fixtures/inline-style-baseline.json` : chemin
  `src/gl/AppGL.jsx` → `src/gl/components/app/GLAppShell.jsx`.
- `tests/eslint-import-boundaries.test.js`, `tests/gl-musique-projection-seule.test.js`,
  `tests/content/gl-mots-du-voyage.test.js` : le fichier du shell ajouté ou substitué à `AppGL.jsx`.

## Contrats de test changés

- Nouveaux : `tests/gl-login-entry-lazy.test.js` (20 tests), `tests-ui/gl/AppGLLoginEntry.test.jsx` (6 tests : écran
  de connexion sans shell, connexion qui ouvre le jeu, entrée d'équipe, échec puis « Réessayer », relance au retour
  du réseau, autre erreur remontée) ; un test de plus dans `tests/bundle-budget.test.js`.
- Texte attendu : `GL_SHELL_LOAD_FAILED_MESSAGE` = « Le jeu n’a pas pu s’ouvrir. Vérifiez le réseau, puis touchez
  « Réessayer ». », bouton « Réessayer ».
- `tests-ui/gl/AppGLShellWiring.test.jsx` passe sans changement (il attendait déjà en asynchrone).

## Migrations

Aucune.

## Banc

Régime fumée, une passe à la fin (`--runs 5 --seed 14`) : **vert**. Base `foretmap_allege_1_sim`.

- `ensemble-unifie` (« moyenne » et « difficulte », 10 exécutions) : 10/10 jusqu'au bout, 0 échec, 0 réponse 5xx,
  0 fuite de bourse ; mots du corpus : 200 par exécution, en avertissement, comme à la mesure de départ.
- `multi-appareils` (5 exécutions) : 5/5, 7 assertions vraies par exécution (dont 0 réponse 5xx et 0 doublon sur 130
  gestes simultanés), 0 fuite de bourse ; quelques interblocages InnoDB rejoués sans erreur (comme au départ).
- Attendus manqués (avertissements) : `partGnomes` partout, `equipesSousVoile` aux plateaux 2 à 4 et en
  `multi-appareils`, `doublePlafond` au plateau 4 — déjà manqués à la mesure de départ. Le lot ne touche ni au moteur
  ni aux zones : pas de seuil.

## Vérifications

- `npm run lint` : 0 erreur (304 avertissements, aucun nouveau hors des deux frontières recensées déplacées avec le
  shell). `npm run format:check` : vert.
- `npm run test:ui` : 945 fichiers, 7 804 tests, vert (au départ : 944 / 7 798).
- `npm run test:content` : 279 tests, vert.
- `npm test` : 7 788 réussis, 10 en échec, tous hors du lot, constatés aussi au départ ou dus à l'environnement :
  `tests/remote-media.test.js` (3) et `tests/security-access-controls.test.js` (R9, 2) échouent par un 403 de
  `send` parce que la copie de travail est sous un dossier caché (`.claude/worktrees/…`) — ils passent dans une copie
  hors dossier caché du commit de départ ; `tests/api.test.js` « GET /api/tasks côté élève expose assigned_count
  global » échoue aussi sur le commit de départ ; `tests/tasks-group-visibility.test.js` (3) passe relancé seul
  (instable sous charge). Les tests du lot (`gl-login-entry-lazy`, `bundle-budget`, `login-entry-lazy`, `build-pwa`,
  `eslint-import-boundaries`, `inline-style-guard`, `gl-musique-projection-seule`) sont verts.
- `npm run build && npm run check:runtime` : vert. `npm run check:bundle` : ForêtMap 510,9 / 511 Ko de JS, 358,6 / 360
  Ko de CSS ; G&L 357,7 / 363 Ko de JS, 298,6 / 304 Ko de CSS.
- e2e G&L sous le verrou (`e2e/gl-*.spec.js`, 44 fichiers, Chromium) : 91 réussis, 2 sautés, 0 échec (« Voir comme »
  de `gl-users-admin` compris). Captures réécrites par les e2e remises en état.

## Relecture

Pas d'outil de sous-agent dans cette session : grille de `.claude/agents/gl-relecteur-garde-fous.md` appliquée à la
main sur le diff. Textes visibles nouveaux : le message d'échec et « Réessayer » (adresse « vous », écran d'équipe
possible), et « Chargement… » déjà existant. `findForbiddenString` (`src/shared/glGardeFousCore.js`) : rien. Aucun
geste, aucune ressource, aucune bourse, aucune route touchés ; l'attente a sa sortie (échec visible, « Réessayer »,
relance au retour du réseau). Aucun contenu scientifique : pas de relecture science.

## Pour les règles

Rien.

## À relire par Oliv

- « Le jeu n’a pas pu s’ouvrir. Vérifiez le réseau, puis touchez « Réessayer ». » (texte de la fiche, recopié mot pour
  mot) et le bouton « Réessayer ».

## À faire par Oliv après la vague

Rien (aucun réglage, aucun catalogue, aucune image). À poser en prod : rien.

## Ce que les lots suivants doivent savoir

- Le shell connecté de G&L est `src/gl/components/app/GLAppShell.jsx` ; `src/gl/AppGL.jsx` n'est plus que l'entrée.
  Un écran ou un hook ajouté au jeu se branche dans le shell ; tout import ajouté à `AppGL.jsx`, `GLAuthView.jsx`,
  `GLIntroOverlay.jsx` ou `src/gl/main.jsx` part avec l'écran de connexion et compte dans le cliquet `gl.html`.
- Un utilitaire importé par l'écran de connexion ne doit pas vivre dans le fichier d'un composant (piège du lot K) :
  `tests/gl-login-entry-lazy.test.js` nomme le chemin fautif.
- Reste dans la fermeture : React (`react-vendor` 205 Ko, et `icons` 40,8 Ko, où Rolldown range React lui-même avec
  `lucide-react` : `react-vendor` importe ce chunk, pour ForêtMap aussi) — pour descendre encore, c'est
  `vite.config.js` (`manualChunks`) qu'il faudrait revoir, hors de ce lot. La CSS (298,6 Ko) n'a pas été visée.
- Plafond ForêtMap à 0,1 Ko de marge (voir « Choix faits sans demander »).
