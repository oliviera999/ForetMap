### Modifié — G&L : la table de jeu II — cinq onglets, « Mon sac » en deux états, surcouches, projection

- **Cinq onglets, dans l'ordre du parcours** (décisions 34 et 39) : Mon sac, Le chemin, Le carnet
  (Pages de la caravane, Mes pages, Le récit), La nature (Les biomes, Les espèces, Les mots), La
  caravane (Le Marché, Mon journal, Forum). Icônes peintes (`GL_icone_sac`, `GL_icone_chemin`,
  `GL_icone_carnet`, `GL_icone_nature`, `GL_icone_caravane`) ou libellé seul, sans emoji, pour un
  élève ; le prof garde ses emoji. Au téléphone : Mon sac, Le chemin, Le carnet en bas, « Plus »
  pour le reste. `GLAdventureView`, `GLMondeView` et `GLJoueursView` sont remplacées par
  `GLCarnetView`, `GLCaravaneView` et `GLComprendrePanel`.
- **« Comprendre le jeu »** remplace le « ? » du dock : l'aide de l'écran, Le monde, Les règles,
  Le lexique du voyage, Revoir l'intro, Refaire la visite d'Olu. Les bulles d'Olu qui nommaient
  le « ? » ou un regroupement retiré suivent.
- **Prof** : Console MJ d'abord, les cinq onglets, puis Journal, Statistiques, Tutoriels et
  Sortilèges, puis l'administration. Il ne perd aucune vue.
- **Table de correspondance des anciens identifiants d'onglet** (`resolveGlTabDestination`) :
  onglet mémorisé, liens profonds et liens de piste mènent toujours à un écran qui existe.
- **« Mon sac », deux états, un seul écran** (décision du 24/11) : fermé pendant le tour (le sort
  qui se lance d'ici, la bourse, « Rejoindre le chemin » ; pendant une question, la Loupe seule),
  ouvert à la veillée (« Ce soir, tu peux… » en tête, puis tout le reste, sans bloc vide ni
  phrase de manque). Sac dans la matière du peuple sur le bois ; toile et lueur du feu à la
  veillée. Les sortilèges du chapitre et le carnet de la caravane y sont montés.
- **Les marges du copiste** gardent leur écriture au crayon (graphite, italique à empattement,
  papier réglé) et ne se montrent qu'à la veillée.
- **Surcouches, une à la fois** (`src/gl/utils/glOverlayQueue.js`) : intro, visite d'Olu,
  péripétie, question, retour, gain ou badge, notification. Le jeu passe toujours. Pendant un
  tour ouvert sur l'écran d'équipe : ni visite guidée, ni toast de gain — les gains paraissent au
  tour terminé. Un forum sans message est absent pour un élève.
- **Projection, vitrine des parents, connexion** sur la table de jeu : bandeau en laiton,
  colonne en parchemin, équipes en fanions à leur couleur, pictogramme du voile à côté des mots
  qui le nomment ; fond bois et carte de parchemin à la connexion et dans la vitrine, sans
  matière de peuple. Jamais une bourse en projection.
- L'interrupteur `modules.table_de_jeu_enabled` coupe tout l'habillage de ce lot, pas la
  navigation ni les deux états du sac. Doc : `docs/GL_TABLE_DE_JEU.md` (§ 8 à 11).
