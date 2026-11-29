# Gnomes & Licornes — Chapitres, déroulement d'une partie et progression

> **Public de ce document : professeurs, maîtres du jeu (MJ) et administrateurs.**
> Il décrit ce que le jeu fait aujourd'hui, sans jargon technique.
> Retour au sommaire : [../README.md](../README.md) · Vue d'ensemble : [presentation.md](presentation.md)

## À quoi ça sert ?

Ce document explique la **colonne vertébrale du jeu** : ce qu'est un chapitre, comment
se déroule une partie (équipes, mascottes, tours, narration, actions, scores), comment
les élèves progressent pédagogiquement, et comment on passe d'un chapitre au suivant.

## Qui l'utilise ?

Le **MJ** crée et anime les parties ; l'**Admin** règle en plus le gameplay (profils de
séance) ; les **joueurs** vivent la partie et font avancer leur progression personnelle.

## Comment ça se passe

### Un chapitre = un milieu naturel

Le jeu se découpe en **chapitres**, chacun adossé à un milieu naturel et à l'un des
**quatre plateaux** de l'année, « de la chaleur de l'équateur jusqu'à la glace du pôle » :
(1) tropiques africains — jungle et savane → (2) aride chaud — Sahara et forêt
méditerranéenne → (3) tempéré atlantique — forêt caducifoliée et landes → (4) Eurasie
continentale — la taïga, puis la toundra arctique en été polaire, puis la nuit polaire. Le
**Livre de Sélène**, lui, garde ses **cinq pays** : la toundra reste le cinquième pays du
récit, même si elle se joue sur le plateau 4. Le désert froid (Gobi) n'est plus un terrain
joué : une seule page du Livre l'évoque, « la page d'un pays où vous n'irez pas ». Un
chapitre rassemble : un **récit**, les fiches du milieu
(**biotope** et **biocénose**), la liste des **sortilèges** du chapitre, un ou
plusieurs **biomes** rattachés, et surtout **sa carte** (le plateau de jeu) avec ses
zones et ses repères — décrite dans [carte-du-royaume.md](carte-du-royaume.md).

> **Le chapitre 5 « Toundra arctique » n'est plus proposé** (octobre 2026). Les chapitres 4
> et 5 ont fusionné en un seul chapitre 4, « Eurasie continentale », joué sur un seul plateau
> de 38 cases : taïga → limite des arbres → toundra en été polaire → nuit polaire. La bascule
> du jour à la nuit est peinte sur l'image du plateau. L'ancien chapitre 5 reste dans la liste,
> rangé en dernier sous le titre « Chapitre 5 — Toundra arctique (mis de côté) », **sans
> plateau**, comme les chapitres de test : ne le choisissez pas pour une partie.
>
> ⚠️ **Point d'attention** — son onglet Histoire dévoile la fin du récit. C'est sans
> conséquence tant qu'il reste hors jeu, mais ne le montrez pas aux élèves.

Les chapitres se créent et s'éditent dans les écrans d'administration des contenus
(MJ et Admin). Il n'y a pas de « chapitre courant » global : **chaque partie choisit
son chapitre** à sa création.

> **Les biomes d'un chapitre décident de son contenu.** Espèces, termes de glossaire,
> questions de QCM et feuillets ne sont **jamais rangés « dans » un chapitre** : ils
> appartiennent à un **biome**, et un chapitre affiche le contenu des biomes qui lui
> sont rattachés. Conséquence pratique : cocher un biome de trop sur un chapitre y
> fait remonter tout le corpus de ce biome (et le fait compter deux fois dans la vue
> d'ensemble des feuillets) ; en oublier un laisse le chapitre **vide** de ressources,
> QCM compris. Un chapitre de test ou de démonstration ne devrait donc porter **aucun
> biome** du voyage. Corriger la liste des biomes du chapitre suffit à tout remettre en
> place : aucun contenu n'est déplacé ni perdu au passage.

### Le déroulement d'une partie

1. **Créer la partie** : dans la console du MJ, onglet Parties, le MJ donne un nom,
   choisit une **classe** et un **chapitre**. La partie naît en **brouillon**.
2. **Composer les équipes** : le MJ ajoute des équipes, chacune avec un nom, une
   couleur, et surtout un **peuple** — **Gnome ou Licorne** — puis choisit sa
   **mascotte** dans le catalogue (filtré par peuple). Les joueurs de la classe sont
   ensuite répartis : à la main, par répartition automatique, ou en laissant chaque
   joueur rejoindre lui-même une équipe.
   - **Composer automatiquement** (bouton de l'onglet Équipes, disponible seulement
     tant que la partie est en brouillon) : le MJ choisit une taille d'équipe (4 par
     défaut) et une **recette** — _Aléatoire_, _Aléatoire avec mémoire_ (le jeu évite de
     remettre ensemble des élèves qui ont déjà joué côte à côte dans les parties
     précédentes de la classe) ou _Reconduire_ (les équipes de la partie précédente sont
     reprises telles quelles ; s'il n'y en a pas, on retombe sur l'aléatoire, et le MJ en
     est averti). Le jeu propose alors des équipes complètes : nom tiré du vocabulaire du
     chapitre, couleur, peuple alterné (au moins un camp de chaque dès deux équipes),
     mascotte distincte pour chacune, tirée parmi les packs publiés au studio ForêtMap du bon
     peuple (s'il n'y en a pas assez, des équipes restent sans mascotte, et le MJ en est
     averti). Le MJ **relit et retouche** la proposition
     (déplacer un joueur vers une autre équipe, renommer une équipe, tirer une nouvelle
     proposition) avant de l'**appliquer** ; rien n'est enregistré avant ce clic. Si des
     équipes existaient déjà, le MJ doit explicitement accepter de les remplacer. Les
     élèves inactifs sont laissés de côté par défaut (le MJ peut les inclure). Le journal
     de la partie garde une trace « le MJ a composé N équipes ».
   - **Trois recettes fondées sur le profil** s'ajoutent quand l'administrateur les laisse
     actives (réglage « Recettes d'équipes fondées sur le profil », actif par défaut) :
     _Mixte_ (des profils variés dans chaque équipe et des équipes comparables entre
     elles), _Complémentarité_ (chaque équipe réunit si possible un savant, un éclaireur,
     un négociant et un gardien) et _Groupes de besoin_ (des équipes aux profils proches,
     pour différencier l'accompagnement). Le profil d'un élève est déduit **uniquement de
     ce qu'il a déjà fait dans le jeu** (QCM, feuillets trouvés, échanges au Marché et sur
     le forum, cœurs et gemmes engagés dans les sortilèges, actions proposées, présence) ;
     il est recalculé à chaque proposition, jamais enregistré, et **jamais affiché** — ni
     aux élèves ni au MJ. Tant que la classe a peu joué, tous les profils restent proches
     de la moyenne et le jeu le dit : la proposition garde alors une large part de hasard.
     _Groupes de besoin_ est **refusée dès que le score par équipe est activé** : elle
     servirait sinon à classer les élèves. Une section repliable « Poids avancés » permet
     d'ajuster finement une recette (éviter les binômes déjà vus, rapprocher les équipes,
     couvrir les rôles) ; les valeurs par défaut conviennent presque toujours.
   - **La classe a une politique d'équipes**, réglée par l'administrateur dans la fiche de la
     classe : _Rebrasser à chaque partie_ (par défaut), _Rebrasser à chaque plateau_ (les
     équipes sont reconduites tant que le chapitre joué reste sur le même plateau) ou
     _Reconduire les équipes_. Quand le MJ ouvre « Composer automatiquement » sans choisir
     de recette, c'est cette politique qui décide (le dialogue le dit), et la **taille
     d'équipe par défaut** de la classe (4 sauf réglage) sert de taille visée. Le MJ peut
     toujours forcer une autre recette d'un clic.
   - **Pousser vers Moodle** (même onglet) : une fois les équipes posées, le MJ peut
     **simuler** puis **pousser** le miroir vers le cours du chapitre. Les groupes Moodle
     portent **exactement** le nom des équipes. Un élève sans compte Moodle reste dans
     l'équipe ; le groupe du cours est simplement incomplet. Une partie déjà lancée n'est
     **pas** recomposée : on recopie seulement l'état actuel.
   - **Contraintes de la classe** (section repliable du dialogue) : le MJ peut poser des
     **verrous** entre deux élèves — _toujours ensemble_ ou _jamais ensemble_. Ils valent
     pour toutes les parties de la classe, sont respectés en priorité par toutes les
     recettes, et ne sont jamais visibles des élèves. Si deux verrous se contredisent, le
     jeu le signale plutôt que d'en ignorer un en silence. Un verrou concernant un élève
     inactif est mis de côté (et signalé) tant qu'il ne joue pas.
   - **Épingles** : en déplaçant un élève à la main dans l'aperçu (ou en cliquant l'épingle
     à côté de son nom), le MJ le fixe dans son équipe ; les régénérations suivantes ne le
     bougent plus. Les épingles ne valent que pour l'aperçu en cours.
   - **Rotation des peuples** : le jeu choisit le peuple de la première équipe (les
     suivantes alternent) de façon à limiter les élèves qui joueraient un **troisième tour
     de suite** dans le même peuple ; le MJ peut imposer Gnome ou Licorne.
   - Quand la vitalité est activée, chaque équipe reçoit si possible **au moins un cœur ou
     une gemme** (plancher de vitalité) ; le MJ est averti si ce n'est pas tenable.
   - **Brassage de la classe** : l'onglet Équipes affiche la part des binômes possibles
     déjà réunis au fil des parties (« 43 % des binômes possibles déjà réunis »), et
     l'aperçu indique ce que la proposition y ajoute. C'est un indicateur collectif, sans
     aucun score individuel.
3. **Démarrer** : la partie passe **en cours**. Si on quitte le **brouillon** et que la
   carte du chapitre est en « parcours numéroté », toutes les mascottes sont posées
   sur la case départ. Le MJ peut mettre en **pause** puis reprendre : les mascottes
   restent là où elles étaient. Il peut **terminer** la partie quand il veut.
4. **Animer** : selon les réglages activés (voir profils ci-dessous), la séance
   combine :
   - **Tours de jeu** (optionnels) : le MJ clique « Tour suivant » ; le compteur de
     tours réarme ce que chaque équipe peut faire une fois par tour (déplacement,
     lancer de dé). Chaque « tour suivant » ouvre un round où **toutes les équipes
     rejouent** — le moteur ne met pas une seule équipe « au trait » ; l'alternance
     stricte est une convention d'animation tenue par le MJ.
   - **Le dé virtuel** (module optionnel « dés virtuels ») : quand il est activé,
     une équipe peut lancer les dés une fois par tour. C'est le **serveur** qui tire le
     résultat : l'écran anime le lancer puis affiche le résultat officiel, qu'un élève ne
     peut pas choisir. Sur un **parcours numéroté**, quand ce sont les joueurs qui
     déplacent, la case d'arrivée doit être celle que donne le **dernier lancer** de
     l'équipe (un lancer ne sert qu'à un déplacement, et il faut lancer avant de
     bouger). Si les dés virtuels sont coupés (dés physiques en classe), le jeu admet
     toute avance de 1 à 30 cases : la vérification reste alors celle du MJ. Hors partie
     en cours (démonstration, préparation), le lancer reste local et n'est pas enregistré.
   - **Narration** (optionnelle) : le MJ écrit des messages narratifs (avec image
     possible) qui alimentent le **journal de partie**, où s'inscrivent aussi tous
     les événements (déplacements, scores, questions, sorts, découvertes…).
   - **Actions des joueurs** (optionnelles) : un joueur propose une action (explorer,
     répondre à un quiz, observer la biodiversité, avancer dans l'histoire…) ; la
     demande arrive dans la file du MJ, qui **accepte ou refuse**, avec un éventuel
     gain de points.
   - **Scores d'équipe** (optionnels) : le score monte par les actions acceptées, les
     **bonnes réponses aux QCM** (+1 point), et les ajustements directs du MJ. Il est
     propre à la partie : une nouvelle partie repart de zéro.

Les **cœurs et gemmes** des joueurs (la vitalité) sont une autre monnaie : ils sont
attachés au joueur et **traversent les parties et les chapitres** sans se
réinitialiser (voir [presentation.md](presentation.md)).

> ⚠️ **Point d'attention** — Le vocabulaire des « tours » promet une **rotation des
> équipes** (badge « Tour » sur l'équipe courante), mais en réalité chaque « tour
> suivant » ouvre un nouveau round où **toutes les équipes rejouent en même temps** ;
> aucune équipe n'est désignée « au trait » par le moteur. L'alternance stricte reste
> donc une convention d'animation tenue par le MJ, pas une règle appliquée par le jeu.

### La progression pédagogique

- **Marquer comme appris** : les élèves (et le MJ pour lui-même) peuvent marquer une
  **espèce** comme étudiée, un **terme du Glossaire scientifique** comme appris, un
  **tutoriel** comme lu, et de même pour les feuillets, pages, écosystèmes et termes
  du **Lexique lore**. Chaque marquage demande une confirmation explicite.
- **Conditionnement par QCM** : l'admin peut exiger la **réussite d'un QCM** avant
  d'autoriser le marquage « appris » d'un contenu. Le jeu propose alors la ou les
  questions à réussir (les liens contenu ↔ question et les réglages globaux se gèrent
  dans les écrans d'administration dédiés au conditionnement par QCM).
- **Statistiques** : chaque joueur consulte sa progression personnelle ; le MJ et
  l'admin disposent d'une vue collective par classe.
- **Découverte des feuillets du Carnet de Sélène** : les feuillets, verrouillés par
  défaut, se découvrent en jouant — en **traversant une zone-feuillet** sur la carte
  (le canal principal), par le **récit** (prologue), à l'occasion de l'**étude d'une
  espèce**, ou en marquant appris **n'importe quel autre contenu conditionné** (terme
  de glossaire, écosystème, tutoriel, page) : chaque première consultation réussie
  ouvre un feuillet du chapitre, tant qu'il en reste. « Première » vaut une seule fois par
  élève et par contenu, même si la validation part deux fois au même instant (double clic,
  deux onglets) : un seul feuillet est gagné. Un **tutoriel non publié** ne peut pas être
  marqué lu par un élève. L'étude d'une espèce sert
  d'abord le feuillet dédié à cette espèce, puis ceux de son pays, puis **bascule sur
  le pool du chapitre** — étudier la biodiversité rapporte donc autant dans le premier
  chapitre que dans le dernier. Hors d'une partie **en cours ou en pause**, étudier une
  espèce reste acquis à l'élève mais ne fait plus apparaître de feuillet. Une découverte peut **coûter des gemmes** et **rapporter des
  cœurs** (réglable) — une seule fois par équipe par défaut, même si deux
  camarades tapent en même temps. Un passage qui arrive trop tôt (la mascotte n'est pas
  encore enregistrée dans la zone, par exemple au milieu d'un jet de dés) ne compte pas :
  le feuillet se propose à nouveau dès que l'équipe y entre pour de vrai. Le texte peut être partiellement « mangé par le Souffle »
  (effacement progressif, réglable). L'équipe passe ensuite du feuillet « découvert »
  à « lu », voire « tenu » — cela ne restaure pas le texte déjà mangé : l'effacement
  reste celui de la découverte. Le **carnet personnel** de chaque membre suit : un feuillet
  lu ou tenu par l'équipe y est noté lu ou tenu (il restait « trouvé » jusqu'au 19 novembre
  2026), et compte donc pour le badge « Lecteur ». Ce statut ne redescend jamais. Le MJ, lui, voit tous les feuillets en texte intégral.
  Les **termes du glossaire scientifique cités dans un feuillet** sont cliquables : leur
  fiche s'ouvre maintenant par-dessus le feuillet. Elle s'ouvrait derrière lui, donc
  invisible tant que le feuillet n'était pas refermé.

Deux notions de « feuillet acquis » coexistent dans le carnet, désormais **distinguées
visuellement** :

- l'**état de jeu de l'équipe**, gagné en jouant, s'affiche sous forme de pastille
  lisible : 🔒 Non trouvé · 🗺️ Trouvé · 📖 Lu · ✋ Tenu · 🌫️ Effacé (les anciens libellés
  techniques en anglais ne sont plus montrés) ;
- le **marquage pédagogique personnel** s'appelle maintenant « **Marquer comme étudié** »
  (« ✓ Étudié »), et n'est **proposé que sur un feuillet effectivement accessible** :
  tant qu'un feuillet est verrouillé en partie, on ne peut pas le marquer étudié (on ne
  peut pas étudier ce qu'on ne peut pas lire). La mention « ✓ Étudié » vaut pour le
  feuillet affiché : en passant au suivant, le bouton « Marquer comme étudié » revient
  (il restait sur « ✓ Étudié » après un premier feuillet étudié).

### Les feuillets d'ouverture

Quelques feuillets ne se méritent pas : ils **posent la situation** (la boîte confiée à
la classe, le pacte du seuil, ce que voit un gnome, ce que garde une licorne, les formes
de Sélène). Ils sont **donnés à chaque équipe au démarrage de la partie**, quel que soit
le chapitre, sans QCM, sans coût en gemmes et sans effacement — une équipe créée après
le démarrage reçoit le même lot. La classe commence donc avec le cadre du récit en main
plutôt qu'avec un carnet vide.

Le lot est **piloté par la donnée** : dans **Contenus → Carnet de Sélène**, le champ
« offert à l'ouverture » d'un feuillet le fait entrer ou sortir du lot (modifiable aussi
en masse sur une sélection). Aucun développement n'est nécessaire pour l'ajuster.

### La liasse du copiste, en fin de voyage

Le copiste ponctue déjà le voyage (un feuillet par milieu, un à l'entrée de chaque pays),
mais sa **liasse personnelle** — sa préface, ses marginalia, ses trois actes, sa confession,
et les deux pages qui expliquent que le carnet de Sélène s'arrête sur un mot suspendu — est
d'un autre ordre : une réflexion _sur_ l'histoire, à lire quand elle a été vécue.

Elle est donc **remise en bloc à la clôture** d'une partie du **dernier plateau** (chapitre
adossé au plateau 4, le dernier de l'année) : la partie passe en « terminée », chaque équipe reçoit la liasse
entière, sans QCM et sans coût. Deux raisons à ce déclenchement tardif : livrée plus tôt,
elle dévoilerait la fin ; jamais livrée, elle laisserait croire qu'il manque un feuillet.

Pour une classe qui s'arrête avant le chapitre 4, ou pour une dernière séance dédiée, le MJ
peut **remettre une liasse à la demande** (ouverture ou clôture) depuis la console : la
remise est sans effet sur les feuillets déjà trouvés, elle ne fait que compléter.

La liasse se lit dans l'**ordre du récit** : les trois « actes » du copiste y sont placés là
où son texte les appelle — le premier au début du voyage, le deuxième juste après la scène de
la tourbière qu'il commente, le troisième en tout dernier, après les feuillets vierges.

> ⚠️ **Point d'attention** — La découverte par zone-feuillet exige que le chapitre
> soit **rattaché à un plateau** compatible (les plateaux joués sont 1 à 4). Un chapitre sans plateau rend
> ses feuillets de carte inatteignables — l'éditeur de chapitre affiche désormais un
> **avertissement** dans ce cas.

### Passer d'un chapitre à l'autre : le seuil

Concrètement, deux façons de faire : **changer le chapitre d'une partie** (possible
seulement en brouillon ou en pause — équipes et joueurs restent en place), ou, plus
couramment, **créer une nouvelle partie** sur le chapitre suivant (les scores
repartent alors de zéro ; les cœurs et gemmes des joueurs, eux, suivent).

C'est le moment de mobiliser le récit « [Les deux peuples du
seuil](lore-deux-peuples.md) » : chaque frontière de biome est un **seuil** qui défait
la forme et en donne une autre. Le MJ peut donc **changer le peuple et la mascotte
d'une équipe entre deux chapitres** (c'est modifiable à tout moment dans la console)
et l'annoncer comme un passage de seuil : « le seuil donne la forme dont le prochain
territoire aura besoin ». Le changement de compagnon n'est pas un caprice du jeu —
c'est la traversée qui l'exige, comme pour Sélène, tantôt gnome, tantôt licorne.

### Les profils de séance en un clic

Dans Réglages → Gameplay, l'admin peut appliquer un **profil de séance** qui règle
d'un coup les tours, la narration, les actions joueurs, le score et les
restrictions « réservé au MJ » :

| Profil                    | Tours | Narration | Actions joueurs | Score | QCM réservés MJ | Sorts réservés MJ |
| ------------------------- | :---: | :-------: | :-------------: | :---: | :-------------: | :---------------: |
| **Minimal**               |  non  |    non    |       non       |  non  |       non       |        non        |
| **MJ + tours**            |  oui  |    oui    |       non       |  non  |     **oui**     |      **oui**      |
| **MJ + tours interactif** |  oui  |    oui    |       non       |  non  |       non       |        non        |
| **Complet avec tours**    |  oui  |    oui    |       oui       |  oui  |       non       |        non        |
| **Complet libre**         |  non  |    non    |       oui       |  oui  |       non       |        non        |

En résumé : **Minimal** pour découvrir la carte (le MJ déplace tout) ; **MJ + tours**
pour une séance racontée où les joueurs sont spectateurs ; **MJ + tours interactif**
pour que l'équipe posée sur un repère réponde elle-même aux QCM ; **Complet avec
tours** pour le jeu structuré avec propositions d'actions ; **Complet libre** pour le
jeu ouvert sans rotation.

> ⚠️ **Point d'attention** — Les profils ne touchent **ni** aux modules (sortilèges,
> vitalité, forum…), **ni** au réglage « qui déplace les mascottes ». Appliquer
> « Complet libre » n'ouvre donc pas le déplacement aux joueurs : ce réglage se
> change séparément (voir [carte-du-royaume.md](carte-du-royaume.md)).

## « Tenir à deux » : quatre équipes, le voile, le carnet, les honneurs

**Quatre équipes** (deux gnomes, deux licornes), composées pour que personne ne garde deux
chapitres de suite le même peuple. L'ordre de passage est **l'inverse du plateau** : l'équipe la
plus en retard joue d'abord. La première au camp ne gagne rien de plus : à chaque tour, son jet
avance l'équipe la plus en retard.

**Le voile** avance en fin de séance (dé gris + bonus du plateau). Une équipe recouverte ne fouille
plus qu'**une fois** par séance et ses pages trouvées non lues pâlissent ; elle avance, répond, lit
et échange normalement. Le voile ne retire jamais rien. Il recule quand le carnet de la classe est
complet, quand un défi de case est relevé, et à chaque palier de la **Lumière**.

**Le carnet de la classe** liste les pages cachées du plateau : dort encore, révélée, trouvée,
tenue, pâlie, réparée. Une page est **tenue à deux** quand une équipe de l'autre peuple l'ouvre et
répond juste à sa question de lecture : chaque lecteur présent gagne **une gemme** (l'équipe qui
l'a trouvée ne gagne rien de plus). Les Gnomes réparent les pages pâlies.

## Ensemble unifié : les règles du tour simplifiées (17 novembre 2026)

- **Fouilles** : deux par équipe et par séance, pour les Gnomes comme pour les Licornes ; une seule
  sous le voile (Abri ou Cordée rendent les deux). Une page **pâlie** ne se fouille que par une
  équipe gnome, avec une fouille ordinaire : c'est la réparation. Une Licorne qui touche une page
  pâlie lit « Cette zone a pâli : les Gnomes savent la réparer. », sans perdre sa fouille.
- **Révéler** : seule une fouille **licorne** qui répond « pas encore » sur une page la révèle à
  toute la classe (contour visible). Une fouille gnome « pas encore » ne révèle rien. Le carnet dit
  « révélée par …, trouvée par …, tenue par … » ; la projection ne garde que la dernière étape
  (« tenue par … » pour une page tenue).
- **Case Souffle** : au tour suivant, l'équipe ne lance **qu'un dé** — le même effet pour les deux
  peuples, sur les quatre plateaux. Ni recul, ni tour passé, ni ressource retirée. L'écran d'équipe,
  la console et la projection affichent « Au prochain tour : un seul dé », puis « Ce tour-ci : un
  seul dé » le tour où il est dû. Sentier l'empêche ; la relance gagnée par une bonne réponse se
  joue à deux dés. **Cela ne dure qu'un tour** : une équipe qui ne lance pas au tour suivant
  (absence, temps écoulé) retrouve ses deux dés au tour d'après.
- **Cases** : une case Trame donne une gemme à chaque membre (aux deux peuples) ; une case positive
  donne son mouvement, sans ressource ; plus aucune case ne fait reculer.
- **Trois cases Défi** par plateau, aux cases 12, 21 et 30 (31 au plateau 4) ; l'ancienne case
  Défi de la fin du plateau redevient une case question.
- **Questions de case** : d'abord les questions « vives » pas encore posées dans la partie, puis
  les autres, sous un plafond de difficulté (2 au plateau 1, 3 ensuite) ; dès le plateau 2, une
  question sur cinq vient d'un biome déjà traversé. Réglages : « Questions de case : difficulté
  maximale par plateau » et « Questions de case d'un biome déjà traversé ».
- **Lumière** : une jauge commune qui ne descend jamais. Chaque carte Team Spirit gardée ajoute 1,
  l'erreur d'Olu corrigée ajoute 1, un défi de la Trame réussi en équipe ajoute 10. À 100, le voile
  recule de 5 tout seul et la jauge repart à zéro : plus rien à choisir. Les cartes ne font plus
  avancer les pions.

**Au camp** (la fin de chapitre, nommée ainsi depuis le 17 novembre 2026) : quatre honneurs
(Avant-garde, Gardiens du carnet, Compagnons, Esprit d'équipe), un par
équipe au plus, deux sceaux de peuple (Révélatrices, Mains), un titre par honneur et par biome qui
suit les élèves (affiché sous la mascotte au chapitre suivant) ; les **badges** individuels
(Fouilleuse / Fouilleur, Trouveuse / Trouveur, Lectrice / Lecteur, Mains tendues, Veilleuse /
Veilleur, Nommeuse / Nommeur, Cartographe, Grande voyageuse / Grand voyageur… ; Chuchoteuse /
Chuchoteur et Correctrice / Correcteur du renard à votre main) ne donnent aucune ressource et
ne font aucun classement. Les **missions** (papier) se saisissent « réussie » → sceau et titre.

## Ensemble unifié : le chapitre 1 s'apprend en jouant (17 novembre 2026)

Au plateau 1, les règles ne s'expliquent plus d'un bloc : elles **s'ouvrent séance après
séance**. C'est l'**escalier du chapitre 1**, qui remplace l'ancien profil « Prologue ».

1. **Séance 1** : avancer (les dés, les cases, la question de case, les péripéties), chercher
   (deux fouilles, chaud, tiède, froid), et les défis de la Trame hors du tour.
2. **Séance 2** : tenir une page (la page trouvée attend un lecteur de l'autre peuple),
   l'erreur du jour d'Olu et le défi de case.
3. **Séance 3** : le voile et son premier dé gris, la **page témoin** (une zone juste
   derrière la dernière équipe pâlit toute seule, pour que les Gnomes essaient la réparation).
4. **Séance 4** : trois sorts et la jauge de Lumière.
5. **Séance 5** : le Marché et les derniers sorts. Ensuite, plus rien de nouveau.

La clôture d'un tour monte une marche, une par jour au plus (12 h) ; le MJ peut en monter une de
plus d'un bouton (« Ouvrir la suite »), jamais redescendre. Un chapitre 1 joué en quatre séances
n'atteint donc pas la marche 5, sauf « Ouvrir la suite » à la séance 4. Aux plateaux 2, 3 et 4, tout est ouvert dès la première séance.

**Au camp**, l'écran annonce « Ce qui change au prochain chapitre » en trois lignes : le peuple
de l'élève, ses nouveaux sorts, et ce que le plateau apporte (davantage de pages à retrouver, un
voile qui avance un peu plus vite, une Cordée offerte au dernier plateau).

## Pour aller plus loin

- Le plateau, ses zones et ses repères : [carte-du-royaume.md](carte-du-royaume.md)
- Le socle narratif des seuils : [lore-deux-peuples.md](lore-deux-peuples.md)
- Rôles et connexion : [roles-et-connexion.md](roles-et-connexion.md)
