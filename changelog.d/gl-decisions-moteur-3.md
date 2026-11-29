### Modifié — G&L : escalier en cinq marches, Relance éteint par un réglage, Progression à la case

- **Escalier du chapitre 1 en cinq marches** (`src/shared/glTenirEscalierCore.js`, miroir `lib/shared/`) :
  1 avancer, chercher, défis de la Trame ; 2 tenir, l'erreur du jour, le défi de case ; 3 le voile, la page
  témoin ; 4 trois sorts, la jauge de Lumière ; 5 le Marché, les derniers sorts. **Une marche par jour au plus** :
  à la clôture d'un tour, rien ne monte si la dernière montée (dernier `escalier_pas`, ou création de la partie) a
  moins de 12 h, comparé en base (`lib/glEscalier.js › derniereMonteeDePlusDUnJourTx`). « Ouvrir la suite » n'est
  pas bridé. Parties neuves seulement : aucun rattrapage, aucune migration.
- **Sort Relance éteint par un réglage** : `gameplay.tenir_relance` (défaut éteint), case « Sort Relance » des
  réglages. Le sort reste au catalogue, actif et lié ; `sortOuvert` le ferme, escalier ou non (`SORTS_A_REGLAGE`).
  Éteint : 18 sorts au grimoire, aucun jet n'attend, la ligne d'Olu qui le nomme n'est pas servie, « Tes nouveaux
  sorts » ne l'annonce pas, et l'état d'une partie « Tenir » ne sert plus que les sorts ouverts
  (`game.chapter_spells`). L'éditeur des sorts le dit (« Éteint par le réglage « Sort Relance » … »).
- **Progression : autant de cases que l'équipe en paie** : l'effet `move_delta` admet `pas_libre`, `cout_par_case`
  et `max_cases` (6 par défaut, 0 = sans plafond). Coût `cout_par_case × |delta|`, calculé par le serveur ; refus
  avant tout débit au-delà du plafond (400 `SPELL_PARAM_DELTA`), du chemin (409 `NO_PATH`) ou des bourses (409
  `SPELL_GEMMES_CASES`). `GET …/tenir/sorts` sert `coutParCase`, `deltaMin`, `deltaMax` ; l'assistant propose le
  sens, le nombre et le prix. Le journal dit le sens et le nombre.
- **Page témoin** : la zone endormie la plus avancée derrière la dernière équipe encore en route ; sinon, comme
  avant, la plus proche du départ.
- **Journal** : les pages données à l'ouverture d'une partie se présentent en une ligne ; deux lectures de la même
  page par la même équipe à moins de 60 s n'en font qu'une (`regrouperJournal`, à la présentation).
- **Console** : un tour resté ouvert plus de 12 h (`round.resteOuvert`, calcul serveur) affiche un bandeau qui
  propose de le clore ; rien ne se clôt sans appui.
- **Catalogues** : `sorts.json` (`SL002`), `olu-lignes.json` (`olu-40`, `olu-pf-marche`, `seance_escalier` de cinq
  lignes), `reglages-defaut.json` (`relance`, note `escalier`). Aucune migration.
- **Banc** : le scénario `escalier` vieillit de 13 h la dernière montée entre deux séances ; les robots avancent,
  par Progression, du nombre de cases qui les remet trois cases devant le voile.
- **Tests** : nouveaux `tests/gl-escalier-marche-par-jour.test.js`, `gl-relance-reglage.test.js`,
  `gl-page-temoin-rang.test.js`, `gl-journal-regroupe.test.js`, `gl-progression-pas-libre.test.js`,
  `tests-ui/gl/GLSpellCastEffectParams.test.jsx` ; les suites de l'arrivée en suspens allument le réglage
  (`RELANCE_ALLUMEE`).
