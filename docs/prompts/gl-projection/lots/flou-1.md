# Lot `flou-1` — Le même flou derrière toutes les questions (tablette, validation)

Couloir `ecrans` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort moyen.
Décision : `DEC-141` (« Quand une question hors plateau est posée, il faut le même floutage d'arrière plan que sur le
plateau »). Audit : `sources/audit.md`, § 10.2 (maquette `Question_de_validation_flou.jpg`).

## Constat (code lu sur `1a8922c`)

- Le flou de référence : `blur(14px) saturate(0.3) brightness(0.75)`, posé sur le plateau pendant une question
  (`.gl-tenir-ecran__plateau.is-question-ouverte`, `src/gl/styles/gl-tenir.css` vers la ligne 2531 ;
  `.gl-projection__board.is-question-ouverte`, vers la ligne 1772).
- Tablette d'équipe : le plateau ne se floute que pour une question de case ou de zone (`GLTenirEcranEquipe.jsx`,
  `questionOuverte = moment.etat === 'question' || …`, vers la ligne 413). Pendant la lecture d'une page et sa question
  (`lectureOuverte`, vers la ligne 417), il reste net.
- Questions de validation (fiche d'espèce, page de biome, page, mot du glossaire ; `LearningQuizPopover`, partagé avec
  ForêtMap, `src/shared/styles/learning-gating.css`) : fond `--learning-gating-overlay-bg` (en G&L
  `rgba(15, 23, 42, 0.55)`, `src/gl/styles/gl-theme.css` ligne 96) et `backdrop-filter: blur(4px)` : le titre et la
  photo de la fiche se lisent encore derrière la question.

## Étapes

1. **Un jeton** dans `gl-theme.css` : `--gl-flou-question: blur(14px) saturate(0.3) brightness(0.75)`. Les deux
   règles de plateau ci-dessus l'utilisent (`filter: var(--gl-flou-question)`) ; la règle de la projection est dans un
   autre couloir : modification d'une ligne, dite dans ton rapport.
2. **Tablette, lecture** : le plateau prend `is-question-ouverte` aussi quand une page est ouverte avec sa question de
   lecture (`chasse.page` avec une question servie). Le tiroir « carnet » ouvert sans question : inchangé (rien à
   cacher). Vérifie que le toucher du plateau reste coupé pendant ce flou (`pointer-events: none`, déjà dans la
   règle).
3. **Questions de validation, en G&L seulement** : sous la racine de l'application G&L (le sélecteur qui porte déjà
   `--learning-gating-overlay-bg`), `.fm-quiz-popover` prend `background: rgba(1, 58, 64, 0.25)` et
   `backdrop-filter: var(--gl-flou-question)` (`-webkit-` aussi). **ForêtMap ne change pas** : n'édite pas
   `src/shared/styles/learning-gating.css` ; teste les deux côtés (`REGLES_COMMUNES.md`, isolement).
4. La question de case du plateau d'un élève (`.gl-qcm-popover-overlay`, fond à 94 % et `blur(16px) saturate(0.4)`)
   ne change pas.

## Tests

Test d'écran de la tablette : plateau flouté pendant une question de lecture, net sans question. Test de style (ou
e2e) : en G&L, la fenêtre de validation porte le jeton ; en ForêtMap, le fond partagé est inchangé. Captures avant /
après : tablette 1024 × 768 (lecture d'une page), fiche d'espèce et sa question de validation (tablette et téléphone
390 × 844).

## Fichiers

Peut toucher : `src/gl/styles/gl-theme.css`, `src/gl/styles/gl-tenir.css` (les deux règles `is-question-ouverte`),
`src/gl/components/tenir/GLTenirEcranEquipe.jsx` (la condition du flou), leurs tests, `docs/captures/gl-projection/
flou-1/`, ton rapport.

## Vérifications

`npm run test:ui`, `npm test`, `npm run build`, `npm run check:bundle`, e2e G&L de la tablette et des fiches (sous le
verrou), e2e ForêtMap qui ouvrent une question de validation, banc fumée.

## À poser en prod

Rien.

## Ajout du 16/12 (audit élargi, B8)

**Focus clavier de la veillée** : `src/gl/styles/gl-veillee.css` n'a aucune règle `:focus-visible` (40 dans
`gl-theme.css`). Parcours la veillée au clavier (Tab) ; si un bouton ou une tuile n'a pas d'anneau visible, ajoute dans
`gl-veillee.css` un `:focus-visible` qui reprend le jeton d'anneau du thème (même couleur, même épaisseur). Rien d'autre
ne change ; capture avant / après d'un élément sous le focus.
