### Modifié — G&L : documentation de référence réécrite au présent, deux documents pour le prof

- **Deux documents pour le prof**, en tête de la liste « Contenus → Doc de référence » :
  « L'essentiel du maître du jeu » (`docs/reference/gl/essentiel-mj.md`) et « Déroulé d'une
  partie » (`docs/reference/gl/deroule-partie.md`), mis à jour sur le jeu servi : rôles échangés,
  question de case et sonde, escalier à cinq marches (une par jour), Relance éteint, « Mon sac »,
  deux surfaces, bloc « Équipe active », marges du copiste, table de jeu. `READING_ORDER`
  (`lib/glReferenceDocs.js`) les place avant `presentation`.
- **Les neuf documents de `docs/reference/gl/`** réécrits au présent, pour « Tenir à deux » seul,
  sans sections datées : une monnaie (les gemmes), cinq onglets de l'élève, guide du MJ complet,
  chapitres et escalier, plateau, plumes et oiseau témoin, Marché et grimoire, questions et
  défis ; un encadré unique sur les anciennes parties du jeu classique ; les réglages de la
  plateforme du lycée signalés là où un prof les voit.
- **L'audit d'août** sort de la doc de référence : `docs/AUDIT_MECANIQUES_GL_2026-08.md` (indexé
  dans `docs/audits/README.md`).
- **Garde de vocabulaire** : `tests/content/gl-reference-docs-vocabulaire.test.js` refuse un titre
  daté, un autre nombre de mondes, le nom ou le cri de l'oiseau, un point médian, l'ancienne
  troisième surface, et « cœur » hors de l'encadré des anciennes parties.
- **Skills du dépôt** alignés (`gl-tenir-moteur`, `gl-tenir-garde-fous`, `gl-banc`,
  `gl-contenu-science`, `foretmap-gl`, `foretmap-docs-reference`).
