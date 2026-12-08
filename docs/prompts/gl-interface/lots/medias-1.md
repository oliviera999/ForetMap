# Lot `medias-1` — Les matières de la table de jeu semées au démarrage

Couloir `contenu` · vague 1 · attend : `textes-1` · banc : fumée · migration : — · Opus, effort élevé.
Décision : `DEC-119`.

## Constat (08/12)

La médiathèque G&L de prod (`/uploads/media-library/_keys.json`, 153 clés) ne contient **aucune** des images que le
code demande pour la table de jeu et « Mon sac » (`GL_table_bois`, `GL_cadre_gnome`, `GL_symbole_*`, `GL_plume_*`,
`GL_icone_*`, `GL_sac_*`, `GL_veillee_toile`, `GL_gemme_verre`, `GL_socle`, `GL_olu_portrait`…) : tout tourne sur les
replis. Les 41 fichiers sont dans le dépôt depuis le kit : `data/gl/medias-table/` (voir son `README.md`).

## Fichiers

Peut toucher : un module neuf `lib/glMediasTableSeed.js`, son appel au démarrage (là où se fait déjà le « Semis des
mascottes livrées » ; cherche ce libellé), `lib/mediaLibrary.js` (seulement si une fonction utilitaire manque),
`data/gl/medias-table/README.md`, `docs/EXPLOITATION.md` (une phrase), tests.

## Étapes

1. **Semis idempotent** : au démarrage, pour chaque fichier de `data/gl/medias-table/` (`.png`, `.webp`), calcule la
   clé stable comme le fait un téléversement (`deriveMediaStableKey(nom d'origine)`) ; si
   `resolveMediaByStableKey(clé)` ne trouve rien, enregistre le fichier dans la médiathèque **G&L** (même chemin que
   `POST /api/gl/admin/media-library` : `saveMediaFromDataUrl(…, { originalName, app: 'gl' })`, ou l'équivalent sans
   passer par une data URL s'il existe). Si la clé existe déjà : ne touche à rien (une image remplacée à la main par
   Oliv l'emporte). Un fichier illisible : avertissement au journal, on continue. Désactivable par
   `GL_MEDIAS_TABLE_SEED=0`. Journal : une ligne Pino « Semis des matières de la table de jeu » avec `inserted`,
   `skipped`, `failed`.
2. **Tests** : base de test vide → les 41 clés résolvent après le semis ; second passage → `inserted: 0` ; une clé
   déjà présente avec un autre fichier n'est pas réécrite. Vérifie que `img('GL_table_bois')` côté front retrouve la
   clé (normalisation sans le préfixe `GL_`) : un test de `src/gl/assets` sur un `_keys.json` simulé suffit.
3. **Doc** : `docs/EXPLOITATION.md`, une phrase sous la médiathèque ; `data/gl/medias-table/README.md` complété (d'où
   viennent les fichiers, comment en remplacer un).

## Vérifications

`npm test`, `npm run test:ui`, `npm run build && npm run check:runtime` (le démarrage doit rester sous le délai
habituel : mesure la durée du semis sur une base vide et écris-la), e2e `gl-table-de-jeu` (sous le verrou).

## À poser en prod

Rien : le semis se fait au premier démarrage après le déploiement. L'orchestratrice constate ensuite les clés dans
`_keys.json` (section 7 bis).
