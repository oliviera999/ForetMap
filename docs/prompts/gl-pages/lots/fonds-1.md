# Lot `fonds-1` — Les cinq scènes sans visage, une table par monde, la toile claire

Couloir `medias` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort moyen.
Décisions : `DEC-171`, `DEC-173`.

## Constat

- Cinq images de la médiathèque de prod montrent le visage de Sélène (garde-fou absolu). L'app les affiche seule, par la
  clé `recit_feuillet-action_<code>_…` (`feuilletIllustration`, `src/gl/assets/index.js`), sur la page et au moment fort « une
  page tient ». Elles viennent de juin (JPEG) : le semis ne les connaît pas.
- Oliv a pu les remplacer à la main avant ce lot : l'empreinte le dira.
- Une seule table de bois (`GL_table_bois`, 1024 × 572) pour les quatre mondes, floue en projection.
- « Mon sac » ouvert : toile brune (`GL_veillee_toile`), titre brun, contraste d'environ 1,4 pour 1. Le test du dépôt contrôle
  la couleur de repli, pas l'image.

## Étapes

1. **Déplace** (`git mv`) `docs/prompts/gl-pages/sources/images/table/*.webp` vers `data/gl/medias-table/` (14 fichiers) et
   `…/images/scenes/` vers `data/gl/medias-scenes/` (5 images, `empreintes-remplacees.json`, `README.md`). Mets à jour le
   compte du test `tests/content/gl-medias-table.test.js` (66 → 80), son motif de clés (`page` en plus) et le `README.md`.
2. **Remplacement des scènes** : étends `lib/glMediasTableSeed.js` (ou un module frère qu'il appelle). Pour chaque image de
   `data/gl/medias-scenes/` : clé absente → posée ; clé présente dont les octets ont une empreinte de
   `empreintes-remplacees.json` → remplacée par le même chemin qu'un envoi depuis l'administration (vignette, `_keys.json`,
   manifestes), **légende et ordre gardés** ; autre empreinte → jamais touchée. `matchesKnownPng` ne décode que des PNG : ici,
   l'empreinte des octets suffit. Journal : `replaced`, `kept`, `failed`. Deux passages : aucun second remplacement.
   **L'ancien fichier est supprimé du disque** quand plus aucune clé ne le désigne (son adresse est publique).
3. **Garde-fou** : `tests/content/gl-scenes-sans-visage.test.js` : toute image `recit_feuillet-action_*` du dépôt est inscrite
   dans une liste relue (`data/gl/medias-scenes/README.md` ou un JSON : fichier, date, « visage de Sélène : non ») ; une image
   ajoutée sans être inscrite échoue. Ajoute la même consigne à la grille de `.claude/agents/gl-relecteur-garde-fous.md`.
4. **Une table par monde** : `variablesDeLaTable` et `useGlTableDeJeu` (`src/gl/utils/glTableDeJeu.js`) reçoivent `plateau`
   (1 à 4, facultatif) : `--gl-table-bois-img` = `GL_table_p{n}`, sinon `GL_table_bois` ; et `--gl-table-bois-portrait-img` =
   `GL_table_p{n}_portrait`, lue par la feuille sous `@media (orientation: portrait)`, avec repli sur la première. Branche le
   plateau du chapitre (`chapter_plateau_number`) sur la tablette, la projection, le compte et la veillée ; la connexion et le
   choix d'équipe gardent `GL_table_bois` (`DEC-173` : le vrai monde n'a pas encore de pays). **Une seule image de table se
   télécharge** par écran : vérifie-le dans l'onglet Réseau.
5. **La toile claire** : `--gl-veillee-toile-img` → `GL_veillee_toile_claire` ; la clé `GL_veillee_toile` n'est plus demandée
   (fichier gardé). Le test de contraste `tests-ui/gl/gl-table-sac.test.jsx` mesure aussi l'image livrée (point le plus sombre
   sous le titre) : 4,5 pour 1 au moins.
6. **Nuit polaire** : la table du monde 4 est déjà froide ; vérifie la lisibilité avec la nuit du monde et dis-le.
7. Captures avant / après : tablette, projection, « Mon sac », téléphone, pour les quatre mondes.

## Fichiers

`data/gl/medias-table/`, `data/gl/medias-scenes/`, `lib/glMediasTableSeed.js`, `src/gl/utils/glTableDeJeu.js` et ses
appelants, `src/gl/styles/` (deux règles, sans toucher aux plafonds), tests, `docs/GL_TABLE_DE_JEU.md`, `docs/EXPLOITATION.md`,
`.claude/agents/gl-relecteur-garde-fous.md`.

## À poser en prod

Rien à la main. L'orchestratrice constate au journal les cinq remplacements (ou `kept` si Oliv les a faits) et ouvre les
cinq adresses.
