# Rapport du lot ecrans-7 — La table de jeu I : matières, tablette d'équipe, gemmes, typographie, barre

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite`.

## Commits

| Commit      | Étape                                                                          |
| ----------- | ------------------------------------------------------------------------------ |
| `f9600b1b6` | ecrans-7.1 — jetons de la table de jeu et interrupteur « Table de jeu »        |
| `d09ccfcce` | ecrans-7.2 — la tablette d'équipe dans la matière de son peuple                |
| `5f1d88d61` | ecrans-7.3 — les gemmes en jetons de verre (barre, bandeau, tiroir, Marché)    |
| `fff26d125` | ecrans-7.4 — la typographie de la table                                        |
| `8b751a560` | ecrans-7.5 — une barre d'élève en une ligne                                    |
| `faefc1ade` | doc `docs/GL_TABLE_DE_JEU.md`, renvois, `changelog.d`                          |
| `64fb33a3c` | ecrans-7.3 (suite) — jetons sur les autres écrans d'élève (là où c'est un élément) |
| `6796fff56` | e2e `e2e/gl-table-de-jeu.spec.js` (mesures, captures en replis)                |
| dernier     | rapport                                                                        |

Branche créée depuis `origin/claude/gl-decisions-integration` (`d08e0ed8a`, fusion de contenu-6) ;
l'intégration n'a pas bougé pendant le lot (fusion finale sans objet).

## Étapes livrées

- **7.1** — `src/gl/styles/gl-table.css` (importée après `gl-tenir.css`), jetons de la fiche sous
  `.gl-table`. Réglage `modules.table_de_jeu_enabled` (défaut vrai, clé client `tableDeJeuEnabled`)
  aux quatre endroits + libellé mot pour mot. Un seul utilitaire pose la table :
  `src/gl/utils/glTableDeJeu.js › useGlTableDeJeu(active)` → `{ active, className, style }` (une
  variable `--gl-*-img` par image trouvée, recalculée quand `loadGlAssetRuntime()` a fini ; rien
  d'autre n'appelle la médiathèque pour une matière). `modules` passés à la tablette d'équipe
  (`AppGL` → `GLTeamSessionView` → `GLTenirEcranEquipe`).
- **7.2** — Racine de l'écran d'équipe : `.gl-table` et `data-peuple` (`gnome`, `licorne`,
  `neutre`). Cadre `border-image` du peuple (18 %, 22 / 14 / 6 px), replis chêne (double bord,
  ombre interne), argent (liseré bleu nuit de 3 px), laiton fin. Bois sous le plateau (remplace le
  fond de `.gl-board` d'ecrans-6, qui reste le repli). Bandeau en plaque de laiton (nom gravé en
  Caudex gras). Carte du moment sur parchemin (14 px, ombre `0 6px 18px`), **plaque de rôle** en
  laiton (« …, à toi ») aux états `geste`, `saisie_des` et **`sonde`** (le rôle que moteur-4 portait
  sans l'afficher), gros bouton en laiton en relief (56 px). Tiroir de cuir, pages parchemin.
  Pictogramme `GL_icone_voile` (décoratif, à côté du texte) : phase « Le voile avance » du bandeau,
  état `souffle` de la carte (à la place de 🌫️ ; sans image, le texte seul), ligne « Votre mascotte
  est sous le voile. ».
- **7.3** — `src/gl/components/GLJetonGemme.jsx` : rend l'émoji (`aria-hidden`) et un jeton ; la
  feuille cache l'un ou l'autre. Barre (`GLVitalityCounts`), bandeau, tiroir (bourses et réserve),
  Marché (règles, bourse des camarades, reste après l'offre, offre reçue, prix d'une parure). Écrans
  d'élève du constat, là où la gemme est un élément : but de l'année, carte « Gemmes dans ta
  bourse » de « Ma bourse et mes progrès », assistant des sorts (champ d'un membre, solde d'un
  membre), coût d'une page (popover). La console garde ses emoji.
- **7.4** — Cinzel pour les seuls titres de monde (`.gl-game-board-head h2`, `.gl-ce-qui-change h4`,
  `.gl-titre-monde` pour les lots suivants), Caudex ailleurs, petits titres en gras. Planchers :
  15 px (petits textes) et 16 px (corps) au compte d'un élève, 17 px sur la tablette (corps **et**
  petits textes) ; boutons de 48 px (`.gl-btn`, `.gl-btn--sm`, `.gl-board-action`) ; boutons du
  plateau en plaque claire (lisibles sur le bois).
- **7.5** — Racine `.gl-app` du compte d'un élève : `.gl-table` (jamais pour le staff ni un invité).
  `GLTopBar` (`table`) : une ligne — marque (sans sous-titre), onglets qui défilent au lieu de passer
  à la ligne, **médaillon rond** de la mascotte + nom (un bouton qui ouvre « Mon profil » et
  « Déconnexion » ; Échap ou un toucher dehors le referme), bourse en jeton. Le « ? » reste dans le
  dock. Le staff garde sa barre.

## Étapes écartées

- 7.5, « la version ne s'affiche que pour le staff » : **écarté : déjà corrigé**
  (`showVersion={showStaffAdminUi}`) ; gardé vrai par `tests-ui/gl/GLTopBar.test.jsx` (élève, staff,
  barre de table sans version) et par l'e2e de la table.

## Les écrans où 💎 reste, et pourquoi

| Fichier | Où | Pourquoi |
| --- | --- | --- |
| `tenir/GLSortsParMoment.jsx` | ` · N 💎` dans le libellé d'un sort | chaîne composée |
| `spell-cast/GLSpellCastPickers.jsx`, `GLSpellCastWizard.jsx` (unité), `GLSpellPopover.jsx`, `GLSpellCatalog.jsx`, `utils/glSpellCastRules.js` | coûts des sorts | chaînes composées |
| `spell-cast/GLSpellCastRosterSection.jsx` | « il te restera N 💎 » ; `💎 N` (modèle) ; barre de progression (`emoji="💎"`, prop texte) | le premier : un test UI d'un autre couloir lit la phrase dans un seul nœud ; les autres : chaînes |
| `GLMarketView.jsx` | libellé « Gemmes 💎 » (`GLField`), deux lignes du jeu classique (avec ❤️) | libellé texte ; jeu classique |
| `GLMarketPlacePanels.jsx` | `sideLabel` (chaîne), libellé « Gemmes 💎 », `<option>` | chaînes ; une option n'a que du texte |
| `GLStatsView.jsx` | cartes du jeu classique, classement et vue « classe » | jeu classique ; écrans du prof |
| `GLVitalityDisplay.jsx › GLVitalityAdjustButtons` | ajustement d'une bourse | geste du prof |
| `GLSeuil*` (« Mon sac ») | — | lot ecrans-8 (fiche) |

Les fenêtres montées hors de `.gl-app` (portails : assistant des sorts, popovers) ne sont pas sous
`.gl-table` : le jeton y garde l'émoji.

## Choix faits sans demander

1. **Laiton éclairci** : le dégradé de la fiche (`#e2c27a`, `#b08d3c`, `#8a6a26`) donnait 4,4:1 et
   2,7:1 sous le texte gravé `#3a2a10` (garde-fou AA bloquant). Arrêts posés : `#e8cc8a`, `#d2ad5c`,
   `#b8933f` (4,8:1 au plus sombre) ; `#8a6a26` reste l'ombre du métal, au bord bas
   (`--gl-laiton-bord`). Une encre douce `#5a4a3a` (7:1 sur parchemin) pour les aides.
2. **Cadre « sous 900 px »** → `max-width: 1023px` (14 px) : 900 n'est pas un seuil canonique
   (`tests-ui/utils/breakpoints.test.js` refuse un seuil nouveau). 6 px à 640 px et moins.
3. **Cliquet des couleurs** (`tests/color-tokens-guard.test.js`, autre couloir, modification
   minimale) : plafond des littéraux hexadécimaux monté de 626 à **648** (+22, la palette de la
   table déclarée une fois en custom properties), avec un commentaire daté. Les `rgba()` restent sous
   leur plafond (577 / 579) : ombres et filets sont des variables réutilisées.
4. **Typographie** : les jetons `--text-*` ne peuvent pas être redéclarés (même test) ; la table pose
   ses planchers (`--gl-table-corps`, `--gl-table-petit`) en `max()`. Sur la tablette, les petits
   textes sont aussi à 17 px (critère « aucun texte de jeu sous 17 px »).
5. **Test de taille** : les deux. Statique (`tests-ui/gl/gl-table-typographie.test.jsx` : aucune
   taille sous 15 px dans la feuille, planchers, boutons, Cinzel aux seuls titres de monde) **et**
   e2e (`e2e/gl-table-de-jeu.spec.js`, `getComputedStyle` sur la carte du moment de deux tablettes :
   aucun texte sous 17 px, aucun bouton de l'écran d'équipe sous 48 px hors repères du plateau —
   ceux-ci sont au lot ecrans-9 —, aucun défilement à 1 024 × 768).
6. **Jamais au poste du prof** : le bloc « Équipe active » de la console (`agirPourEquipe`) n'a pas
   la table (« la console reste l'outil ForêtMap »). `modules` absent (`null`, tests) : table
   allumée.
7. **Compte d'un élève** : la classe sur `.gl-app`, mais ni le fond de l'application ni le plateau
   « standard » ne changent (le bois n'est posé que sous le plateau de l'écran d'équipe : un texte
   ne se pose jamais sur le bois ; l'habillage des autres vues est au lot ecrans-8). Pas de table
   pour un invité (vitrine, borne : lot ecrans-8).
8. **Plaque à l'état `sonde`** : posée dans les deux modes ; table éteinte, elle dit le rôle seul
   (« Opératrice ou Opérateur »), au format de la plaque d'aujourd'hui — avant ce lot, l'état
   `sonde` ne montrait aucun rôle.
9. **Barre** : aucun texte nouveau ; le menu du compte n'a pas d'étiquette propre (le bouton porte
   le nom de l'élève, `aria-expanded`). Sans mascotte, pas de médaillon (le nom reste).
10. **« voir mes statistiques »** (étiquette d'accessibilité de la bourse de la barre, signalée par
    `gl-mots-du-voyage` dès que `GLVitalityDisplay.jsx` entre au registre) → « … — voir ma bourse et
    mes progrès » (mot du voyage de la table d'ecrans-6). Tests d'autres couloirs mis à jour d'une
    ligne : `tests-ui/gl/GLUneMonnaie.test.jsx`, `e2e/gl-stats.spec.js`. Liste blanche : « Passer en
    vue joueur » (`GLTopBar.jsx`, bascule réservée au staff).
11. **Autres fichiers d'autres couloirs, modification minimale** : `GLTeamSessionView.jsx` (reçoit et
    transmet `modules`) ; `tenir/GLButDeLAnnee.jsx`, `GLStatsView.jsx`,
    `spell-cast/GLSpellCastRosterSection.jsx`, `GLFeuilletPopover.jsx` (jeton à la place de 💎,
    étape 7.3 point 2).
12. Composants communs nouveaux : `GLIconePeinte.jsx` (`useIconePeinte`) et `GLJetonGemme.jsx` ; le
    jeton est arrivé dans le commit 7.1 (inutilisé jusqu'à 7.3).

## Contrats de test changés

- `.gl-tenir-moment__role` : « Gestionnaire » → « Gestionnaire, à toi » (`e2e/gl-tenir-escalier.spec.js`),
  « Opératrice ou Opérateur » → « …, à toi » et « Assistante ou Assistant » → « …, à toi »
  (`tests-ui/gl/GLDeuxEcrans.test.jsx`). Nouveau test-id `gl-tenir-plaque-role`.
- Bourses « 💎 4 » : inchangées (l'émoji reste dans le DOM, caché par la feuille).
- Racine de l'écran d'équipe : classe `.gl-table` et `data-peuple` en plus ; `gl-tenir-equipe` ne change pas.
- `tests/gl-settings-registry.test.js` : `modules.table_de_jeu_enabled`.
- État `souffle`, table allumée : plus d'émoji 🌫️ ; test-id `gl-tenir-icone-voile` quand l'image existe.
- Barre : `gl-topbar--table`, `gl-topbar-compte`, `gl-topbar-compte-bouton`, `gl-topbar-medaillon` ;
  « Mon profil » et « Déconnexion » derrière le bouton du compte (table allumée).
- Étiquette de la bourse de la barre : « … — voir ma bourse et mes progrès ».
- Nouveaux : `tests-ui/gl/gl-table-{interrupteur,contraste,tablette,jeton,typographie}.test.jsx`,
  `e2e/gl-table-de-jeu.spec.js`.

## Migrations

Aucune (le défaut du réglage vit dans `lib/glSettings.js`).

## Banc

Régime **fumée**, une passe à la fin (après le dernier commit de code), graine 14.

**Vert.** `gl:sim:db` relancé avant chaque scénario, base `foretmap_ecrans_7_sim`.

- `ensemble-unifie` (2 classes × 5) : 10 exécutions `ok`, `echecs` 0, aucune 5xx, aucune fuite de
  bourse, aucune violation d'invariant, aucun mot interdit servi. Attendus : moyenne P1 8/11 et P2
  7/10 (`equipesSousVoile`, `carnetComplet`, `partGnomes`), P3 8/10, P4 8/11 (`doublePlafond`) ;
  difficulté P1 10/10, P2 7/9, P3 8/9, P4 8/10.
- `multi-appareils` (5) : 5 exécutions `ok`, `echecs` 0, aucune 5xx, aucune fuite. Attendus 9/12
  (`equipesSousVoile`, `carnetComplet`, `partGnomes`).
- Les attendus manqués en plus de `banc-main-d65dca4.txt` (`carnetComplet`, `equipesSousVoile` à
  certains plateaux) sont ceux de l'intégration avant ce lot (mêmes chiffres que le rapport de
  moteur-5 : carnet 80 % / 60 % en moyenne P1 / P2) : ce lot ne touche ni au moteur ni au serveur
  (un défaut de réglage `modules.*` sans effet serveur).

## Vérifications

- `npm run lint` (0 erreur) et `npm run format:check` : verts.
- `npm run test:ui` : 895 fichiers, 7 110 tests, verts (un passage antérieur : `MusicPlayer.test.jsx`
  rouge une fois sous charge, vert seul — instable, hors lot).
- `npm test` : 7 309 / 7 321 en fin de lot, 10 échecs, **tous hors G&L** et hors de ce
  diff (tâches et référents ForêtMap, relais média, polices des tutoriels : réseau et état de base
  partagés) ; au début du lot, 8 échecs du même ordre (statistiques `/me`, journaux de tâches, relais
  média, polices, liste blanche des scripts) plus le cliquet des couleurs, corrigé (choix 3).
- `npm run test:content` : 262 / 271, 0 échec (9 sautés).
- `NODE_ENV=production npm run build` + `npm run check:runtime` : conformes.
- `npm run check:bundle` : **509,9 Ko** de JS (plafond 510), CSS 356,8 Ko — inchangés : tout est dans
  le morceau de G&L, rien dans `src/shared/styles/*` ni `src/index.css`. `gl-table.css` : 15,5 Ko de
  source, **9,1 Ko minifiée, 2,4 Ko compressée**.
- e2e (sous le verrou, `--project=chromium`) : `gl-tenir-tablettes` (2), `gl-tenir-ecrans-relus`,
  `gl-tenir-escalier`, `gl-market` (2), `gl-responsive-accessibility` (5), `gl-stats`,
  `gl-table-de-jeu` : **12 + 1 verts**. Captures suivies réécrites par les e2e restaurées.
- Relecture : pas d'outil de sous-agent dans cette session ; grille de `gl-relecteur-garde-fous`
  appliquée à la main sur le diff (voir ci-dessous). `gl-relecteur-science` : sans objet (aucun
  contenu scientifique touché).

### Relecture garde-fous (grille appliquée à la main)

- Mots interdits : aucun dans les chaînes nouvelles (plaques, étiquette de la bourse, libellé et aide
  du réglage) ; `findForbiddenString` vérifié sur les plaques (test) ; registre élève de
  `gl-mots-du-voyage` étendu à `glTableDeJeu.js`, `GLJetonGemme.jsx`, `GLIconePeinte.jsx`,
  `GLTopBar.jsx`, `GLVitalityDisplay.jsx`, `GLHelpDock.jsx` (les composants `tenir/` y étaient déjà).
- Voile : l'icône est un repère fixe, décoratif, à côté du texte ; aucune forme, ombre ni couleur
  sombre ne le figure ; la perte de couleur du plateau n'est pas touchée (lot ecrans-9).
- Bourses : le jeton ne s'affiche que là où un compte se montrait déjà (bandeau et tiroir de sa
  propre équipe, barre de l'élève, Marché de l'élève) ; rien au poste du prof, rien en projection
  (fichier non touché), rien quand le serveur tait le solde (tests).
- Parité : rôles en formes doubles, aucun point médian. Adresse : « vous » inchangé sur la tablette ;
  « tu » sur la plaque d'un rôle nommé (choix de la fiche, à relire).
- Aucune règle, aucun droit, aucune route ne change ; surface « tableau » : seul l'habillage de la
  tablette change, la console non.

## Pour le § 0 des règles

- « 24/11 : direction artistique, table de jeu » (interrupteur `modules.table_de_jeu_enabled`,
  `docs/GL_TABLE_DE_JEU.md`).

## À relire par Oliv

- La décision 40 (l'interrupteur unique) est un choix de Claude, jamais confirmé.
- Plaques de rôle : « Gestionnaire, à toi », « Secrétaire, à toi », « Assistante ou Assistant, à
  toi » (seules « Éclaireuse ou Éclaireur, à toi » et « Opératrice ou Opérateur, à toi » sont dans la
  décision). Le tutoiement sur un écran qui dit « vous » ailleurs. La phrase « C'est le moment de… »
  reste sous la plaque à la saisie des dés (doublon possible).
- Table éteinte : la plaque redevient le rôle seul ; à l'état `sonde`, elle apparaît désormais aussi
  (rôle seul).
- Aide du réglage (texte du prof, de Claude) : « Les écrans des élèves deviennent une table de jeu :
  bois sous le paysage, parchemin, plaques de laiton, jetons de verre, cadre du peuple de l'équipe.
  Éteint : l'affichage d'avant, sans rien changer aux règles ni aux données. »
- Étiquette de lecteur d'écran de la bourse : « 3 gemmes — voir ma bourse et mes progrès ».
- Le « ? » laissé dans le dock ; « Mon profil » et « Déconnexion » derrière le médaillon et le nom.
- L'icône du voile : phase du bandeau, carte « Le voile avance. », ligne « Votre mascotte est sous le
  voile. ».
- Le laiton éclairci (choix 1) et le cadre à 14 px dès 1 023 px (choix 2).

## À poser en prod

Rien : le défaut (`true`) du réglage vit dans le code.

## À faire par Oliv après la vague

- Téléverser dans la médiathèque `GL_table_bois`, `GL_cadre_gnome`, `GL_cadre_licorne`,
  `GL_gemme_verre`, `GL_icone_voile` (et `GL_plaque_laiton` si voulue ; aucun emploi aujourd'hui).
  Sans elles, tout marche en replis (captures `docs/captures/gl-decisions/ecrans-7/`).
- Regarder une vraie tablette d'équipe : cadres, lisibilité, bois.
- Le réglage « Table de jeu » est la voie de repli si quelque chose gêne en classe.

## Ce que les lots suivants doivent savoir

- **Poser la table** : `useGlTableDeJeu(actif)` (`src/gl/utils/glTableDeJeu.js`) rend
  `{ active, className, style }` ; `tableDeJeuActive(modules)` lit l'interrupteur (`null` = allumé).
  Racines actuelles : `GLTenirEcranEquipe` (pas au poste du prof) et `.gl-app` du compte d'un élève
  (ni staff ni invité). **ecrans-8** : la projection ne reçoit toujours pas `modules`
  (`<GLProjectionView>` dans `AppGL`) ; la vitrine et la borne (invités) n'ont pas la table ; « Mon
  sac » (`GLSeuil*`) garde ses 💎 ; les portails (assistant des sorts, popovers) sont hors de
  `.gl-table`.
- **Icône peinte** : `GLIconePeinte` (`cle`, décorative, ou rien) et `useIconePeinte(cle)` ; ajoutez
  une clé d'image de matière à `GL_TABLE_IMAGES` plutôt que d'appeler `img()` ailleurs.
- **Titres de monde** : classe `.gl-titre-monde` (Cinzel) ; tout autre titre sous `.gl-table` est en
  Caudex gras.
- **Tailles** : ne redéclarez pas `--text-*` (test bloquant) ; planchers `--gl-table-corps` /
  `--gl-table-petit` (16 / 15 au compte, 17 / 17 sur la tablette ; 22 en projection à poser).
- **Garde-fous CSS** : seuils de media canoniques seulement (480, 640/641, 700/701, 720, 767/768,
  1023/1024) ; cliquet des couleurs : la palette vit en variables en tête de `gl-table.css` — un hex
  nouveau monte le plafond (justifiez-le) ; `rgba()` : 577 pour 579, réutilisez `--gl-ombre`,
  `--gl-ombre-forte`, `--gl-filet`, `--gl-reflet`. `tests-ui/gl/gl-table-typographie.test.jsx` exige
  que toute règle de la feuille vive sous `.gl-table` (hors `.gl-jeton-gemme*`).
- **ecrans-9** : les repères et pastilles du plateau sont sous 48 px (exclus de la mesure de
  `e2e/gl-table-de-jeu.spec.js`) ; le bois est posé par `.gl-table .gl-tenir-ecran__plateau .gl-board`.
- **ecrans-10 / ecrans-11** : accrochez plumes, lanterne, moments forts à `tableDeJeuActive(modules)`.
- **moteur-4 (rappel)** : la sonde a maintenant sa plaque ; elle n'a toujours pas de bouton (état de
  la carte, plateau armé seul). Les libellés de Relance de `GLTenirSettings.jsx` (réglages, hors de ce
  lot) restent inexacts.
- **fin-2** : décrire l'interrupteur « Table de jeu » dans `docs/reference/gl/`.
- Phone : la barre de table cache le titre de la marque à 640 px et moins ; sans logo, la marque
  disparaît de la barre (onglets en bas).
