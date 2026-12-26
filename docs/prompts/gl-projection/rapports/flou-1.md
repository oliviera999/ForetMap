# Rapport du lot `flou-1` — Le même flou derrière toutes les questions (tablette, validation)

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite`.

## Commits

- `8b0fb603a` feat(gl): le même flou derrière toutes les questions (lot flou-1, DEC-141) — étapes 1 à 4
- `247fa132e` fix(gl): anneau de focus du thème dans la veillée (lot flou-1, audit B8) — ajout du 16/12
- deux fusions de `origin/claude/gl-projection-integration` (lots `cases-textes`, puis `olu-1` et `voile-1`),
  sans conflit
- (dernier) chore(gl): rapport du lot flou-1

## Étapes livrées

1. **Jeton** `--gl-flou-question: blur(14px) saturate(0.3) brightness(0.75)` dans `gl-theme.css`, sous
   `body.gl-body` (le sélecteur qui porte `--learning-gating-overlay-bg`). Les deux règles de plateau de
   `gl-tenir.css` l'utilisent : `.gl-tenir-ecran__plateau.is-question-ouverte` et
   `.gl-projection__board.is-question-ouverte`. **Couloir de la projection** : une ligne changée dans cette dernière
   règle (`filter: var(--gl-flou-question)`), rien d'autre.
2. **Tablette, lecture** (`GLTenirEcranEquipe.jsx`) : le plateau prend `is-question-ouverte` (et `aria-hidden`) quand
   le tiroir est ouvert sur le carnet **et** qu'une page y est ouverte avec sa question de lecture servie
   (`chasse.page.peutTenir && chasse.page.question`, la même condition que celle qui affiche la carte « Tenir la
   page » dans `GLCarnetClasseView`). Le carnet ouvert sans page, ou une page sans question (déjà tenue) : plateau
   net. Le toucher du plateau reste coupé pendant le flou (`pointer-events: none`, déjà dans la règle ; vérifié en
   e2e). Sortie : fermer la page ou le tiroir (boutons hors du plateau) ; le flou tombe avec la question.
3. **Questions de validation, G&L seulement** : `body.gl-body .fm-quiz-popover` prend
   `background: rgba(1, 58, 64, 0.25)` et `backdrop-filter` / `-webkit-backdrop-filter: var(--gl-flou-question)`
   (`gl-theme.css`). `src/shared/styles/learning-gating.css` n'est pas touché : ForêtMap garde son fond et son
   `blur(4px)`.
4. `.gl-qcm-popover-overlay` (question de case d'un élève) : inchangé.

**Ajout B8 (veillée au clavier)** : parcours Tab réel (Playwright, tablette 1024 × 768, « Le défi du soir » puis
« Le bon rôle ») : « Commencer », « Un indice », « Retour aux défis » avaient déjà l'anneau du thème (`.gl-btn`) ;
« Autres défis » (`summary`), les tuiles (`.gl-veillee-tuile__bouton`) et les colonnes
(`.gl-veillee-colonne__cible`) n'avaient que l'anneau du navigateur (`auto 1px`, quasi invisible sur une tuile, cf.
capture avant). Règle ajoutée dans `gl-veillee.css` : `outline: 2px solid var(--gl-border-focus); outline-offset:
2px` (copie exacte de `.gl-btn:focus-visible`), aussi pour `.gl-trame-fleche__retirer` et les choix de
`.gl-trame-reparer__choix` (pas d'anneau propre non plus). Les cartes de Retisser et les boutons de prédiction ont
déjà leur anneau (`gl-tenir.css`) : non touchés.

## Étapes écartées

Aucune.

## Choix faits sans demander

- Condition du flou de lecture : je demande aussi que le tiroir soit ouvert sur le carnet (là seulement la question
  de lecture s'affiche sur l'écran d'équipe), pour qu'une `chasse.page` restée en mémoire derrière un tiroir fermé ne
  laisse jamais un plateau flouté et intouchable sans question visible.
- Le plateau sort aussi de l'arbre d'accessibilité pendant la question de lecture (`aria-hidden`), comme pour une
  question de case (décision 27).
- Le flou de lecture vaut aussi dans le bloc « Équipe active » de la console au tableau (même composant) : c'est le
  sens de DEC-141 (« le même floutage derrière toute question ») ; l'e2e `gl-tenir-tableau` (lecture au tableau)
  passe.
- Captures de la fiche : la fenêtre de validation est ouverte par « J'ai lu » sur une fiche sans question de
  contrôle servie (écran « Confirmer ») ; c'est la même coque `.fm-quiz-popover` que la question de validation.

## Contrats de test changés

- `tests/gl-question-reponse-cachee-css.test.js` : le plateau de l'écran d'équipe doit porter
  `filter: var(--gl-flou-question)` (au lieu d'un `blur(` écrit en dur). Trois tests ajoutés : le jeton et les deux
  plateaux ; la fenêtre de validation G&L (fond et flou) ; la feuille partagée ForêtMap inchangée (`blur(4px)`,
  `--learning-gating-overlay-bg`, aucun jeton G&L dans `src/index.css`).
- `tests-ui/gl/GLTenirEcranEquipe.test.jsx` : nouveau test « lecture d'une page : plateau flouté pendant sa
  question, net sans question » (`gl-tenir-plateau`, classe `is-question-ouverte`, `aria-hidden`).
- `tests/gl-veillee-focus-css.test.js` (nouveau) : l'anneau de la veillée égale celui de `.gl-btn:focus-visible`.
- `e2e/gl-flou-question.spec.js` (nouveau) : tablette (flou calculé `blur(14px) saturate(0.3) brightness(0.75)`,
  `pointer-events: none`), fiche d'espèce tablette et téléphone (`backdrop-filter` et fond calculés). Variables
  `GL_FLOU_SUFFIXE` / `GL_FLOU_CAPTURES` pour nommer les captures.

## Migrations

Aucune.

## Banc

Régime **fumée**, après la dernière fusion de l'intégration (voile-1) (`ensemble-unifie` et `multi-appareils`, 5 exécutions, graine 14) :
**vert**. 15/15 exécutions terminées, 0 réponse 5xx, 0 bourse d'une autre équipe servie, aucune violation. Attendus
manqués : `equipesSousVoile`, `carnetComplet` (P1, P2 moyenne), `partGnomes`, `doublePlafond` (P4) — ceux des mesures
de départ ; aucun en plus. Les 200 « mots interdits » par exécution du corpus servi (« corbeau » des pages de
Sélène, mode `souple`) sont ceux du départ (`ETAT.md`). Même verdict aux deux passes précédentes (avant toute fusion, puis après `cases-textes`).

Budget de l'écran de connexion G&L (`npm run check:bundle`, build de production) : CSS de `gl.html` **313 Ko avant,
313,2 Ko après** (313 Ko arrondis après la fusion de `voile-1`) (+0,2 Ko : le jeton et la règle `.fm-quiz-popover`, dans `gl-theme.css` comme la fiche le demande ;
la fenêtre de validation s'ouvre depuis des écrans — fiches, glossaire, récit — qui ne chargent pas `gl-tenir.css`
une fois le lot `css-1` passé). Le dépassement de départ (plafond 304 Ko) reste celui que `css-1` répare.

## Vérifications

- `npm run lint`, `npm run format:check` : verts.
- `npm run test:ui` : 963 fichiers, tous verts (8 146 tests après la dernière fusion).
- `npm test` : toutes les suites G&L vertes. Échouent, hors du lot (aucun fichier serveur dans le diff) :
  `tests/remote-media.test.js` (relais média, polices : téléchargement réseau), trois tests de `tests/api.test.js`
  (statistiques élève, journal de tâche : ForêtMap) et, sur une base de test qui a servi plusieurs passes, les tests
  de listes de tâches (`student-referents-visibility`, `tasks-group-visibility`, `audit-fm-lot5-visibilite`,
  `security-access-controls`, `mcp-domain-tasks` : la tâche créée sort de la page limitée). Ces derniers passent sur
  une base de test recréée.
- `npm run test:content` : vert (324 tests, 0 échec).
- `npm run build` (production) et `npm run check:runtime` : verts.
- e2e (sous le verrou, 15/15) : `gl-flou-question`, `gl-tenir-tablettes`, `gl-tenir-tableau`,
  `gl-carnet-nature-mots`, `gl-histoire` (question de validation G&L), `gl-tenir-defis-trame` (veillée),
  `plants-biodiversity` et `pedago-glossary` (ForêtMap). Aucun e2e ForêtMap n'ouvre la fenêtre de contrôle de
  compréhension : le côté ForêtMap est gardé par le test CSS (feuille partagée inchangée).
- Relecture : pas d'outil de sous-agent dans cette session ; grille de `.claude/agents/gl-relecteur-garde-fous.md`
  appliquée à la main sur le diff : aucun texte visible d'un élève ajouté ou changé (CSS, une condition JSX, tests).
  Les chaînes des tests (« Qui vit dans la mare ? », « Okapi du flou ») ne sont jamais servies. Aucun état d'attente
  nouveau sans sortie. Pas de contenu scientifique : `gl-relecteur-science` sans objet.

## Captures

`docs/captures/gl-projection/flou-1/` :

- `tablette-lecture-page-{avant,apres}-1024x768.png` — page ouverte et sa question « Tenir la page » ;
- `fiche-validation-{avant,apres}-tablette-1024x768.png`, `fiche-validation-{avant,apres}-telephone-390x844.png`
  — la fenêtre de validation devant la fiche d'espèce (avant : titre et nom latin lisibles derrière) ;
- `veillee-focus-commencer-{avant,apres}-1024x768.png` (inchangé : déjà l'anneau du thème),
  `veillee-focus-tuile-{avant,apres}-1024x768.png` (la tuile « Baobab africain » / « Acacia parasol » sous le focus).

## Pour les règles

Rien.

## À relire par Oliv

Aucun texte nouveau ni changé.

## À faire par Oliv après la vague

Rien (aucun réglage, aucun catalogue). À poser en prod : rien.

## Ce que les lots suivants doivent savoir

- Le flou d'une question est désormais un jeton : `var(--gl-flou-question)` (`gl-theme.css`, `body.gl-body`). Tout
  nouveau flou derrière une question doit le reprendre, jamais réécrire la valeur (garde dans
  `tests/gl-question-reponse-cachee-css.test.js`).
- Lot `css-1` : la règle `body.gl-body .fm-quiz-popover` doit rester dans une feuille chargée partout où une fenêtre
  de validation peut s'ouvrir (fiche, glossaire, récit, tutoriels), donc pas dans `gl-tenir.css` / `gl-table.css`.
- Lot projection : la règle `.gl-projection__board.is-question-ouverte` lit le jeton ; ne pas revenir à la valeur en
  dur.
- Le répertoire temporaire de session (scratchpad) est partagé entre les sessions de lot de la même machine : nommer
  ses journaux par lot pour ne pas lire ceux d'une autre session.
