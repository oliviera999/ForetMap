### Ajouté — G&L : les rôles du jour, distribués par l'app

- **La distribution** (`DEC-159`, lot roles-1) : à « Ouvrir le tour », l'application donne les
  cinq rôles (Gestionnaire, Éclaireuse ou Éclaireur, Opératrice ou Opérateur, Secrétaire,
  Assistante ou Assistant) aux membres présents de chaque équipe, en rotation d'une séance à
  l'autre (le membre `i` prend le rôle `(i + k) mod 5` à la séance `k` du chapitre ; à quatre,
  rotation sur quatre rôles, l'Assistante ou l'Assistant répond ; à moins de quatre, un élève peut
  en porter deux). Cœur pur `src/shared/glRolesDuJourCore.js` (miroir `lib/shared/`), serveur
  `lib/glRolesDuJour.js`, table `gl_game_team_roles` (migration `414_gl_roles_du_jour.sql`). Une
  absence changée pendant l'ouverture refait la distribution. **Rien n'est contrôlé** : aucun
  geste n'est refusé à un élève qui n'a pas le rôle.
- **La projection** : « Les rôles du jour » quand le tour s'ouvre, une colonne par équipe
  (mascotte, nom ; pour chaque rôle la carte Job du peuple, le nom du rôle et le prénom), deux
  équipes par rangée en 4:3, jusqu'au passage en jeu, ou un toucher en projection pilotée. La
  commande pilotée dit « Gestionnaire : Inès », et la vignette du rôle suit l'effectif du jour.
- **La tablette** : la plaque de la carte du moment dit « Gestionnaire, à toi : Inès » ; le tiroir
  « L'équipe » liste les rôles du jour ; « Mon sac » fermé dit « Aujourd'hui, tu es Secrétaire. ».
- **La console** : sous le bandeau du tour, une ligne repliable « Rôles du jour » par équipe,
  « Échanger » en deux touchers (`POST /api/gl/games/:id/tenir/tour/roles/echanger`, évènement
  `roles_echanges` sans prénom). `GET /tenir/tour` sert `effectif` à tous et `rolesDuJour` au prof,
  à la projection et à l'équipe elle-même ; lecture légère `GET /tenir/roles-du-jour`.
