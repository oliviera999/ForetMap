# Audit — ce qui peut être partagé ou transféré entre ForetMap et Gnomes & Licornes — 29 décembre 2026

Instantané daté, code en v1.299.0, production lue le 29/12/2026. **Suites : T1 à T28
traités** (§ 9) ; de T27, les clés de détermination ne sont pas reprises. Cet audit prolonge [`PARTAGE_FM_GL.md`](./PARTAGE_FM_GL.md) (grille de décision,
lots A et B livrés) et [`AUDIT_SHARED_REFACTO_BUGS_2026-12-20.md`](./AUDIT_SHARED_REFACTO_BUGS_2026-12-20.md) ;
il ne les remplace pas.

## 1. Verdict

**Le code commun est déjà partagé ; le reste à gagner est dans les fonctions et les contenus.**

- `src/shared` compte environ 67 600 lignes ; 202 de ses fichiers servent aux deux applications. La
  duplication mesurée est sous 1 %. Il ne reste qu'un seul import de G&L vers ForetMap hors `src/shared`.
- **Des fonctions n'existent que d'un côté**, alors que leur cœur est déjà commun : statistiques par
  question, choix d'espèces dans le réseau trophique, photos sur ce réseau, mode borne.
- **Les contenus divergent** : 96 termes de glossaire communs, dont 34 classés à un niveau différent ;
  30 espèces communes, avec six statuts UICN contradictoires.

À faire en premier : **T1 à T6**, tous pertinents et peu coûteux, puis **T7 à T10**.

## 2. Méthode et échelle

Relevé des imports de `src/shared`, `scripts/audit-duplication-fm-gl.mjs`, lecture des écrans et des
routes des deux produits, comptages agrégés en production (aucune donnée nominative).

| Pertinence  | Sens                                                                         |
| ----------- | ---------------------------------------------------------------------------- |
| **Haute**   | corrige une incohérence vue par les élèves, ou sert à chaque séance          |
| **Moyenne** | vrai gain, mais pour un usage occasionnel, un seul éditeur ou la maintenance |
| **Faible**  | module peu utilisé, ou besoin non démontré                                   |

| Difficulté | Sens                                                                  |
| ---------- | --------------------------------------------------------------------- |
| **S**      | une petite PR, sans migration, ou contenu seul                        |
| **M**      | une PR avec migration, nouvel écran, ou contenu à rédiger et à relire |
| **L**      | plusieurs PR, ou modèle de données à adapter                          |

La pertinence est un **jugement**, appuyé sur le code et sur l'usage. L'usage est faible, surtout côté
jeu (90 jours : 1 212 ouvertures de ForetMap contre 163 de G&L ; 205 réponses de quiz contre
24 tentatives de QCM). Il ne suffit pas à trancher seul.

## 3. Classement

Sens : **G→F** de G&L vers ForetMap, **F→G** l'inverse, **↔** à harmoniser des deux côtés.

| N°      | Élément                                                         | Sens | Pertinence | Difficulté  |
| ------- | --------------------------------------------------------------- | ---- | ---------- | ----------- |
| **T1**  | Glossaire : définitions et niveaux des termes communs           | ↔    | Haute      | S           |
| **T2**  | Statuts UICN des espèces communes                               | ↔    | Haute      | S           |
| **T3**  | Photos sur le réseau trophique                                  | G→F  | Haute      | S           |
| **T4**  | Retour après erreur : « Pas encore. Relis le texte »            | G→F  | Haute      | S           |
| **T5**  | Vocabulaire souligné selon le niveau de l'élève                 | F→G  | Haute      | S           |
| **T6**  | Commentaires de G&L : interrupteur sans effet                   | F→G  | Haute      | S (retrait) |
| **T7**  | Statistiques par question                                       | F→G  | Haute      | M           |
| **T8**  | Réseau trophique : choix d'espèces et relations selon le niveau | F→G  | Haute      | M           |
| **T9**  | Photo d'espèce dans les questions de quiz                       | G→F  | Haute      | M           |
| **T10** | Exercice « qui mange qui au jardin », sur le moteur Fresque     | G→F  | Haute      | M           |
| **T11** | Mode borne (retour à l'accueil après inactivité)                | G→F  | Moyenne    | S           |
| **T12** | Invitation à installer l'application                            | F→G  | Moyenne    | S           |
| **T13** | Temps de réflexion avant de valider                             | G→F  | Moyenne    | S           |
| **T14** | Sablier de séance                                               | G→F  | Moyenne    | S           |
| **T15** | Liens trophiques manquants                                      | ↔    | Moyenne    | S           |
| **T16** | Protection contre l'écrasement d'une fiche en cours d'édition   | F→G  | Moyenne    | M           |
| **T17** | Notions du programme                                            | F→G  | Moyenne    | M           |
| **T18** | Import de questions : un cœur pour trois fichiers               | ↔    | Moyenne    | M           |
| **T19** | Projection d'un quiz ou d'une séance au tableau                 | G→F  | Moyenne    | L           |
| **T20** | Petits utilitaires : dates, pluriels, `useAppVersion`           | ↔    | Faible     | S           |
| **T21** | Tutoriels de G&L : module vide                                  | F→G  | Faible     | S (retrait) |
| **T22** | Sons d'animaux sur les fiches espèces                           | G→F  | Faible     | M           |
| **T23** | Pré-saisie des espèces et Pl@ntNet                              | F→G  | Faible     | M           |
| **T24** | Éditeur d'article de carnet commun                              | ↔    | Faible     | M           |
| **T25** | Équipes équilibrées                                             | G→F  | Faible     | M           |
| **T26** | QR de classe, vitrine sans compte                               | G→F  | Faible     | M           |
| **T27** | Clés de détermination et groupes emboîtés                       | F→G  | Faible     | L           |
| **T28** | Centre de notifications côté serveur                            | F→G  | Faible     | L           |

## 4. Détail — pertinence haute

### T1. Glossaire commun (↔, S, contenu seul)

- ForetMap a 482 termes, G&L 290 ; **96 sont communs, 3 seulement ont la même définition courte**.
- **34 sont classés à un niveau différent** : 18 sont « base » dans ForetMap et plus avancés dans G&L,
  10 à l'inverse. Un même élève peut donc lire deux définitions du même mot.
- Aucun côté n'est meilleur partout : « chaîne alimentaire » et « producteur » sont plus simples dans
  G&L, « reptile » l'est dans ForetMap.
- **Doublons internes à G&L**, tous actifs : « décomposeur » (GL0063, GL9001) et « réseau trophique »
  (GL0226, GL9005).
- **Proposé** : garder deux tables, relire les 96 termes côte à côte, retenir une définition et un
  niveau par terme. Un test de contenu signalerait ensuite les écarts de niveau.

### T2. Statuts UICN (↔, S, contenu seul)

| Espèce                    | ForetMap | G&L | Liste rouge mondiale [1]                           |
| ------------------------- | -------- | --- | -------------------------------------------------- |
| Arganier                  | LC       | VU  | **VU** : ForetMap à corriger                       |
| Pipit farlouse            | LC       | NT  | **LC** : G&L à corriger                            |
| Tournesol                 | LC       | NE  | **LC** : G&L à corriger                            |
| Romarin, lierre, jujubier | NE       | LC  | **NE** : pas d'évaluation mondiale, G&L à corriger |

- _Rectifié le jour même_ : une première version donnait raison à G&L sur le pipit, d'après des pages
  qui citaient une ancienne évaluation. La copie de la Liste rouge publiée par GBIF (version du
  28/07/2026) tranche.
- Le contrôle étendu aux 278 espèces de G&L a trouvé **14 autres catégories périmées** (oryx algazelle,
  saïga, harfang, hérisson…), et 2 fiches ForetMap notées NE alors qu'elles sont évaluées.
- Règle retenue : la catégorie est **mondiale**. Le sanglier a deux fiches dans G&L, une par biome.

### T3. Photos sur le réseau trophique (G→F, S)

- Le graphe commun sait déjà afficher une photo ronde avec son crédit
  (`src/shared/food-web/FoodWebGraphElements.jsx:108`). G&L la fournit (`routes/gl/food-web.js:59`) ;
  ForetMap ne le fait pas.
- **À faire** : joindre la photo de la fiche dans la route ForetMap, avec son crédit.
- **Piège** : 650 fiches contre 278. Servir des vignettes, jamais l'image d'origine.

### T4. « Pas encore. Relis le texte » (G→F, S)

- Le composant commun porte déjà les deux tons
  (`src/shared/components/LearningAcknowledgeButton.jsx:524`). G&L dit « Pas encore », puis « Relis le
  texte : tu pourras réessayer à 14 h 30 ». ForetMap dit « Réessaie plus tard », puis « Une erreur a
  été commise sur le contrôle de compréhension » : l'élève n'apprend pas quoi faire en attendant.
- Dans ForetMap, 57 % des 106 réponses données pour valider une ressource sont justes : l'échec y est
  courant, le retour après erreur compte donc beaucoup.
- **À faire** : reprendre ces formulations, accordées au genre des ressources de ForetMap (fiche,
  tutoriel, terme). **Le délai d'une heure reste une règle à part** : ne pas y toucher sans décision (§ 7).

### T5. Vocabulaire selon le niveau (F→G, S)

- ForetMap ne souligne à un élève de 6e que les termes « base » (`src/shared/pedagoVisibilityCore.js`,
  `src/utils/learnerLevel.js`). G&L n'a qu'un menu « Niveau », à choisir soi-même
  (`GLGlossaryView.jsx`), alors que ses joueurs sont en 6e.
- **À faire** : appliquer la même barrière dans G&L. Le cœur est déjà dans `src/shared`.
- **Dépend de T1** : filtrer sur des niveaux faux cacherait des mots utiles.

### T6. Commentaires de contexte de G&L (S)

- La route existe et fonctionne (`routes/gl/context-comments.js`), l'administration affiche
  l'interrupteur (`src/gl/utils/glSettingsForm.js:238`), il est allumé en production… et **aucun écran
  de G&L ne s'en sert**.
- **Proposé** : retirer l'interrupteur et la route. Le forum de G&L, qui répond au même besoin, a
  0 message. Les brancher à l'écran serait un lot M.

### T7. Statistiques par question (F→G, M)

- `lib/quizQuestionStats.js` calcule le taux de réussite, les mauvaises réponses qui attirent, la
  discrimination, et place les questions suspectes en tête. Il est écrit pour les deux produits,
  mais **seul ForetMap l'appelle**.
- G&L a 1 027 questions et aucun moyen de repérer les mauvaises. `gl_qcm_attempts` ne garde pas la
  réponse choisie ; elle est pourtant connue au moment d'écrire (`routes/gl/games/qcm.js`).
- **À faire** : une migration (lettre choisie, empreinte de la question), puis un écran pour le prof.
- **Pièges** : chiffres par question, jamais par élève ni par équipe. Avec 24 tentatives en 90 jours,
  l'écran restera peu parlant au début : **enregistrer tôt vaut plus qu'afficher vite**.

### T8. Réseau trophique : choix d'espèces et niveau (F→G, M)

- L'audit du 28/12 a déjà repris les verbes simples, la liste, le « hors biome » et les sources. Il
  reste deux écarts de son § 3 : **la sélection d'espèces** et **les relations montrées selon le
  niveau** (la symbiose est visible en 6e dans G&L).
- À déplacer dans `src/shared/food-web/` : `useFoodWebSelection.js`, `foodWebSelectionModel.js`,
  `FoodWebSelectionPicker.jsx` (environ 560 lignes, aujourd'hui dans ForetMap).
- **Piège** : ne pas fusionner les panneaux eux-mêmes, qui diffèrent légitimement.

### T9. Photos dans les questions de quiz (G→F, M)

- 35 questions ForetMap sur 830 ont une photo ; dans G&L, 905 des 1 010 questions de 6e en ont une.
- **510 questions ForetMap sans photo sont déjà liées à une fiche espèce qui en a une.**
- **À faire** : un bouton « reprendre la photo de la fiche » dans l'éditeur, avec le crédit, puis une
  relecture par lots.
- **Piège** : la photo ou sa légende peut donner la réponse. Pas de reprise automatique en masse.

### T10. « Qui mange qui au jardin » (G→F, M, surtout du contenu)

- Les exercices de la Trame plaisent par leur principe, mais leur code (`lib/glTrameDefis.js`,
  1 613 lignes) dépend des parties et des équipes : **ne pas le transférer**.
- ForetMap a déjà le moteur qu'il faut : `src/shared/fresque/fresqueCore.js` accepte un autre jeu
  « cause → effet » par trois fichiers (`deck.json`, `correction.json`, `hints.json`), et cite les
  « trames d'espèces » en exemple.
- **À faire** : un premier jeu de 12 à 15 cartes tiré des liens sourcés du jardin.
- **Pièges** : l'écran écrit « provoque » en dur (`src/shared/fresque/FresqueBoard.jsx:1064`), il faut
  pouvoir y mettre « est mangé par » ; le schéma (`lib/fresqueDecks.js:64`) n'admet que le type
  `cause_effect` et exige licence, éditeur et cartes titre.

## 5. Détail — pertinence moyenne

- **T11. Mode borne.** `useGlKioskIdleReset.js` (39 lignes, autonome, testé) irait dans `src/shared`
  pour la Visite et le Plan sur un écran du CDI ou des portes ouvertes. L'écran d'attente est à
  refaire : celui de G&L montre des dés.
- **T12. Installation.** `src/hooks/usePwaInstall.js` (103 lignes) n'a pas d'équivalent dans G&L, qui
  se joue sur tablette. Ne pas ajouter le bandeau de mise à jour : son absence est voulue
  (`src/gl/main.jsx:82`).
- **T13. Temps de réflexion.** `resteDeDebat` (`src/shared/glMainCore.js:123`) retarde le bouton de
  validation de quelques secondes. Utile contre les réponses au hasard ; à mesurer d'abord avec
  `duree_ms`, déjà enregistrée par ForetMap.
- **T14. Sablier.** Le cœur (`src/shared/glSablierCore.js`) est pur ; seul l'habillage est à refaire.
- **T15. Liens trophiques.** Aucune contradiction sur les 15 liens G&L entre espèces communes : 8
  existent des deux côtés, **7 manquaient à ForetMap**. Cinq ont une source et sont ajoutés
  (hirondelle → puceron, renard → merle, merle → lierre, mycorhizes avec le thym et le plantain) ;
  mycorhizes avec la pâquerette et la violette : aucune source trouvée, laissés de côté.
  _Rectifié :_ ForetMap n'aide pas les 22 espèces isolées de G&L, aucune n'est à son catalogue. Un seul
  lien passe dans l'autre sens (puceron → plantain).
- **T16. Édition concurrente.** `lib/editRevision.js` protège sept écrans et routes de ForetMap, aucun
  dans G&L (espèces, sorts, glossaire, feuillets). Utile surtout parce que le connecteur Claude peut
  écrire pendant qu'une fiche est ouverte.
- **T17. Notions du programme.** 26 notions dans ForetMap, aucune trace dans G&L. Permettrait de dire
  ce qu'une partie a fait travailler. Le travail est le rattachement de 1 027 questions, pas le code.
- **T18. Import de questions.** `glQcmImport.js`, `glQcmLoreImport.js` et `fmQuizImport.js` font
  2 324 lignes. C'est la seule grappe qui atteint les trois appelants de la grille. Aucun gain visible.
- **T19. Projection.** Rien dans ForetMap pour projeter un quiz ou une séance sans montrer l'écran du
  prof. Reprendre le jeton à durée limitée de `lib/glProjection.js`, **pas la vue** (1 459 lignes liées
  au jeu). À lancer seulement si les séances se développent (20 séances, 7 passages à ce jour).

## 6. Pertinence faible, ou à ne pas transférer

**Faible ou à différer**

- **T20.** Une dizaine de fonctions de date locales et plusieurs `pluriel` : à réunir au fil de l'eau.
- **T21.** Module coupé en production, 0 tutoriel contre 26 dans ForetMap : à retirer plutôt qu'à remplir.
- **T22.** 30 sons d'animaux sous licence claire (`data/gl/audio-pack/PISTES.json`), mais peu concernent
  le jardin (merle et sanglier au moins). ForetMap n'a aucun lecteur audio.
- **T23.** Le catalogue de G&L est presque complet (278 espèces, 276 photos en copie locale).
- **T24.** Déjà relevé (E6 de l'audit du 20/12). 6 articles dans ForetMap, 1 dans G&L.
- **T25.** Le moteur est bon (`lib/gl/teamComposition.js`), mais ForetMap n'a qu'une équipe.
- **T26.** Les élèves de ForetMap ont un compte, et la Visite est déjà ouverte aux invités.
- **T27.** 37 clés dans ForetMap et **aucun parcours enregistré** ; G&L n'a pas de rattachement aux clades.
- **T28.** Les notifications de G&L restent dans le navigateur ; cela suffit pour une partie en classe.

**À ne pas faire**

- **Propre au jeu** : sorts, marché, dés, gemmes, sac, musique.
- **Peu utilisé côté ForetMap** : séances, observations d'espèces (0 en 90 jours), suivi des arbres.
- **Déjà tranché, à ne pas rouvrir** : forum, écrans du glossaire et des tutoriels, statistiques,
  comptes et sessions, routes génériques, tables `gl_*`, icônes peintes de G&L, second facteur dans
  G&L (`PARTAGE_FM_GL.md`, axe C, et audit du 20/12).
- **Tables d'espèces ou de glossaire communes** : le recouvrement est faible (30 espèces sur 278). Un
  contrôle d'écarts coûte bien moins cher qu'une fusion, et respecte l'isolement des produits.

**Absent des deux** : lecture à voix haute des textes. À écrire directement dans `src/shared` si le
besoin existe ; utile aux élèves dyslexiques ou allophones.

## 7. Ordre conseillé et décisions

| Lot   | Contenu            | Pourquoi ensemble                                                   |
| ----- | ------------------ | ------------------------------------------------------------------- |
| **1** | T1, T2             | contenu seul ; T5 en dépend                                         |
| **2** | T3, T4, T5, T6     | petits changements d'écran, cœurs déjà communs                      |
| **3** | T7                 | plus tôt la réponse choisie est gardée, plus tôt il y a des données |
| **4** | T8                 | un déplacement vers `src/shared`, puis G&L                          |
| **5** | T9, T10            | contenu à relire, au rythme voulu                                   |
| **6** | T11 à T14 au choix | indépendants les uns des autres                                     |

Décisions prises le 29/12/2026 : la définition la plus simple partout (T1) ; le délai d'une heure est gardé,
seuls les mots changent (T4) ; les commentaires de contexte sont retirés (T6). Les questions étaient :

1. **T1** : quand les définitions diffèrent, retenir la plus simple partout (proposé), ou garder un ton
   propre à chaque application ?
2. **T4** : garder le délai d'une heure après une erreur dans ForetMap, le réduire ou le supprimer ?
   Proposé : ne changer que les mots d'abord.
3. **T6** : retirer les commentaires de G&L (proposé), ou les brancher ?

## 8. Limites

- Difficultés estimées à la lecture : aucun essai de transfert, aucun test lancé.
- Correspondances d'espèces par nom scientifique et de termes par libellé : un synonyme échappe au compte.
- Les définitions du glossaire et les liens trophiques n'ont pas été vérifiés un par un.
- Aucun retour d'élève ou de collègue n'a été recueilli.

## 9. Suites

T1 à T19 : traités le 29/12/2026, détail dans `CHANGELOG.md`. Ce que le travail a corrigé dans l'audit, ou laissé ouvert :

- **T7.** Les réponses des tablettes d'équipe comptent aussi, dans un compteur anonyme (migration `444`) ; celles d'avant
  ne sont pas récupérées.
- **T9.** 436 questions sont sans photo alors qu'une fiche liée en a une, et non 510.
- **T10.** Deux flèches écartées, faute de source : pucerons → moineau, champignons → cloporte. Merle → épervier, absent
  de la base, a été sourcé et ajouté (migration `443`).
- **T12.** L'invitation se tait tant qu'une partie est en cours ou en pause. Comme une partie dure des semaines, « Mon
  profil » porte la même proposition, en permanence.
- **T16.** Encore sans protection dans G&L : chapitres et plateau, zones du royaume, pages de contenu, tutoriels, réseau
  trophique, comptes, réglages, packs mascotte. Dans ForetMap : l'éditeur de quiz, et une plante modifiée par le
  connecteur, qui n'avance pas `edit_revision`.
- **T17.** 425 questions sur 1 027 ont une notion ; les autres portent sur des noms, des records, la géographie ou la
  géologie. Pas d'écran pour modifier un rattachement : il faut une migration.
- **T18.** Défauts anciens des imports de G&L, gardés tels quels : une question importée sur un emplacement déjà pris
  (biome, catégorie, numéro) remplace l'autre sans prévenir ; un statut vide réactive une question désactivée ; le
  réimport d'un export du lore remet l'ordre des chapitres à 0.

T20 à T28 : traités le 29/12/2026, dans une seconde livraison.

- **T20.** Dates et pluriels ont un module commun ; six homonymes restent à part, car ils ne rendent pas la même chose.
- **T21.** Retrait complet du module. La table `gl_tutorials` reste en base, vide de tout usage.
- **T22.** 13 animaux du jardin ont un son : 3 repris de G&L, 10 nouveaux (iNaturalist, CC0 ou CC BY). La cigale de G&L
  n'est pas celle du jardin, son enregistrement n'est pas repris.
- **T23.** Réutilise le service de ForetMap. Le poids adulte ne se pré-remplit pas.
- **T24.** Une seule carte d'édition ; ses deux habillages gardent leurs mots et leurs classes.
- **T25.** Rien n'est enregistré et aucun chiffre d'élève n'est montré : ForetMap n'a toujours qu'une équipe.
- **T26.** Deux adresses publiques, sans jeton : la connexion et la Visite. Pas de vitrine comme dans G&L.
- **T27.** Les 279 espèces de G&L sont rattachées aux groupes emboîtés (migration `450`). **Clés de détermination non
  reprises** : 37 clés dans ForetMap et aucun parcours enregistré, l'usage est à voir d'abord. Une espèce ajoutée dans
  l'éditeur de G&L reste sans groupe, faute de champ de saisie.
- **T28.** Les avis adressés à un élève sont gardés 60 jours (migration `449`). Un avis ne s'ouvre pas encore sur l'écran
  qu'il annonce.

## 10. Sources

1. [Liste rouge de l'UICN, version du 28/07/2026, copie publiée par GBIF](https://doi.org/10.48580/d4775)
