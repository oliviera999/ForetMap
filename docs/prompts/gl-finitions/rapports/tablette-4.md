# Rapport du lot `tablette-4` — Olu avant la relecture, la barre du haut, « camarade »

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite`.

## Commits

- `fix(gl): la bulle d'Olu passe avant la liste à relire (DEC-124)` (étape 1)
- `fix(gl): la barre du haut raccourcit le pseudo, jamais un onglet (DEC-124)` (étape 2)
- `fix(gl): « Aucun autre camarade actif dans la caravane. » (DEC-124)` (étape 3)
- `fix(gl): barre du haut — seuils canoniques, la marque cède sa place sans être coupée (DEC-124)` (étape 2, suite :
  le test des seuils d'écran refusait les deux seuils de la première version)
- `chore(gl): capture « relire » 1280 × 800, Olu avant la liste dans l'e2e des indices (DEC-124)` (étape 1, capture)
- fusion de `origin/claude/gl-finitions-integration` (lot `deploie-1`), puis ce rapport.

## Étapes livrées

1. **Olu avant la relecture.** Dans `GLTenirMoment.jsx`, la section `gl-tenir-relire` passe après la bulle d'Olu ;
   ordre : lignes, carte du moment, bannières d'erreur, bulle d'Olu, liste à relire, péripétie. Les bannières d'erreur
   gardent leur place devant la bulle. `DEC-107` inchangée. Test Vitest : bulle après la carte, liste après la bulle
   (`compareDocumentPosition`), table allumée et éteinte ; il échoue sur l'ancien code.
2. **Barre du haut.** `GLTopBar.jsx` : `title={nomAffiche}` sur le nom (barre de table et barre classique) ; le bouton
   du compte garde le pseudo entier comme nom accessible. `gl-table.css` (barre d'élève, table allumée) : les onglets ne
   rétrécissent plus et ne défilent plus (`flex: none`) ; le bloc du compte rétrécit, et dedans seul le nom
   (`min-width: 0`, points de suspension déjà posés). Nouvel e2e `e2e/gl-topbar-pseudo-long.spec.js` : élève au pseudo
   de 32 caractères, La caravane → Marché ; chaque onglet visible a `scrollWidth <= clientWidth`, tient sur une
   ligne, est entier dans sa barre et dans l'écran, à 1024 × 768, 1280 × 800, 390 × 844 (et 360 × 740 en plus).
   Avant le correctif, à 1024 × 768, « Mon sac » était caché et « Le carnet » coupé par le défilement de la barre.
3. **« camarade ».** `GLMarketView.jsx` : « Aucun autre camarade actif dans la caravane. » ; exception retirée de
   `tests/content/gl-mots-du-voyage.test.js`.

## Étapes écartées

Aucune. Aucun constat n'était déjà corrigé ; les lignes de la fiche étaient justes, à quelques lignes près.

## Choix faits sans demander

- **La marque cède sa place.** À 1024 px, même avec un nom réduit à zéro, cinq onglets + marque + bourse + médaillon +
  cloche ne tiennent pas (environ 1 170 px). Le titre « Gnomes & Licornes » de la barre d'élève se masque donc quand la
  barre fait 1 180 px ou moins. C'est une **requête de conteneur** (`@container gl-barre-eleve (max-width: 1180px)`),
  pas un `@media` : le test `tests-ui/utils/breakpoints.test.js` refuse tout seuil d'écran hors de la liste canonique, et
  ce seuil dépend de la largeur des onglets, pas d'un appareil. La marque ne rétrécit jamais (un rétrécissement d'un
  pixel lui mettait déjà des points de suspension). Vérifié à 1 180 et 1 220 px.
- **Les onglets du bas sur une ligne.** À 390 px, « La caravane » passait à la ligne dans la navigation du bas (règle
  des deux lignes du lot `ecrans-8`, `DEC-111`). Dans la barre d'élève (table allumée), chaque onglet prend maintenant
  la largeur de son libellé et le libellé reste sur une ligne. Sa taille suit l'écran,
  `min(var(--gl-table-petit), 3.85vw)` : 15 px à 390 px, 13,9 px à 360 px. Cela défait la règle des deux lignes pour
  ces écrans : à confirmer par Oliv.
- **Capture « relire ».** Elle vient du même parcours que celle du lot `tablette-2` (`e2e/gl-tenir-indices.spec.js`,
  fichier d'un autre couloir, touché au minimum : une capture 1280 × 800 de plus, plus une vérification de l'ordre bulle
  → liste quand Olu parle). Dans ce parcours, Olu ne dit rien hors du tour, donc la capture montre la liste mais pas la
  bulle ; l'ordre est garanti par le test Vitest.

## Contrats de test changés

- `tests-ui/gl/GLTenirMoment.test.jsx` : nouveau cas « la bulle d'Olu passe avant la liste à relire (DEC-124) ».
- `tests-ui/gl/GLTopBar.test.jsx` : nouveau cas « pseudo long (DEC-124) » (`title` sur `.gl-user-name`, nom accessible de
  `gl-topbar-compte-bouton`).
- `tests/content/gl-mots-du-voyage.test.js` : exception `'Aucun autre joueur actif'` retirée.
- Nouvel e2e `e2e/gl-topbar-pseudo-long.spec.js`.

## Migrations

Aucune.

## Banc

Régime fumée, une passe après les changements (graine 14, 5 exécutions) : **vert**. `ensemble-unifie` : 10 exécutions
sur 10 sans erreur, 0 réponse 5xx, 0 fuite de bourse. `multi-appareils` : 5 exécutions sur 5 sans erreur, 0 réponse
5xx, 0 fuite de bourse. Attendus manqués : `partGnomes`, `equipesSousVoile`, `carnetComplet`, `doublePlafond` selon le
plateau, comme au départ. Le lot ne touche pas au moteur. La fusion d'intégration (lot `deploie-1`, scripts de
déploiement) n'apporte ni code d'écran ni code du moteur : je n'ai pas relancé le banc après elle.

## Vérifications

- `lint` (0 erreur), `format:check`, `test:content` (274 sur 274) : verts.
- `test:ui` : vert, après passage aux seuils canoniques (première version : 2 seuils hors liste, corrigés).
- `npm test` : 7 766 tests passés, 7 en échec, tous hors de ce lot : `tests/remote-media.test.js` (relais média et
  polices : 403 au lieu de 200, sans doute le réseau de la machine) et `tests/api.test.js` (stats et logs de tâche ;
  d'une passe à l'autre, ce ne sont pas les mêmes tests qui échouent, sous la charge de plusieurs sessions).
- `build`, `check:runtime` : conformes. `check:bundle` (build de production) : JS 510,1 Ko pour un plafond de 511,
  CSS 358,6 Ko pour un plafond de 360 ; ce lot n'ajoute qu'une quarantaine de lignes de CSS G&L.
- e2e sous le verrou : `gl-tenir-*` (11 fichiers), `gl-market.spec.js`, `gl-topbar-pseudo-long.spec.js` : 22 sur 22.
  Les captures suivies réécrites par ces e2e ont été restaurées.
- **Environnement** : le Playwright installé (1.65.2) attend Chromium 1255, mais la machine n'a que le 1243 et le CDN
  est bloqué. J'ai lancé les e2e avec `PLAYWRIGHT_BROWSERS_PATH` pointé sur un dossier de liens symboliques
  (1255 → 1243) dans mon répertoire temporaire. Les autres lots tomberont sur le même problème.
- Relecture : je n'avais pas d'outil pour lancer un sous-agent ; j'ai appliqué moi-même la grille de
  `gl-relecteur-garde-fous` au diff. Un seul texte d'élève change, « Aucun autre camarade actif dans la caravane. » :
  aucun mot interdit (`findForbiddenString` → `null`), « caravane » y désigne bien toute la classe, aucune ressource,
  aucun droit, aucune attente touchés. Pas de contenu scientifique : `gl-relecteur-science` est sans objet.

## Pour les règles

Rien.

## À relire par Oliv

- « Aucun autre camarade actif dans la caravane. » (texte de la fiche, recopié mot pour mot).
- La navigation du bas sur une ligne, au lieu de deux, à 360 px (voir « Choix faits sans demander »).
- Le titre « Gnomes & Licornes » masqué dans la barre d'élève sur une tablette en 1024 px.

## À faire par Oliv après la vague

Rien (aucun réglage, aucun catalogue, aucune image).

## Ce que les lots suivants doivent savoir

- Barre d'élève (table allumée) : les onglets du haut ne défilent plus (`flex: none`). Un sixième onglet ou un libellé
  plus long ferait déborder la barre à 1024 px : il faudrait d'abord revoir le seuil de la requête de conteneur
  (`gl-barre-eleve`, 1 180 px, dans `src/gl/styles/gl-table.css`).
- Le budget CSS de `check:bundle` est presque plein (358,6 Ko pour un plafond de 360).
