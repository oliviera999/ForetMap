# Rapport — lot `projection-4` (la projection « le plateau d'abord »)

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite`.

## Commits

- `50ffff1b4` feat(gl): projection-4 — le plateau d'abord (grille, bandeau, Olu unique, colonne, surcouches)
- `304707056` docs(gl): projection-4 — règles de la projection, dés, spirale, réglages de prod, guide du MJ
- `271093146` fix(gl): projection-4 — question en surcouche en 4:3, pages à faire tenir coupées ; captures
- chore(gl): projection-4 — rapport (ce commit)

Les étapes 1 à 9 et 11 sont dans un seul commit de code : elles réécrivent le même rendu
(`GLProjectionView`) et la même section de `gl-tenir.css`, et aucune ne passe ses tests seule (la grille
de l'étape 1 suppose la colonne de l'étape 4 et la bande d'Olu de l'étape 3). L'étape 10 (règles) a son
commit. Écart à « un commit par étape », voulu.

## Étapes livrées

1. **Grille** : paysage (largeur ≥ 1024 et rapport ≥ 3:2) `clamp(14px, min(1.4vw, 2.5vh), 32px)`, colonnes
   `minmax(0, 1fr) 24vw`, zones `bandeau colonne / plateau colonne / sous colonne` ; 4:3 et 5:4
   (`max-aspect-ratio: 3/2`) `clamp(14px, 2.5vh, 32px)`, bandeau, plateau, bande d'Olu, bande basse ; sous
   1024 px, l'empilement. Le plateau a le rapport de l'image chargée (`useRatioDuPlateau`, `naturalWidth` /
   `naturalHeight` de `img.gl-board-image`, 1376 / 768 par défaut) et une taille calculée en CSS (variables
   `--gl-pj-*`), indépendante de ce que montrent la bande d'Olu et la colonne. Les variantes `--olu`,
   `--pilotee` ont disparu. Mesuré en e2e : boîte identique au pixel près entre le tour ouvert et après un
   jet, aux quatre tailles ; en 16:9, peinture à 54-55 % de l'écran (contre 13-46 % avant).
2. **Bandeau d'une ligne** : « Tour {n} · {phase} » (`ligneDuTour`, `PHASE_ELEVE`), l'action
   (`actionDeLEquipeActive`, 1,5 em, gras, accent, points de suspension), « voile : case {n} » avec le
   pictogramme (toutes phases), les sabliers (1,35 em). Sortis : titre du monde, « Puis : … », phrase
   d'arrivée, outils du prof.
3. **Olu seul, sous le plateau** : `GLProjectionOlu` passe `round`, `phaseDAbord: true`,
   `enPause: masquee || OLU_SE_TAIT.has(surcouche)` et `plateau` ; `ProjectionErreurOlu` a disparu ;
   « Qui l'a trouvée ? » et les boutons d'équipe sous la bulle (pilotée).
4. **Colonne pleine hauteur, quatre étages, rien ne défile** : commande (pilotée ; « Nous avons fini » en
   secondaire, « Main à : … » dessous) ; équipes dans `round.ordre`, active cerclée, suivante « ensuite »,
   mentions et compteurs fusionnés à 0,85 em ; étage élastique coupé en fondu (indices au tableau, sinon
   cases à venir utiles — effet ou symbole, cinq au plus —, sinon « Pages à faire tenir ») ; Lumière, carnet
   en jetons (`DEC-137`), outils en petit.
5. **Pied « faits »** retiré ; « Ce qui change » sur la carte du camp.
6. **Tailles** : plancher 0,85 em ; `.gl-projection .gl-btn { 0.75em }` ne vise plus que les outils et
   « Voir le plateau ». Les gestes de l'équipe sortent à 1,3 em (e2e : ≥ 1,2 × le corps aux quatre tailles).
7. **Surcouches** (`.gl-projection__surcouche`) sur le plateau **et** la bande d'Olu ; deux colonnes de choix
   à partir de 4 sous 800 px de haut ; la page lue et la liste des choix cèdent la place, le bouton reste
   (e2e : « Tenir » dans la fenêtre aux quatre tailles). Le moment fort reste centré (fermé par la carte de
   clôture, voir étape 9).
8. **Lecture seule, question de zone ou de lecture** : `questionsHorsCaseEnProjection` (journal : `fouille`
   au verdict `zone` sans `page_trouvee` / `page_reparee` / `pas_encore` chasse de l'équipe après ; `page_lue`
   d'une équipe qui peut faire tenir, sans `page_tenue` / `pas_encore` lecture après ; tour en cours, phase
   jeu, 15 min au plus) ; plateau `is-question-ouverte`, musique atténuée, carte neutre (textes de
   `sources/textes.md` § 3), jamais l'énoncé. En pilotée (commande ouverte), rien ne change.
9. **Carte « À la prochaine séance »** en parchemin centré : titre, page du jour (ou « La caravane se
   repose. À la prochaine séance ! »), défis à préparer, puis en bas à droite le geste du prof et « Voir le
   plateau ». Vérifié : `GLMomentFort` reçoit `questionOuverte` vrai quand la carte de clôture est ouverte,
   sa file se vide (e2e : aucun `gl-moment-fort` après le passage à `clos`).
10. **Règles** : `docs/GL_TENIR_A_DEUX_REGLES.md` § 3 « La projection » réécrit ; phrase `DEC-107` (« La
    projection et la console du prof ne changent pas ») recalée ; lignes des dés (l. 26 et annexe `DEC-110`)
    au texte de `rapports/des-1.md` ; spirale 10 % (M9, liste des réglages, annexe M9) ; `surface` prod
    tableau, `chapardeur` prod true « rallumé le 16/12/2026 » (§ 13 et § 15) ; `delai_fiche_secondes`
    inchangé ; exception de D7 (étape 11) ; annexe : une ligne pour les décisions du chantier. Guide du MJ,
    « La projection ».
11. **Indices au tableau** (`GLProjectionIndices`) : surface tableau, projection pilotée, pendant la fouille
    ou la sonde armée de l'équipe active, hors question : « Les indices de {équipe} », la liste
    `indicesQuiDorment` (même source, même ordre que la tablette), 0,9 em, coupée en fondu. Elle part dès que
    le plateau se désarme, qu'une question s'ouvre, que la main ou la phase change. En 4:3, elle prend la
    bande basse. Surface tablette : jamais (e2e et test d'écran).

## Étapes écartées

Aucune.

## Choix faits sans demander

- **Carte du camp d'office** : au camp, la carte s'ouvre seule (le monde en titre, `titreDeProjection`, la
  page du jour, « Ce qui change »), « Voir le plateau » y revient, le bouton au nom du monde la rouvre.
  Avant, « Ce qui change » était toujours visible au pied ; le laisser derrière un bouton l'aurait caché.
- **Outils** : l'interrupteur n'existe que sur le poste du prof (inchangé) ; « Activer le son » et le bouton
  de la carte restent sur tout poste, en petit, sinon un poste en lecture seule ne pourrait plus lancer la
  musique ni rouvrir la page du jour. La colonne reste montée sur la carte (son seul étage d'outils, en bas à
  gauche) : la musique ne s'interrompt pas quand la carte s'ouvre.
- **Bande d'Olu en pilotée** (`gl-projection--pilote`, interrupteur allumé) : elle garde 4,8 em (5 em en 4:3)
  pour « Qui l'a trouvée ? » sous la bulle ; le plateau est un peu plus petit en pilotée. L'état ne change
  qu'avec l'interrupteur, jamais pendant le tour.
- **4:3** : les équipes sur une ligne chacune, sans mascotte (le bord à la couleur de l'équipe reste) ;
  l'étage élastique au milieu, la Lumière et le carnet dessous ; les outils sous les équipes ; la commande à
  droite (14 em). Bande basse de 7,6 em : le plateau fait 86 % de la largeur en lecture seule, un peu moins
  en pilotée, pas 100 %.
- **« Pages à faire tenir »** n'a l'étage élastique qu'après le jet de l'équipe active (les cases à venir
  passent avant, selon la fiche) ; avant, la lecture d'une page reste possible au tour suivant de la main.
- **Bêtise du jour pendant une fouille ou une lecture au tableau** : cachée (`DEC-107`), les autres lignes
  d'Olu restent dites (`olu-pf-chercher`, « lisez un indice… », reste juste).
- **Clôture** : comme sur la tablette (`ligneErreurDuJour`), la correction n'est plus montrée sur le plateau
  à la clôture (avant : « la correction seule »).
- **Question hors case** : une nouvelle fouille de l'équipe referme sa question de zone, une autre page lue
  remplace sa lecture (états qui finissent plus tôt, jamais plus tard). Une carte neutre par équipe.
- **Jetons** : `revelee` se dessine comme une page qui dort (pointillé), `reparee` comme une trouvée (vert).
- **e2e** : la nouvelle spec sert une peinture de substitution au format des plateaux (1376 × 768) ; le
  repli commun des e2e (`gl-plateau.fixture.js`) est en 16:10.
- `tests/content/gl-mots-du-voyage.test.js` : « Voir le plateau » (texte d'avant ce chantier) passe en liste
  blanche, la détection le voit depuis que son `onClick` n'a plus de `=>` (voir « À relire par Oliv »).

## Contrats de test changés

- `gl-projection-tour` : « Tour {n} · {phase} » (était « Tour {n} — {phase} · le voile est à la case {n} ») ;
  `gl-projection-voile` (nouveau) : « voile : case {n} ».
- Plus de `h1` (titre du monde) ; plus de `gl-projection-faits` pendant le tour ; plus de
  `gl-projection-olu`, `gl-projection-olu-phrase`, `gl-projection-olu-correction`, `OLU_ERREUR_APPEL`
  (la bêtise : `gl-olu-betise-texte`, `gl-olu-betise-trouvee` dans `gl-projection-olu-bulle`, sous
  `gl-projection-sous`) ; `gl-projection-olu-designer` sous la bulle.
- Plus de `gl-projection-ordre` ni `gl-projection-arrivee` ; `gl-projection-ensuite` (nouveau).
- Carnet : `gl-projection-jetons` / `gl-projection-jeton` (nom accessible `role="img"` = `pageEtatLigne`) ;
  les tuiles `.gl-projection__page` seulement au camp.
- `gl-projection-elastique` (`data-sorte` : `indices`, `cases`, `pages`), `gl-projection-indices`,
  `gl-projection-indice`, `gl-projection-question-neutre` (`data-kind`), `gl-projection-sous`,
  `gl-projection-outils`, `gl-projection-camp`, `gl-projection-carte-repos`.
- Plus de classe `gl-projection--olu` ni `gl-projection--pilotee` ; `gl-projection--pilote` (nouvelle).
- Sur la carte, la colonne porte `data-testid="gl-projection-outils-carte"` (plus `gl-projection-cote`).
- `GLProjectionEquipeActive` : action et sablier seulement. `casesAVenirUtiles`, `equipeEnsuite`,
  `questionsHorsCaseEnProjection` (nouveaux, `glProjectionColonne.js`).
- e2e mis à jour : `gl-tenir-projection.spec.js`, `gl-tenir-erreur-olu.spec.js`,
  `gl-tenir-projection-pilotee.spec.js` (une ligne), `gl-tenir-ecrans-relus.spec.js` (« · ») ; nouveau :
  `gl-tenir-projection-plateau.spec.js`.

## Migrations

Aucune.

## Banc

Régime **fumée** (le lot ne touche pas au moteur), une passe à la fin, base `foretmap_projection_4_sim`, graine 14,
lancée seule (pas pendant `npm test`).

- `ensemble-unifie` : 10/10 exécutions terminées (`ok`), 0 réponse 5xx, 0 fuite de bourse.
- `multi-appareils` : 5/5 terminées, 0 réponse 5xx, 0 fuite de bourse.
- Attendus manqués **identiques au départ** (`ETAT.md`) : moyenne P1 et P2 (voile, carnet, partGnomes), P3
  (voile), P4 (voile, partGnomes, doublePlafond) ; difficulté P1 (aucun), P2 et P3 (voile, partGnomes), P4
  (voile, partGnomes, doublePlafond) ; multi-appareils P1 (voile, partGnomes : un de moins qu'au départ).
- Mots du corpus en mode `souple` : 200 par exécution (« corbeau » d'une page de Sélène servie par une fiche),
  comme au départ.

**Banc vert**, aucune alerte.

## Vérifications

- `npm run lint` (0 erreur), `npm run format:check` : verts.
- `npm run test:ui` : 963 fichiers, 8 160 tests, verts.
- `npm test` : 7 825 réussis, 10 échecs, tous hors G&L (tâches, référents, relais média, polices) ; au
  départ, 7 échecs du même genre (stats, tâches, relais média). Rejoués seuls, les tests de référents
  passent, sur la branche comme sur l'intégration : instables sous la base partagée, hors de mon chemin.
- `npm run test:content` : 314 réussis.
- `npm run build` (production) et `npm run check:bundle` : verts. **CSS de `gl.html` : 223,8 Ko avant,
  223,8 Ko après** (tout le style du lot est dans `gl-tenir.css` / `gl-table.css`). JS de ForêtMap inchangé
  (510,9 Ko).
- e2e (sous le verrou) : `gl-tenir-projection-plateau`, `gl-tenir-projection`, `gl-tenir-projection-pilotee`
  (2), `gl-tenir-erreur-olu` (2), `gl-tenir-ecrans-relus`, `gl-flou-question` (3) : 11 verts.
- Relecture : je n'ai pas d'outil pour lancer un sous-agent ; j'ai appliqué la grille de
  `.claude/agents/gl-relecteur-garde-fous.md` à mon diff. Rien de bloquant : aucun mot de la liste dans les
  textes nouveaux (tests `findForbiddenString` sur la vue, les cartes neutres, la carte de clôture) ; « vous »
  partout sur la projection ; aucune bourse, aucun nom d'élève ; les indices seulement en surface tableau
  pilotée (exception `DEC-148`) ; toute attente a sa sortie (pause d'Olu : dés bornés, question bornée à
  15 min, surcouche fermée ; flou hors case : 15 min ; liste d'indices : fin de fouille). Pas de contenu
  scientifique changé : pas de relecture science.

## Pour les règles

Fait dans ce lot (étape 10). Deux phrases hors de « La projection » touchées parce qu'elles devenaient
fausses : § 0 (`DEC-117`, le titre quitte le bandeau) et la fin de la carte du moment (`DEC-107`).

## À relire par Oliv

- « Les indices de {équipe} » (titre donné par la fiche, étape 11) : ce n'est pas dans `sources/textes.md`.
- « Voir le plateau » (bouton de la carte de clôture, texte du lot `projection-3`) contient « plateau », mot
  refusé à l'écran d'un élève : proposition « Revoir le chemin ».
- À 1280 px de large, « Lumière de la caravane » se coupe parfois en « Lumière de la carav… » quand le
  compte est long (« 0 / 100 ») ; proposition, si cela gêne : « Lumière » seul dans la colonne.

## À faire par Oliv après la vague

Rien à poser en prod. À regarder sur le vrai vidéoprojecteur : la résolution exacte (non relevée,
`DEC-143`) ; le lot est vérifié en 1024 × 768, 1280 × 800, 1280 × 720 et 1920 × 1080.

## Ce que les lots suivants doivent savoir

- **`case-1`** (carte de la case) : la phrase d'arrivée n'est plus affichée (`phraseDArrivee` reste dans
  `glProjectionColonne.js`, testée, sans appelant). Pour accrocher une carte au plateau : la cellule du
  plateau a une taille connue en CSS (`--gl-pj-plateau-w`, `--gl-pj-plateau-h`, en haut de sa zone,
  centrée) ; une surcouche qui couvre plateau et bande d'Olu peut reprendre `.gl-projection__surcouche`
  (position absolue, `--gl-pj-surcouche-*`). La racine est `position: relative`.
- Un style de la projection va dans `gl-tenir.css` (section « Projection, mode tableau — le plateau
  d'abord ») ; les variables `--gl-pj-*` sont redéfinies dans la requête 4:3.
- La colonne n'a plus de place libre à 1280 × 720 en pilotée (commande, quatre équipes, carnet, outils) :
  un étage de plus doit prendre l'étage élastique, pas s'y ajouter. Le test e2e mesure
  `scrollHeight <= clientHeight` aux quatre tailles.
- `GLProjectionOlu` prend `round`, `plateau`, `reflexion`, `designer` ; le hook a `phaseDAbord` et `enPause`.
- `gl-tenir-projection-plateau.spec.js` écrit ses captures dans `docs/captures/gl-projection/projection-4/`
  à chaque passage : à restaurer après les e2e comme les autres dossiers.
