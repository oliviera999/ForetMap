# Lot `textes-1` — Pages en Markdown, projection titrée, textes des sorts

Couloir `contenu` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort élevé.
Décisions : `DEC-115`, `DEC-116`, `DEC-117`. Audit : A3, A4, B12 (captures 12, 35, 40).

## Fichiers

Peut toucher : `src/gl/components/tenir/GLProjectionView.jsx`, `src/gl/components/tenir/GLCarnetClasseView.jsx`,
`src/gl/components/GLSeuilPagesVoyageur.jsx`, `src/gl/components/tenir/GLPeripetieOverlay.jsx`,
`src/gl/components/GLGlossaryMarkdown.jsx` (seulement pour l'exporter ou lui ajouter un mode « en ligne »),
`data/gl/tenir/sorts.json`, leurs tests, `tests/content/`.
Ne touche pas : la structure de « Mon sac » (`GLSeuilView.jsx`, lot `compte-2`), la tablette (`src/gl/components/tenir/GLTenir*`, couloir `tablette`).

## Étapes

1. **Le texte des pages se rend en Markdown** (`DEC-116`). Aujourd'hui, `<p>{page.texte}</p>` affiche les astérisques
   (`GLProjectionView.jsx` ≈ l. 489 ; aussi `GLCarnetClasseView.jsx` ≈ l. 114, `GLSeuilPagesVoyageur.jsx` ≈ l. 81,
   `GLPeripetieOverlay.jsx` ≈ l. 44). 58 des 250 pages de prod (`gl_lore_feuillets.texte`) portent un astérisque.
   Rends ces textes avec le rendu déjà employé par la page Histoire (`GLGlossaryMarkdown`, importé par
   `GLHistoryView.jsx`) : italique, gras, paragraphes ; aucun lien, aucune image, aucun HTML brut (pas de
   `dangerouslySetInnerHTML` sans le nettoyage existant). Si `GLGlossaryMarkdown` ajoute des liens de glossaire, garde
   ce comportement seulement là où il existe déjà ; sur la projection, pas de lien (texte lu du fond de la salle).
   Test (vitest) : une page `Un *mot* et **deux**.` s'affiche sans astérisque, avec `<em>` et `<strong>`, dans les
   quatre composants.
2. **La projection titrée par le monde** (`DEC-117`). Remplace `<h1>{state?.game?.name || 'Projection'}</h1>`
   (≈ l. 416) par « {Ordinal} monde · {nom du chapitre} » : ordinaux « Premier », « Deuxième », « Troisième »,
   « Quatrième » selon `plateau_number` 1 à 4 ; nom du chapitre = le titre du chapitre sans son préfixe
   « Chapitre N — » (« Chapitre 1 — Tropiques africains » → « Tropiques africains »). Sans plateau connu : le titre du
   chapitre tel quel ; sans chapitre : « La caravane ». Le nom de la partie n'apparaît plus en projection. Test.
3. **Les textes des sorts** (`DEC-115`). Dans `data/gl/tenir/sorts.json`, remplace `effet_court` des dix sorts par les
   textes du tableau « Textes des sorts posés en prod » de `docs/prompts/gl-interface/DECISIONS.md`, **mot pour mot**
   (ils sont déjà en prod depuis le 08/12 : la synchronisation au déploiement ne changera donc rien en base). Ajoute
   un test de contenu `tests/content/gl-sorts-textes-eleve.test.js` : aucun `effet_court` d'un sort `officiel` ne
   contient un identifiant interne (motif `/\b[a-z]+_[a-z_]+\b/`), ni « réglage », ni « revelee », ni « (réglage » ;
   chaque `effet_court` d'un sort de portée `equipe` dit « vous » ou « votre » ou ne s'adresse à personne, aucun ne
   dit « tu » ; un sort de portée `eleve` ne dit pas « vous ». Les sorts `propose` (non servis) sont hors du test ;
   liste leurs textes fautifs dans ton rapport (« À relire par Oliv ») sans les réécrire.

## Vérifications

`npm run test:ui`, `npm test`, `npm run test:content`, `npm run build`, e2e `gl-tenir-projection` (sous le verrou).
Captures après : `projection-cloture-1920x1080.png` (une page à astérisques en « À la prochaine séance »),
`carnet-classe-page-1280x800.png`.

## À poser en prod

Rien (les textes des sorts y sont déjà).
