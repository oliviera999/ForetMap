# Audit des bugs de Gnomes & Licornes, quatrième passe — 2 décembre 2026

Instantané daté, sur `main` en v1.271.3 (`6dc29ca`), juste après la PR #826. Celle-ci a fusionné,
le 1er décembre, les quinze lots de correction de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)
(§ 13.5, lots #810 à #825), après #806 et #807. Les audits précédents :
[`AUDIT_BUGS_GL_2026-11-19.md`](AUDIT_BUGS_GL_2026-11-19.md),
[`AUDIT_BUGS_GL_2026-11-30.md`](AUDIT_BUGS_GL_2026-11-30.md) et
[`AUDIT_BUGS_GL_2026-12-01.md`](AUDIT_BUGS_GL_2026-12-01.md).

Ce document ne corrige rien. Il couvre trois choses :

- le code ajouté ou modifié par #826 : régressions, effets de bord entre lots (recouvrements D/B,
  F/G, B/M), corrections incomplètes, écarts entre le code et les décisions du prof du 01/12
  (§ 13.3 et § 13.4 de l'audit du 01/12, bloc « Choix du prof … après la revue » compris) ;
- les zones que le § 10 des audits précédents déclarait « non relues » ;
- les restes que la description de #826 signalait (jeton staff après « Détacher », `ownUserId`
  dans `lib/moodle/apply.js`, `{ tenir }` dans la console du MJ, `tests/gl-tour-phases.test.js`
  seul, deux e2e en échec, remarques scientifiques de #816).

Ne sont pas repris les constats déjà écrits dans les trois audits précédents, sauf quand leur
correction est incomplète ou a un effet de bord. Les choix du prof sont tenus pour définitifs :
S14 (`any_team`), P10 (un `move` du MJ consomme le jet) et la ligne de journal du don qui garde son
chiffre (S24) ne sont pas re-signalés ; quand une décision crée un problème réel nouveau, il est
porté au § 12 « à trancher ». La numérotation continue : M23, S25, J26, C24, E31, A21, T5.

L'audit du 01/12 porte désormais, sur chaque constat corrigé, la mention « traité (#826) » ou
« traité en partie (#826) », avec le renvoi au constat d'ici qui en décrit le reste.

## 1. Méthode et niveau de preuve

Six relectures indépendantes, en lecture seule, une par domaine : moteur du tour ; sorts, Marché
et Copiste ; contenus, imports et administration côté serveur (parties et équipes comprises) ;
front de jeu ; front d'administration ; accès, comptes et temps réel. Chacune partait du diff de
#826 (`git diff a5960bd^1 a5960bd`), des consignes de son lot au § 13.5 de l'audit du 01/12, des
listes du § 10 et des restes de #826.

Chaque relecture a rejoué ses constats quand c'était possible, par un **test jetable** non commité :
`node:test` + supertest sur une base locale propre à la relecture (`foretmap_test_r1` à `_r6`),
lancé seul et en séquence, ou Vitest. Les constats importants ont ensuite été relus dans le code par
la session d'audit, et le plus grave (A21) rejoué une seconde fois par elle sur une base à part
(`foretmap_test_r7`). Les régressions du hook d'enregistrement automatique (E31) ont été prouvées en
rejouant le même test contre le hook actuel (rouge) et contre la copie de `a5960bd^1` (vert).

Aucune écriture ni lecture en production, aucun appel au connecteur `foretmap`. Le banc a tourné sur
`foretmap_sim`. Les seules lectures GitHub (PR #816, #826) sont des `gh api` en lecture.

Niveaux de preuve :

- **Rejoué** : un test jetable met le défaut en évidence (rouge sur `main`, il vérifie le
  comportement attendu après correction).
- **Lu** : le chemin complet a été suivi dans le code (route, garde, bibliothèque, SQL, ou
  composant, hook et route), sans exécution.
- **Signalé** : le défaut est probable, mais une condition n'a pas été vérifiée. À confirmer avant
  de corriger.

Les numéros de ligne sont ceux de `6dc29ca`.

### État des suites sur `main` (v1.271.3)

| Vérification                                    | Résultat                                                                                                                                                                                                   |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                                  | 0 erreur, 304 avertissements (308 avant #826)                                                                                                                                                              |
| `npm run test:ui`                               | 7 492 passés, 0 échec (T1 du 01/12 corrigé)                                                                                                                                                                |
| `npm test` (backend)                            | 7 561 passés, 0 échec, 2 ignorés (dans l'ordre alphabétique ; `gl-tour-phases` seul échoue, T5)                                                                                                            |
| `npm run test:content`                          | 266 passés, 0 échec, 9 ignorés                                                                                                                                                                             |
| Banc `hybride-reference`, 5 passages, graine 14 | 5/5 ok ; attendus 10/12 (manqués : `equipesSousVoile`, `carnetComplet`), comme avant #826                                                                                                                  |
| `npm run build`                                 | OK, aucun miroir modifié                                                                                                                                                                                   |
| e2e `e2e/gl-*.spec.js` (chromium, base neuve)   | 81 passés, 1 échec, 2 ignorés : `gl-tenir-trame-ordre-main.spec.js:146` (T6). `gl-demo-modes.spec.js:57` passe sur une base neuve et échoue après `npm test` (T7). `gl-histoire` (T2 du 01/12) est corrigé |

## 2. Synthèse

**32 nouveaux constats** : 6 importants et 26 mineurs, dont 3 sur les tests (T5 à T7). Sur les
constats que #826 déclarait corriger, **13 ne le sont qu'en partie** (M13, M22, S19, S22, C22,
C23, E13, E25, J17, l'aperçu des honneurs, A6 (b), A9, A18), et trois corrections ont introduit une
régression : E31 (hook d'enregistrement automatique, lot H), C24 (import des sorts, S22) et S25
(annonces du Marché, S19). Les lots A, C (hors M22), D (hors message du Relais), J, L, N et O ne
montrent aucune régression nette.

| N°  | Constat                                                                                                                                          | Preuve                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| A21 | Jeton staff : après « Détacher » ou une reprise, un ancien jeton revit, même mort, et agit sous la ligne du repreneur                            | Rejoué (deux fois)          |
| A22 | Prise de contrôle puis « Quitter » : un jeton staff neuf, de pleine durée ; répétée, la session ne finit jamais                                  | Rejoué                      |
| E31 | Hook d'enregistrement automatique : une saisie en file d'une fiche quittée part avec l'ancien `onSave` (fiche plante ForetMap écrasée, doublons) | Rejoué (régression de #826) |
| C24 | Import des sorts : un interblocage sur la lecture verrouillante est avalé, les sorts réglés à l'écran sont réécrits                              | Rejoué (régression de #826) |
| C25 | Contenus reportés par la migration 404 : retours scientifiquement faux (GQCM9305 « endémique », QCM0182 « personne ne dort »)                    | Lu                          |
| E35 | Tutoriels G&L : ouvrir B pendant la création de A écrit le contenu de B dans A                                                                   | Rejoué (antérieur à #826)   |

**Le reste de #826 « jeton staff non lié au compte ForetMap » est confirmé, et plus large qu'annoncé.**
Ce n'est pas seulement un jeton « encore valide » qui reste utilisable jusqu'à 7 jours : un jeton
déjà refusé (titulaire désactivé) **redevient valide** au clic sur « Détacher », se greffe ensuite
sur la ligne du repreneur (profil, journal), et A22 lève toute borne de durée.

Ce qui tient, relu sans constat (détail au § 10) : M12 (présentation sans jet refusée, A′,
`actorKind`), M6 (`arriveeAuCampTx` partagée), M19, S4 côté moteur, M14, M21, P5 (arrivée liée au
dernier `move` qui consomme le jet), le lot A (aucun débit en « Tenir », évènements de page privés),
S3 (Relais strictement derrière, gardes avant débit), S20, S21, S23, migrations 402 à 404, C20, C21,
P4, P13, A19, A20, l'isolement des produits, le Copiste.

## 3. Moteur du tour

- **M23 — M13 : une question notée avant la coupure du réglage reste servie comme due, mais personne
  ne peut la présenter** (mineur, rejoué ; correction incomplète du lot B).
  - `lib/glTour.js:176-180` (`loadRoundView`, `questionsEnAttente`) ne lit pas
    `gameplay.tenir_questions_de_case` ; `routes/gl/games/markers.js:277` refuse la présentation
    (409 `QUESTION_NON_DUE`) et `equipeSuivanteTx` (`lib/glTour.js:931`) ne retient plus la main.
    L'écran d'équipe (`useGlTenirEquipe.js:219`, `GLTenirEcranEquipe.jsx:369`) affiche la carte
    « Répondre », prioritaire dans la carte du moment.
  - Scénario : une équipe s'arrête sur « Question 2 » (trace écrite), puis le prof coupe le
    réglage en plein tour. La tablette garde « Répondre » ; chaque appui reçoit « Cette case ne
    pose pas de question ce tour-ci. » jusqu'à la fin du tour. Seule sortie : « Passer la question ».
  - Rejeu : trace insérée, réglage coupé ; `present-question` de l'élève → 409, et la vue du tour
    sert `questionsEnAttente: [{ teamId, markerId }]`.
  - Correction : réglage résolu coupé → `questionsEnAttente` vide dans `loadRoundView`.
- **M24 — M22 : la conversion cœurs → gemmes est comptée comme des gemmes gagnées** (mineur, rejoué
  par test pur ; correction incomplète du lot C).
  - `lib/glPlayerStats.js:90-97` : `LEDGER_CAUSES_HORS_FLUX` n'exclut pas `migration`. La
    migration 373 (`:98-102`) écrit une ligne `cause = 'migration'` dont `delta_power` vaut les
    cœurs convertis, déjà comptés en « cœurs gagnés » par les lignes `page_tenue` et voisines.
  - Un élève d'une partie « Tenir » ouverte le jour de la migration 373, qui avait gagné 3 cœurs,
    lit « 3 cœurs gagnés » et « 3 gemmes gagnées ».
  - Rejeu : `applyLedgerRows` avec `page_tenue` (+3 cœurs) et `migration` (+3 gemmes) rend
    `{ heartsGained: 3, gemsGained: 3 }`.
  - Correction : ajouter `migration` aux causes hors flux. Point voisin, signalé : une partie
    commencée avant la migration 334 et poursuivie après passe entièrement au grand livre et perd
    ses `vitality_change` d'avant.

Croisements relus et à trancher (§ 12) : un sort qui pose une équipe au camp (S27, rattaché aux
sorts) ; le chapardeur et le nid face aux absents (zone non relue, § 12) ; le plateau du prof
(A′) face à une arrivée en suspens de Relance (§ 12).

## 4. Sorts, Marché, Copiste

- **S25 — S19 : un échange déjà figé par « J'accepte » inverse les deux annonces** (mineur, rejoué ;
  **régression** du lot E).
  - `lib/glMarketPlace.js:310-321` : `fill` avale toutes les erreurs de `updateOffer`, dont
    `TRADE_FROZEN` (`lib/glMarket.js:636-637`) ; `:328-339` détache l'ancienne annonce et écrase
    `annonce_id` sans condition, même quand l'échange n'a pas pris les termes de la nouvelle.
  - Scénario : A publie A1, B y répond, A coche « J'accepte » (échange figé). A publie A2, B y
    répond : 201, mais l'échange garde les termes de A1. B accepte : A2 passe `conclue`, A1 reste
    `ouverte` sur la place publique alors que c'est elle qui a été satisfaite. Avant #826,
    `annonce_id` gardait A1, qui se fermait.
  - Correction : refuser la reprise d'un échange figé (409 `TRADE_FROZEN`, texte existant), ou ne
    détacher et rattacher que si le pré-remplissage a réussi.
- **S26 — S4 × limite « 1 par séance » : deux sorts de la même limite dans la même séance**
  (mineur, rejoué ; effet nouveau de la décision S4, à trancher § 12).
  - `lib/glSpellFenetres.js:215-217` compte par `cast_round_number`, posé au tour courant
    (`lib/glSpellCast.js:1198`, `:1204`). Or un sort lancé en veillée « vaut toute la séance
    suivante » (S4) : la limite le compte dans la séance N. Le Mentorat, lui, traite déjà la veillée
    comme la séance N+1 (`seanceCourante`, `lib/glLettreMentorat.js:100-111`).
  - Scénario : Licornes B lance « Question » (SL004, 1 par séance et par équipe) en veillée du tour
    1 ; il est gardé pour la séance 2. Au tour 2, un second « Question » est accepté : deux attendent
    le prof dans la même séance. À l'inverse, une équipe qui l'a lancé pendant le tour 1 est refusée
    en veillée. Touche tous les sorts `activite` à limite par séance (Question, Conseil, Tablette,
    Musique, Pause, Rôle).
  - Rejeu : second lancement 200 (attendu 409), deux pots en attente (`cast_round_number` 1 et 2).
- **S27 — Bourrasque ou Progression qui pose une équipe au camp : aucune arrivée** (mineur, rejoué
  pour Bourrasque, lu pour Progression ; zone non relue croisée avec M6, à trancher § 12).
  - `lib/glSpellEffectsApply.js:427-438` (Bourrasque : `applyTeamMoveTx` seul) ; `:245`, `:259`
    (Progression, `applyArrivalTx` seulement si `progression_applique_case = true`, défaut faux) ;
    `arriveeAuCampTx` (`lib/glTour.js:1364`, exportée) n'est appelée que par `applyArrivalTx` et par
    le vent (`:424`).
  - Scénario : Gnomes A, sur l'avant-dernière case avec « un seul dé », reçoit une Bourrasque (+3)
    de Licornes B. A est au camp (ses jets vont ensuite à l'équipe la plus en retard, le Relais lui
    est refusé), mais `premiere_arrivee_team_id` reste nul, aucun `arrivee_camp`, « un seul dé »
    non effacé. L'Avant-garde ira à la prochaine équipe arrivée par un jet. C'est l'inverse de M6
    pour le vent ; la règle (`docs/GL_TENIR_A_DEUX_REGLES.md:111`) dit « la première équipe au camp ».
- **S28 — Relais refusé au camp : le message dit faux** (mineur, lu ; lot D, S3 et point 4 du
  § 13.4). `lib/glSpellCast.js:274`, levé par `lib/glSpellEffectsApply.js:54` et `:74` : le lanceur
  au camp reçoit « Aucune équipe derrière vous : rien n'est dépensé. », alors que toutes les équipes
  sont derrière lui. Atteignable par une liste de sorts chargée avant l'arrivée, ou par l'assistant
  du prof (`GLSpellCastWizard`, qui liste tous les sorts du chapitre). Correction : code propre
  (`SPELL_DEPUIS_CAMP`) et texte vrai, relu par `gl-relecteur-garde-fous`. Même travers que S23.

S24 (don partiel) : le donneur voit sa bourse baisser exactement de ce qui est passé, et en déduit
toujours le solde du receveur ; avec la ligne de journal publique qui garde le chiffre (choix du
prof), la réponse sans chiffre ne cache rien. Ce n'est pas un défaut de #826 : porté au § 12.

## 5. Front de jeu

- **J26 — « Fermer » sur le plateau du prof referme la question que la tablette vient de présenter**
  (mineur, à la limite d'important ; rejoué ; lot M, J17, recouvrement B/M).
  - `lib/glQuestionCaseFermee.js:84-92` : seule condition, la dernière présentation de l'équipe sur
    ce repère est `marker_question_presented`, quel que soit son auteur ;
    `src/gl/hooks/useGLMarkerArrival.js:215-224` (`closeQuestionPopover`) n'envoie que `markerId`
    et `teamId`. En « Tenir », le plateau du prof présente seul une question due à l'arrivée
    (`computeMarkerArrivalEnabled`, `src/gl/utils/glGameplayRules.js:57`, vrai pour le staff), et
    `markerQuestionRetrigger = every_arrival` permet à la tablette de la présenter à nouveau.
  - Scénario : surface « tablettes », le prof suit l'équipe A sur l'onglet « Plateau ». A arrive
    sur « Question 2 » : la fenêtre s'ouvre seule chez le prof. L'élève touche « Répondre » sur la
    tablette. Le prof ferme sa fenêtre pour la laisser répondre : `question_case_fermee` est écrit,
    la projection retire le flou (et la question au tableau) pendant que l'équipe répond.
  - Rejeu : prof `present-question` `{ arrivee: true }` 200, tablette 200, prof `fermer` → 1
    `question_case_fermee` (attendu 0).
  - Correction : la fermeture porte la présentation qu'elle ferme (`questionCode`, ou l'id de
    l'évènement) ; `fermerQuestionDeCase` n'écrit que si la dernière présentation est celle-là, ou
    si son auteur est celui qui ferme.
- **J27 — Aperçu des honneurs : une Avant-garde gagnée par le vent est datée d'un tour trop tôt**
  (mineur, rejoué ; recouvrement B (M6) × M (aperçu)).
  `routes/gl/games/tenir-honneurs.js:87-106` (`tourDeLaPremiereArrivee` prend le dernier
  `tour_ouvert` dont l'id précède `arrivee_camp`) ; dans `ouvrirTourTx`, `arrivee_camp` est écrit
  (`lib/glTour.js:424-430`) avant le `tour_ouvert` du nouveau tour (`:481`). Le vent qui pose Gnomes A
  au camp à l'ouverture du tour 2 donne « Avant-garde : Gnomes A (arrivée au tour 1) ». Correction :
  `arriveeAuCampTx` écrit `roundNumber` dans le payload, que l'aperçu lit.
- **J28 — Reste de #826 instruit : `GLGameMasterConsole.jsx:273` sans `{ tenir }`** (mineur ; lu
  pour le chemin principal, signalé pour le cas à deux consoles).
  - L'appel est `persistGameEdits`, enregistrement automatique du formulaire de partie
    (`PUT /api/gl/games/:id`). `buildGameEditPayload(editGameForm, gameStatus)`
    (`src/gl/utils/glGameEditForm.js:51-54`) renvoie `chapterId` à chaque enregistrement en pause,
    même en « Tenir ». Le serveur (`routes/gl/games.js:495-504`) accepte le même chapitre ; un
    chapitre différent sur une partie « Tenir » hors brouillon fait refuser **tout** le PUT (409
    `CHAPITRE_VERROUILLE`), nom et réglages compris.
  - Sans effet aujourd'hui : le sélecteur est grisé (la bannière passe `{ tenir }`), le formulaire
    vaut le chapitre de la partie. Risque latent : un formulaire périmé (changement de chapitre
    échoué en brouillon, ou seconde console du prof, `PUT /games/:id` n'émettant aucun évènement
    temps réel). En « Tenir », chaque enregistrement prend alors un 409 qui parle du chapitre ; en
    jeu classique (signalé), le serveur prend l'ancien chapitre pour un vrai changement et replace
    toutes les équipes (`resetTeamsForNewChapter`).
  - Correction : passer `{ tenir }`, et surtout n'envoyer `chapterId` que s'il diffère de
    `game.chapter_id`.
- **J29 — Journal de partie : une réponse tardive écrase la vue filtrée** (mineur, rejoué ; zone
  non relue). `src/gl/hooks/useGlGameJournal.js:18-36` : `reload` n'a ni numéro d'ordre ni
  annulation. Le prof filtre sur l'équipe 5 ; la requête « toutes équipes » partie avant répond
  après : la vue « équipe 5 » montre toutes les équipes. Même mécanisme au changement de partie.
  Pas de fuite (le serveur expurge selon le lecteur). Correction : compteur de requêtes (ref).
- **J30 — Bannière du MJ : l'aide sur le changement de chapitre en pause est fausse en déplacement
  libre** (mineur, lu ; lot N, P4, point 7 du § 13.4).
  `src/gl/components/mj/GLGameMasterConsoleActiveGameBanner.jsx:419-423` dit toujours « replace les
  équipes sur la case départ du nouveau plateau » ; en déplacement libre (mode par défaut du jeu
  classique), les positions passent à `NULL` (`lib/glTeamPlacement.js`) et les pions disparaissent.
  `guide-du-mj.md:53` dit juste. Correction : texte selon `boardMovementMode` (voir aussi le § 12).

## 6. Contenus, imports, administration (serveur)

### C24 — Import des sorts : un interblocage est avalé, les sorts réglés à l'écran sont réécrits — Rejoué

- **Où** : `lib/glTenirImport.js:1972-1983` (`loadSpellsModifiesInterface`,
  `catch (_) { return new Set(); }`) ; `:2077` (`ecrireSorts` l'appelle avec `{ verrou: true }`) ;
  `:704-718` (`enTransaction`) ; `database.js:519-536` (la reprise n'a lieu que si l'erreur remonte).
- **Défaut** : le lot F (S22) a rendu cette lecture verrouillante (`FOR UPDATE`). Elle peut donc
  subir un interblocage ou un dépassement d'attente. Le `catch`, écrit pour le cas « colonne
  absente », avale aussi ces erreurs et rend un ensemble vide : aucun sort n'est protégé. L'import
  continue, réécrit les sorts marqués « modifié depuis l'interface », efface leurs rattachements aux
  chapitres (`gardes` ne garde que les écartés) ; après un interblocage, InnoDB a déjà annulé la
  transaction : la suite s'exécute hors transaction (garantie de C14 perdue) et `withTransaction`
  ne rejoue rien. Avant #826, la lecture n'était pas verrouillante.
- **Scénario** : le prof a réglé SL010 à l'écran. Une synchronisation de `sorts.json` (déploiement
  ou bouton) tombe pendant une séance où des sorts sont lancés ; l'insertion d'un pot pose un verrou
  partagé sur la ligne `gl_spells` (clé étrangère) ; le moteur choisit l'import comme victime.
  SL010 reprend le coût du fichier et perd ses chapitres, sans erreur ni « conservé » au rapport.
- **Rejeu** : `importSorts` sur le corpus, SL010 réglé à l'écran (coût 2) ; une seconde connexion
  lourde verrouille la dernière ligne de `gl_spells`, puis demande la première : l'import est la
  victime. Sortie : `conserves 0 | erreurs [] | cout 3`, attendu 2.
- **Correction** : ne rendre l'ensemble vide que pour `ER_BAD_FIELD_ERROR` (1054) et relancer toute
  autre erreur ; `withTransaction` rejouera l'interblocage.

### C25 — Contenus reportés par la migration 404 : erreurs scientifiques présentes dans le dépôt — Lu

- **Où** : `migrations/404_gl_zones_reecritures_prod.sql` ; fixtures
  `tests/fixtures/gl-questions-zones-p2-p4.json`, `gl-questions-reecrites-prod-p1-2026-12-01.json` ;
  `data/gl/tenir/qcm-feedbacks-zones.json:26` (QCM0195).
- **Remarques de #816** : la PR n'a aucun commentaire (ni discussion, ni revue). Sa description ne
  cite que GQCM9305 et une liste de codes (QCM0364, QCM0037, QCM0277, QCM0009, QCM0182, QCM0195,
  GQCM0766) ; la « douzaine de remarques non bloquantes » n'est écrite nulle part sur GitHub. Le
  tableau ci-dessous est une relecture de ces codes (skill `gl-contenu-science`, fiches du cliché du
  07/11). Ces textes sont la copie de la prod : la correction en prod attend l'accord du prof.

| Question             | Où (404) | Ce qui ne va pas                                                                                                                                                                                | Proposition                                                                                   |
| -------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **GQCM9305** `fb_a`  | `:314`   | « Endémique veut dire qu'elle ne pousse dans aucun autre pays » : faux, l'aire d'une endémique du pourtour méditerranéen couvre plusieurs pays. `feedback_c` (« un seul endroit ») approximatif | « … nulle part ailleurs dans le monde » (texte de #816) ; « dans une seule région » pour le c |
| **QCM0182** `fb_e`   | `:489`   | « Personne ne dort à cette saison » : faux, en automne loirs, hérissons et chauves-souris entrent en hibernation                                                                                | « Ce cri ne réveille personne : à qui s'adresse-t-il, en automne ? »                          |
| QCM0195 `fb_c`       | `:354`   | « Une fleur ne fabrique plus assez de sucre » : ce sont les feuilles qui le fabriquent                                                                                                          | « une plante … », dans la migration **et** dans `qcm-feedbacks-zones.json`                    |
| QCM0037 `fb_b`       | `:201`   | « Le vent l'a roulée pendant des années » : idée reçue de la plante roulée ; la fiche SP0019 dit « sèche, elle se conserve des années »                                                         | « Sèche, elle se garde des années sans dommage… » ; éviter « a intérêt à » (finalisme)        |
| QCM0009 `fb_correct` | `:180`   | « Perd moins d'eau à transpirer et à haleter » : un canidé transpire très peu                                                                                                                   | Garder « haleter »                                                                            |
| QCM0364 `fb_d`       | —        | « Ne blanchit pas comme le lièvre » : vrai, mais la fiche SP0141 parle d'un « camouflage hivernal »                                                                                             | Nuance : « son pelage d'hiver est gris, pas blanc »                                           |

QCM0277 et GQCM0766 : rien d'erroné. Correction (avec accord du prof) : corriger en prod (par le
prof ou l'orchestratrice), reporter dans le dépôt par une migration conditionnée par l'ancien texte
exact de la colonne (patron 344/404), mettre à jour fixture et fichier de retours dans le même lot,
relecture `gl-relecteur-science`. Le périmètre de la 404 (36 questions, au lieu des 29 décidées :
GQCM9301 à 9305 ajoutées par le lot) est sans effet en prod, mais les bases construites depuis le
dépôt héritent du retour faux de GQCM9305 (§ 12).

### Autres constats

- **C26 — Supprimer ou resynchroniser un repère d'un chapitre en jeu renvoie des équipes à la case
  départ** (mineur, lu ; zone non relue, fin de `routes/gl/chapters.js`).
  - `routes/gl/chapters.js:896-912` (`DELETE /admin/markers/:markerId`) met `position_marker_id` à
    `NULL` puis supprime, sans contrôle de partie ; même chose dans `syncReperes`
    (`lib/glChaptersImport.js:1014-1029`). Sans repère, `teamPathIndex` rend `null` et
    `advancePathIndex` repart du départ (`lib/shared/glBoardPathCore.js:60-65`, `:76-83`). La
    suppression d'un chapitre utilisé est refusée (`:527-541`), pas celle d'un repère, même en
    `live`. En « Tenir », les `rang_case` des zones de chasse au-delà sont décalés.
  - Scénario : le prof corrige une case mal placée en la supprimant puis la recréant ; l'équipe qui
    s'y trouvait repart de la case départ à son prochain jet, sans avertissement ni journal.
  - Au passage : `POST /admin/:id/markers` relit le repère créé par `ORDER BY id DESC LIMIT 1`
    (`:648`) au lieu de `insertId`.
  - Correction : à trancher (§ 12).
- **C27 — « Revenir au contour du fichier » réécrit toute la zone et échoue pour des raisons
  étrangères au contour** (mineur, lu ; lot G, C22).
  - `lib/glTenirImport.js:553-558`, `:605-608` : en mode `seulement`, toute la validation de la
    ligne s'applique (feuillet actif, question présentable, catégorie, espèces) et l'écriture couvre
    tous les champs (indice, `question_code`, ordre, `actif`…). `routes/gl/admin.js:1818-1856` :
    tout refus donne « Contour du fichier introuvable ou invalide ».
    `docs/reference/gl/carte-du-royaume.md:112-115` dit qu'on « reprend le contour du catalogue
    pour cette seule zone ».
  - Scénario : la question d'une zone est passée inactive en prod : le bouton répond 409 « contour
    introuvable », alors que le contour existe. À l'inverse, un indice corrigé en prod par le
    connecteur est écrasé sans avertissement.
  - Correction : à trancher (§ 12).
- **C28 — « Tout effacer » de la médiathèque : le contrôle d'usage laisse passer en cas d'erreur**
  (mineur, signalé ; lot G, C23). `routes/gl/admin.js:1461-1478` ; `lib/mediaLibraryUsage.js:497-511`
  (`catch (_) {}` sur chaque table). Une table d'usage illisible est ignorée : le contrôle peut
  conclure qu'aucun média n'est utilisé et laisser partir `clear_all`. En pratique, la convention
  « fonds de plateau et récit » protège presque toujours (§ 13.4, point 13 du 01/12). Non rejoué :
  un `clear_all` qui aboutit viderait le vrai dossier. Correction : pour `clear_all`, mode strict qui
  fait remonter l'erreur, puis 503.

## 7. Front d'administration

### E31 — Hook d'enregistrement automatique : une saisie en file d'une fiche quittée part avec l'ancien `onSave` — Rejoué

- **Où** : `src/shared/hooks/useDebouncedAutoSave.js:194-198` (`executeSave` rejoue tel quel
  l'instantané d'une autre époque, avec l'`enabled` et l'`onSave` figés à la mise en file), `:218`.
- **Défaut** : régression du lot H (consigne 1 (c) : la saisie en file « part avec son propre
  `onSave`, même si la clé a changé »). Avant #826, `executeSaveRef.current()` relisait `enabled` et
  `onSave` du dernier rendu : la frappe d'une fiche quittée était perdue (E25), mais ne partait
  jamais ailleurs. Le hook suppose désormais un `onSave` sans état ; trois écrans ne le sont pas :
  - **(a) ForetMap, fiche biodiversité** (`src/components/foretmap-views.jsx:125-143`, `:216-221`) :
    `commitPlantForm` prend l'id dans sa fermeture, mais relit le corps dans `formRef.current`.
    Le prof tape dans la fiche A, un PUT part ; il tape encore (la frappe part en file), ferme A
    et ouvre B ; à la fin du PUT, `PUT /api/plants/A` part **avec le contenu de B** et la révision
    de la session de B. Révisions égales : A est écrasée en silence ; sinon, un dialogue
    « écraser ? » s'ouvre pendant l'édition de B.
  - **(b) Tutoriels G&L** (`src/gl/components/GLTutorialsView.jsx:90-115`, `:129-133`) : fermer
    l'éditeur pendant le POST de création crée un second tutoriel.
  - **(c) Studio de carte de chapitre** (`src/gl/components/GLChapterMapStudio.jsx:315-336`,
    `:353-362`) : en mode ajout, taper pendant le POST du nouveau repère crée un second repère.
- **Rejeu** : chaque cas est rouge sur le hook actuel et vert sur la copie de `a5960bd^1`
  (substituée par `vi.mock`). (a) `['PUT /api/plants/A Plante A|a1', 'PUT /api/plants/A Plante B|texte de B']` ;
  (b) deux `POST /api/gl/tutorials` ; (c) deux `POST /api/gl/chapters/admin/42/markers`.
- **Correction** : rendre l'envoi d'une époque à l'autre facultatif (option activée par
  `useAdminCrud`, qui a `createdRef` par numéro de fiche, et par `useGLKingdomZoneEditor`, dont
  `saveZoneMeta` est une fermeture pure), et par défaut ne pas envoyer l'instantané d'une époque
  quittée ; corriger en plus les trois écrans (id lu depuis une ref propre à la fiche, ref « créé »).
  `useDebouncedAutoSave.js` sert à ForetMap : toute la suite UI à repasser.

### Autres constats

- **E32 — La file n'a qu'une place : la frappe de la fiche quittée est écrasée par une frappe de la
  nouvelle** (mineur, rejoué ; E25 incomplet). `useDebouncedAutoSave.js:196-198`
  (`queuedSnapshotRef.current = snapshot`), `:322-324`. PUT de T1 en vol, frappe dans T1, ouverture
  de T2, frappe dans T2 et 800 ms : l'instantané de T2 remplace celui de T1, jamais envoyé (il faut
  que le PUT de T1 dure plus que le GET de T2 plus 800 ms). Rejeu (`useAdminCrud`) : écritures
  `['PUT /T1 Un A', 'PUT /T2 Deux C']`, sans `PUT /T1 Un AB`. Correction : une place par époque.
- **E33 — « ForetMap » écrit en dur dans le nouvel écran « Comptes maître du jeu »** (mineur, lu ;
  lot G). `src/gl/components/admin/GLStaffAccountsPanel.jsx:9`, `:10`, `:12`, `:43`, `:52`, `:65`,
  `:87` (libellé du bouton compris) ; côté serveur, `LINK_DISABLED_OWNER_ERROR`
  (`lib/glStaffAuth.js:30-31`) et le 409 « aucun compte ForetMap » de la route de détachement.
  Contraire à la règle de marque, que le lot I appliquait au même moment à l'écran d'import.
- **E34 — « Revenir au contour du fichier » efface un tracé sans confirmation** (mineur, lu ; lot G,
  C22). `src/gl/components/GLChasseZonesEditorPanel.jsx:102-115`, `:244-253` : un clic jette un
  contour tracé à la main (10 à 20 sommets), sans confirmation ni message de réussite, alors que le
  modèle demandé (sorts, `GLSpellTenirEditor.jsx:137-145`) confirme en « danger ».
- **E35 — Tutoriels G&L : ouvrir B pendant la création de A écrit le contenu de B dans A**
  (important, rejoué ; **antérieur à #826**, éditeur branché sur le hook partagé).
  `src/gl/components/GLTutorialsView.jsx:111` : le `setDraft((d) => ({ ...d, id, slug }))` de la
  réponse s'applique au brouillon courant, qui est B. L'enregistrement suivant envoie
  `PUT /api/gl/tutorials/42` (A) avec le titre de B ; A est écrasé, et la suite des frappes de B va
  dans A. Rouge sur l'ancien hook comme sur l'actuel. Correction : ne poser l'id que si la séance
  d'édition est inchangée (ref).
- **E36 — Photo de QCM : une adresse retouchée puis remise perd six métadonnées sans le dire**
  (mineur, lu ; lot I, E13). `src/gl/utils/glQcmEditorForm.js:136-142` ; `lib/glQcmCrud.js:224-230`.
  Une adresse intermédiaire enregistrée (champ vidé, pause de plus de 800 ms) fait vider
  `photo_url_hd`, `photo_description_url`, `photo_filename`, `photo_licence_url`, `photo_sujet`,
  `photo_method`. L'adresse d'origine recollée, l'éditeur rend crédit et licence et retire l'avis :
  le retour paraît complet, les six champs sont perdus. Correction : à trancher (§ 12).
- **E37 — Grimoire : des réglages non enregistrés sont perdus sans avertissement** (mineur, lu ; zone
  non relue). `GLSpellTenirEditor.jsx:65` (`dirty` jamais consulté au départ) ; remontage par
  `key={selectedCode}` (`GLSpellsEditorPanel.jsx:327`). Seul éditeur à enregistrement manuel dans un
  panneau qui enregistre tout seul ailleurs : cliquer un autre sort, « + Nouveau sort » ou changer de
  catégorie jette les réglages en cours. Correction : confirmation quand `dirty`.

## 8. Accès, comptes, temps réel

Ce que porte le jeton staff, établi par la relecture : toutes les voies (mot de passe, Google,
administrateur ForetMap, LTI, MCP) passent par `buildGlAdminClaims` (`lib/glStaffAuth.js:461`).
Claims : `userType: 'gl_admin'`, `userId` (= `gl_admins.id`), `roleSlug`, `tokenEpoch` (époque du
compte lié **à l'émission**, `routes/gl/auth.js:94-103`), `product: 'gl'`, `sessionStartedAt`. Aucun
claim ne dit à quel compte ForetMap le jeton a été émis. L'hydratation
(`lib/auth/glHydration.js:81-99`, `:144-166`) relit la ligne par `gl_admins.id`, puis compare
l'époque du jeton à celle du compte lié **actuel** ; une ligne sans lien est acceptée (« tolérance
historique », `:161`) sans contrôle d'époque (`tokenEpochMatches` rend vrai si l'époque courante est
nulle, `lib/auth/tokenEpoch.js:68`). Le rôle vient de la base.

### A21 — Jeton staff : après « Détacher » ou une reprise, un ancien jeton revit et agit sous la ligne du repreneur — Rejoué

- **Où** : `lib/auth/glHydration.js:81-99`, `:144-166` (`:161`) ; `lib/auth/tokenEpoch.js:68` ;
  `routes/gl/admin.js:1639-1683` (`:1663`, aucune révocation) ; `lib/realtime.js:423`, `:751-819`.
- **Défaut** : le détachement (lot G, recours A9) remet la ligne dans l'état « historique non lié »,
  que l'hydratation tolère sans aucun contrôle : ni activité de l'enseignant, ni `teacher.access`,
  ni époque. Après une reprise, l'époque est comparée à celle du **repreneur** (souvent 0 des deux
  côtés). L'ancien titulaire garde tout ce que permet le rôle de la ligne : toutes les parties, la
  gestion des joueurs, la prise de contrôle d'un élève et, s'il est Admin, le détachement d'autres
  comptes.
- **Rejeu** (rouge sur `main`) :
  1. titulaire actif, ligne détachée : `GET /api/gl/games` avec l'ancien jeton → 200 (attendu 401) ;
  2. **résurrection** : titulaire désactivé côté ForetMap, son jeton reçoit 401 ; l'administrateur
     clique « Détacher » : le même jeton reçoit **200** sur `GET /api/gl/admin/staff` (route réservée
     à l'administrateur). Rejoué aussi par la session d'audit ;
  3. reprise par un autre enseignant : l'ancien jeton reçoit 200 sur `/me`, dont le profil expose le
     compte ForetMap **du repreneur** (identifiant, pseudo, e-mail, nom) ; les actions de l'ancien
     titulaire sont journalisées sous la ligne du repreneur ;
  4. sans détachement : titulaire supprimé, puis reprise par « lien pendant » (A9) : l'ancien jeton,
     mort après la suppression, revit ;
  5. temps réel : une socket staff abonnée à une partie, puis détachée, passe
     `revalidateAllGlSockets()` sans être coupée et reçoit encore `gl:game:event` ; une nouvelle
     connexion avec l'ancien jeton est acceptée.
- **Même trou** : `actorStillMayImpersonate` (`:115-133`) ne contrôle l'époque de l'acteur que si la
  ligne est liée.
- **Doc** : `docs/reference/gl/roles-et-connexion.md:49-50` dit qu'« une session encore ouverte »
  dure « jusqu'à son expiration (une semaine au plus) » ; une session déjà coupée revit, et A22 lève
  la borne.
- **Correction** : claim `staffUserId` (= `foretmap_user_id` à l'émission) posé par
  `buildGlAdminClaims` (toutes les voies), et `actorStaffUserId` à la prise de contrôle ; à
  l'hydratation, refus si la ligne n'est pas liée (fin de la tolérance historique : depuis CDG-12,
  toute connexion lie la ligne) ou si le lien diffère du claim ; même contrôle dans
  `actorStillMayImpersonate`. Variante plus large : `gl_admins.token_version`, incrémentée au
  détachement, à la reprise, au changement de lien et au basculement de `is_active`. Jetons émis
  avant la correction : § 12.

### A22 — Prise de contrôle puis « Quitter » : un jeton staff neuf, de pleine durée — Rejoué

- **Où** : `routes/gl/auth.js:906-1003` (`:969`), `:1016-1068` (`:1041`, `issueGlStaffSession`).
- **Défaut** : `POST /admin/impersonate/stop` réémet une session staff complète : durée pleine,
  `sessionStartedAt` remis à maintenant, époque recalculée sur le lien **actuel** (« blanchie »
  après une reprise). Le jeton de prise de contrôle a lui aussi une durée pleine, sans lien avec
  l'expiration du jeton de l'acteur. G&L n'a aucun plafond de session.
- **Rejeu** : ancien titulaire détaché, jeton expirant dans 30 s, session commencée il y a 6 jours :
  `impersonate` 200, puis `stop` 200 ; le nouveau jeton vaut **5 400 s**. En répétant le cycle avec
  n'importe quel joueur actif, l'accès devient permanent. Vaut aussi pour un jeton volé.
- **Correction** : le jeton de prise de contrôle porte `actorExp`, `actorSessionStartedAt`,
  `actorStaffUserId` et ne dépasse pas `actorExp` ; `stop` rend un jeton qui garde l'`exp` d'origine
  (ou plafonne par `security.jwt_sliding_max_seconds`) et revérifie le lien.

### Autres constats

- **A23 — Une ligne MJ détachée, reprise par un administrateur ForetMap, est promue Admin du jeu, et
  l'ancien jeton MJ avec elle** (mineur, rejoué ; lot G × A9). `lib/glStaffAuth.js:365-395`,
  `ensureGlAdminRecord` (`:153-157`, `ownsRow` vrai pour une ligne sans lien → rôle `admin`) ; rôle
  relu en base (`glHydration.js:90-96`). Ligne `mj`, ancien jeton 403 sur `/admin/staff` ; ancien
  compte désactivé, ligne détachée, un administrateur ForetMap qui reçoit l'adresse se connecte par
  son pseudo : la ligne passe `admin`, l'ancien jeton MJ reçoit 200 sur `/admin/staff`. A21 ferme
  l'ancien jeton ; la promotion de la ligne est au § 12.
- **A24 — « Changer mon mot de passe » refait le lien d'une ligne détachée, même vers un compte
  désactivé** (mineur, rejoué ; lot G). `routes/gl/auth.js:1286-1345` (repli par e-mail
  `:1310-1318`, réécriture du lien `:1332`). Titulaire désactivé, ligne détachée : avec son ancien
  jeton (A21) et son mot de passe, `POST /staff/change-password` répond 200 ; le lien est réécrit
  vers lui sans ligne d'audit, le mot de passe d'un compte ForetMap **désactivé** est changé, et le
  recours est annulé (le repreneur retombe sur le refus « désactivé »). Correction : sur une ligne
  sans lien, 403 ; exiger un enseignant actif ; le lien ne se refait que par la connexion.
- **A25 — Reste de #826 instruit : Moodle sans `ownUserId`, un pseudo de jeu peut prendre
  l'identifiant d'un autre compte** (mineur ; rejoué pour le mécanisme, signalé pour la fréquence ;
  lot G, A6 (b)). `lib/moodle/apply.js:358-361` ; `lib/moodle/gameAdapter.js:77-108` (`:79-85`).
  Pas de suffixe en boucle ni de renommage (`uniquePlayerPseudo` n'est appelé qu'à la création).
  Le trou : un compte élève rapproché **sans pseudo** a pour base `prenom.nom` ; le repli cherche le
  « compte propre » par `LOWER(pseudo) = base`, trouve **l'autre** compte qui porte ce pseudo et
  l'exclut. Un professeur au pseudo `jean.dupont`, l'élève Jean Dupont rapproché par Moodle reçoit
  le pseudo de jeu `jean.dupont` : le même identifiant ouvre deux comptes. Rejeu : rendu
  `jean.dupont` (attendu `jean.dupont-2`). Correction : `{ ownUserId: userId }` depuis
  `applyPlayerEnsure`, et retrait du repli par pseudo.
- **A26 — A18 incomplet : le retour en salle se fait sans relecture ni message** (mineur, lu ;
  lot K). `src/gl/realtime/glSocketClient.js:112-151`, `:229-298` : aucun appelant de `onRefused`,
  `resubscribeGlGame` ni `isGlGameSubscriptionRefused` dans `src/` (`useGlGameRuntime.js:258`,
  `useGlGameJournal.js:54`, `useGLSpellCast.js:157`, `GLProjectionView.jsx:242`,
  `GLTeamSessionView.jsx:80` s'abonnent sans option) ; le serveur n'accuse pas un réabonnement
  accepté (`lib/realtime.js:584-603`). L'élève remis dans son équipe revient dans la salle au bout de
  15 à 60 s, mais rien ne relit la partie : l'écran reste figé jusqu'au prochain évènement, sans
  message pendant le refus. Le lot K n'avait pas le droit de toucher aux hooks (tenus par J).
  Correction : les hooks passent `onRefused` (message, puis `reloadGame` au retour) ; le serveur émet
  `gl:game:subscribed`, le client efface le refus et prévient les abonnés.

## 9. Tests instables ou en échec

- **T5 — Reste de #826 instruit : `tests/gl-tour-phases.test.js` dépend de l'ordre des fichiers**
  (rejoué).
  - `:125` attend un total de 4 + 4 = 8. Sur une base neuve, `gameplay.tenir_voile_bonus_par_plateau`
    vaut `{"1":3,…}` : la migration 330 pose `{1:4}`, puis `migrations/338_gl_tenir_equilibrage.sql:18-21`
    (choix E1) le passe à `{1:3}`.
  - Dans la suite complète, il passe grâce à deux effets de bord, dans l'ordre alphabétique :
    `tests/gl-settings-cache.test.js:18` efface toutes les lignes `gameplay.%` sans les remettre, puis
    `tests/gl-tenir-import.test.js:80` charge le jeu d'exemple, dont
    `data/gl/tenir/exemple/reglages-defaut.json:41-46` porte encore l'ancien `{1:4}` ; l'import non
    forcé n'écrit que la ligne absente (`lib/glTenirImport.js:2257`).
  - L'échec du test 5 l'arrête avant le `clos` : le test 6 tombe en 409 `TOUR_PRECEDENT_OUVERT`, le
    test 7 en 409 `TENIR_PHASE`.
  - Rejeu : seul → 3 échecs (`7 !== 8`, puis les deux en cascade) ; `gl-tenir-import` puis lui → 3
    échecs ; `gl-settings-cache`, `gl-tenir-import`, lui → 23 passés.
  - Correction : fixer le réglage dans `before()` et le restaurer dans `after()` (comme
    `tests/gl-voile.test.js:49`), ou vérifier `total === 4 + souffle.bonus`. Accessoirement : aligner
    le fichier d'exemple sur E1, faire restaurer `gl-settings-cache` et `gl-voile.test.js:66-70`.
- **T6 — Reste de #826 instruit : `e2e/gl-tenir-trame-ordre-main.spec.js:146` est obsolète depuis
  A17** (rejoué, base neuve).
  - La spec (`:185-199`, commit `31e9f2f` du 29/11) fait rejoindre deux tablettes de la même équipe
    et accepte chacune par `POST /tenir/sessions/accepter-tout`. Depuis la correction d'A17 (#804,
    `a489995`, `lib/glGuestToken.js:135-175`), « Tout accepter » n'accepte que la première demande
    d'une équipe qui n'a pas encore de tablette : la seconde reste « en attente » (capture de
    l'échec : « Gnomes A : en attente. Un appareil de l'équipe, ou le prof, accepte cette
    tablette. ») et `getByTestId('gl-team-session')` n'apparaît jamais (`:197`).
  - Le comportement de l'application est conforme à la décision A17 ; seul le test est en retard.
  - Correction : accepter la seconde demande une à une (route de décision de la demande, par le prof
    ou par la première tablette), comme le prévoit A17.
- **T7 — Reste de #826 instruit : `e2e/gl-demo-modes.spec.js:57` échoue sur une base où `npm test`
  a tourné, à cause d'une classe « de démonstration » laissée par un test backend** (rejoué).
  - Sur `foretmap_test_r7` (schéma neuf), le test « console MJ : préparer la partie de
    démonstration » passe (2,6 s). Sur `foretmap_test`, juste après `npm test`, il échoue : la
    bannière montre la partie de démonstration rattachée à « 6e Demo 1796140117600 », pas à
    « Classe de démonstration » (`expect(banner).toContainText('Classe de démonstration')`).
  - Cause : `tests/gl-players-import-class-resolution.test.js:26-33` insère des classes avec
    `is_demo = 1` (« 6e Demo … », `:56`, et « 6e Retenue … », `:76`, ajoutés par le lot 16 de #804
    le 01/12) et ne les supprime jamais. `findGlDemoClass` (`lib/gl/demoGame.js:56-60`) prend la
    plus ancienne classe `is_demo = 1` (`ORDER BY id ASC`) : la démo est donc reconstruite dans la
    classe du test. `tests/gl-demo-game.test.js:59-60` nettoie avant lui, mais passe plus tôt dans
    l'ordre alphabétique.
  - Sans effet en prod (une seule classe de démonstration), mais la CI dépend de l'ordre des
    fichiers et de l'état de la base.
  - Correction : supprimer ces classes dans un `after()` du test backend (et ne poser `is_demo`
    que là où le test en a besoin) ; au besoin, faire nettoyer les classes `is_demo` par le
    `seedGlScenario('demo-game')` de l'e2e.

## 10. Relu sans constat, non relu

### État des corrections de #826

| Lot | Constats                           | État                                                                                                                         |
| --- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| A   | M18, M20                           | traités (aucun débit en « Tenir », secours à `false`, évènements de page privés, consultation lue avec `tenir_profil`)       |
| B   | M12, M13, M6, M19, S4              | M12, M6, M19, S4 traités ; M13 en partie (M23) ; effets de bord S26 (limites par séance), J27 (date de l'Avant-garde)        |
| C   | M14, M21, M22                      | M14, M21 traités ; M22 en partie (M24)                                                                                       |
| D   | S3, S20, S21, S23                  | traités ; message faux au camp (S28)                                                                                         |
| E   | S19, S24, S13 (reprise)            | S24, S13 traités ; S19 avec régression (S25)                                                                                 |
| F   | C20, S22, C21                      | C20, C21 traités ; S22 avec régression (C24) ; contenus reportés à relire (C25)                                              |
| G   | C22, C23, A6 (b), A9, « Détacher » | C22 en partie (C27, E34) ; C23 en partie (C28) ; A6 (b) en partie (A25) ; A9 : le recours ouvre A21, A23, A24 ; marque (E33) |
| H   | E23, E25, E26, E27                 | E23, E26, E27 traités ; E25 en partie (E32) ; régression E31                                                                 |
| I   | E24, E28, E29, E30, E13            | E24, E28, E29, E30 traités ; E13 en partie (E36)                                                                             |
| J   | J23, J24, J25                      | traités                                                                                                                      |
| K   | A18, A19 (projection), A20         | A19, A20 traités ; A18 en partie (A26)                                                                                       |
| L   | T1 à T4                            | traités (T2 vérifié par l'e2e `gl-histoire`, vert)                                                                           |
| M   | J17, aperçu (M9)                   | J17 en partie (J26) ; aperçu en partie (J27)                                                                                 |
| N   | P4, P13, A19 (clôture)             | traités ; texte de la bannière en déplacement libre (J30)                                                                    |
| O   | P5                                 | traité                                                                                                                       |

### Relu sans constat

- **Moteur** : M12 (`present-question` : élève ou tablette sans question due → 409 ; vent, sort ou
  pose à la main → 409 ; arrivée en suspens confirmée puis relue ; `arrivee` ignoré hors « Tenir » ;
  `prendreQuestionDeCaseTx` reçoit `actorKind`, `answerCtx.actorType` vaut `'mj'` seulement pour le
  prof ; garde d'équipe rendue sur un 4xx) ; M13 hors M23 ; M6 (`arriveeAuCampTx`, `premiere` sous
  `UPDATE` conditionnel, `vent_team_id` nul au camp, ligne « Porté par le vent » absente, croisement
  S3) ; M19 ; S4 (tour 1, borne `<=` sur `ended_at`, `timezone: 'Z'`, sort d'activité de veillée
  rendu à N+2, demandes orphelines fermées) ; M14 ; M21 ; P5 (arrivée liée au dernier `move` qui
  consomme le jet, effet de case et sort exclus, arrivée périmée ou déjà comptée, croisement P4) ;
  lot A ; `lib/glTeamPlacement.js` ; `lib/glTenirInvariants.js` (`CAUSES_GAIN`) ; `lib/glDiagnostic.js`
  (lecture seule) ; `compose/apply` limité au brouillon (`lib/glTeamComposition.js:326`, `:895`).
- **Sorts et Marché** : Relais (`equipeRejointeParRelais` strictement derrière, égalité refusée,
  lanceur sans case ou au camp refusé ; gardes avant débit dans `createOrGetDraft` et `launchDraft` ;
  choix rejoué sous `FOR UPDATE` ; pot bloqué recyclé) ; S23 (`SPELL_ETEINT` avant l'escalier) ; S21
  (`periodBounds`, le 26/12 en T1 jusqu'au 05/01, été en T3) ; S20 (index
  `(player_id, spell_code, status, cast_at)`) ; recouvrement D/B sur `rendreSortsEnAttenteTx` ;
  migrations 402 et 403 (rejouées deux fois, idempotentes ; `sql/schema_foretmap.sql` sans table
  `gl_*`) ; tous les écrivains de `vitality_change` passent `tenir` ; S24 à l'écran (avis sans
  chiffre, effacé au geste suivant) ; **Copiste** (`routes/gl/copiste.js`, `lib/glCopisteMarges.js` :
  notes éteintes et enveloppes vides pour l'élève, exclusions `type <> 'copiste'`, clé
  `CLES_DU_SERVEUR`) ; **effets hors Progression** : Abri, Farce, Lanterne, Boussole (privée), Grand
  Regard, Cordée, Héritage (sorti du grimoire), Seconde chance, Mémoire, Loupe (jeton signé, jamais
  la bonne réponse) ; `lib/glRewardsCatalog.js`.
- **Contenus et administration serveur** : C20 (`ecartes` = codes du fichier moins codes gardés) ;
  S22 (`prochainCodeGrimoire` saute les codes du fichier) ; C21 (règle insensible à la casse,
  avertissement après `trim`, import strict à blanc sur l'état du dépôt : 0 erreur, 0 avertissement) ;
  migration 404 (`scripts/generate-gl-migration-404-zones.js --check` à jour, gardes = anciens
  énoncés exacts, sans effet en prod, idempotente ; test 3/3) ; route `revenir-fichier` (404, 409,
  journal) ; médiathèque (`clear_all` 403 au MJ, 409 si usage, journal) ; `GET /staff` et
  détachement (administrateur seul, garde sur le lien, refus sur son propre compte, journal) ; A6 (b)
  sur les quatre voies ; P4 (409 en « Tenir » démarré, transaction en jeu classique, `NULL` en
  déplacement libre) ; P13 ; A19 ; E13 serveur (huit colonnes) ; `fermerQuestionDeCase` (partie
  `live`, phase « jeu », question due, verrou d'équipe) ; aperçu des honneurs servi au seul
  `gl_admin` (ni projection, ni tablette, ni élève, ni MCP) ; `docs/API.md` à jour des nouvelles
  routes.
- **Front de jeu** : J23 (`envoyerOffre` attrape les `onBlur`, `serverOfferKey`) ; J24 (`teamId`
  rendu avec le résultat, utilisé par l'animation et le `move`) ; J25 ; J17 hors J26 (tablette :
  `question-case/fermer` rend la main dans tous les cas ; projection lit `question_case_fermee` ;
  jeu classique : `fermee: false`) ; A′ (`arrivee: true`, 409 avalés) ; aperçu monté seulement chez
  le prof ; S24 à l'écran ; M6 à l'écran ; P13 à l'écran ; zone morte temporelle (`eslint src/gl` :
  0 erreur `no-use-before-define`) ; échantillon de `src/gl/utils/**` (`glVirtualDice`,
  `glBoardHops`, `glDicePathAdvance`, `glReponseSansPerte`, `glMarkerArrivalSkip`, `glBeforePresent`,
  `glMonnaie`, `glErreurTexte`, `glOluFreeze`, `glModeSeance`, `glTeamSession`, `glOverlayQueue`,
  `glSpellCastRules`, `glGameStatus`, `glGameEditForm` ; tris en locale `fr`, dates `fr-FR`) ; forum
  côté écran (`GLForumView`).
- **Front d'administration** : `useAdminCrud` (compteur de fiche et `stale`, `createdRef` par numéro
  de fiche, `loadSeqRef`, `loadListRef`, double flush sauté par `lastSentRef`, `discard`) ;
  `QuestionEditorPanel` (Quiz ForetMap à enregistrement manuel, QCM biome et lore G&L) ;
  `useGLKingdomZoneEditor` (`quitterZone` dans les trois gestes) ; `GLSpellsEditorPanel`,
  `GLSpeciesEditorPanel` ; E24, E28, E29 ; E13 à l'écran ; `GLStaffAccountsPanel` (confirmation
  « danger », état occupé, erreur, liste rechargée) ; `GLChasseZonesEditorPanel` hors E34 ; libellé
  M13 ; les autres écrans du hook partagé (TaskFormModal, tutoriels ForetMap, journal, réglages,
  intro, aides, classes, joueurs, docs de référence ; fresque remontée par `key`).
- **Accès** : sorties de rôle tant que la ligne reste liée (rétrogradation, `is_active = 0`,
  enseignant désactivé ou privé de `teacher.access`, mot de passe changé : effet immédiat, socket
  coupée en 60 s au plus) ; isolement des produits (`verifyJwtForProduct`, sockets séparées, jetons
  MCP de 120 s hydratés) ; `middleware/requireGlAuth.js` ; `lib/auth/glHydration.js` hors A21 ; A20
  (contrôle de `exp`) ; A19 ; client socket (délai 15 / 30 / 60 s sans tempête, écouteurs retirés,
  reconnexion qui réémet les salles) ; **plusieurs processus** : la prod tourne sous Passenger avec
  une seule instance recommandée (`docs/EXPLOITATION.md:436-443`), transport en polling, aucun
  adaptateur Redis — que `revalidateGlGameRoom` reste local est cohérent ; A9 « désactivé » ;
  exclusions de `isGlPseudoOtherAccountIdentifier`.

### Non relu

`lib/gl/teamComposition.js` au-delà des gardes de statut ; `src/gl/utils/glTenirMoment.js` en entier
(652 lignes), `glSettingsForm`, `glVoyageurSounds` ; les feuilles de style ; le plateau du jeu
classique au-delà des dés et du formulaire de partie.

## 11. Lots de correction proposés

Neuf lots. **Aucun fichier de code ni de test n'est touché par deux lots** ; seuls `CHANGELOG.md`,
`docs/API.md`, `docs/reference/gl/*.md` et `docs/GL_TENIR_A_DEUX_REGLES.md` sont partagés, chacun
dans sa section. Chaque lot écrit ses tests d'abord rouges sur `main`, à partir du scénario donné
ici. Règles communes : celles du § 13.5.0 de l'audit du 01/12 (tests G&L seuls et en séquence, banc
pour un lot de moteur ou de sorts, `gl-relecteur-garde-fous` pour tout texte élève,
`gl-relecteur-science` pour tout contenu).

| Lot | Titre                                         | Effort | Constats                                | Fichiers de code                                                                                                                                                                                                                                                                                   | Migration                |
| --- | --------------------------------------------- | ------ | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| A   | Jetons staff et comptes                       | high   | A21, A22, A23, A24, A25, E33            | `lib/auth/glHydration.js`, `lib/auth/tokenEpoch.js` (au besoin), `lib/glStaffAuth.js`, `routes/gl/auth.js`, `lib/moodle/apply.js`, `lib/moodle/gameAdapter.js`, `src/gl/components/admin/GLStaffAccountsPanel.jsx`                                                                                 | (405 si `token_version`) |
| B   | Moteur : question coupée, camp, statistiques  | high   | M23, J27, M24, (S27, chapardeur : § 12) | `lib/glTour.js`, `routes/gl/games/tenir-honneurs.js`, `lib/glPlayerStats.js`, `lib/glChapardeur.js` (si tranché)                                                                                                                                                                                   | —                        |
| C   | Sorts et Marché                               | medium | S25, S28, (S26, S27 : § 12)             | `lib/glMarketPlace.js`, `lib/glSpellCast.js`, `lib/glSpellEffectsApply.js`, `lib/glSpellFenetres.js` (si S26 tranché)                                                                                                                                                                              | —                        |
| D   | Imports et administration serveur             | high   | C24, C26, C27, C28, E33 (serveur)       | `lib/glTenirImport.js`, `routes/gl/admin.js`, `lib/mediaLibraryUsage.js`, `routes/gl/chapters.js`, `lib/glChaptersImport.js`                                                                                                                                                                       | —                        |
| E   | Contenus de zone reportés (après accord)      | medium | C25                                     | migration `406`, `tests/fixtures/gl-questions-zones-p2-p4.json`, `tests/fixtures/gl-questions-reecrites-prod-p1-2026-12-01.json`, `data/gl/tenir/qcm-feedbacks-zones.json`, `tests/content/*` concerné                                                                                             | **406**                  |
| F   | Hook d'enregistrement automatique et éditeurs | high   | E31, E32, E35                           | `src/shared/hooks/useDebouncedAutoSave.js`, `src/shared/hooks/useAdminCrud.js`, `src/components/foretmap-views.jsx`, `src/gl/components/GLTutorialsView.jsx`, `src/gl/components/GLChapterMapStudio.jsx`                                                                                           | —                        |
| G   | Écrans d'administration isolés                | medium | E34, E36, E37, J28, J30                 | `src/gl/components/GLChasseZonesEditorPanel.jsx`, `src/gl/utils/glQcmEditorForm.js`, `src/gl/components/admin/GLQcmQuestionEditorPanel.jsx`, `GLSpellTenirEditor.jsx`, `src/gl/components/mj/GLGameMasterConsole.jsx`, `src/gl/utils/glGameEditForm.js`, `GLGameMasterConsoleActiveGameBanner.jsx` | —                        |
| H   | Front de jeu et temps réel                    | high   | J26, J29, A26                           | `lib/glQuestionCaseFermee.js`, `routes/gl/games/tenir.js`, `src/gl/hooks/useGLMarkerArrival.js`, `src/gl/hooks/useGlQuestionDeCase.js`, `src/gl/hooks/useGlGameJournal.js`, `src/gl/realtime/glSocketClient.js`, `lib/realtime.js`, `src/gl/hooks/useGlGameRuntime.js`                             | —                        |
| I   | Tests instables                               | medium | T5, T6, T7                              | `tests/gl-tour-phases.test.js`, `tests/gl-settings-cache.test.js`, `tests/gl-voile.test.js`, `data/gl/tenir/exemple/reglages-defaut.json`, `e2e/gl-tenir-trame-ordre-main.spec.js`, `tests/gl-players-import-class-resolution.test.js`, `e2e/fixtures/gl.fixture.js` (au besoin)                   | —                        |

Précisions par lot :

- **A** : priorité du prochain circuit. Test nouveau `tests/gl-staff-token-binding.test.js` reprenant
  les cinq scénarios de A21, A22 (durée du jeton rendu par `stop`), A23, A24 ; A25 dans
  `tests/gl-player-pseudo-other-identifier.test.js` ou un fichier neuf. Le refus de la tolérance
  historique et le sort des jetons émis avant la correction suivent le § 12. Si la variante
  `token_version` est retenue, migration 405. Mettre à jour `docs/reference/gl/roles-et-connexion.md:49-50`.
  E33 : `getBuildBrand()` à l'écran, `lib/brand.js` pour `LINK_DISABLED_OWNER_ERROR`. Le 409 de la
  route de détachement est dans `routes/gl/admin.js`, tenu par le lot D, qui y passe la marque. La
  correction de A21 ne demande pas de toucher à cette route : la revérification des sockets (60 s)
  coupe l'ancien titulaire dès que l'hydratation le refuse.
- **B** : M23 et J27 dans `lib/glTour.js` (fonctions disjointes : `loadRoundView`,
  `arriveeAuCampTx`) ; S27 n'est pas dans ce lot (`lib/glSpellEffectsApply.js` est tenu par C, qui
  appelle `arriveeAuCampTx`, déjà exportée). Banc à repasser.
- **C** : S27, s'il est tranché « oui », appelle `arriveeAuCampTx` depuis Bourrasque et Progression
  sans jouer la case. S26 attend le § 12. S28 apporte un texte élève : `gl-relecteur-garde-fous`.
  Banc à repasser.
- **D** : C24 en premier (une ligne, régression) ; test sur le patron de l'interblocage décrit au
  § 6. C26, C27 et le mode strict de C28 suivent le § 12.
- **E** : n'écrire qu'après l'accord du prof et la correction en prod ; migration conditionnée par
  l'ancien texte exact de chaque colonne ; relecture `gl-relecteur-science`. La 405 est réservée au
  lot A ; si A n'en crée pas, renuméroter.
- **F** : préfixe de commit `fix:` (hook partagé avec ForetMap) ; patrons de test de E31 (rouge sur
  le hook actuel, vert sur l'ancien) ; toute la suite UI.
- **G** : J28 sans changement de comportement côté serveur ; la confirmation du changement de
  chapitre en pause suit le § 12.
- **H** : A26 touche les hooks d'abonnement (`useGlGameRuntime.js`, `useGlGameJournal.js`, et au
  besoin `useGLSpellCast.js`, `GLProjectionView.jsx`, `GLTeamSessionView.jsx`) ; J26 et J29 dans le
  même lot pour éviter le recouvrement sur `useGlGameJournal.js`. e2e G&L à repasser.
- **I** : aucun code applicatif ; T7 se corrige dans
  `tests/gl-players-import-class-resolution.test.js`.

Migrations réservées : **405** au lot A (si `token_version`), **406** au lot E. Vérifier avant de
pousser qu'aucune PR ouverte n'a pris ces numéros (`main` s'arrête à 404 le 02/12).

## 12. À trancher

- [ ] **A21 — Tolérance historique des lignes staff sans lien.** Le détachement la recrée
      artificiellement.
  - A. La supprimer : une ligne sans lien ne vaut plus aucune session (toute connexion la rattache
    depuis CDG-12, coût probable nul).
  - B. La garder, et ne fermer que le cas « lien changé » par le claim `staffUserId`.
  - **Recommandation : A**, avec A21.
- [ ] **A21 — Jetons émis avant la correction** (sans `staffUserId`).
  - A. Les accepter si la ligne est liée et l'époque concorde (borné par la durée du jeton, 90 min
    par défaut).
  - B. Les refuser : reconnexion forcée de tout le staff le jour du déploiement.
  - **Recommandation : A**, puisque le refus des lignes sans lien ferme déjà le cas du détachement.
- [ ] **A23 — Rôle d'une ligne détachée reprise par un administrateur ForetMap.** Le résultat dépend
      de ce qu'il tape : par e-mail, la ligne garde son rôle (`resolveGlAdminByLoginKeys`) ; par pseudo,
      Google ou MCP, elle est promue `admin` (`ensureGlAdminRecord`). La doc
      (`roles-et-connexion.md:47-48`) promet « avec son rôle ».
  - A. Garder le rôle d'une ligne existante ; ne poser `admin` qu'à la création.
  - B. Promouvoir dans tous les cas (un administrateur ForetMap est toujours Admin du jeu).
  - **Recommandation : A.**
- [ ] **S26 — Quelle séance compte un sort lancé en veillée pour les limites « par séance » ?**
  - A. La séance suivante, comme le Mentorat (`seanceCourante`) : cohérent avec S4.
  - B. La séance de la veillée (comportement actuel) : une équipe qui garde son sort pour la veillée
    en lance deux dans la séance suivante.
  - **Recommandation : A**, sans réglage nouveau.
- [ ] **S27 — Un sort qui pose une équipe au camp vaut-il arrivée, comme le vent (M6) ?**
  - A. Oui pour l'arrivée seule (Avant-garde, « un seul dé » effacé, évènement `arrivee_camp`),
    sans jouer la case (le catalogue dit « sans effets de case »).
  - B. Non : seul un jet ou le vent font arriver ; l'équipe poussée au camp n'a pas l'Avant-garde.
  - **Recommandation : A.**
- [ ] **Chapardeur et nid face aux absents** (`lib/glChapardeur.js:39-51`, `:95-117`). La gemme est
      prise au plus riche de la partie, absents du tour et élèves en Retrait compris ; le nid revient au
      moins riche de l'équipe découvreuse, absents compris, sans `reserveTeamId`. Les règles (§ 3) disent
      qu'un absent ne verse pas au pot et que le gain d'une page tenue ne va qu'aux présents.
  - A. Ne rien changer.
  - B. Exclure les absents du tour à la prise et à la rendue (Retrait gardé), et passer
    `reserveTeamId` à la rendue (réserve de la caravane).
  - **Recommandation : B**, à décider avant de rallumer le réglage (coupé en prod) pour le plateau 2.
- [ ] **S24 — Le don partiel livre toujours le chiffre au donneur, par son propre solde.** Le donneur
      voit sa bourse baisser de ce qui est passé (`tests/gl-market-place.test.js:209-215` le fige : 5
      gemmes, don de 3, solde à 4 → receveur à 7 sur 8). Avec la ligne de journal qui garde le chiffre,
      la réponse sans chiffre ne cache rien.
  - A. Accepter, et le dire dans la doc de référence.
  - B. Don « tout ou rien » avec refus générique (reste un sondage par paliers, coûteux).
  - C. Surplus versé à la réserve de l'équipe du donneur (le solde du donneur ne dit plus rien).
  - **Recommandation : A**, puisque le prof a choisi de garder le chiffre au journal ; B si la
    confidentialité du solde redevient l'objectif.
- [ ] **E31 — Que fait le hook d'une saisie en attente quand on quitte une fiche ?**
  - A. L'envoyer seulement pour les écrans qui le demandent (`useAdminCrud`, zones du royaume).
  - B. La jeter partout (retour de la perte E25).
  - C. Corriger chaque écran (plante, tutoriels, studio) et garder l'envoi partout.
  - **Recommandation : A, plus C** pour les trois écrans.
- [ ] **E36 — Adresse de photo de QCM.**
  - A. Enregistrer `photo_url` seulement à la sortie du champ (ou seulement une adresse valide).
  - B. Garder les huit métadonnées d'origine et les rendre au retour à l'adresse d'origine.
  - C. Accepter la perte.
  - **Recommandation : A.**
- [ ] **C27 — Portée de « Revenir au contour du fichier ».**
  - A. Géométrie seule (polygone, centre, rang, `geometrie_prete`, marque) : conforme au libellé et
    à la doc ; le bouton ne peut plus échouer pour une raison étrangère ni écraser un indice corrigé
    en prod.
  - B. Zone entière reprise du fichier : corriger la doc et le message, renvoyer les `details`.
  - **Recommandation : A.**
- [ ] **C26 — Supprimer un repère occupé d'un chapitre en jeu.**
  - A. Refus 409 si une équipe d'une partie non terminée occupe le repère.
  - B. Avertissement et confirmation dans le studio.
  - C. Journal seul.
  - **Recommandation : A** (création et déplacement de repères restent possibles).
- [ ] **C25 — Contenus de prod scientifiquement faux.** Corriger en prod GQCM9305 et QCM0182 (puis
      QCM0195, QCM0037, QCM0009, QCM0364), et reporter par migration conditionnée.
  - A. Corriger les six, avec l'accord du prof sur chaque texte.
  - B. Seulement GQCM9305 et QCM0182 (faux), le reste en relecture de contenu ultérieure.
  - **Recommandation : A.** Garder le périmètre de 36 questions de la 404 (sans effet en prod, dépôt
    plus proche de la prod).
- [ ] **P4 — Changer de chapitre en pause (jeu classique) sans confirmation.** Le sélecteur
      s'enregistre seul 800 ms après le choix, et le serveur replace aussitôt toutes les équipes (case
      départ, ou plus aucune position en déplacement libre) ; revenir au chapitre précédent ne rend pas
      les positions.
  - A. Confirmation avant l'envoi en pause (« Les équipes repartiront de la case départ » ou
    « n'auront plus de position »).
  - B. Sortir le chapitre de l'enregistrement automatique (bouton dédié).
  - C. Laisser ainsi, avec le texte corrigé (J30).
  - **Recommandation : A**, avec J28.
- [ ] **Plateau du prof (A′) et arrivée en suspens de Relance.** `markers.js` n'accorde l'exception
      `enSuspensIci` qu'aux élèves et aux tablettes : avec `arrivee: true`, le prof reçoit un 409 et la
      question ne s'ouvre plus seule quand Relance est possible (effet plutôt sain : avant #826, la
      présentation automatique gardait le jet d'office). Après « Garder ce jet », rien ne la rouvre ; le
      prof passe par la carte du moment. Relance est éteinte par défaut.
  - A. Ne rien changer, et le dire dans `guide-du-mj.md`.
  - B. Rouvrir la question chez le prof après « Garder ce jet ».
  - **Recommandation : A.**
