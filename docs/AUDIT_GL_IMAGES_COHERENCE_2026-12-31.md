# G&L : les images servies vont-elles ensemble ? (31/12/2026)

Suite de `docs/AUDIT_GL_IMAGES_2026-12-29.md`, qui cherchait les défauts image par image. Ici : le style, l'histoire et la
continuité, sur ce qui est servi **aujourd'hui** en prod, version 1.308.0. Rien n'a été modifié en prod.

**Regardé** : les 199 images de la médiathèque qui ont une clé, les 4 images de l'accueil, les 9 images de secours de l'intro,
la première image des 17 mascottes publiées. **Pas regardé** : les photos des fiches espèces (vues le 29/12), les animations des
mascottes, le rendu dans un compte d'élève.

## 1. En bref

- **La série refaite fin décembre tient bien.** Mêmes quatre gnomes, bonnets rouges, autant de gnomettes que de gnomes, licornes
  trapues à corne dorée, fils dorés de la Trame.
- **Le défaut principal : deux séries se mélangent.** Dix images de récit et de monde gardent l'ancien style : que des hommes
  barbus, bonnets bruns ou verts, licorne poulain ou grande comme un cheval. Cinq étaient déjà à retoucher, cinq s'y ajoutent.
- **L'accueil est dans un autre style** que tout le jeu.
- **Une page montre la mauvaise forêt.**
- Garde-fous : dans les images servies, ni visage de Sélène, ni visage du copiste, ni Souffle en créature, ni oiseau nommé.

## 2. Ce qui va

| Ensemble                                          | Constat                                                                                       |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Intro (9 scènes)                                  | Suit le texte, sauf `intro_04`, `intro_06` et `intro_07` (déjà à retoucher)                   |
| Jungle, Sahara, mangrove, landes, forêt d'automne | Images de camp et de biome dans la même série                                                 |
| « Le récit », chapitre 1                          | Trois images sur quatre dans la série                                                         |
| Feuillets illustrés                               | Sélène reconnaissable (poncho bleu, sac brun), toujours de dos ; chaque image suit son texte  |
| Plateaux                                          | Cases, départs, arrivées et indices lisibles ; un oiseau noir peint sur chacun, deux sur le 3 |
| Tables, sacs, plumes, symboles, pages, Olu        | Une seule matière, un seul trait                                                              |

## 3. Ce qui ne colle pas

### 3.1 L'ancienne série encore à l'écran

| Image                                                                                            | Où                                            | Défaut                                                                 | Suite        |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------- | ---------------------------------------------------------------------- | ------------ |
| `recit_04-chap4_taiga-marche-neige`                                                              | Ouverture du ch. 4, camp et péripéties, récit | Six hommes barbus, bonnets ocre et verts, licorne taille cheval        | Ajoutée      |
| `recit_05-chap5_toundra-ete-ouverture`                                                           | Route du ch. 4, camp et péripéties, récit     | Bonnets à pompon et olive, licorne poulain, gribouillis rouge en bas   | Ajoutée      |
| `recit_04-chap4_dernier-campement-carnet`                                                        | Camp du ch. 4, récit                          | Mêmes défauts ; **deux carnets** et une fausse écriture                | Ajoutée      |
| `recit_01-chap1_savane-emerveillement`                                                           | Première image du récit                       | Quatre hommes, licorne tenue, **un coffre** au lieu de la plaque polie | Ajoutée      |
| `biome_savane-africaine`                                                                         | Page « La savane », ch. 1, Écosystèmes        | Que des hommes, licorne lumineuse taille cheval                        | Ajoutée      |
| `recit_02-chap2_*` (campement, reconnaissance, la grise) et `recit_03-chap3_*` (automne, landes) | Récit, camps                                  | Que des hommes, bonnets bruns ou verts                                 | Déjà listées |
| `recit_02-chap2_traversee-du-sahara`                                                             | Ouverture du ch. 2                            | Personnages minuscules                                                 | À laisser    |

### 3.2 L'accueil

Le bandeau et les cartes « Le monde », « Les règles du jeu » et « Essaie un tour » sont des dessins de conte : couleurs
saturées, champignons bleus lumineux, licorne grise ou bleue, gnomes barbus. Un gnome a un bonnet bleu. C'est pourtant la première
chose qu'on voit. Le logo « ai » de deux fichiers est coupé par le cadrage. **Aucune image neuve n'est nécessaire** : la
médiathèque en a de la bonne série (§ 5).

### 3.3 La page « Nommer fait tenir la page » (`ep-I-08`)

Elle appartient à la forêt caducifoliée (plateau 3) et montre la forêt méditerranéenne.

### 3.4 Le miroir change à chaque fois

Le texte parle d'une « plaque polie » rangée dans la boîte. On voit un ovale d'argent (`intro_04`), un ovale de bois brun
(`recit_04-chap4_miroir-du-retour`), un cadre doré (plateau 1) et un coffre (`recit_01-chap1_savane-emerveillement`).
**Modèle retenu pour les retouches : l'ovale d'argent de l'intro**, le plus proche du texte.

### 3.5 Les faits de nature

- **Plateau 1** : les calaos ont la tête jaune orangé des espèces d'Asie, alors que la fiche du jeu est le calao à casque noir,
  d'Afrique centrale. Signalé le 29/12, toujours là. À corriger sans passer par Gemini, qui déplacerait les cases.
- `biome-realiste_taiga` : hibou d'Amérique, ours actif dans la neige. Déjà listée. Cinq pages montrent cette même image.
- Fausses signatures : coins bas des 89 grandes images regardés. Sur une image servie, seulement `biome-realiste_taiga`,
  `biome-realiste_desert-froid` et peut-être `recit_05-chap5_toundra-ete-ouverture`, toutes trois à retoucher.
- `biocenose_toundra-ete_legendee` : renard, lièvre et lagopèdes encore blancs en été. Détail.
- « Le grand-père et le ciel d'oiseaux » (`ep-III-05`) montre la forêt au cerf : pas faux, mais sans lien avec le texte.

### 3.6 Deux familles de personnages

Les mascottes et les cartes Job et Team Spirit ont leur propre style : dessin plus rond, bonnets bleus, licornes ailées ou
sarcelle. Les deux vont ensemble et la parité y est bonne. L'écart avec les peintures est **un choix à assumer, pas une
erreur**. Seule la mascotte « Zeph, Licorne Dark-Punk » sort de tout : image floue et pixelisée, noire, sans autre pareille.

### 3.7 Les images de secours de l'intro

`public/gl/intro/assets/img/*.png` ne s'affichent que si une image de la médiathèque manque. Elles datent de l'ancienne intro :
**le copiste y montre son visage**, le carnet montre un animal inventé.

## 4. Images à retoucher

Dix-neuf, avec leur consigne : `docs/prompts/gl-images-retouches.md`. Les six nouvelles : les cinq « Ajoutée » du § 3.1 et
`recit_04-chap4_miroir-du-retour-se-trouble`, pour son miroir.

## 5. Corrections sans image neuve

**Traité le 31/12/2026, à la demande de l'enseignant** : l'accueil (réglage changé en ligne), la page `ep-I-08` (migration `456`)
et les calaos du plateau 1. Les images et les
textes de secours de l'intro ont suivi le même jour. Reste à décider : la mascotte Zeph.

| Quoi                | Proposition                                                                                                                                                                                                                                    |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accueil             | Bandeau : `intro_09_la-traversee-des-biomes` ; « Le monde » : `biome_jungle` ; « Les règles » : `recit_01-chap1_lecture-du-carnet-nuit` ; « Essaie un tour » : `joie_jungle_lianes-chimpanzes`. Réglage de la charte visuelle, retour possible |
| Page `ep-I-08`      | Mettre l'image de la forêt caducifoliée (migration gardée)                                                                                                                                                                                     |
| Calaos du plateau 1 | Recolorer leurs têtes en noir et gris, sans toucher aux cases                                                                                                                                                                                  |
| Secours de l'intro  | Remplacer les neuf fichiers par les images servies                                                                                                                                                                                             |
| Mascotte Zeph       | La garder ou la dépublier                                                                                                                                                                                                                      |

## 6. Gardées de côté, donc sans urgence

`recit_01-chap1_le-carnet-et-le-monde` (ours et élan dans la savane), les trois `recit_05-chap5_*` de l'épilogue (fausse signature,
miroir doré), les six `recit_00-prologue_*` : aucun plateau joué ne les montre. À refaire avant de s'en servir.
