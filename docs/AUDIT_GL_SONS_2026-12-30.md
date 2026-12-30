# Audit des sons de Gnomes & Licornes, hors animaux — 30 décembre 2026

Suite de l'audit du 28/12 (provenance, volumes, défauts, tous corrigés). Ici : le ton, les moments muets, le sound design.

**Méthode.** Chaque son est rendu hors ligne par le module livré (`playTourSound`, `playVoyageurSound`), puis mesuré. Les
18 musiques du voyage et les 2 de l'intro sont mesurées aussi. **Je n'entends pas** : les jugements s'appuient sur ces
mesures, les partitions et l'intention. 👂 marque ce qui reste à juger à l'oreille, en salle.
La page d'écoute (avant / après) a été remise à part, elle n'est pas dans le dépôt.

> **État (30/12/2026)** : les dés, la page, la fouille et les sorts sont **remplacés par des enregistrements** du domaine
> public, choisis par Oliv après écoute ; les dés sonnent quand ils se posent (constat 1). Voir `docs/GL_TABLE_DE_JEU.md`,
> « Les sons enregistrés ». Le reste (réponses, oiseau, camp, sac de l'élève, musique) est encore à l'état de proposition.

## 1. Verdict

**L'idée est dans le ton, la matière ne l'est pas encore.** Bois pour les Gnomes, verre pour les Licornes, motifs par
monde, aucune menace, aucun son qui gronde : à garder. Mais les sons à notes sont des oscillateurs nus : ils risquent de
faire « bip » là où l'image montre du bois et du parchemin. Et le moment le plus attendu, le jet de dés, sonne au
mauvais instant.

## 2. Les cinq constats

1. **Les dés claquent avant de se poser.** Le son part à l'évènement `dice_roll`, quand les cubes commencent à rouler. Il
   dure 0,3 s ; les faces se posent à 1,2 s à la projection, donc 0,9 s de silence avant l'arrivée (0,1 s au moins sur la
   tablette, plus si le réseau répond vite). Il y a toujours trois coups, même pour un ou deux dés. (Lu dans le code.)
2. **Tous les sons ont la même matière.** Même montée (3 ms), même extinction, aucune pièce autour. Pour 13 des 15 sons du
   tour, 63 à 100 % de l'énergie tient dans une seule raie ; les battements d'ailes font exception. Hors verre et ailes,
   0,2 % au plus de l'énergie dépasse 4 kHz : pas de bruit de choc, donc pas de bois.
3. **Rien ne varie.** Chaque son revient identique ; les trois battements d'ailes sont le même, trois fois (corrélation
   1,00). Une séance fait entendre les dés, les ailes et les réponses des dizaines de fois.
4. **« Bonne réponse » et « Pas encore » se ressemblent trop** : deux notes montantes, une tierce ou une quarte, même timbre, durée
   voisine (0,26 et 0,36 s). Peu de chose les sépare dans une classe bruyante.
5. **Les motifs ne sont pas dans le ton des musiques.** 11 musiques sur 18 ont au moins une note du motif étrangère à leur
   gamme, surtout au Sahara et dans les landes. « Bonne réponse » (son mi) frotte sur 7 ; « Pas encore », sur
   aucune. Tonalité estimée par calcul : 👂.

## 3. Son par son

Niveau : LUFS sur 200 ms, à la projection. « Pureté » : part de l'énergie dans une seule raie.

| Son               | Déclenché par                             | Durée           | Niveau | Centre   | Pureté | Avis                                                                     |
| ----------------- | ----------------------------------------- | --------------- | ------ | -------- | ------ | ------------------------------------------------------------------------ |
| Tour ouvert       | `tour_ouvert`                             | 0,49 s          | −20    | 629 Hz   | 86 %   | **Retoucher** (timbre). Au monde 1, il finit comme « Bonne réponse »     |
| Dés, Gnomes       | `dice_roll`                               | 0,29 s          | −20    | 918 Hz   | 82 %   | **Refaire**, et déplacer à l'arrivée                                     |
| Dés, Licornes     | `dice_roll`                               | 0,41 s          | −20    | 2 292 Hz | 93 %   | **Refaire**, et déplacer                                                 |
| Bonne réponse     | `qcm_answer` juste                        | 0,26 s          | −20    | 624 Hz   | 90 %   | **Retoucher** : plus vif, plus de matière                                |
| Pas encore        | `pas_encore`                              | 0,36 s          | −20    | 471 Hz   | 88 %   | **Retoucher** : plus lent, feutré. Les notes sont justes                 |
| L'oiseau se pose  | `fouille`, `chasse_sonde`, `page_reparee` | 0,38 s          | −24,7  | 2 300 Hz | —      | **Refaire** : l'oiseau vole 0,9 s, le son en dure 0,4                    |
| Chapardeur        | `chapardeur`                              | 0,36 s          | −24,4  | 2 488 Hz | —      | **Retoucher** avec les mêmes ailes. Peu distinct de l'oiseau             |
| Page trouvée      | `page_trouvee`                            | 0,21 s          | −20    | 523 Hz   | 100 %  | **Refaire** : une note nue pour le grand moment du jeu                   |
| Page tenue        | `page_tenue`                              | 0,15 s          | −20    | 1 787 Hz | 93 %   | **Refaire** : le verre couvre le bois, on croit entendre un dé           |
| Palier de Lumière | `lumiere_palier`                          | 0,56 s          | −20    | 740 Hz   | 71 %   | **Garder** l'idée, nouveau timbre                                        |
| Carnet complet    | `carnet_complet`                          | 1,15 s          | −20    | 815 Hz   | 91 %   | **Garder** l'idée, nouveau timbre                                        |
| Camp              | première équipe arrivée                   | 2,7 s (8 pages) | −20    | 740 Hz   | 100 %  | **Garder** l'idée, nouveau timbre                                        |
| Sort lancé        | `spell_cast`                              | 0,42 s          | −20    | 508 Hz   | 63 %   | **Refaire** : un glissé de synthétiseur, le plus loin du parchemin       |
| Défi relevé       | `defi_case_releve`, `defi_trame_reussi`   | 0,44 s          | −20    | 657 Hz   | 93 %   | **Retoucher** (timbre)                                                   |
| Sablier           | fin du décompte (projection, console)     | 0,52 s          | −20    | 748 Hz   | 84 %   | **Retoucher** : du laiton pour la dernière note                          |
| Le voile avance   | `voile_avance`                            | —               | —      | —        | —      | **Garder** : la musique pâlit, aucun son. C'est la meilleure idée du lot |

**Le sac de l'élève** (9 sons, sur son compte, après un geste). Même timbre, et des niveaux jamais accordés : de −28,9
(niveau gagné) à −40,8 LUFS (cri du Gnome), soit 12 dB d'écart.

- « Regard du proche » a 28 % de son énergie sous 200 Hz : un petit haut-parleur lui retire 7 dB. Il joue aussi la
  quarte de « Pas encore », une octave plus bas, pour annoncer un **gain**. À refaire.
- Le « cri » du Gnome (dent de scie grave, 53 % sous 200 Hz) ressemble à un ronflement d'appareil : à refaire en bois.
- « Loupe », « niveau gagné », les autres gestes : garder l'idée, nouveau timbre, même niveau.

**La musique** est bien réglée. Niveaux mesurés = niveaux déclarés (à 0,1 LU près), deux pistes par milieu, fondu de 5 s,
licences toutes déclarées (Suno, abonnement confirmé). Trois réserves :

- **Très grave.** Les musiques ont de 31 à 90 % de leur énergie sous 200 Hz. Sur un petit haut-parleur (coupé à 300 Hz),
  elles baissent de 1,3 LU (landes) à 7,1 LU (jungle 1, nuit polaire 2) : les milieux ne sont plus au même niveau. 👂
- **L'intro est plus forte que le jeu** : −18,5 LUFS pour la boucle, −16,9 pour le final, contre −20 au plateau.
- **La boucle de l'intro a un trou** : elle s'éteint (−20 dB sur 5 s) puis repart d'un coup, toutes les 2 min 37.

## 4. Les moments muets

**Principe : le son suit l'image, pas l'évènement.** La file actuelle (450 ms entre deux sons) joue à l'arrivée des données,
alors que l'écran prend plusieurs secondes à montrer dés, pion et carte. Les sons nouveaux partent du composant qui
affiche ; `des` quitte la file quand les dés sont animés, et y reste sinon.

| Prio | Moment                          | Déclencheur                                                                        | Écran                            | Durée, niveau                   | Sans superposition                                                                                             |
| ---- | ------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1    | Les dés roulent, puis se posent | `GLProjectionDes` : `roule`, `pose` ; `useGlTenirDes` : `attente`, `roule`, `pose` | projection, tablette de l'équipe | 1,2 s ou 1 s, −25 ; arrivée −20 | le roulement s'arrête à `pose` ; un coup par dé ; dés saisis par le prof ou mouvement réduit : l'arrivée seule |
| 1    | La fouille                      | évènement `fouille` (remplace `oiseau-pose`)                                       | projection, tablette             | 1,5 s, −24                      | un seul son : terre, puis ailes et pattes. Retarder l'envol de 0,55 s, ou chevaucher les ailes                 |
| 1    | La page se détache              | évènement `page_trouvee`                                                           | projection, tablette             | 0,65 s, −20                     | dans le son actuel : papier, puis note                                                                         |
| 2    | Le pion avance                  | chaque saut de `useGLBoardMascotMotion` (550 ms)                                   | projection, tablette de l'équipe | 0,2 s, −28                      | sauté si un autre son joue ; n'abaisse pas la musique (elle pomperait)                                         |
| 2    | La carte de la case             | `GLProjectionCarteCase` visible                                                    | projection                       | 0,3 s, −25                      | elle arrive déjà après le pion                                                                                 |
| 2    | La main passe                   | `turn_change`                                                                      | projection                       | 0,4 s, −24, matière du peuple   | passe par la file                                                                                              |
| 3    | Péripétie                       | `GLPeripetieOverlay` visible                                                       | projection                       | 1 s, −21                        | elle attend déjà la fin des dés                                                                                |
| 3    | Une page s'ouvre                | ouverture de `GLPageFeuille`                                                       | tablette, compte de l'élève      | 0,5 s, −24                      | suit un toucher                                                                                                |

**À laisser silencieux** : question posée et temps de réflexion ; arrivée d'un indice (`piste`, bande des indices : la
classe lit) ; dé gris et voile (il n'a pas de son, il retire) ; pages pâlies ; bourses, dons, Marché ; présences, rôles,
annonces ; `defi_case_pas_encore` ; phases. Les badges et honneurs pourraient sonner sur le compte de l'élève, plus tard.

Avec cela, un tour à quatre équipes passe d'une quinzaine à une trentaine de sons (estimation d'après les règles). D'où
les niveaux bas du pion et de la carte, et la possibilité de s'arrêter à la priorité 1.

## 5. Améliorer l'ensemble, par effet

1. **Caler les dés sur l'image.** Le plus gros gain, sans même toucher au timbre.
2. **Donner une matière** : modes propres du bois, du verre, du laiton, et un petit bruit de choc. Le dé de bois tombe de
   82 à 19 % de pureté. Les notes tenues restent assez pures (51 à 97 %) : c'est leur choc et leur extinction qui changent. 👂
3. **Une seule pièce** : la même réverbération courte (0,38 s) et la même table de bois sous tous les sons.
4. **Varier un peu** : hauteur du bois ± 5 %, du verre ± 3,5 %, notes accordées à 3 centièmes de demi-ton, rythme ± 15 %.
5. **Accorder les motifs aux musiques** : mondes 1 et 2 un ton plus bas, monde 3 trois demi-tons plus haut, monde 4
   inchangé (un ton plus bas la nuit polaire). Notes étrangères : de 25 à 4, sur 18 musiques. 👂

**Faisable dans `glVoyageurSounds.js`, sans fichier audio** : le prototype fait 141 lignes (5,5 Ko compressé), et calcule un son
en 7 à 40 ms ici. Sur une tablette ancienne, le préparer au repos et garder trois variantes.

## 6. Les lots

| Lot                                 | Contenu                                                                 | Effort     | Décision à prendre                                                      |
| ----------------------------------- | ----------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------- |
| **A. Les dés justes**               | Roulement et arrivée calés sur les cubes, bois et verre, un coup par dé | S          | Faire (recommandé) ? Rouler aussi sur la tablette, ou au tableau seul ? |
| **B. Une matière commune**          | Moteur bois / verre / laiton, pièce, variation ; les 15 sons du tour    | M          | Valider le timbre après écoute sur le vidéoprojecteur                   |
| **C. Fouille et pages**             | Terre, vol et pose, papier de la page                                   | S, après B | Son d'abord, ou l'envol retardé de 0,55 s à l'écran ?                   |
| **D. Pion, carte, main, péripétie** | Quatre sons bas, au tableau                                             | S, après B | Lesquels ? Je mettrais le pion et la carte, puis je jugerais en classe  |
| **E. L'accord**                     | Motifs transposés, « Bonne réponse » ramenée dans la gamme              | S          | Comparer à l'oreille sur les vraies musiques avant de changer           |
| **F. Sac et intro**                 | 9 sons au même niveau ; intro ramenée à −20 LUFS et raccord adouci      | S          | Refaire ou retirer les « cris » de mascotte ?                           |

Ordre conseillé : **A et B ensemble, écoute en salle, puis C**. D et E après cette écoute.

## 7. Limites

- Rien n'est écouté, ni ici ni en salle. Le haut-parleur de la classe est simulé par un simple filtre.
- La tonalité des musiques est une estimation ; certaines changent peut-être de ton en route.
- Le décalage des dés est lu dans le code, pas chronométré sur une partie réelle.
- Sur la page d'écoute, l'accord de la dernière ligne est synthétique : ce n'est pas la musique du jeu.
- Aucun fichier du dépôt n'a changé, aucun appel au connecteur de production.
