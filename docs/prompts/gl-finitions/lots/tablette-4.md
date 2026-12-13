# Lot `tablette-4` — Olu avant la relecture, la barre du haut, « camarade »

Couloir `ecrans` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort moyen.
Décision : `DEC-124`.

Trois retouches laissées « à trancher » par le chantier précédent ; chacune est petite et indépendante (un commit
chacune).

## 1. La bulle d'Olu passe avant la liste à relire

**Constat** (rapport `docs/prompts/gl-interface/rapports/tablette-2.md`, « À trancher ») : hors du tour, la carte du
moment de la tablette d'équipe montre « En attendant, relisez vos indices. » et la liste des indices
(`src/gl/components/tenir/GLTenirMoment.jsx`, section `data-testid="gl-tenir-relire"`, vers la ligne 571) **avant**
la bulle d'Olu (`<GLOluBulle …>`, vers la ligne 588). Une liste longue pousse la bulle sous le pli.

**Changement** : la bulle d'Olu vient juste après la carte du moment (`gl-tenir-moment__carte`) et avant la section
`gl-tenir-relire` ; les bannières d'erreur restent où elles sont par rapport à la bulle. Rien d'autre ne bouge (la
règle `DEC-107` qui tait la bêtise du jour pendant une question, une fouille ou une lecture reste vraie).

**Test** : `tests-ui/gl/GLTenirMoment.test.jsx` : hors du tour, avec des indices à relire, le nœud
`gl-tenir-relire` suit la bulle d'Olu dans l'ordre du document (`compareDocumentPosition`). Capture
`docs/captures/gl-finitions/tablette-4/relire-1280x800.png` (même parcours que la capture « relire » du lot
`tablette-2`).

## 2. La barre du haut ne coupe jamais un onglet

**Constat** (rapport `docs/prompts/gl-interface/rapports/compte-4.md`, « Points à trancher ») : sur les captures du
Marché, avec un pseudo long, la barre du haut coupe l'onglet « La caravane » (`src/gl/components/GLTopBar.jsx`,
`nav.gl-tabs`, et ses styles).

**Changement** : c'est le pseudo (et lui seul) qui se raccourcit, avec des points de suspension, son nom complet
restant lisible au survol et par un lecteur d'écran (`title` ou `aria-label`) ; aucun libellé d'onglet ne se coupe ni
ne passe à la ligne, à 1024 × 768, 1280 × 800 et 390 × 844.

**Test** : un e2e court (`e2e/gl-topbar-pseudo-long.spec.js`) ou un cas dans un e2e existant de la barre : compte
d'élève au pseudo de 32 caractères, chaque onglet visible a `scrollWidth <= clientWidth` aux trois tailles. Captures
`docs/captures/gl-finitions/tablette-4/topbar-pseudo-long-<taille>.png`.

## 3. « Aucun autre camarade »

**Constat** : `src/gl/components/GLMarketView.jsx` (vers la ligne 88) affiche « Aucun autre joueur actif dans la
caravane. » ; le test des mots du voyage le tolère par une exception (`tests/content/gl-mots-du-voyage.test.js`, vers
la ligne 334, `'Aucun autre joueur actif'`).

**Changement**, mot pour mot : « Aucun autre camarade actif dans la caravane. » ; retire l'exception du test.

## Fichiers

Peut toucher : `src/gl/components/tenir/GLTenirMoment.jsx`, `src/gl/components/GLTopBar.jsx`,
`src/gl/components/GLMarketView.jsx`, leurs feuilles de style G&L (`src/gl/styles/*.css`, le minimum),
`tests-ui/gl/GLTenirMoment.test.jsx`, `tests-ui/gl/GLTopBar.test.jsx`, `tests/content/gl-mots-du-voyage.test.js`,
l'e2e de l'étape 2, `docs/captures/gl-finitions/tablette-4/`. Une phrase de `docs/reference/gl/` qui deviendrait
fausse.

## Vérifications

`npm run test:ui` (fichiers `GLTenirMoment`, `GLTopBar`, `GLMarketViewOffre`), `npm run test:content`, `npm run build`,
e2e G&L sous le verrou (`gl-tenir-*`, `gl-market.spec.js`, et celui de l'étape 2), banc fumée, relecture
`gl-relecteur-garde-fous` sur le diff des textes.

## À poser en prod

Rien.
