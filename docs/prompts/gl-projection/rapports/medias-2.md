# Rapport du lot `medias-2` — Les images de la table en WebP

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : `faite`.

## Commits

- `834943b7e` chore(gl): les 44 PNG de la table de jeu en WebP (étape 1).
- `201194da4` feat(gl): remplacement prudent des PNG livrés par les WebP au semis (étapes 2, 3, 5).
- `7f1db6c11` chore(gl): captures avant / après et entrée de changelog (étape 4).
- Fusion de `origin/claude/gl-projection-integration` (n'a apporté que `ETAT.md`), puis ce rapport.

## Étapes livrées

1. **Conversion** : les 44 PNG de `data/gl/medias-table/` deviennent des WebP du même nom de base (`sharp`, qualité 85,
   `alphaQuality: 100`, `effort: 6`), PNG retirés. `GL_icone_sac` et les quatre `GL_sac_*` : 1024 → 512 px (les sacs
   s'affichent au plus à 220 px : `.gl-seuil-sac__image { width: min(100%, 220px) }`, soit 440 px en 2x) ; les six
   `GL_olu_portrait*` : 512 → 256 px (112 px en projection, 224 px en 2x) ; le reste à sa taille. Relecture image par
   image : canal alpha identique pixel pour pixel (écart moyen et maximal 0), écart moyen de couleur 0,6 à 2,7 sur 255,
   coins transparents, planche de comparaison sur fond magenta sans bord blanc ni aplat. Script jetable, non versionné.
2. **Remplacement prudent** (`lib/glMediasTableSeed.js`) : `data/gl/medias-table/empreintes-png.json` (44 noms,
   45 versions : `GL_olu_portrait_p4` en a deux), généré une fois depuis l'historique git (dépôt « dé-superficialisé »
   pour cela). Pour chaque WebP dont le nom y figure et dont la clé est déjà présente, le fichier de la médiathèque est
   comparé : SHA-256 des octets, puis, s'il s'agit d'un PNG, SHA-256 des pixels RGBA décodés. Correspondance → le WebP
   est enregistré par `saveMediaFromBuffer` (même chemin qu'un envoi de l'administration : retrait des métadonnées,
   vignette, `_keys.json`, manifestes resynchronisés une fois à la fin). Sinon → gardé. Journal « Matières de la
   table : remplacées en WebP » (`replaced`, `kept`, `failed`, `replacedKeys`, `failedKeys`), écrit seulement s'il y a
   au moins une clé candidate. `GL_MEDIAS_TABLE_SEED=0` coupe tout.
3. **Tests** : `tests/gl-medias-table-seed.test.js` — empreinte connue → remplacée ; empreinte inconnue → gardée ;
   second passage → rien ; sans fichier d'empreintes → jamais remplacé ; le second passage du semis réel compte
   `skipped + kept`. `tests/content/gl-medias-table.test.js` — toujours **66** fichiers (la fiche dit 46 : le dossier
   en compte 66 depuis les vignettes des cartes, `DEC-156` à `DEC-158`), tous en `.webp` ; une empreinte pour chacun
   des 44 PNG livrés, avec son WebP du même nom.
4. **Mesure** (banc local, Chrome de Playwright, cache désactivé par CDP, tablette 1024 × 768 en 2x, premier écran
   d'une équipe gnome au plateau 1) :
   - images du dossier : 7 500 Ko → 1 622 Ko ; les 44 PNG : 6 336 Ko → 457 Ko ;
   - images de la médiathèque transférées au premier écran : 735 612 → 103 835 octets (−86 %) ; tout le premier
     écran : 1 505 315 → 869 835 octets ;
   - la mesure « après » a été faite sur une médiathèque semée en PNG par la version précédente, puis démarrée avec
     cette branche : les 44 clés sont passées en WebP au démarrage (remplacement de bout en bout constaté).
   Captures : `docs/captures/gl-projection/medias-2/` (`avant-*` / `apres-*` : tablettes Gnome et Licorne, « Mon sac »
   ouvert et fermé des deux peuples, « Mon sac » 1280 × 800, projection 1920 × 1080, premier écran 1024). Aucune
   différence visible ; la bulle d'Olu de la tablette est identique (seul l'instant de son animation diffère).
5. **Docs** : `data/gl/medias-table/README.md` (format, tailles, empreintes, remplacement prudent),
   `docs/EXPLOITATION.md` (nouvelle ligne de journal, valeurs attendues).

## Étapes écartées

Aucune.

## Choix faits sans demander

- **Empreinte des pixels en plus des octets** : l'enregistrement en médiathèque ré-encode toute image
  (`stripImageMetadata`, `png({ compressionLevel: 9 })`) ; aucun fichier semé n'a les octets d'un PNG du dépôt
  (vérifié sur les 44). Le ré-encodage PNG est sans perte : les pixels, eux, sont identiques (44/44). Une image
  retouchée a d'autres pixels et reste gardée.
- **L'ancien PNG reste dans la médiathèque, sans clé** (comme après un téléversement sous le même nom). Rien n'est
  supprimé en prod ; un ménage éventuel se fait par l'administration.
- Le fichier en médiathèque qui n'est pas un PNG (le WebP déjà posé) n'est pas décodé : passage suivant quasi gratuit.
- Le WebP enregistré en médiathèque est lui aussi ré-encodé par `stripImageMetadata` (`webp({ quality: 92 })`) : il
  pèse un peu plus que celui du dépôt (cadre : 29,6 → 36 Ko). Hors de ce lot ; reste −86 % au premier écran.

## Contrats de test changés

- `tests/content/gl-medias-table.test.js` : les noms doivent finir en `.webp` (avant : `.png` ou `.webp`) ; nouveau
  test « une empreinte pour chacun des 44 PNG livrés ».
- `tests/gl-medias-table-seed.test.js` : bilan du semis enrichi de `replaced`, `kept`, `replaceFailed` ; second
  passage : `skipped + kept = 66`.

## Migrations

Aucune.

## Banc

Régime fumée, une passe à la fin (`--seed 14`, `--runs 5`) : **vert**. `ensemble-unifie` 10/10 exécutions `ok`,
`multi-appareils` 5/5, `echecs 0`, aucune réponse 5xx, aucune fuite de bourse. Attendus manqués : ceux déjà connus
(`equipesSousVoile`, `partGnomes`, `carnetComplet`, `doublePlafond`). `motsCorpus` signale « corbeau » dans les pages
de Sélène (autorisé, non bloquant, sans rapport avec ce lot).

## Vérifications

`lint`, `format:check`, `test:ui` (8 145/8 145), `test:content` (310/310), `check:runtime` : verts.
`check:bundle` : `gl.html` CSS **312,8 Ko avant et après** (déjà rouge au départ, ce lot ne touche aucun style).
`npm test` : 7 856/7 865 ; échecs hors de ce lot, liés à l'environnement : `tests/remote-media.test.js` (relais
Wikimedia : 403 derrière le proxy ; polices locales : 404) et deux ou trois tests de `tests/api.test.js` qui changent
d'une passe à l'autre (statistiques, tâches). e2e sous verrou : `gl-mon-sac`, `gl-table-de-jeu`,
`gl-tenir-projection` verts avant et après.

Relecture : pas de sous-agent lançable ici ; grille de `gl-relecteur-garde-fous` appliquée à la main sur le diff
(aucun texte visible d'un élève n'est changé ; README, doc d'exploitation et journal seulement). `gl-relecteur-science`
sans objet.

## Pour les règles

Rien.

## À relire par Oliv

Aucun texte d'élève.

## À faire par Oliv après la vague

Rien à la main. Au premier démarrage après le déploiement, le journal doit porter « Matières de la table : remplacées
en WebP » avec `replaced` = nombre de PNG encore servis (44 si aucun n'a été retouché), puis 0 aux démarrages
suivants (`kept` = 44). Une clé dans `kept` dès le premier démarrage = image retouchée ou téléversée à la main en
prod : elle reste en PNG, comme voulu.

## Ce que les lots suivants doivent savoir

- Une nouvelle image de `data/gl/medias-table/` s'ajoute en WebP ; `empreintes-png.json` ne se touche pas.
- Remplacer en prod une image **déjà en WebP** par une nouvelle version du dépôt ne passe pas par ce mécanisme (il ne
  vaut que pour les anciens PNG) : téléverser sous le même nom.
- `tests-ui/gl/glAssetsMediasTable.test.js` garde des `originalName` en `.png` : ce sont des entrées de manifeste
  factices (état de prod simulé), pas des fichiers du dossier.
