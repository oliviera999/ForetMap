# Statistiques, forum et suivi — ForetMap

> **Public de ce document : professeurs et administrateurs.**
> Il décrit ce que l'application fait aujourd'hui, sans jargon technique.
> Retour au sommaire : [../README.md](../README.md)

## À quoi ça sert

Suivre l'activité (statistiques, classement, audit), faire vivre les échanges (forum,
commentaires) et rester informé (notifications, temps réel).

## Les statistiques

- **Tableau de bord professeur** : pour chaque élève, le nombre de tâches par statut
  (en cours, faites, validées), la progression vers les paliers, et un panneau de
  lecture des carnets (articles enrichis, imports, export).
- **Classement** : un palmarès des élèves fondé sur les tâches validées — motivant en
  classe, à utiliser avec discernement.
- **Export tableur** : les données de suivi s'exportent en un clic (permission
  dédiée) pour les bulletins ou les bilans. Par sécurité, une cellule qui commencerait
  par `=`, `+`, `-` ou `@` (un prénom saisi « =… » par exemple) est précédée d'une
  apostrophe : le tableur l'affiche comme du texte au lieu de l'exécuter comme une
  formule. Cela vaut pour tous les exports CSV (statistiques, journal de sécurité,
  identifiants G&L).
- **Côté élève** : chacun voit sa propre progression. Le tableau de bord et le
  classement de tous les élèves demandent un droit de lecture des statistiques, qu'aucun
  profil élève ne possède : un élève ne les voit jamais. Le seul réglage est
  l'interrupteur du module **Statistiques**, qui l'éteint pour tout le monde, professeurs
  et export tableur compris.
- **Fiche « Mes statistiques » d'un compte hors groupe n3beur** (visiteur, membre du
  personnel, professeur, administrateur) : ni badge de palier, ni barre de progression,
  ni compteurs de tâches, ni « Activité récente » — ces rubriques n'ont pas de sens pour
  un compte qui ne fait pas de tâches. Sa fiche se limite au volet **Biodiversité &
  tutoriels** (espèces observées, observations, tutoriels lus), qui reste visible pour
  tout le monde. Dès qu'un compte rejoint un groupe conférant un palier n3beur, les
  rubriques de progression et de tâches réapparaissent.
- **Filtrage par groupe** : un professeur au périmètre limité ne voit que ses groupes.

## Le forum et les commentaires

- **Forum** : des fils de discussion avec messages, images et réactions emoji. Il peut
  être **cloisonné par groupe** (chaque classe son espace). Seuls les **visiteurs** n'y ont
  pas accès, et le module entier peut être désactivé.
- **Qui participe** : élèves, personnels (AED, vie scolaire, agents), profs de classe,
  n3boss et administrateurs — écrire, répondre et réagir. Le personnel et les profs de
  classe n'ont pas de carte de travail ni de tâches, mais ils ont la parole : ce sont eux
  qui voient le terrain au quotidien. Ouvrir un **nouveau sujet** suppose d'appartenir à au
  moins un groupe, puisque le forum est cloisonné par groupe : pensez à rattacher les
  personnels à un groupe (par exemple « Personnels ») si vous voulez qu'ils puissent lancer
  des discussions et pas seulement répondre.
- **Anti-flood** : il faut attendre **10 secondes** entre deux nouveaux sujets et
  **5 secondes** entre deux messages ; un envoi trop rapproché est refusé avec un message.
- **Messages non lus** : un **point rouge** s'allume sur l'onglet **Forum** dès qu'une autre
  personne publie un message (nouveau sujet ou réponse) que vous n'avez pas encore vu. Sur
  téléphone, quand le Forum est rangé dans le menu, le point apparaît aussi sur le bouton
  « Plus » ; côté professeur, il apparaît aussi sur le pôle **Suivi**. Ouvrir le forum
  éteint le point. Vos propres messages ne l'allument jamais, et la suppression d'un
  message ne le rallume pas. La toute première fois qu'un compte ouvre l'application sur
  un appareil, les messages déjà publiés comptent comme lus : pas de point « de
  bienvenue », comme pour les pastilles des sujets.

  > ⚠️ **Point d'attention** — La lecture est mémorisée **sur l'appareil** : un message lu
  > sur l'ordinateur de la salle peut encore apparaître comme non lu sur le téléphone.
  > Entre deux onglets (ou l'application installée et le navigateur) du même appareil, en
  > revanche, la lecture est partagée.

- **Non lus sujet par sujet** : dans la liste, une **pastille** devant le titre signale les
  sujets où quelqu'un d'autre a écrit depuis votre dernière lecture. **Choisir** le sujet
  l'éteint. Sur grand écran, le premier sujet de la liste s'affiche d'office à côté de la
  liste, mais il garde sa pastille tant qu'on ne l'a pas choisi : on voit ainsi d'un coup
  d'œil où se trouve la nouveauté. Répondre dans un sujet le marque aussi comme lu. Là
  aussi, la lecture est mémorisée sur l'appareil ; la toute première fois, tout ce qui est
  déjà visible compte comme lu (aucune pastille « de bienvenue »).
- **Sujets épinglés** : les professeurs peuvent **épingler** un sujet important (consignes,
  règles de la classe). Il reste en tête de liste, avec la mention « Épinglé », avant les
  sujets triés par dernier message. Le même bouton le « désépingle ».
- **Citer** : le bouton « Citer » sous un message recopie un extrait de ce message (avec le
  nom de son auteur) dans le champ de réponse ; on complète ensuite sa propre réponse.
- **Modifier son message** : l'auteur d'un message peut le **corriger** (« Modifier »,
  puis « Enregistrer »). Le message affiche alors « modifié le … ». Un professeur ne réécrit
  pas le message de quelqu'un d'autre : il peut seulement le supprimer. On ne modifie plus
  rien dans un sujet verrouillé. Un modérateur dont le profil est limité à ses groupes ne
  supprime que les messages des sujets de **ses** groupes (comme pour verrouiller ou
  épingler) ; l'auteur, lui, peut toujours supprimer ses propres messages.
- **Affichage** : sur ordinateur, la liste des sujets est à gauche et la discussion à droite.
  Sur téléphone ou tablette en portrait, on voit d'abord la **liste** ; toucher un sujet
  ouvre la **discussion** en plein écran, et le bouton « ← Tous les sujets » ramène à la liste.
  Le formulaire d'un **nouveau sujet** reste replié derrière le bouton « + Nouveau sujet ».
  Après une réponse, la discussion se place sur la page qui contient ce nouveau message. Un
  sujet **verrouillé** l'indique clairement à la place du formulaire de réponse.
- **Réactions** : les réactions déjà posées restent visibles sous chaque message ; un
  toucher sur l'une d'elles l'ajoute ou la retire, le bouton « + » ouvre la liste complète.
- **Signaler / supprimer** : « Signaler » ouvre un petit champ pour le motif (au moins trois
  caractères) ; on ne signale pas ses propres messages. Supprimer un message demande une
  confirmation ; le message est alors remplacé par « [message supprimé] » pour tout le monde.
- **Modération** : les messages peuvent être **signalés**. Les professeurs qui modèrent le
  forum voient un bouton **« Signalements (n) »** en haut de la liste des sujets : il ouvre
  les signalements à traiter de leurs groupes, avec le motif, un extrait du message, le
  sujet, l'auteur et la personne qui a signalé. Pour chacun : « Voir le sujet », « Supprimer
  le message », « Marquer comme traité » ou « Classer sans suite ». Supprimer un message
  signalé classe automatiquement ses signalements comme traités. Les professeurs peuvent
  aussi **verrouiller** un sujet (plus de réponses) et l'**épingler**.
- **Commentaires contextuels** : des commentaires attachés directement à une tâche, un
  projet, une zone, un repère, une fiche espèce ou un tutoriel — la discussion reste au
  plus près du travail concerné. Mêmes
  participants que le forum : tout le monde sauf les visiteurs. Depuis le **Plan des
  personnels**, le bouton « Signaler ou proposer » d'une fiche de lieu écrit dans ces mêmes
  commentaires, et le message ressort dans « Messages reçus sur les lieux ». À côté du
  titre de la section, même repliée, une **pastille chiffrée** résume la situation :
  - **rouge** avec le **nombre de commentaires non lus** (jamais ouverts, ou arrivés
    depuis la dernière consultation) ;
  - **verte** avec le **nombre total** de commentaires une fois tout lu ;
  - **aucune pastille** quand il n'y a pas encore de commentaire.

  Ouvrir la section marque les messages comme lus et la pastille repasse au vert.

  > ⚠️ **Points d'attention** — le suivi de lecture est propre à chaque appareil : un fil
  > lu sur l'ordinateur de la salle reste rouge sur le téléphone. Le nombre de non-lus est
  > déduit de l'écart avec le nombre de commentaires lors de la dernière lecture : si des
  > messages ont été supprimés entre-temps, il peut être sous-estimé (il vaut toujours au
  > moins 1 dès qu'il y a du nouveau). Au premier affichage après cette évolution, les fils
  > déjà lus mais modifiés depuis comptent tous leurs commentaires comme non lus, une seule
  > fois.

  > ⚠️ **Corrigé le 23 septembre 2026** — le point « non lus » ne s’allumait **jamais**, et
  > deux messages envoyés dans la même seconde pouvaient s’afficher dans le désordre. Le
  > nombre, lui, a toujours été juste. Au premier chargement suivant la correction, les fils
  > déjà lus paraîtront **une fois** non lus : les repères de lecture enregistrés par les
  > navigateurs ne valaient rien et sont repris de zéro.

- **Réglages** (Paramètres → Accueil & modules, section « Modules UI ») : en plus de
  l'interrupteur du forum, l'administrateur peut **désactiver les signalements** (forum et
  commentaires), **désactiver les commentaires contextuels**, et choisir la **liste des
  emojis** proposés pour les réactions.

## Notifications et temps réel

### La cloche de notifications

La **cloche** en haut de l'écran rassemble ce qui vous concerne **personnellement**. Chaque
notification est adressée à une personne précise, dit **de quoi il s'agit** (le titre de la
tâche, le nom du lieu, le sujet du forum, qui a agi, un extrait du message) et **un clic
ouvre exactement l'élément concerné**. Les événements critiques (tâche en retard, par
exemple) s'affichent aussi en bandeau, avec le même bouton d'accès.

Les notifications sont **conservées sur le serveur** : on les retrouve d'un appareil à
l'autre, et « lu » sur l'ordinateur vaut « lu » sur la tablette. Elles arrivent en direct
quand l'application est ouverte ; sinon, elles attendent la prochaine connexion. Elles
sont effacées automatiquement au bout de **60 jours**.

| Qui la reçoit                                    | Quand                                                                     | Ce qu'un clic ouvre                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Les personnes qui valident les tâches            | Un n3beur propose une tâche                                               | La tâche proposée                                              |
| Les référents de la tâche                        | Un n3beur s'inscrit à une tâche (avec le nombre de places occupées)       | La tâche                                                       |
| Les référents et les personnes qui valident      | Une tâche est marquée faite                                               | La tâche, dans la liste filtrée « Terminée (à valider) »       |
| Les inscrits                                     | Leur tâche est validée, ou renvoyée « à reprendre »                       | La tâche, mise en évidence dans la liste                       |
| Les élèves inscrits d'office                     | Un professeur les inscrit à une tâche                                     | La tâche                                                       |
| L'auteur d'une proposition                       | Sa proposition est acceptée ou non retenue                                | La tâche (si elle existe encore)                               |
| Les inscrits                                     | Leur tâche est supprimée                                                  | Rien : la tâche n'existe plus                                  |
| Les inscrits et les référents                    | Un commentaire est ajouté sur la tâche                                    | La tâche                                                       |
| Les personnes qui traitent les messages de lieux | Un message est déposé sur une zone ou un repère                           | La carte centrée sur le lieu, fenêtre ouverte sur ses messages |
| L'auteur d'un message de lieu                    | Son message est pris en compte, traité ou classé sans suite               | Le lieu et ses messages                                        |
| Les participants d'un sujet du forum             | Une nouvelle réponse y est publiée                                        | Le sujet, à la réponse en question                             |
| Les inscrits à une tâche en cours                | Chaque matin, la veille et le jour de l'échéance, puis une fois en retard | La tâche                                                       |

On ne reçoit jamais de notification pour **sa propre action**. Les rappels d'échéance ne
sont envoyés **qu'une fois** par tâche et par étape (demain, aujourd'hui, en retard) ; le
rappel « en retard » cesse une semaine après la date limite. Pas de rappel si l'élève a déjà
fait sa part, ni si le projet de la tâche est en attente ou clos.

Si l'élément a disparu entre-temps (tâche supprimée, lieu retiré), un message « introuvable »
s'affiche au lieu d'ouvrir une page vide.

### Les avis d'état

À côté des notifications, quelques **avis d'état** décrivent une situation en cours plutôt
qu'un événement. Ils passent tout seuls en « lu » dès que la situation disparaît :

- **Échéances de l'élève** : « Échéance proche » (à rendre aujourd'hui ou demain) et
  « Tâches en retard » (date limite dépassée). Ils se comptent en **jours de calendrier** :
  une tâche à rendre _aujourd'hui_ est annoncée comme proche, jamais comme en retard. S'il
  n'y a qu'une tâche, l'avis la nomme et l'ouvre ; s'il y en a plusieurs, il ouvre la liste
  filtrée (« En retard » ou vos tâches).
- **Tâches à valider** (professeur) : le nombre de tâches en attente ; le clic ouvre la liste
  filtrée « Terminée (à valider) ».
- **Serveur indisponible**, **connexion Google désactivée**, **modules désactivés**
  (administrateur, avec le nom des modules concernés et un accès direct aux réglages).

Dans le panneau, les préférences permettent de masquer une famille (Mes tâches, Messages,
Propositions, Validations, Échéances…).

Les avis d'état, ces préférences et les compteurs du panneau sont gardés **sur l'appareil, pour
chaque compte** (depuis décembre 2026) : sur une tablette partagée, l'élève suivant ne voit ni
les avis, ni les familles masquées de l'élève précédent. Sans compte connecté, rien n'est gardé.
Ceux enregistrés par une version antérieure (communs à tous les comptes d'un même rôle) ont été
effacés une fois, à la mise à jour : chacun retrouve les préférences par défaut.

### Les liens directs

Une tâche, un lieu ou un sujet du forum peut s'ouvrir par un **lien direct** (collé dans un
courriel ou l'ENT, par exemple). Si la personne n'est pas encore connectée, le lien est
retenu : il s'ouvre juste après la connexion.

Sur la fiche concernée, une **petite icône de lien** apparaît discrètement en bas (discussion
du forum, message, fiche d'une zone ou d'un repère, carte d'une tâche). Un clic **copie le
lien** dans le presse-papiers : plus besoin de le reconstruire à la main.

> ⚠️ **Points d'attention**
>
> - Les notifications de lieux et de propositions ne s'affichaient avant que **si la console
>   était ouverte** au moment de l'arrivée du message, et restaient propres à l'appareil.
>   Elles sont désormais conservées sur le serveur ; en revanche, les anciens avis locaux
>   (antérieurs à ce changement) ne sont pas repris.
> - La préférence « masquer une famille » reste **propre à l'appareil** : elle ne suit pas
>   d'un ordinateur à l'autre, contrairement à l'état lu / non lu.

### Le temps réel

- L'application se met à jour **en temps réel** : une tâche validée par le professeur
  apparaît chez l'élève sans recharger la page ; les listes d'élèves et de tâches
  restent synchrones entre les écrans ouverts. Une observation ajoutée ou retirée
  du carnet se voit aussi tout de suite chez les autres personnes connectées.
- **Présence en ligne (professeur)** : sur le classement, une pastille indique si
  l'élève est **en ligne**, **vu récemment** (quelques minutes) ou **hors ligne**.
  Seuls les profils autorisés à lire les statistiques voient ces pastilles — les
  élèves ne voient pas qui d'autre est connecté. L'administrateur peut couper cette
  fonction dans les modules du site.

## L'audit et la médiathèque

- **Journal d'audit** (sous-onglet **Historique** de l'écran Audit) : les actions sensibles
  (créations, suppressions, validations, prises de main sur un compte, changements de
  droits…) sont consignées avec leur auteur et leur date. Sa lecture est réservée aux profils
  disposant de la permission dédiée. Les **créations et modifications** de zones, plantes,
  repères, groupes, tutoriels, packs mascotte, questions QCM et liens du réseau trophique y
  figurent aussi.
  - **Gnomes & Licornes** : les gestes des MJ et des administrateurs du jeu y figurent au nom de
    leur compte enseignant, dans la catégorie « Gnomes & Licornes » — liens du réseau trophique,
    réglages du jeu (le nom du réglage, et sa valeur si c'est un interrupteur ou un nombre),
    introduction, textes d'aide et visites guidées, modération (signalement traité, sujet
    verrouillé ou épinglé, message ou commentaire d'un élève retiré, sans en recopier le texte).
  - **Chaque ligne se lit d'un coup d'œil** : ce qui s'est passé en clair (« Suppression
    tâche », « Attribution d'un profil »…), **le nom de la personne** et son type de compte,
    **ce qui a été touché** (nom de la tâche, de la zone, du compte…), l'heure et la
    catégorie. Les lignes sont regroupées par jour (« Aujourd'hui », « Hier »…). Un clic sur
    une ligne déplie tout le détail : date complète, résultat et motif d'un refus, compte
    contrôlé pendant un « voir comme », action faite **via le connecteur Claude**,
    identifiants, données techniques — et un bouton pour ouvrir la fiche de la personne.
  - **Principaux / Vue étendue** : par défaut, seuls les **événements principaux** s'affichent
    — la routine (connexions réussies, inscriptions aux tâches, réactions, réordonnancements,
    petites retouches de contenu…) est masquée. **Un échec apparaît toujours**, même en vue
    principale (une connexion refusée n'est pas de la routine). La **vue étendue** montre tout,
    avec le code technique de chaque action.
  - **Filtres** : période (raccourcis Aujourd'hui / 7 jours / 30 jours / 3 mois / 1 an, ou
    dates libres, un an au plus), **catégorie** (connexions, droits et sécurité, comptes et
    groupes, tâches, contenus, forum, paramètres, connecteur Claude, Gnomes & Licornes),
    **résultat** (réussis / échecs), **utilisateur** (recherche par nom, prénom ou pseudo) et
    recherche libre dans le détail. La liste se charge par 50, avec « Afficher plus ».
- **Journal de sécurité (administrateurs)** : sous-onglet **Sécurité** dans Audit, réservé aux
  administrateurs. Il reprend les mêmes événements, **connexions comprises** (réussies et
  refusées, avec le motif traduit : « Mot de passe incorrect », « Compte introuvable »,
  « Trop de tentatives »…), celles du personnel dans Gnomes & Licornes aussi, avec l'**adresse IP** et le **navigateur** utilisés (résumé du
  type « Chrome · Windows », en-tête complet dans le détail). Au-delà de **6 mois**, l'adresse
  IP est raccourcie et le navigateur effacé ; au-delà d'un an, l'événement est supprimé — par
  la purge mensuelle, que l'hébergeur doit avoir installée. Mêmes filtres que l'historique,
  plus l'**adresse IP** et le code d'action, et un export tableur ou JSON pour un incident
  (l'export reprend les filtres affichés et ajoute le nom de l'auteur, le libellé de l'action
  et le nom de la cible). L'identifiant tapé lors d'une connexion refusée n'est
  volontairement **pas** conservé (un mot de passe saisi par erreur dans ce champ serait
  lisible). La déconnexion d'un compte **n'efface pas** cet historique : on peut toujours
  remonter jusqu'à l'auteur via son compte, puis croiser l'IP et le navigateur.
- **Activité par utilisateur** : sous-onglet **Utilisateurs** dans Audit. Il répond à « qui a
  fait quoi ? » : la liste des comptes actifs sur la période, avec pour chacun le nombre
  d'actions, d'actions principales et d'échecs, la dernière activité, la dernière connexion
  et ses trois actions les plus fréquentes. Tri par activité récente, par volume ou par
  nombre d'échecs ; filtres par type de compte, catégorie, résultat et nom. Un clic ouvre la
  **fiche du compte** : chiffres de la période, répartition par catégorie, actions les plus
  fréquentes, **adresses IP et appareils utilisés** (administrateurs) et, en dessous, le
  journal complet de ses actions — ou, au choix, des **actions qui le concernent** (faites
  par quelqu'un d'autre sur ce compte : changement de droits, prise de contrôle…). Pour un
  administrateur, les chiffres incluent les connexions ; pour les autres profils autorisés, ils
  portent sur les actions de l'historique seulement, sans IP.
- **Suivi utilisateurs (administrateur)** : dans les paramètres d’administration,
  un panneau dédié montre (1) qui est **en ligne** ou **vu récemment** (sans surcharger
  le serveur : pas de battement de cœur permanent), (2) le **passage** dans les
  applications du lycée — compteurs anonymes pour tout le monde, et pour les comptes
  connectés quels produits ont été touchés —, (3) un **journal d’activité léger**
  (connexions, débuts de session) distinct de l’audit sensible, conservé moins longtemps.
  Les visiteurs sans compte n’apparaissent que dans les compteurs anonymes.
- **Médiathèque** : une bibliothèque d'images (et de pistes audio ou vidéo)
  réutilisables pour illustrer les contenus, gérée par les professeurs.
- **Informations cachées des photos** : toute image déposée (médiathèque, photos jointes,
  packs mascotte du jeu…) est débarrassée de ses informations cachées — **position GPS**,
  date, modèle du téléphone. Une image que le serveur ne parvient pas à nettoyer est
  **refusée** avec le message « Image illisible ou non nettoyable » : la réenregistrer
  (capture d'écran, export JPEG) puis la déposer à nouveau. Les **vidéos et sons**, eux,
  ne sont **pas** nettoyés : une vidéo filmée au téléphone peut contenir le lieu du
  tournage — la déposer depuis un logiciel qui retire ces informations, ou éviter de
  filmer des élèves identifiables.
- **Importer depuis un téléphone** : deux boutons, « 📁 Importer » (galerie ou
  gestionnaire de fichiers) et « 📸 Prendre une photo ». Les photos volumineuses sont
  automatiquement allégées avant l'envoi ; un fichier refusé est signalé **par son nom**
  et n'interrompt pas l'import des autres.
- **Formats acceptés** : images JPEG, PNG, WebP, GIF, SVG ; audio MP3, WAV, OGG, M4A ;
  vidéo MP4, WebM, MOV. Taille maximale : **8 Mo par image** ; **15 Mo** par son ou
  vidéo.
- **Photos jointes à un message** (forum, commentaires) : jusqu'à **trois** par message, et
  **8 Mo par photo**. Au-delà, l'envoi est refusé avec un message qui le dit — les photos
  jointes sont elles aussi **allégées automatiquement** avant l'envoi, si bien que la limite
  n'est en pratique jamais atteinte depuis un téléphone. Un fichier qui n'est pas une vraie
  image (même renommé en « .jpg ») est refusé. Cette borne protège le serveur : quelques envois très lourds simultanés
  suffisaient à le faire redémarrer, ce qui coupait le site pour tout le monde.

## ⚠️ Points d'attention

> ⚠️ **Point d'attention** — Les photos **HEIC / HEIF** (réglage « haute efficacité » de
> certains appareils Android et iPhone) ne sont pas lisibles par les navigateurs :
> l'import les refuse en expliquant le réglage à changer (Appareil photo → Format des
> photos → **JPEG** ou « Compatibilité maximale »). Les photos jointes à un message sont
> désormais traitées de la même façon : un message explicite au lieu d'un refus silencieux.

> ⚠️ **Point d'attention** — Le classement est calculé sur les tâches **validées** :
> un professeur qui tarde à valider fausse involontairement le palmarès (et retarde
> les promotions de palier). Un passage régulier sur la file « à valider » est le
> meilleur entretien du système.

> ⚠️ **Point d'attention** — Le cloisonnement du forum par groupe suppose des groupes
> bien tenus : un élève sans groupe voit l'espace commun. Vérifier la composition des
> groupes en début d'année.

## Pour aller plus loin

[Présentation générale](presentation.md) · [Comptes, rôles et groupes](comptes-roles-et-groupes.md) · [Tâches, tutoriels et validation](taches-tutoriels-et-validation.md) · [Sommaire](../README.md)
