### Modifié — G&L : détritivores consommateurs, indices de Réparer, lignes d'Olu de la veillée

- « Le bon rôle » (`data/gl/tenir/trame-ranger.json`) : les détritivores (termites, bousier,
  ténébrion, cloportes, lombric, larve de lucane, petites bêtes de la litière) sont rangés parmi les
  **consommateurs**, avec un nouveau « pourquoi » ; les décomposeurs sont les champignons et les
  bactéries (`DEC-131`). Aides des catégories « Consommateur » et « Décomposeur » réécrites ; deux
  cartes génériques ajoutées pour que chaque jeu garde un décomposeur (« Bactéries du sol » en
  savane, « Champignons de la litière » en forêt caducifoliée).
- Retisser (`trame-reseaux.json`) : la carte « Décomposeurs du sol » des sept réseaux précise
  « champignons et bactéries du sol ».
- « Réparer la trame » : chaque espèce à ranger porte un indice (ce qu'un naturaliste observe,
  `DEC-134`), lu par l'import (colonne `gl_trame_reparer_a_classer.indice`, migration `411`) et
  servi avec la carte (`aClasser[].indice`).
- Olu : moment nouveau `veillee` et ses deux lignes `olu-105`, `olu-106` (`DEC-133`), à dire par
  l'écran de la veillée.
- Migration `411` : verse aussi les anecdotes corrigées de l'arganier (`SP0181`) et du lion
  (`SP0095`) déjà posées en prod, pour qu'une base neuve ne diverge pas.
