# Rapport du lot `css-1` — Alléger le CSS de l'écran de connexion G&L

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État : `bloquée`

Tout est fait et poussé, mais **l'étape 3 tombe** : le déplacement des feuilles change, à l'écran,
trois boutons du jeu connecté. Ta fiche le dit : « une différence visible est un échec du lot, pas
un réglage à faire ». Je n'ai donc rien réglé. Il faut une décision d'Oliv (options plus bas). La
branche est prête pour l'option A ; l'option B, c'est un petit commit en plus.

## Commits

- `5507ef6d6` chore(gl) : feuilles du jeu hors de l'écran de connexion (étapes 1, 2, 3 et 6) ;
- `e0d548281` chore(gl) : plafond CSS de l'écran de connexion G&L à 228 Ko (étape 4) ;
- `8ea278c96` chore(gl) : captures avant / après et relevé de styles (étape 5) ;
- `d28942d39` feat(gl) : phrase d'appel de la connexion (étape 7, `DEC-153`) ;
- `137dc47e7` fix(gl) : accent de « Mise à jour impossible. » (étape 8) ;
- `3d55cfa4b` fusion de `origin/claude/gl-projection-integration` (le lot `voile-1`) ; puis ce rapport et
  `changelog.d/gl-projection-css-1.md`.

## Étapes livrées

1. **Déplacement** : `import './styles/gl-tenir.css'` et `gl-table.css` (avec son commentaire)
   quittent `src/gl/main.jsx` ; ils arrivent dans le même ordre en tête de
   `src/gl/components/app/GLAppShell.jsx` et de `src/gl/components/tenir/GLClassLinkEntry.jsx`,
   avec une ligne de commentaire (`DEC-146`). Rolldown range les deux feuilles dans un morceau
   commun, `gl-table-*.css` (94 Ko), chargé avec l'un ou l'autre.
2. **Ce qui sert avant la connexion** : l'écran de connexion (`GLAuthView`) et le repli de
   chargement (`GLTableBackdrop`, dans `GLLoginFrame.jsx`) posent `.gl-table` dès que le module
   « Table de jeu » est allumé (réglage par défaut). Sans `gl-table.css`, la connexion perdait le
   bois, la carte de parchemin, la police Caudex du titre, la taille des petits textes et les
   48 px des boutons (relevé de styles : 1 528 écarts). Ce que j'ai fait, sans rien changer
   d'autre :
   - **déplacé** la règle des jetons de la table (`.gl-table { --gl-table-bois… --gl-ombre-carte }`)
     à la fin de `gl-theme.css`. Une copie aurait doublé la palette, et le cliquet des couleurs
     (`tests/color-tokens-guard.test.js`, 648 littéraux hexadécimaux, « jamais à monter ») tombait
     à 666. Le seul autre endroit qui redéfinit ces jetons est `.gl-table[data-nuit='true']`, plus
     précis : l'ordre ne change rien ;
   - **recopié mot pour mot** à la fin de `gl-theme.css` les six autres règles lues par la
     connexion : `.gl-table` (corps 16 px, Caudex), `.gl-table :is(small, .gl-hint…)`,
     `.gl-table :is(h1…h6)`, `.gl-table .gl-btn…` (48 px), le bloc « Connexion » (`.gl-auth.gl-table`,
     sa carte, « Vos données ») et son `@media (max-width: 640px)`. Elles restent dans
     `gl-table.css`, qui est la source : une fois le jeu chargé, sa copie plus tardive reprend la
     main. Pourquoi une copie et pas un déplacement : `tests-ui/gl/gl-table-typographie.test.jsx`
     et `glMondeDeLaTable.test.js` lisent ces règles dans `gl-table.css`.
   La page de confidentialité et la vitrine des parents ne demandent rien : la première ne pose pas
   `.gl-table`, la seconde est dans le shell. Aucune classe `gl-tenir`, `gl-projection`,
   `gl-jeton`, `gl-plaque` dans ce que `main.jsx` et `AppGL.jsx` chargent statiquement.
3. **Ordre de la cascade** : **échec**, voir plus bas.
4. **Cliquet** : mesure en build de production 223,7 Ko (221,1 Ko pour le seul déplacement, plus
   2,6 Ko de règles recopiées) ; `BUNDLE_BUDGETS['gl.html'].cssKb` passe de 304 à **228** (mesure
   + 4,3 Ko), avec la date, la mesure et `DEC-146` en commentaire. `npm run check:bundle` passe.
5. **Captures** : `docs/captures/gl-projection/css-1/avant/` et `…/apres/`, en 1280 × 800 et
   1920 × 1080 : connexion, choix d'équipe par le lien de classe, tablette d'équipe (plateau,
   Olu), projection en lecture seule, console du prof (« Jouer le tour »), « Mon sac ». Elles
   viennent de `e2e/gl-css-1-captures.spec.js`, que j'ai ajouté (hors suite :
   `GL_CSS1_PHASE=avant|apres`, `GL_CSS1_STYLES=<dossier>` pour relever en plus le style calculé
   de chaque élément). Le build « avant » est celui de l'intégration, le « après » celui de la
   branche. La connexion « après » porte la nouvelle phrase d'appel (étape 7) : c'est le seul
   écart de texte voulu.
6. **Garde-fous** (dans `tests/gl-login-entry-lazy.test.js`, à côté de ceux du JS) : les deux
   feuilles absentes du graphe des imports statiques de `main.jsx` et de son texte ; présentes, dans
   l'ordre, dans `GLAppShell.jsx` et `GLClassLinkEntry.jsx` ; chaque règle recopiée dans
   `gl-theme.css` présente telle quelle dans `gl-table.css`.
7. **Phrase d'appel** (`DEC-153`) : « De l'équateur au pôle, découvre ce qui fait tenir le monde
   vivant. » (`src/gl/constants/authCover.js`), commentaires voisins mis à jour.
8. **Accent** : « Mise à jour impossible. » (`src/gl/components/GLProfileEditor.jsx:76`).

## Ce qui bloque : trois boutons changent d'allure

Le relevé du style calculé de chaque élément, avant / après, est identique sur la connexion, le
choix d'équipe, la projection, la console et « Mon sac ». Un seul écart, sur la tablette d'équipe :
le gros bouton de la carte du moment (« Lancer les dés »), `display: flex` → `grid`,
`padding: 8px 16px` → `12px`, `gap: 8px` → `2px` (4 px de plus en hauteur, visible sur
`tablette-equipe-*.png`).

**Cause.** En production, Vite range les feuilles partagées que G&L importe en premier
(`src/shared/styles/*`, dont `shared-controls.css`) dans un morceau commun (`map-action-*.css`) que
`gl.html` lie **après** la feuille de G&L. Aujourd'hui, à précision égale, `.shared-btn` l'emporte
donc sur les règles de `gl-tenir.css` (l'inverse de l'ordre des imports, et de ce qu'on voit en
développement). Une feuille chargée à la demande arrive en fin de `<head>`, après `map-action` :
`gl-tenir.css` l'emporte désormais. Aucun réglage d'ordre ne peut garder `gl-tenir.css` à la fois
chargée à la demande et avant une feuille liée par la page.

**Ce qui change** (recherche statique sur les classes posées sur un `GLButton`, confirmée sur la
tablette) — dans les trois cas, c'est l'allure que décrit `gl-tenir.css` qui revient :

| Classe (gl-tenir.css) | Où | Aujourd'hui en prod (`.shared-btn` gagne) | Après le lot |
| --- | --- | --- | --- |
| `.gl-tenir-moment__gros` | gros bouton de la carte du moment (tablette, compte, poste du prof) | libellé et détail **côte à côte**, marge 8 × 16 px | libellé et détail **l'un sous l'autre**, marge 12 px |
| `.gl-tenir-moment__passer` | « Pas maintenant », « Passer la question » | couleur du bouton fantôme | encre douce (gris) |
| `.gl-projection-commande__geste`, `__arreter` | commandes de la projection pilotée | taille du texte courant, 44 px de haut | texte 1,3 em, 64 px de haut |

**Options pour Oliv.**

- **A. Garder la branche telle quelle** : les trois boutons prennent l'allure que leur feuille
  décrit (celle du développement). Rien à ajouter ; refaire les captures des lots qui montrent ces
  boutons si l'orchestratrice le veut.
- **B. Garder l'allure d'aujourd'hui** : un commit retire de ces quatre règles les déclarations
  que la prod ignore aujourd'hui (`display`, `gap`, `padding` du gros bouton ; `color` du lien ;
  l'essentiel des deux commandes de projection). Aucun changement visible, même poids.
- **C. Renoncer au déplacement de `gl-tenir.css`** et relever le plafond, contre `DEC-146`.

## Choix faits sans demander

- Jetons de la table **déplacés** (pas recopiés) dans `gl-theme.css`, à cause du cliquet des
  couleurs ; autres règles **recopiées**, à cause des tests statiques de `gl-table.css`.
- Plafond à 228 Ko (et pas ≈ 226) : la mesure compte les 2,6 Ko recopiés.
- Le test de contraste lit désormais les jetons dans `gl-theme.css` ; les commentaires de
  `glTableDeJeu.js`, de `gl-table.css` et du cliquet des couleurs disent où ils vivent.
- Ajout de `e2e/gl-css-1-captures.spec.js` (sauté sans `GL_CSS1_PHASE`) pour refaire captures et
  relevé.

## Contrats de test changés

- `tests-ui/gl/glAuthCover.test.js` et `tests-ui/gl/GLAuthView.test.jsx` : la phrase d'appel
  attendue est la nouvelle.
- `tests-ui/gl/gl-table-contraste.test.jsx` : lit les jetons à la fin de `gl-theme.css`.
- `tests/gl-login-entry-lazy.test.js` : quatre gardes de plus (ci-dessus).

## Migrations

Aucune.

## Banc (régime fumée)

- Avant la fusion de l'intégration : `ensemble-unifie` (5 × 2 classes) et `multi-appareils`
  (5 exécutions), graine 14 : toutes les exécutions vont au bout, 0 réponse 5xx, 0 bourse servie
  à une autre équipe, aucun mot interdit. Attendus manqués : `equipesSousVoile`, `partGnomes`,
  `carnetComplet` (moyenne P1-P2), `doublePlafond` (P4), comme au départ ; `multi-appareils`
  11/12 (`partGnomes`). **Vert.**
- Après la fusion (`voile-1`), mêmes commandes : toutes les exécutions vont au bout, 0 réponse
  5xx, 0 bourse servie à une autre équipe. Mêmes attendus manqués qu'au départ, à une ou deux
  unités près (`equipesSousVoile`, `partGnomes`, `carnetComplet` en moyenne P2, `doublePlafond`
  en P4 ; `multi-appareils` 10/12). **Vert.**

## Vérifications

- `npm run lint` (0 erreur), `npm run format:check` : verts.
- `npm run test:ui` : 963 fichiers, 8 139 tests, verts (et `tests-ui/gl` relancé après la fusion).
- `npm test` : 7 859 / 7 866. Les cinq échecs ne touchent pas ce lot : `tests/api.test.js`
  (« GET /api/tasks côté élève expose assigned_count global » ; la passe interrompue plus tôt avait
  fait tomber trois autres tests de stats et de tâches, signe d'instabilité) et
  `tests/remote-media.test.js` (relais média et polices : hôtes publics injoignables depuis le bac
  à sable). Aucun fichier de `lib/`, `routes/` ou du serveur n'est touché.
- `NODE_ENV=production npm run build`, `npm run check:runtime`, `npm run check:bundle` : verts
  (G&L : JS 358,3 Ko, CSS **223,7 Ko**, plafond 228 ; ForêtMap inchangé). Attention : la session
  exporte `NODE_ENV=test`, qui donne un build de développement que `check:bundle` refuse.
- e2e : `e2e/gl-css-1-captures.spec.js` sous le verrou, vert dans les deux phases.
- Relecture : diff de textes très court (phrase d'appel, accent) ; grille de
  `gl-relecteur-garde-fous` appliquée par moi : « tu » comme le reste de l'écran de connexion,
  aucun mot interdit, rien de personnifié, la disparition n'est plus dite. Pas de contenu
  scientifique.

## CSS de `gl.html`

313 Ko avant, **223,7 Ko** après (−89,3 Ko).

## Pour les règles

Rien.

## À relire par Oliv

- La phrase d'appel (`DEC-153`, son choix du 16/12), recopiée telle quelle.
- La décision A, B ou C ci-dessus.

## À faire par Oliv après la vague

Rien à poser en prod.

## Ce que les lots suivants doivent savoir

- Un style de la projection, du voile, de la carte de la case ou du flou va dans `gl-tenir.css`,
  `gl-table.css` ou une feuille chargée à la demande. Les jetons de `.gl-table` sont à la fin de
  `gl-theme.css` ; une règle de `gl-table.css` dont la connexion a besoin se recopie mot pour mot
  dans la section « La table de jeu à l'écran de connexion » de `gl-theme.css` (le garde-fou
  vérifie la copie).
- Après ce lot, à précision égale, `gl-tenir.css` et `gl-table.css` l'emportent sur les feuilles
  partagées (`.shared-btn`…), comme en développement : une capture prise sur un build de
  production d'avant ce lot peut montrer un bouton différent.
