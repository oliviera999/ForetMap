# Lot `tablette-3` — La bêtise d'Olu se tait pendant qu'on réfléchit

Couloir `tablette` · vague 1 · attend : `tablette-2` · banc : fumée · migration : — · Opus, effort élevé.
Décision : `DEC-107`. Audit : A1 (captures 15, 16, 32, 34).

## Fichiers

Peut toucher : `src/gl/components/tenir/GLOluBulle.jsx`, `src/gl/hooks/useGlTenirEquipe.js`,
`src/gl/components/tenir/GLTenirEcranEquipe.jsx`, la feuille de la tablette, `docs/GL_TENIR_A_DEUX_REGLES.md`
(§ 4, la phrase de la carte du moment sur la bulle d'Olu ; pas le § 0), leurs tests, e2e `gl-tenir-erreur-olu`.
Ne touche pas : la projection (`GLProjectionView.jsx`) ni la console : la bêtise y reste comme aujourd'hui.

## Étapes

1. **Silence pendant une question.** Sur l'écran d'équipe (tablette, compte d'un élève, bloc « Équipe active » de la
   console qui monte le même écran), la bulle d'Olu ne montre **jamais** l'erreur du jour quand l'un de ces états est
   ouvert pour l'équipe : question de case, question de zone, question de lecture, fouille, sonde. Dans ces états, la
   bulle montre la ligne d'Olu propre à l'état si elle existe, sinon elle se tait (bulle repliée sur la tête d'Olu,
   sans texte).
2. **La bêtise sous son étiquette.** Hors de ces états, quand la bulle revient à l'erreur du jour, elle s'affiche dans
   une bulle à part, d'une autre teinte (encre ocre sur papier, pas la bulle du guide), avec en tête, **mot pour mot**,
   « La bêtise du jour » ; puis le texte de l'erreur ; puis, une fois l'équipe désignée par le prof, la ligne existante
   « {équipe} a trouvé : {correction} » (inchangée).
3. **La ligne d'une phase arrive avec sa phase** (captures 32, 34 : « Voici le dé gris… » n'arrive qu'à « Tour
   terminé »). Au changement de phase, la ligne d'Olu de la nouvelle phase remplace aussitôt la précédente, sans
   attendre la fin d'un affichage en cours (`useGlTenirEquipe.js` : file des lignes) ; une ligne « première fois » en
   cours d'affichage est abandonnée si la phase change.
4. **Règle v4, § 4** : réécris la phrase de la bulle d'Olu (« pendant l'ouverture et le jeu, elle revient à l'erreur
   du jour dès qu'une autre ligne a été lue… ») pour dire 1 à 3, au présent, avec le renvoi `DEC-107`. Recopie la
   ligne destinée au § 0 dans ton rapport (section « Pour le § 0 des règles »).
5. **Tests et captures** : vitest (question ouverte → aucune erreur du jour dans le DOM de l'écran d'équipe ; fouille
   ouverte → idem ; question close → la bulle « La bêtise du jour » revient ; changement de phase → la ligne de la
   phase est affichée dans la seconde) ; e2e `gl-tenir-erreur-olu` mis à jour. Captures après : `question-sans-betise`,
   `betise-du-jour`, `voile-avance-olu`.

## Vérifications

Régime fumée. Comme `tablette-1`.
