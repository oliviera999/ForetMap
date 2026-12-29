# Audit du premier monde de Gnomes & Licornes (jungle, puis savane) — 29 décembre 2026

Périmètre : tout ce que la classe lit et voit au plateau 1 : récit projeté, chapitre, 43 cases, 33 pages de Sélène, mot
du Passeur, zones de chasse, Trame, 152 questions tirées en partie, 50 fiches d'espèces, glossaire et images. **Constat
seul : aucun code, aucune donnée de prod n'a changé.**

Méthode : lecture de la prod par le connecteur (les catalogues `data/gl/tenir` y sont à jour) ; images téléchargées et
regardées ; adresses des images testées. Questions et fiches relues par deux relectures scientifiques séparées. Colonne
« Appui » des tableaux : **source** (vérifié en ligne, § 9), **vu** (constaté dans la base ou sur l'image),
**à sourcer** (connaissance générale : à confirmer avant de corriger).

> **Suite, le même jour** : O1 à O5, la liane à eau, la page de la savane (termites) et l'étoile d'`ep-IV-08` sont corrigés
> (fichiers `data/gl/tenir` et migration `432`). Les constats ci-dessous décrivent l'état **d'avant**. Les images de jungle
> de l'ouverture ont encore les défauts du § 3.2 (I5) : elles sont provisoires.

> **Décisions prises le 29/12/2026** : le point d'eau tarit en savane ; le potamochère roux remplace l'hippopotame pygmée ;
> le calao à casque noir remplace le calao à casque jaune.
>
> **Traité** : § 2 par la migration `432` ; § 4, § 5, § 7 et le tirage du § 6 par la migration `433`, avec leurs catalogues ;
> § 3.1 et trois des neuf images du § 3.2 par `data/gl/medias-mondes/`. **Reste ouvert** : six images à refaire, la réécriture
> des questions du § 6, les cases qui se répètent. Les autres mondes : [audit des images](AUDIT_GL_IMAGES_2026-12-29.md).

## 1. La réponse : oui, la jungle d'abord, puis la savane

| Cases   | Milieu                             |
| ------- | ---------------------------------- |
| 1 à 21  | Jungle d'Afrique centrale          |
| 22      | Lisière                            |
| 23 à 43 | Savane africaine (arrivée au camp) |

Le plateau peint, l'ordre de voyage des pages en base (jungle 1030-1052, savane 1054-1074) et
`docs/reference/gl/chapitres-et-progression.md` disent la même chose. **Le récit projeté et quelques textes disent le
contraire** : c'est le premier défaut à corriger (§ 2).

## 2. Ce qui contredit l'ordre du voyage

| N°  | Où                                            | Constat                                                                                                                                                      | Proposition                                                                                            |
| --- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| O1  | `recit-planches.json`, ouverture 1 à 3        | Les trois images montrent la savane. La première porte pourtant « D'abord la jungle… », la deuxième « Sélène a commencé ici. »                               | Des images de jungle à l'ouverture (`biome-realiste_jungle` en attendant mieux)                        |
| O2  | `recit-planches.json`, camp                   | La caravane est en savane ; l'image (`lecture-du-carnet-nuit`) montre la jungle de nuit                                                                      | Échanger avec `page-se-recolore`, qui est une savane de nuit                                           |
| O3  | Récit du chapitre (`story_markdown`)          | Légende : « La savane d'or, où le voyage commence. »                                                                                                         | « La savane d'or, au sortir de la jungle. »                                                            |
| O4  | Présentation des milieux (`biotope_markdown`) | La savane est « Plus au sud » ; Sélène marche « toujours vers le nord »                                                                                      | « Plus au nord »                                                                                       |
| O5  | `passeur-plateau4.json`, plateau 1            | Ordre lu : jungle, **savane**, jungle, savane, savane (`ep-I-sem` passe avant `ep-V-02`)                                                                     | Permuter les pages 2 et 3 ; mettre à jour les `ordre_voyage` du fichier, différents de ceux de la base |
| O6  | Page `ep-I-01` « Premier matin »              | Elle est en savane : on croit lire le début du voyage, alors que les premières pages sont dans la jungle                                                     | Retitrer (« Premier matin dans l'herbe »), ou accorder le texte                                        |
| O7  | Le point d'eau tari                           | Le récit et LQCM0358 le placent « au cœur de la jungle » ; la case 26 qui porte ce nom est en savane ; la page `ep-I-03`, du même titre, parle d'autre chose | Choisir un seul lieu. La savane est le plus simple : la case y est déjà et la saison sèche l'explique  |
| O8  | Couverture du chapitre et introduction        | L'image de repli et deux scènes de l'introduction montrent la savane                                                                                         | Une image de jungle pour la couverture ; l'introduction peut rester                                    |

## 3. Les images

### 3.1 Elles manquent

| N°  | Où                    | Constat                                                                                   | Proposition                                      |
| --- | --------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------ |
| I1  | Page `ep-I-04`        | `gl-biome-mangrove-01.png` répond 404 et n'a pas d'équivalent déclaré : l'image disparaît | Ajouter la correspondance vers `biome_mangrove`  |
| I2  | Page `ep-quot-1`      | `gl-biome-jungle-afc-scene-riviere.png` : même défaut, aucune image proche                | En faire une, ou retirer la figure               |
| I3  | Biocénose du chapitre | Une coupe illustrée pour la savane, aucune pour la jungle                                 | Poser `biocenose_jungle`, une fois corrigée (I5) |

### 3.2 Elles montrent autre chose (toutes « vu »)

| N°  | Image                                                                 | Constat                                                                                                                        |
| --- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| I4  | `joie_jungle_lianes-chimpanzes`                                       | Un **chimpanzé avec une queue**                                                                                                |
| I5  | Celle-ci, `biocenose_jungle`, `biome_jungle`, `biome-realiste_jungle` | Le calao est le calao bicorne, **d'Asie**. Broméliacées et papillon bleu d'Amérique, ornithoptère d'Asie, amanites tue-mouches |
| I6  | `le-carnet-dans-la-savane`                                            | Un **addax**, antilope du Sahara (monde 2), et un mot illisible « Tname »                                                      |
| I7  | `page-se-recolore`, `lecture-du-carnet-nuit`                          | Un addax sur l'une, un renard roux et des mots sans sens sur l'autre                                                           |
| I8  | `le-carnet-et-le-monde` (inutilisée)                                  | Élan, ours, runes : à ne pas employer au monde 1                                                                               |
| I9  | Presque toutes, plateau compris                                       | L'étoile de Gemini reste en bas à droite                                                                                       |

### 3.3 Les photos des fiches (affichées au catalogue)

| Fiche                     | Ce qu'on voit                                                  | Appui |
| ------------------------- | -------------------------------------------------------------- | ----- |
| SP0030 Hippopotame pygmée | Une **carte de répartition**, sans animal                      | vu    |
| SP0108 Autruche           | Une **carte de répartition**, sans animal                      | vu    |
| SP0034 Picatharte         | Une planche ancienne avec **deux espèces**, sans dire laquelle | vu    |
| SP0045 (marantacée)       | _Maranta leuconeura_, plante d'appartement d'Amérique          | vu    |
| SP0023 Gorille            | Un gorille de montagne, pas celui des plaines                  | vu    |
| SP0036 Acajou             | _Khaya senegalensis_, arbre de savane, dans l'herbe jaune      | vu    |
| SP0042 Raphia             | _Raphia australis_, d'Afrique australe                         | vu    |
| SP0043 Liane à eau        | Le fruit d'un _Tetracera_ photographié au Brésil               | vu    |
| SP0033 Calao              | Un oiseau minuscule en vol, méconnaissable                     | vu    |

### 3.4 Les photos des questions

117 des 152 questions ont une photo. Je n'ai trouvé son affichage que dans la fenêtre du jeu classique
(`GLQcmPopover.jsx`), pas dans « Tenir à deux » : **sans urgence**, sauf si ces photos servent ailleurs. D'après les noms
de fichiers, 29 sont hors sujet : l'**équipage d'Apollo 11** sur les tourbières (QCM0086), des **lémuriens tués**
(QCM0114), un corail des Fidji sur le carbone (QCM0106, 0120, 0270), un panda (QCM0300). Retirer d'abord QCM0114.

## 4. Les faits à corriger : la jungle

| Où                                                                                                   | Écrit aujourd'hui                                                                    | Ce qui est vrai, ou correction                                                                                                                                | Appui     |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| **SP0043 Liane à eau (sécurité)**                                                                    | « eau buvable », « La couper en sortie de stage de survie »                          | La même fiche dit plus loin que rien ne garantit cette eau. Écrire « on ne la boit pas » et retirer la survie                                                 | vu        |
| SP0030 Hippopotame pygmée, et Trame de la jungle                                                     | Placé en Afrique centrale                                                            | Il vit au Liberia, en Sierra Leone, en Guinée et en Côte d'Ivoire. Le remplacer (décision 2)                                                                  | source    |
| SP0033 Calao à casque jaune, première rencontre, question de lecture et indice de la zone `cz-p1-01` | « Afrique centrale » et « Afrique de l'Ouest » dans la même fiche ; il sème le moabi | Espèce d'Afrique de l'Ouest, jusqu'au Cameroun. Le grand semeur du moabi est l'**éléphant**, comme le dit déjà la Trame ; aucune source trouvée pour le calao | source    |
| Page de la jungle et biocénose                                                                       | « Sur un seul arbre », plus d'insectes que dans toute une forêt                      | Le fait établi porte sur les **fourmis** : 43 espèces sur un arbre du Pérou, autant que dans les îles Britanniques                                            | source    |
| SP0034 Picatharte                                                                                    | « crâne nu jaune et noir »                                                           | Rouge, noir et bleu-lilas ; aussi au Gabon et en Guinée équatoriale                                                                                           | source    |
| SP0032 Bongo                                                                                         | « la seule antilope où les deux sexes portent des cornes »                           | Le gnou, l'oryx et l'élan aussi                                                                                                                               | à sourcer |
| QCM0085                                                                                              | « 4 à 10 fois plus qu'à Paris »                                                      | 1 500 à 3 000 mm contre 650 : **2 à 5 fois**                                                                                                                  | calcul    |
| QCM0065                                                                                              | « Le mandrill, ce grand singe »                                                      | « ce singe » : il a une queue                                                                                                                                 | à sourcer |
| QCM0100                                                                                              | Le figuier étrangleur « parasite »                                                   | Il prend la lumière et la place, il ne puise pas dans l'arbre                                                                                                 | à sourcer |
| QCM0074, VQCM0043, VQCM0044                                                                          | « le sol est mince »                                                                 | C'est la couche **fertile** qui est mince                                                                                                                     | à sourcer |
| QCM0070                                                                                              | Mamba vert                                                                           | L'espèce de cette forêt est le mamba de Jameson                                                                                                               | à sourcer |
| QCM0113                                                                                              | « L'Australie a d'autres mines » comme mauvais choix                                 | Elle a produit beaucoup de tantale : changer ce choix                                                                                                         | à sourcer |
| SP0023, SP0029, SP0034, SP0035, SP0037                                                               | Effectif et statuts de menace datés                                                  | GBIF, le 29/12/2026 : pangolin géant EN, picatharte NT, grenouille goliath EN, iroko NT ; gorille : effectif à reprendre                                      | à sourcer |
| SP0040, SP0042                                                                                       | Wengé « coule dans l'eau » ; raphia de 25 m                                          | Presque aussi lourd que l'eau ; ce record est celui de _Raphia regalis_                                                                                       | à sourcer |
| SP0039 Moabi                                                                                         | « Fruits jusqu'à 6 kg »                                                              | Très douteux                                                                                                                                                  | à sourcer |
| Péripétie `per-02`                                                                                   | « Pluie de mousson »                                                                 | « Averse », plus simple en 6e. **Rectifié le 29/12** : « mousson » n'est pas une erreur, les pluies du Gabon viennent bien d'un flux de mousson               | source    |

## 5. Les faits à corriger : la savane

| Où                                 | Écrit aujourd'hui                                              | Ce qui est vrai, ou correction                                                                                                   | Appui     |
| ---------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------- |
| **Page de la savane**              | « les vautours puis les termites le mangent »                  | Les termites mangent des plantes mortes. Olu se trompe exprès sur ce point (`olu-64`) : la page dit donc comme sa bêtise         | vu        |
| **Glossaire GL0261 (termite)**     | « décomposeurs majeurs »                                       | La Trame le compte comme consommateur : accorder le glossaire                                                                    | vu        |
| **Pages `ep-IV-08` et `ep-IV-04`** | « L'étoile est haute, ce soir »                                | Près de l'équateur, l'étoile Polaire est au ras de l'horizon. « Encore basse » serait juste, et elle monterait de monde en monde | source    |
| QCM0275                            | « Non, l'oiseau ne parasite pas »                              | Le pique-bœuf boit aussi le sang des plaies : ce choix est défendable                                                            | source    |
| SP0101 Hyène                       | « 1,20-1,80 m au garrot » ; mord « comme un crocodile »        | C'est la longueur du corps (garrot : 70 à 90 cm, à sourcer). Un grand crocodile mord bien plus fort                              | source    |
| SP0111 Baobab                      | Plus de 2 500 ans, mort en 2018 ; Madagascar                   | Environ 2 450 ans (datation discutée), mort en 2010-2011 ; 2018 est l'année de l'étude                                           | source    |
| SP0114 Acacia karoo                | Donne la gomme arabique des sodas                              | Elle vient surtout de deux autres acacias                                                                                        | à sourcer |
| SP0118 Combretum                   | Étymologie arabe                                               | Mot latin : remplacer par ses fruits ailés                                                                                       | à sourcer |
| SP0115                             | « Andropogon (herbe à éléphant) »                              | Trois plantes mêlées ; la fiche décrit _Hyparrhenia rufa_                                                                        | à sourcer |
| SP0096, SP0097                     | L'éléphant et la girafe sont tous deux « le plus grand »       | « le plus lourd », « le plus haut »                                                                                              | vu        |
| QCM0263                            | « fossiles humains (comme Lucy) »                              | « de notre grande famille »                                                                                                      | à sourcer |
| QCM0279                            | Le léopard chasse à d'autres heures que le lion                | Les deux chassent surtout la nuit                                                                                                | à sourcer |
| QCM0262                            | « Plus de 5000 mm comme en jungle »                            | QCM0085 dit 1 500 à 3 000 mm                                                                                                     | vu        |
| QCM0266                            | « l'eau ne monte pas au ciel »                                 | Elle s'évapore : l'élève qui coche cela a raison                                                                                 | vu        |
| QCM0252, QCM0284                   | Énoncé et retour se contredisent                               | Baobab « parfois plus de 1 000 ans » ; savanes « sur plusieurs continents »                                                      | vu        |
| QCM0291, QCM0297                   | 30 000 éléphants tués « chaque année » ; 30-50 % du PIB kényan | Pic de 2010-2012 ; part du tourisme à revoir                                                                                     | à sourcer |
| QCM0250, QCM0276                   | « elles » pour les termites                                    | Le mot est masculin                                                                                                              | vu        |
| Case 40                            | « Lion à l'affût », mais il « somnole à l'ombre »              | « Lion à l'ombre »                                                                                                               | vu        |

**À assumer, pas à corriger d'office** : la savane mêle le suricate (Afrique australe) aux gnous du Serengeti. La savane
qui sépare le Congo du Sahara n'a ni l'un ni l'autre. C'est un portrait de savane africaine, à dire comme tel.

**Non tranché** : le nid fait du corps des fourmis (`ep-I-colonne`), typique des légionnaires d'Amérique ; rien trouvé de
sûr pour les fourmis d'Afrique.

## 6. Les questions : la forme

Les bonnes réponses sont presque toutes justes, et aucune question de nom latin n'est plus tirée. Les anciennes
questions (QCM00xx et QCM02xx) ne suivent pas l'étalon des questions vives :

| Défaut (sur 76 par milieu, comptage des relectures)    | Jungle | Savane     |
| ------------------------------------------------------ | ------ | ---------- |
| Bonne réponse deux fois plus longue : elle se devine   | 34     | 46         |
| Au moins un choix farfelu (« Le bois est radioactif ») | 30     | environ 48 |
| Le même retour pour toutes les erreurs (VQCM)          | 15     | 15         |
| Au-dessus du niveau de 6e                              | 9      | environ 9  |
| Groupes de doublons nets                               | 7      | 4          |

À sortir du tirage (`usage_tenir = 0`) : **QCM0078** (effets psychotropes d'une plante), **GQCM9107** et **GQCM9103**
(« cycle 4 »), **QCM0270** (choix confus), puis les doublons, en gardant la version VQCM. Modèles pour réécrire :
QCM0251, QCM0277, QCM0281.

## 7. Les mots et le rythme

- **« La caravane » employé pour une équipe.** Les 15 cases de question disent « la caravane avance d'une case », et
  `src/shared/glTenirCaseEffetCore.js:209-211` « Belle rencontre : la caravane repart. ». C'est l'**équipe** qui avance ;
  la caravane est toute la classe (`DEC-113`). Deux tests fixent ces textes (`gl-migration-cases-question`,
  `gl-tenir-case-effet-core`).
- **Cases qui se répètent** : 35 et 36 sont la même « Carte question perturbations », 41 et 42 la même « Carte question
  biome », juste avant l'arrivée.
- `ep-I-04` est la page la plus abstraite du monde, et ne parle pas de la jungle où elle se trouve.

## 8. Ordre conseillé

1. **Le sens du voyage** (O1 à O5) et les mots : fichiers du dépôt et une migration de textes, aucune image à créer.
2. **Les faits visibles** : SP0043 d'abord, puis termites, étoile, calao et moabi, insectes, et les lignes « vu », « calcul »
   et « source » des § 4 et 5. Les lignes « à sourcer » suivent, une fois confirmées.
3. **Les images manquantes** (I1 à I3) et les neuf photos de fiches.
4. **Le tirage** : sortir les questions du § 6, puis réécrire les autres par petits lots.
5. **Les illustrations à refaire** (I4 à I7, étoile de Gemini).

Décisions à prendre :

1. **Point d'eau tari** : en savane (conseillé) ou en jungle ?
2. **Hippopotame pygmée** : le remplacer par une espèce du bassin du Congo, fiche et Trame comprises (conseillé), ou le
   garder en disant qu'il vit en Afrique de l'Ouest ?
3. **Calao** : passer au calao à casque noir, d'Afrique centrale (conseillé), ou corriger seulement son aire ?

## 9. Sources et limites

Hippopotame pygmée : [Mammal Diversity Database](https://mammaldiversity.org/taxon/1006389),
[EDGE](https://www.edgeofexistence.org/species/pygmy-hippopotamus/). Calao :
[BirdLife](https://datazone.birdlife.org/species/factsheet/yellow-casqued-hornbill-ceratogymna-elata),
[IUCN Hornbill SG](https://iucnhornbills.org/yellow-casqued-hornbill/). Moabi :
[WWF](https://wwf.panda.org/discover/knowledge_hub/where_we_work/congo_basin_forests/the_area/wildlife/plants/moabi/).
Fourmis : [Wilson, 1987](https://www.andesamazon.org/biblio_display_info.php?id=2190). Picatharte :
[BirdLife](https://datazone.birdlife.org/species/factsheet/grey-necked-rockfowl-picathartes-oreas/text),
[World Land Trust](https://www.worldlandtrust.org/?p=20359). Étoile Polaire :
[EarthSky](https://earthsky.org/brightest-stars/polaris-the-present-day-north-star/). Baobab :
[Patrut et al., 2018](https://www.nature.com/articles/s41477-018-0170-5),
[NPR](https://www.npr.org/sections/goatsandsoda/2018/06/11/616085781/why-are-some-of-africas-biggest-baobab-trees-dying-off)
(datation discutée). Morsures :
[Discover Wildlife](https://www.discoverwildlife.com/animal-facts/strongest-bites) (estimations très variables).
Pique-bœuf : [Science News](https://www.sciencenews.org/article/do-oxpeckers-help-or-mostly-just-freeload). Suricate :
[Animal Diversity Web](https://animaldiversity.org/accounts/Suricata_suricatta/).

Sources lues surtout par des extraits de recherche. Les photos de questions sont jugées sur leur nom de fichier.
Les questions de lore du monde 1 n'ont été vues qu'en partie (LQCM0358 et 0359). Rien n'a été essayé en classe.
