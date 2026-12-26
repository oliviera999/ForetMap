# Rapport du lot `fonds-1`

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : `faite` (22/12/2026).

## Commits

- `5c85dba4a` : les cinq scènes sans le visage de Sélène, posées au démarrage (étapes 1 à 3).
- `ae333abdc` : une table par monde, la toile claire, les captures (étapes 4 à 7).
- Fusion de l'intégration, puis ce rapport.

## Étapes livrées

1. Images déplacées : 14 dans `data/gl/medias-table/` (66 → 80), 5 scènes et leurs empreintes dans `data/gl/medias-scenes/`.
2. Remplacement des scènes : `lib/glMediasScenesSeed.js`, appelé par `lib/glMediasTableSeed.js`. Clé absente : posée ; empreinte
   connue : remplacée (légende, ordre et couverture gardés), ancien fichier et vignette supprimés ; autre image : jamais touchée.
   Second passage : rien.
3. Garde-fou : `data/gl/medias-scenes/scenes-relues.json` (fichier, SHA-256, date, « non ») et
   `tests/content/gl-scenes-sans-visage.test.js` ; consigne ajoutée à la grille du relecteur. J'ai regardé les cinq images en
   grand : de dos, de trois quarts dos ou sous le capuchon ; au plus une ligne de joue (`ep-V-07`, `ep-VI-08`, `ep-VII-07`), ni
   œil, ni nez, ni bouche.
4. Une table par monde sur la tablette, la projection, le compte, « Mon sac » et la veillée ; image en hauteur sous
   `@media (orientation: portrait)`. **Une seule image de table par écran**, mesuré au réseau pour les quatre mondes
   (`e2e/gl-fonds-1-captures.spec.js`, phase `apres`) ; aucune sous 640 px.
5. Toile claire : `GL_veillee_toile_claire`. Le test mesure le point le plus sombre de toute l'image livrée, avec et sans la
   lueur : 4,5 pour 1 au moins ; il vérifie aussi que l'ancienne toile n'y passait pas.
6. Nuit polaire : lisible. Les cartes bleu nuit se détachent du bois froid, les textes clairs aussi ; aucun texte sur le bois
   (`p4-tablette-nuit`, `p4-projection-nuit`).
7. Captures avant / après : `docs/captures/gl-pages/fonds-1/` (JPEG, pour le poids du dépôt).

**Étapes écartées** : aucune.

## Choix faits sans demander

- Tant que la partie n'est pas lue, et pendant le chargement du jeu (`GLShellLoading`), le bois est celui du CSS : sinon chaque
  ouverture téléchargeait `GL_table_bois` **puis** la table du monde. Dans `GLLoginFrame.jsx`, fichier du couloir `connexion`,
  j'ai donc touché `GLTableBackdrop` et `GLShellLoading` (une propriété), rien de l'écran de connexion.
- « Mon sac » fermé, dans le compte, ne repose plus la table une seconde fois : les feuillages s'y voyaient en double.
- La vitrine des invités et celle des parents gardent `GL_table_bois` (la fiche ne les nomme pas).
- L'empreinte de chaque scène est inscrite avec sa relecture : une image changée sous le même nom échoue aussi.
- Si une autre clé désigne encore l'ancienne image, le fichier reste et le journal le dit en erreur (`undeletedFiles`).

## Contrats de test changés

- `tests/content/gl-medias-table.test.js` : 80 images, motif `page` en plus, une table par monde.
- `tests-ui/gl/gl-table-sac.test.jsx` : clé `GL_veillee_toile_claire`.
- `useGlTableDeJeu(active, plateau)`, `variablesDeLaTable(resoudre, plateau)` : second argument facultatif.

## Migrations

Aucune.

## Vérifications

- Lint, format, `check:runtime`, `test:ui` (8 340), `test:content` (0 échec) : verts.
- `npm test` : 7 955 tests, 5 échecs (4 au premier niveau), aucun lié au lot.
  Trois sont au départ aussi (« Relais média » ×2, « Polices locales » : réponses 403 et 404 dans ce conteneur). Le quatrième,
  « `GET /api/tasks` côté élève expose assigned_count global », est instable : il prend la première zone venue, parfois créée
  sur la carte `n3` par un test précédent, puis cherche sa tâche sur `foret`. Reproduit 6 fois sur 12 sur la base **sans** le
  lot. Les trois rouges de départ de `tests/api.test.js` (stats ×2, journal de tâche) ne sont pas revenus dans cette passe,
  mais sortent encore quand ce fichier est lancé seul sur une base neuve. Je n'ai corrigé aucun de ces tests (ForêtMap, hors lot)
- e2e : `gl-mon-sac`, `gl-seuil`, `gl-table-de-jeu`, `gl-table-connexion-vitrine`, `gl-tenir-projection`,
  `gl-tenir-cartes-papier` verts. Lancés pendant `npm test` dans la même copie, quatre ont échoué : la suite vide la
  médiathèque partagée (`uploads/`). Dans une copie à part, tout passe.
- Budgets (Ko, avant → après) : connexion JS 361,5 → 361,8 (363), CSS 224,9 → 224,9 (228) ; connecté JS 925,8 → 926,3 (950),
  CSS 341,3 → 341,5 (342).
- Relecture : pas de sous-agent disponible, grille `gl-relecteur-garde-fous` appliquée moi-même. Aucun texte d'élève ne change.

## Banc (fumée)

Vert : `ensemble-unifie` et `multi-appareils`, `--runs 5 --seed 14`, codes de sortie 0, aucune exécution en échec.
`ensemble-unifie` donne les mêmes valeurs par plateau que les mesures de départ et les mêmes attendus manqués.
`multi-appareils` : carnet 40 %, voile 0 %, manqués `equipesSousVoile` et `partGnomes` ; ce dernier ne figurait pas au départ,
mais ce scénario varie d'une passe à l'autre et le lot ne touche pas au moteur.

## Pour les règles

Rien.

## À relire par Oliv

- Aucun texte. Les captures : `docs/captures/gl-pages/fonds-1/apres/`.
- Vu, hors du lot : « Aujourd'hui, tu es Gestionnaire et Secrétaire. », sur le sac fermé d'un Gnome, est brun foncé sur cuir
  brun, presque illisible (`apres/p1-mon-sac-ferme-1280x800.jpg`). C'était déjà le cas avant (`avant/`, même nom). Proposition :
  la poser sur du parchemin ou l'écrire en clair.

## À poser en prod

Rien à la main. Au premier démarrage, lire au journal « Scènes des pages de Sélène : images sans visage » : `replaced` à 5 (ou
`kept`, si Oliv a changé des images), `failed` à 0, `undeletedFiles` vide. Ouvrir ensuite les cinq scènes, **et** les cinq
anciennes adresses, qui doivent répondre 404.

**Limite** : pour une scène qu'Oliv aurait déjà remplacée à la main (`kept`), l'ancien fichier de juin reste sur le disque, sans
clé, à son adresse publique : le semis ne parcourt pas les fichiers sans clé. Il se supprime dans la médiathèque.

## Ce que les lots suivants doivent savoir

- `feuille-1` : `GL_page_feuille`, `_feuille_nue`, `_marque_plume`, `_rouleau`, `_rouleau_ouvert` sont semées dans la médiathèque ;
  aucune n'est encore demandée par le front. `docs/prompts/gl-pages/sources/images/` n'existe plus.
- `connexion-1` : il reste 1,2 Ko de JS de connexion ; tous : 0,5 Ko de CSS connecté.
- Un écran nouveau sur la table passe `plateauDeLaTable(game)` à `useGlTableDeJeu`, sinon il télécharge une seconde table.
- Une scène de page ajoutée au dépôt s'inscrit dans `scenes-relues.json`.
