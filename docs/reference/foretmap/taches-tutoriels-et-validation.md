# ForetMap — Tâches, tutoriels et validation

> **Public de ce document : professeurs et administrateurs.**
> Il décrit ce que l'application fait aujourd'hui, sans jargon technique.
> Retour au sommaire : [../README.md](../README.md) · Vue d'ensemble : [presentation.md](presentation.md)

## À quoi ça sert

Les tâches sont le **moteur pédagogique** de ForetMap : elles transforment l'entretien de
la forêt comestible en activités que les élèves choisissent, réalisent et documentent, et
que les professeurs valident. Chaque validation fait progresser l'élève vers le palier
suivant (novice 🪨 → avancé 🌿 → chevronné 🏆). Les **tutoriels** complètent le dispositif :
des fiches pratiques (arrosage, compostage, taille…) reliées aux tâches et aux lieux du
jardin, que l'élève lit avant d'agir.

## Qui l'utilise

- **L'élève** consulte les tâches, se positionne dessus, les réalise, les marque faites
  avec un commentaire et une photo, lit les tutoriels — et, à partir du palier « avancé »,
  propose ses propres idées de tâches.
- **Le professeur** crée les projets et les tâches, affecte des groupes, importe en masse,
  programme les récurrences, valide (ou remet au travail) et rédige les tutoriels.
- **Le visiteur** n'a pas accès aux tâches (ni pour s'inscrire, ni pour proposer).

## Les projets de tâches

Un **projet** regroupe des tâches d'une même carte sous un intitulé commun (« Semis de
printemps », « Chantier compost »…). Il porte un titre, une description, sa carte, et
peut être relié à des zones, des repères et des tutoriels. Le professeur peut réordonner
les tâches à l'intérieur du projet, le dupliquer (les copies repartent « disponibles »)
et le mettre **en attente** (les inscriptions des élèves sont alors fermées sur toutes
ses tâches).

Les tâches d'un projet apparaissent **à deux endroits** dans l'écran Tâches :

- dans la **section de leur statut** (« À faire », « En cours », « Mes tâches »…), parmi les
  autres tâches — mais avec une **carte à la couleur de leur projet** (filet coloré à gauche,
  fond teinté) et un **bandeau** au-dessus du titre qui donne le nom du projet et, s'il y a
  lieu, l'étape ;
- dans la **case du projet**, dans le bloc « Projets », qui porte le même filet coloré.

**Une couleur par projet** : chaque projet reçoit automatiquement l'une de dix couleurs
(bleu, orange, rose, turquoise, moutarde, brique, indigo, olive, brun, violet). Elle ne dépend
pas des filtres et reste la même d'une séance à l'autre (elle peut seulement changer quand un
projet plus ancien de même couleur est supprimé ou archivé). Deux projets n'ont jamais la même couleur tant
qu'il y en a dix ou moins ; au-delà, des couleurs se répètent. La couleur n'est pas encore
modifiable à la main.

Les cases de projets sont **repliées par défaut** : on voit le titre, les lieux liés et le
nombre de tâches. Un appui sur le titre **déploie** la case et montre toutes les tâches du
projet regroupées (comme l'affichage ouvert d'auparavant). Un nouvel appui la replie.

### Numéroter les étapes et réordonner les tâches

**Numéroter** : pour imposer un ordre, commencez le titre des tâches par un numéro
(« 1 Récupérer la terre… », « 2. Tamiser… », « Étape 3 : … »). Dans la case du projet, les
tâches s'affichent alors **dans l'ordre des numéros**, et chaque carte porte « Étape 1 »,
« Étape 2 »… Les tâches sans numéro viennent après.

**Tâches en parallèle** : donnez le **même numéro** à des tâches qui peuvent se faire en même
temps (deux tâches « 2 … », ou « 2a … » et « 2b … »). Elles se suivent dans la liste et portent
la mention « **Étape 2 · en parallèle** ».

La numérotation n'est prise en compte que si **au moins deux** tâches du projet sont
numérotées : une tâche isolée comme « 3 graines par godet » ne déclenche rien. Un nombre à
quatre chiffres (une année) n'est jamais lu comme une étape.

**Réordonner (liste générale)** : le professeur qui gère les tâches dispose de **flèches ↑ ↓**
à gauche de chaque carte dans les sections (« À faire », « En cours », etc.). Elles
changent l'**ordre d'apparition** des tâches les unes par rapport aux autres ; cet ordre est
**conservé** après un rechargement.

**Réordonner dans un projet** : dans la case d'un projet dépliée, on peut aussi
**glisser-déposer** (souris) ou utiliser les **flèches ↑ ↓**. Les phases du projet
**ne bloquent plus** ces flèches : une tâche peut monter ou descendre d'une phase à l'autre.
Dans un projet numéroté, on ne réordonne toujours qu'**à l'intérieur d'une même étape**
(par exemple entre deux tâches « 2 ») : pour faire changer une tâche d'étape, modifiez le
numéro au début de son titre. L'affichage peut encore **regrouper** les tâches par phase
pour la lecture.

Le statut « **terminé** » d'un projet est **automatique** : dès que toutes ses tâches sont
faites ou validées, le projet passe terminé — et il redevient actif si une nouvelle tâche
s'y ajoute. La **validation** d'un projet, elle, est une décision manuelle du professeur.

### Le type d'un projet et ses cinq phases

À la création ou à la modification d'un projet, le professeur peut choisir son **type** :
**Aménagement** (transformer un lieu), **Construction** (fabriquer un objet ou une structure
durable), **Dispositif technique** (capteurs, pompe, énergie…), **Événement** (visite,
journée) ou **Campagne** (une même action répétée sur une période). Le formulaire rappelle
aussi les **cinq phases** d'un projet, dans l'ordre :

| Phase          | Ce qu'on y fait                                       |
| -------------- | ----------------------------------------------------- |
| 📐 Concevoir   | observer, mesurer, proposer, décider                  |
| 🧰 Préparer    | réunir le matériel, faire les plans, dégager la place |
| 🏗️ Réaliser    | faire le travail lui-même                             |
| 🧪 Tester      | vérifier, mesurer, ajuster                            |
| 🗣️ Transmettre | documenter, étiqueter, expliquer, guider              |

**Découper un projet en phases** : dans le formulaire d'une tâche, dès qu'un projet est
choisi, un champ « **Phase dans le projet** » apparaît. Une tâche sans projet n'a pas de phase,
et une tâche qui quitte son projet perd la sienne.

**Lire la frise** : dans la case du projet, une frise de cinq segments montre, pour chaque
phase, le nombre de tâches **validées sur le total**. La **phase en cours** — la première qui
n'est pas terminée — est mise en évidence (▸). Une phase **sans aucune tâche** apparaît en
**pointillé**, avec l'infobulle « Aucune tâche prévue pour cette phase » : c'est un signal
pédagogique, la phase « Transmettre » étant la plus souvent oubliée. Quand la case est
dépliée, les tâches sont **regroupées par phase**, puis « Sans phase ». La frise ne s'affiche
que si au moins une tâche du projet a une phase.

## La fiche d'une tâche

Chaque tâche décrit précisément le travail attendu :

| Élément              | Détail                                                                                                                                                                                               |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Titre et description | Le titre est obligatoire ; la description accepte la mise en forme.                                                                                                                                  |
| Image                | Une photo de couverture illustrative (facultative).                                                                                                                                                  |
| Lieux                | Une ou **plusieurs** zones et repères de la même carte — la tâche apparaît sur ces lieux.                                                                                                            |
| Niveau de danger     | Sans danger · Danger potentiel · Dangereux · Très dangereux.                                                                                                                                         |
| Niveau de difficulté | Facile · Moyen · Compliqué · Super compliqué.                                                                                                                                                        |
| Degré d'importance   | Pas important · Peu important · Modéré · Important · Urgent ! (l'importance sert au tri de la liste ; « Urgent ! » ouvre en plus l'encart du même nom, voir ci-dessous).                             |
| Élèves requis        | Le nombre de places **ouvertes aux élèves** : quand elles sont prises, un élève ne peut plus s'inscrire tout seul. L'équipe pédagogique peut encore en inscrire au-delà.                             |
| Mode de validation   | **Individuel** (un élève termine la tâche pour tous) ou **collectif** (chaque inscrit doit marquer sa part faite).                                                                                   |
| Dates                | Une **date de départ** (avant elle, impossible de s'inscrire) et une **date limite** (affichée en « Dans N jours / En retard »).                                                                     |
| Référents            | Des professeurs (ou élèves expérimentés) « à qui s'adresser » ; recommandés si la tâche est difficile ou dangereuse.                                                                                 |
| Tutoriels liés       | Les fiches pratiques à lire avant de commencer.                                                                                                                                                      |
| Espèces liées        | Les êtres vivants du catalogue concernés par la tâche.                                                                                                                                               |
| Séance liée          | Optionnel : une séance pédagogique à suivre ; la carte de la tâche affiche « Lancer la séance ». Terminer la séance ne valide pas la tâche.                                                          |
| Récurrence           | Aucune (tâche unique), hebdomadaire, toutes les 2 semaines, ou mensuelle.                                                                                                                            |
| Métier               | Ce qu'on fait avec les mains : 🪴 Jardinage · 🐞 Soin aux animaux · 🧽 Entretien du lieu · 🔨 Bricolage · ⛏️ Terrassement · 📦 Rangement et logistique · 🔌 Électronique et code · 📣 Communication. |
| Format               | La durée et la forme : ⚡ **Flash** (moins de 15 min) · 🔁 **Routine** (régulière, consigne connue) · 🛠 **Séance** (environ une heure).                                                              |
| Phase                | Seulement pour une tâche d'un projet : sa place dans la démarche (voir ci-dessus).                                                                                                                   |

Si une tâche compliquée ou dangereuse n'a pas de référent, un avertissement invite
l'élève à demander l'accord de l'équipe pédagogique avant de commencer.

### Choisir un métier et un format

À la **création** d'une tâche, le métier (grille de huit boutons) et le format (trois
boutons) sont **obligatoires**. Ils sont **pré-remplis** d'après le titre et la description,
avec la mention « **suggéré** » tant que le professeur n'y a pas touché : « Nettoyer les gants »
propose 🧽 Entretien du lieu et ⚡ Flash, « Réparer les bordures » ⛏️ Terrassement et 🛠 Séance.
Un appui sur un autre bouton remplace la suggestion. La suggestion n'est jamais une décision :
un titre qu'elle ne reconnaît pas ne reçoit aucune proposition.

- Une tâche **récurrente** est toujours une **Routine** : les deux autres formats sont grisés.
- En **modifiant** une tâche ancienne qui n'a pas encore de métier, la suggestion s'affiche à
  côté du champ (« Suggestion : 🪴 Jardinage — Appliquer ») sans être imposée ni bloquer
  l'enregistrement.
- Si une **Séance** demande **6 élèves ou plus**, ou si sa description dépasse 1 500
  caractères, le formulaire suggère, sans bloquer : « Cette tâche ressemble à un projet : la
  découper en étapes ? »
- Sur les tuiles, deux **étiquettes** discrètes rappellent le métier et le format
  (« 🪴 Jardinage · ⚡ Flash »), avant les pastilles de niveau. Le mot « badge » est réservé
  aux récompenses (voir [badges.md](badges.md)).
- Une proposition d'élève peut porter un métier et un format suggérés ; le professeur les
  vérifie en l'acceptant.

## L'encart « 🚨 Urgent ! »

Les tâches marquées **« Urgent ! »** sont regroupées en haut de l'écran Tâches, dans un
encart à elles — elles n'apparaissent donc pas dans la section de leur statut tant qu'elles
y figurent. **Elles restent visibles dans la case de leur projet** (compteur et liste
dépliée), comme les autres tâches du projet. **Une tâche urgente quitte cet encart dès
qu'elle est validée** (directement, ou parce que son projet a été validé) : elle rejoint
alors « ✅ Validées » côté professeur, « ✅ Récemment validées » côté élève. Une tâche
« Terminée » (en attente de validation) ou « Proposée » reste, elle, dans l'encart :
quelque chose est encore attendu de l'équipe pédagogique.

## Ordre des sections sur l'écran Tâches

Hors filtres actifs, l'écran Tâches présente d'abord l'encart **« 🚨 Urgent ! »** (s'il y a
des tâches urgentes encore à traiter), puis :

- **Côté professeur** : « Propositions », puis **« À faire »**, puis **« En cours »**, le
  bloc des projets, « En attente de validation », « En attente », « Validées ».
- **Côté élève** : « Mes tâches », puis **« Tâches à faire »**, puis **« En cours (déjà
  prises) »**, « Mes propositions », le bloc des projets, « En attente de validation »,
  « En attente », « Récemment validées ».

Les tâches **à faire** passent donc **avant** celles **en cours** : on voit d'abord ce qui
reste libre, puis ce qui tourne déjà. **Dans chaque section**, l'ordre est celui choisi
avec les flèches (ou, à défaut, l'importance puis l'échéance). Dans la **case d'un projet**,
l'ordre est celui du réordonnancement manuel (ou des numéros d'étape).

## Les tâches à valider passent en premier

Pour toute personne **autorisée à valider les tâches** (en général les professeurs, et tout
rôle à qui ce droit a été donné), l'écran Tâches met en avant ce qui attend sa décision :

- la section **« ⏳ En attente de validation »** s'affiche **en tête**, juste après les
  « Propositions » des élèves (côté professeur) et **avant** « À faire » et « En cours » ;
- dans les autres regroupements qui mélangent plusieurs statuts — l'encart « 🚨 Urgent ! »,
  « Mes tâches » et les résultats filtrés — les tâches terminées en attente de validation
  sont **placées en haut**, le reste gardant son ordre habituel.

**Exception — case d'un projet** : l'ordre manuel (glisser-déposer / flèches, y compris
entre phases) et les étapes numérotées du titre l'emportent toujours. Une tâche
« terminée » n'est **pas** remontée en tête de la case au détriment de cet ordre.

Les personnes sans ce droit voient l'ordre habituel : « En attente de validation » reste
plus bas, après les tâches sur lesquelles elles peuvent agir.

## Retrouver une tâche : recherche, filtres et affichage

L'écran Tâches propose une **barre de recherche**, un **bouton « ⚙️ Filtres »** et un
**choix d'affichage** (tuiles 🧩, liste 📄, condensé 📋). Ces trois éléments tiennent sur
une seule ligne : les tâches restent visibles dès l'ouverture de l'écran, sans avoir à
faire défiler la page.

- **Le premier champ n'est pas un filtre, c'est la carte affichée.** Le choisir **bascule
  l'application sur cette carte** (la carte de l'onglet Carte change aussi), puis la liste
  montre les tâches qui s'y trouvent. C'est volontaire : les tâches, zones et repères sont
  chargés **carte par carte**. Tant que ce champ était un filtre, choisir « N3 » alors que la
  forêt comestible était affichée vidait la liste — les tâches de N3 n'étaient pas chargées,
  donc aucune ne pouvait correspondre. Pour la même raison, l'ancienne entrée « Toutes
  cartes » a disparu : elle ne montrait jamais que la carte du moment.
- **Les filtres** (lieu, projet, groupe pour le professeur, catégorie « Urgent ! »,
  statut) s'ouvrent d'un appui sur « ⚙️ Filtres ». Sur ordinateur ils se déplient sous la
  barre ; sur téléphone et tablette ils s'affichent dans une **feuille basse** (la même
  que sur la carte et dans Gnomes & Licornes) : elle s'ouvre à mi-hauteur, une poignée
  permet de la tirer en plein écran ou de la réduire, la glisser vers le bas — ou le bouton
  retour du téléphone — la referme, et « Voir les N tâches » applique. Aucun filtre n'a
  disparu : ils sont simplement rangés.
- **Métier et format** : dans les filtres, deux rangées de boutons permettent d'en choisir
  **plusieurs** (par exemple 🪴 Jardinage et 🐞 Soin aux animaux). Ces choix sont gardés
  tant que l'onglet du navigateur reste ouvert.
- **« ⚡ J'ai 15 minutes »** : ce raccourci, toujours visible dans la barre, ne garde que les
  tâches **Flash encore disponibles** — à faire, avec des places libres. Idéal pour un élève
  qui a un moment entre deux activités.
- **Le nombre de filtres posés** s'affiche sur le bouton, et chaque filtre actif apparaît
  en **étiquette** sous la barre (« Lieu : 🐝 Ruche », « Statut : Terminée (à valider) »…).
  Un appui sur l'étiquette retire ce filtre ; « Tout effacer » les retire tous. C'est le
  garde-fou contre la liste qui semble vide alors qu'un filtre oublié la restreint.
- **Le filtre de statut** propose, en plus des états habituels, **« Terminée (à valider) »**
  (les tâches qui attendent une décision) et **« En retard »** : les tâches encore à faire ou
  en cours dont la date limite est dépassée. Une tâche dont le projet est en attente ou clos
  n'est pas en retard ; les avis, les rappels du matin et le connecteur comptent de même.
- **Arriver depuis une notification ou un lien direct** : la liste retire d'abord les
  filtres qui pourraient cacher la tâche, pose le bon statut (« Terminée (à valider) » pour
  une tâche à valider, « En retard » pour un rappel de retard…), puis **amène la tâche à
  l'écran et l'encadre quelques secondes** pour qu'on la repère d'un coup d'œil. En bas de
  chaque carte de tâche, une petite icône de lien **copie** ce lien direct dans le
  presse-papiers.
- **L'affichage** est mémorisé d'une visite à l'autre. À la toute première visite, les
  écrans étroits (téléphone) démarrent en **condensé** — une ligne par tâche — pour en
  montrer davantage d'un coup ; les grands écrans démarrent en **tuiles**. Chacun peut en
  changer à tout moment.
- Sur ordinateur, le panneau de filtres reste **déplié par défaut** ; s'il est replié, ce
  choix est retenu.

## Le cycle de vie d'une tâche

Une tâche passe par des états visibles de tous : **Disponible** → **En cours** →
**Terminée** → **Validée** (plus deux états particuliers : **Proposée** et **En attente**).

### Du point de vue de l'élève

1. **Se positionner** : sur une tâche disponible, l'élève clique « ✋ Je m'en occupe ».
   La tâche passe « En cours ». L'inscription est refusée si la tâche est validée, en
   attente, complète, encore **proposée** (« Idée encore en discussion ») ou déjà
   **terminée** (« C'est déjà plié pour celle-ci » — depuis le 19/11/2026, même par un
   appel direct au serveur, et même si deux inscriptions arrivent en même temps), si son projet est en attente/terminé/validé, si la date de départ
   n'est pas atteinte — ou si l'élève a atteint son **plafond de tâches actives**
   (réglable par profil ; un message clair lui demande de se retirer d'une tâche ou
   d'attendre une validation). La carte de la tâche et la fenêtre d'un lieu suivent la même
   règle : le bouton n'y est que si l'inscription est possible, et les **places restantes**
   comptent tous les inscrits, même ceux dont le nom est masqué. Deux élèves qui portent le
   même nom ne sont jamais confondus.
2. **Se retirer** : « ↩️ Me retirer » reste possible tant que la tâche n'est ni terminée
   ni validée — donc même une fois le travail commencé.
3. **Marquer faite** : « ✅ Marquer terminée », avec un **commentaire et/ou une photo**
   en guise de preuve (les deux sont facultatifs, mais recommandés ; la fenêtre le dit, et
   l'élève peut valider tout de suite). Le commentaire est limité à **5 000 caractères**
   (au-delà, le marquage est refusé avec un message clair et rien n'est enregistré). Sur téléphone, dans « Mes tâches », le bouton est
   **visible sur la carte repliée** : plus besoin de la déplier ni de faire défiler sous la
   barre du bas (depuis le 17/11/2026). En mode collectif,
   chaque inscrit marque **sa** part ; la tâche n'est « Terminée » que quand tout le
   monde a fini.
4. **Attendre la validation** : la tâche apparaît chez le professeur dans « En attente
   de validation ».

**Sans réseau sur le terrain** (depuis septembre 2026) : « Marquer terminée » fonctionne
même quand le réseau manque. Le marquage — et son **commentaire** — est **gardé sur
l'appareil** et envoyé tout seul au retour du réseau ; l'élève lit « Pas de réseau : ta tâche
est notée faite et partira toute seule. », et la carte de la tâche affiche « Notée faite —
partira au retour du réseau » à la place des boutons. Quand l'envoi réussit, un message le
confirme. Deux situations particulières sont annoncées clairement à l'élève :

- **La tâche a été validée ou mise en attente entre-temps** par le professeur : le compte
  rendu est bien enregistré dans le journal, mais la tâche ne revient pas à « Terminée ».
  L'élève lit « … avait déjà été validée entre-temps : ton rapport est bien enregistré » ou
  « … a été mise en pause entre-temps : ton rapport est enregistré, mais la tâche reste en
  pause ». Même message s'il marque la tâche depuis un écran resté ouvert.
- **Le serveur refuse le marquage** (tâche archivée, inscription retirée, tutoriel lié
  jamais lu…) : l'élève en est prévenu. S'il avait écrit un **commentaire** ou pris une
  **photo**, ils ne sont pas perdus : le commentaire reste affiché en haut de la liste des
  tâches, dans un encadré « Rapports non envoyés », avec le titre de la tâche et la raison
  du refus. L'élève peut **copier** son commentaire pour le réutiliser, puis **effacer**
  l'encadré. Un marquage refusé sans commentaire ni photo est simplement abandonné. Si le
  tutoriel a bien été marqué lu sans réseau et que cette lecture n'est pas encore arrivée,
  le marquage de la tâche **attend** avec elle : il n'est ni abandonné ni affiché comme refusé.

Un marquage envoyé deux fois (réponse perdue,
appareil qui renvoie) ne publie qu'**un** compte rendu et ne prévient le professeur qu'une
fois. Sur une tablette partagée, le marquage n'est envoyé que sous le compte de son auteur,
à sa prochaine connexion.

Ce qui attend le réseau, et pourquoi :

- **la photo** du compte rendu part avec le marquage : elle est gardée sur l'appareil
  jusqu'à l'envoi. Si l'appareil ne peut pas la garder, l'élève est prévenu tout de suite
  et sa saisie reste à l'écran ;
- **une tâche dont un tutoriel lié n'a pas été lu** : le serveur refuserait le marquage.
  Une lecture faite sans réseau, elle, part avant la tâche ; tant qu'elle n'est pas
  arrivée, le marquage reste en attente ;
- **« Je m'en occupe »** : les places sont comptées par le serveur, une inscription
  différée pourrait être refusée alors que l'élève est déjà parti faire la tâche ;
- **« Me retirer »** : libérer une place n'a de sens que si elle se libère tout de suite
  pour les camarades.

Dans ces cas, l'élève lit un message court qui dit que le réseau est nécessaire.

### Qui voit les noms des inscrits et le journal d'une tâche

Depuis septembre 2026 (mise en conformité RGPD), un élève ne voit plus forcément les noms
de tous les inscrits ni tout le journal d'une tâche. Deux réglages de l'administrateur
(onglet des réglages, section des tâches) décident de ce qu'un élève peut lire :

- **Noms des inscrits** : ses camarades de groupe seulement (réglage par défaut), sa propre
  inscription seulement, ou tous les inscrits (ancien comportement).
- **Journal de la tâche** (comptes rendus, commentaires, photos) : les entrées écrites par
  ses camarades de groupe et les siennes (réglage par défaut), le journal complet mais
  seulement pour les inscrits de la tâche, ou le journal complet pour tout élève connecté
  (ancien comportement). Les **comptes rendus écrits par l'encadrement** (sans élève
  rattaché) sont visibles de tous ceux qui voient la tâche, y compris avec le réglage par
  défaut (depuis le 19/11/2026).

Dans tous les cas, l'élève voit **sa propre inscription** et le **nombre de places
prises** reste exact : seuls les noms des autres sont masqués. Les professeurs et le
personnel qui gèrent ou valident les tâches, ou lisent les statistiques de tout
l'établissement, voient tout. Un **prof de classe** ne voit, dans la liste, le détail et
le journal d'une tâche, que les inscrits et comptes rendus des élèves de **ses groupes**
(plus ceux de l'encadrement) — depuis le 19/11/2026, le détail et le journal suivent la
même règle que la liste. Un visiteur ne voit ni les noms des autres ni le journal.

Les **élèves référents** d'une tâche suivent la même règle que les noms des inscrits : un
élève qui ne peut pas voir un camarade inscrit ne voit pas non plus son nom parmi les
référents, seulement la mention « et 1 autre élève référent ». Les référents adultes restent
toujours affichés, et un élève référent est signalé par la pastille « élève ».

### Du point de vue du professeur

- **Valider** : la validation est définitive et déclenche la progression des élèves
  inscrits. Deux clics simultanés (ou deux professeurs en même temps) ne valident qu'une
  fois : pas de notification ni de badge en double. Une inscription élève qui arrive **en même temps** qu'une validation ne
  peut plus « défaire » cette validation : l'inscription est refusée et le statut
  validé est conservé. Détail à connaître : une tâche validée est **détachée de ses zones et
  repères** (elle n'encombre plus la carte). Les lieux sont mémorisés — pour toutes les
  tâches, pas seulement les récurrentes — afin de pouvoir lui être rendus.
- **Remettre au travail** : il n'y a pas de bouton « refuser » — le professeur repasse
  simplement la tâche « À faire » ou « En cours ». **Elle retrouve alors la zone ou le
  repère** que la validation lui avait retirés, et donc sa pastille sur la carte. (Avant
  septembre 2026, elle redevenait active sans lieu : elle réapparaissait dans la liste des
  tâches mais plus jamais sur la carte, sans que rien ne le signale. Les tâches restées
  dans cet état sont rattrapées automatiquement à la mise à jour, à l'exception de celles
  détachées avant que les lieux ne soient mémorisés — pour celles-là, il faut ressaisir la
  zone ou le repère dans la fiche de la tâche.) Si le professeur choisit lui-même une zone
  au moment de la remise au travail, c'est son choix qui s'applique. Les comptes rendus
  (commentaires, photos) restent consultables dans le journal de la tâche.
- **Dupliquer** : la copie d'une tâche garde ses lieux, ses tutoriels, ses espèces, ses référents,
  son groupe et sa séance ; il en va de même pour chaque tâche d'un projet dupliqué (les lieux,
  seulement si le projet reste sur la même carte). Elle démarre aujourd'hui. Une échéance déjà
  passée n'est pas reprise : la copie ne naît plus en retard.
- **Mettre en attente** : une tâche « En attente » gèle les inscriptions sans la supprimer.
- **Archiver** : le bouton 📦 range une tâche « de côté ». Elle disparaît des listes
  actives (côté élève comme professeur) sans être supprimée : son statut, ses comptes
  rendus et ses liaisons sont conservés, et une tâche archivée ne compte plus dans
  l'avancement automatique de son projet. C'est le geste à privilégier plutôt que la
  suppression 🗑️ pour un travail terminé qu'on veut garder en mémoire sans encombrer
  l'écran. On retrouve les archives via le filtre de statut « 📦 Archivés » (réservé aux
  professeurs) — la liste se charge alors à la demande — d'où l'on peut **désarchiver** (♻️) pour les remettre en circulation.
  Un élève ne peut plus l'ouvrir, et la fiche d'un tutoriel ne la compte plus.
  Dans les statistiques d'un élève, une tâche archivée **validée** compte toujours ; une tâche
  archivée avant d'être finie ne passe plus pour « en cours ».
  Tant qu'elle est archivée, la tâche est **hors jeu** : ni inscription, ni marquage
  « terminée » ne sont acceptés, même depuis un écran resté ouvert avant l'archivage.
- **Deux professeurs sur la même fiche** : si un collègue a enregistré la fiche d'une tâche
  pendant que vous la modifiiez, votre enregistrement ne l'écrase plus en silence. Une
  fenêtre « Fiche modifiée entre-temps » vous laisse choisir : **Écraser sa version**
  (la vôtre remplace la sienne) ou **Ne pas enregistrer** (fermez puis rouvrez la fiche pour
  repartir de sa version). Même protection sur les zones, les repères et les fiches espèces.
  Les actions des élèves (inscription, « terminée ») et la validation ne déclenchent pas
  cette fenêtre.

## Les éléments validés sont masqués par défaut

Une tâche **validée** et un **projet validé** n'attendent plus rien de personne. Ils ne
sont donc **plus affichés** dans l'écran Tâches à l'ouverture — ni la section « Validées »
(professeur) / « Récemment validées » (élève), ni le bloc « Projets validés ». Les tâches
rattachées à un projet validé disparaissent avec lui.

Rien n'est archivé ni supprimé pour autant : c'est un simple masquage d'affichage, sur le
même principe que les archives. Une ligne discrète en bas de la liste annonce ce qui est
masqué (« 2 tâches validées masquées et 1 projet validé masqué ») avec un bouton
**« Afficher les validés »** ; le filtre de statut « Validée » ou « Projet validé » produit
le même effet. Les compteurs de résultats et l'état vide tiennent compte de ce masquage.

Le filtre « 📦 Archivés » (professeur) continue, lui, d'afficher tout son contenu : les
éléments qui s'y trouvent sont validés pour la plupart, c'est bien leur raison d'être.

## Archiver un projet

Comme les tâches, un **projet** peut être **archivé** (📦) : il quitte la liste des projets
actifs et, par défaut, ses tâches sont archivées **avec lui**. Le **désarchivage** (♻️)
restaure le projet et **seulement** les tâches qui avaient été archivées par ce même geste
(une tâche archivée à la main auparavant reste archivée). Les projets archivés se
consultent, eux aussi, via le filtre « 📦 Archivés ». Rien n'est perdu : l'archivage est
toujours réversible, à la différence de la suppression.

## Archivage automatique

Pour éviter que les listes ne s'encombrent avec le temps, les éléments **terminés** sont
**archivés automatiquement** au bout d'un certain délai : les **tâches validées** et les
**projets validés** dont la validation remonte à plus de **4 mois** (par défaut) sont rangés
dans les archives lors du passage quotidien. Seuls les éléments **validés** sont concernés —
une tâche à faire, en cours ou en attente n'est **jamais** archivée automatiquement, même
ancienne. Comme tout archivage, c'est réversible (désarchivage manuel).

L'archivage automatique d'un **projet** n'entraîne **pas** ses tâches (contrairement à
l'archivage manuel) : chacune suit son propre critère. Les tâches encore actives d'un projet
ainsi rangé ne disparaissent pas pour autant — elles réapparaissent simplement dans la
section de leur statut, hors bloc projet.

Deux réglages (côté administration, portée professeur) pilotent ce comportement :

- **activation** de l'archivage automatique (activé par défaut) ;
- **délai** avant archivage, en jours (**120** par défaut, soit environ 4 mois ; bornes 7 à 3650).

Au moment de la mise en place, les éléments déjà validés ne sont pas archivés d'un coup : le
délai repart de cette date, pour éviter un archivage massif rétroactif.

### La progression des paliers

Chaque validation compte pour **tous les élèves inscrits** sur la tâche. Les seuils par
défaut : **5** tâches validées pour devenir « n3beur avancé » 🌿, **10** pour « n3beur
chevronné » 🏆 — seuils, noms et emojis **modifiables** dans les profils. La promotion
est **automatique** et célébrée par une fenêtre « Bravo ! Nouveau palier » qui rappelle à
l'élève ce que son nouveau profil lui permet. La progression automatique peut être
désactivée globalement dans les réglages des profils.

## Les élèves référents automatiques (tâches récurrentes)

Un élève qui a déjà réalisé **plusieurs fois** une même tâche récurrente (par exemple
« Nourrir les poissons », chaque semaine) connaît la consigne : il peut devenir **référent**
de cette tâche, aux côtés des adultes. Être référent est une **distinction** : par défaut,
un élève est référent de toutes les tâches récurrentes où il remplit la condition.

**La règle.** Un élève **actif**, membre du **groupe de l'année** choisi dans les réglages,
qui a au moins **2 réalisations validées** de la même série (toutes années confondues, en
comptant comme la progression des paliers) devient référent de l'occurrence en cours de
cette série. Le lien est marqué « **auto** ». Quand la tâche renaît, la nouvelle occurrence
garde ses référents.

**Ce que voit le professeur.** Dans le formulaire d'une tâche, un référent automatique porte
la pastille **auto**. Le décocher demande une confirmation : « Il ne sera plus proposé
automatiquement pour cette série. » L'application retient ce choix ; si le professeur
rajoute plus tard ce même élève à la main, il redevient référent (lien manuel) et le refus
est levé.

**Ce que voit l'élève.** Il reçoit une notification « Tu es désormais référent·e de la
tâche « … » » — une seule fois par série, pas à chaque fois que la tâche renaît. Sur la
fiche, il apparaît parmi les personnes « à qui s'adresser », avec la pastille « élève ».

**Quand un élève cesse d'être référent automatique.** S'il quitte le groupe de l'année, si
son compte est désactivé, si le seuil est relevé, si le groupe de l'année change, ou si un
professeur l'a retiré. Un délai d'inactivité peut aussi être réglé (désactivé par défaut).
Un référent **posé à la main n'est jamais retiré** automatiquement. Les gestionnaires de
tâches sont prévenus des octrois et des retraits (réglable).

**Les réglages** (section des tâches) :

| Réglage                              | Défaut     | Effet                                                                                                                 |
| ------------------------------------ | ---------- | --------------------------------------------------------------------------------------------------------------------- |
| Élèves référents automatiques        | désactivé  | Interrupteur général : désactivé, rien n'est posé ni retiré.                                                          |
| Groupe de l'année                    | vide       | Le groupe dont les élèves peuvent devenir référents ; **à changer à chaque rentrée**. Vide : personne n'est éligible. |
| Réalisations validées nécessaires    | 2          | Entre 1 et 20.                                                                                                        |
| Plafond de séries par élève          | 0 (aucun)  | Avec un plafond, les tâches sans aucun référent sont servies en premier, puis celles sans élève référent.             |
| Plafond d'élèves référents par tâche | 0 (aucun)  | Jusqu'à 13 (il reste toujours de la place pour les adultes).                                                          |
| Retrait après inactivité             | 0 (jamais) | Nombre de jours sans réalisation de la série au-delà duquel un référent automatique est retiré.                       |
| Prévenir les gestionnaires           | oui        | Notification aux gestionnaires de tâches quand un élève devient référent ou ne l'est plus.                            |

Le calcul se refait tout seul : à chaque validation d'une tâche récurrente, quand elle
renaît, quand un réglage ou le groupe de l'année change, et chaque nuit.

## Les propositions de tâches par les élèves

À partir du palier **avancé**, un élève peut proposer une idée de tâche : titre,
description, lieux, dates, niveaux, places, image. Sa proposition apparaît avec le statut
« **Proposée** » et porte son nom — visible de l'élève lui-même, du personnel qui gère les
tâches et des élèves qui voient ses inscriptions (ses camarades de groupe avec le réglage
par défaut). Pour les autres, le nom est retiré de la proposition, en liste comme en
détail (depuis le 19/11/2026).

- Tant qu'elle est « Proposée », **personne ne peut s'y inscrire ni la marquer faite** :
  elle ne devient une tâche ordinaire qu'une fois acceptée par un professeur.

- Tant qu'elle est « Proposée », **l'élève peut la modifier** (« ✏️ Modifier ma
  proposition ») — sauf les champs réservés au professeur (statut, projet, tutoriels,
  référents, récurrence, mode de validation).
- **Le professeur l'examine** : pour l'accepter, il la passe « Disponible » (en la
  complétant au besoin : projet, tutoriels, référents, récurrence) — elle devient alors
  une tâche ordinaire. Pour la refuser, il la supprime.
- Côté professeur, la section **« Propositions »** est la **première** de l'écran Tâches
  (seul l'encart « 🚨 Urgent ! », quand il existe, passe avant) : les idées des élèves ne se
  perdent plus sous les tâches en cours.

## Qui peut être inscrit sur une tâche

Seuls les **élèves** au sens de l'application — les comptes dont le profil est un palier
élève, qu'il ait été attribué à la main ou hérité du rattachement à une classe — peuvent
être inscrits sur une tâche. Les autres profils (**visiteur**, **personnel**, **prof de
classe**, profils du jeu _Gnomes & Licornes_) n'apparaissent dans **aucune** liste de la
gestion des tâches : ni l'affectation à la création, ni l'affectation rapide, ni le
sélecteur de référents. Un compte de ce type présent dans une classe est également ignoré
par « Affecter groupe », et l'application refuse toute tentative de l'inscrire.

Pour rendre un compte inscriptible, il faut donc lui donner un profil élève (console des
profils) ou le rattacher à une classe qui confère le statut élève — voir
« Comptes, rôles et groupes ».

## Les outils collectifs du professeur

- **Affecter un groupe** : « 👥 Affecter groupe » inscrit d'un coup les élèves d'un
  groupe — y compris au-delà du nombre de places prévues — et seulement ceux qui ont un
  profil élève. Le bouton reste fermé sur une idée encore en discussion, sur une tâche
  déjà marquée faite (elle attend la validation), sur un projet en attente, terminé ou
  validé, et tant que la date de départ n'est pas arrivée : la classe ne doit pas être
  inscrite sur un travail qui n'est pas ouvert. Une **affectation rapide** par cases à
  cocher et une **attribution dès la création** existent aussi (celle-ci relève
  automatiquement le nombre de places si la sélection dépasse). L'affectation rapide peut
  aussi dépasser les places prévues : ce plafond ne s'applique qu'aux inscriptions faites
  par les élèves eux-mêmes.
- **Affectation rapide, ordre de la liste** : les élèves **déjà inscrits sur la tâche**
  sont affichés **en tête** de la liste à cocher (leur case est cochée d'office), les
  autres suivent dans l'ordre habituel. L'équipe en place se lit donc d'un coup d'œil,
  sans faire défiler. Décocher quelqu'un ne le déplace pas : l'ordre ne change qu'une
  fois « Appliquer » validé.
- **Marquer la part d'un élève** (mode collectif) : en cliquant sur le nom d'un inscrit,
  le professeur marque sa part terminée à sa place. Ce raccourci n'est proposé que pour
  les inscriptions **rattachées à un compte élève** ; une inscription ancienne, saisie
  avant la généralisation des comptes et donc sans compte associé, affiche seulement le
  nom (il faut d'abord rattacher l'élève).
- **Importer en masse** : un fichier tableur (modèle téléchargeable) crée projets et
  tâches en série — avec prévisualisation et rapport d'erreurs avant l'écriture réelle,
  et sans jamais créer de doublon (les lignes déjà connues sont ignorées).
- **Tâches récurrentes** : une tâche marquée hebdomadaire / toutes les 2 semaines /
  mensuelle **renaît automatiquement** une fois validée et son échéance passée :
  l'application vérifie les **jours ouvrés scolaires** et recrée **une** copie
  « Disponible » avec la prochaine échéance « à jour » (les périodes manquées pendant
  une coupure ne sont pas toutes recréées). Les lieux, tutoriels, référents (avec leur
  marque « auto » le cas échéant), groupe et réglages sont repris ; les **inscriptions des élèves ne le sont pas** — chaque
  occurrence repart ouverte à tous. Cette automatisation peut être suspendue
  globalement dans les réglages.
- **Tâche récurrente sans échéance** : elle renaît **dès sa validation** (si c'est un
  jour d'école ; sinon au premier jour d'école suivant). La copie démarre à la prochaine
  date du rythme et reste, elle aussi, sans échéance : la série avance ainsi à chaque
  validation.
- **Sur quelle date se cale le rythme ?** Sur la **date de départ**. Une tâche qui
  démarre le mardi redémarre le mardi suivant, et son échéance est reposée à la même
  distance derrière (départ mardi, échéance vendredi → départ mardi, échéance vendredi).
  Si la tâche n'a pas de date de départ, c'est sa **date de création** qui sert de
  référence. Jamais la date de validation : valider en avance ou en retard ne déplace
  pas le rythme.
- **Cadre « Séries récurrentes »** (encadrement) : en haut de l'onglet Tâches, un cadre
  récapitule les séries en cours. Il arrive **replié** — seuls son titre et le nombre de
  séries sont visibles — et se **déplie d'un clic** sur son en-tête (re-clic pour le
  replier). Le bouton _« Filtrer récurrentes »_ qu'il contient n'est **jamais actif à
  l'arrivée sur l'onglet** : la liste des tâches affiche tout tant que personne ne l'a
  cliqué, et un second clic (_« Retirer le filtre récurrentes »_) revient à la liste
  complète.

### Et pendant les vacances ?

ForetMap connaît un **calendrier scolaire** (année 2026-2027 préchargée : jours ouvrés,
week-ends, vacances et jours fermés issus du calendrier de travail du lycée), modifiable
dans les réglages (voir « Modifier le calendrier scolaire » ci-dessous).

- Les **jours fermés** (week-ends, vacances, fériés) : aucune nouvelle occurrence n'est
  créée automatiquement.
- La prochaine échéance **et** la prochaine date de départ sont toujours posées sur un
  **jour ouvré scolaire** (jamais un dimanche ou un jour de congé).
- Après les vacances, au plus **une** nouvelle tâche « à jour » apparaît — pas une
  pile de clones pour chaque semaine manquée. Relancer un rattrapage serveur plusieurs
  fois ne crée pas de doublons.
- Quand la date de départ tombe un jour fermé, l'occurrence glisse au premier jour
  ouvré suivant — **mais seulement celle-là**. Le rythme, lui, ne bouge pas : une tâche
  du mardi tombée en pleine coupure réapparaît au jour de la rentrée, puis **revient au
  mardi dès la fois suivante**. Le calendrier décale une occurrence, il ne déplace
  jamais la série.
- **Pour déplacer réellement le rythme**, il faut changer la **date de départ** de la
  tâche : c'est la seule action qui redéfinit le jour de référence de toute la série.
  Renommer la tâche, changer son lieu ou son échéance seule n'y touche pas.
- **Pas besoin de faire confiance à cette page** : le panneau « Séries récurrentes »
  affiche, pour chaque série, la **prochaine occurrence prévue** (« Prochaine occurrence
  mar. 22 sept. → ven. 25 sept. »), le **jour sur lequel le rythme est calé**, et ce qui
  manque encore pour qu'elle arrive — une validation, ou l'échéance à atteindre.
- Le panneau indique aussi la **date à laquelle la tâche validée sera dupliquée**
  (« Duplication prévue le ven. 18 sept. », ou « aujourd'hui ») : c'est le premier jour
  d'école ouvert à partir de l'échéance. Pour une tâche **pas encore validée**, la date
  est donnée « au plus tôt, si elle est validée d'ici là » : validée plus tard, elle sera
  dupliquée le premier jour d'école qui suit sa validation. Si la duplication
  automatique est suspendue dans les réglages, le panneau le signale et n'annonce
  aucune date.

> ⚠️ **Points d'attention — séries qui ne repartent pas seules**
>
> - **Une série dont la copie a été supprimée ou archivée s'arrête** : l'application
>   retient qu'elle a déjà dupliqué la tâche (pour cette échéance, ou tout court si elle
>   n'en a pas) et ne recommence pas. Le panneau l'annonce en rouge (« la série est à
>   l'arrêt ») ; pour la relancer, changer l'échéance de la tâche restante (ou lui en
>   donner une).
> - **Séries sans échéance déjà validées** : à la mise en service de cette règle, celles
>   qui attendaient depuis longtemps sont dupliquées une fois, au premier passage
>   quotidien un jour d'école.

- **Les séries qui attendent quelque chose passent en tête** de ce panneau : celles qui
  réclament une validation d'abord, puis les échéances les plus anciennes. Le calcul
  étant limité à 200 séries, ce sont les séries « qui roulent toutes seules » qui
  sortent de la liste en premier, jamais celles qui attendent une action. Quand la
  limite est atteinte, les séries non calculées l'affichent en toutes lettres
  (_« Prévision non calculée »_) : une ligne sans prévision veut dire « pas de prochaine
  occurrence », elle ne cache jamais un calcul qui n'a pas eu lieu.

### Modifier le calendrier scolaire

Le calendrier se modifie dans les **réglages**, onglet **Pédagogie**, cadre
**« Calendrier scolaire »** (réservé aux comptes qui peuvent modifier les réglages ; les
autres le consultent sans pouvoir le changer).

- **Jours ouvrables** : on coche les jours d'école ordinaires de la semaine (du lundi au
  vendredi par défaut ; on peut par exemple libérer le mercredi ou ajouter le samedi).
  Le changement s'applique à l'année en cours et aux suivantes ; les congés, fériés et
  ouvertures exceptionnelles déjà saisis sont **conservés**, et les années passées ne
  bougent pas.
- **Congés et fermetures** : la liste montre les périodes de l'année (vacances, jours
  fériés, fermetures exceptionnelles, ouvertures exceptionnelles), avec leur libellé et
  leurs dates. On en **ajoute** une en choisissant le type, les dates (une seule date pour
  un jour isolé) et un libellé facultatif (« Vacances de la Toussaint »). Fermer une
  période ne touche que les jours ouvrables : les week-ends restent des week-ends.
  L'**ouverture exceptionnelle** rend un jour d'école, même un samedi (journée portes
  ouvertes…).
- Le bouton **« Annuler »** d'une période la fait revenir aux jours ouvrables habituels.
- **Nouvelle année scolaire** : un libellé (« 2027-2028 ») et des dates de début et de
  fin. Les jours sont créés d'après les jours ouvrables ; il reste à y ajouter les congés.
  Deux années ne peuvent pas se chevaucher.
- Au-delà des années saisies, l'application ne connaît pas les vacances : seuls les jours
  ouvrables comptent. Pensez à créer l'année suivante avant la rentrée.

Les changements s'appliquent immédiatement : la prochaine duplication des tâches
récurrentes et les dates annoncées dans le panneau « Séries récurrentes » en tiennent
compte.

> ⚠️ **Points d'attention**
>
> - Une période ne peut être saisie que **dans une année scolaire existante** : pour
>   poser des congés après la fin de l'année préchargée (31 août 2027), il faut d'abord
>   créer l'année suivante.
> - Les tâches déjà créées ne sont pas déplacées : un congé ajouté après coup ne change
>   ni la date de départ ni l'échéance d'une occurrence existante, seulement les
>   suivantes.

L'interrupteur manuel des réglages (_« Duplication automatique des tâches récurrentes »_)
reste disponible en coupe-circuit, au-dessus du calendrier. L'**archivage automatique**
des éléments validés n'est pas concerné.

À noter : le jour de bascule est calculé sur le fuseau **Europe/Paris** par défaut
(réglable côté serveur).

## Les tutoriels

Les tutoriels sont des **fiches pratiques** rédigées par les professeurs : un titre, un
résumé, une image de couverture, et un contenu libre (page rédigée dans l'application,
document existant ou lien externe). Les mots du glossaire y sont automatiquement
transformés en liens vers leur définition, et chaque fiche peut être téléchargée (page
ou PDF). Ces liens apparaissent sur **toutes les fiches affichées dans l'application** —
qu'elles aient été rédigées ici ou importées d'un fichier de page web. Deux exceptions,
par nature : un **lien externe** (le site d'un tiers, que ForetMap n'a pas à réécrire) et
un **document PDF joint**, affiché tel quel. Pour un tutoriel de type **lien**, l'aperçu
n'embarque pas la vidéo ou le document d'office : une façade demande d'abord « Afficher
ici » (ou d'ouvrir dans un nouvel onglet), afin que le service tiers ne dépose pas ses
cookies sans action explicite.

- Un tutoriel se **relie** aux tâches et aux zones/repères concernés : l'élève le trouve
  directement depuis la tâche ou le lieu. Depuis la fiche d'un lieu, la liste propose
  **tous** les tutoriels actifs pas déjà liés à ce lieu. Un même tutoriel peut être
  rattaché à des lieux sur **plusieurs cartes** à la fois (forêt et N3, par exemple) —
  lier sur une carte n'enlève rien sur les autres.
- **Accusé de lecture** : l'élève confirme « j'ai lu et compris » ; l'application retient
  ses lectures.
- Le professeur crée, modifie, réordonne et retire les fiches (un retrait les masque sans
  rien détruire). Le module Tutoriels entier peut être désactivé dans les réglages :
  l'onglet disparaît, les fiches se ferment aux élèves, et une tâche se termine alors sans que
  ses tutoriels aient été lus.
- **Sécurité des fiches importées** : le contenu d'une fiche est **nettoyé par
  l'application avant affichage** — la mise en page, les styles, les images et les liens
  sont conservés, mais tout code exécutable (scripts, formulaires, pages embarquées)
  qu'un fichier importé pourrait contenir est retiré. Une fiche qui reposait sur un tel
  code pour **animer** l'apparition du texte (blocs invisibles tant qu'un script ne les
  révèle pas) reste **entièrement lisible** dans l'aperçu : l'application force
  l'affichage de ces blocs. Une fiche qui dépendrait encore d'un script pour autre chose
  doit être reprise en page simple ou proposée en **lien externe** (elle s'ouvre alors
  avec les protections normales du navigateur). Les liens « s'ouvrir dans un nouvel
  onglet » d'une fiche restent, comme avant, affichés dans la fenêtre d'aperçu.

### Ajouter une fiche existante (« Importer /tutos/ »)

Deux chemins mènent à une nouvelle fiche, et ils ne partent pas du même endroit :

- **Depuis votre ordinateur** — « **+ Ajouter** », puis « **Importer un fichier HTML** ».
  C'est le chemin normal : vous choisissez le fichier sur votre machine, son contenu
  remplit la fiche, vous complétez le titre et le résumé, vous enregistrez.
- **Depuis le dossier du serveur** — le bouton « **Importer /tutos/** » ne regarde **que**
  le dossier `tutos/` **installé sur le serveur**. Il ne propose donc jamais un fichier
  posé sur votre ordinateur : il sert à récupérer d'un coup des fiches déposées sur le
  serveur par l'administrateur.

La fenêtre « Importer /tutos/ » liste **toutes** les fiches du dossier serveur, chacune
avec son état :

| État             | Ce que cela veut dire                                                                                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **À importer**   | La fiche est absente de la base : elle sera créée.                                                                                                                                                           |
| **Déjà en base** | La fiche correspond à un tutoriel existant. Le motif du rapprochement est indiqué (même chemin, contenu identique, même identifiant, même titre, nom de fichier proche) avec le numéro du tutoriel concerné. |
| **Erreur**       | Le fichier n'a pas pu être lu : le message du serveur est affiché.                                                                                                                                           |

Le bouton « **Importer les nouvelles fiches** » n'est actif que s'il y a au moins une
fiche « À importer » ; sinon, une phrase dit pourquoi (dossier vide, fiches toutes déjà
en base, fichiers illisibles). « **Relancer l'analyse** » relit le dossier sans refermer
la fenêtre — utile juste après un dépôt de fichier sur le serveur. La case
« **Simulation (sans création)** » annonce ce qui serait importé sans rien créer. Si un
import échoue, le message d'erreur du serveur est affiché et nomme le fichier fautif.

> **À savoir** : une fiche déposée sur le serveur sous un nom très proche d'un tutoriel
> existant (`fiche-semences-locales.html` à côté d'un tutoriel « Semences », par exemple)
> est bien reconnue comme **nouvelle**. Elle n'est classée « Déjà en base » que si son
> contenu, son identifiant, son titre, son chemin ou le début de son nom de fichier
> désignent réellement le tutoriel existant — le motif affiché permet de vérifier.

### Le contrôle de compréhension (questions avant validation)

**Par défaut, non : un tutoriel se valide d'une simple case à cocher.** L'élève clique
« Marquer comme lu », coche « je confirme avoir lu et compris », et c'est terminé —
aucune question ne lui est posée.

Un **contrôle de compréhension** existe cependant, et peut être allumé. Une fois activé,
l'élève qui veut valider un tutoriel doit d'abord répondre juste à une ou plusieurs
questions du Quiz **avant** de pouvoir cocher la case de confirmation. Le même mécanisme
s'applique aux fiches espèces (« Espèce découverte »).

Ce qu'il faut réunir pour qu'un tutoriel soit réellement soumis à questions :

1. **L'interrupteur du site** est allumé — Réglages → « Validation des lectures
   (contrôle de compréhension) » → _Exiger des questions avant de valider une lecture_.
   Éteint (valeur par défaut), rien ne change nulle part : c'est l'interrupteur maître,
   aucun réglage plus fin ne peut le contourner.
2. **Des questions du Quiz sont rattachées au tutoriel**, **approuvées** ET cochées
   **bloquantes**, dans l'écran « Rattacher des questions aux contenus » (onglet Quiz, côté
   professeur). Ces trois conditions vont ensemble : une question rattachée mais laissée en
   « proposée », ou non cochée bloquante, ne conditionne rien. Sans question bloquante
   approuvée, le tutoriel se valide comme avant, même interrupteur allumé.

   > **À savoir** : les rattachements créés automatiquement (à l'import d'un lot de
   > questions, ou par le rapprochement de contenu) sont **volontairement non bloquants**.
   > Personne ne les a demandés un par un ; les rendre bloquants d'office conditionnerait
   > des dizaines de fiches d'un coup le jour où l'interrupteur s'allume. Un conditionnement
   > ne s'applique que là où un professeur a explicitement coché « bloquant ».

   L'écran affiche en permanence **où en est le dispositif** : interrupteur allumé ou éteint,
   nombre de questions bloquantes, nombre de contenus couverts, propositions en attente. S'il
   annonce « 0 question bloquante » alors que l'interrupteur est allumé, aucun élève ne verra
   jamais de question — c'est le cas le plus fréquent quand « rien ne se passe ».

   Une question **désactivée** ne conditionne rien, même rattachée « bloquante » : l'écran ne
   la compte plus comme un verrou (depuis septembre 2026) et indique combien de contenus
   s'ouvrent librement faute de question active. Rattacher une question désactivée reste
   possible, mais un avertissement le signale.

   Une bonne réponse déjà donnée à une question **désactivée ne compte plus** : si le contenu
   demande plusieurs bonnes réponses, l'élève peut devoir répondre à une autre question. Un
   contenu **déjà validé le reste** : le contrôle n'a lieu qu'au moment de valider.

**Les questions posées suivent le niveau de l'élève** (depuis septembre 2026). Un élève de
collège ne reçoit que les questions de collège d'une fiche ; un élève de lycée, toutes. Le
niveau vient de la **séance en cours** s'il en suit une (une séance « Lycée » pose les
questions de lycée, même à un élève de 6ᵉ), sinon du **niveau de sa classe**, à défaut des
anciens réglages et du niveau par défaut de l'établissement (voir
[Niveaux pédagogiques](niveaux-pedagogiques-biodiversite.md#qui-règle-le-niveau-et-où)). La
préférence d'affichage de l'élève n'y change rien. Si une fiche n'a **aucune** question à
son niveau, elles restent toutes posées : la fiche n'est jamais ouverte par le seul effet du
niveau. Le professeur ne voit pas ce filtre (il n'a pas de niveau d'élève).

Les réglages qui accompagnent l'interrupteur (panneau dédié **Validation des lectures** dans
**Paramètres administrateur → Pédagogie**, plus préréglages par type tutoriel / fiche espèce /
glossaire) :

| Réglage                                         | Effet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Exigence par défaut                             | **une** question réussie suffit (défaut), **toutes** les questions rattachées, ou un **seuil** de N réussites.                                                                                                                                                                                                                                                                                                                                                                                                      |
| Nombre de bonnes réponses attendues             | Le N du mode « seuil » (visible dans **Réglages → Validation des lectures** uniquement lorsque le mode site est « seuil », et dans **Rattacher des questions** lorsque l'exigence d'une fiche est « un nombre minimum »).                                                                                                                                                                                                                                                                                           |
| Erreurs tolérées avant blocage                  | **0 par défaut** : la première mauvaise réponse bloque. Le porter à 1 ou 2 laisse à l'élève le droit de se tromper sans tout perdre.                                                                                                                                                                                                                                                                                                                                                                                |
| Délai avant nouvelle tentative après une erreur | **1 heure par défaut** (il se réglait en jours, 3 jours par défaut, puis 6 heures, jusqu'en septembre 2026) — assez pour qu'une erreur coûte quelque chose, assez court pour que l'élève rattrape la fiche dans la même journée de cours. Une fois la tolérance épuisée, la validation de ce tutoriel est verrouillée pour la durée indiquée, choisie dans une liste (aucun délai, 1 h … 7 jours) ou saisie librement en heures. `0` supprime le verrou et autorise le réessai immédiat.                            |
| Sévérité du verrou                              | **Normale par défaut.** Dit ce qui pose le verrou. **Souple** : l'ancien comportement, le verrou dépend de ce que l'écran envoie. **Normale** : le verrou ne peut être posé que depuis le flux de validation (la question posée depuis la fiche), quoi que fasse l'onglet Quiz. **Stricte** : en plus, les questions bloquantes de la fiche ne se jouent _que_ depuis la fiche — elles disparaissent du Quiz libre. Se règle par type de ressource : par exemple tutoriels en « stricte », glossaire en « souple ». |
| Questions posées d'affilée au maximum           | **3 par défaut.** En mode « toutes », l'élève avance par paliers plutôt que d'enchaîner huit questions : ses bonnes réponses sont gardées d'une fois sur l'autre.                                                                                                                                                                                                                                                                                                                                                   |
| Temps de réflexion avant de valider une réponse | **3 secondes par défaut**, de 0 à 30. Le bouton « Valider ma réponse » s'allume après ce temps, pour laisser lire la question. `0` supprime l'attente. Sans effet sur le Quiz libre ni sur Gnomes & Licornes.                                                                                                                                                                                                                                                                                                       |
| Annoncer le contrôle sur le bouton              | **Oui par défaut.** Le bouton « Marquer comme lu » porte alors une pastille (« 1 question », « 🔒 ») pour prévenir l'élève avant qu'il ne clique.                                                                                                                                                                                                                                                                                                                                                                   |
| Portée du blocage                               | **La fiche entière par défaut** (comportement historique), ou la **seule question ratée** — l'élève poursuit alors sur les autres questions de la fiche, chaque question ratée portant son propre délai et sa propre tolérance ; la fiche n'attend que s'il ne reste plus aucune question à poser. Utile surtout avec l'exigence « toutes » ou « seuil ». _Ce réglage n'avait aucun effet avant septembre 2026 : choisi, il supprimait tout verrou._                                                                |
| Afficher les pastilles d'état                   | **Oui par défaut.** Une petite marque à côté du bouton : **✓** contrôle réussi, **?** questions restantes, **🔒** à réessayer plus tard. Rien ne s'affiche là où rien n'est conditionné.                                                                                                                                                                                                                                                                                                                            |
| Tutoriels liés avant tâche « faite »            | **Non par défaut.** Si activé, l'élève doit avoir **lu** (validé) tous les tutoriels rattachés à la tâche avant de pouvoir la marquer comme faite.                                                                                                                                                                                                                                                                                                                                                                  |

Les champs chiffrés du panneau (seuil, questions d'affilée, erreurs tolérées, délai en
valeur libre) s'enregistrent **quand on quitte le champ**, plus à chaque chiffre tapé. Un champ
laissé vide ne change rien : le réglage en vigueur reste et revient s'afficher. Jusqu'en
décembre 2026, vider un champ enregistrait 0 ou le minimum (« aucun délai », « 1 question »),
et passer dans le champ « valeur libre » après avoir choisi un délai dans la liste pouvait
remettre l'ancien délai.

Le délai de blocage dure exactement la durée choisie. Jusqu'en novembre 2026, il pouvait
être décalé d'une heure ou deux (selon le fuseau horaire du serveur de base de données).
Le contrôle de compréhension se passe **connecté** : un visiteur sans compte qui l'ouvre
depuis une fiche est invité à se connecter (« Connecte-toi pour débloquer cette fiche »).

**Où s'appliquent ces réglages (cascade)** — du plus général au plus précis :

| Niveau        | Où le configurer                               | Ce qu'il couvre                                                                                                                                                                                                                                                                                                |
| ------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Site**      | Réglages → Validation des lectures             | Mode, seuil N, erreurs tolérées, questions par session, délai, portée et sévérité du verrou (valeurs par défaut pour toute l'application). L'écran est organisé en quatre étapes — _Activer_, _Ce qu'il faut réussir_, _En cas d'erreur_, _Ce que l'élève voit_ — chaque champ accompagné d'une phrase d'aide. |
| **Par type**  | Même panneau, section « Préréglages par type » | Tutoriels, fiches espèces ou glossaire : surcharge optionnelle de chaque paramètre ci-dessus (`Hériter` = reprendre le site). **Un seul préréglage est livré : celui des tutoriels** (voir juste en dessous) ; espèces et glossaire n'en ont aucun et suivent donc le site.                                    |
| **Par fiche** | Quiz → Rattacher des questions → fiche choisie | Exception pour un tutoriel, une espèce ou un terme précis ; peut aussi dispenser la fiche. L'écran indique la règle **effective** et d'où elle vient.                                                                                                                                                          |

#### Les tutoriels sont plus exigeants que le reste (préréglage livré)

Un tutoriel se lit en plusieurs minutes et porte plus de matière qu'un terme de glossaire.
Depuis septembre 2026, un **préréglage du type « tutoriel »** est donc livré avec
l'application, visible et modifiable dans _Réglages → Validation des lectures → Préréglages
par type_ :

| Réglage                                | Tutoriels                   | Fiches espèces et glossaire        |
| -------------------------------------- | --------------------------- | ---------------------------------- |
| Bonnes réponses exigées                | **2**                       | 1 (réglage du site)                |
| Portée du blocage                      | **la seule question ratée** | la fiche entière (réglage du site) |
| Erreurs tolérées                       | héritées du site (0)        | 0 (réglage du site)                |
| Délai, sévérité, questions par session | hérités du site             | hérités du site                    |

La portée réduite accompagne l'exigence, elle ne la contredit pas : demander deux bonnes
réponses **et** verrouiller toute la fiche à la première erreur rendrait le tutoriel
injouable. En revanche la **tolérance reste celle du site** — un tutoriel n'offre jamais plus
d'essais qu'une fiche espèce. Le seuil, lui, s'adapte au contenu : un tutoriel qui ne porte
qu'**une** question bloquante n'en pose qu'une, sans impasse.

Deux choses que ce préréglage ne fait pas : il **ne conditionne rien** tant que
l'interrupteur du site est éteint (valeur par défaut) et qu'aucune question n'est cochée
« bloquante », et il ne **fige** que les deux lignes en gras ci-dessus — changer le délai ou la
sévérité au niveau du site continue de se propager aux tutoriels. Un professeur peut le
modifier, ou le neutraliser en repassant chaque champ sur « Hériter » ; il ne sera jamais
réécrit par une mise à jour.

Ce que l'élève voit, dans l'ordre. **Avant même de cliquer**, le bouton indique ce qui
l'attend : « 1 question », ou un cadenas s'il faut encore attendre (au survol : « tu pourras
réessayer de valider « Compost » à 14 h 30 »). Quand la série
ne couvre pas tout le contrôle, l'infobulle donne les deux nombres sans les confondre
(« 3 questions maintenant, 8 au total à réussir avant de valider »). Au clic, un **petit
panneau surgit par-dessus la page** — il ne masque pas le tutoriel qu'on vient de lire — et
énonce les règles noir sur blanc : combien de questions vont être posées, combien il en
restera après, combien d'erreurs sont permises, ce que coûte une erreur de trop, et le
rappel qu'abandonner ne coûte rien tant qu'on n'a pas répondu.

L'annonce dit **ce qui va réellement se passer**, pas un cas général : avec deux erreurs
tolérées, elle annonce « il te reste 2 erreurs possibles » et ce que coûterait la suivante ;
les erreurs déjà commises sont décomptées ; en portée « seulement la question ratée », c'est **la question** qui est en pause, pas la validation, et la phrase le dit.

Vient ensuite la question — énoncé, illustration éventuelle avec son crédit, choix mélangés. Le
bouton « Valider ma réponse » s'allume après quelques secondes ; un texte le dit (« Prends le temps
de lire… »). On peut choisir sa réponse pendant ce temps. Vient enfin le résultat.

- **Bonne réponse** : l'écran félicite et situe (« Bravo, bonne réponse ! 1 sur 2 — encore
  1 question pour valider "Le compostage" »). À la dernière, il annonce l'ouverture de la
  validation (« Bravo, le contrôle est réussi : tu peux maintenant valider… ») ; les pastilles
  des listes ouvertes derrière se mettent à jour aussitôt.
- **Mauvaise réponse** : l'écran dit « Pas encore. », puis donne la piste écrite pour la question.
  La suite dépend de la tolérance :
  - s'il reste des erreurs permises, l'écran le dit (« Il te reste 1 erreur possible ; à la suivante,
    il faudra attendre 1 h avant de réessayer ») et propose de réessayer ;
  - sinon, il dit quoi faire en attendant : « Relis la fiche « Menthe » : tu pourras réessayer à
    14 h 30 ». Le mot suit le contenu : la fiche, le tutoriel ou la définition. À moins d'une heure,
    il donne les minutes (« dans 40 min ») ; un autre jour, il donne le jour (« demain à 9 h 05 »).
    Si plusieurs erreurs étaient permises, il rappelle combien de réponses étaient à revoir ;
  - en portée « seulement la question ratée », il dit que cette question est en pause, jusqu'à
    quand, et que l'élève peut continuer avec les autres — seulement s'il en reste une dans la série.
- **Série terminée mais contrôle inachevé** (plafond « questions posées d'affilée ») : l'écran
  ne propose plus une confirmation que le serveur refuserait. Il annonce le reliquat (« il
  reste 2 questions à réussir… tes bonnes réponses sont gardées ») et laisse le choix entre
  _Plus tard_ et _Continuer le contrôle_, qui enchaîne la série suivante.

**Abandonner ne coûte rien** tant qu'aucune réponse n'a été envoyée. Les bonnes réponses déjà
données ailleurs (dans l'onglet Quiz, par exemple) comptent : une question déjà réussie n'est
pas reposée. Si la question a expiré (quinze minutes sans répondre), elle est simplement
rechargée avec de nouveaux choix ; si le serveur refuse la validation, l'écran explique
pourquoi (verrou, ou le nombre **réellement** attendu par le mode en vigueur — une seule
question en mode « une suffit », même si cinq sont rattachées) au lieu de laisser confirmer
pour rien.

### Les pastilles d'état

À côté de chaque bouton de validation, une petite marque dit où en est l'élève, sans qu'il
ait à cliquer :

| Marque | Signification                                                       |
| ------ | ------------------------------------------------------------------- |
| **✓**  | Le contrôle est réussi : la validation est ouverte.                 |
| **?**  | Il reste des questions à réussir (le nombre est indiqué au survol). |
| **🔒** | Pas encore validé : il dit quand réessayer.                         |

Rien ne s'affiche sur un contenu non conditionné, ni sur un contenu déjà validé : une marque
partout ne signalerait plus rien. La forme suffit à distinguer les trois cas — la couleur ne
fait que la renforcer, pour rester lisible en cas de daltonisme ou à l'impression. En tête de
la liste des tutoriels, un décompte récapitule l'ensemble (« ✓ 3 acquis · ? 2 en attente »).

Le réglage **« Afficher les pastilles d'état »** permet de les éteindre entièrement.

### Rattacher les questions aux contenus

L'écran se trouve dans l'onglet **Quiz** côté professeur, sous le catalogue et l'éditeur de
questions : **« Rattacher des questions aux contenus »**. Trois onglets — **Tutoriels**,
**Fiches espèces**, **Glossaire** — donnent accès aux trois types de contenus ; l'écran ne
servait auparavant que les tutoriels. La liste de gauche indique pour chacun combien de
questions bloquantes il porte, et combien de propositions attendent une validation.

**Le glossaire se valide lui aussi**, depuis que la fiche d'un terme porte un bouton
**« J'ai appris ce terme »** (voir plus bas). Un lien bloquant sur un terme a donc un sens :
l'élève devra réussir la question rattachée avant de pouvoir confirmer qu'il a appris le
terme. Ce n'était pas le cas avant : le glossaire était purement consultatif, et un lien
bloquant y restait sans effet pour toujours, sans que rien ne le signale.

Pour un contenu choisi, on peut :

- **Rattacher une question** : un champ de recherche filtre le catalogue par code ou par
  texte ; les questions déjà rattachées n'y sont plus proposées.
- **Rendre une question bloquante ou non** : une question non bloquante reste associée à la
  fiche (elle l'enrichit) sans conditionner la validation. **Une question que vous rattachez
  à la main, ou qu'un import / rapprochement automatique propose, n'est jamais bloquante par
  défaut.** Le bouton **« Rendre bloquantes les N question(s) approuvée(s) »** le fait d'un
  geste pour toute la fiche, après une confirmation qui énonce ce que l'élève devra faire
  (« une question réussie suffit sur 12, aucune erreur tolérée, verrou 1 h… »).

  Le **catalogue livré** (les dix fiches pratiques, les espèces et le glossaire déjà relus)
  est dans un autre cas : ces rattachements ont été revus une par une, les questions hors
  sujet ont été retirées, et les liens conservés sont **bloquants**. L'interrupteur général
  du contrôle reste éteint tant qu'un administrateur ne l'allume pas : rien ne change pour
  l'élève tant que ce réglage est off. Le rapprochement automatique, lui, continue de
  proposer sans jamais conditionner.

- **Changer le statut** : seules les questions **approuvées** comptent. Une question
  « proposée » n'a aucun effet tant qu'un professeur ne l'a pas approuvée ; « rejetée » la
  met de côté sans l'effacer.
- **Fixer l'exigence propre à ce contenu** : suivre le réglage du site, ou bien exiger une
  bonne réponse, toutes, un **nombre minimum** (avec un champ numérique lorsque vous choisissez
  ce mode) — ou **dispenser** cette fiche (« Aucune question exigée » : la validation reste
  une simple confirmation pour ce contenu, même si le contrôle est actif ailleurs).
- Une phrase récapitule la règle appliquée (ex. « L'élève devra répondre correctement à 2
  questions sur 5 bloquantes »). Un bandeau rappelle le réglage du site quand la fiche hérite
  du site.
- Le tableau des questions rattachées indique le **niveau scolaire** de chaque question
  (collège / lycée) et signale les questions lycée bloquantes qui pourraient surprendre un
  collégien.
- Un **suivi agrégé** (sans noms) indique combien d'élèves sont en attente, ont réussi le
  contrôle ou sont verrouillés après une erreur.
- **Approuver toutes les propositions d'un coup** : un bouton reprend l'ensemble des
  rattachements « proposés » du contenu courant. Approuver n'est pas conditionner — le
  caractère bloquant reste à cocher ligne par ligne.

### Le rattachement automatique

Le bouton **« Proposer des rattachements (par le contenu) »** compare le texte des questions
et celui des contenus, et propose les rapprochements qu'il trouve. Il s'applique désormais aux
trois types, chacun traité par la méthode qui lui convient : pour un **tutoriel**, le
rapprochement porte sur le **contenu réel de la fiche**, pas seulement sur son titre (une
question sur le compost est rapprochée de la fiche compostage même si le mot exact du titre n'y
figure pas) ; pour une **fiche espèce** ou un **terme de glossaire**, c'est la présence du
libellé dans l'énoncé qui compte — « Menthe », « photosynthèse » y apparaissent tels quels.

Chaque proposition est accompagnée d'un **pourcentage de confiance** et des **mots qui l'ont
motivée**, pour juger d'un coup d'œil. Deux précautions :

- Rien n'est enregistré tant que vous n'avez pas cliqué sur **« Enregistrer ces
  propositions »** : le premier clic ne fait que montrer ce qui serait créé.
- Une fois enregistrées, les propositions arrivent en statut **« proposé »** : elles restent
  sans effet sur les élèves jusqu'à ce que vous les approuviez — une par une, ou toutes
  ensemble avec le bouton d'approbation groupée. C'était le piège principal : sur quarante
  propositions, personne n'allait au bout des quarante changements, et le rattachement
  automatique ne débouchait sur rien.

Les **« questions liées »** saisies autrefois sur une fiche question ont été reprises une fois
pour toutes dans l'écran (septembre 2026) : elles y figurent comme rattachements approuvés et
non bloquants, et l'outil n'a plus à les proposer. Ce que montre l'écran est désormais
exactement ce que montrent les fiches.

Le rapprochement automatique reste une aide, pas un verdict : il propose, vous décidez.
Relisez avant d'approuver — c'est ce qui déterminera si un élève peut valider sa lecture.

### Voir et débloquer les élèves bloqués

L'écran **« Élèves bloqués »** se trouve sous le rattachement, dans l'onglet Quiz. Il répond à la
question qu'on se pose forcément une fois le dispositif allumé : _qui n'arrive pas à valider, et
pourquoi ?_

Chaque ligne dit l'élève, la fiche concernée, la question sur laquelle il a buté, le nombre
d'erreurs et le temps restant. Un bouton **« Débloquer »** lève le verrou immédiatement — l'élève
peut retenter aussitôt. Une case permet d'afficher aussi les blocages déjà expirés, utile pour voir
si une fiche bloque tout le monde.

Sans cet écran, un élève bloqué qui ne dit rien restait bloqué, et personne ne le savait.

### Choisir ce que bloque une erreur

Le réglage **« Portée du blocage après erreur »** décide de ce qu'une erreur de trop condamne :

- **La fiche entière** (par défaut) — l'élève ne peut plus rien valider sur cette fiche.
- **La question seule** — il peut continuer sur les autres questions de la fiche, et ne rebutera
  que sur celle qu'il a ratée.

Le second choix est plus doux, et souvent plus juste quand une fiche porte plusieurs questions :
se tromper sur l'une ne dit rien de ce qu'on sait des autres.

### Repérer les questions mal formulées

Toujours dans l'onglet Quiz, les **taux de réussite par question** classent les questions de la
plus ratée à la mieux réussie. Une question que presque tout le monde rate est rarement
« difficile » : le plus souvent, son énoncé laisse deux lectures possibles, ou la bonne réponse
prête à discussion. Les questions signalées ont assez de tentatives pour que le chiffre veuille
dire quelque chose — sur deux essais, 0 % ne prouve rien.

C'est particulièrement à surveiller pour les questions **bloquantes** : une question défectueuse
qui conditionne une validation bloque toute une classe sans raison.

## ⚠️ Points d'attention sur l'existant

État des lieux honnête, relevé en examinant le fonctionnement actuel :

> ⚠️ **Point d'attention** — Le **novice ne peut pas proposer** de tâche : la
> proposition s'ouvre au palier « avancé » (5 tâches validées). C'est un choix de
> configuration des profils, modifiable, mais il surprend si on annonce aux élèves
> « vous pouvez proposer vos idées » dès la rentrée.

> ⚠️ **Point d'attention** — Il n'existe **pas de refus formel** : remettre une tâche
> « À faire » après un travail jugé insuffisant ne prévient pas l'élève et ne laisse
> aucune trace explicative. Un mot oral (ou un commentaire contextuel) reste nécessaire.

> ⚠️ **Point d'attention** — L'élève peut **modifier** sa proposition mais pas la
> **supprimer** : seule l'équipe pédagogique peut retirer une proposition abandonnée.

> ⚠️ **Point d'attention** — Le **retrait reste possible en cours de travail** : un
> élève peut quitter une tâche « En cours » tant qu'elle n'est pas terminée, ce qui peut
> laisser un chantier orphelin sans notification.

> ⚠️ **Point d'attention** — Le nombre d'élèves requis n'a pas la même limite partout :
> le formulaire propose jusqu'à 10, l'import accepte jusqu'à 50, et une modification
> directe n'a pas de plafond. Sans gravité au quotidien, mais incohérent.

> ⚠️ **Point d'attention** — La protection « Fiche modifiée entre-temps » ne compare pas
> les champs un à un : même si votre collègue a changé un tout autre champ que vous, il
> faut choisir entre sa version et la vôtre. Et les gestes rapides (glisser une zone ou un
> repère sur la carte, changer un statut depuis la liste) enregistrent directement, sans
> cette vérification.

> ⚠️ **Point d'attention** — Les comptes rendus refusés gardés dans l'encadré « Rapports
> non envoyés » restent sur l'appareil : sur une tablette partagée, ils sont effacés à la
> déconnexion avec les autres actions en attente (selon le réglage de confidentialité).

> ⚠️ **Point d'attention** — Pour les tutoriels, le professeur voit **combien** de
> fiches chaque élève a lues (statistiques), mais pas **lesquelles** : pas de liste
> nominative « qui a lu tel tutoriel ».

> ⚠️ **Point d'attention** — Le tri par niveau a une limite : quand une fiche n'a **aucune**
> question au niveau de l'élève, toutes ses questions restent posées (voir « Les questions
> posées suivent le niveau de l'élève »). Une fiche qui ne porte que des questions de lycée
> peut donc encore bloquer un élève de collège : c'est au moment du rattachement qu'il faut
> prévoir au moins une question de collège.

> ⚠️ **Point d'attention** — La progression des paliers et les statistiques reconnaissent
> encore les élèves par **prénom + nom**, mais **uniquement** pour les anciennes inscriptions
> faites sans compte. Depuis le 19/11/2026, deux homonymes parfaits ne voient plus leurs
> validations confondues : une inscription rattachée à un compte ne compte que pour lui (ni
> palier, ni statistiques, ni liste « mes tâches » de l'autre). En revanche, pour
> s'inscrire / se retirer / marquer fait sur une tâche, l'identité de l'élève connecté
> vient toujours de son compte : envoyer le nom d'un autre élève dans la requête ne
> permet plus d'agir à sa place.

## Pour aller plus loin

- Vue d'ensemble de l'application : [presentation.md](presentation.md)
- Comptes, rôles et paliers en détail : [comptes-roles-et-groupes.md](comptes-roles-et-groupes.md)
- La carte, les zones et les repères où vivent les tâches : [carte-et-zones.md](carte-et-zones.md)
- Les statistiques et le suivi de la progression : [stats-forum-et-suivi.md](stats-forum-et-suivi.md)
