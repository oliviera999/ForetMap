# État du chantier « audit shared — la suite »

Tenu par la session orchestratrice, sur la branche d'intégration de la vague en cours.

## Départ

- `origin/main` : `bc3945e14` (v1.289.3), dernière migration `419`.
- PR ouvertes au départ : #908 (CI à 40 min, brouillon, autre session), #897 (doc G&L), #886 (Cursor, à fermer par
  Oliv), #861 (buildiot).
- Chantier G&L « pages » : fusionné (PR #903, #904, #905, #906 ; v1.289.1), aucune PR `gl-pages` ouverte. La vague B peut donc
  suivre la vague A sans attente.
- Outils : MariaDB 10.11 ok · `node_modules` ok · création de bases ok. Pas de `changelog.d/` : les lots écrivent dans
  `CHANGELOG.md`.
- Écarts depuis le calage (`dfd0a12`) : le chantier « pages » n'a touché aucun fichier d'une fiche de la vague A, sauf
  `scripts/sync-shared-cores.js` (paires G&L ajoutées), recalé dans la fiche `a-paires`.
- Suite backend : lancée en trois parts indépendantes (une base neuve et une copie de travail par part), une seule suite
  à la fois sur la machine. Aucun test retiré.

## Lots

| Lot                        | Vague | État                        | Branche                           | Base de test                             | Rapport (résumé)                                                                                                                                           |
| -------------------------- | ----- | --------------------------- | --------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `a-tests-base`             | A     | sur `main`                  | `claude/a-tests-base`             | `foretmap_test_a_tests_base`             | 10 fichiers de tâches et `gl-brand-images` isolés ; base + 600 tâches : 16 échecs avant, 0 après                                                           |
| `a-identite`               | A     | sur `main`                  | `claude/a-identite`               | `foretmap_test_a_identite`               | une identité, une lecture OAuth, un décodeur ; aucun changement de comportement                                                                            |
| `a-front`                  | A     | sur `main`                  | `claude/a-front`                  | `foretmap_test_a_front`                  | 7 correctifs, 15 tests qui échouent sur l’ancien code ; contre-preuve refaite                                                                              |
| `a-marque`                 | A     | sur `main`                  | `claude/a-marque`                 | `foretmap_test_a_marque`                 | 52 chaînes sorties du code, garde étendue à `src/` hors G&L ; budget inchangé                                                                              |
| `a-serveur`                | A     | sur `main`                  | `claude/a-serveur`                | `foretmap_test_a_serveur`                | B19, B21, F4 confirmés ; 11 tests échouent sur l’ancien code, 33 passent ; contre-preuve refaite                                                           |
| `a-paires`                 | A     | sur `main`                  | `claude/a-paires`                 | `foretmap_test_a_paires`                 | 8 paires générées (42 → 50 miroirs), 291 554 comparaisons sans écart ; suite complète 0 échec                                                              |
| `a-factorisation`          | A     | sur `main`                  | `claude/a-factorisation`          | `foretmap_test_a_factorisation`          | F1, F2, F3, F5, F6, F7 ; ancien et nouveau code comparés sans écart ; suite complète 0 échec                                                               |
| `a-mot-de-passe`           | A     | sur `main`                  | `claude/a-mot-de-passe`           | `foretmap_test_a_mot_de_passe`           | ajouté le 23/12 à la demande d'Oliv ; à UTC+1, 9 tests sur 13 échouent avant, 0 après                                                                      |
| `a-fuseaux`                | A     | sur `main`                  | `claude/a-fuseaux`                | `foretmap_test_a_fuseaux`                | ajouté le 23/12 à la demande d'Oliv ; à UTC+1, 6 tests sur 14 échouent avant, 0 après                                                                      |
| `a-cliquet`                | A     | sur `main`                  | `claude/a-cliquet`                | aucune                                   | connexion ForêtMap JS 512 → 511 Ko, connexion G&L CSS 228 → 222 Ko ; aucun plafond relevé                                                                  |
| `b-racine`                 | B     | sur `main`                  | `claude/b-racine`                 | `foretmap_test_b_racine`                 | redirections supprimées, `ErrorBoundary` et connexion dans `src/shared/` ; violations de frontières 37 → 21 ; 24 Ko de JS en moins sur chaque plan         |
| `b-carte-texte-reseau`     | B     | sur `main`                  | `claude/b-carte-texte-reseau`     | `foretmap_test_b_carte_texte_reseau`     | carte, éditeur riche et réseau trophique dans `src/shared/` ; CSS de connexion ForêtMap 358,6 → 354,9 Ko                                                   |
| `b-mascotte`               | B     | sur `main`                  | `claude/b-mascotte`               | `foretmap_test_b_mascotte`               | 16 modules dans `src/shared/mascot/` ; garde du cron suivie, blocage du déploiement évité ; suite complète 0 échec                                         |
| `b-gl-restants`            | B     | sur `main`                  | `claude/b-gl-restants`            | `foretmap_test_b_gl_restants`            | B15, B16, marque G&L, E15 (défaut du produit) ; suite courte faite : un seul éditeur, garde de marque resserrée, 5 specs G&L 12/12                         |
| `b-popovers-autoliens`     | B     | sur `main`                  | `claude/b-popovers-autoliens`     | `foretmap_test_b_popovers_autoliens`     | mécanique commune des fiches, index d'auto-liens en cache par compte ; 27 096 rendus et 450 comparaisons sans écart                                        |
| `c-securite-gl`            | C     | fusionné dans l’intégration | `claude/c-securite-gl`            | `foretmap_test_c_securite_gl`            | Google suit le réglage commun ; journal d'audit G&L, avec l'auteur ; type des fichiers de mascottes contrôlé ; D3 en doc ; tests rouges avant, verts après |
| `c-adoptions-fm`           | C     | fusionné dans l’intégration | `claude/c-adoptions-fm`           | `foretmap_test_c_adoptions_fm`           | O2, O3, O6, O7, O8 : reprise des chargements, messages lisibles, puces et « Y aller » sur la carte, aide commune                                           |
| `c-adoptions-gl`           | C     | fusionné dans l’intégration | `claude/c-adoptions-gl`           | `foretmap_test_c_adoptions_gl`           | O5, O7, O9, O10, O13 : sections repliables, import des joueurs, copie signalée, glossaire sans accents, question inactive signalée                         |
| `c-adoptions-plan-donnees` | C     | fusionné dans l’intégration | `claude/c-adoptions-plan-donnees` | `foretmap_test_c_adoptions_plan_donnees` | O7, O11, E13, E36, `?lieu=` (cause prouvée), D9 (perte confirmée sur base locale : 261 liens bloquants sur 422 ; la prod les a encore)                     |

États : à faire · en cours · rendu · fusionné dans l'intégration · sur `main` · sorti du plan (raison).

## Vagues

| Vague | Intégration                        | Vérification locale                                                             | PR   | CI    | Fusion sur `main`            |
| ----- | ---------------------------------- | ------------------------------------------------------------------------------- | ---- | ----- | ---------------------------- |
| A     | `claude/audit-suite-integration-a` | verte le 23/12 (backend 8 104, interface 8 486, contenu 346, 0 échec)           | #910 | verte | 23/12, `9b54045e0`, v1.289.5 |
| B     | `claude/audit-suite-integration-b` | verte le 23/12 (backend 1 125 fichiers, interface 8 563, contenu 346, 0 échec)  | #911 | verte | 23/12, `27ca04271`, v1.289.6 |
| C     | `claude/audit-suite-integration-c` | verte le 24/12 (backend, interface, contenu ; deux tests trop pressés corrigés) |      |       |                              |

## Réponses d'Oliv (vague C)

Réponses du 23/12/2026.

- **D3, second facteur dans G&L** : corriger seulement la doc. L'entrée dans G&L ne demande que le mot de passe.
- **D6, Google dans G&L** : suivre `integration.google.enabled` ; domaines autorisés pris dans la configuration, mêmes
  valeurs par défaut.
- **Adoptions, toutes retenues** : ForêtMap O2, O3, O6, O7, O8 ; G&L O5, O7, O9, O10, O13, D8 ; Plan O7, O11.
- **Correctifs, tous retenus** : E13 et E36 côté ForêtMap ; D9 (vérifier d'abord, corriger seulement si la perte est
  confirmée) ; `?lieu=` perdu dans le Plan ; contrôle du type des fichiers de mascottes G&L envoyés à l'unité.
- **O14** (normalisation serveur du thème ForêtMap) : non proposé à Oliv, reste hors plan.

Répartition ajustée pour éviter les conflits : D8 passe de `c-adoptions-gl` à `c-securite-gl` (il touche aussi
`routes/gl/auth.js`), avec les fichiers de mascottes ; `?lieu=` va dans `c-adoptions-plan-donnees`.

## À valider par Oliv

- **Impression e-nov** (`a-front`) : un message nomme les plans qui n'ont pas pu être chargés, avec « Réessayer ».
- **Déconnexion des trois plans** (`a-front`) : les photos gardées sur l'appareil sont effacées sur les trois plans, pas
  seulement sur celui des personnels.
- **Fresque** (`a-serveur`) : le second « Recommencer » simultané reçoit la fresque neuve (200) au lieu d'une erreur 500.
- **Cookie illisible** (`a-serveur`) : retour à la connexion Google (302) ou refus LTI (401) au lieu d'une erreur 500.

- **Fiche « Une erreur s'est produite »** (`b-racine`) : dans G&L et les trois plans, le bouton « Recharger la page » passe
  de 21 à 44 px, à la couleur du produit ; dans ForêtMap, le dégradé vert devient un vert uni.
- **Éditeur de texte de G&L** (`b-carte-texte-reseau`, `b-gl-restants`) : habillé aux couleurs du jeu ; la touche Entrée crée
  un paragraphe, le curseur reste en place, un lien vide n'est plus inséré, « Délier » corrigé.
- **Import de pack mascotte G&L** (`b-gl-restants`) : un fichier SVG ou déguisé en image est écarté et signalé, un fichier trop
  lourd est refusé (413).
- **Fiches espèces et sorts G&L** (`b-gl-restants`) : refermer une fiche dès son ouverture n'enregistre plus rien.
- **Textes de G&L** (`b-gl-restants`) : « ForetMap » devient « ForêtMap » ; « Session expirée — reconnectez-vous. » et les refus
  Google ne citent plus le nom du jeu ; la barre d'onglets s'annonce « Navigation du jeu ».
- **Lexique du lore G&L** (`b-popovers-autoliens`) : un élève connecté après le MJ, sur le même poste et sans recharger, ne
  voit plus les liens vers les termes secrets. Un terme modifié met à jour les liens sans rechargement.
- **Nom du logiciel** (`a-marque`) : « ForetMap » s'écrit désormais « ForêtMap » dans une cinquantaine de textes (réglages,
  aide, messages de connexion Google, écrans Moodle).
- **Carte de ForêtMap** (`c-adoptions-fm`) : puces de catégorie sous la recherche, résultats classés par pertinence, bouton
  « Y aller » dans la fiche d'un lieu. Un lieu visé que les filtres écartent reste visible, mais le toucher n'ouvre pas sa fiche.
- **Aide « ? » de ForêtMap** (`c-adoptions-fm`) : même cadre que G&L et le Plan ; « Ne plus afficher » reste propre à ForêtMap.
- **Messages d'erreur** (`c-adoptions-fm`) : l'identifiant de requête n'est plus écrit à l'écran dans ForêtMap et les plans.
- **Administration de G&L** (`c-adoptions-gl`) : neuf blocs repliables, à état mémorisé ; la simulation d'un import de joueurs
  est cochée d'office.
- **Fiche d'un lieu du Plan** (`c-adoptions-plan-donnees`) : la photo s'ouvre en grand ; « Copier le lien » remplace l'adresse
  écrite. Si la copie est refusée, l'adresse s'écrit à côté du bouton (ajouté à l'intégration).
- **Import de questions G&L** (`c-adoptions-plan-donnees`) : un import ne retire plus un lien bloquant.
- **Photos des questions de quiz** (`c-adoptions-plan-donnees`) : adresses `https://` ou `/uploads/` seulement ; changer la photo
  vide le crédit et la licence.
- **Google dans G&L** (`c-securite-gl`) : couper la connexion Google dans les réglages la coupe aussi dans le jeu. Le réglage
  est actif en prod : rien ne change au déploiement.
- **Journal d'audit** (`c-securite-gl`) : gestes et connexions du personnel de G&L, sans l'identifiant saisi.

## Lot séparé, demandé par Oliv le 23/12

- `reveil-passenger` (`claude/reveil-passenger`, depuis `main`) : rappel de l'application toutes les 15 s et cache de
  compilation. PR à part (#909, brouillon), **fusion décidée par Oliv** après 5 relevés « avant » en prod.

## Hors plan, à décider par Oliv

- **Même défaut de fuseau que « mot de passe oublié »** (échéance UTC comparée à `NOW()`, prod à UTC+1) : corrigé par
  `a-mot-de-passe` et `a-fuseaux`, à la demande d'Oliv. Effet faible, seulement noté : `scripts/check-gating-policy.js:121`,
  `scripts/purge-audit-logs.js`, `users.last_seen` (`lib/rewards/batch.js:27`, `lib/retention/accountPurge.js:90`).
- `lib/mcp/tools/domains/tasks.js:113` : au-delà de 500 tâches, l'outil MCP peut en omettre sans le dire.
- `routes/tasks.js:286` : tri sans départage par `id`, une tâche ex aequo peut manquer d'une page à l'autre (lu, non
  reproduit).
- Quatre fichiers de test dépendent de l'ordre de la suite (voir « Incidents ») : un petit lot les rendrait autonomes.
- Marque en dur encore côté serveur (`lib/settings/help.js:24`, `lib/tutorialRouteHelpers.js`, `lib/glStaffAuth.js`,
  `routes/gl/*`, `routes/media-library.js`) et nom du jeu en dur hors `src/gl` (16 chaînes, `GAME_NAME_BACKLOG` de
  `tests/brand.test.js`).
- `lib/glReponsesSurSite.js:321` neutralise ses cellules CSV moins complètement que `csvCell`.
- `useAuthMeHydration.js:7` garde sa propre clé de compte, dérivée du jeton (hors fiche `a-identite`).
- `requireBuildiotAuth` ignore `passwordMustReset` (PR #861 ouverte).
- Une session Staff refusée oublie le jeton, mais pas les photos en cache.
- `lib/mcp/oauth/store.js:337` : la purge des confirmations compare aussi une échéance UTC à `NOW()` (ménage seulement).
- `src/shared/platform/markdown.js:86` : deux expressions en double de `locationLinksCore`.
- `resolveLoreSettings` : quatre copies, dont une avec un champ de plus ; `lib/mcp/tools/domains/tasks.js:61` : quatrième
  copie de `currentLocalDateOnly`.
- Cliquet du CSS : `tests/breakpoints-guard.test.js` peut descendre à 49 et 20 ; le shell G&L (CSS) pèse 337,7 Ko pour un
  plafond de 342 (`DEC-155`), laissé en place.
- Une dizaine de composants de `src/shared/` portent encore la classe `.btn` de ForêtMap (`AppDialogsProvider`,
  `ImportPanel`, `ScreenLoadBoundary`…) : à examiner en vague C, rendu dans G&L et les plans non vérifié.
- Garde « pack mascotte » du cron : elle ne surveille que 2 des 11 sources du miroir, et compare des chemins (un simple
  import changé dans une source bloquerait le déploiement sans raison).
- `NavPoles.jsx:31` et `usePctMapViewport.js:621` refont la requête de `useIsCoarsePointer` ; styles du graphe trophique en
  double entre `src/index.css` et `food-web-graph.css`.
- **Le verrou de défilement n'a aucun effet, dans les deux produits, déjà avant ce chantier** : `html { overflow-x: hidden }`
  (`src/index.css:122`, `gl-base.css:25`) l'annule, et la page défile derrière toute surcouche. Une correction dans
  `bodyScrollLock.js` toucherait toutes les surcouches.
- `GLSpellCastWizard.jsx:131` : cinquième fermeture animée, qui ignore le réglage « mouvement réduit ».
- L'index du lore d'un joueur ne suit pas un changement de plateau ; une fiche déjà ouverte reste en cache après une édition.
- `AppGLShellWiring.test.jsx` : le premier test paie le chargement à froid du shell et peut dépasser le délai de 5 s sur une
  machine très chargée, avec ou sans ce chantier.
- **Le nombre de tests backend affiché n'est pas fiable** : `--test-force-exit` coupe la fin du rapport des fichiers rapides
  (`fresque-core` : 52 tests, 23 à 31 affichés), et le total change d'un passage à l'autre. Aucun échec n'est masqué : un
  test rouge placé à la fin fait sortir le fichier en erreur (10 essais sur 10).
- Marges de poids très minces pour la vague B : 0,1 Ko (connexion G&L, CSS), 0,4 Ko (connexion G&L, JS), 0,6 Ko
  (connexion ForêtMap, JS).
- **Enregistrer une question G&L à l'unité rend non bloquants tous ses liens d'import** (`syncSingleQuestionGlossaryLinks`,
  `lib/glQcmCrud.js` et `lib/glQcmLoreCrud.js` ; 10 → 0 sur `QCM0585`, base locale). Même famille que D9, non corrigé.
- L'export complet des QCM biomes ne se réimporte pas : 936 lignes pour un maximum de 800, 276 refusées.
- Le serveur ne contrôle pas l'adresse des photos des questions G&L (le formulaire, si).
- Réglage « Obligatoire : aucune connexion sans second facteur » : son libellé ne dit pas que G&L fait exception. « Google
  élève » et « Google enseignant » n'ont pas d'effet sur G&L.
- `TOTP_ENCRYPTION_KEY` est absente du `.env` de prod : personne ne peut activer la double authentification.
- L'action en lot « rendre bloquants » de G&L n'avertit pas des questions inactives.
- Photos des lieux : pas de cadrage enregistré (demanderait une migration).
- Scénarios de bout en bout rouges sur base neuve, à l'identique sur `main` v1.289.6 et hors CI : `mobile-map-nav.spec.js:18`
  (attend que la carte disparaisse) et sept écrans élève de `a11y.spec.js` (`.user-badge` : le texte visible n'est pas dans le
  nom accessible). Trois scénarios du Plan échouent sur une base remplie, avec l'ancien build aussi.
- Logo de l'établissement et fonds de plan sans `withAppBase` : défaut en sous-dossier seulement.

## Incidents

- Quatre fichiers de test dépendent de l'état laissé par d'autres (`gl-migration-406-contenus-audit`,
  `gl-tenir-relecture`, `moodle-teams-mirror`, `new-features`). Le premier découpage de la suite les en séparait : échecs
  sur `main` nu. Découpage refait en blocs contigus.
- `main` (v1.289.4, PR #908 : CI à 40 min) fusionné dans l'intégration le 23/12.
- Test instable déjà présent sur `main` : « … la ferme sans POST (E15) » (`GLSpeciesEditorPanel`, `GLSpellsEditorPanel`),
  1 échec sur 36 relevé sans aucun lot. Cause probable, non prouvée : la ligne de base de `useDebouncedAutoSave`. Fichiers
  de `src/gl`, à voir en vague B.
- Vague C : les quatre lots réunis dépassaient de 0,1 Ko le plafond JS de connexion de ForêtMap. Plafond non relevé : quatorze
  énumérations biodiversité inutilisées par le navigateur ne sont plus embarquées (511,1 → 507,5 Ko pour 511).
- Vague C, deux tests trop pressés, rendus patients sans changer ce qu'ils exigent : `MapViewImpl.mount.test.jsx` (liste rouverte
  un rendu après le libellé) et `mcp-api-bridge.test.js` (journal d'audit écrit sans attente par `routes/tasks.js:890`).
