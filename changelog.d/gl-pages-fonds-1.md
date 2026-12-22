### Modifié — G&L : une table par monde, une toile claire, des scènes sans visage

- **Les cinq scènes de pages où l'on voyait le visage de Sélène sont remplacées** au démarrage du serveur, si elles n'ont pas
  déjà été changées à la main ; légende et ordre gardés, ancien fichier supprimé du disque (`lib/glMediasScenesSeed.js`,
  `data/gl/medias-scenes/`, `DEC-171`). Un test refuse toute scène de page versée sans avoir été relue.
- **Une table de bois par monde** sur la tablette, le compte d'un élève, la veillée et la projection, avec une image en
  hauteur pour un écran tenu debout ; un écran ne télécharge qu'une seule image de table (`DEC-173`). La connexion et le choix
  d'équipe gardent la table commune.
- **« Mon sac » ouvert repose sur une toile claire** : le titre s'y lit (contraste contrôlé sur l'image livrée).
