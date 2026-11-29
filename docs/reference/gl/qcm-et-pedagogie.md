# Les QCM et la pédagogie — Gnomes & Licornes

> **Public de ce document : professeurs, maîtres du jeu (MJ) et administrateurs.**
> Il décrit ce que le jeu fait aujourd'hui, sans jargon technique.
> Retour au sommaire : [../README.md](../README.md)

## À quoi ça sert

Les questions à choix multiples sont le cœur pédagogique du jeu : elles vérifient les
connaissances d'écologie, rythment la partie sur le plateau, déclenchent des
découvertes narratives et peuvent conditionner le « marquer appris ».

## Deux jeux de questions distincts

|              | **QCM biomes**                               | **QCM lore**                                          |
| ------------ | -------------------------------------------- | ----------------------------------------------------- |
| Sujet        | Écologie / sciences du vivant (le programme) | L'histoire du jeu (Sélène, le Souffle, les feuillets) |
| Sert à       | Apprendre et vérifier les connaissances      | Faire avancer et récompenser le récit                 |
| S'édite dans | Contenus → QCM biomes                        | Contenus → QCM lore                                   |

Les deux se gèrent de la même façon : édition question par question ou **import/export
tableur**, avec pour chaque question ses choix de réponse et des **retours
pédagogiques** (un commentaire par réponse, qui explique pourquoi c'est juste ou faux).

Des **questions de raisonnement** ont été ajoutées au catalogue biomes (faune, flore,
écosystèmes, biome, géologie, perturbations) : elles portent sur des cas concrets
(lièvre arctique actif en hiver, genre _Tamarix_, réseau plutôt que chaîne unique,
résilience après un incendie) et chaque bonne réponse a une explication rédigée, pas
une simple recopie de l'énoncé. Les propositions sont mélangées à chaque présentation :
le fait qu'une bonne réponse soit stockée en premier n'aide pas à deviner. Côté
ForetMap, le Quiz a reçu le même type de questions (réseaux, azote, sol, énergie,
biodiversité, équilibres).

## Où l'élève rencontre les questions

- **Sur le plateau** : une équipe qui arrive sur un repère « question » reçoit un QCM —
  soit une **question fixe** choisie par le MJ pour ce repère, soit un **tirage** dans
  le catalogue (par catégorie/niveau). Le repère précise s'il puise dans les QCM biomes
  ou les QCM lore.
- **D'où viennent les questions d'un tirage (QCM biomes)** : l'éditeur du repère propose
  trois choix dans « Biomes du pool ».
  - _Biomes du chapitre (défaut)_ : toutes les questions des biomes rattachés au chapitre.
  - _Chapitre + biomes additionnels_ : les mêmes, plus des biomes ajoutés à la main.
  - _Biome de la case_ : seulement les questions du milieu de la case, lu dans le
    **sous-biome** du repère (« toundra_hiver » compte comme la toundra). Une case sans
    sous-biome ou une case-charnière (« transition ») retombe sur les biomes du chapitre.
    C'est le réglage des quiz d'un chapitre à plusieurs milieux, comme le chapitre 4
    (taïga puis toundra) : une case de taïga ne tire jamais une question de toundra.
    L'éditeur affiche sous le choix le biome retenu pour le repère.
- **Hors partie** : les questions restent accessibles pour s'entraîner — mais une question
  ouverte hors du plateau **ne rapporte jamais de point de partie** : seule une question
  présentée par un repère de la partie compte au score.
- **Réglage « QCM réservés au MJ »** : quand il est actif, les joueurs ne reçoivent
  plus les questions directement — le MJ les présente et les valide depuis sa console
  (mode animation).
- La répétition d'une question sur un repère déjà visité dépend d'un réglage (à chaque
  passage, une fois par équipe, une fois par partie).
- **Une question affichée = une réponse comptée.** Dès que l'équipe a répondu (juste ou
  faux), la question affichée est close : renvoyer la même réponse ne rapporte pas de
  points supplémentaires. Pour rejouer, il faut une nouvelle question — nouveau passage
  sur le repère, ou nouveau tirage.
- **Une question juste = un point par équipe, une fois par arrivée.** Une bonne réponse
  rapporte un point à l'équipe **une seule fois par question** dans la partie, et une seule
  fois par arrivée sur un repère : rester sur la case et redemander la question donne encore
  la correction, mais plus de point (le popover n'affiche alors pas de « +1 point »). Si
  la répétition est réglée sur « à chaque passage », la même question peut de nouveau
  rapporter **après un nouveau déplacement** de l'équipe. Et une partie terminée ou en pause ne compte plus de points.
  _(Jusqu'au 30/09/2026, chaque élève de l'équipe pouvait marquer sur la même question, et
  une boucle « redemander → répondre » gonflait le score sans limite.)_

## Le conditionnement par QCM (« marquer appris »)

La mécanique la plus pédagogique du jeu : exiger qu'un élève **réussisse une question**
avant de pouvoir marquer une ressource (espèce, terme du glossaire scientifique,
tutoriel, feuillet…) comme apprise.

- **La question de contrôle s'affiche désormais par-dessus le jeu.** Sa fenêtre passait
  sous la barre du haut et sous la barre de navigation : elle s'ouvrait bien, mais restait
  enterrée sous l'interface. Même correction pour la **fiche espèce**, qui passait elle
  aussi sous la barre de navigation.
- **Relier ressources et questions** : dans **Contenus → Conditionnement QCM**, on crée
  des liens « cette ressource ↔ cette question », avec un interrupteur « bloquant » par
  lien, un statut et des filtres pour s'y retrouver. Le catalogue livré a été relu :
  chaque biome qui a des QCM est relié à « son » écosystème ; les espèces ajoutées
  (merle, carabe, daphnie, pipistrelle…) ont des questions de rôle, pas seulement un
  nom latin. Les liens approuvés de ce catalogue sont **bloquants** ; le rapprochement
  automatique, lui, reste une proposition. L'interrupteur général du conditionnement
  reste éteint tant qu'un administrateur ne l'allume pas.
- **Régler le comportement global** : dans **Réglages plateforme → Conditionnement par
  QCM** (admin) — l'interrupteur général (tant qu'il est éteint, les liens sont sans
  effet), le **mode** (une réussite suffit / toutes les questions / un nombre minimum), le
  **nombre de réussites** du mode « minimum », la **granularité du suivi** (par joueur ou
  par équipe) et le **délai avant nouvelle tentative** après une erreur (**1 heure par
  défaut** ; il se réglait en jours, 3 par défaut, puis 6 heures, jusqu'en septembre 2026).
  S'y ajoutent, depuis le lot 27, les réglages jusque-là réservés à ForetMap : les **erreurs
  tolérées avant blocage**, le **nombre de questions posées d'affilée**, l'**annonce du
  contrôle sur le bouton**, et la **portée du blocage** (toute la fiche, ou la seule question
  ratée). Les deux applications partagent désormais le même jeu de réglages. **Depuis le lot
  Option D**, chacun de ces paramètres (mode, seuil N, session, verrou, granularité) peut se
  surcharger **par type de ressource** puis **par fiche**, comme en ForetMap ; une **4e couche**
  (chapitre de jeu ou scope lore) peut encore ajuster **qui répond** (joueur ou équipe).
  Depuis septembre 2026, l'écran est organisé en quatre étapes (_Activer_, _Ce qu'il faut
  réussir_, _En cas d'erreur_, _Ce que le joueur voit_) avec une phrase d'aide par champ, le
  délai se choisit en heures, et une **sévérité du verrou** s'ajoute : **souple** (l'ancien
  comportement), **normale** (le verrou ne peut être posé que depuis le flux de validation,
  réglage par défaut) ou **stricte** (les questions bloquantes de la fiche ne se jouent que
  depuis la fiche et sortent du tirage libre) — réglable par type, par exemple feuillets en
  « stricte » et lexique en « souple ». La **portée « seulement la question ratée »**
  fonctionne réellement depuis cette date (elle n'était relue nulle part) : chaque question
  ratée porte son propre délai, le joueur continue sur les autres.
- **Assouplir une ressource en particulier** : dans **Contenus → Conditionnement QCM**, saisir
  le type et la référence de la ressource puis choisir le mode (y compris « un nombre minimum »
  avec le champ **N**). Une ressource peut aussi être **dispensée** (« aucune question exigée »).
  La politique propre l'emporte sur le réglage général. L'interrupteur global reste **maître**.
  Le formulaire n'apparaît qu'une fois la politique de cette ressource **chargée** (« Chargement
  de la politique… » entre-temps) : il affiche donc toujours ce qui est enregistré, jamais
  « Hériter » par défaut.
- **Ce que vit l'élève** : **avant même de cliquer**, le bouton « marquer appris » porte une
  pastille annonçant ce qui l'attend (« 1 question », « 🔒 ») — G&L n'avait aucune annonce
  jusqu'au lot 28, alors que ForetMap en avait une. Au clic, un **petit panneau surgit
  par-dessus la page** (le même popover que ForetMap, aux couleurs du royaume, à la place de
  l'ancienne fenêtre pleine largeur) et annonce combien de questions seront posées **et ce
  qu'une erreur coûterait vraiment** : « une erreur bloquera la validation pendant 1 h » quand
  aucune erreur n'est tolérée, « il te reste 2 erreurs possibles » quand elles le sont (erreurs
  déjà commises décomptées), et « bloquera cette question » — non la validation — en portée
  « seulement la question ratée » ; il peut abandonner sans rien risquer tant qu'il n'a pas
  répondu. On ne lui pose que le nombre de questions réellement exigé par le mode : en mode
  « une réussite suffit », une seule question, même si la ressource en compte cinq. Bonne
  réponse → l'écran félicite, situe l'avancement (« 1 sur 2 — encore 1 question ») et annonce
  l'ouverture de la validation à la dernière ; mauvaise réponse → s'il reste des erreurs
  tolérées, l'écran l'écrit sous le retour de la question (« il te reste 1 erreur possible :
  la suivante bloquera la validation pendant 1 h ») et propose de réessayer ; sinon la
  ressource (ou la seule question ratée, selon la portée) est verrouillée le temps du délai,
  avec le temps restant en clair (« réessaie dans 5 h ») et le nombre d'erreurs réellement
  commises. Si la série s'arrête sur le plafond « questions posées d'affilée » sans que le
  contrôle soit satisfait, l'écran l'annonce et propose d'enchaîner, au lieu d'ouvrir une
  confirmation que le serveur refuserait. Une question expirée est rechargée d'elle-même ; un
  refus du serveur est expliqué (nombre réellement attendu, verrou) au lieu de laisser
  confirmer pour rien.
- **Des pastilles d'état** accompagnent le bouton : **✓** contrôle réussi, **?** questions
  restantes, **🔒** bloqué. Rien ne s'affiche là où rien n'est conditionné, ni sur un contenu
  déjà appris. Le réglage « Afficher les pastilles d'état » permet de les éteindre.
- **Approuver les propositions d'un coup** : dans l'écran des liens, les rattachements
  « proposés » d'une ressource peuvent être approuvés ensemble plutôt qu'un par un. Approuver
  n'est pas conditionner : **une proposition, un import ou un lien créé sans cocher la case
  n'est jamais bloquant** (la case « Bloquant » du formulaire n'est plus précochée). Le bouton
  **« Rendre bloquantes les N question(s) approuvée(s) »**, sous la politique de la ressource,
  le fait d'un geste après une confirmation qui énonce ce que le joueur devra faire.
- **Ré-importer un tableur de questions ne défait pas vos réglages** : l'import ne recalcule les
  liens vers le glossaire que pour les questions présentes dans le fichier. Les liens des autres
  questions restent en place, et un lien que vous avez rendu bloquant le reste tant que la
  question porte toujours le mot-clé du terme.
- **Un lien bloquant n'est plus accepté sur un type non validable** : le message dit lesquels
  le sont, et rappelle que le lien reste possible en non bloquant.
- **Le glossaire n'est plus consultable pendant une question.** Les termes reconnus dans
  l'énoncé et dans les propositions étaient cliquables : ouvrir le terme lié pouvait donner
  la réponse. Le texte ne change pas, mais rien ne s'ouvre tant que le joueur n'a pas
  répondu ; après la réponse, l'auto-liaison revient. Vaut pour le QCM biome comme pour le
  QCM lore, et pour l'aperçu du MJ.
- **Les bonnes réponses comptent toujours**, même données avant l'activation du
  conditionnement et même ailleurs (sur le plateau, à l'entraînement) : allumer
  l'interrupteur ne fait pas repasser à l'élève une question qu'il a déjà réussie.
- **Un contenu désactivé n'est plus marquable** : un feuillet ou un terme retiré du jeu
  (statut « inactif ») ne peut plus être marqué appris ni importé dans le carnet.

## Voir et débloquer les lecteurs bloqués

Dans **Contenus**, sous l'écran des liens, la liste **« Lecteurs bloqués »** montre qui ne
peut plus valider : le lecteur (joueur, invité ou MJ), la fiche concernée, la question sur
laquelle il a buté, le nombre d'erreurs et le temps restant. Un bouton **« Débloquer »** lève
le verrou immédiatement.

C'est le même écran que côté ForetMap — les deux applications le partagent.

Sans lui, un lecteur bloqué qui ne dit rien restait bloqué, et personne ne le savait.

## Le marquage « appris » et le carnet

Indépendamment du conditionnement, l'élève peut marquer les contenus comme appris/lus
(espèces, glossaire scientifique, tutoriels, écosystèmes, feuillets, pages) et
**importer ses acquis dans son carnet personnel** — le MJ suit tout cela dans les
statistiques (progression individuelle et de classe).

### Posséder un feuillet ≠ l'avoir étudié

Deux choses différentes, souvent confondues :

- **Posséder** un feuillet (le voir arriver dans le Carnet de Sélène) ne demande
  **aucune question sur ce feuillet**. Il arrive parce que l'équipe a traversé une zone,
  parce qu'un joueur a marqué « apprise » **une autre ressource** (une espèce, un terme de
  glossaire… — c'est le marquage qui déclenche, avec ou sans question), parce qu'il a été
  **offert à l'ouverture** de la partie, ou parce qu'un camarade l'a **échangé** au Marché.
- **Le marquer étudié** (et donc pouvoir l'importer dans son carnet personnel) passe,
  lui, par le conditionnement QCM du feuillet lui-même, comme n'importe quelle autre
  ressource — et n'est proposé que sur un feuillet déjà accessible en partie.

Autrement dit : le QCM ne garde pas la porte du feuillet, il garde la porte du
**carnet personnel**. Un feuillet peut donc être lu par toute l'équipe sans qu'aucun
élève n'ait répondu à une question à son sujet.

## ⚠️ Points d'attention

> ⚠️ **Point d'attention** — Le conditionnement est **inerte tant que l'interrupteur
> global est éteint**, même si des liens existent : l'écran des liens le rappelle en
> bandeau. C'est le premier réflexe si « le blocage ne marche pas ».

> ⚠️ **Point d'attention** — Le délai de nouvelle tentative s'applique par défaut à
> **toute la ressource** après une erreur : un lecteur verrouillé n'est pas un bug. Le
> délai se règle **en heures** (1 heure par défaut, de 0 — ce qui l'annule — jusqu'à un
> an au maximum), on peut désormais **tolérer une ou deux
> erreurs** avant qu'il ne tombe, et limiter le blocage à la **seule question ratée**.

> ⚠️ **Point d'attention** — Le **mode** choisi change beaucoup la charge de travail : sur une
> ressource reliée à huit questions, « toutes les questions » en demande huit, « une réussite
> suffit » une seule. Le mode par défaut est « une réussite suffit ».

> ⚠️ **Point d'attention** — Seuls les liens que **quelqu'un a cochés « bloquant »**
> conditionnent quoi que ce soit. Les liens créés automatiquement par les imports de QCM
> (qui repèrent les termes de glossaire cités par une question) sont **non bloquants** : ils
> documentent, ils ne barrent pas la route. Pour exiger une question, cochez sa case
> « bloquant » dans **Contenus → Conditionnement QCM**.

> ⚠️ **Point d'attention** — La **granularité « par équipe »** fait compter la bonne réponse
> d'un coéquipier pour tous ses camarades — y compris celle saisie par le MJ quand le réglage
> « QCM réservés au MJ » est actif. En « par joueur » (défaut), chacun répond pour lui : dans
> ce cas, le mode animation ne fait progresser personne côté conditionnement.

> ⚠️ **Point d'attention** — Un élève ne peut pas lire la bonne réponse par avance : elle
> ne quitte jamais le serveur avant d'avoir été trouvée — ni dans le QCM lui-même, ni par
> la liste publique des questions, qui ne livre le corrigé qu'aux enseignants gérant le
> catalogue. **Chaque présentation n'autorise qu'un essai** : renvoyer un autre choix sur
> la même question mélangée est refusé, il faut en relancer une (les choix sont alors
> remélangés). Et si le score d'équipe est
> activé, **une même réponse ne compte qu'une fois** : renvoyer plusieurs fois la sienne ne
> fait pas monter le score. Les camarades non plus ne marquent pas chacun le leur : le
> point est compté **une seule fois par équipe, par question et par arrivée** sur le repère
> (voir « Une question juste = un point par équipe, une fois par arrivée » plus haut).

## « Tenir à deux » : la question qui ne punit jamais

Sur une **case question**, la bonne réponse donne **une case de plus, trois si l'équipe est sous
le voile**, et une sonde du plateau (l'équipe touche un dessin et lit « chaud », « tiède » ou
« froid ») ; elle ne fait plus relancer le dé. Une mauvaise réponse ne retire rien
(« Pas encore… »). En **fouillant** une page, l'équipe répond à la question fixe de
la page (puis, si elle a déjà été tentée, à une question du même thème) : juste, la page est
trouvée ; sinon, elle est révélée (son contour apparaît pour tous) et c'est tout. Pour **tenir** une
page, l'autre peuple répond à sa question de lecture : on peut réessayer sans limite, mais
chaque carte ne vaut qu'un essai — à chaque « Pas encore », une nouvelle est proposée, au tour
ou en veillée (quatre pages gagnées par élève et par semaine, pages tenues et défis de la Trame confondus). En veillée, étudier la fiche d'une espèce liée à une page endormie ouvre une **piste**
(la page se révèle, une piste par élève et par semaine).

### Ce que l'élève lit après une erreur

Le retour explique, il ne gronde pas. À l'écran, une erreur commence toujours par **« Pas
encore. »**, suivi de l'explication écrite pour le choix de l'élève. Les anciens retours qui
commençaient par « Non » sont affichés sans ce « Non ». Pour une question de lecture (tenir une
page), c'est le retour commun de la question qui s'affiche : il renvoie au passage à relire.

### Les questions posées en partie

Sur les cases et aux fouilles, l'app ne tire plus les questions de classement (« À quelle
famille appartient… », « Quel est le nom scientifique de… ») : elles demandent un nom à
réciter, sans intérêt pour des élèves de 6e. Ces questions ne sont pas supprimées ; elles
restent disponibles hors partie.

À leur place, **40 questions vives** (cinq par milieu traversé) ont rejoint le tirage. Chaque
question porte une seule explication, affichée après la réponse, juste ou non.

**Régler le tirage.** Dans l'écran des QCM (Contenus → QCM → édition des questions), chaque
question porte la case **« Posée en partie »**. Décochée, la question ne sort plus en partie
« Tenir à deux ». Le filtre « Posée en partie » de la liste montre les unes ou les autres.

### Écrire une bonne question de case

Une question de case part d'une **curiosité**, jamais d'un nom à réciter. Les 40 questions vives
servent d'étalon.

| À faire                                                               | À éviter                                             |
| --------------------------------------------------------------------- | ---------------------------------------------------- |
| Partir d'un record, d'une astuce, d'une idée reçue, d'un « pourquoi » | Demander une famille, un nom latin, une date         |
| Une phrase, des mots de 6e, un seul fait par question                 | Deux questions en une, une négation dans l'énoncé    |
| Quatre choix de longueur proche, tous plausibles pour un élève        | Un choix farfelu, une bonne réponse deux fois longue |
| Une explication qui apprend quelque chose, même à celui qui a juste   | « Non », « c'est l'inverse » sans dire pourquoi      |
| Vérifier le fait dans la fiche de l'espèce avant d'écrire             | Un chiffre de mémoire, une espèce d'un autre milieu  |

Trois exemples tirés du fichier : « L'okapi a une langue bleu-noir de plus de 30 cm. Que
peut-il faire avec ? », « Comment le renard polaire dort-il par −30 °C ? », « Pendant que son
groupe creuse le sable, un suricate reste debout sur une butte. Pourquoi ? ».

## « Tenir à deux » : les défis de la Trame

Les défis de la Trame font travailler trois idées du programme : **un réseau trophique** (qui
est mangé par qui), **l'effet d'un changement** sur un milieu, et **le lien entre un être vivant
et son milieu** (son rôle, son pays, ses adaptations).

- **Le sens des flèches.** Une flèche va toujours de celui qui est mangé vers celui qui mange :
  de l'herbe vers le zèbre, du zèbre vers le lion. C'est l'erreur la plus fréquente en 6e ;
  l'app la signale par « Regarde le sens », sans la compter.
- **Les décomposeurs.** Toute carte peut être reliée aux décomposeurs : tout être vivant finit
  par être décomposé. Un réseau n'est fini que si une flèche au moins y mène.
- **« À discuter ».** Un lien que le réseau ne prévoit pas, ou qui n'arrive que rarement,
  n'est ni juste ni refusé. C'est le bon moment pour demander à l'élève : « Qu'est-ce qui te
  fait dire cela ? »
- **La trame altérée.** Le modèle est simple, et c'est voulu : une espèce qui perd toute sa
  nourriture disparaît, celle qui en perd une partie diminue, celle que l'espèce retirée mangeait
  augmente. La réalité est plus lente et plus nuancée ; la question « Pour aller plus loin »,
  affichée à la fin et non notée, ouvre cette discussion.
- **Réparer la trame.** Les six espèces à ranger et la leçon du plateau sont écrites dans le
  catalogue. La liste des espèces menacées se révise régulièrement : relisez-la une fois l'an.
- **Le bon rôle.** Huit êtres vivants d'un biome à ranger : producteur, consommateur,
  décomposeur. Une carte bien rangée reçoit son explication ; une autre, « Pas encore. », sans
  la réponse. Un charognard reste un consommateur : c'est l'occasion de le dire.
- **Le bon pays.** Chaque carte porte un indice sur la façon de vivre de l'espèce ; l'élève la
  range dans le pays où elle vit. À partir du plateau 2, des pays déjà traversés reviennent :
  on révise en comparant.
- **Les fils de l'adaptation.** Trois cartes par fil : une contrainte du milieu, le problème
  qu'elle pose, l'espèce qui porte la solution. La flèche va du milieu vers l'espèce ; l'élève
  qui relie directement le milieu à l'espèce lit « C'est vrai, mais il manque une étape entre
  les deux. » Attention au raccourci « pour » : un animal n'a pas un organe « pour » quelque
  chose, cet organe **lui sert à**.

Les réseaux, les jeux de fils et les mesures se modifient dans les catalogues « Tenir à deux »
(Contenus → Catalogues). Après toute modification d'un réseau, relisez les cascades.

## Pour aller plus loin

[Présentation générale](presentation.md) · [Carte du royaume](carte-du-royaume.md) · [Guide du MJ](guide-du-mj.md) · [Sommaire](../README.md)
