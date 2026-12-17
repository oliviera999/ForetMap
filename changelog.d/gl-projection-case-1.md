### Modifié — G&L : la carte de la case

- **Projection** (`DEC-138`) : à l'arrivée d'une équipe sur une case (par son jet, par la case de
  plus d'une bonne réponse ou par le vent de la caravane), une fois les dés et le pion passés, une
  carte s'accroche à la case sur le plateau (anneau doré, trait de rappel), du côté opposé au pion,
  sans le couvrir ni sortir du plateau, 18 em au plus : symbole et nom de la case, sa description
  (base), l'effet appliqué par le moteur (`marker_effect.payload.effectSummary`, jamais
  `effet_mecanique`) et, si l'effet a déplacé l'équipe, « Puis : {case}. Cette case ne se joue
  pas. ». Jamais sur une case question, au départ, au camp, avec une péripétie ni pour une équipe
  posée par un sort. Huit secondes, ou jusqu'au geste suivant de l'équipe ; en pilotée, un toucher
  la ferme ; mouvement réduit : même durée, sans animation. Lecture seule et pilotée, toutes
  surfaces.
- **File des surcouches** : un rang `case` entre les dés et le moment fort (une aide : une question
  ou une péripétie la ferme d'office) ; Olu se tait pendant (`OLU_SE_TAIT`), sa file attend.
- **Tablette d'équipe** : sous « Vous avancez de… », la description de la case en italique ; pas de
  seconde fenêtre.
- `phraseDArrivee` (`glProjectionColonne.js`), sans appelant depuis le lot `projection-4`, est
  supprimée avec ses tests.
