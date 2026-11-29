### Corrigé — G&L : les mascottes sautent de case en case

- **Sur la tablette d'équipe, la projection et la console**, une mascotte que le serveur déplace sur un chemin
  numéroté ne glisse plus en ligne droite à travers le décor : elle saute de case en case, 550 ms par case
  (`useGLBoardMascotMotion`, nouveau planificateur pur `src/gl/utils/glBoardHops.js`).
- **12 cases au plus** (`GL_BOARD_HOP_MAX_CASES`) : au-delà, la mascotte se place d'un coup, comme pour une case
  absente du chemin, un premier affichage ou un plateau libre.
- **Recul case par case**, sans geste de joie à l'arrivée ; plusieurs équipes déplacées ensemble sautent en
  parallèle ; une position servie pendant un trajet est rattrapée à la fin du trajet.
- **Mouvement réduit inchangé** : la mascotte se place d'un coup.
- **La fenêtre d'une case posée sur le plateau** s'ouvre à l'arrivée de la mascotte (nombre de sauts × 550 ms), et
  une relecture des données pendant les sauts ne l'annule plus (`useGLMarkerArrival`). La carte du moment n'attend
  pas.
