# Rapport du lot `roles-1` — Les rôles du jour, distribués par l'app

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : `faite`.

Branche `claude/gl-projection-roles-1`, partie de `origin/claude/gl-projection-integration` (`c02ffde`), sans
fusion de l'intégration à faire (elle n'a pas bougé pendant la session). Décision : `DEC-159`.

## Commits

- `dc572b5` feat(gl) — le calcul des rôles du jour (cœur partagé, testé)
- `c5cff17` chore(gl) — le test des miroirs connaît le cœur des rôles du jour
- `86cdd1b` feat(gl) — le serveur distribue et garde les rôles du jour (migration, routes, journal, API.md)
- `69a3a87` feat(gl) — « Les rôles du jour » à la projection quand le tour s'ouvre
- `7e33403` feat(gl) — la tablette dit qui porte le rôle du geste (plaque, tiroir, « Mon sac »)
- `669f9cf` feat(gl) — la console du prof montre et échange les rôles du jour
- `2572299` test(gl) — e2e des rôles du jour et captures ; espace insécable avant le deux-points
- `e983269` docs(gl) — règles § 2, guide du MJ, rôles et connexion ; changelog
- `a8efcc1` test(gl) — la plaque des e2e escalier et indices porte le prénom du rôle du jour
- (ce commit) chore(gl) — rapport

## Étapes livrées

1. **Le calcul** — `src/shared/glRolesDuJourCore.js` (miroir `lib/shared/`, paire ajoutée à
   `scripts/sync-shared-cores.js`) : ordre des rôles `gestionnaire`, `eclaireur`, `operateur`, `secretaire`,
   `assistant` ; présents triés par identifiant ; séance `k` = tour − 1 ; membre `i` → rôle `(i + k) mod 5` ; à
   quatre ou moins, rotation sur les quatre rôles sans Opératrice ou Opérateur ; moins de quatre, les rôles restants
   à qui en a le moins (à égalité, au premier de la rotation, pour que le cumul tourne). Plus : échange, effectif,
   prénoms d'un rôle ou d'un geste, regroupement par élève, phrase de « Mon sac ». Test :
   `tests/gl-roles-du-jour-core.test.js` (5, 4, 3, 2, 1, 6 présents ; changement de chapitre ; absences).
2. **Le serveur** — migration `414_gl_roles_du_jour.sql` (table `gl_game_team_roles`), `lib/glRolesDuJour.js`
   (calcul, relecture, recalcul pendant l'ouverture, échange). Appels : `ouvrirTourTx` (calcul),
   `setAbsencesTx` et les routes `…/tenir/presences` et `…/presences/arrivee` (recalcul, en ouverture seulement).
   Routes : `POST …/tenir/tour/roles/echanger` (prof), `GET …/tenir/roles-du-jour` (lecture légère) ;
   `GET …/tenir/tour` sert `effectif` (à tous) et `rolesDuJour` (prof, projection, équipe elle-même). Évènement
   `roles_echanges` (`{ roundNumber, teamId }`, aucun prénom), libellé « Rôles du jour » au journal. Test :
   `tests/gl-roles-du-jour.test.js` (migration rejouée deux fois, ouverture, visibilité des prénoms, absences
   en ouverture par le prof et par l'équipe, retardataire, échange et refus, **un élève qui n'est pas Gestionnaire
   lance les dés**, en jeu une absence ne bouge rien, tour suivant : rotation + échange oublié).
3. **La projection** — `GLProjectionRolesDuJour` : pendant `ouverture`, une colonne par équipe dans l'ordre du tour
   (mascotte, nom ; pour chaque élève, ses cartes Job, ses rôles et son prénom), deux équipes par rangée en 4:3
   (`max-aspect-ratio: 4/3`), rang `moment` de la file des surcouches. Lecture seule : rien à toucher (les clics
   passent dessous) ; pilotée (`pilotage.gestes`) : un toucher le ferme pour ce tour. La commande pilotée dit
   « Gestionnaire : Inès » ; `vignetteDeRole` reçoit l'effectif du jour dans la commande et dans `ProjectionEquipe`
   (la note de `cartes-1` est soldée).
4. **La tablette** — plaque « Gestionnaire, à toi : Inès » (table éteinte : « Gestionnaire : Inès ») ; le rôle
   appelé suit l'effectif du jour (`useGlTenirEquipe`, `GLTenirMoment`) ; tiroir « L'équipe » : section « Les rôles
   du jour » en tête ; « Mon sac » fermé : « Aujourd'hui, tu es Secrétaire. » (`GLRoleDuJourSac`, caché pendant
   une question).
5. **La console** — `GLRolesDuJourConsole` sous le bandeau de `GLTourScreen` : une ligne repliable « Rôles du jour ·
   {équipe} » par équipe ; « Échanger » sur un membre, puis sur un autre (un second toucher sur le même annule) ;
   le refus du serveur passe par le bandeau des refus.
6. **Tests** — ci-dessus, plus vitest (`GLProjectionRolesDuJour`, `GLRolesDuJourConsole`, `GLRoleDuJourSac`,
   plaque de `GLTenirMoment`, tiroir, commande pilotée) et l'e2e `e2e/gl-tenir-roles-du-jour.spec.js` (ouverture →
   moment à la projection aux quatre tailles, sans défilement, deux rangées en 4:3 ; échange à la console relu par la
   projection ; passage en jeu → le moment s'en va ; plaque avec prénom ; tiroir ; un non-Gestionnaire lance ;
   « Mon sac » ; pilotée : un toucher ferme, « À vous de jouer » redevient touchable, commande avec prénom aux quatre
   tailles sans défilement). Captures : `docs/captures/gl-projection/roles-1/` (16 fichiers).
7. **Règles et guide** — § 2 des règles (rôles du jour, rotation, échange, toujours conseillés) et la ligne de la
   liste des règles de classe ; `docs/reference/gl/guide-du-mj.md` (paragraphe « Les rôles du jour ») ;
   `docs/reference/gl/roles-et-connexion.md` (la plaque et le tiroir de la tablette) ; `docs/API.md` ;
   `changelog.d/gl-projection-roles-1.md`.

## Étapes écartées

Aucune.

## Choix faits sans demander

- **Clé unique sur les quatre premières colonnes, rôle en `SET`.** La fiche veut une clé unique sur `game_id`,
  `round_number`, `team_id`, `user_id`, et qu'un élève puisse porter deux rôles : une ligne par élève, `role` en
  `SET('gestionnaire',…)`. `user_id` = `gl_players.id` (clé étrangère, cascade), comme `gl_team_members.player_id`.
- **« Identifiant d'appartenance à l'équipe »** : `gl_team_members` n'a pas d'identifiant propre (clé
  `(game_id, player_id)`) ; l'ordre stable est l'identifiant de l'élève.
- **Séance du chapitre = numéro du tour − 1** : une partie « Tenir à deux » ne change plus de chapitre une fois
  démarrée (`CHAPITRE_VERROUILLE`) ; un nouveau chapitre est une nouvelle partie, qui repart de 0.
- **À quatre présents, rotation sur quatre rôles** (sans Opératrice ou Opérateur), et non `(i + k) mod 5` à la
  lettre, qui aurait donné un Opérateur et laissé l'Assistant vide une séance sur cinq.
- **À plus de cinq présents**, la rotation sur cinq continue : deux élèves partagent un rôle (la plaque dit
  « Inès et Malo »).
- **Recalcul** : aussi quand l'équipe dit « Il manque quelqu'un ? » ou qu'un retardataire arrive, pendant
  l'ouverture (la fiche nomme le prof) ; il oublie un échange fait avant. En jeu, rien ne bouge.
- **Effectif du jour** pour le rôle appelé (tablette, commande, vignette de la colonne) : nombre d'élèves qui ont
  un rôle ; sans rôles du jour (tour ouvert avant le déploiement), l'équipe entière ou cinq, comme avant.
- **Prénom** : `first_name`, sinon le pseudo (comme `prenomDuPorteur`, déjà employé pour « la main »).
- **Visibilité** : `rolesDuJour` (prénoms) au prof, à la projection et à l'équipe elle-même ; `effectif` (un
  nombre) à tous ; jamais dans un évènement.
- **Espace insécable avant le deux-points** de la plaque et de la commande (« à toi : Inès » ne commence jamais une
  ligne par « : »).
- **Moment en pilotée** : fermable dès que les gestes du prof sont allumés sur la projection (`pilotage.gestes`),
  sinon il couvrirait « À vous de jouer ».
- **Lecture légère `GET /tenir/roles-du-jour`** pour « Mon sac » (plutôt que relire tout le tour) ; le sac la lit à
  son affichage (un échange fait pendant que le sac est ouvert se voit à la réouverture).

## Contrats de test changés

- Nouveaux `data-testid` : `gl-projection-roles` (`role="status"` en lecture seule, `role="button"` en pilotée),
  `gl-projection-roles-equipe` (`data-team-id`), `gl-projection-roles-role` (`data-roles`),
  `gl-tour-roles-du-jour`, `gl-tour-roles-equipe`, `gl-tour-roles-echanger`, `gl-tour-roles-aide`,
  `gl-tenir-tiroir-roles`, `gl-seuil-role-du-jour`.
- **Changés** : le texte de `gl-tenir-plaque-role` porte `\u00a0: {prénom}` quand l'équipe a ses rôles du jour
  (« Gestionnaire, à toi : J » dans les fixtures) ; celui de `gl-projection-commande-role` aussi
  (« Gestionnaire : Inès »). E2e mis à jour : `gl-tenir-escalier` (deux plaques), `gl-tenir-indices` (une plaque),
  `gl-tenir-projection-pilotee` (le moment est touché avant « À vous de jouer »).
- Évènement `roles_echanges` (journal : « Rôles du jour » — « L'équipe « X » : deux rôles échangés (tour n). »).

## Migrations

Étiquette `mig-roles-du-jour` → fichier `414_gl_roles_du_jour.sql` (premier numéro libre au-dessus de `413`,
l'intégration n'en a pas d'autre). `sql/schema_fingerprint.json` régénéré sur une base fraîche (`migration` :
`414_gl_roles_du_jour.sql`).

## Banc

Régime **fumée**, une passe à la fin, sur la branche finale (base `foretmap_roles_1_sim`), sans `npm test` en même
temps. **Vert** : `ensemble-unifie` 10/10 exécutions « ok », `multi-appareils` 5/5 ; `echecs` 0, aucune réponse
5xx, aucune fuite de bourse, mots interdits en mode `souple` (le corpus, comme au départ). Attendus manqués,
identiques aux mesures de départ (`ETAT.md` ; « voile » s'y nomme `equipesSousVoile`) : moyenne P1 et P2 voile,
carnet, partGnomes ; P3 voile ; P4 voile, partGnomes, doublePlafond ; difficulté P1 aucun ; P2 et P3 voile,
partGnomes ; P4 voile, partGnomes, doublePlafond ; `multi-appareils` partGnomes seul (un de moins qu'au départ).
Aucune alerte. Le banc n'a rien à apprendre : les rôles ne contrôlent rien, ses robots jouent comme avant ; chaque
ouverture de tour du banc écrit maintenant la distribution (aucun interblocage nouveau relevé).

## Vérifications

- `npm run lint` (0 erreur, 300 avertissements anciens), `npm run format:check`, `npm run test:ui` (974 fichiers,
  8 255 tests, verts).
- `npm test` : 7 917 tests, 7 échecs, **tous hors G&L et connus** (`api.test.js` stats/tâches, `remote-media`,
  polices locales des tutoriels). La première passe « avant » de la session est inexploitable : elle tournait pendant
  que j'écrivais la migration (sa base de test a reçu une version intermédiaire de la table) ; la base a été
  recréée, la passe finale est propre.
- `npm run test:content` : 316 réussis, 11 ignorés, **1 échec hors de ce lot** (`gl-medias-table` : les clés
  `GL_icone_*` du lot `icones-1` n'ont pas leur fichier dans `data/gl/medias-table/`).
- `NODE_ENV=production npm run build`, `npm run check:runtime` (conforme), `npm run check:bundle` (vert) :
  écran de connexion G&L CSS **224,2 Ko** (224,1 au rapport de `cartes-1` ; mes styles sont dans `gl-tenir.css`,
  hors de l'écran de connexion), JS 358,3 Ko ; shell connecté CSS 340 Ko (plafond 342), JS 922,3 Ko ; ForêtMap JS
  511,3 Ko (plafond 512) — aucun fichier ForêtMap touché, aucun module du lot dans ses morceaux.
- E2e (sous le verrou) : `gl-tenir-roles-du-jour` (2/2), `gl-tenir-projection-pilotee`, `gl-tenir-cartes-papier`,
  `gl-tenir-projection`, `gl-tenir-projection-plateau`, `gl-tenir-tableau`, `gl-tenir-erreur-olu`,
  `gl-tenir-projection-carte-case`, `gl-tenir-escalier`, `gl-table-de-jeu` verts. `gl-tenir-indices` : 1 échec
  **ancien**, avant la ligne que j'ai changée : l'ordre des blocs de la carte de fouille attend
  `gl-tenir-plaque-role` en premier enfant, or depuis `cartes-1` la plaque est enveloppée dans
  `gl-tenir-moment__role-ligne` quand l'image de la carte Job est semée (`DIV` reçu). Non corrigé (hors lot).
  Captures des autres lots restaurées.
- Relecture : pas de sous-agent lançable dans cette session ; grille de `gl-relecteur-garde-fous` appliquée au diff.
  Chaînes nouvelles passées à `findForbiddenString` : aucune. Aucun « non » / « faux » ; aucun texte ne reproche un
  rôle non tenu ; « tu » dans « Mon sac », rien d'adressé sur la projection ; formes doubles partout, pas de point
  médian d'écriture inclusive (le « · » de « Rôles du jour · Gnomes A » est le séparateur de la console) ; aucun
  prénom au journal ni dans un log ; route d'échange réservée au prof (403 pour un élève, testé) ; lecture légère :
  l'équipe de l'élève seulement ; attente sans sortie : aucune (le moment part au passage en jeu, ou d'un toucher en
  pilotée ; la sélection de la console s'annule d'un second toucher). `gl-relecteur-science` : sans objet.
  Les prénoms des tests et des captures sont inventés (Inès, Malo…).

## Pour les règles

- § 3, « La projection », dernière phrase : « Jamais une bourse, jamais la réserve, **jamais un nom d'élève**. »
  devient fausse : le moment « Les rôles du jour » et la commande pilotée montrent des prénoms (`DEC-159`).
  Proposition (lot `projection-4`, qui seul réécrit ce paragraphe) : « Jamais une bourse, jamais la réserve ; un
  prénom d'élève seulement dans « Les rôles du jour », à l'ouverture du tour, et dans la commande pilotée
  (« Gestionnaire : Inès »), jamais un nom de famille. » Et, dans le même paragraphe, ajouter le moment : « **Quand le
  tour s'ouvre**, « Les rôles du jour » par-dessus l'écran : une colonne par équipe (mascotte, nom ; pour chaque rôle
  la carte Job, le nom du rôle et le prénom), deux équipes par rangée en 4:3, jusqu'au passage en jeu, ou un toucher
  en projection pilotée. »
- § 3, « Les écrans de séance », la plaque : « Gestionnaire, puis Lancer les dés » — la plaque ajoute désormais le
  prénom (« Gestionnaire, à toi : Inès ») ; je l'ai écrit au § 2, pas au § 3.

## À relire par Oliv

Textes nouveaux visibles :

- Projection : titre « Les rôles du jour » ; libellé pour lecteur d'écran en pilotée « Les rôles du jour : revenir
  au jeu ».
- Tablette : plaque « {Rôle}, à toi : {prénom} » (table éteinte « {Rôle} : {prénom} ») ; tiroir, titre « Les rôles
  du jour », lignes « {rôle(s)} {prénom} » ; « Mon sac » : « Aujourd'hui, tu es {rôle}. » (deux rôles : « Aujourd'hui,
  tu es Gestionnaire et Assistante ou Assistant. »).
- Journal (visible des élèves) : « Rôles du jour » — « L'équipe « {équipe} » : deux rôles échangés (tour {n}). ».
- Console (prof) : « Rôles du jour · {équipe} », bouton « Échanger », aide « Touchez « Échanger » sur un autre membre
  de l'équipe. », refus « Touchez deux membres de l'équipe qui ont un rôle aujourd'hui ».

## À faire par Oliv après la vague

Rien à poser en prod : la migration `414` passe au déploiement. Le sort « Rôle » (« choisir son rôle à la séance
suivante ») s'honore désormais d'un « Échanger » à la console : à dire aux profs, si besoin.

## Ce que les lots suivants doivent savoir

- `src/shared/glRolesDuJourCore.js` est la source du calcul et des libellés ; `lib/glRolesDuJour.js` du stockage.
  `GET /tenir/tour` sert `teams[].effectif` (à tous) et `teams[].rolesDuJour` (prof, projection, équipe) : la vignette
  du rôle à la projection et sur la tablette suit cet effectif.
- `glCartesEnPapier.js` exporte `carteJobDuRole(role, peuple)`.
- Le moment `GLProjectionRolesDuJour` prend le rang `moment` de la file des surcouches pendant `ouverture` ; en
  pilotée il couvre l'écran jusqu'à un toucher : un e2e qui touche la projection pendant l'ouverture doit d'abord le
  fermer (patron dans `gl-tenir-projection-pilotee`).
- Une plaque de la carte du moment compare son texte : depuis ce lot, il porte « \u00a0: {prénom} » quand
  l'équipe a ses rôles du jour (les fixtures donnent le prénom « J »).
- Fichiers d'autres couloirs touchés, au minimum : `src/gl/hooks/useGlTenirEquipe.js` (effectif du jour, 3 lignes),
  `src/gl/utils/glCartesEnPapier.js` (`carteJobDuRole`), `src/gl/components/GLSeuilView.jsx` (une ligne et son
  import), `lib/glJournalPresentTenir.js` (libellé de l'évènement), `scripts/sync-shared-cores.js` et
  `tests/shared-cores-sync.test.js` (la paire du cœur), e2e `gl-tenir-escalier`, `gl-tenir-indices`,
  `gl-tenir-projection-pilotee`.
- Idée hors lot : relire « Mon sac » au temps réel (aujourd'hui, un échange se voit à la réouverture du sac).
