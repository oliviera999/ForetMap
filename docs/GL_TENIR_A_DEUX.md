# Gnomes & Licornes — « Tenir à deux » v2 (dossier technique)

Mouture pédagogique coopérative de G&L : quatre équipes (deux gnomes, deux licornes), un tour à
phases projeté, des pages cachées à fouiller puis à **tenir à deux** (l'autre peuple répond à la
question de lecture), un voile qui avance, une monnaie privée (les gemmes), un grimoire exécuté par le
serveur. Les **règles de référence** sont dans [`GL_TENIR_A_DEUX_REGLES.md`](GL_TENIR_A_DEUX_REGLES.md)
(v4, au présent ; l'historique des décisions y est en annexe A) ; la doc non technique pour le prof est dans `docs/reference/gl/`.

## Garde-fous (spec § 2) — tenus par le code et par les tests

- Le Souffle n'est **jamais personnifié** : un voile (`gl_game_tenir_state.voile_position`), des
  pages qui pâlissent. Aucune ressource n'est retirée par le voile.
- L'oiseau témoin est **muet et sans nom** côté élève (`GLKraaWitness`, `aria-hidden`, aucun
  texte) ; l'identifiant technique `kraa` est toléré dans le code et les payloads. Table de jeu
  (lot ecrans-10) : il se pose à chaque fouille et y laisse une plume ; il peut prendre le sprite
  d'un pack du studio (`gameplay.oiseau_temoin_pack_id`, jamais proposé à une équipe), et reste
  muet, sans nom, sans bulle ni cri.
- **L'erreur ne punit jamais** : une mauvaise réponse révèle (`revelee`) ou se repose ; retour
  « Pas encore… », une seule fois, par une seule fonction pour la chasse, la lecture et la
  question de case (`lib/glRetourQcm.js › resoudreRetour` : retour du choix, puis
  `feedback_incorrect`, puis le défaut ; l'amorce « Non » des retours d'auteur est retirée à
  l'affichage, y compris hors partie).
- **Aucune ressource** pour une bonne réponse de case, une lecture, une arrivée, une fouille
  (réparation comprise), un badge, un honneur (`tests/gl-tenir-economie-globale.test.js`). Les
  gemmes viennent des pages tenues, de la Trame, du carnet complet, du Marché ; elles partent par
  les sorts, les échanges, les dons, les parures, le chapardeur.
- **Une seule monnaie, les gemmes** (ensemble unifié, M1, migration 373) : en « Tenir », tout coût
  et tout gain passe par `power_points`. `health_points` reste en base (jeu classique,
  historique) : le moteur ne passe plus jamais de `dh`, l'état d'une partie « Tenir » ne sert
  aucun cœur (`lib/glTenirView.js › sansCoeurs`) et l'invariant `COEURS_HORS_JEU`
  (`lib/glTenirInvariants.js`) le vérifie sur le grand livre après chaque geste du banc
  (`tests/gl-tenir-une-monnaie.test.js`, `tests/gl-ensemble-unifie-une-monnaie.test.js`).
- **Bourses privées** : un élève voit la sienne et celles de son équipe, le prof tout, une
  projection rien (`lib/glTenirView.js › filterBoursesForViewer`, journal expurgé par
  `redactGameEventsForViewer` : payload `private: true` + `publicKeys`).
- **Aucun classement d'élèves** ; aucune donnée nominative dans les logs ni les tests (fixtures
  `joueur-a-<stamp>`).
- Chaînes interdites côté élève (`monstre, ennemi, attaque, poursui, corbeau, Krâ, Kraa, Grise,
faux, raté, perdu, classement`) : liste unique dans `src/shared/glGardeFousCore.js`
  (`findForbiddenString`, miroir `lib/shared/`), lue par l'import (`lib/glTenirImport.js`), le
  banc (`--mots-interdits`), les tests de contenu et
  `tests-ui/gl/tenir-chaines-interdites.test.jsx` au rendu.
- Isolement GL/ForetMap intact : `/api/gl/*`, `src/gl/`, `lib/gl*`, tables `gl_*`.

## Mode « tenir » d'une partie

`isTenirGame(settings, game)` = réglage `gameplay.tenir_enabled` **et** `gl_games.tenir_profil`
non nul (`complet` | `court` ; il n'y a pas de profil `prologue`, l'escalier du chapitre 1 en
tient lieu). **« Tenir à deux » est le jeu de G&L** (décision 16 du 23/11/2026) : une partie créée
reçoit `complet`, aucun écran ne propose le jeu classique ni la case `gameplay.tenir_enabled`, et
`profil: null` est refusé. Une partie sans profil (ancienne partie) joue encore le jeu classique,
dont le code reste en place, comme voie de repli, jusqu'à son retrait (après deux séances jouées). `PUT /tenir/profil` change le profil et pose des surcharges (`tenir_overrides_json`, clés
`OVERRIDABLE_KEYS` de `lib/glTenir.js`). Résolution : défauts ← `gl_settings` ← écarts du profil
← surcharges ← escalier du chapitre 1 (`resolveTenirSettings`). Surface (`tableau` et `tablette` proposées ; `hybride` gardée par le moteur pour les anciennes
parties) et mode de dés par surface (`resolveSurface`, `resolveDesMode` : le réglage
`gameplay.tenir_des_mode_par_surface`, la surcharge `des_mode` d'une partie prime). Au passage `draft → live`, le chemin
numéroté est imposé, l'état de partie créé (chapardeur tiré entre les tours 2 et 4), les pages de
chasse initialisées, les Héritages de la classe versés.

## Tables (migrations 330 → 340)

| Migration | Tables / colonnes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 330       | réglages `gameplay.tenir_*` ; `gl_games.tenir_profil/tenir_overrides_json/tenir_surface/projection_token_hash` ; `gl_game_tenir_state`, `gl_game_tenir_effets` ; catalogues `gl_chasse_zones`, `gl_tenir_questions_lecture`, `gl_tenir_peripeties`, `gl_tenir_missions`, `gl_tenir_titres`, `gl_tenir_badges`, `gl_tenir_olu_lignes`, `gl_tenir_parures`, `gl_tenir_passeur_pages` ; Marché `gl_market_annonces`, `gl_market_dons`, `gl_game_parures`, `gl_game_retraits` ; `gl_spells` v2 (`famille, peuple, cout, ressource, fenetre, limite_json, execution, effet_auto_json, tenir_v2`) ; brouillons de sort (`cast_round_number, effect_params_json, partner_team_id, player_id, ressource_choisie`) |
| 331       | `gl_game_rounds` à phases (`ouverture → jeu → souffle → clos`, ordre, équipe active, vent, souffle, passeur, erreur d'Olu, opérateurs) ; `gl_game_round_absences`, `gl_game_des_saisies`, `gl_game_team_spirit`, `gl_game_lumiere`                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 332       | `gl_game_chasse_pages` (`endormie → revelee → trouvee → tenue`, `palie → reparee`, pâlissement par équipe), `gl_game_chasse_ouvertures`, `gl_game_chasse_empreintes`, `gl_game_chasse_pistes`, `gl_game_chasse_questions_vues`                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 333       | semis du grimoire v2 (25 sorts, ouvertures cumulatives par plateau) ; `gl_game_honneurs`, `gl_player_titres`, `gl_player_badges`, `gl_game_missions`, `gl_game_chimeres`, `gl_game_heritages`, `gl_voyageur_plumes` ; `gl_voyageur_spell_uses.last_used_game_id`                                                                                                                                                                                                                                                                                                                                                                                                                                          |

| 334 | `gl_chasse_zones.especes_json` (pistes de veillée), `gl_tenir_olu_lignes.plateaux_json` (erreur du jour par plateau), `gl_game_rounds.dernier_jet_json` (fenêtre « après le jet »), `gl_resource_ledger` (grand livre des bourses), empreintes `content.tenir_catalogues_hash` |
| 335 | contenu : descriptions des neuf cases de déplacement des plateaux 1-4 (gardées par l'ancien texte), case 217 → `order_index` 355 |
| 337 | **vérité des cases** (8 novembre 2026) : textes d'auteur `effet_mecanique` des arrivées, défis d'équipe, péripéties, pertes neutres et cartes question des plateaux 1-4 rendus exacts ; libellés Trame « +2 » → « +1 » (P4) ; `passTurn: true` sur les six branches Souffle qui l'annonçaient ; « La Grise s'étend » → « Le terne s'étend » — chaque UPDATE gardé par l'ancienne valeur exacte |
| 338 | **équilibrage E1-E5** : réglages `gameplay.tenir_fouilles_reparation_gnome`, `tenir_palissement_rang_plancher`, `tenir_surplus_reserve`, `tenir_olu_bourse_pleine` (défauts) ; `voile_bonus_par_plateau` → `{1:3,2:4,3:5,4:6}` si encore à l'ancien défaut ; `gl_game_team_reserves` (réserve de la caravane) ; `gl_resource_ledger` : `kind` bourse / réserve, `team_id`, `player_id` facultatif, causes `reserve_entree` / `reserve_sortie` / `reserve_seuil` ; `gl_game_chasse_empreintes.reparation` |
| 339 | `gl_player_rewards` (badges individuels sur le moteur commun, voir `REWARDS_ENGINE.md` § 5) |
| 340 | contenu : les 11 sorts `officiel` hors v2 passent en `propose` (non lançables) ; cases 251 et 253 (P4) bornées en difficulté comme leurs voisines |
| 344 | contenu : 17 retours de QCM réécrits (mot de la liste des garde-fous après retrait de l'amorce « Non »), question de zone `GQCM0766` (suricate) remplacée — chaque UPDATE gardé par l'ancienne valeur exacte |
| 345 | `gl_qcm_questions.usage_tenir` (« posée en partie », défaut 1) ; `0` pour la taxonomie générée (« À quelle famille appartient… », « nom scientifique ») : hors du tirage des cases et des fouilles de secours, active ailleurs |
| 346 | `gl_game_round_phases` (`game_id`, `round_number`, `phase`, `started_at`, `ended_at`) : chronométrage des phases d'un tour, écrit par `lib/glRoundPhases.js` (ouverture du tour, changement de phase, clôture au camp) |
| 347 | réglages `gameplay.tenir_sablier_actif`, `tenir_sablier_phase_secondes`, `tenir_sablier_phase_auto` (défauts) ; `gl_game_rounds.sablier_json` (état du sablier du tour : départ, pause, pauses cumulées) |
| 348 | socle du jeu en parallèle : `gl_guest_tokens` (sessions d'équipe révocables, hachage du `jti`), `gl_game_demandes` (file unique des demandes au prof), cause `sort_rembourse` du grand livre |
| 349 | lien de classe permanent : `gl_class_links` (un lien par classe, hachage du jeton, code à huit caractères sans caractère ambigu) |
| 350 | présences confirmées par équipe : `gl_game_round_presences` (une ligne = présence confirmée pour partie, tour, équipe) |
| 351 | « pas moi » dans le pot d'un sort : `gl_spell_cast_drafts.exclus_json` |
| 352 | règles tranchées par l'audit : réglages `tenir_lecture_pendant_tour` et `tenir_fouille_sous_voile`, profil `court` dans `gl_games.tenir_profil` |
| 353 | défi de case : catalogue `gl_tenir_defis_cases`, défis reçus `gl_game_defis_case`, réglages `tenir_defis_case`, `tenir_defi_declenchement`, `tenir_defi_recul`, marquage gardé des huit cases (`event_config_json.tenir.defi`), textes des huit cases, `gl_tenir_olu_lignes.moment` élargi à 32 caractères |
| 354 | catalogues de la Trame : `gl_trame_reseaux`, `gl_trame_cartes`, `gl_trame_liens`, `gl_trame_fils_cartes`, `gl_trame_fils_liens`, `gl_trame_mesures`, `gl_trame_reparer_especes`, `gl_trame_reparer_a_classer` |
| 355 | défis de la Trame en partie : `gl_trame_defis` (un défi par porteur, type et unité ; `revision` de la sauvegarde stricte), `gl_trame_reussites` (une ligne par élève et par unité réussie, page de veillée reçue, semaine ISO), réglages `tenir_defis`, `tenir_defis_par_peuple`, `tenir_defis_pages_par_semaine`, `tenir_defis_mode_equipe` |
| 356 | ensemble unifié (M2) : `gl_game_chasse_pages.revelee_par_team_id` / `revelee_round`, `tenir_fouilles_par_tour` entier (2), `tenir_fouilles_sous_voile` (1), retrait de `tenir_fouille_sous_voile` et `tenir_fouilles_reparation_gnome` |
| 357 | ensemble unifié (M3) : `gl_teams.un_de_prochain_tour` / `un_de_round` / `un_de_joue_round`, les 13 cases Souffle réécrites (un seul dé au tour suivant), branches gnomes des cases Trame à « +1 gemme », `tenir_cases_positives` `ressource_peuple` → `neutre` |
| 358 | ensemble unifié (M7) : trois cases Défi par plateau (rangs 11, 20, 29 ; 30 au plateau 4), l'ancienne case Défi de fin de plateau redevient une case question |
| 359 | ensemble unifié (M9) : réglages `tenir_questions_difficulte_max_par_plateau`, `tenir_questions_spirale` ; `difficulteMax` retirés des cases question |
| 360 | ensemble unifié (M17) : `tenir_lumiere` true, `tenir_lumiere_palier` 100, retrait de `tenir_cartes_vers_cases`, `gl_game_team_spirit.lumiere_comptee` |
| 361 | relecture scientifique : descriptions des cases Souffle « Silence soudain » (landes, fauvette pitchou) et « Un fil lâche » (taïga, ours brun et saumons) |
| 362 | ensemble unifié (M23, L7) : réglage `tenir_delai_fiche_secondes` (0), `gl_voyageur_plumes` (états `a_ecrire` et `pas_encore`, `amorce`, `piste`, `draft_id`), `gl_game_mentorats` (un Mentorat payé une fois, `seance`, états `prevu` / `pas_encore` / `valide`) |
| 363 | ensemble unifié (M14) : présences sans confirmation — les demandes `presence_a_confirmer` encore en attente sont fermées |
| 364 | ensemble unifié (L2) : cases d'arrivée des plateaux 1 à 4, « l'honneur de l'Avant-garde » (description et promesse, gardé par l'ancien texte) |
| 365 | ensemble unifié (M22, L5) : `gl_chasse_zones.glossaire_json`, `gl_tenir_questions_lecture.retours_json`, 5 questions de zone `GQCM9301` à `GQCM9305`, fiche `SP0277`, termes `GL0279` et `GL0280`, une phrase ajoutée à `GL0038` et `GL0192`, `usage_tenir = 0` pour les 5 questions remplacées |
| 367 | ensemble unifié (M21) : catalogues `gl_trame_ranger_familles`, `gl_trame_ranger_jeux`, `gl_trame_ranger_cartes`, `gl_trame_adaptation_jeux`, `gl_trame_adaptation_cartes`, `gl_trame_adaptation_liens` ; types `ranger` et `adaptation` dans `gl_trame_defis.type` et `gl_trame_reussites.type` |
| 368 | ensemble unifié (M8) : `tenir_pages_par_semaine` (4, somme des deux anciennes limites reprise) remplace `tenir_pages_veillee_par_semaine` et `tenir_defis_pages_par_semaine` |
| 369 | ensemble unifié (M8) : réglage `tenir_escalier` (true) ; une partie restée en profil `prologue` passe en `complet` avec `escalier` et `escalier_pas` (tours clos + 1, 4 au plus) dans ses surcharges |
| 370 | ensemble unifié (M8) : `gl_tenir_olu_lignes.id` à 48 caractères, colonnes `cle` et `seance_escalier` ; mémoire `gl_game_olu_premieres` (partie, clé, équipe ou 0) |
| 371 | ensemble unifié (M13) : `gl_team_etat` (version d'état et main d'une équipe en partie) ; `gl_guest_tokens.accepted_at/accepted_by` (sessions d'équipe à accepter) ; réglage `gameplay.tenir_delai_debat_secondes` (8) |
| 373 | ensemble unifié (M1, M19) : **une seule monnaie** — cause `depart` du grand livre ; sorts « Tenir » en `gemmes` ; `gl_tenir_parures.rare`, `gl_player_parures` (garde-robe, reprise des parures déjà achetées) ; conversion des bourses des parties « Tenir » non closes (gemmes = min(8, gemmes + cœurs), journal `gl_tenir_conversion_monnaie`, ligne `migration` au livre) ; réserves de la caravane en gemmes ; pots en collecte qui portaient des cœurs annulés ; repère `gl_tenir_monnaie_unique` (invariant `COEURS_HORS_JEU`) |
| 396 | question de case (24/11/2026) : textes des cases question de `gl_chapter_markers` (`description`, `effet_mecanique`) — une case, trois sous le voile, la sonde ; gardés par les anciens textes exacts |
| 397 | la sonde : `gl_game_chasse_empreintes.sonde` (0 = fouille, 1 = sonde) ; les lecteurs de fouilles ne comptent que `sonde = 0` |
| 398 | la Lumière venue de la Trame : `gl_game_lumiere.trame_total` (ce que les défis de la Trame ont apporté dans la partie, plafonné à `tenir_lumiere_palier` par `ajouterLumiereTx`) |
| 410 | Olu dit la phrase qui correspond (plan du 14/12/2026, lot L1) : `gl_tenir_olu_lignes.quand_json` (conditions sur l'évènement, `NULL` = toujours) |
| 419 | le récit en planches (chantier « pages », lot recit-1) : `gl_tenir_recit_planches` (catalogue `recit-planches.json` : `code`, `plateau`, `moment`, `ordre`, `scene` ou `feuillet_code`, `texte`, `actif`) et `gl_game_recit_moments` (`game_id`, `moment`, `ouvert_at`, `montre_at`, `demandes`) : les moments ouverts et montrés d'une partie, écrits par `lib/glRecit.js` |
| 427 | réseau trophique (audit du 28/12/2026) : type `necrophagie` dans les deux ENUM ; `gl_species_interactions.source_ref` et `trame_biome` (la ligne versée par la Trame suit `trame-reseaux.json`, une saisie à la main ne bouge pas) ; liens faux retirés, espèces isolées reliées |
| 430 | suite de l'audit du réseau trophique : photo du lemming, fiche `SP0278` (amadouvier, décomposeur), noms des palétuviers noir et blanc remis à l'endroit, espèces isolées reliées avec leur source |
| 431 | l'otocyon (`DEC-197`) : fiche `SP0279` (savane), son lien avec les termites (`SP0109`), question `GQCM9306` rattachée à la fiche |
| 432 | l'otocyon, trois tournures corrigées après relecture scientifique (anecdote, lien avec les termites, retour du choix E) |
| 439 | le monde 1 dans l'ordre du voyage (légende du récit, « Plus au nord ») ; l'étoile « encore basse » (`ep-IV-08`), les termites (`page-savane`), la liane à eau (`SP0043`, `GQCM0703`) |
| 440 | le monde 1, deux espèces remplacées (`SP0030` potamochère roux, `SP0033` calao à casque noir), faits, questions et retours corrigés, 83 photos de fiches |
| 452 | six noms d'espèces à jour (`SP0014`, `SP0018`, `SP0135`, `SP0208`, `SP0233`, `SP0236`), fiches et questions ; photos de la liane à eau (`SP0043`, `GQCM0703`) et de l'acacia (`SP0014`, `GQCM0674`) ; la fauvette pitchou décrite juste (`QCM0603`) ; image de taïga pour `ep-I-12` et `ep-III-01`, coupe d'hiver retirée de `page-toundra-ete` |

Le chargeur `npm run gl:import:tenir -- --fichier tous|<nom> [--dry-run] [--forcer] [--strict]`
(`lib/glTenirImport.js`, données `data/gl/tenir/`, README des clés) reste maître des catalogues ;
la migration 333 ne pose `effet_auto_json` qu'à la création (COALESCE). Depuis la simulation du
7 novembre 2026, les catalogues sont **synchronisés par `initSchema()`** (`lib/glTenirSync.js`,
après les migrations, donc à `npm run db:migrate` : empreinte SHA-256 par fichier dans
`gl_settings`, import tolérant des fichiers modifiés, rapport `gl.tenir.sync`, `GL_TENIR_SYNC=0`
pour désactiver) et depuis Contenus → Chapitres (`GET/POST /api/gl/admin/tenir/catalogues[/sync]`,
qui force). Le démarrage du serveur ne synchronise rien. Depuis le chantier G&L « finitions »
(DEC-123), le cron de déploiement synchronise par empreinte après chaque déploiement
(`scripts/gl-tenir-sync.js`, `npm run gl:tenir:sync`, migration ou non) ; le bouton de la console
et l'outil MCP `gl_tenir_catalogues` forcent les empreintes, sans écraser un réglage déjà en base
(seul `npm run gl:import:tenir -- --forcer` écrase les valeurs de `reglages-defaut`).

## Modules serveur

| Fichier                                                                                                                            | Rôle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/glTenir.js`                                                                                                                   | réglages résolus, profils, surfaces, dés, ressource du peuple, semaines ISO / trimestres, état de partie, retraits, présents                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `lib/glTenirView.js`                                                                                                               | bloc `tenir` de `GET /games/:id`, filtrage des bourses, permissions par spectateur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/shared/glTenirEscalierCore.js`, `lib/glEscalier.js`                                                                           | **escalier du chapitre 1** (M8) : cœur pur `escalierPourTour`, `sortsDeLEscalier`, `etatEscalier`, `moduleOuvert`, `sortOuvert` (miroir `lib/shared/`) ; côté partie, le pas (`surchargesDeCreation`, `surchargesDuProf`, `avancerTx` à la clôture d'un tour ou sur « Ouvrir la suite »), la page témoin (`poserPageTemoinTx`) et la vue servie (`vueEscalier`)                                                                                                                                                                                                                                                                                         |
| `lib/glTenirOlu.js` (première fois)                                                                                                | **Olu « première fois »** (M8) : `clesPremiereFois` (évènement → clés, pur), `avecPremieresFois` appelé par `insertGameEvent` (`lib/glGameEvents.js`) — la ligne est portée par l'évènement (`payload.olu`), la mémoire `gl_game_olu_premieres` s'écrit dans la transaction du geste                                                                                                                                                                                                                                                                                                                                                                    |
| `lib/glCeQuiChange.js`                                                                                                             | « **Ce qui change** » au camp : trois lignes (peuple, sorts, plateau) calculées depuis `gl_chapter_spells` et les réglages résolus ; route `GET …/tenir/ce-qui-change`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/shared/glSortMomentsCore.js`                                                                                                  | sorts par moment ; **cinq rôles** (M10 : `ROLES_TENIR`, `roleDuGeste`) et `maintenantVousPouvez` (« Maintenant, vous pouvez… », calcul pur lu par l'écran d'équipe)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `src/shared/glMainCore.js`, `lib/glEquipeEtat.js`                                                                                  | **plusieurs appareils par équipe** (M13) : noyau pur (porteur, version vue, main tenue ou échue, textes « Lina répond… ») ; côté serveur, `gardeDEquipe` (version d'état, main, spectateur) posée sur les routes d'équipe, `vueEquipe` (bloc `tenir.equipe`), rendu de la main (fin de geste, échéance, déconnexion, changement de phase)                                                                                                                                                                                                                                                                                                               |
| `src/shared/glTenirPermissionsCore.js`                                                                                             | permissions pures par surface / phase / acteur (miroir `lib/shared/`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `lib/glTour.js`                                                                                                                    | tour à phases, ordre inverse du plateau, vent, jets (serveur / physique / libre), bénéficiaire au camp, arrivée (Trame, Souffle, péripétie, camp), Cordée                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `lib/glChasse.js`                                                                                                                  | zones, fouilles (verdicts, quota), questions de chasse, pages trouvées / réparées / lues / tenues, carnet complet, pistes, carnet de la classe, oiseau                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `lib/glVoile.js`, `lib/glChapardeur.js`                                                                                            | voile (avance, pâlissement, reculs), chapardeur (payload privé, nid rendu)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `lib/glSeuil.js`                                                                                                                   | clôture : caravane, tour clos, Marché, retraits, honneurs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `lib/glRoundPhases.js`                                                                                                             | chronométrage des phases (`gl_game_round_phases`) : `demarrerTourTx`, `changerPhaseTx`, `fermerPhasesTx`, durées par tour (`dureesParTour`), libellé « ouverture 1 min 10, jeu 6 min 40, souffle 0 min 50 » servi au prof dans `GET /tenir/tour` (`round.durees`) et au diagnostic                                                                                                                                                                                                                                                                                                                                                                      |
| `lib/glSablier.js`, `src/shared/glSablierCore.js`                                                                                  | sabliers réglables d'un clic : vue servie à tous (`buildSablierView`), réglage par le prof (`reglerSablierTx`, surcharges `sablier_*` de la partie, évènement `sablier_regle`), calcul pur du temps restant (départ, pause, remise à zéro) ; composant unique `src/gl/components/tenir/GLSablier.jsx` (équipe active, tour, défis)                                                                                                                                                                                                                                                                                                                      |
| `lib/glGuestToken.js`, `lib/glActeur.js`, `lib/glDemandes.js`                                                                      | lot 2 : jetons invités (projection, session d'équipe de 3 h : émission, hachage, révocation) ; acteur unique d'une requête (`req.glAuth.actor` : `mj`, `player`, `team`, `projection`), `resolveGameActor` et « au nom de » (`resolveActingPlayer`) ; demandes au prof (`creerDemandeTx`, `resoudreDemandeTx`, `annulerDemandesTx` : aucune demande sans sortie automatique). `lib/glSpellCast.js › rembourserCastTx` rend un sort lancé (contributions et réserve, cause `sort_rembourse`, statut `rembourse`)                                                                                                                                         |
| `lib/glClassLink.js`, `routes/gl/class-link.js`                                                                                    | lot 2 : lien de classe (QR permanent, code, régénération qui révoque les sessions), ouverture par une tablette (classe, partie en cours, équipes — aucun nom d'élève), session d'équipe. Côté client : `src/gl/components/tenir/GLClassLinkEntry.jsx` (« J'ai le code de la classe »), `GLTeamSessionView.jsx` (écran de la tablette : même `GLTenirEcranEquipe` que l'élève connecté), `src/gl/components/mj/GLClassLinkPanel.jsx` (feuille A4 imprimable, tablettes connectées, « Déconnecter ») ; session gardée dans `sessionStorage` (`src/gl/services/apiGL.js`)                                                                                  |
| `lib/glPresences.js`                                                                                                               | présences du tour par équipe (« Il manque quelqu'un ? », « Quelqu'un vient d'arriver ») — `confirmerPresenceTx`, `arriveeRetardataireTx`, `buildPresencesView` ; les absents restent dans `gl_game_round_absences`. Ensemble unifié (M14) : **tout le monde est présent par défaut**, plus de demande dans la file ni de refus `PRESENCE_A_CONFIRMER`. Écran : `src/gl/components/tenir/GLPresencePanel.jsx` (un simple bouton, qui s'ouvre s'il manque quelqu'un)                                                                                                                                                                                      |
| `lib/glDefisCase.js`, `routes/gl/games/defis-case.js`                                                                              | lot 2 : défi de case — tirage sans répétition (`tirerDefiTx`), réception à l'arrêt ou au passage (`recevoirDefisTx`, appelé par `applyArrivalTx`), décision unique du prof (`deciderDefiTx` : recul du voile par `retreatVoileTx`), annulation au Seuil (`annulerDefisEnCoursTx`), lecture par rôle (`listDefis` : critère pour le prof seul). Case marquée par `event_config_json.tenir.defi` (`isDefiMarker` du cœur `glMarkerEventConfigCore`)                                                                                                                                                                                                       |
| `lib/glTrameImport.js`, `lib/glTrameDefis.js`, `routes/gl/games/defis.js`, `src/gl/defis/trameCore.js`                             | lot 3 : défis de la Trame — chargeurs des trois catalogues ; cœur pur (classement des flèches, fin de niveau, cascade, indices, bornes d'un état) ; données de partie (modèles sans solutions, sauvegarde stricte, récompense sans ressource, suivi) ; routes. Détail : `docs/GL_DEFIS.md`                                                                                                                                                                                                                                                                                                                                                              |
| `lib/glSpellFenetres.js`                                                                                                           | fenêtres (message), limites, pot pré-rempli                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `lib/glSpellEffectsApply.js`                                                                                                       | exécution des effets automatiques, « Nommer » au clic du prof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `lib/glSpellCast.js`                                                                                                               | coût en gemmes (une seule monnaie, M1), sort du pacte, file du prof, intégration des effets                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `lib/glHonneurs.js`, `lib/glHeritage.js`, `lib/glVoyageurPlume.js`, `lib/glTenirOlu.js`, `lib/glTenirExports.js`                   | honneurs / titres / missions (noms affichés : `lib/glHonneursLibelles.js`, L2), Héritage, relecture des Lettres, Olu (dont `signalerBoursePleineSiBesoin`, E5), exports CSV (`badges.csv` par paliers)                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `lib/glLettreMentorat.js`, `lib/glDelaiFiche.js`                                                                                   | ensemble unifié (M23) : **Lettre** et **Mentorat**, payés une fois, jamais remboursés — contrôle avant débit (`assertSortPersonnelLibre` : un Mentorat par séance et par classe), ouverture au lancement (`ouvrirLettreTx`, `ouvrirMentoratTx`, appelés par `applySpellEffectTx`), écriture et réécriture (`ecrireLettreTx`), jugement (`jugerMentoratTx`), nouvelle tentative (`retenterMentoratTx`), sortie automatique (`reporterMentoratsTx`), vue de l'élève (`buildVueDuJoueur`) ; délai des fiches imposé par `tenir_delai_fiche_secondes` (`lib/glSettings.js › getGlGatingSiteSettings`). Écran : `src/gl/components/GLSeuilPagesVoyageur.jsx` |
| `lib/glReponsesSurSite.js`, `scripts/gl-controle-reponses-sur-site.js`                                                             | ensemble unifié (M22) : contrôle en lecture seule « la réponse est-elle sur le site ? » (mots de la bonne réponse cherchés dans les fiches et termes reliés), sortie CSV ; `lib/glChasse.js › pisteDeReponse` sert la piste après un « pas encore »                                                                                                                                                                                                                                                                                                                                                                                                     |
| `lib/glRewards.js`, `glRewardsCatalog.js`, `glRewardsMetrics.js`, `glRewardsHooks.js`, `glRewardsBatch.js`, `glRewardsBackfill.js` | **badges individuels sur le moteur commun** (`docs/REWARDS_ENGINE.md` § 5) : instance `gl`, catalogue (16 badges, paliers Fil / Nœud / Étoffe), mesures bornées au joueur, évaluation au fil de l'eau et de nuit, rattrapage ; `lib/glTenirBadges.js` et `gl_player_badges` sont **hérités, en lecture seule**                                                                                                                                                                                                                                                                                                                                          |
| `lib/glProjection.js`                                                                                                              | jeton de projection (JWT `gl_guest`, 12 h, `sha256(jti)` révocable)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `lib/glMarketPlace.js`                                                                                                             | annonces, dons, parures (sans image : pastille texte, achetable) ; M19 : parure gardée toute l'année (`gl_player_parures`), posée ou rangée depuis la garde-robe du Seuil                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `lib/glTenirSync.js`, `routes/gl/admin-tenir-catalogues.js`                                                                        | synchronisation des catalogues `data/gl/tenir/` (empreintes, import tolérant, rapport, écran d'administration)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `lib/glRandom.js`                                                                                                                  | aléa centralisé (`crypto` par défaut ; `GL_RANDOM_SEED` hors production → mulberry32, une graine par partie `seed ^ gameId`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `lib/glClock.js`                                                                                                                   | horloge injectable (`now()`, décalage de simulation par appel ou en-tête `X-GL-Sim-Clock` si `GL_SIM_ALLOW=1` hors production) ; semaines ISO, trimestres                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `lib/glBourses.js`                                                                                                                 | **seule** écriture des bourses (`applyBourseDeltaTx`) + grand livre `gl_resource_ledger` (delta, soldes après, cause, évènement) ; bourse de départ à la création d'une partie du plateau 1 (`poserBoursesDeDepartTx`, cause `depart`)                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `lib/glTenirInvariants.js`                                                                                                         | invariants d'une partie (bourses, livre, pions, voile, pages, relances) : fonction pure + chargeur depuis la base                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `src/shared/glCaseNumeroCore.js`                                                                                                   | numérotation humaine des cases (numéro = rang + 1), bandeau et journal alignés (miroir `lib/shared/`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/shared/glTenirCaseEffetCore.js`                                                                                               | **vérité des cases** : effet réellement appliqué en mode tenir (peuple, Trame = +1, C4, pertes neutres, Sentier, tour passé) et sa mise en mots ; `lib/glMarkerVitalityEffects.js` (moteur) et `lib/glMarkerEffects.js` / `src/gl/utils/glMarkerEffects.js` (affichage) partent du même noyau (miroir `lib/shared/`)                                                                                                                                                                                                                                                                                                                                    |
| `lib/glBourses.js` (réserve)                                                                                                       | réserve de la caravane E4 : `creditReserveTx` (surplus au plafond, `reserveTeamId` de `applyBourseDeltaTx`), `debitReserveTx` (pot des sorts, Seuil), `loadReserve` / `listReserves` ; lignes du livre `kind = 'reserve'`                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `lib/glNiveauxAdmis.js`                                                                                                            | niveaux de questions admis en mode tenir (6e, cycle 3, collège, base) pour les cases et les fouilles de secours ; repris par l'audit `gl_case_levels_not_6e`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `lib/glMarkerPromiseAudit.js`                                                                                                      | promesses des cases contre l'effet appliqué (texte d'auteur, libellés de branche en mode tenir, perte en cas d'échec) ; contrôle `gl_marker_promises` de `foretmap_audit_all` et du rapport de santé                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `lib/glDiagnostic.js`, `lib/mcp/glBridge.js`, `lib/mcp/tools/domains/gl*.js`                                                       | diagnostic d'une partie (lectures pures + chargeurs : invariants, grand livre par cause, réserves, durées des tours, compteurs, verdict) ; pont G&L du connecteur Claude (JWT MJ éphémère signé pour l'enseignant connecté, `MCP_GL_FORBIDDEN` sans rôle G&L) ; dix outils MCP `gl_*` (`docs/MCP.md` § G&L), audits `gl_tenir_zones`, `gl_spells_legacy`, `gl_rewards_catalogue`, prompt `diagnostiquer_partie_gl`                                                                                                                                                                                                                                      |

## Routes

Toutes sous `/api/gl/games/:id/…` sauf mention (détail dans [`API.md`](API.md)) :
`tenir`, `tenir/profil`, `tenir/escalier/suite`, `tenir/ce-qui-change`, `tenir/olu`, `tenir/retrait`, `tenir/tour/*`, `tenir/lancer`,
`tenir/des/:id/valider|refuser`, `tenir/tour/team-spirit`,
`tenir/tour/olu-corrige`, `tenir/peripetie/passer`, `projection-token`, `chasse/*`,
`tenir/honneurs|missions|badges|chimeres|plumes|mentorats` (`badges` hérité, délègue au moteur commun),
`tenir/players/:playerId/mot-de-passe` (mot de passe provisoire, rendu une fois), `spell-casts/*` (v2), `/api/gl/market/annonces|dons|parures`,
`/api/gl/rewards/me|me/seen|games/:id|games/:id/award` (badges, `routes/gl/rewards.js`),
`/api/gl/voyageur/spells/flair/cast`, `/api/gl/voyageur/lettre/:id`,
`/api/gl/voyageur/mentorat/:id/retenter`, `/api/gl/admin/classes/:classId/exports/*.csv`,
`/api/gl/admin/chasse-zones`, `/api/gl/admin/tenir/catalogues[/sync]`,
`defis-case/*` (lot 2), `defis`, `defis/:defiId`, `defis/:defiId/indice`, `defis/suivi` (lot 3,
défis de la Trame : [`GL_DEFIS.md`](GL_DEFIS.md)).

## Événements du journal (`gl_game_events`)

`tour_ouvert`, `tour_phase`, `tour_clos`, `vent_caravane`, `cartes_vers_cases`, `dice_roll`
(bénéficiaire), `avance_libre`, `des_saisie_attente`, `des_saisie_refusee`, `marker_effect`
(`tonalite`, `sentier`), `peripetie`, `arrivee_camp`, `relance_bonus`, `fouille`,
`chasse_sonde` (la sonde d'une bonne réponse de case), `sablier_regle`, `page_revelee`,
`page_trouvee`, `page_reparee`, `page_lue`, `page_tenue` (bourses privées), `carnet_complet`,
`piste`, `voile_avance`, `voile_dort`, `voile_recul`, `chapardeur` (privé), `nid_rendu` (privé),
`retrait`, `team_spirit`, `lumiere_palier`, `lumiere_choix`, `olu_erreur`, `olu_corrige`, `olu_bourse_pleine` (privé, E5),
`spell_cast`, `spell_effect`, `spell_file`, `spell_effect_applied`, `heritage_recu` (privé),
`honneur`, `mission_reussie`, `badge` (privé), `pas_encore` (réponse fausse de chasse, de lecture ou de case : rien ne se retire), `chimere_validee`, `plume_validee` (Lettre validée, en marge), `mentorat_valide`, `seuil_clos` (libellé « Le camp »),
`don`, `annonce_*`, `parure_*`, `defi_trame_reussi` (lot 3 : type, biome, mode ; sans nom d'élève),
`escalier_pas` (une marche de l'escalier du chapitre 1 : `pas`, `modules`, `sorts`, `motif`), `page_temoin` (`zoneKey`).
Un évènement peut porter `payload.olu` : les lignes d'Olu « première fois » à dire avec lui.

**Olu, la phrase qui correspond (plan « le tour au tableau » du 14/12/2026, lot L1).** Chaque
évènement du journal donne un moment d'Olu (`EVENT_MOMENTS`, `lib/glTenirOlu.js`) ; la ligne se
tire parmi celles du moment **dont le `quand` convient à l'évènement** (`ligneConvient`, noyau
pur `src/shared/glOluQuandCore.js`, miroir `lib/shared/`). Clés d'un `quand`, toutes à tenir :
`evenement` (type), `verdict` (fouille, sonde), `correct` (réponse), `faces` (dés, ordre
indifférent), `des` (nombre de dés), `pourUneAutre` (dés lancés pour une autre équipe), `sort`
(code), `raison` (recul du voile), `via` (ce qui a produit l'évènement : `fouille` ou `lanterne`
pour `page_revelee`), `sansEffet` (arrivée sur une case posée sans qu'elle se joue :
`payload.sansEffet === true`). Une ligne précise passe avant une générique, un double ou des
dés prêtés avant le reste (`lignesLesPlusPrecises`) ; une ligne désignée par l'évènement
(`payload.oluId`, recul de Lumière) passe d'abord. Sans ligne qui convienne, Olu se tait : les
moments `jet`, `question`, `fouille`, `tenir`, `voile`, `sort`, `sonde` (`MOMENTS_A_QUAND`)
n'ont plus de phrase de repli, et chacune de leurs lignes actives porte un `quand`
(`tests/content/gl-olu-lignes-quand.test.js`). Moments du tour : `main` (`turn_change`),
`question_posee` (`marker_question_presented`, propre à l'état « question » de la tablette),
`arrivee` (`marker_arrival`, variable `{case}` = `payload.markerLabel`), `sonde`
(`chasse_sonde`, une ligne par verdict), `camp` (`arrivee_camp`) ; `vent_caravane` dit sa ligne
du moment `jet`. Lignes désactivées faute d'évènement qui les dise juste : `olu-27` (empreintes
d'une autre équipe), `olu-31` (`page_lue` veut dire qu'on la lit), `olu-34` à `olu-37` (sous le
voile, sortie, page pâlie, zone pâlie : `voile_avance` ne nomme aucune équipe et aucune clé ne
lit ses listes ; les lignes « première fois » `sous_le_voile`, `palissement`, `page_temoin` le
disent).

Libellés lisibles (élève / MJ / projection) : `lib/glJournalPresentTenir.js`, branché dans
`lib/glJournalPresent.js` ; en partie tenir (`context.tenir`, posé par `routes/gl/journal.js`),
les libellés tenir priment sur les classiques (`move`, `spell_cast`, `marker_effect`,
`qcm_answer`…) et `tests/gl-journal-tenir-exhaustif.test.js` relève tous les types émis par le
moteur : aucun ne tombe plus sur « Un évènement s'est produit ». Le modèle de vue client
(`src/gl/utils/glAppShellHelpers.js › toGameViewModel`) conserve le bloc `tenir` de
`GET /games/:id` ; sans lui, aucun écran tenir ne se monte.

## Correctifs de la simulation du 7 novembre 2026

Trois chapitres 1 joués de bout en bout (prof et 20 élèves virtuels, surfaces hybride et
tablette, contenu réel : plateau 1, 931 QCM, 205 feuillets, 276 espèces, ~1 400 appels, aucun
5xx). Choix faits par défaut, chacun réglable :

| #   | Sujet              | Choix                                                                                                                                                                                                          | Réglage                                        |
| --- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| C1  | Progression        | nombre de cases au choix, en avant ou en arrière, 2 gemmes la case (29/11/2026 ; avant : ±1 case), **sans** appliquer la case d'arrivée ; lançable seulement si le dernier jet du tour est celui de l'équipe   | `gameplay.tenir_progression_applique_case`     |
| C2  | Relance            | même fenêtre que C1 (`gl_game_rounds.dernier_jet_json`)                                                                                                                                                        | —                                              |
| C3  | Relances de case   | **supprimées le 24/11/2026** : une case (trois sous le voile) et une sonde, sans relance (`/qcm/answer` → `tenir.bonus { cases, sousVoile, relance: false }`)                                                  | — (`tenir_relances_max_par_tour` : sans usage) |
| C4  | Cases positives    | +1 ressource du peuple, comme la Trame ; une perte neutre hors Souffle ne retire rien                                                                                                                          | `gameplay.tenir_cases_positives`               |
| C5  | Péripéties         | aussi sur les cases `behavior` sans effet de tonalité négative ou neutre ; jamais sur un Défi ; description de la case jointe                                                                                  | `gameplay.tenir_peripeties_cases_neutres`      |
| C6  | Retrait            | l'élève en retrait ouvre et tient une page (gains d'équipe) ; Marché et pot inchangés                                                                                                                          | —                                              |
| C7  | Zone `cz-p2-08`    | le 7 novembre, zone mise en attente : son feuillet d'alors, `ep-I-08`, est au plateau 3. **Remplacé par L5** (17 novembre, migration 365) : zone active avec le feuillet `ep-I-06`, question de lecture active | —                                              |
| C8  | Passeur p4 ordre 4 | l'importeur du Passeur accepte un feuillet d'un plateau antérieur, avec avertissement                                                                                                                          | —                                              |
| C9  | Connexions         | limiteur d'authentification 300 / 15 min / IP (NAT du lycée), journal `auth_rate_limit_reached` par fenêtre                                                                                                    | `FORETMAP_AUTH_RATE_LIMIT_PER_15MIN`           |
| C10 | Parures sans image | achetables en pastille texte                                                                                                                                                                                   | —                                              |

Et aussi : pistes de veillée par `especes` de zone (35 zones renseignées), erreur d'Olu filtrée
par plateau (`plateaux`), noms d'équipes typés par peuple (une fois par classe et par année),
scripts `gl-import-*.js` (xlsx) réparés (`await`), descriptions des cases de déplacement
(migration 335, contrôle `tests/content/gl-markers-coherence.test.js`).

**Banc de simulation** (garde-fou) : il ne s'exécute jamais contre la base de prod — une base
dont le nom ne finit pas par `_sim` ou `_test`, ou `NODE_ENV=production` sans `GL_SIM_ALLOW=1`,
est refusée (`tools/gl-sim/garde.js`). Briques : aléa rejouable (`GL_RANDOM_SEED`), horloge
(`X-GL-Sim-Clock`), grand livre et invariants. Le banc en série (`tools/gl-sim/`, 23 scénarios,
grille d'équilibrage, modèle rapide, `npm run test:sim`) est livré le 8 novembre 2026 :
`docs/GL_SIMULATION.md`. Il a relevé quatre bogues du moteur, corrigés dans le même lot
(`tests/gl-tenir-correctifs-banc.test.js`) : `spell_cast` et `replay.timeline` servaient les
contributions et soldes d'une autre équipe à un élève (événement `private` en tenir, replay
expurgé) ; `seuil_clos.honneurs` toujours `null` ; import des questions de lecture en erreur de
clé étrangère sur une zone écartée ; cases Souffle « passe ton tour » sans effet (le jet suivant
répond `TOUR_PASSE`, l'équipe fouille et lit quand même, le prof peut la porter en `libre`) ;
interblocage InnoDB quand deux équipes jouent au même instant (`withTransaction` rejoue la
transaction, `tests/db-transaction-deadlock-retry.test.js` ; depuis le 23 décembre 2026, l'ordre
des verrous évite ceux des gestes de jeu, voir « Surfaces et verrous »).

## Vérité des cases et équilibrage du 8 novembre 2026

Bilan du 7 novembre (prod en lecture seule, 11 814 tests verts, 4 000 chapitres simulés par
plateau) : des cases annonçaient des effets que le moteur n'appliquait pas, et le voile écrasait la
chasse aux plateaux 3-4 (57 à 69 % des équipes dessous, 53 à 63 % des pages pâlies, carnet complet
≤ 1 %). Réponses, chacune réglable (`docs/GL_TENIR_A_DEUX_REGLES.md` § 4, 5, 7, 8, 15) :

| #   | Sujet                   | Choix par défaut                                                                                                                                                        | Réglage                                         |
| --- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| V   | Vérité des cases        | le texte d'arrivée est **calculé** depuis l'effet appliqué (`glTenirCaseEffetCore`) ; `effet_mecanique` reste un champ d'auteur (studio) ; migration 337                | —                                               |
| E1  | Vitesse du voile        | dé gris `1d6 + {1:3, 2:4, 3:5, 4:6}` : seul le plateau 1 ralentit                                                                                                       | `tenir_voile_bonus_par_plateau`                 |
| E2  | Fouille de réparation   | +1 fouille par tour pour une équipe gnome, page pâlie seulement, comptée dans le quota (« 1 + 1 réparation »), refus `FOUILLE_REPARATION_SEULEMENT` ailleurs            | `tenir_fouilles_reparation_gnome` (1 ; 0 = off) |
| E3  | Plancher de pâlissement | une zone de rang < 8 est traitée comme de rang 8 au passage du voile (`GREATEST`) ; géométrie et rang affiché inchangés                                                 | `tenir_palissement_rang_plancher` (8 ; 0 = off) |
| E4  | Réserve de la caravane  | le surplus au plafond va à la réserve de l'équipe (en gemmes, par partie) ; elle paie en premier le pot des sorts ; visible équipe + prof ; zéro au camp                | `tenir_surplus_reserve` (true)                  |
| E5  | Rappel d'Olu            | ≥ 3 membres au plafond → « Vos bourses débordent… » une fois par séance, écran d'équipe seulement (événement privé `olu_bourse_pleine`)                                 | `tenir_olu_bourse_pleine` (true)                |
| E6  | Zones du plateau 2      | 8 zones actives depuis L5 (17 novembre : `cz-p2-08` avec le feuillet `ep-I-06`) ; 7 le 8 novembre, cette zone attendant son feuillet ; règle écrite « 8 / 8 / 10 / 10 » | `zones_par_plateau` (inchangé)                  |

Invariants ajoutés (`lib/glTenirInvariants.js`) : `RESERVE_NEGATIVE`, `RESERVE_LIVRE`, `LIVRE_TOTAL`
(Σ initiaux + Σ mouvements = Σ bourses + Σ réserves : le surplus n'est jamais perdu),
`FOUILLES_QUOTA`. Tests : `tests/gl-tenir-equilibrage.test.js`, `tests/gl-tenir-case-effet-core.test.js`,
`tests/content/gl-marker-promises.test.js`.

Hygiène du même lot (migration 340, `lib/glNiveauxAdmis.js`) : sorts hérités en `propose`, niveaux de
questions bornés à la 6e en mode tenir (cases et fouilles de secours), bornes de difficulté des cases
251 / 253, script `npm run gl:photo-credits[:dry]` (crédits photo des QCM depuis Wikimedia Commons),
encart « Comment fonctionne le marché ? » sur La place (`docs/captures/tenir-v2/marche-encart-regles.png`),
workflow nocturne `e2e-gl-nightly.yml`, journal de démarrage avec RSS maximale avant arrêt brutal et
lignes de crontab attendues (`docs/EXPLOITATION.md`).

## Captures

Captures « après » du 7 novembre 2026 : `docs/captures/tenir-v2/apres-1-ecran-du-tour-1440x900.png`
(console du prof, écran du tour visible sans défilement), `apres-3-projection-1920x1080.png` (plateau
en lecture seule), `apres-2-ecran-equipe-tablette-1024x768.png`, `apres-5-ecran-equipe-telephone-390x844.png`.

`docs/captures/tenir-v2/` : écran du tour projeté avec voile, écran d'équipe (tablette),
projection, Marché (partie d'exemple anonyme, profil `complet`). Ces quatre images sont
retirées depuis le 26/12/2026, à retrouver par [`docs/captures/README.md`](captures/README.md).

Lot « Vérité et mesure » (14 novembre 2026, base du banc, élèves fictifs) :
`lot1-retour-pas-encore-tablette-1024x768.png` (retour « Pas encore. … » après une fouille),
`lot1-sablier-panneau-console-1440x900.png` (panneau de réglage du sablier du tour),
`lot1-durees-du-tour-console-1440x900.png` (ligne « Ce tour : … » ; durées reportées sur une
séance type, la base du banc jouant le tour en quelques secondes).

Lot « Plusieurs appareils » (17 novembre 2026, partie d'exemple, élèves fictifs, produites par
`e2e/gl-tenir-tablettes.spec.js`) : `tablette-attente.png` (la tablette attend d'être acceptée
dans son équipe), `appareils-demande.png` (« Une tablette demande à rejoindre l'équipe. » sur un
appareil déjà dans l'équipe), `appareils-la-main.png` (« Lina prépare un sort… », gestes éteints),
`appareils-etat-perime.png` (l'écran arrivé en second : « L'équipe vient de jouer. Voici où
vous en êtes. »).

Lot « Défis de la Trame » (15 novembre 2026, partie d'exemple, élèves fictifs, produites par
`e2e/gl-tenir-defis-trame.spec.js`) : `defis-retisser-tablette.png` et
`defis-retisser-reussi.png` (Retisser niveau 5 sur une tablette d'équipe, 1024 × 768),
`defis-alteree-telephone.png` (la trame altérée en mode liste, 390 × 844, un retour « Pas
encore. »), `defis-suivi-console.png` (onglet « Défis » de la console, 1920 × 1080).

Lot « Écrans de séance » (20 et 21 novembre 2026, parties d'exemple, élèves fictifs) :
`docs/captures/ecrans-de-seance/avant/` et `apres/` — tablette 1024 × 768 (geste, fouille,
retour, jet en suspens, main ailleurs, tiroir), compte d'un élève, téléphone 390 × 844, console
1440 × 900 (mode séance), projection 1920 × 1080 (jeu, souffle, accroche), visite guidée,
connexion. Les images « après » sont réécrites par `e2e/gl-tenir-tablettes.spec.js`,
`gl-tenir-escalier`, `gl-tenir-ecrans-relus` et `gl-tenir-projection`. Les images de
`docs/captures/tenir-v2/` restent celles **d'avant** ce lot (les mêmes e2e les réécrivent à
chaque passage : ne pas les recommiter par mégarde).

## Surfaces et verrous

Deux surfaces sont proposées dans les sélecteurs, `tablette` et `tableau` ; `hybride` reste dans
le moteur pour les anciennes parties (sa ligne est gardée ci-dessous). Au tableau, la console du
prof monte l'écran de l'équipe active (bloc « Équipe active ») : le prof, ou un élève venu au
poste, y joue chaque geste pour elle — question, sonde, fouille, lecture, sorts.

| Surface  | Lancer / répondre                                                  | Fouiller                                       | Lire | Marché pendant `jeu` |
| -------- | ------------------------------------------------------------------ | ---------------------------------------------- | ---- | -------------------- |
| tableau  | prof seulement (écran du tour, équipe active, l'une après l'autre) | prof                                           | oui  | non                  |
| hybride  | chaque équipe, en phase `jeu` (depuis le 19 novembre 2026)         | chaque équipe, sur fenêtre ouverte par le prof | oui  | oui                  |
| tablette | chaque équipe, en phase `jeu` (dés physiques validés prof)         | chaque équipe                                  | oui  | oui                  |

Le serveur rejoue les permissions (`assertActionOuverte` pour lancer / répondre / fouiller,
`resolveLectureContext` pour lire et tenir, le routeur du Marché pour toute action) ; le client ne
fait que griser. Un élève ne force pas un mode de dés hors de sa surface, sauf vers la file de
validation du prof.

**Un seul ordre de verrous** (23 décembre 2026, `lib/glVerrouTour.js › verrouillerTourTx`). Un sort
verrouillait la partie puis les effets du tour ; un dé ou une fouille prenaient les effets puis la
partie (clé étrangère du premier `INSERT`). Joués au même instant, ils s'interbloquaient, et après
deux rejeux l'équipe lisait « Erreur serveur ». Les gestes de jeu (dé, fouille, sonde, lecture,
réponse, sort lancé, « Fermer » une question, phase, équipe suivante) prennent désormais, **avant
toute lecture**, la partie (lecture partagée ; en exclusif pour un sort limité, la clôture et
l'équipe suivante), puis la ligne du tour, puis le reste. Les gestes d'une même partie se suivent donc ; deux
parties ne se gênent pas. Les gestes secondaires (parts d'un pot, présences, demandes du prof) gardent
le rejeu de `withTransaction` pour seul filet. Tests : `tests/gl-tenir-ordre-verrous.test.js`.

**Jeu en parallèle** (lot 2, 15 novembre 2026). En `hybride` comme sur `tablette`, **les équipes
jouent en même temps** : il n'y a d'« équipe active » qu'au tableau. Ce qui en découle :

- **Qui agit** : un compte d'élève, ou la **tablette de l'équipe** (session ouverte par le lien de
  classe, `lib/glClassLink.js`, acteur `team` de `lib/glActeur.js`). Une tablette a les droits
  d'un membre, pour sa partie et son équipe, tant qu'un tour est ouvert (409
  `TEAM_SESSION_HORS_TOUR` sinon). **Bourses au propriétaire** (M13) : elle ne fait que les gestes
  d'équipe ; un geste qui touche la bourse d'un élève (Marché, « pas moi ») se fait depuis le
  compte de cet élève, ou par le prof (403 `BOURSE_AU_PROPRIETAIRE`, `resolveActingPlayer`).
- **Présences** (M14) : tout le monde est présent par défaut (`lib/glPresences.js`) ; l'équipe
  dit qui manque, le prof corrige. Un élève noté absent, ou en retrait, regarde le tour depuis
  son compte sans jouer (M13, 403 `SPECTATEUR`).
- **Jets et fenêtres par équipe** : le dernier jet, la fenêtre « après le jet » et le jet en
  suspens (Relance) se tiennent **par équipe** (`derniersJets`, `lib/glArriveeSuspendue.js`) ; un
  autre geste de l'équipe (fouiller, répondre, lire, tenir) garde son jet. Une question de case
  due à une arrivée suit l'équipe si elle est déplacée (`questionsEnAttente`).
- **File unique du prof** (`gl_game_demandes`, `lib/glDemandes.js`) : tout ce qui attend son
  geste y prend une ligne, et **chaque ligne a sa sortie automatique** — sortie de la phase `jeu`
  (présences, dés à valider, jets en suspens), **clôture du tour** (sort du tour non appliqué,
  ex. Nommer : rendu à l'équipe), ouverture du tour suivant (sort d'activité non appliqué :
  rendu), camp (tout le reste, défis de case compris).
- **« Tout au tableau »** (`POST …/tenir/surface`) : en pleine séance, le prof reprend la main ;
  les jets en suspens s'appliquent, les tablettes restent connectées sous les droits du tableau.
  Pendant un tour ouvert, une équipe a toujours la main au tableau : sans équipe active, la
  première de l'ordre la prend (`assurerEquipeActiveTx`, aussi appelé par `PUT …/tenir/profil`).
  La console garde une sortie si la surface change ailleurs (réglage commun) : « Donner la main
  à … » (`equipe-suivante`, qui donne la main à la première équipe quand aucune ne l'a).

**Plusieurs appareils par équipe** (ensemble unifié, M13, 17 novembre 2026). Une équipe joue sur
plusieurs écrans : des tablettes de classe, les comptes de ses élèves. Trois règles, posées d'un
seul geste sur les routes d'équipe par `lib/glEquipeEtat.js › gardeDEquipe` (noyau pur
`src/shared/glMainCore.js`) ; l'état vit dans `gl_team_etat`, une ligne par équipe, née à son
premier geste.

- **Version d'état** : `gl_team_etat.version` avance à chaque geste de l'équipe. L'app renvoie la
  version vue (en-tête `X-GL-Etat-Version`, ou `etatVersion` dans le corps) ; la prise est un
  `UPDATE` conditionnel — de deux gestes partis avec la même version, un seul passe. L'autre
  reçoit 409 `ETAT_PERIME`, sans perte, et son écran se recharge. Un geste que le moteur refuse
  rend sa version. Un geste sans version (ancien écran, prof) n'est pas contrôlé ; le geste du
  prof pour une équipe avance sa version. Toute réponse d'un geste abouti porte
  `etatVersion: { gameId, teamId, version }`. Une connexion coupée avant la réponse ne rend pas
  la version : l'app rejoue son écriture avec la même version, et la trouve périmée. La réponse
  à une question déjà à l'écran repart une fois avec la version rendue
  (`src/gl/utils/glReponseSansPerte.js`) : une fouille déjà jouée ne se perd pas.
- **La main** : un geste décisif — `repondre` (question de case), `fouiller`, `tenir` (ouvrir une
  page à tenir), `sort` (préparer un sort) — la prend pour 60 s au plus (`main_holder` : `p:<id>`
  pour un compte, `s:<clé>` pour une tablette). Les autres appareils de l'équipe reçoivent 409
  `MAIN_AILLEURS` (« Lina répond… Attendez la fin de son geste. », prénom seul). Elle se rend à la
  fin du geste (réponse donnée, sort lancé ou annulé), sur `POST …/tenir/main/rendre`, à
  l'échéance, à la déconnexion de la socket de l'appareil (`lib/realtime.js`), quand le prof
  déconnecte la tablette, au changement de phase. Le prof n'est jamais retenu. Régler sa part ou
  dire « pas moi » reste un geste personnel, hors de la garde.
- **Absent spectateur** : `estSpectateur` (absent du tour ouvert, ou en retrait) → 403
  `SPECTATEUR` pour un compte d'élève, y compris pour accepter un appareil ; le bloc `tenir` porte `spectateur: true`, toutes
  permissions à `false`.
- **Sessions d'équipe protégées** (`lib/glGuestToken.js`) : `POST /class-link/session` rend une
  **demande** (202, `enAttente`), qui ne vaut qu'une fois acceptée (`accepted_at`) par un appareil
  déjà dans l'équipe ou par le prof ; elle expire seule au bout de 2 min. L'appareil qui attend
  relit `GET /class-link/demande` avec le jeton de sa demande.
- **Signal temps réel** `gl:game:equipe` (`emitGlEquipeSignal`) : la main a changé, ou un appareil
  demande à entrer — sans donnée, les écrans rechargent.
- **Délai de débat** : réglage `tenir_delai_debat_secondes` (8), tenu par l'écran sur la question
  de case (`GLTenirQuestionCard`).
- Hors d'un tour ouvert et hors mode « Tenir », la garde laisse passer sans rien toucher.

**Défis de la Trame** (lot 3, 15 novembre 2026). Ils se jouent **hors du tour** et ne dépendent
pas de la surface : un compte d'élève y joue à tout moment (mode `individuel`), le prof ou une
tablette d'équipe **quand aucun tour n'est ouvert** (mode `equipe` ; 409 `DEFI_TOUR_OUVERT`
sinon). Le serveur rejoue le peuple, le niveau ouvert et le porteur à chaque appel, classe les
flèches avec le cœur pur et la route du défi ne sert jamais une solution (les liens d'un biome se
lisent, eux, dans « La nature » → Réseau : c'est voulu). Aucun défi n'attend un geste du prof :
rien n'entre dans la file « Demandes ». Détail : [`GL_DEFIS.md`](GL_DEFIS.md).

**Sorts** (14 novembre 2026) : la permission de surface est rejouée à la création et au
lancement d'un sort (`lib/glSpellCast.js › assertTenirSurfacePermission`, noyau
`isSortPermisSurSurface`). Au tableau, un élève reçoit 403 `TENIR_PERMISSION` pour un sort dont
la fenêtre exige la phase `jeu` (`avant_jet`, `apres_jet`, `jeu`, `jeu_avant_fouille`,
`avant_jets_pacte`) ; les sorts de seuil, de veillée, d'activité et de fin de séance restent
ouverts. En hybride et sur tablette, seule la fenêtre du sort décide.

## Temps réel

`lib/realtime.js › emitGlGameEvent` est le seul point d'émission vers la salle de partie
(élèves, prof et projection partagent la même socket) : un payload `private: true` y est réduit
à ses `publicKeys` (`redactPrivateEventPayload`). Le prof relit la version complète par HTTP.
La clôture (`POST /end`) écrit `ended` et joue le camp (la clôture du chapitre, `lib/glSeuil.js`) dans **une seule
transaction** : si le camp échoue, la partie reste en cours et le geste se rejoue.

## Projection

`POST /projection-token` (prof) → URL `gl.html?projection=<jeton>` ; lecture seule de
`GET /games/:id`, `/tenir`, `/tenir/tour`, `/chasse`, `/tenir/olu`, `/tenir/honneurs|missions|chimeres`,
journal expurgé ; aucune bourse, aucun polygone, aucun motif de retrait ; révoqué à la clôture ou
sur `{ revoke: true }`.

Écran (`GLProjectionView`, « mode tableau ») : une grille plein écran, sans défilement à
1920 × 1080 — bandeau (partie, tour et phase en mots d'élève, sablier), plateau en
`presentation="projection"` (cases statiques, aucun bouton, voile `gl-voile-layer--projection`),
colonne de droite (équipes en pastilles, Lumière en jauge, carnet en pages, sans les indices),
et `GLTourJournal marquants limit={3}` en bas (`FAITS_MARQUANTS`, filtre fait à l'écran). À la
clôture du tour, la carte « À la prochaine séance » remplace l'écran (page du Passeur, indice
d'une page endormie, défis à préparer) ; « Voir le plateau » y ramène. Aucune route ne change.
Styles : bloc « Projection, mode tableau » de `src/gl/styles/gl-tenir.css` ; e2e
`e2e/gl-tenir-projection.spec.js`.

**Projection pilotée** (plan « le tour au tableau », lot L6, 14/12/2026 ; audit
`AUDIT_GL_TABLEAU_TABLETTE_2026-12-14.md` § 5.1 et § 6 A). Le poste du prof est souvent en
écran étendu : la souris passe sur la projection, un élève peut y cliquer (souris sans fil,
TBI). La session de projection reste une session d'onglet, en lecture seule ; mais dans le
**même navigateur**, le compte du prof vit dans le `localStorage`. La projection agit alors
**avec ce compte**, pour l'équipe active, exactement comme le bloc « Équipe active » de la
console : mêmes routes, même `teamId`, mêmes refus du serveur. Aucune route ni aucun droit ne
change (`docs/API.md` inchangé).

- `apiGLCompte(path, method, body, options)` et `getGlCompteSession()`
  (`src/gl/services/apiGL.js`) : le jeton du compte, jamais celui de l'onglet ; un 401 ne vide
  aucune session. Les hooks `useGlChasse`, `useGlQuestionDeCase`, `useGlTenirTour` (et
  `repondreSansPerte`) prennent une option `api` (défaut `apiGL`) utilisée pour tous leurs
  appels.
- `useProjectionPilote({ gameId })` (`src/gl/hooks/`) → `{ pilote, actif, setActif, api }` :
  `pilote` si le compte du navigateur est un prof (`isGlStaffAuth` : `gl_admin`, sans prise de
  contrôle) **et** s'il lit `GET …/tenir/tour` de la partie. `actif` : l'interrupteur « Les
  élèves jouent au tableau » du bandeau (montré seulement si `pilote`), mémorisé par onglet
  (`sessionStorage`, clé `gl_projection_pilote_${gameId}`, allumé par défaut).
- `GLProjectionCommande` (`src/gl/components/tenir/projection/`) : au tableau, pendant le jeu,
  pour l'équipe active seulement (`commandeOuverte`), le geste suivant en gros bouton (64 px au
  moins), choisi par `gesteDeLaCommande` (pur : `maintenantVousPouvez` avec les droits du prof,
  ordre répondre, lancer, sonder, fouiller ; une question déjà tentée passe en dernier).
  « Lancer les dés » (deux cubes dessinés ; en dés physiques, la saisie des faces) ;
  « Répondre à la question » : la question est **présentée par la projection** et ses choix se
  touchent sur toute leur ligne (`GLTenirQuestionCard`). Le jeton de présentation n'existe que
  sur l'écran qui a posé la question (`markers/:id/present-question` le rend à l'appelant seul ;
  l'évènement `marker_question_presented` ne porte ni le jeton ni la bonne réponse) : une question
  posée que la commande ne tient pas (projection rechargée, question de la console) donne
  **« Reprendre la question »**, qui la présente de nouveau, après `REPRISE_APRES_MS`. La sonde arme le
  plateau projeté d'elle-même (« Sondez le paysage : touchez un dessin. ») ; « Fouiller » l'arme,
  « Arrêter de fouiller » le désarme ; la question d'une page qui dort s'ouvre sur la projection.
  « On passe » sur la péripétie (`GLProjectionMoments`, `peripetiePassable`). **« Lire une page »**
  (`data-geste="lire"`, prop `pagesALire`, `onLirePage`) : après les dés et la question, entre
  « Fouiller » et « Nous avons fini », pour les pages que `pagesALirePar({ carnet, team })` rend à
  l'équipe active ; une seule s'ouvre, plusieurs passent la bande de lecture en `choixDePage`
  (`GLProjectionPagesEnAttente`, `lecture.pour`). La ligne `gl-projection-commande-sorts`
  (`texteDesSorts`) suit l'escalier (`tenir.escalier.sorts`) et le rôle qui tient les sorts à cet
  effectif. Ni lancer d'un sort, ni voile, ni « Équipe suivante » : la console les garde.
- **Finir le tour au tableau, voile fermé compris** : `finDeLOrdreDuTour` vaut `suite` (escalier) ou
  `dort` (voile éteint) ; la dernière équipe a « Nous avons fini » comme les autres, puis `gesteDuProf`
  rend `suite` (« Passer à la suite », phase `souffle` avec `{ dort: true }`, comme la console).
- **Un double appui ne coûte rien** (`DOUBLE_APPUI_MS`, `glToucherQuiPasse.js`, une seconde) : le plateau
  qui vient de s'armer ignore le toucher ; à l'arrivée de la main, aucun bouton ; « Nous avons fini »
  avec des fouilles restantes demande un second toucher (« Finir quand même », `FIN_A_CONFIRMER_MS`).
- **Un seul compte des fouilles** : `useGlChasse` garde celui de la réponse (`fouillesApres`), que
  `tourAvecFouilles` pose sur le tour tant qu'aucune lecture plus récente n'est arrivée ; entre la
  lecture du prof et celle de la projection, la commande suit la plus fraîche (`tourLuA`).
- **Une lecture manquée se rejoue seule** : la vérification du compte (`REESSAI_PILOTE_MS`, sauf refus
  401, 403 ou 404) et la première lecture du tour (`RELECTURE_MANQUEE_MS`, comptée par
  `useGlTenirTour().echecs`) ; une lecture lente encore en cours n'est jamais redemandée.
- Plateau : `GLGameBoard` en `presentation="projection"` reçoit `fouilleMode` et `onFouille`
  **seulement** en mode piloté ; le pointeur ne passe qu'à la sonde ou à la fouille armée
  (classe `is-armee` de `.gl-projection__board`). Un double toucher ne fouille qu'une fois, un
  double appui n'envoie qu'un geste (verrou de l'écran, bouton grisé pendant l'appel).
- Un refus (phase passée, équipe changée…) : son message en français dans la commande
  (12 s, ou jusqu'au geste suivant), et la projection se relit aussitôt ; jamais d'écran figé.
- Le même lien ouvert sur un autre poste, ou là où un élève est connecté, n'a aucun bouton de
  plus (aucun bouton grisé non plus).

Styles : bloc « Projection — commande (L6) » de `gl-tenir.css`. Tests :
`tests-ui/gl/apiGLCompte.test.js`, `useProjectionPilote.test.jsx`, `GLProjectionCommande.test.jsx`,
bloc « projection pilotée (lot L6) » de `GLProjectionView.test.jsx` ; e2e
`e2e/gl-tenir-projection-pilotee.spec.js` (captures `docs/captures/gl-tableau/l6/`).

## Écrans de séance (20 novembre 2026)

> L'habillage de ces écrans (la table de jeu : cadre du peuple, plaque de rôle « …, à toi »,
> jetons de verre, pictogramme du voile) est décrit dans `docs/GL_TABLE_DE_JEU.md`, avec la
> navigation en cinq onglets (§ 8), « Mon sac » en deux états (§ 9) et les règles des
> surcouches — une seule à la fois, le jeu passe toujours (§ 10).

Trois écrans servent en classe ; ce lot n'a changé aucune règle, aucun schéma, et une seule
route (un champ optionnel sur l'envoi d'un média, voir « Accueil » plus bas).

**Écran d'équipe, en trois choses** — `GLTenirEcranEquipe` (`src/gl/components/tenir/`), le
même sur la tablette (`GLTeamSessionView`, tour ouvert ou non) et sur le compte d'un élève
(`AppGL`, onglet du plateau) :

- le plateau, reçu par la prop `board` (`<GLMapView presentation="tenir" />` : ni titre, ni
  panneau, un seul bouton « Recentrer ») ;
- la carte du moment, `GLTenirMoment` : `momentDeLEquipe` (`src/gl/utils/glTenirMoment.js`,
  fonction pure) rend **un seul** état, le premier vrai de `ETATS_DU_MOMENT` ; en état `geste`,
  un gros bouton selon `ORDRE_DES_GESTES` (répondre, lancer, sonder, fouiller, lire, sorts) et
  `PUCES_MAX` puces. Un geste fermé est **absent** (plus de bouton grisé). L'état `trouvaille`, juste
  après `question`, laisse jouer l'oiseau : la question reçue s'ouvre 2,2 s plus tard au plus
  (`docs/GL_TABLE_DE_JEU.md` § 13). La sonde (`sonder`,
  servie par `sondesRestantes` de `GET …/tenir/tour`) n'est jamais un bouton : en tête, elle
  donne l'état `sonde` (« Sondez le plateau : touchez un dessin. »), et l'écran arme le plateau
  (`useGlChasse › setFouilleMode(true, { sonde: true })`) ;
- le bandeau `GLTenirBandeau` (phase, sablier, bourses, icône « Relire l'écran » si le temps
  réel est coupé — `useGlTempsReelCoupe` — ou l'état périmé) et son tiroir `GLTenirTiroir`.

Toute la logique (instantané du tour, question de case, Olu, péripétie, main, version d'état,
présences) vit dans `useGlTenirEquipe` (`src/gl/hooks/`). **Un seul écran d'équipe** depuis le
29/11/2026 (décision du 23/11) : l'ancien écran empilé a été supprimé ; en surface `tableau`,
le serveur n'ouvre aucun geste à l'équipe et la carte dit « Le tour se joue au tableau. ».
**Au tableau, le poste du prof** : `GLTourScreen` monte `GLTourEquipeActive` (bloc « Équipe
active ») à la place de la carte de l'équipe active — l'écran d'équipe avec `agirPourEquipe`
(chaque geste porte `teamId` : `useGlChasse`, `useGlTenirTour`, `useGlQuestionDeCase` ; bourses
masquées ; plateau sans fenêtre de case) et `finDuTour` (état `suivante` de la carte :
« Équipe suivante », ou « Le voile avance » pour la dernière équipe ; « Passer » ; « Passer la
question »). **Plus de fenêtre du plateau en « Tenir »** : `computeMarkerArrivalEnabled`
(`src/gl/utils/glGameplayRules.js`) rend faux pour un élève ; seul le plateau du prof garde la
sienne. **La piste d'un « pas encore »** s'ouvre en feuille (`useGlTenirPiste`, `GLTenirPiste`,
prop `lectureSeule` de `GLSpeciesDetailModal` et `GLGlossaryPopover`) sur la tablette d'équipe
et au poste du prof. La ligne d'Olu `olu-pf-comptes`
est dite par l'écran lui-même (`useGlTenirOlu`, option `ligneDeLEcran`), sans évènement. La ligne
`olu-pf-main` (« Un seul écran joue à la fois. ») vient du serveur : évènement `main_prise`, écrit
par la garde d'équipe à la première main gardée quand un autre écran de l'équipe est connecté
(`lib/glEquipeEtat.js › direLaPremiereMain`).
**Lire une page** : une seule feuille, `GLPageFeuille` (à la demande, `gl-page-feuille.css`), pour les pages
de la caravane, « Mes pages » et tout ce que `GLFeuilletDiscoveryPopover` ouvre. Rouleau à la première
ouverture (`glPageMemoire.js`, sur l'appareil), blocs à dérouler (`glPageBlocs.js`), phrase gardée
(`useGlPhraseGardee`), encre pâlie (`glPagePalissementCore.js`). La sortie lit `useTourOuvert`
(`glTourOuvert.js`). Une question ou une péripétie de la file des surcouches la ferme ; le panneau « Lire »
se ferme avec elle.
Phases en mots d'élève : `src/gl/constants/tenirPhases.js`. Tests : `tests-ui/gl/glTenirMoment.test.js`,
`GLTenirEcranEquipe.test.jsx`, e2e `gl-tenir-tablettes`, `gl-tenir-escalier`.

**Console, mode séance** — `GLTourScreen` déclare le mode (`useDeclarerModeSeance`,
`src/gl/utils/glModeSeance.js`), `GLTopBar` le lit et se réduit à une ligne. Ordre de l'écran :
bandeau du tour, demandes, équipes, le reste ; `GLClassLinkPanel` en une ligne ; avance libre
derrière « Corriger la position… » (`GLTourDesSaisie`). Les morceaux paresseux de la console
passent par `lazyAvecReprise` ; une panne réseau rend une phrase française selon la session
(`src/gl/constants/glPanneReseau.js`, `src/shared/networkFailureMessages.js`).

**Projection** — voir la section « Projection ».

**Accueil** — une image de marque envoyée depuis `GLBrandEditor` (`POST
/api/gl/admin/media-library`, champ optionnel `usage: 'brand'`) reçoit une variante WebP
(`lib/glBrandImages.js` › `ensureGlBrandVariant` : 1 600 px de large au plus, 200 Ko visés),
rangée sous `uploads/gl_brand/optim/` ; l'emplacement de `platform.brand` pointe vers elle,
l'original reste dans la médiathèque. Pour les images déjà en base (logo compris, 512 px) :
`scripts/gl-brand-optimiser.js`, à blanc par défaut. `GLBrandHub` et `GLAuthView` posent
`decoding="async"` et des dimensions explicites. Test : `tests/gl-brand-images.test.js`.

Captures avant / après : `docs/captures/ecrans-de-seance/`.

## Tests

Voir [`GL_TESTS.md`](GL_TESTS.md) § « Tenir à deux ».
