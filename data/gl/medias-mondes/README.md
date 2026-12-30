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

## Le remplacement

`seedGlMediasMondes` (`lib/glMediasScenesSeed.js`), appelé par `lib/glMediasTableSeed.js` au démarrage du serveur et à
chaque `npm run db:migrate` :

- clé absente de la médiathèque : l'image est posée ;
- clé présente, et le fichier qu'elle désigne a une empreinte de `empreintes-remplacees.json` (SHA-256 des octets servis en
  prod le 29/12/2026) : l'image est remplacée, légende et ordre gardés. L'ancien fichier reste dans la médiathèque ;
- autre empreinte (image changée à la main, ou déjà la nôtre) : rien n'est touché.

`GL_MEDIAS_TABLE_SEED=0` désactive aussi ce semis.

## Ajouter une image

Regarder l'image en grand avant de l'ajouter : chaque espèce vit dans ce milieu et dans ce continent, le nombre de pattes et
de doigts est juste, aucun mot parasite, jamais le visage de Sélène, le Souffle jamais en créature. Format WebP, 300 Ko au
plus. Si elle remplace une image servie, inscrire l'empreinte de celle-ci.
