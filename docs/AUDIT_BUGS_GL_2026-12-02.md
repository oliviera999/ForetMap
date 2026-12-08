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

> **État au 3 décembre 2026.** Les onze lots du § 13.5 ont été fusionnés le 1er décembre par la PR
> #840 (lots #829 à #839). Chaque constat corrigé porte la mention « traité (#840) » ou « traité en
> partie (#840) », avec le renvoi au constat de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md) qui
> en décrit le reste. Les trois points du § 12 sans numéro sont traités : chapardeur et nid (absents
> exclus, `reserveTeamId` ; nid laissé en place, suite M26 du 03/12), plateau du prof et Relance
> (doc), S24 (doc). Les points 2, 3 et 4 du § 13.4 portent une mise à jour. Le texte d'origine des
> constats n'est pas modifié.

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
  ne peut la présenter** — _traité (#840)_ (mineur, rejoué ; correction incomplète du lot B).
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
- **M24 — M22 : la conversion cœurs → gemmes est comptée comme des gemmes gagnées** — _traité (#840)_ (mineur, rejoué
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

- **S25 — S19 : un échange déjà figé par « J'accepte » inverse les deux annonces** — _traité en partie (#840) : une reprise dont le pré-remplissage échoue pour une autre raison, ou qui laisse une part non couverte, garde encore les termes de l'annonce précédente, S29 et S30 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_ (mineur, rejoué ;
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
- **S26 — S4 × limite « 1 par séance » : deux sorts de la même limite dans la même séance** — _inchangé par décision du prof, figé par un test (#840)_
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
- **S27 — Bourrasque ou Progression qui pose une équipe au camp : aucune arrivée** — _traité (#840) ; une case qui avance une équipe jusqu'au camp ne vaut pas arrivée, M25 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_ (mineur, rejoué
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
- **S28 — Relais refusé au camp : le message dit faux** — _traité (#840)_ (mineur, lu ; lot D, S3 et point 4 du
  § 13.4). `lib/glSpellCast.js:274`, levé par `lib/glSpellEffectsApply.js:54` et `:74` : le lanceur
  au camp reçoit « Aucune équipe derrière vous : rien n'est dépensé. », alors que toutes les équipes
  sont derrière lui. Atteignable par une liste de sorts chargée avant l'arrivée, ou par l'assistant
  du prof (`GLSpellCastWizard`, qui liste tous les sorts du chapitre). Correction : code propre
  (`SPELL_DEPUIS_CAMP`) et texte vrai, relu par `gl-relecteur-garde-fous`. Même travers que S23.

S24 (don partiel) : le donneur voit sa bourse baisser exactement de ce qui est passé, et en déduit
toujours le solde du receveur ; avec la ligne de journal publique qui garde le chiffre (choix du
prof), la réponse sans chiffre ne cache rien. Ce n'est pas un défaut de #826 : porté au § 12.

## 5. Front de jeu

- **J26 — « Fermer » sur le plateau du prof referme la question que la tablette vient de présenter** — _traité (#840) ; présentation laissée par un écran disparu, à trancher au § 12 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_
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
- **J27 — Aperçu des honneurs : une Avant-garde gagnée par le vent est datée d'un tour trop tôt** — _traité (#840)_
  (mineur, rejoué ; recouvrement B (M6) × M (aperçu)).
  `routes/gl/games/tenir-honneurs.js:87-106` (`tourDeLaPremiereArrivee` prend le dernier
  `tour_ouvert` dont l'id précède `arrivee_camp`) ; dans `ouvrirTourTx`, `arrivee_camp` est écrit
  (`lib/glTour.js:424-430`) avant le `tour_ouvert` du nouveau tour (`:481`). Le vent qui pose Gnomes A
  au camp à l'ouverture du tour 2 donne « Avant-garde : Gnomes A (arrivée au tour 1) ». Correction :
  `arriveeAuCampTx` écrit `roundNumber` dans le payload, que l'aperçu lit.
- **J28 — Reste de #826 instruit : `GLGameMasterConsole.jsx:273` sans `{ tenir }`** — _traité (#840)_ (mineur ; lu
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
- **J29 — Journal de partie : une réponse tardive écrase la vue filtrée** — _traité (#840)_ (mineur, rejoué ; zone
  non relue). `src/gl/hooks/useGlGameJournal.js:18-36` : `reload` n'a ni numéro d'ordre ni
  annulation. Le prof filtre sur l'équipe 5 ; la requête « toutes équipes » partie avant répond
  après : la vue « équipe 5 » montre toutes les équipes. Même mécanisme au changement de partie.
  Pas de fuite (le serveur expurge selon le lecteur). Correction : compteur de requêtes (ref).
- **J30 — Bannière du MJ : l'aide sur le changement de chapitre en pause est fausse en déplacement
  libre** — _traité (#840)_ (mineur, lu ; lot N, P4, point 7 du § 13.4).
  `src/gl/components/mj/GLGameMasterConsoleActiveGameBanner.jsx:419-423` dit toujours « replace les
  équipes sur la case départ du nouveau plateau » ; en déplacement libre (mode par défaut du jeu
  classique), les positions passent à `NULL` (`lib/glTeamPlacement.js`) et les pions disparaissent.
  `guide-du-mj.md:53` dit juste. Correction : texte selon `boardMovementMode` (voir aussi le § 12).

## 6. Contenus, imports, administration (serveur)

### C24 — Import des sorts : un interblocage est avalé, les sorts réglés à l'écran sont réécrits — Rejoué — Traité (#840) ; effet de bord : une erreur relancée arrête toute la synchronisation, C32 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)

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

### C25 — Contenus reportés par la migration 404 : erreurs scientifiques présentes dans le dépôt — Lu — Traité (#840) ; contenus voisins à reprendre, C35 à C37 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)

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
  départ** — _traité (#840) ; chemin d'un chapitre modifié en jeu, C29 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_ (mineur, lu ; zone non relue, fin de `routes/gl/chapters.js`).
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
  étrangères au contour** — _traité (#840) ; code de refus retrouvé par motifs de texte, C33 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_ (mineur, lu ; lot G, C22).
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
- **C28 — « Tout effacer » de la médiathèque : le contrôle d'usage laisse passer en cas d'erreur** — _traité (#840) ; image de chimère non comptée, C34 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_
  (mineur, signalé ; lot G, C23). `routes/gl/admin.js:1461-1478` ; `lib/mediaLibraryUsage.js:497-511`
  (`catch (_) {}` sur chaque table). Une table d'usage illisible est ignorée : le contrôle peut
  conclure qu'aucun média n'est utilisé et laisser partir `clear_all`. En pratique, la convention
  « fonds de plateau et récit » protège presque toujours (§ 13.4, point 13 du 01/12). Non rejoué :
  un `clear_all` qui aboutit viderait le vrai dossier. Correction : pour `clear_all`, mode strict qui
  fait remonter l'erreur, puis 503.

## 7. Front d'administration

### E31 — Hook d'enregistrement automatique : une saisie en file d'une fiche quittée part avec l'ancien `onSave` — Rejoué — Traité (#840)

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
  nouvelle** — _traité (#840) avec l'option ; sans elle, un échec jette la file de la fiche suivante, E41 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_ (mineur, rejoué ; E25 incomplet). `useDebouncedAutoSave.js:196-198`
  (`queuedSnapshotRef.current = snapshot`), `:322-324`. PUT de T1 en vol, frappe dans T1, ouverture
  de T2, frappe dans T2 et 800 ms : l'instantané de T2 remplace celui de T1, jamais envoyé (il faut
  que le PUT de T1 dure plus que le GET de T2 plus 800 ms). Rejeu (`useAdminCrud`) : écritures
  `['PUT /T1 Un A', 'PUT /T2 Deux C']`, sans `PUT /T1 Un AB`. Correction : une place par époque.
- **E33 — « ForetMap » écrit en dur dans le nouvel écran « Comptes maître du jeu »** — _traité (#840)_ (mineur, lu ;
  lot G). `src/gl/components/admin/GLStaffAccountsPanel.jsx:9`, `:10`, `:12`, `:43`, `:52`, `:65`,
  `:87` (libellé du bouton compris) ; côté serveur, `LINK_DISABLED_OWNER_ERROR`
  (`lib/glStaffAuth.js:30-31`) et le 409 « aucun compte ForetMap » de la route de détachement.
  Contraire à la règle de marque, que le lot I appliquait au même moment à l'écran d'import.
- **E34 — « Revenir au contour du fichier » efface un tracé sans confirmation** — _traité (#840) ; bouton de confirmation libellé « Supprimer », E40 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_ (mineur, lu ; lot G,
  C22). `src/gl/components/GLChasseZonesEditorPanel.jsx:102-115`, `:244-253` : un clic jette un
  contour tracé à la main (10 à 20 sommets), sans confirmation ni message de réussite, alors que le
  modèle demandé (sorts, `GLSpellTenirEditor.jsx:137-145`) confirme en « danger ».
- **E35 — Tutoriels G&L : ouvrir B pendant la création de A écrit le contenu de B dans A** — _traité (#840) ; même famille dans le studio de carte, E39 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_
  (important, rejoué ; **antérieur à #826**, éditeur branché sur le hook partagé).
  `src/gl/components/GLTutorialsView.jsx:111` : le `setDraft((d) => ({ ...d, id, slug }))` de la
  réponse s'applique au brouillon courant, qui est B. L'enregistrement suivant envoie
  `PUT /api/gl/tutorials/42` (A) avec le titre de B ; A est écrasé, et la suite des frappes de B va
  dans A. Rouge sur l'ancien hook comme sur l'actuel. Correction : ne poser l'id que si la séance
  d'édition est inchangée (ref).
- **E36 — Photo de QCM : une adresse retouchée puis remise perd six métadonnées sans le dire** — _traité en partie (#840) : l'adresse en cours de saisie s'efface à la création de la question, E38 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_
  (mineur, lu ; lot I, E13). `src/gl/utils/glQcmEditorForm.js:136-142` ; `lib/glQcmCrud.js:224-230`.
  Une adresse intermédiaire enregistrée (champ vidé, pause de plus de 800 ms) fait vider
  `photo_url_hd`, `photo_description_url`, `photo_filename`, `photo_licence_url`, `photo_sujet`,
  `photo_method`. L'adresse d'origine recollée, l'éditeur rend crédit et licence et retire l'avis :
  le retour paraît complet, les six champs sont perdus. Correction : à trancher (§ 12).
- **E37 — Grimoire : des réglages non enregistrés sont perdus sans avertissement** — _traité (#840) ; libellé du bouton, E40 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_ (mineur, lu ; zone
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

### A21 — Jeton staff : après « Détacher » ou une reprise, un ancien jeton revit et agit sous la ligne du repreneur — Rejoué — Traité (#840) ; socket non coupée si la passe de 60 s tourne au détachement, A27 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)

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

### A22 — Prise de contrôle puis « Quitter » : un jeton staff neuf, de pleine durée — Rejoué — Traité (#840)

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
  l'ancien jeton MJ avec elle** — _traité (#840)_ (mineur, rejoué ; lot G × A9). `lib/glStaffAuth.js:365-395`,
  `ensureGlAdminRecord` (`:153-157`, `ownsRow` vrai pour une ligne sans lien → rôle `admin`) ; rôle
  relu en base (`glHydration.js:90-96`). Ligne `mj`, ancien jeton 403 sur `/admin/staff` ; ancien
  compte désactivé, ligne détachée, un administrateur ForetMap qui reçoit l'adresse se connecte par
  son pseudo : la ligne passe `admin`, l'ancien jeton MJ reçoit 200 sur `/admin/staff`. A21 ferme
  l'ancien jeton ; la promotion de la ligne est au § 12.
- **A24 — « Changer mon mot de passe » refait le lien d'une ligne détachée, même vers un compte
  désactivé** — _traité (#840)_ (mineur, rejoué ; lot G). `routes/gl/auth.js:1286-1345` (repli par e-mail
  `:1310-1318`, réécriture du lien `:1332`). Titulaire désactivé, ligne détachée : avec son ancien
  jeton (A21) et son mot de passe, `POST /staff/change-password` répond 200 ; le lien est réécrit
  vers lui sans ligne d'audit, le mot de passe d'un compte ForetMap **désactivé** est changé, et le
  recours est annulé (le repreneur retombe sur le refus « désactivé »). Correction : sur une ligne
  sans lien, 403 ; exiger un enseignant actif ; le lien ne se refait que par la connexion.
- **A25 — Reste de #826 instruit : Moodle sans `ownUserId`, un pseudo de jeu peut prendre
  l'identifiant d'un autre compte** — _traité (#840)_ (mineur ; rejoué pour le mécanisme, signalé pour la fréquence ;
  lot G, A6 (b)). `lib/moodle/apply.js:358-361` ; `lib/moodle/gameAdapter.js:77-108` (`:79-85`).
  Pas de suffixe en boucle ni de renommage (`uniquePlayerPseudo` n'est appelé qu'à la création).
  Le trou : un compte élève rapproché **sans pseudo** a pour base `prenom.nom` ; le repli cherche le
  « compte propre » par `LOWER(pseudo) = base`, trouve **l'autre** compte qui porte ce pseudo et
  l'exclut. Un professeur au pseudo `jean.dupont`, l'élève Jean Dupont rapproché par Moodle reçoit
  le pseudo de jeu `jean.dupont` : le même identifiant ouvre deux comptes. Rejeu : rendu
  `jean.dupont` (attendu `jean.dupont-2`). Correction : `{ ownUserId: userId }` depuis
  `applyPlayerEnsure`, et retrait du repli par pseudo.
- **A26 — A18 incomplet : le retour en salle se fait sans relecture ni message** — _traité en partie (#840) : un abonné arrivé pendant un refus n'est pas prévenu, J31 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_ (mineur, lu ;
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

- **T5 — Reste de #826 instruit : `tests/gl-tour-phases.test.js` dépend de l'ordre des fichiers** — _traité (#840) ; `tests/gl-voile.test.js` laisse encore deux rangs de zone, T11 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_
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
  A17** — _traité (#840) ; instabilité restante (tablette qui ne se relit pas à son entrée dans la salle), T10 et J32 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)_ (rejoué, base neuve).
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
  a tourné, à cause d'une classe « de démonstration » laissée par un test backend** — _traité (#840)_ (rejoué).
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

- [x] **Décidé le 01/12/2026 : B** (tolérance gardée, seul le cas « lien changé » est fermé par le
      claim `staffUserId` ; après un détachement, l'ancien jeton est refusé).
      **A21 — Tolérance historique des lignes staff sans lien.** Le détachement la recrée
      artificiellement.
  - A. La supprimer : une ligne sans lien ne vaut plus aucune session (toute connexion la rattache
    depuis CDG-12, coût probable nul).
  - B. La garder, et ne fermer que le cas « lien changé » par le claim `staffUserId`.
  - **Recommandation : A**, avec A21.
- [x] **Décidé le 01/12/2026 : A** (acceptés si la ligne est liée et que l'époque concorde ; jeton
      ancien sur une ligne sans lien : § 13.4, point 1). **A21 — Jetons émis avant la correction**
      (sans `staffUserId`).
  - A. Les accepter si la ligne est liée et l'époque concorde (borné par la durée du jeton, 90 min
    par défaut).
  - B. Les refuser : reconnexion forcée de tout le staff le jour du déploiement.
  - **Recommandation : A**, puisque le refus des lignes sans lien ferme déjà le cas du détachement.
- [x] **Décidé le 01/12/2026 : A** (une ligne existante garde son rôle ; `admin` seulement à la
      création). **A23 — Rôle d'une ligne détachée reprise par un administrateur ForetMap.** Le
      résultat dépend de ce qu'il tape : par e-mail, la ligne garde son rôle (`resolveGlAdminByLoginKeys`) ; par pseudo,
      Google ou MCP, elle est promue `admin` (`ensureGlAdminRecord`). La doc
      (`roles-et-connexion.md:47-48`) promet « avec son rôle ».
  - A. Garder le rôle d'une ligne existante ; ne poser `admin` qu'à la création.
  - B. Promouvoir dans tous les cas (un administrateur ForetMap est toujours Admin du jeu).
  - **Recommandation : A.**
- [x] **Décidé le 01/12/2026 : B, inchangé** (la séance de la veillée).
      **S26 — Quelle séance compte un sort lancé en veillée pour les limites « par séance » ?**
  - A. La séance suivante, comme le Mentorat (`seanceCourante`) : cohérent avec S4.
  - B. La séance de la veillée (comportement actuel) : une équipe qui garde son sort pour la veillée
    en lance deux dans la séance suivante.
  - **Recommandation : A**, sans réglage nouveau.
- [x] **Décidé le 01/12/2026 : A** (arrivée : Avant-garde, « un seul dé » effacé, `arrivee_camp` ;
      la case ne se joue pas). **S27 — Un sort qui pose une équipe au camp vaut-il arrivée, comme le
      vent (M6) ?**
  - A. Oui pour l'arrivée seule (Avant-garde, « un seul dé » effacé, évènement `arrivee_camp`),
    sans jouer la case (le catalogue dit « sans effets de case »).
  - B. Non : seul un jet ou le vent font arriver ; l'équipe poussée au camp n'a pas l'Avant-garde.
  - **Recommandation : A.**
- [x] **Décidé le 01/12/2026 : B** (absents exclus à la prise et à la rendue, Retrait compté ;
      `reserveTeamId` à la rendue ; sans bénéficiaire, réserve de la caravane).
      **Chapardeur et nid face aux absents** (`lib/glChapardeur.js:39-51`, `:95-117`). La gemme est
      prise au plus riche de la partie, absents du tour et élèves en Retrait compris ; le nid revient au
      moins riche de l'équipe découvreuse, absents compris, sans `reserveTeamId`. Les règles (§ 3) disent
      qu'un absent ne verse pas au pot et que le gain d'une page tenue ne va qu'aux présents.
  - A. Ne rien changer.
  - B. Exclure les absents du tour à la prise et à la rendue (Retrait gardé), et passer
    `reserveTeamId` à la rendue (réserve de la caravane).
  - **Recommandation : B**, à décider avant de rallumer le réglage (coupé en prod) pour le plateau 2.
- [x] **Décidé le 01/12/2026 : A** (accepté, écrit dans la doc de référence du Marché, aucun code).
      **S24 — Le don partiel livre toujours le chiffre au donneur, par son propre solde.** Le donneur
      voit sa bourse baisser de ce qui est passé (`tests/gl-market-place.test.js:209-215` le fige : 5
      gemmes, don de 3, solde à 4 → receveur à 7 sur 8). Avec la ligne de journal qui garde le chiffre,
      la réponse sans chiffre ne cache rien.
  - A. Accepter, et le dire dans la doc de référence.
  - B. Don « tout ou rien » avec refus générique (reste un sondage par paliers, coûteux).
  - C. Surplus versé à la réserve de l'équipe du donneur (le solde du donneur ne dit plus rien).
  - **Recommandation : A**, puisque le prof a choisi de garder le chiffre au journal ; B si la
    confidentialité du solde redevient l'objectif.
- [x] **Décidé le 01/12/2026 : A + C** (envoi seulement pour `useAdminCrud` et les zones du
      royaume ; les trois écrans fautifs corrigés).
      **E31 — Que fait le hook d'une saisie en attente quand on quitte une fiche ?**
  - A. L'envoyer seulement pour les écrans qui le demandent (`useAdminCrud`, zones du royaume).
  - B. La jeter partout (retour de la perte E25).
  - C. Corriger chaque écran (plante, tutoriels, studio) et garder l'envoi partout.
  - **Recommandation : A, plus C** pour les trois écrans.
- [x] **Décidé le 01/12/2026 : A** (enregistrée à la sortie du champ, seulement si valide).
      **E36 — Adresse de photo de QCM.**
  - A. Enregistrer `photo_url` seulement à la sortie du champ (ou seulement une adresse valide).
  - B. Garder les huit métadonnées d'origine et les rendre au retour à l'adresse d'origine.
  - C. Accepter la perte.
  - **Recommandation : A.**
- [x] **Décidé le 01/12/2026 : A** (géométrie seule : polygone, centre, rang, `geometrie_prete`,
      marque). **C27 — Portée de « Revenir au contour du fichier ».**
  - A. Géométrie seule (polygone, centre, rang, `geometrie_prete`, marque) : conforme au libellé et
    à la doc ; le bouton ne peut plus échouer pour une raison étrangère ni écraser un indice corrigé
    en prod.
  - B. Zone entière reprise du fichier : corriger la doc et le message, renvoyer les `details`.
  - **Recommandation : A.**
- [x] **Décidé le 01/12/2026 : B** (avertissement et confirmation dans le studio, pas de refus,
      suppression journalisée). **C26 — Supprimer un repère occupé d'un chapitre en jeu.**
  - A. Refus 409 si une équipe d'une partie non terminée occupe le repère.
  - B. Avertissement et confirmation dans le studio.
  - C. Journal seul.
  - **Recommandation : A** (création et déplacement de repères restent possibles).
- [x] **Décidé le 01/12/2026 : A, fait en prod** par l'orchestratrice (8 retours, 2 énoncés,
      § 13.6) ; report dans le dépôt par la migration 405 (lot J).
      **C25 — Contenus de prod scientifiquement faux.** Corriger en prod GQCM9305 et QCM0182 (puis
      QCM0195, QCM0037, QCM0009, QCM0364), et reporter par migration conditionnée.
  - A. Corriger les six, avec l'accord du prof sur chaque texte.
  - B. Seulement GQCM9305 et QCM0182 (faux), le reste en relecture de contenu ultérieure.
  - **Recommandation : A.** Garder le périmètre de 36 questions de la 404 (sans effet en prod, dépôt
    plus proche de la prod).
- [x] **Décidé le 01/12/2026 : A** (confirmation avant l'envoi, message selon le mode).
      **P4 — Changer de chapitre en pause (jeu classique) sans confirmation.** Le sélecteur
      s'enregistre seul 800 ms après le choix, et le serveur replace aussitôt toutes les équipes (case
      départ, ou plus aucune position en déplacement libre) ; revenir au chapitre précédent ne rend pas
      les positions.
  - A. Confirmation avant l'envoi en pause (« Les équipes repartiront de la case départ » ou
    « n'auront plus de position »).
  - B. Sortir le chapitre de l'enregistrement automatique (bouton dédié).
  - C. Laisser ainsi, avec le texte corrigé (J30).
  - **Recommandation : A**, avec J28.
- [x] **Décidé le 01/12/2026 : A** (aucun code ; expliqué dans `guide-du-mj.md`).
      **Plateau du prof (A′) et arrivée en suspens de Relance.** `markers.js` n'accorde l'exception
      `enSuspensIci` qu'aux élèves et aux tablettes : avec `arrivee: true`, le prof reçoit un 409 et la
      question ne s'ouvre plus seule quand Relance est possible (effet plutôt sain : avant #826, la
      présentation automatique gardait le jet d'office). Après « Garder ce jet », rien ne la rouvre ; le
      prof passe par la carte du moment. Relance est éteinte par défaut.
  - A. Ne rien changer, et le dire dans `guide-du-mj.md`.
  - B. Rouvrir la question chez le prof après « Garder ce jet ».
  - **Recommandation : A.**

## 13. Revue avant correction (1er décembre 2026)

Revue faite sur `main` en v1.271.4 (`0d4b924`). Le code applicatif, les tests et les migrations y
sont identiques à `6dc29ca` : seuls les docs d'audit et `package*.json` ont changé. Tous les numéros
de ligne des §§ 1 à 12 ont été revérifiés et restent justes, sauf `glGameplayRules.js:57`, devenu
`:58`. Les §§ 1 à 12 ne sont pas réécrits : ce paragraphe dit ce qui en reste vrai, ce qui est à
corriger et comment, après les décisions du prof du 1er décembre 2026.

### 13.1 Méthode

Six relectures, une par domaine, chacune sur sa base locale (`foretmap_test_r1` à `_r6`) : accès et
comptes ; moteur du tour ; sorts et Marché ; imports et administration serveur ; front
d'administration ; front de jeu, temps réel et tests. Chacune a relu le chemin complet de ses
constats, puis les a rejoués quand c'était possible :

- **backend** : test `node:test` + supertest jetable, lancé seul et en séquence
  (`--test-concurrency=1`) ; les jetons staff obtenus par la vraie route de connexion ;
- **front** : test Vitest jetable, contre le hook actuel et contre l'ancien (copie de `a5960bd^1`
  substituée par `vi.mock`) pour E31, E32 et E35 ;
- **C24** : interblocage simulé (`ER_LOCK_DEADLOCK` levé sur la première lecture `FOR UPDATE`),
  rouge sur `main`, vert avec le correctif chargé en mémoire ;
- **C28** : appel direct de la fonction d'usage avec des tables illisibles ; aucun `clear_all` réel ;
- **C25** : les dix `UPDATE` appliqués en prod ont été rejoués, dans une transaction annulée, sur la
  base du banc `foretmap_sim` (construite depuis le dépôt, cliché du 07/11 et migrations) : chacun
  prend exactement une ligne, un second passage n'en prend aucune.

Les tests jetables et les bases de relecture ont été supprimés ; rien n'a été commité hors de ce
document, du § 12 et du `CHANGELOG.md`. Aucune écriture ni lecture en production, aucun appel au
connecteur `foretmap`.

Légende : **R** = rejoué par un test jetable rouge sur `main` ; **L** = lu de bout en bout ; le lot
renvoie au § 13.5.

### 13.2 Statut de chaque constat

**Bilan : 35 points revus**, les 32 constats numérotés de cet audit et trois points du § 12 sans
numéro (chapardeur et nid, plateau du prof et Relance, don partiel S24).

| Statut                   | Nombre | Constats                                                                                                                                                               |
| ------------------------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **confirmé, à corriger** | 32     | les 32 constats numérotés sauf S26, plus le chapardeur et le nid ; C25 est déjà corrigé en prod (01/12), seul le report dans le dépôt reste à faire                    |
| **confirmé, inchangé**   | 3      | S26 (décision : inchangé, un test le figera), S24 et plateau du prof + Relance (décision : aucun code, doc de référence seulement) ; comportement exact tel que décrit |
| faux positif             | 0      | (en partie : le scénario « question passée inactive » de C27 ne déclenche rien, les vrais déclencheurs sont listés)                                                    |
| déjà corrigé             | 0      | C25 est corrigé en prod, pas dans le dépôt                                                                                                                             |

Des 32 constats à corriger, 26 sont rejoués rouges et 6 sont lus (E33, E34, E37, T6, une partie de
A26 et C25, dont les gardes sont rejouées). **Corrections partielles de #826**, toutes confirmées :
M13 → M23, M22 → M24, S19 → S25, S22 → C24, C22 → C27 et E34, C23 → C28, E13 → E36, E25 → E32,
J17 → J26, aperçu → J27, A6 (b) → A25, A9 → A21, A23, A24, A18 → A26. **Régressions de #826**,
confirmées : E31, C24, S25.

**Défauts nouveaux trouvés par la revue**, rattachés au lot du constat voisin :

- **A24 bis** : `PATCH /api/gl/auth/me/profile`, branche staff (`routes/gl/auth.js:1205-1226`,
  écriture du lien `:1262-1266`), refait le lien d'une ligne détachée par le même repli par e-mail
  (rejoué : 200, lien refait, nouveau jeton, aucun audit). Lot A.
- **A22 bis** : le `SELECT` de l'acteur dans `impersonate/stop` (`routes/gl/auth.js:1024-1030`) ne
  lit pas `foretmap_user_id` : avec la correction d'A21, le jeton rendu serait refusé. Lot A.
- **Bourrasque sur une équipe déjà au camp** : acceptée et payée sans aucun déplacement, et comptée
  comme une aide pour les Compagnons (rejoué). Lot C (garde) ; refus à trancher (§ 13.4).
- **Texte de `TRADE_FROZEN` trompeur** (`lib/glMarket.js:105-108`) : « décoche « J'accepte » pour
  les modifier », alors que décocher ne dégèle rien quand c'est l'autre qui a coché (rejoué). Lot C.
- **C26 bis** : `POST /admin/:id/markers` relit par `ORDER BY id DESC LIMIT 1`
  (`routes/gl/chapters.js:646-650`) ; 12 créations parallèles : 10 réponses sur 12 portent le repère
  d'un autre appel (rejoué). Un `DELETE` de repère inconnu rend 200. Lot E.
- **Médiathèque, sources d'usage manquantes** (`lib/mediaLibraryUsage.js:191-277`) :
  `gl_kingdom_zones.music_url`, `music_urls_json` et `gl_chapter_markers.icon_url` ne sont pas lues ;
  un média référencé là seulement passe pour inutilisé (lu, antérieur à #826). Lot D.
- **`loadZonesDessineesEcran`** (`lib/glTenirImport.js:654-663`) : même `catch` large que C24 ; une
  erreur passagère ferait écraser les contours tracés à l'écran (lu). Lot D.
- **N2, console du MJ** : `persistGameEdits` remplace le formulaire de partie par la réponse
  (`src/gl/components/GLGameMasterConsole.jsx:278-279`, clé `:220-227`) ; un chapitre choisi
  pendant l'envoi du nom est perdu (rejoué, antérieur à #826). Lot H, avec P4.
- **N3** : « Effacer » une zone de chasse efface un tracé sans confirmation
  (`GLChasseZonesEditorPanel.jsx:87-99`, `:233-242`, lu). Lot G.
- **J26 symétrique** : la tablette qui ferme referme la présentation plus récente du prof
  (« Autre question », rejoué). **J29 (b)** : un rechargement différé par un évènement temps réel,
  armé avant le changement de filtre, part après avec l'ancien filtre (rejoué) : un compteur seul ne
  suffit pas. **A26** : la salle de **classe** a le même défaut (`useGLMarketTrade.js:96`), et la
  partie reste marquée « refusée » après un réabonnement accepté en silence. Lot I.
- **T5, piège** : aligner seul `data/gl/tenir/exemple/reglages-defaut.json` sur E1 fait rougir la
  suite complète, que ce fichier fait passer aujourd'hui. Lot K, dans le même commit.
- **Doc périmée** : `docs/reference/gl/roles-et-connexion.md:49-50` (« une semaine au plus » : 90
  min par défaut, `security.jwt_ttl_base_seconds`, et G&L ne renouvelle jamais un jeton) et
  `:77-79` (le direct est revérifié toutes les 60 s) ; `docs/reference/gl/economie-marche-sorts.md:61`
  (« le donneur n'apprend jamais combien le receveur possède », faux, S24) ; commentaire
  `lib/realtime.js:414` (« un jeton GL vaut 24 h »).
- **Chemins faux au § 11** (lot G) : la console est `src/gl/components/GLGameMasterConsole.jsx` (pas
  `mj/`), l'éditeur de sort est `src/gl/components/admin/GLSpellTenirEditor.jsx`, E37 demande aussi
  `src/gl/components/admin/GLSpellsEditorPanel.jsx` ; le lot F doit toucher aussi
  `src/gl/hooks/useGLKingdomZoneEditor.js`.

Hors lots (signalés) : `rang_case` des zones de chasse jamais recalculé après la création, la
suppression ou la resynchronisation d'un repère (`lib/glTenirImport.js:248`, lu par
`lib/glEscalier.js:223-274`) ; `gl_game_defis_case.marker_id` orphelin après la suppression d'un
repère ; côté ForetMap, `POST /api/auth/admin/impersonate/stop` (`routes/auth.js`, vers
`:1401-1447`) réémet un jeton neuf comme A22 (plafond glissant de 12 h contournable par boucles,
droit `admin.impersonate` requis). Non relus : `lib/glMarkerEffectAutoMove.js` et les effets de
case qui déplacent une équipe jusqu'au camp hors jet.

#### Constats de cet audit (02/12)

| N°  | Statut                         | Preuve | Où (`0d4b924`)                                                                                                                                | Précision de la revue                                                                                                                                                                             | Lot   |
| --- | ------------------------------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| M23 | confirmé                       | R      | `lib/glTour.js:176-180` ; `routes/gl/games/markers.js:277` ; `lib/glTour.js:931`                                                              | `GET /games/:id` et `GET …/tenir/tour` servent la question ; `present-question` 409. La projection la floute aussi (`GLProjectionView.jsx:143`) : même correction.                                | B     |
| M24 | confirmé                       | R      | `lib/glPlayerStats.js:90-97`                                                                                                                  | `{ heartsGained: 3, gemsGained: 3 }`. Effet : en « Tenir » (gemmes seules à l'écran), « Gemmes gagnées » baissera une fois de la valeur convertie (8 au plus). Point 334 confirmé (lu), hors lot. | B     |
| S25 | confirmé ; régression          | R      | `lib/glMarketPlace.js:303-339` ; `lib/glMarket.js:636-637`                                                                                    | Réponse à A2 : 201, termes de A1 ; après conclusion, A1 ouverte, A2 conclue. Refus retenu (voir lot C).                                                                                           | C     |
| S26 | confirmé, **inchangé**         | R      | `lib/glSpellFenetres.js:214-217` ; `lib/glSpellCast.js:1198`, `:1204`                                                                         | Comportement B confirmé : la veillée compte dans la séance N. Aucun test ne le fige. Le Mentorat compte, lui, pour N + 1 (`lib/glLettreMentorat.js:99-110`) : la doc dira l'exception.            | C     |
| S27 | confirmé                       | R      | `lib/glSpellEffectsApply.js:427-438` (Bourrasque) ; `:249`, `:259-272` (Progression)                                                          | Rejoué pour les deux sorts. Progression avec `progression_applique_case = true` : une seule arrivée, déjà (pas de double arrivée si l'appel nouveau reste dans la branche « case non jouée »).    | C     |
| S28 | confirmé                       | R      | `lib/glSpellCast.js:271-276`, `:1339`, `:2544` ; `lib/glSpellEffectsApply.js:50-75`, `:521-522`                                               | Atteint par l'élève (pot ouvert avant l'arrivée) et par l'assistant du prof. Se corrige dans `lib/glSpellCast.js`.                                                                                | C     |
| J26 | confirmé                       | R      | `lib/glQuestionCaseFermee.js:84-92` ; `useGLMarkerArrival.js:215-224` ; `useGlQuestionDeCase.js:132-140` ; `routes/gl/games/tenir.js:421-468` | Plus la variante symétrique (la tablette referme la présentation du prof). `present-question` ne renvoie aucun id d'évènement : fermeture par `questionCode` et même auteur.                      | I     |
| J27 | confirmé                       | R      | `routes/gl/games/tenir-honneurs.js:87-106` ; `lib/glTour.js:424-430`, `:481`, `:1364-1383`                                                    | « arrivée au tour 1 » au lieu de 2.                                                                                                                                                               | B     |
| J28 | confirmé                       | R      | `src/gl/components/GLGameMasterConsole.jsx:273` ; `src/gl/utils/glGameEditForm.js:51-55` ; `routes/gl/games.js:494-504`                       | `chapterId` toujours envoyé en pause.                                                                                                                                                             | H     |
| J29 | confirmé                       | R      | `src/gl/hooks/useGlGameJournal.js:18-36`, `:57-68`                                                                                            | (a) rejoué ; (b) rechargement différé à l'ancien filtre.                                                                                                                                          | I     |
| J30 | confirmé                       | R      | `GLGameMasterConsoleActiveGameBanner.jsx:419-423`                                                                                             | Texte « case départ » en déplacement libre.                                                                                                                                                       | H     |
| C24 | confirmé ; régression          | R      | `lib/glTenirImport.js:1972-1983`, `:2077`, `:704-718` ; `database.js:505`, `:519-536`                                                         | Sur `main` : 1 tentative, coût 3 (réglé 2), `conserves 0`. Correctif : 2 tentatives, coût 2.                                                                                                      | D     |
| C25 | confirmé ; **corrigé en prod** | L + R  | `migrations/404_gl_zones_reecritures_prod.sql` ; `tests/fixtures/gl-questions-zones-p2-p4.json` ; `qcm-feedbacks-zones.json:26`               | Corrigé en prod le 01/12 (§ 13.6). Gardes rejouées sur le banc. Aucun des six codes n'est dans la fixture du plateau 1 : rien à y changer. Pièges du générateur de la 404 : lot J.                | J     |
| C26 | confirmé                       | R      | `routes/gl/chapters.js:896-912` ; `lib/glChaptersImport.js:1014-1029` ; `lib/shared/glBoardPathCore.js:60-83`                                 | Partie `live` : 200, position `null`, aucun journal. Plus C26 bis (`insertId`).                                                                                                                   | E + F |
| C27 | confirmé                       | R      | `lib/glTenirImport.js:440-558`, `:605-646` ; `routes/gl/admin.js:1818-1856`                                                                   | Feuillet inactif → 409 ; indice, ordre **et activation** écrasés (une zone désactivée en prod est réactivée). « Question inactive » ne déclenche rien. La route renvoie déjà `details`.           | D     |
| C28 | confirmé                       | R      | `routes/gl/admin.js:1461-1478` ; `lib/mediaLibraryUsage.js:415-427`, `:484-519`                                                               | Toutes sources illisibles → « aucun média utilisé ». `listExistingColumns` avale aussi l'erreur.                                                                                                  | D     |
| E31 | confirmé ; régression          | R      | `src/shared/hooks/useDebouncedAutoSave.js:194-198`, `:218`, `:322-324`                                                                        | (a), (b), (c) rouges sur le hook actuel, verts sur l'ancien. Test (c) : deux `act` séparés (POST, puis rechargement).                                                                             | F     |
| E32 | confirmé                       | R      | `useDebouncedAutoSave.js:196-198`, `:242`                                                                                                     | Rouge sur les deux hooks. Ne subsiste que pour les écrans qui prennent l'option d'E31.                                                                                                            | F     |
| E33 | confirmé                       | L      | `GLStaffAccountsPanel.jsx:9-87` ; `lib/glStaffAuth.js:30-31` ; `routes/gl/admin.js:1653`, `:1671` ; `routes/gl/auth.js:1225`, `:1323`         | Sous Vitest, la marque est vide : formulation de repli nécessaire.                                                                                                                                | A + D |
| E34 | confirmé                       | L      | `GLChasseZonesEditorPanel.jsx:102-115`, `:244-253`                                                                                            | Plus N3 (« Effacer »).                                                                                                                                                                            | G     |
| E35 | confirmé                       | R      | `src/gl/components/GLTutorialsView.jsx:111`                                                                                                   | Rouge sur les deux hooks (antérieur à #826) ; même fonction qu'E31 (b).                                                                                                                           | F     |
| E36 | confirmé                       | R      | `GLQcmQuestionEditorPanel.jsx:42-77`, `:169` ; `glQcmEditorForm.js:136-150` ; `lib/glQcmCrud.js:224-230`                                      | Adresse vide partie seule à 800 ms. Aucun validateur d'adresse n'existe.                                                                                                                          | G     |
| E37 | confirmé                       | L      | `admin/GLSpellTenirEditor.jsx:65`, `:397` ; `admin/GLSpellsEditorPanel.jsx:171-181`, `:268-302`, `:312`, `:327`                               | Exact.                                                                                                                                                                                            | G     |
| A21 | confirmé                       | R      | `lib/auth/glHydration.js:81-99`, `:115-133`, `:144-166` ; `lib/glStaffAuth.js:461-470` ; `routes/gl/admin.js:1640-1683`                       | Six scénarios rouges (dont `actorStillMayImpersonate`). jsonwebtoken garde `null` et perd `undefined` : claim absent et claim nul se distinguent.                                                 | A     |
| A22 | confirmé                       | R      | `routes/gl/auth.js:906-1013`, `:1016-1068`                                                                                                    | Prise de contrôle et jeton rendu : 5 400 s, `sessionStartedAt` remis à maintenant. Plus A22 bis.                                                                                                  | A     |
| A23 | confirmé                       | R      | `lib/glStaffAuth.js:106`, `:148-157`, `:365-395`                                                                                              | Par pseudo : promu `admin` ; par e-mail : garde `mj`.                                                                                                                                             | A     |
| A24 | confirmé                       | R      | `routes/gl/auth.js:1285-1346`                                                                                                                 | Plus A24 bis (profil).                                                                                                                                                                            | A     |
| A25 | confirmé                       | R      | `lib/moodle/apply.js:358-361` ; `lib/moodle/gameAdapter.js:77-85`                                                                             | Pseudo nu au lieu du suffixe. `tests/gl-player-pseudo-other-identifier.test.js:235` fige l'ancien repli.                                                                                          | A     |
| A26 | confirmé                       | R + L  | `src/gl/realtime/glSocketClient.js:112-151`, `:229-309` ; `lib/realtime.js:584-645`                                                           | Après acceptation : 0 relecture, partie toujours « refusée ». Plus la salle de classe.                                                                                                            | I     |
| T5  | confirmé                       | R      | `tests/gl-tour-phases.test.js:125`                                                                                                            | Seul : 3 échecs ; après `gl-tenir-import` : 3 échecs ; après les deux : vert.                                                                                                                     | K     |
| T6  | confirmé                       | L      | `e2e/gl-tenir-trame-ordre-main.spec.js:146`, `:190-201` ; `lib/glGuestToken.js:135-175`                                                       | `accepter-tout` rend 200 avec `acceptees: 0` : c'est `toBeVisible` qui expire.                                                                                                                    | K     |
| T7  | confirmé                       | R      | `tests/gl-players-import-class-resolution.test.js:26-33`, `:56`, `:76` ; `lib/gl/demoGame.js:56-60`                                           | Restent aussi un joueur et une ligne `users` `gl_bridge`.                                                                                                                                         | K     |

#### Points du § 12 sans numéro

| Point                          | Statut                 | Preuve | Où (`0d4b924`)                                                                     | Précision de la revue                                                                                                                                                                                                   | Lot |
| ------------------------------ | ---------------------- | ------ | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| Chapardeur et nid              | confirmé               | R      | `lib/glChapardeur.js:39-51`, `:95-117` ; `lib/glChasse.js:970`                     | Absente prise ; absent servi ; tous au plafond → **gemme perdue** (aucune réserve). Le Retrait est déjà compté. Patron : `lecteursDuGainTx` (`lib/glChasse.js:1263-1278`) ; helper `loadAbsences` (`lib/glTour.js:72`). | B   |
| Plateau du prof (A′) + Relance | confirmé, **inchangé** | R + L  | `routes/gl/games/markers.js:327-350` ; `src/gl/hooks/useGLMarkerArrival.js:48-110` | Exact. Après « Garder ce jet », le serveur accepterait `arrivee: true` : c'est le plateau qui ne présente qu'à un changement de position. « Équipe suivante » garde le jet d'office puis attend la réponse.             | B   |
| S24, don partiel               | confirmé, **inchangé** | L      | `lib/glMarketPlace.js` ; `tests/gl-market-place.test.js:199-245`                   | Figé par le test existant. La doc de référence dit le contraire (`economie-marche-sorts.md:61`).                                                                                                                        | C   |

### 13.3 Décisions prises par le prof (1er décembre 2026)

Elles sont appliquées telles quelles dans les consignes du § 13.5 et cochées au § 12.

**Accès et comptes**

- **A21, lignes sans lien** : la tolérance des lignes `gl_admins` sans lien est gardée. Seul le cas
  « lien changé » est fermé : le jeton staff porte l'identité du compte ForetMap qui l'a ouvert
  (claim `staffUserId`) ; après un détachement, l'ancien jeton est refusé.
- **A21, jetons émis avant la correction** (sans le claim) : acceptés si la ligne est liée et que
  l'époque concorde ; ils expirent seuls (90 min par défaut).
- **A22** : la session sans fin due aux allers-retours de prise de contrôle est corrigée.
- **A23** : une ligne existante garde son rôle, quel que soit le mode de connexion ; `admin` n'est
  posé qu'à la création d'une ligne pour un administrateur ForetMap.

**Éditeurs**

- **E31** : la saisie en attente n'est envoyée en quittant une fiche que pour les écrans qui le
  demandent (`useAdminCrud`, zones du royaume) ; ailleurs, elle n'est plus envoyée sous la fiche
  suivante. Les trois écrans fautifs sont corrigés (fiche plante ForetMap, tutoriels G&L, studio de
  carte).
- **E36** : l'adresse de photo d'un QCM ne s'enregistre qu'à la sortie du champ, et seulement si
  elle est valide.

**Moteur, sorts, Marché**

- **S26** : inchangé. Un sort de veillée compte dans la séance de la veillée pour les limites
  « par séance ».
- **S27** : une Bourrasque ou une Progression qui pose une équipe au camp vaut arrivée (Avant-garde,
  « un seul dé » effacé, évènement `arrivee_camp`) ; la case ne se joue pas.
- **Chapardeur et nid** : les absents du tour sont exclus à la prise comme à la rendue (le Retrait
  reste compté) ; la rendue passe `reserveTeamId` ; sans bénéficiaire, la gemme va à la réserve de
  la caravane.
- **Plateau du prof (A′) et Relance** : aucun changement de code ; le comportement est expliqué
  dans `docs/reference/gl/guide-du-mj.md`.
- **S24** : accepté ; le donneur déduit le solde du receveur par sa propre bourse ; écrit dans la
  doc de référence du Marché ; aucun changement de code.

**Contenus et administration**

- **C27** : « Revenir au contour du fichier » ne reprend que la géométrie (polygone, centre, rang,
  `geometrie_prete`, marque) ; ni les textes, ni les indices.
- **C26** : supprimer un repère occupé par une équipe d'une partie non terminée avertit et demande
  confirmation dans le studio de carte (« une équipe est sur cette case, elle repartira du départ ») ;
  pas de refus ; la suppression est journalisée.
- **P4** : en jeu classique, une confirmation est demandée avant d'envoyer un changement de chapitre
  en pause (« Les équipes repartiront de la case départ » ou « n'auront plus de position »).
- **C25** : corrigé en prod par l'orchestratrice le 01/12, avec l'accord du prof et après relecture
  scientifique (8 retours, 2 énoncés) ; le dépôt reprend ces textes par une migration gardée par
  l'ancien texte exact (§ 13.6).

### 13.4 Points restés ouverts

Aucun ne bloque le lancement des lots : chacun porte un **choix par défaut**, appliqué dans la
consigne, que le prof peut renverser avant la session du lot.

**À trancher par le prof**

1. **A21, jeton ancien sur une ligne sans lien.** Les deux décisions se croisent ici : « garder la
   tolérance des lignes sans lien » et « jetons anciens acceptés si la ligne est liée ».
   - (a) Refus. Le détachement est fermé même pour un jeton ancien. Mais tous les jetons staff
     forgés par les tests sont des jetons sans claim sur des lignes sans lien : 120 fichiers
     backend (75 par `tests/helpers/glFixtures.js`, 49 forgeurs à eux seuls), 18 specs e2e,
     `e2e/fixtures/gl.fixture.js` et le banc (`tools/gl-sim/partie.js`). Il faut alors un lot
     préalable « A0 : jetons de test », fusionné avant tous les autres.
   - (b) Acceptation (tolérance). Les scénarios 1 et 2 d'A21 restent ouverts pour un jeton ancien
     pendant la même fenêtre que le trou déjà accepté des scénarios 3 et 4 : la durée d'un jeton
     après le déploiement. Aucun test à toucher.
   - **Défaut appliqué : (b).** Une fois A24 corrigé, la production n'émet plus de jeton
     `staffUserId: null` (toute connexion lie la ligne) ; la tolérance ne sert plus qu'aux jetons
     anciens et aux jetons des tests. **Lecture de prod à faire avant le déploiement du lot A** :
     la valeur de `security.jwt_ttl_base_seconds` (90 min par défaut, 7 jours au plus), qui
     dimensionne la fenêtre.
2. **C25, photo de QCM0037** (rose de Jéricho) : c'est un lotus
   (`Lotosblume_(Nelumbo_nucifera).jpg`, sujet « Graines dormantes du désert »), en prod comme dans
   le dépôt (cliché du banc). Remplacer une photo en prod demande l'accord du prof. **Défaut : le
   lot J n'y touche pas.**
   - **Mise à jour du 03/12 (#840) : état dépassé.** Avec l'accord du prof, la photo a été
     remplacée en prod le 01/12 par `Anastatica_hierochuntica.jpg` (Klaus Polak, CC BY-SA 2.0 DE,
     Hurghada, Égypte, novembre 2006 ; sujet « Rose de Jéricho (Anastatica hierochuntica) ») ; la
     migration 405 (lot J) la reporte dans le dépôt, gardée par l'ancien nom de fichier du lotus.
     Vérifié en lecture seule en prod le 01/12 (connecteur, `foretmap_get_qcm`) et sur la page
     Commons. Suite : C36 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md).
3. **Bourrasque sur une équipe déjà au camp** : la refuser avant le débit (409, code propre, texte
   relu par `gl-relecteur-garde-fous`, équipe masquée dans le choix de cible), comme le Relais au
   camp ? **Défaut : pas de refus** ; le lot C ajoute seulement la garde qui empêche une seconde
   arrivée.
   - **Mise à jour du 03/12 (#840)** : tranché autrement que le défaut — la Bourrasque sur une
     équipe au camp est **refusée avant de payer** (409 `SPELL_CIBLE_AU_CAMP`), et l'assistant masque
     ces équipes. Restes : S31 et S32 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md).
4. **Nid sans bénéficiaire quand le réglage de réserve (`surplus_reserve`) est coupé.** **Défaut :
   la gemme va quand même à la réserve** (lettre de la décision). Autre choix : le nid reste en
   place jusqu'à la prochaine page.
   - **Mise à jour du 03/12 (#840) : état dépassé.** Le prof a choisi l'autre option : réserve
     coupée et aucun présent qui puisse recevoir, **le nid reste en place** jusqu'à la prochaine page
     (`lib/glChapardeur.js:146`, `:167`). Suite : M26 de l'[audit du 03/12](AUDIT_BUGS_GL_2026-12-03.md)
     (nid jamais soldé au Seuil).

**Choix par défaut, à confirmer**

5. **M24** : « Gemmes gagnées » baisse une fois de la valeur convertie le jour de la migration 373
   (8 au plus, parties « Tenir » ouvertes ce jour-là). **Défaut : accepté.** Le point voisin de la
   migration 334 (une partie commencée avant le 07/11 perd ses mouvements d'avant le grand livre)
   n'est corrigé que si une lecture de prod montre une telle partie : **défaut : hors lot.**
6. **S26, asymétrie** : un Mentorat de veillée compte pour la séance suivante, les autres sorts pour
   la séance de la veillée. **Défaut : la doc l'écrit comme une exception.**
7. **C27, `polygone_ref`** (provenance du contour, invisible des élèves) : **défaut : non écrit**
   (lettre de la décision).
8. **C26, resynchronisation par l'import** (`syncReperes`), que la décision ne vise pas : **défaut :
   aperçu en simulation (« dont N équipes renvoyées au départ ») et journal à l'application, sans
   confirmation de plus.** Les parties en brouillon comptent comme « non terminées ».
9. **E36** : **défaut** : une adresse vide à la sortie du champ est un retrait de photo, enregistré ;
   sont valides une adresse `https://` et un chemin local qui commence par `/uploads/` ; `http://`
   est refusé.
10. **E34** : **défaut** : « Effacer » demande aussi une confirmation (N3, même fichier).
11. **E31** : conséquence de la décision, « Fermer l'éditeur » des tutoriels G&L pendant un envoi en
    vol perd la dernière frappe (comportement d'avant #826). **Défaut : accepté.**
12. **N2** : **défaut** : la réponse du serveur est fusionnée dans le formulaire de partie (un champ
    en cours d'édition n'est plus écrasé, y compris par une seconde console).
13. **P4** : un nouveau chapitre sans repère, en chemin numéroté, laisse aussi les équipes sans
    position. **Défaut : message selon le mode de déplacement seulement.**
14. **E37** : quitter tout le panneau ou l'onglet avec des réglages non enregistrés n'est pas
    couvert. **Défaut : accepté.**
15. **S28, fenêtre étroite** (lanceur arrivé au camp entre le contrôle et l'effet) : **défaut :
    fermée par le lot C**, qui tient `lib/glSpellEffectsApply.js`.

**Hors lots** : `rang_case` périmé après un changement de repère (décider s'il faut le recalculer ou
ajouter un bouton) ; repères orphelins dans `gl_game_defis_case` ; `impersonate/stop` côté ForetMap
(décision à part, hors G&L) ; point 334 (point 5).

### 13.5 Lots définitifs

Onze lots, qui partent tous en parallèle, une session par lot.

| Lot | Titre                                             | Effort | Constats                                                                  | Migration |
| --- | ------------------------------------------------- | ------ | ------------------------------------------------------------------------- | --------- |
| A   | Jetons staff et comptes                           | high   | A21, A22 (+ bis), A23, A24 (+ bis), A25, E33 (écran, `glStaffAuth`, auth) | —         |
| B   | Moteur : question coupée, camp, chapardeur        | high   | M23, J27, M24, chapardeur et nid, doc A′ + Relance                        | —         |
| C   | Sorts et Marché                                   | high   | S27, S28, S25, `TRADE_FROZEN`, Bourrasque au camp (garde), S26, S24 (doc) | —         |
| D   | Imports et administration serveur                 | high   | C24, C27, C28 (+ sources d'usage), E33 (route de détachement)             | —         |
| E   | Repères des chapitres (serveur)                   | medium | C26 (serveur, import), C26 bis                                            | —         |
| F   | Hook d'enregistrement automatique et éditeurs     | high   | E31, E32, E35, C26 (studio)                                               | —         |
| G   | Écrans d'administration de contenus               | medium | E34 (+ N3), E36, E37                                                      | —         |
| H   | Console du MJ : formulaire de partie              | medium | J28, J30, P4, N2                                                          | —         |
| I   | Front de jeu et temps réel                        | high   | J26, J29, A26                                                             | —         |
| J   | Contenus de zone : report des corrections de prod | medium | C25                                                                       | **405**   |
| K   | Tests instables                                   | medium | T5, T6, T7                                                                | —         |

Restent hors lots : les points « hors lots » du § 13.4.

**Recouvrements de fichiers.** Aucun fichier de code ni de test n'est partagé entre deux lots. Seules
les docs le sont, chacune dans sa section : `CHANGELOG.md`, `docs/API.md`, `docs/reference/gl/*.md`
(`guide-du-mj.md` : B, H, I ; `economie-marche-sorts.md` : B, C, G ; `carte-du-royaume.md` : D, E,
G ; `deroule-partie.md` : C, I) et le corps de `docs/GL_TENIR_A_DEUX_REGLES.md` (B, C). Deux
dépendances de contrat, sans fichier commun, ne demandent aucun ordre de fusion :

- **C → B** : le lot C passe `roundNumber` à `arriveeAuCampTx`, dont le lot B ajoute le paramètre.
  Avant la fusion de B, le paramètre est ignoré (aucun effet) ; après, l'aperçu des honneurs date
  juste une arrivée par sort.
- **F → E** : le studio (lot F) appelle `DELETE …/markers/:id`, lit un 409 `REPERE_OCCUPE` et
  renvoie `?confirm=1`. Avant la fusion de E, le serveur supprime dès le premier appel (comportement
  actuel) ; après, la confirmation s'affiche. Le contrat est écrit dans les deux consignes.

Choix faits pour éviter d'autres recouvrements (à respecter par les lots) : S28 se corrige dans
`lib/glSpellCast.js` (et la fenêtre étroite dans `lib/glSpellEffectsApply.js`, lot C) ; J26 ferme par
`questionCode` et même auteur, sans toucher `routes/gl/games/markers.js` ni `lib/glTour.js` ; la
partie studio de C26 est au lot F ; la route de détachement (`routes/gl/admin.js`) est au lot D, qui
y passe la marque et peut appeler `revalidateAllGlSockets()` ; le lot A ne touche pas
`lib/realtime.js` (la revérification de 60 s rejoue l'hydratation) ; le chapardeur touche une ligne
de `lib/glChasse.js` (lot B, aucun autre lot ne tient ce fichier).

**Migrations réservées.** `405` au lot J. Aucun autre lot ne crée de migration (la variante
`token_version` d'A21 n'est pas retenue). Vérifié le 01/12 : `main` s'arrête à 404, aucune PR
ouverte n'ajoute de migration. Revérifier avant de pousser ; si un autre numéro est pris entre-temps,
prendre le suivant libre.

#### 13.5.0 Règles communes à tous les lots

À lire par chaque session avant sa consigne :

1. Lire `CLAUDE.md`, ce § 13 et les §§ du constat dans cet audit (au besoin dans
   `AUDIT_BUGS_GL_2026-12-01.md`). Pour un lot de jeu : skills `gl-tenir-moteur` et
   `gl-tenir-garde-fous` ; pour un contenu : `gl-contenu-science`.
2. Branche dédiée depuis `main` à jour. Ne toucher **que** les fichiers listés dans la consigne, plus
   `CHANGELOG.md`. Si une correction exige un autre fichier, s'arrêter et le signaler dans la PR au
   lieu de l'éditer : un autre lot peut le modifier en parallèle.
3. **Tests rouges d'abord** : pour chaque constat, écrire le test décrit, le lancer sur `main`, noter
   qu'il échoue, puis corriger. Tests G&L backend toujours seuls et en séquence :
   `node --test --test-concurrency=1 --test-force-exit tests/<fichier>.test.js`. Si des tests de
   tâches ForetMap échouent dans `npm test`, recréer la base de test à neuf (`npm run db:init`) :
   elle s'encrasse d'un passage à l'autre.
4. Appliquer les décisions du § 13.3 telles quelles, et le défaut du § 13.4 sauf contre-ordre du
   prof. Ne pas changer le comportement métier au-delà. Ne pas toucher au champ `version`.
5. Vérifications avant de pousser : `npm run lint`, `npm run format:check`, `npm run test:ui`,
   `npm test`, `npm run test:content`, `npm run build` (recommiter tout miroir régénéré). Pour les
   lots B et C : le banc, sur la base `_sim` locale, **jamais la prod** : `npm run gl:sim:db`, puis
   `npm run gl:sim -- --scenario hybride-reference --runs 5 --seed 14` (commande `/gl-verif`) ;
   attendus comme avant (5/5 ok, 10/12 attendus, `equipesSousVoile` et `carnetComplet` manqués), un
   écart étant expliqué dans la PR. Pour B, C, H, I et K : en plus
   `npx playwright test e2e/gl-*.spec.js --trace off` après `npm run build`.
6. Tout texte nouveau ou changé visible d'un élève, et toute règle qui touche aux ressources :
   sous-agent `gl-relecteur-garde-fous` avant la PR (lots B, C, I). Tout contenu scientifique :
   `gl-relecteur-science` (lot J).
7. Documentation dans le même lot : route publique modifiée → `docs/API.md` ; comportement visible
   d'un prof ou d'un MJ → `docs/reference/gl/` ; règle changée → corps de
   `docs/GL_TENIR_A_DEUX_REGLES.md` ; entrée `CHANGELOG.md` sous `[Non publié]`. Préfixe de commit
   `fix(gl)` (lot F : `fix:`, il touche des hooks partagés avec ForetMap ; lot K : `test(gl)`).
8. PR vers `main`, en brouillon puis prête : citer les constats, coller la sortie rouge puis verte
   des tests. Avant de la publier, regarder les autres PR ouvertes (tête de `CHANGELOG.md`,
   migrations). Ne pas modifier cet audit : une session de suivi marquera les constats « traité ».

#### Lot A — Jetons staff et comptes (high)

Lignes de `0d4b924`. Le jeton staff porte aujourd'hui `userType, userId, roleSlug, displayName,
permissions, tokenEpoch, product, sessionStartedAt, iat, exp` (`lib/glStaffAuth.js:461-470`,
`buildGlAdminClaims`), et rien qui dise à quel compte ForetMap il a été émis.

- **A21** — `lib/auth/glHydration.js:81-99` (`loadGlIdentity`), `:144-166` (`loadActiveGlStaff`,
  tolérance `:161`), `:115-133` (`actorStillMayImpersonate`, époque contrôlée seulement si la ligne
  est liée, `:126`) ; `lib/auth/tokenEpoch.js:68`. Scénarios rejoués rouges : (1) ligne détachée,
  titulaire actif, `GET /api/gl/games` → 200 ; (2) titulaire désactivé (401), ligne détachée → le
  même jeton reçoit 200 sur `/admin/staff` ; (3) reprise par T2 : `/me` avec le jeton de T1 → 200 et
  profil de T2 ; (4) T1 supprimé, reprise par lien pendant → 200 ; (5) socket revérifiée après
  détachement : non coupée ; (6) prise de contrôle ouverte, ligne de l'acteur détachée → 200.
  Correction conforme aux décisions :
  - `buildGlAdminClaims` pose `staffUserId: foretmap_user_id de la ligne` (**`null`** si la ligne
    n'a pas de lien), et lève une erreur si l'objet `admin` reçu n'a pas de propriété
    `foretmap_user_id` (un `SELECT` incomplet ne doit pas produire un `null` en silence). Toutes les
    voies passent par là (mot de passe, Google, administrateur ForetMap, LTI `lib/lti/session.js:204`,
    MCP `lib/mcp/glBridge.js:60`, profil, mot de passe) : rien d'autre à changer dans LTI et MCP.
  - `lib/auth/glHydration.js` : fonction pure `staffBindingMatches(claims, row)`, testée par
    `Object.prototype.hasOwnProperty.call(claims, 'staffUserId')` (jsonwebtoken 9 garde `null`, perd
    `undefined`) : claim présent non nul → `row.foretmap_user_id === claim`, puis contrôle d'époque ;
    claim présent et `null` → ligne sans lien exigée (tolérance gardée) ; claim **absent** (jeton
    ancien) → ligne liée et époque concordante, **ou** ligne sans lien (défaut du § 13.4, point 1,
    option b). L'appeler dans la branche `gl_admin` de `loadGlIdentity` et dans
    `actorStillMayImpersonate` (sur `actorStaffUserId`, présence gardée, et `actorTokenEpoch`).
    `hydrateGlAuthFromClaims` expose une propriété **non énumérable** (patron `teamSessionVerifiee`)
    `glAuth.session = { exp, sessionStartedAt, tokenEpoch, staffUserId, hasStaffUserId }`, pour la
    prise de contrôle (`GET /me` renvoie `req.glAuth` tel quel).
  - `routes/gl/auth.js`, `POST /admin/impersonate` (`:963-973`) : recopier `actorStaffUserId`
    (présence gardée) depuis `req.glAuth.session`, et `actorTokenEpoch` depuis le jeton de l'acteur
    au lieu de le relire sur le lien actuel (`:969-971`, blanchiment après reprise).
  - Sockets : rien à changer dans `lib/realtime.js` ; la revérification (60 s) et la connexion
    rejouent l'hydratation.
- **A22** — `routes/gl/auth.js:906-1013` (signature `:973`), `:1016-1068` (`issueGlStaffSession`,
  `:1041`). Rejoué : jeton expirant dans 30 s, session commencée il y a 6 jours ; `impersonate` puis
  `stop` → deux jetons de 5 400 s, `sessionStartedAt` à maintenant. **A22 bis** : le `SELECT` de
  l'acteur dans `stop` (`:1024-1030`) ne lit pas `foretmap_user_id`. Correction : une fonction locale
  `signGlToken(payload, { notAfter })` qui signe par `signJwtToken` avec
  `expiresIn = min(durée du jeton, notAfter − maintenant)` et refuse si ≤ 0 (ne pas toucher
  `middleware/requireTeacher.js`, partagé avec ForetMap) ; `impersonate` : `notAfter = exp` de
  l'acteur, claim `actorSessionStartedAt`, 401 « reconnectez-vous » s'il reste moins de 60 s ;
  `stop` : jeton rendu avec `exp ≤ exp` du jeton de prise de contrôle, `sessionStartedAt` d'origine,
  `staffUserId` repris d'`actorStaffUserId` (absent s'il était absent), `tokenEpoch` repris
  d'`actorTokenEpoch` ; lire `foretmap_user_id` dans le `SELECT`.
- **A23** — `lib/glStaffAuth.js:365-395` (`glRole: 'admin'` en dur `:395`), `ensureGlAdminRecord`
  `:148-157` (`ownsRow` vrai pour une ligne sans lien), `:106` (`ON DUPLICATE KEY` qui promeut aussi
  en cas de course). Rejoué : ligne `mj` détachée, administrateur ForetMap connecté par pseudo → ligne
  `admin`, ancien jeton MJ 200 sur `/admin/staff` ; par e-mail → `mj`. Correction (décision) : branche
  de mise à jour `nextRole = admin.role` toujours ; `ON DUPLICATE KEY UPDATE role = role` ; `:395`
  dérivé de `admin.role` ; `admin` posé seulement à l'`INSERT`.
- **A24 et A24 bis** — `POST /staff/change-password` (`routes/gl/auth.js:1285-1346`, repli par
  e-mail `:1310-1317`, lien réécrit `:1332-1335`) et `PATCH /me/profile`, branche staff
  (`:1205-1226`, `:1262-1266`). Rejoués : ligne détachée → 200, lien refait sans audit (vers un
  compte désactivé pour le mot de passe). Correction pour les deux : ligne sans lien → 403
  (« reconnectez-vous pour rattacher ce compte ») ; supprimer le repli par e-mail et toute écriture
  de `foretmap_user_id` ; le lien ne se refait que par la connexion.
- **A25** — `lib/moodle/apply.js:358-361` ; `lib/moodle/gameAdapter.js:77-85`. Rejoué : pseudo
  `jean.dupont…` rendu au lieu de `jean.dupont…-2`. Correction : `{ ownUserId: userId }` depuis
  `applyPlayerEnsure`, `ownUserId` obligatoire, repli par pseudo supprimé.
- **E33** (écran et serveur hors route de détachement) — `GLStaffAccountsPanel.jsx:9, 10, 12, 43,
52, 65, 87` : `getBuildBrand().appName`, avec une formulation de repli si le nom est vide (patron
  `tests-ui/gl/GLPlayersImportPanel.test.jsx:15`) ; `lib/glStaffAuth.js:30-31` : la constante
  `LINK_DISABLED_OWNER_ERROR` devient une fonction `linkDisabledOwnerError()` qui appelle `brandText`
  à chaque appel (export gardé) ; messages `routes/gl/auth.js:1225` et `:1323` par `brandText`. Les
  autres marques en dur de ces fichiers, antérieures à #826 (`lib/glStaffAuth.js:336, 414, 457`,
  `routes/gl/auth.js:179, 1371, 1407, 1428, 1485, 1494`), restent hors lot.
- **Tests, rouges d'abord** : nouveau `tests/gl-staff-token-binding.test.js` (vraies connexions,
  supertest) : les six scénarios d'A21 → 401 ; jeton ancien sur ligne liée, époque égale → 200 ;
  jeton ancien sur ligne sans lien → 200 (défaut b, nommé comme tel) ; jeton ancien après reprise →
  200, test nommé « trou accepté, décision du 01/12 » ; jeton neuf `staffUserId: null` sur ligne sans
  lien → 200, puis 401 une fois la ligne liée à un autre compte ; aller-retour JWT de `null` ; A22 :
  jeton de prise de contrôle ≤ `exp` de l'acteur, `stop` ≤ `exp` de la prise de contrôle et
  `sessionStartedAt` d'origine, dix boucles n'allongent rien, le jeton rendu reste valide ; A23 par
  pseudo, Google et MCP (`requireGlStaff`) ; A24 et A24 bis : 403, lien et mot de passe inchangés.
  À adapter : `tests/gl-hydration-password-reset.test.js` (cas `staffUserId: null`),
  `tests/gl-impersonation-revocation.test.js` (`actorStaffUserId` égal, différent, `null`, absent),
  `tests/gl-staff-login-no-takeover.test.js` (`:130` : reprise par un administrateur ForetMap → rôle
  `mj` ; `:159` : marque ; `:217`), `tests/gl-staff-auth-unit.test.js` (claims ; création → `admin`,
  `:79`), `tests/gl-player-pseudo-other-identifier.test.js` (`:235` fige l'ancien repli ; ajouter le
  suffixe), `tests-ui/gl/GLStaffAccountsPanel.test.jsx` (`:64`, marque factice).
- **Fichiers autorisés** : `lib/auth/glHydration.js`, `lib/glStaffAuth.js`, `routes/gl/auth.js`,
  `lib/moodle/apply.js`, `lib/moodle/gameAdapter.js`,
  `src/gl/components/admin/GLStaffAccountsPanel.jsx` ; les tests ci-dessus ; docs
  `docs/reference/gl/roles-et-connexion.md` (`:25-29` « Admin GL si aucun compte staff n'existe pour
  son adresse » ; `:43-50` durée réelle et refus après détachement ; `:77-79` revérification en 60
  s ; « Voir comme » `:222-236`, la session rendue garde son heure de fin), `docs/API.md` (`:71`,
  `:77-82`).
- **Ne pas toucher** : `lib/auth/tokenEpoch.js`, `lib/realtime.js`, `routes/gl/admin.js` (lot D),
  `middleware/requireTeacher.js`, `middleware/requireGlAuth.js`, `tests/helpers/glFixtures.js`.
- **Vérifications** : communes. Signaler dans la PR la lecture de prod à faire avant déploiement
  (§ 13.4, point 1).

#### Lot B — Moteur : question coupée, camp, chapardeur (high)

- **M23** — `lib/glTour.js:176-180` (`loadRoundView`, `questionsEnAttente`) ne lit pas
  `gameplay.tenir_questions_de_case` ; `routes/gl/games/markers.js:277` refuse la présentation ;
  `lib/glTour.js:931` ne retient plus la main ; l'écran d'équipe affiche « Répondre »
  (`useGlTenirEquipe.js:220`, `GLTenirEcranEquipe.jsx:369`) et la projection floute
  (`GLProjectionView.jsx:143`). Rejoué : trace sur « Question 2 », réglage coupé → `GET /games/:id`
  et `GET …/tenir/tour` servent `[{ teamId, markerId }]`, `present-question` de l'élève 409.
  Correction dans `loadRoundView` seule : si la liste est non vide, charger la partie
  (`loadGameRow`) et les réglages (`getGameplaySettings`, en cache) ; si
  `!questionsDeCaseActives(resolveTenirSettings(settings, game))`, servir `[]`. Signature inchangée.
  Test : `tests/gl-tenir-questions-de-case-coupees.test.js`, second test (trace écrite avant la
  coupure) : `tenir.round.questionsEnAttente` vaut `[]` dans les deux réponses.
- **J27** — `routes/gl/games/tenir-honneurs.js:87-106` (`tourDeLaPremiereArrivee`) ; `arrivee_camp`
  écrit par `ouvrirTourTx` (`lib/glTour.js:424-430`) avant le `tour_ouvert` du tour (`:481`) ;
  `arriveeAuCampTx` (`:1364-1383`) n'écrit pas le tour. Rejoué : « arrivée au tour 1 » au lieu de 2.
  Correction : `arriveeAuCampTx(tx, { gameId, teamId, marker, roundNumber = null })`, repli sur
  `current_round_number` lu dans la transaction, payload `{ premiere, markerId, roundNumber }` ;
  `ouvrirTourTx` passe `roundNumber: next` (`:424`), `applyArrivalTx` passe le tour courant
  (`:1348`). L'aperçu lit d'abord `$.roundNumber` de l'`arrivee_camp` marquée `premiere` ; pour un
  ancien évènement sans ce champ, le `roundNumber` du dernier `vent_caravane` de la même équipe entre
  le dernier `tour_ouvert` et l'arrivée ; sinon l'heuristique actuelle. Le lot C appelle
  `arriveeAuCampTx` avec `roundNumber` (contrat, § 13.5) : ne pas changer le nom ni les autres clés.
  Tests : `tests/gl-tenir-vent-camp.test.js` (`avantGarde.tour === 2`, libellé « arrivée au tour 2 »,
  `roundNumber` du payload) ; `tests/gl-tenir-honneurs.test.js` (ancien évènement sans `roundNumber`
  → heuristique).
- **M24** — `lib/glPlayerStats.js:90-97` : ajouter `'migration'` à `LEDGER_CAUSES_HORS_FLUX`
  (commentaire : « conversion de la migration 373 : ni gain ni dépense »). Test pur dans
  `tests/gl-player-stats.test.js` : `page_tenue` +3 cœurs et `migration` +3 gemmes →
  `{ heartsGained: 3, gemsGained: 0 }`. Le point 334 reste hors lot (§ 13.4, point 5).
- **Chapardeur et nid** (décision) — `lib/glChapardeur.js:39-51` (prise : tous les membres de la
  partie) ; `:95-117` (rendue : tous les membres, sans `reserveTeamId`) ; appel `lib/glChasse.js:970`
  sans tour. Rejoué : la plus riche absente est prise ; le moins riche absent reçoit ; tous au plafond
  → ligne `nid` à 0 et gemme perdue. Correction : (1) `chapardeurTx` exclut les absents de
  `roundNumber` (`gl_game_round_absences`, helper `loadAbsences` exporté par `lib/glTour.js:72`,
  requis paresseusement : `glTour` requiert déjà `glChapardeur` ainsi) ; le Retrait reste compté :
  **ne pas** réutiliser `listPresentMembers` (`lib/glTenir.js:466`), qui exclut aussi le Retrait ;
  patron exact : `lecteursDuGainTx` (`lib/glChasse.js:1263-1278`). (2)
  `rendreNidTx(tx, { gameId, teamId, settings, roundNumber = null, randomInt })` : bénéficiaires =
  membres moins les absents du tour (tous si pas de tour) ; aucun bénéficiaire (tous absents ou
  équipe vide) → `creditReserveTx(tx, { gameId, teamId, dg: 1, cause: 'reserve_entree' })`, nid
  vidé, évènement `nid_rendu` `{ teamId, playerId: null, reserve: true, private: true,
publicKeys: ['teamId'] }` ; sinon le moins riche, avec `reserveTeamId: Number(teamId)`. Défaut du
  § 13.4 (point 4) : réserve même si `surplus_reserve` est coupé. (3) `lib/glChasse.js:970` passe
  `roundNumber` (une ligne). Aucun texte nouveau (« Le nid rend son butin à l'équipe » reste vrai).
  Tests, une partie par test, dans `tests/gl-tenir-chapardeur.test.js` : plus riche absente → la
  suivante présente est prise ; plus riche en Retrait → prise (non-régression) ; moins riche absent
  → le moins riche présent reçoit ; présents tous à 8 → réserve + 1 et ligne `reserve_entree` ; tous
  absents → réserve + 1, `nid_rendu.playerId` nul, nid vidé.
  `tests/gl-ensemble-unifie-une-monnaie.test.js:221` (appel sans `roundNumber`) doit rester vert.
- **Plateau du prof (A′) et Relance** (décision : aucun code) — ajouter à
  `docs/reference/gl/guide-du-mj.md`, dans la puce « Le sort Relance » (`:300-301`) : « Allumé, un
  jet qui s'arrête sur une case question attend la décision de l'équipe : votre plateau n'ouvre pas
  la question à sa place. Quand l'équipe garde son jet (sur sa tablette, ou au tableau sur la carte
  de l'équipe active), la carte propose « Répondre » ; votre plateau ne la rouvre pas seul :
  présentez-la depuis la carte, ou à la main. Au tableau, « Équipe suivante » garde le jet d'office,
  puis attend la réponse ou « Passer la question ». »
- **Fichiers autorisés** : `lib/glTour.js` (`loadRoundView`, `arriveeAuCampTx` et ses deux
  appelants), `routes/gl/games/tenir-honneurs.js`, `lib/glPlayerStats.js`, `lib/glChapardeur.js`,
  `lib/glChasse.js` (la seule ligne `:970`) ; tests `tests/gl-tenir-questions-de-case-coupees.test.js`,
  `tests/gl-tenir-vent-camp.test.js`, `tests/gl-tenir-honneurs.test.js`,
  `tests/gl-player-stats.test.js`, `tests/gl-tenir-chapardeur.test.js` ; docs `docs/API.md`
  (`:770-774` : `arrivee_camp` porte `roundNumber`), `docs/GL_TENIR_A_DEUX_REGLES.md` (`:259`
  chapardeur et nid), `docs/reference/gl/economie-marche-sorts.md` (`:40-42`),
  `docs/reference/gl/guide-du-mj.md` (Relance).
- **Ne pas toucher** : `lib/glSpellEffectsApply.js`, `lib/glSpellCast.js` (lot C),
  `routes/gl/games/markers.js`, `tests/gl-tour-phases.test.js` (lot K).
- **Vérifications** : communes + banc (exclure des candidats change la suite des tirages de
  `glRandom.forGame` : expliquer un écart) + e2e G&L + `gl-relecteur-garde-fous` (règle de
  ressources).

#### Lot C — Sorts et Marché (high)

- **S27** (décision) — `lib/glSpellEffectsApply.js:427-438` (Bourrasque, `applyTeamMoveTx` seul) ;
  `:249`, `:259-272` (Progression : `applyArrivalTx` seulement si `progression_applique_case`).
  Rejoué pour les deux : au camp, « un seul dé » posé, aucune Avant-garde, aucun `arrivee_camp`.
  Correction : Progression — avant le déplacement `etaitAuCamp = tour.isAtCamp(team, markers)` ;
  branche `progression_applique_case` inchangée (elle arrive déjà, une seule fois) ; branche « case
  non jouée » : si `!etaitAuCamp` et la cible est le camp, `await tour.arriveeAuCampTx(tx, { gameId,
teamId, marker, roundNumber })`, évènements poussés, `result.camp = true`,
  `result.premiereArrivee`. Bourrasque — même chose pour l'équipe ciblée (`teamId: targetTeamId`).
  La case ne joue pas (aucun `marker_effect`, aucune question). **Garde obligatoire** `!etaitAuCamp`
  (le déplacement est borné au camp : sans elle, une équipe déjà au camp « arriverait » de nouveau).
  Défaut du § 13.4 (point 3) : la Bourrasque sur une équipe déjà au camp n'est pas refusée.
  `roundNumber` : contrat avec le lot B (§ 13.5), ignoré tant que B n'est pas fusionné. Test : nouveau
  `tests/gl-tenir-sort-camp.test.js` (plateau 3, `createTenirGame`, `ouvrirTourEnJeu`) : Bourrasque
  de Licornes B sur Gnomes A au camp − 3 avec « un seul dé » → au camp, dé effacé,
  `premiere_arrivee_team_id` = Gnomes A, un seul `arrivee_camp` `premiere: true`, aucun
  `marker_effect`, Avant-garde dans l'aperçu des honneurs ; Bourrasque sur une équipe déjà au camp →
  aucun second `arrivee_camp` ; Progression +1 vers le camp, réglage faux → dé effacé, une arrivée ;
  réglage vrai → exactement une arrivée ; deuxième équipe posée par un sort → `premiere: false`.
- **S28** — message de `SPELL_AUCUNE_CIBLE` (`lib/glSpellCast.js:271-276`) levé par
  `assertRelaisACible` (`lib/glSpellEffectsApply.js:70-75`) parce qu'`equipeRejointeParRelais`
  (`:50-58`) rend `null` au camp ; appelé par `createOrGetDraft` (`lib/glSpellCast.js:1339`) et
  `launchDraft` (`:2544`), et sous verrou par l'effet (`lib/glSpellEffectsApply.js:521-522`).
  Rejoué : pot élève, pot du prof et lancement d'un pot ouvert avant l'arrivée → « Aucune équipe
  derrière vous ». Correction : dans `lib/glSpellCast.js`, `assertRelaisHorsCamp(db, { gameId,
chapterId, spell, teamId })` (sort si `!estRelais(spell)`, exporté par
  `lib/glSpellEffectsApply.js:691` ; `tour.loadTeams`, `tour.loadPathMarkers`, `tour.isAtCamp`),
  appelée juste avant les deux `assertRelaisACible` ; code `SPELL_DEPUIS_CAMP` (409), texte proposé
  « Votre équipe est déjà au camp : le Relais ne se lance pas d'ici. Rien n'est dépensé. » (relu par
  `gl-relecteur-garde-fous`). Défaut du § 13.4 (point 15) : fermer aussi la fenêtre étroite dans
  `lib/glSpellEffectsApply.js:522` (`tour.isAtCamp` → `SPELL_DEPUIS_CAMP`). Tests :
  `tests/gl-tenir-relais-derriere.test.js` (`:118-128` : `SPELL_DEPUIS_CAMP` et le texte, jeton élève
  et prof ; nouveau cas « pot ouvert avant l'arrivée » : 409, bourses inchangées, pot `collecting`) ;
  les autres cas et `tests/gl-tenir-relais-course.test.js` gardent `SPELL_AUCUNE_CIBLE`.
- **S25** — `lib/glMarketPlace.js` (`repondreAnnonce` `:287` ; reprise `:303-308` ; `fill` avale
  `TRADE_FROZEN` `:310-321` ; détache et rattache sans condition `:325-339`). Rejoué : réponse à A2
  201 aux termes de A1, puis A1 ouverte et A2 conclue. Correction retenue : **refus** (l'élève reste
  sur la place et lit la raison ; le pré-remplissage conditionnel l'enverrait sur un échange aux
  termes d'une autre annonce) : dans `resolveMarketPlaceError`, `ANNONCE_ECHANGE_FIGE` (409, texte
  proposé « Un échange avec cette personne est déjà en cours et une offre y est acceptée : termine-le
  ou annule-le dans l'onglet Échanges, puis réponds à nouveau. », relu) ; dans `repondreAnnonce`,
  après la création ou la reprise, `if (trade.frozen)` → cette erreur ; dans le `catch` de `fill`,
  `TRADE_FROZEN` → cette erreur (course) ; les autres erreurs restent avalées. La sortie existe :
  `cancelTrade` n'est pas bloqué par le gel. Test : `tests/gl-marche-annonce-second-repondant.test.js`,
  « S25 : échange figé → reprise refusée » : 409 et texte ; `annonce_id` resté sur A1, A2 `ouverte`
  sans `trade_id`, offre inchangée ; après double acceptation, A1 `conclue`, A2 `ouverte` ; A décoche,
  B répond à A2 → 201 et l'échange porte A2.
- **`TRADE_FROZEN`, texte** — `lib/glMarket.js:105-108` : remplacer par « Les offres sont figées tant
  qu'une case « J'accepte » est cochée. » (relu). `tests-ui/gl/GLMarketViewOffre.test.jsx` ne lit que
  le code.
- **S26** (décision : inchangé) — aucun code. Nouveau `tests/gl-tenir-limite-seance-veillee.test.js`,
  vert sur `main`, qui fige : « Question » (SL004) au tour 1 par l'équipe 0 → 200 ; en veillée 1 par
  l'équipe 0 → 409 `SPELL_LIMITE` avant débit ; en veillée 1 par l'équipe 3 → 200 ; au tour 2 par
  l'équipe 3 → 200, un troisième → 409 (reculer `cast_at` et `ended_at` comme
  `tests/gl-tenir-sorts-veillee.test.js`). Docs : la phrase de l'exception du Mentorat (§ 13.4,
  point 6).
- **S24** (décision : doc seule) — `docs/reference/gl/economie-marche-sorts.md:60-63`, puce « Le
  don », à remplacer par : « **Le don** : des gemmes ou une copie de page, sans accord du receveur,
  aussitôt, dans la limite de son plafond (le surplus reste au donneur). Si une partie seulement
  passe, le donneur lit « Une partie de ton don n'a pas pu passer : elle te reste. » ; si rien ne
  peut passer, « Ce don ne peut pas passer pour l'instant. ». Ces messages ne donnent aucun chiffre,
  mais le donneur voit sa bourse baisser de ce qui est vraiment passé : il peut en déduire que le
  receveur a atteint le plafond. C'est accepté (décision du 1er décembre 2026) ; le journal de la
  classe garde de toute façon la ligne du don avec la quantité passée. » ; et dans
  `docs/GL_TENIR_A_DEUX_REGLES.md:170` : « Le donneur déduit tout de même, par sa propre bourse, que
  le receveur est au plafond : accepté (décision du 01/12/2026, S24). »
- **Fichiers autorisés** : `lib/glSpellEffectsApply.js`, `lib/glSpellCast.js`,
  `lib/glMarketPlace.js`, `lib/glMarket.js` ; tests `tests/gl-tenir-sort-camp.test.js` (nouveau),
  `tests/gl-tenir-relais-derriere.test.js`, `tests/gl-marche-annonce-second-repondant.test.js`,
  `tests/gl-tenir-limite-seance-veillee.test.js` (nouveau) ; docs `docs/API.md` (`:531-535` 409 de
  `POST /annonces/:id/repondre` ; `:713-719` `SPELL_DEPUIS_CAMP` ; section des sorts : arrivée au
  camp par un sort), `docs/GL_TENIR_A_DEUX_REGLES.md` (`:110-111`, `:169`, `:170`, `:182`, `:186`,
  `:208`, `:211`), `docs/reference/gl/economie-marche-sorts.md` (`:55-63`, `:79`, `:82`, `:104-108`),
  `docs/reference/gl/deroule-partie.md` (`:48-52`), `docs/reference/gl/chapitres-et-progression.md`
  (`:125`).
- **Ne pas toucher** : `lib/glTour.js` (lot B), `lib/glSpellFenetres.js`,
  `tests/gl-market-place.test.js`.
- **Vérifications** : communes + banc + e2e G&L + `gl-relecteur-garde-fous` (S25, S28,
  `TRADE_FROZEN`, S27).

#### Lot D — Imports et administration serveur (high)

- **C24** (régression) — `lib/glTenirImport.js:1972-1983` (`loadSpellsModifiesInterface`,
  `catch (_) { return new Set(); }`), appelée `{ verrou: true }` par `ecrireSorts` (`:2077`) dans
  `enTransaction` (`:704-718`) ; reprise `database.js:519-536`. Rejoué : interblocage levé sur la
  première lecture `FOR UPDATE` → 1 tentative, `conserves 0`, coût réécrit 3 (réglé 2). Correction :
  rendre l'ensemble vide seulement pour `ER_BAD_FIELD_ERROR` (1054, base antérieure à la migration
  392), relancer toute autre erreur. Même durcissement pour `loadZonesDessineesEcran` (`:654-663`).
  Test : nouveau `tests/gl-tenir-sorts-interblocage.test.js` (corpus des sorts, SL010 réglé à
  l'écran, `withTransaction` enveloppé qui lève `ER_LOCK_DEADLOCK` à la première lecture verrouillante)
  : au moins deux tentatives, coût réglé gardé, `conserves 1` ; second cas `ER_BAD_FIELD_ERROR` →
  ensemble vide, import poursuivi.
- **C27** (décision : géométrie seule) — `lib/glTenirImport.js:440-558` (validation complète en mode
  `seulement`), `:605-646` (écriture de tous les champs) ; route `routes/gl/admin.js:1818-1856`.
  Rejoué : feuillet inactif → 409 « contour introuvable » ; indice, ordre **et** `actif` écrasés.
  Correction : dans `importChasseZones`, après `catalogById` (`:415`), `if (seul) return
reprendreContourZone(…)` ; validation gardée : zone présente dans le fichier, contour présent et
  valide (`resolveZonePolygon`, `polygone_ref` cohérent **dans le fichier**), zone présente en base,
  plateau du fichier égal au plateau en base ; écriture `UPDATE gl_chasse_zones SET polygone_json,
centre_x, centre_y, rang_case, geometrie_prete = 1, polygone_modifie_at = NULL, updated_at = NOW()
WHERE zone_key = ?` (rang calculé sur les repères du chapitre **en base**, comme
  `PUT …/polygone`, `routes/gl/admin.js:1777-1786` ; avertissement si `null` ; `dryRun` respecté) ;
  `polygone_ref` non écrit (§ 13.4, point 7) ; commentaire d'en-tête (`:393-398`) corrigé. La
  bibliothèque pose `out.code` (`ZONE_ABSENTE_FICHIER`, `SANS_CONTOUR`, `CONTOUR_INVALIDE`,
  `PLATEAU_DIFFERENT`) ; la route rend un message propre à chaque cas, garde `details`, ajoute
  `code`. Tests (`tests/gl-chasse-zones-admin.test.js`) : feuillet inactif → 200 ; indice, ordre et
  `actif` gardés, géométrie et marque reprises ; zone sans contour → 409 et message ; les deux tests
  C22 (`:257`, `:297`) restent verts.
- **C28** — `routes/gl/admin.js:1461-1478` ; `lib/mediaLibraryUsage.js:484-519`
  (`collectMediaLibraryUsage`, `catch (_) {}` `:509-511`) et `:415-427` (`listExistingColumns` avale
  `SHOW COLUMNS`). Rejoué par appel direct : toutes sources illisibles → aucun usage. Correction :
  `collectMediaLibraryUsage(deps, { app, cache, strict = false })` ; en strict, ni lecture ni
  écriture du cache, toute erreur remonte sauf `ER_NO_SUCH_TABLE` (1146), `rows.length >= ROW_LIMIT`
  lève « usage incomplet » ; erreur `status 503`, `code 'USAGE_ILLISIBLE'` ; la route appelle
  `{ app: 'gl', strict: true }` et répond 503 « Médiathèque non vidée : l'usage des médias n'a pas pu
  être vérifié. Réessayez. », sans rien supprimer ni journaliser ; appeler le module par objet
  (`mediaLibraryUsage.collectMediaLibraryUsage`, au lieu de la déstructuration `:44-47`) pour le
  test. **Sources manquantes** : ajouter à `GL_SOURCES` `gl_kingdom_zones.music_url`,
  `gl_kingdom_zones.music_urls_json` et `gl_chapter_markers.icon_url`. Tests :
  `tests/media-library-usage.test.js` (strict : rejet sur `SELECT` et `SHOW COLUMNS`, 1146 toléré,
  `ROW_LIMIT`, mode par défaut inchangé ; trois sources nouvelles) ;
  `tests/gl-media-library-suppression.test.js` (fonction remplacée par une qui lève, **avec** un
  média réellement utilisé en précondition : 503, liste inchangée, aucune ligne `clear_all`). Ne
  jamais lancer un `clear_all` réel hors de la base de test.
- **E33, route de détachement** — `routes/gl/admin.js:1653` (409 « aucun compte ForetMap ») et
  libellé d'audit `:1671` : par `brandText`. Après le détachement, appeler
  `revalidateAllGlSockets()` (coupure immédiate de l'ancien titulaire, en complément du lot A).
  Tests dans un fichier neuf `tests/gl-staff-detach-route.test.js` (pas
  `tests/gl-staff-login-no-takeover.test.js`, tenu par A) : message sans nom de produit en dur.
- **Fichiers autorisés** : `lib/glTenirImport.js` (`loadSpellsModifiesInterface`,
  `loadZonesDessineesEcran`, `importChasseZones` et sa fonction nouvelle), `routes/gl/admin.js`,
  `lib/mediaLibraryUsage.js` ; tests ci-dessus ; docs `docs/API.md` (`:425` géométrie seule et
  codes ; `:1534` 503 `USAGE_ILLISIBLE` ; détachement), `docs/reference/gl/carte-du-royaume.md`
  (`:112-115` : « il reprend seulement le contour du catalogue (tracé, centre, case la plus
  proche) ; l'indice, la question, l'ordre et l'activation de la zone ne bougent pas »).
- **Ne pas toucher** : `routes/gl/chapters.js`, `lib/glChaptersImport.js` (lot E), les fichiers du
  lot A.
- **Vérifications** : communes.

#### Lot E — Repères des chapitres, serveur (medium)

- **C26** (décision : avertir et confirmer, pas de refus, journal) — `routes/gl/chapters.js:896-912`
  (`DELETE /admin/markers/:markerId` : `position_marker_id` à `NULL` puis suppression, sans contrôle) ;
  `lib/glChaptersImport.js:1014-1029` (`syncReperes`) ; sans repère, l'équipe repart du départ
  (`lib/shared/glBoardPathCore.js:60-83`). Rejoué : partie `live`, 200, position `null`, aucun
  journal. **Contrat serveur** (repris par le lot F) : dans `withTransaction`, lire le repère (404
  s'il n'existe pas, au lieu de 200) ; lire `SELECT t.id, t.name, g.id, g.name, g.status FROM
gl_teams t JOIN gl_games g ON g.id = t.game_id WHERE t.position_marker_id = ? AND g.status <>
'ended' FOR UPDATE` ; s'il y a des équipes et que `req.query.confirm !== '1'` → **409**
  `{ error: "Une équipe est sur cette case : elle repartira du départ.", code: 'REPERE_OCCUPE',
equipes: [{ teamId, teamName, gameId, gameName, gameStatus }] }`, rien d'écrit ; sinon la
  suppression actuelle. Après le commit, journaliser **toute** suppression :
  `logAudit('gl_chapter_marker_delete', 'gl_chapter_marker', String(markerId), …, { req, payload:
{ chapterId, label, confirme, equipes: [{ teamId, gameId, gameStatus }] } })` (identifiants
  seulement ; patron `lib/auditLog.js:114`). Resynchronisation (§ 13.4, point 8) : dans
  `applyMarkersImport`, compter les équipes de parties non terminées posées sur les repères
  supprimés, en simulation comme en application (`report.totals.teams_reset`,
  `report.reperes_occupes`) ; dans `POST /admin/import`, si ce n'est pas une simulation et
  `markers_deleted > 0`, `logAudit('gl_chapters_import_sync_reperes', …)` ; dans le panneau
  d'import, une ligne « dont N équipe(s) renvoyée(s) au départ ».
- **C26 bis** — `routes/gl/chapters.js:646-650` : `const { insertId } = await execute(INSERT …)`,
  puis `SELECT … WHERE id = ?`.
- **Tests, rouges d'abord** : nouveau `tests/gl-chapter-marker-delete-occupe.test.js`
  (`createTenirGame`) : case occupée → 409, `equipes` rempli, rien ne change, aucun journal ;
  `?confirm=1` → 200, position `null`, une ligne `gl_chapter_marker_delete` ; case libre → 200 du
  premier coup avec journal ; partie `ended` → 200 sans confirmation ; repère inconnu → 404 ; 12
  créations parallèles → chaque réponse porte son propre libellé. `tests/gl-chapters-import.test.js` :
  aperçu `teams_reset` et journal. À adapter : `tests/gl-imports-transaction-batch.test.js` (son faux
  `queryAll`, `:63-78`, refuse toute lecture nouvelle). `tests/gl-chapters-admin.test.js:398` doit
  rester vert sans modification.
- **Fichiers autorisés** : `routes/gl/chapters.js`, `lib/glChaptersImport.js`,
  `src/gl/components/admin/GLChaptersImportExportPanel.jsx` (et son test UI s'il existe) ; tests
  ci-dessus ; docs `docs/API.md` (`:142` réponse 201, `:151` 409 `REPERE_OCCUPE` et `?confirm=1`,
  import des chapitres), `docs/reference/gl/carte-du-royaume.md` (`:116`, `:118-125` : « Supprimer
  une case où se trouve une équipe d'une partie en cours demande confirmation ; l'équipe repartira du
  départ. La suppression est notée au journal. »).
- **Ne pas toucher** : `src/gl/components/GLChapterMapStudio.jsx` (lot F), `routes/gl/admin.js`.
- **Vérifications** : communes.

#### Lot F — Hook d'enregistrement automatique et éditeurs (high)

- **E31** (régression ; décision) — `src/shared/hooks/useDebouncedAutoSave.js:194-198` (instantané
  d'une autre époque rejoué avec l'`onSave` figé), `:218`, `:322-324`. Rejoué rouge sur le hook
  actuel, vert sur l'ancien : (a) fiche plante ForetMap (`src/components/foretmap-views.jsx:124-143`,
  `:216-221`) → `PUT /api/plants/A` avec le texte de B ; (b) tutoriels G&L
  (`src/gl/components/GLTutorialsView.jsx:89-115`, `:129-133`) → deux `POST` ; (c) studio
  (`src/gl/components/GLChapterMapStudio.jsx:315-347`, `:353-362`) → deux `POST` de repère.
  Correction conforme à la décision : option booléenne du hook (nom proposé `keepQueuedOnReset`,
  défaut `false`, JSDoc : exige un `onSave` sans état) ; **par défaut**, l'effet `resetKey`
  (`:138-144`) vide la file et `executeSave` sort sans envoyer si `queued.epoch !==
epochRef.current` ; **avec l'option**, l'envoi d'une époque à l'autre est gardé et E32 corrigé
  (ci-dessous). Activée par `useAdminCrud.js:263` (`persist` pur, `createdRef` par fiche ; adapter
  les commentaires de `quitterFiche`, `:133-138`) et `useGLKingdomZoneEditor.js:293-298`
  (`saveZoneMeta` pur). Les trois écrans : (a) `editIdRef` posé au rendu ; `commitPlantForm` rend
  `null` si `editIdRef.current !== id`, au départ et dans `send` ; (b) voir E35 ; (c) ref « séance
  d'ajout » incrémentée par `toggleMarkerAddMode` (`:459-465`), capturée par `persistMarker`, marquée
  « créée » après le `POST` : un second appel de la même séance ne refait pas de `POST`. Conséquence
  acceptée (§ 13.4, point 11) : les écrans sans l'option retrouvent le comportement d'avant #826.
- **E32** — `useDebouncedAutoSave.js:196-198`, `:242`. Rejoué (avec `useAdminCrud`) :
  `PUT /T1 Un AB` jamais envoyé. Avec l'option seulement : `queuedSnapshotRef` devient une `Map`
  époque → instantané, vidée dans l'ordre d'arrivée dans le `finally` (`:246-258`) ; une erreur ne
  retire que l'entrée de l'époque en échec ; le démontage (`:322-324`) écrit l'entrée de l'époque
  courante. Mettre à jour le commentaire `:45-54`.
- **E35** — `GLTutorialsView.jsx:111` : `setDraft((d) => ({ ...d, id, slug }))` s'applique au
  brouillon courant (B). Rouge sur les deux hooks. Correction dans `persistTutorial` (même fonction
  qu'E31 (b)) : `editSessionRef` et `Map` « séance → id créé » ; la séance est capturée au départ ;
  si un id existe déjà pour elle, `PUT` au lieu de `POST` ; après le `POST`, l'id n'est posé que si
  `editSessionRef.current === séance`.
- **C26, studio** (contrat du lot E) — `GLChapterMapStudio.jsx:364-377` (`deleteMarker`) : garder la
  confirmation actuelle ; si l'appel répond `status 409` et `code 'REPERE_OCCUPE'` (`apiGL` expose
  `status`, `code`, `body`, `src/gl/services/apiGL.js:290-294`), seconde confirmation
  `confirm({ danger: true })` : « Une équipe est sur cette case (Gnomes A, partie X) : elle repartira
  du départ. Supprimer quand même ? » (pluriel si plusieurs) ; acceptée → `DELETE …?confirm=1` ;
  refusée → aucun second appel.
- **Tests, rouges d'abord** : `tests-ui/shared/useDebouncedAutoSave.test.jsx` (par défaut,
  l'instantané d'une clé quittée ne part pas ; les deux tests E25, `:122-176`, passent l'option ;
  avec l'option, k1 puis k2 partent dans l'ordre ; un échec sur k1 ne perd pas k2) ;
  `tests-ui/shared/useAdminCrud.test.jsx` (E32 : PUT de T1 en vol, frappe, `loadItem('T2')`, frappe
  → `PUT /T1 Un AB` part) ; `tests-ui/gl/useGLKingdomZoneEditor.test.js` (frappe dans A pendant son
  PUT, puis zone B : elle part pour A ; vert sur `main`, il garde l'option) ; nouveau
  `tests-ui/components/PlantManagerAutoSaveFiche.test.jsx` (montage réel de `PlantManager`, mocks de
  `PlantCatalogEntityKind.test.jsx` plus `fetchPlantDetail`) ; `tests-ui/gl/GLTutorialsView.test.jsx`
  ((b) et E35) ; nouveau `tests-ui/gl/GLChapterMapStudioAutoSave.test.jsx` ((c), POST retenu, **deux
  `act` séparés** pour le POST et le rechargement, sinon l'ancien hook paraît rouge aussi) ;
  `tests-ui/gl/GLChapterMapStudio.test.jsx` (409 → seconde confirmation → `?confirm=1` ;
  annulation → aucun second appel). Doivent rester verts sans modification :
  `GLSpellsEditorPanel.test.jsx`, `GLSpeciesEditorPanel.test.jsx`,
  `GLQcmQuestionEditorPanel.*.test.jsx`, `GLAutoSaveInFlightTyping.test.jsx`.
- **Fichiers autorisés** : `src/shared/hooks/useDebouncedAutoSave.js`,
  `src/shared/hooks/useAdminCrud.js`, `src/gl/hooks/useGLKingdomZoneEditor.js`,
  `src/components/foretmap-views.jsx`, `src/gl/components/GLTutorialsView.jsx`,
  `src/gl/components/GLChapterMapStudio.jsx` ; tests ci-dessus ; docs : `docs/reference/gl/carte-du-royaume.md`
  (une phrase : la confirmation du studio, dans la puce posée par le lot E ou à côté) ; aucun autre
  comportement documenté ne change.
- **Ne pas toucher** : les écrans qui utilisent `useAdminCrud` (lot G pour les QCM et le grimoire),
  `routes/gl/chapters.js` (lot E).
- **Vérifications** : communes ; préfixe `fix:` ; toute la suite UI.

#### Lot G — Écrans d'administration de contenus (medium)

- **E34 et N3** — `src/gl/components/GLChasseZonesEditorPanel.jsx:102-115`, `:244-253` (« Revenir au
  contour du fichier ») et `:87-99`, `:233-242` (« Effacer », § 13.4, point 10) : `useAppDialogs`,
  `confirm({ danger: true })` avant l'appel, message de réussite. Le texte parle du seul contour
  (C27, lot D) : « Le contour tracé à la main sera remplacé par celui du catalogue. » Modèle :
  `GLSpellTenirEditor.jsx:137-145`.
- **E36** (décision) — champ `PhotoUrlField` (`src/gl/components/admin/GLQcmQuestionEditorPanel.jsx:42-77`,
  branché `:169`) ; aide `appliquerChangementPhoto` (`src/gl/utils/glQcmEditorForm.js:136-150`) ;
  serveur `lib/glQcmCrud.js:224-230` (vide six métadonnées quand l'adresse change). Rejoué : une
  adresse vide part seule à 800 ms. Correction dans `PhotoUrlField` (le hook partagé n'est pas
  touché) : brouillon local (`brouillon ?? form.photo_url`) ; à la sortie du champ (`onBlur`, et
  Entrée), si l'adresse est valide, `appliquerChangementPhoto` puis `setField` de `photo_url`,
  `photo_credit`, `photo_licence`, et brouillon vidé ; l'effacement du crédit et de la licence se fait
  aussi à la sortie du champ (aujourd'hui à chaque frappe) ; adresse invalide → rien n'est enregistré,
  message affiché au prof ; brouillon remis à zéro au changement de question. Fonction pure nouvelle
  `adressePhotoValide(url)` dans `glQcmEditorForm.js` (défaut du § 13.4, point 9 : `''`, `https://`
  ou chemin commençant par `/uploads/`).
- **E37** — `src/gl/components/admin/GLSpellTenirEditor.jsx:65` (`dirty` ne sert qu'à griser
  « Enregistrer », `:397`) ; remontage par `key={selectedCode}`
  (`src/gl/components/admin/GLSpellsEditorPanel.jsx:327`, création `:312`). Correction : prop
  `onDirtyChange` ; dans le panneau, garde `confirm({ danger: true })` avant chaque geste qui démonte
  l'éditeur (clic dans la liste `:268-273`, « + Nouveau sort » `:290-295`, « + Nouveau sort du
  grimoire » `:300-302`, catégorie `:171-181`, `setCategorySlug` après confirmation), seulement si
  `selectedIsTenir || creatingTenir`.
- **Tests, rouges d'abord** : `tests-ui/gl/GLChasseZonesEditorPanel.test.jsx` (confirmation simulée,
  refus → aucun appel ; idem pour « Effacer ») ; `tests-ui/gl/GLQcmQuestionEditorPanel.photo.test.jsx`
  (change + blur ; validateur ; adresse vide puis remise → aucun PUT intermédiaire ; adresse invalide
  → aucun PUT) ; `tests-ui/gl/GLSpellTenirEditor.test.jsx` ; `tests-ui/gl/GLSpellsEditorPanel.test.jsx`
  (refus → éditeur gardé, réglages intacts ; acceptation → changement de sort).
- **Fichiers autorisés** : `src/gl/components/GLChasseZonesEditorPanel.jsx`,
  `src/gl/components/admin/GLQcmQuestionEditorPanel.jsx`, `src/gl/utils/glQcmEditorForm.js`,
  `src/gl/components/admin/GLSpellTenirEditor.jsx`, `src/gl/components/admin/GLSpellsEditorPanel.jsx` ;
  tests ci-dessus ; docs `docs/reference/gl/carte-du-royaume.md` (`:112`, confirmation),
  `docs/reference/gl/qcm-et-pedagogie.md` (`:91-94`, enregistrement à la sortie du champ, adresse
  valide), `docs/reference/gl/economie-marche-sorts.md` (`:131-142`, avertissement du grimoire).
- **Ne pas toucher** : `src/shared/hooks/*` (lot F), `lib/glQcmCrud.js`.
- **Vérifications** : communes. Les tests du lot ne doivent pas dépendre de l'envoi d'une époque à
  l'autre (le lot F change ce comportement en parallèle).

#### Lot H — Console du MJ : formulaire de partie (medium)

- **J28** — `src/gl/components/GLGameMasterConsole.jsx:273` (`persistGameEdits` sans `{ tenir }`) ;
  `src/gl/utils/glGameEditForm.js:51-55` (`chapterId` toujours envoyé en pause) ;
  `routes/gl/games.js:494-504` (en « Tenir », un chapitre différent fait refuser tout le PUT ; en jeu
  classique, il replace les équipes). Correction : `buildGameEditPayload(form, status, { tenir,
currentChapterId })` n'inclut `chapterId` que si l'option est absente ou si le chapitre diffère ;
  la console passe `{ tenir: Boolean(gameState?.tenir?.enabled), currentChapterId: game.chapter_id }`.
- **J30** — `GLGameMasterConsoleActiveGameBanner.jsx:419-423` : texte selon
  `editGameForm.boardMovementMode` (`'numbered_path'` : « case départ du nouveau plateau » ; sinon :
  « les équipes n'auront plus de position ; posez-les sur le nouveau plateau »).
- **P4** (décision) — le menu (`GLGameMasterConsoleActiveGameBanner.jsx:131-136`) appelle
  `setEditGameForm`, puis l'enregistrement automatique (`GLGameMasterConsole.jsx:287-293`) envoie
  `PUT /api/gl/games/:id`. Rejoué : aucune confirmation. Correction **dans la bannière, au choix du
  menu** (pas dans `onSave`) : si `isPaused && !tenirMode && chapterEditable && nextId &&
nextId !== String(game.chapter_id)`, `await confirm(…)` avec le message du mode (« Les équipes
  repartiront de la case départ du nouveau plateau. » ou « Les équipes n'auront plus de position sur
  le nouveau plateau. ») ; refus → `setEditGameForm` n'est pas appelé, rien ne part ; on compare à
  `game.chapter_id` (revenir au chapitre d'origine ne demande rien).
- **N2** — `GLGameMasterConsole.jsx:278-279` (`setEditGameForm(nextForm)` sans fusion), clé
  `gameFormKey` (`:220-227`) qui contient le formulaire sérialisé. Rejoué : nom tapé, PUT en vol,
  chapitre choisi ; la réponse ramène le menu au chapitre 1. Correction (§ 13.4, point 12) :
  `mergeAutoSaveForm(current, sent, serverForm)` dans `persistGameEdits`, et une clé de remise à zéro
  limitée à `game.id` (ou une remise qui fusionne tant que `game.id` ne change pas).
- **Tests, rouges d'abord** : `tests-ui/gl/glGameEditForm.test.js` (chapitre identique omis ; « Tenir »
  en pause omis ; tests sans option verts) ; `tests-ui/gl/GLGameMasterConsoleActiveGameBanner.test.jsx`
  (`:76-80` cherche /case départ/ avec un formulaire en déplacement libre : à adapter ; confirmation :
  refus, acceptation, « Tenir », brouillon, même chapitre) ; `tests-ui/gl/GLGameMasterConsole.test.jsx`
  (contenu du PUT, J28 ; N2 avec un harnais qui garde `gameState`). À repasser :
  `GLGameMasterConsoleTenirEcrans.test.jsx`.
- **Fichiers autorisés** : `src/gl/components/GLGameMasterConsole.jsx`,
  `src/gl/utils/glGameEditForm.js`, `src/gl/components/mj/GLGameMasterConsoleActiveGameBanner.jsx` ;
  tests ci-dessus ; doc `docs/reference/gl/guide-du-mj.md` (`:50-54`, la confirmation).
- **Ne pas toucher** : `routes/gl/games.js`, `src/shared/hooks/*`.
- **Vérifications** : communes + e2e G&L (`gl-demo-modes` passe par la console).

#### Lot I — Front de jeu et temps réel (high)

- **J26** — `lib/glQuestionCaseFermee.js:84-92` (seule condition : la dernière présentation est
  `marker_question_presented`) ; `useGLMarkerArrival.js:215-224` (`closeQuestionPopover`) et
  `useGlQuestionDeCase.js:132-140` (`fermer`) envoient `{ markerId, teamId }` ; route
  `routes/gl/games/tenir.js:421-468`. Rejoués : le prof ferme la question que la tablette vient de
  présenter → 1 `question_case_fermee` (attendu 0) ; symétrique : la tablette ferme après « Autre
  question » du prof → 1. Correction : `fermerQuestionDeCase({ …, questionCode = null })` exige que
  la dernière présentation soit `marker_question_presented`, **de l'acteur qui ferme**
  (`actor_type`/`actor_id`, stables : `lib/glActeur.js:85`, `:102`, `:121-123`), et, si
  `questionCode` est fourni, de même `payload.questionCode` ; la route transmet `req.body.questionCode`
  (chaîne nettoyée, facultative pour les clients en cache) et rend la main comme avant même si
  `fermee: false` ; les deux hooks envoient `questionCode`. Ne pas toucher `markers.js`.
- **J29** — `src/gl/hooks/useGlGameJournal.js:18-36`, `:57-68`. Rejoués : (a) réponse « toutes
  équipes » tardive sur la vue « équipe 5 » ; (b) rechargement différé armé avant le changement de
  filtre. Correction : `reloadSeqRef` (patron `useGlGameRuntime.js:227-240`) : réponse, erreur et
  `setLoading(false)` seulement si la requête est la dernière ; le nettoyage de l'effet temps réel
  efface `reloadDebounceRef.current` (ou `onEvent` appelle `reloadRef.current()`).
- **A26** — client `src/gl/realtime/glSocketClient.js:112-151`, `:229-309` (aucun appelant de
  `onRefused`, `resubscribeGlGame`, `isGlGameSubscriptionRefused`) ; serveur `lib/realtime.js:584-645`
  (aucun accusé d'un abonnement accepté). Rejoué : après acceptation, 0 relecture, partie toujours
  « refusée ». Correction : serveur, `socket.emit('gl:game:subscribed', { gameId })` après la pose de
  la salle de partie (`:602`) et `gl:class:subscribed` pour la classe (`:632`) ; client : écouter les
  deux, `onRoomBack` (refus effacé puis `onRetour` des abonnés ; `onRoomAlive` y passe aussi),
  écouteurs `{ onRefused, onRetour }`, et `detail.reessayer()` passé à `onRefused` (les composants
  n'importent pas `resubscribeGlGame` : cinq tests simulent `glSocketClient` sans lui). Abonnés à
  brancher : `useGlGameRuntime.js:258` (`onRefused` : message puis relecture, `reessayer()` si elle
  réussit ; `onRetour` : `reloadGame()`), `useGlGameJournal.js:54` (`onRetour` : `reload()`),
  `GLTeamSessionView.jsx:80` (relecture : 401 → écran de fin existant ; 200 → `reessayer()`),
  `GLProjectionView.jsx:242`, `useGLSpellCast.js:157`, `useGLMarketTrade.js:96` (salle de classe,
  `scheduleRefreshAll()`). Message unique dans un fichier neuf `src/gl/constants/tempsReel.js`,
  affiché par l'état d'erreur existant de chaque écran : proposé « Cet écran ne reçoit plus la partie
  pour l'instant. Il réessaie tout seul. » (relu par `gl-relecteur-garde-fous`). Corriger au passage
  le commentaire `lib/realtime.js:414`.
- **Tests, rouges d'abord** : `tests/gl-tenir-question-case-fermee.test.js` (les deux rejeux ; le
  prof présente X puis Y : fermer avec X ne fait rien, avec Y écrit) ; `tests/gl-realtime.test.js` ou
  `tests/gl-realtime-revalidation.test.js` (accusé émis à l'acceptation, rien sur un refus, joueur
  retiré puis remis reçoit l'accusé) ; `tests-ui/gl/useGlQuestionDeCase.test.jsx` (corps exact
  `:47`, `:64`, `:113`) ; `tests-ui/gl/useGLMarkerArrival.test.js` ; nouveau
  `tests-ui/gl/useGlGameJournal.test.jsx` (J29 (a) et (b), et retour en salle) ;
  `tests-ui/gl/glSocketClient.test.jsx` (accusé après refus → `onRetour`, `isRefused` faux ; accusé
  sans refus → rien ; évènement après refus → `onRetour` ; `reessayer()` ; mêmes cas pour la
  classe) ; `tests-ui/gl/useGlGameRuntime.test.jsx`, `tests-ui/gl/GLTeamSessionView.test.jsx`,
  `tests-ui/gl/GLProjectionView.test.jsx` (sa simulation de `subscribeGlGame` doit capter les
  options), `tests-ui/gl/useGLSpellCast.test.jsx`, `tests-ui/gl/useGLMarketTrade.test.jsx`.
- **Fichiers autorisés** : `lib/glQuestionCaseFermee.js`, `routes/gl/games/tenir.js`,
  `src/gl/hooks/useGLMarkerArrival.js`, `src/gl/hooks/useGlQuestionDeCase.js`,
  `src/gl/hooks/useGlGameJournal.js`, `src/gl/realtime/glSocketClient.js`, `lib/realtime.js`,
  `src/gl/hooks/useGlGameRuntime.js`, `src/gl/hooks/useGLSpellCast.js`,
  `src/gl/hooks/useGLMarketTrade.js`, `src/gl/components/tenir/GLProjectionView.jsx`,
  `src/gl/components/tenir/GLTeamSessionView.jsx`, `src/gl/constants/tempsReel.js` (nouveau) ;
  tests ci-dessus ; docs `docs/API.md` (`:412` corps `{ markerId, teamId?, questionCode? }` et « par
  le même acteur » ; `:2236-2237` accusés `gl:game:subscribed`, `gl:class:subscribed`),
  `docs/reference/gl/guide-du-mj.md` (`:121`), `docs/reference/gl/deroule-partie.md` (`:178-179`).
- **Ne pas toucher** : `lib/glTour.js`, `routes/gl/games/markers.js` (lot B, ou personne).
- **Vérifications** : communes + e2e G&L + `gl-relecteur-garde-fous` (message de A26).

#### Lot J — Contenus de zone : report des corrections de prod (medium)

La prod est **déjà corrigée** (§ 13.6) : le lot n'écrit rien en prod et n'appelle pas le connecteur.

- **C25** — Créer `migrations/405_gl_zones_retours_corriges_prod.sql` avec, **tels quels**, les dix
  `UPDATE` du § 13.6 (chacun gardé par `BINARY` sur l'ancien texte exact : sans effet en prod,
  idempotent ailleurs). Rejoué par la revue sur le banc : chaque `UPDATE` prend une ligne, un second
  passage aucune. Les anciens textes ne se trouvent que dans `migrations/404_…`,
  `tests/fixtures/gl-questions-zones-p2-p4.json` et, pour QCM0195, `data/gl/tenir/qcm-feedbacks-zones.json`.
- **Fixtures et fichier de retours** : dans `tests/fixtures/gl-questions-zones-p2-p4.json`, porter
  les dix nouveaux textes (GQCM9305 `feedback_a`, `feedback_c` ; QCM0182 `feedback_e` ; QCM0195
  `feedback_c` ; QCM0037 `feedback_b`, `feedback_correct`, `question` ; QCM0009 `feedback_correct`,
  `question` ; QCM0364 `feedback_d`). Dans `data/gl/tenir/qcm-feedbacks-zones.json`, QCM0195 `c`.
  `tests/fixtures/gl-questions-reecrites-prod-p1-2026-12-01.json` ne contient aucun des six codes :
  **rien à y changer**.
- **Pièges** : (1) `tests/gl-migration-zones-reecritures.test.js` rejoue la 404 seule et compare à la
  fixture : il doit rejouer la 404 **puis** la 405 avant de comparer (et vérifier qu'un second
  passage ne change rien). (2) `scripts/generate-gl-migration-404-zones.js --check` régénère la 404
  depuis la fixture : la 404, déjà appliquée en prod, ne doit **pas** changer. Le générateur annule
  donc, avant de générer, les remplacements de la 405 (lus dans le fichier : nouveau texte → ancien),
  et son en-tête le dit ; `--check` reste vert. (3) Les tests de contenu qui lisent la fixture
  (`tests/content/gl-cases-adresse.test.js`, `gl-zones-piste-reponse.test.js`,
  `gl-zones-indice-reponse.test.js`) et `tests/content/gl-tenir-feedbacks.test.js`,
  `gl-tenir-donnees.test.js` doivent rester verts ; si l'un échoue, s'arrêter et le signaler.
- **Photo de QCM0037** : ne pas y toucher (§ 13.4, point 2) ; la citer dans la PR.
- **Tests, rouges d'abord** : `tests/gl-migration-zones-reecritures.test.js` (état final = fixture
  mise à jour, rouge tant que la 405 n'existe pas) ; un test de la 405 seule (gardes : un texte
  retouché entre-temps n'est jamais écrasé), dans ce même fichier ou dans un fichier neuf
  `tests/gl-migration-405-retours-zones.test.js`.
- **Fichiers autorisés** : `migrations/405_gl_zones_retours_corriges_prod.sql` (nouveau),
  `tests/fixtures/gl-questions-zones-p2-p4.json`, `data/gl/tenir/qcm-feedbacks-zones.json`,
  `tests/gl-migration-zones-reecritures.test.js`, `scripts/generate-gl-migration-404-zones.js`,
  `tests/gl-migration-405-retours-zones.test.js` (nouveau) ; doc `data/gl/tenir/README.md` seulement
  si la section des retours de zone cite un texte changé.
- **Ne pas toucher** : `migrations/404_gl_zones_reecritures_prod.sql`, `data/gl/tenir/chasse-zones.json`.
- **Vérifications** : communes (dont `npm run test:content` et l'import strict à blanc des catalogues,
  `/gl-verif`) + `gl-relecteur-science` sur les dix textes (déjà relus avant la prod : la relecture
  vérifie la copie exacte et la cohérence avec les fiches).

#### Lot K — Tests instables (medium)

- **T5** — `tests/gl-tour-phases.test.js:125` attend `4 + 4` ; la base neuve porte `{1:3,…}`
  (migration 338, choix E1). Rejoué : seul → 3 échecs ; après `gl-tenir-import` → 3 échecs ; après
  `gl-settings-cache` et `gl-tenir-import` → vert. Correction : dans `before()`, lire puis fixer
  `gameplay.tenir_voile_bonus_par_plateau` à la valeur E1 `{1:3,2:4,3:5,4:6}` par `setGlSetting`
  (`tests/helpers/glTenirFixtures.js:46`), attendre `4 + 3` (ou `4 + souffle.bonus`, que la réponse
  porte, `lib/glTour.js:693`) et corriger le commentaire ; dans `after()`, restaurer (ou supprimer la
  ligne si elle était absente). Accessoires : `tests/gl-settings-cache.test.js:18` restaure ce qu'il
  efface ; `tests/gl-voile.test.js:66-70` restaure la valeur au lieu de supprimer la ligne ;
  `data/gl/tenir/exemple/reglages-defaut.json:41-46` aligné sur E1 **dans le même commit** que
  `gl-tour-phases` (seul, il fait rougir la suite complète).
- **T6** — `e2e/gl-tenir-trame-ordre-main.spec.js:146`, `:190-201` : « Tout accepter » n'accepte que
  la première demande d'une équipe (A17, `lib/glGuestToken.js:135-175`) et répond 200 avec
  `acceptees: 0`. Correction : pour la seconde tablette, `GET /tenir/sessions`, prendre la demande de
  l'équipe, `POST /tenir/sessions/:id/accepter` par le prof (`routes/gl/class-link.js:206-232`) ;
  l'assertion `repondre` reste après l'acceptation.
- **T7** — `tests/gl-players-import-class-resolution.test.js:26-33`, `:56`, `:76` laisse deux classes
  `is_demo = 1`, un joueur `retenu…` et une ligne `users` `gl_bridge` ; `findGlDemoClass`
  (`lib/gl/demoGame.js:56-60`) prend la plus ancienne. Correction : `after()` qui supprime, dans
  l'ordre, le joueur, sa ligne `users` (patron `purgeDemoFixtures`, `tests/gl-demo-game.test.js:58-70`),
  puis les classes dont le nom contient le tampon du test (clés étrangères vers `gl_classes` :
  `gl_players`, `gl_games`, `gl_class_links`, `gl_market_*`, `external_groups`,
  `gl_class_pairing_locks`).
- **Preuve attendue** : `gl-tour-phases` vert seul sur une base neuve, et dans la suite complète ;
  `npm test` puis `npx playwright test e2e/gl-demo-modes.spec.js e2e/gl-tenir-trame-ordre-main.spec.js
--trace off` verts sur la même base.
- **Fichiers autorisés** : `tests/gl-tour-phases.test.js`, `tests/gl-settings-cache.test.js`,
  `tests/gl-voile.test.js`, `data/gl/tenir/exemple/reglages-defaut.json`,
  `e2e/gl-tenir-trame-ordre-main.spec.js`, `tests/gl-players-import-class-resolution.test.js`.
- **Ne pas toucher** : tout code applicatif (`lib/gl/demoGame.js` compris).
- **Vérifications** : communes + e2e G&L ; préfixe `test(gl)`.

### 13.6 Opérations de production déjà faites (01/12, ne pas refaire)

**C25** : le 1er décembre 2026, l'orchestratrice a corrigé en prod, avec l'accord du prof et après
relecture scientifique, 8 retours et 2 énoncés de questions de zone. SQL exact appliqué, à reprendre
tel quel dans la migration 405 (lot J) :

```sql
UPDATE gl_qcm_questions SET feedback_a = 'Endémique veut dire qu''elle ne pousse nulle part ailleurs dans le monde. Alors, d''où pourrait-elle revenir ?' WHERE question_code = 'GQCM9305' AND BINARY feedback_a = BINARY 'Endémique veut dire qu''elle ne pousse dans aucun autre pays. Alors, d''où pourrait-elle revenir ?';
UPDATE gl_qcm_questions SET feedback_c = 'Une plante endémique d''ici ne vit qu''autour de la Méditerranée, pas en Amazonie. Relis le mot dans le glossaire.' WHERE question_code = 'GQCM9305' AND BINARY feedback_c = BINARY 'Une plante endémique ne vit qu''à un seul endroit. Relis le mot dans le glossaire.';
UPDATE gl_qcm_questions SET feedback_e = 'Le brame est un message entre cerfs, pas un réveil pour la forêt. À qui s''adresse-t-il, en automne ?' WHERE question_code = 'QCM0182' AND BINARY feedback_e = BINARY 'Personne ne dort à cette saison. À qui s''adresse ce cri ?';
UPDATE gl_qcm_questions SET feedback_c = 'À l''ombre du sous-bois, leurs feuilles fabriquent trop peu de sucre pour fleurir encore. Relis leur fiche : que font-elles de leurs réserves ?' WHERE question_code = 'QCM0195' AND BINARY feedback_c = BINARY 'Sans lumière, une fleur ne fabrique plus assez de sucre. Relis leur fiche : que font-elles de leurs réserves ?';
UPDATE gl_qcm_questions SET feedback_b = 'Sèche, elle peut rester des années sans s''abîmer. Ce qui presse, c''est autre chose : quoi, après une averse au désert ?' WHERE question_code = 'QCM0037' AND BINARY feedback_b = BINARY 'Le vent l''a roulée pendant des années, sans dommage. Ce qui presse, c''est autre chose : quoi, après une averse au désert ?';
UPDATE gl_qcm_questions SET feedback_correct = 'Oui : la nuit, il a moins chaud et perd moins d''eau à haleter. Ses proies, insectes et petits rongeurs, sortent aussi au frais : il trouve alors sa nourriture et l''eau qu''elle contient.' WHERE question_code = 'QCM0009' AND BINARY feedback_correct = BINARY 'Oui : la nuit, il perd moins d''eau à transpirer et à haleter. Ses proies, insectes et petits rongeurs, sortent aussi au frais : il y trouve sa nourriture et l''eau qu''elle contient.';
UPDATE gl_qcm_questions SET feedback_d = 'Le lynx ne devient pas blanc : en hiver, son pelage s''épaissit et devient plus gris. Que permet une année riche en lièvres ?' WHERE question_code = 'QCM0364' AND BINARY feedback_d = BINARY 'Le lynx ne blanchit pas comme le lièvre. Pense à sa famille.';
UPDATE gl_qcm_questions SET feedback_correct = 'Oui : au désert, le sol se dessèche en quelques jours. La plante libère ses graines tant qu''il y a de l''eau : elles ont alors le temps de germer.' WHERE question_code = 'QCM0037' AND BINARY feedback_correct = BINARY 'Oui : au désert, le sol se dessèche en quelques jours. La plante libère ses graines tant qu''il y a de l''eau, pour qu''elles aient le temps de germer.';
UPDATE gl_qcm_questions SET question = 'Quand la pluie tombe enfin, la boule sèche s''ouvre en quelques heures. Pourquoi est-ce utile d''aller si vite ?' WHERE question_code = 'QCM0037' AND BINARY question = BINARY 'Quand la pluie tombe enfin, la boule sèche s''ouvre en quelques heures. Pourquoi a-t-elle intérêt à faire vite ?';
UPDATE gl_qcm_questions SET question = 'Le fennec ne boit presque jamais. À quel moment de la journée chasse-t-il le plus ?' WHERE question_code = 'QCM0009' AND BINARY question = BINARY 'Le fennec ne boit presque jamais. À quel moment de la journée a-t-il intérêt à chasser ?';
```

Aucune autre opération de production. La photo de QCM0037 (lotus) n'a pas été changée (§ 13.4,
point 2).

> **Mise à jour du 03/12** : phrase dépassée. Après cette liste, la photo de QCM0037 a été remplacée
> en prod avec l'accord du prof (rose de Jéricho, _Anastatica hierochuntica_) ; la migration 405 la
> reporte dans le dépôt (§ 13.4, point 2).
