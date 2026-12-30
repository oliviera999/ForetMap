# Comptes, rôles et groupes — ForetMap

> **Public de ce document : professeurs et administrateurs.**
> Il décrit ce que l'application fait aujourd'hui, sans jargon technique.
> Retour au sommaire : [../README.md](../README.md)

## À quoi ça sert

Tout ce qui touche aux personnes : comment on crée un compte et on se connecte, ce que
chaque rôle a le droit de faire, comment les élèves sont organisés en groupes (classes,
équipes, clubs) et comment un professeur gère tout cela.

## Se connecter et s'inscrire

- **Un seul écran de connexion** pour tout le monde : identifiant (e-mail ou pseudo) +
  mot de passe, ou compte Google. Le système reconnaît automatiquement s'il s'agit d'un
  élève, d'un professeur ou d'un administrateur.
- **Double authentification des comptes admin et n3boss** : après le mot de passe (ou Google,
  ou l'arrivée depuis un cours Moodle), ces comptes donnent un code à 6 chiffres affiché par
  une application sur leur téléphone. Les élèves, personnels et profs de classe ne sont pas
  concernés. Elle protège ForetMap, **pas l'entrée dans Gnomes & Licornes**, qui reste au mot de
  passe seul. Activation, codes de secours, téléphone perdu et réglage :
  [double-authentification.md](double-authentification.md).
- **Bas de l'écran de connexion** : sous le lien « Vos données » s'affichent l'auteur et
  le ou les contributeurs du projet, puis un message libre facultatif. Un administrateur
  les modifie dans **Réglages → Accueil & modules → Contenus du site** (« Auteur »,
  « Contributeur(s) », « Message au bas de l'écran de connexion ») ; vider un champ fait
  disparaître la mention. L'auteur et
  les contributeurs sont repris à l'identique sur la page « À propos ».
- **Google ne crée pas de compte par défaut** : la connexion Google ne fonctionne que si
  le compte existe déjà (même adresse e-mail). Un administrateur peut activer, dans les
  réglages d'accueil, la **création automatique à la première connexion Google** — un
  compte élève « visiteur » est alors créé. Tant que ce réglage est désactivé (valeur
  livrée), aucun utilisateur ne peut s'inscrire via Google.
- **La connexion Google élève peut être coupée** : dans les réglages d'accueil, la case
  « Afficher "Google élève" » (cochée par défaut) retire le bouton Google des élèves de
  l'écran de connexion, et le serveur refuse alors aussi leur connexion Google. Ils se
  connectent par identifiant et mot de passe ; la connexion Google enseignant a son propre
  réglage. Ces deux cases ne concernent pas Gnomes & Licornes.
- **Couper Google partout** : dans **Réglages → Sécurité**, « Autoriser OAuth Google côté
  serveur » (activé par défaut) coupe la connexion Google de toutes les applications, plan des
  personnels et Gnomes & Licornes compris. Les personnes qui n'ont que Google pour entrer
  doivent d'abord se créer un mot de passe (« Mot de passe oublié »).
- **Enseignants (prof de classe, n3boss, admin)** : Google ne crée **jamais** un compte
  enseignant. Le compte doit être créé avant (Profils → Comptes ou import), avec
  **exactement** l'adresse Google du lycée. Si la connexion Google enseignant échoue,
  un message explique les causes possibles (compte absent, e-mail différent, adresse
  déjà liée à un compte élève/visiteur, domaine non autorisé, compte inactif, connexion
  Google enseignant désactivée dans les réglages…). Quand le blocage vient de Google
  lui-même, le message le dit aussi : connexion expirée ou déjà utilisée (il suffit de la
  relancer), identifiants de connexion du serveur refusés par Google (à signaler à
  l'administrateur), ou Google injoignable. En mode enseignant, aucun compte
  visiteur n'est créé à la place, même si la création automatique élève est activée.
- **Un compte Google par compte ForetMap.** À la première connexion Google, l'identifiant
  Google est **lié** au compte ; ensuite, c'est cet identifiant qui est reconnu, avant
  l'adresse e-mail. Un autre compte Google qui porterait la même adresse est refusé
  (« déjà lié à un autre compte Google ») : une adresse ne peut pas être « réservée » par
  un tiers.
- **Seules les adresses des domaines du lycée sont acceptées par Google.** Une adresse
  Google **hors** de ces domaines — typiquement l'adresse personnelle d'un administrateur —
  est refusée tant qu'elle n'a pas été **déclarée explicitement** dans la configuration du
  serveur (variable `GOOGLE_OAUTH_ALLOWED_EMAILS`, plusieurs adresses séparées par des
  virgules). Aucune adresse personnelle n'est inscrite d'avance : c'est volontaire, le code
  du projet étant hébergé sur un dépôt. Si un administrateur se connectait jusqu'ici avec
  une adresse personnelle, cette variable doit être renseignée sur le serveur, sinon sa
  connexion Google échouera (la connexion par identifiant + mot de passe reste, elle,
  disponible).
- **L'inscription des élèves est autonome** : prénom, nom, mot de passe (pseudo,
  e-mail et description optionnels). Un administrateur peut désactiver
  l'inscription libre dans les réglages : « Autoriser la création de comptes » est
  l'**interrupteur général** — décoché, il ferme le formulaire d'inscription **et** la
  création automatique d'un compte à la première connexion Google, quel que soit l'état du
  réglage Google situé juste en dessous. Jusqu'au 23 septembre 2026, les deux réglages
  étaient indépendants et ce second chemin restait ouvert. Le **pseudo** accepte les lettres
  (y compris accentuées), les chiffres et les signes `.` `_` `-` `+` (ex. `prenom.nom`) ; pas
  d'espace ni de `@`.
- **Modifier son profil** (pseudo, e-mail, description, photo, mascotte, niveau d'affichage) :
  depuis « Mon profil », sans redonner son mot de passe — être connecté suffit, **sauf pour
  changer d'adresse e-mail**. Depuis le 30 septembre 2026, un nouvel e-mail demande le **mot
  de passe actuel** (un champ apparaît sous « Mail » dès que l'adresse change) : l'e-mail
  sert au « mot de passe oublié », le changer sans contrôle suffisait à s'approprier un
  compte laissé ouvert. Le changement **déconnecte les autres appareils**, annule un lien
  « mot de passe oublié » encore ouvert, et un courriel prévient l'**ancienne** adresse.
  Un compte **Google sans mot de passe** doit d'abord s'en donner un, par le lien reçu par
  e-mail (voir ci-dessous), ou demander le changement à un administrateur ; pendant une
  **prise de contrôle**, l'e-mail ne se change pas.
- **Avatar par défaut** : un compte sans photo reçoit un avatar dessiné à partir de son
  pseudo (à défaut, de son prénom et de son nom). Depuis octobre 2026, ce dessin est
  **produit par le serveur de l'application** : plus aucun service extérieur n'est contacté
  et le nom n'apparaît dans aucune adresse. Le dessin est le même qu'avant ; changer de pseudo
  le change. Dans « Mon profil », **Utiliser l'avatar par défaut** retire la photo déposée.
  Les avatars ne sont visibles que là où le compte l'était déjà (en-tête, fiche, classement
  de l'encadrement). Le style « Adventurer Neutral » est une œuvre de Lisa Wischofsky,
  adaptée par DiceBear, sous licence CC BY 4.0 : l'attribution figure dans « Mon profil » et
  dans **À propos → Crédits graphiques**.
- **Niveau de contenu** (comptes du personnel, depuis le 22 novembre 2026) : « Mon profil »
  propose le niveau auquel le compte consulte les contenus pédagogiques (cycle 3 → université,
  ou _Complet (vue gestion)_), et un bouton **Revenir au niveau de mes groupes**. Un élève ne
  voit pas ce réglage. Détail :
  [Le niveau de contenu des professeurs](niveaux-pedagogiques-biodiversite.md#le-niveau-de-contenu-des-professeurs-et-du-personnel).
- **Changer son mot de passe** : depuis « Mon profil », élève comme enseignant, en redonnant
  le mot de passe actuel (12 caractères minimum pour un enseignant). Les autres appareils
  sont déconnectés. Un compte **Google** sans mot de passe ne s'en donne plus un directement
  (depuis le 19 novembre 2026) : le bouton **Changer le mot de passe** affiche « Un lien pour
  définir votre mot de passe vous a été envoyé par e-mail » et envoie ce lien à l'adresse du
  compte ; c'est en l'ouvrant qu'on choisit son mot de passe (« mot de passe oublié » mène au
  même lien). Être connecté ne suffit donc plus : sans cela, quelqu'un qui trouvait une
  session ouverte posait un mot de passe, puis s'en servait pour changer l'e-mail et garder
  le compte. Un compte qui n'a **ni mot de passe ni e-mail** reçoit un message lui demandant
  de s'adresser à un administrateur (lien de réinitialisation depuis la fiche du compte).
- **Mot de passe provisoire ou à renouveler** : quand un mot de passe est **provisoire** (posé
  par un responsable ou par le jeu) ou doit être remplacé par mesure de sécurité, la personne
  peut se connecter, mais l'application ouvre aussitôt « **Mon profil** » avec le message « Ton
  mot de passe est provisoire : choisis-en un nouveau ci-dessous. » — élève comme enseignant.
  **Tant que le mot de passe n'est pas changé, rien d'autre n'est possible** : les écrans qui
  demandent d'être connecté refusent avec « Changement de mot de passe requis » et ramènent à
  « Mon profil » ; seuls les contenus publics (ceux qu'un visiteur non connecté voit) restent
  affichés, sans le temps réel. Une fois le nouveau mot de passe enregistré (avec le mot de
  passe actuel), tout redevient normal sur cet appareil ; les autres appareils sont
  déconnectés. Un administrateur qui **prend la main** sur ce compte pour l'aider n'est pas
  bloqué (mais ne peut pas changer le mot de passe à sa place).
- **Connexion refusée** : un seul message (« Identifiant ou mot de passe incorrect »), que le
  compte existe ou non ; après cinq échecs sur un même compte, quel que soit l'identifiant
  utilisé (pseudo, e-mail, pseudo de jeu) — essais faits depuis la connexion de Gnomes &
  Licornes compris —, la connexion est bloquée quelques dizaines de secondes, puis de plus
  en plus longtemps. « Compte inactif » n'apparaît qu'avec le bon mot
  de passe.
- **Le code de classe** : à l'inscription, l'élève peut saisir le code fourni par son
  professeur. Bon code → son compte rejoint directement le groupe et reçoit le rôle
  d'élève. Code erroné → l'inscription est refusée avec un message clair (aucun compte
  n'est créé, l'élève corrige et réessaie). Sans code → le compte est créé en
  « visiteur ».
- **Le compte en attente** : un visiteur n'est averti par aucun bandeau (celui-ci a été
  retiré à la demande de l'établissement). Il voit simplement une version réduite de
  l'application, centrée sur la Visite et la Biodiversité ; c'est au professeur de le
  rattacher à son groupe (liste « comptes en attente de rattachement ») ou de lui
  fournir un code de classe.
- **Mot de passe oublié** : procédure par e-mail, pour les élèves comme pour les
  professeurs. Un mot de passe changé (par e-mail, par l'utilisateur ou par un
  administrateur) **déconnecte toutes les sessions ouvertes** de ce compte, sur ForetMap
  comme dans Gnomes & Licornes. Une **prise de contrôle** ouverte par ce compte est
  coupée au même moment : on ne peut plus agir à sa place, ni « revenir à mon compte »
  pour récupérer une session encore valide.
- **Combien de temps reste-t-on connecté ?** Une session dure 1 h 30 (réglage « Sécurité »),
  mais elle **se prolonge toute seule tant qu'on se sert de l'application** : plus de
  déconnexion en plein travail. En revanche, une session est close au bout de **12 heures**
  au total (second réglage « Sécurité »), et un onglet laissé de côté plus de 1 h 30 sans
  rien faire demande une reconnexion. Fermer l'onglet ne déconnecte pas.
- **Trop d'essais** : cinq mots de passe faux sur le même identifiant bloquent ce compte
  30 secondes, puis de plus en plus longtemps (jusqu'à 15 minutes) — sans gêner les autres
  élèves de la classe qui partagent la même connexion.
- **Longueur minimale du mot de passe** : le réglage « Sécurité » fixe le minimum pour
  les **élèves** (**8 caractères** par défaut, et jamais moins — recommandation de la
  CNIL pour un accès limité aux tentatives ; il valait 4 avant le 30/09/2026). Les comptes **professeur et administrateur**
  ont un minimum propre de **12 caractères**, qui ne descend jamais en dessous quel que
  soit le réglage : ce sont eux qui peuvent voir l'application « comme » n'importe quel
  utilisateur, donc leur mot de passe protège bien plus que leur seul compte. Les mots
  de passe déjà en place continuent de fonctionner : la règle ne s'applique qu'à une
  création de compte ou à un changement de mot de passe.

## Les rôles et les paliers

| Rôle                    | Qui                                             | Ce qu'il peut faire                                                                                                                               |
| ----------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Visiteur**            | Compte non promu (classe sans tâches, passage…) | Visite et Biodiversité seulement — **pas** de carte de travail ni de tâches                                                                       |
| **Personnel**           | Staff non enseignant (AED, vie scolaire…)       | Visite, Biodiversité et le Plan des personnels ; **participe au forum** et aux commentaires — pas de carte de travail ni de tâches                |
| **n3beur novice** 🪨    | Élève rattaché, 0 tâche validée                 | Carte, tâches, quiz, carnet, forum                                                                                                                |
| **n3beur avancé** 🌿    | 5 tâches validées                               | Idem — le palier marque la progression                                                                                                            |
| **n3beur chevronné** 🏆 | 10 tâches validées                              | Idem                                                                                                                                              |
| **Prof de classe**      | Enseignant tuteur d'une ou plusieurs classes    | Suivre les élèves **de ses groupes** (voir ci-dessous) et participer au forum — **pas** l'interface n3boss, ni la gestion des tâches ou du jardin |
| **n3boss**              | Animateur / responsable pédagogique forêt       | Gestion pédagogique large (zones, plantes, tâches, visite, élèves, stats…), carnet personnel — **ce n'est pas** l'admin                           |
| **Administrateur**      | Compte aux pleins pouvoirs établissement        | Tout le n3boss (y compris carnet personnel), plus réglages, rôles, secrets, prise de contrôle, audit technique                                    |

> **« Personnel » crée un compte enseignant.** C'est un détail technique qui se voit à deux
> endroits : à l'import et à la création unitaire, un « Personnel » suit le plancher de mot de
> passe des comptes enseignants (plus long que celui des élèves), et il n'apparaît pas dans les
> listes d'élèves. Cela ne lui donne **aucun** droit d'encadrement : ses droits restent ceux du
> tableau ci-dessus. Un n3boss peut tenir le fichier des personnels sans être administrateur.

> **Deux noms pour un même profil.** Le profil enseignant « fort » s'écrit `prof` côté
> technique (fichier d'import, API) et s'affiche **« n3boss »** dans l'application : un compte
> enrôlé en « prof » apparaît donc en « n3boss », ce n'est pas une dérive. De même, « Prof de
> classe » (`prof_classe`) est un **autre** profil, plus restreint — c'est lui qu'il faut
> choisir pour un tuteur de classe.

- La montée de palier est **automatique** (nombre de tâches validées) et saluée par une
  fenêtre de félicitations. Elle **relève le profil attribué** du compte ; elle ne fait
  jamais baisser un palier posé à la main (voir « Quel profil fait foi ? » ci-dessous).
- **Le rang d'un palier sur mesure suit son seuil.** Entre deux paliers, c'est le **seuil de
  tâches** qui dit s'il y a montée (et donc félicitations) ; mais quand un groupe confère un
  palier, c'est le **rang** qui départage (« Quel profil fait foi ? »). Depuis septembre 2026,
  un palier créé dans la console reçoit un rang à mi-chemin entre ses voisins de seuil (par
  exemple 310 pour un palier à 40 tâches au-dessus de « chevronné », rang 300), au lieu du
  rang fixe 150. Les paliers « bébé », « expert » et « ultime » ont été réalignés (rangs 90,
  310 et 315) : « expert » passait sous « chevronné », et sa montée s'affichait comme une
  baisse, sans félicitations.
- **Au rattachement à un groupe**, le compte reçoit aussitôt le profil que le groupe
  confère, s'il est plus élevé que le sien : un visiteur qui rejoint une classe « n3beur
  novice » passe novice. Un élève qui revient avec 60 tâches validées retrouve son palier
  au prochain recalcul (validation d'une tâche ou bouton « Niveau auto. »). Un groupe peut
  aussi **imposer** son profil à ses membres, ce qui les sort entièrement de cette
  mécanique (voir « Les groupes » plus bas).
- **Rattrapage en masse ou compte par compte** : dans **Profils & utilisateurs →
  Comptes**, le bloc « Attribuer les profils d'après les tâches validées » attribue à
  chacun le palier mérité — pour tous les n3beurs, pour un groupe, ou pour un seul
  compte (bouton « Niveau auto. » sur sa ligne). Le bouton **Aperçu** montre qui
  changerait avant que **« Appliquer le recalcul »** n'écrive quoi que ce soit. Par défaut, seules les **montées** sont appliquées ; la
  case « Aligner strictement » autorise aussi la baisse d'un palier attribué au-dessus
  du nombre réel de tâches validées. Les profils hors échelle n3beur (n3boss, admin,
  MJ, prof de classe, profil sur mesure) ne sont jamais touchés. Les **noms affichés** des profils (dont « n3beur » /
  « n3boss ») se règlent dans **Profils & utilisateurs** ; ce n'est pas un réglage
  séparé dans Paramètres.
- Les rôles et leurs **permissions sont configurables** : un administrateur peut créer
  des profils sur mesure et ajuster finement qui a le droit de faire quoi (valider des
  tâches, gérer les plantes, lire les statistiques, exporter, modérer le forum…).
- Chaque action d'élève est faite **au nom du compte connecté**, vérifié par le
  serveur : impossible d'agir au nom d'un camarade.
- L'onglet **À propos** propose à tout le monde la documentation publique du projet
  (présentation, journal des versions, guide d'installation). Les **rapports d'audit
  interne** du site, eux, ne s'affichent que pour les comptes ayant le droit de lecture
  des réglages — administrateurs en pratique — et s'ouvrent directement dans la page.
  Ils recensent des faiblesses techniques connues : ce n'est pas une lecture destinée
  aux élèves. La carte **Crédits graphiques** y donne l'attribution du dessin des avatars
  par défaut.

### Quel profil fait foi ? — « le plus élevé l'emporte »

Un compte porte un **profil attribué** (posé par un administrateur, un import, la
création du compte ou la montée automatique) et peut recevoir un profil de **chacun de
ses groupes** (le « profil par défaut » du groupe). Le **profil effectif** — celui qui
ouvre réellement les droits — est **le plus élevé** de tous : entre le profil attribué et
les profils conférés par les groupes actifs, c'est le rang le plus haut qui compte ; à
rang égal, le profil attribué. Concrètement :

- un élève « n3beur avancé » qui rejoint une classe « n3beur novice » **reste avancé** ;
- un visiteur qui rejoint cette classe **devient novice** tant qu'il en est membre, et
  redevient visiteur s'il la quitte (le profil attribué n'a pas bougé) ;
- un **personnel** rattaché à une classe **reste personnel** : son profil est au-dessus de
  tous les paliers n3beur. C'est voulu — « Personnel » dit _qui est cette personne_, pas où
  elle en est d'une progression, et le lui retirer lui fermait le Plan des personnels ;
- un groupe **sans** profil par défaut (« Visiteur ») ne change rien pour personne ;
- seule la case **« Imposer ce profil »** d'un groupe permet de **forcer plus bas** : le
  profil du groupe devient alors le profil effectif de ses élèves, même s'ils ont mieux.
- **Un enseignant ne reçoit jamais de profil par un groupe** : ni conféré, ni imposé. Seul
  son profil attribué compte. Sans cette règle, un prof de classe membre d'une classe dont
  le profil par défaut était « n3boss » devenait n3boss — avec la vue sur tout
  l'établissement.
- **Un groupe ne confère qu'un profil élève** (visiteur ou palier n3beur), à ses élèves :
  rattachement, code de classe ou synchronisation ne transmettent jamais un profil
  d'encadrement ni « Personnel ».
- un enseignant **sans profil** reçoit **« Prof de classe »** (jamais n3boss) ; un élève
  sans profil est **visiteur**.

La fiche d'un compte affiche les deux : le profil attribué, et le profil effectif avec
son origine (« conféré par le groupe Sixième 3 », « imposé par… »).

### n3boss n'est pas administrateur

Le **n3boss** est le rôle enseignant « fort » de la forêt (pilotage pédagogique).
L'**administrateur** est au-dessus : réglages d'établissement, création et réglage des
profils de droits, secrets, prise de contrôle temporaire sur un compte. Un n3boss ne
peut pas se promouvoir administrateur, ni créer ou modifier un compte administrateur.
Depuis octobre 2026, il ne crée pas non plus d'**autre n3boss** : hors administrateur, on
n'attribue qu'un profil de rang **strictement inférieur** au sien (un n3boss peut créer un prof
de classe, un personnel ou un élève). Seul l'administrateur nomme un n3boss.

Aujourd'hui, le n3boss par défaut dispose déjà de pouvoirs sensibles qu'il faut avoir
en tête avant de distribuer le rôle : créer des comptes prof de classe, supprimer des
comptes élèves, lire le journal d'audit. Ce n'est pas « toute la gestion pédagogique »
au sens anodin du terme. Le **journal de sécurité** (adresses IP, navigateur, export
incident) reste réservé à l'administrateur.

### Voir l'application comme un autre rôle (menu Aperçu)

Un n3boss ou un administrateur peut vérifier ce que voient les autres sans changer de
compte : le bouton **Aperçu** de l'en-tête propose _Ma vue habituelle_, _Vue n3beur_ et,
pour l'administrateur, _Vue n3boss_. Le même menu règle l'affichage biodiversité
(Collège / Lycée / Université — voir
[Niveaux pédagogiques](niveaux-pedagogiques-biodiversite.md#le-menu-aperçu)). Un
bandeau rappelle l'aperçu en cours et permet d'en sortir en un clic ; les droits réels
restent actifs quand on agit. À ne pas confondre avec la **prise de contrôle** d'un
compte, réservée à l'administrateur et signalée par son propre bandeau.

### Deux métiers d'enseignant : n3boss et prof de classe

L'établissement a besoin de **deux postures distinctes**, pas d'un seul professeur
« tout faire ».

|                         | **n3boss**                                        | **Prof de classe**                                                     |
| ----------------------- | ------------------------------------------------- | ---------------------------------------------------------------------- |
| Public élève typique    | n3beurs (carte, tâches, progression)              | Élèves restés **visiteurs** (souvent une classe entière, ex. sixièmes) |
| Tâches                  | Crée, affecte, valide                             | **Aucune** charge de tâches : ni création, ni validation               |
| Interface               | Barre haute Contenus / Suivi / Admin              | **Même navigation basse** qu’un visiteur connecté                      |
| Contenu jardin / visite | Zones, plantes, visite, quiz…                     | Pas d’édition ; **parcours visite** + apprentissages comme un visiteur |
| Élèves                  | Vue **globale** de l'établissement (choix assumé) | Uniquement les élèves **de ses groupes**                               |
| Création de comptes     | Oui (matrice actuelle)                            | **Paramétrable** — absente par défaut ; un admin peut l'ouvrir         |

Le profil système **« Prof de classe »** est distinct du n3boss. En pratique :

1. **Association aux groupes** : le compte enseignant est rattaché à une ou plusieurs
   classes / groupes ; il ne voit et n'agit que sur les élèves de ce périmètre.
2. **Élèves en visiteurs** : les membres de ces classes restent (ou sont placés) en
   rôle **visiteur** — ils voient Visite et Biodiversité, **pas** les tâches ni la
   carte de travail. Le rattachement au groupe **ne les promeut pas** en n3beur : laisser
   le profil par défaut du groupe sur « Visiteur » (aucun effet). Si des élèves de la
   classe ont déjà un palier n3beur venu d'ailleurs, cocher en plus **« Imposer ce
   profil »** : c'est ce qui les ramène — et les maintient — en visiteur.
3. **Même parcours qu’un visiteur connecté** : Visite, Biodiversité, Quiz, Glossaire,
   Réseau, Tutoriels — pour valider soi-même les apprentissages (espèces, termes,
   tutos). En plus : onglets **Stats** (stats personnelles des élèves du périmètre)
   et **Classe** (liste des comptes de ses groupes, rattachements, code de classe),
   sans édition des zones / plantes / contenus de visite. L'onglet Classe fonctionne
   sans le droit de gérer les profils : le prof de classe y voit ses groupes et leurs
   membres, pas le sélecteur de profil par défaut (réservé à l'administrateur et au
   n3boss).
4. **Création de comptes paramétrable** : les droits de **créer** et d'**importer**
   des comptes élèves ne font **pas** partie du socle. Un administrateur peut les
   cocher sur ce profil (ou un profil dérivé). Hors vue globale, la création unitaire
   exige de rattacher l'élève à un groupe du périmètre du professeur.
5. **Pas d'escalade** : ce profil ne donne pas les pouvoirs administrateur, ni la
   totalité des pouvoirs n3boss.
6. **Pas d'« Accès interface n3boss »** : le prof de classe livré ne porte pas ce droit.
   Il n'en a pas besoin — ses fonctions d'encadrement (stats de ses élèves, gestion de
   ses groupes, plan des personnels) tiennent chacune à leur propre droit, et un compte
   enseignant connecté voit l'application même sans lui. La console refuse de décocher
   ce droit sur « Admin » et « n3boss » seulement.
7. **Ce que le profil contient, exactement** : lire les groupes, gérer ses groupes, lire
   les statistiques et les carnets d'observation de ses groupes, ouvrir le **Plan des
   personnels**. Il n'a **aucun** droit sur les tâches ni sur les clés d'identification ;
   le **forum** lui est ouvert comme à tout compte connecté.
8. **Ses écrans** : l'onglet Stats s'intitule « Statistiques de mes élèves » et ne montre
   ni compteurs de tâches ni le bloc Quiz de tout l'établissement ; l'onglet Classe
   s'intitule « Ma classe ». Les visites guidées de ces deux onglets ont un texte dédié,
   et le centre de notifications ne propose pas de préférences Tâches ni Échéances. Comme
   tout compte du personnel, il consulte les fiches biodiversité à **son niveau de
   contenu** (Mon profil ; à défaut le niveau de sa classe, sinon le cycle 3 — voir
   [Le niveau de contenu des professeurs](niveaux-pedagogiques-biodiversite.md#le-niveau-de-contenu-des-professeurs-et-du-personnel)).
   Le
   bouton « Connexion professeur » n'apparaît pas : il est déjà connecté avec son compte
   enseignant. « Mon profil » affiche le nom réel du profil (« Prof de classe »), jamais
   « n3boss ».

### Portée de groupe

L'application limite un enseignant à **ses** groupes (stats, observations, forum,
tâches, gestion des groupes filtrés ; refus hors périmètre), sauf s'il dispose de la
vue globale.

**Règle d'établissement** : le **n3boss** (et l'administrateur) a la vue globale —
tous les élèves. Le **prof de classe** n'a **pas** cette vue : hors de ses groupes,
aucune gestion d'élèves ni de classes. La vue globale tient au **profil** (n3boss,
administrateur, ou un profil sur mesure de rang au moins égal au n3boss), pas à une
permission de statistiques : donner « lire toutes les statistiques » à un prof de
classe ne lui ouvre pas les autres classes.

## Les groupes

Les groupes structurent la vie pédagogique :

- **Types** : classe, équipe, unité, club — avec sous-groupes possibles.
- **Membres** : le professeur compose les groupes (élèves et enseignants). Un
  enseignant membre d'un groupe l'**encadre** : c'est ce rattachement qui délimite le
  périmètre d'un prof de classe. Il n'y a plus de « responsable » distinct du membre.
  Un prof de classe ne peut ajouter à ses groupes que des comptes déjà présents dans son
  périmètre, ou des élèves qui n'ont encore **aucune** classe ; l'élève d'une autre classe
  est refusé (« Utilisateur hors périmètre »). L'administrateur et le n3boss ne sont pas
  limités. Pour **retirer** quelqu'un d'un groupe, il faut un rang **strictement
  supérieur** au sien : un prof de classe retire ses élèves, pas un autre prof de classe ni
  un n3boss. Seul l'administrateur retire n'importe qui.
- **Ce que voit un élève** : un élève membre d'un groupe n'en voit que les **prénoms** des
  membres, pour son propre groupe seulement — ni nom de famille, ni profil, ni les
  sous-groupes. La liste complète reste réservée aux comptes qui ont la lecture des groupes.
- **Parent** : dans le panneau de réglages, un groupe peut être **rattaché à un groupe
  parent** (une équipe sous sa classe) ou **détaché** (« Aucun parent »). Un groupe ne peut
  pas devenir son propre descendant, et un prof de classe ne rattache qu'à un parent de
  son périmètre. Quand on **supprime** un sous-groupe, ses propres sous-groupes remontent
  d'un cran, sous le parent du groupe supprimé : ils restent dans la classe.
- **Classes racines** : sans la vue globale, un prof de classe ne crée pas de classe de
  premier niveau. Par cohérence, il ne peut pas non plus en fabriquer ou en faire
  disparaître autrement : il ne **détache** pas un sous-groupe de sa classe, ne
  **désactive** ni ne **supprime** une classe racine, et l'import de groupes refuse chez
  lui les lignes sans parent ou marquées « aucun ». Il gère librement les sous-groupes
  de ses classes.
- **Niveau de la classe** : cycle 3, cycle 4, seconde, première ou terminale (spécialité
  SVT ou enseignement scientifique), ou **Université**. C'est **le niveau des élèves du
  groupe** (depuis le 25 septembre 2026, la seule échelle de niveau d'un élève) : il fixe
  leur affichage biodiversité (Collège, Lycée ou Université), resserre les notions du quiz
  et du glossaire (une classe de cycle 3 ne voit plus le cycle 4) et règle les questions
  posées pour valider une fiche. Laissé vide, il **hérite du groupe parent** : on le règle
  une fois sur l'unité « Niveau 6ᵉ » et toutes ses classes en profitent. Un élève de
  plusieurs classes prend le plus haut niveau ; une séance en cours impose le sien. Voir
  [Niveaux pédagogiques](niveaux-pedagogiques-biodiversite.md#qui-règle-le-niveau-et-où).
  - **Proposé d'après le nom.** À la création d'un groupe comme dans ses **Réglages**, le
    formulaire propose le niveau tiré du nom (« 601 » → cycle 3, « 4B » → cycle 4,
    « 2nde A » → seconde…). À la création, il est pré-rempli et reste modifiable ; dans les
    réglages, le bouton **« Utiliser cette proposition »** le reporte dans le champ. Rien
    n'est enregistré sans clic sur **Créer** ou **Enregistrer**. Pour une première ou une
    terminale, le nom doit dire la voie (« spé SVT », « ens. sci. ») ; sinon le formulaire
    demande de la choisir. Une équipe ou un club n'a pas de proposition : laissé vide,
    chacun de ses élèves garde le niveau de sa classe.
  - **Classes sans niveau signalées.** La liste des groupes affiche le niveau de chaque
    groupe (« hérité de … » quand il vient du parent). Une classe ou une unité active sans
    niveau, même hérité, porte la mention **« Niveau à renseigner »** ; un bandeau en donne le
    nombre et la case **« Seulement les classes sans niveau »** permet de les retrouver.
  - **Classes existantes et import Moodle.** Le 25 septembre 2026, les classes et unités
    dont le nom ne laisse aucun doute ont reçu leur niveau automatiquement ; l'import des
    cohortes Moodle pose de même le niveau d'un groupe qu'il crée. Dans le doute, le niveau
    reste vide et la classe apparaît « à renseigner ».
  - **Ancien réglage d'affichage** : le panneau garde, replié, l'ancien choix « Affichage
    biodiversité — Collège / Lycée / Université » du groupe. Il ne sert plus que pour un
    groupe sans niveau de classe, même hérité, et disparaîtra.
- **Profil par défaut** : un groupe peut conférer un profil à ses membres (par exemple
  « n3beur novice » pour une classe) — c'est ce qui promeut un visiteur en élève dès son
  rattachement, selon la règle « le plus élevé l'emporte ». Changer ce profil réaligne
  aussitôt tous les membres. Ce réglage est réservé à l'**administrateur et au n3boss** ;
  depuis octobre 2026, la liste ne propose que les **profils élèves** : visiteur, paliers
  n3beur et paliers sur mesure. Un groupe ne confère **jamais** un profil d'encadrement
  (n3boss, administrateur, prof de classe), ni « Personnel », ni un profil du jeu Gnomes &
  Licornes — pas même posé par un administrateur, par un fichier d'import de groupes ou par
  la synchronisation Moodle. Un groupe qui en portait un avant cette date le garde affiché,
  mais **ne le confère plus à personne** : le panneau de réglages du groupe le signale
  (« n'est pas un profil élève : il n'est conféré à aucun membre »), et les membres qui
  l'avaient reçu retrouvent leur propre profil à leur prochaine connexion, ou dès que le
  profil par défaut du groupe est changé. Pour donner un profil d'encadrement, on l'**attribue au compte**
  (Profils & utilisateurs → Comptes). Hors administrateur, on ne pose sur un groupe qu'un
  profil de rang **strictement inférieur** au sien. Un groupe laissé sur « Visiteur » n'a
  **aucun effet** sur ses membres.
  - **Rattacher, c'est conférer** : ajouter un compte à un groupe (un par un, en lot, par la
    liste des membres, à la création ou à la duplication d'un compte, à l'import) et générer
    son **code de classe** suivent la même règle. Hors administrateur, si le profil par défaut
    du groupe est de rang égal ou supérieur au sien, le rattachement est refusé (« rattachement
    réservé à un profil plus élevé »). Avec les profils livrés, un prof de classe rattache
    librement à une classe « n3beur novice / avancé / chevronné » ; la règle ne joue que pour un
    profil sur mesure de rang élevé.
- **Imposer ce profil** : par défaut, le rôle du groupe n'est qu'un **plancher** — les tâches
  validées font ensuite monter chacun, et un palier déjà acquis n'est jamais repris. La case
  **« Imposer ce profil »** (dans le panneau de réglages du groupe, juste sous le choix du
  profil) renverse la règle : le profil du groupe devient **le** profil de ses membres. Il
  s'applique aussi **en baisse**, il se réapplique tout seul à chaque passage, et la montée
  automatique — comme le recalcul par tâches validées — laisse ces comptes tranquilles (ils
  apparaissent en « profil imposé par son groupe » dans le rapport de recalcul). C'est le
  réglage d'une classe de passage qu'on veut tenir en « Visiteur », ou d'un groupe qu'on
  ouvre d'emblée en « n3beur avancé » sans attendre le compteur de tâches.
  - La case n'est disponible **qu'avec un profil choisi** : il n'y a rien à imposer tant que
    le groupe suit la règle automatique.
  - **Les enseignants sont épargnés** : un compte enseignant membre du groupe garde son
    profil. Le forçage ne sert pas à rétrograder un encadrant.
  - **Effet immédiat** : cocher la case (ou changer le profil imposé) réaligne les membres
    dès l'enregistrement, sans attendre qu'ils rouvrent l'application.
  - Un élève membre de **deux** groupes imposants reçoit le profil le plus élevé des deux.
  - La liste des groupes signale ces groupes d'une mention **« imposé »**.
- **Périmètre** : un groupe peut être limité à certaines cartes et certains projets. Le
  périmètre **cartes** est une vraie restriction d'accès : les membres du groupe (et de ses
  sous-groupes) ne voient plus que ces cartes — ni dans le sélecteur de carte, ni par un lien
  direct vers une zone, un repère ou un parcours d'une autre carte. Les **tâches** et les
  **projets** des autres cartes disparaissent aussi de leurs listes, comme leur réseau
  trophique et leur jeu de classification. Quatre précisions qui comptent au moment de
  composer les groupes :
  - **Un engagement pris reste.** Un élève garde la tâche où il est déjà inscrit et celle
    qu'il a proposée, même sur une autre carte. Une tâche sans carte reste visible de tous.
  - **Vide = aucune restriction.** Tant qu'aucun périmètre n'est posé, rien ne change.
  - **Les appartenances s'additionnent.** Un élève d'une classe bornée à la forêt qui est
    aussi membre d'un club **sans** périmètre retrouve toutes les cartes : le groupe le plus
    ouvert l'emporte. Pour cloisonner réellement, tous les groupes de l'élève doivent porter
    un périmètre.
  - **Sans effet sur les professeurs**, ni sur la visite publique (qui se consulte sans
    compte). Le périmètre cloisonne des classes entre elles, il ne ferme pas le site.

  Il n'y a plus de restriction individuelle par compte (l'ancien champ « Affiliation »
  de la fiche) : le périmètre cartes se règle **par groupe**, uniquement.

- **Code de classe** : chaque groupe peut générer son code d'inscription dans son
  panneau de réglages — affichable/imprimable pour la classe, **régénérable** (l'ancien
  code devient alors invalide) ou supprimable.
- **Comptes en attente** : le sous-onglet Groupes affiche la liste des visiteurs
  inscrits en autonomie, avec un rattachement unitaire ou **en lot** vers le groupe
  choisi (le rôle suit automatiquement). La liste donne le prénom, le nom et le pseudo de
  chaque inscrit, **jamais son adresse e-mail** (retirée en octobre 2026 : elle ne sert pas
  au rattachement).
- **Groupes venus de Moodle** : à la rentrée, l'administrateur peut créer et tenir à jour
  les groupes-classes depuis les cohortes Moodle. Ces groupes se comportent comme les
  autres (rôle par défaut, périmètre, sous-groupes). Moodle est maître des cohortes ; un
  élève ajouté à la main n'est pas retiré automatiquement — la divergence est signalée à
  l'administrateur pour trancher. Une activité du cours peut aussi ouvrir ForetMap déjà
  connecté (voir [La rentrée avec Moodle](rentree-moodle.md)).

### Composer des équipes

Dans la liste des groupes, le bouton **« Équipes »** ouvre la fenêtre « Composer des
équipes ». L'application répartit les élèves du groupe et de ses sous-groupes :

1. Choisir le **nombre d'équipes**, ou le nombre d'**élèves par équipe, au plus** (4 au
   départ). Les équipes ont la même taille, à un élève près.
2. Décocher les **absents**.
3. Au besoin, demander que deux élèves soient **ensemble** ou **séparés**. Si une demande ne
   peut pas être tenue, la fenêtre le dit et propose quand même des équipes.
4. Au besoin, cocher **« Répartir aussi les élèves selon leurs tâches validées »**, pour ne
   pas réunir tous les plus actifs. Ce compte ne sert qu'au tirage : aucun chiffre n'est
   affiché ni imprimé, et aucune équipe n'est classée.
5. **« Composer les équipes »**, puis **« Refaire un tirage »** autant de fois qu'on veut.

**« Copier »** donne la liste en texte ; **« Imprimer »** sort une feuille à afficher, avec les
prénoms suivis de l'initiale du nom (« Lina B. »). Deux élèves au même prénom et à la même
initiale sont départagés par une ou plusieurs lettres de plus.

> ⚠️ **Point d'attention** — les équipes et les demandes « ensemble » / « séparés » ne sont
> **pas enregistrées** : copiez ou imprimez avant de fermer la fenêtre. Un élève n'y a pas
> accès, et un prof de classe ne compose que dans ses groupes.

### Imprimer la feuille de QR codes

Dans la liste des groupes, le bouton **« QR codes »** ouvre une feuille A4 à imprimer et à
afficher en classe. Elle porte le nom du groupe et, avec leurs adresses en clair :

- **« Me connecter »** : l'écran de connexion. Chaque élève y entre avec son propre compte ;
  le code ne connecte personne à sa place.
- **« Faire la visite »** : la Visite sans compte, qui s'ouvre directement.

Si la Visite sans compte est fermée dans les réglages, son QR code n'est pas proposé et la fenêtre
le dit. Une feuille déjà imprimée mène alors à l'écran de connexion.

Les adresses sont les mêmes pour toutes les classes : le nom du groupe est écrit sur la feuille,
jamais dans une adresse. Les QR codes sont dessinés sur votre appareil, sans service extérieur.

## Un seul compte pour ForetMap et Gnomes & Licornes

Depuis septembre 2026, un élève qui joue à Gnomes & Licornes n'a **qu'un seul compte** :
son joueur est rattaché à un compte ForetMap, qui porte le mot de passe, l'adresse e-mail
et l'état du compte.

- Un joueur créé ou importé depuis le jeu reçoit automatiquement un compte ForetMap
  (« compte miroir »), membre du groupe correspondant à sa classe de jeu. Si un élève de
  même e-mail — ou de même pseudo, prénom et nom — existe déjà dans ForetMap, c'est **ce
  compte** qui est rattaché : pas de doublon, l'élève garde son mot de passe.
- Le mot de passe est **le même** dans les deux applications, quel que soit l'endroit où
  on le change. L'élève peut se connecter à ForetMap avec son pseudo de jeu.
- **Désactiver** un élève le coupe aussi du jeu ; le **supprimer** supprime son joueur
  (refusé si une partie en cours le retient). Supprimer le joueur côté jeu ne supprime que
  le compte miroir, jamais un compte élève inscrit dans ForetMap.
- Un élève peut, depuis son profil de jeu, **rattacher** son vrai compte élève à son
  joueur (le compte miroir est alors supprimé) ou le **détacher**.

## Télécharger ses données

Chacun peut récupérer tout ce que l'application garde sur lui, comme la loi le prévoit
(droit d'accès et droit à la portabilité du RGPD).

- Depuis **Mon profil**, le bouton **Télécharger mes données** produit une archive : la
  fiche du compte, les profils et groupes, les inscriptions aux tâches et les comptes
  rendus, les observations et mesures, le carnet, les messages du forum et les
  commentaires, les réponses aux quiz, les notifications, l'historique des connexions, les
  actions faites au journal d'audit (sans le détail qui nommerait d'autres personnes), les
  groupes et écarts de la synchronisation Moodle — et les photos et pièces jointes
  déposées. Si l'élève joue aussi à Gnomes & Licornes, la partie jeu est incluse
  (dont les échanges du marché, les événements de partie, les demandes d'action et les
  sortilèges).
- L'archive contient un fichier lisible avec un simple éditeur de texte, les fichiers
  déposés, et une notice qui explique son contenu. Les mots de passe n'y figurent jamais.
- Pour une personne qui ne peut pas se connecter (compte désactivé, demande écrite d'un
  parent), l'**administrateur** ouvre la fiche du compte et clique sur **Exporter les
  données du compte**, dans la section Actions. Ce bouton est réservé à l'administrateur
  (droit « Export des données d'un compte ») et chaque export est inscrit au journal
  d'audit.
- Pour un élève, une case facultative, **« Joindre le motif des mises en retrait (Gnomes &
  Licornes) »**, ajoute à l'archive ce que le professeur a écrit en mettant l'élève en retrait.
  Sans elle, l'archive ne contient pas ce motif. Le choix est noté au journal d'audit.
- Pour éviter les abus, on ne peut pas produire plus de dix archives par heure.
- Avant même d'avoir un compte, chacun peut lire la page **« Vos données »** (lien sous la
  carte de connexion, phrase d'information dans le formulaire d'inscription, rubrique
  **À propos**) : ce qui est gardé, qui le voit, combien de temps, et ses droits. Détail :
  [Vos données](../exploitation/vos-donnees.md).
- Pendant un « Voir comme cet utilisateur », le bouton du profil est refusé :
  l'administrateur passe par l'export de la fiche, qui est tracé à son nom.

## La gestion des utilisateurs

L'onglet **Profils & utilisateurs** est découpé en **sous-onglets** pour rester lisible
quand l'établissement a beaucoup de comptes et de groupes. À la première visite il
s'ouvre sur **Comptes**, qui est l'usage quotidien ; ensuite, c'est le dernier
sous-onglet consulté qui est rouvert.

> **Vocabulaire.** Dans l'interface et dans cette documentation, on dit **profil** pour
> l'ensemble de droits attribué à une personne (visiteur, n3beur novice, prof de classe,
> administrateur…). Le mot « rôle » ne subsiste que côté technique (API, base de
> données) ; il désigne exactement la même chose.

- **Profils** : créer et régler les profils de droits (permissions, paliers, emoji…), et
  **supprimer** un profil sur mesure devenu inutile — refusé tant qu'il est encore attribué
  à un compte ou posé comme profil par défaut d'un groupe (la liste des deux est affichée).
  Les profils système (admin, n3boss, prof de classe, visiteur, paliers n3beur, profils du
  jeu) ne se suppriment pas, et leur **rang** ne se modifie pas ; hors administrateur, on ne
  crée pas non plus un profil de rang supérieur au sien.
- **Comptes** : **une seule liste** pour tout ce qui concerne un compte — attribuer un
  profil, ouvrir la fiche, dupliquer, supprimer. (Auparavant, supprimer ou dupliquer
  supposait une seconde liste plus bas dans la page, avec sa propre recherche : on
  pouvait filtrer sur une classe en haut et travailler sur un autre ensemble en bas.)
  Une barre de recherche et des filtres **portant chacun son libellé** (profil, type
  élève / enseignant, groupe) réduisent la liste, un menu **Trier par** la réordonne
  (nom, profil, « sans profil d'abord », « sans groupe d'abord »), et on choisit
  combien de lignes afficher par page (25, 50 ou 100). **Chaque ligne indique les
  groupes de la personne** (au plus trois pastilles, puis « +N » ; « Aucun groupe » si
  elle n'est rattachée nulle part), et le type de compte est écrit en toutes lettres
  (« Élève », « Enseignant »).
  - **Les filtres sont dans l'adresse de la page** : un rechargement ne les perd plus,
    et le lien copié rouvre la même vue filtrée chez un collègue.
  - **Actions groupées** : cocher plusieurs lignes fait apparaître une barre qui
    attribue un profil ou rattache à un groupe **en une fois** (« tout sélectionner »
    porte sur l'ensemble des résultats filtrés, pas seulement sur la page affichée).
    Le rattachement ne concerne que les comptes élèves.
  - **Les profils sensibles sont confirmés** : attribuer `administrateur` ou `n3boss`,
    ou retirer un tel profil, demande une confirmation explicite — seul ou en lot. Les
    profils élèves s'appliquent directement, comme avant. Les mêmes gardes s'appliquent
    partout (ligne, lot, création, import) : personne ne modifie **son propre** profil,
    seul un administrateur attribue ou retire `administrateur`, hors administrateur on
    n'attribue qu'un profil de rang **strictement inférieur** au sien (un n3boss ne nomme
    pas d'autre n3boss, y compris en dupliquant un compte), et le **dernier administrateur actif** ne peut
    être ni rétrogradé, ni désactivé, ni supprimé (un administrateur **déjà désactivé**, lui,
    se rétrograde ou se supprime librement). Hors administrateur, on ne change pas
    non plus le profil d'un compte **déjà** de rang égal ou supérieur au sien (un délégué
    ne rétrograde pas un supérieur), et on ne modifie pas les permissions d'un profil de
    rang égal ou supérieur au sien (depuis le 30 septembre 2026), ni ses autres réglages (rang,
    nom…) — depuis le 19 novembre 2026.
  - **Le résultat s'affiche sur la ligne concernée** (« Profil enregistré », ou le
    motif du refus) plutôt qu'en haut de page, où il était invisible dès qu'on avait
    fait défiler. Une seule ligne se met en attente pendant son enregistrement : les
    autres restent utilisables.
  - Quand aucun compte ne correspond aux filtres, un bouton **« Effacer les filtres »**
    est proposé sur place.
- **Groupes** : arborescence des classes et sous-groupes (recherche, filtre par type,
  masquage des inactifs). Les visiteurs en attente de rattachement apparaissent en tête ;
  on peut les rattacher un par un ou **en lot** au groupe choisi. Quand il y en a, une
  **pastille d'alerte** orange sur l'onglet en donne le nombre — à ne pas confondre avec
  le compteur discret de l'onglet Comptes, qui indique simplement « résultats / total ».
  Sont « en attente » les comptes visiteurs qui n'appartiennent **à aucun groupe** : un
  visiteur déjà rattaché (club, groupe de visite, classe sans accès n3beur) reste visiteur
  parce que c'est le profil voulu, il n'y a rien à faire pour lui et il n'est pas compté.
- **Imports & exports** : importer des élèves ou des groupes, exporter les statistiques.

- **Créer / importer** : un **n3boss** (selon ses droits) peut créer des comptes un par
  un (sous-onglet Comptes) ou importer une liste (sous-onglet Imports & exports, rentrée).
  La **création unitaire** et le fichier d'import (CSV ou tableur) permettent de
  choisir **chaque profil** : visiteur, personnel, n3beur novice / avancé / chevronné, prof de
  classe, n3boss, administrateur — dans la limite de son rang : « n3boss » et
  « Administrateur » ne sont attribuables que par un administrateur (une ligne d'import qui
  les demande, venue d'un n3boss, est refusée). Dans le fichier, la colonne **Rôle** accepte aussi bien
  le **nom affiché** du profil — celui du tableau ci-dessus, y compris si un
  administrateur l'a renommé — que son identifiant technique (`eleve_novice`,
  `prof_classe`…) ou un mot courant (tuteur, enseignant, staff, novice…) ; majuscules,
  accents, emoji et espaces n'ont aucune importance. Une cellule **Rôle vide** donne le
  palier d'entrée n3beur — ou **visiteur** quand la personne qui importe n'a pas la vue
  globale (un prof de classe à qui l'on a ouvert l'import : ses élèves sont des
  visiteurs) —, et le rapport d'import le signale avec les numéros de ligne.
  Une valeur non reconnue n'est jamais devinée : la ligne est refusée avec un message
  qui rappelle la valeur écrite et les valeurs attendues (les profils du jeu Gnomes &
  Licornes, eux, se gèrent depuis l'administration du jeu). Une colonne **Groupes** (à l'import) permet de
  rattacher chaque
  personne à **une ou plusieurs** classes (noms ou identifiants séparés par `|` ou
  `;`) ; un chemin du type « classe > sous-groupe » crée le sous-groupe sous son
  parent. Si un groupe nommé dans le fichier **n'existe pas encore**, il est **créé
  automatiquement** (et le professeur qui importe en devient membre encadrant s'il n'a
  pas la vue globale). Si la **même personne** apparaît sur plusieurs lignes, elles
  sont **fusionnées** : les groupes s'ajoutent, et pour le reste (pseudo, e-mail…)
  c'est la **dernière ligne** qui compte — un message d'information le signale dans
  le rapport. Si un compte **existe déjà** sur le site (même prénom, nom et type
  élève/enseignant), il **garde toujours son profil le plus élevé** : l'import peut le
  faire monter de niveau (un novice indiqué « avancé » dans le fichier devient avancé),
  jamais redescendre (un n3beur devenu chevronné grâce à ses tâches le reste, même si
  le fichier de rentrée le décrit comme novice) ; le rapport signale les lignes où le
  profil actuel a été conservé. Pour les **autres informations** (pseudo, e-mail,
  description, mot de passe), on choisit au moment de l'import, dans le panneau, ce que
  font les données du fichier quand elles diffèrent de celles du site :
  **mettre à jour** (le fichier remplace les valeurs en place — c'est le comportement
  par défaut), **compléter seulement** (le fichier ne remplit que ce qui manque au
  profil, sans rien écraser ; le mot de passe n'est posé que si le compte n'en a pas),
  ou **ignorer** les comptes déjà présents. Sans choix dans le panneau, c'est le réglage
  de l'établissement qui s'applique (**Réglages → Imports de comptes**). Dans tous les
  cas, les groupes du fichier s'ajoutent à ceux du compte. Un compte **enseignant** existant n'est modifié que par un
  administrateur ; un élève existant doit être dans le périmètre de la personne qui
  importe ; on n'importe pas son propre compte. Une cellule **vide** laisse la valeur actuelle
  (comme pour le mot de passe) : un fichier de rentrée incomplet n'efface pas
  l'adresse ou le pseudo déjà en place. Un n3boss **ne peut pas** modifier un
  compte administrateur par ce fichier (mot de passe, profil, coordonnées) — seul
  un administrateur le peut ; le dernier administrateur ne peut pas être
  rétrogradé. Plus largement, l'import ne modifie **aucun** compte existant dont le profil
  (actuel ou attribué) est de rang égal ou supérieur à celui de la personne qui importe —
  y compris un compte élève à qui l'on a donné un profil de prof ou d'administrateur : la
  ligne est signalée en erreur. Quand l'import change l'adresse e-mail d'un compte, les
  sessions ouvertes sont coupées et l'ancienne adresse reçoit un courriel d'avertissement.
  Un administrateur peut aussi autoriser des **mots de passe plus courts**
  que le plancher habituel — dans **Réglages → Imports de comptes**. Le modèle
  téléchargeable contient **un exemple par profil et par situation** (profil écrit en
  slug ou en toutes lettres, une ou plusieurs classes, sous-groupe « classe >
  atelier », sans groupe, ligne réduite au strict minimum, même personne sur deux
  lignes) ; chaque ligne explique son cas dans la colonne
  Description et reste importable telle quelle. Les adresses e-mail du fichier **ne sont
  pas** limitées aux domaines autorisés pour Google ou Moodle.
- **Importer des groupes** : le sous-onglet Imports & exports permet
  d'importer une liste de groupes et sous-groupes via un fichier modèle (type
  classe / équipe / unité / club, parent optionnel, colonne **Profil par défaut** en
  slug ou en nom affiché, avec les mêmes limites que le formulaire). Les groupes déjà
  présents (même nom ou même identifiant) sont **mis à jour** avec les infos du fichier
  — une cellule vide laisse la valeur en place, « aucun » ou « - » dans la colonne Parent
  détache le groupe — ; une ligne répétée dans le fichier est fusionnée (dernière ligne
  pour le reste, message d'info). Les nouveaux sont créés. Pour un **prof de classe**, la
  création / l'import de comptes ne sont disponibles **que si** un administrateur
  a ouvert ces droits sur son profil. Seul un administrateur peut importer un
  compte administrateur ou n3boss ; seuls n3boss et administrateur peuvent importer un
  compte prof de classe.
- **Supprimer** : la suppression d'un élève (sous-onglet Comptes) retire aussi ses
  affectations et son historique de tâches, et recalcule les statuts des tâches
  concernées. Les **photos** qu'il avait jointes à ses rapports de tâche, à ses messages de
  forum et à ses commentaires sont effacées du serveur avec eux (elles restaient auparavant
  accessibles à qui en connaissait l'adresse), comme les images de son **carnet**. Ses
  traces techniques sont effacées aussi : journal d'activité, adresse IP et navigateur de
  ses connexions ; le journal d'audit ne garde de la suppression que l'**identifiant** du
  compte, jamais son nom. C'est un pouvoir sensible ; il ne fait pas partie du socle minimal du
  prof de classe. Depuis octobre 2026, on ne supprime ainsi qu'un compte de **rang inférieur**
  au sien : un n3boss ne supprime ni un autre n3boss ni un administrateur, même rangé parmi
  les élèves, et un administrateur ne supprime pas un autre administrateur par cette voie. Le
  rang retenu est le plus élevé entre le profil du compte et celui qui lui est attribué (un
  groupe qui impose « Visiteur » ne le fait pas passer pour un simple élève). Le **dernier
  administrateur actif** ne peut jamais être supprimé. La suppression d'un **enseignant** se fait depuis sa fiche, par un
  **administrateur seulement** (jamais sur son propre compte, jamais le dernier
  administrateur) : ce qu'il a créé (groupes, tâches, contenus, messages) est
  **conservé**, l'auteur apparaissant comme « compte supprimé ». Sa **photo de profil** est
  effacée du serveur, et le journal d'audit n'en garde que l'identifiant (ni nom, ni
  e-mail).
- **Comptes des élèves et des personnels partis** : une **purge planifiée** du serveur
  supprime, avec le même effacement que ci-dessus, le compte d'un élève un an après la fin de
  sa scolarité (compte désactivé depuis un an, ou aucune activité pendant toute une année
  scolaire) et celui d'un personnel un an après sa désactivation. Jamais un compte qui a servi
  dans les 12 derniers mois, jamais un administrateur. Elle ne fait que compter (simulation)
  tant que l'établissement ne l'a pas activée. Détail :
  [Durées de conservation et purge planifiée](../exploitation/durees-de-conservation.md).
- **Désactiver / réactiver** : depuis la fiche, un compte peut être **désactivé** sans
  être supprimé — l'élève ou l'enseignant ne peut plus se connecter, sa session en cours
  est coupée, et tout son historique reste en place ; **réactiver** rouvre l'accès.
  On ne désactive pas son propre compte, ni un compte de rang égal ou supérieur au sien
  (hors administrateur), ni le dernier administrateur actif. Un compte désactivé est
  signalé dans la liste et sur sa fiche. **Désactiver vaut déclaration de départ** :
  l'application note la date, et la purge planifiée (si elle est activée) supprime le compte
  **un an plus tard** ; réactiver efface cette date.
- **Fiche d'un compte** : le bouton « Modifier » ouvre la fiche de la personne
  (« Fiche de … »), organisée en trois parties.
  - **Droits & groupes** : son **profil attribué**, son **profil effectif** avec son
    origine (« conféré par le groupe… », « imposé par… ») et **le ou les groupes**
    auxquels elle est rattachée — avec le profil que chaque groupe confère, « archivé »
    si le groupe ne l'est plus. Plus besoin d'ouvrir le
    sous-onglet Groupes pour vérifier un rattachement avant de changer un profil. Un
    profil ou un groupe manquant est écrit explicitement (« Aucun profil », « Aucun
    groupe ») plutôt que laissé vide. Quelques **repères de support** complètent la
    section : compte actif ou désactivé, origine (inscription locale, Google, Moodle),
    date de création, dernière visite — ce qu'on cherche quand quelqu'un « n'arrive
    pas à se connecter ». Les groupes affichés restent limités au **périmètre** de la
    personne connectée : un prof de classe ne voit que les groupes qu'il encadre, un
    administrateur les voit tous. Si elle a le droit de gérer les groupes, elle peut
    **rattacher ou retirer** un élève directement depuis la fiche ; sinon l'affichage
    reste en lecture seule et la modification se fait dans le sous-onglet **Groupes**.
  - **Identité** : prénom, nom, pseudo, e-mail, description. Comme le mot de passe,
    l'**e-mail** ne se change pas sur son propre compte depuis cette fiche (passer par
    « Mon profil »), ni, hors administrateur, sur un compte de rang égal ou supérieur au
    sien. Un e-mail changé ici déconnecte la personne, annule ses liens « mot de passe
    oublié » ouverts et prévient son ancienne adresse par courriel.
  - **Actions** : « Réinitialiser le mot de passe » est désormais une action à part,
    repliée par défaut et avec sa propre validation — elle ne part plus par
    inadvertance avec un simple « Enregistrer ». « Voir comme cet utilisateur » y est
    également isolé, loin du bouton d'enregistrement, tout comme **Désactiver /
    Réactiver** et, pour un enseignant, **Supprimer le compte** (administrateur), chacun
    avec sa confirmation en place.
- **Prendre la main** : un administrateur peut temporairement se connecter « en tant
  que » un utilisateur pour l'aider — l'action est tracée dans le journal d'audit, au
  nom de l'administrateur (« pour le compte de… »). Impossible sur un compte désactivé
  ou de rang égal ou supérieur au sien ; si l'administrateur est lui-même désactivé
  entre-temps, la prise de main tombe aussitôt.
- **Compte supprimé** : si un compte est supprimé pendant qu'il est connecté,
  l'application le déconnecte proprement avec un message.
- **Session expirée ou révoquée** (mot de passe changé, compte désactivé, jeton arrivé à
  échéance) : élève comme professeur, l'application revient à l'écran de connexion avec le
  message « Session expirée : veuillez vous reconnecter. » (ou « Votre compte a été supprimé
  par un responsable. »). Le jeton prolongé automatiquement pendant l'usage est bien celui
  conservé : recharger la page ou enregistrer « Mon profil » ne fait plus retomber sur le
  jeton d'origine.

## Fiabilité des droits (n3boss et profils)

- Une permission **retirée** d'un profil système par un administrateur **reste
  retirée** après redémarrage ou déploiement (le profil n'est plus « remis d'usine »
  tant qu'il a déjà été configuré).
- Quand les droits d'un professeur changent, l'**interface déjà ouverte** se met à
  jour (jeton rafraîchi et permissions relues) sans exiger une déconnexion manuelle.
- L'accès à l'interface professeur ne suffit **pas** à vider la médiathèque ni à
  verrouiller le forum : ces actions exigent des droits dédiés (`media.manage`,
  modération forum), avec périmètre de groupe quand il s'applique.
- **Valider les observations d'espèces** des élèves (confirmer une espèce sur le site) est
  un droit dédié, « Validation des observations d'espèces », accordé d'office à
  l'administrateur et au n3boss — pas au prof de classe. Un compte « Visiteur » ne peut
  pas signaler d'observation.
- Les **suppressions** de zones, plantes, tutoriels, groupes, repères et contenus de
  visite sont **journalisées** dans l'onglet Audit.
- Un profil chargé de gérer les rôles **ne peut pas** s'attribuer des pouvoirs qu'il
  ne détient pas, ni modifier le profil administrateur s'il n'est pas lui-même
  administrateur.

## ⚠️ Points d'attention

> ⚠️ **Point d'attention** — Le rattachement par code de classe suppose que le
> professeur ait généré le code **avant** la campagne d'inscription. Sans code
> distribué, les élèves atterrissent tous dans la liste d'attente — ce qui fonctionne,
> mais fait perdre le bénéfice de l'autonomie.

> ⚠️ **Point d'attention** — Un groupe laissé sur « Visiteur » (sans profil par défaut)
> ne promeut pas ses membres : un visiteur rattaché à un tel groupe reste visiteur.
> Vérifier le **profil par défaut** du groupe si un élève rattaché ne voit toujours pas
> la carte. Pour une **classe de visiteurs** gérée par un prof de classe, ce comportement
> « rester visiteur » est **voulu** — ne pas poser par erreur un palier n3beur sur ce
> groupe.

> ⚠️ **Point d'attention — à arbitrer (minimisation des données).** Le profil **n3boss**
> reçoit par défaut les droits « statistiques de tous les élèves » et « export des
> statistiques », en plus des statistiques de ses groupes. Il voit donc la progression de
> **tous** les élèves de l'établissement, pas seulement de ses classes, et peut l'exporter.
> Le principe de minimisation du RGPD invite à se demander si c'est nécessaire. Rien n'a été
> changé sans décision : la notice « Vos données » l'annonce en tête (« tes enseignants voient
> tes statistiques et peuvent les exporter »). **Pour restreindre**, aucun réglage dédié
> n'existe ; un administrateur retire ces deux droits du profil n3boss dans **Profils &
> utilisateurs → Profils** (le n3boss garde alors les statistiques de ses groupes, comme le
> prof de classe, qui n'a jamais eu la vue globale). Audit du 30/09/2026, R6.

## Pour aller plus loin

[Présentation générale](presentation.md) · [La rentrée avec Moodle](rentree-moodle.md) ·
[Tâches, tutoriels et validation](taches-tutoriels-et-validation.md) ·
[Stats, forum et suivi](stats-forum-et-suivi.md) · [Sommaire](../README.md)
