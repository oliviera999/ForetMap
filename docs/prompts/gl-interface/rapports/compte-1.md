# Rapport du lot `compte-1` — Téléphone, connexion, choix d'équipe, une seule gemme

**État** : faite

## Commits

- `aa3fa8f` chore(gl): test de montage d'AppGL (barre et commandes) avant le lot compte-1
- `2f518c6` feat(gl): GLGemme, une seule gemme dans la barre (DEC-114)
- `111dbb8` feat(gl): téléphone — cinq onglets en bas, commandes dans la barre du haut (DEC-111)
- `84ce5d9` feat(gl): tutoriel d'Olu une fois par compte, jamais sur une tablette d'équipe (DEC-111)
- `4b1a91f` feat(gl): connexion — une porte, une rangée de liens discrets, accroche réécrite (DEC-112)
- `3c2646e` fix(gl): la gemme se dimensionne par une propriété personnalisée (garde du style en ligne)
- `88b5136` feat(gl): choix d'équipe en grille 2 × 2, attente avec son décompte (DEC-112)
- `97e9d3d` feat(gl): captures du lot compte-1, liens de connexion lisibles, bois du choix d'équipe sur toute la fenêtre
- `17fef8f` fusion de `origin/claude/gl-interface-integration` (lot textes-1, sans conflit)
- `cf9407d` fix(gl): choix d'équipe sur une colonne au seuil canonique 640 px
- `2f5a42e` fusion de `origin/claude/gl-interface-integration` (lots medias-1 et tablette-1 ;
  conflit résolu dans `gl-tenir.css` : mes règles d'attente gardées, sélecteur
  `.gl-tenir-question__choisir` de tablette-1 repris)
- `111d505` fix(gl): tests du décompte et de la relecture sur une horloge entièrement simulée
- `c90182a` feat(gl): barre du bas à 80 px, libellés entiers ; changelog et rapport du lot
- (dernier) fusion de `origin/claude/gl-interface-integration` (lot exploit-1 : scripts
  d'exploitation et leurs tests seulement, sans conflit ; `tests/auto-deploy-cron.test.js` et
  `tests/ops-crontab-check.test.js` verts, banc non rejoué : aucun code de l'application)

La session s'est arrêtée une fois sur une limite d'usage, après `88b5136` ; reprise au même point.

## Étapes livrées

1. **GLGemme** (`DEC-114`). `src/gl/components/GLGemme.jsx` : image `GL_icone_gemme` de la
   médiathèque (1 em par défaut, `alt=""`, `aria-hidden`), repli 💎 tant que l'image manque. Le
   côté passe par la propriété `--gl-gemme-cote` (garde du style en ligne). Remplace le jeton de
   la barre du haut (`GLVitalityCounts`, boutons d'ajustement).
   **💎 restants sous `src/gl` (hors admin et console, pour fin-1)** :
   - `components/GLJetonGemme.jsx:14` (jeton de verre, encore servi ailleurs, dont le tiroir des
     bourses de « Tenir ») ;
   - `components/GLMarketView.jsx:192, 252, 357` ;
   - `components/GLSpellCastWizard.jsx:290` ; `components/GLSpellCatalog.jsx:11` ;
     `components/GLSpellPopover.jsx:152` ;
   - `components/GLStatsView.jsx:108, 202, 209, 423` ;
   - `components/spell-cast/GLSpellCastPickers.jsx:53` ;
     `components/spell-cast/GLSpellCastRosterSection.jsx:58, 103, 224` ;
   - `components/tenir/GLSortsParMoment.jsx:10` ;
   - `utils/glSpellCastRules.js:158, 174` (textes de coût) ;
   - côté prof seulement (laissés) : `GLMarketPlacePanels.jsx`, `mj/*`, `settings/*`,
     `utils/glSettingsForm.js`.
2. **Téléphone** (`DEC-111`). « Comprendre le jeu » (icône de 40 px dans une cible de 44 px,
   repli texte sur deux lignes) et la cloche sont dans la barre du haut, à droite
   (`GLTopBar`, prop `actions`, `data-testid="gl-topbar-actions"`) pour tout écran d'élève ;
   aucun `FloatingDock` sur l'écran d'un élève. Barre du bas : les cinq onglets dès qu'il y en
   a cinq au plus (`GL_BOTTOM_NAV_MAX_TABS`), sans « Plus » ni tiroir ; hauteur fixe
   `--gl-bottom-nav-height` (80 px) + zone sûre, marge basse égale. Icône peinte de 24 px
   au-dessus du mot, libellé sur deux lignes au plus. En 360 et 390 px, les cinq tiennent et
   aucun libellé n'est coupé (e2e, avec les vraies icônes semées par medias-1). La bulle d'Olu de la carte du moment, amenée à l'écran, reste entière au-dessus
   de la barre (e2e).
3. **Tutoriel d'Olu** (`DEC-111`). Jamais sur une tablette d'équipe (`enabled` refusé quand
   `isTeamSession`) ; mémoire **par compte** dans le stockage local
   (`gl_discovery_seen_v1:<userType>:<userId>`, `glTourStorageKeyFor`), avec reprise unique de
   l'ancienne clé de l'appareil par le premier compte ; l'accueil, commencé, compte comme vu et
   ne repart plus à chaque onglet. « Refaire la visite d'Olu » relance la visite de l'onglet, ou
   l'accueil s'il n'y en a pas.
4. **Connexion** (`DEC-112`). Ordre titre / accroche / phrase d'appel / sous-titre ; sous
   « Franchir le miroir », une rangée de liens discrets soulignés de 44 px : « Mot de passe
   oublié ? », « J'ai le code de la classe », « Découvrir sans compte », « Continuer avec
   Google » (s'il est permis). « Revoir l'intro » sous la carte, à côté de « Vos données » ;
   plus de numéro de version. Accroche « Tout un monde vivant, à regarder de près. » ; test :
   aucune accroche avec « disparaisse » ni « avant qu'il ».
5. **Choix d'équipe et attente** (`DEC-112`). Grille 2 × 2 (une colonne jusqu'à 640 px), sans
   défilement en 1280 × 800 (e2e), sans « Actualiser » : la liste se relit seule toutes les
   60 s et au retour de l'écran au premier plan. Attente : nom de l'équipe, puis mot pour mot
   « Votre demande attend une réponse. Elle s'éteint dans {mm:ss}, puis elle repart toute
   seule. », décompte réel (durée renvoyée par le serveur, 2 min). Matière de la table de jeu :
   fond `GL_table_bois` sur toute la fenêtre, contenu sur parchemin, équipes sur cartes de papier.
   **Vérifié : le serveur ne renvoie pas la demande** (`lib/glGuestToken.js`, route
   `/api/gl/class-link/demande`) : à l'échéance, la tablette affiche « Votre demande s'est
   éteinte. Touchez votre équipe pour la renvoyer. » et revient au choix de l'équipe.
6. **Tests et captures**. vitest (gemme, barre de cinq onglets, absence de flottant sur l'écran
   d'un élève, dock gardé pour le staff, tutoriel non monté sur une tablette d'équipe, mémoire
   par compte, liens de connexion, accroche, décompte, relecture de la liste, table de jeu) et
   les e2e `gl-cinq-onglets`, `gl-table-connexion-vitrine`, `gl-responsive-accessibility`,
   `gl-tenir-tablettes`. Captures dans `docs/captures/gl-interface/compte-1/` :
   `connexion-1280x800`, `connexion-390x844`, `choix-equipe-1280x800`, `attente-1280x800`,
   `telephone-tour-390x844`, `telephone-barre-390x844`.

## Étapes écartées

Aucune.

## Choix faits sans demander

- « Continuer avec Google » entre dans la rangée de liens discrets (même poids que les autres).
- La quatrième de couverture reste dépliable sous l'en-tête.
- Une colonne **jusqu'à 640 px** et non « sous 600 px » : 600 n'est pas un seuil permis dans
  `gl-tenir.css` (`tests-ui/utils/breakpoints.test.js`) ; 640 est le seuil canonique voisin.
- Le staff (admin, MJ) garde son dock flottant : la règle « aucun flottant » vise l'écran d'un
  élève.
- La barre du bas prend tous les onglets dès qu'il y en a cinq au plus (règle par le nombre, pas
  par le rôle) ; au-delà, l'ancien « Plus » revient.
- Écran du code de classe : la table de jeu est allumée (aucune session, donc modules
  inconnus ; prop `modules` prévue).
- Relecture de la liste des équipes à 60 s : avant toute session la tablette n'a pas de jeton
  pour le temps réel, et `/api/gl/class-link/open` est plafonnée comme une connexion
  (300 / 15 min / adresse, toute la classe derrière la même adresse).
- Le tutoriel d'Olu concilie `DEC-054` (une visite par onglet) et `DEC-111` (une fois par
  compte) : l'accueil passe une fois par compte ; les visites d'onglet restent, par compte.
  Conséquence visible : sur la vitrine des parents (`?demo=parents`, mémoire à part), l'accueil
  d'Olu s'ouvre et n'est plus coupé par le premier changement d'onglet.
- Les liens de connexion échappent au style des boutons nus de `.gl-form`
  (`:not(.gl-btn, .gl-auth-lien)` dans `gl-theme.css`) : sans cela ils devenaient des boutons
  pleins blancs sur bleu.
- Barre du bas à 80 px (au lieu de 72) : avec les icônes peintes de medias-1 et la police de la
  table (15 px), « La caravane » sur deux lignes était coupée en 390 px.
- Modifications minimales hors couloir : `src/gl/styles/gl-tenir.css` (gouttière du dock de
  l'écran d'équipe remplacée par un simple `padding-bottom`, styles du choix d'équipe),
  `tests-ui/gl/GLSeuilView.test.jsx` (sélecteur de la gemme), docs de référence
  (`presentation.md`, `guide-du-mj.md`, `roles-et-connexion.md`).

## Contrats de test changés

- `data-testid="gl-gemme"` remplace `.gl-jeton-gemme` dans la barre (GLTopBar, gl-table-jeton,
  GLSeuilView).
- Nouveaux : `gl-topbar-actions`, `gl-auth-liens`, `gl-class-link-decompte`.
- Barre du bas : plus de bouton « Plus » ni de feuille « Navigation » pour un élève
  (`gl-table-navigation`, `gl-cinq-onglets`, `gl-responsive-accessibility`).
- « Comprendre le jeu » se cherche dans la bannière (`getByRole('banner')`), plus dans un dock.
- Attente de tablette : `/Licornes A : en attente/` → texte « Votre demande attend une
  réponse… » ; expiration `/Personne n'a répondu à temps/` → « Votre demande s'est éteinte.
  Touchez votre équipe pour la renvoyer. » ; plus de bouton « Actualiser » sur le choix
  d'équipe.
- `gl-table-connexion-vitrine` : la vitrine des parents referme d'abord l'accueil d'Olu
  (Échap) avant de toucher un onglet.
- Mémoire des visites : clé `gl_discovery_seen_v1:<userType>:<userId>` (la fixture e2e qui écrit
  `gl_discovery_seen_v1` reste valable grâce à la reprise de l'ancienne clé).

## Migrations

Aucune.

## Banc

Régime fumée, une passe à la fin (après la fusion), `GL_SIM_DB=foretmap_compte_1_sim`.

- `ensemble-unifie` : **vert**, 10/10 exécutions menées au bout, aucune violation, aucune 5xx,
  aucun mot interdit. Attendus manqués identiques aux mesures de départ (`ETAT.md`) :
  moyenne P1 8/11, P2 7/10, P3 8/10, P4 8/11 ; difficulté P1 10/10, P2 7/9, P3 8/9, P4 7/10
  (equipesSousVoile, carnetComplet, partGnomes, doublePlafond, comme au départ). Aucun manqué en
  plus.
- `multi-appareils` : ERREUR_BANC identique au départ (5/5, P1, séance 2, phase « ouverture »,
  « Tout accepter » : 0 session acceptée pour 4 équipes), et rien d'autre.
- Passé deux fois : après la première fusion, puis après la seconde (medias-1 et tablette-1),
  mêmes résultats.

## Vérifications

Après la seconde fusion :

- `npm run lint`, `npm run format:check` : verts.
- `npm run test:ui` : vert (7 697 tests). Une première passe sous charge a fait tomber mes deux
  tests du décompte (horloge à demi simulée) : réécrits sur une horloge entièrement simulée
  (`111d505`).
- `npm test` : échecs hors du lot, qui varient d'une passe à l'autre, tous côté ForêtMap
  (`tests/api.test.js` tâches et statistiques, `tests/tasks-group-visibility.test.js`,
  `tests/security-access-controls.test.js` R9) ou d'environnement (`tests/remote-media.test.js`
  ×3 et polices des fiches : pas de DNS dans le conteneur, déjà connus). Aucun ne touche
  `src/gl`, `routes/gl` ni `lib/gl*` ; le lot ne modifie aucun fichier serveur. La garde du
  style en ligne, tombée sur `GLGemme` à la première passe, est corrigée (`3c2646e`).
- `npm run test:content` : vert.
- `NODE_ENV=production npm run build`, `npm run check:runtime` : verts.
- `npm run check:bundle` : vert, JS 510,2 Ko (plafond 511, non relevé), CSS 358,6 Ko
  (plafond 360).
- e2e (sous le verrou) : `gl-cinq-onglets`, `gl-table-connexion-vitrine`,
  `gl-responsive-accessibility`, `gl-tenir-tablettes` : 12/12 verts.
- Relecture : aucun outil de sous-agent dans cette session ; grille de
  `gl-relecteur-garde-fous` appliquée à la main sur les textes nouveaux ou changés (aucun mot
  de `glGardeFousCore`, « vous » à l'équipe sur la tablette, « tu » à l'élève sur la connexion,
  pas de point médian, aucune attente sans sortie : la demande s'éteint seule et l'écran revient
  au choix d'équipe). Seul point : la contradiction « repart toute seule » (ci-dessous).
  `gl-relecteur-science` sans objet (aucun contenu scientifique touché).

## Pour le § 0 des règles

- La gemme d'un écran d'élève se rend par `GLGemme` (image `GL_icone_gemme`, repli 💎), jamais
  par un 💎 en dur.
- Sur l'écran d'un élève, aucune commande flottante : « Comprendre le jeu » et la cloche vivent
  dans la barre du haut (`GLTopBar`, prop `actions`).

## À relire par Oliv

- **Contradiction** : le texte d'attente imposé dit « puis elle repart toute seule », mais le
  serveur ne renvoie pas la demande ; à l'échéance, la tablette dit « Votre demande s'est
  éteinte. Touchez votre équipe pour la renvoyer. ». Proposition : soit retirer « , puis elle
  repart toute seule » du texte d'attente, soit ajouter le renvoi automatique côté serveur
  (lot moteur).
- Visite d'Olu, étape « Où me retrouver » : « « Comprendre le jeu », en haut à droite de chaque
  écran. » (était « en bas à droite »).
- Hors fiche, gardés tels quels mais catastrophistes à la lumière de la nouvelle accroche : la
  phrase d'appel « De l'équateur au pôle, réécris le monde vivant avant qu'il ne s'efface. » et
  la fin de la quatrième de couverture « … avant qu'il ne disparaisse. ».
- Les deux accroches restantes (« Le carnet s'efface. Le voyage commence. », « Quatre mondes,
  une année, un carnet à sauver. ») n'ont pas été touchées.

## À faire par Oliv après la vague

- Rien à poser : `GL_icone_gemme` et `GL_icone_comprendre` sont dans `data/gl/medias-table/` et
  semées au démarrage par le lot medias-1 (vérifié par `tests/content/gl-medias-table.test.js`).

## Ce que les lots suivants doivent savoir

- `GLTopBar` accepte `actions` (nœud rendu à droite dans tous les chromes) ; `AppGL` y passe la
  cloche et `GLHelpDock` pour un écran d'élève (`commandesEnBarre`), le staff garde
  `FloatingDock`.
- `GLBottomNav` : `onOpenDrawer` facultatif ; sans lui, classe `gl-bottom-nav--tous`.
- `GLTourProvider` : props `storageKey` (par compte) et `legacyStorageKey` ; l'accueil
  (`GL_WELCOME_TOUR_KEY`) n'est jamais remis « non vu » et survit à un changement d'onglet.
- `GLClassLinkEntry` : prop `modules` (table de jeu), export `formatDecompte`.
- `.gl-form button` ne stylise plus `.gl-auth-lien`.
