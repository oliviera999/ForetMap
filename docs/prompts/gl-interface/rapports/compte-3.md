# Rapport du lot `compte-3` — Le carnet, la validation, la nature, les mots

**État** : faite

## Commits

- `547adfbe1` feat(gl): « Le carnet » — les pages de la caravane, « Mes pages » sans code ni émoji, « Le récit » (DEC-113, DEC-118)
- `964747d79` feat(gl): une seule action par ressource, « J'ai lu » (DEC-118)
- `b370f1d1d` feat(gl): « La nature » — les animaux, les plantes, les champignons ; « Le milieu de vie » (DEC-118)
- `5aaa7fb51` feat(gl): « Mon journal » — ton journal, le prof, « J'ai lu » (DEC-113)
- `7b0c8bf3f` chore(gl): e2e du carnet, de la nature et du journal ; captures après (lot compte-3)
- (dernier) chore(gl): rapport et entrée de changelog du lot compte-3

## Étapes livrées

1. **« Le carnet »**. Sous-onglets « Les pages de la caravane » (libellé de `GL_CARNET_SUB_TABS`), « Mes pages »,
   « Le récit ».
   - `GLCarnetClasseView` : titre « Les pages de la caravane », compteur « {t} pages tenues sur {p} · {f} trouvées »
     (accordé au singulier : « 0 page tenue sur 2 · 1 trouvée »). Le même composant sert le tiroir de la tablette :
     son titre y change aussi.
   - `GLSeleneCarnetView` (« Mes pages ») : chaque ligne montre le titre seul (`GLSelenePageRow`) ; une page lue
     (statut d'équipe `read` ou `held`) porte une marque discrète « lue », à part du titre ; une page non trouvée
     s'affiche « Une page dort encore », sans titre et **sans bouton** (elle ne s'ouvre plus, même par lien
     profond) ; compteur « {k} pages lues » (« 1 page lue ») ; « Vue voyage / Vue liasse » en sous-onglets
     (`gl-subtabs`, `role="tablist"` « Ordre des pages »). Le titre reste « Carnet de Sélène ». Le prof voit
     toujours tous les titres.
   - `GLHistoryView` : titre « Le récit ».
2. **« J'ai lu »** (`DEC-118`). Un seul bouton « J'ai lu » sur : la fiche d'espèce (`GLSpeciesDetailModal`), la page
   ouverte du carnet de Sélène (le bouton « Marquer comme lu » est retiré ; « J'ai lu » fait l'accusé, avec sa
   question s'il y en a une, puis passe la page « lue » pour l'équipe si elle ne l'était pas), la fenêtre de
   découverte d'une page (`GLFeuilletDiscoveryPopover`), le mot du glossaire (`GLGlossaryPopover`), le mot du
   lexique (`GLLoreGlossaryPopover`), le récit (`GLHistoryView`), une page de contenu (`GLContentPage`, défauts de
   `GLLearnAndImport`). « Le monde » (`slug = 'world'`) et les biomes (`GLEcosystemsView`) n'ont plus de bouton.
   La phrase « Marque-le comme appris… » ne s'affiche plus (`GLJournalImportButton` ne rend rien avant la
   lecture) ; « + Ajouter à mon journal » reste une fois la ressource lue. Aucune route changée.
3. **« La nature »**. `GLSpeciesCatalog` : « Les animaux », puis « Les plantes », puis « Les champignons »
   (`groupe` qui contient « champignon », « fungi », « mycète » ou « lichen », même saisi en `flore`), triés par nom
   commun, sans sous-titre de classe ; le nom commun s'affiche en entier (plus d'ellipse, deux lignes réservées,
   davantage si le nom est long) ; plus de nom latin sur la vignette (il reste dans la fiche). Biomes :
   `renameEcosystemHeadings` (`glEcosystemMarkdown.js`) affiche « Le milieu de vie » et « Les êtres vivants qui y
   vivent » à la place des deux titres longs (tiret court, moyen ou long ; le texte des chapitres et ses clés ne
   changent pas ; le découpage de `glEcosystemSections.js` lit toujours les titres tels qu'écrits). Titre « Les
   biomes ».
4. **Mots** dans « Mon journal » : l'intro et « Ton journal est encore vide » mot pour mot ; « Chargement de ton
   journal… » ; la seconde façon de remplir le journal réécrite (ci-dessous, à relire). `GLPlayerJournalReadModal` :
   seul un commentaire disait « maître du jeu » (écran du prof) ; il dit « le prof ».
5. **Tests et captures**. Vitest : `GLSeleneCarnetView` (aucun chiffre, point ni émoji dans la liste ; page qui
   dort sans titre ni bouton ; « {k} pages lues » ; sous-onglets ; un seul « J'ai lu »), `GLCarnetClasseView`,
   `GLCarnetView`, `GLContentPage` (« Le monde » sans bouton, autre page un seul « J'ai lu »),
   `GLEcosystemsView` (aucun bouton, aucun « biotope » ni « biocénose »), `GLSpeciesCatalog` (familles, ordre,
   champignons, aucun nom latin ni `h4`), `glEcosystemMarkdown` (`renameEcosystemHeadings`),
   `GLJournalImportButton` (neuf), `GLPlayerJournalViewMots` (neuf). e2e neuf `gl-carnet-nature-mots` (les cinq
   écrans, 1 280 × 800, nom long non coupé mesuré) ; e2e cités rejoués : `gl-player-journal`, `gl-histoire`,
   `gl-cinq-onglets`, `gl-content`, plus `gl-carnet-page-markdown`, `gl-seuil`, `gl-tenir-tableau`, `gl-mon-sac`
   (22 passés, 2 ignorés d'origine). Captures après : `docs/captures/gl-interface/compte-3/carnet-mes-pages.png`,
   `carnet-pages-caravane.png`, `nature-especes.png`, `nature-biomes.png`, `journal-vide.png` (les « avant » sont
   les captures 50 à 56 de l'audit).

## Étapes écartées

Aucune.

## Choix faits sans demander

- **« J'ai lu » garde sa fenêtre de confirmation** (case « Je confirme avoir lu et compris… », puis « Confirmer »)
  et sa question éventuelle : la fiche ne change que les libellés et les boutons montrés ; la confirmation est le
  flux d'aujourd'hui.
- **Libellé une fois lu : « ✓ Lu »** partout (était « ✓ Appris », « ✓ Étudié », « Histoire lue ✓ »), pour qu'un
  compteur et un bouton disent le même mot. Infobulle du récit : « Récit lu ».
- **« Mes pages », page lue** = statut d'équipe `read` ou `held` (une page tenue a été lue). C'est ce que la liste
  sert ; le compteur compte ces pages-là.
- **Une page qui dort ne s'ouvre plus** dans « Mes pages » : ouverte, elle redisait son titre (et un texte « 🔒 Page
  non découverte… »). Les filtres « Tous / Trouvés / Verrouillés » sont gardés tels quels (la fiche n'en parle
  pas) ; le filtre « Verrouillés » montre donc des lignes « Une page dort encore ».
- **« J'ai lu » d'une page ne redescend pas une page tenue** : le passage « lue » pour l'équipe n'est envoyé que si
  la page n'est ni `read` ni `held` (la route `…/read` écraserait `held`).
- **Biomes** : sans bouton, l'ajout d'un biome au journal disparaît aussi (il n'était possible qu'après l'accusé).
- **Champignons** reconnus par le `groupe` (la table n'a que `faune` et `flore`) ; les lichens y sont rangés.
- **Tuile d'espèce** : la pastille au survol dit « Lue » (était « Étudiée ») ; liste du glossaire « ✓ Lu · » (était
  « ✓ Appris · »).
- **Visite guidée** (`glDiscoveryTour.js`) : l'étape « Marquer comme appris » s'intitule « J'ai lu » (son texte
  ne change pas).
- **Aide par défaut de « Mon journal »** (`data/gl/help.default.json`, `tab:my-journal`) : le premier point disait
  « clique « Marquer comme appris » » ; il est réécrit (à relire).

## Fichiers d'autres couloirs touchés (modification minimale)

`src/gl/constants/app-runtime.js` (un libellé), `src/gl/constants/glDiscoveryTour.js` (un titre),
`src/gl/components/GLFeuilletDiscoveryPopover.jsx`, `GLGlossaryPopover.jsx`, `GLGlossaryView.jsx` (libellés),
`src/gl/styles/gl-theme.css` (carnet et tuile d'espèce ; budget CSS inchangé, 358,6 / 360 Ko),
`data/gl/help.default.json` (une puce), e2e `gl-carnet-page-markdown`, `gl-seuil`, `gl-tenir-tableau`, tests-ui
`GLTeamSessionView`, `GLGlossaryPopover`, `glAppShellHelpers`, `GLCarnetView`, `tests/content/gl-mots-du-voyage`
(libellé du sous-onglet).

## Contrats de test changés

- Sous-onglet : « Les pages de la caravane » (était « Pages de la caravane ») ; un `getByRole('tab', { name:
  /Pages de la caravane/ })` ne le trouve plus (majuscule).
- Titres : « Le récit » (était « Histoire »), « Les biomes » (était « Écosystèmes »), « Les pages de la caravane »
  (était « Carnet de la caravane »).
- Boutons : « J'ai lu » (apostrophe droite) remplace « Marquer comme lu / appris / étudié » ; état fait « ✓ Lu ».
- Test-id neufs : `gl-selene-page-dort`, `gl-selene-page-lue`, `gl-selene-pages-lues`, `gl-carnet-classe-compteur`,
  `gl-species-famille-animaux|plantes|champignons`, `gl-journal-intro`.
- Compteurs : « {t} page(s) tenue(s) sur {p} · {f} trouvée(s) » (était « {t}/{p} pages tenues · {f} trouvées ») ;
  « {k} page(s) lue(s) » (était « {n} trouvés / {m} du chapitre »).

## Migrations

Aucune.

## Banc

Régime fumée, `--runs 5 --seed 14`, base `foretmap_compte_3_sim` (jamais la prod). Rapports : `reports/gl-sim/2026-12-09-*`.

- **ensemble-unifie** : 10/10 ok, 0 échec, 0 erreur 5xx, 0 fuite de bourse, invariants vérifiés. Les attendus manqués (`equipesSousVoile`, `partGnomes`, `carnetComplet` en moyenne P1-P2, `doublePlafond` en P4, `difficulte` P1) sont les mêmes qu'au départ : le lot ne touche ni aux règles ni aux libellés serveur.
- **multi-appareils** : ERREUR_BANC identique au départ (P1, séance 2, ouverture, « Tout accepter » : 0 session acceptée).

## Vérifications

- `npm run lint` : 0 erreur. `npm run format:check` : vert.
- `npm run test:ui` : vert (les tests G&L touchés sont mis à jour, et deux fichiers neufs : `GLJournalImportButton`, `GLPlayerJournalViewMots`).
- `npm test` : seuls les 4 échecs connus de `tests/remote-media.test.js`, plus des échecs instables dans `tests/api.test.js` (ForetMap seul : stats/me, logs de tâche, assigned_count), qui changent d'un passage à l'autre. Le lot ne touche aucun fichier serveur.
- `npm run test:content` : 273 passés, 0 échec.
- `NODE_ENV=production npm run build` puis `check:bundle` : JS 510,1/511 Ko, CSS 358,6/360 Ko (inchangés). `check:runtime` : conforme.
- e2e : le nouveau `gl-carnet-nature-mots` passe, et les e2e voisins (player-journal, histoire, cinq-onglets, content, carnet-page-markdown, seuil, tenir-tableau, mon-sac) donnent 22 passés et 2 ignorés.
- Fusion de `origin/claude/gl-interface-integration` (d54be0da2) : seulement la version et ETAT.md, sans code, donc pas de nouveau passage.
- Migrations : aucune.

## Relecture

Aucun outil de sous-agent dans cette session : grille de `.claude/agents/gl-relecteur-garde-fous.md` (et
`-science.md` pour le rangement des espèces et les titres des biomes) appliquée à la main sur le diff. Rien de
bloquant : aucun mot de `glGardeFousCore` dans les textes neufs, « tu » partout sur « Mon journal », aucun
« Non »/« Faux », aucun nom pour l'oiseau ; les champignons sont rangés hors des plantes (exact) ; « Les êtres
vivants qui y vivent » et « Le milieu de vie » sont les mots de la fiche. Restent, déjà là et hors de la fiche, des
écrans qui mêlent « vous » et l'élève (voir « Ce que les lots suivants doivent savoir »).

## Pour le § 0 des règles

- « Le carnet » : « Les pages de la caravane », « Mes pages », « Le récit » ; une page non trouvée se dit « Une page
  dort encore », sans son titre ; « Mes pages » compte les pages lues (`DEC-113`, `DEC-118`).
- Une ressource se valide par un seul bouton, « J'ai lu » (fiche, page, mot, récit) ; « Le monde » et les biomes ne
  se valident pas (`DEC-118`).
- « La nature » range les espèces en animaux, plantes, champignons ; les biomes se lisent « Le milieu de vie » et
  « Les êtres vivants qui y vivent » (`DEC-118`).

## À relire par Oliv

Textes de la fiche (nouveaux, mot pour mot) :
- « Feuillette ton journal : ce que tu as écrit et ce que tu as lu. Écris ce que tu veux, ou ajoute une page, une
  espèce ou un mot que tu as lu. Le prof peut le lire pour t'accompagner. »
- « Ton journal est encore vide. Deux façons de le remplir : »

Textes que j'ai dû écrire (propositions) :
- Seconde façon de remplir le journal : « **Ajoute ce que tu as lu** — sur une page, une fiche d'espèce ou un mot,
  touche « J'ai lu », puis « + Ajouter à mon journal ». » (était « Importe un élément appris — sur la page d'un
  feuillet… clique « Marquer comme appris »… »).
- « ✓ Lu » (état fait de « J'ai lu ») ; « Récit lu » (infobulle) ; « lue » (marque d'une page lue) ; « Lue »
  (pastille d'une tuile d'espèce).
- « · toutes les pages sont tenues » à la fin du compteur des pages de la caravane (était « · carnet complet » :
  « carnet » ne désigne plus que le Carnet de Sélène).
- « Chargement de ton journal… ».
- Aide de « Mon journal », premier point : « • Geste clé : sur une page, une fiche d'espèce ou un mot, touche « J'ai
  lu » (parfois après une courte question qui vérifie la lecture). »
- Visite guidée de « Les espèces », titre de l'étape : « J'ai lu ».

## À faire par Oliv après la vague

- Aide « Mon journal » : le texte par défaut change dans `data/gl/help.default.json` ; il ne s'affiche que si
  l'aide de prod n'a pas de surcharge pour `tab:my-journal` (réglage `gl_settings`, clé de l'aide). En cas de
  surcharge, la réécrire depuis « Contenus → Aide ».
- Rien à poser en prod, aucun catalogue à synchroniser.

## Ce que les lots suivants doivent savoir

- Laissés tels quels (hors fiche, pour `fin-1`) : « Carnet de la caravane · {t}/{p} pages tenues » à la projection
  (`GLProjectionView.jsx`, l. 801) ; l'en-tête de « Mes pages » « Pages éparses du voyage — découvertes sur la carte
  et lectures du passeur. » (« passeur » relevé par l'audit, B3) et « Sélectionnez une page dans la liste. »
  (« vous ») ; « Biodiversité » et « Écosystèmes de ce chapitre » dans « Les espèces » ; « Ce chapitre explore
  plusieurs écosystèmes. Choisissez… » dans « Les biomes » ; les aides par défaut `tab:ecosystemes` (biotope,
  biocénose) et `tab:biodiversite` (« Marque une fiche comme apprise ») ; `docs/API.md` (§ conditionnement) cite
  encore « Marquer comme lu/appris/étudié » (texte commun avec ForetMap, routes inchangées).
- `src/gl/utils/glFeuilletProgressLabels.js` n'est plus utilisé par l'écran (il garde son test) : code mort à
  retirer.
- `GLTutorialsView` (« Marquer comme appris ») n'est pas touché : la vue est réservée au prof.
- `GLLearnAndImport` a un rappel `onAcknowledged` neuf, et ses libellés par défaut sont « J'ai lu » / « ✓ Lu ».
