# La Visite et les mascottes — ForetMap

> **Public de ce document : professeurs et administrateurs.**
> Il décrit ce que l'application fait aujourd'hui, sans jargon technique.
> Retour au sommaire : [../README.md](../README.md)

## À quoi ça sert

La Visite est le **mode grand public** de ForetMap : un parcours de découverte du
jardin, soigné et guidé par une mascotte animée, distinct de la carte de travail des
élèves. Elle s'adresse aux visiteurs de passage (même sans compte), aux élèves et aux
familles.

## Ce que vit le visiteur

- **Entrer** : l'écran d'accueil présente **deux portes de même importance** — « Découvrir
  le lieu » (sans compte) et « Me connecter » (côte à côte sur grand écran, l'une sous l'autre
  sur téléphone, la Visite d'abord). Un clic sur « Découvrir le lieu » (libellé par défaut,
  modifiable dans _Réglages → Accueil_ ; porte activable ou non) affiche **directement la
  carte** : plus de fenêtre de choix de mascotte au démarrage. Le guide par défaut est
  présélectionné ; on en change à tout moment avec le bouton **« Guide »** de la barre.
  Le menu montre une **petite image de chaque guide** (une silhouette quand le pack n'en a pas
  encore — elle est créée à l'enregistrement du pack au studio).
  L'accueil n'a plus de barre d'onglets quand l'inscription est fermée (un seul onglet n'était
  pas un choix), et le sous-titre ne répète plus le nom du logiciel. Le crédit de l'auteur est
  au **prénom seul** par défaut (_Réglages → Accueil_, « Crédit — auteur »).
- **Entrer par un QR code** : l'adresse de l'application suivie de **`?visite=1`** ouvre la Visite
  sans passer par l'écran d'accueil. C'est l'adresse de la feuille imprimable d'un groupe (voir
  [Imprimer la feuille de QR codes](comptes-roles-et-groupes.md#imprimer-la-feuille-de-qr-codes)).
  Si la Visite sans compte est fermée, l'écran de connexion s'affiche ; si un compte est déjà
  connecté sur l'appareil, l'application s'ouvre comme d'habitude.
- **Quitter** : le bouton **« Quitter la visite »** ramène à l'écran d'accueil.
- **Tutoiement** : toute l'interface de la Visite tutoie le visiteur, comme le reste de
  l'application (les fiches de lieux sont rédigées au tutoiement depuis le 20/11/2026).
- **Explorer** : un plan du jardin avec zones et repères, que l'on parcourt en
  déplaçant la vue (zoom, glisser, mode plein écran) — mêmes gestes que la carte de
  l'application : pincer pour zoomer et déplacer d'un seul geste, double-tap sur un point,
  glisser lancé, butée souple qui empêche le plan de sortir du cadre. Le plan peut être
  **dézoomé un peu sous le cadre** (jusqu'à la moitié) pour prendre du recul ; le bouton
  ⊡ le réajuste. Le cadre prend la **forme du plan** (pas de bande vide sur téléphone) et le
  plan y garde une petite marge, pour que les noms posés en bordure restent lisibles. Les noms
  ne se coupent jamais au milieu d'un mot et ne se posent ni sur un repère, ni sur une
  pastille chiffrée, ni sur un bouton : ceux qui n'ont pas la place apparaissent au zoom
  (détail dans « Carte et zones », _Quand la carte devient trop chargée_). Un repère n'est
  jamais caché sous une pastille chiffrée : trop proche d'un groupe, il le rejoint, et on le
  retrouve en zoomant. **Cliquer un lieu envoie la mascotte s'y rendre et, en même temps**, la
  carte fait un **zoom bref et fluide sur la mascotte** et le lieu : la mascotte reste entière à
  l'écran pendant toute la séquence. Arrivée, elle **joue l'animation du lieu** (elle lit la
  carte pour une zone, inspecte pour un repère, avec sa bulle), puis la fiche s'ouvre — un peu
  plus d'une seconde après le clic. Si la fiche devait recouvrir presque toute la carte (visite
  sans compte sur téléphone, où la carte commence à mi-écran), la page **défile d'abord** pour
  remonter la carte au-dessus de la feuille. Le lieu ouvert est **mis en évidence** (petite
  pastille sous son repère, autres repères estompés).
  Pendant le zoom, l'emoji du lieu s'envole et le reste du plan s'assombrit (« projecteur ») ;
  un lecteur d'écran reçoit une courte annonce pendant ce délai. Refermer la fiche la fait
  **disparaître en fondu**, ramène doucement le plan au **zoom et au centrage d'avant**, et
  l'emoji revient se poser à sa place (effets et comportement réglables : _Réglages → Zoom sur
  le lieu avant sa fiche_, décrit dans « Carte et zones » ; inactif pendant un parcours). Sur
  téléphone, la fiche occupe tout l'écran : le projecteur, qui reste pendant qu'elle est
  ouverte, y est donc masqué (comportement voulu). Si l'appareil demande de **réduire les
  animations**, la mascotte Rive reste figée sur sa silhouette (comme les autres rendus). Quand le plan de visite est **calé GPS** et que l'orientation boussole est
  autorisée (réglage Visite **et** case sur la carte), **« Me situer »** place un point
  de position et **« Orienter »** aligne le plan sur le regard — comme sur la carte de
  travail et le Plan Lyautey : la vue reste **centrée sur votre position** et un peu
  plus zoomée pour éviter les bords vides. Dès que le plan est calé, une **échelle** et une
  **rose des vents** apparaissent aussi (masquables via le bouton 📏) ; le professeur peut les
  désactiver pour cette carte dans le calage GPS.
- **Parcours fléchés** : si des parcours ont été publiés pour la Visite (_Réglages → Parcours_,
  case « Visite », sur **la même carte** que celle ouverte ici), une puce **« Parcours »** les
  liste à côté des filtres de catégories. En choisir un montre d'abord une **vue d'ensemble** :
  tout le trajet sur la carte, fléché dans le sens de marche, avec les étapes numérotées. Puis
  **« Commencer le parcours »** ouvre la barre d'étape en bas (Précédent / Suivant) et allume
  « Me situer » si la carte est calée : la vue montre la position et l'étape, puis zoome sur la
  position une fois la marche commencée, toujours ouverte vers l'étape. La carte reste
  utilisable, et rien n'est enregistré côté serveur — comme sur le Plan Lyautey. Le détail et
  les réglages (_Réglages → Parcours guidés_) sont décrits dans « Carte et zones », section
  « Suivre un parcours ». On peut quitter, puis **reprendre à
  l'étape où l'on s'était arrêté** (« Reprendre le parcours »), même après avoir rechargé la
  page : la position est retenue sur l'appareil, et sur lui seul. Relancer le parcours depuis la
  puce repart du début. Quand le plan est
  calé et la position active, la barre d'étape indique aussi **la distance à l'étape en cours**,
  et un trait relie la position au lieu visé.
- **« Y aller »** : la fiche d'un lieu porte un bouton **« Y aller »** — **seulement si la
  géolocalisation est activée sur la carte** (plan calé + suivi GPS coché côté prof, et appareil
  capable de se localiser). Sinon le bouton n'apparaît pas du tout. Il affiche en bas une
  **barre de guidage** : le nom du lieu, la **distance à vol d'oiseau**, et sur la carte un
  **trait droit** entre ta position et lui. Sur ordinateur, la fiche reste ouverte à côté ; sur
  téléphone, la feuille de la fiche se referme pour laisser la place à la barre.
  Le guidage ne s'arrête que sur **« Arrêter »** — ni en refermant la fiche, ni en se déplaçant
  sur la carte. Le lieu visé reste affiché même si les filtres de catégories l'excluent, et le
  bouton « Revoir la direction » ramène le guidage sur un lieu déjà visé. Pendant un parcours,
  c'est la barre d'étape qui guide : il n'y a jamais deux barres à la fois. Même geste, mêmes
  mots et même comportement que sur le Plan Lyautey.
- **Où s'ouvre la fiche** : sur **ordinateur** (écran d'au moins 1 024 px), dans un **panneau à
  droite** de la carte, qui reste visible et cliquable : toucher un autre lieu remplace la
  fiche, sans la refermer. Sur **téléphone et tablette**, dans une **feuille qui monte du bas**
  jusqu'à mi-écran (on la tire vers le haut pour lire plus, vers le bas pour la fermer) : la
  moitié haute de la carte reste visible. Le zoom sur le lieu est **modéré** (deux fois au
  plus) : le lieu et ses voisins restent visibles, et refermer la fiche rend la vue d'avant.
- **La fiche d'un lieu** : titre, sous-titre, **une** photo principale (celle de la carte
  si elle existe — alors le premier grand bloc image du texte n'est pas répété en dessous ;
  sinon la première image visite), contenu éditorial (paragraphes, intertitres, autres
  blocs d'images légendées), la
  **biodiversité du lieu**, un volet Tuto (les fiches pratiques associées), un mode
  « lecture confortable », un bouton **« Y aller »** (voir ci-dessus, présent seulement si la
  géolocalisation est activée sur la carte, avec une seule ligne d'aide) et le **statut « vu »**.
- **« Vu » automatique** : un lieu est marqué **vu** après une **lecture réelle** de sa fiche —
  8 secondes d'ouverture (réglable : _Réglages → Visite_, « marquer un lieu vu après N
  secondes », 0 = jamais automatique) ou défilement jusqu'en bas. La mascotte fête le
  marquage, la fiche **reste ouverte**, et un bouton **« Annuler »** retire le marquage (le
  lieu n'est alors plus remarqué pendant cette lecture). Le bouton « Marquer comme vu »
  reste disponible pour marquer tout de suite.
- **La biodiversité du lieu est visible d'emblée**, sous le texte : une vignette par espèce
  (photo de la fiche ou pictogramme, nom courant, nom scientifique, une ligne sur son rôle).
  La Visite sans compte et les collégiens voient la **vignette allégée** : pas de nom
  scientifique, l'**étiquette simple** de l'espèce sous son nom (« Arbre fruitier »…), et la
  ligne tirée de la **description collège** (à défaut, de la description, puis du rôle).
  Toucher une vignette ouvre la **fiche complète de l'espèce** — la même que dans l'onglet
  Biodiversité. Les espèces rattachées au lieu par une **mission** apparaissent à part, sous
  « Également dans les missions ». Les lieux d'**infrastructure** (bâtiment, mare, compostage…)
  n'affichent pas de biodiversité. La vignette retrouve la fiche par l'**espèce rattachée au
  lieu** (et non plus par son seul nom). Une espèce citée sur le lieu mais absente du catalogue
  est annoncée sans être ouvrable : c'est le signe qu'il manque sa fiche côté Biodiversité.
  La fiche ouverte par un visiteur sans compte ne montre **aucune donnée réservée**.
- **Au collège (et en visite invitée), la fiche d'un lieu met d'abord en avant ses espèces
  phares** : les espèces choisies comme « phares » de la carte passent en tête, puis viennent
  les autres. Les espèces dont la présence n'est connue que par la documentation ou reste
  **à confirmer** sont rangées en dernier, et une ligne « À chercher » les nomme sous les
  vignettes. Au-delà de **douze vignettes**, un bouton « Voir les N autres » déplie le reste.
  Sans espèce phare sur la carte, l'ordre de saisie du lieu est conservé. Au lycée et à
  l'université, rien ne change : toutes les espèces, dans l'ordre de saisie.
- **Les espèces du site suivent la même règle que le reste de l'application** : une espèce
  est présente sur le site si elle est au registre du site, dans une zone ou sur un repère
  (voir [Plantes et biodiversité](plantes-et-biodiversite.md), « Présente sur ce site »).
  Les lieux de la visite gardent leurs propres espèces pour l'affichage sur le plan ; la
  fiche d'une espèce ouverte depuis la visite, y compris sans compte, dit si elle est
  présente sur ce site et d'où vient sa présence (« au registre du site », « dans une
  zone », « sur un repère »). Un lieu que le visiteur ne voit pas n'y est jamais nommé.
- **Les mots du glossaire sont cliquables dans les textes de la visite** (description, détails,
  blocs éditoriaux), comme dans les tutoriels et les fiches espèces : un mot souligné ouvre sa
  **fiche rapide** par-dessus le plan, sans quitter la visite ni perdre sa place.
- **Tout cela fonctionne aussi en visite invitée**, sans compte : biodiversité des lieux, fiches
  espèces et fiches de glossaire sont consultables par n'importe quel visiteur. Seules les
  actions rattachées à un compte restent réservées aux élèves connectés (« je l'ai observé »,
  « j'ai appris ce mot », commentaires de fiche).
- **La progression « vu / non-vu »** : pour un élève connecté, elle est rattachée à son
  compte et durable ; pour un invité anonyme, elle est mémorisée environ **24 heures**
  puis s'efface. Les marquages faits hors connexion sont conservés et synchronisés au
  retour du réseau, **pour le compte qui les a faits** (depuis décembre 2026) : sur une
  tablette partagée, ceux de l'élève A attendent qu'A se reconnecte et ne sont jamais
  envoyés, ni affichés, sous le compte de l'élève B connecté ensuite (ni ceux d'un invité
  sous un compte). Les marquages hors ligne laissés par une version antérieure, dont on ne
  sait pas quel compte les a faits, sont abandonnés à la mise à jour. Sur le plan, chaque zone garde **sa couleur** ; les lieux déjà
  **vus sont nettement plus atténués** (remplissage plus transparent, contour plus fin),
  les lieux **pas encore vus** ont un **contour plus marqué**. Il n'y a **pas** de petites
  pastilles de couleur sur chaque lieu. À l'entrée sur une carte, un **halo doux**
  met brièvement en avant jusqu'à **cinq** lieux non vus les plus proches du centre du
  plan, puis s'éteint — pour aider le premier regard sans allumer toute la carte. Le
  **donut** du bandeau indique la progression **de la carte affichée**, avec le décompte à côté
  (« 6 / 45 lieux »). Quand tous les lieux de la carte sont vus, un message le dit (« Tu as fait
  le tour de … ») et, si une **séance guidée** publiée existe pour cette carte, propose de la
  poursuivre (avec un compte). Il n'y a **pas** de
  libellé « À découvrir » / « Vu » collé sur chaque lieu au survol — pour ne pas
  surcharger le plan. Quand on **ouvre la fiche d'une zone**, celle-ci reste mise en
  avant et les autres s'estompent un peu — sans cadre noir.
- **Sans souris** : zones et repères se parcourent à la **tabulation** et s'ouvrent avec
  **Entrée** ou **Espace**, comme sur la carte de l'application. Une fois la fiche
  ouverte, le clavier reste à l'intérieur ; **Échap** ou un clic à côté la referme et
  ramène au lieu d'où l'on venait.
- **La barre au-dessus du plan** réunit, à gauche, le titre, la pastille de progression,
  « Présentation du lieu » et — s'il y a plusieurs cartes — le **choix de la carte**
  (la carte choisie ici est **retenue par l'appareil** et rouverte à la visite suivante,
  y compris sur la carte de travail — voir « Quel plan s'ouvre à l'arrivée ? » dans
  [La carte, les zones et les repères](carte-et-zones.md)). **Connecté**, on retrouve en
  visite les mêmes cartes que sur la carte de travail (celles de ses classes, ou toutes pour
  un prof) — y compris une carte aussi proposée sur le plan de l'établissement, comme le
  complexe sportif ; **sans compte**, seules les cartes ouvertes à la visite publique sont
  servies — par défaut, toutes les cartes actives sauf le plan de l'établissement, même
  quand un plan les propose aussi, et toujours la carte de visite par défaut (voir le point
  d'attention plus bas sur la liste des cartes ouvertes aux invités) ; si la carte retenue par
  l'appareil n'est plus ouverte au public, la visite ouvre la première carte disponible au
  lieu d'afficher « Carte introuvable » ; à droite, un petit bloc encadré rassemble les trois réglages d'affichage : **plein écran**,
  **taille du texte** et **choix de la mascotte** (bouton à patte 🐾 qui ouvre un menu
  compact). Sous cette barre, **sur une seule ligne** : une **loupe** 🔍 qui se déplie en
  champ de **recherche de lieux** quand on la touche (Échap ou un champ vide quitté la
  replie) et, s'il y a des catégories, des **puces de filtre** (comme sur le plan de
  l'établissement) pour n'afficher que certains types de lieux — la rangée de puces
  **défile horizontalement** dans le bandeau, sans élargir l'écran. Les commandes de zoom
  et « Me situer » restent sur le plan lui-même.
- **Le plan tient dans l'écran**, connecté comme sans compte : sa hauteur s'ajuste à la place
  qui reste sous l'en-tête, les onglets et le bandeau de la visite (auparavant, en visite
  connectée sur un ordinateur portable, le bas du plan passait sous le bord de l'écran). Les
  tutoriels et outils prof restent accessibles en faisant défiler sous le plan.
- **Le bouton « Présentation du lieu » ne clignote plus** au premier passage. Il reste mis
  en avant (c'est le seul bouton plein de la barre). Le plan n'a plus de libellés de
  découverte animés en permanence : la progression se lit par le contraste des contours
  et de l'opacité, le halo d'accueil ciblé, et le donut du bandeau.
- **Accessibilité** : l'application est désormais vérifiée automatiquement à chaque
  livraison sur douze écrans (connexion, visite, carte, tâches, biodiversité, glossaire,
  réseau, quiz et deux écrans G&L). Les défauts trouvés ont été corrigés : chaque page a
  maintenant un titre principal et une zone de contenu identifiable pour les lecteurs
  d'écran, et le filtre « Règne » de la biodiversité annonce enfin son intitulé. Ces
  vérifications ne remplacent pas un essai réel au lecteur d'écran, qui reste à faire.

### La Visite sur une borne (CDI, portes ouvertes)

Ajouter **`?kiosque=1`** à l'adresse de l'application transforme l'écran en borne :

- Un **écran d'attente** affiche le nom du site et « Touche l'écran pour commencer ». Un geste
  ouvre la Visite. L'écran de connexion n'apparaît pas.
- **Après deux minutes sans geste**, l'écran d'attente revient. La durée se règle dans l'adresse :
  `?kiosque=1&inactivite=300` pour cinq minutes (entre 30 secondes et 30 minutes). Lire un
  tutoriel de l'établissement compte comme un geste. « Quitter la visite » revient aussi à
  l'écran d'attente.
- **Le visiteur suivant ne retrouve rien** : ni lieux vus, ni carte choisie, ni recherche, ni
  mascotte, ni taille du texte. Rien n'est supprimé sur le serveur.
- Les liens qui feraient quitter la Visite ne s'ouvrent pas.
- **Si un compte est connecté sur l'appareil**, l'adresse n'a aucun effet : personne n'est
  déconnecté, rien n'est effacé. Se déconnecter, puis recharger la page.
- Si la Visite sans compte est fermée dans les réglages, l'écran le dit, et se rouvre seul quand
  le réglage change.

## Les mascottes

- Chaque mascotte est un personnage animé (démarche, humeurs, célébrations) doté de
  **bulles de dialogue** contextuelles : elle commente les déplacements, l'ouverture
  d'une zone ou d'un repère, le marquage « vu »… La toucher la fait réagir.
- Elle se déplace **au clic** sur le plan — vers un **repère**, une **zone**, ou n'importe
  quel autre point du dessin — et retient sa position d'une visite à l'autre.
- **Une seule liste de mascottes.** Les mascottes livrées avec l'application et celles
  créées au studio « Packs mascotte » (une fois publiées) figurent dans la même liste et
  se règlent de la même façon : les unes comme les autres peuvent être proposées aux
  visiteurs et devenir la mascotte par défaut.
- **Une mascotte par défaut pour toute l'application**, quelle que soit la carte
  affichée. Chaque visiteur reste libre d'en changer — depuis le bouton « Guide » du bandeau
  de plan, ou son profil s'il a un compte — et ce choix vaut alors sur **toutes** les cartes.
- **Une ligne par personnage** : un personnage décliné en deux packs (« Gnome néon » et
  « Gnome néon (femme) ») n'occupe qu'une ligne du sélecteur, avec une case **« Version
  féminine »**. Le lien entre les deux packs se règle au studio (« Version féminine de… »).
- **Chargement léger** : la Visite ne télécharge au départ que le guide par défaut ; un autre
  guide est chargé au moment où on le choisit (une silhouette s'affiche le temps du
  chargement).
- **C'est le dernier choix qui compte** : changer de mascotte pendant la visite n'est plus
  écrasé par la préférence enregistrée dans le profil ; à l'inverse, modifier la
  préférence dans le profil s'applique immédiatement.
- **Avec un compte, la mascotte suit la personne, pas l'appareil** : le choix fait pendant
  la visite est enregistré dans le compte, donc retrouvé sur un autre poste ou téléphone —
  et une tablette partagée ne transmet plus le choix d'un élève au suivant. Sans compte,
  le choix est simplement mémorisé sur l'appareil.
- L'administrateur choisit la **mascotte par défaut** dans **Paramètres → Visite** : la page
  présente les mascottes proposées avec leur vignette animée, et un bouton
  « par défaut ». Si la mascotte par défaut choisie a depuis été retirée de la visite, la page
  le signale plutôt que de laisser deviner pourquoi les visiteurs en voient une autre ; les
  visiteurs reçoivent alors le premier guide proposé.
- **Publier et proposer dans la Visite sont deux réglages distincts**, tous deux au studio.
  **Publier** rend un pack disponible (Visite **et** mascottes d'équipe de Gnomes & Licornes).
  La case **« Proposé dans la Visite »** décide s'il figure dans le choix des visiteurs :
  la décocher retire un guide de la Visite **sans le retirer aux équipes du jeu**. Un pack non
  publié n'est jamais proposé, quelle que soit la case. Un pack nouvellement créé est proposé
  par défaut ; au passage à cette version, chaque pack a gardé son état d'avant. La liste
  exacte des guides de la Visite se règle donc au studio, pack par pack. Il n'y a toujours
  pas de liste de mascottes autorisées à tenir à jour : un pack ajouté plus tard porte sa
  propre case. C'est ce qui corrige un défaut
  ancien — une mascotte importée pouvait rester invisible parce qu'elle ne figurait pas dans une
  liste posée avant son arrivée.
- **Le sélecteur montre exactement les mascottes du studio**, ni plus ni moins — dans la visite,
  sur le plan de carte et dans « Mon profil ». Retirer une mascotte de la visite, ou la
  supprimer, la retire donc bien du choix offert aux visiteurs. Ce n'était pas le cas avant :
  les mascottes livrées avec l'application revenaient toutes au sélecteur quoi qu'on ait fait au
  studio, si bien que la liste proposée pouvait en compter dix-huit là où le studio en montrait
  trois — et enregistrer l'une de ces mascottes fantômes dans son profil échouait avec un
  message d'indisponibilité difficile à comprendre. Si quelqu'un avait choisi une mascotte
  depuis retirée, il retrouve simplement la mascotte par défaut.

## Ce que gère le professeur

- **Éditer les contenus** : directement dans la vue Visite — un panneau d'outils permet
  de dessiner des zones, poser des repères, puis remplir chaque fiche
  (textes, blocs éditoriaux, photos — importables depuis les photos de la carte de
  travail, l'ordre est réordonnable). Une case « Visible en visite » masque un lieu au
  public sans le supprimer : ses textes de visite ne sortent plus nulle part pour un élève, plan
  compris (le lieu y reste, sans ces textes), et un parcours de la Visite saute son étape. Une bascule « aperçu élève » montre le rendu final.
  Un enregistrement ne fait plus disparaître la page : le plan et la fiche en cours
  restent affichés, et seule une mention « Actualisation… » signale le rechargement.
- **La Visite reflète exactement la carte** : ses zones et repères **sont** ceux de la
  carte de travail, rien de plus, rien de moins. Un lieu créé sur la carte apparaît
  aussitôt en visite ; un lieu renommé, redessiné, déplacé ou dont l'emoji change est
  mis à jour aussitôt ; un lieu supprimé de la carte disparaît de la visite avec sa
  fiche. À l'inverse, une zone dessinée ou un repère posé depuis la vue Visite est
  **aussi ajouté à la carte**, et un renommage fait depuis la Visite modifie le lieu de
  la carte. Si ce lieu a été renommé, redessiné, déplacé ou a changé d'emoji sur la
  carte depuis l'ouverture de la fiche, l'enregistrement ne remplace pas ces changements
  en silence : l'application demande s'il faut écraser la version de la carte, ou ne
  rien enregistrer. Seuls les textes, blocs, photos, l'ordre et la case « Visible en visite »
  sont propres à la visite.
- **Supprimer un lieu se fait depuis la carte** : la fiche de visite n'a pas de bouton
  « Supprimer ». Pour cacher un lieu au public sans le supprimer, décocher « Visible en
  visite », ou cocher « Masquer sur : Visite » dans la fiche du lieu sur la carte — ce
  réglage est désormais respecté par la visite.
- **Outils de synchronisation** : l'**import sélectif** et le **réalignement complet**
  restent disponibles, mais ne servent plus qu'en rattrapage : le lien entre carte et
  visite est tenu en permanence.
- **Créer des mascottes** : l'onglet « Packs mascotte » offre un **studio visuel** —
  animations image par image, comportements (réactions périodiques, réaction au
  toucher), bulles de dialogue par événement, aperçu animé en direct, bibliothèque
  d'images partagée. Un pack se travaille en **brouillon** puis se **publie** (seuls
  les packs publiés, et cochés « Proposé dans la Visite », apparaissent en visite) ; le nom
  saisi au studio est le seul nom affiché (il remplace aussi le nom interne du pack à
  l'enregistrement) ; il s'exporte et s'importe en archive pour
  circuler entre établissements.
- **Le studio ne dépend pas de la carte affichée** : il n'y a qu'**une seule liste de
  packs** et **une seule bibliothèque d'images**, communes à toutes les cartes. Une
  mascotte créée ici est disponible partout dès sa publication — inutile de la
  recréer, de la dupliquer ou de l'exporter/réimporter pour une autre carte.
- **Une archive peut remplacer une mascotte livrée.** C'est le moyen de donner ses animations
  à une mascotte dont l'application n'a que la silhouette. À l'import, choisissez
  **« remplacer »** et désignez la mascotte livrée : c'est bien **elle** qui change, sous le même
  nom et au même endroit dans la liste — pas une dix-septième mascotte créée à côté. Si le
  résultat ne convient pas, **« Réinitialiser depuis l'origine »** défait l'import.
- **Une archive OLU prête à importer est fournie.** Elle couvre ses **vingt et un états**
  (repos, marche, course, parole, désignation, joie, saut, célébration, tour sur soi,
  observation attentive, examen de carte, recherche, salut, mise en garde, surprise, gravité, affection,
  contrariété, sommeil, repas, danse). Importée **en remplacement** de la mascotte livrée
  « OLU » depuis l'onglet « Packs mascotte », OLU cesse d'être une silhouette et s'anime partout
  où il apparaît. L'archive se refabrique à la demande à partir du dépôt ; demander à l'équipe
  technique.
- **Une seule liste, mascottes livrées comprises.** Le studio ne montre plus « les modèles
  intégrés » d'un côté et « les packs » de l'autre : toutes les mascottes sont dans la même
  liste et se modifient de la même façon. Chacune indique son origine — **Livrée** (fournie avec
  l'application) ou **Créée ici** — parce que c'est elle qui décide de ce qu'on peut en faire.
- **Une mascotte livrée s'ouvre et se modifie directement.** Plus besoin de « cloner pour
  modifier » : on peut l'essayer sans rien perdre, puisque **« Réinitialiser depuis l'origine »**
  lui rend à tout moment son apparence d'origine. Cette réinitialisation ne touche pas à sa
  publication : rendre l'apparence d'origine et remettre la mascotte en visite sont deux
  décisions distinctes.
- **Toutes les mascottes se suppriment, livrées comprises.** La suppression est retenue :
  l'application ne remet plus en place une mascotte livrée que vous avez effacée, même après une
  mise à jour. C'est donc **définitif** — ses images téléversées partent avec elle, et le studio
  n'offre pas de corbeille. Si vous voulez seulement la faire disparaître du choix des visiteurs,
  **retirez-la de la visite** : rien n'est perdu, il suffit de la republier.
  Un retour en arrière existe malgré tout, mais il passe par l'équipe technique (commande
  `npm run visit:mascots:restore`) : il rend aux mascottes livrées effacées leur **apparence
  d'origine**, pas les modifications que vous leur aviez apportées.
- **Vos modifications sont conservées** : une mise à jour de l'application ne réécrit jamais une
  mascotte que vous avez retouchée.
- **Dix mascottes livrées ne sont pas proposées aux visiteurs**, et c'est volontaire : leur
  fichier d'animation n'existe pas et n'a jamais été fourni avec l'application. Proposées, elles
  s'affichaient en dessin **parfaitement immobile**, sans que rien à l'écran ne l'explique — dix
  personnages promis animés dont pas un ne bougeait. Elles restent présentes au studio, marquées
  **Livrée**, modifiables et exportables ; il suffit de **les publier** pour les remettre au
  sélecteur le jour où les fichiers arrivent. Les six restantes sont réellement animées.
- **Pour créer une mascotte**, deux gestes, et plus aucune liste de modèles à côté : partir d'un
  **nouveau brouillon**, ou sélectionner une mascotte de la liste et la **dupliquer**. Dupliquer
  part de la mascotte telle qu'elle est réellement — images téléversées comprises — là où
  l'ancien menu « Partir d'un modèle livré » repartait de la version d'usine. Ce menu affichait
  en haut de la liste seize noms qu'on ne pouvait ni ouvrir ni supprimer : c'était, à l'écran,
  une seconde liste. Il a disparu.
- **Suivre la fréquentation** : un tableau de bord donne sessions, lieux vus et taux de
  parcours complets, en séparant élèves connectés et visiteurs anonymes. Pour les visiteurs
  anonymes, deux lignes : les dernières **24 heures** (progressions encore en mémoire), et les
  **30 derniers jours** en **compteurs agrégés** — par jour et par carte, sans aucun
  identifiant (une session au premier lieu vu, une visite terminée quand tous les lieux de la
  carte sont vus). Les progressions anonymes s'effaçant au bout de 24 heures, c'est la seule
  mesure qui dure ; elle ne compte que les visites postérieures à cette version.

## OLU, le narrateur de l'aide

À ne pas confondre avec les mascottes de la Visite : **OLU** est le personnage qui accompagne
l'**aide** de l'application (les panneaux « ? ») et les **visites guidées** des onglets — ces
petites séquences d'étapes qui présentent un écran à la première ouverture. Il n'apparaît jamais
de lui-même : uniquement quand on ouvre l'aide, ou qu'on lance une visite guidée.

### Ce que voit l'utilisateur

- Dans une **visite guidée** : un portrait à gauche de la bulle de texte, son nom au-dessus de la
  bulle, et une expression qui change selon l'étape (il présente, il désigne un élément, il
  invite à explorer…). Sur petit écran, le portrait devient un médaillon pour ne pas manger la
  largeur du texte.
- Dans un **panneau d'aide** : un petit visage dans l'en-tête, discret et sans animation.
- **Dans Gnomes & Licornes** : le même OLU accompagne l'ouverture des feuillets du carnet de
  voyage et les encadrés d'aide du jeu (voir le [guide du MJ](../gl/guide-du-mj.md)).
- **Le portrait ne porte jamais d'information** : tout ce qui compte est écrit dans le texte. Les
  lecteurs d'écran l'ignorent, et l'aide fonctionne à l'identique s'il n'y a aucune image.

### À la première connexion, il se présente

Un nouveau venu est accueilli par **trois bulles** au centre de l'écran : OLU se présente,
dit ce qu'on fait dans l'application, et indique où le retrouver. Elles ne désignent aucun
bouton — à la première seconde, montrer un élément qu'on n'a pas appris à lire n'apprend
rien.

Cet accueil est joué **une seule fois par compte**, avant toute visite guidée
d'onglet — sur n'importe quel appareil où l'on se connecte — et le professeur en lit
une version qui lui est propre. Il suit le même interrupteur que les visites guidées :
les désactiver le désactive aussi. Sans compte (visite invitée), la mémoire reste
locale à l'appareil.

### Comment OLU parle

Les textes de l'aide et des visites guidées sont écrits **à sa voix**, à la première personne.
Concrètement, ce que lisent élèves et professeurs :

- **Il dit « je », il tutoie.** OLU est un **jeune explorateur** — le renard au sac à dos, au
  tapis de couchage et à la boussole. Il a parcouru le site en long et en large, il y retourne
  sans se lasser, et il a envie de montrer ce qu'il y a vu. « Voilà la carte. Je l'ai arpentée dans
  tous les sens et je m'y perds encore une fois sur deux — mais avec beaucoup d'assurance. »
- **Espiègle et blagueur, mais toujours gentil.** Il glisse une pointe d'humour en fin de bulle.
  **La cible, c'est toujours lui** : il se perd, il taille deux branches de trop, il fait tomber
  son carnet dans la mare. Il ne se moque jamais de la personne qui lit, ni d'une erreur qu'elle
  vient de faire.
- **Il sait se taire.** Pas de plaisanterie sur les permissions, les avertissements et les
  passages graves : un personnage qui blague partout finit par ne plus être cru quand ça compte.
- **Curieux et motivé, jamais niais.** L'humour ne l'empêche pas d'être juste : il observe bien,
  il ne survend rien, et il ne dit pas de bêtises pour faire jeune. L'information vient toujours
  en premier, la pointe après — qui lit en diagonale a quand même le renseignement.
- **Court** : une à trois phrases par bulle, jamais plus. Aucun emoji dans ses textes : ce qu'il
  ressent passe par le portrait, pas par des symboles. Les points d'exclamation restent rares —
  l'élan vient des mots, pas de la ponctuation.
- **Bienveillant et lucide, avec de l'humour léger.** Il ne félicite pas pour rien, ne dramatise
  pas, et ne commente pas ses propres traits d'esprit.
- **Au plus un passage grave par visite guidée** — sur ce que le jardin engage dans la durée, par
  exemple. Chez lui, cela sonne comme de l'émerveillement plus que comme une leçon. C'est
  volontairement rare : répété, le procédé deviendrait moralisateur.
- **Côté professeur, il change de sujet, pas de ton.** Là où l'élève lit « quoi observer », le
  n3boss lit « quoi organiser » — même voix, propos différent.
- **Les infobulles restent neutres.** Les petits textes au survol d'un bouton (« Zoomer pour voir
  le détail. ») décrivent une fonction : on les lit la main déjà sur le bouton, il n'y a pas de
  place pour une voix. Même chose pour les messages de tracé sur la carte et les indicateurs de
  connexion.

### Où OLU parle, au-delà de l'aide

Depuis la reprise des textes d'apprentissage, c'est **OLU** qui accompagne aussi le quiz et les
validations — dans ForetMap comme dans Gnomes & Licornes, puisque les deux partagent les mêmes
écrans :

- **Le contrôle de compréhension** : l'annonce avant les questions (« Avant de te laisser valider
  « Le compostage », une question sera posée — histoire d'être sûr. »), l'en-tête du panneau de
  question, la progression après une bonne réponse, et le mot de fin quand la validation s'ouvre.
- **Le retour après une réponse**, quand la question ne porte pas de texte écrit par un
  professeur. Sur une erreur, OLU reste **chaleureux et sobre** : il dit que ce n'est pas la bonne,
  il renvoie à la fiche, et il ne commente jamais le choix qui vient d'être fait. Dans le contrôle
  de compréhension de ForetMap, il nomme le contenu à relire (fiche, tutoriel ou définition).
- **Les fenêtres de validation** (« J'ai appris ce terme », « Espèce découverte », « Marquer comme
  lu ») : une remarque d'OLU s'affiche **sous** la phrase d'engagement, jamais à sa place.
- **Le sous-titre du Quiz libre.**

Trois choses ne changent pas, et c'est voulu :

- **Le texte écrit par un professeur gagne toujours.** Le retour rédigé sur une question s'affiche
  tel quel ; la voix d'OLU ne sert que là où rien n'a été écrit.
- **Les avertissements restent neutres** : le verrou après erreur, le décompte des essais restants
  et les règles du contrôle gardent leur formulation factuelle. OLU ne plaisante pas là-dessus —
  c'est ce qui fait qu'on le croit quand il annonce un blocage.
- **Les boutons et la case à cocher sont inchangés.** « Espèce découverte », « Appris », « Je
  confirme avoir lu et compris » : un bouton ne parle pas, et la case est une phrase dite par
  l'élève, pas par OLU.

Pour éviter la lassitude — un retour de quiz se relit des dizaines de fois dans une heure —
chaque message existe en **plusieurs formulations**, choisies d'après la question ou la fiche
concernée. Le texte reste le même tant qu'on est sur le même écran ; il change d'une question à
l'autre.

> ⚠️ **Ces textes-là ne sont pas modifiables** depuis les Paramètres, contrairement aux bulles
> d'aide et aux visites guidées. Pour peser sur ce que lit un élève après une réponse, le levier
> est le **retour rédigé sur la question elle-même**, dans l'éditeur de QCM : il prend le pas sur
> tout le reste.

### Modifier ce que dit OLU

Deux endroits, deux droits :

- **Paramètres → Aide & découverte → Bulles d'aide** : les panneaux « ? » et les infobulles.
  Demande la permission « Lecture / Édition paramètres admin ».
- **Paramètres → Aide & découverte → Visites guidées** : les textes des visites guidées, étape
  par étape. Demande la permission **« Édition visites guidées »**, accordée d'office à
  l'administrateur et **attribuable à un profil professeur** depuis « Profils & utilisateurs →
  Profils RBAC ». Un professeur qui ne reçoit que ce droit voit l'onglet Paramètres, mais
  **uniquement** cette section.

Dans l'écran des visites guidées :

- Chaque visite est un onglet ; ses étapes s'y présentent l'une sous l'autre, avec le titre, le
  texte élève et, quand elle en prévoit un, le texte professeur.
- **Un champ laissé vide affiche le texte livré avec l'application**, montré en filigrane.
  Effacer un champ est donc le geste pour revenir au texte d'origine — il n'y a rien d'autre à
  faire, et rien n'est conservé en base.
- La première section, **« Étape commune »**, est la dernière étape de _toutes_ les visites (celle
  qui rappelle le bouton « ? »). Réécrite là, elle change partout : c'est voulu, elle n'existe
  qu'en un seul exemplaire.
- L'enregistrement est **automatique**. « Tout réinitialiser » efface les réécritures et rend les
  textes livrés.
- **Seuls les textes sont modifiables.** L'élément d'écran que l'étape désigne, la position de la
  bulle et l'expression du portrait restent définis dans l'application : une erreur de saisie ne
  peut donc pas faire disparaître une étape.

> Améliorer un texte livré reste visible partout où personne ne l'a réécrit : seules les
> réécritures effectives sont conservées, champ par champ.

### Ce que règle l'administrateur

Onglet **Paramètres → Aide & découverte → Narrateur OLU**. **Ce réglage vaut pour les deux
applications** : ForetMap et Gnomes & Licornes affichent le même OLU, avec les mêmes portraits,
et il n'y a donc qu'une seule saisie à faire — ici.

- **L'interrupteur** : éteindre OLU retire portrait et nom partout — GL compris —, sans toucher
  aux textes. Les images affectées sont conservées : on peut le rallumer à tout moment.
- **Le nom affiché** au-dessus des bulles, et la **silhouette de repli** : un dessin utilisé quand
  aucune image n'est disponible. Il ne coûte rien à charger et garantit qu'aucun écran ne reste
  vide.
- **Les portraits, par expression** (huit : Neutre, Parle, Montre, Content, Vigilant, Cherche,
  Grave, Complice). Chaque expression indique ce qu'elle affichera réellement : sa propre image,
  à défaut celle de « Neutre », à défaut la silhouette. **Fournir la seule expression « Neutre »
  suffit donc pour commencer** — les autres s'appuient dessus.
- **Deux façons d'illustrer** : « Importer » envoie un fichier depuis l'ordinateur (il rejoint la
  médiathèque ForetMap et s'affecte dans la foulée), « Choisir… » reprend une image déjà présente
  dans la médiathèque.
- **Un aperçu en situation** montre le rendu dans les deux surfaces (visite guidée et panneau
  d'aide) avant que quiconque ne le voie.
- L'enregistrement est **automatique**. Un bouton « Réinitialiser le narrateur » revient aux
  valeurs d'origine (les images restent dans la médiathèque).

Format conseillé pour un portrait : **WebP à fond transparent, 256 × 320 px, moins de 30 Ko**.
Au-delà, l'application le signale : sur le réseau d'un lycée, le poids se paie à chaque ouverture.

## ⚠️ Points d'attention

> ⚠️ **Point d'attention** — **Borne et contenus d'un autre site.** Les gestes faits dans une vidéo
> ou une page d'un autre site affichée dans la Visite ne sont pas vus par la borne : l'écran
> d'attente peut revenir pendant la lecture. Allonger la durée dans l'adresse si besoin.

> ⚠️ **Point d'attention** — Si l'appareil demande de **réduire les animations**, la mascotte
> se téléporte, la fiche s'ouvre et se referme sans animation, et la mascotte ne saute plus de
> joie quand on découvre un lieu (sa bulle s'affiche toujours).

> ⚠️ **Point d'attention** — **La mascotte ne suit pas le GPS** : elle se déplace
> au clic sur le plan (lieu ou point libre). En revanche, si le plan de visite est **calé**, le
> bouton **« Me situer »** peut afficher la position réelle (et **« Orienter »** /
> l'échelle si les réglages le permettent), comme sur la carte de travail et le Plan
> Lyautey. Une visite « guidée pas à pas par la position » (mascotte qui avance toute
> seule sur le terrain) reste une évolution à demander.

> ⚠️ **Point d'attention** — **« Y aller » n'est pas un itinéraire.** C'est une direction à vol
> d'oiseau et une distance : la Visite ne connaît pas les chemins du jardin, et une direction
> honnête vaut mieux qu'un trajet inventé. Le bouton **n'apparaît pas** tant que la
> géolocalisation n'est pas activée sur la carte : sans calage ni suivi GPS, aucune position ne
> peut être placée sur le plan, et un bouton éteint promettait une action impossible.
> Un vrai calcul de trajet supposerait de tracer les allées : c'est une évolution à demander.

> ⚠️ **Point d'attention** — Les contenus de visite n'acceptent que des **images**
> (pas d'audio ni de vidéo), et la progression d'un invité anonyme est **éphémère**
> (~24 h) : elle n'est pas transférée s'il crée ensuite un compte.

> ⚠️ **Point d'attention** — **OLU n'a pas de mémoire.** Il redit le même texte à chaque
> ouverture, qu'on ait déjà lu la bulle dix fois ou jamais. C'est assumé : faire varier ses
> textes selon ce qui a déjà été consulté doublerait le corpus à écrire et à relire. Si le
> besoin se confirme à l'usage, c'est une évolution à demander.

> ⚠️ **Point d'attention** — Les packs mascotte n'ont pas d'historique de versions :
> publier écrase l'état précédent (exporter une archive avant les grands changements fait
> office de sauvegarde).

> ⚠️ **Point d'attention** — Lors du passage à une visite qui reflète la carte, les lieux
> qui n'existaient que dans la visite (des essais, comme « permanence 1 », « VIE SCOLAIRE
> COLLEGE » ou « cantine college ») ont été **supprimés avec leurs fiches**, et les lieux
> de la carte absents de la visite y ont été ajoutés, visibles, avec la description de la
> carte comme accroche. Les photos de ces fiches supprimées ne sont plus affichées nulle
> part, mais leurs fichiers restent sur le serveur.

> ⚠️ **Point d'attention** — La Visite a **son propre** réglage de catégories affichées par
> défaut (Paramètres → Visite), commun à toutes les cartes de la visite ; les catégories
> affichées par défaut ou cachées **par carte** (Paramètres → Cartographie → Cartes) ne
> concernent que la carte de travail. Dès que des catégories sont cochées d'office pour la
> Visite, un lieu **sans catégorie** n'y apparaît plus, alors que la page Carte et zones
> indique qu'un lieu sans catégorie reste visible partout. Donner une catégorie aux lieux à
> montrer en visite évite la surprise ; l'harmonisation des deux comportements est une
> évolution à demander.

> ⚠️ **Point d'attention** — « Toutes les cartes actives sauf le plan de l'établissement »
> est le comportement quand la **liste des cartes ouvertes aux invités** est vide, ce qui est
> le cas par défaut. Une liste explicite peut remplacer ce choix automatique, mais ce
> réglage **n'a pas d'écran** dans les Paramètres : le modifier demande l'équipe technique.

En visite invitée, l’affichage biodiversité est **toujours Collège** (pas d’outils lycée /
université), quel que soit le réglage de la carte — voir
[Niveaux pédagogiques biodiversité](niveaux-pedagogiques-biodiversite.md).

## Pour aller plus loin

[Présentation générale](presentation.md) · [Carte et zones](carte-et-zones.md) · [Niveaux pédagogiques biodiversité](niveaux-pedagogiques-biodiversite.md) (visite invitée = affichage Collège) · [Sommaire](../README.md)
