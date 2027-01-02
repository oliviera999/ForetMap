# Matières de la table de jeu et images de « Mon sac »

41 images générées et retouchées le 24/11/2026 (projet Claude « Gnomes et Licornes ») : les 35 de la table de jeu
(`GL_table_bois`, cadres, gemme de verre, socle, plaque de laiton, pierre vierge, plumes, symboles gravés, icônes des
onglets et des moments, portrait d'Olu) et les 6 de « Mon sac » (`GL_icone_sac`, `GL_sac_gnome_ferme`,
`GL_sac_gnome_ouvert`, `GL_sac_licorne_ferme`, `GL_sac_licorne_ouvert`, `GL_veillee_toile`).

Le 16/12/2026, les quatre médaillons d'Olu par monde (chantier « projection », `DEC-142`), faits avec Gemini à partir
de `GL_olu_portrait` : `GL_olu_portrait_p1` (otocyon, savane), `GL_olu_portrait_p2` (fennec, Sahara),
`GL_olu_portrait_p3` (renard roux, copie de `GL_olu_portrait`), `GL_olu_portrait_p4` (renard polaire, toundra ; les
plus petites oreilles du set, loi d'Allen ; `DEC-145`) et `GL_olu_portrait_p4_taiga` (renard roux boréal, taïga ; gardé,
non branché). Depuis le 29/12/2026 (`DEC-196`), Olu est le même renard roux dans les quatre mondes : sa bulle ne montre
que `GL_olu_portrait`. `_p1` à `_p4` restent ici pour son album (`DEC-198`). 512 × 512, fond transparent, même cadre de laiton,
même sac et même boussole.

Le 16/12/2026 aussi, les vignettes des cartes en papier (chantier « projection », `DEC-156` à `DEC-158`), tirées des
cartes imprimables du 24/11 (Drive « Cartes_GL_24nov ») : 360 px de large, WebP, coins transparents.
`GL_carte_job_<peuple>_<rôle>` (peuple `gnome` ou `licorne` ; rôle `gestionnaire`, `eclaireur`, `operateur`,
`secretaire`, `assistant` ; le dessin suit la carte du peuple : Gnome Éclaireuse, Opératrice, Assistant ; Licorne
Éclaireur, Opérateur, Assistante) et `GL_carte_ts_<peuple>_<carte>` (`question`, `ecoute`, `orga`, `regles`, `equipe`).

Le 22/12/2026, quatorze matières du chantier « pages » (`DEC-173`) : `GL_table_p1` à `GL_table_p4`, une table de bois par monde
(1920 × 1080), et leur `…_portrait` (810 × 1440) pour un écran tenu debout ; `GL_veillee_toile_claire`, la toile de « Mon sac »
(`GL_veillee_toile`, brune, est gardée mais n'est plus demandée) ; et cinq matières de la feuille de lecture (`GL_page_feuille`,
`GL_page_feuille_nue`, `GL_page_marque_plume`, `GL_page_rouleau`, `GL_page_rouleau_ouvert`), pas encore demandées par le
front.

Le 02/01/2027, sept **dessins au trait** des cases : `GL_trait_question`, `GL_trait_souffle`, `GL_trait_trame`,
`GL_trait_defi`, `GL_trait_peripetie`, `GL_trait_raccourci` et `GL_trait_frontiere`. Ce sont les `GL_symbole_*` sans
leur pierre, posés sur les pierres peintes du plateau. Ils ne viennent pas de Gemini :
`python3 scripts/gl_traits_de_case.py`, lancé à la racine du dépôt (`numpy`, `scipy`, `pillow`), les refait à partir
des pierres gravées.

Le nom du fichier est la clé de la médiathèque (le front les cherche par `img('GL_…')`, sans tenir compte du préfixe
`GL_`). Au 08/12/2026, la médiathèque de prod n'en contenait aucune : le chantier « interface joueurs » (lot
`medias-1`, `DEC-119`) les sème au démarrage du serveur quand elles manquent. Une image remplacée à la main dans la
médiathèque n'est jamais réécrite par ce semis.

## Format et tailles

Depuis le 17/12/2026 (chantier « projection », lot `medias-2`, `DEC-154`), toutes les images du dossier sont en
**WebP**, qualité 85, transparence intacte (canal alpha sans perte), même nom de base que les anciens PNG
(`GL_icone_sac.png` → `GL_icone_sac.webp`) : la clé ne change pas. Tailles : `GL_icone_sac` et les quatre `GL_sac_*`
en 512 × 512 (les sacs s'affichent au plus à 220 px dans « Mon sac ») ; les six `GL_olu_portrait*` en 256 × 256 (72 px
sur la tablette, 112 px en projection) ; toutes les autres à leur taille d'origine. Les images du dossier sont passées de
7 500 Ko à 1 622 Ko (les 44 PNG : 6 336 Ko ; leurs WebP : 457 Ko).

Une nouvelle image s'ajoute en WebP. `empreintes-png.json` ne se modifie pas à la main : il garde l'empreinte SHA-256
de chaque PNG livré auparavant (toutes versions de l'historique git), pour le remplacement prudent ci-dessous.

## Le semis

`lib/glMediasTableSeed.js`, appelé au démarrage du serveur (`server.js`, dès que la base répond, sans retarder la
disponibilité) et à chaque `npm run db:migrate` / `db:init` (`initSchema()`, juste après le semis des mascottes
livrées). Pour chaque `.png` ou `.webp` de ce dossier :

- la clé se calcule comme pour un téléversement : nom sans extension, sans le préfixe `GL_`, en minuscules
  (`GL_table_bois.webp` → `table_bois`) ;
- si la médiathèque résout déjà cette clé, rien n'est touché, sauf dans le cas du remplacement prudent ci-dessous ;
- sinon le fichier est enregistré dans la médiathèque **G&L** par le même chemin qu'un envoi depuis l'administration
  (métadonnées retirées, vignette, index `_keys.json`, manifestes).

Le journal porte une ligne « Semis des matières de la table de jeu » avec `inserted`, `skipped`, `failed` et
`durationMs`.

**Remplacement prudent des PNG** (`DEC-154`). Une installation semée avant le 17/12/2026 sert encore les PNG. Pour
chaque WebP du dossier dont le nom figure dans `empreintes-png.json`, si la clé est présente et que le fichier qu'elle
désigne en médiathèque **est un PNG livré** (même empreinte des octets, ou, comme l'enregistrement ré-encode l'image
pour en retirer les métadonnées, même empreinte des pixels RGBA décodés), le WebP le remplace par le même chemin qu'un
envoi depuis l'administration. Une image retouchée ou téléversée à la main n'a pas ces empreintes : elle n'est jamais
touchée. L'ancien PNG reste dans la médiathèque, sans clé. Le journal porte alors une ligne « Matières de la table :
remplacées en WebP » avec `replaced`, `kept` (clés déjà en WebP ou retouchées) et `failed`. Au passage suivant, le
fichier de la clé est le WebP : plus rien n'est remplacé. **Relevé du 29/12/2026** : la prod servait encore 39 PNG,
sans aucune empreinte connue, donc jamais remplacés ; leurs empreintes réelles, lues en prod, ont été ajoutées. Un fichier illisible est compté dans `failed` et n'arrête pas les suivants. `GL_MEDIAS_TABLE_SEED=0`
désactive le semis ; en `NODE_ENV=test`, il ne tourne que si `GL_MEDIAS_TABLE_SEED=1`.

Le même passage pose les scènes des pages de Sélène refaites sans son visage (`data/gl/medias-scenes/README.md`) et les
illustrations des mondes refaites sans erreur (`data/gl/medias-mondes/README.md`).

**Matières retouchées** (30/12/2026). Vingt et une images ont été corrigées sans changer de nom : sept icônes
redétourées (`plume_chaud`, `icone_gemme`, `icone_grimoire`, `icone_camp`, `icone_nature`, `icone_chemin`, `icone_sac` :
taches de fond opaques), les onze `symbole_*` dont la gravure beige sur beige se lisait mal de loin (contraste de 2 à 3
avant, 6 ou plus après, à 48 px), l'accent du « É » sur les deux cartes « Équipe », et `table_p4` allégée.
`empreintes-remplacees.json` garde l'empreinte des octets servis en prod avant la retouche : le semis remplace l'image
seulement si la médiathèque sert encore cette version (ligne `retouchedKeys` du journal).

## Remplacer une image

- **Sur un site en service** : téléverser la nouvelle image dans la médiathèque G&L (administration → médiathèque)
  sous le **même nom de fichier** (`GL_table_bois.webp`, par exemple). La clé pointe alors vers le nouvel envoi, et le
  semis ne la réécrit plus jamais.
- **Pour les installations à venir** : remplacer le fichier ici, sous le même nom, et committer. Une installation
  qui a déjà la clé garde son image ; pour lui faire prendre la nouvelle, inscrire l'empreinte SHA-256 du fichier qu'elle
  sert dans `empreintes-remplacees.json`, ou la téléverser comme ci-dessus.
- Supprimer une image de la médiathèque la fait semer de nouveau au démarrage suivant : pour s'en passer, en
  téléverser une autre sous le même nom plutôt que de la supprimer.
