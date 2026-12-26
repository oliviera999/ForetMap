# Rapport — lot `feuille-1` : une seule façon de lire une page

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite` — les huit étapes de la fiche. Rien n'est écrit en prod.

## Commits

| Commit | Ce qu'il fait |
| --- | --- |
| `2c786727e` | pâlissement : module partagé et test de contraste |
| `bcb7f8284` | la feuille, le rouleau, le déroulé, la phrase gardée, les branchements |
| `390c7df71` | corrections vues sur les captures, e2e, référence |
| `aa25f24aa` | dossier technique, seuils CSS resserrés |

## Étapes livrées

1. **`GLPageFeuille`**, à la demande avec `gl-page-feuille.css` : portail, Échap, retour du navigateur, focus rendu, un seul
   défilement, boutons de 48 px, adresse par une prop.
2. **Rouleau** à la première ouverture ; relecture directe ; fondu en mouvement réduit ; pas de rouleau si l'image manque.
3. **Dérouler** : sur les 188 pages du corpus du banc, 68 d'un bloc, 56 en deux, 46 en trois, 12 en quatre, 6 en cinq.
4. **Garder une phrase**, au doigt et au clavier ; échec réseau en français et « Réessayer ».
5. **« Lire en plus simple »**, choix gardé sur l'appareil.
6. **Pâlissement** : `src/shared/glPagePalissementCore.js`, contraste testé à 100 %.
7. **Branchements** : les quatre appelants de `GLFeuilletDiscoveryPopover`, `GLCarnetClasseView`, `GLSeleneCarnetView`. Leurs
   listes n'ont pas bougé.
8. **Surcouches** : une question ou une péripétie ferme la feuille. Le panneau « Lire » se ferme avec elle.

Captures : `docs/captures/gl-pages/feuille-1/avant` (9) et `apres` (24), aux trois tailles.

## Étapes écartées

- **`GLFeuilletPopover.jsx` reste.** Le jeu classique l'atteint encore si `gameplay.feuillet_zone_traversal_enabled` est allumé
  (éteint par la migration 330, interrupteur dans `GLTenirSettings.jsx`). Aucune partie « Tenir » ne l'atteint plus
  (`!tenirLayers` dans `GLGameBoard`).

## Choix faits sans demander

- « Première ouverture » se retient **sur l'appareil**, par élève ou par équipe. Un autre appareil remontre le rouleau.
- Une page de moins de trois phrases se garde d'un bloc.
- Les phrases sont des boutons : les liens du lexique dans le texte d'une page ont disparu. Les effets d'apparition choisis par le
  prof (`mode_apparition`) ne servent plus à la lecture.
- « Mes pages » du prof : la case « Texte intégral » est retirée (sans effet, le texte est entier) et « J'ai lu » aussi.
- La tablette d'équipe ne propose pas de garder une phrase : le serveur le réserve au compte d'un élève (403 sinon).
- Une page validée peut révéler une autre page (`feuilletRevealed`) : la feuille ne l'annonce pas, la liste se relit.
- La phrase d'aide de « Mon journal » disait « sur une page, touche « J'ai lu » » : corrigée.

## Contrats de test changés

- `gl-carnet-page-ouverte`, le lecteur de « Mes pages » et l'ancienne feuille de découverte → `gl-page-feuille` (`gl-page-rouleau`,
  `gl-page-encre`), dans un portail : ne plus la chercher dans le tiroir ni dans la console.
- « J'ai lu » n'est plus sur une page ; il reste sur les fiches, les mots, le récit.
- e2e : passer par `lirePageEntiere(page)` (`e2e/fixtures/gl-page.fixture.js`) avant de chercher la question ou une phrase.
- `gl-mots-du-voyage` : deux exceptions (« Gardée dans ton / votre carnet. »). `breakpoints` : 600 et 860 retirés.
- Un test qui simule `apiGL.js` et monte la feuille doit aussi fournir `getGlSession`.

## Migrations

Aucune.

## Banc

Fumée, graine 14, 5 exécutions : `ensemble-unifie` **vert** (0 échec), `multi-appareils` **vert** (0 échec). `carnetComplet`
au plus à 60 %. Aucun moteur touché.

Budgets (Ko, avant → après) : connexion JS 362,4 → 362,5 (363), CSS 224,5 → 223,3 (228) ; connecté JS 926,8 → 928,1 (950), CSS
341,1 → 339,7 (342). Aucune ligne ajoutée à une feuille commune.

## Vérifications

- `lint`, `format:check`, `test:content` (329 verts, 11 ignorés), `build`, `check:runtime`, `check:bundle`, miroirs : verts.
- `test:ui` : 8 387 verts, 1 échec (`breakpoints`, liste à resserrer), corrigé ensuite ; ce fichier et ses voisins rejoués, verts.
  La suite entière n'a pas été rejouée après cette correction.
- `npm test` : 8 026 tests, 7 échecs, 2 ignorés. Quatre dans `remote-media.test.js`, connus sous `.claude/`. Trois sont dans `tests/api.test.js` (ForêtMap, inscription en 400) : je les retrouve à
  l'identique sur `origin/claude/gl-pages-integration`, base neuve. Le test « assigned_count global » du même fichier échoue
  aussi par moments, des deux côtés.
- e2e verts : `gl-carnet-page-markdown`, `gl-flou-question`, `gl-carnet-nature-mots`, `gl-guest-discovery`, `gl-tenir-tableau`,
  `gl-player-journal` (2 ignorés par le fichier). Les autres e2e G&L n'ont pas été lancés.
- Relecteurs : pas d'outil pour les lancer. J'ai appliqué la grille des garde-fous à mon diff : rien trouvé. Aucun contenu
  scientifique changé.

## Pour les règles

- § 0, `DEC-118` et § 14 : « une ressource se valide par un seul bouton, « J'ai lu » (fiche, page, mot, récit) » → « (fiche, mot,
  récit) ; une page se valide en gardant une phrase, ou en répondant à sa question ».
- § 3 : la page ouverte n'est plus dans le tiroir : c'est une feuille par-dessus l'écran, qu'une question ou une péripétie ferme.

## À relire par Oliv

Les textes de `sources/textes.md` § 1 à 3 sont repris mot pour mot. Les lignes « d'où vient la page » (§ 1, [C]) attendent encore
ta relecture : elles sont dans `src/gl/constants/pageTextes.js`. Écrits par moi :

- « Mon journal », journal vide : « garde une phrase d'une page, ou touche « J'ai lu » sur une fiche d'espèce ou un mot, puis
  « + Ajouter à mon journal ». »
- La section « Lire une page » de `docs/reference/gl/chapitres-et-progression.md`.
- À trancher : « Choisissez une réponse. » (carte de question commune) se lit au « vous » sur le compte d'un élève, à côté d'une
  feuille au « tu ».

## À faire par Oliv après la vague

Rien : ni réglage, ni catalogue, ni image.

## Ce que les lots suivants doivent savoir

- **`carnets-1`** : ouvrir une page = `GLFeuilletDiscoveryPopover` ou `GLPageFeuilleADemande`. La provenance se lit par
  `provenanceDeLaPage` (`src/gl/constants/pageTextes.js`) ; l'encre pâlie par `glPagePalissementCore`.
- La sortie dit seule « Revenir au jeu » ou « Fermer » : `useTourOuvert` (`src/gl/utils/glTourOuvert.js`) lit ce que déclarent le
  shell du compte et l'écran d'équipe.
- Lecture à voix haute : rien n'est posé.
- La phrase gardée est derrière `useGlPhraseGardee`.
- Il reste 0,5 Ko de JS à l'écran de connexion et 2,3 Ko de CSS connecté.
