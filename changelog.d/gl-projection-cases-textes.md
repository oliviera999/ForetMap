### Corrigé — G&L : descriptions des cases au « vous », corrections de contenu du 16/12

- **Descriptions des cases** (`DEC-144`) : les quarante descriptions des plateaux 2 à 4
  (`gl_chapter_markers.description`), que la carte de la case montrera à toute la classe, parlent
  à l'équipe, au « vous » ; plus de bout de consigne sous une case qui fait avancer, plus de « la
  Grise », « Sélène » avec son accent, plus de perte annoncée que le moteur neutralise. Migration
  `412_gl_cases_descriptions_vous.sql`, gardée par le libellé et l'ancien texte (35 `UPDATE` pour
  40 cases ; les six « Sentier de pisteur » en un seul). Le plateau 1 et les libellés ne changent pas.
- **Science** (`DEC-149`) : le termite est un consommateur dans « Retisser » (`trame-reseaux.json`) ;
  le défi « Les recycleurs » distingue détritivores et décomposeurs ; indices de Réparer de
  l'addax (« moins d'une centaine ») et du damier ; la correction d'Olu sur les termites
  (`olu-64`) ; en base : biocénose du plateau 1 (vautours charognards, champignons et bactéries
  décomposeurs), lion « troupe », lucane « consommateur de bois mort », page de la savane, retours
  de `QCM0010` et `QCM0099`.
- **Pistes** (`DEC-150`) : la ressource qui porte la réponse passe en premier (`cz-p2-03`,
  `cz-p2-08`, `cz-p4-06`) ; quatorze phrases ajoutées aux fiches et aux mots du glossaire visés.
- **Six questions** (`DEC-151`) : plus de « attaqu… » (`QCM0295`, `QCM0275`, `QCM0197`, `QCM0235`,
  `QCM0415`, `QCM0366`) ; retours réécrits au ton « Pas encore ».
- **Réglage** (`DEC-152`) : `questions_spirale` à 10 par défaut (une question sur dix).
- Migration `413_gl_contenus_corrections_2026_12_16.sql` (gardes par l'ancien texte, idempotente) ;
  tests `tests/content/gl-cases-descriptions.test.js`,
  `tests/content/gl-contenus-corrections-2026-12-16.test.js`,
  `tests/gl-projection-cases-textes-rejeu.test.js`.
