---
name: gl-tenir-moteur
description: Carte du tour de la mouture « Tenir à deux » de Gnomes & Licornes — phases, surfaces, droits rejoués par le serveur (glTenirPermissionsCore), transactions, grand livre des bourses, évènements et libellés du journal, temps réel, chronométrage, sabliers. À lire avant de brancher un nouveau geste, une route de partie, un réglage ou un évènement dans lib/glTour.js, lib/glChasse.js, lib/glSpellCast.js ou routes/gl/games/.
---

# « Tenir à deux » — carte du tour

Dossier technique complet : `docs/GL_TENIR_A_DEUX.md`. Règles : `docs/GL_TENIR_A_DEUX_REGLES.md`.

## Une partie « Tenir »

`isTenirGame(settings, game)` = réglage `gameplay.tenir_enabled` **et** `gl_games.tenir_profil`
(`complet` | `court` ; le profil `prologue` a disparu). Réglages résolus : défauts ←
`gl_settings` ← écarts du profil ← surcharges de la partie ← escalier du chapitre 1
(`resolveTenirSettings`, clés `OVERRIDABLE_KEYS` de `lib/glTenir.js`).
Un réglage nouveau se déclare à quatre endroits : `DEFAULT_GAMEPLAY`, `TENIR_SETTING_KEYS` et le
registre de `lib/glSettings.js`, puis `data/gl/tenir/reglages-defaut.json` (et son jumeau
`exemple/`), avec un `INSERT IGNORE` du défaut en migration.

## L'escalier du chapitre 1 (ensemble unifié, M8)

Au plateau 1, les règles s'ouvrent en **cinq** séances : 1 avancer, chercher, défis de la
Trame ; 2 tenir, l'erreur du jour, le défi de case ; 3 le voile, la page témoin ; 4 trois sorts,
la jauge de Lumière ; 5 le Marché, les derniers sorts.

- Cœur pur `src/shared/glTenirEscalierCore.js` (miroir `lib/shared/`) : `escalierPourTour`,
  `etatEscalier`, `moduleOuvert(resolved, module)`, `sortOuvert(resolved, code)`.
- Le **pas** vit dans les surcharges de la partie (`escalier`, `escalier_pas`) : posé par
  `POST /api/gl/games` au plateau 1 (réglage `tenir_escalier`), + 1 à la clôture d'un tour, + 1
  sur `POST …/tenir/escalier/suite` (`lib/glEscalier.js › avancerTx`), jamais en arrière.
- **Une marche par jour** : à la clôture d'un tour, rien ne monte si la dernière montée (dernier
  évènement `escalier_pas`, ou création de la partie) a moins de 12 h — comparé **en SQL**
  (`derniereMonteeDePlusDUnJourTx`), jamais un `new Date()` contre une colonne écrite par
  `NOW()`. « Ouvrir la suite » n'est pas bridé. Un test ou le banc vieillit ces dates par SQL.
- **Sort éteint par un réglage** : `SORTS_A_REGLAGE` du cœur (`SL005` → `relance`, réglage
  `gameplay.tenir_relance`, éteint par défaut). `sortOuvert` le ferme, escalier ou non ; le sort
  reste au catalogue. Tout lecteur qui sert un sort à un écran passe par `sortOuvert`
  (`buildSortsParMoment`, `game.chapter_spells`, `relanceDisponibleTx`, la ligne d'Olu
  `lignesServies`). Éteint, aucun jet n'est mis en suspens.
  `PUT /tenir/profil` ne choisit jamais le pas.
- `resolveTenirSettings` ferme déjà `voile`, `marche` et `olu_erreur_du_jour` : une règle qui lit
  ces réglages n'a rien à faire. Pour le reste, appeler `moduleOuvert` (`tenir`, `lumiere`,
  `page_temoin`) ou `sortOuvert` : refus 409 `ESCALIER_FERME` / `SPELL_ESCALIER`.
- Une nouveauté de chapitre 1 se range sur une marche du cœur ; l'écran **masque** ce qui n'est
  pas ouvert (jamais de bouton grisé). Le banc ne monte pas l'escalier par défaut
  (`escalier: false`) : scénario `escalier` pour l'éprouver.

## Phases et surfaces

- Phases d'un tour : `ouverture → jeu → souffle → clos` (`ouvrirTourTx`, `changerPhaseTx` de
  `lib/glTour.js`). La clôture du chapitre (`POST /end`, `lib/glSeuil.js`) ferme le tour : à
  l'écran, c'est **le camp** (le fichier garde son nom technique).
- Présences : chacun est présent par défaut (`lib/glPresences.js`) ; aucune confirmation, aucune
  demande. Le Retrait est levé pour tous au passage en `clos`.
- File du prof (`lib/glDemandes.js`) : `des_a_valider`, `jet_en_suspens`, `sort_a_appliquer`
  (« Sort à honorer »), `plume` (« Lettre à relire »), `mentorat`, `chimere`, `defi_case`,
  `nommer`. Sorties automatiques dans `solderAttentesDeSeanceTx` (`lib/glTour.js`).
- Surfaces : `tableau` (le prof porte les gestes de l'équipe active), `tablette`, et `hybride`
  (anciennes parties seulement : plus proposée par les sélecteurs) (`resolveSurface`). Au
  tableau, rien ne change sans décision.
- Chaque phase est chronométrée (`gl_game_round_phases`, `lib/glRoundPhases.js`).
- Sabliers : `lib/glSablier.js` + `src/shared/glSablierCore.js`, composant `GLSablier`.

## Droits : le serveur rejoue, l'écran masque

Noyau pur `src/shared/glTenirPermissionsCore.js` (miroir `lib/shared/`) :

- `resolveTenirPermissions({ surface, phase, actorKind, … })` → `jeter` (un sort), `lancer`
  (les dés), `repondre`, `fouiller`, `lire`, `tenir` (faire tenir une page lue : fermé à la
  séance 1 de l'escalier, prof compris), `marche`… ;
- `isSortPermisSurSurface` : au tableau, un élève ne lance pas un sort de la phase `jeu`.

Côté serveur : `assertActionOuverte` (`lib/glTour.js`) pour lancer / répondre / fouiller,
`resolveLectureContext` pour lire et tenir, `assertTenirSurfacePermission`
(`lib/glSpellCast.js`) pour les sorts. Refus : 403 `TENIR_PERMISSION`, 409 `TENIR_PHASE`.
Les routes prof portent `requireGlPermission('gl.game.manage')`.

L'écran lit les droits servis (`tenir.permissions`) et **cache** un geste fermé : il ne l'ouvre
jamais, et ne le montre plus grisé.

## Plusieurs appareils par équipe (ensemble unifié, M13)

Une équipe joue sur plusieurs écrans (tablettes de classe, comptes de ses élèves). L'état vit
dans `gl_team_etat` (une ligne par équipe, née à son premier geste) — **jamais dans `gl_teams`**,
dont les transactions du moteur verrouillent la ligne (un compteur posé dessus s'y interbloquait).

- Cœur pur `src/shared/glMainCore.js` (miroir `lib/shared/`) ; serveur `lib/glEquipeEtat.js`.
- **`gardeDEquipe({ prend?, rend?, sansMain? })`** se pose sur une route d'équipe, après le
  middleware d'authentification. Elle fait trois choses pendant un tour ouvert d'une partie
  « Tenir » (et laisse passer sinon) :
  1. **version d'état** : l'écran envoie la version vue (`X-GL-Etat-Version`) ; un `UPDATE`
     conditionnel l'avance — périmée, 409 `ETAT_PERIME`, sans perte. Un geste que le moteur
     refuse rend sa version ; un geste abouti rend `etatVersion` dans sa réponse ;
  2. **la main** : `prend: 'repondre' | 'fouiller' | 'tenir' | 'sort'` la prend pour 60 s au
     plus ; `rend: true` la rend à la fin du geste (la route peut poser
     `req.glGarde.rend = false` pour la garder : une fouille qui ouvre une question). Un autre
     appareil reçoit 409 `MAIN_AILLEURS`. Elle se rend aussi à l'échéance, sur
     `POST …/tenir/main/rendre`, à la déconnexion de la socket, au changement de phase ;
  3. **absent spectateur** : compte d'élève absent du tour ou en retrait → 403 `SPECTATEUR`.
- Le prof n'est jamais retenu ; son geste pour une équipe avance la version. Un geste
  **personnel** (sa part d'un pot, « pas moi ») ne passe pas par la garde.
- **Bourses au propriétaire** : une tablette d'équipe ne touche la bourse de personne
  (`resolveActingPlayer` → 403 `BOURSE_AU_PROPRIETAIRE` ; Marché fermé aux sessions d'équipe).
  « Qui agit ? » a disparu.
- **Sessions protégées** (`lib/glGuestToken.js`) : `issueTeamSession` rend une **demande**
  (`accepted_at` nul, deux minutes) ; `acceptTeamSessions` la fait valoir 3 heures. En test :
  `ouvrirTablette` (`tests/helpers/glTenirFixtures.js`) rend une tablette déjà acceptée.
- Écran : bloc `tenir.equipe` (`version`, `main`, `appareils`), `tenir.spectateur`, signal socket
  `gl:game:equipe` (sans donnée : on recharge), `GLEquipeAppareils`.
- Un geste d'équipe nouveau : poser `gardeDEquipe()` sur sa route, et rien d'autre.

## Les écrans de séance (20 novembre 2026)

Trois écrans, aucune règle : ils rangent ce que le serveur sert. Rien n'y ouvre un geste.

- **Écran d'équipe** — `GLTenirEcranEquipe` (`src/gl/components/tenir/`), le même aux deux
  points de montage : `GLTeamSessionView` (tablette, tour ouvert ou non) et l'onglet du plateau
  d'`AppGL` (compte d'un élève). Il reçoit le plateau par sa prop `board`
  (`<GLMapView presentation="tenir" />`) et assemble `GLTenirBandeau` (phase, sablier, bourses,
  bouton du tiroir, icône « Relire l'écran »), `GLTenirMoment` (la carte du moment) et
  `GLTenirTiroir` (cases à venir, réserve, défi, présences ; « Lire » y montre la seule liste
  « À faire tenir » quand plusieurs pages attendent). Une page ouverte est `GLPageFeuille`, par-dessus l'écran : une
  question ou une péripétie la ferme.
- **La carte du moment** est une fonction pure : `momentDeLEquipe(entrée)` de
  `src/gl/utils/glTenirMoment.js` rend **un seul** état, le premier vrai de `ETATS_DU_MOMENT`
  (`peripetie`, `main_ailleurs`, `appareil`, `question`, `trouvaille`, `coup_de_main`, `jet_suspens`, `saisie_des`,
  `jet_attente`, `retour`, `geste`, `sonde`, `suivante`, `joue`, `souffle`, `camp`, `clos`,
  `attente`). Le gros bouton suit `ORDRE_DES_GESTES` (`repondre`, `lancer`, `sonder`,
  `fouiller`, `lire`, `jeter`), puis `PUCES_MAX` puces. **La sonde n'est jamais un bouton** :
  quand `sonder` vient en tête (ni question, ni dés), la carte passe à l'état `sonde`
  (« Sondez le paysage : touchez un dessin. », `TEXTES_DU_MOMENT.sonde`), le plateau s'arme
  seul (`useGlChasse().sondeMode`) et le toucher envoie `{ x, y, sonde: true }` ; fouiller,
  lire et les sorts restent en puces. `jet_suspens` n'existe que Relance allumé. `suivante`
  n'existe qu'au poste du prof (bloc « Équipe active »). Les
  gestes ouverts viennent de `maintenantVousPouvez` (`src/shared/glSortMomentsCore.js`). **Un
  état nouveau a toujours une sortie** (geste, temps réel ou « Continuer »).
- **Toute la logique de l'écran** (instantané du tour, question de case, Olu, péripétie, état
  périmé, main, version d'état, présences, jet en suspens) vit dans le hook `useGlTenirEquipe`
  (`src/gl/hooks/`). `useGlTempsReelCoupe` dit quand le socket est coupé depuis plus de 4 s.
- **Un seul écran d'équipe** (décision du 23/11/2026) : l'ancien écran empilé a disparu. En
  surface `tableau`, le serveur n'ouvre aucun geste à l'équipe ; la carte dit « Le tour se joue
  au tableau. ».
- **Au tableau, le poste du prof** : `GLTourScreen` monte `GLTourEquipeActive` (bloc « Équipe
  active ») — l'écran d'équipe avec `agirPourEquipe` : chaque geste porte le `teamId` de l'équipe
  active (`useGlChasse`, `useGlTenirTour`, `useGlQuestionDeCase`, option `teamId`), les bourses
  sont masquées, le plateau n'ouvre aucune fenêtre. `finDuTour` donne à la carte son état
  `suivante` (« Équipe suivante » ; « Le voile avance » pour la dernière équipe), « Passer » et
  « Passer la question ». Le serveur refuse de passer la main sur une question de case sans
  aucune réponse (409 `QUESTION_DUE`, `equipeSuivanteTx`). Au tableau, une équipe a toujours la
  main pendant un tour ouvert : `ouvrirTourTx` la pose, `assurerEquipeActiveTx` aussi quand la
  surface passe au tableau en cours de tour (`/tenir/surface`, `PUT /tenir/profil`) ; sinon la
  console propose « Donner la main à … ». Une carte d'équipe sans la main ne montre pas de dés. Un geste nouveau de l'écran d'équipe
  doit donc passer son `teamId` quand le hook en reçoit un.
- **Plus de fenêtre du plateau en « Tenir »** : `markerArrivalEnabled` est faux pour une
  tablette, un compte d'élève, le bloc et la projection (`computeMarkerArrivalEnabled`) ; seul
  le plateau du prof garde la sienne. Le moteur applique lui-même la case de chaque arrivée.
- **Un geste nouveau à l'écran** : son droit dans `maintenantVousPouvez`, sa place dans
  `ORDRE_DES_GESTES`, son libellé dans `glTenirMoment.js` (au « vous » : le test de contenu
  `tests/content/gl-adresse-ecran-equipe.test.js` relit ces fichiers), `data-geste="<geste>"`
  sur le bouton. Tests : `tests-ui/gl/glTenirMoment.test.js`, `GLTenirEcranEquipe.test.jsx`.
- **Phases en mots d'élève** : `src/gl/constants/tenirPhases.js` (`PHASE_ELEVE`,
  `PHASE_CONSOLE`, `titreDuTour`), seule source pour l'écran d'équipe, la projection et la
  console.
- **Projection** — `GLProjectionView` (mode tableau, `presentation="projection"` : un plateau
  sans aucun bouton) ; les faits marquants viennent de `GLTourJournal` (prop `marquants`,
  liste `FAITS_MARQUANTS`). Jamais une bourse ni la réserve.
- **Console** — `GLTourScreen` déclare le **mode séance** (`useDeclarerModeSeance`,
  `src/gl/utils/glModeSeance.js`) : `GLTopBar`, le titre, la carte de la partie et les onglets de la console
  s'effacent, le bandeau du tour (une ligne, collante) porte le geste du moment et « Menu », qui les rend.
  L'appel est `GLTourAbsences` (une grille de prénoms, chaque toucher part tout de suite). Les morceaux paresseux de
  la console passent par `lazyAvecReprise` ; une panne réseau rend une phrase française selon
  la session (`glNetworkFailureMessage`, `messagePourEquipe` pour un écran d'équipe).
- **Table de jeu** (`modules.table_de_jeu_enabled`, défaut vrai ; `docs/GL_TABLE_DE_JEU.md`) :
  habillage, plateau gravé, plumes de l'oiseau (`GLPlume`, `GLChasseLayer`), moments forts, sons
  du tour (`useGlTourSons`). Coupé, l'affichage d'avant ; jamais au poste du prof. Aucune règle
  n'y vit : un geste nouveau se branche sur le moteur, pas sur l'habillage.
- Mises en page : blocs « Écran d'équipe en trois choses », « Mise en page de l'écran
  d'équipe » et « Projection, mode tableau » à la fin de `src/gl/styles/gl-tenir.css`. Points
  de bascule de `src/shared/breakpoints.js` seulement ; pas de `style={{ … }}` nouveau.

## Les pages qui arrivent (chantier « pages », 12/2026)

- **Trouver** (fouille, fiche, défi, sort) et **recevoir** (Passeur, page tenue, offre, prologue) sont deux chemins :
  une page reçue passe par `recevoirPage` (`lib/glLoreFeuillets.js`), qui n'accorde rien. Un compteur ou un badge
  nouveau écarte ces sources tant que la page n'est pas lue (`lib/glRewardsMetrics.js`, `lib/glVoyageur.js`).
- **Au tableau, tour clos ou sans tour**, le compte d'un élève lit et tient (`DEC-179`) ; la tablette d'équipe, non.
- **Limite de la semaine** : `countPagesSemaine` (`lib/glChasse.js`) compte veillée, défi et fiche, jamais une page reçue.
- **Prologue** : `lib/glPrologue.js` à l'ouverture, à la clôture, au camp. **Récit** : `lib/glRecit.js` ; la
  projection joue seule les moments dus, puis la phrase la plus gardée, et ne retient aucun geste.

## Écrire dans une partie

- Une route = `withTransaction(async (tx) => …)` puis `emitAll(gameId, events)` **après** le
  commit. Les fonctions du moteur finissent par `Tx` et prennent `tx` en premier argument.
- **Ordre des verrous** : un geste du tour appelle `verrouillerTourTx(tx, gameId)`
  (`lib/glVerrouTour.js`) **avant toute lecture** — la partie, la ligne du tour, puis le reste. Avec
  `{ exclusif: true }` si la transaction écrit `gl_games`. `gesteDEquipeTx` et `appliquerJetTx` le
  font déjà. Un autre ordre s'interbloque avec un sort et finit en « Erreur serveur ».
- **Bourses** : uniquement `applyBourseDeltaTx` (`lib/glBourses.js`) ; réserve de la caravane :
  `creditReserveTx` / `debitReserveTx`. Chaque mouvement écrit une ligne du grand livre
  (`gl_resource_ledger`, cause dans `CAUSES`). Une cause nouvelle s'ajoute à `CAUSES`.
- **Une seule monnaie, les gemmes** (ensemble unifié, M1) : en « Tenir », on ne passe jamais de
  `dh` / `healthDelta` — un coût se calcule par `resolveRequired` (`lib/glSpellCast.js`, toujours
  `{ gems: cout, hearts: 0 }`), un gain par `gemmesDelta(n)` (`lib/glTenir.js`). `resourceOfPeople`
  ne sert plus qu'à comparer deux peuples. Hors partie (Marché en veillée), `classeJoueTenir` dit
  si la classe joue « Tenir » ; côté écran, `gemmesSeules` (`src/gl/utils/glMonnaie.js`) retire les
  cœurs. L'état servi d'une partie « Tenir » passe par `sansCoeurs` (`lib/glTenirView.js`).
- **Invariants** : `lib/glTenirInvariants.js` (bourses, livre, pions, voile, pages, quotas). Le
  banc les rejoue après chaque geste ; `LIVRE_TOTAL` attrape toute ressource créée de rien,
  `COEURS_HORS_JEU` tout mouvement de cœurs écrit après la conversion (migration 373).
- **Aléa et horloge** : `lib/glRandom.js` (`forGame(gameId)`), `lib/glClock.js` (`now()`).
  Jamais `Math.random()` ni `new Date()` dans une règle du jeu.

## Évènements, journal, temps réel

- `insertGameEvent(tx, { gameId, teamId, actorType, actorId, eventType, payload })`
  (`lib/glGameEvents.js`). `actorType` : `mj`, `team` (un élève ou son équipe), `system`.
- Un payload privé porte `private: true` et `publicKeys` : `emitGlGameEvent`
  (`lib/realtime.js`) le réduit pour la salle ; le prof relit le détail par HTTP.
- **Olu « première fois »** : `insertGameEvent` appelle `avecPremieresFois`
  (`lib/glTenirOlu.js`) ; pour les types de `PREMIERE_FOIS_EVENT_TYPES`, la première occurrence
  d'un geste porte `payload.olu: [{ id, teamId? }]` (mémoire `gl_game_olu_premieres`, dans la
  transaction du geste). Un geste nouveau qui mérite sa ligne : une clé dans `PREMIERE_FOIS_CLES`,
  un cas dans `clesPremiereFois`, une ligne `premiere_fois` dans `olu-lignes.json`.
  Exception : `olu-pf-comptes` n'a aucun évènement — c'est la tablette qui la dit elle-même,
  une fois par onglet (`useGlTenirOlu`, option `ligneDeLEcran`).
  `olu-pf-main` a le sien, `main_prise`, écrit hors d'une route : la garde d'équipe l'insère à la
  première main **gardée** quand un autre écran de la même équipe est connecté
  (`lib/glEquipeEtat.js › direLaPremiereMain`, sockets de la salle par
  `lib/realtime.js › listGlGameSocketAuths`) ; il n'existe que s'il porte la ligne.
- **Tout type émis a un libellé** dans `lib/glJournalPresentTenir.js` et figure dans
  `TENIR_EVENT_TYPES` (`tests/gl-journal-tenir-exhaustif.test.js` le vérifie). Le libellé
  respecte les garde-fous (skill `gl-tenir-garde-fous`).
- Ce que lit un écran : bloc `tenir` de `GET /api/gl/games/:id` (`lib/glTenirView.js`, bourses
  filtrées par spectateur) et `GET …/tenir/tour` (`routes/gl/games/tenir-tour.js`).

## Brancher un nouveau geste : la liste

1. Le droit dans `glTenirPermissionsCore` (puis `npm run sync:shared-cores`) et son contrôle serveur.
2. La fonction `…Tx` dans le module du domaine, la route dans `routes/gl/games/`, avec
   `gardeDEquipe()` si une équipe le joue pendant le tour (version d'état, main, spectateur).
3. L'évènement, son libellé de journal, son éventuelle ligne d'Olu (`lib/glTenirOlu.js`).
4. Sa **sortie automatique** s'il attend quelqu'un (changement de phase, clôture, séance
   suivante, camp).
5. Tests `tests/gl-tenir-*.test.js` (fixtures `tests/helpers/glTenirFixtures.js`, suites
   séquentielles `--test-concurrency=1 --test-force-exit`), puis le banc (skill `gl-banc`).
6. Sa place à l'écran : la carte du moment (section « Les écrans de séance »).
7. `docs/API.md`, `docs/GL_TENIR_A_DEUX.md`, doc de référence `docs/reference/gl/`.
