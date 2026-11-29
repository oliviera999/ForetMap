### Corrigé — G&L : moteur du tour (chantier « décisions », lot moteur-1)

- **Heures des tours** (décision 18 du 23/11) : `ended_at` et `chapardeur_at` de `gl_game_rounds` sont
  écrits par `NOW()`, comme `started_at`, et plus par une heure JS ; un tour ne dure plus « −57 min ». Le
  diagnostic d'une partie affiche `null` et la note « horodatage incohérent » pour une durée négative déjà
  enregistrée (partie 16, tour 2).
- **Erreur du jour d'Olu sans répétition** (décision 18) : tirée sans remise dans la partie ; aucune erreur ne
  revient tant que le pool du plateau n'est pas épuisé, et le cycle suivant ne commence jamais par celle du
  tour précédent. Replis inchangés (« tous », puis toutes).
