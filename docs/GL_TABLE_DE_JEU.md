# Gnomes & Licornes — la table de jeu

> Direction artistique « un jeu de plateau qui s'anime » (décisions 34, 38 et 40 de l'addendum 4,
> 24/11/2026). Posée par le lot `ecrans-7` du chantier G&L « décisions » ; le lot `ecrans-8` y
> ajoutera les surcouches (« Mon sac », projection, vitrine, connexion).

Partout où un élève regarde, l'écran devient une table de jeu : le plateau peint est posé sur du
bois, les textes sont sur du parchemin ou des plaques de laiton, les gemmes sont des jetons de
verre, et chaque équipe joue dans le cadre de son peuple — chêne pour les Gnomes, argent pour les
Licornes. La console du prof et les réglages restent l'outil ForêtMap (décision 34). **Aucune
règle du jeu ne change.**

## 1. Où vit le code

| Élément                                                    | Fichier                                                                                                                                                                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Feuille de la table (tout sous `.gl-table`)                | `src/gl/styles/gl-table.css`, importée par `src/gl/main.jsx` après `gl-tenir.css`                                                                                                                |
| Seul endroit qui pose la table (classe, variables d'image) | `src/gl/utils/glTableDeJeu.js` (`useGlTableDeJeu`, `tableDeJeuActive`, `peupleDeLEquipe`, `plaqueDeRole`)                                                                                        |
| Jeton de verre d'une gemme                                 | `src/gl/components/GLJetonGemme.jsx`                                                                                                                                                             |
| Icône peinte de la médiathèque, ou rien                    | `src/gl/components/GLIconePeinte.jsx` (`useIconePeinte`)                                                                                                                                         |
| Racines qui portent `.gl-table`                            | `GLTenirEcranEquipe` (tablette d'équipe et écran d'équipe du compte d'un élève, avec `data-peuple`) ; la racine `.gl-app` du compte d'un élève (`AppGL`, jamais pour le staff ni pour un invité) |

Rien ne vit dans `src/shared/styles/*` ni dans `src/index.css` (budget de l'écran de connexion
de ForêtMap). La feuille pèse 9,1 Ko minifiée (2,4 Ko compressée).

## 2. L'interrupteur « Table de jeu »

Réglage `modules.table_de_jeu_enabled` (booléen, défaut vrai ; clé client `tableDeJeuEnabled`),
dans les réglages des modules : « Table de jeu (habillage, animations, plumes de l'oiseau) ».

- **Éteint** : la classe `.gl-table` n'est posée nulle part, et rien de la feuille ne s'applique.
  Tout rend l'affichage d'avant : emoji des gemmes, plaque de rôle sans « à toi », émoji 🌫️ de
  l'état « Le voile avance. », barre d'élève d'avant. Ni les règles ni les données ne changent.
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
| `--gl-verre`                      | `radial-gradient(circle at 35% 30%, #fff8 0 18%, transparent 19%), radial-gradient(circle, #e9c46a, #b98a1e)`                                    | jeton de verre sans image                                             |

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

| Clé (forme `GL_`)  | Clé réelle      | Emploi                                                                                          | Repli                                                       |
| ------------------ | --------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `GL_table_bois`    | `table_bois`    | fond derrière le plateau, en `cover`                                                            | dégradé radial brun ; couleur unie sous 640 px              |
| `GL_cadre_gnome`   | `cadre_gnome`   | cadre de la tablette d'une équipe Gnome (`border-image`, 9 tranches, `border-image-slice: 18%`) | double bord `--gl-chene-*`, ombre interne                   |
| `GL_cadre_licorne` | `cadre_licorne` | cadre de la tablette d'une équipe Licorne                                                       | bord `--gl-argent-bord`, liseré intérieur bleu nuit de 3 px |
| `GL_plaque_laiton` | `plaque_laiton` | facultative : aucun emploi aujourd'hui                                                          | le dégradé `--gl-laiton` est la règle                       |
| `GL_gemme_verre`   | `gemme_verre`   | jeton de verre                                                                                  | `--gl-verre`, cercle de 1,2 em                              |
| `GL_icone_voile`   | `icone_voile`   | pictogramme fixe à côté du mot « voile »                                                        | le texte seul                                               |

Non employées ici : `GL_icone_gemme`, `GL_icone_plume` (pour une plume en icône :
`GL_plume_chaud`), `GL_icone_seuil` (remplacée par `GL_icone_sac`, lot ecrans-8).

**Comment le code trouve une image.** Une feuille CSS ne peut pas appeler `img()`. `img(clé)`
(`src/gl/assets/index.js`) est synchrone : il rend le substitut (`GL_ASSET_PLACEHOLDER_URL`) tant
que `loadGlAssetRuntime()` n'a pas fini, puis l'adresse de l'image si la clé existe ;
`img('GL_table_bois')` retrouve `table_bois` par normalisation. `useGlTableDeJeu` pose, sur la
racine `.gl-table`, une variable par image trouvée (`--gl-table-bois-img`, `--gl-cadre-gnome-img`,
`--gl-cadre-licorne-img`, `--gl-gemme-verre-img`) et se recalcule quand l'index est chargé : le
repli s'affiche d'abord, l'image ensuite. Aucun autre composant n'appelle la médiathèque pour une
matière, et aucun appel réseau ne s'ajoute à l'index déjà chargé (chaque image trouvée reste une
requête d'image). Une icône (le voile) passe par `GLIconePeinte` : l'image, ou rien.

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
- **Gemmes** (`GLJetonGemme`) : bourse de la barre, bandeau et tiroir de l'équipe, Marché. Le
  composant rend l'émoji d'avant et le jeton ; la feuille cache l'un ou l'autre. Le compte et le
  nom lisible (« gemmes ») ne changent pas.
- **Typographie** : Cinzel (`--gl-font-heading`) seulement pour les titres de monde (titre du
  chapitre, carte « Au camp », `.gl-titre-monde` pour les lots suivants) ; Caudex ailleurs, petits
  titres en gras. Planchers : 15 px pour les petits textes et 16 px de corps au compte d'un élève,
  17 px sur la tablette ; boutons de 48 px au moins. Les jetons `--text-*` de la plateforme ne se
  redéclarent pas : la table pose `--gl-table-corps` et `--gl-table-petit` en `max()`.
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
- Mouvement réduit respecté (la table n'ajoute aucune animation à ce jour).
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
