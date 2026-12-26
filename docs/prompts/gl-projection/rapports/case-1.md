# Rapport du lot `case-1` — La carte de la case

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : `faite`.

Branche `claude/gl-projection-case-1`, créée depuis `origin/claude/gl-projection-integration` (`fe0b1fe`,
projection-4 fusionné).

## Commits

| Commit | Étape |
| --- | --- |
| `812d14d` | 1 — rang de surcouche `case` entre `des` et `moment` ; `case` dans `OLU_SE_TAIT` |
| `6e8b575` | 2 — `GLProjectionCarteCase` (projection, lecture seule et pilotée), CSS, tests, e2e, captures |
| `ff734a9` | 3 — tablette d'équipe : la description de la case sous « Vous avancez de… » |
| `f55b4b7` | 4 — `phraseDArrivee` supprimée ; règles (projection, carte du moment) ; `changelog.d/` |
| (ce commit) | rapport |

## Étapes livrées

1. **Rang `case`** (`src/gl/utils/glOverlayQueue.js`) : entre `des` et `moment`, une aide (ni `DU_JEU` ni annonce) —
   une question ou une péripétie la ferme d'office. `case` rejoint `OLU_SE_TAIT`
   (`src/gl/components/tenir/projection/GLProjectionOlu.jsx`) : Olu se tait, sa file attend (`enPause`, lot `olu-1`).
   L'ordre de `docs/GL_TABLE_DE_JEU.md` (§ « Surcouches ») est mis à jour (une phrase, autre couloir).
2. **Carte de la case** :
   - `src/gl/components/tenir/projection/glCarteDeLaCase.js` (pur) : `carteDeLaCase({ events, markers, depuisId })`
     prend la **dernière** arrivée — `move` `fromDice`, `move` `bonus`, `vent_caravane` — et rend titre (libellé de la
     case), description (base), effet (`effectSummary` du `marker_effect` de cette arrivée), « Puis : … » (si un `move`
     `source: 'marker_effect'` a suivi), symbole (`sorteDeCase` + `markerTonaliteCore`, comme les repères du plateau),
     `jetId` (le `dice_roll` juste avant, jamais au-delà de l'arrivée précédente de l'équipe ; `avance_libre` : pas de
     dés, `jetId` 0), `fermee` (geste suivant déjà au journal). Pas de carte : case question (`isQuestionMarker`),
     départ / camp (`start`, `story`, `finish`, dernière case du chemin, `arrivee_camp` à la suite), `peripetie` à la
     suite, `jet_annule`, jet en suspens (`arrivee_suspendue` sans `arrivee_gardee`), case sans description ni effet,
     équipe posée par un sort (`payload.spell`, pas une arrivée). `effet_mecanique` n'est jamais lu (test).
     `placerCarteDeCase` (pur, en pixels) : côté opposé (case à gauche → carte à droite ; en haut → vers le bas),
     bornée au plateau ; si la place couvre un pion, l'autre sens vertical, puis tout à fait au-dessus / au-dessous de
     la case, puis l'autre côté.
   - `GLProjectionCarteCase.jsx`, monté par `GLProjectionView` **dans la cellule du plateau** (qui passe en
     `position: relative`) : première lecture = rien ; attend `jetFiniJusqua` (dés + pion, `DEC-130`) ; sans dés
     montrés (surface tablette, avance libre, bonne réponse, vent), attend la marche du pion (`dureeDuPion`) ;
     mouvement réduit : aucune attente de pion, aucune animation. Mesure la case (`[data-marker-id]`), les pions
     (`.gl-board-mascot`) et la carte, puis se replace à chaque changement de taille (fenêtre, `ResizeObserver` sur la
     cellule et le calque d'ajustement). Anneau doré centré sur la case, trait de rappel SVG, carte de 18 em au plus
     (`width: min(18em, 92%)`). Huit secondes (`CARTE_CASE_MS`), ou geste suivant : un évènement de l'équipe (`fouille`,
     `chasse_sonde`, `dice_roll`, `page_*`, question, sort) ou de la caravane (`turn_change`, `tour_phase`,
     `tour_clos`, `tour_ouvert`), ou la prop `geste` qui **passe** à vrai pendant qu'elle est montrée (`plateauArme ||
     derniereFinie`) ; en pilotée, c'est un `<button>` : un toucher la ferme ; une carte prête sans place dans la file
     est oubliée après `CARTE_CASE_ATTENTE_MAX_MS` (12 s).
   - Styles dans `gl-tenir.css` (section « Projection — la carte de la case »), jetons du thème seulement, propriétés
     personnalisées pour la position (garde-fou des styles en ligne).
3. **Tablette** : `retourDuJet` (`src/gl/utils/glTenirMoment.js`, couloir `ecrans`, modification minimale) rend aussi
   `description` (celle de la case nommée par la ligne) ; `GLTenirMoment.jsx` l'écrit en italique sous
   `gl-tenir-apres-jet` (`gl-tenir-apres-jet-case`), sans fenêtre.
4. **`phraseDArrivee`** : sans appelant depuis `projection-4` → supprimée de `glProjectionColonne.js`, avec
   `PHRASE_ARRIVEE_MS`, l'import de `retourDuJet` et ses tests (`tests-ui/gl/glProjectionColonne.test.js`).

## Étapes écartées

Aucune. Constats revérifiés sur le code au départ : tous présents (`phraseDArrivee` gardée sans appelant,
`markerArrivalEnabled={false}` partout, aucune carte de case en « Tenir »).

## Choix faits sans demander

- **Une seule carte, la dernière arrivée** : en surface tablette, si deux équipes arrivent coup sur coup, la seconde
  remplace la première (pas de file de cartes).
- **Le « geste suivant » armé se lit en front montant** : la sonde s'arme d'elle-même juste après le jet (commande
  pilotée) ; une prop `geste` déjà vraie quand la carte paraît ne la ferme pas (sinon la carte ne se verrait jamais
  quand une sonde est due). Une sonde jouée (`chasse_sonde`) ou une fouille armée ensuite la ferme.
- **Vent de la caravane** : carte avec nom et description, sans effet (la case ne joue pas ; la pastille de l'équipe
  dit déjà « Porté par le vent : la case ne joue pas. »).
- **« Puis : … »** : pas de second point quand le libellé finit déjà par `.`, `!`, `?` ou `…` (même règle que
  `phraseDuJet`).
- **Avance libre du prof** (`mode: 'libre'`) : une arrivée par le jet (`move` `fromDice`), carte comprise.
- La carte vit dans la cellule du plateau : elle se floute avec lui si une question s'ouvre — mais la question la
  ferme d'office.

## Contrats de test changés

- `tests-ui/gl/glOverlayQueue.test.jsx` : l'ordre fixe contient `case` entre `des` et `moment`.
- `tests-ui/gl/GLProjectionOlu.test.jsx` : `OLU_SE_TAIT` contient `case`.
- `tests-ui/gl/glProjectionColonne.test.js` : bloc `phraseDArrivee` retiré.
- Nouveaux test-id : `gl-projection-carte-case` (attributs `data-source`, `data-cote`, `data-vers`, `data-marker-id`),
  `gl-projection-carte-case-titre`, `-description`, `-effet`, `-puis`, `-anneau`, `-fermer` (pilotée) ;
  `gl-tenir-apres-jet-case` (tablette).
- Nouveaux fichiers : `tests-ui/gl/GLProjectionCarteCase.test.jsx` (29 tests), `e2e/gl-tenir-projection-carte-case.spec.js`.

## Migrations

Aucune.

## Banc

Régime **fumée** (le lot ne touche pas au moteur), une passe à la fin, base `foretmap_case_1_sim` : **vert**.

- `ensemble-unifie`, 5 exécutions × 2 classes, graine 14 : 10/10 `ok`, 0 erreur 5xx, 0 fuite de bourse, 0 assertion
  en échec. Attendus manqués **identiques** aux mesures de départ (`ETAT.md`) : moyenne P1 et P2 `equipesSousVoile`,
  `carnetComplet`, `partGnomes` ; P3 `equipesSousVoile` ; P4 `equipesSousVoile`, `partGnomes`, `doublePlafond` ;
  difficulté P1 aucun ; P2 et P3 `equipesSousVoile`, `partGnomes` ; P4 les mêmes et `doublePlafond`.
- `multi-appareils`, 5 exécutions, graine 14 : 5/5 `ok`, 0 erreur 5xx, 0 fuite de bourse ; attendus manqués
  `equipesSousVoile`, `partGnomes` (un de moins qu'au départ : variation d'une passe à l'autre).
- Comme au départ : 200 « mots du corpus » par exécution en mode `souple` (corpus, hors lot), interblocages InnoDB
  rejoués.

## Vérifications

- `npm run lint` : 0 erreur (300 avertissements, tous hors des fichiers du lot) ; `npm run format:check` : vert.
- `npm run test:ui` : 964 fichiers, 8 183 tests, tous verts (avant le lot, sur `tests-ui/gl`, un échec de délai
  hors lot sous charge : `GLQcmQuestionEditorPanel.photo.test.jsx`, passé ensuite).
- `npm test` : 7 842 tests, 7 833 réussis, 7 échecs **hors lot et connus** (mêmes que `cases-textes` : `api.test.js`
  — deux sur les stats, un sur les tâches —, relais média `remote-media`, « Polices locales »).
- `npm run test:content` : non lancé (le lot ne touche ni données ni catalogue).
- `NODE_ENV=production npm run build`, `npm run check:runtime` (« installation conforme »), `npm run check:bundle` :
  verts. **CSS de `gl.html` : 223,8 Ko avant, 223,8 Ko après** (tout le style du lot est dans `gl-tenir.css`). JS de
  l'écran de connexion G&L 358,3 Ko (plafond 363) ; ForêtMap inchangé (510,9 Ko).
- E2e sous le verrou (`chromium`) : `gl-tenir-projection-carte-case`, `gl-tenir-projection`,
  `gl-tenir-projection-plateau`, `gl-tenir-projection-pilotee`, `gl-tenir-tablettes`, `gl-tenir-tableau` :
  **10/10 verts**. Captures des autres lots restaurées ensuite.
- Garde-fous de style (`tests/inline-style-guard`, `color-tokens-guard`, `a11y-static-guard`, `breakpoints-guard`) :
  verts.
- Relecture : pas d'outil de sous-agent dans cette session ; grille de `.claude/agents/gl-relecteur-garde-fous.md`
  appliquée à la main sur le diff. Seul texte écrit : « Puis : {case}. Cette case ne se joue pas. » (mot pour mot,
  aucun mot de `glGardeFousCore`, testé) ; aucune ressource, aucune bourse, aucun nom d'élève ; toute attente a sa
  sortie (8 s, 12 s sans place dans la file, retenue des dés bornée par la vue) ; aucun évènement nouveau au
  journal. Aucun contenu scientifique changé : `gl-relecteur-science` sans objet.

## Pour les règles

`docs/GL_TENIR_A_DEUX_REGLES.md` mis à jour dans le lot, comme la fiche le permet : une phrase dans « La projection »
(la carte de la case ; et « la carte de la case » ajoutée à la liste des moments où Olu se tait) et une dans la carte
du moment (§ « Les dés, le jet, les réponses » : la description en italique sous la ligne de retour).

## À relire par Oliv

- Aucun texte nouveau écrit dans le code, sauf « Puis : {case}. Cette case ne se joue pas. » (`sources/textes.md`,
  § 2, mot pour mot). Tout le reste vient de la base (libellé, description) ou du moteur (`formatTenirCaseEffet`).
- **Libellés d'effet au « tu »** (`event_config_json.effects.*.label`, 16 textes, signalés par `cases-textes`) : **la
  carte ne les montre pas** — `effectSummary` en mode « Tenir » vient de `formatTenirCaseEffet`, qui n'emploie pas
  `label`. Rien à réécrire pour ce lot.
- Adresse : l'effet du moteur parle de « l'équipe » (troisième personne), les descriptions P2 à P4 disent « vous »
  (migration `412`) : aucune carte ne mélange « tu » et « vous ».

## À faire par Oliv après la vague

Rien (aucun réglage, aucun catalogue). À regarder en classe : la lisibilité de la carte du fond de la salle au
vidéoprojecteur (1 024 × 768), et si huit secondes suffisent pour lire une description de trois lignes.

## Ce que les lots suivants doivent savoir

- La cellule du plateau (`.gl-projection__board`) est désormais `position: relative` ; la carte y est une couche
  `position: absolute; inset: 0` (z-index 2), sans clic sauf la carte en pilotée.
- Le rang `case` est entre `des` et `moment` : un moment fort attend la fin de la carte (8 s au plus).
- `retourDuJet` rend `description` en plus (champ ignoré par les autres appelants).
- `e2e/gl-tenir-projection-carte-case.spec.js` écrit ses captures dans `docs/captures/gl-projection/case-1/` à chaque
  passage : à restaurer après les e2e, comme les autres dossiers.
- Captures « avant » : la même scène sans carte est `docs/captures/gl-projection/projection-4/jet-*.png`.
