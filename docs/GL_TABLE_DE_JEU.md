# Gnomes & Licornes — la table de jeu

> Direction artistique « un jeu de plateau qui s'anime » (décisions 34, 38 et 40 de l'addendum 4,
> 24/11/2026). Posée par le lot `ecrans-7` du chantier G&L « décisions » ; le lot `ecrans-8` y
> ajoute la navigation en cinq onglets (§ 8), « Mon sac » en deux états (§ 9), les surcouches
> (§ 10), puis la projection, la vitrine et la connexion (§ 11).

Partout où un élève regarde, l'écran devient une table de jeu : le plateau peint est posé sur du
bois, les textes sont sur du parchemin ou des plaques de laiton, la gemme est une seule image
(`GL_icone_gemme`, `DEC-114`), et chaque équipe joue dans le cadre de son peuple — chêne pour les Gnomes, argent pour les
Licornes. La console du prof et les réglages restent l'outil ForêtMap (décision 34). **Aucune
règle du jeu ne change.**

## 1. Où vit le code

| Élément                                                    | Fichier                                                                                                                                                                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Feuille de la table (tout sous `.gl-table`)                | `src/gl/styles/gl-table.css`, importée par `src/gl/main.jsx` après `gl-tenir.css`                                                                                                                |
| Seul endroit qui pose la table (classe, variables d'image) | `src/gl/utils/glTableDeJeu.js` (`useGlTableDeJeu`, `tableDeJeuActive`, `peupleDeLEquipe`, `plaqueDeRole`)                                                                                        |
| Icône peinte de la médiathèque, ou rien                    | `src/gl/components/GLIconePeinte.jsx` (`useIconePeinte`)                                                                                                                                         |
| Racines qui portent `.gl-table`                            | `GLTenirEcranEquipe` (tablette d'équipe et écran d'équipe du compte d'un élève, avec `data-peuple`) ; la racine `.gl-app` du compte d'un élève (`AppGL`, jamais pour le staff ni pour un invité) |

Rien ne vit dans `src/shared/styles/*` ni dans `src/index.css` (budget de l'écran de connexion
de ForêtMap). La feuille pèse 13,1 Ko minifiée (3,1 Ko compressée) après le lot ecrans-8 ;
l'habillage de « Mon sac » vit dans `src/gl/styles/gl-seuil.css`, chargée avec sa vue.

## 2. L'interrupteur « Table de jeu »

Réglage `modules.table_de_jeu_enabled` (booléen, défaut vrai ; clé client `tableDeJeuEnabled`),
dans les réglages des modules : « Table de jeu (habillage, animations, plumes de l'oiseau) ».

- **Éteint** : la classe `.gl-table` n'est posée nulle part, et rien de la feuille ne s'applique.
  Tout rend l'affichage d'avant : plaque de rôle sans « à toi », émoji 🌫️ de
  l'état « Le voile avance. », barre d'élève d'avant. Ni les règles ni les données ne changent.
  Sur le plateau en « Tenir » (lot ecrans-9, § 12) : emoji des cases, pilules sous la mascotte,
  bande grise du voile, aucun fil.
- Les lots suivants y accrochent les plumes de l'oiseau, les moments forts et la lanterne.
- C'est la voie de repli si l'habillage gêne en classe.
- `modules` absent (`null`, tests) : la table est allumée, comme les autres modules.
- Jamais au poste du prof (bloc « Équipe active » de la console, `agirPourEquipe`).

## 3. Les matières (jetons de la feuille)

| Variable                          | Valeur                                                                                                                                           | Rôle                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `--gl-table-bois`                 | image `GL_table_bois` en `cover`, centrée, sans répétition ; repli `radial-gradient(120% 90% at 50% 40%, #4a3424 0%, #2b1d13 70%, #1d130c 100%)` | sous le plateau, autour de la carte du moment                         |
| `--gl-table-bois-uni`             | `#2b1d13`                                                                                                                                        | le bois sous 640 px                                                   |
| `--gl-parchemin`                  | `#f2e8d5`, grain de bruit SVG (`--gl-parchemin-grain`, opacité 0,05)                                                                             | carte du moment, pages du tiroir, pastilles de bourse, menu du compte |
| `--gl-encre` / `--gl-encre-douce` | `#2a2018` / `#5a4a3a`                                                                                                                            | texte sur parchemin (13:1 / 7:1)                                      |
| `--gl-laiton`                     | `linear-gradient(180deg, #e8cc8a 0%, #d2ad5c 55%, #b8933f 100%)` ; bord `--gl-laiton-bord` `#8a6a26`                                             | bandeau, plaque de rôle, gros bouton, cadre neutre                    |
| `--gl-grave`                      | `#3a2a10`, ombre claire `0 1px 0 rgba(255, 240, 200, 0.6)`                                                                                       | texte gravé sur laiton (4,8:1 au plus sombre)                         |
| `--gl-chene-*`                    | bord `#6b4a2b`, lumière `#8b6440`, ombre `#3f2a17`                                                                                               | cadre des Gnomes                                                      |
| `--gl-argent-*`                   | bord `#c9d3dc`, lumière `#eef2f6`, liseré `#16324f`                                                                                              | cadre des Licornes                                                    |
| `--gl-cuir`                       | `#5a3b25`                                                                                                                                        | le tiroir « L'équipe » (parchemin dessus : 8:1)                       |

**Contraste** : tout texte posé sur une matière est AA (`tests-ui/gl/gl-table-contraste.test.jsx`).
Le texte ne se pose jamais sur le bois : toujours sur parchemin, plaque ou carte. Le dégradé de
laiton d'origine (`#b08d3c`, `#8a6a26`) donnait 4,4:1 et 2,7:1 sous le texte gravé : ses arrêts
ont été éclaircis, et `#8a6a26` est resté l'ombre du métal, au bord bas.

**Petit écran** (640 px et moins) : une seule couche de matière — le bois devient une couleur
unie (l'image n'est pas demandée), les cadres s'amincissent à 6 px (14 px sous 1 024 px, 22 px
au-dessus).

## 4. Les images et leurs replis (décision 38)

Le code ne dépend d'aucune image : chaque visuel a un repli CSS et prend l'image dès qu'elle
existe dans la médiathèque sous sa clé.

| Clé (forme `GL_`)                              | Clé réelle      | Emploi                                                                                                   | Repli                                                       |
| ---------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `GL_table_bois`                                | `table_bois`    | la table commune : connexion, choix d'équipe, vitrine, élève sans partie, et repli des tables des mondes | dégradé radial brun ; couleur unie sous 640 px              |
| `GL_table_p1` à `GL_table_p4`, et `…_portrait` | `table_p1`…     | la table du monde de la partie (lot fonds-1), en `cover` ; `_portrait` quand l'écran est tenu debout     | `GL_table_bois`                                             |
| `GL_cadre_gnome`                               | `cadre_gnome`   | cadre de la tablette d'une équipe Gnome (`border-image`, 9 tranches, `border-image-slice: 18%`)          | double bord `--gl-chene-*`, ombre interne                   |
| `GL_cadre_licorne`                             | `cadre_licorne` | cadre de la tablette d'une équipe Licorne                                                                | bord `--gl-argent-bord`, liseré intérieur bleu nuit de 3 px |
| `GL_plaque_laiton`                             | `plaque_laiton` | facultative : aucun emploi aujourd'hui                                                                   | le dégradé `--gl-laiton` est la règle                       |
| `GL_icone_voile`                               | `icone_voile`   | pictogramme fixe à côté du mot « voile »                                                                 | le texte seul                                               |

Non employées ici : `GL_gemme_verre` (le jeton de verre, retiré par `DEC-114` : la gemme est
`GL_icone_gemme`, rendue par `GLGemme`), `GL_icone_plume` (pour une plume en icône :
`GL_plume_chaud`), `GL_icone_seuil` (remplacée par `GL_icone_sac`, lot ecrans-8).

**Comment le code trouve une image.** Une feuille CSS ne peut pas appeler `img()`. `img(clé)`
(`src/gl/assets/index.js`) est synchrone : il rend le substitut (`GL_ASSET_PLACEHOLDER_URL`) tant
que `loadGlAssetRuntime()` n'a pas fini, puis l'adresse de l'image si la clé existe ;
`img('GL_table_bois')` retrouve `table_bois` par normalisation. `useGlTableDeJeu` pose, sur la
racine `.gl-table`, une variable par image trouvée (`--gl-table-bois-img`, `--gl-cadre-gnome-img`,
`--gl-cadre-licorne-img`) et se recalcule quand l'index est chargé : le
repli s'affiche d'abord, l'image ensuite. Aucun autre composant n'appelle la médiathèque pour une
matière, et aucun appel réseau ne s'ajoute à l'index déjà chargé (chaque image trouvée reste une
requête d'image). Une icône (le voile) passe par `GLIconePeinte` : l'image, ou rien.

**Une table par monde** (chantier « pages », lot fonds-1, `DEC-173`). `useGlTableDeJeu(active, plateau)` reçoit le plateau
du chapitre (`plateauDeLaTable(game)`) sur la tablette d'équipe, le compte d'un élève, « Mon sac », la veillée et la
projection : `--gl-table-bois-img` prend `GL_table_p1` à `GL_table_p4` (forêt et savane ; désert et olivier ; chêne et lande ;
neige), et `--gl-table-bois-portrait-img` son image en hauteur, lue par `gl-table.css` sous
`@media (orientation: portrait)`. Image absente : `GL_table_bois`. Tant que la partie n'est pas lue (`plateau` à `null`), et
pendant le chargement du jeu, aucune image de table n'est demandée : le bois peint en CSS attend, et **un écran ne
télécharge qu'une seule image de table** (contrôlé par `e2e/gl-fonds-1-captures.spec.js`, à la demande). La connexion et le
choix d'équipe n'ont pas de plateau : le vrai monde n'a pas encore de pays. Dans le compte, « Mon sac » fermé ne repose pas la
table une seconde fois.

## 5. Ce que la table habille

- **Tablette d'équipe** (`GLTenirEcranEquipe`) : racine `.gl-table` et
  `data-peuple="gnome|licorne|neutre"` (type de la mascotte de l'équipe : `gnome`, `unicorn`,
  sinon `neutre`) ; cadre du peuple ; bois sous le plateau (il remplace, sur la table, le fond
  sombre de `.gl-board` posé par le lot ecrans-6, qui reste le repli table éteinte).
- **Bandeau** : une plaque de laiton pleine largeur, nom de l'équipe gravé (Caudex gras), phase
  en mots d'élève, jetons de la bourse, sablier.
- **Carte du moment** : une carte de jeu posée sur la table — parchemin, coins de 14 px, ombre
  portée `0 6px 18px` ; en haut, **la plaque de rôle** en laiton (« Opératrice ou Opérateur, à
  toi », « Éclaireuse ou Éclaireur, à toi », « Gestionnaire, à toi », « Secrétaire, à toi »,
  « Assistante ou Assistant, à toi » ; sans rôle : « Toute l'équipe »), aussi à l'état `sonde` ;
  le gros bouton du geste est une plaque de laiton en relief (56 px au moins).
- **Tiroir « L'équipe »** : un carnet de cuir, pages parchemin.
- **Gemmes** (`GLGemme`, `DEC-114`, chantier « interface joueurs ») : une seule représentation,
  l'image `GL_icone_gemme` (repli 💎 tant qu'elle manque), table allumée ou non : bourse de la
  barre, bandeau et tiroir de l'équipe, Marché, sorts. Le jeton de verre (`GLJetonGemme`) est
  retiré. Le compte et le nom lisible (« gemmes ») ne changent pas.
- **Typographie** : Cinzel (`--gl-font-heading`) seulement pour les titres de monde (titre du
  chapitre, carte « Au camp », `.gl-titre-monde` pour les lots suivants) ; Caudex ailleurs, petits
  titres en gras. Planchers : 15 px pour les petits textes et 16 px de corps au compte d'un élève,
  17 px sur la tablette ; boutons de 48 px au moins. Les jetons `--text-*` de la plateforme ne se
  redéclarent pas : la table pose `--gl-table-corps` et `--gl-table-petit` en `max()`.
- **Les deux écritures de la boîte** (`DEC-202`, `DEC-203`, `src/gl/styles/gl-mains.css`) :
  **l'écriture dit qui parle, Caudex se lit.** La Belle Aurore pour le titre et la signature
  « — S. » d'une page de Sélène, Reenie Beanie pour les titres du copiste ; jamais un texte entier,
  jamais un mot de l'app. Une page d'élève (`plume-…`, `vierge-…`) et « Lire en plus simple » n'y ont
  pas droit (`src/gl/utils/glMainDeLaPage.js`). Les polices partent avec les écrans qui les montrent,
  jamais avec la connexion ni avec ForêtMap ; repli : Caudex. Ce n'est pas un réglage de marque.
  Écrans : la feuille de lecture, le récit (projeté et relu), la page du jour et « Tenir la page » en
  projection, la page du jour dans la console du prof et l'aperçu de l'éditeur.
  L'intro (`public/gl/intro/`, `DEC-201`) a sa propre copie de La Belle Aurore ; son échelle est
  `--selene-scale`, 1.25 par défaut.
- **Barre d'un élève** (`GLTopBar`, `table`) : en une ligne — les onglets défilent plutôt que de
  passer à la ligne ; le médaillon rond de la mascotte et le nom ouvrent « Mon profil » et
  « Déconnexion » ; la bourse en jeton de verre. Le « ? » reste dans le dock. Le staff garde sa
  barre (et la version, qu'il est seul à voir).

## 6. Garde-fous de cette direction

- **Le voile** n'est jamais dessiné comme une forme qui agit, une ombre qui avance seule, un
  visage ni une couleur sombre. `GL_icone_voile` est un repère fixe, décoratif (`alt=""`,
  `aria-hidden`), posé **à côté** du texte qui nomme le voile — la phase « Le voile avance » du
  bandeau, l'état « Le voile avance. » de la carte du moment (à la place de l'émoji 🌫️), la ligne
  « Votre mascotte est sous le voile. ». Elle ne remplace ni le texte ni la perte de couleur. Sans
  image : le texte seul, sans émoji.
- Jamais le visage de Sélène. Les cadres de peuple alternent filles et garçons ; rôles en formes
  doubles, jamais de point médian.
- **Bourses privées** : le jeton n'affiche un compte que sur l'écran de sa propre équipe et sur le
  compte de l'élève ; jamais en projection, jamais au poste du prof, rien quand le serveur tait le
  solde (`tests-ui/gl/gl-table-jeton.test.jsx`).
- **Adresse** : « vous » sur la tablette d'équipe ; « tu » au compte d'un élève et sur la plaque
  d'un rôle nommé.
- Mouvement réduit respecté : le glissement du voile, le tracé du fil doré et son scintillement
  au camp (lot ecrans-9) changent d'un coup.
- Les composants de la table sont dans le registre élève de
  `tests/content/gl-mots-du-voyage.test.js`.

## 7. Tests

| Test                                         | Ce qu'il garde                                                                                                                                                       |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests-ui/gl/gl-table-interrupteur.test.jsx` | interrupteur coupé : aucune `.gl-table` ; allumé : la classe, en replis sans image ; jamais au poste du prof                                                         |
| `tests-ui/gl/gl-table-contraste.test.jsx`    | contraste AA des jetons, couleurs identiques à la feuille                                                                                                            |
| `tests-ui/gl/gl-table-tablette.test.jsx`     | plaque de rôle, pictogramme du voile décoratif                                                                                                                       |
| `tests-ui/gl/gl-table-jeton.test.jsx`        | jeton et bourses privées                                                                                                                                             |
| `tests-ui/gl/gl-table-typographie.test.jsx`  | contrôle **statique** de la feuille (jsdom ne calcule aucune mise en page) : aucune taille sous 15 px, planchers, boutons de 48 px, Cinzel aux seuls titres de monde |
| `tests-ui/gl/GLTopBar.test.jsx`              | barre d'un élève : médaillon, nom, bourse, compte au clavier ; version au staff seul                                                                                 |
| `tests-ui/gl/GLTenirEcranEquipe.test.jsx`    | `data-peuple` gnome, licorne, neutre                                                                                                                                 |

## 8. Cinq onglets, dans l'ordre du parcours (lot ecrans-8)

Un élève n'a plus que cinq onglets, et « Comprendre le jeu » dans le dock. `tab` vaut toujours
l'identifiant d'un sous-onglet ; un regroupement se replie sur son premier sous-onglet visible.

| #   | Onglet (identifiant)         | Sous-onglets (identifiant)                                                                                                                 |
| --- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Mon sac** (`seuil`)        | —                                                                                                                                          |
| 2   | **Le chemin** (`maps`)       | — (l'écran d'équipe pendant le tour, le plateau le reste du temps)                                                                         |
| 3   | **Le carnet** (`carnet`)     | **Pages de la caravane** (`pages-caravane`, le carnet de la chasse) · **Mes pages** (`selene-carnet`) · **Le récit** (`history`)           |
| 4   | **La nature** (`nature`)     | **Les biomes** (`ecosystemes`) · **Les espèces** (`biodiversite`) · **Les mots** (`glossary`)                                              |
| 5   | **La caravane** (`caravane`) | **Le Marché** (`market`) · **Mon journal** (`my-journal`) · **Forum** (`forum`, seulement si le module est allumé et qu'il y a un message) |

- **« Comprendre le jeu »** : le bouton du dock, à la place du « ? » (`GLHelpDock`, classe
  `.gl-help-btn` gardée : c'est l'ancre de la dernière bulle des visites d'Olu). Il ouvre
  `GLComprendrePanel` : l'aide de l'écran affiché quand elle existe, puis « Le monde », « Les
  règles », « Le lexique du voyage », « Revoir l'intro », « Refaire la visite d'Olu ». Les trois
  pages (`world`, `rules`, `lore-glossary`) s'affichent dans `GLComprendrePages`, hors de la
  barre. Une entrée fermée est absente (module éteint, pas d'intro, écran sans visite, tour
  ouvert sur l'écran d'équipe).
- **Icônes** : `GL_icone_sac`, `GL_icone_chemin`, `GL_icone_carnet`, `GL_icone_nature`,
  `GL_icone_caravane`, `GL_icone_comprendre` (28 px), montrées à un élève table allumée ; sans
  image, le libellé seul, sans emoji. Le prof, une session invitée et la table éteinte gardent
  les emoji.
- **Téléphone et tablette debout** (moins de 900 px, `useGlBarreDuBas`) : les cinq onglets en bas,
  sans « Plus » (`DEC-111`) ; barre de 56 px sur un téléphone couché. Le prof, un visiteur et la
  table éteinte gardent leurs onglets en haut dès 641 px.
- **Prof** : Console du prof, les cinq onglets, puis les vues qu'il garde seul — Journal,
  Statistiques, Sorts —, puis « Administrer » (`GL_ADMIN_TAB`), dont Contenus,
  Gestion utilisateurs, Gestion mascottes et Réglages plateforme sont les sous-onglets, sous leurs
  identifiants d'avant. Il ne perd aucune vue.
- **Sessions invitées** (Mode Découverte, vitrine des parents) : leur barre ne change pas ;
  l'entrée « Le monde G&L » (`monde-gl`) montre les pages de « Comprendre le jeu ».
- **Vues** : `GLCarnetView`, `GLCaravaneView`, `GLComprendrePanel` (panneau et pages) ont
  remplacé `GLAdventureView`, `GLJoueursView` et `GLMondeView` ; barre de sous-onglets commune
  `GLSousOnglets`.

### Table de correspondance des anciens identifiants

`resolveGlTabDestination` (`src/gl/utils/glAppShellHelpers.js`) dit où mène un identifiant, pour
la session en cours ; la garde d'`AppGL` l'applique à l'onglet mémorisé (`localStorage`, clé
`gl_active_tab`, lue et écrite sous `try/catch`), aux liens profonds et aux liens de piste
(`importTargetNav`). Aucun identifiant ne mène à un écran vide ; un identifiant inconnu mène à
l'accueil de la session.

| Ancien identifiant                                                                                     | Élève                                                | Prof                        |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- | --------------------------- |
| `adventure`                                                                                            | Le carnet (premier sous-onglet visible)              | idem                        |
| `joueurs`                                                                                              | La caravane (premier sous-onglet visible)            | idem                        |
| `monde-gl`, `world`                                                                                    | Comprendre le jeu › Le monde                         | idem                        |
| `rules`, `lore-glossary`                                                                               | Comprendre le jeu › Les règles, Le lexique du voyage | idem                        |
| `tutorials`                                                                                            | Comprendre le jeu › Les règles                       | idem (onglet retiré)        |
| `spells`                                                                                               | Mon sac (les sorts qui se jouent d'ici y sont)       | son onglet « Sorts »        |
| `stats`                                                                                                | Mon sac, et « Ma bourse et mes progrès » s'ouvre     | son onglet « Statistiques » |
| `journal`                                                                                              | Mon sac (« Ce qui change » s'en nourrit)             | son onglet « Journal »      |
| `biotope`, `biocenose`                                                                                 | La nature › Les biomes, Les espèces                  | idem                        |
| `history`, `selene-carnet`, `ecosystemes`, `biodiversite`, `glossary`, `market`, `forum`, `my-journal` | inchangés                                            | inchangés                   |

Les parcours d'Olu par onglet (`glDiscoveryTour.js`) suivent : les bulles de regroupement de
« L'aventure », « Le monde G&L » et « Les joueurs », devenues fausses, sont retirées ; « Le
carnet » et « La caravane » n'en ont pas encore.

## 9. « Mon sac », deux états, un seul écran (lot ecrans-8)

`GLSeuilView` (les identifiants `seuil`, `gl-seuil*` ne se renomment pas). `AppGL` lui donne le
tour de la partie de l'élève (`tour = { ouvert, question, gameId }`, lu dans
`gameState.tenir.round.phase` — présente et différente de `clos`, partie en cours, quelle que
soit la surface) et sa bourse (celle de la barre). Sans partie « Tenir à deux », c'est la veillée.

|                 | Pendant le tour (`data-etat="ferme"`)                                                                                             | À la veillée (`data-etat="ouvert"`)                 |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Le sac          | fermé, posé sur la table de bois, dans la matière du peuple (`data-peuple`)                                                       | ouvert, son contenu étalé sur une toile près du feu |
| Ce qu'il montre | le sort du grimoire du voyageur qui se lance d'ici, la bourse, « Rejoindre le chemin » ; **pendant une question, la Loupe seule** | tout, « Ce soir, tu peux… » en tête                 |
| Règle           | un geste fermé est absent, pas grisé                                                                                              | jamais de bloc vide ni de phrase de manque          |

- **Ordre du sac ouvert, en trois cartes** (lot compte-2 du chantier « interface joueurs »,
  `DEC-108`) : « Ce soir, tu peux… » ; **Mon expédition** (l'équipe, « Ce qui change » au camp,
  puis le niveau et les deux regards en deux lignes, et une seule ligne « Au niveau {n} :
  {chose} » pour la prochaine chose qui s'ouvre — `prochaineOuverture`) ; **Mes sorts**
  (`GLSeuilSorts.jsx` : les sorts du voyageur prêts, les sorts du chapitre des fenêtres `seuil`,
  `seuil_veillee` et `trimestre_3` tels que `GET …/tenir/sorts` les sert à l'équipe, la
  Consécration en jauge vers son prix, la Lettre et le Mentorat en sous-blocs). Puis les marges
  du copiste ; les défis de la Trame puis le défi de case ; les traversées ; la garde-robe. En
  bas, deux lignes : « Mes badges : {k} sur {n} » (`GLSeuilBadges.jsx`, repliée ; dépliée, les
  trois badges les plus proches de leur palier, puis « Voir tous mes badges », qui ouvre la
  vitrine dans une feuille) et « Les pages de la caravane : {t} tenues sur {p} » (un lien vers
  « Le carnet », où vit la liste des indices). **Rien de verrouillé ni de réservé** : un sort ou
  un geste pas encore ouvert n'est pas rendu. En « Tenir à deux », le grimoire du chapitre n'est
  plus monté dans le sac (il est sur la tablette de l'équipe) ; hors « Tenir », il y reste.
- **Question en cours** : un appareil de l'équipe tient la main pour répondre, fouiller ou tenir
  une page (`tenir.equipe.main`, servi aux membres), ou une question de page est restée ouverte
  sur l'appareil. Le rôle du jour n'est pas montré : aucune donnée servie ne le dit.
- **Habillage** (`src/gl/styles/gl-seuil.css`, sous `.gl-table`) : sac fermé sur le bois — chêne
  pour un Gnome, argent et liseré bleu nuit pour une Licorne —, titre sur une plaque de laiton ;
  veillée sur une toile de lin (le parchemin mêlé de 22 % de cuir, à peu près `#d1c2ae`) sous une
  lueur chaude (`#ffb45c` à 40 %, en haut) — **celle du feu, jamais la nuit du monde** ; blocs en
  cartes de parchemin, boutons d'action en plaques de laiton, bourse en jeton de verre, titres
  en Caudex gras. Deux états seulement. L'interrupteur coupe l'habillage, pas le nom ni les deux
  états de contenu.
- **Les marges du copiste** gardent leur écriture au crayon : gris graphite `#4a4a4a` sur papier
  clair, italique à empattement, minuscules telles quelles, papier réglé et marge de gauche
  tirée ; ni laiton ni Cinzel. Les titres de ses notes et de ses enveloppes sont **de sa main**
  (Reenie Beanie, 1,75 fois le texte, posés sur la même ligne du cahier, `DEC-203`), dans « Mon sac »
  comme dans la fenêtre du prof ; le titre du bloc et ceux des mondes, qui sont de l'app, restent en
  Caudex. L'écriture dit qui parle, Caudex se lit. Elles reçoivent l'état du tour (`tourOuvert`) : à la veillée
  seulement.

## 10. Surcouches : une à la fois (lot ecrans-8)

`src/gl/utils/glOverlayQueue.js` (`glOverlayQueue`, `useGlOverlay`).

1. **Une seule surcouche à la fois**, dans un ordre fixe : intro → visite d'Olu → récit → péripétie →
   question → retour → verdict → dés → carte de la case → moment fort → gain ou badge → notification. La suivante attend que la précédente se
   ferme ; entre plusieurs qui attendent, l'ordre décide. **Le jeu passe toujours** : la
   péripétie, la question et son retour (états de la carte du moment) prennent la place tout de
   suite et ferment d'office une aide restée ouverte (intro revue, visite d'Olu — elle n'est pas
   comptée comme vue) ; une annonce (gain, badge) cède et paraît ensuite. C'est la sortie de la
   file : une surcouche qui ne se ferme pas ne bloque jamais une question.
2. **Pendant un tour ouvert, sur un écran d'équipe** : ni visite guidée (aucune ne démarre, et
   « Refaire la visite d'Olu » est absent), ni fenêtre du plateau (lot ecrans-4), ni toast de
   gain — les gains s'additionnent et paraissent à « Tour terminé ». Seul le moment d'affichage
   d'un gain change, jamais son calcul.
3. **Une piste s'ouvre sur place**, en lecture seule ; « Revenir au jeu » rend le même écran
   (lot ecrans-4).
4. **Pendant une question, rien n'est consultable** (lot ecrans-2) ; le bouton « Comprendre le
   jeu » s'efface aussi, et « Mon sac » se réduit à la Loupe.
5. **Un geste fermé est absent, pas grisé**, y compris un sous-onglet vide : forum sans aucun
   message (pour un élève ; le prof le garde, il y écrit le premier), « Mon journal » tant que
   son module est éteint.

Branchés sur la file : `GLIntroOverlay` (intro), `GLTourContext` (visite), `GLPeripetieOverlay`
(péripétie), `GLTenirEcranEquipe` (question, retour — deux lignes : ils tiennent la place, ils
s'affichent toujours), `GLVoyageurGainToast` et `useGlRewardsFete` (gain ou badge : le panneau
`GLRewardsPanel` du tiroir et la ligne `GLSeuilBadges` de « Mon sac »). En projection (lot L4a du
plan du 14/12/2026) : `GLProjectionVerdict` (verdict) et `GLProjectionDes` (dés, dé gris du
voile), des aides qu'une question ou une péripétie ferme d'office, montées par
`tenir/projection/GLProjectionMoments.jsx` (fonctions pures dans `utils/glProjectionMoments.js`) ; le
**récit en planches** et la phrase gardée (rang `recit`, lot recit-1 des « pages », `DEC-170`, `DEC-186`) :
`GLProjectionRecit`, une aide elle aussi, monté avant `GLMomentFort` pour demander sa place le premier.
Tant qu'il se joue, `suspendu` retient « Tour n », la Lumière et les rôles du jour : ils paraissent
ensuite, sans être oubliés. Son contenu (`GLRecitPlanches.jsx`, `gl-recit.css`) arrive à la demande ;
sans contenu au bout de six secondes, il rend sa place. La mémoire de l'appareil (`localStorage`,
`gl_recit_vu_{partie}`) évite de rejouer quand la projection n'a pas le compte du prof. Les bandeaux
du haut de l'application (narration, tour, sort refusé) et les fenêtres qu'un élève ouvre
lui-même (profil, bourse, « Comprendre le jeu », notifications) ne sont pas des surcouches
automatiques : ils ne passent pas par la file.

## 11. Projection, vitrine des parents, connexion (lot ecrans-8)

- **Projection** (`GLProjectionView`, qui reçoit `modules` pour l'interrupteur) : racine
  `.gl-table`, **sans** `data-peuple` (la projection est à toute la caravane). Le bois sous tout
  l'écran ; le bandeau en plaque de laiton ; le plateau dans un cadre de laiton fin (aucune image
  de cadre prévue) ; la colonne, les faits du tour, l'erreur du jour d'Olu et la question en
  cartes de parchemin ; les équipes en **fanions** à leur couleur (`--gl-team-color`), la mascotte
  en médaillon, le nom et la case sur du parchemin. **Jamais une bourse.** Corps de 22 px au
  moins. Le pictogramme `GL_icone_voile` se pose à côté des trois mentions qui nomment le voile :
  « Le voile avance » (phase), « · le voile est à la case _n_ » (bandeau), « sous le voile »
  (mention d'équipe) ; sans image, le texte seul. Adresse : « vous ». **Le plateau d'abord**
  (30/12/2026, `gl-tenir.css`) : sa taille vient de deux variables, la hauteur gardée à la bande de
  lecture (`--gl-pj-sous`, comptée dans le corps de la bande : 3,4 en lecture seule, 5,4 en pilotée)
  et la largeur au moins gardée à la colonne (`--gl-pj-colonne-min`) ; en 4:3, `--gl-pj-bas` est la
  hauteur de la bande basse. Les parts d'écran attendues sont dans
  `e2e/gl-tenir-projection-plateau.spec.js` (`PARTS`).
- **Connexion** (`GLAuthView`) et **vitrine des parents** (`GLParentsDemoView`) : fond bois
  (`GL_table_bois` en `cover`, sinon son repli ; couleur unie sous 640 px) sous l'image d'accueil,
  formulaire et contenu sur des cartes de parchemin. Avant le miroir, le vrai monde : **pas de
  matière de peuple ici**. Le formulaire reste utilisable au clavier, contraste AA.
- Interrupteur coupé : le rendu d'avant, sur les trois écrans.

### Clés d'image du lot ecrans-8

Aucune n'est versionnée : tout marche en replis (`docs/captures/gl-decisions/ecrans-8/`).

| Clé (forme `GL_`)                                                                            | Emploi                                                                                                                                                                                         | Repli                                                                      |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `GL_icone_sac`, `GL_icone_chemin`, `GL_icone_carnet`, `GL_icone_nature`, `GL_icone_caravane` | onglets d'un élève, 28 px                                                                                                                                                                      | le libellé seul, sans emoji                                                |
| `GL_icone_comprendre`                                                                        | bouton « Comprendre le jeu » du dock, 28 px                                                                                                                                                    | le libellé seul, sans emoji                                                |
| `GL_sac_gnome_ferme`, `GL_sac_licorne_ferme`                                                 | le sac fermé d'un élève, pendant le tour (facultatives)                                                                                                                                        | le bloc dans la matière du peuple (chêne ; argent et liseré bleu)          |
| `GL_sac_gnome_ouvert`, `GL_sac_licorne_ouvert`                                               | le sac ouvert, à la veillée (facultatives)                                                                                                                                                     | rien                                                                       |
| `GL_veillee_toile_claire`                                                                    | matière de fond de la veillée, claire depuis le lot fonds-1 (l'encre y est AA à son point le plus sombre) ; `GL_veillee_toile`, brune, n'est plus demandée (variable `--gl-veillee-toile-img`) | toile de lin unie et lueur chaude, en CSS ; sous 640 px, le parchemin seul |
| `GL_gemme_verre`, `GL_table_bois`, `GL_icone_voile`                                          | déjà décrites au § 4 : bourse du sac, bois, pictogramme du voile                                                                                                                               | § 4                                                                        |

`GL_icone_seuil` n'est plus employée (elle ne l'a jamais été par le code de la table).

### Tests du lot ecrans-8

| Test                                                                                              | Ce qu'il garde                                                                                         |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `tests-ui/gl/glAppShellHelpers.test.js`, `tests-ui/gl/gl-table-navigation.test.jsx`               | cinq onglets, ordre, table de correspondance, téléphone, garde-fous des libellés                       |
| `tests-ui/gl/GLTopBar.test.jsx`, `GLCarnetView`, `GLCaravaneView`, `GLComprendrePanel`            | barre sans emoji pour un élève, emoji du prof, sous-onglets, les cinq entrées de « Comprendre le jeu » |
| `tests-ui/gl/GLSeuilView.test.jsx`, `tests-ui/gl/gl-table-sac.test.jsx`                           | les deux états du sac, la Loupe seule, jamais de bloc vide, contraste de la veillée, crayon du copiste |
| `tests-ui/gl/glOverlayQueue.test.jsx`, `tests-ui/gl/gl-table-sous-onglets-vides.test.jsx`         | une surcouche à la fois, le jeu passe, gains retenus pendant le tour, sous-onglets vides absents       |
| `tests-ui/gl/gl-table-projection.test.jsx`                                                        | fanions, jamais de bourse, pas de `data-peuple` en projection, à la connexion ni dans la vitrine       |
| `e2e/gl-cinq-onglets.spec.js`, `e2e/gl-mon-sac.spec.js`, `e2e/gl-table-connexion-vitrine.spec.js` | la navigation réelle, le sac fermé qui tient sans défiler, les captures en replis                      |

## 12. Le plateau : cases gravées, figurines, voile qui pâlit, fil doré (lot ecrans-9)

Seulement en « Tenir » (`tenirLayers` non nul), interrupteur allumé. Le plateau
(`GLGameBoard`) reçoit l'interrupteur par la prop `tableDeJeu`, posée par l'appelant : compte d'un
élève (`AppGL`, la même valeur que la racine `.gl-table`), tablette d'équipe
(`GLTeamSessionView`), projection (`GLProjectionView`). Jamais au poste du prof (bloc « Équipe
active ») ni pour le staff. Le jeu classique, l'éditeur de chapitre et la vitrine ne la reçoivent
pas : rien n'y change. Aucune règle, aucune route, aucune donnée, aucun réglage.

**Ce que coupe l'interrupteur** : éteint, le plateau rend les emoji des cases et leur pastille de
numéro, les pilules sous la mascotte (titre de l'équipe, « sous le voile », « voile à N cases »),
la bande grise du voile (et son contour au tableau), aucun fil, et le compteur « Tour n°… » du
plateau standard.

### Les cases gravées

En « Tenir », une case ne montre plus son emoji. Les quatre plateaux peints portent déjà leurs
pierres rondes : on y pose **le trait seul**, sans disque (`GL_trait_*`), jamais une seconde
pierre. La sorte est lue comme les pastilles du tiroir (`sorteDeCase` de `glTenirMoment.js`) : la
tonalité `trame` ou `souffle` prime, puis le **défi d'équipe** (`event_config.tenir.defi`,
`isDefiMarker` : les deux mains, même quand `event_type` vaut `behavior`), puis `event_type`.

**Sans dessin sur le plateau** : le départ et l'arrivée (les panneaux sont peints), l'Histoire et
le récit, les étapes (la pierre nue suffit). La case reste un repère : même diamètre, même nom,
même infobulle, même toucher, même contour de sélection.

**Ailleurs** (cases à venir, carte de la case, veillée), la pierre gravée entière `GL_symbole_*`
(calcaire pâle, symbole en creux, fond transparent) reste, pour toutes les sortes.

**Sans image**, le glyphe SVG de `tenir/glSymbolesGraves.jsx` : 58 % du diamètre,
`mix-blend-mode: multiply`, opacité 0,8, filtre « gravure » (`feOffset` 0,6 vers le bas,
`feGaussianBlur` 0,4, trait `rgba(40,28,18,.78)`, reflet `rgba(255,248,230,.5)` vers le haut).
Sur le plateau, une image au trait absente donne ce glyphe, jamais la pierre entière.

**Les images au trait** sortent des pierres gravées par `scripts/gl_traits_de_case.py` (à relancer
à la racine du dépôt si un `GL_symbole_*` change ; `numpy`, `scipy`, `pillow`).

**Le diamètre** d'une case gravée, plateau mesuré, est celui de la pierre peinte : l'écart médian
du chemin, moins pour une case plus serrée que les autres (`glTailleDesCases.js`, variable
`--gl-case-max`), à toutes les tailles d'écran et au zoom. La taille réglée pour les emojis et
repères de la carte (`ui.map.overlay_emoji_size_percent`) ne la rétrécit pas ; elle ne joue que tant
que le plateau n'est pas mesuré. Deux cases voisines se touchent au plus. La zone tactile est la case elle-même : plus
large, elle prendrait le toucher de sa voisine. Un élève sur son compte peut toucher une case
(« Proposer une action », puis « Envoyer » ou « Annuler ») ; sur téléphone, il zoome d'abord. Sur
la tablette d'équipe et en projection, une case n'ouvre rien. Au poste du prof, l'emoji suit la
taille des repères, dans la limite du même écart, 11 px au moins. Le numéro de case devient un
chiffre d'encre (Caudex, 11 px au plus à l'écran sur un petit plateau) au bord de la case. Le nom
et l'infobulle du repère gardent le mot de la case, « Étape » compris (ajouté au libellé quand
celui-ci ne le porte pas : « Le gué (Question) »). L'emoji (`icone`) reste au poste du prof.

| Sorte                | Clé (forme `GL_`)      | Sur le plateau       | Glyphe de repli                                   |
| -------------------- | ---------------------- | -------------------- | ------------------------------------------------- |
| `start`              | `GL_symbole_depart`    | rien                 | une porte en arc                                  |
| `question`, `quiz`   | `GL_symbole_question`  | `GL_trait_question`  | un point d'interrogation                          |
| `event`              | `GL_symbole_peripetie` | `GL_trait_peripetie` | une étoile à huit branches fines                  |
| `souffle`            | `GL_symbole_souffle`   | `GL_trait_souffle`   | une feuille dont la moitié s'efface en pointillés |
| `trame`              | `GL_symbole_trame`     | `GL_trait_trame`     | trois fils qui se nouent                          |
| défi, `challenge`    | `GL_symbole_defi`      | `GL_trait_defi`      | deux mains qui se tiennent                        |
| `shortcut`           | `GL_symbole_raccourci` | `GL_trait_raccourci` | une flèche courbe                                 |
| `frontier`           | `GL_symbole_frontiere` | `GL_trait_frontiere` | un petit drapeau                                  |
| `finish`             | `GL_symbole_camp`      | rien                 | une tente                                         |
| `story`, `narration` | `GL_symbole_recit`     | rien                 | un livre ouvert                                   |
| défaut (étape)       | `GL_symbole_etape`     | rien                 | un point                                          |

La clé réelle en médiathèque s'écrit sans `GL_` (`symbole_depart`, `trait_question`). Le symbole
du Souffle dit son effet (une feuille qui s'efface), jamais une chose qui agit.

### Les figurines

Sous le sprite, un **socle** de bois (`GL_socle`, sinon une ellipse
`radial-gradient(#7a5535, #3f2a17)` à 70 % de la largeur du sprite, ombre douce) ; derrière, un
**fanion** sur une hampe fine (`GLFanion`, `DEC-195`) : pointe pour les Gnomes, queue fendue pour
les Licornes, tissu à la couleur de l'équipe, liseré d'1 px crème, ou brun si le tissu est clair.
**Un seul porte un nom** (l'équipe touchée pendant 4 s, sinon celle de l'écran, sinon celle dont
c'est le tour) : Caudex gras 13 px (11 px sur le plateau d'un téléphone), en entier jusqu'à 32
caractères, sur une ligne ou deux (`composerLeNom`), encre noire ou blanche, la plus contrastée
(l'une des deux passe toujours l'AA). Il reste dans l'image : au-delà de 60 % de la largeur il
flotte vers la gauche, près du bord haut sa hampe raccourcit. Les autres : 20 × 12 px, sans mot ;
sur une même case, ils flottent vers l'extérieur du groupe, et l'équipe nommée est au bout du rang
de devant (`eventailDesPions`). Tailles d'un plateau de 930 px, à l'échelle au-delà (`--gl-fanion-k`). Palette et couleur
libre : `src/shared/glFanionsCore.js`. Le fanion remplace la pilule du titre ; il reste lisible quand la
mascotte se retourne. Sous le voile, **le fanion pâlit** (`grayscale(.85) brightness(1.1)`) :
aucun mot à l'écran. La figurine fait
jusqu'à deux cases de large (`largeurDuPion`, `glTailleDesCases.js`), à la même hauteur de personnage d'un pack à
l'autre, pieds sur la case (`placeDuDessin`) ; elle marche case par case avec son socle (même élément). Quand la carte
grossit, elle grossit moins qu'elle : elle s'arrête à un personnage de 96 px (`zoomMaxDuPion`), le nom à × 1,35. Ni
`filter`, ni animation de taille sur le sprite : ils le rendaient flou. Le nom n'est plus écrit sur l'épingle : elle garde la sélection,
`data-team-id` et, pour un lecteur d'écran, le nom, le titre de l'équipe et « sous le voile » ou
« voile à N cases » (`.gl-visually-hidden`) ; le bouton de sélection de la mascotte les porte
aussi.

### La carte remplit son cadre et passe en grand

- **Rognage** (`useGlCadrageDuPlateau`, cadres peints dans `glCadrageDuPlateau.js`) : la vue de repos couvre le cadre
  avec la peinture, sans la pierre ni la plaque de titre, et suit le pion ; « Toute la carte » rend le chemin entier.
  Elle ne déborde sur la bordure que pour garder entiers le pion et son nom. Une image déposée par le prof garde ses
  bords : on ne sait pas ce qu'ils portent. Le moteur commun reçoit `homeView` et `followHome`
  (`src/shared/pct-map/usePctMapViewport.js`).
- **En grand, écran d'équipe** (`useGlGrandPlateau`, `GLGrandPlateauCommandes`) : pendant un déplacement et une fouille,
  ou au toucher. Le plateau n'est jamais démonté (même élément, `position: fixed`, découpe animée). Une question, une
  péripétie ou une page le referme dans le même rendu ; tour, phase ou main qui change aussi. Fermé à la main, il ne se
  rouvre plus seul de ce tour.
- **En grand, projection** (`useGrandPlateau`, règles pures dans `glProjectionGrandPlateau.js`) : pour l'équipe active,
  ou d'un clic hors fouille. Le cadre prend la forme de la peinture (`useRatioDuPlateau`).
- **Mouvement réduit** : pas d'animation. Sur l'écran d'équipe, un déplacement n'agrandit pas la carte.

### Les mascottes vivantes

Au repos, chaque mascotte et l'oiseau font de petits gestes (`useGLMascottesVivantes`, tirage pur dans
`glMascottesVivantes.js`). Tout se calcule depuis la partie, la mascotte et l'horloge : la tablette et la projection
montrent la même scène sans rien envoyer au serveur. Un geste par mascotte toutes les 8 à 20 s, deux à la fois au plus,
départs écartés d'1,5 s ; l'équipe qui joue bouge deux fois plus souvent. `ETATS_RESERVES` liste les images interdites au
repos (elles feraient croire à un évènement) ; `REPERTOIRE_DE_LOISEAU` n'a aucun état d'un verdict. Une page
trouvée ou une bonne réponse se fête ; « pas encore » ne fait réagir personne (le plateau se voit de toute la classe). Rien ne bouge
pendant une question, une lecture ou une fouille, onglet caché, ni en mouvement réduit.

Chaque mascotte a son **caractère** (`CARACTERES`, `caracteresDesMascottes`) : rêveur, curieux, joueur ou remuant. Il
multiplie le poids de ses gestes préférés, sans en ajouter un seul à la situation : les états réservés le restent, et
aucune image de plus ne se charge. Il vient de la mascotte, qui le garde d'une partie à l'autre ; deux équipes d'une
même partie n'ont le même qu'au-delà de quatre. Un caractère dont le pack n'a aucun geste est écarté. Rien ne s'affiche.

Le moteur (`GLVieDesMascottes`) et l'oiseau (`GLKraaWitness`) se chargent juste après la carte, à la demande : la
tablette affiche son plateau sans les attendre (`npm run check:bundle`). S'ils ne viennent pas, la partie se joue sans eux.

### Le tour sort du dessin

Le numéro du tour et la phase se lisent dans le bandeau d'équipe (`gl-tenir-phase`) et dans le
bandeau de projection (`gl-projection-tour`). En présentation standard d'une partie « Tenir » vue
par un élève, le plateau ne montre plus « Tour n°… ». Le compteur du prof (« Nouveau tour ») reste,
outil de la console.

### Le voile pâlit la peinture

Plus de bande grise : le voile **pâlit et efface** la peinture (rendu A « effacement », `DEC-140`,
lot `voile-1` du chantier « projection »). Le calque SVG prend le rapport de l'image du plateau
(1376 × 768 par défaut, ou la taille naturelle de l'image chargée, la même que celle du cadre du
plateau) : les cases y sont converties et le trait a la même largeur dans les deux directions. Un
masque construit sur la polyligne des cases jusqu'à la position du voile (trait de 20 unités du
repère 0-100 de la largeur, bord fibreux `feTurbulence` et flou) révèle une seconde couche de
l'image du plateau (la même, aucune image de plus), floutée (4 px à l'échelle d'une image de
1376 px), toute grise (`feColorMatrix type="saturate" values="0"`), éclaircie et moins contrastée
(`feComponentTransfer` linéaire, pente 0,62, décalage 0,34), puis une brume crème (`#f6efe0`, 30 %).
Sous la couche pâlie, la même polyligne, plus large de 16 px, en fils dorés fibreux (`#d4a93a`) :
il n'en reste qu'un liseré sur tout le bord. Autour de la case du voile, un anneau doré en
pointillé (`#c9a227`). Une page pâlie garde son cercle (rayon 6 unités de la largeur autour de son
centre public), avec le même rendu. Quand le voile avance ou recule, bande, brume, liseré et anneau
glissent ensemble en 1,6 s ; en mouvement réduit, d'un coup. Pions, fanions, empreintes et contours
de zones sont dessinés au-dessus, jamais pâlis. Jamais de forme, de visage, de teinte sombre ni
d'ombre qui avance ; `GL_icone_voile` ne se pose pas sur le plateau (elle n'accompagne que des
mots). `aria-label="le voile"` et `data-position` sont gardés. L'image est peinte deux fois : voir
le rapport du lot `ecrans-9` pour le coût de rendu mesuré.

### Le fil doré de la Trame

Chaque page **tenue** tire un fil doré (`#c9a227`, 0,5 unité, halo
`drop-shadow(0 0 1.2px #f4d77a)`) en courbe douce, du centre public de sa zone à la case la plus
proche ; sa zone garde un halo doré très léger (0,18). Le fil se dessine en 1,2 s (direct en
mouvement réduit) ; au camp, tous les fils scintillent une fois. Le même or pour toutes les
équipes : un progrès collectif, jamais un classement. Aucun appel de plus (le carnet sert déjà le
centre des pages tenues). Décor seulement (`aria-hidden`, `pointer-events: none`). Le lot
ecrans-10 y branche les plumes (`filsDeLaTrame` donne les tracés).

### Clés d'image du lot ecrans-9

Les onze `GL_symbole_*` et les sept `GL_trait_*` ci-dessus, `GL_socle` (socle rond de bois tourné, vu de trois quarts ;
repli : l'ellipse) et `GL_icone_voile` (§ 4). Non employée : `GL_pierre_vierge`. Aucune n'est
versionnée : tout marche en replis (`docs/captures/gl-decisions/ecrans-9/`).

### Tests du lot ecrans-9

| Test                                                                              | Ce qu'il garde                                                                                                      |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `tests-ui/gl/glSymbolesGraves.test.jsx`                                           | un glyphe par sorte, le filtre « gravure », la pierre entière ; sur le plateau, le trait seul ou rien               |
| `tests-ui/gl/GLBoardMarkers.test.jsx`, `glTenirMoment`, `GLTenirTiroir`           | symbole en « Tenir », emoji ailleurs ; numéro toujours rendu ; `casesEnPastilles` gagne `symbole`                   |
| `tests-ui/gl/GLBoardMascot.test.jsx`                                              | socle et fanion, nom entier sur une ou deux lignes, côté du fanion, contraste AA, fanion pâli sans mot              |
| `tests-ui/gl/glTailleDesCases.test.js`, `e2e/gl-plateau-cases-lisibles.spec.js`   | le diamètre tiré de l'écart ; à 390, 768 et 1024 px, cases séparées et nom entier ; police sans effet sur la taille |
| `tests-ui/gl/GLVoileLayer.test.jsx`                                               | couche pâlie et masque, page pâlie, glissement, mouvement réduit, aucune bande ; interrupteur coupé                 |
| `tests-ui/gl/GLTrameFils.test.jsx`                                                | un fil par page tenue, case la plus proche, aucun fil coloré par équipe, décor                                      |
| `tests-ui/gl/GLGameBoardPresentation.test.jsx`, `e2e/gl-tenir-projection.spec.js` | l'interrupteur de bout en bout, figurines et épingles, compteur absent pour un élève, voile au tableau              |

## 13. La fouille et l'oiseau (lot ecrans-10)

Décisions 34, 35, 37, 38, 40 et 41 de l'addendum 4. Tout ce qui suit ne vaut qu'en « Tenir »,
interrupteur allumé (`table = tenirLayers && tableDeJeu` dans `GLGameBoard`), et jamais à la
console du prof. Interrupteur coupé : le disque, la silhouette et la carte du moment d'avant.
Aucune règle ni route de jeu ne change.

### Le rôle et l'invitation

Fouille armée, la carte du moment montre la plaque « Éclaireuse ou Éclaireur, à toi » (le rôle
que la carte sert déjà, suivi de « , à toi »), puis « Touchez le paysage. »
(`TEXTES_DU_MOMENT.fouille`, « vous » : c'est l'écran de l'équipe), le compte des
fouilles à côté (`.gl-tenir-moment__compte`), puis les indices des pages qui dorment encore
(`GLIndicesCaravane`, lot tablette-2, `DEC-106` : numérotés, texte entier, la liste défile dans
la carte), puis « Arrêter de fouiller ». La sonde montre la même liste sous sa phrase. Sonde armée : plaque « Opératrice ou Opérateur, à
toi » (à quatre, « Assistante ou Assistant, à toi » : le rôle servi), phrase du lot moteur-4. Une
fois par armement, un reflet doré (`GLRefletDore`, `--gl-reflet`) traverse la peinture en 0,8 s ;
rien en mouvement réduit.

### La lanterne

`GLLanterne` : fouille ou sonde armée, le paysage s'assombrit (`rgba(10,8,5,.28)`) sauf un halo
chaud (`rgba(255,214,140,.18)`, rayon 9 % de la largeur du plateau, bord doux) qui suit le
pointeur (`pointermove` sur le cadre) ; au toucher, il naît au contact. Le toucher qui fouille la
pose une seconde là où il a touché. Calque `pointer-events: none` : le clic passe au plateau.
Les teintes viennent du composant en propriétés personnalisées (cliquet des couleurs inchangé).

### Les plumes

Chaque empreinte (fouille ou sonde, `sonde` sur l'empreinte) est une plume (`GLPlume`, rendue par
`GLChasseLayer` à la place du disque `gl-chasse-empreinte`) : pied au point touché, hauteur 3,2 %
de la largeur du plateau, ruban noué au pied à la couleur de l'équipe (`--gl-team-color`).

| Verdict        | Plume                                 | Clé d'image (forme `GL_` / réelle) | Repli dessiné                              |
| -------------- | ------------------------------------- | ---------------------------------- | ------------------------------------------ |
| `froid`        | couchée à plat, gris ardoise          | `GL_plume_froid` / `plume_froid`   | rachis clair, barbes noires, tournée à 90° |
| `tiede`        | plantée, penchée à 35°                | `GL_plume_tiede` / `plume_tiede`   | tournée à 35°                              |
| `chaud`        | plantée droite, pointe dorée          | `GL_plume_chaud` / `plume_chaud`   | droite, pointe dorée (`#c9a227`)           |
| `zone`         | dorée entière, un éclat doré une fois | `GL_plume_page` / `plume_page`     | toute dorée, éclat 0,9 s                   |
| `deja_trouvee` | couchée, comme `froid`                | `GL_plume_froid` / `plume_froid`   | comme `froid`                              |

La plume peinte porte déjà sa posture (pas de rotation) ; la plume dessinée tourne autour de son
pied. `<title>` garde le mot du verdict (« froid », « tiède », « chaud », « une page », « déjà
trouvée »). Deux plumes à moins de 1,5 % s'écartent en éventail (± 12°, `eventailDesPlumes`). Les
plumes restent tout le chapitre ; sous le voile (chemin recouvert, trait de 14 unités, ou zone
d'une page pâlie : `plumeSousLeVoile`), elles pâlissent comme le fanion
(`grayscale(.85) brightness(1.1)`). Quand une page tient, l'oiseau reprend les plumes à moins de
6 % du centre de sa zone (fondu et montée, 1 s ; déjà tenue au chargement, elles n'y sont plus) :
affichage seulement, rien n'est effacé en base ; le fil doré du lot ecrans-9 se dessine. Légende
dans le tiroir « L'équipe », entre les cases à venir et la réserve (`DEC-106`) : « Les plumes de
l’oiseau », puis quatre puces, chacune sa plume peinte (`GL_plume_froid`, `GL_plume_tiede`,
`GL_plume_chaud`, `GL_plume_page` ; média absent : le mot seul) et un mot — « froid », « tiède »,
« chaud », « une page dort ici ».

#### Lisibles de loin (lot L2 du tableau, 14/12/2026)

Audit `docs/AUDIT_GL_TABLEAU_TABLETTE_2026-12-14.md` § 5.6, décision D6. Le plateau reçoit le
numéro du tour servi (`tourCourant` : `round.number` en projection, le tour servi sur l'écran
d'équipe, la tablette et le bloc du poste) et le transmet au calque, avec `projection`
(présentation `projection`). Sans tour connu, rien ne vieillit et aucune plume n'est « dernière ».

- **Halo** : un disque flou au pied (`.gl-plume__halo`, centre de rotation : il reste au point
  touché), classe `gl-plume--halo-<teinte>` (`PLUME_HALOS` ; `deja_trouvee` prend `froid`).
  Teintes en propriétés personnalisées, tirées des tokens : `--gl-plume-halo-froid` (bleu info
  éclairci d'un quart), `--gl-plume-halo-tiede` (`--accent-warning-deep`, orangé),
  `--gl-plume-halo-chaud` (rouge et ambre mêlés, rouge-or), `--gl-plume-halo-zone`
  (`--accent-warning-solid`, or vif). Luminance moyenne, cœur saturé (visible sur une peinture
  sombre) et bord fondu plus sombre (visible sur une claire). La plume froide du tour n'est plus
  à 0,6 d'opacité : elle garde son encre grise.
- **Taille** : `.gl-projection .gl-plume { width: 5.6%; }` (× 1,75) ; la tablette garde 3,2 %.
- **Vieillissement** : une empreinte d'un tour passé (`roundNumber < tourCourant`) prend
  `is-ancienne` — `scale: 0.7` vers son pied, opacité 0,5, sans halo.
- **Dernière fouille** : la plus récente du tour (`derniereEmpreinte(empreintes, tourCourant)`,
  plus grand `id` du tour) prend `is-derniere` : un anneau d'or cerné d'encre qui pulse deux fois
  (2 × 0,8 s) puis reste. En projection seulement, une étiquette sur parchemin sous
  l'oiseau posé, `{équipe} : {froid|tiède|chaud|une page|déjà trouvée}` (mots de `PLUME_TITRES`), 5 s
  (`ETIQUETTE_MS`) après son apparition (clé : `id` de l'empreinte). Rien ne s'annonce au premier
  rendu ni quand le tour arrive après le carnet (un rechargement ne rejoue rien), ni pour une
  empreinte d'un tour passé. Tout en bas (plus de 82 %), l'étiquette passe au-dessus de l'oiseau ;
  près d'un côté (moins de 12 %), elle s'aligne sur elle. Mouvement réduit : anneau fixe,
  étiquette 5 s.
- **Table coupée** (disque) : un halo `gl-chasse-halo` sous chaque disque du tour, opacité 0,5
  (`is-ancienne`) pour les tours passés. Ni anneau, ni étiquette.
- Pas de légende des plumes en projection (D6).

### L'oiseau

`GLKraaWitness` (`table`) : au verdict, il vole de son perchoir au point fouillé ou sondé en 0,9 s
avec les images de vol de son pack (préchargées par `useImagesDeLOiseau` ; la silhouette ne sert que sans pack), son
ombre glissant sur la peinture ; puis
il se pose et joue 1,6 s l'état du verdict, puis reste perché. Au premier rendu il est déjà posé
(une page rechargée ne rejoue rien). Toujours `aria-hidden`, sans texte, sans nom, sans bulle,
sans cri ; Olu se fige pendant le vol et l'état (`freezeOlu`). Fouille au ras du haut : il se pose juste assez bas
pour garder sa tête dans la carte (`--gl-kraa-haut`, bord visible du plateau) ; la plume, elle, marque le point exact. Mouvement réduit : posé, sans vol
ni état animé.

**Le pack de l'oiseau témoin** (réglage `gameplay.oiseau_temoin_pack_id`, chaîne vide par défaut,
libellé « Pack de l’oiseau témoin (identifiant du studio) » dans les réglages du prof, bloc du
déplacement de la mascotte) : s'il désigne un pack publié, l'oiseau posé passe au sprite de ce
pack (`GLMascotRenderer`, 4,2 % de la largeur du plateau) ; un état absent du pack retombe sur
`idle` (le moteur de rendu le fait).

| Verdict (`kraa.etat`) | État du pack |
| --------------------- | ------------ |
| `froid`               | `idle_side`  |
| `tiede`               | `search`     |
| `chaud`               | `happy_jump` |
| `zone`                | `dig`        |
| `page_trouvee`        | `treasure`   |
| `page_tenue`          | `celebrate`  |
| `deja_trouvee`        | `sleep`      |

**Le choix et le rendu sont séparés.** Le réglage posé, le pack n'est plus proposé à une équipe :
`getGlUnifiedMascotCatalog` (listes de choix, composition automatique) et
`getGlUnifiedMascotById` (affectation à la main : `POST /api/gl/mascots/assign` répond 404) ne le
voient plus. Le rendu le trouve par `getGlMascotCatalogParts().temoin` : `GET /api/gl/mascots`
le sert à part (`temoin`). Une tablette d'équipe et la projection, qui n'ont pas de compte, lisent
le catalogue **de rendu** `GET /api/gl/mascots/affichage` (`{ mascots, temoin }`, sans
assignation ; `GLMascotCatalogProvider`, `temoinToken`) : les mascottes des équipes s'y animent
et l'oiseau aussi, mais aucune liste de choix n'y est montée. `GET /api/gl/mascots/temoin` (le
témoin seul) reste servie. Le contexte expose `temoin` et `temoinCatalogEntries`, jamais mêlés à
`mascots`, et `loaded` : tant qu'il est faux, plateau et pastilles montrent un emplacement vide
plutôt que l'avatar de repli.
Réglage vide : rien n'est exclu, l'oiseau garde sa silhouette.

**Une page dort au point fouillé** (`zone`) : il creuse 0,6 s (`dig`), puis saute de joie (`happy_jump`). À la bonne
réponse (`page_trouvee`), il montre sa trouvaille sur place (`treasure`), sans revoler. Une réponse à revoir ne lui fait
rien montrer.

### Le parchemin

Une fenêtre importante se déroule comme une page de Sélène, et se renroule en partant. Conception :
`docs/superpowers/plans/2026-12-31-gl-parchemin.md`. **Rien ne change au serveur** : l'écran met en scène une réponse
qu'il a déjà reçue.

| Brique                                                   | Rôle                                                                                                                                    |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `src/gl/hooks/useGlParchemin.js`                         | déroule, renroule, finit au toucher ; repères `data-parchemin` (`page`, `enonce`, `ligne`) : l'énoncé, une pause, puis chaque réponse   |
| `useGlChasse({ enScene })`                               | garde la question reçue pendant la scène : `trouvaille`, puis `montrerQuestion` (au plus tard `TROUVAILLE_MS`, 2,2 s) ; `ferme` ensuite |
| `useGlQuestionDeCase({ enScene })`                       | la question de case se déroule et se renroule aussi, sans l'oiseau                                                                      |
| `GLRouleauTrouve`                                        | le rouleau qui sort du point fouillé et vole jusqu'à la place de la question                                                            |
| `projection/useTrouvailleLue.js`                         | la même scène sur une projection en lecture seule, déduite du carnet                                                                    |
| `projection/useCarteEnScene.js`, `GLProjectionCarte.jsx` | clôture : le plateau s'efface, la carte se déroule, les jetons se posent (ceux du tour en dernier, avec un éclat), puis les défis       |
| `src/gl/hooks/useToucherPourPasser.js`                   | un toucher (ou Entrée, Espace, Échap) montre la suite, sans presser un bouton encore caché (`glToucherQuiPasse.js`)                     |

Toujours : un toucher passe la scène, une minuterie la finit seule, le geste du prof reste utilisable, un écran rechargé
ne rejoue rien. Mouvement réduit ou navigateur sans `Element.animate` : tout paraît d'un coup.
Pendant que l'oiseau vole, le plateau reste net ; il ne se floute qu'avec la question.

La baguette avance par `top`, et la découpe anime aussi `outline-offset`, sans effet visible : ainsi Chromium peint les
deux ensemble. Animée seule, une découpe est peinte à part, environ 45 ms en retard sur la baguette, et du texte restait
visible derrière elle (mesuré à l'écran le 31/12/2026).

### Les petites transitions

Une petite carte glisse en fondu. Tout passe par `src/gl/hooks/useGlTransitions.js`. Les styles suivent
l'écran qui les emploie : `gl-transitions.css` (péripétie, compteurs), `gl-projection-moments.css` (tableau),
`gl-tiroir.css`. Le rouleau et la page arrachée (`gl-trouvaille.css`) se chargent juste après le plateau.

| Brique                      | Rôle                                                                                                                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useVientDArriver`          | vrai pour ce qui paraît après la première lecture : un écran rechargé ne rejoue rien                                                                                                    |
| `useSortieDouce`            | garde le contenu le temps de sa sortie (`SORTIE_MS`, 220 ms) ; coupé net dès qu'une autre surcouche prend la place                                                                      |
| `useFonduDeLaCarte`         | la carte du moment passe en fondu d'un état à l'autre (260 ms) ; le papier reste, les boutons se touchent tout de suite                                                                 |
| `useCompteur`, `GLCompteur` | les gemmes défilent une à une (un lecteur d'écran ne lit que le bon nombre) ; la jauge de Lumière se remplit depuis son total d'avant, et repart de 0 au palier sans se vider à l'écran |

- **Rôles du jour** : `donneDesRoles` dit quand part chaque carte, équipe par équipe, en 3,4 s au plus. En projection
  pilotée, un toucher pendant la distribution pose toutes les cartes ; le suivant ferme.
- **Péripétie** : le décor seul 0,7 s (0,3 s sans image), puis la carte se déroule. Le compte à rebours ne l'attend pas.
- **Dés et verdict** : entrée 0,28 s, sortie 0,22 s. La sortie ne retient ni le pion, ni le geste suivant (`DEC-130`).
- **La main passe, au tableau** : `useMainQuiPasse` (0,6 s). La consigne de `GLProjectionEquipeActive` glisse, le fanion de
  l'équipe se soulève. Rien au premier affichage, rien quand la même équipe garde la main.
- **La veillée** (`gl-veillee.css`) : à l'ouverture d'un défi (`.gl-defi.is-pose`, 1,4 s ou un toucher), les cartes se
  posent l'une après l'autre, puis les flèches se tracent. Une flèche grandit depuis sa carte de départ (`scale` autour de
  ce point : ses tirets restent justes) et garde sa clé quand le verdict arrive, donc ne se retrace pas. La réussite se
  déroule (`useGlParchemin`) si elle vient d'arriver ; un défi déjà réussi qu'on rouvre ne rejoue rien.
- **Les départs** (`GLDepart`) : fiche d'espèce, mot du lexique, carte de la case (0,22 s), page de Sélène qui se renroule
  (0,38 s), récit et phrase gardée (0,45 s). La vraie fenêtre est déjà partie, avec son focus et sa place dans la file ;
  c'est une copie inerte qui s'efface. Une question, une péripétie ou un retour la retire aussitôt. `GLDepart` habille
  `src/shared/components/DepartEnDouceur.jsx`, partagé avec ForêtMap, où `DepartContext` (`AppProviders`) le donne à toutes
  les fenêtres de `DialogShell`. En G&L, `DialogShell` ne le reçoit pas : chaque fenêtre du jeu le demande.
- **Tiroir « L'équipe »** : il glisse depuis son bord, et ne se touche plus dès qu'il repart.

### La page arrachée

`GLPageArrachee` : au verdict `page_trouvee` (nouvel instant de l'oiseau, page passée à
« trouvée » ou « réparée »), une feuille de parchemin (6 % de la largeur, bord déchiré par masque
SVG) sort du centre de la zone, vole en arc (échelle 0,2 → 1, rotation −8° → 6°, 1,6 s) jusqu'au
carnet : sur la tablette, le bouton du tiroir « L'équipe » (le geste « Lire » y ouvre les pages
de la caravane ; aucun bouton du carnet n'existe dans le bandeau), au tableau **son propre jeton** dans la colonne du carnet,
qui reste éteint jusqu'à elle et brille à son arrivée ; les cibles portent
`data-gl-cible-page`. Jouée une fois par page, sur la tablette de l'équipe qui trouve et au
tableau, jamais sur celle d'une autre équipe. Elle prend son tour dans la file des surcouches
(rang `gain`) : jamais au-dessus d'une question ou d'un retour ; une question qui arrive en plein
vol passe devant, la feuille repart ensuite (la projection tient la place de sa question,
`useGlOverlay('question', …)`). Mouvement réduit : elle paraît à l'arrivée et s'estompe.

### La loupe de précision

Ajoutée sans décision d'Oliv. En mode fouille, sur écran tactile : un doigt posé 450 ms grossit
le paysage × 2 sous lui (`useGlLoupeDePrecision`, transformation CSS locale du calque de l'image :
`.gl-board--table.is-loupe`) ; relâcher fouille une seule fois au point sous le doigt (le clic que
le navigateur envoie ensuite est avalé) ; glisser hors du plateau ou poser un second doigt annule.
Un toucher bref fouille comme avant. Un doigt qui bouge avant 450 ms fait un pan, comme avant ;
pendant la loupe, les mouvements du doigt visent et ne déplacent plus le plateau. Aucun texte.

### Ce que voit la projection

La projection reçoit le même carnet : l'oiseau qui vole et se pose, les plumes (plus grandes,
avec l'étiquette de la dernière fouille : voir « Lisibles de loin »), la page qui s'arrache. Jamais la lanterne, ni le reflet, ni la loupe : le plateau ne les monte pas en
présentation `projection`, et la projection ne reçoit jamais `fouilleMode`.

### Tests du lot ecrans-10

| Test                                                                       | Ce qu'il garde                                                                                                                                                             |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GLTenirMoment`, `glTenirMoment`, `GLTenirEcranEquipe`, chaînes interdites | plaque et phrase en fouille, plaque en sonde, compte des fouilles, interrupteur coupé                                                                                      |
| `tests-ui/gl/GLLanterne.test.jsx`                                          | montée en fouille, sans toucher, halo qui suit, posée une seconde ; reflet une fois, rien en réduit                                                                        |
| `tests-ui/gl/GLPlume.test.jsx`                                             | une posture par verdict, ruban, titre, éventail, image ou repli, pâlie, envol ; halo, ancienne, anneau, taille en projection (L2)                                          |
| `tests-ui/gl/GLChasseLayer.test.jsx`                                       | plus de disque, sonde en plume, reprise autour d'une page tenue, oiseau (pack, silhouette, réduit) ; `derniereEmpreinte`, vieillissement, étiquette en projection 5 s (L2) |
| `tests-ui/gl/GLPageArrachee.test.jsx`                                      | une fois par page, pas chez une autre équipe, mouvement réduit, jamais au-dessus d'une question                                                                            |
| `tests-ui/gl/useGlParchemin.test.jsx`, `GLRouleauTrouve.test.jsx`          | déroulé, renroulé, toucher, mouvement réduit ; le rouleau part du point fouillé                                                                                            |
| `tests-ui/gl/useGlTransitions.test.jsx`                                    | rôles, péripétie, dés, verdict, tiroir, carte du moment, compteurs, Lumière ; rechargement, mouvement réduit, question qui coupe une sortie                                |
| `tests-ui/gl/useCarteEnScene.test.jsx`, `glTrouvaille.test.js`             | la carte de clôture, sa scène, le rechargement ; les temps de l'oiseau                                                                                                     |
| `e2e/gl-parchemin.spec.js`                                                 | l'ordre à l'écran (tablette et tableau), le toucher qui passe, la clôture, le rechargement                                                                                 |
| `tests-ui/gl/GLGameBoard.test.jsx`                                         | reflet, lanterne, loupe (appui long, toucher bref, glisser dehors), projection                                                                                             |
| `tests/gl-mascot-catalog.test.js`, `tests/gl-mascots.test.js`              | pack du témoin hors du choix et de l'affectation, servi à part (élève, staff, projection)                                                                                  |

## 14. Les moments forts, Olu en portrait, la couleur du monde, les sons (lot ecrans-11)

Le lot `ecrans-11` anime le tour au tableau (décision 34), donne un visage à Olu, la couleur du
monde aux écrans de la table, une scène à la péripétie et des sons au tour. Tout se coupe avec
l'interrupteur de la table (§ 2), sauf les sons, qui suivent le réglage « Sons du jeu ».

### Le monde en cours

Une seule source : `src/gl/utils/glMondeDeLaTable.js` (`mondeEnCours`). C'est le monde qui choisit
déjà la musique (lot ecrans-5) : le sous-biome de la case la plus avancée jamais atteinte par une
équipe (`resolvePlateauMusicBiomeSlug`), le biome du chapitre sinon. Il ne recule jamais. La saison
de la toundra se lit dans le sous-biome (`toundra_ete`, `toundra_hiver`), jamais dans un numéro de
chapitre.

Scènes du monde (camp et péripétie), clé de médiathèque par biome :

| Biome                      | Clé de la scène                                    |
| -------------------------- | -------------------------------------------------- |
| `jungle_afc`               | `joie_jungle_lianes-chimpanzes`                    |
| `savane`                   | `joie_savane_balade-matriarche-suricates`          |
| `sahara`                   | `joie_sahara_oasis-baignade-glissade`              |
| `foret_mediterraneenne`    | `recit_02-chap2_reconnaissance-pays-mediterraneen` |
| `foret_caducifoliee`       | `joie_foret_pluie-de-feuilles_avec-licorne`        |
| `landes`                   | `recit_03-chap3_landes-nommer-ensemble`            |
| `taiga`                    | `recit_04-chap4_taiga-marche-neige`                |
| `toundra`, `toundra_ete`   | `recit_05-chap5_toundra-ete-ouverture`             |
| `toundra`, `toundra_hiver` | `recit_05-chap5_toundra-hiver-aurores`             |

Une clé qui ne résout pas d'image, ou un biome hors de la table (`mangrove`, `prairie_steppe`,
`desert_froid`, case `transition`) : fond de parchemin.

### Les quatre moments forts

`src/gl/components/tenir/GLMomentFort.jsx`, monté par la projection seule (jamais la tablette
d'équipe). Trois secondes au plus ; un seul à la fois, par la file des surcouches (rang `moment`,
entre le retour d'une question et les gains, § 10) ; jamais au-dessus d'une question (un moment né
pendant une question est oublié ; une question qui s'ouvre ferme le moment en cours) ; un moment
qui n'a pas pu se montrer en dix secondes est oublié ; mouvement réduit : un bandeau immobile de
2 s, en bas du plateau ; à partir de 1 024 px de large, la scène reste dans le plateau et ne couvre ni la
ligne d'Olu ni la colonne ; interrupteur coupé : rien. Décoratif (`aria-hidden`) : tout ce qu'il montre se lit déjà dans
le bandeau et le carnet. Aucune bourse.

| Moment          | D'où il se déduit (entre deux lectures de la projection)  | Scène                                                                                                                                                       |
| --------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Le tour s'ouvre | `round.number` augmente, tour non clos                    | un parchemin se déroule : « Tour {n} » en Cinzel, puis s'enroule                                                                                            |
| Le voile avance | `voilePosition` augmente                                  | le nom de la phase sur un ruban, `GL_icone_voile` en repère fixe ; le voile reste la perte de couleur du plateau                                            |
| Une page tient  | une page du carnet passe à `tenue`                        | la vignette de la page du gris à la couleur, de gauche à droite (sans elle, son titre sur parchemin) ; un fil doré (Licornes) et un brun (Gnomes) se nouent |
| Le camp         | une équipe de plus arrive au camp (`tour.teams[].auCamp`) | la scène du monde en fond (parchemin sans elle), les figurines des équipes autour d'un feu                                                                  |

Il n'existe pas de carte « Au camp » : la scène du camp est posée dans le moment fort, par-dessus
la projection, chaque fois qu'une équipe de plus arrive au camp (ses figurines, et celles des
équipes déjà là, autour du feu). La fin de la partie ne peut pas le dire : la projection se ferme
quand la partie finit (« Cette projection est fermée »), constaté en e2e. Les deux couleurs de peuple des fils ne
vivent que dans cette scène ; le fil du plateau reste doré pour tous (§ 12).

### Olu en portrait

`GLOluBulle` avec `table` (la carte du moment le lui passe quand la table est allumée) : Olu parle
depuis un médaillon peint (`GL_olu_portrait` ; 88 px sur la tablette ; repli : son portrait
`MascotSpeaker`, dans un cercle de laiton, seulement une fois l'index des images lu ; `useOluPeint`), le même partout
où il paraît et dans les quatre mondes
(`DEC-196`), posé dans le coin haut gauche ; sa ligne devient une note épinglée sur parchemin
(punaise de laiton, − 1,5°, posée en 0,35 s ; rien d'animé en mouvement réduit). Le texte et les
règles d'Olu ne changent pas ; `gl-olu-bulle` et `data-moment` restent sur la note. Olu figé : rien.
La console du prof ne passe pas `table` : le paragraphe d'avant. La projection monte la même bulle
(`GLProjectionOlu`). Captures, mondes 1 et 4 :
`docs/captures/gl-olu/olu-monde-1-1280x800.jpg` et `olu-monde-4-1280x800.jpg` ; la fiche de
l'otocyon : `otocyon-fiche-1280x800.jpg`.

Les images clés des moments forts et de la note vivent dans `src/gl/styles/gl-table-anim.css`
(chaque règle de `gl-table.css` doit être sous `.gl-table`), importée par les deux composants.

### La couleur du monde, et la nuit polaire

La racine de la tablette d'équipe, de l'écran d'équipe du compte d'un élève et de la projection
porte `data-biome` (et `data-sous-biome`) du monde en cours, et la variable `--gl-biome-ambient`
(`racineDuMonde`, `styleDuMonde`). La feuille lit la teinte sur les accents : filet du bandeau,
bords des cartes et des lignes, halo de la carte du moment et du plateau de la projection ;
jamais le bois. Les valeurs vivent dans `glMondeDeLaTable.js` (seule source, test de contraste),
pas dans la feuille : le cliquet des couleurs (`tests/color-tokens-guard.test.js`) refuse un
nouveau littéral en CSS.

| Biome                   | Teinte    | Contraste sur parchemin `#f2e8d5` |
| ----------------------- | --------- | --------------------------------- |
| `jungle_afc`            | `#1e5a3c` | 6,69:1                            |
| `savane`                | `#8a5a12` | 4,86:1                            |
| `sahara`                | `#7d5a2a` | 5,13:1                            |
| `foret_mediterraneenne` | `#56662a` | 5,19:1                            |
| `foret_caducifoliee`    | `#8e3b17` | 6,20:1                            |
| `landes`                | `#743a6c` | 6,74:1                            |
| `taiga`                 | `#1e5f5f` | 6,05:1                            |
| `toundra` (été polaire) | `#6b5e14` | 5,34:1                            |

Un biome sans teinte (`mangrove`, `prairie_steppe`, `desert_froid`, case `transition`) : aucune
teinte, les accents gardent leur couleur de base.

**Nuit polaire** : quand le monde en cours est le sous-biome `toundra_hiver` (jamais un numéro de
chapitre ; il est au plateau 4), la racine porte `data-nuit="true"` : le parchemin devient le bleu
nuit `#0f1d2e`, l'encre `#eef2f6` (15,1:1), l'encre douce `#b8c6d4` (9,8:1), le filet `#6f88a3`,
l'accent `#8fd4c4` (10:1) ; le plateau s'assombrit de 15 % (`brightness(0.85)` sur le dessin). Le
bois et le laiton ne changent pas. Le voile reste une perte de couleur : il désature la peinture,
ce qu'un assombrissement de 15 % ne cache pas. « Mon sac » à la veillée garde sa lueur de feu (il
ne porte ni `data-biome` ni `data-nuit`). Le poste du prof et la table éteinte : rien. Un bouton
secondaire posé sur la nuit (carte du moment, tiroir, péripétie, projection) prend l'encre
claire.

### La péripétie illustrée

`GLPeripetieOverlay` avec `table` (et `monde`, passés par la carte du moment) : le panneau prend en
fond la scène du monde en cours (table ci-dessus), assombrie à 35 % (`--gl-ombre`) ; le titre, le
texte du catalogue, le compte à rebours de 30 s et « On passe » sont sur une carte de parchemin
(encre `#2a2018` sur `#f2e8d5`, AA ; en nuit polaire, `#eef2f6` sur `#0f1d2e`). « Le biome » est
le monde en cours (case la plus avancée jamais atteinte), pas la case de la péripétie. Clé absente,
biome hors table ou forêt caducifoliée : fond de parchemin. Sans `table` : l'affichage d'avant.
Le texte d'une péripétie n'est jamais réécrit ici.

### Les sons du tour

Un seul moteur (`src/gl/utils/glVoyageurSounds.js`, Web Audio) et deux matières (choix du 30/12/2026) :
**les gestes qui se voient sont enregistrés** (dés, page, fouille, sorts ; voir « Les sons enregistrés »), **les motifs
à notes sont calculés**. Le rattachement aux évènements est dans `src/gl/utils/glTourSons.js`, joué par
`useGlTourSons` (projection, tablette d'équipe). **Les Gnomes sonnent bois, les Licornes
sonnent verre** : un dé qui roule, une bille de verre ; en calcul, 820 Hz et 1 960 Hz (140 ms), do7 et un partiel × 2,76. L'oiseau n'a que du bruit blanc passé dans un filtre passe-bande :
jamais une note, jamais une voix, jamais un cri.

| Moment            | Son                                                                                    | Né de                                                        | Projection | Tablette         |
| ----------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ---------- | ---------------- |
| Le tour s'ouvre   | les trois premières notes du motif du plateau                                          | `tour_ouvert`                                                | oui        | non              |
| Dés posés         | un dé de bois (Gnomes) ou une bille de verre (Licornes), **quand les cubes se posent** | la pose des cubes (`useGlSonDesDes`) ; à défaut, `dice_roll` | oui        | la sienne        |
| Bonne réponse     | tierce majeure résolue (do5 → mi5), 0,4 s                                              | `qcm_answer` avec `payload.correct === true`                 | oui        | la sienne        |
| « Pas encore »    | deux notes douces qui montent d'une quarte (sol4 → do5) et restent                     | `pas_encore`                                                 | au tableau | la sienne        |
| Coup de main      | l'un des deux sons ci-dessus                                                           | `coup_de_main` (`teamId`, `payload.aideId`)                  | oui        | les deux équipes |
| Fouille           | un outil dans la terre                                                                 | `fouille`                                                    | oui        | la sienne        |
| L'oiseau se pose  | trois souffles de bruit filtré (900 Hz)                                                | `chasse_sonde`, `page_reparee`                               | oui        | la sienne        |
| Page trouvée      | un papier épais, puis la note suivante du motif du plateau                             | `page_trouvee` (`payload.rang`)                              | oui        | la sienne        |
| Page tenue        | bois et verre ensemble                                                                 | `page_tenue` (découvreuse et tenante)                        | oui        | les deux équipes |
| Un sort part      | l'objet du sort (table ci-dessous) ; à défaut, le souffle qui monte                    | `spell_cast` (`payload.spellCode`)                           | oui        | la sienne        |
| Défi relevé       | trois notes qui montent, la dernière tenue                                             | `defi_case_releve`, `defi_trame_reussi`                      | oui        | la sienne        |
| Le voile avance   | **aucun son** : la musique pâlit ; sans musique, silence                               | `voile_avance`                                               | oui        | non              |
| Palier de Lumière | le motif du plateau en entier, vite (70 ms par note)                                   | `lumiere_palier`                                             | oui        | non              |
| Carnet complet    | le motif du plateau, marqué de bois et de verre                                        | `carnet_complet`                                             | oui        | non              |
| Chapardeur        | quatre battements d'ailes plus vifs (bruit filtré, 1 100 Hz)                           | `chapardeur` (l'équipe : `teamId` ou membre chapardé)        | oui        | la sienne        |
| Camp              | les notes trouvées du plateau, lentement (350 ms), sans trou                           | `arrivee_camp` de la première équipe (`premiere`)            | oui        | non              |
| Sablier à zéro    | deux coups de bois et une note ronde                                                   | `GLSablier` (`onDone({ decompte: true })`)                   | oui        | non              |

Au même moteur : une page qui s'ouvre (`page-ouverte`, `GLPageFeuille`) fait le même papier, sur la tablette et le compte
de l'élève, jamais au poste du prof. Les sorts de « Mon sac » gardent le souffle commun.

**Les sons enregistrés** (`src/gl/utils/glSonsEnregistres.js`, fichiers `public/gl/sons/`, 14 sons, 212 Ko) :

| Sort                 | Son                        | Sort         | Son                      |
| -------------------- | -------------------------- | ------------ | ------------------------ |
| Progression, Sentier | des pas dans les feuilles  | Relance      | des dés secoués          |
| Lanterne             | une allumette              | Boussole     | une boussole qu'on ouvre |
| Bourrasque           | un coup de vent            | Grand Regard | un verre qui tinte       |
| Nommer               | une plume sur du parchemin | Abri         | une toile de tente       |
| Cordée, Relais       | une corde qu'on tend       | Farce        | un tambourin             |

- Boussole et Nommer sont retirés du grimoire : leur son attend leur éventuel retour.
- Tous viennent de Freesound, **domaine public (CC0)** : aucune mention à montrer. Auteur, lien et retouches dans
  `PISTES.json` (clés `son:…`) ; `tests/gl-pistes-audio.test.js` refuse un son sans déclaration, trop long ou trop lourd.
- Ils se chargent au premier toucher. Un fichier absent, ou qui tarde plus de 0,7 s : le son calculé joue à sa place.
- Dés, page et fouille changent un peu de hauteur à chaque fois (± 4 %).
- Un bruit de plus d'une seconde ne retient le son suivant que 0,9 s : sa fin se laisse recouvrir.
- **En ajouter un** : CC0 seulement, 2 s au plus, − 20 LUFS sur 200 ms, une ligne dans `PISTES.json` et une dans
  `GL_SONS_ENREGISTRES`. Jamais de voix ni de cri ; l'oiseau reste un bruit calculé.

**Un son, un écran** : la projection sonne pour toute la caravane, une tablette pour sa propre
équipe. En surface « Tablettes », la projection ne montre pas les réponses : « Pas encore » n'y sonne
pas non plus (`verdictAuTableau`). Le sablier sonne aussi au poste du prof, un seul coup par navigateur quand la console et la
projection y sont ouvertes ensemble (`sonnerLeSablier`) ; un sablier déjà à zéro à l'ouverture d'un
écran ne sonne pas.

Motifs pentatoniques de 8 notes, un par plateau (un chapitre par plateau) : plateau 1 `do5 ré5
mi5 sol5 mi5 la5 sol5 do6` ; plateau 2 `ré5 mi5 fa#5 la5 si5 la5 ré6 mi6` ; plateau 3 `sol4 la4 si4
ré5 mi5 ré5 sol5 la5` ; plateau 4 `la4 do5 ré5 mi5 sol5 mi5 la5 do6`. La neuvième page reprend le
motif au début, une octave au-dessus, et y reste.

- **Volumes** : 0,22 en projection, 0,10 sur la tablette d'équipe (− 7 dB) ; rien sur le compte d'un
  élève (`playTourSound` sans surface ne joue rien). `GL_TOUR_SONS_NIVEAU` amène chaque son au même
  niveau perçu : − 20 LUFS sur 200 ms en projection, l'oiseau et le chapardeur 3 à 5 dB dessous
  (mesuré par rendu hors ligne, crêtes sous − 2,5 dBFS). Un son nouveau se mesure avant de fixer le sien.
- **La file** (`useGlTourSons`) : les sons se suivent à 450 ms ; un motif de plus d'une seconde et la note d'une page trouvée se laissent finir ; après un jet montré à l'écran, la suite attend que les cubes soient posés ; une relecture de l'état ajoute les
  siens derrière sans rien annuler ; quatre sons au plus par lecture ; un son qui attendrait plus
  de 2,7 s est oublié. La première lecture ne sonne jamais.
- **Un écran jamais touché** n'empile rien : tant que le contexte audio est suspendu, le son est
  oublié (300 ms de marge pour celui du premier toucher).
- **Au tableau**, rien ne sonne avant « Activer le son » sur ce poste (le geste crée aussi le
  contexte audio), ni après « Couper le son », jusqu'à « Remettre le son ». Sur la tablette, le premier toucher débloque le contexte audio.
- **Deux pistes par milieu** (`resolvePlateauAudioSlugs`) se relaient : cinq secondes avant la fin
  du son, la suivante part dans l'autre lecteur et le fondu enchaîne ; si elle ne vient pas, celle
  qui joue continue. Chacune joue au gain qui l'amène à − 20 LUFS et saute ses silences
  (`src/gl/utils/glPistesAudio.js`). Sa provenance et sa licence sont dans
  `data/gl/audio-pack/PISTES.json` : `tests/gl-pistes-audio.test.js` refuse une piste jouée sans
  mesure ni déclaration.
- **Sous un son du tour**, la musique s'abaisse de moitié (`abonnerSonsDuTour`), puis remonte ;
  pendant une question, elle est déjà basse et ne bouge pas.
- **« Volumes »** (projection, son activé) : les curseurs « Musique » et « Sons », gardés sur le
  poste (`gl_projection_volumes`) ; « Nature » en plus dans un milieu qui a un paysage sonore.
- **Le paysage sonore** : un fond de vent et de deux à quatre sons du vivant par milieu, tous
  d'espèces du jeu dans ce milieu (`src/gl/utils/glPaysageSonore.js`, règle pure, table `PAYSAGES` ;
  `glPaysageMoteur.js`, fichiers chargés en mémoire ; `useGlPaysageSonore`). Les neuf milieux des
  quatre plateaux ont le leur ; `toundra_ete` et `toundra_hiver` partagent le dossier `toundra/`.
  - **De temps à autre, et avec la musique** (demande du 29/12/2026) : en phase `jeu` et `souffle`, et
    au camp, un seul animal passe, neuf secondes au plus et un court fondu, porté par un souffle de
    vent ; puis deux à quatre minutes sans rien d'autre que la musique (`GL_PAYSAGE_PAUSE_S`).
    Premier passage une minute au moins après chaque lancement (tour, milieu, camp, son remis), et
    deux après l'animal d'avant. Le temps d'un passage, la musique baisse un peu (× 0,6, en 2 s) ;
    elle ne s'arrête jamais. Volume retenu (`GL_PAYSAGE_DISCRETION`). Les animaux se suivent dans
    l'ordre de la liste, à partir de l'un d'eux tiré au hasard.
  - Au camp : le milieu atteint par la caravane, ou à défaut le premier du chapitre qui a un paysage.
  - **Le voile fait taire** : un milieu a autant de parts que de sons ; un son de moins à chaque part
    des cases **de ce milieu** recouverte, dès la première case de la part (rang du voile,
    `tenir.state.voilePosition`). **Une page tenue ramène** un son (`carnet.tenues`). Rien d'autre n'y
    touche, et tout se recalcule de l'état lu : un écran rouvert dit la même chose.
  - Les sons se taisent dans l'ordre de la liste : en gros, du plus diurne au plus nocturne (en toundra,
    où le jour ou la nuit dure des semaines, c'est un choix du jeu).
  - Un son tu ne passe plus ; tous tus, seul le vent passe. Un son ramené par une page passe le
    prochain, une minute au moins après le passage d'avant.
  - Le voile avance pendant un passage : le vivant se retient trois secondes (× 0,25), le vent reste.
    Le voile n'a pas de son, il retire.
  - Pendant une question, aucun passage ne commence (nouvel essai toutes les 15 s) ; celui qui joue
    baisse (× 0,4). Un son du tour le baisse aussi (× 0,5, sauf pendant une question), comme la
    musique.
  - Il suit le même milieu que la musique (`resolvePlateauMusicBiomeSlug`, la case la plus avancée).
    Au passage d'un milieu à l'autre, l'ancien reste jusqu'à ce que le nouveau soit chargé.
  - **Rien ne l'écrit à l'écran** (demande du 30/12/2026) : ni titre, ni nom d'animal, ni sur le plateau ni sur la
    carte du camp. Seules restent, sous « Volumes », les mentions que demandent les licences. « Nature » à zéro retire
    les passages.
  - Fichier manquant ou contexte audio suspendu : la musique reste.
  - Fichiers : `public/gl/paysage/<milieu>/`, provenance dans `PISTES.json` (clés `paysage:…`). Une
    mention obligatoire (CC BY, CC BY-SA) se montre sous « Volumes » : champ mention de `PAYSAGES`.
    **Aucun corvidé** dans aucun fichier : le contrôler à chaque ajout (BirdNET ou écoute).
  - **Ajouter un son** : une espèce de `gl_species` dans ce milieu, un vrai enregistrement (jamais de
    synthèse ni de licence NC ou ND), l'identification vérifiée, moins de 60 s et de 400 Ko, sa ligne
    dans `PISTES.json`, sa ligne dans `PAYSAGES` avec le début et la fin du passage joué.
- **La musique pâlit** (`useGLPlateauMusic`, prop `palir` de `MusicPlayer`) : passe-bas de 8 000 à
  600 Hz en 0,4 s et volume × 0,5, tenus 3 s, puis retour en 2 s. Les deux lecteurs sont branchés
  une fois sur un `BiquadFilter` (`MediaElementSource`), seulement si le contexte audio tourne et
  que la piste vient de la même origine (`/uploads/…`) — sinon le volume pâlit seul. Sans piste
  qui joue : rien.
- **Réglage** : `modules.voyageur_sounds_enabled`, libellé « Sons du jeu » ; il coupe aussi les sons
  du tour. Le bouton de chaque élève (dans « Mon sac ») coupe ceux de son appareil.
