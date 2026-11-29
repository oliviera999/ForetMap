### Corrigé — G&L : moteur du tour (chantier « décisions », lot moteur-1)

- **Heures des tours** (décision 18 du 23/11) : `ended_at` et `chapardeur_at` de `gl_game_rounds` sont
  écrits par `NOW()`, comme `started_at`, et plus par une heure JS ; un tour ne dure plus « −57 min ». Le
  diagnostic d'une partie affiche `null` et la note « horodatage incohérent » pour une durée négative déjà
  enregistrée (partie 16, tour 2).
- **Erreur du jour d'Olu sans répétition** (décision 18) : tirée sans remise dans la partie ; aucune erreur ne
  revient tant que le pool du plateau n'est pas épuisé, et le cycle suivant ne commence jamais par celle du
  tour précédent. Replis inchangés (« tous », puis toutes).
- **Fin de l'ordre au tableau** (décision 18) : après la dernière équipe de l'ordre,
  `POST /api/gl/games/:id/tenir/tour/equipe-suivante` répond 409 `FIN_DE_L_ORDRE` (« Toutes les équipes ont
  joué. ») sans rien écrire, au lieu de rendre la main à la première équipe ; le prof passe au voile. La
  console garde son bouton « Équipe suivante » jusqu'au lot ecrans-4. Le banc n'appelle plus « équipe
  suivante » après la dernière équipe.
- **Lumière : la jauge repart à 0** (décision 2 du 19/11) : au palier, un seul palier est compté par ajout et
  la jauge repart à 0 (le dépassement n'est plus gardé) ; le voile recule une fois, pas deux. Le plafond
  sous le palier tant que l'escalier du chapitre 1 n'a pas ouvert la Lumière ne change pas.
