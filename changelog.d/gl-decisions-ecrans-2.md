### Modifié — G&L : l'erreur d'Olu visible, le vent qui se dit, la question sans sa réponse visible

- **L'erreur du jour d'Olu se voit côté élèves** (décision 15) : en projection, un bloc fixe au-dessus du plateau
  (« Olu : « … » », et dessous « Une bêtise s'est glissée. Qui la trouve ? ») ; sur l'écran d'équipe, la bulle
  d'Olu revient à la phrase pendant l'ouverture et le jeu. La correction n'arrive qu'après que le prof a désigné
  l'équipe qui l'a trouvée (« {équipe} a trouvé ! » et la correction en italique en projection, « {équipe} a
  trouvé : {correction} » dans la bulle) ; à la clôture, la projection montre la correction seule ; tout s'efface au
  souffle. La console et l'ancien écran du tableau ne changent pas.
- **Le vent de la caravane se dit** : l'équipe que le vent a posée lit « Porté par le vent : la case ne joue pas. »
  sur sa tablette (ligne `gl-tenir-vent`) et sur sa pastille en projection, pendant l'ouverture et le jeu, jusqu'à
  son jet.
- **La réponse d'une question ne se lit plus sur le plateau, derrière ou à côté de la fenêtre** (décision 27) : le
  fond de la fenêtre de question d'une case devient presque opaque, au vert pétrole du jeu, et flouté ; sur l'écran
  d'équipe, le plateau se floute (`is-question-ouverte`, `aria-hidden`) tant qu'une question de case ou de zone est
  ouverte, et redevient net dès la réponse.
- **Rien de consultable pendant une question** (décision I3) : dans les fenêtres de question (`GLQcmPopover`,
  `GLQcmModal`), les puces du glossaire sous les choix n'apparaissent plus qu'avec le retour.
