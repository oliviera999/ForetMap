# Rapport du lot `connexion-1`

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite`. Décision : `DEC-173`.

## Commits

- `feat(gl): connexion, le formulaire d'abord (DEC-173)` : les cinq étapes, en un seul commit (mêmes deux composants).
- `chore(gl): connexion-1, entrée de changelog`
- `chore(gl): connexion-1, inventaire des styles en ligne à la baisse`

## Étapes livrées

Mesuré avec la configuration et les images de prod (lues le 22/12), bas du bouton « Franchir le miroir » :

| Fenêtre | Haut du pseudo avant | Haut du pseudo après | Bas du bouton après |
| --- | --- | --- | --- |
| 1024 × 768 | 932 px | 356 px | 539 px |
| 1280 × 800 | 932 px | 356 px | 539 px |
| 866 × 577 | 898 px | 306 px | 489 px |
| 390 × 844 | 1602 px | 376 px | 556 px |

1. Ordre : bandeau (140 px, 90 px sous 600 px de haut), carte, « Vos données » et « Revoir l'intro », vignettes.
2. Logo (64 px au lieu de 88) à côté du titre ; « Lire la quatrième de couverture » en bas de la carte. Aucun texte changé.
3. Cadrage : voir « Choix ».
4. Le formulaire précède les vignettes dans le document. Les aperçus de l'administration gardent leur rendu (bandeau de
   160 px compris).
5. Captures avant / après : `docs/captures/gl-pages/connexion-1/`. E2e : `e2e/gl-connexion-formulaire.spec.js`.

## Étapes écartées

- **Le défaut `center 30%`.** Vérifié sur l'image de prod, il ne convient pas : l'image est carrée (2048 × 2048) et les deux
  visages y occupent la hauteur de 29 % à 70 %. Étirée sur un bandeau de 680 × 140, on n'en voit que 21 % : aucun
  cadrage ne garde les deux.

## Choix faits sans demander

- L'image tient dans un cadre deux fois plus large que haut, à gauche du bandeau ; le titre est à droite, sur la couleur
  de la barre. Au cadrage 50 / 50 on voit la moitié du milieu (25 % à 75 %) : les deux visages, la corne et le bonnet
  sont entiers. Le cadrage de l'administration s'applique tel quel. À savoir : le serveur rend toujours 50 / 50 quand
  rien n'est posé ; un autre défaut ne se distinguerait pas d'un 50 / 50 choisi.
- Le bandeau n'a plus le lent mouvement de zoom de l'ancienne bannière : il aurait rogné les visages.
- « Vos données » reste collé à la carte (`DEC-112`), les vignettes viennent après.
- Règles mortes retirées pour le budget : `.gl-event-log`, `.gl-feuillet-zone-debug-*`, `.gl-auth-version` (aucun emploi
  dans `src/`). Le sélecteur `.gl-auth-version` est aussi retiré de `gl-table.css` (une ligne).

## Contrats de test changés

- `tests-ui/gl/GLAuthView.test.jsx` : logo annoncé en 64 × 64 ; l'image d'accueil se cherche sous `.gl-auth-bandeau` (et non
  plus `.gl-brand-hub__hero`) ; nouveau test de l'ordre de la page.
- `tests/fixtures/inline-style-baseline.json` : `GLBrandHub.jsx` sort de l'inventaire.

## Migrations

Aucune.

## Vérifications

- Lint, format, `check:runtime`, `test:ui` (8 343, après les fusions), `test:content` (322, avant celle de `voies-1`) : verts.
- E2e verts : `gl-connexion-formulaire` (refait après les fusions), `gl-table-connexion-vitrine`, `gl-guest-discovery`. Dans
  `a11y.spec.js`, huit écrans d'élève **ForêtMap** échouent : la base locale du lot n'a pas le compte admin de test
  (« Connexion admin e2e impossible »). Non rejoués.
- `npm test` après fusion de `fonds-1` et `voies-1` : 7 968 réussis, 4 échecs, hors du lot : relais média et polices des
  tutoriels (`remote-media.test.js`), qui échouent aussi sur une base neuve et avant la fusion. Cause
  non cherchée (aucun fichier du lot n'y touche).
- Rouges intermittents vus dans des passes précédentes, absents de la dernière : quatre tests de `api.test.js` (dont trois
  dès le départ, avant toute modification ; `fonds-1` les décrit) et `tasks-group-visibility.test.js` (une fois, pendant que
  `test:content` tournait sur la même base ; vert relancé seul).
- Relecture : pas de sous-agent disponible ; grille de `gl-relecteur-garde-fous` appliquée par moi au diff. Aucun texte
  visible nouveau, aucune donnée, aucun droit touché : rien à signaler.

Budgets (Ko) :

| | Avant | Après le lot | Après fusion de `fonds-1` et `voies-1` | Plafond |
| --- | --- | --- | --- | --- |
| Connexion JS | 361,5 | 362,1 | 362,4 | 363 |
| Connexion CSS | 224,9 | 224,5 | 224,5 | 228 |
| Connecté JS | 925,8 | 926,3 | 926,8 | 950 |
| Connecté CSS | 341,3 | 340,9 | 341,1 | 342 |

## Banc

Régime fumée, dernière passe après fusion de `fonds-1` et `voies-1`, `--runs 5 --seed 14`. **Vert** : aucun échec, 0 réponse
5xx, 0 fuite de bourse. `ensemble-unifie` : mêmes attendus manqués que les mesures de départ. `multi-appareils` : voile et
partGnomes manqués (au départ : voile, plus carnet une fois sur deux), dans la variation connue de ce scénario. Aucune alerte.

## Pour les règles

Rien.

## À relire par Oliv

Aucun texte nouveau. Regarder le bandeau sur les captures : le titre « Gnomes & Licornes » s'y lit juste au-dessus du même titre
dans la carte (déjà le cas avant, plus visible maintenant qu'ils se touchent). Pour l'ôter du bandeau, vider le titre de
l'image d'accueil dans les réglages de la charte.

## À faire par Oliv après la vague

Rien. À poser en prod : rien.

## Ce que les lots suivants doivent savoir

- Il ne reste que 0,6 Ko de JS à l'écran de connexion et 0,9 Ko de CSS connecté.
- `GLBrandBandeau` (connexion) et `GLBrandHub sansHero` (vignettes seules) vivent dans `GLBrandHub.jsx`.
