### Modifié — G&L : la question de case récompensée (une case, trois sous le voile) et la sonde

- **Question de case** (`lib/glTour.js › bonneReponseDeCaseTx`) : une bonne réponse fait avancer l'équipe d'**une
  case**, de **trois si elle est sous le voile** au moment de la réponse. Elle **ne fait plus relancer le dé** :
  plus aucun effet `relance_case` n'est écrit, et `tenir_relances_max_par_tour` reste au registre sans servir.
  L'évènement garde son nom, `relance_bonus`, avec `cases` (1 ou 3), `sousVoile`, `relance: false` et, sous le
  voile, `sortDuVoile`. Le journal dit « une case de plus », « trois cases de plus » ou « trois cases de plus :
  l'équipe sort du voile ».
- **Jamais deux questions de suite** : la case d'arrivée du bonus joue, sauf une case question
  (`applyArrivalTx`, option `sansQuestion`). `POST …/markers/:markerId/present-question` répond 409
  `CASE_SANS_QUESTION` pour cette case, tant qu'aucun jet n'y ramène l'équipe. Au camp, on s'arrête au camp.
- **La sonde** : une bonne réponse donne aussi **une sonde**, à jouer dans le tour (effet `sonde` de
  `gl_game_tenir_effets`, sans stock). L'équipe touche un dessin du plateau et lit « chaud », « tiède » ou
  « froid » : ni question, ni page, ni changement d'état, aucune fouille consommée, même règle pour les deux
  peuples. Dans une zone pas encore trouvée, au moins « chaud ». Geste : `POST …/chasse/fouiller` avec
  `sonde: true` (aucune route nouvelle, mêmes droits et même garde d'équipe que la fouille) ; refus 409
  `PAS_DE_SONDE` (« Pas de sonde ce tour-ci. ») ; évènement `chasse_sonde` ; l'oiseau témoin vole vers le point.
- **Empreintes** : colonne `gl_game_chasse_empreintes.sonde` (migration 397). L'empreinte d'une sonde se voit sur
  le plateau de toute la classe (`sonde: true` dans `GET …/chasse`) ; le quota de fouilles, l'invariant
  `FOUILLES_QUOTA`, les badges de chasse et le compteur de fouilles du diagnostic ne comptent que `sonde = 0`.
  Nouvel invariant `SONDES_DROIT` (jamais plus de sondes jouées que gagnées).
- **Vue du tour** : `GET …/tenir/tour` sert `sondesRestantes` par équipe, au prof et à l'équipe elle-même ;
  `POST …/qcm/answer` sert `tenir.bonus { cases, sousVoile, relance: false }` et `tenir.sondesRestantes`.
- **Écran d'équipe** : la carte du moment propose la sonde avant la fouille — « Sondez le plateau : touchez un
  dessin. », plateau au bord doré, sans bouton ; fouiller, lire et les sorts restent en puces. Le verdict revient
  comme le retour d'une fouille, préfixé « Sonde : ». Ordre des gestes : répondre, lancer, sonder, fouiller, lire,
  sorts ; la sonde porte le rôle de qui vient de répondre (Opératrice ou Opérateur ; à quatre, Assistante ou
  Assistant). Au tableau, la sonde n'a pas encore de bouton dans la console (le prof peut la jouer par l'API).
- **Olu** : `olu-14` (« Juste ! La caravane avance, et vous pouvez sonder le plateau. »), `olu-18` en forme
  double, nouvelle ligne « première fois » `olu-pf-sonde` (25 lignes « première fois »).
- **Cases question** (migration 396) : les deux textes des cases question de `gl_chapter_markers` ne promettent
  plus de relance ; chaque écriture est gardée par l'ancien texte exact.
- **Banc** : les robots ne rejouent plus après une bonne réponse, et sondent ; mesures `bonnesReponsesCase`,
  `bonusSousVoile`, `sondes`, `ecartCasesAuCamp`, `ecartCasesMoyen` ; assertions C3 (`regression-7nov`) et JETS
  (`multi-appareils`) alignées ; modèle rapide Python aligné.
- **Tests** : nouveaux `tests/gl-tenir-sonde.test.js`, `tests/gl-migration-cases-question.test.js`,
  `tests-ui/gl/useGlChasse.test.jsx`, `e2e/gl-tenir-sonde.spec.js` ; `tests/gl-tenir-question-case.test.js`
  réécrit.
