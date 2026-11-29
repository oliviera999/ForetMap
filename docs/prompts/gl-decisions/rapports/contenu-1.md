# Rapport du lot contenu-1 — Catalogues du tour

**État** : `faite`

Branche `claude/gl-decisions-contenu-1`, partie de `origin/claude/gl-decisions-integration` (`2cb92d3`), fusionnée
avec l'intégration à `8f0598e` (documentation seule). Aucune migration. Rien d'écrit en prod.

## Commits

| Commit | Étape |
| --- | --- |
| `44f9ddf` | contenu-1.1 — erreurs d'Olu, péripéties, retours des zones du plateau 1 |
| `ecbe982` | contenu-1.2 — questions de lecture |
| `d5c6938` | contenu-1.3 — mots du voyage |
| `b4b39a1` | contenu-1.4 — Olu et l'oiseau |
| `a8cbeeb` | contenu-1.5 — retours des zones des plateaux 2 à 4, test « indice sans la réponse » |
| `0b84c6e` | contenu-1.6 — émoji de verdict |
| `4e97f41` | entrée `changelog.d/gl-decisions-contenu-1.md` |
| `1955733` | fusion de l'intégration |
| `6ca8e6f` | test de contenu : l'import à blanc admet les six écarts attendus (voir « Choix faits sans demander ») |

## Étapes livrées

- **contenu-1.1** : `olu-lignes.json` (7 textes retouchés, `olu-78` à `olu-81` ajoutées au plateau 1) ;
  `peripeties.json` (17 textes, mot pour mot) ; `qcm-feedbacks-zones.json` (`QCM0069`, `QCM0251`, bloc
  `remplacement`, `note`) ; `README.md` et commentaire de `importQcmFeedbacksZones` (le bloc `remplacement` est la
  rédaction en prod depuis le 23/11, la migration 344 posait la précédente) ; tests (105 lignes, au moins 6 erreurs
  au plateau 1, bloc `remplacement` contrôlé sur lui-même, « La ou le Gestionnaire relance »).
- **contenu-1.2** : `questions-lecture.json` (35 pistes, dont 7 déjà mot pour mot ; `cz-p2-02` choix A et retour
  juste ; `cz-p3-09`, `cz-p4-07` retours justes ; `cz-p2-04` question) ; test « la piste ne contient aucun mot de 6
  lettres ou plus de la bonne réponse absent de la question », appliqué aussi aux `retours` par lettre de
  `cz-p2-08` ; aucun « reverdit » ni « sa ruse ». Contrôle : l'ancien fichier avait 5 pistes fautives, le nouveau 0.
- **contenu-1.3** : les dix-sept textes du tableau, mot pour mot ; balayage (voir plus bas).
- **contenu-1.4** : `olu-oiseau-02` à `04` ajoutées après `olu-54` ; `olu-06` passe au moment `oiseau`. Cinq lignes
  au moment `oiseau`, 108 lignes en tout. Ni garde ni champ ajouté : les lignes se taisent tant que
  `gameplay.tenir_chapardeur` est coupé (réglage de prod au 23/11) et se diront **sur tout plateau** dès qu'il sera
  rallumé (le champ `plateaux` n'est lu que pour le moment `erreur`). Dit aussi dans le README.
- **contenu-1.5** : `qcm-feedbacks-zones.json` (`QCM0436`, `QCM0195`, `QCM0396`, `QCM0369`, `QCM0138`, depuis
  `sources/questions-zones-p2-p4.json`, la bonne lettre sans retour ; `note`) ; fixture
  `tests/fixtures/gl-questions-zones-p2-p4.json` ; test `tests/content/gl-zones-indice-reponse.test.js` (liste
  blanche `cz-p1-03` « feuilles », `cz-p1-04` « petites », `cz-p4-02` « ruisseau »). Le compte « 36 retours pour 9
  questions » tient. Aucun indice, aucun polygone touché, aucune question écrite en base.
- **contenu-1.6** : `nettoyerAmorce` retire d'abord un émoji de verdict en tête (❌ ✅ ✔ ✖ ❎ ☑, avec ou sans
  U+FE0F), puis l'amorce « Non » ; le retour juste (`feedback_correct`) perd aussi son émoji de tête (cas « ✅ Oui :
  … » de la fiche). « Presque », « Piège ! », « Si ! » restent ; « Pas encore » une seule fois. Nouvel export
  `retirerEmojiVerdict`.

## Étapes écartées

Aucune. Aucun constat de la fiche n'était déjà corrigé ; tous les chemins et symboles existent (`olu-77` dernier
numéro, 101 lignes, 32 péripéties, ligne 33 de `tests/gl-tenir-import.test.js`, `AMORCE_NON_RE`, etc.).

## Choix faits sans demander

- **Copies d'exemple** (`data/gl/tenir/exemple/`) non alignées : aucun test n'y lit un texte changé ici
  (`GLTourScreen.test.jsx` a sa propre donnée pour `olu-55`). Elles gardent donc les anciens textes de `olu-52`,
  `olu-55`, `olu-56`, `olu-58`, `olu-61`, `olu-64`, `olu-70`, `olu-pf-chercher`, `olu-pf-lumiere`, `SL027`,
  `SL048`, Loupe et Flair.
- **Balayage, corrigé selon le relevé** : `SL048` `presentation` et `retour_valide` (« carnet de la caravane ») ;
  Loupe et Flair, `effet_court` (« la caravane »).
- **`note` de `qcm-feedbacks-zones.json`** : les deux phrases ajoutées commencent par une majuscule (elles suivent une
  phrase finie). Champ privé.
- **Fixture reformatée par Prettier** : `tests/fixtures/` n'est pas exclu de `format:check` ; le contenu JSON est
  identique à la source (vérifié par comparaison des objets).
- **Test de l'import à blanc en base** (`tests/content/gl-tenir-donnees.test.js`, « en base : --dry-run du chargeur
  sur le jeu réel ») : sur une base de corpus construite depuis le dépôt (base du banc), il échouait sur les six
  écarts de bonne lettre que la fiche annonce. Il les dit maintenant en diagnostic, **seulement** quand l'énoncé de
  `QCM0009` en base n'est pas celui de la fixture (même témoin que contenu-1.5), et seulement pour ces six codes ;
  toute autre erreur le fait échouer. Ni l'import ni les questions de la base ne changent. Sans cela, `/gl-verif`
  et les tests de contenu sur la base du banc tombaient pour tous les lots suivants. À retirer si Oliv préfère.
- **Nombres dans la doc** : README (tableau : 108, dont 84 de commentaire) et règles § 16 (`olu-lignes.json`, 108
  lignes) mis à jour.

## Contrats de test changés

- `tests/content/gl-tenir-donnees.test.js` : `olu-lignes` 101 → 108 ; nouveaux tests « erreurs d'Olu : au moins 6 au
  plateau 1 » (diagnostic `1:7 2:3 3:4 4:6`), « questions de lecture : la piste … sans donner la réponse », « Olu et
  l'oiseau : cinq lignes au moment oiseau » ; test « en base : --dry-run » (écarts attendus, ci-dessus).
- `tests/gl-tenir-import.test.js`, ligne 33 : `findForbiddenString('La ou le Gestionnaire relance')`.
- `tests/content/gl-tenir-feedbacks.test.js` : le bloc `remplacement` n'est plus comparé à la migration 344 (code
  `GQCM0766`, bonne lettre A, cinq choix, un retour par mauvais choix, `feedback_correct`, aucun mot interdit).
- `tests/gl-retour-qcm.test.js` : deux tests (émoji de verdict).
- Nouveau : `tests/content/gl-zones-indice-reponse.test.js`. Le second test (sur la base) **n'a pas pu être joué** :
  sauté sur la base de test et sur la base du banc, « base sans les réécritures des 23 et 24/11 ». Le premier (fixture,
  28 zones) passe.

## Migrations

Aucune.

## Vérifications

- `npm run lint` (0 erreur), `npm run format:check`, `npm run test:ui` (880 fichiers, 6 844 tests) : verts.
- `npm test` : 7 102 tests, 9 rouges, **tous hors G&L** et hors des fichiers de ce lot. Au départ (avant le lot),
  7 rouges du même genre : « Relais média » et « Polices locales des fiches tutoriels » (réseau), stats et tâches
  élève de `tests/api.test.js` (varient d'une passe à l'autre). En fin de lot s'y ajoutent
  `tests/student-referents-visibility.test.js` (vert rejoué seul) et `tests/tasks-importance.test.js` (rouge rejoué
  seul : `2 !== 3` ligne 125, tâches ForêtMap ; ce lot ne touche à aucun fichier de tâches). Aucun test G&L rouge.
- `npm run test:content` : 223 tests, 0 rouge, 3 sautés (base neuve).
- Tests de contenu sur la base du banc (corpus réel) : verts, six écarts attendus en diagnostic.
- `npm run build && npm run check:runtime` : verts. `npm run check:bundle` (après `NODE_ENV=production npm run
  build`) : vert, écran de connexion à 509,9 Ko pour un plafond de 510 (aucun changement front dans ce lot).
- Import à blanc strict sur la base du banc : **avant** (données de l'intégration) tout passe ; **après**,
  `qcm-feedbacks-zones` refusé pour exactement les six erreurs attendues (« a est la bonne réponse » pour `QCM0069`,
  `QCM0251`, `QCM0436`, `QCM0195`, `QCM0369`, `QCM0138`). `olu-lignes` lit 108 lignes, `peripeties` 32, sans erreur.
  En mode tolérant, ces six lignes sont écartées.
- Relecteurs : je n'ai pas d'outil pour lancer un sous-agent ; j'ai appliqué moi-même les grilles de
  `.claude/agents/gl-relecteur-garde-fous.md` et `gl-relecteur-science.md` au diff. Garde-fous : rien à redire (pas
  de mot interdit — contrôlé par les tests —, pas de « Non », l'oiseau jamais nommé, formes doubles sans point
  médian, adresse cohérente, pistes « Pas encore »). Science : deux remarques pour Oliv, ci-dessous.

## Banc (régime fumée, une passe à la fin)

`ensemble-unifie --runs 5 --seed 14` et `multi-appareils --runs 5 --seed 14`, base `foretmap_contenu_1_sim` :
**vert**. Code de sortie 0, 15 exécutions sur 15 menées au bout, 0 erreur 5xx, 0 fuite de bourse, aucune assertion
manquée. Attendus manqués : exactement ceux du départ (`partGnomes` dans 7 groupes sur 8, `equipesSousVoile` en
moyenne P2, P4 et multi-appareils, `doublePlafond` en moyenne P4) ; rien de plus. Les « mots du corpus » relevés en
mode souple viennent tous des pages de Sélène (`feuillet.texte`, `feuilletRevealed.*` : « corbeau », permis là, et
3 « ennemi » dans un feuillet), aucun des catalogues de ce lot.

## Pour le § 0 des règles

- Catalogues du tour (lot contenu-1) : Olu se trompe sept fois au plateau 1 ; il parle de l'oiseau (cinq lignes) quand
  le chapardeur passe ; les péripéties nomment les rôles en formes doubles ; les pistes des questions de lecture
  disent où relire ; un émoji de verdict en tête d'un retour est retiré à l'affichage.

## À relire par Oliv

- **Erreurs d'Olu** : les quatre ajoutées (`olu-78` à `81`) et les sept textes retouchés ; les trois lignes de
  l'oiseau ; `olu-06` au moment `oiseau`.
- **Science, remarques** (textes de la fiche, recopiés tels quels) :
  - `olu-61`, correction « le mélèze les perd, comme les bouleaux » : un bouleau n'a pas d'aiguilles ; la phrase se
    lit « perd ses feuilles comme les bouleaux », c'est juste mais un élève peut buter. Proposition : « … le mélèze
    perd les siennes, comme les bouleaux perdent leurs feuilles. »
  - `olu-55`, correction « Les manchots vivent dans l'hémisphère Sud » : vrai pour presque tous ; le manchot des
    Galápagos déborde un peu au nord de l'équateur. « il n'y en a pas dans le Grand Nord » reste exact. Rien à changer
    à mon avis pour des 6e.
- **Péripéties** : les dix-huit. `per-01` garde « relance » (le sort Relance s'éteint au lot moteur-3) ; `per-23`
  (« Celui qui bouge dit un mot gentil à un coéquipier ») n'est pas réécrite : masculin seul, mais pas un nom de rôle.
- **Questions de lecture** : les 35 pistes et les quatre textes retouchés. Bonne réponse = choix le plus long (ou à
  égalité) : **26 sur 36** après le lot (27 au 24/11 ; `cz-p2-02` ne l'est plus) : `cz-p1-01`, `cz-p1-03`,
  `cz-p1-06`, `cz-p1-08`, `cz-p2-01`, `cz-p2-03`, `cz-p2-04`, `cz-p2-05`, `cz-p2-06`, `cz-p2-08`, `cz-p3-01`,
  `cz-p3-02`, `cz-p3-03`, `cz-p3-04`, `cz-p3-06`, `cz-p3-08`, `cz-p3-09`, `cz-p3-10`, `cz-p4-01`, `cz-p4-02`,
  `cz-p4-03`, `cz-p4-04`, `cz-p4-05`, `cz-p4-07`, `cz-p4-09`, `cz-p4-10`. Non corrigé (hors fiche).
- **Mots du voyage, occurrences laissées** (champs visibles) :
  - `sorts.json` `SL027` `effet_auto_json.consigne` (« tu expliques à la classe ») et `retour_valide` (« la classe en
    sait plus grâce à toi ») : l'élève parle devant la vraie classe ; laissés.
  - `sorts.json` `SL050` (inactif) `effet_court` (« la classe choisit ») : sort sorti du grimoire ; laissé.
  - `trame-reparer.json` `classement.consigne` (« les 6 espèces du plateau ») : ce champ n'est chargé dans aucune
    table (`lib/glTrameImport.js` ne le lit pas) : aucun élève ne le lit ; laissé.
  - `questions-lecture.json` `cz-p4-09` `question` (« un feuillet vide ») : la question cite la page ; laissé.
  - `questions-lecture.json` `cz-p3-01` `feedback_correct` et `questions-vives.json` (« une partie » des glands, d'un
    ver) : pas une partie de jeu ; laissés.
  - `badges.json` `critere` de `premiere_page` (« carnet de la classe »), `gardien_des_fils` (« d'un plateau »),
    `reparateur` (« sur deux plateaux ») : fichier du lot contenu-2 ; laissés.
  - `passeur-plateau4.json` `ecartees` (« plateau 4 ») : note de sélection, jamais servie ; laissé.
  - `sorts.json` `vocabulaire` (« classe », « partie ») et les valeurs techniques (`cible: classe`,
    `portee: partie`, `mis-20.type: classe`) : codes, pas des textes ; laissés.
- **Noms au masculin seul** (non changés, décision d'Oliv) : sceaux de mission `mis-01` « Ambassadeurs de l'Autre
  Peuple », `mis-05` « Amis des Pages Oubliées », `mis-11` « Chevaliers de la Bourse Égale », `mis-13` « Prêteurs
  de Pages », `mis-15` « Correcteurs du Renard », `mis-18` « Dompteurs de Trousse », `mis-20` « Gardiens de la Marée
  Reculée » (dans `missions.json` et `titres.json`) ; honneurs de `titres.json` : « Chameliers de l'Horizon
  Tremblant », « Grands Fouilleurs de Termitières », « Déterreurs de la Rose Endormie », « Gardiens du Caillou Sacré
  sous la Glace », « Porteurs d'Eau de la Caravane », « Grands Ordonnateurs des Lianes / des Lichens », « Premiers
  Chuchoteurs du Sable » ; sceau de peuple « Raccommodeurs de la Mousse » ; libellé « Gardiens du carnet ».
- **Retours de lore** : beaucoup de retours à émoji nomment ensuite la bonne réponse (« ce n'est pas une chasse au
  trésor, mais le tissu vivant du monde ») : contenu à corriger en base par Oliv, hors chantier. L'émoji, lui, ne
  s'affiche plus.
- Le test « indice sans la réponse » ne juge les zones du plateau 1 que sur une base qui porte les réécritures de
  prod : le dépôt n'en a pas.

## À faire par Oliv après la vague

- Vérifier qu'il ne reste aucun écart de catalogue, d'abord à blanc (`gl_tenir_catalogues sync`, `dry_run`) :
  `olu-lignes`, `peripeties`, `qcm-feedbacks-zones`, `questions-lecture`, `sorts`, `missions`, `parures`,
  `defis-cases`. La synchronisation de `qcm-feedbacks-zones` n'écrase aucun retour d'auteur (écriture gardée), et
  en prod les bonnes lettres sont celles du fichier : aucun écart « est la bonne réponse » attendu.
- Rallumer `gameplay.tenir_chapardeur` seulement quand la classe joue le plateau 2 (sinon les lignes de l'oiseau se
  disent dès le plateau 1).
- Ne plus réimporter le corpus QCM depuis le tableur : il remettrait les anciens énoncés des 36 questions de zone.

### À poser en prod

Rien : ce lot ne demande aucun réglage ni aucune donnée hors catalogues (synchronisés seuls au déploiement).

## Ce que les lots suivants doivent savoir

- **moteur-2 (rôles échangés)** : les dix-sept péripéties à rôles sont déjà réécrites (et `per-03`, `per-14`
  décrivent la fouille de l'Éclaireuse ou l'Éclaireur). Il lui reste : le code (`src/shared/glSortMomentsCore.js` :
  `ROLES_TENIR`, `ROLES_EN_CONSEIL`, `roleDuGeste()`, phrases du moment, commentaire d'en-tête) et les libellés qui
  lient un rôle à un geste ; les tests qui affirment les anciens rôles ; le test de catalogue « aucune péripétie ne
  fait lancer les dés par un autre rôle que la ou le Gestionnaire ; aucun nom de rôle au masculin seul dans
  `peripeties.json` et `missions.json` » (les péripéties le passent ; `per-23` dit « Celui qui bouge », pas un rôle) ;
  les missions `mis-09` et `mis-13` ; le `critere` du badge `trouveur` ; la page des règles (`mig-regles-roles`).
- **contenu-2** : la vérité des cases favorables reste « Belle rencontre : la caravane repart. » ; `badges.json`
  garde « carnet de la classe » et « plateau(x) » dans trois critères ; `chasse-zones.json` intouché.
- **Base construite depuis le dépôt** : l'import strict de `qcm-feedbacks-zones` est refusé (six écarts attendus) ;
  l'import tolérant écarte ces six lignes. Le test de contenu « --dry-run en base » les admet, seulement sans les
  réécritures.
- `lib/glRetourQcm.js` exporte `retirerEmojiVerdict` ; `resoudreRetour` retire l'émoji de tête d'un `feedback_correct`.
- Piège de machine : le dossier `scratchpad` est partagé entre les sessions de lot ; j'y ai écrasé puis supprimé un
  `e.sh` qui n'était pas à moi. Chaque session devrait y nommer ses fichiers par lot.
