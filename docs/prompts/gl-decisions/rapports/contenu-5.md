# Rapport du lot contenu-5 — Lexique du voyage, pages servies, vitrine, « +1 » du journal, traces de passage

## État

`faite`.

## Commits

| Commit      | Étape                                                                         |
| ----------- | ----------------------------------------------------------------------------- |
| `ff117e50f` | contenu-5.1 — le lexique du voyage filtré par monde                           |
| `da9607f80` | contenu-5.2 — le lexique ne sert plus les notes d'auteur aux élèves           |
| `42a201a78` | contenu-5.3 — pages servies : base neuve et « Mon sac » (migration 399)       |
| `34796bbb9` | contenu-5.4 — la vitrine montre le premier monde, sans message d'administration |
| `cc4d7a82e` | contenu-5.5 — le « +1 regard du loin » de « Mon journal »                      |
| `8e77a8cd6` | contenu-5.6 — les traces de passage                                           |
| `271c455fe` | contenu-5.6 — `docs/API.md` : la route des traces (oubliée du commit d'étape)  |
| `8cdb2b822` | contenu-5.7 — « Mon sac » dans les catalogues                                 |
| dernier     | changelog.d, captures, rapport                                                |

Branche créée depuis `origin/claude/gl-decisions-integration` (`3c790a24e`, fusion d'ecrans-6). Rien de
nouveau sur l'intégration à la fin du lot (`git fetch` : aucun commit), donc aucune fusion.

## Étapes livrées

- **5.1** — `isLoreTermVisibleToAudience(row, { isMj, maxSpoilerLevel, maxPlateau })` porte la règle
  (`isLoreScopeOpenForPlateau`, exportée) ; `routes/gl/lore.js › resolveLoreAudience` calcule
  `maxPlateau` : élève → `MAX(gl_chapters.plateau_number)` de ses parties (`gl_team_members` → `gl_games`
  hors `draft`) ; tablette d'équipe (seul chemin possible : les termes joints aux questions de lore, sous
  `gl.read`) → le plateau de sa partie ; tout autre invité → aucun. Les **cinq chemins** lisent
  `chapitre_scope` : liste, index des liens, fiche, termes liés, `loadLoreGlossaryLookupForQcm`.
  `/admin/glossary/terms` inchangé. Fiche hors monde : `403` « Terme non disponible pour l'instant » (même
  réponse que le plafond).
- **5.2** — `GET /glossary/:code` retire `role_recit`, `correspondance_reelle`, `source` pour qui n'est pas
  `gl_admin`. Vérifié : la liste et l'index ne servent pas ces colonnes (ni avant, ni après ; assertion dans
  le test). `GLLoreGlossaryPopover` : prop `isStaff` (défaut faux), posée par `AppGL` avec
  `showStaffAdminUi` (le staff en aperçu « élève » ne les voit pas). Test de contenu
  `tests/content/gl-lexique-lore.test.js`.
- **5.3** — Migration `399_gl_pages_servies.sql`, quatre blocs dans l'ordre de la fiche. Le texte I.1 est
  déplié depuis `sources/pages-servies.md` (un paragraphe ou une puce par ligne : `marked` est réglé
  `breaks: true`, un retour simple ferait un saut) ; le test recalcule ce dépliage depuis la source et
  compare la page entière.
- **5.4** — `pickGuestChapter` (exportée de `useGlGameRuntime.js`) : plus petit `plateau_number` non nul,
  sinon le premier. `GLSpeciesCatalog` : prop `isStaff` ; `GLBiodiversityView` lui passe
  `canManageContent`. Image d'accueil : **écarté : déjà monté** (`GLBrandHub`, bloc
  `.gl-brand-hub__hero`) ; un test UI vérifie qu'elle n'apparaît qu'une fois.
- **5.5** — `lib/glVoyageur.js › loadJournalCount` (la requête sortie de `loadVoyageurCounts`, qui
  l'appelle) ; `POST` et `PUT /me/articles` lisent le compte avant et après, et ajoutent `voyageurGain`
  (`voyageurGainFor(req.glAuth, ['journal'])`) s'il monte. Écran : rien (capture : la pastille s'affiche).
- **5.6** — Route `GET /api/gl/learning/traces/:resourceType/:ref` (sous `requireGlAuth`) ;
  `src/gl/components/GLTracePassage.jsx` monté dans `GLSpeciesDetailModal` (même condition que le bouton :
  `learningProgress` et pas en lecture seule) et dans `GLSeleneCarnetView` (même condition que
  `GLLearnAndImport`). Le composant lit la session (`getGlSession().auth.userType === 'gl_player'`) : sans
  compte d'élève, aucun appel, rien de rendu. Ajouté au `REGISTRE_ELEVE` de `gl-mots-du-voyage`.
- **5.7** — Les quatre fichiers du tableau, plus la phrase d'Olu citée par le README (l. 204, devenue
  fausse). Exception `olu-pf-comptes` retirée de `LISTE_BLANCHE_CATALOGUES` : la règle `\bSeuil\b` d'ecrans-6
  couvre déjà les champs visibles des catalogues ; aucun test nouveau.

## Étapes écartées (raison)

- 5.4, image d'accueil de l'écran de connexion : déjà montée par `GLBrandHub` (fiche : « écarté : déjà
  monté »).
- 5.1, tablette d'équipe sur les routes du lexique : aucune route ne lui a été ouverte (ecrans-4 a ouvert la
  piste, pas le lexique) ; elle reçoit toujours `403 guestBlocked`, le test l'attend.

## Constats revérifiés

- `git grep -n gl_content_pages -- migrations` : 080, 168, 393 (`mig-regles-roles`), et désormais 399.
- Base de dev après `db:init`, avant la 399 : `deux-peuples | seed:G1`, `rules | seed | ## Règles
  essentielles\n\n1. Le Maître du Jeu (MJ) pilote la partie.…`, `spells | seed`, `world | seed | Bienvenue
  dans **Gnomes & Licornes**…`. Après : `rules | seed:pages-servies | Gnomes & Licornes dure toute
  l'année…` (section « ## Mon sac »).
- La 393 ne fait rien sur une base neuve (sa garde ne tient pas sur l'amorce 080) ; la 399 vient après.
- `GLContentPage` rend par `renderMarkdownToSafeHtml` (`marked`, `breaks: true`) : un retour à la ligne
  simple fait un saut. D'où le dépliage.
- `requireGlAuth` refuse tout invité : vrai ; `requireGlAuthOrTeam` n'est posé sur aucune route du lexique.

## Choix faits sans demander

- Les ajouts de la fiche, appliqués tels quels : `0` = `tous` ; `fin` et toute portée non numérique au prof
  seul ; partie `draft` hors compte ; le lecteur ne se compte pas ; trace sur le compte d'un élève seul ;
  « une page » = une page du carnet ; gain du journal `{ proche: 0, loin: 1 }`.
- Une partie terminée (`ended`) compte dans « le plateau le plus avancé » (monde déjà traversé).
- Tablette d'équipe : `maxPlateau` = plateau de sa partie, sur le seul chemin qui peut la servir (termes
  joints aux questions de lore).
- `updated_by = 'seed:pages-servies'` sur la page posée par le bloc A (base neuve). Le bloc D ne touche pas
  `updated_by` (en prod, la page a été posée par le connecteur).
- Bloc C, épilogue : la ligne est retirée puis les retours à la ligne de fin sont rognés (`TRIM(TRAILING
  '\n' …)`).
- Phrase d'Olu : **reprise d'ecrans-6** (`tenirTextes.js`), qui diffère du tableau de la fiche par
  l'apostrophe seulement : « s’ouvrent » (typographique) au lieu de « s'ouvrent ». C'est la seule apostrophe
  typographique de `olu-lignes.json`.
- Test de contenu du lexique : un témoin écarte une base importée du tableur (`LR0003` de portée `5` :
  tableur ; `4` : prod). Sans ce témoin, la base de test (tableur d'avant le 24/11) échoue sur une quarantaine d’écarts —
  c'est attendu, le tableur garde les anciens textes.
- `AppGL.jsx` et `GLBiodiversityView.jsx` (hors liste) : une ligne chacun, pour passer `isStaff`.
- Trace dans la fiche d'espèce : à droite du bouton, dans la rangée d'actions de l'en-tête (pas de CSS
  nouveau : `gl-hint`).

## Contrats de test changés

- `GET /api/gl/lore/glossary`, `/glossary/link-index`, `/glossary/:code` (+ `relatedTerms`), termes
  `loreGlossaryTerms` des questions de lore : filtrés par monde pour un lecteur non staff ;
  `/glossary/:code` sans `role_recit`, `correspondance_reelle`, `source` pour un lecteur non staff.
- Chapitre des invités : le plus petit `plateau_number` non nul.
- `POST` (201) et `PUT /api/gl/player-journal/me/articles…` : `voyageurGain` quand le compte monte.
- Nouvelle route `GET /api/gl/learning/traces/:resourceType/:ref` → `{ count }`.
- `olu-pf-comptes` : « Le Marché et « Mon sac » s’ouvrent depuis le compte de chacun. »
- Page `rules` : section « ## Mon sac ».
- `GLSpeciesCatalog` sans biome : « Les espèces de ce monde arrivent bientôt. » hors staff ;
  l’ancien test « affiche un hint si aucun biome catalogue » devient deux tests, staff et élève.
- `GLLoreGlossaryPopover` : prop `isStaff` ; test-id nouveau `gl-trace-passage`.
- `tests/content/gl-mots-du-voyage.test.js` : `GLTracePassage.jsx` au registre élève ; exception
  `olu-pf-comptes` retirée.

## Migrations

- Étiquette `mig-pages-servies` → fichier `399_gl_pages_servies.sql` (premier numéro libre au-dessus de
  `398` sur l'intégration et `main`). `sql/schema_fingerprint.json` régénéré sur une base fraîche
  (`migration` = `399_gl_pages_servies.sql`).
- Blocs qui ont écrit sur ma base (base neuve) : **A** (pose la page) puis **D** (renomme la section) ; B et
  C : rien. En prod, attendu : **D seul**.

## Banc

Régime **fumée**, une passe à la fin (base `foretmap_contenu_5_sim`, `gl:sim:db` rejoué avant chaque
scénario).

**Banc vert.** `ensemble-unifie` (5 × 2 classes, graine 14) : 10 exécutions sur 10 jusqu'au bout, 0 échec,
0 réponse 5xx, 0 fuite de bourse, invariants tous vérifiés. `multi-appareils` (5, graine 14) : 5 sur 5, mêmes
zéros. Mots interdits (mode `souple`) : seul « corbeau » est relevé, dans les pages de Sélène
(`feuilletRevealed`, évènements de lecture), nom commun admis par décision ; rien dans un texte
d'interface.

Attendus (avertissements) : `ensemble-unifie` moyenne P1 8/11 et P2 7/10 (`equipesSousVoile`,
`carnetComplet`, `partGnomes`), P3 8/10, P4 8/11 (`doublePlafond`) ; difficulté P1 10/10, P2 7/9, P3 8/9,
P4 8/10 ; `multi-appareils` P1 9/12 (`equipesSousVoile`, `carnetComplet`, `partGnomes`). Mêmes manqués
qu'au rapport d'ecrans-6 pour `ensemble-unifie` ; `carnetComplet` en plus en `multi-appareils` (scénario
parallèle, variable : contenu-2, contenu-3 et contenu-4 l'ont aussi relevé). Ce lot ne touche ni au moteur
ni aux réglages ni au banc : aucun attendu manqué ne vient de lui.

## Vérifications

Toutes les commandes sur les bases du lot (`foretmap_contenu_5_*`, forcées à chaque commande par un
lanceur ; la forme `. env.sh && …` est refusée dans un arbre de travail isolé).

- `npm run lint` : 0 erreur (318 avertissements, déjà là) ; `npm run format:check` : vert.
- `npm run test:ui` : 7051 / 7052 ; l'échec, `MusicPlayer (projection) › changement de biome`, passe seul
  (8/8) — instable sous charge (`npm test` tournait en même temps), hors lot.
- `npm test` : 7235 / 7246, 9 échecs, tous hors G&L : `api.test.js` (stats `/me`, journaux de tâche :
  `400` à la création, déjà rouges au départ), `remote-media.test.js` (relais média, polices : déjà rouges
  au départ, réseau), `tasks-group-visibility` et `tasks-importance` (verts rejoués seuls). Les tests du lot
  (`gl-lore-glossary-monde` 10, `gl-migration-pages-servies` 6, `gl-learning-traces` 4,
  `gl-player-journal` 24, `gl-migration-regles-roles`, `gl-contenu-servi-avant-acquis`, `gl-lore-*`) :
  verts.
- `npm run test:content` : 258 verts, 13 sautés, 0 échec (`gl-lexique-lore` sauté : base du tableur).
- `NODE_ENV=production npm run build` puis `npm run check:runtime` : conforme. `npm run check:bundle` :
  509,9 Ko pour 510 (inchangé ; aucun CSS ajouté).
- e2e (sous le verrou, chromium) : `gl-guest-discovery`, `gl-player-journal`, `gl-content` : 12 / 12.

## Comptes à rendre

- Fiches du lexique visibles d'un élève (base de test, lexique du tableur : 49 fiches actives, 38 hors
  `secret` ; plafond `recit`) : sans partie 25, plateau 1 : 26, plateau 2 : 30, plateau 3 : 32, plateau
  4 : 35. Les 3 restantes : portée `5` dans le tableur (dont `LR0003` « l'Effacement », `4` en prod) ; les
  2 de portée `fin` ne se lisent que chez le prof. Ma base de dev n'a pas de lexique (`db:init` n'en sème
  pas) : capture faite sur huit fiches semées pour l'occasion.
- Occurrences de « Seuil » dans `data/gl/tenir/` : aucune dans les JSON (exemple compris) ; trois dans
  `README.md` (l. 177 « titres individuels du Seuil », l. 274 « niveau du Seuil », l. 314 « écran d'équipe,
  Seuil »), hors du périmètre de la fiche (seule la ligne de la garde-robe y était).

## Captures

`docs/captures/gl-decisions/contenu-5/` (base du lot, semée à la main, prod jamais touchée) :
`connexion.png` (l'image d'accueil n'est pas posée sur la base locale : la carte seule),
`vitrine-nature-ecosystemes.png` et `vitrine-nature-biodiversite.png` (`?demo=parents` : le chapitre des
Tropiques africains est servi, devant « ttt » d'ordre 0 ; la visite d'Olu passe par-dessus),
`lexique-eleve-plateau-1.png` (huit fiches semées dont les quatre visages : seules les quatre de portée
`tous`/`0` paraissent), `fiche-espece-trace.png` (« 4 de la caravane ont déjà étudié cette espèce. »),
`page-carnet-trace.png` (« 4 de la caravane ont déjà lu cette page. »), `journal-pastille.png`
(« +1 regard du loin »). Pas de capture « avant » (le code d'avant n'a pas été servi localement).

## Relecture

Pas d'outil de sous-agent dans cette session : grille de `.claude/agents/gl-relecteur-garde-fous.md`
appliquée à la main sur le diff des textes et des JSON. `gl-relecteur-science` : sans objet (aucun contenu
scientifique changé : les grimoires et les règles sont du récit et des règles de jeu).

- Aucun mot de `glGardeFousCore` dans les textes nouveaux (traces, catalogue d'espèces, phrase d'Olu) ; les
  textes de la page des règles et des grimoires viennent mot pour mot de `sources/pages-servies.md`.
- Les traces ne donnent qu'un nombre, à la classe, sans le lecteur ; rien à la projection ni à la tablette.
- Le gain du journal est un point de regard (voyageur), pas une gemme ; aucune ressource ne bouge.
- Points relevés, laissés (textes d'Oliv, mot pour mot) : voir « À relire par Oliv ».

## Pour le § 0 des règles

- « 24/11 (I4) : le lexique du voyage ne montre à un élève que les fiches de son monde et des mondes déjà
  traversés (`chapitre_scope` ≤ plateau le plus avancé de ses parties ; `tous`, `0`, vide pour tous ; `fin`
  au prof seul). »
- « 24/11 (QV5) : les notes d'auteur d'une fiche du lexique (rôle récit, correspondance réelle, source)
  sont réservées au prof. »
- « 24/11 (I8) : la vitrine des invités montre le premier monde ; aucun message d'administration. »
- « 24/11 : « +1 regard du loin » à l'article de « Mon journal » qui compte ; traces de passage (nombre de
  la caravane, sans prénom, rien en projection). »

## À relire par Oliv

- **Page « Les règles du jeu »** (texte I.1, mot pour mot) : « traverse Quatre mondes » (majuscule en milieu
  de phrase) ; « Ta caravane, c'est toute ta classe » (le mot « classe » sur une page d'élève) ; la page dit
  « tu » mais cite le moment « **À vous de jouer** » ; elle ne dit ni le « +3 sous le voile » ni la sonde.
- **Section « Mon sac »** : intitulé et première phrase de la fiche, posés tels quels.
- **Phrase d'Olu** : « Le Marché et « Mon sac » s’ouvrent depuis le compte de chacun. » (apostrophe
  typographique, reprise d'ecrans-6).
- **Portée `fin`** (`LR0033`) : posée « prof seul ». **« les quatre visages »** (`LR0046`), portée `tous` :
  dans le tableur, sa définition complète nomme les quatre visages (le test de contenu le relèverait sur une
  base qui garde ce texte) ; en prod, simulé passant le 24/11.
- **Grimoires** : « le Souffle prend le visage de la Grise / du Silence », « prend deux visages » (verbe
  d'agent ou non).
- **`GLSpellCatalog.jsx`** (l. 146-147) : « Un MJ peut en choisir… » montré à tous ; proposition « Les
  sortilèges de ce monde arrivent bientôt. » (non changé).
- Vu en passant, hors lot : l'en-tête du lexique d'un élève dit encore « Lexique du lore » et « (distinct du
  glossaire SVT) » ; l'en-tête de « Mon journal » dit « Le maître du jeu peut te consulter » ; l'en-tête du
  compte montre « ❤️ 3 » (cœurs).

## À faire par Oliv après la vague

- Vérifier qu'il ne reste aucun écart de catalogue (`olu-lignes`, `parures`, réglages par défaut s'ils se
  synchronisent) ; synchroniser à la main s'il en reste un.
- Relire « Les règles du jeu » dans l'app : la 399 n'y renomme que la section « Mon sac » (garde D).
- Vitrine `?demo=parents` en navigation privée : « La nature » montre les Tropiques africains, aucun message
  d'administration.
- Compte d'élève de démonstration au plateau 1 : le lexique ne nomme aucun visage ; ensuite seulement,
  remettre `gameplay.lore_spoiler_max_level` à `recit` si vous l'aviez baissé.
- Ne plus réimporter le lexique depuis le tableur (`data/gl/glossaire-lore-gnomes-et-licornes.xlsx`) : les
  textes d'avant reviendraient.

## À poser en prod

Rien (aucun réglage, aucune donnée). **À relire en prod par l'orchestratrice** (lecture seule) : faire tourner
la requête de `tests/content/gl-lexique-lore.test.js` sur les fiches actives hors `secret` (le lot n'a pas
accès à la prod) ; vérifier après déploiement que `rules` contient « ## Mon sac » et plus « ## Le Seuil ».

## Ce que les lots suivants doivent savoir

- **fin-1** : lignes pour le § 0 ci-dessus ; `docs/GL_TENIR_A_DEUX.md` (table des migrations) ne cite pas
  la 399 ; trois « Seuil » restent dans `data/gl/tenir/README.md` (l. 177, 274, 314).
- **fin-2** : `docs/reference/gl/guide-du-mj.md` (l. 730) cite encore « Le Marché et le Seuil
  s'ouvrent… » ; docs de référence : traces de passage, « +1 » du journal, lexique par monde, notes
  d'auteur au prof.
- Toute vue nouvelle d'un compte d'élève qui monte `GLTracePassage` n'a rien à faire : le composant se tait
  hors compte d'élève. Un test qui monte la fiche d'espèce ou le carnet en simulant `apiGL.js` doit exposer
  `getGlSession` dans son simulacre.
- `isLoreTermVisibleToAudience` sans `maxPlateau` ferme toute portée numérique : tout nouvel appelant doit
  passer l'audience de `resolveLoreAudience`.
- Les cinq exceptions de catalogue de `gl-mots-du-voyage` (`olu-14`, `SL027`, `SL050`, `trame-reparer`,
  `ep-III-03`) attendent toujours un avis d'Oliv : non touchées.
