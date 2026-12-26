# Rapport du lot `projection-3` — Le tour au tableau sans la console

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : `faite`

Décisions : `DEC-129`, `DEC-130`, D7 (recalage de l'orchestratrice). Branche `claude/gl-recette-projection-3`, partie
de `c8f1e2396` (intégration, vague 2 lancée), fusionnée en fin de lot avec l'intégration `043859e58` (après `des-1`) :
sans conflit (`des-1` ne touche que la tablette). Aucune route, aucun droit, aucune migration.

## Commits

- `d190e353a` fix(gl): le plateau se floute avant la peinture quand la commande pose une question (test rouge connu,
  en premier)
- `1b0a1455f` feat(gl): la commande quitte le plateau, qui se touche en entier (étape 1)
- `b38cc5d37` feat(gl): « Nous avons fini » passe la main au tableau (étape 2)
- `30f9c1a3b` feat(gl): une page trouvée se lit au tableau par l'autre peuple (étape 3)
- `11909064c` fix(gl): aucun indice de page sur la carte « À la prochaine séance » (D7, recalage)
- `827c507fd` feat(gl): « Qui l'a trouvée ? » désigne la bêtise d'Olu d'un toucher (étape 4)
- `681f758b0` feat(gl): gestes du prof en appui long d'une seconde (étape 5)
- `55a2a3584` feat(gl): le sablier du tour passe au souffle, même console fermée (étape 6)
- `d0bd68836` feat(gl): les dés d'abord, puis le pion, puis le geste suivant (étape 7, `DEC-130`)
- `8f6281486` feat(gl): `useProjectionPilote` rend `gestes` (compte du prof et interrupteur allumé)
- `006b767b7` chore(gl): doc de référence et fragment de changelog
- `e56dc023a` feat(gl): un tour complet au tableau sans la console (e2e, captures, corrections vues à l'e2e)
- `23d98a2a3` ce rapport ; `780249b91` fusion de l'intégration ; puis sa mise à jour.

## Étapes livrées

0. **Test rouge connu** (`GLProjectionView.test.jsx`, « Répondre à la question »). Cause : la commande signalait sa
   question par un `useEffect`, et le flou du plateau arrivait un rendu après la question (une image où le dessin se
   lisait derrière les choix). Corrigé dans le composant : `useLayoutEffect`, le flou est posé avant la peinture. Le
   test n'a pas changé.
1. **Le plateau entier se touche.** Grille « pilotée » (`gl-projection--pilotee`) : une cellule `commande` en haut de la
   colonne de droite (`gl-projection-pilotage`), le plateau garde toute la colonne de gauche. Avec l'erreur d'Olu, la
   cellule descend le long du plateau sans grandir la rangée d'Olu. Une question posée par la commande passe au centre
   du plateau flouté (`gl-projection__pilotage--question`) ; le retour d'une réponse se lit dans la colonne. Captures
   1920 × 1080 et 1280 × 720.
2. **« Nous avons fini ».** `gesteDeLaCommande` rend `fini` (dés lancés ou camp, question de case répondue ou tentée,
   comme le refus `QUESTION_DUE` du serveur). Dernière puce de la commande, « Main à : {équipe} » dessous ; un toucher
   appelle `equipeSuivante({ equipeAttendue })`, sans `passer` ni motif. Jamais pendant une question ni une fouille
   armée ; la sonde et « Fouiller » restent au-dessus.
3. **Lire une page de l'autre peuple.** « Pages à faire tenir » se touche (au tableau, pendant le jeu, compte du prof) ;
   « Quelle équipe la lit ? » ne propose que les équipes de l'autre peuple (`equipesLectrices`, dans l'ordre du tour) ;
   la page s'ouvre pour l'équipe choisie (`useGlChasse.ouvrir(zoneKey, teamId)`) et sa question de lecture s'affiche en
   plein écran de projection, choix en grandes lignes, « Tenir », « Fermer » ; le retour du serveur se lit dans la
   colonne, puis la page se ferme. Le bloc touchable est dans la cellule de la commande (sinon il tombait sous la
   ligne de flottaison de la colonne, vu à l'e2e) ; ailleurs, il reste en lecture seule dans la colonne.
4. **La bêtise du jour.** Dans le bloc d'Olu de la projection, tant qu'aucune équipe n'est désignée : « Qui l'a
   trouvée ? » et un bouton par équipe (un toucher → `oluCorrige`), ouverture et jeu, toutes surfaces. Ensuite le texte
   servi « {équipe} a trouvé : {correction} » (la projection disait « {équipe} a trouvé ! »). Lecture seule : l'appel
   d'avant.
5. **Gestes du prof en appui long** (`GLProjectionGesteDuProf.jsx` : `GLAppuiLong`, `gesteDuProf`). Un anneau se
   remplit pendant une seconde, « Maintenir une seconde » dessous ; relâché avant, rien ; un appui part une fois ;
   Espace ou Entrée tenus au clavier ; le pointeur est capturé pendant l'appui. « Ouvrir le tour » (aucun tour ou tour
   clos, aussi sur la carte « À la prochaine séance »), « À vous de jouer », « Lancer le dé gris »
   (`phase('souffle', { faces: null, dort: false })`), « Clore le tour » (après le dé gris roulé).
6. **Le sablier du tour.** Réglage `sablier.phase.auto` allumé : à la fin du sablier de phase, l'onglet piloté passe
   au souffle une fois par phase (`POST …/tour/phase { phase: 'souffle' }`, `perimeSilencieux`) ; le refus d'un second
   passage ne se dit pas.
7. **Les dés dans l'ordre.** La projection garde la position d'avant le jet du pion de l'équipe qui lance tant que ses
   dés roulent (dernière liste d'équipes lue sans dés en cours), puis le pion avance, puis seulement la commande montre
   le geste suivant (elle attend le jet qu'elle a lancé, même si le tour relu par le compte du prof arrive avant).
   Olu se tait du jet au pion arrivé. Mouvement réduit : tout de suite. Sorties automatiques : 15,2 s côté projection
   (`DES_RETENUE_MAX_MS`), 25 s côté commande (`ATTENTE_JET_MAX_MS`).
8. **D7 (recalage).** La carte « À la prochaine séance » ne montre plus « Une page dort encore : « {indice} » ».

## Étapes écartées

Aucune.

## Choix faits sans demander

- **Dernière équipe.** Le serveur refuse `equipeSuivante` pour la dernière équipe de l'ordre (`FIN_DE_L_ORDRE`). Son
  « Nous avons fini » n'appelle donc rien : il le dit à la projection (état d'onglet, par tour et par équipe), qui offre
  alors au prof « Lancer le dé gris ». Un rechargement de l'onglet redemande « Nous avons fini ».
- **Voile qui ne se joue pas au dé gris** (escalier du chapitre 1 avant le voile, voile éteint) : pas de « Nous avons
  fini » pour la dernière équipe ni de dé gris à la projection ; « Passer à la suite » et « Le voile dort » restent à
  la console (`finDeLOrdreDuTour`, mêmes règles que `GLTourScreen`).
- **Dé gris hors tableau** : sur les tablettes (pas d'ordre au tableau), « Lancer le dé gris » est offert pendant tout
  le jeu.
- **Gestes du prof et interrupteur** : ils suivent l'interrupteur « Les élèves jouent au tableau » (éteint, la
  projection redevient un simple affichage, comme avant). `useProjectionPilote` rend `gestes = pilote && actif`.
- **Page lue** : le texte de la page s'affiche au-dessus de sa question de lecture (la question porte sur lui). Aucun
  indice.
- **Pendant une question de lecture**, le bandeau ne dit plus « {équipe active} : répondez à la question ».

## Contrats de test changés

- `tests-ui/gl/GLProjectionView.test.jsx` : correction d'Olu « Les Racines a trouvé : … » (au lieu de « ! ») ; carte
  « À la prochaine séance » sans `gl-projection-accroche-indice` ; la question de la commande met
  `gl-projection__pilotage--question` ; `partie()` accepte `carnet` et `ouvrirPage`, `leTour()` accepte `phase` et
  `round`. Nouveaux test-id : `gl-projection-pilotage`, `gl-projection-commande-fin`, `gl-projection-page-a-lire`,
  `gl-projection-lecteurs`, `gl-projection-commande-lecture`, `gl-projection-commande-retour-lecture`,
  `gl-projection-olu-designer`, `gl-projection-geste-prof`, `gl-appui-long`, `gl-projection-prof-message`.
- `tests-ui/gl/GLDeuxEcrans.test.jsx` : projection, tour clos — plus d'indice.
- `tests-ui/gl/glProjectionColonne.test.js` : `pagesEnAttenteDeLecteur` rend aussi `zoneKey` et `trouveePar`.
- `e2e/gl-tenir-projection.spec.js` (hors couloir, une ligne) : `gl-projection-accroche-indice` absent.
- `e2e/gl-tenir-erreur-olu.spec.js` (hors couloir, une ligne) : « {équipe} a trouvé : ».
- `e2e/gl-tenir-projection-pilotee.spec.js` : la péripétie est attendue puis passée avant la sonde (la consigne de la
  sonde paraît maintenant dans la colonne avant la fin du verdict) ; nouveau test « un tour complet au tableau, sans
  toucher la console ».

## Migrations

Aucune.

## Après la fusion de l'intégration (`des-1`)

Relancés : lint, format, `test:ui` (1 échec instable hors lot, `GLSpellsEditorPanel` « changer de catégorie », vert
seul), build de production, e2e `gl-tenir-projection-pilotee` (2/2), banc fumée (10/10, 5/5, aucune violation, aucune
5xx, aucune fuite). `check:bundle` : CSS de `gl.html` à 313 Ko (le dépassement d'avant, plus `des-1`).

## Banc

Régime fumée, une passe à la fin (`foretmap_projection_3_sim`, `--runs 5 --seed 14`) : `ensemble-unifie` 10/10,
`multi-appareils` 5/5 ; aucune violation, aucune 5xx, aucune bourse d'une autre équipe servie. Les « mots du corpus »
(« corbeau » des pages de Sélène, avertissement non bloquant) comme au départ. **Vert.**

## Vérifications

- `npm run lint` (0 erreur), `npm run format:check`, `npm run test:ui` : verts.
- `npm run test:content`, `npm run build` (production), `npm run check:runtime` : verts.
- e2e sous le verrou : `gl-tenir-projection-pilotee` (2/2), `gl-tenir-projection` (1/1), `gl-tenir-tableau` (2/2),
  `gl-tenir-erreur-olu` (2/2).
- `npm test` : 7 833 / 7 847, **12 échecs, tous ForêtMap** (tâches et `assigned_count`, T4, R9, inscrits, relais
  média, polices des tutoriels) ; aucun G&L. Même famille qu'au départ (7 échecs ForêtMap mesurés avant mes changements
  sur cette branche : stats, tâches, relais média, polices) : bases de test partagées entre sessions et chemin du
  worktree. Ce lot ne touche aucun fichier serveur.
- **`npm run check:bundle` rouge, et déjà rouge sur l'intégration** : CSS de `gl.html` 309,6 Ko sur l'intégration
  (mesuré ici avec la feuille `gl-tenir.css` de l'intégration), plafond 304 Ko ; 312,5 Ko avec ce lot (+2,9 Ko : la
  cellule de commande, l'appui long, la lecture au tableau, le choix d'Olu). À trancher à la clôture de vague
  (relever le plafond en le justifiant, ou charger les styles de la projection à la demande).

Relecture garde-fous : je n'ai pas d'outil pour lancer un sous-agent ; j'ai appliqué la grille de
`.claude/agents/gl-relecteur-garde-fous.md` à mon diff. Textes nouveaux passés à `findForbiddenString` : aucun mot
interdit. Aucune bourse ni indice à la projection (D7 réparé) ; aucune route ni droit changé, chaque geste rejoué par le
serveur ; chaque attente a sa sortie (attente du jet 25 s, dés 15,2 s, lecture oubliée quand la commande se ferme,
choix du lecteur refermé en retouchant la page) ; aucun texte élève avec « Non », « faux », « raté ». Pas de contenu
scientifique changé : pas de relecture science.

## Pour les règles

Rien : les règles du jeu ne changent pas (mêmes gestes, d'un autre écran).

## À relire par Oliv

- **« Tenir la page · {équipe} »** : titre de la question de lecture au tableau, composé du titre déjà servi au carnet
  (« Tenir la page ») et du nom de l'équipe qui lit. Proposition : le garder.
- **« Geste du prof »** : nom de la zone pour un lecteur d'écran (non affiché).
- Les textes de `sources/textes.md`, section 3, sont recopiés mot pour mot.

## À poser en prod

Rien. Le réglage du sablier reste éteint (`OLIV.md`).

## À faire par Oliv après la vague

- Essayer au vidéoprojecteur : l'appui long à la souris sans fil et au TBI (le pointeur est capturé ; un doigt qui
  glisse hors du bouton n'annule plus, seul le relâcher arrête).

## Ce que les lots suivants doivent savoir

- `GLProjectionMoments` accepte `onDesFinis(courant)` (dés montrés, fermés d'office ou oubliés).
- `GLProjectionCommande` accepte `jetFiniJusqua`, `lecture`/`onFinLecture`, `derniereFinie`/`onDerniereFinie` ;
  `finDeLOrdreDuTour` y est exporté. `GLProjectionPagesEnAttente` accepte `lecture`.
- `docs/GL_TENIR_A_DEUX.md` décrit encore la projection pilotée du lot L6 sans ces gestes (hors de mon couloir) : la
  doc de référence (`guide-du-mj.md`, `deroule-partie.md`) est à jour.
- Le dossier scratchpad est partagé entre sessions : un journal de banc ou de test au nom générique peut être écrasé
  par une autre session ; lire `reports/gl-sim/` de son arbre de travail.

## Reprise (clôture de la vague 2)

`e2e/gl-tenir-escalier.spec.js` attendait encore l'indice sur la carte « À la prochaine séance » : remplacé par une
vérification d'absence (D7), test seul. `gl-tenir-escalier` et `gl-tenir-projection` verts (chromium, base dédiée).
