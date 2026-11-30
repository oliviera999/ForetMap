### Modifié — G&L : règles « Tenir à deux » v4 et décisions du chantier consignées

- **Règles v4** (`docs/GL_TENIR_A_DEUX_REGLES.md`) : la v3 réécrite au présent, sans règle
  changée. Le corps (§ 1 à § 17, numéros gardés) dit ce que fait le jeu servi ; l'ancien § 0 et
  les attendus de livraison partent en **annexe A, « Historique des décisions »**, avec les
  décisions d'Oliv du 19 au 29 novembre. Précisé : un élève en Retrait reçoit la gemme d'une page
  tenue par son équipe ; deux surfaces proposées (l'hybride reste dans le moteur) ; les dés par
  surface (`tenir_des_mode_par_surface`) ; les valeurs de prod des réglages (Marché fermé pendant
  le tour, chapardeur coupé, surface, sabliers, délai des fiches) ; « Mon sac » dans tout le
  corps ; « corbeau », nom commun ; l'Histoire validée par une question ; l'interrupteur de la
  table de jeu ; le badge « Bonne rangeuse / Bon rangeur » et les paliers de « Gardienne /
  Gardien des fils » alignés sur le code.
- **Audit du 18/11** (`docs/AUDIT_GL_ENSEMBLE_UNIFIE_2026-11-18.md`, § 4) : les 14 décisions à
  trancher sont cochées, avec la réponse d'Oliv du 19/11.
- **Nouveau : `docs/AUDIT_GL_PARTIE16_2026-11-23.md`** — résumé de la partie jouée au tableau le
  23/11 (aucun chemin de fouille ni de lecture) et de ses corrections ; ligne ajoutée à
  `docs/audits/README.md`.
- **Docs techniques alignées** : `docs/GL_TENIR_A_DEUX.md` (une monnaie, « Tenir » seul jeu,
  surfaces, « le camp »), `docs/GL_DEFIS.md` (piste et Lumière des défis de la Trame, badges en
  formes doubles), `docs/GL_ARCHITECTURE.md` et `docs/API.md` (« Mon sac », « au camp ») ; encart
  « fonction du jeu classique » en tête de `docs/GL_GAMEPLAY_PRESETS.md` et de
  `docs/GL_FEUILLET_ZONES.md`.
- Test : `tests/gl-ensemble-unifie-gains.test.js` gagne le cas « un élève en retrait reçoit la
  gemme ». Aucun code, aucune route, aucune table, aucun réglage ne change.
