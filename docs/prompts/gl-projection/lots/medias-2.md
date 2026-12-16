# Lot `medias-2` — Les images de la table en WebP

Couloir `medias` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort moyen.
Décision : `DEC-154` (Oliv, 16/12 vers 15 h 30 : « Images en WebP »). Audit : projet Claude,
`claude/Analyse_large_GL_2026-12-16.md`, A1.

## Constat (16/12, `data/gl/medias-table/` de la branche du kit)

- 44 PNG = 6 336 Ko (plus `GL_table_bois` et `GL_veillee_toile`, déjà en WebP). Les plus lourds ne sont pas les plus
  grands à l'écran : `GL_icone_sac.png` 1024 × 1024, 483 Ko, pour une icône d'onglet ; les quatre sacs de « Mon sac »
  1024 × 1024, 430 à 495 Ko ; les six médaillons d'Olu 512 × 512, 396 à 430 Ko, affichés à 72 px (tablette) et 112 px
  (projection) ; les deux cadres 948 × 498, ≈ 245 Ko.
- Essai de Claude en WebP qualité 85 : 835 Ko pour l'ensemble (−87 %) ; un médaillon en 256 px ≈ 18 Ko, l'icône du sac
  en 256 px ≈ 8 Ko.
- `img()` (`src/gl/assets/index.js`, vers la ligne 95) sert le fichier de la médiathèque tel quel, sans variante. La
  clé ne tient pas compte de l'extension (`deriveMediaStableKey`).
- Le semis (`lib/glMediasTableSeed.js`) ne pose une image que si la clé **manque** : une image déjà semée en prod reste
  en PNG même si le dépôt passe en WebP.

## Étapes

1. **Convertir** chaque PNG de `data/gl/medias-table/` en WebP qualité 85, transparence gardée, **même nom de base**
   (`GL_icone_sac.png` → `GL_icone_sac.webp`), et retirer le PNG. Tailles : `GL_icone_sac` et les quatre
   `GL_sac_*` à 512 px de côté (les sacs s'affichent en grand dans « Mon sac » : vérifie la taille réelle à l'écran
   et garde au moins deux fois cette taille) ; les six `GL_olu_portrait*` à 256 px ; tout le reste à sa taille
   d'origine. Script jetable (non versionné, `sharp` déjà en dépendance ou Pillow), résultat relu image par image :
   pas de bord blanc, pas d'aplat, transparence intacte.
2. **Remplacer en prod sans écraser une retouche** : étends le semis d'un remplacement prudent. Une table
   `ANCIENNES_EMPREINTES` (fichier `data/gl/medias-table/empreintes-png.json`, généré une fois depuis l'historique git :
   SHA-256 de chaque PNG livré, y compris les versions précédentes d'un même nom) ; au démarrage, pour chaque clé déjà
   présente dont le fichier en médiathèque a l'une de ces empreintes, le WebP du dépôt la remplace par le même chemin
   qu'un envoi depuis l'administration (vignette, `_keys.json`, manifestes). Une image dont l'empreinte n'est pas dans
   la table (retouchée ou téléversée à la main) n'est **jamais** touchée. Journal : ligne « Matières de la table :
   remplacées en WebP » avec `replaced`, `kept`, `failed`. Garde le réglage `GL_MEDIAS_TABLE_SEED=0`.
3. **Tests** : `tests/content/gl-medias-table.test.js` accepte les `.webp` (déjà) et compte toujours 46 fichiers ;
   nouveau test du semis : clé présente avec une empreinte connue → remplacée ; empreinte inconnue → gardée ; deux
   passages → aucun second remplacement.
4. **Mesure** : poids total du dossier avant / après ; poids transféré au premier écran de la tablette (Chrome,
   onglet Réseau, cache vidé) avant / après, sur le banc local.
5. **Docs** : `data/gl/medias-table/README.md` (format, tailles, remplacement prudent) ; `docs/EXPLOITATION.md` si le
   journal change.

## Ce qui ne change pas

Les noms de clés, l'apparence (vérifie sur captures : table de jeu, « Mon sac » ouvert et fermé, bulle d'Olu sur la
tablette et la projection), les images des plateaux et des mascottes (stockées en prod, hors de ce dossier).

## Fichiers

Peut toucher : `data/gl/medias-table/`, `lib/glMediasTableSeed.js`, `tests/` (semis), `tests/content/gl-medias-table.test.js`,
`docs/EXPLOITATION.md`, `changelog.d/`, ton rapport.

## À poser en prod

Rien à la main : le remplacement passe au démarrage du serveur après le déploiement. L'orchestratrice constate dans le
journal (`foretmap_tail_logs`) les compteurs `replaced` / `kept` et le dit dans son rapport.
