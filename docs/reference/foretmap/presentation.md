# ForetMap — Présentation générale

> **Public de ce document : professeurs et administrateurs.**
> Il décrit ce que l'application fait aujourd'hui, sans jargon technique.
> Retour au sommaire : [../README.md](../README.md)

## À quoi sert ForetMap ?

**ForetMap** est l'application de gestion de la **forêt comestible du Lycée Lyautey**
(jardin pédagogique). Elle permet de :

- **visualiser le jardin** sur une carte interactive, découpée en zones (potager,
  compostage, ruches, mare…) ;
- **documenter les plantes** dans un catalogue de fiches très complètes ;
- **organiser l'entretien** : des tâches que les élèves prennent en charge, réalisent
  avec preuve à l'appui, et que les professeurs valident ;
- **suivre la progression** des élèves (statistiques, paliers, classement) ;
- **accueillir le public** grâce à un mode Visite éditorial, animé par des mascottes ;
- **apprendre** via des modules pédagogiques : quiz, glossaire, réseau trophique,
  tutoriels, carnet d'observation.

## Qui utilise l'application ? Les rôles

Les droits de chacun découlent de son **rôle**, attribué à la connexion (les rôles et
leurs permissions sont configurables par les administrateurs) :

| Rôle                    | Qui c'est                                       | Ce qu'il peut faire                                                                                                                                                               |
| ----------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Visiteur**            | Compte non promu (classe sans tâches, passage…) | Essentiellement la Visite et la Biodiversité — pas d'accès à la carte de travail ni aux tâches                                                                                    |
| **Personnel**           | Staff non enseignant (AED, vie scolaire…)       | Même parcours que le visiteur — Visite et Biodiversité seulement                                                                                                                  |
| **n3beur novice** 🪨    | Un élève débutant (0 tâche validée)             | Consulter la carte, prendre des tâches, les marquer faites, observer des espèces, tenir son carnet, participer au forum et aux quiz                                               |
| **n3beur avancé** 🌿    | Un élève avec 5 tâches validées                 | Comme le novice, et en plus **proposer** ses propres idées de tâches au professeur                                                                                                |
| **n3beur chevronné** 🏆 | Un élève avec 10 tâches validées                | Comme l'avancé                                                                                                                                                                    |
| **Prof de classe**      | Enseignant tuteur d'une ou plusieurs classes    | Gérer les élèves **de ses groupes** seulement — pas les tâches ni le jardin                                                                                                       |
| **n3boss**              | Animateur / responsable pédagogique forêt       | Gestion pédagogique large : zones, plantes, tâches et validation, visite, quiz, élèves, stats, **carnet personnel** — **ce n'est pas** l'administrateur                           |
| **Administrateur**      | Compte aux pleins pouvoirs établissement        | Tout le n3boss (y compris carnet personnel), plus les réglages, les rôles, l'audit — et la possibilité de prévisualiser l'application telle que la voit un élève ou un professeur |

Les paliers « n3beur » montent **automatiquement** avec le nombre de tâches validées ;
une fenêtre de félicitations s'affiche à chaque promotion. Le vocabulaire
« n3beur / n3boss » est celui de l'établissement ; les **noms affichés des profils**
(y compris ces libellés) se règlent dans **Paramètres → Profils & utilisateurs**.

Deux métiers d'enseignant coexistent : le **n3boss** pilote la forêt et les tâches
(vue globale des élèves) ; le **prof de classe** suit sa classe avec la **même
interface** qu’un visiteur connecté (Visite, Biodiversité, apprentissages), plus
la liste et les statistiques de **ses** élèves. Détail :
[Comptes, rôles et groupes](comptes-roles-et-groupes.md).

**Connexion** : un seul écran pour tout le monde (identifiant — e-mail ou pseudo — et
mot de passe, ou compte Google). L'inscription des élèves se fait en autonomie
(prénom, nom, mot de passe) et peut être désactivée par un administrateur. La
**connexion Google** ne crée un compte que si un administrateur l'a explicitement
autorisé dans les réglages (désactivé par défaut) : sinon Google ne connecte que
les comptes déjà présents. Un compte **enseignant** (prof de classe, n3boss…)
doit toujours être créé avant ; Google ne le crée jamais, et un message explique
les causes en cas d'échec. Une procédure « mot de passe oublié » par e-mail existe,
et un administrateur peut temporairement prendre la main sur un compte pour aider
son propriétaire.

**Rejoindre sa classe** : à l'inscription, l'élève peut saisir le **code de classe**
fourni par son professeur — son compte rejoint alors directement le groupe et reçoit
le rôle d'élève (un code erroné est refusé, pour corriger la faute de frappe). Sans
code, le compte reste « visiteur » : un bandeau lui explique qu'un professeur doit le
rattacher, et le professeur voit la liste des **comptes en attente** dans la gestion
des groupes, avec un rattachement en un clic. Chaque groupe génère son code dans son
panneau de réglages (régénérable à tout moment, l'ancien code devenant invalide).

À la **rentrée**, l'administrateur peut aussi peupler les groupes-classes (et les classes
de jeu pour les sixièmes) depuis les **cohortes Moodle**, sans ressaisir les élèves — voir
[La rentrée avec Moodle](rentree-moodle.md).

## Le tour des fonctionnalités

### La carte et les zones

Le cœur de l'application : un ou plusieurs **plans** du jardin (avec image de fond, et
géolocalisation optionnelle), découpés en **zones** de toutes formes. Chaque zone porte
ses espèces (êtres vivants choisis dans le catalogue), ses catégories, sa description et
ses photos. Des **repères** ponctuels (avec emoji, note, photos, espèces) complètent les
zones.

- **L'élève** consulte : il ouvre une zone ou un repère et découvre sa fiche, ses
  photos et les tâches qui s'y rattachent.
- **Le professeur** édite tout : dessin des zones, repères, espèces, photos.

### La biodiversité (le catalogue de plantes)

Des fiches plantes très détaillées : noms (usuel, scientifique), famille, habitat,
cycle de vie, comestibilité, rôle dans l'écosystème, besoins (température, sol),
photos (plante, feuille, fleur, fruit…), conseils de plantation, sources.

- **L'élève** explore le catalogue avec des filtres et peut marquer des espèces comme
  **observées** dans le jardin. Il peut aussi **signaler une observation** de terrain
  (espèce, lieu, date, photo) depuis une fiche espèce ou un lieu de la carte : un professeur
  la vérifie, et une observation validée fait apparaître l'espèce « **Confirmée sur le
  site** ».
- **Le professeur** crée et enrichit les fiches, avec deux aides précieuses : le
  **pré-remplissage automatique** (l'application va chercher les informations dans des
  bases naturalistes de référence) et l'**identification par photo** (on photographie
  la plante, l'application propose l'espèce). Un import en masse existe aussi.

- **La densité des outils biodiversité suit le niveau de l'élève** : affichage Collège,
  Lycée ou Université, déduit du niveau de sa classe ou de la séance en cours ; la visite
  invitée est toujours en Collège — détail dans
  [Niveaux pédagogiques biodiversité](niveaux-pedagogiques-biodiversite.md).

### Les tâches et leur validation

Le moteur pédagogique de l'application :

1. Le professeur crée des **tâches** (souvent regroupées en **projets**) : arroser,
   désherber, pailler… Chaque tâche indique sa zone, son niveau de danger, de
   difficulté et d'importance, le nombre d'élèves requis, ses échéances, ses tutoriels
   et son professeur référent.
2. **L'élève se positionne lui-même** sur une tâche disponible (il peut aussi se
   retirer tant que la tâche n'est ni terminée ni validée, et, à partir du palier
   « avancé », **proposer** ses propres idées de tâches au professeur).
3. Une fois le travail fait, l'élève le **marque comme réalisé**, avec un commentaire
   et une photo en guise de preuve.
4. Le professeur **valide** (ou pas). Chaque validation fait progresser l'élève vers
   le palier suivant.

Le professeur peut aussi affecter un groupe entier à une tâche, importer des tâches en
masse, et programmer des **tâches récurrentes** (générées automatiquement les jours ouvrés scolaires).

### Les modules pédagogiques

- **Quiz** : questions à choix multiples, administrées par le professeur.
- **Glossaire** : le vocabulaire du jardin, relié aux plantes et aux quiz.
- **Réseau trophique** : un graphe interactif « qui mange qui / qui aide qui » entre
  les espèces du jardin, édité par le professeur.
- **Tutoriels** : fiches pratiques (arrosage, compostage…) liées aux tâches et zones,
  avec accusé de lecture par l'élève.
- **Carnet d'observation** : journal personnel (articles texte/photos, imports d’espèces,
  glossaire et tutoriels appris) pour **tout compte connecté** ; consultable par les
  professeurs selon leur périmètre. Les illustrations d'un article — photos jointes comme
  images insérées dans le texte — s'affichent dans toutes les vues de lecture (carte, livre,
  fenêtre de lecture) ; elles restent privées et ne sont visibles que des personnes autorisées
  à lire le carnet. Une image insérée dans le texte n'est montrée qu'une fois (les vignettes
  sous le texte ne reprennent que les illustrations absentes du texte). Un article s'écrit
  sans bouton « Publier » : il s'enregistre tout seul pendant la frappe, et « Terminer »
  affiche aussitôt le titre et le texte qui viennent d'être écrits.

### La Visite (le mode grand public)

Un parcours de découverte du jardin, distinct de la carte de travail : zones et repères
de visite avec textes soignés, médias et tutoriels associés. L'application retient ce
que chaque visiteur a déjà vu. Des **mascottes animées** accompagnent la visite
(personnages qui se déplacent au clic sur la carte et dialoguent) ; les professeurs
les créent dans un studio dédié (« packs mascotte »). Le suivi de la position GPS
existe, lui, sur la carte de travail des élèves.

### La vie sociale et le suivi

- **Forum** : fils de discussion avec réactions, images, signalements et modération ;
  il peut être cloisonné par groupe. Des **commentaires contextuels** peuvent aussi
  être attachés à une tâche, un projet, une zone, un repère, une fiche espèce ou un
  tutoriel.
- **Statistiques** (professeur) : tableau de bord par élève et par statut de tâche,
  classement, progression, export tableur. Le seul réglage est l'interrupteur du module ;
  tableau de bord et classement demandent un droit de lecture des statistiques, qu'aucun
  profil élève ne possède.
- **Notifications**, **visite guidée** de prise en main et **panneau d'aide** : l'écran
  se met à jour en temps réel (une validation, une observation, un message forum
  apparaissent sans recharger). Si la connexion live est coupée, les listes se
  rattrapent d'elles-mêmes en une à deux minutes. Chaque notification est adressée à une
  personne, nomme précisément la tâche, le lieu ou le sujet concerné et **l'ouvre d'un
  clic** (tâche mise en évidence, carte centrée sur le lieu avec ses messages, réponse du
  forum) ; elle suit d'un appareil à l'autre. Une tâche, un lieu ou un sujet peut aussi
  être partagé par **lien direct**.
- Dans la **visite guidée**, le texte de chaque étape s'affiche **progressivement**, à la
  manière d'un dialogue de jeu, dans une bulle encadrée. Un **clic sur la bulle** — ou une
  première pression sur `Entrée` / `→` — affiche tout le texte immédiatement ; la pression
  suivante passe à l'étape suivante. Les boutons « Suivant », « Précédent » et « Passer »,
  ainsi que la touche `Échap`, restent utilisables à tout moment sans attendre la fin du
  texte. Pour les personnes ayant activé la **réduction des animations** dans leur système,
  le texte s'affiche d'emblée en entier.
- Ces bulles peuvent porter le **nom d'un narrateur** (par défaut « OLU »), affiché au-dessus du
  texte. Un réglage d'administration permet de changer ce nom, de le retirer, ou d'**éteindre
  complètement le narrateur** sans intervention technique. Ce même réglage gère les
  **portraits du personnage par expression** (import/choix d'une image par expression, voir
  [visite-et-mascottes.md](visite-et-mascottes.md)) ; tant qu'aucun n'est fourni, l'application
  se rabat sur une silhouette dessinée — il n'y a jamais d'emplacement vide.

### L'administration

Réservée aux professeurs/administrateurs : gestion des **utilisateurs et des rôles**
(création et import d'élèves, permissions configurables), des **groupes** (classes,
équipes, clubs — avec sous-groupes, responsables et périmètre), des **réglages**
(activation/désactivation de modules : forum, tutoriels, observations, visite,
stats…), d'une **médiathèque** d'images réutilisables, et d'un **journal d'audit** des
actions sensibles.

Les outils pédagogiques les plus récents sont aussi des **modules activables**, réglés dans
**Paramètres → Accueil & modules** (section « Modules UI »). Ils sont **tous allumés par
défaut**. Éteindre un module l'éteint **pour les élèves** : son onglet disparaît de leur écran
et ses fonctions leur sont fermées. Les professeurs qui gèrent ce module **gardent leur
onglet** pour continuer à préparer ; un bandeau les prévient : « module désactivé pour les
élèves — vous pouvez continuer à préparer ; rien n'est visible côté élève tant qu'il reste
éteint ». Rien n'est effacé : le rallumer rend tout visible tel quel.

- **Clés d'identification** — les élèves ne voient plus l'onglet « Clés ». Les professeurs
  qui gèrent les clés continuent de les écrire et de les modifier.
- **Individus suivis** — les élèves ne voient plus l'onglet « Individus » et ne peuvent plus
  saisir de mesures. Les professeurs qui gèrent les arbres suivis continuent. Même allumé,
  l'onglet reste masqué au niveau Collège : il faut les deux.
- **Séances pédagogiques** — les élèves ne voient plus l'onglet « Séances » ni le bouton
  « Lancer la séance » des tâches, et un lien direct ou un QR code de séance ne s'ouvre plus
  pour eux ; une séance en cours est mise en pause. Les professeurs qui gèrent la biodiversité
  continuent de créer, régler, suivre et même lancer des séances pour les essayer ; le choix
  d'une séance liée reste proposé dans le formulaire de tâche, avec un avertissement. Les liens
  entre tâches et séances sont conservés.
- **Visite** — la Visite se ferme aux élèves et aux visiteurs : plus d'onglet, plus de « Découvrir
  le lieu » à l'accueil, plus de contenu servi. Les professeurs qui la gèrent continuent de la
  préparer.
- **Tutoriels** — les fiches ne s'ouvrent plus pour les élèves, même par un lien direct. Les
  tâches et les projets ne les montrent plus, et une tâche se termine sans les avoir lues. Les
  professeurs qui gèrent les tutoriels continuent de les écrire.
- **Statistiques** — éteintes pour tout le monde, professeurs compris : ni tableau de bord, ni
  export.
- **Récompenses** — les élèves ne voient plus aucun badge (« Mes badges », fenêtre de fin de
  séance) et n'en sont pas avertis. Mais les badges mérités **continuent d'être comptés** :
  au rallumage, chaque élève retrouve tous ses badges, y compris ceux gagnés pendant la coupure
  (jamais en double). Les séances, elles, fonctionnent normalement ; le professeur voit un
  bandeau qui le rappelle dans l'onglet « Séances ».
- **Observations d'espèces** — les élèves ne voient plus les boutons « Signaler une
  observation » et « Mes observations » (fiches espèces, zones et repères). Les professeurs
  qui valident les observations gardent l'encadré « Observations à valider », avec un bandeau
  qui le rappelle, et peuvent finir d'examiner ce qui a été envoyé. Les observations déjà
  validées restent : l'espèce reste « Confirmée sur le site ».

## Comment l'écran s'organise

- **L'élève** navigue par une barre en bas d'écran, organisée comme celle du professeur
  en **quatre pôles** :
  - **Terrain** — Carte, Tâches (et, sur grand écran, « Cartes & tâches »), Visite ;
  - **Vivant** — Biodiversité, Clés, Réseau, Groupes, Individus ;
  - **Apprendre** — Quiz, Glossaire, Séances, Tuto, Fresque ;
  - **Moi** — Carnet, Forum, Stats, Classe, À propos.

  Sur grand écran, la barre montre les quatre pôles puis les onglets du pôle en cours ;
  cliquer un pôle ouvre son premier onglet, et le pôle suit l'onglet ouvert. Chaque onglet
  a sa propre icône (Groupes et Individus ne partagent plus celle de Biodiversité). Sur
  téléphone, les raccourcis principaux (Carte, Tâches, Biodiversité, Visite — ou Quiz si
  la Visite est désactivée) restent visibles ; le bouton **Plus** ouvre tous les onglets,
  rangés sous les noms des quatre pôles. Un pôle dont aucun onglet n'est disponible
  n'apparaît pas. L'application fonctionne très bien sur téléphone et peut s'installer
  comme une appli.

- **Le professeur** navigue par une barre en haut, organisée en **trois pôles** qui
  déploient chacun leur rangée d'onglets :
  - **Contenus** — Carte & Zones, Biodiversité, Quiz, Glossaire, Réseau trophique,
    Groupes emboîtés, Clés d'identification, Séances, Tuto, Visite, Packs mascotte,
    Médiathèque ;
  - **Suivi** — Individus, Tâches, Stats, Carnet, Forum, Audit (le nombre de tâches
    « à valider » s'affiche en pastille sur le pôle et sur l'onglet) ;
  - **Administration** — Profils & utilisateurs, Paramètres, À propos.

  Dans **Paramètres**, une **barre de recherche** en tête de page filtre tous les
  réglages d’un coup (libellé, identifiant technique, portée) et propose des raccourcis
  « Aller à » vers les sections thématiques (Plan, Visite, Moodle…). Tant qu’une
  recherche est active, les résultats s’affichent à la place des sous-onglets ; les
  sections trouvées s’ouvrent d’elles-mêmes. La console reste découpée en sous-onglets
  hors recherche : Accueil & modules, Pédagogie, Cartographie (cartes, zones &
  repères, catégories, parcours, messages), Plan Lyautey, Identité visuelle, Visite,
  Intégrations (Moodle), Aide & découverte, Usage & exploitation. Un professeur avec
  seulement la gestion des zones y voit la Cartographie ; un délégué « visites
  guidées » n’y voit que l’aide dédiée.

  Cliquer un pôle ouvre son premier onglet ; les onglets et les pôles portent des
  icônes uniformes (fini les emojis d'interface, réservés désormais au contenu :
  zones, plantes, repères…). Sur petit écran, les onglets du pôle s'ouvrent dans
  un menu bas (feuille) pour laisser de la place à la carte.

- **Le visiteur** voit une version réduite : Visite, Biodiversité et Quiz en
  raccourcis, le reste via **Plus**.

> ℹ️ **Navigation** — Les onglets sont stables : Tâches et Tuto sont toujours séparés.
> Deux variations légitimes subsistent : sur grand écran, une vue « Cartes & tâches »
> (pôle Contenus) affiche la carte et les tâches côte à côte ; et un onglet disparaît
> si son module est désactivé dans les réglages. Sur grand écran, élève et professeur
> passent par leurs pôles ; sur téléphone, l'élève passe par **Plus** pour les onglets
> secondaires, et le professeur ouvre les onglets d'un pôle dans un menu bas.
>
> Le bouton **Retour** du navigateur ou du téléphone suit la navigation dans l'app :
> il ferme d'abord ce qui est ouvert par-dessus l'écran — fenêtre, fiche, menu bas,
> bulle de glossaire, quiz, visionneuse photo, panneau d'aide ou de notifications — en
> commençant par le plus récent (une photo agrandie depuis une fiche se ferme avant la
> fiche). Ensuite il revient à l'onglet précédent, et seulement après quitte
> l'application. Dans la Visite, il referme aussi la fiche du lieu sélectionné.
>
> ⚠️ Exception volontaire : les formulaires de **création / modification de tâche** et de
> **déclaration de tâche réalisée** ne se ferment pas avec Retour. Sur téléphone, revenir
> de l'appareil photo ou de la galerie produit le même signal qu'un appui sur Retour : le
> formulaire se serait refermé en perdant la photo et la saisie. Ils se ferment par leur
> croix ou leur bouton « Annuler ».
>
> Les demandes de confirmation et de saisie (« Supprimer… ? », titre d'un élément…)
> s'affichent désormais dans des fenêtres au thème de l'application, non bloquantes —
> plus de boîtes grises du navigateur ; les messages d'erreur passent par des
> notifications furtives en bas d'écran. Une fenêtre qui se ferme s'efface en douceur, sauf
> si l'appareil demande moins de mouvement ; on peut toucher la suite tout de suite.
>
> Les grands écrans d'administration (Paramètres, fiche plante détaillée) se replient
> en **sections dépliables** : chacun retrouve l'écran tel qu'il l'a laissé (l'état
> ouvert/fermé est mémorisé sur l'appareil), et une recherche active déplie
> automatiquement les sections contenant des résultats.

### Les champs et les onglets se ressemblent partout

Jusqu'ici, la même liste déroulante pouvait prendre **six apparences différentes** selon
l'écran, et certains champs de l'administration — réglages de validation des lectures,
rattachement des questions, catalogue de QCM, glossaire, réseau trophique, studio
mascotte — sortaient carrément avec le menu déroulant **du système d'exploitation**. Le
même écran ne se présentait donc pas pareil sur un iPhone, sur une tablette Android et
sur un ordinateur de la salle informatique.

Désormais :

- **Une seule apparence de champ** — bordure vert menthe, coins arrondis, fond crème,
  anneau vert au moment de la saisie. Les listes déroulantes portent toutes le même
  **chevron dessiné par l'application** : le champ fermé est identique sur tous les
  appareils. Le menu qui s'ouvre au clic, lui, reste celui du système — c'est voulu, il
  est plus simple à manipuler au doigt et mieux servi par les lecteurs d'écran.
- **Tous les champs font au moins 44 pixels de haut**, la taille d'une cible tactile
  confortable. Les champs laissés au rendu du système tombaient à une vingtaine de pixels.
- **Une seule barre de sous-onglets.** La barre du haut reste celle de la navigation
  principale ; à l'intérieur d'un écran, les sous-sections (Paramètres, Profils &
  utilisateurs, Audit, studio mascotte, rattachement des questions, connexion /
  inscription) emploient toutes la même barre, un cran plus fine. On voit ainsi d'un coup
  d'œil ce qui est un onglet principal et ce qui est une sous-section.
- **Les messages d'erreur des formulaires sont en rouge** — notamment celui de
  l'enregistrement automatique de la fiche espèce et de l'éditeur de tutoriel, qui
  s'affichait dans la même encre que le reste du texte et passait inaperçu.
- **Les libellés de champ ne sont plus en CAPITALES.** Ils s'écrivent en minuscules, en
  demi-gras : c'est plus facile à lire, en particulier pour un élève dyslexique. Les textes
  eux-mêmes n'ont pas changé.
- **Les encadrés blancs existent.** Plusieurs écrans — catalogue de QCM, réseau trophique,
  rattachement des questions, réglages de validation des lectures, stats, carnet — croyaient
  poser un encadré et affichaient en réalité un bloc transparent. Ils ont maintenant tous la
  même carte : fond blanc, coins arrondis, ombre légère.
- **Les tableaux se ressemblent.** Celui des stats et la fiche d'un pack de mascotte
  s'affichaient sans marges ni traits de séparation, au rendu brut du navigateur. Tous les
  tableaux partagent désormais la même présentation, et un tableau trop large défile sur
  lui-même au lieu d'élargir la page — utile sur téléphone.
- **Les quatre applications partagent la même base.** ForetMap, Gnomes & Licornes, le Plan
  Lyautey et le plan des personnels emploient les mêmes règles de champs et d'encadrés,
  chacune avec ses couleurs (forêt, médiévale, marine). Un écran nouveau part donc de la
  bonne apparence au lieu d'être à réhabiller après coup.
- **Tous les encadrés se ressemblent**, y compris les plus anciens : la fiche « À propos »,
  les tuiles de statistiques, le panneau de notifications et celui du forum. Chacun garde ce
  qui lui est propre — le liseré vert de la fiche, l'ombre plus marquée du panneau qui flotte
  au-dessus de l'écran — mais plus rien ne diffère par accident.
- **Les longs tableaux sont plus faciles à suivre** : une ligne sur deux est légèrement
  teintée, et la ligne survolée ressort. C'était le cas dans Gnomes & Licornes seulement ;
  c'est désormais disponible partout.
- **Une seule couleur par type de message.** Quatre rouges différents servaient à dire
  « erreur » selon l'écran, trois verts à dire « enregistré ». Il n'en reste qu'un de chaque.
  Les pastilles et les aplats colorés gardent leurs teintes vives, qui doivent rester
  franches.

### Écrire un texte : la mise en forme à la demande

Les zones de texte longues (description d'une tâche, d'une zone, d'un tutoriel, compte
rendu, message du forum, commentaire…) se présentent comme une **simple zone de saisie**,
avec un petit bouton **« Aa Mise en forme »** au-dessus, à droite. La plupart des textes
n'ont besoin d'aucune mise en forme : l'écran reste donc léger.

- **Un clic sur « Aa Mise en forme »** déplie la barre d'outils, avec des boutons écrits en
  toutes lettres : **Gras**, **Italique**, **Titre**, **Liste**, **Lien**, puis deux flèches
  **Annuler** et **Rétablir**. Le bouton **« Plus… »** donne accès aux outils plus rares :
  petit titre, liste numérotée (1-2-3), encadré, ligne de séparation.
- La barre **s'ouvre toute seule** quand le texte contient déjà de la mise en forme (un
  titre, une liste, un mot en gras…). Si on la referme, elle reste fermée.
- **Les boutons s'allument** quand le curseur est dans un passage déjà mis en forme : on
  voit tout de suite qu'un mot est en gras ou qu'une ligne est un titre. Un second clic
  retire la mise en forme.
- **Ajouter un lien** : sélectionner le texte, cliquer sur « Lien », puis coller ou taper
  l'adresse. Un petit panneau propose deux champs, le texte affiché et l'adresse. Sans
  sélection, le texte tapé dans le premier champ est ajouté avec son lien. Une adresse
  tapée sans « https:// » (par exemple www.exemple.fr) est complétée toute seule. Le bouton
  **« Enlever le lien »** n'apparaît que lorsque le curseur est sur un lien.
- **Retour à la ligne** : la touche **Entrée** commence un nouveau paragraphe (avec un
  petit espace) ; **Maj + Entrée** passe simplement à la ligne suivante, sans espace. Les
  deux sont conservés à l'enregistrement et au réaffichage.
- Une phrase d'aide rappelle le fonctionnement sous la zone, seulement quand la barre est
  ouverte. Les raccourcis clavier sont indiqués au survol des boutons (Ctrl+B pour le gras,
  Ctrl+I pour l'italique, Ctrl+K pour un lien, Ctrl+Z pour annuler ; Cmd sur Mac).

> ⚠️ **Points d'attention**
>
> - Le bouton « Annuler » s'appuie sur l'historique du navigateur : il défait bien la
>   saisie et la mise en forme récentes, mais pas forcément au-delà d'un texte rechargé
>   depuis le serveur.
> - Avant cette version, dans Chrome et Edge, la touche Entrée collait parfois la nouvelle
>   ligne à la précédente. C'est corrigé ; un texte déjà enregistré « collé » doit être
>   reséparé à la main.

### Voir une photo en grand

Partout où une photo peut s'agrandir (galeries des zones et des repères, fiches des plantes,
visite, carnet, forum, illustrations), un clic l'ouvre en grand dans une **visionneuse**.
Elle s'ouvre aussi **au clavier** : la photo se sélectionne avec la touche Tab, puis Entrée
ou Espace. Dans une galerie, des flèches permettent de passer à la photo **précédente** ou
**suivante**. La visionneuse se ferme par la croix, un clic à côté, le bouton retour du
téléphone ou **Échap** — Échap ne ferme que la visionneuse, pas la fenêtre ouverte en
dessous. À la fermeture, on retrouve sa place sur la photo de départ.

Les petites vignettes (catalogue, galeries, couvertures de tâches, médiathèque) chargent une
version **allégée** de la photo ; la photo complète n'est téléchargée qu'à l'agrandissement.
Une photo introuvable est remplacée par un pictogramme au lieu d'une image cassée, et la
place de chaque photo est réservée pendant le chargement : la page ne « saute » plus.

### Après la connexion : la carte et les tâches d’abord

Dès que le compte est reconnu, l’application affiche **d’abord** la carte, les zones et
les tâches du plan ouvert. Les fiches d’êtres vivants et les tutoriels arrivent juste
après, sans bloquer le reste de l’écran : on peut déjà ouvrir une fenêtre (créer une
tâche, consulter la carte…) pendant que ces listes se terminent. Changer de plan ne
recharge que ce qui dépend de ce plan (pas tout le catalogue).

### La pastille d'état en bas d'écran

Une petite **pastille discrète**, fixe en bas d'écran (dans ForetMap comme dans
Gnomes & Licornes), tient l'utilisateur informé en permanence, **sans avoir à
scroller** :

- **« Enregistrement… »** pendant qu'un formulaire à sauvegarde automatique écrit,
  puis **« Enregistré ✓ »** quelques secondes (vert) ; en cas d'échec, le message
  d'erreur reste affiché (rouge) tant que le problème persiste.
- **« Serveur momentanément indisponible — reconnexion en cours… (tentative n/8) »**
  quand le serveur redémarre ou ne répond plus : l'application réessaie toute seule
  pendant environ 25 secondes (de quoi traverser un redémarrage complet), puis affiche
  **« Connexion au serveur rétablie ✓ »**. L'erreur « Service momentanément
  indisponible » ne s'affiche plus que si le serveur reste réellement injoignable
  au-delà de cette fenêtre.
- **Pour le public non connecté** (visiteur de la Visite, écran de connexion), la même
  situation s'annonce par une phrase simple : **« Le site redémarre, il revient dans un
  instant. »**, sans compteur de tentatives ni « contactez l'administrateur » (depuis
  novembre 2026). Le contenu déjà affiché reste lisible derrière la pastille. Le compteur
  « tentative n/8 » et les messages détaillés restent réservés aux comptes connectés.
- **Le glossaire de la Visite** (mots soulignés, fiche d'un terme) répond depuis la copie
  gardée par l'appareil pendant un redémarrage, comme le contenu de la Visite : un clic sur
  un mot déjà consulté n'est plus sans effet.

La pastille ne bloque rien (on peut cliquer au travers) et se place juste au-dessus
de l'emplacement des messages éphémères pour ne jamais les masquer.

### Ce qui se passe quand le serveur ne répond plus

Au-delà de la pastille, l'application protège ce qui est déjà affiché :

- **Rien ne disparaît de l'écran.** Si le serveur ne répond pas pendant un
  rafraîchissement automatique, la carte, les zones, les tâches et les plantes gardent
  les données du dernier chargement réussi. Auparavant, une coupure de quelques secondes
  pouvait vider ces listes à l'écran, ce qui se lisait à tort comme une perte de données.
- **Au bout de trois cycles infructueux**, le bandeau **« Serveur indisponible. Nouvel
  essai automatique toutes les 2 minutes »** apparaît, accompagné d'un bouton
  **« Réessayer maintenant »**, et le rafraîchissement s'espace pour laisser le serveur
  se remettre. Dès qu'une réponse arrive, le bandeau disparaît et la cadence normale
  reprend. La notification **« Serveur indisponible — Synchronisation ralentie »** du
  centre de notifications passe alors en **lue** d'elle-même : elle reste consultable
  dans l'historique mais n'est plus mise en avant. Il en va de même pour « Temps réel
  hors ligne » et « Session non vérifiée » quand leur cause disparaît.
- **Une erreur d'accès n'est pas une panne.** Seules les absences de réponse et les
  erreurs internes du serveur comptent pour ces trois cycles. Un refus (droit manquant,
  page introuvable, trop de requêtes) prouve au contraire que le serveur répond : il
  ne déclenche pas le bandeau.
- **Les données affichées peuvent donc dater** de quelques minutes le temps d'un
  incident : c'est volontaire, et le bandeau le signale.
- **Tablette partagée : la déconnexion efface les données gardées hors ligne.** Les listes
  que l'appareil garde pour fonctionner sans réseau (tâches, fiches, repères), ainsi que la
  copie « Préparer la sortie terrain », sont retirées à la déconnexion, pour que l'élève
  suivant ne les lise pas. Le contenu public de la visite reste disponible hors ligne
  (depuis septembre 2026). Par défaut, la déconnexion efface aussi les actions en attente
  d'envoi de cet élève et les photos gardées hors ligne, après un avertissement s'il reste
  des actions non envoyées (réglage « Effacer de l'appareil, à la déconnexion… », section
  Confidentialité — voir le modèle de sécurité).
- **Plusieurs onglets ouverts : ils suivent le même compte** (depuis novembre 2026). Se
  déconnecter dans un onglet déconnecte aussi les autres, avec le message « Vous avez été
  déconnecté depuis un autre onglet. ». Si quelqu'un d'autre se connecte dans un onglet,
  les autres onglets se rechargent sur ce nouveau compte. Auparavant, un onglet resté ouvert
  continuait d'afficher l'ancien compte (nom, onglets d'administration) tout en agissant
  avec la connexion du nouveau.
- **Réseau trop lent : on n'attend plus indéfiniment.** Sur le terrain, un réseau « présent
  mais inutilisable » (une seule barre, Wi-Fi saturé par toute une classe) ne coupe pas la
  connexion : l'appareil attendait parfois plus d'une minute. Désormais, au bout de
  **4 secondes** sans réponse, l'application affiche la dernière version gardée sur
  l'appareil (page, zones, fiches, repères, tâches) ; la réponse du serveur, si elle finit
  par arriver, met cette copie à jour pour la fois suivante. S'il n'y a encore rien de
  gardé, l'application continue d'attendre le serveur (depuis septembre 2026, pour les
  quatre produits).
- **Une classe entière ne se bloque plus elle-même.** Quand tout un groupe utilise le site
  depuis le même établissement, les appareils sortent sur Internet avec **une seule adresse
  visible** par le serveur, qui limite le nombre de requêtes par adresse. Les tentatives de
  reconnexion de trente postes suffisaient à atteindre cette limite et à produire un « Trop
  de requêtes » au pire moment. L'application coordonne désormais ces tentatives : le
  premier appareil qui constate l'absence du serveur fait patienter les autres, et la
  première réponse correcte les relance tous.
- **Session expirée** : la connexion temps réel s'arrête proprement au lieu de réessayer
  sans fin. Les données continuent d'arriver par le rafraîchissement périodique, et le
  temps réel revient de lui-même à la reconnexion.
- **Un message d'erreur réseau qu'un élève comprend.** Quand une action échoue parce que
  le serveur reste injoignable (Wi-Fi coupé sur le terrain, site en maintenance), l'élève
  lit : **« Pas de réseau pour l'instant. Réessaie dans un moment ; si ça dure, préviens
  ton professeur. »** L'ancien message comptait 37 mots et parlait de « passerelle
  réseau ». Un compte de professeur ou d'administrateur lit une version au vouvoiement
  qui donne les pistes : vérifier la connexion de l'établissement, maintenance possible
  du site.
- **Une copie qui échoue se dit.** Les boutons « Copier » (codes de secours, lien d'une séance,
  adresse d'un média, rapport refusé, studio des mascottes) préviennent quand le navigateur
  refuse la copie, et invitent à copier le texte à la main.
- **Un message d'erreur sans code technique.** Le numéro de requête (« [requête 4f2a-…] »)
  n'apparaît plus à la fin des messages, dans l'application comme dans les plans. Pour un
  signalement, il reste lisible dans la console du navigateur quand la panne vient du serveur.

### Sans réseau du tout (mode avion, Wi-Fi coupé)

Quand c'est **l'appareil** qui n'a plus de réseau, le serveur n'est pas en cause :
l'application le reconnaît et ne se comporte plus comme pendant une panne.

- **Un bandeau bleu le dit clairement** : « Hors ligne — données de la dernière
  synchronisation (à 10:42). Tâches terminées, observations, lectures et carnet sont gardés
  et partiront au retour du réseau. » L'heure indiquée est celle du dernier chargement réussi
  avec le serveur, même si l'application a été rouverte entre-temps sans réseau. Un bouton
  **« En attente (3) »** (ou **« Détails »** s'il n'y a rien à envoyer) ouvre l'écran
  « Hors ligne » décrit plus bas.
- **Réseau présent mais inutilisable** (une barre, Wi-Fi saturé, portail Wi-Fi qui demande
  une connexion) : après **trois requêtes de suite restées sans réponse**, l'application se
  comporte comme en mode avion et le bandeau commence par **« Réseau trop faible »**. Elle
  vérifie toutes les 15 secondes si le serveur répond de nouveau ; la première réponse fait
  disparaître le bandeau et relance les envois.
- **Plus de « reconnexion en cours » en boucle.** L'application n'essaie plus de joindre le
  serveur à répétition : elle affiche tout de suite ce qu'elle a gardé sur l'appareil, et le
  rafraîchissement automatique se met en pause. Le bandeau « Serveur indisponible » ne
  s'affiche pas non plus.
- **Tous les écrans s'ouvrent**, y compris ceux qu'on n'avait pas encore visités (statistiques,
  biodiversité, carnet, tutoriels, quiz, glossaire…) : l'appareil les garde dès la première
  ouverture de l'application en ligne. Auparavant, ouvrir hors ligne un écran jamais visité
  rechargeait toute la page.
- **Ouvrir l'application sans réseau** fonctionne : la carte, les zones, les tâches, les
  fiches et les repères du dernier chargement s'affichent sans attente. La vérification de
  la session de l'élève se fait au retour du réseau, sans alerte « connexion instable ».
- **Au retour du réseau**, le bandeau disparaît, une synchronisation complète part aussitôt
  et les actions gardées sont envoyées — **quel que soit l'écran ouvert** (auparavant, une
  tâche notée faite sans réseau attendait qu'on rouvre l'onglet Tâches). L'application
  réessaie aussi quand on revient sur elle, et toutes les minutes tant qu'il reste quelque
  chose à envoyer. Un seul message résume l'envoi (« Ta tâche notée sans réseau est bien
  partie ✓ », « 3 envois gardés sans réseau sont bien partis ✓ »).
- **Même application fermée** (Chrome sur Android et ordinateur) : les actions gardées
  partent dès que le réseau revient, sans attendre que l'élève rouvre l'application.

**Ce qui peut être fait sans réseau**

- **Marquer une tâche terminée, avec ou sans photo.** La photo, déjà réduite par
  l'application, est gardée sur l'appareil avec le commentaire et part avec eux. Si
  l'appareil est plein, l'élève en est prévenu tout de suite et garde sa saisie.
- **Signaler une observation d'espèce, avec ou sans photo** : l'observation part d'abord, puis
  sa photo.
- **Confirmer avoir vu une espèce**, **écrire dans le carnet**, **marquer un lieu « vu »**
  pendant la visite.
- **Marquer un tutoriel comme lu**, s'il n'y a pas de quiz de compréhension à passer : la
  lecture compte tout de suite (les tâches liées deviennent marquables) et part au retour du
  réseau, avant les tâches qui en dépendent. Si cette lecture n'est pas encore arrivée, la
  tâche notée faite attend le prochain essai : elle n'est pas refusée ni effacée.

**L'écran « Hors ligne »** (bouton nuage de l'en-tête, avec une pastille quand des envois
attendent ; ou bouton du bandeau) rassemble :

- l'**état du réseau** ;
- la liste **« En attente d'envoi »** : chaque action gardée, son heure, une mention
  « photo » le cas échéant. Un bouton **« Envoyer maintenant »** relance l'envoi. Une action
  peut être **supprimée** de l'appareil (après confirmation : elle ne sera jamais envoyée) ;
- les **actions refusées** au retour du réseau, avec la raison en clair (« la tâche a été
  archivée entre-temps », « tu n'es plus inscrit·e sur cette tâche », « un tutoriel lié doit
  d'abord être lu »…) et un bouton **« Copier le texte »** pour ne pas perdre un commentaire ;
- **« Préparer la sortie terrain »** : à faire avec du Wi-Fi avant de partir. L'application
  garde d'un geste la carte active, les photos des zones et repères, les fiches espèces et
  les tutoriels, avec une barre d'avancement puis un bilan (« Prêt pour la sortie ✓ (124
  éléments gardés) »). Chaque préparation remplace la précédente ; à la déconnexion, cette
  copie terrain est aussi retirée de l'appareil (tablette partagée) ;
- **Catalogue et tutoriels déjà synchronisés** : au retour sur l'écran ou hors ligne bref,
  la dernière copie s'affiche tout de suite pendant qu'une mise à jour part en arrière-plan
  (sans attendre les 4 secondes du réseau faible) ;
- le **stockage de l'appareil** : place utilisée, bouton **« Protéger les données hors
  ligne »** (le navigateur s'engage alors à ne pas effacer les actions en attente pour faire
  de la place), alerte quand l'appareil est presque plein. L'application fait aussi cette
  demande d'elle-même la première fois qu'une action est gardée sans réseau.

> ⚠️ **Points d'attention**
>
> - Les autres actions (créer une tâche, modifier une fiche, écrire dans le forum, s'inscrire
>   sur une tâche…) demandent le réseau et affichent « Pas de réseau pour l'instant ».
> - **Les quiz ne se passent pas sans réseau** : les questions sont tirées et corrigées par le
>   serveur. Un tutoriel qui exige un quiz ne peut donc pas être marqué lu hors ligne.
> - Une action refusée au retour du réseau (tâche archivée ou supprimée entre-temps,
>   inscription retirée…) n'est jamais forcée : l'élève est prévenu, son texte reste
>   copiable jusqu'à ce qu'il le supprime.
> - Les brouillons du carnet apparaissent dans « En attente d'envoi » mais se gèrent depuis
>   le carnet (ils partent quand on l'ouvre en ligne).
> - « Préparer la sortie terrain » ne peut pas garder les photos d'espèces hébergées sur un
>   autre site (Wikimedia…) : elles sont seulement préchargées, sans garantie. Les tutoriels
>   « lien » vers un site extérieur ne sont pas copiés.
> - L'envoi **application fermée** n'existe que sur Chrome (Android, ordinateur). Sur
>   iPhone, iPad et Firefox, les actions partent à la prochaine ouverture de l'application.
>   Les actions avec photo partent toujours à l'ouverture de l'application.
> - **iPhone et iPad** : Safari efface les données d'un site non installé après quelques jours
>   sans visite. L'écran « Hors ligne » le rappelle : il faut ajouter l'application à l'écran
>   d'accueil pour une sortie terrain.
> - Un écran que l'appareil n'a pas encore pu garder (première ouverture de l'application
>   interrompue, par exemple) affiche « Cet écran n'est pas encore disponible hors ligne » et
>   s'ouvre tout seul au retour du réseau.
> - En ligne, un écran qui n'arrive pas (Wi-Fi saturé, coupure d'une seconde) est redemandé
>   deux fois tout seul. S'il n'arrive toujours pas : « Impossible de charger cet écran pour
>   l'instant. » et le bouton « Réessayer ».
> - Le « réseau trop faible » n'est reconnu qu'après trois requêtes sans réponse : les
>   toutes premières secondes peuvent encore ressembler à une attente.

### Quand une nouvelle version est publiée

L'application est mise à jour plusieurs fois par jour. Ce qu'un utilisateur en voit :

- **L'application s'ouvre tout de suite** sur un appareil qui l'a déjà chargée (depuis
  novembre 2026) : la page part de la copie gardée par l'appareil au lieu d'attendre le
  serveur — jusqu'à 4 secondes sur une connexion lente. La vérification d'une nouvelle
  version se fait en arrière-plan ; s'il y en a une, le bandeau ci-dessous la propose.
  Tant qu'une version attend d'être appliquée, l'ouverture repasse par le serveur, pour
  qu'un simple rechargement suffise à l'obtenir.

- **Un bandeau « Une nouvelle version est disponible »**, avec un bouton **« Recharger »**.
  Rien ne bouge tant qu'on ne clique pas : une saisie en cours (formulaire de plante,
  description de tâche, message du forum) n'est plus interrompue. On recharge quand cela
  arrange.
- **Après le rechargement**, le message « Nouvelle version installée. » confirme le
  passage à la nouvelle version.
- **Tant qu'on n'a pas cliqué, l'onglet garde la version qu'il a chargée** (depuis novembre
  2026). Auparavant, la nouvelle version prenait la main en arrière-plan sans attendre le
  clic : le bandeau n'apparaissait en pratique jamais, et un onglet ouvert pouvait perdre des
  morceaux de l'application (rechargement subit, ou écran qui ne s'ouvrait plus hors ligne).
- **Auparavant**, la page se rechargeait d'elle-même dès la publication — parfois une
  vingtaine de fois par jour — et le message apparaissait aussi à la toute première visite
  dans un navigateur neuf, alors qu'aucune version n'avait été remplacée. Les deux
  comportements ont disparu.
- **Une seule exception** : si un onglet resté ouvert très longtemps ne parvient plus à
  charger un morceau de l'application (supprimé du serveur par la mise à jour), la page se
  recharge d'elle-même — à ce stade elle ne fonctionnerait plus de toute façon.

## ⚠️ Points d'attention sur l'existant

État des lieux honnête, relevé en examinant le fonctionnement actuel :

Points résolus le 2026-07-08 (détail dans le [registre](../INCOHERENCES.md)) :

- ✅ **Navigation stabilisée** : Tâches et Tuto sont désormais des onglets séparés en
  toutes circonstances (la fusion contextuelle est supprimée). Restent seulement
  l'adaptation grand écran — la vue « Cartes & tâches » qui affiche la carte et les
  tâches côte à côte — et le masquage d'un onglet quand son module est désactivé.

- ✅ **Parcours du nouvel inscrit clarifié** : un compte non rattaché voit maintenant un
  bandeau d'explication ; le professeur dispose d'une liste « comptes en attente » avec
  rattachement en un clic ; et chaque groupe peut porter un **code de classe** que
  l'élève saisit à l'inscription pour rejoindre directement sa classe (un code erroné
  est refusé clairement, sans créer de compte).

- ✅ **Sécurité des actions élèves** : toutes les actions (tâches, propositions, carnet
  d'observation) vérifient désormais l'identité côté serveur — agir au nom d'un autre
  élève est refusé. Des points voisins sur les images restent suivis dans l'audit
  technique interne.
- ✅ **Vestiges de l'ancien « mode prof par PIN »** purgés (écrans et documents).
- ✅ **Doublons internes** assainis : le mode Visite n'a plus qu'une génération de
  contenus, et le lien tâche ↔ zones/repères n'a plus qu'une seule source de vérité.

## Vos données

Une page publique **« Vos données »** explique aux élèves, en mots simples, ce que
l'application garde sur eux, qui le voit (en tête : les enseignants voient leurs
statistiques et peuvent les exporter), combien de temps, et leurs droits. Elle se lit sans
compte : lien sous la carte de connexion, phrase d'information dans le formulaire
d'inscription, rubrique **À propos**. Détail et contact DPO à renseigner :
[Vos données](../exploitation/vos-donnees.md).

## Pour aller plus loin

Documents spécifiques (produits au fur et à mesure — voir le
[sommaire](../README.md)) : carte et zones · plantes et biodiversité · tâches,
tutoriels et validation · comptes, rôles et groupes · visite et mascottes · pédagogie
(quiz, glossaire, réseau trophique) · stats, forum et suivi. Les professeurs disposent en
plus d'un **guide pratique** qui leur est propre : le **Guide du prof (n3boss)**.

Cette documentation se lit aussi **dans l'application**, en lecture seule :

- les **n3boss** lisent le **Guide du prof** depuis la page **À propos** (carte « Guide du
  prof ») ; c'est le seul document qui leur est ouvert, car les autres décrivent aussi des
  points d'attention d'exploitation réservés à l'administration ;
- les **administrateurs** lisent tous les documents ForetMap, depuis **Paramètres → Aide &
  découverte → Doc de référence** ou depuis la page **À propos**.

Le droit « Lecture du guide du prof » est accordé par défaut aux profils **n3boss** et
**Administrateur** ; un administrateur peut le retirer ou l'accorder à un autre profil dans
**Profils & utilisateurs**. Le prof de classe et les élèves n'y ont pas accès.

## Identité visuelle de l'établissement

Depuis le lot 7 du plan de convergence, ForetMap peut porter les **couleurs et le logo** de
l'établissement, comme le font déjà Gnomes & Licornes et le Plan Lyautey. Le réglage tient en
huit couleurs, deux polices et deux images ; sans réglage, l'apparence forêt d'origine est
conservée à l'identique.

Par sécurité, un logo ou un favicon ne peut désigner qu'un fichier **déjà déposé dans
l'application** : une adresse extérieure est refusée, pour qu'un réglage d'apparence ne
serve pas à appeler un site tiers depuis toutes les pages.

Les polices d'origine sont fournies par l'application elle-même. Une police choisie en plus,
que l'application ne fournit pas, n'est chargée depuis Google que si le réglage
**« Polices et images de sites tiers »** est passé sur « Chargées chez Google et
Wikimedia » ; sinon la page
garde sa police de repli (voir le modèle de sécurité, section « Polices et photos »).
