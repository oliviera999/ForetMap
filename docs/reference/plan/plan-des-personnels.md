# Plan des personnels (proflyautey / stafflyautey) — présentation

> **Public visé : administrateurs et professeurs.** Aucune connaissance technique requise.

## À quoi sert ce plan ?

Le **plan des personnels** (`proflyautey.<domaine>`, ou `stafflyautey.<domaine>` — voir
plus bas) est le **même plan** que [le Plan Lyautey public](presentation.md) — la même carte, la
même recherche, les mêmes fiches de lieu — mais réservé aux personnels du lycée, et **plus
complet**.

Il existe parce que le plan public est vraiment public : parents, élèves, visiteurs, curieux.
Certains repères n'y ont pas leur place (locaux techniques, réserves, circulations de service),
et certaines informations non plus (où se trouve la clé, qui contacter, quelle consigne
s'applique). Plutôt que d'entretenir deux cartes, on entretient **une seule carte** dont
chaque lieu dit où il s'affiche et pour qui.

Concrètement, un personnel connecté y voit **deux choses de plus** que le public :

- **les lieux retirés du plan public** — tout ce que vous avez décoché de la surface
  « Plan public » mais laissé sur « Plan personnels » ;
- **le complément réservé de chaque fiche** — le bloc « 🔒 Réservé aux personnels », qui
  n'apparaît nulle part ailleurs que dans la console ForetMap.

Ce qu'il ne contient **pas**, comme le plan public : ni tâches, ni élèves, ni progression, ni
données pédagogiques. C'est un plan, rien d'autre.

## Deux adresses, un seul plan

Le plan des personnels répond sur **deux adresses équivalentes** :

| Adresse                  | Statut                                                                   |
| ------------------------ | ------------------------------------------------------------------------ |
| `proflyautey.<domaine>`  | Adresse historique, toujours valable — rien à changer si vous l'utilisez |
| `stafflyautey.<domaine>` | Nouvelle adresse, à préférer quand on la communique                      |

Elles ouvrent **le même écran**, avec les mêmes lieux, les mêmes fiches et le même mode
d'entrée. Ce n'est pas un second plan à entretenir : c'est la même application, jointe par
deux noms. La seconde existe parce que « staff » dit mieux ce qu'est le public visé — la vie
scolaire, l'intendance et les agents sont concernés autant que les professeurs.

Une session ouverte sur une adresse ne suit pas sur l'autre (chaque adresse garde sa propre
session dans le navigateur) : on se reconnecte une fois, et c'est réglé. De même, si vous avez
installé le plan sur l'écran d'accueil de votre téléphone, l'icône installée continue d'ouvrir
l'adresse depuis laquelle vous l'avez installée.

> Côté technique, la nouvelle adresse doit être dirigée vers l'application comme l'ancienne
> (nom de domaine et certificat) : c'est la seule intervention nécessaire.

## Comment on y entre

### La voie normale : son compte du lycée

On ouvre `proflyautey.<domaine>` ou `stafflyautey.<domaine>`, on touche **« Se connecter
avec Google »**, on choisit son compte du lycée. C'est tout : pas de code à retenir, pas de mot
de passe supplémentaire.

Le compte doit soit porter la permission **« Accès plan des personnels »**, soit appartenir
à un **profil coché** dans **Réglages → Plan Lyautey → Plan des personnels** (cases
« Profils autorisés »). À la livraison, les deux se recouvrent pour **Administrateur**,
**n3boss**, **Prof de classe** et **Personnel**. Les cases servent surtout à ouvrir un
profil supplémentaire (par ex. un profil élève) sans modifier les permissions RBAC.

> Si la connexion Google aboutit mais que le plan reste fermé, ce n'est pas une panne : le
> compte n'a ni la permission ni un profil coché. L'écran le dit en clair.

Le **type de compte ne joue aucun rôle** ici : un « Personnel » (vie scolaire, agent,
intendance) a un compte de même nature qu'un élève, et cela ne l'empêche pas d'entrer. C'est
la permission ou le profil coché qui décide, rien d'autre.

**Le rattachement à un groupe non plus.** Un groupe confère son profil à ses membres dès qu'il
est plus élevé que le leur, et « Personnel » est le profil le plus bas de tous : une personne
de la vie scolaire inscrite à une classe se retrouvait donc avec un profil d'élève, et la porte
se refermait sur elle. Le plan des personnels regarde désormais **le profil que vous avez
attribué** sur la fiche du compte, pas seulement celui qu'un groupe lui confère. Entrer par ce
biais ne donne aucun droit supplémentaire : la personne voit ce qu'un personnel doit voir, et
rien de plus.

Si l'accès est malgré tout refusé, le message nomme désormais **le profil que le serveur voit**
sur le compte. C'est l'information à comparer avec :

1. la fiche du compte (**Réglages → Comptes**) : profil attribué et profil effectif ;
2. les cases **Profils autorisés** (**Réglages → Plan Lyautey → Plan des personnels**) ;
3. la permission **« Accès plan des personnels »** du profil (**Réglages → Profils RBAC**) —
   une permission retirée à la main y reste retirée.

> **Corrigé (septembre 2026).** Jusqu'ici, seuls les comptes **Administrateur** et **n3boss**
> entraient réellement : la page lançait la connexion réservée aux enseignants, et tout autre
> compte — « Personnel », mais aussi un « Prof de classe » créé au départ comme compte élève —
> repartait avec le message « La connexion n'a pas abouti. Réessayez. », sans rien dire de
> plus. Les messages de refus ont été repris dans la foulée : on lit désormais s'il n'existe
> aucun compte pour cette adresse, si le compte est désactivé, ou s'il lui manque l'accès.

**« Ce compte Google est déjà rattaché à un autre compte de l'établissement ».** La personne a
deux comptes : son compte Personnel, qui porte son adresse Google, et un **ancien compte**
(souvent un compte élève créé par une première connexion Google) qui garde la liaison avec
Google. C'est l'ancien compte qui est reconnu, et il n'a pas l'accès. Fusionnez les deux comptes
(le compte Personnel absorbe l'ancien) ; le **Journal de sécurité** nomme les deux, à l'action
`auth.login.oauth_google.linked_elsewhere`.

> **Corrigé (30 septembre 2026).** Ce cas affichait « La connexion n'a pas abouti. Réessayez. »,
> sans autre indication : la connexion plantait en tentant de rattacher Google au compte
> Personnel. Désormais, un échec imprévu affiche aussi son **code** (par exemple
> `oauth_server_error`) : c'est l'information à transmettre à l'administrateur.

Pour un **profil maison**, cochez la permission dans **Réglages → Profils RBAC**, ou
ajoutez-le aux cases s'il figure dans la liste proposée.

Au passage, la page vous renvoie brièvement vers l'adresse de ForetMap avant d'ouvrir Google :
c'est normal et sans conséquence. Google n'accepte de rappeler qu'une seule adresse, connue
d'avance ; on y passe donc pour poser la session, puis vous êtes ramené sur l'adresse d'où
vous êtes parti — `proflyautey` ou `stafflyautey`, selon le cas.

Cette entrée est volontairement **séparée** de « Accès interface n3boss » : un agent ou un
membre de la vie scolaire peut entrer sur le plan sans qu'on lui ouvre la console de gestion.

### La voie secondaire : un code ou un mot de passe partagé (désactivée par défaut)

Pour les personnels **sans compte** — un agent, un intervenant extérieur, un remplaçant —
un administrateur peut activer une entrée par **code partagé**, dans
**Réglages → Plan Lyautey → Plan des personnels (proflyautey)**.

Elle est **désactivée à la livraison**, et c'est volontaire. Un code partagé n'est pas une
authentification :

- il ne dit **pas qui** est entré ;
- il se transmet d'une capture d'écran, y compris à un élève ;
- on ne peut le retirer à une personne qu'en le changeant **pour tout le monde**.

Si vous l'activez malgré tout, trois garde-fous s'appliquent :

- le laissez-passer dure **7 jours** par défaut (contre 30 jours sur le plan public ;
  réglable de 1 à 30 jours dans « Durée du laissez-passer »), et c'est le serveur qui vérifie
  son échéance : un laissez-passer échu ne rouvre rien, même recopié ;
- le porteur du code endosse un **profil que vous choisissez**, « Personnel » (par défaut) ou
  « Visiteur », qui décide de ce qu'il voit : il ne verra jamais les lieux ni les compléments
  réservés à l'encadrement. Les autres profils (professeur, administrateur…) ne sont pas
  proposés et sont refusés ; un ancien réglage qui en désignerait un est ignoré, et le porteur
  entre alors comme « Personnel » ;
- **chaque saisie du code est inscrite au journal**, réussie comme refusée — un refus y est
  bien noté comme un refus, avec son motif (code faux, entrée par code désactivée, trop
  d'essais) et l'adresse d'origine ; le code saisi, lui, n'est jamais noté.

Le code doit faire **au moins 12 caractères** ; le bouton **« Générer un code »** en propose
un, tiré au hasard, à noter avant de l'enregistrer (voir la [présentation du plan](presentation.md)).
Un code plus court enregistré avant cette règle reste valable jusqu'à son remplacement.
**Le changer** ferme la porte à tous les
appareils déjà entrés : l'ancien laissez-passer cesse de fonctionner immédiatement. Le code du
plan public, lui, n'ouvre jamais le plan des personnels, même si les deux sont actifs.

Le code n'est jamais stocké en clair, seulement son empreinte. Et contrairement au plan public,
activer le mode « code » **sans** enregistrer de code ne laisse entrer personne : cette surface
n'a pas de version publique acceptable.

**Un mot de passe plutôt qu'un code.** Le mode d'entrée propose aussi **« Compte ou mot de
passe partagé »**. Le mot de passe remplace alors le code dans la même voie secondaire — mêmes
garde-fous (laissez-passer de 7 jours, profil endossé, journal) —, mais c'est un vrai mot de
passe : au moins 12 caractères avec des lettres **et** des chiffres (les majuscules comptent),
saisi dans un champ masqué que le navigateur peut retenir dans son gestionnaire de mots de
passe. Sur l'écran de connexion, le lien devient « Je n'ai pas de compte : entrer le mot de
passe ». Code et mot de passe sont deux secrets distincts : passer de l'un à l'autre referme la
porte aux appareils entrés avec le précédent. Sans mot de passe enregistré, ce mode ne laisse
entrer personne — les réglages l'annoncent par un avertissement. Un mot de passe partagé reste
un secret partagé : il ne dit pas qui est entré, et ne remplace pas un compte.

## Ce qu'un personnel peut faire de plus

- **Lire le complément réservé** d'un lieu, dans un encadré « 🔒 Réservé aux personnels » sous
  la fiche. Ce texte se saisit dans la console ForetMap, sur la fiche du lieu, champ
  « Complément réservé » — voir [Carte et zones](../foretmap/carte-et-zones.md).

  **Mise en forme.** Ce que vous écrivez dans la console s'affiche ici avec son aération :
  une **ligne vide** sépare deux paragraphes, un simple retour à la ligne reste un retour à
  la ligne, et une ligne commençant par « **-** » devient une puce. Les liens sont
  cliquables. Le Plan est volontairement léger — il s'ouvre sur un téléphone, souvent en
  réseau d'établissement — et ne reprend donc que ces trois formes-là : le gras, les titres
  et les tableaux du champ de saisie ne sont pas rendus ici, même s'ils le sont sur la carte
  de travail. Écrivez les consignes en blocs courts et en puces, c'est ce qui se lit le mieux
  sur place.

- **Signaler ou proposer** quelque chose sur un lieu, depuis sa fiche : « Signaler un problème
  ou proposer une correction ». Le message est attaché **au lieu concerné**, dans ses
  commentaires, là où un administrateur le retrouve avec son contexte. (Réservé aux comptes :
  un porteur de code n'a pas d'identité à associer au message.) Le profil « Personnel » en
  fait partie : c'est le public de ce plan. Ce bouton reste la bonne porte même depuis que le
  personnel participe au forum et aux commentaires, parce qu'il vérifie que le lieu visé est
  bien un lieu **que vous voyez sur ce plan**. Il fonctionne sur **chacun des plans proposés**
  dans « Réglages → Plan affiché », pas seulement sur le plan par défaut. Le formulaire est
  propre à chaque lieu : toucher un autre lieu le referme et oublie un brouillon non envoyé,
  pour qu'un message ne parte jamais attaché au mauvais lieu.

  **Où va le message, et qui le voit ?** Il n'est envoyé à personne par courriel : il devient
  un commentaire du lieu. Un administrateur le retrouve à deux endroits — sur la fiche du lieu
  dans la console, et dans le journal **Réglages → Cartographie → Messages** (« Messages reçus
  sur les lieux »), qui liste tout ce qui est arrivé, du plus récent au plus ancien, avec un
  repère « nouveau ». Une notification apparaît en plus dans la cloche des personnes qui ont la
  console ouverte. Si le module « Commentaires de contexte » est désactivé, le bouton
  disparaît : mieux vaut pas de bouton qu'un message qui n'atterrit nulle part.

- **Suivre ce qu'on a signalé.** Sous la fiche d'un lieu, un bloc « **Mes signalements sur ce
  lieu** » rappelle ce que _vous_ y avez écrit, avec l'état de traitement : « En attente de
  lecture », « Pris en compte », « Traité » ou « Sans suite donnée ». Vous voyez _que_ votre
  message a été traité, jamais _par qui_ — et vous ne voyez que les vôtres, jamais ceux des
  collègues. C'est ce qui manquait : jusqu'ici, signaler revenait à parler dans le vide.

- **Ouvrir la console ForêtMap** pour corriger le lieu — lien affiché uniquement aux comptes
  qui peuvent réellement éditer zones et repères.

## Se déconnecter, changer de plan (bouton ⚙️)

À droite du titre, à côté du « ? », un bouton **⚙️** ouvre les réglages de l'appareil.

### Se déconnecter

Toujours proposé ici : on entre sur ce plan par un compte ou par un code, il y a donc toujours
quelque chose à rendre. « Se déconnecter » retire le compte de cet appareil **et** rend le
laissez-passer du code s'il y en avait un ; l'écran de connexion revient aussitôt. Les **photos
des lieux** que l'appareil gardait pour s'afficher plus vite sont effacées aussi.

C'est le geste à faire sur un **poste partagé** — salle des professeurs, ordinateur de la vie
scolaire, téléphone prêté. Sans lui, l'onglet resté ouvert donnait accès aux lieux réservés et
aux compléments confidentiels à qui passait ensuite devant l'écran. Rendre un laissez-passer de
code est d'ailleurs inscrit au journal d'audit, en regard de son ouverture.

**Session expirée, accès retiré.** Si votre session a expiré, ou si un administrateur vous a
retiré l'accès depuis votre dernière visite, l'écran de connexion revient avec un message qui
le dit. L'appareil oublie alors la session refusée : il suffit de se reconnecter.

> La déconnexion ne « coupe » rien à distance : elle rend **cet appareil-là**. Si un téléphone
> est perdu, prévenez un administrateur — c'est le mot de passe, ou le code partagé, qu'il
> faudra changer.

### Changer de plan affiché

Si l'établissement propose plusieurs plans (voir ci-dessous), on choisit ici celui qu'on
regarde. Le choix est retenu sur l'appareil, et porté par l'adresse : un lien copié rouvre le
même plan. Changer de plan repart de zéro pour la recherche, le lieu ouvert et le parcours —
les **filtres** restent mémorisés **par plan** (on retrouve ceux qu'on y avait laissés).
Si le plan choisi ne se charge pas (réseau coupé, serveur indisponible), le plan précédent
reste affiché et un message propose **« Réessayer »** ou **« Garder le plan affiché »** ;
re-choisir le même plan relance aussi la lecture.

La liste des plans proposés se règle dans **Réglages → Plan Lyautey → Plan des personnels**,
champ **« Autres plans proposés aux personnels »**. Elle est **propre à cette surface** : un
lecteur identifié peut ouvrir des plans que le plan public n'offre pas — une annexe, un niveau
technique, un site distant — sans que le public y ait accès. La carte d'accueil, elle, reste
celle du plan public. Une carte inactive n'est jamais proposée, même cochée.

## Décider ce que chacun voit

Chaque lieu porte cinq cases, « Masquer sur » : **Carte**, **Visite**, **Plan public**,
**Plan personnels**, **Plan e-nov**. Elles se règlent sur la fiche du lieu, et se règlent aussi **par lot**.

La même logique existe au niveau des **catégories** (« Visible sur ») : décocher une surface sur
une catégorie y retire d'un coup tous ses lieux.

### La revue des surfaces

Pour faire le tri sans ouvrir les fiches une par une :
**Réglages → Cartographie → Zones & repères**.

- Le filtre **Surface** liste les cinq surfaces avec, entre parenthèses, **combien de lieux
  chacune publie**. C'est la réponse à « qu'est-ce que le public voit, aujourd'hui ? ».
- Le filtre **Sur cette surface** (Affichés / Retirés) restreint la liste à ce qui vous
  intéresse, et se combine avec la recherche, la catégorie et la carte.
- Chaque ligne indique, en clair, sur quelles surfaces le lieu sort (« 👁 Carte, Plan public »).
- Les actions par lot **« Afficher sur une surface »** et **« Retirer d'une surface »**
  s'appliquent à toute la sélection.

Marche à suivre conseillée pour ouvrir proprement le plan public :

1. filtrer **Surface = Plan public**, **Sur cette surface = Affichés** ;
2. parcourir la liste et sélectionner tout ce qui n'a rien à y faire ;
3. action par lot **« Retirer d'une surface » → Plan public**.

Ces lieux restent visibles sur le plan des personnels : vous ne perdez rien, vous déplacez.

## Ce qui est partagé avec le plan public, et ce qui ne l'est pas

| Réglage                                           | Partagé avec le plan public ?                        |
| ------------------------------------------------- | ---------------------------------------------------- |
| La carte affichée, son calage GPS                 | **Oui** — c'est la même carte de l'établissement     |
| L'identité visuelle (couleurs, logo)              | **Oui**, hors la teinte brune qui distingue les deux |
| Titre, message d'accueil, mention                 | Non — propres au plan des personnels                 |
| Profils autorisés (compte)                        | Non — propres au plan des personnels                 |
| Catégories cochées d'office, masquées             | Non — propres au plan des personnels                 |
| Autres plans proposés au changement               | Non — propres au plan des personnels                 |
| Mode d'entrée, code, mot de passe, profil endossé | Non — propres au plan des personnels                 |

La carte n'a volontairement **pas** de réglage séparé : deux réglages à tenir synchronisés à la
main finiraient par diverger, pour aucun gain.

## Points d'attention

⚠️ **Le plan des personnels ne fonctionne pas hors ligne.** Le plan public garde sa dernière
carte en mémoire sur l'appareil ; celui-ci ne garde que l'habillage, jamais le contenu. C'est
délibéré : des consignes internes ne doivent pas rester sur un téléphone après un changement de
poste, un départ ou un prêt d'appareil. Sans réseau, l'application s'ouvre et dit qu'elle ne
peut pas charger.

⚠️ **La distinction visuelle repose sur la couleur et le titre.** La barre haute est brune sur
proflyautey, bleu marine sur planlyautey ; l'icône d'onglet est la même (logo officiel du
lycée). Regardez la couleur de la barre avant de montrer votre écran à quelqu'un d'extérieur.

⚠️ **« Retiré du plan public » n'est pas « secret ».** C'est une mesure d'éditorialisation :
on ne met pas la chaufferie sur le plan des familles. Pour une information réellement sensible,
utilisez en plus le champ « Qui peut voir » du lieu, qui la réserve à des profils précis.

---

**Voir aussi** : [Plan Lyautey (public)](presentation.md) ·
[Carte et zones](../foretmap/carte-et-zones.md) ·
[Comptes, rôles et groupes](../foretmap/comptes-roles-et-groupes.md)
