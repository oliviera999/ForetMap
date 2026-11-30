### Modifié — G&L : le plateau de la table de jeu — cases gravées, figurines, voile qui pâlit, fil doré

- **Les cases gravées dans la pierre** (décisions 34 et 38) : en « Tenir », interrupteur
  `modules.table_de_jeu_enabled` allumé, chaque case porte le symbole gravé de sa sorte
  (`GL_symbole_*` de la médiathèque, sinon un glyphe SVG de repli au filtre « gravure ») au lieu
  de son emoji ; le numéro devient un chiffre d'encre. Le symbole du Souffle est une feuille qui
  s'efface. La pastille « cases à venir » du tiroir suit la même table ; le prof garde l'emoji.
- **Les équipes en figurines** : socle de bois (`GL_socle`, sinon une ellipse) et fanion à la
  couleur de l'équipe, nom coupé à 12 caractères, encre choisie pour l'AA. Il remplace les
  pilules de titre et de voile ; sous le voile, le fanion pâlit, sans un mot. Le titre et la
  distance au voile restent lus par un lecteur d'écran. Au moins 7 % de la largeur du plateau.
- **Le tour sort du dessin** : en « Tenir », un élève lit le numéro du tour et la phase dans le
  bandeau, plus « Tour n°… » sur le plateau. Le compteur du prof reste.
- **Le voile pâlit la peinture** : plus de bande grise ; la même image du plateau, pâlie, révélée
  par un masque sur le chemin recouvert (bord fibreux et flou) ; une page pâlie désature sa zone ;
  quelques fils dorés au bord. Le voile glisse en 1,6 s quand il avance ou recule ; direct en
  mouvement réduit.
- **Le fil doré de la Trame** (décision 37) : chaque page tenue est reliée à la case la plus
  proche par un fil doré, le même pour toutes les équipes ; il se dessine en 1,2 s et scintille
  une fois au camp.
- Interrupteur coupé, jeu classique, éditeur de chapitre et vitrine : l'affichage d'avant. Aucune
  règle, aucune route, aucune donnée, aucun réglage. Doc : `docs/GL_TABLE_DE_JEU.md`, § 12.
