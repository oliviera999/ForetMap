# Rapport du lot `charte-1` — Un seul habillage pour tous les écrans élève : la table de jeu

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite` (reprise du 18/12) — l'habillage commun est posé et appliqué à tous les écrans d'élève relevés (compte,
tablette, téléphone, connexion, feuilles), « Mon sac » prend la page, « Le chemin » n'a plus qu'un bandeau, plus aucun
bouton principal sarcelle côté élève, et les boutons d'action d'élève passent par `GLButton` (voir « Reprise ») ; les
`<button>` natifs restants côté élève sont des onglets, filtres, cartes, lignes et boutons-icônes, listés avec leur
raison. Banc vert, tests verts (échecs de `npm test` tous hors lot, constatés aussi sur `origin/main`).

## Commits

- `e801fb605` chore(gl): charte-1 — relevé des écrans d'élève et captures avant (étape 1)
- `96856c5be` feat(gl): charte-1 — un seul habillage pour les écrans d'élève, la table de jeu (étapes 2, 3 et 5)
- `28ce833d6` docs(gl): charte-1 — rapport du lot
- Reprise : fusion de `origin/claude/gl-projection-integration` (`a912cb31f`, docs seulement) ;
  `46074f524` fix(gl): charte-1 — les boutons d'action d'élève passent par GLButton (DEC-162) ;
  `32508988c` chore(gl): charte-1 — captures après de « Mon sac », changelog ; commit de ce rapport.

## Étapes livrées

### 1. Inventaire (captures avant : `docs/captures/gl-projection/charte-1/avant/`)

Relevé rejouable : `GL_CHARTE1_PHASE=avant|apres npx playwright test e2e/gl-charte-1-captures.spec.js` (hors suite).
Formats : 1024 × 768, 1280 × 800, 390 × 844 ; projection 1024 × 768 et 1280 × 800.

| Écran | Composants de mise en page | Habillage avant |
| --- | --- | --- |
| Connexion | `GLAuthView`, `GLLoginFrame` | table (bois, carte parchemin) ; **bouton principal sarcelle** |
| Choix d'équipe, attente (tablette) | `GLClassLinkEntry` | table |
| Tablette d'équipe | `GLTeamSessionView` → `GLTenirEcranEquipe` (`GLTenirBandeau`, `GLTenirMoment`, `GLTenirTiroir`) | table |
| Compte : barre | `GLTopBar` (`.gl-topbar--table`), `GLMobileNav` (barre basse) | **site** (barre sarcelle, pastilles) |
| Compte : Mon sac | `GLSeuilView` | table (toile), mais colonne étroite au milieu |
| Compte : Le chemin pendant un tour | `GLTopBar` + `GLTenirEcranEquipe` | **deux bandeaux empilés** |
| Compte : Le carnet, La nature, La caravane (Marché, journal) | `GLSousOnglets`, `GLCarnetView`, `GLNatureView` (`GLBiodiversityView`, `GLSpeciesCatalog`), `GLCaravaneView` (`GLMarketView`, `GLPlayerJournalView`), `GLHelpPanel` | **site** (fond menthe, cartes blanches, pastilles sarcelle) |
| Comprendre le jeu, règles | `GLComprendrePanel`, `GLComprendrePages` | **site** |
| Feuilles (fiche, mot, sort, page, profil) | `DialogShell` + `GLSpeciesDetailModal`, `GLGlossaryPopover`, `GLLoreGlossaryPopover`, `GLSpellPopover`, `GLFeuilletPopover`, `GLProfileModal` | **site** (panneau blanc) |
| Projection | `GLProjectionView` | table |

### 2. Composants communs (jetons et règles)

- **Jetons** : sous `.gl-table` et `body.gl-body--table`, les jetons du site prennent la matière de la table
  (`--gl-surface` = parchemin, `--gl-border` = filet, encre, accent ocre sombre AA). Section « Un seul habillage pour
  l'élève » de `gl-theme.css` (avant la copie de connexion).
- **Boutons** (`DEC-162`) : principal **or en relief** (`.gl-btn--primary` et `<button>` des formulaires), secondaire
  **contour de laiton**, discret **en lien** ; désactivé = le même estompé (règle existante).
- **Bandeau** : la barre du compte est le bandeau de la table — bois, marque sur **plaque de titre**, onglets en
  **plaques** (parchemin cerclé de laiton ; ouvert = laiton en relief) ; au téléphone la barre basse devient une bande
  de parchemin, icônes peintes gardées, l'onglet ouvert en laiton (`gl-table.css`).
- **Onglets et filtres** : `.gl-subtabs` et les filtres de biome en plaques (`gl-charte.css`).
- **Feuille** : tout panneau ouvert par-dessus (`fm-modal-panel`, `gl-help-dialog`, `gl-feui-boite`,
  `fm-quiz-popover__panel`) en parchemin cerclé de laiton (`gl-charte.css`). « Revenir au jeu » était déjà en bas
  (`coherence-1`).
- `body.gl-body--table` : posé, compté, par `useGlTableSurLeCorps` (`glTableDeJeu.js`) depuis le compte d'un élève
  et l'écran d'équipe sur la table — les feuilles en portail le lisent ; jamais au poste du prof ni pour le staff.

### 3. Application

- Carnet, nature, caravane, Comprendre, règles : la page d'un onglet est une **feuille de parchemin posée sur le bois**
  (`.gl-main`), cartes et panneaux en parchemin.
- « Mon sac » : **toute la page** (le `.gl-seuil` centré dans une colonne flex rétrécissait à son contenu).
- « Le chemin » : le bandeau de l'équipe se **loge dans le bandeau du compte** (portail dans `.gl-topbar__bandeau`,
  une `<section>`, pour que le `<header>` du bandeau ne devienne pas un second repère « banner ») : un seul bandeau,
  la barre passe en grille (onglets et compte sur une ligne, l'équipe dessous), le nom du compte se raccourcit.
- Connexion : « Franchir le miroir » en or.
- « Voir l'aide » (`GLHelpPanel`) : `GLButton` secondaire.

### 4. Ce qui ne change pas

Console du prof et administration : rien sous `.gl-table` ni `gl-body--table` (le staff n'a pas la table) ; ForêtMap
non touché (aucun fichier partagé modifié) ; aucun texte, aucun comportement (le portail ne déplace que l'endroit où
le bandeau se peint).

### 5. Captures après (`docs/captures/gl-projection/charte-1/apres/`)

Mêmes écrans, mêmes noms, mêmes formats. Planche avant / après (même nom de fichier dans `avant/` et `apres/`) :

| Écran | Avant | Après |
| --- | --- | --- |
| Barre et carnet | barre sarcelle, pastilles, fond menthe | bois, plaques, feuille de parchemin (`compte-carnet-*`) |
| Le chemin pendant un tour | deux bandeaux | un seul (`compte-chemin-tour-*`) |
| Mon sac | colonne de 646 px au milieu | pleine page (`compte-mon-sac-*`) |
| Nature, caravane, journal | cartes blanches, boutons sarcelle | parchemin, bouton or, filtres en plaques |
| Comprendre le jeu | panneau blanc | feuille de parchemin (`compte-comprendre-*`) |
| Connexion | bouton sarcelle | bouton or (`connexion-*`) |
| Tablette, projection | inchangées à l'œil (boutons secondaires cerclés de laiton) | |

## Étapes écartées (raison)

- **`<button>` natifs → `GLButton`** : fait à la reprise (voir « Reprise »).
- **Compte à rebours dans le bouton désactivé** (« Valider · 6 s ») : c'est un texte (couloir `coherence-1`), non
  touché.

## Choix faits sans demander

- Plaque **ouverte = laiton en relief**, plaque **fermée = parchemin cerclé de laiton**, partout (barre du haut, barre
  basse, sous-onglets) : la même lecture que le bouton principal or.
- La barre basse du téléphone : une **bande de parchemin** (jamais de texte sur le bois).
- La page d'un onglet : une **feuille de parchemin** sur le bois ; « Mon sac » et l'écran d'équipe gardent leur
  matière.
- « Le chemin » : c'est le bandeau **du compte** qui accueille celui de l'équipe (la navigation reste) — le bandeau de
  l'équipe y garde son nom, sa phase, ses bourses et « L'équipe ».
- Accent du site sous la table : `color-mix(laiton-bord 70 %, gravé)` (≈ #72571f, AA sur parchemin), sans littéral
  hexadécimal (cliquet des couleurs).
- Les jetons redondants (`--gl-surface`… recopiés dans chaque carte de la table) sont retirés de `gl-table.css`,
  `gl-tenir.css`, `gl-veillee.css`, `gl-seuil.css` et de la copie de connexion de `gl-theme.css` : la racine les
  porte. C'est ce qui tient le budget du shell (« remplacer, pas ajouter »).

## Contrats de test changés

- Aucun test-id ni texte attendu changé.
- Nouveau : `tests-ui/gl/gl-charte-habillage.test.jsx` (classe de `body` comptée, bandeau logé, un seul repère
  `banner`, trois rangs de bouton sous la table seulement, `gl-charte.css` hors du shell).
- Nouveau sélecteur : `.gl-topbar__bandeau` (une `<section>`), `body.gl-body--table`.
- `e2e/gl-table-de-jeu.spec.js` (`getByRole('banner')` sur le compte pendant un tour) : vert grâce à la `<section>`.
- Reprise : classes retirées `.gl-seuil__sfx`, `.gl-loupe__btn`, `.gl-logout` (menu du compte d'un élève seulement) ;
  les boutons gardent leur nom accessible, leurs `aria-*` et leurs test-id. Assertions ajoutées (`gl-btn--secondary`
  ou `gl-btn--ghost`) dans `GLSeuilView`, `GLTopBar`, `GLLoupeButton`, `GLMarcheDeuxPortes`, `GLTrameBoard`
  (`tests-ui/gl/`).

## Migrations

Aucune.

## Banc (fumée)

`gl:sim:db`, `ensemble-unifie` (5 exéc., graine 14) et `multi-appareils` (5 exéc., graine 14) : **vert** — aucun
arrêt, 0 réponse 5xx, aucune violation, aucune bourse d'une autre équipe, aucun mot interdit. Attendus manqués :
`partGnomes`, `equipesSousVoile`, `carnetComplet`, `doublePlafond` selon les plateaux, déjà manqués au départ ; rien
en plus (le lot ne touche pas au moteur).

## Vérifications (premier passage ; voir « Reprise » pour l’état final)

- `npm run lint`, `npm run format:check` : verts. `npm run test:ui` : 975 fichiers, 8 263 tests verts.
- `npm test` : coupé par mon délai à 25 min (5 233 tests passés) ; 4 échecs hors G&L et hors de ce lot
  (`tests/api.test.js` stats et journal de tâche ForêtMap : 400 à la création ; `tests/mcp-domain-ops.test.js`
  `db_migration_status`) — le lot ne touche aucun code serveur. Les tests G&L et de garde CSS (couleurs, copie de
  connexion, shell à la demande) passent.
- `npm run build` (production) + `npm run check:runtime` : conformes.
- `npm run check:bundle` : **connexion G&L CSS 224,2 → 225,2 Ko** (plafond 228 ; +1 Ko : jetons et boutons de la
  charte, lus aussi par la connexion) ; **shell connecté CSS 340 → 341,8 Ko** (plafond 342), JS 922,3 → 923 Ko.
  Les plaques des sous-onglets et la feuille vivent dans `gl-charte.css`, chargée avec les écrans du compte.
- e2e (verrou) : `gl-table-de-jeu`, `gl-cinq-onglets`, `gl-mon-sac`, `gl-topbar-pseudo-long`, `gl-seuil`,
  `gl-table-connexion-vitrine`, `gl-responsive-accessibility`, `gl-tenir-tablettes`, `gl-tenir-projection`,
  `gl-tenir-roles-du-jour` : verts. `a11y.spec.js` : les écrans G&L passent ; les écrans ForêtMap échouent ici sur la
  connexion admin e2e (401, base locale), hors lot.
- `gl-table-contraste`, `gl-table-typographie` : verts.
- Relecture : pas de sous-agent lançable ici ; grille `gl-relecteur-garde-fous` appliquée au diff : aucun texte
  d'élève nouveau ni changé (seul « Voir l'aide », inchangé, passe par `GLButton`). Pas de contenu scientifique.

## Reprise (18/12)

Demande : passer par `GLButton` les boutons d'action des écrans d'élève ; relancer `npm test` en entier ; fusionner
l'intégration ; banc, e2e, `test:ui`, lint, format, `check:bundle`.

### Boutons convertis (`GLButton`, rangs de `DEC-162`)

| Écran | Bouton | Rang |
| --- | --- | --- |
| Mon sac (`GLSeuilView`) | « Sons activés / Sons coupés » (`aria-pressed` gardé) | secondaire (contour de laiton) |
| Barre du compte (`GLTopBar`, menu sous le nom) | « Mon profil », « Déconnexion » (étaient sarcelle pleine) | secondaire |
| Question (`GLLoupeButton`, dans `GLQcmModal` / `GLQcmPopover`) | « Loupe » | secondaire |
| Marché (`GLMarketView`) | « Les annonces » (`aria-expanded` gardé) | discret (lien) |
| Défis de la Trame (`GLTrameBoard`, deux listes) | « retirer » (nom accessible inchangé) | discret |

Déjà par `GLButton` avant la reprise : tous les boutons d'action de la tablette, du tiroir, de la veillée, de « Mon
sac » (« Lancer », « Rejoindre le chemin », « Fermer »), du Marché, des feuilles, et « Voir l'aide ».

Les règles CSS que ces boutons portaient à la main sont **retirées** (`.gl-seuil__sfx`, `.gl-loupe__btn`, le corps de
`.gl-marche-lien`, celui de `.gl-trame-fleche__retirer`) : `check:bundle` après la reprise, **shell connecté CSS 341,8
→ 341,3 Ko** (plafond 342), JS 923 → 922,9 Ko ; **connexion G&L CSS 225,2 → 224,9 Ko** (plafond 228), JS 358,5 Ko.

Seul changement visible (captures `apres/compte-mon-sac-*` refaites, les autres inchangées à l'œil) : « Sons activés »
passe de la pastille au bouton cerclé de laiton. « Mon profil » / « Déconnexion » (menu ouvert, hors captures)
passent du sarcelle plein au contour de laiton ; la Loupe, du pastel ocre au contour de laiton ; « Les annonces » et
« retirer » prennent l'encre et le soulignement du rang discret.

### `<button>` natifs gardés côté élève, et pourquoi

Ce ne sont pas des boutons d'action au sens de `DEC-162` ; l'habillage les couvre déjà par CSS.

- **Onglets et interrupteurs à plaques** : `GLMobileNav` (barre basse et « Plus »), `GLSousOnglets`,
  `GLBiodiversityView`, `GLEcosystemsView`, catégories de `GLSpellCatalog`, biomes de `GLSpeciesCatalog`, onglets de
  `GLMarketView`, les deux ordres de lecture de `GLSeleneCarnetView` (`.gl-subtabs`, plaques de `gl-charte.css`).
- **Filtres** : « Toutes / Trouvées / Endormies » de `GLSeleneCarnetView` (plaques).
- **Cartes et lignes cliquables** : pages du carnet (`GLSeleneCarnetView`), « Ce soir, tu peux… », gestes et lignes
  repliées de `GLSeuilView` / `GLSeuilBadges`, échanges en cours (`GLMarketView`), portes du Marché
  (`GLMarketPlacePanels`), tuiles d'espèces et de sorts (`GLSpeciesCatalog`, `GLSpellCatalog`,
  `GLSpellCastPickers`), mots des glossaires (`GLGlossaryView`, `GLLoreGlossaryView`), tutoriels
  (`GLTutorialsView`), équipes du choix d'équipe (`GLClassLinkEntry`), tuiles, colonnes et choix de prédiction de la
  veillée (`GLDefiPlayer`, cartes de `GLTrameBoard`), pages à lire de la projection, pions et figurines du plateau
  (`GLGameBoard`, `GLBoardMascot`).
- **Pastilles de mot** (`.gl-glossary-chip`) : `GLQcmModal`, `GLQcmPopover`, `GLSpeciesDetailModal`,
  `GLGlossaryPopover`.
- **Boutons-icônes et commandes du plateau** : bourse de la barre (`GLVitalityDisplay`, `GLVitalityBadge`, un
  compteur qui ouvre la bourse), cloche (`GLNotificationsCenter`), « Comprendre le jeu » du bandeau (`GLHelpDock`,
  plaque ou icône peinte), médaillon et nom du compte (`gl-compte__bouton`), dés (`GLVirtualDicePopover` : − et +),
  zoom et « Recentrer » du plateau (`GLPctMapCanvas`).
- **Liens discrets de la connexion** (`.gl-auth-lien`, `GLAuthView`) : ils sont déjà le rang discret de `DEC-162`
  (`DEC-112`) et prennent l'encre de la carte ou de la pastille où ils sont posés ; `GLButton` « ghost » les
  grossirait (graisse, marge, 48 px) et leur imposerait l'encre de la table, sans les rapprocher de `DEC-162`, en
  ajoutant des surcharges à la feuille de connexion.
- **« Passer l'intro »** (`GLIntroOverlay`) et l'écran d'attente du kiosque (`GLKioskAttractOverlay`) : posés sur le
  noir de la cinématique, hors de la table ; un rang de parchemin y serait illisible.
- `GLVitalityDisplay` : ses boutons − / + (`GLVitalityAdjustButtons`) ne servent qu'à l'administration (feuille des
  équipes) ; rien à changer côté élève.

Console du prof et administration : inchangées (le sablier réglable, la présence, l'interrupteur de la projection,
« Menu » du mode séance, les éditeurs gardent leurs boutons).

### `npm test` en entier (sans limite de temps)

7 928 tests, 7 921 verts, 5 échecs, 2 sautés (30 min). Aucun ne touche au lot (aucun code serveur changé) :

| Échec | Fichier | Sur `origin/main` ? |
| --- | --- | --- |
| « GET /api/tasks côté élève expose assigned_count global » (tâche absente de la liste) | `tests/api.test.js` | **oui** : `origin/main` (`4e5e40cfc`) sur la même base de test échoue au même test ; sur une base neuve, `origin/main` échoue à trois autres tests du même fichier (stats élève, journal de tâche : 400 à la création). Fichier sensible à l'état de la base, ForêtMap. |
| « Relais média — validation des URL » et « téléchargement et cache » (403 au lieu de 200) | `tests/remote-media.test.js` | non, et ma branche non plus **hors de cette copie** : ils passent sur ma branche extraite ailleurs (`/tmp/…/br-wt`). Cause : le chemin de cette copie de travail contient `.claude/` (fichier « caché » que le serveur refuse de servir). Artefact de l'environnement. |
| « Polices locales des fiches tutoriels » (404) | `tests/remote-media.test.js` | idem : passe sur ma branche hors du chemin `.claude/`. |

`tests/mcp-domain-ops.test.js` : **vert** sur ma branche (suite entière et isolé) et sur `origin/main` ; l'échec
`db_migration_status` du premier passage ne s'est pas reproduit.

### Fusion de l'intégration

`origin/claude/gl-projection-integration` avait bougé d'un commit de documentation (`a912cb31f`, `ETAT.md`) : fusionné,
sans conflit, sans code.

### Vérifications de la reprise

- Banc (fumée) : `gl:sim:db`, `ensemble-unifie` (5 exéc., graine 14) et `multi-appareils` (5 exéc., graine 14) :
  **vert** — toutes les exécutions « ok », 0 réponse 5xx, 0 fuite de bourse, aucune violation ni mot interdit.
  Attendus manqués : `equipesSousVoile`, `carnetComplet`, `partGnomes`, `doublePlafond` selon les plateaux, déjà
  manqués au départ ; rien en plus.
- e2e (verrou) : `gl-market`, `gl-profile`, `gl-table-de-jeu`, `gl-tenir-defis-trame`, `gl-tenir-trame-ordre-main`,
  `gl-mon-sac`, `gl-seuil`, `gl-cinq-onglets`, `gl-responsive-accessibility`, `gl-topbar-pseudo-long`,
  `gl-table-connexion-vitrine`, `gl-tenir-tablettes` : **29 verts** ; relevé `gl-charte-1-captures` (phase `apres`)
  vert. Captures des autres chantiers restaurées.
- `npm run test:ui` : 975 fichiers, 8 263 tests verts (dont `gl-table-contraste`, `gl-table-typographie`,
  `gl-charte-habillage`). `npm run lint` : 0 erreur ; `npm run format:check` : vert.
- `NODE_ENV=production npm run build` + `npm run check:runtime` : conformes. `check:bundle` : chiffres ci-dessus.
- Relecture : pas de sous-agent lançable ici ; grille `gl-relecteur-garde-fous` appliquée au diff : aucun texte
  d'élève nouveau ni changé (les libellés convertis sont recopiés tels quels). Pas de contenu scientifique.

## Pour les règles

Rien.

## À relire par Oliv

Aucun texte nouveau. À regarder sur les captures : la barre en bois et ses plaques, la feuille de parchemin, la barre
basse en parchemin au téléphone, le bandeau unique du « chemin ».

## À faire par Oliv après la vague

Rien à poser en prod.

## Ce que les lots suivants doivent savoir

- Un écran d'élève lit la table par ses jetons : `--gl-surface`, `--gl-border`, `--gl-color-accent` valent la
  matière sous `.gl-table` et `body.gl-body--table`. Inutile de les redéclarer dans une carte.
- Une feuille en portail : `body.gl-body--table` (posé par `useGlTableSurLeCorps`). Un nouveau panneau d'élève qui
  n'est pas un `fm-modal-panel` / `gl-help-dialog` / `gl-feui-boite` / `fm-quiz-popover__panel` s'ajoute à la règle
  de `gl-charte.css`, et son composant importe `gl-charte.css`.
- Un composant qui affiche `.gl-subtabs` hors de `GLSousOnglets` importe `gl-charte.css` (sinon pastilles du site).
- `GLTenirEcranEquipe` prend `emplacementBandeau` (élément) ; `GLTopBar` prend `emplacementBandeau` (ref de rappel).
  Le shell les relie sur « Le chemin », table allumée.
- Budget du shell connecté : 341,3 / 342 Ko de CSS après la reprise — presque plus de marge : un style du compte va
  dans une feuille chargée à la demande (`gl-charte.css` ou celle de l'écran).
- Un nouveau bouton d'action d'élève passe par `GLButton` (`primary` or, `secondary` laiton, `ghost` lien) : pas de
  `<button>` natif habillé à la main ; un natif reste réservé aux onglets, filtres, cartes, lignes et icônes.
- `npm test` dans une copie de travail sous `.claude/worktrees/` : `tests/remote-media.test.js` y échoue (chemin
  « caché ») ; il passe ailleurs.
- Idées hors lot : le bandeau « Mon sac » (titre sur la toile)
  pourrait prendre la plaque de titre ; le bloc « Comment fonctionne le marché ? » garde une teinte d'info rosée.
