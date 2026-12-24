# Bandes blanches des images de juin 2026

`bandes-blanches.json` : 113 images de la médiathèque de prod dont le fichier porte une bande blanche à droite (12 à
24 px) et en bas (16 à 20 px). Par clé stable : empreinte SHA-256 des octets servis le 24/12/2026, largeur, hauteur,
bande de droite, bande du bas, geste.

`lib/glMediasBandesTrim.js`, appelé par `lib/glMediasTableSeed.js` au démarrage du serveur et à chaque
`npm run db:migrate`, traite chaque image **dont l'empreinte correspond** :

- `rognage` (108 images) : la bande est coupée ;
- `transparence` (5 plateaux) : mêmes dimensions, bande rendue transparente. **Ne jamais rogner un plateau** : cases,
  zones et voile sont en pourcentage de l'image.

Toute autre image (changée à la main, ou déjà traitée) n'est jamais touchée. L'original est copié dans
`backups/gl-medias-bandes/`, hors du dossier public. L'ancien fichier reste aussi dans la médiathèque, sans clé, comme
après un envoi : une adresse écrite en dur dans un contenu continue de répondre.

Le journal porte une ligne « Bandes blanches des images de la médiathèque » (`trimmed`, `kept`, `missing`, `failed`) quand
quelque chose a changé. `GL_MEDIAS_TABLE_SEED=0` désactive aussi ce passage.
