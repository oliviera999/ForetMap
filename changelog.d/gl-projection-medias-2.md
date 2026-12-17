### Modifié — G&L : les images de la table de jeu en WebP

- **Matières de la table et de « Mon sac »** (`DEC-154`) : les 44 PNG de `data/gl/medias-table/`
  deviennent des WebP du même nom de base (qualité 85, transparence sans perte) ; l'icône et les
  quatre images du sac passent à 512 px, les six médaillons d'Olu à 256 px, le reste garde sa
  taille. 6 336 Ko → 457 Ko pour ces images ; au premier écran de la tablette, les images de la
  médiathèque passent de 736 Ko à 104 Ko. Les clés et l'apparence ne changent pas.
- **Remplacement prudent en prod** : le semis du démarrage (`lib/glMediasTableSeed.js`) remplace
  par le WebP une clé dont le fichier est un PNG livré par le dépôt, reconnu par son empreinte
  (`data/gl/medias-table/empreintes-png.json`, octets puis pixels, toutes versions de l'historique
  git) ; une image retouchée ou téléversée à la main n'est jamais touchée. Nouvelle ligne de journal
  « Matières de la table : remplacées en WebP » (`replaced`, `kept`, `failed`).
