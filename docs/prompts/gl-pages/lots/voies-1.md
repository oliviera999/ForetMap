# Lot `voies-1` — Une page, une voie ; le prologue ; la veillée au tableau

Couloir `moteur` · vague 1 · attend : — · banc : **seuils** · migration : `mig-page-acquired-via` · Opus, effort élevé.
Décisions : `DEC-165`, `DEC-167`, `DEC-172`, `DEC-175`, `DEC-176`, `DEC-179`, `DEC-183`, `DEC-184`.

**C'est le lot le plus urgent** : sans l'étape 6, une classe qui joue au tableau ne peut rien lire à la maison.

## Constat (code lu sur `f081d57`)

- `lib/glLoreFeuilletSpeciesReveal.js` : quand la série du pays est épuisée, `findNextChapterPoolFeuillet` prend n'importe
  quelle page du chapitre, pages de zone comprises. `pagesDuPasseur(deps, plateau)` n'exclut que le monde en cours :
  `ep-VI-09`, lue par le Passeur au monde 4, est dans la série du pays 2.
- `lib/glTour.js`, passage à `souffle` (vers la ligne 720) : `updates.passeur_json` est écrit, aucune page n'entre dans un
  carnet.
- `lib/glTrameDefis.js`, `pageTirable` (vers la ligne 1238) : n'exclut ni la liasse IV, ni les pages de la série
  (`sc-taiga-corbeau`, `mode_apparition = 'scene'`, est tirable **et** dans la série).
- `lib/glTrameDefis.js`, `vue` (vers la ligne 1391) : `page: pages.length > 0`, un booléen. L'élève ne sait pas quelle page.
- `lib/glChasse.js`, `countPagesSemaine` (l. 1068) : ne compte pas les pages de fiches.
- `src/shared/glTenirPermissionsCore.js`, branche `tableau` (l. 107) : `lire` et `tenir` restent faux tour clos, contre les
  règles v4.1 (§ 6 et § 14).
- `lib/glLoreFeuillets.js`, `formatFeuilletRow` : `displayText` rend à l'élève `texte_accessible` quand il existe, et `texte`
  vaut `undefined` pour lui. Il sert aussi `visageLabel`, `usageNote`, `lienNote` : le nom d'un visage se lit dans le
  navigateur avant son monde.
- `gl_player_feuillet_states.acquired_via` : `ENUM('decouverte','echange')`.
- `upsertFeuilletState` écrit `status = VALUES(status)` : réécrire `discovered` sur une page déjà `held` ou `read` la fait
  **reculer**.
- `lib/glJournalPresentTenir.js` (vers la ligne 362) : « Chaque peuple reçoit sa ressource. », faux depuis M19.

## Étapes

1. **`mig-page-acquired-via`** : `acquired_via` admet en plus `passeur`, `caravane`, `offerte`, `prologue` (valeurs ajoutées
   en fin de liste). Une fonction unique, `recevoirPage(tx, { gameId, teamIds, feuilletCode, source, statut })` dans
   `lib/glLoreFeuillets.js` : pour chaque équipe qui **n'a pas** la page, écrit l'état d'équipe et la possession de chaque
   membre, avec `acquired_via = source` et `discovered_source = source` ; **ne touche jamais un état existant** ; idempotente ;
   aucune ressource, aucun effet de vitalité. `partage-1` la réutilise.
2. **Les fiches** (`DEC-165`, `DEC-175`) : en partie « Tenir », plus de repli `findNextChapterPoolFeuillet` ; série épuisée →
   `null`, et la fiche compte comme aujourd'hui (regard, badge, piste). Exclus : les pages du Passeur de **tous** les
   plateaux, les pages de zone (`gl_chasse_zones`), la liasse IV, les pages de la boîte. Hors « Tenir », rien ne change.
   La page d'une fiche entre dans la limite hebdomadaire : `countPagesSemaine` compte aussi les pages
   `discovered_source = 'espece'` gagnées par l'élève dans la semaine ISO ; au-delà, la fiche compte, sans page.
3. **La Trame** : `pageTirable` écarte aussi la liasse IV et toute page dont `lien_canal` n'est pas nul. Réserve attendue du
   monde 1 : **6** pages ; écris les quatre réserves dans ton rapport. Une page déjà promise à un élève
   (`gl_trame_reussites.page_feuillet_code`) lui est livrée quand même. La `vue` de réussite porte
   `pageGagnee: { feuilletCode, titre }` (la page de **cet** élève ; en équipe, celle de l'équipe) en plus de `page`.
4. **Le Passeur** (`DEC-176`) : là où `passeur_json` est écrit, `recevoirPage` pour toutes les équipes de la partie, source
   `passeur`, statut `read`, dans la même transaction. Une page `avertissement` garde son titre vide côté élève.
5. **Le prologue** (`DEC-167`), plateau 1, parties qui montent l'escalier. À la **clôture** d'un tour, la ou les pages dues
   entrent dans tous les carnets (`recevoirPage`, source `prologue`, statut `discovered`) :

   | Moment | Pages |
   | --- | --- |
   | ouverture du premier tour | `ep-IV-01` (le lot `recit-1` la marquera « lue par le Passeur » quand la planche aura été montrée) |
   | clôture : l'escalier passe à la séance 2 | `ep-IV-05` |
   | à la séance 3 | `ep-IV-02`, `ep-IV-03` |
   | à la séance 4 | `ep-IV-06` |
   | à la séance 5 | `ep-IV-04` |
   | clôture suivante (escalier déjà monté) | `ep-IV-07` |
   | camp (partie finie ou toutes les équipes au camp) | tout ce qui manque, puis `ep-IV-08` (même remarque) |

   Le pas vient de `lib/glEscalier.js` (une marche par jour au plus) : deux tours le même jour ne donnent pas deux pages.
   « Ouvrir la suite », touché par le prof, donne aussi la page de la marche. Sans escalier (réglage coupé) : la même
   suite, au nombre de tours clos des jours différents (`seanceParJoursTx`). Table des marches dans un module pur,
   `src/shared/glPrologueCore.js`, avec ses tests. Aucune page de prologue ne compte dans la limite de la semaine.
6. **La veillée au tableau** (`DEC-179`) : branche `tableau`, `out.lire = !tourOuvert` et `out.tenir = !tourOuvert &&
   tenirOuvert`, avec les mêmes gardes que les autres surfaces (membre, retrait, spectateur). Cherche tout autre refus
   propre au tableau dans `lib/glChasse.js` et `routes/gl/` : une élève au tableau, tour clos, lit et tient une page par
   l'API, bout en bout, dans un test.
7. **Ce que reçoit un élève** (`DEC-172`, `DEC-184`) : `formatFeuilletRow` lui sert `texte` **et** `texteAccessible` d'une page
   trouvée, plus la source et l'équipe d'origine ; `displayText` garde son nom et vaut désormais `texte` ; plus de coupe
   (`maskFeuilletText`) : le pourcentage suffit à l'écran. Il ne sert plus `visageLabel`, `usageNote`, `lienNote`. Une page
   non trouvée garde son aperçu verrouillé, sans texte. Le prof reçoit tout, comme avant. `docs/API.md`.
   Le mot du Passeur (`pageDeRouteForRound`) lit aussi le texte de Sélène.
8. **Zones du royaume** : `useGLLoreFeuilletArrival` et `useGLZoneContentArrival` (`GLGameBoard.jsx`, l. 294 et 309) inactifs en
   partie « Tenir ».
9. **Journal** : `sources/textes.md`, § 10.
10. **Le banc** : ses robots jouent au tableau et lisent en veillée ; apprends-leur l'étape 6 si leur stratégie l'ignore.

## Tests

Série épuisée → aucune page ; aucune page de zone ni du Passeur (quatre mondes) par une fiche ; limite de la semaine ;
réserve de la Trame du monde 1 à 6 ; page du Passeur dans les quatre carnets, y compris un élève absent ; page déjà tenue
qui ne recule pas ; prologue marche par marche, deux tours le même jour, camp avant la séance 5, partie sans escalier ;
droits au tableau tour ouvert (rien) et tour clos (lire, tenir) ; réponse élève sans `visageLabel`.

## Fichiers

`lib/glLoreFeuilletSpeciesReveal.js`, `lib/glLoreFeuillets.js`, `lib/glTour.js`, `lib/glEscalier.js`, `lib/glChasse.js`,
`lib/glTrameDefis.js`, `lib/glJournalPresentTenir.js`, `src/shared/glTenirPermissionsCore.js`, `src/shared/glPrologueCore.js`
(et miroirs), `routes/gl/lore.js`, `routes/gl/learning.js`, `src/gl/components/GLGameBoard.jsx` (étape 8), `migrations/`,
`tools/gl-sim/`, tests, `docs/API.md`.

## Attention

- Seuils du banc : `carnetComplet` peut bouger (la veillée au tableau tient plus de pages) ; dis si `DEC-179` l'explique.
- L'écran « Mes pages » actuel lit `displayText` : il montrera le vrai texte dès cette vague. C'est voulu.
