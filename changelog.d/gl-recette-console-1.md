### Corrigé — G&L : console du prof (question orpheline, dés fermés, messages et noms)

- Écran du tour, hors tableau : une question de case restée sur la tablette d’une équipe se signale sur sa carte
  (« Une question attend sa réponse sur la tablette de l’équipe. », ou « Aucune tablette de cette équipe n’est
  connectée : sa question attendra ici. ») et « La poser ici » la présente pour l’équipe, comme au tableau
  (`DEC-128`).
- Outil MCP `gl_seance`, action `apres` : champ `questionsSansReponse` (questions de case dues au tour et jamais
  posées).
- Une équipe qui a lancé ses dés ce tour n’a plus de saisie de jet sur sa carte (sauf Relance armée) ; « Corriger la
  position… » reste.
- Un message de refus ne s’affiche plus qu’une fois (bandeau de l’écran du tour) et s’efface au geste réussi suivant
  ou au bout de 12 s ; même délai pour le haut de la console et le panneau des tablettes.
- Les équipes ajoutées depuis la console s’appellent « Équipe Gnomes … » / « Équipe Licornes … » (accent) ; le texte
  du dé virtuel du jeu classique ne s’affiche plus pour une partie « Tenir à deux » ; le filtre de classe de la liste
  des parties se garde pour la session du navigateur.
- Journal : en cours de phrase, seul le début du groupe passe en minuscule ; le nom de l’équipe garde sa casse
  (« c’est au tour de l’équipe « Équipe Gnomes 755 » »).
