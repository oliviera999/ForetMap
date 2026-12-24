# Incohérences et points à assainir — registre d'arbitrage

> **Public : administrateurs, professeurs, MJ.**
> Ce registre liste les incohérences, confusions et fonctions inachevées relevées dans
> les deux applications, avec des **options de correction** à arbitrer. C'est le
> préalable à l'extension de la documentation de référence : on assainit la base avant
> de documenter.
>
> **Comment l'utiliser** : pour chaque point, choisir une option en éditant la ligne
> « **Décision :** » (ou en répondant en discussion). Une décision actée devient une
> demande de changement ; une fois le correctif livré, le point passe en ✅ avec la date.
> Retour au sommaire : [README.md](README.md)

Légende gravité : 🔴 à traiter en priorité · 🟠 gênant au quotidien · 🟡 nettoyage /
clarification.

---

## ForetMap

### F1 — 🔴 Sécurité : des actions élèves se fient à l'identité déclarée par le navigateur

**Constat.** Plusieurs actions (prendre/rendre une tâche, gérer le carnet
d'observation) croient sur parole l'identité d'élève envoyée par le navigateur, sans
vérification stricte côté serveur. Conséquences possibles : agir au nom d'un autre
élève, lire le carnet d'observation d'un camarade en devinant son numéro, supprimer
une observation qui n'est pas la sienne. L'audit technique interne
(`docs/AUDIT_BUGS_INCOHERENCES.md`, constats B1, B2, B3) le documente déjà, avec
d'autres points voisins sur les images (suppression, accès).

**Options.**

- **A (recommandée)** — Vérifier l'identité côté serveur partout : chaque action
  élève est faite « en tant que » l'utilisateur connecté, jamais « au nom d'un numéro
  transmis ». Lecture du carnet réservée à son propriétaire et aux professeurs.
  Effort modéré, aucun changement visible pour un utilisateur honnête.
- **B** — Assumer un « réseau de confiance » (usage encadré en classe) et le
  documenter noir sur blanc. Aucun effort, mais le risque demeure et grandit avec
  l'ouverture de l'application (visite publique, inscription libre).

**Décision :** ✅ **Livré** (2026-07-08, option A) — vérification faite : la quasi-totalité des actions élèves étaient déjà corrigées depuis l'audit ; la dernière route ouverte (proposition de tâche) exige désormais le jeton de session, rejette toute identité divergente et journalise l'acteur réel. Les points images (R1-R3 de l'audit technique) restaient ouverts ; ✅ **soldés depuis** (septembre 2026, audits sécurité du 22/09 et sécurité/RGPD du 30/09) : la suppression d'une zone efface aussi ses photos du disque (R1) ; toute image déposée est contrôlée (vrai contenu d'image, taille bornée) et débarrassée de ses métadonnées, GPS compris (R2) ; les photos d'élèves (avatars, forum, commentaires, tâches, carnets) ne s'ouvrent plus par lien direct mais par un lien signé valable quelques heures ou via un contrôle des droits (R3). Les photos des lieux restent publiques : ce sont des contenus publiés par l'équipe.

### F2 — 🔴 Parcours du nouvel inscrit : un compte auto-créé reste « visiteur » sans explication

**Constat.** Un élève qui crée son compte en autonomie reçoit le rôle **visiteur** :
ni carte, ni tâches, et aucun message ne lui explique pourquoi ni quoi faire. Il faut
qu'un professeur le rattache à un groupe ou le promeuve. Confusion garantie à la
rentrée.

**Options détaillées.**

- **A — Code de classe à l'inscription.** Le professeur génère (et affiche/imprime) un
  code par groupe ; l'élève le saisit dans un champ optionnel du formulaire
  d'inscription. Bon code → rattachement immédiat au groupe et rôle d'élève ; pas de
  code → compte visiteur avec message d'explication. À prévoir : génération/rotation du
  code côté prof, limitation des essais (anti-devinette). _Vérifié : aucun mécanisme de
  code n'existe aujourd'hui — c'est une vraie nouveauté._ Effort moyen ; c'est le
  standard des outils de classe.
- **B — Expliquer l'attente + rattachement en un clic.** Le fonctionnement ne change
  pas, mais : après inscription, un écran d'accueil dit clairement « votre compte doit
  être rattaché à une classe par un professeur » ; côté prof, une liste « comptes en
  attente de rattachement » permet d'affecter en un clic au bon groupe. Effort faible,
  livrable rapidement.
- **C — Rôle d'élève d'office à l'inscription.** Un compte auto-créé devient
  directement « n3beur novice ». Effort minime, mais n'importe quel visiteur du site
  peut alors prendre des tâches : à éviter tant que l'inscription est publique.
- **D — Fermer l'inscription libre.** Seuls les comptes créés/importés par un prof
  existent (le réglage de désactivation existe déjà). Simple et sûr, mais toute la
  charge de la rentrée retombe sur les professeurs.

**Avis de l'agent.** **B tout de suite, A comme cible.** B supprime la confusion en un
petit lot sans rien changer au modèle de sécurité. A est la vraie bonne réponse à la
rentrée (l'élève devient autonome, le prof ne fait que distribuer un code) et rend B
encore utile pour les retardataires sans code. C est déconseillé, D trop rigide.

**Décision :** ✅ **Livré** (2026-07-08, options A + B) — B : bandeau d'explication pour le compte en attente (⚠️ **retiré le 2026-09-05** à la demande de l'établissement : le visiteur ne voit plus aucun message d'attente) + liste « comptes en attente de rattachement » côté prof avec rattachement en un clic (promotion automatique). A : code de classe par groupe (génération/rotation/suppression côté prof), champ optionnel à l'inscription — bon code = rattachement immédiat, code invalide = refus clair sans création de compte (tracé en sécurité).

### F3 — 🟠 Navigation à géométrie variable (Tâches/Tuto/Carte)

**Constat.** Selon les réglages et la taille d'écran, « Tâches » et « Tuto » sont
tantôt fusionnés, tantôt séparés, et un onglet combiné « Cartes & tâches » apparaît
sur grand écran. Difficile d'assister un utilisateur (« clique sur l'onglet X » ne
marche pas pour tout le monde) et difficile à documenter.

**Précision (vérifiée dans le code).** Il ne s'agit pas d'un réglage admin : la fusion
Tâches/Tuto est **automatique et contextuelle** (elle se déclenche quand l'élève a un
« lieu en focus » depuis la carte), l'onglet combiné « Cartes & tâches » est une
adaptation **grand écran**, et l'onglet Tuto disparaît si le module tutoriels est
désactivé. Trois causes de variation indépendantes, dont une invisible.

**Options détaillées.**

- **A — Figer : Tâches et Tuto toujours séparés.** Supprimer la fusion contextuelle ;
  conserver uniquement l'adaptation grand écran (compréhensible et documentable) et le
  masquage par module. La navigation devient prévisible : « clique sur l'onglet X »
  vaut pour tout le monde. Perte : un petit raffinement contextuel.
- **B — Statu quo documenté.** Aucune modification ; la documentation de référence
  décrit les trois variantes. Coût de support durable (c'est la variante contextuelle
  qui déroute).
- **C — En faire un vrai réglage admin.** Un interrupteur « fusionner Tâches et
  Tuto » dans les Paramètres remplace la logique cachée. Prévisible et flexible, mais
  un réglage de plus à comprendre… et deux configurations à documenter quand même.

**Avis de l'agent.** **A.** La fusion contextuelle est le genre de finesse qui coûte
plus en accompagnement qu'elle ne rapporte en confort — surtout avec un public élève.
Garder l'adaptation grand écran (naturelle), figer le reste. C n'est justifié que si
la fusion a de vrais adeptes en classe.

**Décision :** ✅ **Livré** (2026-07-08, option A) — la fusion contextuelle Tâches/Tuto est supprimée : les onglets restent stables partout. L'adaptation grand écran (vue « Cartes & tâches » avec la carte et les tâches côte à côte) et le masquage par module sont conservés tels quels.

### F4 — 🟡 Visite : deux générations de contenus coexistent en interne

**Constat.** Le mode Visite conserve son ancien format de contenus « pour
rétrocompatibilité » en parallèle du nouveau. Aucun effet visible, mais l'ambiguïté
sur « où est la vérité » complique chaque évolution de la Visite.

**Options.**

- **A (recommandée)** — Migrer ce qui doit l'être vers le nouveau format puis
  supprimer l'ancien (avec sauvegarde préalable). Nettoyage ponctuel, sans changement
  visible.
- **B** — Statu quo documenté (« le nouveau format fait foi, l'ancien est gelé »).

**Décision :** ✅ **Livré** (2026-07-08, option A) — l'ancien format a été copié une dernière fois par filet de sécurité puis supprimé (migration destructive documentée) ; le nouveau format est l'unique source, une garde automatique l'atteste.

### F5 — 🟡 Tâches : double lien interne vers zones et repères

**Constat.** Une tâche mémorise sa zone de deux façons en parallèle (un lien simple
historique + un lien multiple moderne). Même chose pour les repères. Risque de
désaccord silencieux entre les deux.

**Options.**

- **A (recommandée)** — Déclarer le lien multiple comme unique source de vérité ; le
  lien historique devient une simple copie automatique (ou disparaît à terme).
- **B** — Statu quo documenté.

**Décision :** ✅ **Livré** (2026-07-08, option A) — le lien multiple fait foi partout ; le lien historique n'est plus qu'une copie automatique (un seul point d'écriture, plus aucun repli en lecture), conservée pour la compatibilité des exports.

### F6 — 🟡 Vestiges de l'ancien « mode prof par PIN »

**Constat.** Le système de PIN a été supprimé (les droits viennent du rôle à la
connexion), mais il reste des traces : anciennes structures conservées « pour
compatibilité », mentions dans des documents internes. La mémoire projet principale a
déjà été corrigée dans le lot précédent.

**Option unique (recommandée).** Balayage de nettoyage : purger les mentions restantes
dans les documents internes et planifier la suppression des structures obsolètes.
Aucun impact utilisateur.

**Décision :** ✅ **Livré** (2026-07-08) — plus aucune mention du PIN comme mécanisme actuel (libellés d'écran, aide, docs internes, variable morte de la chaîne d'intégration). Les structures historiques du schéma restent volontairement (nécessaires aux migrations anciennes).

### F7 — 🟡 Scories structurelles internes

**Constat.** Sans effet visible : deux numéros de migration en double (tolérés
explicitement), quelques documents internes (skills/règles) en retard sur le code.

**Option unique (recommandée).** Lot de nettoyage documentaire interne ; ne pas
renuméroter les migrations (risqué pour rien), juste documenter la tolérance.

**Décision :** ✅ **Livré** (2026-07-08) — règle de numérotation des migrations documentée là où on la cherche ; documents internes contradictoires corrigés.

### F8 — 🔴 Glossaire : cliquer un mot dans un tutoriel fait sortir du tutoriel

**Constat.** Dans un tutoriel, les mots du glossaire sont bien mis en évidence et
cliquables. Mais le clic **referme la fiche en cours de lecture** et bascule sur l'onglet
Glossaire : l'élève perd sa page et doit tout rouvrir. Il n'existe pas, côté ForetMap, de
petite fenêtre de définition « par-dessus » comme dans Gnomes & Licornes. Trois problèmes
s'ajoutent : certains tutoriels n'ont aucun mot cliquable du tout (selon la façon dont ils
ont été enregistrés) ; sur 6 fiches du dossier `tutos/` sur 10, la mise en évidence
automatique abîme la mise en page de la fiche ; et hors des tutoriels (fiches plantes, quiz,
réseau trophique, définitions du glossaire lui-même) aucun mot n'est repéré automatiquement —
seules les liaisons saisies à la main donnent des puces cliquables.
Détail technique et mesures : `docs/AUDIT_GLOSSAIRE_FORETMAP_2026-08.md`.

**Options.**

- **A (recommandée)** — Petite fenêtre de définition qui s'ouvre **par-dessus** le tutoriel,
  sans le fermer (même principe que Gnomes & Licornes : définition, exemple, termes voisins,
  et un lien « voir la fiche complète » pour qui veut aller plus loin). Corriger au passage
  la mise en page abîmée et faire en sorte que **tous** les tutoriels aient leurs mots
  cliquables. Effort modéré, gain immédiat en classe.
- **B** — Ne corriger que la mise en page abîmée et les tutoriels sans mots cliquables, et
  garder le basculement d'onglet. Effort faible, mais l'élève continue de perdre sa page.
- **C** — Étendre en plus la mise en évidence automatique aux fiches plantes, au quiz, au
  réseau trophique et aux définitions du glossaire. Change le rendu de nombreux écrans :
  à décider explicitement.

**Décision :** ✅ **Livré** (2026-08-21, options A + C) — les mots du glossaire ouvrent
désormais une **petite fenêtre de définition par-dessus** l'écran en cours : le tutoriel reste
ouvert derrière, à la bonne page. On y trouve la définition, l'exemple, l'étymologie, les termes
voisins (cliquables sans fermer la fenêtre), les plantes et tutoriels liés, et un bouton « voir la
fiche complète » pour basculer sur l'onglet Glossaire quand on veut aller plus loin. La mise en
page abîmée de certaines fiches est corrigée, tous les tutoriels ont leurs mots cliquables (sauf
lien externe et PDF joint), et la mise en évidence automatique est étendue aux définitions du
glossaire, aux fiches plantes, au quiz et au réseau trophique. Détail :
`docs/AUDIT_GLOSSAIRE_FORETMAP_2026-08.md` §6.

---

## Gnomes & Licornes

### G1 — 🟠 Le nom du jeu ne correspond pas à son contenu

**Constat.** Aucun récit de gnomes, de licornes ou de royaume dans le contenu actuel :
l'univers réel est celui de Sélène, des biomes et de l'effacement des noms du vivant.
Les mascottes « gnomes/licornes » sont le seul ancrage du titre.

**Options détaillées.**

- **A — Assumer l'habillage (éditorial léger).** Une page « Pourquoi Gnomes &
  Licornes ? » dans Le monde G&L : les gnomes et les licornes sont les
  compagnons-mascottes des équipes, envoyés pour aider Sélène à restaurer le carnet.
  Deux ou trois feuillets de lore les mettent en scène (leur arrivée, leur rôle).
  Zéro code — uniquement de l'écriture dans les écrans d'édition existants. Atout :
  les mascottes gnomes/licornes existent déjà, l'histoire n'a qu'à les « adopter ».
- **B — Enrichir réellement le lore (chantier éditorial).** Donner un vrai rôle
  narratif aux deux peuples (par exemple : les gnomes gardiens des savoirs concrets,
  les licornes de l'imaginaire, réunis par la quête de Sélène), décliné dans l'intro,
  les chapitres et les feuillets. Beau projet pédagogique (écriture possible AVEC les
  élèves), mais effort important et validation d'un fil narratif complet.
- **C — Renommer le jeu** (ex. « Le Carnet de Sélène »). Cohérence maximale, coût
  maximal : habitudes des élèves, adresse du site, supports imprimés, docs.

**Avis de l'agent.** **A maintenant, B en horizon.** A se fait en une séance d'écriture
et supprime le malaise « le titre ne correspond à rien ». B est la belle version — et
se prête à un projet d'écriture avec les classes — mais ne doit pas bloquer A.
C est à réserver à une éventuelle refonte globale.

**Décision :** ✅ **Livré (corpus)** (2026-07-08, option B — « Les deux peuples du seuil ») — socle narratif rédigé dans `docs/reference/gl/lore-deux-peuples.md` : gnomes = peuple du proche/observation, licornes = peuple du loin/récit, pacte du seuil (les deux regards réécrivent le carnet), **transformation à chaque seuil de biome** (les équipes changent de forme entre les chapitres — la traversée l'exige) et **Sélène qui a incarné les deux formes** au fil de sa traversée. Textes prêts à coller (page monde, 4 feuillets, pistes QCM lore) ; l'intégration dans les contenus du jeu se fait via Contenus (action MJ/admin).

### G2 — 🟠 Le Marché n'apparaît que si deux réglages distincts sont actifs

**Constat.** Activer le module « Marché » ne suffit pas : il faut aussi activer la
« vitalité » (cœurs/gemmes). Un admin qui n'active que le Marché ne voit rien
apparaître, sans aucun message.

**Options détaillées.**

- **A — Avertir au bon endroit (Réglages).** Sur l'interrupteur du module Marché, un
  message permanent « Le Marché nécessite la vitalité (cœurs/gemmes) » ; si on
  l'active alors que la vitalité est inactive, proposer « Activer les deux » en un
  clic. L'admin comprend la dépendance au moment exact où il configure. Effort faible.
- **B — Activation automatique en cascade.** Activer le Marché active la vitalité
  (avec une notification). Moins de clics, mais un réglage qui en change un autre
  « dans le dos » est le genre de magie qui désoriente — surtout que la vitalité a
  d'autres effets (sorts, feuillets).
- **C — Griser l'onglet côté joueur** avec un message « vitalité désactivée ».
  Déconseillé : c'est de la configuration admin exposée aux élèves.
- **D — Statu quo documenté** dans le futur doc « économie du jeu ». Gratuit mais le
  piège reste entier.

**Avis de l'agent.** **A**, complétée par une phrase dans le futur doc économie (G9).
C'est la correction proportionnée : le problème est un défaut d'information au moment
de la configuration, pas un défaut de conception.

**Décision :** ✅ **Livré** (2026-07-08, option A) — dans Réglages plateforme, un avertissement s'affiche dès que le Marché est activé sans la vitalité, avec un bouton « Activer la vitalité » en un clic.

### G3 — 🟠 Le conditionnement « appris seulement après QCM réussi » n'a pas d'écran d'administration

**Constat.** La mécanique existe et fonctionne (empêcher de marquer « appris » tant
qu'un QCM n'est pas réussi), mais aucun écran ne permet à un professeur de la
configurer : manipulation technique obligatoire. Fonction inachevée côté admin.

**Options.**

- **A (recommandée)** — Construire l'écran d'administration (relier une ressource à un
  QCM, choisir le mode, le délai de nouvelle tentative). Effort modéré, débloque une
  vraie fonction pédagogique.
- **B** — Geler la fonction (invisible tant que non configurée) et le documenter ;
  écran admin plus tard.
- **C** — Retirer la mécanique. Déconseillé : elle est saine et déjà testée.

**Décision :** ✅ **Livré** (2026-07-08, option A) — deux écrans : « Contenus → Conditionnement QCM » (liens ressource ↔ question : liste filtrable, ajout, bascule bloquant, statut, suppression) et « Réglages plateforme → Conditionnement par QCM » (interrupteur global, mode, granularité, seuil, délai de nouvelle tentative).

**Complément (2026-08-20).** L'audit [`docs/AUDIT_GATING_QCM_FEUILLETS_2026-08.md`](../AUDIT_GATING_QCM_FEUILLETS_2026-08.md) a montré que ces écrans écrivaient bien leurs réglages, mais que le code ne relisait ni le **mode**, ni le **seuil**, ni la **granularité**, ni la politique par ressource : l'accusé exigeait toujours **toutes** les questions liées, avec un suivi par élève. C'est corrigé — les réglages pilotent désormais réellement le conditionnement, la granularité « par équipe » fait compter les réponses saisies par le MJ en mode animation, et les liens créés **automatiquement** par les imports ne sont plus bloquants (seul un « bloquant » coché par un humain conditionne quelque chose). Le réglage « marquage automatique après une bonne réponse » a été **retiré** de l'écran : il était déjà déprécié et ignoré, et le rebrancher aurait changé le comportement sans que personne le demande.

**Complément (2026-09-07).** L'audit [`docs/AUDIT_VALIDATION_QUIZ_2026-09.md`](../AUDIT_VALIDATION_QUIZ_2026-09.md) (les deux applications, tous les aspects) a relevé que le verrou après erreur ne tenait qu'à la bonne volonté de l'écran (contournable depuis le Quiz libre), que la portée « seulement la question ratée » n'était relue nulle part, que les propositions automatiques devenaient bloquantes d'un clic d'approbation en lot, et que plusieurs écrans avaient des défauts (focus qui s'échappe, erreurs affichées brutes, pastilles non rafraîchies, préréglages par type affichés en valeurs de repli). Tout cela est **livré** : verrou contraignant avec une **sévérité** réglable par type (souple / normale / stricte), délai **en heures (6 h par défaut à la livraison, 1 h depuis)**, portée « question seule » fonctionnelle, règle unique « une proposition ne conditionne jamais, seul un clic “bloquant” le fait », écrans de réglage réécrits en quatre étapes avec aide en clair, dans les deux produits. Reste ouvert côté G&L : le sélecteur de ressources avec titres dans l'écran des liens et le contrôle d'existence à la création (J3), suivi dans l'audit.

### G4 — 🟠 Deux glossaires et deux jeux de questions : vocabulaire à clarifier partout

**Constat.** Coexistent volontairement : le **glossaire scientifique** et le **lexique
du lore**, les **QCM d'écologie** et les **QCM narratifs**. Un MJ non averti s'y perd,
d'autant que les libellés ne rappellent pas toujours la distinction.

**Option unique (recommandée).** Passe de nommage cohérente dans toute l'interface et
les écrans d'édition : toujours « Glossaire scientifique » / « Lexique du lore » et
« QCM écologie » / « QCM histoire », y compris dans les imports/exports. Puis
documentation claire de la distinction. Effort faible.

**Décision :** ✅ **Livré** (2026-07-08) — nommage désambiguïsé partout : « Glossaire scientifique » vs « Lexique lore », « QCM biomes » vs « QCM lore », y compris écrans d'édition, imports/exports, statistiques et aide. Depuis le 24/12/2026, ces noms ne valent plus que pour les écrans du prof : l'élève lit « Les mots de la nature » et « Le lexique du voyage ».

### G5 — 🟡 Vestiges « PIN » côté GL

**Constat.** L'ancien vocabulaire subsiste : le mot de passe est encore accepté sous
le nom « PIN » à la connexion, et il existe deux commandes de réinitialisation
redondantes pour les joueurs (l'une « mot de passe », l'autre « PIN », identiques).

**Option unique (recommandée).** Unifier sur « mot de passe » : conserver l'ancienne
appellation quelque temps en compatibilité silencieuse, la retirer ensuite ; supprimer
la commande en double. Aucun impact utilisateur visible.

**Décision :** ✅ **Livré** (2026-07-08) — la commande en double a été supprimée, l'écran de gestion des joueurs utilise la commande « mot de passe » ; l'ancienne appellation reste acceptée en coulisses quelque temps (compatibilité silencieuse), à retirer à terme.

### G6 — 🟡 Vocabulaire « biotope / biocénose » vs « écosystèmes / biodiversité »

**Constat.** Les onglets ont été renommés « Écosystèmes » et « Biodiversité », mais
les anciens termes (biotope, biocénose) peuvent subsister ailleurs (textes, aides,
documents). Risque d'incohérence de vocabulaire face aux élèves — d'autant que les
termes ne sont pas synonymes scientifiquement.

**Options.**

- **A (recommandée)** — Balayage complet + règle éditoriale : les onglets gardent
  leurs noms grand public, et les termes scientifiques exacts (biotope, biocénose)
  restent utilisés **dans les contenus pédagogiques**, où ils sont définis au
  glossaire. On documente ce choix.
- **B** — Tout uniformiser sur un seul couple de termes. Plus simple, mais on perd la
  nuance pédagogique.

**Décision :** ✅ **Livré** (2026-07-08, option A) — libellés d'interface harmonisés (Biodiversité/Écosystèmes) ; les termes scientifiques biotope/biocénose restent dans les contenus pédagogiques où ils sont définis ; règle éditoriale actée.

### G7 — 🟠 Mots de passe : 4 caractères minimum, y compris pour MJ et admins

**Constat.** La longueur minimale d'un mot de passe est de 4 caractères pour tout le
monde. Acceptable pour des joueurs de cycle 3, trop faible pour des comptes qui
peuvent tout administrer.

**Options.**

- **A (recommandée)** — Exigence différenciée : 4+ pour les joueurs, **8+ pour le
  staff** (MJ/admin), appliquée au prochain changement de mot de passe. Effort faible.
- **B** — 8+ pour tout le monde. Plus sûr mais pénible pour les plus jeunes.
- **C** — Statu quo documenté.

**Décision :** ✅ **Livré** (2026-07-08, option A) — 8 caractères minimum pour les comptes MJ/Admin (changement et réinitialisation), les joueurs restaient à 4. ⚠️ **Dépassé le 2026-09-30** (audit sécurité/RGPD) : le minimum est désormais de **8 caractères pour tout le monde**, élèves et joueurs compris (réglable vers le haut, jamais en dessous), et de **12 caractères** pour les comptes professeur et administrateur quand le mot de passe est choisi dans ForetMap. Les mots de passe existants restent valables jusqu'au prochain changement.

### G8 — 🟡 Sorts : qui lance, en temps normal ?

**Constat.** Par défaut, **les joueurs** peuvent lancer les sorts, alors que la
documentation interne décrivait le lancement par le MJ comme le flux principal. Les
deux modes existent (réglage), mais le « mode normal » n'est pas tranché.

**Précisions (vérifiées dans le code).** Le module Sortilèges est **désactivé par
défaut** : le réglage « qui lance » ne s'exprime que si un admin a déjà activé les
sorts consciemment. Et les **profils de séance** pilotent déjà ce réglage : le profil
« MJ + tours » passe les sorts en « MJ seul », les profils interactifs les ouvrent aux
joueurs. Le défaut brut compte donc peu en pratique ; c'est la doc interne qui était
en décalage.

**Options détaillées.**

- **A — Garder « joueurs par défaut » et corriger la doc interne.** Aucun changement
  de comportement ; cohérent avec le défaut du QCM (également ouvert aux joueurs) et
  avec les profils de séance qui font le vrai travail.
- **B — Passer à « MJ seul par défaut ».** Plus prudent dans l'absolu, mais change le
  comportement des installations existantes qui n'ont pas touché ce réglage, et crée
  une incohérence avec le QCM (ouvert par défaut).

**Avis de l'agent.** **A.** Le défaut n'est presque jamais vu (module off par défaut,
profils de séance par-dessus) ; changer un comportement en production pour aligner une
phrase de doc serait la mauvaise direction. Corriger la doc interne, et considérer que
le « mode normal » d'une séance est celui du profil choisi.

**Décision :** ✅ **Option A actée** (2026-07-08) — défaut « joueurs » conservé, documentation interne corrigée (livré dans ce lot).

### G9 — 🟡 Cœurs et gemmes jouent trois rôles à la fois

**Constat.** Les mêmes points servent de jauge de vie/pouvoir, de monnaie d'échange au
marché et de coût/récompense des contenus. Cohérent techniquement, mais dense à
expliquer — ce n'est pas un bug, c'est un choix de conception à assumer et vulgariser.

**Options détaillées.**

- **A — Assumer et documenter.** Rédiger le doc de référence « économie du jeu »
  (prévu au sommaire : `gl/economie-marche-sorts.md`) avec un schéma simple des flux —
  d'où viennent les cœurs/gemmes (MJ, récompenses de feuillets), où ils partent
  (sorts, coûts de feuillets, échanges au marché) — plus un encart dans les Règles du
  jeu côté élèves. Aucun code.
- **B — Séparer les usages.** Créer une monnaie d'échange distincte des jauges de
  vie/pouvoir. Conceptuellement plus propre, mais gros chantier (base, écrans, marché,
  sorts, équilibrage) pour un problème non encore observé en classe.
- **C — Clarifier dans le jeu + garde-fou (intermédiaire).** Garder le système, mais :
  libellés explicites au marché et dans l'assistant de sorts (« tu dépenses tes
  cœurs ❤️ — il t'en restera N »), et éventuellement un **plancher** configurable
  (interdire de descendre sous X cœurs via le marché ou un sort) pour éviter qu'un
  élève se « ruine ». Effort modéré, très pédagogique.

**Avis de l'agent.** **A tout de suite, C en deuxième pas.** La densité du système est
d'abord un problème d'explication : le doc économie est de toute façon prévu. Le
plancher de C est une jolie protection pour le cycle 3 — à trancher après une ou deux
séances d'observation. B seulement si la confusion résiste à A + C.

**Décision :** ✅ **Livré (volets libellés + doc)** (2026-07-08, option C ; doc livré depuis) — au Marché et dans l'assistant de sorts, chaque champ de dépense affiche « tu dépenses tes cœurs/gemmes — il te restera N ». Le doc « économie du jeu » (option A) est désormais rédigé : [gl/economie-marche-sorts.md](gl/economie-marche-sorts.md). **Reste ouvert :** le plancher de vitalité configurable, à trancher après observation en classe.

### G10 — 🟡 Scories internes GL

**Constat.** Sans effet visible : un réglage de gameplay déclaré en double dans les
coulisses, une table de correspondance de réglages incomplète, la liste des modules
désynchronisée dans un document interne.

**Option unique (recommandée).** Lot de nettoyage technique groupé, sans changement
de comportement, couvert par les tests existants.

**Décision :** ✅ **Livré** (2026-07-08) — réglage en double supprimé, table de correspondance désormais dérivée automatiquement (plus de liste manuelle), liste des modules resynchronisée.

### G11 — 🟠 Sortilèges : l'application encaisse le coût, personne n'applique l'effet

**Constat.** Un sort lancé retire les cœurs et les gemmes promis, affiche le texte de sa
fiche et écrit une ligne au journal — puis plus rien. Les champs « portée », « cible »,
« timing », « limite d'usage » et « cumul » sont affichés au joueur mais **jamais appliqués**
par le logiciel : c'est le MJ qui applique l'effet à la main, sans que le lancement ne lui
prépare quoi que ce soit ni ne garde trace de l'application. Le vocabulaire du catalogue
laisse pourtant croire à un moteur de règles. Un sort payé dont l'effet est oublié a coûté
des cœurs pour rien, sans alerte. Détail technique : `docs/AUDIT_SORTILEGES.md` (S1, S8).

**Options.**

- **A — L'assumer et l'outiller (recommandée).** Le logiciel reste un pot commun, mais
  au lancement (et à l'acceptation MJ) la console rappelle au MJ **l'effet à appliquer**,
  avec des raccourcis vers l'ajustement de vitalité et la narration, et une case
  « effet appliqué ✔ » tracée au journal. Effort modéré, aucun changement de règles.
- **B — Un vocabulaire d'effets exécutés.** Un petit jeu d'effets structurés
  (`+N ❤️ à l'équipe cible`, `déplacer de N cases`, `révéler un feuillet`) saisis sur la
  fiche et **appliqués par le serveur**. Beaucoup plus d'effort, et il faudrait reprendre
  tout le catalogue existant ; en échange, plus rien ne s'oublie.
- **C — Statu quo documenté.** Rien ne change dans le code ; la doc de référence dit
  clairement que l'effet est l'affaire du MJ (volet déjà livré dans ce lot).

**Décision :** ✅ **Livré** (2026-08-20, option A) — la console MJ affiche une file
« **Sortilèges à appliquer** » : chaque sort lancé y reste tant que le MJ n'a pas coché
« Effet appliqué ✔ ». La fiche y rappelle l'effet, la portée, la cible, le moment et la
limite d'usage ; un bouton « Raconter cet effet » pré-remplit la narration (le MJ relit et
envoie, rien n'est écrit à sa place) ; l'ajustement de vitalité et le score sont dans le même
écran. L'application est tracée au journal de partie. Le logiciel n'exécute toujours pas les
effets — c'est l'option B, non retenue — mais plus rien ne s'oublie en silence.

### G12 — 🟠 Sortilèges : les réglages sortis d'usine laissent dépenser la vitalité d'autrui

**Constat.** Par défaut, un joueur peut ouvrir un sort **pour n'importe quelle équipe**
(« Toutes les équipes de la partie ») et **saisir la contribution de n'importe qui**
(« Les deux »). La seule barrière est une fenêtre de confirmation… validée par celui qui
dépense, pas par celui dont on prend les cœurs. Tout est tracé, mais un élève peut vider
les jauges d'un camarade d'une autre équipe sans son accord. Détail :
`docs/AUDIT_SORTILEGES.md` (S4).

**Options.**

- **A (recommandée)** — Changer les **valeurs par défaut** : « Uniquement son équipe » +
  « Chaque joueur saisit uniquement sa contribution ». Les réglages permissifs restent
  disponibles pour qui les veut. Effort faible.
- **B** — Garder la répartition libre mais demander un **accord côté serveur** : la part
  d'un autre joueur reste en attente tant qu'il ne l'a pas validée. Effort moyen, ralentit
  le jeu.
- **C** — Statu quo, avec un avertissement explicite dans le guide du MJ.

**Décision :** ✅ **Livré** (2026-08-20, option A) — un élève ne peut plus, sorti d'usine,
dépenser les points d'un camarade ni viser une autre équipe : les défauts sont « Chaque joueur
saisit uniquement sa contribution » et « Uniquement son équipe ». **Le MJ et l'admin, eux,
répartissent toujours pour qui ils veulent** — c'est leur rôle. Les modes permissifs restent
disponibles, mais deviennent un choix conscient : ils portent un ⚠️ dans les réglages et disent
en clair ce qu'ils autorisent. Une classe déjà réglée en « Les deux » garde son réglage : seuls
les défauts changent, aucun choix existant n'est écrasé.

### G13 — 🟡 Sortilèges : deux promesses d'écran que le serveur ne tient pas

> Le troisième écart de ce point (un second exemplaire d'un sort déjà soumis au MJ) est
> ✅ **livré** (2026-08-20). Restent les deux ci-dessous. **Analyse revue le 2026-08-20** :
> la relecture du code a montré que le premier point n'est pas une règle manquante côté
> serveur, mais un **vestige d'écran** — les options ont été reformulées en conséquence.

#### G13-a — Le filtre « c'est le tour de telle équipe » dans l'assistant de sorts

**Constat.** Quand les tours sont activés, l'assistant de lancement ne propose que
**l'équipe active** de la partie. Or le « mode classique » (migration 139) a justement
remplacé la rotation séquentielle par des **tours globaux** : le MJ lance un tour, _toutes_
les équipes jouent. Le serveur applique ce modèle avec un **quota par tour** — une équipe
déplace sa mascotte une fois par tour, lance les dés une fois par tour — et **ne borne pas
du tout les sortilèges**, ce qui est écrit noir sur blanc dans la migration : « les
sortilèges sont en auto ou soumis à l'approbation du MJ ».

Autrement dit : le serveur fait ce qui était prévu ; c'est **l'écran** qui applique encore
l'ancienne règle séquentielle. Une équipe qui n'est pas « active » ne voit pas comment
lancer un sort, alors que rien ne le lui interdit.

**Options.**

- **A (recommandée)** — Retirer le filtre de l'assistant. Les sortilèges cessent d'être liés
  au tour, comme le mode classique le prévoit ; c'est l'approbation du MJ (par sort ou
  globale) qui régule, pas le tour. Effort minime, et l'écran cesse de mentir.
- **B** — Aligner les sorts sur le modèle des mascottes : **un lancement par équipe et par
  tour**, vérifié côté serveur. Cohérent avec le reste du mode classique, ajoute une vraie
  contrainte de rythme. Effort moyen (colonne de suivi par équipe + refus explicite).
- **C** — Rétablir la règle séquentielle pour les sorts (seule l'équipe active lance),
  cette fois vérifiée au serveur. Contredit le mode classique : à ne retenir que si vous
  jouez réellement en tour par tour.

**Décision :** ✅ **Livré** (2026-08-20, option A) — le filtre est retiré de l'assistant.
Quand les tours sont activés, **toutes** les équipes restent proposées : le lancement d'un
sortilège n'est plus lié au tour, conformément au mode classique. Ce qui régule les sorts,
c'est l'approbation du MJ (globale ou par sort), pas la rotation. Le périmètre d'équipe du
joueur (« Uniquement son équipe ») continue, lui, de s'appliquer.

#### G13-b — Un sortilège « proposé » se joue comme un sortilège officiel

**Constat.** Chaque fiche porte un statut, **Officiel** ou **Proposé**. Dans le corpus livré,
ce n'est pas un détail : sur 35 sorts, **18 sont officiels et 17 sont des propositions**
(colonne `source` : `proposition_claude`), accompagnées d'une justification pédagogique —
autrement dit des suggestions soumises à votre validation, pas du contenu publié.

Aujourd'hui, rattacher un sort à un chapitre suffit à le rendre jouable, quel que soit son
statut : côté élève, un « proposé » se lance exactement comme un officiel, seule une pastille
les distingue. Et l'écran qui rattache les sorts à un chapitre **n'affiche pas le statut** —
on peut donc publier une proposition sans le voir.

**Options.**

- **A** — Un sort « proposé » n'est **pas jouable** : il reste visible côté administration,
  mais n'apparaît ni au catalogue élève ni à l'assistant. Le statut devient une vraie étape
  de publication. ⚠️ Si un chapitre s'appuie déjà sur des propositions, ces sorts
  disparaîtraient du jeu au déploiement — à vérifier avant de trancher.
- **B (recommandée si vous jouez déjà avec)** — Le rattachement à un chapitre **est** la
  validation : on l'assume, et l'écran de rattachement affiche le statut avec un
  avertissement (« ce sort est une proposition non validée »). Rien ne disparaît, mais plus
  rien ne se publie par inadvertance.
- **C** — Renommer le statut pour qu'il ne promette rien (« Origine : proposition »), et le
  traiter comme une simple provenance éditoriale.

**Décision :** ⏳ **En attente** (2026-08-20) — décision suspendue le temps de faire le tri
dans le catalogue existant : trancher avant de savoir quels sorts « proposés » sont déjà
rattachés à des chapitres risquerait d'en retirer du jeu en cours d'année.

_Outils disponibles pour ce tri, vérifiés :_ **Contenus → Sortilèges** liste les sorts par
catégorie, avec cases à cocher et **édition en masse du statut** (officiel ⇄ proposé) ; le
panneau d'import/export permet un **export XLSX filtré par statut**. Ce qu'aucun écran ne
montre encore : **quels sorts « proposés » sont déjà rattachés à un chapitre** — c'est
justement l'information qui rend l'option A sûre ou risquée. Une fois le catalogue assaini,
l'option A devient sans danger.

### G14 — 🔴 Sortilèges : un double clic peut faire payer deux fois

**Constat.** Deux lancements simultanés du même sort (double clic, deux onglets, deux
membres de l'équipe qui valident ensemble) peuvent **débiter deux fois** et écrire deux
fois au journal, si les soldes suffisent à payer deux fois. Le correctif est déjà écrit —
mais dort dans une proposition non fusionnée, bâtie sur une version très antérieure
(PR #276), et demande donc une reprise sur la base actuelle. Même famille de défaut que la
résolution d'action MJ concurrente, corrigée dans la même proposition. Détail :
`docs/AUDIT_SORTILEGES.md` (S2).

**Option unique (recommandée).** Reprendre le correctif sur la base actuelle (verrou du
brouillon + écriture conditionnelle), avec son test de concurrence.

**Décision :** ✅ **Livré** (2026-08-20) — le brouillon est verrouillé en tête de transaction
et son passage à « lancé » n'a lieu qu'une fois : deux clics simultanés donnent un lancement
et un message « ce sortilège a déjà été lancé », jamais deux débits. Même verrouillage pour la
soumission au MJ et pour le refus. Test de concurrence à l'appui.

### G15 — 🟠 Quatre valeurs que l'application calcule ou reçoit, puis ignore

**Constat.** Un audit de refactoring (27/08) a mis au jour quatre endroits où GL prépare une
information, la transmet à l'écran qui doit s'en servir… et où cet écran ne s'en sert pas. Ce
n'est pas du code décoratif : dans chaque cas, quelqu'un a écrit le nécessaire pour que ça
marche, et le dernier fil n'a pas été branché. Le même défaut venait d'être trouvé côté ForetMap
— le choix de mascotte d'un compte n'était jamais enregistré — et il était bien réel pour les
utilisateurs.

Ces quatre-là n'ont **pas** été « nettoyés » : les supprimer effacerait la trace de ce qui
manque. Ils demandent une décision sur le comportement attendu.

| #   | Où                                      | Ce qui est ignoré                           | Ce que ça donne probablement à l'écran                                                                     |
| --- | --------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| a   | Mise en forme du **journal**            | Points d'expérience, position, écart, motif | Des lignes de journal plus pauvres que prévu : le gain ou la perte et sa raison ne s'affichent pas         |
| b   | Aperçu du **plateau** (admin chapitres) | Le cadrage de l'image du plan               | L'aperçu ne montre pas le plan cadré comme l'éditeur de carte le montre — deux vues du même plan divergent |
| c   | Éditeur de **zones du royaume**         | La commande « supprimer une zone »          | Aucun effet visible : la suppression fonctionne, mais par un autre chemin. Vestige à retirer               |
| d   | Console MJ, volet **en direct**         | L'équipe dont c'est le tour                 | Le volet n'a pas de quoi mettre en évidence l'équipe active, contrairement au plateau et à la carte        |

**Option A (recommandée).** Traiter cas par cas, en commençant par (a) : le journal est ce que
les joueurs relisent, une ligne amputée de son motif perd l'essentiel. Puis (b), qui fait
diverger deux aperçus du même plan. (c) est un simple retrait de vestige. (d) n'est à faire que
si l'on veut effectivement signaler l'équipe active dans ce volet.

**Option B.** Ne rien changer au comportement et retirer les quatre valeurs inutilisées : le
code redevient cohérent avec ce qu'il fait, au prix d'acter que ces fonctions n'existeront pas.

**Décision :** _(à arbitrer)_

Détail technique et fichiers concernés :
[`docs/AUDIT_REFACTORING_APP_2026-08.md`](../AUDIT_REFACTORING_APP_2026-08.md) §8.1.

---

## Arbitrage du 2026-07-08

- **✅ Livrés (2026-07-08)** : F1, F4, F5, F6, F7 · G3, G4, G5, G6, G7, G10.
- **Reportés (options à détailler au prochain arbitrage)** : F2, F3 · G1, G2, G8, G9.

## Arbitrage du 2026-07-08 (second tour)

- **✅ Livrés** : F2 (A+B), G2 (A), G8 (A), G9 (C — volet libellés).
- **✅ Livrés (3e tour)** : F3 (A — onglets figés) et G1 (B — proposition « Les deux peuples du seuil », corpus rédigé).

Ordre de traitement des points actés :

| Lot                            | Contenu                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------- |
| **1 — Nettoyages sans risque** | F6, F7, G5, G10 (vestiges PIN, scories, docs internes) + G4/G6 (vocabulaire) |
| **2 — Sécurité**               | F1 (identité vérifiée côté serveur) + G7 (mots de passe staff 8+)            |
| **3 — Dette interne**          | F4 (visite V1/V2), F5 (double lien tâches)                                   |
| **4 — Fonction inachevée**     | G3 (écran admin du conditionnement par QCM)                                  |
