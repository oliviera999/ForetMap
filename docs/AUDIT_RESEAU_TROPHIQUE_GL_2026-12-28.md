# Audit — réseau trophique de Gnomes & Licornes, puis comparaison avec ForetMap — 28 décembre 2026

Instantané daté : production lue le 28/12/2026 (lecture seule), code en v1.294.11. **Aucune
donnée ni aucun code n'a été modifié.** Les numéros `#` désignent `gl_species_interactions.id`,
sauf mention « FM ».

**Verdict.** La structure de G&L est saine : aucun lien orphelin, et la base est conforme au
fichier de la Trame. Le contenu, lui, a trois défauts qui comptent : un lien faux qui fausse la
réponse attendue d'un défi, des types de lien mal choisis (charognards, termite, pollinisations),
et 55 % d'espèces sans aucune relation. ForetMap est très en avance : presque aucune espèce
isolée, liens sourcés, outils de lecture adaptés au collège.

**Méthode.** Lecture du code et des migrations ; export des 277 espèces et 176 liens G&L, des 650
fiches et 1 279 liens ForetMap ; exécution du cœur `cascade()` sur les 24 scénarios de « La trame
altérée » ; montage du panneau G&L avec des données d'essai ; recherche web sur les liens douteux.
**Non fait** : vérification scientifique des 176 liens un par un, contrôle visuel en production.

> **État au 28/12/2026 : corrigé dans la même PR** (migration `427`, `trame-reseaux.json`, panneau
> G&L). Les constats ci-dessous décrivent la production **avant** cette correction.
>
> - **Fait** : lots 1 à 6 du § 4. Un défaut de plus, trouvé à la relecture : le lemming à collier
>   mange surtout du saule, pas de la mousse. Le réseau de la toundra est corrigé.
> - **Accords** : « Zèbre nourrit Lion » remplace « est mangée par » dans les deux jeux.
> - **Décisions** : type « nécrophagie » créé pour les deux produits ; la Succise entre dans le réseau
>   des landes à la place de la bruyère cendrée ; « Retisser » reste comme il est (les liens d'un
>   biome se lisent dans « La nature »).
> - **Constats restants, traités ensuite** (migrations `429` et `430`) : photo du lemming ; fiche de
>   l'amadouvier (`SP0278`), champignon décomposeur ; 69 liens sourcés pour des espèces isolées ; 21
>   hypothèses de ForetMap documentées, 2 liens retirés ; index de `visit_tutorials` aligné. En plus :
>   les noms des palétuviers noir et blanc étaient inversés.
> - **Reste ouvert** : 21 espèces sans lien avec une autre (10 dans les biomes joués, 11 dans les
>   autres), faute de source ou de partenaire au catalogue. Côté ForetMap, 345 hypothèses : 285
>   notées « à vérifier sur le terrain » n'ont pas été recherchées, 60 l'ont été sans résultat sûr.
>   Aucune observation de terrain n'existe encore : c'est un travail à faire au jardin.

---

## 1. De quoi parle-t-on ?

G&L a deux réseaux reliés entre eux.

| Réseau                | Où l'élève le voit                    | Source                                                              |
| --------------------- | ------------------------------------- | ------------------------------------------------------------------- |
| **Réseau des fiches** | « La nature » → Réseau                | `gl_species_interactions`                                           |
| **Trame**             | défis « Retisser », « Trame altérée » | `data/gl/tenir/trame-reseaux.json` → tables `gl_trame_*` (8 biomes) |

L'import de la Trame recopie ses liens acceptés dans le réseau des fiches
(`lib/glTrameImport.js`, commentaire « sans jamais rien supprimer ni réécrire »). Une erreur de la
Trame se voit donc à deux endroits.

## 2. G&L — constats par gravité

### Majeur

**M1. Le lien « Callune → Damier de la succise » est faux, et il fausse un défi.** (#176 ;
`trame-reseaux.json`, landes, `SP0243>SP0240`)

- La chenille du Damier vit sur la Succise, pas sur la callune [1][2][3]. Le jeu le dit lui-même :
  fiche SP0240 (« chenille spécialiste (succise) ») et indice de `trame-reparer.json`.
- Effet constaté en exécutant la cascade, quand l'élève retire la Callune :

  | Espèce           | Attendu aujourd'hui | Sans le lien faux |
  | ---------------- | ------------------- | ----------------- |
  | Grouse rouge     | diminue             | diminue           |
  | Damier           | disparaît           | inchangé          |
  | Fauvette pitchou | disparaît           | inchangée         |
  | Lézard vivipare  | disparaît           | inchangé          |
  | Vipère péliade   | disparaît           | inchangée         |

- Quatre réponses attendues sur cinq reposent sur ce lien. Un élève qui raisonne juste a donc tort.
- Le test `tests/gl-trame-core.test.js:48` fige ce résultat : il faudra le corriger aussi. Le
  défi perd alors de son intérêt, ce qui demande un autre scénario ou l'ajout de la Succise.

**M2. 151 espèces sur 277 (55 %) n'ont aucun lien avec une autre espèce.** Cela touche 97 des 216
espèces des biomes joués.

| Biome              | Joué | Espèces | Reliées | Liens trophiques internes |
| ------------------ | ---- | ------: | ------: | ------------------------: |
| Toundra            | oui  |      21 |      16 |                        17 |
| Savane             | oui  |      24 |      12 |                        23 |
| Taïga              | oui  |      25 |      14 |                        17 |
| Forêt caducifoliée | oui  |      44 |      25 |                        22 |
| Forêt méditerr.    | oui  |      27 |      12 |                        13 |
| Sahara             | oui  |      22 |      11 |                        12 |
| Jungle             | oui  |      25 |      11 |                        13 |
| Landes             | oui  |      28 |      18 |                        14 |
| Prairie / steppe   | non  |      22 |       4 |                         2 |
| Désert froid       | non  |      21 |       3 |                         2 |
| Mangrove           | non  |      18 |       0 |                         0 |

- Absents du graphe : éléphant de savane, guépard, lycaon, baobab, renard roux, blaireau, chouette
  hulotte, hêtre, loutre, ours polaire, lynx du Canada, bonobo…
- Certaines fiches citent pourtant la proie, présente dans le même biome : pangolin → fourmi
  magnan. _(Rectifié le jour même : « lynx du Canada → lièvre » était cité à tort. Sa fiche vise le
  lièvre d'Amérique. Celui du catalogue est le lièvre variable, d'Eurasie.)_

### Important

**I1. Les charognards sont mal typés, de trois façons.**

- `predation` : 9 liens (#123 à 126, 148, 149, 155 à 157). L'écran affiche « Lion est mangée par
  Vautour africain », de type Prédation.
- `decomposition` : ours brun, glouton, vautour fauve, gypaète, coyote, vautour moine (#62 à 67).
- `detritivorie` : fourmi argentée, renard polaire, sanglier, hyène, phacochère, vautour africain
  (#53 à 55, 57 à 59).
- La règle du projet dit qu'un charognard est un **consommateur**, jamais un décomposeur (skill
  `gl-contenu-science`). Aucun type « nécrophagie » n'existe, ni dans G&L ni dans ForetMap.

**I2. Termite : deux types contradictoires, aucun juste.** `decomposition` (#127 à 129, 15/11) et
`herbivorie` (#351 à 353, 17/12) relient les mêmes espèces. La fiche dit « Détritivore (bois,
herbes mortes, champignons) » : le type attendu est `detritivorie`. L'origine est un changement de
rôle de la carte, que l'import a ajouté sans retirer l'ancien lien (voir I5).

**I3. Des pollinisations produites en série.** Les liens #35 à 52 croisent chaque pollinisateur du
biome avec chaque plante.

- **Bouleau nain** (#36, 40) : à retirer, il est pollinisé par le vent [4].
- **Azuré des mouillères** (#48 à 52) : seule la bruyère à quatre angles (#50) a une source
  trouvée [5][6]. Il manque sa plante hôte (une gentiane) et ses fourmis hôtes, qui sont le vrai
  sujet de sa fiche.
- **Damier** (#43 à 47) et **Camarine** (#38, 42) : non sourcés, à vérifier.

**I4. Le cycle de la matière ne se referme pas.** Aucune des 277 espèces n'a le rôle
« décomposeur », et 4 seulement sont détritivores (lucane, termite, crabe violoniste, lombric).
Les décomposeurs n'existent que comme carte générique `DEC` de la Trame. De plus, lombric (#161) et
lucane (#172) sont typés `decomposition` alors que leur rôle affiché est « détritivore ».

**I5. L'import de la Trame ajoute mais ne nettoie jamais.** Un lien retiré du fichier reste dans le
réseau des fiches ; un lien supprimé à la main revient à la synchronisation suivante ; un
changement de rôle crée un doublon. **Corriger M1 dans le fichier ne suffira donc pas** : il faut
aussi une migration qui supprime #176.

**I6. Sous le graphe, la flèche est à l'envers.** Au clic sur un lien, le graphe annonce « Zèbre est
mangée par Lion », et la ligne du dessous affiche « Prédation : Lion → Zèbre »
(`src/gl/components/GLFoodWebPanel.jsx`). C'est exactement l'erreur que le jeu apprend à éviter.
Comportement reproduit en montant le composant. ForetMap passe par `describeRow` et n'a pas ce défaut.

### Mineur

- **N1.** « Damier **héberge** Succise » : le verbe de `plante_hote` est inversé dans le noyau
  commun (`lib/shared/foodWebCore.js:152`). ForetMap est touché aussi (C1).
- **N2.** Fruits et baies typés `herbivorie` : 11 liens (moabi, palmier-dattier, arbousier, myrtille,
  sureau). ForetMap type merle → sureau en `frugivorie` (FM #214).
- **N3.** 88 liens sur 176 n'ont pas de description : tous ceux venus de la Trame.
- **N4.** « Tous les biomes » affiche les 11 biomes, dont trois non joués. Trois liens (#75 à 77)
  pointent vers le moustique des landes depuis un autre biome, sans le signaler.
- **N5.** La même espèce a une fiche par biome, avec des liens très inégaux : cerf élaphe (0 en forêt
  caducifoliée, 3 en méditerranéenne), bouleau verruqueux (0 et 3), grand-duc (0 et 1).
- **N6.** Les 67 premiers liens (24/06) ne sont dans aucun fichier du dépôt : une base neuve ne les a
  pas. Aucun test de contenu ne contrôle la justesse de ce réseau.
- **N7.** Le bouton de suppression d'un lien (profs) agit sans confirmation.

### À trancher — les solutions de « Retisser » sont lisibles dans « La nature »

Les 112 liens acceptés de la Trame sont **tous** dans le réseau des fiches, ouvert aux joueurs
(`gl.read`). Un élève peut donc y lire les flèches attendues, alors que la documentation dit que le
serveur « ne sert jamais une solution » (`docs/GL_TENIR_A_DEUX.md:429`). Ce peut être voulu
(chercher dans ses ressources) ou non : c'est un choix pédagogique.

### Ce qui va bien

- Aucun lien orphelin. Trame en base identique au fichier : 96 cartes, 112 liens acceptés, 3 à discuter.
- Les flèches du graphe suivent le bon sens ; les cascades sont cohérentes avec leur modèle.
- Les nœuds portent des photos, et l'absence de photo est gérée.

## 3. Comparaison avec ForetMap

| Critère                               | G&L                          | ForetMap                                     |
| ------------------------------------- | ---------------------------- | -------------------------------------------- |
| Fiches / liens                        | 277 / 176                    | 650 / 1 279                                  |
| Fiches sans lien avec une autre fiche | 151 (55 %)                   | 11 (1,7 %)                                   |
| Liens trophiques par espèce reliée    | 1,22                         | 1,74                                         |
| Décomposeurs / détritivores           | 0 / 4                        | 7 / 24                                       |
| Matière morte                         | nœud vague « Environnement » | fiches dédiées (litière, bois mort…)         |
| Liens sans description                | 88 (50 %)                    | 0                                            |
| Source et niveau de preuve            | aucun champ                  | 1 004 liens sourcés (78 %)                   |
| Vocabulaire à l'écran                 | termes savants               | verbes simples au collège (« pond sur »)     |
| Relations montrées selon le niveau    | non (symbiose visible en 6e) | oui (symbiose, compétition : cycle 4)        |
| Espèces hors du lieu choisi           | non signalées                | grisées, avec « vit ailleurs »               |
| Lecture                               | graphe seul                  | graphe, liste, filtres, sélection, glossaire |
| Défis sur le réseau                   | **oui** (Retisser, altérée)  | séances et questionnaires                    |
| Photos sur les nœuds                  | **oui**                      | non                                          |

**Le noyau est commun** (`foodWebCore.js`, `FoodWebGraph.jsx`) : l'écart vient des données et du
panneau qui entoure le graphe, pas du moteur. Les outils ForetMap sont donc réutilisables.

**Recouvrement.** 30 espèces sont communes par leur nom scientifique, mais trois liens seulement :

- hirondelle → moustique et pipistrelle → moustique : même type ;
- merle → sureau : types différents (N2).

ForetMap relie beaucoup mieux certaines espèces communes (merle : 17 liens contre 2) et connaît
sanglier → glands du chêne-liège (FM #617), deux espèces du même biome G&L. C'est une source de
liens déjà vérifiés, à filtrer par biome.

### Défauts propres à ForetMap relevés au passage

- **C1.** Hors vue collège, « Piéride du chou héberge Chou » : verbe inversé sur 80 liens
  `plante_hote`. Même cause que N1, une seule correction.
- **C2.** 368 liens (29 %) sont au niveau « hypothèse », et aucun n'est marqué « observé sur le site ».

## 4. Corrections proposées, dans l'ordre

| Lot | Contenu                                                                                         | Constats    |
| --- | ----------------------------------------------------------------------------------------------- | ----------- |
| 1   | Lien Callune → Damier : fichier, migration, test, nouveau scénario des landes                   | M1, I5      |
| 2   | Affichage : sens sous le graphe, verbe « héberge »                                              | I6, N1, C1  |
| 3   | Import de la Trame : marquer l'origine d'un lien, retirer ceux qui ne sont plus dans le fichier | I5          |
| 4   | Types : charognards, termite, lombric, lucane, fruits ; retrait du bouleau nain                 | I1 à I3, N2 |
| 5   | Relier les espèces isolées des 8 biomes joués, en partant des fiches et de ForetMap             | M2, I4      |
| 6   | Reprendre de ForetMap : verbes simples, liste, « hors biome », source d'un lien                 | § 3         |

### Décisions attendues

1. **« Retisser »** : les solutions restent-elles visibles dans « La nature » ?
2. **Charognards** : créer un type « nécrophagie » commun aux deux produits (proposé : c'est le seul
   mot juste), ou tout ranger en `predation` avec une description ?
3. **Landes** : remplacer le scénario « Callune », ou ajouter la Succise aux cartes ?

## 5. Sources

1. [INPN — Damier de la succise](https://inpn.mnhn.fr/docs-web/docs/download/441055)
2. [DREAL Grand Est — Damier de la succise](https://www.grand-est.developpement-durable.gouv.fr/IMG/pdf/Damier_Succise.pdf)
3. [SHNA-OFAB — Damier de la succise](https://ressources.shna-ofab.fr/fichiers/bnhs13-cahiers-ld-p356-357-damier-de-la-succise_1455895169.pdf)
4. [USDA FEIS — Betula nana](https://www.fs.usda.gov/database/feis/plants/shrub/betnan/all.html)
5. [Belgian Biodiversity — Phengaris alcon](https://projects.biodiversity.be/lepidoptera/species/4450)
6. [Étude flamande sur Phengaris alcon](https://core.ac.uk/download/288120115.pdf)
7. [Macrotermes et Termitomyces (PMC8928904)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8928904/), pour I2
