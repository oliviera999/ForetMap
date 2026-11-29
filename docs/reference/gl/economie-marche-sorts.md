# L'économie du jeu : cœurs, gemmes, marché et sortilèges — Gnomes & Licornes

> **Public de ce document : professeurs, maîtres du jeu (MJ) et administrateurs.**
> Il décrit ce que le jeu fait aujourd'hui, sans jargon technique.
> Retour au sommaire : [../README.md](../README.md)

## À quoi ça sert

Comprendre d'où viennent et où vont les points du jeu — pour l'expliquer simplement
aux élèves et régler des séances équilibrées.

> **Le jeu classique (cœurs, score d'équipe) n'est plus proposé ; ce document le décrit pour les
> anciennes parties.** Le sort Relance est éteint par défaut (réglage « Sort Relance », Réglages →
> Tenir) : tant qu'il l'est, aucun écran ne le propose et aucun jet n'attend.

> **« Tenir à deux » : une seule monnaie.** Depuis le 18 novembre 2026, une classe qui joue la
> mouture « Tenir à deux » n'a plus qu'une bourse, les **gemmes 💎** : aucun écran n'y montre ni
> n'y nomme de cœurs. Les trois premières parties de ce document (les deux jauges, le Marché, les
> sortilèges) décrivent le **jeu classique** ; pour « Tenir à deux », lisez directement
> [« Tenir à deux » : une seule monnaie](#-tenir-à-deux---une-seule-monnaie-la-place-le-grimoire).

## Les deux jauges : cœurs ❤️ et gemmes 💎

Chaque joueur possède deux jauges **personnelles et durables** (elles ne se remettent
pas à zéro entre les parties), plafonnées à 99 :

- **Cœurs ❤️** — les points de vie.
- **Gemmes 💎** — les points de pouvoir.

L'ensemble s'appelle la **vitalité** ; c'est un réglage global à activer, et
l'administrateur choisit les valeurs de départ des nouveaux joueurs (3 et 3 par
défaut).

### Le plafond de jeu (nouveau réglage)

Le 99 ci-dessus est une limite **technique**. À côté existe désormais un plafond
**de jeu** : **« Cœurs maximum »** et **« Gemmes maximum »** (Réglages GL → Gameplay),
réglables de 1 à 99. La valeur **0 (par défaut) signifie « pas de plafond »** — le jeu
se comporte exactement comme avant tant que vous n'y touchez pas.

Pourquoi ce réglage existe : sans plafond, les cœurs ne font que monter. Ils cessent
d'être une ressource sous tension, et tous les sortilèges de soin (Soins, Transmission,
Résurrection) deviennent inutiles puisqu'il n'y a jamais de pénurie. Fixer un plafond
(5 est la valeur discutée pour une année de 6ème) redonne de la valeur au soin et rend
la gestion de son capital réellement intéressante.

**Deux règles à connaître avant de l'activer :**

- **Le plafond bloque les gains, il ne confisque rien.** Un élève déjà à 9 cœurs le
  jour où vous fixez le plafond à 5 **ne perd pas 4 cœurs**. Il ne peut simplement plus
  monter ; son solde ne redescend que par ses propres dépenses. Une sanction rétroactive
  et invisible serait incompréhensible pour un élève de 6ème — le jeu ne le fait pas.
- **Le plafond s'applique au jeu, pas au MJ.** Les effets de cases et les
  récompenses de feuillets le respectent (un gain qui ferait dépasser est tout
  simplement ignoré : rien n'est pris à personne). Sur le **Marché**, un échange
  qui ferait dépasser le plafond d'un des deux joueurs est **refusé** — personne
  ne perd rien, personne n'en gagne. Sans cela, le Marché serait le contournement
  évident (« donne-moi tes cœurs, je suis au maximum ») _ou_ ferait disparaître
  la monnaie du donneur. Un **ajustement manuel du MJ** reste souverain : vous
  pouvez toujours accorder un dépassement exceptionnel.

**Le triple rôle, assumé** : les mêmes points servent de jauge de vie/pouvoir, de
monnaie d'échange et de récompense. C'est voulu — un seul système simple plutôt que
trois compteurs — et c'est pourquoi le jeu affiche désormais, partout où l'on dépense,
« _tu dépenses tes cœurs/gemmes — il te restera N_ ».

## Le schéma des flux

```
  ENTRÉES                              SORTIES
  ────────                             ────────
  Ajustements du MJ  ──►  ❤️ 💎  ◄──  Lancement de sortilèges
  (par joueur/équipe)      │           (coûts en gemmes et/ou cœurs)
  Récompenses de           │
  feuillets (cœurs)  ──►   │    ◄──   Consultation/effacement de
                           │           feuillets (coûts en gemmes)
                           ▼
                    Marché : les gemmes circulent
                    entre camarades (rien ne se crée,
                    rien ne se perd — ça s'échange).
                    Les cœurs, eux, ne circulent pas.
```

À côté existe le **score d'équipe** : un compteur par équipe et par partie, alimenté
notamment par la résolution d'actions — il ne se confond pas avec la vitalité
(individuelle et durable).

## Le Marché

- **Les cœurs ne s'échangent pas** (réglage par défaut) : seules les **gemmes 💎** circulent
  entre joueurs. La raison est simple — si un cœur peut être retiré à un élève pour un écart
  de conduite, le laisser s'échanger permettrait de le racheter à un camarade, ou de se le
  faire offrir : la mesure n'aurait plus aucune portée. Une monnaie s'échange, une sanction non.
  Le réglage **« Cœurs échangeables sur le Marché »** (Réglages GL → Gameplay) permet de revenir
  au comportement historique si votre usage des cœurs ne porte aucune signification de conduite.
- **Les feuillets, eux, s'échangent** : un joueur peut proposer un feuillet de son carnet
  (jusqu'à 10 par offre). C'est une **copie** — il garde le sien, et le feuillet devient
  lisible par **toute l'équipe** du camarade qui le reçoit, comme n'importe quelle
  découverte. Le nom de celui qui l'a trouvé le premier reste attaché au feuillet : on
  n'offre pas la paternité d'une découverte, on offre une lecture.
  - Un élève ne peut proposer que ce qu'il a déjà — y compris ce qu'il a trouvé lors d'un
    chapitre précédent, puisque son carnet le suit d'une partie à l'autre.
  - Si l'équipe du camarade **a déjà** ce feuillet, elle **garde le sien** : la copie ne
    l'efface pas davantage, et une découverte faite sur la carte ne se transforme pas en
    simple échange.
  - Si **un joueur** de cette équipe a déjà le feuillet dans **son** carnet (trouvé lors
    d'un chapitre précédent, ou dans une autre équipe), l'échange n'efface pas davantage
    sa copie personnelle. Il offre une lecture à ses camarades qui ne l'avaient pas.
  - Le receveur doit **participer à une partie en cours** : sans équipe active, l'échange
    est refusé avec un message explicite (le feuillet n'aurait nulle part où atterrir).
  - Réglage **« Feuillets échangeables sur le Marché »** (actif par défaut, nécessite le
    module Carnet de Sélène).
- Un échange se fait **entre deux joueurs de la même classe** : chacun propose ce
  qu'il donne (des gemmes, un ou plusieurs feuillets — et des cœurs si le réglage ci-dessus
  est activé), un fil de discussion accompagne la négociation,
  et l'échange n'aboutit que lorsque **les deux ont coché « J'accepte »**.
- Sous chaque champ, le joueur voit ce qu'il lui restera après l'échange ; à la
  finalisation, le serveur vérifie les soldes (un échange impossible est refusé avec
  un message de solde insuffisant). Si un plafond de cœurs ou de gemmes est en
  vigueur, un échange qui ferait dépasser ce plafond chez l'un des deux est
  **refusé de la même façon** : rien n'est transféré.
- Le Marché est un **module** à activer — et il exige que la **vitalité** soit active
  aussi : les réglages l'indiquent désormais clairement, avec un bouton pour activer
  les deux d'un coup.

## Les Sortilèges

> **À ne pas confondre avec le grimoire du voyageur.** Les sorts décrits ici sont ceux des
> chapitres, lancés pendant une partie, payés en cœurs et en gemmes. Le **Seuil** donne aussi
> à chaque élève quelques sortilèges **personnels** (_Loupe_, _Mémoire_, _Flair_), débloqués
> par son niveau, lancés hors séance, gratuits et sans validation du MJ. Voir
> [Présentation — Le Seuil](presentation.md#le-seuil-laccueil-des-joueurs).

- Chaque chapitre a son **catalogue de sorts**, avec un coût en gemmes et/ou en cœurs.
- Le lancement passe par un **assistant** : les joueurs de l'équipe (ou de toutes les
  équipes, selon le réglage) **contribuent** au pot commun du sort, chacun voyant son
  solde et ce qu'il lui restera. Quand le coût est réuni, le sort se lance — avec
  **l'approbation du MJ** si le réglage l'exige.
- Un même sort n'est débité **qu'une fois**, même si plusieurs personnes cliquent
  « lancer » au même instant : la seconde tentative reçoit un message « ce sortilège a
  déjà été lancé » et rien n'est prélevé une deuxième fois.
- **Chaque élève ne dépense que ses propres points, et pour sa propre équipe** (réglages
  par défaut). Le MJ et l'admin, eux, répartissent pour qui ils veulent. Les réglages
  « Coordinateur » et « Les deux », qui laissent un élève puiser dans les points d'un
  camarade, restent disponibles mais sont **désactivés par défaut** et signalés par un ⚠️
  dans les Réglages : c'est un choix à faire en conscience, pas un état de départ.
- On ne verse dans le pot que ce que le sort demande : sur un sort qui ne coûte que des
  cœurs, aucune gemme ne peut y partir (et réciproquement).
- Tant qu'un sort attend la validation du MJ, la même équipe ne peut pas en ouvrir un
  **second exemplaire** : cela évitait deux entrées jumelles dans la file du MJ — et deux
  débits s'il les acceptait toutes les deux.
- Avec le réglage « lancement réservé au MJ », les joueurs **voient toujours** le pot se
  remplir : c'est le lancement qui leur est fermé, pas la consultation.
- Par défaut, les joueurs peuvent lancer les sorts ; le profil de séance « MJ +
  tours » réserve le lancement au MJ.
- **Lancer un sort n'est pas lié au tour.** Même quand les tours sont activés, toutes les
  équipes peuvent lancer — le tour sert à cadencer les déplacements de mascotte et les dés
  (une fois par tour chacun), pas les sortilèges. Ce qui régule les sorts, c'est la
  validation du MJ.
- Le module Sortilèges est désactivé par défaut : c'est un choix d'activation
  conscient de l'admin.

### Ce que fait l'application quand le sort part — et ce qu'elle ne fait pas

C'est le point le plus souvent mal compris, alors disons-le net : **l'application encaisse
le coût du sort, elle n'en applique pas l'effet.**

Quand le pot est réuni et que le sort part, il se passe exactement trois choses :

1. les cœurs et les gemmes promis sont **retirés** aux joueurs qui ont contribué (et à eux
   seuls, chacun du montant qu'il a mis) ;
2. une **fenêtre de résultat** s'ouvre chez tout le monde dans la partie : le nom du sort,
   son coût, la liste de ceux qui l'ont lancé, et **le texte de sa fiche** (« effet court »
   et « effet détaillé ») ;
3. une ligne s'inscrit au **journal de partie** : « _L'équipe X lance ✨ Nom du sort._ » —
   ou « _Toute la partie lance…_ » quand c'est le MJ qui a ouvert un pot commun sur
   l'ensemble du plateau, puisque les contributeurs viennent alors de plusieurs équipes.

Puis l'application s'arrête là. Elle ne soigne personne, ne déplace aucune mascotte,
n'accorde aucun bonus, ne débloque aucun feuillet, ne décompte aucune durée. Les champs
**« portée »**, **« cible »**, **« timing »**, **« limite d'usage »** et **« cumul »** de la
fiche sont des **consignes écrites pour vous** : ils s'affichent au joueur, ils ne sont
jamais vérifiés par le logiciel.

**C'est donc le MJ qui applique l'effet**, à la table, avec les outils de la console :
raconter (narration), ajuster les cœurs et les gemmes d'un joueur ou d'une équipe, déplacer
une mascotte, accorder un score.

### La file « Sortilèges à appliquer »

Pour que rien ne se perde, la console du MJ tient la liste des sorts **payés dont l'effet
n'a pas encore été appliqué**. Chaque entrée rappelle ce qu'il y a à faire :

- le nom du sort, l'équipe (ou « toute la partie »), l'heure du lancement et ce qui a été payé ;
- le **texte de l'effet**, ainsi que portée, cible, moment et limite d'usage tels qu'ils sont
  écrits sur la fiche ;
- un bouton **« Raconter cet effet »** qui pré-remplit la narration — vous relisez, ajustez et
  envoyez : rien n'est écrit au journal à votre place ;
- un bouton **« Effet appliqué ✔ »** qui retire le sort de la liste et inscrit l'application au
  journal de partie.

Les outils d'ajustement (cœurs et gemmes, score) sont dans le même écran, juste en dessous.
Le logiciel ne calcule toujours rien : il vous rappelle quoi faire, et garde trace du moment
où vous l'avez fait.

> ⚠️ **Point d'attention** — Un sort dont l'effet n'est jamais coché reste dans la file : c'est
> voulu, c'est le signal. Si vous jugez qu'il n'y avait rien à appliquer, cochez quand même —
> la liste doit rester le reflet de ce qui reste à faire. Et rédigez l'« effet court » des
> fiches comme une **instruction exécutable** (« +2 ❤️ à l'équipe voisine ») plutôt que comme
> une formule d'ambiance : c'est ce texte que la file vous met sous les yeux.

> ⚠️ **Point d'attention** — « Une fois par partie » écrit dans **limite d'usage** n'est pas
> tenu par le logiciel : tant que les cœurs et les gemmes suivent, le sort peut repartir.
> C'est à vous de compter.

### Réserver un sortilège à un peuple

Chaque sortilège porte un réglage **« Lanceurs autorisés »** à trois valeurs :

| Réglage                 | Qui peut lancer le sort                        |
| ----------------------- | ---------------------------------------------- |
| **Gnomes et licornes**  | tout le monde (valeur par défaut, comme avant) |
| **Gnomes uniquement**   | seules les équipes gnomes                      |
| **Licornes uniquement** | seules les équipes licornes                    |

Le peuple d'un joueur est celui de **son équipe** — un élève change donc de peuple
s'il change d'équipe, exactement comme le lore le raconte au passage des seuils.

Concrètement, quand un sort est réservé :

- il porte une **pastille** (« 🧙 Gnomes uniquement ») dans le catalogue de sorts et
  sur sa fiche, avant même qu'on essaie de le lancer ;
- l'assistant de lancement ne propose **que les équipes du bon peuple** ;
- dans la liste des contributeurs, les joueurs de l'autre peuple apparaissent mais
  avec la mention « Ne peut pas contribuer à ce sortilège », champs verrouillés ;
- le serveur refuse le lancement même si quelqu'un contourne l'écran — et il
  revérifie **juste avant de débiter** les cœurs et les gemmes. Un sort restreint
  après coup, alors que le pot était déjà réuni, ne part pas et ne coûte rien.

### Régler plusieurs sortilèges d'un coup

Dans **Contenus → Sortilèges**, chaque sort de la liste porte une case à cocher, avec
un « Tout sélectionner » au-dessus. Dès qu'au moins un sort est coché, un bandeau
d'**édition en masse** apparaît : on y choisit le réglage à appliquer, sa nouvelle
valeur, et on valide.

Les réglages modifiables en masse sont ceux à valeurs fixes :

- **Lanceurs autorisés** (le peuple, ci-dessus) ;
- **Validation du MJ** (lancement immédiat ou soumis à approbation) ;
- **Portée du lancement** (solo, collectif, ou libre) ;
- **Statut** (officiel ou proposé).

Le message de retour indique combien de sorts ont réellement changé : si certains
avaient déjà la valeur demandée, ils sont comptés à part — ce n'est pas une erreur.

> Le tableur d'import/export des sortilèges porte aussi ces trois réglages, en
> colonnes `lanceurs`, `validation_mj` et `portee_lancement` — pratique pour préparer
> tout un catalogue hors ligne. Une colonne **absente** du fichier laisse le réglage
> tel qu'il est en base : ré-importer un ancien fichier ne lève donc pas les
> restrictions déjà posées.

## Les feuillets de Sélène

Selon les réglages, la consultation ou l'« effacement » d'un feuillet peut **coûter des
gemmes**, et certaines découvertes **rapportent des cœurs** — c'est le troisième
circuit de l'économie, qui relie la lecture du lore à la vitalité. Par défaut, une
équipe n'encaisse cette récompense **qu'une fois** par feuillet : deux élèves qui
découvrent le même feuillet au même instant ne doublent ni les cœurs ni la dépense
de gemmes.

## ⚠️ Points d'attention

> ⚠️ **Point d'attention** — Comme les jauges sont durables, une classe qui joue toute
> l'année accumule. Le **plafond de jeu** décrit plus haut est la réponse à ce problème ;
> tant qu'il vaut 0 (défaut), l'accumulation continue et il faut compter sur les
> **ajustements MJ** ou des coûts de sorts plus élevés. Un « plancher » configurable
> (empêcher un élève de descendre sous X cœurs via le marché ou un sort) est noté au
> registre comme évolution possible, à trancher après observation en classe.

> ⚠️ **Point d'attention — sortilèges à effet scolaire réel.** Cinq sortilèges ne
> produisent pas un effet de jeu mais un effet dans la scolarité de l'élève : **Esquive**
> (reporter un rendu), **Révélation** (le professeur donne la réponse), **Mentorat**
> (« vert + » à l'oral), **Annulation** (dispense d'une activité évaluée) et
> **Consécration** (« vert + » au bulletin). Ils exigent désormais tous une **validation
> du MJ** avant de partir : leur coût n'a pas changé, mais un élève ne peut plus se les
> offrir seul parce qu'il a réuni les gemmes. Les sortilèges purement fictionnels
> (déplacement, soin, narration) restent en lancement libre.

> ⚠️ **Point d'attention** — Le Marché n'apparaît chez les joueurs que si module Marché
> **et** vitalité sont actifs tous les deux ; les réglages avertissent, mais c'est le
> premier réflexe de vérification si « le Marché a disparu ».

> ⚠️ **Point d'attention** — Un sortilège réservé à un peuple devient injouable pour une
> partie où **toutes les équipes sont du même autre peuple**. Rien ne casse (le sort est
> simplement refusé, avec un message clair), mais si un chapitre est bâti autour de sorts
> gnomes, prévoyez au moins une équipe gnome — ou laissez ces sorts sur « Gnomes et
> licornes ».

## « Tenir à deux » : une seule monnaie, la place, le grimoire

Dans cette mouture, chaque élève a **une bourse de gemmes** : 3 au départ du chapitre 1, 8 au
plus, **gardée toute l'année**. Il la voit, son équipe la voit, vous la voyez ; personne d'autre.
Les cœurs n'existent plus dans ce jeu : ni à l'écran, ni dans le journal, ni au Marché. On gagne
une gemme en faisant tenir une page (les lecteurs présents), sur les cases de la Trame et quand le
carnet de la classe est complet. Rien ne retire une gemme sinon un sort, un échange, un don, une
parure ou le chapardeur — jamais une mauvaise réponse, jamais le voile, jamais une case.
**Un défi ne donne jamais de gemme**, une page réparée non plus : un défi de case fait reculer le
voile, un défi de la Trame apporte une page de veillée et un badge, une page réparée attend son
lecteur. Vous pouvez, exceptionnellement, ajuster une bourse (3 gemmes au plus, avec un motif).

**La place du Marché** : annonces (je cherche, j'offre, je propose), échanges à deux, **dons**
immédiats (des gemmes ou des pages, rien d'autre), et un **comptoir de parures** (sans effet de
jeu ; voir plus bas). Un élève
en retrait ne voit pas la place. **Chacun vient au Marché avec son propre compte** : depuis le
17 novembre 2026, la tablette de l'équipe ne l'ouvre plus (une bourse ne bouge que depuis le
compte de son propriétaire, ou par le MJ).

**Le grimoire** : chaque sort a un peuple, un coût, une fenêtre (avant le jet, après le jet, en
phase jeu, au seuil…) et une limite (par tour et par équipe, par partie, par chapitre et par élève,
par trimestre). Hors fenêtre, l'écran dit pourquoi. Le **pot** est pré-rempli à parts égales entre
les membres présents (le reste au plus riche) et reste modifiable. Les sorts automatiques
s'appliquent aussitôt ; ceux du prof (Question, Conseil, Pause, Rôle…) entrent dans votre
file : vous touchez « Honorer » quand c'est fait, ou « Refuser et rembourser ». Aucun sort ne crée
de ressource (« Nommer », qui en rendait, est sorti du grimoire le 17 novembre 2026).

### Régler un sort du grimoire depuis l'interface

Dans **Contenus → Sortilèges**, les sorts du grimoire « Tenir à deux » portent la pastille
**Grimoire**. En cliquant sur l'un d'eux, vous ouvrez un formulaire qui lui est propre :

- **Texte** : nom, emoji, cible, et l'effet tel que les élèves le lisent ;
- **Coût et lanceurs** : coût en gemmes, famille, peuple qui peut lancer ;
- **Activation** : actif (lançable en partie) ou inactif (sorti du grimoire), moment de
  lancement (avant le jet, après le jet, phase jeu, au camp…), et, si besoin, un nombre de
  lancements limité (par exemple 1 par tour et par équipe, 1 par chapitre et par élève) ;
- **Effet** : automatique (le jeu applique l'effet) ou par le prof (le sort entre dans votre
  file) ; l'effet automatique se règle en JSON, à partir d'un modèle par type d'effet (avancer ou
  reculer, relancer le dé, voir les cases à venir…).

On enregistre avec le bouton **Enregistrer**. Un réglage qui casse une règle du jeu est refusé et
la raison s'affiche : moment inconnu, effet mal formé, mot interdit dans un texte d'élève (emoji compris), héritage qui reverserait plus que le coût du sort (un sort ne crée jamais de gemme), déplacement d'une autre équipe vers l'arrière (un sort n'attaque jamais)…
Le chapitre où un sort s'ouvre se règle toujours dans **Contenus → Chapitres**.

Le grimoire vient du fichier `sorts.json` du dépôt. Un sort réglé ici est marqué **réglé ici** :
une mise à jour du fichier ne l'écrase plus. **Revenir à la version du fichier** efface vos
réglages pour ce sort et reprend ceux du fichier. Pour qu'un réglage survive à une
réinstallation, utilisez **Copier l'entrée sorts.json** et faites-la recopier dans le dépôt.

> ⚠️ **Point d'attention** — Un réglage s'applique aux lancements suivants de **toutes les
> parties** en cours, pas seulement à une partie.

### Créer un sort du grimoire de toute pièce

**+ Nouveau sort du grimoire** (Contenus → Sortilèges) ouvre le même formulaire, vide. On choisit
un **type d'effet** que le jeu sait déjà appliquer (avancer ou reculer, relancer le dé, voir les
cases à venir, fouilles en plus, abri…), on règle ses valeurs (par exemple « avancer de 2 cases »)
et on touche **Créer le sort** : le code (SL…) est attribué tout seul.

- Le nouveau sort **n'est lançable qu'une fois rattaché à un chapitre** (Contenus → Chapitres).
- Au chapitre 1, quand la partie monte l'escalier des séances, il ne s'ouvre qu'une fois
  l'escalier monté.
- L'assistant de lancement demande ce que l'effet exige, d'après son type : le sens si le
  déplacement laisse un choix, rien s'il n'y en a qu'un, l'équipe visée si la cible est une autre
  équipe.
- Il n'existe pas dans `sorts.json` : il ne disparaît pas à une mise à jour du fichier. Pour le
  garder dans le dépôt, **Copier l'entrée sorts.json** et la faire recopier.
- Un comportement que le jeu ne connaît pas (un nouveau type d'effet) reste du développement.

## Ensemble unifié : gains et grimoire (17 novembre 2026)

- **Gains en gemmes** : une page tenue rapporte **une gemme à chaque lecteur présent** (l'équipe qui
  fait tenir) ; rien de plus à l'équipe qui l'a trouvée. En veillée, le gain va à l'équipe du
  lecteur. Une case Trame donne une gemme à chaque membre ; le carnet complet, une gemme à tous.
  Les cases positives ne donnent plus de ressource, et aucune case Souffle n'en retire (au tour
  suivant, un seul dé). Depuis le 18 novembre 2026, tous les sorts se paient en gemmes (voir
  « Une seule monnaie » plus bas).
- **Grimoire à 19 sorts** : Nommer, Héritage, Boussole, Tablette, Musique et le sort « Lumière »
  sortent. Chapitre 1 : Progression, Relance (éteint par défaut), Farce, Lanterne, Bourrasque, Sentier, Relais,
  Question ; chapitre 2 : Grand Regard, Abri, Cordée, Conseil, Pause, Rôle ; chapitre 3 : Esquive,
  Mentorat, Lettre, Choix ; troisième trimestre : Consécration.
- **L'écran des sorts** range les sorts en cinq moments (avant de lancer, après le jet, pendant le
  tour, pendant l'activité, au camp ou en veillée) et ne montre que ceux qu'on peut
  lancer **et payer** à cet instant.
- **La Cordée** se lance pendant le jeu, à n'importe quel moment : elle agit **au prochain tour**
  des deux équipes (le meilleur des deux jets vaut pour les deux, le voile ne les touche pas ce
  tour-là). Si l'une des deux ne jette pas à ce tour, ou si le chapitre se clôt avant, l'équipe
  lanceuse est remboursée. **Au plateau 4, la première Cordée de chaque équipe est offerte** :
  rien à payer.
- **Lumière** : voir [Chapitres et progression](chapitres-et-progression.md) ; elle ne donne
  jamais de ressource.

## Ensemble unifié : Mentorat, Lettre, sorts du Travail (17 novembre 2026)

- **Les sorts du Travail** (Question, Conseil, Pause, Rôle) sont **payés dès le lancement**. Ils
  arrivent dans votre panneau « Demandes » : **« Honorer »** quand vous l'accordez, **« Refuser et
  rembourser »** sinon (l'équipe retrouve exactement ce qu'elle a versé). Un sort resté sans
  réponse est rendu à l'équipe à la séance suivante.
- **Le Mentorat** coûte **3** et ne se rembourse jamais. L'élève explique à la classe, en deux
  minutes, une page du carnet ou une espèce du biome. **Un seul Mentorat par séance et par
  classe** : un second élève lit « Un Mentorat est déjà prévu aujourd'hui. », et rien ne lui est
  débité. Dans « Demandes », la ligne « Mentorat à écouter » vous montre le critère (pour vous
  seul) : touchez **« Réussi »**, ou **« Pas encore »** avec une piste. Après un « pas encore »,
  l'élève **retente une autre séance sans repayer**, depuis son Seuil. Si vous n'avez pas eu le
  temps de l'écouter, le Mentorat repasse seul en « pas encore » à la séance suivante : rien ne
  reste bloqué, rien n'est repris, et l'élève lit simplement que son Mentorat n'a pas pu passer
  cette fois.
- **La Lettre** coûte **2**. Une fois le sort lancé, l'élève écrit sa page depuis son Seuil
  (« Ma Lettre »), à partir d'une des trois amorces d'Olu : « Ce que j'ai vu », « Ce qui m'a
  surpris », « Ce que je me demande ». Vous la relisez (« Lettres à relire ») : **« Valider »**, ou
  **« Pas encore »** avec une piste — l'élève la **réécrit sans repayer**, autant de fois qu'il le
  faut. Validée, la Lettre entre au carnet de la classe **en marge** : elle ne compte pas pour le
  carnet complet. Points de relecture affichés pour vous : ni le visage de Sélène, ni le nom de
  l'oiseau, ni le copiste ; le Souffle se décrit par ce qu'on voit, jamais comme quelqu'un.
- **Le grimoire du voyageur** garde trois sortilèges personnels : **Loupe**, **Mémoire**, **Flair**.
  La **Plume** en est sortie (une page d'élève passe par la Lettre). **Seconde chance** aussi, tant
  qu'aucun délai n'est réglé : depuis le 17 novembre, une mauvaise réponse au QCM d'une fiche ne
  coûte plus rien, pas même une attente. Le réglage « Délai après une mauvaise réponse à une fiche »
  (0 par défaut) rétablit le délai — et Seconde chance avec lui — si vous le souhaitez.
- **Le lexique** : la fin de chapitre s'appelle **le camp** (les sorts se lancent « au camp ou en
  veillée ») ; **le Seuil** reste l'espace personnel de l'élève.

## Ensemble unifié : une seule monnaie, parures gardées, but de l'année (18 novembre 2026)

- **Une seule monnaie, les gemmes.** Tout se paie et tout se gagne en gemmes. Les sorts des
  Gnomes (Sentier, Abri, Relais) coûtent le même nombre qu'avant, en gemmes ; la Cordée coûte
  4 gemmes à l'équipe qui la lance ; plus aucun sort ne demande de choisir « en quoi payer ». Le
  pot d'un sort se partage toujours entre les présents de l'équipe, et la réserve de la caravane
  (les gemmes gagnées au-dessus du plafond) le paie en premier.
- **Départ à 3.** Quand vous créez la **première** partie du **plateau 1** d'une classe, la
  bourse de chaque élève est posée à 3 gemmes : c'est le début de l'année. Ensuite, rien n'est
  plus remis à zéro — ni aux plateaux suivants, ni si vous recréez une partie du plateau 1 (un
  essai, par exemple). Le plafond est de 8.
- **Ce qui a changé pour les bourses déjà ouvertes.** Le jour de la mise en service, les bourses
  des parties « Tenir à deux » en cours ont été converties une seule fois : gemmes + cœurs,
  jusqu'à 8. Personne n'y a rien cédé.
- **Réparer une page ne donne plus rien.** L'ancien + 1 cœur aux Gnomes a disparu avec les
  cœurs : la page réparée attend son lecteur de l'autre peuple, et c'est lui qui gagne la gemme.
- **Le chapardeur** prend une gemme à la bourse la plus pleine du groupe ; elle revient, à la
  prochaine page trouvée, au membre le moins riche de l'équipe qui la trouve.
- **Votre geste sur une bourse** (console, « Gemmes (équipe active) ») : de − 3 à + 3 gemmes, un
  motif vous est demandé, il est noté au journal.
- **Au Marché** : gemmes et pages seulement. Une annonce ou un échange d'avant qui parlaient
  encore de cœurs se ferment seuls ; les élèves n'ont rien à faire. Un élève n'y voit que les
  bourses de sa propre équipe, et seulement pendant une partie en cours.
- **Parures : de 2 à 8 gemmes, et elles se gardent.** Le comptoir propose douze parures, dont deux
  **rares** (le pelage du Bestiaire, 7 gemmes, et le pelage néon, 8 gemmes, au chapitre 4). Une
  parure achetée est **à l'élève toute l'année** : elle se pose aussitôt sur la mascotte de son
  équipe, et plus rien ne revient au comptoir à la fin d'un chapitre. Quand les équipes changent,
  l'élève ouvre **« Ma garde-robe »**, au Seuil, et pose sa parure sur la mascotte de sa nouvelle
  équipe (il peut aussi la ranger ; un élève absent ou en retrait attend la fin du tour). Une parure déjà acquise ne se rachète pas, et ne s'échange
  pas.
- **La Consécration, but de l'année.** Sous les sorts de l'écran d'équipe, et au Seuil, une carte
  grisée montre la Consécration et son prix (8 gemmes) **dès le chapitre 1**. Ce n'est pas un
  bouton : on ne peut rien y lancer avant le troisième trimestre. Elle ne montre jamais la bourse
  de personne.
- **Réglages.** « Cœurs maximum » a quitté les réglages de « Tenir à deux » ; « Gemmes maximum »
  (8) reste. Le réglage « Cœurs échangeables sur le Marché » ne concerne plus que le jeu
  classique.

> ⚠️ **Point d'attention** — D'après la simulation (élèves virtuels, une année entière), les
> bourses suffisent dès le chapitre 1 pour lancer des sorts : une équipe de cinq ouvre l'année
> avec 15 gemmes. En revanche elles **se remplissent** au fil des chapitres : en fin d'année,
> environ la moitié des élèves atteignent le plafond de 8, dans une classe à l'aise comme dans
> une classe en difficulté (le repère visé était un quart au plus). Ce qui dépasse le plafond
> part à la réserve de l'équipe, qui paie ses sorts. Les élèves virtuels ne lancent pas les sorts
> du camp (Mentorat, Lettre, Choix, Consécration) et achètent peu de parures : de vrais élèves
> dépenseront sans doute davantage. Si les bourses restent trop pleines, le prix des sorts et des
> parures est une donnée du catalogue, simple à ajuster — elle n'a pas été touchée.

## Ensemble unifié : au chapitre 1, sorts et Marché arrivent en cours de route (17 novembre 2026)

Dans une partie du plateau 1 qui monte l'**escalier** (voir
[Chapitres et progression](chapitres-et-progression.md)) :

- **Les sorts s'ouvrent à la séance 4** : Progression, et les deux sorts du peuple (Lanterne et
  Bourrasque pour les Licornes, Sentier et Relais pour les Gnomes). **Farce et Question arrivent
  à la séance 5** (et Relance, quand son réglage est allumé). Avant, le bouton « Jeter un sort » n'apparaît pas sur l'écran
  d'équipe ; un sort pas encore ouvert ne se prépare pas, même par le MJ.
- **Le Marché s'ouvre à la séance 5.** D'ici là, l'onglet affiche « Le Marché est fermé pour
  cette partie. » L'ancienne case « Marché fermé au chapitre 1 » n'existe plus.
- Le MJ peut avancer d'une marche (« Ouvrir la suite ») ou couper l'escalier : tout s'ouvre.

## Ajustements du 7 novembre 2026

- **Progression** et **Relance** se lancent juste après le jet de l'équipe, avant qu'une autre
  équipe ne joue (Relance : voir plus bas, depuis le 9 novembre elle annule le jet) ; Progression avance ou recule du nombre de cases choisi, 2 gemmes la case (six cases au plus par lancement), sans appliquer la case d'arrivée (réglage
  « Progression : appliquer la case d'arrivée »).
- Une bonne réponse de case donne **une case de plus, trois sous le voile**, et une sonde du
  plateau ; depuis le 24 novembre 2026, elle ne fait plus relancer le dé (le réglage « Relances
  de case par équipe et par tour » ne sert plus).
- Les cases positives à ressource du plateau donnent **+1 de la ressource du peuple**, comme la
  Trame ; une case neutre ne retire jamais de ressource (réglage « Cases positives à ressource »).
  _Remplacé le 17 novembre 2026 : une case positive donne son mouvement, sans ressource._
- Les **parures** sans image restent achetables : la mascotte porte une pastille texte.
  _Depuis le 18 novembre 2026, une parure achetée reste à l'élève toute l'année (voir plus haut)._
- Un élève en **retrait** lit et tient une page ; le Marché et le pot lui restent fermés.

## Relance annule le jet (9 novembre 2026)

> Depuis le 29 novembre 2026, le sort Relance est **éteint par défaut**. Cette partie décrit ce
> qui se passe quand le MJ l'allume (Réglages → Tenir, case « Sort Relance »).

Relance sert à effacer un jet jugé nul — un petit score, une case d'arrivée défavorable. Pour que
ce choix ait un sens, la case ne doit pas déjà avoir joué :

- Après un jet, si l'équipe **peut encore lancer Relance** (module Sortilèges actif, Relance
  ouvert au chapitre, pas encore lancé ce tour, bourses et réserve suffisantes), la mascotte
  avance et la case d'arrivée **s'affiche sans s'appliquer** : l'écran d'équipe montre le jet, la
  case et son effet, avec **« Garder ce jet »** et **« Relance… »**.
- **Relance** annule le jet : la mascotte revient sur sa case de départ, la case ne s'applique
  jamais, seul le coût de Relance (2 gemmes) est payé. L'équipe rejette les dés ; ce
  second jet s'applique aussitôt (Relance est déjà pris pour le tour).
- Relance ne se lance **qu'à ce moment-là** : ni avant le jet, ni une fois la case appliquée.
- La case attendue s'applique d'office dès que la partie avance : une autre équipe jette, le MJ
  passe à l'équipe suivante, change de phase ou clôt le chapitre, un autre sort automatique est
  lancé (Progression part donc de la case jouée, comme avant). Répondre à la question de la case,
  c'est aussi garder
  son jet. Le MJ peut appliquer la case depuis « Jouer le tour » (bloc « Jets en attente »).
- Une équipe qui ne peut pas payer Relance, ou une partie sans sortilèges, ne voit rien changer :
  la case s'applique tout de suite. Un jet qui atteint le **camp** s'applique aussi aussitôt : ce
  n'est jamais un jet nul, et la première arrivée reste sans ambiguïté.

> ⚠️ **Point d'attention** — Tant qu'une case attend, le plateau ne la présente pas (ni question,
> ni effet). Si une équipe semble « bloquée » sur une case sans rien voir, c'est qu'elle n'a pas
> encore choisi : « Garder ce jet » débloque la suite.

## Jouer en parallèle : ce qui change pour les sorts (novembre 2026)

En surface **hybride** et **tablette**, les équipes jouent en même temps. Au tableau, rien de ce
qui suit ne s'applique : les règles ci-dessus restent celles de l'équipe active.

**La Cordée est offerte.** L'équipe qui la lance la **paie seule** : 4 gemmes (depuis le
18 novembre 2026, quel que soit son peuple). L'équipe partenaire, de l'autre
peuple, ne paie rien et n'a rien à accepter : son écran affiche « L'équipe … vous encorde. ». Le
reste ne change pas : le meilleur des deux jets vaut pour les deux, et le voile ne les touche pas.
_Depuis le 17 novembre 2026, la Cordée se lance pendant le jeu et agit au tour suivant (voir plus
haut)._

- Si l'une des deux **ne jette pas** de tout le tour, la cordée ne s'est pas faite : au passage au
  souffle, l'équipe lanceuse est **remboursée en entier** et la protection contre le voile tombe.
  Le journal le dit : « Sort rendu ».

**Refuser un sort du prof rembourse.** Un sort que vous honorez vous-même (Question, Conseil,
Pause, Rôle) est payé au lancement, puis attend dans votre file. S'il tombe mal, le
bouton **« Refuser et rembourser »** rend à l'équipe exactement ce qu'elle a payé — bourses et
réserve de la caravane — et vous pouvez lui laisser un mot, qu'elle lit dans le journal. Le sort
rendu ne compte pas dans sa limite : l'équipe peut le relancer plus tard dans la séance.

## Pour aller plus loin

[Présentation générale](presentation.md) · [Guide du MJ](guide-du-mj.md) · [Les deux peuples du seuil](lore-deux-peuples.md) · [Sommaire](../README.md)
