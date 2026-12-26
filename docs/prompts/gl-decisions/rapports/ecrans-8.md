# Rapport du lot ecrans-8 — La table de jeu II : cinq onglets, « Mon sac » en deux états, surcouches, projection

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite`.

## Commits

| Commit      | Étape                                                                          |
| ----------- | ------------------------------------------------------------------------------ |
| `dcc951ef7` | ecrans-8.1 — cinq onglets dans l'ordre du parcours, « Comprendre le jeu »      |
| `38becfb53` | ecrans-8.2 — « Mon sac », deux états, un seul écran                            |
| `09481cca8` | ecrans-8.3 — les surcouches, une à la fois (+ docs § 8 à 10)                   |
| `ba8b5876f` | ecrans-8.4 — la projection, la vitrine et la connexion (+ docs § 11, changelog) |
| suivants    | fusion de l'intégration (`bb293fccd`, sans code), rapport                      |

Branche créée depuis `origin/claude/gl-decisions-integration` (`ee3514c11`). Fusion finale : seul
`ETAT.md` avait bougé.

## Étapes livrées

- **8.1** — Barre d'un élève : Mon sac, Le chemin, Le carnet, La nature, La caravane
  (`src/gl/constants/app-runtime.js`). Sous-onglets : Pages de la caravane · Mes pages · Le récit ;
  Les biomes · Les espèces · Les mots ; Le Marché · Mon journal · Forum. « Comprendre le jeu »
  remplace le « ? » du dock (`GLHelpDock` → `GLComprendrePanel` : aide de l'écran, Le monde, Les
  règles, Le lexique du voyage, Revoir l'intro, Refaire la visite d'Olu). Icônes peintes
  (`GL_icone_sac`, `_chemin`, `_carnet`, `_nature`, `_caravane`, `_comprendre`, 28 px) ou libellé
  seul, sans emoji, table allumée ; le prof garde ses emoji. Téléphone : Mon sac, Le chemin, Le
  carnet en bas, « Plus » pour le reste. `GLAdventureView`, `GLMondeView`, `GLJoueursView`
  supprimées, remplacées par `GLCarnetView`, `GLCaravaneView`, `GLComprendrePanel` (panneau et
  pages) ; barre de sous-onglets commune `GLSousOnglets`. Garde unique de navigation dans `AppGL`
  (`resolveGlTabDestination`).
- **8.2** — `GLSeuilView` en deux états (`data-etat`, `data-peuple`, `.gl-table`) : fermé pendant
  le tour, ouvert à la veillée, dans l'ordre de la fiche. Habillage dans `gl-seuil.css` (jetons
  de `gl-table.css`). Les marges du copiste reçoivent `tourOuvert` et prennent leur écriture au
  crayon.
- **8.3** — `src/gl/utils/glOverlayQueue.js` et ses branchements (intro, visite d'Olu,
  péripétie, question, retour, gain, badge) ; gains retenus pendant un tour ouvert sur l'écran
  d'équipe ; « Refaire la visite d'Olu » absent pendant ce tour ; bouton « Comprendre le jeu »
  effacé pendant une question ; forum sans message absent pour un élève.
- **8.4** — Projection, connexion et vitrine sur la table de jeu ; `modules` passés à la
  projection et à la vitrine.

## Étapes écartées

- **8.2, point 3, « l'émoji 💎 de "Mon sac" et de `GLButDeLAnnee.jsx` »** : écarté : déjà corrigé
  (ecrans-7 a posé `GLJetonGemme` dans le but de l'année ; `git grep "💎" -- src/gl/components/GLSeuil*`
  ne rend rien). La bourse du sac fermé est un jeton de verre.
- **8.1, point 9, clés d'aide `tab:adventure`, `tab:monde-gl`, `tab:joueurs` de
  `data/gl/help.default.json`** : non touchées. Ces trois entrées (et `tab:nature`) ne s'affichent
  jamais — `tab` vaut toujours un sous-onglet. Les renommer exigeait de changer la liste
  `HELP_ENTRY_KEYS` de `lib/glHelp.js` (hors périmètre : `lib/*`) et de prévoir un alias pour les
  surcharges de prod ; leur texte serait d'ailleurs faux sous le nouveau nom. À décider par le
  couloir contenu (propositions plus bas).
- **8.1, point 11** : aucun libellé de la barre, des sous-onglets ni de « Comprendre le jeu » ne
  nomme le voile (gardé par un test de contenu) : pas de pictogramme à poser.
- **8.3, points 3 et 4** (piste sur place, rien de consultable pendant une question) : vérifiés
  dans le code (`GLGlossaryPopover`, `GLSpeciesDetailModal` : « Revenir au jeu » ; plateau flouté
  et inerte, `is-question-ouverte`), complétés par l'effacement du bouton du dock.

## Table de correspondance des identifiants d'onglet

| Ancien identifiant                                                                                      | Élève                                              | Prof                        |
| ------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --------------------------- |
| `adventure`                                                                                             | Le carnet (premier sous-onglet visible)            | idem                        |
| `joueurs`                                                                                               | La caravane (premier sous-onglet visible)          | idem                        |
| `monde-gl`, `world`                                                                                     | Comprendre le jeu › Le monde                       | idem                        |
| `rules`, `lore-glossary`                                                                                | Comprendre le jeu › Les règles, Le lexique         | idem                        |
| `tutorials`                                                                                             | Comprendre le jeu › Les règles                     | son onglet « Tutoriels »    |
| `spells`                                                                                                | Mon sac (les sortilèges du chapitre y sont)        | son onglet « Sortilèges »   |
| `stats`                                                                                                 | Mon sac, et « Ma bourse et mes progrès » s'ouvre   | son onglet « Statistiques » |
| `journal`                                                                                               | Mon sac                                            | son onglet « Journal »      |
| `biotope`, `biocenose`                                                                                  | La nature › Les biomes, Les espèces                | idem                        |
| `history`, `selene-carnet`, `ecosystemes`, `biodiversite`, `glossary`, `market`, `forum`, `my-journal`  | inchangés                                          | inchangés                   |

Nouveaux identifiants : `carnet`, `caravane` (regroupements), `pages-caravane` (sous-onglet).
`monde-gl` reste l'identifiant des pages de « Comprendre le jeu ». Un identifiant inconnu, ou
fermé pour la session, mène à l'accueil. Pour `docs/reference/gl/` (lot fin-2), la table
« ancien onglet → nouveau » : L'aventure → Le carnet (Histoire → Le récit, Carnet Sélène → Mes
pages, Sortilèges → Mon sac) ; Le monde G&L → Comprendre le jeu (Introduction → Le monde, Règles
du jeu → Les règles, Tutoriels → onglet du prof) ; Les joueurs → La caravane (Marché → Le Marché,
Statistiques → la bourse de la barre) ; Journal → console du prof ; Mon journal → La caravane ;
La nature : Écosystèmes → Les biomes, Biodiversité → Les espèces, Glossaire scientifique → Les
mots.

## Invités et entrées du prof

- **Sessions invitées** (Mode Découverte, vitrine, borne) : barre inchangée (`monde-gl`,
  `discovery`, `nature`, plus `parents` dans la vitrine), emoji gardés. L'entrée « Le monde G&L »
  montre les pages de « Comprendre le jeu » (Le monde, Les règles, Le lexique du voyage) : **les
  tutoriels n'y sont plus**. Le dock d'un invité porte aussi « Comprendre le jeu » (caché sur une
  borne, comme avant).
- **Prof** : Console MJ, Mon sac, Le chemin, Le carnet, La nature, La caravane, puis **Journal,
  Statistiques, Tutoriels, Sortilèges** (les quatre vues qui n'avaient plus d'entrée), puis
  Contenus, Gestion utilisateurs, Gestion mascottes, Réglages plateforme. Le monde, les règles et
  le lexique : par « Comprendre le jeu », comme tout le monde. En aperçu « vue joueur », il a la
  barre d'un élève.

## Les trois vérifications de l'étape 8.2, point 5

1. **« Les pages à lire et à tenir »** : la vue existante du carnet de la chasse
   (`GLCarnetClasseView`, titre « Carnet de la caravane ») est **montée** dans le sac ouvert, quand
   une partie « Tenir à deux » en cours la sert ; le bouton « Lire » suit le droit servi `lire`.
   Pas de renvoi (il aurait fallu un texte).
2. **« Son rôle du jour »** : aucune donnée servie ne dit le rôle d'un élève (ni
   `/api/gl/voyageur/me`, ni l'état du tour) : le sac fermé ne montre pas de rôle.
3. **« Pendant une question »** : l'écran peut le savoir. `tenir.equipe.main` (servi aux membres)
   dit qu'un appareil de l'équipe tient la main pour `repondre`, `fouiller` ou `tenir` ; s'y
   ajoute une question de page restée ouverte sur l'appareil. Le sac se réduit alors à la Loupe
   (si elle est prête ; sinon rien, rien n'est grisé). Limite : sur la surface « tableau », le
   prof ne prend aucune main — le sac fermé y montre toujours sa liste normale.

## Choix faits sans demander

1. **« Comprendre le jeu » = un panneau et trois pages.** Le bouton du dock ouvre un panneau
   (l'aide de l'écran, puis les cinq entrées) ; les trois pages s'affichent dans la zone
   principale, sous les identifiants `world`, `rules`, `lore-glossary`, hors de la barre. Ainsi
   l'aide par onglet et les liens profonds du lexique continuent de marcher.
2. **Trois bulles d'Olu retouchées** (elles nommaient le « ? ») : voir « À relire ».
3. **Sortilèges du chapitre dans « Mon sac »** : `GLSpellsView` y est monté tel quel (titre
   « Sortilèges », nouvelle prop `headingLevel`), seulement si le chapitre en propose.
4. **`stats` mémorisé** : ouvre « Ma bourse et mes progrès » par-dessus « Mon sac », une fois.
5. **Tutoriels d'un élève** : plus d'entrée ; un lien de piste vers un tutoriel mène aux règles.
6. **Sac fermé** : le titre seul (ni phrase d'accueil, ni bouton des sons) ; « le sort
   utilisable à cet instant » = les sorts prêts qui se lancent d'ici (bouton « Lancer ») ; le
   niveau atteint s'annonce à la veillée (la mémoire du niveau vu n'est écrite qu'alors).
7. **Jamais de bloc vide** : sans traversée ni titre, « Mes traversées » est absent (la phrase
   « Tes expéditions terminées viendront se ranger ici… » disparaît, les badges restent) ; un
   regard sans point dit « Observer, nommer, mesurer. » au lieu de « Pour l'instant rien ici :
   observer, nommer, mesurer. » ; un grimoire vide ne s'affiche pas. « Mon expédition » sans
   équipe garde sa phrase (« Ton compagnon t'attend… »).
8. **Annonces** (note au crayon reparue, niveau atteint) : sous « Ce soir, tu peux… ».
9. **Couleurs de la veillée** (repli) : toile = parchemin `#f2e8d5` à 78 % mêlé de cuir `#5a3b25`
   (`color-mix`, à peu près `#d1c2ae`) ; lueur = `#ffb45c` à 40 %, dégradé radial depuis le haut.
   Encre et encre douce AA sur la toile, sous la lueur ou non (test). Un seul littéral nouveau,
   compensé (`--gl-table-bois-uni` réemployée dans son dégradé) : plafond du cliquet inchangé (648).
10. **Habillage de « Mon sac » dans `gl-seuil.css`** (chargée avec la vue), pas dans
    `gl-table.css` : la feuille commune reste légère. Crayon du copiste sous `.gl-table`
    seulement : la fenêtre du prof (grand texte) garde son rendu.
11. **File des surcouches** : le jeu passe toujours (péripétie, question, retour ferment d'office
    une aide ; une annonce cède et paraît ensuite). Les bandeaux du haut et les fenêtres qu'un
    élève ouvre lui-même ne passent pas par la file. Notifications : rang prévu, rien de branché
    (le centre s'ouvre à la demande).
12. **Forum sans message** : absent pour un élève (un appel `GET /api/gl/forum/threads?page_size=1`
    à chaque changement d'onglet, module allumé) ; le prof le garde.
13. **Projection** : le nom et la case restent sur du parchemin, le fanion porte la couleur et le
    médaillon (contraste garanti quelle que soit la couleur d'équipe). Petits textes (mentions) à
    0,75 em du corps de 22 px.
14. **Tests de 8.4** dans `tests-ui/gl/gl-table-projection.test.jsx` (un fichier, trois écrans)
    plutôt que dans les trois tests existants, qui restent verts.

## Fichiers d'autres couloirs touchés (modification minimale)

- `src/gl/components/GLNatureView.jsx` : barre de sous-onglets commune, prop `sansEmoji`.
- `src/gl/components/GLSpellsView.jsx` : prop `headingLevel`.
- `src/gl/components/GLRewardsPanel.jsx` : la célébration prend son tour dans la file
  (`readOnly` tant qu'une autre surcouche est ouverte).
- `src/gl/components/tenir/GLTenirEcranEquipe.jsx` : deux lignes (question et retour tiennent la
  place dans la file), comme la fiche le permet.
- `tests-ui/gl/GLRewardsPanel.test.jsx` : une ligne (`findByTestId`, la célébration arrive un
  rendu plus tard) ; `tests-ui/gl/GLNatureView.test.jsx` : libellés.
- `tests/content/gl-mots-du-voyage.test.js` : registre élève étendu (sept fichiers), deux
  exceptions (« Statistiques », onglet du prof ; message du Marché pour le prof), test des
  onglets récrit.

## Contrats de test changés

- Barre d'un élève : cinq onglets, sans emoji (`.gl-tab-icon` absent ; `.gl-tab-icone` quand
  l'image existe). Plus d'onglet « L'aventure », « Le monde G&L », « Les joueurs », « Journal »,
  « Statistiques », « Tutoriels ». Sous-onglets : libellés ci-dessus ; `role="tablist"` porté par
  un `div` (quatre entrées de moins dans `tests/fixtures/a11y-static-baseline.json`).
- Identifiants DOM : `gl-carnet-subtab-*`, `gl-caravane-subtab-*`, `gl-comprendre-subtab-*`
  (avant : `gl-adventure-*`, `gl-joueurs-*`, `gl-monde-*`) ; ancres `subnav-carnet`,
  `subnav-caravane`, `subnav-comprendre`.
- Dock : bouton « Comprendre le jeu » (`#gl-comprendre-bouton`, classe `.gl-help-btn` gardée) ;
  plus de bouton « Ouvrir l'aide : … ». Test-id `gl-comprendre-entrees`, `gl-comprendre-aide`.
- `GL_MOBILE_PRIMARY_TAB_IDS` : `seuil`, `maps`, `carnet`.
- Prof : `mj` en tête ; `filterGlTabs` prend `chasse` et `forumVide`.
- « Mon sac » : racine `data-testid="gl-seuil"`, `data-etat`, `data-peuple` ; `gl-seuil-sac`,
  `gl-seuil-bourse` ; plus de `.gl-seuil__faces` ; « Mes traversées » absent sans traversée.
- Toast de gain : prop `retenu` ; célébration d'un badge : un rendu plus tard.
- Projection : `gl-projection__team--fanion`, `gl-projection-fanion` ; test-id d'avant inchangés.
- e2e mis à jour : `gl-foundations`, `gl-responsive-accessibility`, `gl-player-journal`.
  Nouveaux : `gl-cinq-onglets`, `gl-mon-sac`, `gl-table-connexion-vitrine`.

## Migrations

Aucune.

## Banc

Régime **fumée**, une passe à la fin (après le dernier commit de code), graine 14, base
`foretmap_ecrans8_sim`, `gl:sim:db` relancé avant chaque scénario. **Vert.**

- `ensemble-unifie` (2 classes × 5) : 10 exécutions `ok`, `echecs` 0, aucune 5xx, aucune fuite de
  bourse, aucune assertion en échec. Attendus : moyenne P1 8/11, P2 7/10, P3 8/10, P4 8/11 ;
  difficulté P1 10/10, P2 7/9, P3 8/9, P4 8/10 — les mêmes manqués qu'au rapport d'ecrans-7
  (`equipesSousVoile`, `carnetComplet`, `partGnomes`, `doublePlafond`).
- `multi-appareils` (5) : 5 exécutions `ok`, `echecs` 0, aucune 5xx, aucune fuite. Attendus 9/12.
- Le lot ne touche ni au moteur ni au serveur. Le compteur « mots du corpus » (non bloquant) ne
  relève que « corbeau » dans les pages de Sélène, admis.

## Vérifications

- `npm run lint` (0 erreur), `npm run format:check` : verts.
- `npm run test:ui` : 900 fichiers, 7 170 tests, verts.
- `npm test`, `npm run test:content` : voir « Dernière passe » en bas de ce rapport.
- `NODE_ENV=production npm run build`, `npm run check:runtime` : conformes.
  `npm run check:bundle` : 509,9 Ko de JS, 356,8 Ko de CSS — **inchangés**. `gl-table.css` :
  21,4 Ko de source, **13,1 Ko minifiée, 3,1 Ko compressée** (9,1 / 2,4 avant le lot).
- e2e (sous le verrou, chromium) : voir « Dernière passe ».
- Captures (replis) : `docs/captures/gl-decisions/ecrans-8/` — barre (ordinateur, téléphone),
  « Comprendre le jeu », « Mon sac » fermé (Gnome, Licorne) et ouvert, marges du copiste,
  projection (et « Le voile avance »), connexion, vitrine.
- Relecture : pas d'outil de sous-agent dans cette session ; grille de `gl-relecteur-garde-fous`
  appliquée à la main (ci-dessous). `gl-relecteur-science` : sans objet.

### Relecture garde-fous (grille appliquée à la main)

- Chaînes nouvelles ou changées (libellés d'onglet, entrées de « Comprendre le jeu », trois
  bulles d'Olu, « Observer, nommer, mesurer. ») : aucun mot interdit (`findForbiddenString`,
  test), aucun emoji, aucun point médian ; registre élève de `gl-mots-du-voyage` étendu.
- Voile : pictogramme fixe et décoratif, à côté du texte, en projection ; aucune forme, aucune
  ombre, aucune couleur sombre ne le figure ; la lueur de la veillée est claire (test).
- Bourses : celle de l'élève, sur son propre sac ; rien en projection (test : ni jeton, ni
  compte). En « Tenir », gemmes seules.
- Droits : aucune route, aucun droit ; « Lire » suit le droit servi ; rien de grisé.
- Attentes : la file a sa sortie (le jeu passe) ; le sac fermé garde la barre et le bandeau
  « Rejoindre mon équipe ».
- Surface « tableau » : le sac se ferme aussi (la fiche le demande) ; rien d'autre ne change.
- Adresse : « tu » dans « Mon sac », « vous » en projection, inchangés.

## Pour le § 0 des règles

- « 24/11 : navigation d'un élève en cinq onglets (Mon sac, Le chemin, Le carnet, La nature, La
  caravane) et "Comprendre le jeu" ; "Mon sac" en deux états (fermé pendant le tour, ouvert à la
  veillée) ; une seule surcouche à la fois, le jeu passe toujours (`docs/GL_TABLE_DE_JEU.md`,
  § 8 à 11). »

## À relire par Oliv

- **Trois bulles d'Olu retouchées** (le « ? » n'existe plus) :
  - relance : « « Comprendre le jeu » me rappelle, sur n'importe quel onglet. Je ne suis jamais
    loin — c'est un peu ma spécialité. » ;
  - accueil (élève) : « « Comprendre le jeu », en bas à droite de chaque écran. Un clic et je
    réexplique, autant de fois qu'il faudra. » ;
  - accueil (prof) : « « Comprendre le jeu », sur chaque écran, rouvre l'aide et cette visite.
    Les textes se réécrivent depuis Contenus. »
- **« Observer, nommer, mesurer. »** / « Raconter, relier, se souvenir. » à la place de « Pour
  l'instant rien ici : … » ; la phrase des traversées vides retirée (choix 7).
- **Bulles et aide à écrire** (aucune n'est écrite) — propositions :
  - « Le carnet », bulle : « Tu es dans « Le carnet » : les pages de la caravane, les tiennes,
    et le récit. C'est ici que tout ce qu'on retrouve se range. » ; aide : « Trois entrées : les
    pages que la caravane cherche et tient, celles que ton équipe a retrouvées, et le récit du
    chapitre. »
  - « La caravane », bulle : « Tu es dans « La caravane » : le Marché et ton journal. Rien
    d'obligatoire ici. » ; aide : « Ce qui se passe entre vous : le Marché, ton journal, et le
    forum quand il est ouvert. »
  - « Pages de la caravane » n'a ni aide ni visite.
- **Titres d'aide** (`data/gl/help.default.json`) : le panneau montre l'aide sous le libellé de
  l'onglet (« Les biomes »…), mais les textes disent encore « écosystèmes », « glossaire »,
  « Carnet de Sélène » — à relire par le couloir contenu.
- **Phrase d'accueil du sac fermé** : aucune. Proposition : « Ton équipe est en chemin. »
- **Ordre du sac ouvert** : celui de la fiche ; les annonces (note au crayon, niveau) sous « Ce
  soir, tu peux… ».
- **Le carnet de la caravane dans le sac ouvert** : la vue entière, avec ses boutons « Lire ».
- **Forum sans message caché à un élève** : il ne peut plus écrire le premier ; le prof ouvre.
- **Tutoriels** : plus d'entrée pour un élève ni pour un invité.
- **Titre « Sortilèges »** dans « Mon sac » (la fiche disait « Mon grimoire » comme repère).
- Les cinq onglets, « Comprendre le jeu » en panneau, et « une surcouche à la fois » sont des
  choix de Claude entrés sous « plus de gel ».

## Questions (prod, non lue)

- Y a-t-il en prod des surcharges `content.tour` des bulles « relance » et « accueil », ou des
  parcours `hub-adventure`, `hub-monde`, `hub-joueurs` ? Une surcharge qui dit encore « ? »
  l'emporterait sur le texte versionné.
- Les modules `tutorials_enabled` et `forum_enabled` sont-ils allumés en prod ? (Tutoriels : plus
  d'entrée d'élève ; forum : caché tant qu'il est vide.)

## À poser en prod

Rien.

## À faire par Oliv après la vague

- Téléverser dans la médiathèque : `GL_icone_sac`, `GL_icone_chemin`, `GL_icone_carnet`,
  `GL_icone_nature`, `GL_icone_caravane`, `GL_icone_comprendre` ; `GL_sac_gnome_ferme`,
  `GL_sac_gnome_ouvert`, `GL_sac_licorne_ferme`, `GL_sac_licorne_ouvert`, `GL_veillee_toile`
  (facultatives) ; `GL_icone_voile`. Sans elles, tout marche en replis.
- Regarder la projection au fond de la salle : fanions et bandeau lisibles à 8 m ?
- Ouvrir un compte d'élève pendant un tour, puis le soir : le sac fermé, puis ouvert.
- Si l'habillage gêne : le réglage « Table de jeu » le coupe (la navigation et les deux états du
  sac restent).

## Ce que les lots suivants doivent savoir

- **Navigation** : n'ajoutez pas d'onglet d'élève. Un identifiant d'onglet passe par
  `resolveGlTabDestination` ; un nouvel ancien identifiant s'ajoute à `GL_LEGACY_TAB_ALIASES` ou
  `GL_PLAYER_TAB_ALIASES` (`src/gl/utils/glAppShellHelpers.js`). Sous-onglets : `GLSousOnglets`
  (passez `data-gl-tour="subnav-…"` en clair, le test des ancres le cherche dans la source).
- **Surcouches** : toute surcouche automatique nouvelle (plumes, moments forts, lanterne) appelle
  `useGlOverlay(rang, ouverte)` et ne se montre que quand il rend vrai ; un état de la carte du
  moment tient la place sans attendre. `useGlOverlayActiveKind()` dit ce qui est montré.
- **ecrans-9 / ecrans-10 / ecrans-11** : `tourDuSac` (`AppGL`) dit si un tour est ouvert pour la
  partie de l'élève, quelle que soit la surface, et si une question est en cours ;
  `tourSurEcranEquipe` dit « tour ouvert, sur l'écran d'équipe ». La projection et la vitrine
  reçoivent maintenant `modules`. Corps de 22 px en projection (`.gl-projection.gl-table`).
- **ecrans-11** (couleur du monde, nuit polaire) : la veillée du sac est une lueur de feu,
  indépendante de l'état du monde — ne la teintez pas.
- **contenu** : `HELP_ENTRY_KEYS` (`lib/glHelp.js`) garde `tab:adventure`, `tab:monde-gl`,
  `tab:joueurs` (jamais affichées) ; pas d'entrée pour `pages-caravane`.
- **fin-2** : décrire dans `docs/reference/gl/` les cinq onglets, « Comprendre le jeu », les deux
  états du sac (table ci-dessus).
- Les e2e partagent la base de `npm test` : ne les lancez pas en même temps (une zone de chasse
  laissée par un e2e fait tomber `tests/gl-page-temoin-rang.test.js`).

## Dernière passe

Après la fusion de l'intégration (`bb293fccd`, sans code), sur une base de test recréée.

- `npm test` : 7 318 tests, 7 312 réussis, **4 échecs, tous hors G&L et connus** (relais média
  et polices locales des tutoriels, réseau fermé). Au départ du lot : 6 échecs
  du même ordre. Aucun test G&L en échec.
- `npm run test:content` : 271 tests, 262 réussis, 0 échec (9 sautés).
- e2e (sous le verrou, `--project=chromium`), 22 fichiers : `gl-seuil`,
  `gl-responsive-accessibility`, `gl-foundations`, `gl-market`, `gl-player-journal`, `gl-stats`,
  `gl-player-full-cycle`, `gl-demo-modes`, `gl-guest-discovery`, `gl-intro`,
  `gl-tenir-projection`, `gl-tenir-tablettes`, `gl-rewards`, `gl-cinq-onglets`, `gl-mon-sac`,
  `gl-table-connexion-vitrine`, `gl-table-de-jeu`, `gl-copiste-marges`, `gl-tenir-escalier`
  (vert du premier coup), `gl-tenir-ecrans-relus`, `gl-game-flow`, `gl-histoire` : **47 verts**,
  1 sauté (déjà sauté avant le lot). `gl-histoire` (hors de la liste de la fiche) est d'abord
  tombé parce que `npm test`, lancé juste avant sur la même base, y laisse
  `modules.journal_enabled` à faux — « Le récit » suit ce module, comme « Histoire » avant le
  lot ; rejoué module allumé : 2 verts.
- Un incident de banc d'essai, sans rapport avec le lot : lancer les e2e **pendant** `npm test`
  (même base) fait tomber `tests/gl-page-temoin-rang.test.js` (zones de chasse laissées par un
  e2e). La passe ci-dessus les a lancés l'un après l'autre.
