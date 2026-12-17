# Lot `css-1` — Alléger le CSS de l'écran de connexion G&L

Couloir `build` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort moyen.
Décisions : `DEC-146`, `DEC-153` (accroche) (Oliv, 16/12, 14 h 52, à la voix : « option un pour le CSS, je suis d'accord » : alléger plutôt
que relever le plafond).

## Constat (mesuré par Claude le 16/12 sur `1a8922c`, build de production local)

- `npm run check:bundle` échoue sur `main` : `gl.html`, CSS **313 Ko** pour un plafond de **304 Ko**
  (`scripts/check-bundle-budget.js`, `BUNDLE_BUDGETS['gl.html'].cssKb`). Le dépassement vient de la vague 3 du chantier
  « recette » (PR #879, fusionnée rouge).
- Le gros du poids : `assets/gl-*.css`, 273,5 Ko, fait des feuilles importées **statiquement** par `src/gl/main.jsx`.
  Deux d'entre elles ne servent qu'une fois connecté ou entré par le lien de classe : `./styles/gl-tenir.css`
  (108 Ko de source) et `./styles/gl-table.css` (35 Ko de source). L'écran de connexion n'en a pas besoin.
- Le reste de l'application est déjà chargé à la demande depuis `src/gl/AppGL.jsx` :
  `loadGlConnectedApp = () => import('./components/app/GLAppShell.jsx')` et
  `loadGlClassLinkEntry = () => import('./components/tenir/GLClassLinkEntry.jsx')`. La projection et la démonstration
  invitée (`GLGuestDemoBoard`) passent par `GLAppShell`.
- **Essai fait** : les deux `import` retirés de `main.jsx` et placés en tête de `GLAppShell.jsx` et de
  `GLClassLinkEntry.jsx` → CSS de l'écran de connexion **221,1 Ko** (−92 Ko), JS inchangé (358,3 Ko). L'essai n'a pas
  été poussé ; captures et tests non faits.

## Étapes

1. **Déplacer les deux feuilles.** Retire de `src/gl/main.jsx` les lignes `import './styles/gl-tenir.css';` et
   `import './styles/gl-table.css';` (et le commentaire de la seconde). Ajoute-les, **dans le même ordre**
   (`gl-tenir.css` puis `gl-table.css`), en tête de `src/gl/components/app/GLAppShell.jsx` et de
   `src/gl/components/tenir/GLClassLinkEntry.jsx`, avec une ligne de commentaire : « chargées avec l'application, pas à
   l'écran de connexion (`DEC-146`) ». Vite ne charge chaque feuille qu'une fois.
2. **Vérifier que rien d'affiché avant la connexion n'en dépend.** `grep` des classes `gl-tenir`, `gl-table`,
   `gl-projection`, `gl-jeton`, `gl-plaque` dans ce que `main.jsx` et `AppGL.jsx` chargent statiquement (écran de
   connexion, choix du lien de classe avant l'import, page de confidentialité, vitrine des parents si elle est hors du
   shell). Si une classe y sert, déplace **cette règle seule** dans `gl-theme.css` ou `gl-base.css`, sans rien changer
   d'autre, et dis-le dans ton rapport.
3. **Ordre de la cascade.** Les deux feuilles arrivent maintenant après `gl-theme.css` et les feuilles partagées, comme
   avant ; mais une feuille d'un chunk chargé plus tôt (aucune aujourd'hui) passerait devant. Compare les captures
   avant / après (étape 5) : une différence visible est un échec du lot, pas un réglage à faire.
4. **Le cliquet.** Mesure par `npm run build && node scripts/check-bundle-budget.js --report` (build de production,
   jamais `NODE_ENV=test`). Abaisse `BUNDLE_BUDGETS['gl.html'].cssKb` à la mesure + 5 Ko au plus (≈ 226), avec en
   commentaire la date, la mesure et `DEC-146`. Ne touche pas aux autres plafonds.
5. **Captures** (`docs/captures/gl-projection/css-1/`, avant / après, 1280 × 800 puis 1920 × 1080) : écran de
   connexion G&L ; écran de l'équipe sur le lien de classe (tablette, plateau, Olu) ; projection en lecture seule ;
   console du prof ; « Mon sac ». Toutes identiques avant / après.
6. **Garde-fou.** Un test qui lit `src/gl/main.jsx` et échoue s'il y retrouve `gl-tenir.css` ou `gl-table.css`
   (dans `tests/login-entry-lazy.test.js`, à côté de ses gardes du JS, ou un test voisin).

7. **Accroche de connexion** (`DEC-153`, même écran) : `GL_AUTH_BASELINE` (`src/gl/constants/authCover.js:35`),
   « De l'équateur au pôle, réécris le monde vivant avant qu'il ne s'efface. » → « De l'équateur au pôle, découvre ce
   qui fait tenir le monde vivant. » (choix d'Oliv, 16/12). Mets à jour le commentaire voisin (ligne 29, `DEC-112`) et
   tout test qui lit l'ancienne phrase (contrat changé, dis-le).
8. **Un accent** : `src/gl/components/GLProfileEditor.jsx:76`, « Mise a jour impossible » → « Mise à jour impossible. ».

## Pour les autres lots

Un style nouveau de la projection, du voile, de la carte de la case ou du flou va dans `gl-tenir.css`, `gl-table.css`
ou une feuille importée par un composant chargé à la demande, **jamais** dans une feuille importée par `main.jsx`. Si
un lot fusionne avant `css-1`, il fait de même : `css-1` emportera ses règles avec la feuille.

## Ce qui ne change pas

Aucun style, aucune couleur, aucun comportement. ForêtMap (`index.vite.html`) n'est pas touché. Le JS de l'écran de
connexion ne bouge pas.

## Fini quand

`npm run check:bundle` passe ; plafond CSS de `gl.html` abaissé ; captures identiques ; garde-fou vert ; banc de fumée
vert ; `npm run test:ui` et `npm test` verts. Rapport : mesures avant / après, plafond posé, règle déplacée s'il y en a
une.
