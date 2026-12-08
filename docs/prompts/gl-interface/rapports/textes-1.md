# Rapport du lot `textes-1` — Pages en Markdown, projection titrée, textes des sorts

**État** : faite

## Commits

- `62fc653` feat(gl): le texte des pages se rend en Markdown (DEC-116)
- `ded19fe` feat(gl): la projection titrée par le monde et le chapitre (DEC-117)
- `5aaea3e` feat(gl): les textes des sorts alignés sur la prod (DEC-115)
- `adf966a` chore(gl): e2e du Markdown des pages et du titre de projection, règles, changelog
- `72409fc` fusion de `origin/claude/gl-interface-integration` (ETAT.md seulement)
- (dernier) chore(gl): captures après et rapport

La session s'est arrêtée une fois sur une limite d'usage, après `5aaea3e` ; reprise au même
point, rien de refait.

## Étapes livrées

1. **Pages en Markdown** (`DEC-116`). Nouveau composant `src/gl/components/GLPageTexte.jsx` : il
   passe le texte à `GLGlossaryMarkdown` (le rendu de la page « Le récit » : `marked` puis
   DOMPurify), `allowImages={false}`, sans aucun terme de glossaire, après avoir retiré les
   balises HTML écrites dans le texte et réduit liens et images Markdown à leur libellé. Branché
   dans les quatre composants : `GLProjectionView` (carte « À la prochaine séance » / « La page du
   jour »), `GLCarnetClasseView` (page ouverte), `GLSeuilPagesVoyageur` (texte de l'amorce de « Ma
   Lettre »), `GLPeripetieOverlay`. Aucun de ces écrans n'avait de lien de glossaire : il n'y en a
   toujours pas.
2. **Projection titrée** (`DEC-117`). `titreDeProjection(game)` (exportée de
   `GLProjectionView.jsx`) : « {Ordinal} monde · {chapitre sans « Chapitre N — »} » d'après
   `chapter_plateau_number` (1 à 4) et `chapter_title`, déjà servis par `readGameState` ; titre du
   chapitre tel quel sans plateau connu ; « La caravane » sans chapitre. Le nom de la partie ne
   s'affiche plus.
3. **Textes des sorts** (`DEC-115`). Les dix `effet_court` recopiés mot pour mot du tableau de
   `DECISIONS.md` dans `data/gl/tenir/sorts.json`. Test `tests/content/gl-sorts-textes-eleve.test.js`
   (identifiants internes, « réglage », « revelee », adresse par portée, plus les dix textes
   exacts).

## Étapes écartées

Aucune.

## Choix faits sans demander

- Le rendu des pages passe par un petit composant `GLPageTexte.jsx` (nouveau fichier du couloir
  `contenu`) plutôt que par quatre appels à `GLGlossaryMarkdown` : la règle « sans lien, sans
  image, sans HTML brut » est écrite une fois. `GLGlossaryMarkdown.jsx` n'est pas modifié.
- « Aucun lien » : les liens `[mot](adresse)` et images `![mot](adresse)` gardent leur libellé, les
  balises HTML sont retirées avant le rendu. Reste possible : une adresse nue (`https://…`) écrite
  dans le texte d'une page deviendrait un lien par l'auto-lien GFM de `marked`. Aucune page du
  dépôt n'en contient ; pour l'empêcher tout à fait, il faudrait une option `allowLinks` dans
  `GLGlossaryMarkdown` ou `renderMarkdownToSafeHtml` (hors de ce lot).
- Seul `texte` passe en Markdown dans la page ouverte du carnet ; l'`incipit` reste en texte brut
  (la fiche ne nomme que le texte).
- « tu » se contrôle par les mots `tu`, `toi`, `ton`, `ta`, `tes` ; « vous » par `vous`, `votre`,
  `vos`. Un sort de portée `partie` (Choix, Grand Regard, Relais, Cordée) n'est soumis à aucune
  règle d'adresse, comme la fiche le dit.
- Lanterne (SL037) dit « se dessine sur le plateau » : contraire aux mots du voyage (« plateau »
  → « le paysage »), mais posé en prod et à recopier mot pour mot. Ajouté à
  `LISTE_BLANCHE_CATALOGUES` de `tests/content/gl-mots-du-voyage.test.js`, avec sa raison.
- Règles v4, § 3 (projection) : « Bandeau (partie, …) » devenait faux, réécrit (le monde et le
  chapitre, jamais le nom de la partie). `docs/reference/gl/guide-du-mj.md` ne nomme pas le titre
  du bandeau : rien à changer.

## Contrats de test changés

- `tests-ui/gl/GLProjectionView.test.jsx` : le `h1` attendu passe de « Classe 6e » à « Premier
  monde · Tropiques africains » (la partie du mode tableau porte désormais `chapter_title` et
  `chapter_plateau_number`) ; le test J1 attend « Tropiques africains » au lieu du nom de partie
  « Classe » ; nouveaux tests `titreDeProjection` et « DEC-116 ».
- Nouveau `tests-ui/gl/GLPageTexte.test.jsx` (composant + carnet, Lettre, péripétie).
- Classe CSS nouvelle sur le conteneur du texte : `.gl-page-texte` (un `div` qui porte les `p`
  du Markdown) ; les classes `gl-peripetie-overlay__texte` et `gl-seuil-spell__desc` passent du
  `p` à ce `div`.
- e2e : `gl-tenir-projection.spec.js` vérifie le titre du bandeau et une page à astérisques à la
  clôture ; nouveau `e2e/gl-carnet-page-markdown.spec.js` (page ouverte du carnet, 1 280 × 800).

## Migrations

Aucune.

## Banc

Régime fumée, une passe à la fin (base `foretmap_textes_1_sim`, graine 14, 5 exécutions).

- `ensemble-unifie` : **vert** — 10 exécutions sur 10 « ok » (deux classes), aucune violation
  d'invariant, aucune 5xx, aucun mot interdit, aucune bourse d'autrui. Attendus manqués :
  `equipesSousVoile`, `carnetComplet`, `partGnomes`, `doublePlafond` selon les plateaux (déjà
  manqués au départ ; le lot ne touche pas au moteur).
- `multi-appareils` : ERREUR_BANC identique au départ (5/5 à P1, séance 2, « ouverture » :
  « Tout accepter » : 0 session acceptée pour 4 équipes). Rien d'autre.

## Vérifications

- `npm run lint` (0 erreur), `npm run format:check` : verts.
- `npm run test:ui` : 7 640 / 7 641 ; le seul échec
  (`tests-ui/components/pedago/college-c3-FoodWebView.test.jsx`, ForêtMap) passe seul : instable
  sous charge, hors du lot.
- `npm test` : 7 684 / 7 697 hors ignorés ; échecs hors du lot, aucun ne touche un fichier du
  diff : `tests/remote-media.test.js` et polices (pas de DNS, connus), et
  `tests/api.test.js` (« assigned_count global »), `tests/student-referents-visibility.test.js`
  (3), trois tests « inscrits : mode group/self/all » — rejoués seuls, les quatre premiers
  échouent encore sur la base de ce lot, qui ne touche ni route ni `lib/` : à vérifier sur
  l'intégration.
- `npm run test:content` : vert (dont `gl-sorts-textes-eleve`, `gl-mots-du-voyage`).
- `NODE_ENV=production npm run build`, `npm run check:runtime`, `npm run check:bundle` : verts
  (écran de connexion ForêtMap 510,2 Ko pour un plafond de 511 : rien de ce lot n'y entre).
- e2e sous le verrou : `gl-tenir-projection.spec.js` et `gl-carnet-page-markdown.spec.js`, 2/2.
- Captures après : `docs/captures/gl-interface/textes-1/projection-cloture-1920x1080.png` et
  `carnet-classe-page-1280x800.png` (page à astérisques, rendue en italique et gras).
- Relecture : pas d'outil de sous-agent dans cette session ; grille de
  `.claude/agents/gl-relecteur-garde-fous.md` appliquée à la main sur le diff. Seul point :
  Lanterne « sur le plateau » (ci-dessous). Aucun contenu scientifique changé (la phrase du
  fennec n'existe que dans les e2e) : pas de relecture science.

## Pour le § 0 des règles

- `DEC-116` : le texte des pages (projection, carnet de la caravane, amorce de la Lettre,
  péripétie) se rend en Markdown, sans lien, sans image, sans HTML brut.
- `DEC-117` : la projection prend pour titre « {Ordinal} monde · {chapitre} », jamais le nom de
  la partie.
- `DEC-115` : les dix textes des sorts réécrits sont dans `sorts.json`, mot pour mot comme en prod.

## À relire par Oliv

- **Lanterne (SL037)**, texte posé en prod : « … se dessine sur le plateau, pour toute la
  caravane. » Les mots du voyage voudraient « sur le paysage ». Proposition : « La cachette de la
  page la plus proche de votre mascotte se dessine sur le paysage, pour toute la caravane. » (à
  poser en prod et dans `sorts.json` ensemble, puis retirer l'exception du test).
- **Sorts `propose` (non servis) fautifs au regard du nouveau test** : Lumière (SL050) — « au
  palier de cartes gardées (réglage lumiere_palier), la classe choisit : voile −5 ou sort de
  classe libre ; actif seulement si le réglage lumiere est vrai » (deux identifiants internes,
  « réglage », « la classe »). Les autres sorts `propose` (SL033, SL038, SL041, SL006, SL007)
  passent les règles.
- **Sorts officiels hors du tableau de `DEC-115`**, encore en style « note de règle »
  (minuscule, infinitif ou abréviation), sans faute au test : Relance (SL005), Farce (SL036),
  Abri (SL043), Relais (SL044), Pause (SL046), Rôle (SL047), Mentorat (SL027), Lettre (SL048).
  À réécrire au même ton que les dix si Oliv le veut.

## À faire par Oliv après la vague

Rien : les textes des sorts sont déjà en prod (la synchronisation au déploiement ne changera rien
en base). Vérifier seulement qu'il ne reste aucun écart sur le catalogue `sorts`.

## Ce que les lots suivants doivent savoir

- Pour afficher un texte de page ailleurs : `<GLPageTexte texte={…} className="…" />`
  (`src/gl/components/GLPageTexte.jsx`), qui rend un `div.gl-page-texte` contenant des `p`.
- `titreDeProjection` est exportée de `GLProjectionView.jsx`.
