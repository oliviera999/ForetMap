# Lot `allege-2` — Alléger ce que la tablette charge après le lien de classe

Couloir `build` · vague 2 · attend : `css-1` · banc : fumée · migration : — · Opus, effort élevé.
Décision : `DEC-155` (Oliv, 16/12 vers 15 h 30 : « Alléger la tablette »). Audit : projet Claude,
`claude/Analyse_large_GL_2026-12-16.md`, A8.

## Constat (build de production local du 16/12, sur `1a8922c`)

- Après le lien de classe ou la connexion, la tablette charge `GLAppShell` (chargé à la demande depuis `AppGL.jsx`) :
  chunk de 472 Ko et, avec ses imports statiques, **1 471 Ko de JS en 72 fichiers**.
- Dans cette fermeture, des modules qui ne servent pas au premier écran de la tablette d'équipe : `markdown` (≈ 85 Ko),
  `GLSpellCastEffectParams` (≈ 66 Ko), `FoodWebGraph` (≈ 36 Ko), `visitMascotInteractionEvents` (≈ 100 Ko).
- `scripts/check-bundle-budget.js` ne mesure que l'écran de connexion (entrées HTML) : rien ne plafonne le shell
  connecté.
- Rappel : le Wi-Fi du lycée et des tablettes modestes ; la recette du 15/12 a mesuré 5 à 15 s de retard sur la tablette
  (en partie réglé par `reseau-1`).

## Étapes

1. **Mesurer d'abord** : `npm run build`, puis un rapport de la fermeture statique de `src/gl/components/app/GLAppShell.jsx`
   (et de `GLClassLinkEntry.jsx`) depuis `dist/.vite/manifest.json`, fichier par fichier, avec le module source dominant
   de chaque chunk. Range ce rapport dans ton `rapports/allege-2.md` (avant).
2. **Charger à la demande** ce qui ne sert pas au premier écran de la tablette d'équipe (plateau, carte du moment,
   bulle d'Olu, bandeau) : au moins le rendu Markdown, le réseau trophique, les paramètres d'effets de sorts, les
   interactions de mascotte de la Visite ; avec `lazyAvecReprise` (`src/gl/utils/lazyAvecReprise.jsx`) et un repli
   d'attente qui ne décale pas la mise en page. Ce qui est partagé avec ForêtMap se teste des deux côtés.
3. **Un plafond** : ajoute au script une mesure « shell connecté G&L » (fermeture statique de `GLAppShell`, JS et
   CSS), plafond = mesure après + 5 % au plus, même cliquet que les autres ; test dans `tests/bundle-budget.test.js`.
4. **Aucun écran ne change** : captures avant / après (tablette d'équipe pendant une question, une fouille, « Mon sac »,
   Marché, projection, console) ; e2e `gl-*` verts ; aucun flash de contenu vide de plus de 300 ms sur le banc
   (mesure dans le rapport).

## Ce qui ne change pas

Le comportement, les textes, les styles ; l'écran de connexion (lot `css-1`) ; ForêtMap.

## Fichiers

Peut toucher : `src/gl/**` (imports seulement, et les points de chargement à la demande), `src/shared/**` si un module
partagé doit devenir chargeable à la demande (testé côté ForêtMap aussi), `scripts/check-bundle-budget.js`,
`tests/bundle-budget.test.js`, `tests/login-entry-lazy.test.js`, `changelog.d/`, ton rapport.

## Fini quand

Fermeture statique du shell nettement plus légère (chiffres avant / après dans le rapport), plafond posé, captures
identiques, `npm run check:bundle`, `npm run test:ui`, `npm test`, e2e `gl-*` et banc de fumée verts.
