# Textes validés du chantier « recette » (mot pour mot)

Écrits par Claude le 15/12/2026 à partir de la recette en prod du même jour et des décisions d'Oliv (`DECISIONS.md`,
`DEC-127` à `DEC-136`), relus contre les garde-fous (skill `gl-garde-fous-contenu`). Une session de lot les recopie
**tels quels**. Un texte qui manque : rapport, section « À relire par Oliv », avec une proposition ; jamais inventé dans
le code.

Adresse : « vous » sur la tablette d'équipe et la projection, « tu » sur le compte d'un élève (mode solo des défis,
« Mon sac »). Quand un texte a deux formes, la colonne « élève » sert au compte d'un élève.

## 1. Console du prof (`console-1`)

| Clé | Texte |
| --- | --- |
| Question qui attend sur une tablette | Une question attend sa réponse sur la tablette de l'équipe. |
| Bouton | La poser ici |
| Jet pour une équipe sans tablette connectée (surface tablette) | Aucune tablette de cette équipe n'est connectée : sa question attendra ici. |
| `gl_seance apres`, ligne nouvelle | Questions restées sans réponse : {n} |

## 2. Tablette d'équipe (`tablette-5`, `des-1`)

| Clé | Texte |
| --- | --- |
| Total des dés, avant « Vous avancez… » | {a} + {b} = {total} |
| Total, un seul dé | {a} |

Le texte suivant ne change pas : « Vous avancez de {n} cases : {case}. » (`DEC-110`).

## 3. Projection pilotée (`projection-3`)

Gestes d'équipe (un toucher) et gestes du prof (appui long d'une seconde, `DEC-129`).

| Clé | Texte |
| --- | --- |
| Geste d'équipe, fin du tour de l'équipe active | Nous avons fini |
| Sous ce bouton | Main à : {équipe} |
| Sous ce bouton, dernière équipe | Puis le voile avance |
| Geste du prof, dé gris | Lancer le dé gris |
| Geste du prof, clôture | Clore le tour |
| Geste du prof, ouverture | Ouvrir le tour |
| Geste du prof, passage en jeu | À vous de jouer |
| Aide sous un geste du prof | Maintenir une seconde |
| Bulle d'Olu, bêtise du jour, avant désignation | Qui l'a trouvée ? |
| Carte « Pages à faire tenir », après le toucher d'une page | Quelle équipe la lit ? |

Les textes déjà servis restent : « Le voile avance de {n} cases », « {équipe} a trouvé : {correction} », « Pages à
faire tenir », « À la prochaine séance ».

## 4. La veillée (`veillee-1`)

### 4.1 Écran

| Clé | Équipe (vous) | Élève (tu) |
| --- | --- | --- |
| Bouton de la carte du moment à « Tour terminé » (remplace « Défis de la Trame ») | La veillée | La veillée |
| Titre de l'écran | La veillée | La veillée |
| Sous-titre | Retissez la Trame | Retisse la Trame |
| Bloc du haut | Le défi du soir | Le défi du soir |
| Bouton du défi du soir | Commencer | Commencer |
| Tiroir | Autres défis | Autres défis |
| Niveau suivant d'une échelle (à la place des niveaux verrouillés) | Prochain niveau : {n} cartes | Prochain niveau : {n} cartes |
| Rappel (inchangé) | Un défi réussi compte pour chaque membre présent de l'équipe. | À ton rythme : les indices sont gratuits, et rien n'est retiré si tu n'y arrives pas tout de suite. |

### 4.2 Consignes

| Type | Équipe (vous) | Élève (tu) |
| --- | --- | --- |
| `retisser` | Reliez les cartes : chaque flèche va de celui qui est mangé vers celui qui mange. Touchez une carte, puis celle qui la mange. | Relie les cartes : chaque flèche va de celui qui est mangé vers celui qui mange. Touche une carte, puis celle qui la mange. |
| `fils` | Reliez chaque cause à son effet : touchez une carte, puis celle qu'elle provoque. | Relie chaque cause à son effet : touche une carte, puis celle qu'elle provoque. |
| `adaptation` | Reliez chaque contrainte du milieu au problème qu'elle pose, puis à l'espèce qui a la solution. | Relie chaque contrainte du milieu au problème qu'elle pose, puis à l'espèce qui a la solution. |
| `alteree` | La carte grisée a disparu de ce milieu. Pour chaque autre carte, dites ce qu'elle devient, puis vérifiez. | La carte grisée a disparu de ce milieu. Pour chaque autre carte, dis ce qu'elle devient, puis vérifie. |
| `reparer` | Rangez les six espèces, lisez la leçon, puis choisissez ce qui protégerait deux espèces menacées. | Range les six espèces, lis la leçon, puis choisis ce qui protégerait deux espèces menacées. |
| `ranger` · rôle | Rangez chaque être vivant selon son rôle dans la Trame. | Range chaque être vivant selon son rôle dans la Trame. |
| `ranger` · pays | Lisez l'indice de chaque carte, puis rangez-la dans le pays où elle vit. | Lis l'indice de chaque carte, puis range-la dans le pays où elle vit. |
| Critère de Retisser (correction de casse) | Pour finir : chaque animal a trouvé quelque chose à manger, chaque plante a une suite, et une flèche au moins va vers les décomposeurs. | (identique) |

### 4.3 « Vérifier ensemble » (`DEC-132`)

| Clé | Équipe (vous) | Élève (tu) |
| --- | --- | --- |
| Compteur (ranger, réparer, altérée) | {n} sur {total} placées | {n} sur {total} placées |
| Compteur (retisser, fils, adaptation) | {n} flèches posées | {n} flèches posées |
| Bouton | Vérifier ensemble | Vérifier |
| Attente avant le bouton | Mettez-vous d'accord : le bouton s'allume dans {s} s. | Prends le temps : le bouton s'allume dans {s} s. |
| Tout n'est pas placé | Placez toutes les cartes avant de vérifier. | Place toutes les cartes avant de vérifier. |
| Carte ou flèche fausse | Pas encore. | Pas encore. |
| Flèche à l'envers | Regardez le sens : la flèche va de celui qui est mangé vers celui qui mange. | Regarde le sens : la flèche va de celui qui est mangé vers celui qui mange. |
| Liens manquants (plusieurs) | Il manque encore {n} liens. | Il manque encore {n} liens. |
| Lien manquant (un) | Il manque encore un lien. | Il manque encore un lien. |
| Après trois vérifications sans réussite | Besoin d'un coup de pouce ? Un indice ne coûte rien. | Besoin d'un coup de pouce ? Un indice ne coûte rien. |
| Réussite (remplace « … Une page de veillée rejoint les pages de la caravane. ») | Défi réussi. La Trame se resserre : une page de veillée se révèle sur le paysage. Elle dort encore : trouvez-la ! | Défi réussi. La Trame se resserre : une page de veillée se révèle sur le paysage. Elle dort encore : ta caravane peut la trouver ! |

### 4.4 Olu (catalogue `olu-lignes.json`)

| id | moment | expression | texte |
| --- | --- | --- | --- |
| `olu-105` | `veillee` (nouveau) | `joie` | La veillée commence. Un défi réussi, et une page se révèle sur le paysage. |
| `olu-106` | `veillee` (nouveau) | `pensif` | Ici, on se met d'accord, puis on vérifie ensemble. |

## 5. Les rôles dans la Trame (`veillee-donnees`, `DEC-131`)

Les détritivores (ils mangent de la matière morte) sont des **consommateurs** ; les décomposeurs sont les champignons
et les bactéries.

### 5.1 Aides des catégories de « Le bon rôle » (`trame-ranger.json`, famille `role`)

| Catégorie | Aide |
| --- | --- |
| Producteur | fabrique sa matière avec la lumière (inchangé) |
| Consommateur | mange d'autres êtres vivants, ou leurs restes |
| Décomposeur | champignon ou bactérie : transforme la matière morte en éléments pour le sol |

### 5.2 Cartes qui passent de « décomposeur » à « consommateur »

| Jeu | Carte | Nouveau « pourquoi » |
| --- | --- | --- |
| `role-jungle_afc` | Termites du bois mort | Ils mangent le bois mort : ce sont des consommateurs, et leurs déchets nourrissent les décomposeurs. |
| `role-savane` | Termite (Macrotermes) | Il mange l'herbe sèche et le bois mort : c'est un consommateur. Il cultive même un champignon dans sa termitière pour l'aider à digérer. |
| `role-savane` | Bousier | Ce scarabée mange les bouses et les enterre : c'est un consommateur, qui apporte la matière aux décomposeurs du sol. |
| `role-sahara` | Scarabée ténébrion | Il grignote les débris de plantes mortes au pied des dunes : il mange de la matière morte, c'est un consommateur. |
| `role-foret_mediterraneenne` | Cloportes | Ils mangent les feuilles mortes et les réduisent en miettes : des consommateurs, qui préparent le travail des champignons. |
| `role-foret_caducifoliee` | Lombric commun | Il avale les feuilles mortes avec la terre : c'est un consommateur, qui mélange le sol et aide les décomposeurs. |
| `role-foret_caducifoliee` | Lucane cerf-volant | Sa larve mange du bois mort pendant plusieurs années : c'est un consommateur. |
| `role-taiga` | Petites bêtes de la litière | Elles grignotent les aiguilles tombées : ce sont des consommateurs, qui préparent le travail des champignons. |

### 5.3 Cartes ajoutées (deux jeux n'auraient plus aucun décomposeur)

Carte générique, comme « Décomposeurs du sol » de `trame-reseaux.json` (`generique: true`, sans photo d'espèce).

| Jeu | Carte | Catégorie | « Pourquoi » |
| --- | --- | --- | --- |
| `role-savane` | Bactéries du sol | décomposeur | Invisibles, elles transforment ce qui reste de l'herbe, des bouses et des animaux morts en éléments que les racines reprennent. |
| `role-foret_caducifoliee` | Champignons de la litière | décomposeur | Leurs filaments transforment les feuilles et les branches tombées en éléments que les racines reprennent. |

### 5.4 Carte « Décomposeurs du sol » de Retisser (`trame-reseaux.json`, les sept réseaux)

`precision` : « champignons et bactéries du sol » (au lieu de « champignons, bactéries, vers et petites bêtes de la
litière »).

## 6. Réparer : un indice par espèce à ranger (`trame-reparer.json`, champ `indice` de `a_classer`, `DEC-134`)

L'indice dit ce qu'un naturaliste observe ; il ne dit jamais « en danger », « fragile » ni « menacé ».

| Plateau | Code | Espèce | Catégorie attendue | Indice |
| --- | --- | --- | --- | --- |
| 1 | SP0023 | Gorille des plaines | en danger | Sa forêt est coupée et on le chasse pour sa viande : il en reste de moins en moins. |
| 1 | SP0107 | Vautour africain | en danger | Beaucoup meurent en mangeant des carcasses empoisonnées : on en voit bien moins qu'avant. |
| 1 | SP0095 | Lion d'Afrique | fragile | Il vit encore dans les grands parcs, mais il a disparu de nombreuses régions. |
| 1 | SP0097 | Girafe | fragile | On la voit encore dans les savanes, mais ses troupeaux ont beaucoup diminué en trente ans. |
| 1 | SP0099 | Gnou bleu | pas menacé | Plus d'un million de gnous traversent chaque année les plaines de l'Est africain. |
| 1 | SP0101 | Hyène tachetée | pas menacé | Elle vit dans presque toute l'Afrique, même près des villages. |
| 2 | SP0003 | Addax | en danger | Il en reste quelques centaines à peine dans le désert. |
| 2 | SP0166 | Magot (macaque de Barbarie) | en danger | Ses forêts de cèdres reculent, et on capture des petits pour les vendre. |
| 2 | SP0005 | Gazelle dorcas | fragile | On la croise encore, mais la chasse et les troupeaux la font reculer. |
| 2 | SP0170 | Gypaète barbu | fragile | Il plane encore dans quelques montagnes, mais il est devenu rare. |
| 2 | SP0001 | Fennec | pas menacé | On le trouve dans tout le Sahara, souvent près des campements. |
| 2 | SP0163 | Sanglier | pas menacé | Il est si nombreux qu'il vient retourner les champs, et même les jardins. |
| 3 | SP0241 | Azuré des mouillères | en danger | Il ne vit que dans des prés humides où poussent une plante et une fourmi bien précises : ces prés disparaissent. |
| 3 | SP0081 | Lucane cerf-volant | fragile | Sa larve a besoin de vieux bois mort, qu'on enlève souvent des forêts. |
| 3 | SP0240 | Damier de la succise | fragile | Sa chenille ne mange qu'une plante des prés humides : quand on les draine, il recule. |
| 3 | SP0233 | Fauvette pitchou | fragile | En France, elle est devenue bien plus rare en trente ans. |
| 3 | SP0069 | Chevreuil européen | pas menacé | On le voit souvent au bord des forêts et des champs, partout en Europe. |
| 3 | SP0243 | Callune (bruyère commune) | pas menacé | Elle couvre des landes entières, de la Bretagne à l'Écosse. |
| 4 | SP0047 | Renne / caribou | fragile | Les troupeaux sont encore immenses, mais beaucoup diminuent depuis trente ans. |
| 4 | SP0049 | Ours polaire | fragile | Il chasse sur la banquise, et la banquise fond plus tôt chaque printemps. |
| 4 | SP0052 | Lemming d'Arctique | pas menacé | Certaines années, la toundra en grouille. |
| 4 | SP0050 | Renard polaire | pas menacé | On le trouve tout autour du pôle Nord, d'un continent à l'autre. |
| 4 | SP0137 | Élan / orignal | pas menacé | Il est nombreux dans les forêts du Nord, du Canada à la Sibérie. |
| 4 | SP0142 | Castor d'Europe | pas menacé | Presque disparu il y a cent ans, il est revenu dans beaucoup de rivières. |

À relire par la relecture science (`gl-relecteur-science`) : les catégories de l'Azuré des mouillères et du Damier de la
succise (statuts UICN mondiaux et listes rouges nationales diffèrent) ; elles viennent du catalogue, ce chantier ne les
change pas.

## 7. Fiches d'espèces à corriger en prod (orchestratrice, section 7 bis ; `pistes-1` vérifie)

Table `gl_species`, champ `anecdote`.

| Code | Espèce | Avant | Après |
| --- | --- | --- | --- |
| SP0181 | Arganier | Les chèvres grimpent dans ses branches pour manger ses fruits : un spectacle unique au monde. | Les chèvres grimpent dans ses branches pour manger ses fruits. Plus tard, en ruminant, elles recrachent les noyaux un peu plus loin : sans le savoir, elles sèment de nouveaux arganiers. |
| SP0095 | Lion d'Afrique | Ce sont les femelles qui chassent : les mâles défendent le territoire et la fierté contre les autres lions. | Ce sont surtout les lionnes qui chassent ; les mâles défendent le territoire et la troupe contre les autres lions. |

Raisons : la piste de la zone `cz-p2-05` (question `QCM0467`, bonne réponse « Ses graines voyagent loin de lui ») renvoie
à la fiche de l'arganier, qui ne disait rien de la dispersion (recette du 15/12) ; « la fierté » traduit mal l'anglais
*pride* (un groupe de lions est une troupe).
