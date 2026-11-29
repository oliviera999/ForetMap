### Modifié — G&L : cartes de la Trame mélangées, Lumière de la Trame plafonnée, ligne d'Olu de la main

- **Défis de la Trame, cartes mélangées** (`lib/glTrameDefis.js › ordreServi`) : le serveur sert les cartes
  dans un ordre mélangé, tiré d'une graine (la partie, le type, l'unité, le porteur du défi). L'ordre reste le
  même au rechargement et sur tous les écrans d'une équipe ; il change d'un élève à l'autre. Dans les défis à
  relier (Les fils cachés, Les fils de l'adaptation, Retisser), deux cartes d'un lien attendu ne sont jamais
  côte à côte : relier chaque carte à sa voisine ne donne plus la solution. Aux premiers niveaux de Retisser,
  quand le réseau est trop dense pour séparer toutes les paires, l'ordre servi est celui qui en garde le
  moins. Les cartes à ranger (« Le bon rôle », « Le bon pays », les six espèces de Réparer), écrites par
  catégorie au catalogue, sont mélangées elles aussi. La trame altérée garde l'ordre du catalogue. Le
  jugement ne change pas : le serveur juge toujours contre les liens du catalogue, et l'ordre du fichier fait
  toujours les niveaux.
- **Lumière venue de la Trame** : dans une partie (un chapitre), les défis de la Trame réussis en mode équipe
  apportent au plus `tenir_lumiere_palier` (100) à la jauge. Au-delà, une réussite garde tout le reste
  (première réussite, page, piste, badge) mais n'ajoute plus de Lumière. Les cartes Team Spirit et l'erreur
  d'Olu corrigée ne sont pas plafonnées. Compteur : colonne `gl_game_lumiere.trame_total` (migration 398),
  lue et écrite par `ajouterLumiereTx` sous le même verrou que `total`. `reussite.lumiere` rend ce qui
  s'ajoute pour de bon (10, moins au ras du plafond, puis 0). Pas de réglage de plus. Dans une partie en
  cours, ce que la Trame a déjà apporté avant la migration n'est pas recompté : le plafond y repart de 0.
- **Olu, la main** : la ligne `olu-pf-main` (« Un seul écran joue à la fois. Vous voyez ce que fait votre
  camarade ; à la prochaine action, cet écran reprend la main. », texte inchangé) est branchée. Elle se dit
  une fois par partie, à la première main qu'un écran **garde** (question de case ouverte, fouille qui ouvre
  une question, sort en préparation) alors qu'un autre écran de la même équipe est connecté ; jamais avec un
  seul écran, jamais en surface `tableau`. Nouvel évènement `main_prise` `{ roundNumber, geste, olu }`, écrit
  par la garde d'équipe (`lib/glEquipeEtat.js › direLaPremiereMain`) seulement s'il porte la ligne ; libellé de
  journal « Plusieurs écrans ». Les écrans connectés se lisent sur les sockets de la salle de la partie
  (`lib/realtime.js › listGlGameSocketAuths`).
- **Banc** : nouveau scénario `trame-equipe` (la séance de Trame : le prof joue en mode équipe les défis de
  chaque équipe), seul scénario qui joue des défis de la Trame ; assertions `TRAME-PLAFOND`, `TRAME-ORDRE`,
  `TRAME-VIERGE`. `npm run gl:sim:db` vide aussi les tables de partie de la Trame (`gl_trame_defis`,
  `gl_trame_reussites`).

### Corrigé — G&L : un défi de la Trame ne donne jamais de page vierge

- `lib/glTrameDefis.js › pageTirable` écarte, avant tout autre contrôle, une page de type `vierge` ou dont la
  colonne `vierge` vaut 1 : une récompense se lit. Quatre pages vierges actives entraient dans le groupe de
  pages de leur chapitre. Aucune donnée ni réglage ne change ; la page vierge garde ses autres chemins.
