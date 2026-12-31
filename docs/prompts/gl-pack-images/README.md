# G&L : refaire les mascottes et les icônes avec Gemini

Document de travail du 31/12/2026, pour une conversation où Claude écrit les demandes, contrôle et assemble, et où
Oliv (ou Claude dans le navigateur) génère dans Gemini. Le ZIP du pack contient ce texte, les références, les consignes
prêtes à coller et l'outil.

**Les scènes peintes ont leur propre pack**, envoyé à Oliv le même jour (document `docs/prompts/gl-images-retouches.md`,
dix-neuf images). Elles ne sont pas ici.

Dans le dépôt, les consignes se refabriquent avec
`python3 tools/mascot-packs/planches/prompts.py --sortie consignes`, et l'outil est
`tools/mascot-packs/planches/planches.py` (`outils/planches.py` dans le ZIP).

## 1. Message à coller pour démarrer

```text
Voici le pack « mascottes et icônes » de Gnomes & Licornes. Lis LISEZ-MOI.md en entier, puis on commence par l'étape 1.
Donne-moi une consigne à la fois, avec le nom de l'image de référence à joindre. Quand je te renvoie l'image, contrôle-la
avec la liste du § 5, dis-moi si on la garde ou ce qu'il faut redemander, puis découpe-la avec l'outil et montre-moi le
résultat. Choisis toi-même entre deux variantes. À la fin de chaque personnage, envoie-moi son ZIP et un aperçu animé.
Tiens à jour la liste de ce qui est fait : on reprendra sur plusieurs jours.
```

## 2. Ce qu'il y a à faire

| Étape | Quoi                                                                            | Images | Consignes                                  |
| ----- | ------------------------------------------------------------------------------- | ------ | ------------------------------------------ |
| 1     | Réparer les défauts visibles des mascottes en service                           | 12     | `consignes/00-reparations.md`              |
| 2     | Les icônes peintes (48, neuf par image)                                         | 6      | `consignes/icones.md`                      |
| 3     | Les scènes à retoucher : l'autre pack (**fait** le 31/12/2026)                  | 19     | son propre document                        |
| 4     | Refaire chaque mascotte en entier, dessin net et vraies animations (17 × 18)    | 306    | `consignes/<personnage>.md`                |
| 5     | En option : la version femme du Gnome du bestiaire ; trois expressions pour Olu | 21     | `consignes/gnomebestf.md` ; § 7 ci-dessous |

**À savoir avant de se lancer** : un compte Gemini donne environ 8 à 12 images par jour. Les étapes 1 à 3 tiennent en quatre
ou cinq jours. L'étape 4 entière demande environ un mois avec un compte. On peut s'arrêter après n'importe quel
personnage : chaque pack se livre seul.

**Ordre de l'étape 4** : `kraavoleur` (présent dans toutes les parties), puis un gnome et une licorne à chaque fois, homme et
femme ensemble, pour qu'aucun peuple ne passe avant l'autre : `gnome`, `gnomeforetf`, `licorneciel`, `licorneairf` ;
`gnomemont`, `gnomemontf`, `licornemer`, `licornemerf` ; `gnomebest`, `licornebestiaire`, `licornebestf` ; `gnomeneon`,
`gnomeneonf`, `licorneneon`, `licorneneonf` ; puis `olu`.

**Pour gagner du temps** : la planche P10 (triste, tendre) ne sert à aucun moment d'une partie. La garder pour la fin. Le pack
complet la réclame quand même : `assembler --incomplet` permet de livrer sans elle.

## 3. Ce que les images d'aujourd'hui ont de travers

Mesuré sur les 17 packs publiés (près de 2 400 images), et relu à l'œil.

- **La marche n'alterne presque jamais les jambes** : la même jambe reste devant, le personnage glisse. Chez les licornes,
  la première et la dernière image sont de trois quarts : le corps saute à chaque pas.
- **Olu court comme il marche.** L'oiseau ne vole que sur quatre images sur huit : il se pose entre deux battements.
- **Gestes presque pareils** : danser, montrer et saluer se ressemblent, surtout chez les licornes.
- **Contours** : un liseré rose suit le dessin (jusqu'à 13 % du contour chez les néons), trace de l'ancien fond magenta.
- **Licornes trop élancées** : la direction artistique les veut trapues, de la taille d'un poney.
- **Symboles qui flottent** : ampoules, cœurs, « Z ». À remplacer par l'expression du visage et du corps.
- **Champignon rouge à pois blancs** sous le nez ou dans la main (« examiner ») : l'amanite tue-mouches est toxique. Une jeune
  fougère, un gland ou un coquillage la remplace.
- **Défauts nets**, geste par geste : voir l'étape 1. Le panneau du gnome des montagnes porte même un mot anglais, « TRAIL ».

Les objets brillants de l'oiseau restent : c'est un voleur, il a son butin.

## 4. La méthode

1. **Une seule image de référence par demande.** Plusieurs références à la fois ne marchent pas.
2. **Une seule conversation Gemini par personnage.** Finir un personnage avant le suivant.
3. **P00 d'abord** : la planche modèle, à partir de `references/<personnage>.png`. La recommencer jusqu'à ce qu'elle soit
   parfaite, puis l'enregistrer sous `recu/<personnage>-P00.png` : c'est elle, et elle seule, qu'on joint pour P01 à P17.
   (À l'étape 1, on joint la référence d'origine : les gestes refaits doivent ressembler à ceux qu'on garde.)
4. **Fond uni, jamais « transparent »** : Gemini peindrait un damier. Blanc pour la plupart ; bleu pour les personnages blancs,
   crème ou beiges, que le blanc mangerait. La couleur est déjà dans chaque consigne.
5. **Télécharger en taille réelle** (le bouton de Gemini, pas une capture d'écran), sous le nom donné par la commande.
6. **Découper** avec la commande écrite sous chaque consigne. L'outil trouve les poses, retire le fond et son liseré, met
   toutes les images à la même échelle et au même sol.
7. Si Gemini mélange les deux rangées, demander une rangée à la fois, avec la même consigne réduite à cette rangée, et lancer
   la commande avec ce seul geste (`--etats wave:4`).

L'outil demande Python, Pillow et numpy (`pip install pillow numpy`).

## 5. Le contrôle, avant de garder une planche

- **Le compte** : huit poses, deux rangées de quatre. Aucune ne touche sa voisine, rien n'est coupé.
- **Le personnage** : tous ses accessoires, sur chaque pose ; même taille de tête partout ; rien d'inversé (une sacoche qui
  change de côté trahit une image en miroir).
- **Le geste** : c'est bien celui demandé, pas celui de la planche d'avant. Les quatre poses sont vraiment différentes. À la
  marche, **la jambe de devant change** entre la rangée 1 et la rangée 2.
- **Le fond** : uni, sans ombre au sol.
- **Rien d'écrit**, aucun symbole qui flotte.
- **Doigts, pattes, ailes et oreilles comptés.** Une licorne a quatre pattes et une corne ; l'oiseau, deux pattes et deux ailes.

Une erreur à la fois dans la demande de correction (« Same sheet, change only this: … »). Après deux essais ratés, ouvrir
une nouvelle conversation Gemini avec la même planche modèle.

**Après la découpe**, regarder `controle/<personnage>.png` (une rangée par geste) et l'aperçu animé. Si tout un geste est plus
grand ou plus petit que les autres, sa première pose n'était pas debout : relancer la commande avec
`--debout <hauteur du personnage debout, en pixels, sur la planche>`.

## 6. Livrer une mascotte

1. `deriver` (profil et dos), `controler`, `assembler` : les trois commandes sont à la fin de chaque fichier. Images de
   512 × 512, deux fois plus fines qu'aujourd'hui, pour 3 à 5 Mo par pack.
2. Dans ForêtMap : Réglages → Mascottes, **ouvrir le pack à remplacer**, « Exporter ZIP » (la copie de secours), puis
   « Importer ZIP » en choisissant **« Remplacer le pack sélectionné »**. Le pack garde son identité et reste publié : les
   équipes déjà créées gardent leur mascotte. « Nouveau pack » sert seulement à un personnage nouveau.
3. Regarder la mascotte marcher sur un plateau, sur une tablette et au vidéoprojecteur.
4. Pour revenir en arrière : réimporter la copie de secours de la même façon.

**Icônes** : remettre les fichiers `GL_icone_*.webp` à une conversation Claude Code. Ils vont dans `data/gl/medias-table/`, et
les écrans les prennent seuls, à la place des émojis.

## 7. Le médaillon d'Olu : trois expressions (option)

Un seul médaillon sert aujourd'hui, partout. Trois expressions le rendraient plus vivant ; **le code est à écrire ensuite**, les
images seules ne changent rien. Joindre `references/olu-medaillon.png`, dans une même conversation, une demande par ligne :

```text
Edit the provided round medallion of a red fox. Keep the brass frame, the fox, its scarf or bag, the light, the colours and the
framing exactly the same. Change only the expression: <EXPRESSION>. No text, no letters. High definition, square image, plain
white background outside the frame.
```

- `amused smile, one eye winking` → `GL_olu_portrait_amuse`
- `attentive, ears forward, looking at the viewer with curiosity` → `GL_olu_portrait_attentif`
- `gentle and reassuring, soft eyes, small smile` → `GL_olu_portrait_rassurant`

## 8. Les garde-fous

- **Le Souffle et le voile ne sont jamais une créature** : ni yeux, ni bouche, ni silhouette. Jamais le visage de Sélène.
- **L'oiseau n'est jamais nommé** dans un texte que lit un élève. Son nom de code ne sort pas de ce dossier.
- **Gnomes et licornes à égalité**, femmes et hommes à égalité. Aucun peuple n'est plus beau, plus fort ou mieux équipé.
- **Aucun texte peint** dans une image.
- **Aucune étoile, pièce ou gemme mangée ou gagnée** : on dirait un gain du jeu.
- **Jamais de vraie peur ni de blessure** : les élèves ont onze ans.
- **Science** : une bête réelle garde ses proportions, son continent et sa saison.
