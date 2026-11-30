### Modifié — G&L : la table de jeu I — matières, tablette d'équipe, gemmes, typographie, barre

- **Table de jeu** (décisions 34, 38 et 40) : les écrans d'élève deviennent une table — bois sous
  le plateau, parchemin, plaques de laiton, jetons de verre. Feuille `src/gl/styles/gl-table.css`
  (tout sous `.gl-table`), posée par un seul utilitaire (`src/gl/utils/glTableDeJeu.js`). Le code
  ne dépend d'aucune image : chaque matière a son repli CSS et prend l'image de la médiathèque
  (`GL_table_bois`, `GL_cadre_gnome`, `GL_cadre_licorne`, `GL_gemme_verre`, `GL_icone_voile`) dès
  qu'elle existe. Doc : `docs/GL_TABLE_DE_JEU.md`.
- **Interrupteur** `modules.table_de_jeu_enabled` (défaut vrai), « Table de jeu (habillage,
  animations, plumes de l'oiseau) » : éteint, l'affichage d'avant, sans rien changer aux règles ni
  aux données. La tablette d'équipe reçoit désormais les modules.
- **Tablette d'équipe** : cadre de son peuple (`data-peuple` gnome, licorne, neutre : chêne,
  argent, laiton fin), bandeau en plaque de laiton, carte du moment sur parchemin avec la plaque de
  rôle « …, à toi » (aussi à l'état « sonde »), gros bouton en laiton, tiroir de cuir. Le
  pictogramme du voile se pose à côté du texte qui le nomme, décoratif ; sans image, le texte seul.
- **Gemmes** : un jeton de verre (`GLJetonGemme`) remplace 💎 dans la barre, le bandeau, le tiroir
  et le Marché quand la table est allumée ; la console garde ses emoji.
- **Typographie** : Cinzel pour les seuls titres de monde, Caudex ailleurs ; petits textes à 15 px
  au moins, corps à 16 px au compte d'un élève et 17 px sur la tablette ; boutons de 48 px.
- **Barre d'un élève en une ligne** : médaillon rond de sa mascotte et nom (qui ouvrent « Mon
  profil » et « Déconnexion »), bourse en jeton ; le « ? » reste dans le dock ; le staff garde sa
  barre.
- La bourse de la barre se lit « … — voir ma bourse et mes progrès » au lecteur d'écran (mot du
  voyage, au lieu de « statistiques »).
