# Matières de la table de jeu et images de « Mon sac »

41 images générées et retouchées le 24/11/2026 (projet Claude « Gnomes et Licornes ») : les 35 de la table de jeu
(`GL_table_bois`, cadres, gemme de verre, socle, plaque de laiton, pierre vierge, plumes, symboles gravés, icônes des
onglets et des moments, portrait d'Olu) et les 6 de « Mon sac » (`GL_icone_sac`, `GL_sac_gnome_ferme`,
`GL_sac_gnome_ouvert`, `GL_sac_licorne_ferme`, `GL_sac_licorne_ouvert`, `GL_veillee_toile`).

Le 16/12/2026, les quatre médaillons d'Olu par monde (chantier « projection », `DEC-142`), faits avec Gemini à partir
de `GL_olu_portrait` : `GL_olu_portrait_p1` (otocyon, savane), `GL_olu_portrait_p2` (fennec, Sahara),
`GL_olu_portrait_p3` (renard roux, copie de `GL_olu_portrait`), `GL_olu_portrait_p4` (renard polaire, toundra ; les
plus petites oreilles du set, loi d'Allen ; `DEC-145`) et `GL_olu_portrait_p4_taiga` (renard roux boréal, taïga ; gardé,
non branché). 512 × 512, fond transparent, même cadre de laiton, même sac et même boussole.

Le 16/12/2026 aussi, les vignettes des cartes en papier (chantier « projection », `DEC-156` à `DEC-158`), tirées des
cartes imprimables du 24/11 (Drive « Cartes_GL_24nov ») : 360 px de large, WebP, coins transparents.
`GL_carte_job_<peuple>_<rôle>` (peuple `gnome` ou `licorne` ; rôle `gestionnaire`, `eclaireur`, `operateur`,
`secretaire`, `assistant` ; le dessin suit la carte du peuple : Gnome Éclaireuse, Opératrice, Assistant ; Licorne
Éclaireur, Opérateur, Assistante) et `GL_carte_ts_<peuple>_<carte>` (`question`, `ecoute`, `orga`, `regles`, `equipe`).

Le nom du fichier est la clé de la médiathèque (le front les cherche par `img('GL_…')`, sans tenir compte du préfixe
`GL_`). Au 08/12/2026, la médiathèque de prod n'en contenait aucune : le chantier « interface joueurs » (lot
`medias-1`, `DEC-119`) les sème au démarrage du serveur quand elles manquent. Une image remplacée à la main dans la
médiathèque n'est jamais réécrite par ce semis.

## Le semis

`lib/glMediasTableSeed.js`, appelé au démarrage du serveur (`server.js`, dès que la base répond, sans retarder la
disponibilité) et à chaque `npm run db:migrate` / `db:init` (`initSchema()`, juste après le semis des mascottes
livrées). Pour chaque `.png` ou `.webp` de ce dossier :

- la clé se calcule comme pour un téléversement : nom sans extension, sans le préfixe `GL_`, en minuscules
  (`GL_table_bois.webp` → `table_bois`) ;
- si la médiathèque résout déjà cette clé, rien n'est touché ;
- sinon le fichier est enregistré dans la médiathèque **G&L** par le même chemin qu'un envoi depuis l'administration
  (métadonnées retirées, vignette, index `_keys.json`, manifestes).

Le journal porte une ligne « Semis des matières de la table de jeu » avec `inserted`, `skipped`, `failed` et
`durationMs`. Un fichier illisible est compté dans `failed` et n'arrête pas les suivants. `GL_MEDIAS_TABLE_SEED=0`
désactive le semis ; en `NODE_ENV=test`, il ne tourne que si `GL_MEDIAS_TABLE_SEED=1`.

## Remplacer une image

- **Sur un site en service** : téléverser la nouvelle image dans la médiathèque G&L (administration → médiathèque)
  sous le **même nom de fichier** (`GL_table_bois.webp`, par exemple). La clé pointe alors vers le nouvel envoi, et le
  semis ne la réécrit plus jamais.
- **Pour les installations à venir** : remplacer le fichier ici, sous le même nom, et committer. Une installation
  qui a déjà la clé garde son image ; pour lui faire prendre la nouvelle, la téléverser comme ci-dessus.
- Supprimer une image de la médiathèque la fait semer de nouveau au démarrage suivant : pour s'en passer, en
  téléverser une autre sous le même nom plutôt que de la supprimer.
