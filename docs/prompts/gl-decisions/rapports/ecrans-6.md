# Rapport du lot ecrans-6 — Les mots du voyage à l'écran, « Mon sac », la visite d'Olu, le fond du plateau

## État

`faite`.

## Commits

| Commit      | Étape                                                              |
| ----------- | ------------------------------------------------------------------ |
| `a02ad1424` | ecrans-6.1 — les mots du voyage à l'écran d'un élève (+ test)      |
| `a7a347de0` | ecrans-6.2 — la visite d'Olu se tient                              |
| `b51cfaf81` | ecrans-6.3 — le plateau sort de la nuit                            |
| `9ff67c56d` | ecrans-6.4 — « Mon sac » : le nom (+ règles § 1, skill)             |
| dernier     | changelog.d, captures, rapport                                     |

Branche créée depuis `origin/claude/gl-decisions-integration` (`9c53ad7a9`, fusion d'ecrans-5).

## Étapes livrées

- **6.1** — Le tableau de la fiche, mot pour mot (apostrophe typographique gardée dans le code). Les
  onglets : « Le chemin », « La caravane », « Le lexique du voyage », « Mes pages », « Ma bourse et mes
  progrès », icône 📜 de « L'aventure ». Les trois phrases hors tableau (session d'équipe, sortilège en
  attente, connexion) posées telles quelles ; le champ de connexion accepte toujours l'e-mail. Balayage
  (ci-dessous) et test `tests/content/gl-mots-du-voyage.test.js`.
- **6.2** — Tout dans `src/gl/context/GLTourContext.jsx` (+ deux lignes d'`AppGL.jsx`) : le moteur partagé
  `src/shared/hooks/useGuidedTour.js` **ne change pas** (ForêtMap inchangé, `check:bundle` à 509,9 Ko comme
  au départ).
  1. Nouvelle propriété `paused` = `tourOuvertPourMoi || ecranEquipePleinEcran` : aucun démarrage
     automatique ; une visite partie **seule** se ferme quand le tour s'ouvre (une visite demandée par le
     « ? » reste).
  2. Changement d'onglet ou de sous-onglet : la visite en cours se ferme. Si elle n'était pas vue avant de
     démarrer, la marque « vu » que le moteur pose au démarrage est retirée : en mémoire (`nonVus`) et dans
     le stockage, recorrigé après chaque écriture du moteur tant que la visite n'a pas été rejouée ; rejouée,
     la marque revient (stockage compris).
  3. Une visite par onglet principal : le premier sous-onglet visité d'un regroupement (La nature,
     L'aventure, Le monde G&L, La caravane) joue son parcours ; les autres se taisent dès qu'un parcours du
     regroupement est vu. Le « ? » rouvre tout.
  4. Vitrine `?demo=parents` : la mémoire des visites (`gl_discovery_seen_demo_v1`) n'est plus effacée à
     chaque entrée, mais une fois par session du navigateur (drapeau `sessionStorage`
     `gl_discovery_demo_session_v1`, constante dans `AppGL.jsx`).
  5. Bulles `welcome › what`, `welcome › where`, `maps › intro`, `maps › reperes`, `rules › lire` et leurs
     `bodyTeacher`, mot pour mot ; titre du parcours `maps` « Le chemin ». Plus de « vitalité », de cœurs ni de
     « Clique, tu verras bien » dans les bulles d'élève.
- **6.3** — `.gl-board` : `radial-gradient(120% 90% at 50% 45%, var(--gl-color-primary) 0%, #04191b 100%)`,
  liseré `rgba(201, 162, 39, 0.4)`. `.gl-board-action--display` : son liseré `#bae6fd` devient le même doré ;
  son fond (clair, texte sombre) garde son contraste propre, il ne dépend pas du plateau. Pastilles d'équipe :
  fond sombre déjà (`rgba(15, 23, 42, 0.72)`), lisibles sur le nouveau fond. Test
  `tests/gl-board-fond-css.test.js`.
- **6.4** — Le tableau, mot pour mot, plus les deux phrases hors tableau. Aucun identifiant, aucune classe,
  aucun test-id ne change ; `GL_SEUIL_TAB.id` vaut `seuil` (assertion dans le test de contenu). La règle
  `\bSeuil\b` (majuscule) entre au test.

## Étapes écartées, constats revérifiés

- `GLQcmPopover.jsx` (« Lexique lore : ») : écarté, déjà corrigé — le libellé n'est plus dans ce fichier ; il
  vit dans `src/shared/qcm/QcmPreviewModal.jsx` (aperçu du prof, « ne touche pas »).
- « · touchez le plateau pour fouiller » : aucune chaîne équivalente n'a survécu (fiche : rien à remplacer).
- La ligne d'Olu de `GLTeamSessionView.jsx` (l. 217) n'existe plus (lot ecrans-4) : seul `OLU_LIGNE_COMPTES`
  de `tenirTextes.js` change.
- Numéros de ligne : tous décalés de quelques lignes depuis `b8b5344`, chaque chaîne retrouvée.
- **❤ (cœur)** : rien à retirer. Toutes les occurrences du chemin d'un élève en « Tenir » sont déjà gardées
  par une condition que « Tenir » ne remplit pas : `cout_coeurs > 0` (`GLSpellCatalog`, `GLSpellPopover`),
  `gainCoeur > 0` (`GLFeuilletPopover`), `heartsTradable` (`GLMarketView`, `GLMarketPlacePanels`),
  `gemmesSeules` faux (`GLStatsView`), `required.hearts > 0` (`GLSpellCastRosterSection`,
  `GLSpellCastWizard`, unité `'❤️'` du champ `hearts`), et le serveur retire `healthPoints` du roster d'une
  partie « Tenir » (`lib/glSpellCast.js`, l. 1067 ; `routes/gl/games/roster.js`, l. 56).

## Le registre élève du test, et comment il a été reconstruit

Le balayage de la fiche (`git grep` des mots sur la liste de répertoires et de fichiers qu'elle donne) rend
266 lignes hors commentaires. Pour séparer ce qui s'affiche du reste, j'ai écrit un extracteur (repris dans le
test) : il parcourt chaque source caractère par caractère, saute les commentaires, relève les littéraux (y
compris les gabarits, sans leurs `${…}`) et le texte JSX, puis écarte les littéraux écrits comme des
identifiants, les valeurs d'attributs ou de clés muettes (`className`, `data-testid`, `key`, `id`,
`bodyTeacher`, `bodyMj`, …), les chemins d'import et les littéraux comparés. Le test se vérifie lui-même sur un
petit source d'exemple (commentaires, identifiants, `bodyTeacher` écartés ; texte JSX, `title` gabarit gardés).

**Fichiers retenus** (`REGISTRE_ELEVE`) : `src/gl/components/tenir/*` sauf `GLClassLinkEntry.jsx` et
`GLEquipeAppareils.jsx` (avant le miroir) ; `src/gl/components/defis/*` sauf `GLDefisConsolePanel.jsx` (prof) ;
`src/gl/components/spell-cast/*` ; `GLSeuilView`, `GLSeuilGardeRobe`, `GLSeuilPagesVoyageur`, `GLMarketView`,
`GLMarketPlacePanels`, `GLSpellCastWizard`, `GLSpellCastResultPopover`, `GLSpellCatalog`, `GLSpellPopover`,
`GLSpellsView`, `GLFeuilletDiscoveryPopover`, `GLFeuilletPopover`, `GLGlossaryPopover`,
`GLLoreGlossaryPopover`, `GLQcmPopover`, `GLVirtualDicePopover`, `GLZoneContentPopover`,
`GLVoyageurGainToast`, `GLAppBanners`, `GLStatsView`, `GLSeleneCarnetView`, `GLProfileModal` ;
`src/gl/utils/glTenirMoment.js`, `glJournalImportMeta.js`, `glPlayerJournalEmbed.js` ;
`src/gl/hooks/useGLVoyageur.js` ; `src/gl/constants/tenirTextes.js`, `glRewardsOlu.js`, `glDiscoveryTour.js`,
`app-runtime.js` ; `src/gl/AppGL.jsx`. Plus l'aide par onglet (`data/gl/help.default.json`, `title` et `body`,
hors `tab:discovery`, `tab:parents` et les cinq onglets du prof) et les champs visibles des catalogues de
`data/gl/tenir/` (`texte`, `effet_court`, `description`, `consigne`, `titre`, `question`, `feedback_*`,
`correction`). 51 sources en tout (le compte diffère des « 56 » de l'ancien texte, liste introuvable).

**Laissé hors du registre, et pourquoi** : `GLAuthView.jsx` (avant le miroir, deux chaînes changées
seulement), `GLClassLinkEntry.jsx`, `GLEquipeAppareils.jsx`, `parents/*` (avant le miroir) ;
`GLDefisConsolePanel.jsx`, `mj/*`, `admin/*`, `settings/*` (prof) ; `GLMarkerEffectPopover.jsx` (fenêtre
d'effet de case du jeu classique, appliquée par le prof : « Si vous l'appliquez », « Appliquer les effets
(MJ) », vitalité) ; `GLJoueursView.jsx` (lot ecrans-8 : son `aria-label="Les joueurs"` reste, à reprendre par
ce lot).

**Remplacements du balayage** (un mot du lexique, au-delà du tableau) : « sur le plateau » → « sur le chemin »
(`GLSeuilView` ×3, `AppGL`) ; « Sondez le plateau » → « Sondez le paysage » (`glTenirMoment`) ; « carnet de la
classe » → « carnet de la caravane » (`tenirTextes`) ; « Le royaume s'en souvient. » → « Le monde s'en
souvient. » (`glRewardsOlu`) ; feuillet → page (`GLSeleneCarnetView` ×6, `GLFeuilletPopover`,
`GLFeuilletDiscoveryPopover`, `GLMarketView` « Pages 📜 » et « Une page donnée est recopiée… »,
`glJournalImportMeta` « Page de Sélène ») ; MJ → prof (`GLAppBanners` ×2, notification « Narration du prof »
d'`AppGL`, `GLSpellCatalog` « Le prof peut en choisir… », `GLMarketView` « Le prof et l'équipe
pédagogique… ») ; classe → caravane (`GLMarketView` ×4, `GLStatsView`, libellé de peuple « Caravane » des
sorts de classe dans `GLSpellCastPickers`) ; « Plateau N » → « Monde N » (repli de `GLDefisView`) ; « Mes
statistiques » → « Ma bourse et mes progrès » (`GLStatsView`, `GLProfileModal`, `AppGL`) ; « Chargement des
statistiques… » → « Chargement… » ; « Solde actuel sur ton compte joueur » → « … sur ton compte » ;
« Relis ton Carnet de Sélène » → « Relis tes pages » ; « lexique lore » → « lexique du voyage ». Visite
d'Olu (élève) : « Le monde, pas la séance », « Tu es dans « La caravane » : le forum, le marché, ta bourse et
tes progrès… », « même quand la caravane ne joue pas », « Les pages que ton équipe a retrouvées… », « lu par
la caravane — et par le prof », « pages retrouvées », titres « Mes pages », « Le lexique du voyage », « Ma
bourse et mes progrès », « Le journal de séance ». Aide par onglet : titres alignés sur les onglets ; feuillet
→ page ; MJ → prof ; classe → caravane ; « partie » → « séance » ; corps de `tab:rules` repris des mots
d'Oliv de la bulle `rules › lire` (« le tour, les pages, les gemmes, les sorts ») ; dans `tab:my-journal`,
« (feuillet, espèce, …, page) » → « (page du carnet, espèce, …, page) ».

## Liste blanche du test

Écrans ou branches du prof : « Console MJ » (onglet du prof), parcours `mj` de la visite, bandeau « Vue
joueur (aperçu) » (« Voir comme » du prof), toute la vue « classe » de `GLStatsView` (mode `class`, réservé au
prof : « Statistiques des joueurs », filtre « Classe », totaux de classe, recherche de joueur, repli
« Joueur #n »), « Aucun joueur assigné… Assignez… depuis la console MJ » (`GLSpellCastRosterSection`).
Jeu classique : `VITALITY_HISTORY_HINT` de `GLStatsView`. Avant le miroir : parcours `discovery` (« Le plateau
de démonstration », Mode Découverte des invités) et deux bulles du parcours `parents`. Récit :
`glPlayerJournalEmbed.js` « ex. Seuil ». Phrases à réécrire (ci-dessous) : cinq phrases de `GLMarketView`, les
replis « Joueur » de `GLMarketView` et `GLMarketPlacePanels`, « Seuls ces joueurs peuvent alimenter le
sortilège. » Catalogues : `olu-pf-comptes` (attente du lot contenu-5), `olu-14`, `ep-III-03`
(`questions-lecture.json`), `SL027` et `SL050` (`sorts.json`), `classement.consigne` (`trame-reparer.json`).
Une exception qui ne sert plus fait échouer le test.

## Choix faits sans demander

- « partie » (absent du test, présent dans la décision) devient « séance », mot gardé du lexique, là où il
  désigne la séance de jeu : « Le Marché est fermé pour cette séance. », « … pas ouverts pour cette séance. »,
  « … dans cette séance. » (sorts), « Chargement de la séance… » (tablette), aide et visite.
- « royaume » → « monde » dans une ligne d'Olu (`glRewardsOlu`), comme la bulle `welcome › what` d'Oliv.
- « Feuillet de Sélène » → « Page de Sélène » (méta d'import de « Mon journal »).
- Captures : « après » seulement (barre d'onglets, « Mon sac », plateau) ; le thème par défaut seul (aucun
  thème de chapitre posé sur la base locale).
- Visite d'Olu : une visite fermée par le passage à la tablette d'équipe (tour ouvert) n'est pas comptée vue ;
  une visite rouverte par le « ? » n'est fermée que par un changement d'onglet.

## Contrats de test changés

- Onglets : « Mon sac », « Le chemin », « La caravane », « Le lexique du voyage », « Mes pages », « Ma bourse
  et mes progrès » — `e2e/gl-responsive-accessibility`, `gl-seuil`, `gl-foundations`, `gl-market`,
  `tests-ui/gl/GLAdventureView`, `GLMondeView`, `GLJoueursView` (sous-onglet), `GLTopBar`, `glModeSeance`.
- Connexion : libellé « Ton pseudo » — `e2e/gl-intro`, `gl-responsive-accessibility`,
  `tests-ui/gl/GLAuthView`.
- « Moi, en voyage », « Rejoindre le chemin », « Mon sac est l'espace personnel de l'élève… » —
  `e2e/gl-seuil`, `tests-ui/gl/GLSeuilView`.
- Dialogue « Ma bourse et mes progrès » — `e2e/gl-stats`, `tests-ui/gl/GLStatsView` (« Chargement… »).
- « Pour l'instant, regardez le chemin. », « Sondez le paysage : touchez un dessin. » —
  `tests-ui/gl/GLTenirEcranEquipe`, `GLTenirMoment`, `glTenirMoment`, `e2e/gl-tenir-sonde`,
  `gl-tenir-tableau`.
- `title` « Cette page : Trouvé », « Page non découverte » — `tests-ui/gl/GLSeleneCarnetView`.
- « Narration du prof : » — `tests-ui/gl/GLAppBanners`. « Monde 1 » — `tests-ui/gl/GLDefiPlayer`. Dialogue
  « Page : Ours polaire » — `tests-ui/gl/GLLearnAndImport`, `GLSpeciesDetailModal`.
- Ligne d'Olu des comptes — `tests-ui/gl/GLTeamSessionView`, `GLTenirEcranEquipe`.
- Visite d'Olu : textes `welcome`, `maps` ; nouveaux cas (tour ouvert, changement d'onglet, sous-onglet, « ? »)
  — `tests-ui/gl/GLTourContext`.
- Fond de `.gl-board` — `tests/gl-board-fond-css.test.js`. Aucun test-id ne change.

## Migrations

Aucune.

## Banc

Régime **fumée**, une passe à la fin (base `foretmap_ecrans_6_sim`, `gl:sim:db` relancé avant chaque
scénario). **Vert.**

- `ensemble-unifie --runs 5 --seed 14` : 10 exécutions sur 10 menées à leur fin, 0 échec, 0 réponse 5xx,
  0 fuite de bourse, 0 assertion en défaut.
- `multi-appareils --runs 5 --seed 14` : 5 sur 5, 0 échec, 0 réponse 5xx, 0 fuite de bourse, 0 assertion en
  défaut.
- Mots interdits (mode `souple`) : seul « corbeau » est relevé, dans le corpus des pages de Sélène
  (`feuillet`, `feuilletRevealed`, `replay`, évènements de lecture) — le nom commun que les pages de Sélène
  portent par décision ; rien dans un texte d'interface.
- Attendus (avertissements) : `ensemble-unifie` moyenne P1 8/11 et P2 7/10 (`equipesSousVoile`,
  `carnetComplet`, `partGnomes`), P3 8/10, P4 8/11 (`doublePlafond`) ; difficulté P1 10/10, P2 7/9, P3 8/9,
  P4 8/10 ; `multi-appareils` P1 10/12 (`equipesSousVoile`, `partGnomes`). Ce lot ne touche pas au moteur ni
  aux réglages : les écarts avec `banc-main-d65dca4.txt` (`carnetComplet` et `equipesSousVoile` en plus à
  certains plateaux) viennent du code déjà fusionné dans l'intégration, pas de ce lot.

## Vérifications

- `npm run lint` : 0 erreur (318 avertissements, déjà là) ; `npm run format:check` : vert.
- `npm run test:ui` : 888 fichiers, 7 035 tests, tous verts.
- `npm test` (base `foretmap_ecrans_6_test`) : 7 227 verts, 7 rouges hors G&L et hors de ce lot —
  `tests/api.test.js` (2 à 3 tests ForêtMap qui changent d'une passe à l'autre : stats élève, journaux de
  tâche, `assigned_count`) et `tests/remote-media.test.js` (relais média et polices : réseau sortant). Aucun
  des fichiers en cause ne charge un fichier de ce lot.
- `npm run test:content` : 258 verts. **Incident** : cette première passe est partie sans la surcharge de
  `DB_NAME`, donc sur `foretmap_test` (la base de test partagée exportée par le shell) ; la relance sur ma base
  a été refusée par le garde-fou des tests (nom de base « dev »), et `npm test`, qui inclut les assertions qui
  lisent la base, est passé sur `foretmap_ecrans_6_test`. Le nouveau test et `gl-adresse-ecran-equipe` sont
  statiques (sans base).
- `NODE_ENV=production npm run build` puis `npm run check:runtime` : conforme ; `npm run check:bundle` :
  **509,9 Ko** (plafond 510), inchangé — aucun code ajouté à l'écran de connexion de ForêtMap.
- e2e (sous `/tmp/gl-decisions-e2e.lock`, `--project=chromium`) : `gl-seuil`, `gl-responsive-accessibility`,
  `gl-foundations`, `gl-market`, `gl-demo-modes`, `gl-guest-discovery`, `gl-tenir-tablettes`,
  `gl-tenir-projection`, plus `gl-stats`, `gl-intro`, `gl-tenir-sonde`, `gl-tenir-tableau` (contrats changés) et
  une spécification de captures temporaire (non versionnée) : **28 sur 28 verts**. Captures des autres lots
  réécrites par les e2e remises en place (`git checkout`).
- Captures « après » : `docs/captures/gl-decisions/ecrans-6/apres-barre-onglets.png`,
  `apres-mon-sac.png`, `apres-plateau-fond.png` (base locale sans image de plateau : on voit le fond seul ; les
  étiquettes de repère sans fond se lisent moins bien sur le sombre qu'elles ne le faisaient sur le bleu — sans
  objet sur un plateau peint, à regarder par le lot ecrans-7).

## Relecture

Pas d'outil de sous-agent dans cette session : grille de `.claude/agents/gl-relecteur-garde-fous.md` appliquée
à la main sur le diff (`src`, `data`). `findForbiddenString` passé sur chaque ligne ajoutée : aucun mot
interdit ; aucun « Non », « Faux », « Raté » ; adresse : chaque écran d'équipe touché reste au « vous »
(`GLTeamSessionView` : « Réessayez dans un moment. » ; `tenirTextes` ; `glTenirMoment`), chaque écran de
compte au « tu » ; `tests/content/gl-adresse-ecran-equipe.test.js` vert. Aucun contenu scientifique changé :
`gl-relecteur-science` sans objet.

## Pour le § 0 des règles

- 24/11/2026 (I5, I6, I9, « Mon sac ») : les mots du voyage à l'écran d'un élève après la connexion (monde,
  chemin, paysage, caravane ; ni plateau, ni classe, ni joueur, ni MJ, ni feuillet, ni statistiques) ;
  « Mon sac » nomme l'espace personnel de l'élève ; la visite d'Olu ne démarre jamais pendant un tour, se
  ferme au changement d'onglet, une par onglet principal ; le plateau sur fond sombre de la couleur du monde,
  liseré doré. Garde-fou 13 (§ 1), test `tests/content/gl-mots-du-voyage.test.js`.

## À relire par Oliv

- Phrases « Mon sac » (application de la règle) : « Ton sac s'ouvre… » ; « Mon sac est l'espace personnel de
  l'élève : il montre son niveau et son expédition. » (lu par le prof) ; « … dans ta garde-robe, dans ton
  sac. » ; ligne d'Olu de la tablette « Le Marché et « Mon sac » s'ouvrent depuis le compte de chacun. » ;
  « Ton sac ne s'ouvre pas pour l'instant. » ; réglage du prof « Mon sac (l'espace personnel de l'élève) » et
  « … les couper depuis Mon sac. » ; titre de `GLStatsView` « Niveau … ».
- « ex. Seuil » (recherche de « Mon journal ») : laissé, faute de consigne.
- « Ma bourse et mes progrès », sans l'émoji 📊 de l'ancien titre.
- Les cinq bulles d'Olu réécrites (6.2) ; « Le « ? », en bas à droite de chaque écran » : à vérifier sur
  l'écran (le bouton d'aide de G&L).
- Remplacements du balayage (liste plus haut), en particulier « Relis tes pages », « Le monde s'en
  souvient. », « Caravane » (libellé des sorts de classe), « Monde N », « Chargement… », « Le journal de
  séance », « Le monde, pas la séance ».
- **Phrases proposées** (en liste blanche du test, non posées) :
  - `GLMarketView` : « Dès qu'un joueur coche « J'accepte »… » → « Dès que l'un de vous deux coche
    « J'accepte »… » ; « Aucun autre joueur actif dans la caravane. » → « Aucun autre camarade actif dans la
    caravane. » ; « Les offres sont figées : un joueur a coché… » → « Les offres sont figées : l'un de vous a
    coché… » ; « L'autre joueur a accepté. » → « Ton camarade a accepté. » ; « En attente de l'autre
    joueur. » → « En attente de ton camarade. » ; repli de pseudo « Joueur » → « Camarade » (aussi
    `GLMarketPlacePanels`).
  - `GLSpellCastRosterSection` : « Seuls ces joueurs peuvent alimenter le sortilège. » → « Seuls les élèves
    de ce peuple peuvent alimenter le sortilège. »
  - Catalogues (hors de ce lot) : `olu-14` « … vous pouvez sonder le plateau. » → « … sonder le paysage. » ;
    `SL027` (Mentorat) « tu expliques à la classe » → « tu expliques à la caravane » ; `SL050` (Cordée ?)
    « la classe choisit : voile −5 ou sort de classe libre » → « la caravane choisit… » ; `trame-reparer`
    « Range les 6 espèces du plateau » → « … de ce monde » ; `questions-lecture` `ep-III-03` « un feuillet vide
    dans son carnet » : question de lecture sur le texte de la voyageuse, à garder si la page dit « feuillet ».
- Visite `market` (prof) : `bodyTeacher` « les cœurs sont bloqués par défaut » laissé (texte du prof hors de
  l'étape 6.2).
- `hub-adventure` et `history` : « quand j'ai perdu le fil » (« perdu » est un préfixe de la liste des mots
  interdits) — hors de ce lot, signalé.
- Noms de sceaux et `titres.json` au masculin seul : hors de ce lot (fiche).

## À poser en prod

Rien.

## À faire par Oliv après la vague

- Ouvrir la vitrine `?demo=parents` dans un navigateur privé : une seule visite d'Olu par onglet principal.
- Si l'aide par onglet ou les bulles d'Olu ont des surcharges en base (Contenus), les aligner à la main : ce
  lot ne change que les textes par défaut du dépôt.
- Poser les quatre thèmes de chapitre si ce n'est pas fait : le fond du plateau prend leur couleur.

## Ce que les lots suivants doivent savoir

- **contenu-5** : retirer l'exception `olu-pf-comptes` de `LISTE_BLANCHE_CATALOGUES`
  (`tests/content/gl-mots-du-voyage.test.js`) en posant dans `olu-lignes.json` le texte du repli :
  « Le Marché et « Mon sac » s'ouvrent depuis le compte de chacun. » Les autres exceptions de catalogue
  (`olu-14`, `SL027`, `SL050`, `trame-reparer`, `ep-III-03`) attendent un avis d'Oliv.
- **ecrans-8** : `GLJoueursView.jsx` garde `aria-label="Les joueurs"` (fichier du lot ecrans-8) ; l'icône de
  l'onglet « Mon sac » reste l'émoji 🌗. Toute vue ajoutée au compte d'un élève entre dans `REGISTRE_ELEVE`.
- **ecrans-7** : le fond de `.gl-board` est le repli quand la table est coupée.
- **fin-1 / fin-2** : les autres lignes des règles qui disent « Seuil » ; docs de référence. Table « ancien
  libellé → nouveau » : Le Seuil → Mon sac ; Cartes → Le chemin ; Les joueurs → La caravane ; Lexique lore →
  Le lexique du voyage ; Carnet Sélène → Mes pages ; Statistiques / Mes statistiques → Ma bourse et mes
  progrès ; Moi, voyageur → Moi, en voyage ; Lumière / Carnet de la classe → Lumière / Carnet de la caravane ;
  Identifiant (pseudo ou e-mail) → Ton pseudo ; icône 🗡️ → 📜 (L'aventure).
- `GLTourProvider` accepte `paused` ; la mémoire « non vu » d'une visite fermée de force vit dans le
  contexte G&L, pas dans le moteur partagé.
