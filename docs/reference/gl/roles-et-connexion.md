# Gnomes & Licornes — Rôles et connexion

> **Public de ce document : professeurs, maîtres du jeu (MJ) et administrateurs.**
> Il décrit ce que le jeu fait aujourd'hui, sans jargon technique.
> Retour au sommaire : [../README.md](../README.md) · Vue d'ensemble : [presentation.md](presentation.md)

## À quoi ça sert ?

Ce document explique **qui peut entrer dans Gnomes & Licornes, avec quels droits, et
comment** : les quatre rôles du jeu, l'écran de connexion unique, le mode découverte
pour les visiteurs, la gestion des mots de passe, la prise de main sur un compte
élève, et la liaison avec les comptes ForetMap.

## Qui l'utilise ? Les quatre rôles

| Rôle       | Qui c'est                                           | Ce qu'il peut faire                                                                                                                                                                       |
| ---------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Joueur** | Un élève, avec un compte créé par le staff          | Depuis son compte : « Mon sac », le carnet, la nature, le Marché, son journal, les défis de la Trame ; pendant le tour, regarder l'écran de son équipe (ou y jouer, s'il sert à l'équipe) |
| **Invité** | Un visiteur de passage, sans compte                 | Regarder seulement : découvrir le monde du jeu et les contenus « nature ». Aucune action, aucune modification                                                                             |
| **MJ**     | Un enseignant (compte enseignant ForetMap)          | Tout animer et tout éditer : parties, équipes, joueurs (création, import, mots de passe), contenus (chapitres, cartes, questions, feuillets…)                                             |
| **Admin**  | Un enseignant disposant des droits d'administration | Tout ce que fait le MJ, **plus** les réglages de la plateforme : modules, gameplay, marque, mode invité, liaison ForetMap, conditionnement par QCM                                        |

Comment on obtient le rôle MJ ou Admin :

- Un **administrateur ForetMap** qui se connecte à GL devient automatiquement
  **Admin GL** si aucun compte staff n'existe encore pour son adresse : son compte GL est créé
  et relié tout seul à la première connexion. S'il existe déjà un compte staff à son adresse
  (par exemple un compte **MJ** détaché, repris avec une adresse réattribuée), il le reprend
  **avec son rôle** : un compte MJ reste MJ, quel que soit le mode de connexion (mot de passe,
  pseudo, Google, connecteur Claude). Si ce compte staff a été **désactivé**, la connexion ne le
  rouvre pas : l'accès maître du jeu reste fermé tant que le compte n'est pas réactivé (voir le
  point d'attention ci-dessous).
- Un **enseignant non administrateur** ne peut entrer comme **MJ** que si un compte
  MJ a déjà été préparé pour lui dans GL ; sinon la connexion staff lui est refusée
  avec un message explicite.
- **Un compte staff appartient à un seul enseignant.** Une fois relié à un enseignant
  ForetMap, un compte MJ ou Admin du jeu ne peut pas être repris par un autre enseignant qui
  se présenterait avec la même adresse (par exemple une adresse réattribuée) : la connexion
  est refusée avec le message « Cette adresse est rattachée à un autre compte maître du
  jeu. Un administrateur du jeu peut détacher ce lien… », et le compte garde son titulaire et
  son rôle. Si le compte ForetMap du titulaire a été **supprimé**, l'enseignant qui se
  connecte avec cette adresse reprend le compte staff. Si le titulaire est seulement
  **désactivé**, la reprise est refusée elle aussi, sans rien changer au compte (ni le lien,
  ni le nom, ni le rôle — un administrateur ForetMap n'en devient pas Admin du jeu) : le
  message invite à faire réactiver l'ancien compte, ou à faire détacher le lien.
- **Détacher un compte staff de son enseignant** (administrateur du jeu seulement) : dans
  **Administrer → Gestion utilisateurs**, la section **« Comptes maître du jeu »** liste les comptes MJ et
  Admin du jeu, avec l'enseignant ForetMap auquel chacun est relié (et s'il est désactivé ou
  supprimé). Le bouton **« Détacher du compte ForetMap »** retire ce lien, après
  confirmation : le prochain enseignant qui se connecte avec l'adresse du compte le reprend,
  avec son rôle. Le geste est noté au journal d'audit. On ne peut pas détacher son propre
  compte. Une session de jeu encore ouverte par l'ancien titulaire est **refusée dès son action
  suivante** (et son écran de partie en direct coupé dans la minute) ; il en va de même quand un
  autre enseignant reprend le compte, et pour une prise de contrôle « Voir comme » ouverte par
  l'ancien titulaire. Le nom du bouton suit le nom du logiciel affiché.
  ⚠️ Seule exception : une session ouverte **avant la mise à jour de décembre 2026** ne sait
  pas à quel enseignant elle a été ouverte ; si le compte est repris ou laissé sans lien, elle
  tient jusqu'à son expiration (au plus la durée d'une session, réglée dans la sécurité du
  site).
- **Changer son mot de passe ou son profil** depuis un compte staff qui n'est relié à aucun
  enseignant est refusé (« reconnectez-vous pour le rattacher ») : le lien ne se refait que par
  une nouvelle connexion.

> ⚠️ **Point d'attention** — Il n'existe pas, aujourd'hui, d'écran dans GL pour
> **créer ou promouvoir un compte MJ** : un enseignant non administrateur ne devient
> MJ que si son compte a été préparé en dehors des écrans du jeu. Il en va de même
> pour **désactiver ou réactiver un compte staff** et pour **rétrograder un Admin en
> MJ** : aucun écran du jeu ne le permet aujourd'hui, cela demande une intervention
> technique (seul le **détachement** d'un compte staff de son enseignant a son bouton,
> voir plus haut). Le circuit « comment nommer, retirer ou rétablir un MJ » mérite d'être
> outillé ou documenté.

**Un MJ n'est pas cantonné à « sa » classe.** Dans G&L, il n'existe pas de périmètre de
classe pour le staff : **tout MJ voit et gère toutes les classes, toutes les parties et tous
les joueurs** de l'établissement, et peut prendre la main sur n'importe quel compte joueur
(« Voir comme »). C'est un choix de conception — une équipe pédagogique partage le jeu —, pas
un oubli : ne confier le rôle MJ qu'à des enseignants à qui l'on confierait l'ensemble des
élèves joueurs. De même, le **forum G&L est commun à tout l'établissement** : les pseudos des
élèves y sont visibles d'une classe à l'autre (d'où l'intérêt de pseudos qui ne révèlent pas
l'identité). Les limites qui, elles, existent bien : un MJ ne peut ni poser de mot de passe
sur le compte ForetMap d'un élève, ni en changer l'e-mail (voir
[Importer des joueurs en masse](#importer-des-joueurs-en-masse)) ; il ne modère que les
commentaires **du jeu**, jamais ceux de ForetMap.

**Les gestes du staff laissent une trace.** Les connexions des MJ et des Admins du jeu
(réussies ou refusées), les changements de réglages, les modifications du réseau trophique et la
modération (signalement traité, sujet verrouillé ou épinglé, message ou commentaire d'un élève
retiré) sont inscrits au journal d'audit de ForetMap, au nom de l'enseignant. Il se lit dans
ForetMap seulement, par les personnes qui en ont le droit : voir
[stats-forum-et-suivi.md](../foretmap/stats-forum-et-suivi.md#laudit-et-la-médiathèque). Les
connexions des joueurs n'y sont pas ajoutées.

**Retirer un rôle ou désactiver un compte prend effet tout de suite.** Rétrograder un
Admin en MJ (par intervention technique, voir plus haut), désactiver un joueur ou supprimer
son compte s'applique **dès l'action suivante** de la personne concernée — même si elle est déjà connectée : elle perd
aussitôt les droits retirés, ou se retrouve déconnectée si son compte n'est plus actif.
Le flux en direct de la partie est aussi coupé dans la minute (le serveur revérifie chaque
connexion en direct toutes les 60 secondes), et dès que la connexion se rétablit (coupure
réseau, onglet qui reprend) : on ne garde pas l'écoute d'une partie dont on a été retiré. Il n'y a donc rien à attendre, et aucune manipulation
supplémentaire à faire pour « forcer » la déconnexion.

## Comment ça se passe

### Se connecter : un seul écran pour tout le monde

L'écran de connexion demande simplement un **identifiant (pseudo ou e-mail)** et un
**mot de passe** — il précise : « Ton profil (joueur, MJ ou admin) est déterminé
après connexion ». C'est le jeu qui reconnaît le type de compte :

1. il cherche d'abord un **joueur** portant ce pseudo ; si deux joueurs répondent au même
   identifiant (le pseudo de jeu de l'un est l'e-mail ou le pseudo ForetMap de l'autre), le
   mot de passe est essayé sur chacun : chacun entre avec son propre mot de passe ;
2. sinon (ou si le mot de passe ne correspond pas), il tente une connexion
   **enseignant** (MJ ou Admin, avec le compte ForetMap) ;
3. si rien ne correspond, le message d'erreur reste volontairement vague, sans
   révéler quel compte existe — y compris pour un compte qui se connecte seulement par
   Google : il reçoit le même « Identifiant ou mot de passe incorrect » qu'un compte absent.

Trois façons d'entrer :

- **Pseudo + mot de passe** : la voie ordinaire pour les joueurs comme pour le staff.
- **« Continuer avec Google »** : réservé aux adresses du lycée (domaines autorisés,
  configurables — les mêmes que ForêtMap, sauf liste propre au jeu). Le bouton est proposé tant
  que la connexion Google est ouverte dans ForêtMap : quand un administrateur la coupe
  (**Réglages → Sécurité**, « Autoriser OAuth Google côté serveur »), elle est coupée aussi dans
  le jeu, pour les joueurs comme pour les MJ. Le bouton disparaît et une connexion commencée
  juste avant n'aboutit pas ; chacun entre alors avec son mot de passe. Le jeu retrouve le compte joueur ou staff correspondant à l'adresse. Pour
  le **staff** (MJ, admin du jeu), l'adresse doit être celle d'un **compte enseignant
  ForetMap** : sans ce compte, la connexion est refusée, comme par mot de passe. Désactiver
  l'enseignant ou lui retirer l'accès enseignant coupe aussitôt sa session de jeu.
- **Un seul compte, un seul mot de passe** : depuis septembre 2026, chaque joueur a un
  compte ForetMap (créé automatiquement par le jeu, ou son vrai compte élève s'il en a
  un). C'est **ce compte qui porte le mot de passe** : le changer dans le jeu le change
  aussi pour ForetMap, et inversement. Le joueur peut d'ailleurs se connecter au jeu avec
  son pseudo de jeu, ou avec l'e-mail / le pseudo de son compte ForetMap, et se connecter à
  ForetMap avec son pseudo de jeu.
- **Un pseudo de jeu ne reprend pas l'identifiant d'un autre compte.** Depuis décembre 2026,
  un pseudo de jeu égal au pseudo (ou à l'e-mail) du compte ForetMap d'**une autre personne**
  — un enseignant, un autre élève — est refusé (« Pseudo déjà utilisé ») : à la création d'un
  joueur, quand le MJ ou l'élève le change, et à l'import (erreur de ligne). Reste permis :
  reprendre le pseudo de **son propre** compte ForetMap, ou celui du compte élève que le jeu
  rattache au joueur. Les pseudos déjà en place ne sont pas touchés. Un élève arrivé par
  Moodle dont le pseudo est déjà pris de cette façon reçoit un pseudo de jeu suffixé (« -2 »).

> ℹ️ **Transition** — un joueur créé avant cette unification, dont le compte ForetMap avait
> son propre mot de passe, peut encore utiliser son ancien mot de passe de jeu **une
> dernière fois** : il devient alors son mot de passe unique. Personne n'est bloqué.

- **Pas de code à 6 chiffres dans le jeu** : la double authentification qu'un n3boss ou un
  administrateur active dans ForetMap ne protège que ForetMap. Il entre dans le jeu avec son mot
  de passe seul (ou Google, ou depuis Moodle). Son mot de passe est donc la seule barrière du
  côté du jeu : le choisir long, et ne le partager avec personne. Détail :
  [double-authentification.md](../foretmap/double-authentification.md).
- **Trop d'essais** : après cinq mots de passe faux sur le même compte, il est bloqué
  30 secondes, puis de plus en plus longtemps (jusqu'à 15 minutes). Changer d'identifiant
  (pseudo de jeu, e-mail, majuscules) ne remet pas le compteur à zéro, et les essais faits
  dans le jeu et dans ForetMap s'additionnent : c'est le même mot de passe. Un mot de passe
  juste qui ne permet pas d'entrer (compte désactivé, élève sur la connexion MJ) ne compte
  pas. Cela ne concerne que ce compte : les autres élèves de la classe ne sont pas gênés.

### Le mode invité (« Découvrir sans compte »)

Quand le **mode découverte est activé** (interrupteur « Découvrir sans compte » des
**Administrer → Réglages plateforme**, rubrique « Accès sans compte », à la main de l'Admin — il est activé
par défaut), l'écran de connexion propose, sous « Plus », le lien
« Découvrir sans compte », et ses trois vignettes y mènent aussi : « Le monde », « Les règles du jeu » et
« Essaie un tour ». L'invité navigue alors en lecture seule : un tour d'essai de
« Tenir à deux » (lancer les dés, fouiller, lire les quatre premières pages — voir
[presentation.md](presentation.md)), puis un message qui rappelle que le compte vient du prof,
avec « Retour à la connexion » et « J'ai le code de la classe » ; contenus « nature », extraits
du lore. Un bandeau « Mode découverte » reste affiché, avec un seul bouton, « Retour à la
connexion » (« Quitter la découverte » pour la vitrine des parents). À la fin de la visite, « Recommencer »
relance un tour d'essai. Aucun bouton « J'ai lu » ne lui est proposé, puisque rien ne serait gardé.
Du voyage, l'invité ne reçoit que le **premier monde** : ni les titres, ni les cases des autres.
Ce qui demande un compte n'apparaît pas : « Le lexique du voyage », par exemple, est absent de
l'onglet « Le monde G&L » de l'invité. Si une page lui échappe quand même, l'écran dit seulement
« Cette page s'ouvre avec ton compte. ». Un nouveau jet
pendant que la mascotte avance est ignoré : elle termine d'abord son trajet.

**Couper le mode découverte vaut tout de suite**, y compris pour les visiteurs déjà entrés :
dès la page suivante, leur session invitée ne vaut plus rien et ils reviennent à l'écran de
connexion. Les tablettes d'équipe et la projection ne dépendent pas de ce réglage.

- **Aucune validation sans compte.** Une question posée pour débloquer une ressource (le
  « Marquer comme acquis » d'une page, d'une fiche, et le délai d'attente après une erreur) se
  répond avec un compte : l'invité lit « Cette question se valide avec ton compte ». Rien n'est
  enregistré à son nom, ni réponse ni délai.
- **Un petit lot de questions d'essai.** Le quiz d'essai tire dans un lot de 24 questions du premier
  monde, toujours le même tant que les questions ne changent pas. Les autres questions, et celles
  du récit, demandent un compte : sans cela, on pouvait en retrouver toutes les réponses.
- **Deux heures au plus.** Une session invitée dure deux heures, ou moins si les sessions des
  comptes sont réglées plus court. Ensuite l'écran de connexion revient et le dit : « Ta visite sans
  compte est finie. », avec un bouton « Rouvrir la visite » ; la vitrine et la borne rouvrent seules
  une nouvelle session.
- **Un plafond par réseau.** Pour éviter les abus, les sessions invitées d'un même réseau (le
  wifi du lycée, par exemple) partagent un seul plafond de requêtes, distinct de celui des
  comptes. Le nombre de sessions invitées ouvertes par quart d'heure depuis un même réseau est
  plafonné **à part** des connexions : une réunion de parents ne bloque pas la connexion d'une
  classe.

### Les modes de démonstration (parents, borne)

Deux déclinaisons du mode invité s'ouvrent **par l'adresse** du jeu, sans rien cliquer. Elles
n'existent que si le mode découverte est activé, et ne font rien quand un compte est déjà
connecté sur l'appareil : une adresse ne déconnecte jamais personne. Mode découverte coupé, la
vitrine affiche « La découverte est fermée pour le moment » au-dessus de l'écran de connexion ;
la borne, elle, ne montre jamais le formulaire de connexion au public : un écran neutre porte la
même phrase et réessaie seul chaque minute.

- **La vitrine pour les parents** — adresse du jeu suivie de `?demo=parents` (à imprimer en QR
  code pour une réunion de rentrée). La session invitée s'ouvre seule sur un onglet **« Pour les
  parents »** : le jeu en cinq étapes (l'introduction, le plateau de démonstration, une fiche
  nature, un **quiz d'essai** tiré des vraies questions du plateau, puis « ce que votre enfant
  apprend » : les apprentissages visés, le rôle de l'enseignant, et ce qu'il advient des
  données, avec le lien vers la notice « Vos données »). OLU guide la visite ; le bandeau
  indique « Mode découverte · parents ». **Rien n'est enregistré** : la réponse au quiz ne compte
  pour personne et aucune trace n'est conservée. Le mur de fin du plateau renvoie à la page
  parents plutôt que de proposer un compte.
- **La borne** — adresse suivie de `?kiosque=1` (CDI, portes ouvertes, salon). Un écran d'accueil
  plein écran (trois dés qui roulent, « Touchez l'écran pour commencer ») ouvre le plateau de
  démonstration. Aucun bouton de connexion ni de sortie n'est affiché, le bouton d'aide est
  masqué, aucun lien ne fait sortir du jeu (ni Wikipédia, ni licence, ni « Vos données »), et
  l'écran **revient à l'accueil après deux minutes sans geste** (réglable : `&inactivite=180` pour
  trois minutes, entre 30 s et 30 min). Le mur de fin propose seulement de
  recommencer. Quand sa session invitée arrive à son terme, la borne en rouvre une aussitôt,
  sans passer par l'écran de connexion. Les deux adresses se combinent
  (`?demo=parents&kiosque=1`).

Les visites sans compte sont comptées **à part** des joueurs dans l'usage du jeu, sous « Visites sans
compte » : une visite compte une fois, avec sa porte d'entrée (découverte, parents ou borne), et rien
sur la personne. Pour animer une
démonstration devant une salle avec une vraie partie (projection, tours), voir la **partie de
démonstration** du [Guide du MJ](guide-du-mj.md#une-partie-de-démonstration-pour-une-réunion).

### Les mots de passe

- **Longueur minimale** : **8 caractères pour les joueurs** (relevable par le réglage
  « longueur minimale des mots de passe », le même que pour ForetMap, appliqué à la
  création, à l'import et à la réinitialisation par le MJ), **12 caractères minimum pour
  le staff** (MJ et Admin) — le même plancher que pour un compte professeur dans ForetMap,
  puisque c'est le même mot de passe — et davantage si le réglage global est plus strict. Le
  minimum des joueurs est passé de 4 à 8 caractères le 30/09/2026 (recommandation de la
  CNIL) : les mots de passe déjà en place continuent de fonctionner, la règle ne
  s'applique qu'au prochain mot de passe créé ou changé.
- **Mot de passe oublié** : depuis l'écran de connexion, on saisit son adresse
  e-mail et on reçoit un lien de réinitialisation valable une heure. La procédure
  fonctionne pour les joueurs (si leur compte a une adresse e-mail) comme pour le
  staff. La réponse à l'écran est toujours neutre, pour ne pas révéler quels comptes
  existent. Un mot de passe refusé (trop court, par exemple moins de 12 caractères pour le
  staff) ne fait pas perdre le lien : on peut réessayer avec le même lien tant qu'il est
  valable.
- **Réinitialisation par le MJ** : sur la fiche d'un joueur, une seule commande de
  **réinitialisation du mot de passe** permet d'en poser un nouveau. Le joueur est
  **déconnecté partout** (jeu et ForetMap) : un mot de passe changé invalide les sessions
  ouvertes, ce qui permet de reprendre un compte compromis sans attendre.
- **En pleine séance** : sur l'écran « Jouer le
  tour », le bouton « Mot de passe oublié » en face d'un élève tire un **mot de passe provisoire**
  affiché **une seule fois**, à changer à sa prochaine connexion. Mêmes limites que la commande
  ci-dessus : droit de gérer les joueurs, et jamais sur un élève qui se connecte avec son compte
  ForetMap.
- **Changement forcé à la prochaine connexion** : un joueur peut être marqué
  « doit changer son mot de passe ». À sa connexion suivante, une fenêtre bloquante
  l'oblige à en choisir un nouveau avant de pouvoir jouer. **Dès que le nouveau mot
  de passe est enregistré, il peut jouer tout de suite** — sans se déconnecter ni
  se reconnecter. Ce marquage se pose à la création d'un compte (coché par défaut
  quand aucun mot de passe n'est fourni) et automatiquement à l'import quand le mot
  de passe est généré.

> ⚠️ **Point d'attention** — Un joueur **sans adresse e-mail** ne peut pas utiliser
> « mot de passe oublié » : seul le staff peut alors le dépanner via « Reset mdp ».
> L'adresse est celle du compte ForetMap du joueur (modifiable par le staff sur sa fiche,
> ou par l'élève dans son profil).

**Changer l'adresse e-mail d'un joueur** déconnecte ses autres appareils, annule les liens
« mot de passe oublié » déjà envoyés et prévient l'ancienne adresse, que le changement vienne
de l'élève ou du staff. Pendant une prise de contrôle, ni le profil ni le mot de passe du
joueur ne se changent.

Une **prise de contrôle** d'un compte joueur (« se connecter en tant que ») s'arrête
d'elle-même si le membre du staff qui l'a ouverte est désactivé, supprimé, perd son
rôle, **ou change son mot de passe** : la session contrôlée est coupée dès l'action
suivante, sans attendre l'expiration de la connexion. Désactiver un compte staff
suffit donc à reprendre la main ; changer le mot de passe aussi (y compris depuis
un autre appareil).

> Par ailleurs, quand le MJ réinitialise un mot de passe, le joueur n'est **pas**
> obligé de le changer ensuite : si l'on veut un mot de passe « provisoire », il faut
> le savoir (le changement forcé n'est pas réarmé par la réinitialisation). De même,
> rattacher un élève ForetMap existant à un nouveau joueur lui laisse son mot de passe
> sans changement forcé, sauf si le staff le demande explicitement. Le staff qui a pris
> la main sur un joueur en « changement forcé » peut toujours **quitter** cette prise de
> contrôle.

### Prendre la main sur un compte joueur (« Voir comme »)

Depuis la liste des joueurs, le staff peut cliquer **« Voir comme »** pour naviguer
temporairement **avec l'identité d'un élève** — utile pour le dépanner ou vérifier
exactement ce qu'il voit.

- Un **bandeau d'avertissement** s'affiche en permanence : « Prise de contrôle »,
  avec le pseudo de l'élève, le rappel que « les actions sont enregistrées pour ce
  compte », et un bouton « Revenir à mon compte ».
- L'opération est **tracée** : le début et la fin de chaque prise de main sont
  consignés dans les journaux d'audit et de sécurité (qui a pris quel compte, quand).
- Elle ne fonctionne **que vers des comptes joueurs** : impossible de prendre la
  main sur un autre MJ ou un Admin, et impossible d'enchaîner deux prises de main.
- Deux gestes restent réservés à l'élève lui-même : **télécharger ses données** et
  **rattacher ou détacher son compte élève ForetMap**.
- La prise de main **ne prolonge pas la session du staff** : elle se termine au plus tard à
  l'heure où la session du staff aurait pris fin, et « Revenir à mon compte » rend la session
  d'origine avec **son heure de fin d'origine**. S'il reste moins d'une minute de session, la
  prise de main est refusée : il faut d'abord se reconnecter.

> ⚠️ **Point d'attention** — Pendant la prise de main, le staff agit **réellement**
> au nom de l'élève : ce qu'il fait (réponses, achats, articles…) est enregistré sur
> le compte du joueur. À réserver au dépannage, pas à la démonstration.

### L'aperçu « vue joueur » (sans changer de compte)

Différent de la prise de main : un bouton de la barre du haut permet au staff de
**basculer l'affichage en « vue joueur »** pour voir l'interface comme un élève
(sans les menus d'administration). Un bandeau le rappelle et précise que les droits
MJ/admin restent actifs — c'est un simple filtre d'affichage, rien n'est fait au nom
d'un élève. Un clic ramène à la vue normale.

### Rattacher son compte élève ForetMap (côté élève)

Chaque joueur possède déjà un compte ForetMap — celui que le jeu lui a créé. Mais un
élève inscrit **par lui-même** à ForetMap (ou importé par un professeur) peut vouloir
utiliser ce compte-là. Si l'Admin a activé la **liaison ForetMap** (réglage de
plateforme, désactivé par défaut), le joueur saisit l'identifiant et le mot de passe de
son compte élève dans son profil : le jeu vérifie, **bascule le joueur sur ce compte**
(c'est désormais son mot de passe qui vaut, pour le jeu comme pour ForetMap) et supprime le
compte créé par le jeu, devenu inutile. Un compte ForetMap ne peut être rattaché qu'à un
seul joueur. La session du joueur est **renouvelée sur place** : pas de déconnexion ni de
nouvelle saisie du mot de passe.

Pour **détacher** son compte élève, le joueur redonne son mot de passe : le jeu lui recrée
un compte à lui, avec ce même mot de passe, et le compte élève reprend son indépendance —
là aussi sans être déconnecté. Si la création de ce compte échoue, rien ne change : le joueur
reste sur son compte élève et peut se reconnecter normalement.

Rattacher ou détacher n'est possible que par l'élève lui-même : pendant un « Voir comme »
(prise de contrôle par le staff), le jeu refuse avec « Liaison indisponible pendant une prise
de contrôle ».

> ℹ️ Le staff voit sur la fiche de chaque joueur s'il joue avec un **compte élève** (rattaché)
> ou avec le compte **miroir** créé par le jeu.

### Télécharger ses données (côté joueur)

Dans son profil, le joueur trouve un encadré **Mes données** avec le bouton **Télécharger
mes données**. Il obtient une archive de tout ce que le jeu garde sur lui : sa fiche de
joueur et son identité, ses équipes, son journal, ses feuillets, ses échanges et messages
du marché, ses messages de forum, ses réponses aux QCM et les images qu'il a déposées.
Les mots de passe n'y figurent jamais, et une notice explique le contenu de l'archive.

Le bouton n'existe pas pour les invités (ils n'ont pas de compte), ni pour le MJ et
l'administrateur, qui passent par leur profil ForetMap. Il est refusé pendant un « Voir
comme » ; pour une demande faite par écrit, l'administrateur produit l'archive depuis la
fiche du compte dans ForetMap. On ne peut pas produire plus de dix archives par heure.

### Importer des joueurs en masse

Le staff peut créer les comptes d'une classe entière d'un coup : télécharger le
**gabarit** (tableur), le remplir (prénom, nom, pseudo, e-mail facultatif, nom de la
classe — qui doit déjà exister —, mot de passe facultatif), puis l'importer. Une
**analyse à blanc** (case « Simulation », cochée d'office : la décocher pour créer les
comptes) permet de vérifier le fichier avant de créer quoi que ce soit ;
le rapport signale ligne par ligne les erreurs (pseudo manquant ou déjà pris — y compris
par le compte ForetMap d'une autre personne —, classe inconnue…). Une ligne en erreur n'empêche pas les autres d'être créées : elle figure dans
le rapport, à côté de la liste des identifiants des joueurs créés.
Les joueurs sont créés **sans équipe** (l'affectation se fait ensuite) et un compte
ForetMap correspondant est automatiquement préparé pour chacun.

Les mots de passe créés ne s'affichent qu'une fois : ils restent à l'écran si l'on choisit un
autre fichier, et disparaissent au lancement suivant ou en quittant la page. « Copier pseudo +
mot de passe » le dit si la copie a échoué : télécharger alors le CSV.

Dans « Administrer », les blocs de « Gestion utilisateurs » (Classes, Joueurs, Import, Export, Comptes maître du
jeu) se replient d'un clic sur leur titre ; l'appareil se souvient de ce choix.

- **Quelle classe reçoit les élèves ?** Le nom écrit dans la colonne « Classe » (sans tenir
  compte des majuscules) doit désigner **une seule classe active**. Les classes désactivées
  (celle de l'an dernier, par exemple) et la classe de démonstration sont ignorées. Le
  rapport, analyse à blanc comprise, le dit ligne par ligne :
  - « Classe introuvable » : aucune classe ne porte ce nom ;
  - « Classe désactivée ou de démonstration » : seules des classes désactivées ou la
    démonstration portent ce nom — réactiver la classe ou corriger le fichier ;
  - « Nom de classe ambigu (N classes actives) » : plusieurs classes actives portent le même
    nom — en renommer une (ou en désactiver une) avant d'importer.

  Avant cette règle, la dernière classe créée de ce nom l'emportait sans avertissement, même
  désactivée. Le rapport d'import (simulation comprise) affiche, pour chaque nom de classe du
  fichier, la classe retenue : « Classe retenue : 6e A (écrit « 6a » dans le fichier) ». Il
  indique aussi le nombre de lignes **ignorées** (lignes en erreur), et les erreurs par ligne
  avec le nom du champ en clair (Prénom, Nom, Classe, Pseudo, E-mail, Mot de passe). Au-delà de
  20 erreurs, le total est annoncé et seules les 20 premières sont listées.

> **Une équipe par partie.** Un joueur appartient à une équipe **dans chaque partie** où il
> a été affecté, pas à une équipe « en général ». L'équipe qu'il voit (bandeau, carnet,
> questions comptées pour l'équipe) est celle de la **partie en cours** — celle qui est
> lancée, sinon en pause, sinon en préparation. Le MJ peut donc composer les équipes du
> chapitre suivant pendant qu'un chapitre se joue : rien ne change pour les élèves tant que la
> nouvelle partie n'est pas démarrée. La liste des joueurs (Gestion des utilisateurs) affiche
> cette même équipe « active ».

- **Élève déjà inscrit à ForetMap** : si la ligne porte le même e-mail qu'un compte élève
  existant — ou le même pseudo **et** les mêmes prénom et nom —, le jeu **rattache ce
  compte** au lieu d'en créer un second, **à condition que l'élève soit déjà dans le groupe
  ForetMap de cette classe G&L**. L'élève garde son mot de passe ForetMap (le jeu n'en pose
  jamais sur un vrai compte élève) ; le rapport le signale (« compte existant rapproché »).
  Un élève d'une **autre** classe n'est pas rattaché : un compte de jeu distinct est créé, sans
  l'e-mail déjà pris (signalé dans le rapport). À la création d'un joueur une par une, l'e-mail
  d'un élève hors de la classe est refusé (« E-mail déjà utilisé par un compte ForetMap »).
  Pourquoi : rattacher n'importe quel élève sur la seule foi d'un e-mail revenait à donner au
  MJ les clés de son compte ForetMap.
- **E-mail d'un joueur qui utilise son propre compte ForetMap** : il n'est plus modifiable
  depuis la fiche du joueur — seul l'élève le change, depuis son profil (mot de passe
  demandé). La fiche d'un joueur au compte « miroir » (créé par le jeu) reste modifiable.
- **Mots de passe** : après un import réel, le rapport affiche **une seule fois** la liste
  des identifiants créés (pseudo + mot de passe, fourni dans le fichier ou généré par le
  jeu), avec un bouton pour la copier ou la télécharger en tableur et la distribuer. Un mot
  de passe généré doit être changé par l'élève à sa première connexion. **Cette liste
  n'est plus jamais affichée ensuite** — noter les identifiants tout de suite ; sinon,
  « Reset mdp » sur la fiche du joueur.
- **Changer un joueur de classe** : impossible tant qu'il fait partie d'une équipe dans une
  partie **non terminée** de sa classe actuelle (le jeu le dit) — le retirer de l'équipe ou
  terminer la partie d'abord.
- **Supprimer une classe** : refusé tant qu'il lui reste **un joueur, même désactivé**, ou
  une partie non terminée. Supprimer les joueurs (ou les changer de classe) d'abord : c'est
  la suppression d'un joueur qui efface proprement son compte et ses traces.
- **Activer ou désactiver une classe** ne touche plus au nom de son établissement.
- **Rentrée de plusieurs centaines d'élèves** : préférer des fichiers par classe (une
  centaine de lignes au plus), chacun précédé d'une analyse à blanc.

### Vérifier la cohérence des comptes (staff)

Un rapport de **réconciliation** (accessible au staff via l'API d'administration, et
lancé automatiquement au démarrage) recense les situations anormales : joueur sans compte
ForetMap, compte miroir dont le joueur a été supprimé, élève en doublon probable, reliquats
d'anciens mots de passe. Il peut aussi **réparer** ce qui ne demande pas de décision
humaine (recréer les liens et les appartenances aux groupes de classe), et, sur demande
explicite d'un **Admin** (pas d'un MJ), supprimer les comptes miroirs orphelins.

### Supprimer un joueur ou un élève

- Supprimer un **joueur** dans le jeu supprime aussi le compte miroir que le jeu lui avait
  créé. Si le joueur jouait avec un **vrai compte élève** ForetMap, ce compte est conservé
  et simplement retiré du groupe de la classe.
- Supprimer un **élève** dans ForetMap supprime aussi son joueur. La suppression est
  refusée tant que le joueur est engagé dans une partie **en cours** : terminer la partie
  ou le retirer de son équipe d'abord.
- La suppression d'un joueur est un **effacement complet** (droit à l'effacement) : ses
  messages et sujets du forum, ses commentaires, ses réponses aux QCM, les pages et
  images de son journal et sa photo de profil disparaissent. L'**historique des parties**
  reste lisible, mais sans son nom : ses déplacements et demandes d'action apparaissent
  sans auteur, et sa contribution aux sortilèges est retirée. Avoir contribué à un
  sortilège d'une partie terminée **ne bloque plus** la suppression.
- **Désactiver un élève** dans ForetMap le coupe aussi du jeu, immédiatement. Désactiver un
  **joueur** dans le jeu ne touche pas à son compte ForetMap.

## La tablette d'équipe (QR de la classe)

Une équipe joue sa séance sur une tablette de la classe, **sans qu'aucun élève ne se connecte**.

- Le MJ imprime une fois la **feuille de la classe** (bouton « QR de la classe » de l'écran
  « Jouer le tour », en dépliant la ligne des tablettes) : un QR et un code de huit caractères,
  valables toute l'année.
- L'équipe scanne le QR avec l'appareil photo de la tablette — ou touche **« J'ai le code de la
  classe »** sur l'écran de connexion et tape le code — puis touche sa mascotte.
- **La tablette demande alors à rejoindre l'équipe, et attend.**
  La première tablette de chaque équipe est acceptée par le MJ : sur l'écran « Jouer le tour »,
  la ligne des tablettes dit « 1 tablette attend » et se déplie toute seule ;
  le bouton **« Tout accepter »** fait entrer d'un seul appui, en début de séance, **la première
  tablette de chaque équipe qui n'en a pas encore** (ou « Accepter » / « Refuser », une par
  une). Une deuxième demande pour la même équipe est signalée (« 2e tablette pour cette
  équipe ») et n'entre pas par « Tout accepter » : elle s'accepte, ou se refuse, une par une, et
  appuyer de nouveau sur « Tout accepter » ne la fait pas entrer. **Limite à connaître** :
  « Tout accepter » ne sait pas qui tient la tablette. Si quelqu'un d'autre a demandé à entrer
  dans une équipe avant la vraie tablette de cette équipe, c'est lui qui entre. En cas de doute,
  « Déconnecter » sa tablette, puis acceptez la bonne une par une. Une tablette de plus pour la
  même équipe peut aussi être acceptée par un appareil déjà dans l'équipe, qui voit « Une
  tablette demande à rejoindre l'équipe. ». Pendant l'attente, la tablette montre le temps qui
  reste et ce qu'il faudra faire (« Elle s'éteint dans 01:42 ; touchez alors votre équipe pour
  la renvoyer. »). Sans réponse, la demande s'éteint seule au bout de
  deux minutes ; la tablette le dit (« Votre demande s'est éteinte. Touchez votre équipe pour la
  renvoyer. ») et l'équipe touche de nouveau sa mascotte. Les équipes se présentent en grille
  (deux par deux) et la liste se met à jour seule, sans bouton. Le code de la classe ne suffit donc
  plus à jouer pour une équipe qui n'est pas la sienne.
- **Une tablette déconnectée ne suit plus la partie.** « Déconnecter » une tablette, refuser
  une demande ou régénérer le QR de la classe la coupe aussi du direct : elle ne reçoit plus ce
  qui se passe dans la partie. Il en va de même, au plus tard une minute après, pour un joueur
  désactivé ou retiré de la partie qui garde l'onglet ouvert.
- **Tant que sa demande n'est pas acceptée, la tablette ne lit rien** : ni le plateau ni les
  contenus du jeu. Elle sait seulement où en est sa demande (en attente, acceptée, refusée).
  Une tablette refusée ou déconnectée par le MJ perd aussitôt toute lecture.
- La tablette a les droits d'un membre de l'équipe, pour cette partie et cette équipe
  seulement, pendant trois heures. Elle n'agit que lorsqu'un tour est ouvert ; le reste du
  temps elle montre le plateau et le carnet, en lecture seule.
- **Son écran montre trois choses** : le plateau, une seule carte — ce que l'équipe a à faire
  maintenant, le rôle écrit au-dessus, avec le prénom de l'élève qui porte ce rôle aujourd'hui
  (« Gestionnaire, à toi : Inès ») — et Olu, sous un bandeau fin (équipe, phase, bourses de
  l'équipe). Le reste (les rôles du jour, cases à venir, légende des plumes, réserve de la
  caravane, présences, « Changer d'équipe ») est dans le tiroir « L'équipe » ; les indices des pages sont sur la carte
  pendant la fouille, et à relire quand l'équipe attend. L'écran suit le tour tout seul ; une icône
  « Relire l'écran » n'apparaît que si la connexion tombe. C'est le même écran que celui d'un
  élève connecté et que le bloc « Équipe active » de votre console. Le détail est dans le
  [guide du MJ](guide-du-mj.md).
- **Quand aucun tour n'est ouvert, la tablette propose « La veillée »** : les défis de la Trame de son
  peuple, et les trois défis ouverts aux deux peuples, pour l'équipe : aucune bourse n'y est touchée, et la réussite vaut pour chaque membre
  présent. Un élève connecté avec son compte les retrouve dans « Mon sac », pour lui seul.
- **La tablette d'équipe ne touche la bourse de personne.** Elle
  fait les gestes de l'équipe : lancer les dés, répondre, fouiller, lire et faire tenir une
  page, préparer un sort (le coût se partage tout seul entre les présents). **Le Marché, « Mon
  sac » et « pas moi » passent par le compte de chacun** — ou par vous (Olu le dit une fois
  sur la tablette) : aucun écran ne demande qui agit. Les gestes personnels (journal, badges, sorts réservés à un élève) restent eux
  aussi sur le compte de chacun.
- **Plusieurs appareils pour une même équipe** : deux tablettes, ou une tablette et les comptes
  des élèves, peuvent servir la même équipe. Un seul joue à la fois les gestes qui comptent :
  quand un appareil répond à une question, fouille, fait tenir une page ou prépare un sort, les
  autres affichent **« Lina répond… »** (le prénom seul ; « Une autre tablette… » pour une
  tablette) et attendent, une minute au plus — leur écran ne propose alors aucun geste. Si deux écrans jouent le même geste au même
  instant, un seul compte ; l'autre lit « L'équipe vient de jouer. Voici où vous en
  êtes. » et se met à jour. Rien n'est jamais retiré à l'équipe.
- **Un élève absent, ou mis en retrait, regarde** : s'il se connecte avec son compte pendant
  le tour, il voit tout et ne joue rien. Le tour clos, il rejoue.
- Le MJ voit les tablettes connectées, peut en déconnecter une, et **régénérer** le QR : l'ancien
  ne vaut alors plus rien et toutes les tablettes sont déconnectées. Recomposer les équipes les
  déconnecte aussi.
- Une tablette d'équipe ne remplace jamais une session ouverte avec un compte : sur un appareil
  où un élève est connecté, c'est son compte qui reste.

## Deux surfaces : « Tablettes » ou « Tableau »

Chaque partie se joue sur une **surface**, choisie dans les réglages « Tenir à deux » (pour toute la
plateforme) ou dans le profil de la partie (console, onglet « Jeu en direct ») :

- **« Tablettes (les équipes jouent en même temps) »** : chaque équipe joue sur sa tablette (ou sur les
  comptes de ses élèves), pendant la phase de jeu ;
- **« Tableau (une équipe à la fois, le prof porte les gestes) »** : seul le poste du prof joue, pour
  l'équipe active, dans le bloc « Équipe active » de « Jouer le tour » ; les tablettes disent « Le tour
  se joue au tableau. ». Le tour clos, la veillée est la même pour tous : chaque élève lit et tient les
  pages depuis son compte.

En cours de séance, « Tout au tableau » fait passer une partie jouée sur tablettes au tableau, et
« Rendre la main aux équipes » la rend. Le réglage livré propose « Tableau » ; la plateforme du lycée
propose « Tablettes ». Une très ancienne partie peut encore afficher une troisième valeur, grisée : il
suffit de choisir l'une des deux.

## La projection (vidéoprojecteur)

Pour une partie « Tenir à deux », le MJ génère depuis la console un **lien de projection** valable
la journée (douze heures). Ouvert sur le vidéoprojecteur, il montre sur un seul écran le tour, le
plateau, les équipes, le voile et les pages de la caravane — **en
lecture seule**, sans aucun geste de jeu, sans aucune bourse, sans le motif d'un retrait. Ses deux
seuls boutons changent l'affichage (« La page du jour » ou « À la prochaine séance », et « Voir le
plateau ») ; le détail est dans le [guide du MJ](guide-du-mj.md). Le lien s'éteint à la clôture
du chapitre ou quand le MJ le révoque : l'écran dit alors « Cette projection est fermée. ». Un
lien révoqué ne lit plus rien, ni la partie ni les contenus du jeu. Générer un **nouveau lien**
révoque l'ancien : l'écran qui l'affichait cesse **aussitôt** de suivre le tour (avant, il le
suivait encore jusqu'à une minute). Un lien arrivé au bout de ses douze heures cesse aussi de
suivre le tour, même si l'écran est resté ouvert.

Quand le MJ retire un élève d'une équipe puis l'y remet, l'écran de l'élève reprend le direct de
lui-même dans la minute, sans rechargement.

La musique du monde se joue **sur la projection seule** (jamais sur une tablette) : au premier
lancement sur un poste, touchez « Activer le son » ; ensuite, « Couper le son » et « Remettre le
son » restent au même endroit, et le poste garde votre choix. « Volumes » règle à part la musique,
les sons et, dans la forêt caducifoliée, « Nature » (les sons de la forêt). Les sons du tour (dés, page trouvée, oiseau) sonnent aussi en projection, et, plus bas,
sur la tablette de l'équipe concernée, qui n'entend que les siens.

L'intro s'ouvre **sans son** sur les appareils des élèves : la note de musique, en haut à gauche de
l'intro, l'allume. Elle garde son son sur un poste de projection où « Activer le son » a été
touché, et quand on ouvre sa page seule.

L'écran projeté **suit le tour tout seul** : ouverture, phase, jets, carnet — rien à recharger.
Le lien peut s'ouvrir **dans un autre onglet du poste du MJ** (poste unique relié au
vidéoprojecteur) : la projection ne vit que dans son onglet, le MJ reste connecté dans le sien
et ses gestes continuent de passer. Fermer l'onglet de projection suffit à la quitter.

De même, quand une session a expiré (ordinateur resté ouvert d'une séance à l'autre), l'écran
revient de lui-même à la **page de connexion** au lieu de rester sur une application vide.

## Pour aller plus loin

- Vue d'ensemble du jeu : [presentation.md](presentation.md)
- Pour mener la séance : [essentiel-mj.md](essentiel-mj.md), [deroule-partie.md](deroule-partie.md)
- Chapitres et progression : [chapitres-et-progression.md](chapitres-et-progression.md)
- Le plateau de jeu : [carte-du-royaume.md](carte-du-royaume.md)
