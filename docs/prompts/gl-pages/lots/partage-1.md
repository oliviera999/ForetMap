# Lot `partage-1` — Partager une page, garder une phrase (serveur)

Couloir `moteur` · vague 2 · attend : `voies-1` · banc : **seuils** · migration : `mig-phrases-gardees` · Opus, effort élevé.
Décisions : `DEC-165`, `DEC-168`, `DEC-177`, `DEC-178`, `DEC-186`. Textes : `sources/textes.md`, § 3 et 10.

## Constat

- Une page gagnée ne va qu'à l'équipe de l'élève ; une page tenue n'est que chez l'équipe qui l'a trouvée et celle qui l'a lue.
- Le Marché recopie déjà une page donnée (`lib/glMarketFeuillets.js`) : le donneur garde la sienne.
- L'état « lue » (`gl_game_feuillet_states.read_at`) est celui de **l'équipe** : il ne dit pas si tel élève a lu.
- `feuillets_found` (`lib/glVoyageur.js`, vers les lignes 285 et 350), `pages_lues` (`lib/glRewardsMetrics.js`, l. 99),
  `carnet_personnel_pages` et `feuillets_lus` (`lib/glTenirBadges.js`, l. 20 et 24) comptent toute page possédée.

## Étapes

1. **Une page tenue** (`DEC-177`) : dans la transaction qui la passe à `tenue` (`lib/glChasse.js`, vers la ligne 1406),
   `recevoirPage` pour les autres équipes, source `caravane`, statut `discovered`. Gemmes, Lumière et note du copiste : inchangées.
2. **Offrir** (`DEC-165`) : `POST /api/gl/lore/games/:id/feuillets/:code/offrir`.
   - Qui : un membre de l'équipe qui a la page (le prof aussi). Quand : tour clos, ou aucun tour ouvert ; sinon 409
     `TOUR_OUVERT`. Quoi : une page venue d'une fiche, d'un défi, du sort Nommer ou du Marché ; sinon 409 `PAGE_NON_OFFRABLE`.
   - Effet : `recevoirPage` pour les autres équipes, source `offerte` ; évènement `page_offerte` (équipe, page). Une fois par page et par
     partie : un second appel répond `{ dejaOfferte: true }`, sans erreur. Table ou colonne : l'évènement suffit s'il se relit
     sans coût ; sinon une colonne `offerte_at`, `offerte_par_team_id` sur l'état d'équipe.
   - La réponse et la lecture du carnet portent `offrable` et `apporteePar: { teamId, nom }`. Le prénom de l'élève ne sort que
     pour sa propre équipe.
   - Rien ne se paie, rien ne se gagne.
3. **Garder une phrase** (`DEC-168`), `mig-phrases-gardees` : table `gl_player_feuillet_phrases` (`player_id`,
   `feuillet_code`, `game_id` NULL possible, `variante` `selene`|`simple`, `phrase_index`, `phrase_texte`, `created_at`,
   `updated_at` ; unique `player_id, feuillet_code`).
   - Découpe en phrases : module pur partagé `src/shared/glPagePhrasesCore.js` (points, points d'interrogation et
     d'exclamation, points de suspension, guillemets, parenthèses en italique ; pas de coupe sur « M. » ni sur un tiret de
     dialogue). Une page de deux phrases ou moins reste entière. Teste-le sur **toutes** les pages actives : aucune phrase
     vide, aucun astérisque orphelin, la somme des phrases redonne le texte.
   - `PUT /api/gl/lore/feuillets/:code/phrase` `{ variante, index }` : l'élève possède la page ; le serveur recalcule la phrase et
     garde son **texte** (un texte corrigé plus tard ne casse rien). Changer de phrase remplace.
   - Pages qui ont une question de lecture : elles gardent leur question ; la phrase y est facultative.
   - Premier choix = page lue par cet élève : même effet qu'un « J'ai lu » d'aujourd'hui (`DEC-178`), une seule fois.
   - Le carnet servi porte `luParMoi` (phrase gardée, ou question réussie, ou page lue par le Passeur) et `maPhrase`.
4. **La phrase la plus gardée** (`DEC-186`) : lecture pour la projection, `{ phrase, titre, feuilletCode }` ou `null` : la phrase
   la plus gardée par la classe **depuis la clôture du tour précédent**, page possédée par toutes les équipes de préférence ;
   à égalité, la plus ancienne ; il faut **deux élèves au moins** (sinon elle désignerait quelqu'un). Jamais un compte, jamais
   un nom, dans la réponse comme dans le journal.
5. **Recevoir n'est pas trouver** (`DEC-178`) : les quatre compteurs du constat ignorent `acquired_via` `passeur`, `caravane`,
   `offerte`, `prologue` pour « trouvée » ; « lue » compte une page reçue seulement si `luParMoi` par l'élève. Contrôle qu'aucun
   élève ne **perd** un badge déjà gagné.
6. **Journal** : les deux lignes de `sources/textes.md`, § 3 et 10.
7. **RGPD** : la phrase gardée est une donnée d'élève ; l'export et l'effacement d'un compte l'incluent (cherche où
   `gl_player_feuillet_states` y figure).
8. **Banc** : les robots offrent parfois une page et gardent une phrase en veillée.

## Tests

Offre tour ouvert, par une autre équipe, page de zone, deux fois ; page tenue dans les quatre carnets sans gemme de plus ;
compteurs inchangés après une page reçue ; phrase gardée puis changée ; phrase d'une page non possédée (404 ou 409, même
réponse que l'absence) ; phrase la plus gardée à un élève (`null`) et à deux.

## Fichiers

`lib/glLoreFeuillets.js`, `lib/glChasse.js`, `lib/glVoyageur.js`, `lib/glRewardsMetrics.js`, `lib/glTenirBadges.js`,
`lib/glJournalPresentTenir.js`, `lib/glMarketFeuillets.js` (lecture), `routes/gl/lore.js`, `src/shared/glPagePhrasesCore.js`
(et miroir), `migrations/`, `tools/gl-sim/`, tests, `docs/API.md`.
