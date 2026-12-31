# Illustrations des mondes, refaites sans erreur

Images refaites avec Gemini à la suite de l'audit du premier monde (`docs/AUDIT_GL_MONDE_1_2026-12-29.md`, § 3) : calao
d'Asie, chimpanzé à queue, addax en savane, faux mots… Le nom de fichier (sans `GL_`) est la clé de la médiathèque ; une
image qui remplace garde donc sa clé, et l'application l'affiche aux mêmes endroits.

| Clé                             | Où elle s'affiche                                                     |
| ------------------------------- | --------------------------------------------------------------------- |
| `biome-realiste_jungle`         | Page de la jungle, biotope du chapitre 1, planche d'ouverture         |
| `biocenose_jungle`              | Coupe de la jungle, dans la biocénose du chapitre 1 (migration `440`) |
| `biome-realiste_jungle-riviere` | Nouvelle clé : page « Les petits riens. » (`ep-quot-1`)               |
| `biome_jungle`                  | Carte illustrée de la jungle, avec son titre                          |
| `recit_01-chap1_point-d-eau-tari` | Récit du chapitre 1 : le rebondissement, en savane                  |
| `recit_01-chap1_lecture-du-carnet-nuit` | Récit du chapitre 1 : la lecture au camp, dans la jungle      |
| `recit_01-chap1_page-se-recolore` | Récit du chapitre 1 : la page reprend ses couleurs                  |
| `recit_01-chap1_le-carnet-dans-la-savane` | Récit du chapitre 1 : le carnet dans l'herbe                |
| `joie_jungle_lianes-chimpanzes` | Moment de joie de la jungle                                           |
| `biocenose_sahara` | Coupe du Sahara : légendes corrigées, dessin inchangé |
| `biocenose_toundra-hiver_legendee` | Coupe de la toundra en hiver : légendes corrigées, dessin inchangé |
| `biocenose_toundra-ete_legendee` | Coupe de la toundra en été : légendes corrigées, dessin inchangé |
| `recit_05-chap5_toundra-hiver-aurores` | Récit du chapitre 4, camp et péripétie de la toundra : la nuit polaire (30/12/2026) |
| `recit_03-chap3_menace-grise-horizon` | Récit du chapitre 3 : la lande qui pâlit |
| `recit_04-chap4_lac-gele-taiga` | Récit du chapitre 4 : le lac gelé |
| `recit_04-chap4_miroir-du-retour-se-trouble` | Récit du chapitre 4 : le miroir se trouble ; cadre d'argent, comme dans l'intro (31/12/2026) |
| `biome_sahara`, `biome_foret-mediterraneenne`, `biome_landes-atlantiques` | Écosystèmes : l'image de tête |
| `intro_06_le-corbeau-messager`, `intro_07_salle-de-classe`, `intro_04_le-miroir-passage` | Intro : l'oiseau rapporte le carnet, la plante qui pâlit, le miroir ouvert sur la jungle (31/12/2026) |
| `biocenose_landes-atlantiques`, `biocenose_foret-mediterraneenne` | Écosystèmes : les coupes de la lande et de la forêt méditerranéenne (31/12/2026) |
| `biome-realiste_taiga`, `biome-realiste_desert-froid`, `biome_savane-africaine` | Pages des mondes : la taïga sans ours en hiver, le Gobi sans linaigrette, la savane (31/12/2026) |
| `recit_01-chap1_savane-emerveillement` | Récit du chapitre 1, première image : un miroir d'argent à la place du coffre (31/12/2026) |
| `recit_02-chap2_reconnaissance-pays-mediterraneen`, `recit_02-chap2_campement-abandonne-selene`, `recit_02-chap2_la-grise-mediterranee` | Récit du chapitre 2, camp et péripéties (31/12/2026) |
| `recit_03-chap3_foret-automne-le-silence`, `recit_03-chap3_landes-nommer-ensemble` | Récit du chapitre 3, camp et péripéties de la lande (31/12/2026) |
| `recit_04-chap4_taiga-marche-neige`, `recit_05-chap5_toundra-ete-ouverture`, `recit_04-chap4_dernier-campement-carnet` | Récit du chapitre 4, camp et péripéties (31/12/2026) |
| `app_olu_encouragements` | Pas encore posée : prévue pour la page « Les règles » (`docs/prompts/gl-images-retouches.md`, § 5) |
| `biome_mangrove` | Page « La lumière dans la mer » (`ep-I-04`) |
| `biocenose_foret-caducifoliee`, `biocenose_taiga` | Écosystèmes : la coupe, sans mot peint |
| `joie_savane_balade-matriarche-suricates` | Fond du monde de la savane, camp et péripétie |
| `joie_sahara_oasis-baignade-glissade` | Fond du monde du Sahara, camp et péripétie |
| `joie_foret_pluie-de-feuilles_avec-licorne` | Fond du monde de la forêt caducifoliée, camp et péripétie (31/12/2026) |
| `joie_pouvoir-licorne_purifier-l-eau`, `joie_pouvoir-gnome_faire-jaillir-la-vie` | Page « Le monde », posées par leur adresse (31/12/2026) : après un remplacement, remettre l'image dans la page |
| `intro_01_la-boite` | Intro : la boîte. La phrase du couvercle est composée après, en Reenie Beanie (main du copiste) |
| `intro_03_le-carnet-de-selene`, `intro_08_le-carnet-dans-la-savane` | Intro : le carnet, puis les pages perdues |
| `intro_09_la-traversee-des-biomes` | Intro : la dernière image |
| `plateau-1_tropiques-africains`, `plateau-2_sahara-mediterranee`, `plateau-3_forets-landes-atlantiques`, `plateau-4_fond` | Fond des quatre plateaux, avec onze indices peints (30/12/2026). Sur le premier, les sept calaos ont les couleurs du calao à casque noir (31/12/2026). Mêmes proportions que l'image remplacée, bande transparente comprise : cases, zones et voile sont en fractions de l'image, **ne jamais rogner** |

## Le remplacement

`seedGlMediasMondes` (`lib/glMediasScenesSeed.js`), appelé par `lib/glMediasTableSeed.js` au démarrage du serveur et à
chaque `npm run db:migrate` :

- clé absente de la médiathèque : l'image est posée ;
- clé présente, et le fichier qu'elle désigne a une empreinte de `empreintes-remplacees.json` (SHA-256 des octets servis en
  prod les 29, 30 et 31/12/2026) : l'image est remplacée, légende et ordre gardés. L'ancien fichier reste dans la médiathèque ;
- autre empreinte (image changée à la main, ou déjà la nôtre) : rien n'est touché.

`GL_MEDIAS_TABLE_SEED=0` désactive aussi ce semis.

## Ajouter une image

Regarder l'image en grand avant de l'ajouter : chaque espèce vit dans ce milieu et dans ce continent, le nombre de pattes et
de doigts est juste, aucun mot parasite, jamais le visage de Sélène, le Souffle jamais en créature. Format WebP, 300 Ko au
plus. Si elle remplace une image servie, inscrire l'empreinte de celle-ci.
