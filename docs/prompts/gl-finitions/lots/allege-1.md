# Lot `allege-1` — L'écran de connexion G&L allégé, un plafond de poids

Couloir `ecrans` · vague 2 · attend : `tablette-4` · banc : fumée · migration : — · Opus, effort élevé.
Décision : `DEC-125`.

## Constat (13/12, build de production de `main` = `5340789`)

Mesuré avec `collectStaticClosure` de `scripts/check-bundle-budget.js` sur le manifeste Vite :

| Entrée | JS décodé avant le premier écran | CSS | Plafond |
| --- | --- | --- | --- |
| `index.vite.html` (ForêtMap) | 510,2 Ko, 12 fichiers | 358,6 Ko | 511 / 360 Ko (cliquet, lot K du 21/11) |
| `gl.html` (G&L) | **1 415,6 Ko, 52 fichiers** | 308,8 Ko | **aucun** |

Les plus gros fichiers de la fermeture statique de `gl.html` : le paquet principal `gl-*.js` (554 Ko),
`react-vendor` (206 Ko), `spriteCutCatalogEntry` (102 Ko), `markdown` (77 Ko), `useGuidedTour` (46 Ko), `socket-io`
(41 Ko), `icons` (40,5 Ko), `FoodWebGraph` (37 Ko), `useDialogA11y` (36 Ko), `MapActionButton` (27 Ko),
`AppDialogsProvider` (24 Ko), `ImageLightboxProvider` (24 Ko), `GLFeuilletIllustration` (22 Ko),
`PrivacyNoticePage` (20 Ko). Chaque tablette et chaque téléphone les télécharge au premier chargement, puis **après
chaque déploiement** (noms de fichiers hachés), sur le Wi-Fi du lycée. `src/gl/AppGL.jsx` charge déjà à la demande les
vues d'administration, le journal, « Mon sac »… mais le reste du shell connecté, le temps réel, le Markdown et le
réseau trophique entrent avant l'écran de connexion.

ForêtMap a fait le même travail au lot K (audit UI/UX du 19/11, `tests/login-entry-lazy.test.js`, cliquet de
`scripts/check-bundle-budget.js`) : reprends sa méthode, en la citant.

## Étapes

1. **Mesure de départ** : `npm run build`, puis la fermeture de `gl.html` (JS, CSS, nombre de fichiers, les quinze
   plus gros, et pour chacun le module source qui l'importe statiquement depuis `src/gl/main.jsx`). Dans ton
   rapport.
2. **Charger à la demande** ce qui ne sert pas à l'écran de connexion G&L (connexion, code de classe, choix
   d'équipe, intro, quatrième de couverture) : le shell connecté d'`AppGL`, `socket.io-client`, le Markdown et
   DOMPurify, le réseau trophique, le catalogue de découpe des sprites, la visite guidée, la visionneuse d'images, la
   page de confidentialité. Même piège qu'au lot K : une fonction utilitaire exportée par le fichier d'un composant
   et importée par un hook ramène tout le composant ; déplace-la dans un module utilitaire.
3. **Aucun état d'attente sans sortie** : pendant le chargement d'un morceau, l'écran garde le fond de la table et
   un repli sobre déjà utilisé dans `AppGL` (`Suspense`) ; si le chargement échoue (réseau coupé), l'écran le dit et
   propose de réessayer. S'il n'existe pas de texte pour cela dans `src/gl`, utilise mot pour mot : « Le jeu n'a pas
   pu s'ouvrir. Vérifiez le réseau, puis touchez « Réessayer ». » et le bouton « Réessayer » (l'écran peut être celui
   d'une tablette d'équipe : « vous »).
4. **Garde-fou** `tests/gl-login-entry-lazy.test.js`, sur le modèle de `tests/login-entry-lazy.test.js` : suit les
   imports statiques depuis `src/gl/main.jsx` et refuse les paquets et modules de l'étape 2 en nommant le chemin
   fautif.
5. **Cliquet** : ajoute `'gl.html'` à `BUNDLE_BUDGETS` (`label: 'Gnomes & Licornes (écran de connexion)'`), plafond
   = mesure d'arrivée + 5 Ko, JS et CSS ; le test `tests/bundle-budget.test.js` suit. Objectif à écrire en
   commentaire : 600 Ko de JS décodé. Si tu ne descends pas sous 900 Ko, dis dans ton rapport ce qui reste et
   pourquoi.
6. **PWA** : vérifie que le service worker G&L (`scripts/build-pwa.js`, `lib/pwaRoutes.js`) sert toujours l'écran
   hors ligne et ne précharge pas tout ce que tu viens de sortir (sinon le gain est perdu au premier chargement) ;
   dis ce que tu as constaté.

## Fichiers

Peut toucher : `src/gl/main.jsx`, `src/gl/AppGL.jsx`, `src/gl/components/app/*`, les hooks et utilitaires G&L
qu'il faut découper (`src/gl/hooks/*`, `src/gl/utils/*`), `scripts/check-bundle-budget.js` (le seul ajout de
l'entrée `gl.html`), `tests/bundle-budget.test.js`, `tests/gl-login-entry-lazy.test.js` (nouveau), les tests UI
G&L dont un import change. Un module partagé (`src/shared/*`, `src/components/*`) seulement pour en sortir une
fonction utilitaire, testé des deux côtés ; l'entrée ForêtMap ne doit pas grossir (son plafond est un cliquet).

## Vérifications

`npm run build && npm run check:bundle` (les deux entrées), `npm run test:ui`, `npm test` (`bundle-budget`,
`*login-entry-lazy*`), **tous** les e2e G&L sous le verrou (`npx playwright test --project=chromium
e2e/gl-*.spec.js` : connexion, tablette d'équipe, projection, console, Marché), banc fumée. Rapport : tableau
avant / après (JS, CSS, nombre de fichiers) et temps de chargement de l'écran de connexion en 3G simulée (Playwright,
`page.route` ou profil réseau de Chromium), avant et après.

## À poser en prod

Rien.
