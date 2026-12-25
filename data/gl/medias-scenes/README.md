# Scènes des pages de Sélène, refaites sans son visage

Cinq images refaites le 22/12/2026 (chantier G&L « pages », lot `fonds-1`, `DEC-171`). Elles remplacent celles de la
médiathèque de prod (juin 2026), où l'on voyait le visage de Sélène. Même nom de base, donc même clé stable
(`recit_feuillet-action_<code>_<nom>`) : l'application les affiche sur la page et au moment fort « une page tient ».

Une sixième le 25/12/2026 : `les-deux-voleurs_diptyque`. Rien n'y est redessiné : les deux tableaux d'origine sont
**recadrés**, le bord droit du premier (où l'on voyait Sélène de face) est ôté. Aucune page ne porte ce code
aujourd'hui, mais l'adresse de l'image est publique.

## Le remplacement

`lib/glMediasScenesSeed.js`, appelé par `lib/glMediasTableSeed.js` au démarrage du serveur et à chaque `npm run db:migrate`.
Pour chaque image du dossier :

- clé absente de la médiathèque : l'image est posée ;
- clé présente, et le fichier qu'elle désigne a une empreinte de `empreintes-remplacees.json` (SHA-256 des octets servis en
  prod, le 22/12/2026 pour les cinq premières, le 25/12/2026 pour la sixième) : l'image est remplacée, légende et ordre gardés, et l'ancien fichier est supprimé du disque (son
  adresse est publique) ;
- autre empreinte (image changée à la main, ou déjà la nôtre) : rien n'est touché.

Le journal porte une ligne « Scènes des pages de Sélène : images sans visage » (`inserted`, `replaced`, `kept`, `failed`,
`deletedFiles`, `undeletedFiles`). `GL_MEDIAS_TABLE_SEED=0` désactive aussi ce semis.

## Ajouter ou changer une scène

**Jamais le visage de Sélène** : de dos, de trois quarts dos, ou sous son capuchon. Regarde l'image en grand, puis
inscris-la dans `scenes-relues.json` : nom du fichier, SHA-256, date, « visage de Sélène : non ».
`tests/content/gl-scenes-sans-visage.test.js` refuse une image `recit_feuillet-action_*` du dépôt qui n'y est pas, ou dont les
octets ont changé depuis la relecture.
