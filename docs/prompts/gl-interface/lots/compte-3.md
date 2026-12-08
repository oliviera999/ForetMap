# Lot `compte-3` — Le carnet, la validation, la nature, les mots

Couloir `compte` · vague 2 · attend : `compte-2` · banc : fumée · migration : — · Opus, effort élevé.
Décisions : `DEC-113`, `DEC-118`. Audit : B2, B3, B4, B5 (captures 50 à 56, 58).

## Fichiers

Peut toucher : `src/gl/components/GLSeleneCarnetView.jsx`, `src/gl/components/tenir/GLCarnetClasseView.jsx` (titres
et compteurs ; le rendu Markdown vient de `textes-1`), `src/gl/components/GLHistoryView.jsx` (titre),
`src/gl/components/GLContentPage.jsx`, `src/gl/components/GLSpeciesDetailModal.jsx`,
`src/gl/components/GLLoreGlossaryPopover.jsx`, `src/gl/components/GLJournalImportButton.jsx`,
`src/gl/components/GLLearningAcknowledgeButton.jsx`, `src/gl/components/GLEcosystemsView.jsx`, la grille des espèces
(`GLNatureView.jsx` et ses enfants), `src/gl/utils/glEcosystemSections.js`, `src/gl/utils/glEcosystemMarkdown.js`,
`src/gl/components/GLPlayerJournalView.jsx`, `src/gl/components/GLPlayerJournalReadModal.jsx`, leurs tests, e2e
`gl-player-journal`, `gl-histoire`, `gl-cinq-onglets`, `gl-content`.

## Étapes

1. **« Le carnet »** (captures 50, 51, 53). Sous-onglets : « Les pages de la caravane », « Mes pages », « Le récit ».
   - « Les pages de la caravane » (ex-« Carnet de la caravane ») : compteur « {t} pages tenues sur {p} · {f} trouvées »
     (inchangé sur le fond).
   - « Mes pages » : chaque ligne montre le **titre seul** (plus de code de tri « 1030 », de point « · » ni d'émoji
     collés) ; une page lue porte une marque discrète ; une page **non trouvée** s'affiche « Une page dort encore »,
     **sans son titre** ; compteur « {k} pages lues ». « Vue voyage / Vue liasse » deviennent des sous-onglets au
     style de la barre (pas des liens encadrés). Le titre de la vue reste « Carnet de Sélène ».
   - « Le récit » : le titre de la page devient « Le récit » (ex-« Histoire ») ; le reste ne change pas.
2. **Une action par ressource** (`DEC-118`). Partout où un élève voit « Marquer comme lu », « Marquer comme étudié »
   ou « Marquer comme appris » (fiche d'espèce, page, mot du glossaire, biome, récit), un seul bouton, **mot pour
   mot** « J'ai lu » ; s'il y a un conditionnement par question, la question s'ouvre comme aujourd'hui. La phrase
   « Marque-le comme appris (parfois après un court quiz) pour l'ajouter à ton journal. » disparaît (l'ajout au journal
   reste, sans phrase). « Le monde » et les écosystèmes ne portent plus de bouton de validation. Les routes ne changent
   pas (seulement les libellés et les boutons montrés).
3. **« La nature »** (captures 54, 55). Espèces groupées en « Les animaux » puis « Les plantes » (les champignons, s'il
   y en a, à part : « Les champignons »), sans sous-titres de classe (Amphibiens, Insectes, Mammifères…) ; nom commun
   **entier** sur deux lignes, jamais coupé ; le nom latin ne s'affiche plus sur la vignette (il reste dans la fiche).
   Sections des biomes : « Le biotope — milieu de vie » → **« Le milieu de vie »** ; « La biocénose — communauté du
   vivant » → **« Les êtres vivants qui y vivent »** (`glEcosystemSections.js`, `glEcosystemMarkdown.js` ; les clés
   internes ne changent pas). Le titre « Écosystèmes » devient « Les biomes », comme l'onglet.
4. **Mots** (`DEC-113`) dans « Mon journal » : « Feuillette ton carnet : articles et éléments appris… » devient
   « Feuillette ton journal : ce que tu as écrit et ce que tu as lu. Écris ce que tu veux, ou ajoute une page, une
   espèce ou un mot que tu as lu. Le prof peut le lire pour t'accompagner. » ; « Ton carnet est encore vide » → « Ton
   journal est encore vide » ; « maître du jeu » → « le prof » sur les écrans d'élève (`GLPlayerJournalView.jsx`,
   `GLPlayerJournalReadModal.jsx`). Ces deux textes sont nouveaux : mets-les aussi en « À relire par Oliv ».
5. **Tests et captures** : vitest (aucun code de tri ni émoji collé dans « Mes pages » ; page non trouvée sans titre ;
   un seul bouton « J'ai lu » ; aucun titre « biocénose » ni nom latin sur une vignette) ; e2e cités ; captures après :
   `carnet-mes-pages`, `carnet-pages-caravane`, `nature-especes`, `nature-biomes`, `journal-vide`.

## Vérifications

Régime fumée. Comme `compte-2`, plus `npm run test:content` (tests des mots du voyage).
