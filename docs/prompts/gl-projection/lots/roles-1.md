# Lot `roles-1` — Les rôles du jour, distribués par l'app

Couloir `projection` · vague 2 · attend : `cartes-1` · banc : fumée · migration : `mig-roles-du-jour` · Opus, effort
élevé. Décision : `DEC-159` (Oliv, 16/12 à 15 h 51 : « 1 à 4 », option 4 : la distribution des rôles au début de séance,
rotation équitable, temps de séance libéré).

## Constat

- Les cinq rôles (règles v4.1, § 2, M10) sont conseillés, jamais bloquants ; ils changent à chaque cours et le prof
  les distribue à la main. Le serveur ne lit jamais un rôle (`glTenirPermissionsCore`) et n'en garde aucun.
- À quatre, l'Assistante ou l'Assistant fait aussi l'Opératrice ou l'Opérateur (`roleDuGeste`).
- Les absences sont saisies à la console (`GLTourScreen.jsx`, « Enregistrer les absences ») ; les équipes sont
  rebrassées à chaque chapitre.

## Étapes

1. **Le calcul** (pur, `src/shared/glRolesDuJourCore.js`, testé) : ordre des rôles `gestionnaire`, `eclaireur`,
   `operateur`, `secretaire`, `assistant` ; membres présents de l'équipe triés par un ordre stable (identifiant
   d'appartenance à l'équipe) ; à la séance `k` du chapitre (numéro du tour dans le chapitre), le membre `i` prend le
   rôle `(i + k) mod 5`. À quatre présents : pas d'Opératrice ou d'Opérateur distinct, l'Assistante ou l'Assistant le
   cumule (règle existante). Moins de quatre : les rôles restants vont, dans l'ordre, à qui en a le moins (un élève peut
   en porter deux, affichés ensemble). Nouveau chapitre (équipes rebrassées) : la rotation repart de 0.
2. **Le serveur** : à l'ouverture du tour (« Ouvrir le tour »), le calcul est fait et gardé (`mig-roles-du-jour` :
   table `gl_game_team_roles` — `game_id`, `round_number`, `team_id`, `user_id`, `role` — clé unique sur les quatre
   premiers ; idempotente, aucun DROP) ; il est refait quand le prof change les absences pendant l'ouverture. Le prof peut
   **échanger** deux membres d'une équipe à la console (deux touchers ; la rotation suivante repart du calcul, pas de
   l'échange). **Rien n'est contrôlé** : n'importe quel membre peut toujours faire n'importe quel geste.
3. **La projection, quand le tour s'ouvre** : un moment « Les rôles du jour » (jusqu'à « Passer en jeu », ou un toucher
   en pilotée) : une colonne par équipe (mascotte, nom), puis pour chaque rôle la vignette de la carte du peuple de
   l'équipe (`GL_carte_job_<peuple>_<rôle>`, lot `cartes-1`), le nom du rôle et le prénom affiché de l'élève (le nom que
   l'app montre déjà ; jamais un nom de famille). En 4:3, deux équipes par rangée.
4. **La tablette** : la plaque de la carte du moment ajoute le prénom de l'élève qui a le rôle du geste
   (« Gestionnaire, à toi : Inès » ; au tableau, sur la projection pilotée : « Gestionnaire : Inès »). Le tiroir
   « L'équipe » liste les rôles du jour. Sur le compte d'un élève : « Aujourd'hui, tu es Secrétaire. » dans « Mon sac ».
5. **La console** : sous le bandeau du tour, une ligne repliable « Rôles du jour » par équipe, avec le geste
   « Échanger ».
6. **Tests** : calcul (5, 4, 3 présents ; changement de chapitre ; absences en cours d'ouverture) ; migration appliquée
   deux fois sans erreur ; e2e : ouverture du tour → moment sur la projection, plaque avec prénom, échange à la
   console ; aucun geste refusé à un élève sans le rôle. Captures.
7. **Règles et guide** : § 2 (rôles du jour, rotation, échange, toujours conseillés) ; guide du MJ ;
   `docs/reference/gl/roles-et-connexion.md`.

## Garde-fous

« Tu » quand l'écran parle à un élève, « vous » à l'équipe ; formes doubles dans les libellés ; aucun texte ne reproche
à un élève de ne pas avoir fait son rôle ; les prénoms n'apparaissent pas aux autres classes ni dans un export public.

## Fichiers

Peut toucher : `src/shared/` (nouveau cœur), `lib/glTour.js`, routes du tour, `migrations/`, `sql/schema_fingerprint.json`,
`src/gl/components/tenir/**`, `src/gl/components/mj/GLTourScreen.jsx`, `src/gl/components/GLSeuilView.jsx` (une ligne),
styles G&L chargés à la demande, tests, règles, docs de référence, `changelog.d/`, ton rapport.

## À poser en prod

Rien : la migration passe au déploiement.
