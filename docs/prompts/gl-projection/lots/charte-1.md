# Lot `charte-1` — Un seul habillage pour tous les écrans élève : la table de jeu

Couloir `charte` · **vague 3** · attend : tous les lots des vagues 1 et 2 · banc : fumée · migration : — · Opus, effort
élevé. Décisions : `DEC-161` (Oliv : « Tout en table de jeu »), `DEC-162` (« L'or » : un seul bouton principal),
`DEC-164`. Audit : `claude/Audit_coherence_interface_GL_2026-12-16.md`, § 1, C1, C2, C8, C13, § 3.

## Constat

- Deux habillages : « table de jeu » (bois, parchemin, laiton, bouton or : connexion, choix d'équipe, tablette,
  projection, veillée, « Mon sac ») et « site » (barre verte, fond menthe, cartes blanches, pastilles sarcelle : barre du
  compte, carnet, nature, caravane, Marché, journal, fiche ouverte depuis la table, « Comprendre le jeu »). Le jeton
  `body.gl-table` et les feuilles `gl-table.css` / `gl-seuil.css` / `gl-veillee.css` portent le premier ; `gl-theme.css`
  le second.
- Trois boutons principaux (or, sarcelle, gris-bleu) ; 165 `<button>` natifs dans `src/gl` à côté de `GLButton`.

## Étapes

1. **Inventaire** des écrans élève (compte, tablette, téléphone, projection) et de leurs composants de mise en page ;
   captures **avant** de chacun en 1024 × 768, 1280 × 800 et 390 × 844 (`docs/captures/gl-projection/charte-1/avant/`).
2. **Un jeu de composants communs**, dans l'habillage table de jeu, avec ses jetons (couleurs de la direction
   artistique : parchemin #F2E8D5, sarcelle #013A40, ocre doré #C9A227, vert d'eau #52B788 ; tailles : corps 16 px,
   plancher 14 px ; rayons ; ombres) :
   - **le bandeau** (bois, plaque de titre, phase ou section en mots d'élève, séparateur « · ») — un seul modèle pour la
     tablette, la veillée, la projection et le compte ;
   - **la barre du compte** devient ce bandeau, avec les onglets en **plaques de laiton** (Mon sac, Le chemin, Le
     carnet, La nature, La caravane) ; au téléphone, la barre basse garde ses icônes peintes ;
   - **les onglets et filtres** en plaques (plus de pastilles sarcelle) ;
   - **la feuille** : un parchemin unique pour tout ce qui s'ouvre par-dessus (piste, fiche, mot, aide, sort,
     « Comprendre le jeu »), avec « Revenir au jeu » en bas (`coherence-1`) ;
   - **les boutons** (`DEC-162`) : principal **or** en relief (celui de « Lancer les dés »), secondaire en contour
     laiton, discret en lien ; désactivé = le même bouton estompé, le compte à rebours dedans (« Valider · 6 s ») ;
     `GLButton` porte ces variantes côté élève ; les `<button>` natifs côté élève passent par lui.
3. **L'appliquer** à tous les écrans élève : carnet, nature, caravane (Marché, journal), « Mon sac » (la page entière,
   plus une colonne de 380 px perdue au milieu), fiches et feuilles, « Comprendre le jeu », aide, connexion, choix
   d'équipe, attente ; « Le chemin » n'empile plus deux bandeaux (le bandeau du compte cède la place à celui de la
   tablette, ou l'inverse, un seul visible).
4. **Ce qui ne change pas** : la console du prof et l'administration gardent l'habillage « site » (outil de travail) ;
   ForêtMap n'est pas touché (`gl-theme.css` est propre à G&L ; un composant partagé se teste des deux côtés) ; aucun
   texte (c'est `coherence-1`), aucun comportement.
5. **Captures après**, mêmes écrans, mêmes tailles ; planche avant / après dans le rapport ; e2e `gl-*` verts (contrats
   de sélecteurs changés : liste-les) ; contrastes (`gl-table-contraste`) et typographie (`gl-table-typographie`) verts ;
   budget CSS de l'écran de connexion tenu (`css-1`).

## Fichiers

`src/gl/styles/**`, `src/gl/components/**` (mise en page et classes seulement), `src/gl/components/app/**` (barre du
compte), tests UI et e2e, `docs/reference/gl/*` si une capture y figure, `changelog.d/`, ton rapport.

## Fini quand

Tous les écrans élève dans un seul habillage, captures avant / après, plus aucun bouton principal sarcelle côté élève,
tests et banc verts.

## Recalé après les vagues 1 et 2 (orchestratrice, 18/12/2026)

Les quatorze autres lots sont sur `main` (v1.285.0, PR #881 et #882). Lis la section « Ce que les lots suivants
doivent savoir » des rapports `docs/prompts/gl-projection/rapports/*.md` que ce lot touche, en particulier `css-1`,
`coherence-1`, `cartes-1`, `roles-1`, `icones-1` et `allege-2`. Pour tous :
- Un style du jeu connecté va dans `gl-tenir.css`, `gl-table.css` ou une feuille chargée à la demande, jamais dans ce
  que charge l'écran de connexion (CSS 224,2 / 228 Ko ; JS 358,3 / 363). Ces deux feuilles l'emportent sur les
  feuilles partagées (`.shared-btn`…) à précision égale. Les jetons de `.gl-table` sont à la fin de `gl-theme.css`.
  Shell connecté : JS 922,3 / 950 Ko, CSS 340 / 342 Ko (`tests/gl-shell-lazy.test.js`) : 2 Ko de marge en CSS — un
  habillage commun doit remplacer des règles, pas s'y ajouter.
- Le flou derrière une question est le jeton `var(--gl-flou-question)`.
- `allege-2` : les panneaux, onglets et écrans du compte sont chargés à la demande
  (`src/gl/components/glMorceauxADemande.js`) : leurs feuilles aussi ; vérifie l'ordre des feuilles en build de prod.
- Les icônes passent par `GLPicto` (émoji en repli) ; les mascottes par `GLMascotAvatar` avec `imageSrc`.
- La console du prof et l'administration gardent l'habillage du site (`DEC-161`).
- Le shell exporte `DB_NAME=foretmap_test`, que dotenv n'écrase pas : exporte `DB_NAME` et `TEST_DB_NAME` à tes bases
  dédiées. Le scratchpad est partagé : travaille dans un sous-dossier au nom du lot. Ne fais pas tourner `npm test`,
  les e2e et le banc en même temps. Restaure `docs/captures/` après les e2e, sauf tes captures.
- Échec connu hors chantier : `e2e/a11y.spec.js`, `label-content-name-mismatch` sur `.user-badge` ForêtMap (déjà sur
  `main` avant le chantier) ; l'a11y des écrans G&L passe et doit continuer à passer.
