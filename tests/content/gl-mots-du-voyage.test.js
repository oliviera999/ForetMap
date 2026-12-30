'use strict';

/**
 * Gnomes & Licornes — les mots du voyage à l'écran d'un élève (décision I6 de l'addendum 2,
 * 24/11/2026, option A ; chantier « décisions », lot ecrans-6).
 *
 * Après le miroir (la connexion), un élève lit « le monde », « le chemin », « le paysage » et
 * « la caravane » (toute la classe, jamais une équipe) : jamais « plateau », « classe »,
 * « joueur », « MJ », « maître du jeu », « feuillet », « statistiques ». Avant le miroir
 * (connexion, lien de classe, données, vitrine des parents), rien ne change : ces écrans ne sont
 * pas dans la liste ci-dessous.
 *
 * ## Méthode
 *
 * Le test ne cherche pas dans le texte brut des sources : il **extrait les chaînes affichées**.
 * Un petit lecteur parcourt chaque source caractère par caractère, saute les commentaires (`//`,
 * blocs, commentaires JSX), relève les littéraux (`'…'`, `"…"`, gabarits `` `…` `` sans leurs
 * `${…}`) et le texte JSX (entre la fin d'une balise et `<` ou `{`). Ne sont pas des chaînes
 * affichées, et sont écartés :
 * - un littéral sans espace écrit comme un identifiant (`'feuillet'`, `'gl-seuil__titre'`,
 *   `'selene-carnet'`) ;
 * - la valeur d'un attribut ou d'une clé qui ne s'affiche pas (`className`, `data-testid`,
 *   `key`, `id`, `bodyTeacher`…, liste `CLES_MUETTES`) ;
 * - un chemin d'import, et un littéral comparé (`=== 'x'`, `case 'x'`).
 *
 * Pour le JSON d'aide, seuls `title` et `body` comptent (`bodyMj` est lu par le prof) ; pour les
 * catalogues de `data/gl/tenir/`, les champs visibles listés dans `CHAMPS_CATALOGUE`.
 *
 * Une exception se déclare dans `LISTE_BLANCHE` (fichier, début de la chaîne, raison). Une
 * exception qui ne correspond plus à rien fait échouer le test : on la retire.
 */

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const ROOT = path.join(__dirname, '..', '..');

/** Les mots refusés à l'écran d'un élève, avec le mot du voyage à employer. */
const MOTS_REFUSES = [
  { re: /\bplateaux?\b/iu, conseil: '« le monde », « le chemin » ou « le paysage »' },
  { re: /\bclasses?\b/iu, conseil: '« la caravane » (toute la classe) ou « les autres équipes »' },
  { re: /\bjoueu(?:r|rs|se|ses)\b/iu, conseil: '« une ou un membre de l’équipe »' },
  { re: /\bMJ\b/u, conseil: '« le prof »' },
  { re: /ma[iî]tre du jeu/iu, conseil: '« le prof »' },
  { re: /feuillet/iu, conseil: '« page »' },
  // DEC-113 (chantier « interface joueurs ») : « carnet » ne désigne que le Carnet de Sélène.
  {
    re: /carnet de la caravane/iu,
    conseil: '« Les pages de la caravane » (« carnet » = le Carnet de Sélène, DEC-113)',
  },
  // DEC-113 encore : « votre carnet », « ton carnet » ne sont jamais le Carnet de Sélène.
  {
    re: /\b(?:votre|ton|vos|tes)\s+carnets?\b/iu,
    conseil: '« les pages de la caravane », « tes pages » ou « ton journal » (DEC-113)',
  },
  { re: /statistique/iu, conseil: '« Ma bourse et mes progrès »' },
  // « Mon sac » (Oliv, 24/11, 14 h 16) : le nom d'écran « le Seuil » ne se lit plus. Le récit
  // garde le nom commun, en minuscule (« j'ai traversé le seuil »).
  { re: /\bSeuil\b/u, conseil: '« Mon sac » (nom d’écran) ou « ton sac » dans une phrase' },
  // Corrections visuelles, étape 15 : un seul mot, « sort ».
  { re: /sortilège/iu, conseil: '« sort »' },
  // Corrections d'interface du 30/12/2026 (T2) : après le miroir, un chapitre est un monde.
  { re: /\bchapitres?\b/iu, conseil: '« le monde » (« ce monde », « d’un monde à l’autre »)' },
];

/**
 * Registre élève : les sources dont les chaînes s'affichent à un élève après la connexion
 * (tablette d'équipe, compte, Marché, sorts, popovers, toasts, projection, visite d'Olu côté
 * élève). Reconstruit le 29/11/2026 à partir du balayage de la fiche du lot ecrans-6.
 *
 * Laissés hors de la liste :
 * - avant le miroir : `GLAuthView.jsx`, `tenir/GLClassLinkEntry.jsx`,
 *   `tenir/GLEquipeAppareils.jsx`, `parents/*` ;
 * - prof : `defis/GLDefisConsolePanel.jsx`, `mj/*`, `admin/*`, `settings/*` ;
 * - `GLMarkerEffectPopover.jsx` : la fenêtre d'effet de case du jeu classique, que le prof
 *   applique (« Si vous l'appliquez », vitalité).
 */
const REGISTRE_ELEVE = [
  ...lister('src/gl/components/tenir', ['GLClassLinkEntry.jsx', 'GLEquipeAppareils.jsx']),
  // Projection au tableau (plan du 14/12/2026, lots L4a, L4b, L6) : vue par toute la classe.
  ...lister('src/gl/components/tenir/projection', []),
  'src/gl/utils/glProjectionMoments.js',
  'src/gl/utils/glProjectionColonne.js',
  ...lister('src/gl/components/defis', ['GLDefisConsolePanel.jsx']),
  ...lister('src/gl/components/spell-cast', []),
  'src/gl/constants/tempsReel.js',
  // La cloche : avis gardés par le serveur (T28).
  'lib/glNotificationTextes.js',
  // « Mon journal » : son éditeur et ses mots (avis sans réseau, filtre par monde).
  'src/gl/components/GLPlayerJournalArticleCard.jsx',
  'src/gl/components/journalUi.js',
  'src/gl/components/GLPlayerJournalView.jsx',
  'src/shared/journal/offlineJournalAdapter.js',
  'src/shared/journal/journalArticleMeta.js',
  'src/shared/journal/JournalFeedToolbar.jsx',
  'src/shared/journal/JournalArticleReadCard.jsx',
  'src/shared/journal/JournalArticleEditCard.jsx',
  'src/shared/journal/JournalBookView.jsx',
  'src/shared/glMondeCore.js',
  // Déconnexion avec des articles pas encore envoyés.
  'src/gl/hooks/useGlLogout.js',
  // Les deux listes de mots (corrections visuelles, étape 12).
  'src/gl/components/GLListeDeMots.jsx',
  'src/gl/components/GLGlossaryView.jsx',
  'src/gl/components/GLLoreGlossaryView.jsx',
  'src/gl/constants/lexiqueVoyage.js',
  'src/gl/components/GLSeuilView.jsx',
  'src/gl/components/GLSeuilGardeRobe.jsx',
  'src/gl/components/GLSeuilPagesVoyageur.jsx',
  // « Mon sac » en trois cartes (lot compte-2) : les badges en une ligne, les sorts du sac, le prix.
  'src/gl/components/GLSeuilBadges.jsx',
  'src/gl/components/GLSeuilSorts.jsx',
  'src/gl/components/GLSortPrix.jsx',
  'src/gl/components/GLMarketView.jsx',
  'src/gl/components/GLMarketPlacePanels.jsx',
  'src/gl/components/GLSpellCastWizard.jsx',
  'src/gl/components/GLSpellCastResultPopover.jsx',
  'src/gl/components/GLSpellCatalog.jsx',
  'src/gl/components/GLSpellPopover.jsx',
  'src/gl/components/GLSpellsView.jsx',
  // La feuille de lecture commune (chantier « pages », lot feuille-1) et ses textes.
  'src/gl/components/GLPageFeuille.jsx',
  'src/gl/constants/pageTextes.js',
  'src/gl/components/GLFeuilletPopover.jsx',
  'src/gl/components/GLGlossaryPopover.jsx',
  'src/gl/components/GLLoreGlossaryPopover.jsx',
  'src/gl/components/GLQcmPopover.jsx',
  'src/gl/components/GLVirtualDicePopover.jsx',
  'src/gl/components/GLZoneContentPopover.jsx',
  'src/gl/components/GLVoyageurGainToast.jsx',
  'src/gl/components/GLAppBanners.jsx',
  'src/gl/components/GLStatsView.jsx',
  'src/gl/components/GLSeleneCarnetView.jsx',
  // « Mes pages » et la page du soir (chantier « pages », lot carnets-1).
  'src/gl/components/GLPageDuCarnet.jsx',
  'src/gl/components/GLSeuilPages.jsx',
  'src/gl/constants/mesPagesTextes.js',
  'src/shared/glPageEtats.js',
  'src/gl/components/GLTracePassage.jsx', // traces de passage (lot contenu-5)
  'src/gl/components/GLCopisteMarges.jsx', // les marges du copiste (lot contenu-6)
  'src/gl/components/GLAlbumOlu.jsx', // l'album d'Olu (DEC-198)
  'src/gl/components/GLProfileModal.jsx',
  'src/gl/utils/glTenirMoment.js',
  'src/gl/utils/glJournalImportMeta.js',
  'src/gl/utils/glPlayerJournalEmbed.js',
  'src/gl/hooks/useGLVoyageur.js',
  'src/gl/constants/tenirTextes.js',
  'src/gl/constants/glRewardsOlu.js',
  'src/gl/constants/glDiscoveryTour.js',
  'src/gl/constants/app-runtime.js',
  'src/gl/AppGL.jsx',
  // Le shell connecté, chargé à la demande depuis `AppGL` (lot allege-1).
  'src/gl/components/app/GLAppShell.jsx',
  'src/gl/components/app/GLShellLoadBoundary.jsx',
  // La table de jeu (lot ecrans-7) : plaques de rôle, jetons, barre d'un élève.
  'src/gl/utils/glTableDeJeu.js',
  // La gemme unique (DEC-114) : le jeton de verre `GLJetonGemme` a quitté les écrans (lot fin-1).
  'src/gl/components/GLGemme.jsx',
  'src/gl/components/GLIconePeinte.jsx',
  'src/gl/components/GLTopBar.jsx',
  'src/gl/components/GLVitalityDisplay.jsx',
  'src/gl/components/GLHelpDock.jsx',
  // La table de jeu II (lot ecrans-8) : cinq onglets, « Comprendre le jeu », surcouches.
  'src/gl/components/GLCarnetView.jsx',
  'src/gl/components/GLCaravaneView.jsx',
  'src/gl/components/GLComprendrePanel.jsx',
  'src/gl/components/GLSousOnglets.jsx',
  'src/gl/components/GLMobileNav.jsx',
  'src/gl/components/GLNatureView.jsx',
  'src/gl/components/GLHistoryView.jsx',
  // Les biomes et les espèces (T2, T5 du 30/12/2026).
  'src/gl/components/GLEcosystemsView.jsx',
  'src/gl/components/GLBiodiversityView.jsx',
  'src/gl/components/GLSpeciesCatalog.jsx',
  'src/gl/utils/glAppShellHelpers.js',
  // Le plateau de la table de jeu (lot ecrans-9) : cases gravées, figurines ; les calques du
  // voile et du fil doré (`glSymbolesGraves.jsx`, `GLVoileLayer.jsx`, `GLTrameFils.jsx`) sont
  // sous `tenir/`, déjà listé.
  'src/gl/components/GLBoardMarkers.jsx',
  'src/gl/components/GLBoardMascot.jsx',
  // Moments forts, Olu en portrait, péripétie illustrée, sons du tour (lot ecrans-11) :
  // `GLMomentFort.jsx`, `GLOluBulle.jsx`, `GLPeripetieOverlay.jsx` sont sous `tenir/`, déjà
  // listé ; le monde de la table et les sons n'ont aucune chaîne affichée, ils sont lus quand même.
  'src/gl/utils/glMondeDeLaTable.js',
  'src/gl/utils/glVoyageurSounds.js',
];

/** Aide par onglet : entrées lues par le prof ou avant le miroir, hors contrôle. */
const AIDE_HORS_REGISTRE = new Set([
  'tab:discovery', // Mode Découverte des invités (vitrine)
  'tab:parents', // vitrine des parents
  'tab:users',
  'tab:contents',
  'tab:settings',
  'tab:mascots',
  'tab:mj',
]);

/** Champs visibles d'un élève dans les catalogues « Tenir à deux ». */
const CHAMPS_CATALOGUE =
  /^(texte|effet_court|description|consigne|titre|question|feedback_.+|correction)$/;

/** Clés et attributs dont la valeur ne s'affiche pas. */
const CLES_MUETTES = new Set([
  'className',
  'data-testid',
  'data-gl-tour',
  'key',
  'id',
  'type',
  'role',
  'variant',
  'bodyTeacher',
  'bodyMj',
  'module',
  'kind',
  'href',
  'src',
  'name',
  'htmlFor',
  'expression',
  'placement',
  'target',
  'tone',
  'size',
  'icon',
  'mode',
  'surface',
  'phase',
  'status',
  'cause',
  'event',
  'value',
  'autoComplete',
  'inputMode',
  'rel',
  'method',
  'as',
  'testId',
]);

/**
 * Exceptions : [fichier, début de la chaîne affichée, raison]. La chaîne est comparée après
 * réduction des blancs.
 */
const LISTE_BLANCHE = [
  // — Chantier « pages » (textes.md § 3) : le Carnet de Sélène de l'élève, où sa phrase se retrouve
  ['src/gl/constants/pageTextes.js', 'Gardée dans ton carnet.', 'le Carnet de Sélène (DEC-168)'],
  ['src/gl/constants/pageTextes.js', 'Gardée dans votre carnet.', 'le Carnet de Sélène (DEC-168)'],
  ...[
    'Les pages de Sélène arrivées dans ton carnet',
    '1 page neuve dans ton carnet.',
    '{…} pages neuves dans ton carnet.',
  ].map((debut) => ['src/gl/constants/mesPagesTextes.js', debut, 'le Carnet de Sélène (DEC-180)']),
  ...['Une page rejoint votre carnet', 'Une page rejoint ton carnet'].map((debut) => [
    'src/gl/components/defis/veilleeTextes.js',
    debut,
    'le Carnet de Sélène (DEC-183)',
  ]),
  [
    'src/gl/components/GLPlayerJournalView.jsx',
    'Feuillette ton journal',
    'le verbe feuilleter, pas une page de Sélène',
  ],
  // — L'album d'Olu : qui répond à Olu (DEC-198), libellé posé par Oliv
  ['src/gl/components/GLAlbumOlu.jsx', 'La classe', 'le nom de qui répond à Olu (DEC-198)'],
  // — Prof : écrans ou branches que seul le prof voit ————————————————————————
  [
    'src/gl/constants/app-runtime.js',
    'Statistiques',
    'onglet que le prof garde seul (GL_STAFF_VIEW_TABS) : statistiques de la classe',
  ],
  [
    'src/gl/components/GLCaravaneView.jsx',
    'Le marché d',
    'message du prof hors aperçu (« réservé aux joueurs »), repris de l’ancienne vue',
  ],
  [
    'src/gl/constants/glDiscoveryTour.js',
    'Le pilotage de la partie',
    'parcours `mj`, réservé au prof',
  ],
  ['src/gl/components/GLAppBanners.jsx', 'Vue joueur (aperçu)', 'bandeau « Voir comme » du prof'],
  ['src/gl/components/GLTopBar.jsx', 'Passer en vue joueur', 'bascule de vue, réservée au staff'],
  [
    'src/gl/components/GLAppBanners.jsx',
    'Navigation limitée aux onglets joueur',
    'bandeau « Voir comme » du prof',
  ],
  [
    'src/gl/components/GLStatsView.jsx',
    '📊 Statistiques des joueurs',
    'vue « classe », réservée au prof (mode class)',
  ],
  [
    'src/gl/components/GLStatsView.jsx',
    'Classe',
    'vue « classe », réservée au prof (libellé du filtre)',
  ],
  [
    'src/gl/components/GLStatsView.jsx',
    'Joueur #',
    'vue « classe », réservée au prof (repli de pseudo)',
  ],
  [
    'src/gl/components/GLStatsView.jsx',
    'Choisis la classe à analyser.',
    'vue « classe », réservée au prof',
  ],
  [
    'src/gl/components/GLStatsView.jsx',
    'Aucune classe active disponible.',
    'vue « classe », réservée au prof',
  ],
  [
    'src/gl/components/GLStatsView.jsx',
    'joueur',
    'vue « classe » : « n joueurs actifs dans cette classe »',
  ],
  ['src/gl/components/GLStatsView.jsx', 'dans cette classe.', 'vue « classe », réservée au prof'],
  [
    'src/gl/components/GLStatsView.jsx',
    'Total : ce que contiennent les plateaux des parties de chaque élève, additionné pour la classe.',
    'vue « classe », réservée au prof (explication du total)',
  ],
  [
    'src/gl/components/GLStatsView.jsx',
    'Espèces étudiées, sur celles de ses plateaux',
    'vue « classe », réservée au prof (infobulle du tableau)',
  ],
  [
    'src/gl/components/GLStatsView.jsx',
    'Termes du glossaire scientifique, sur ceux de ses plateaux',
    'vue « classe », réservée au prof (infobulle du tableau)',
  ],
  ['src/gl/components/GLStatsView.jsx', 'Cœurs (total classe)', 'vue « classe », réservée au prof'],
  [
    'src/gl/components/GLStatsView.jsx',
    'Gemmes (total classe)',
    'vue « classe », réservée au prof',
  ],
  [
    'src/gl/components/GLStatsView.jsx',
    'Espèces étudiées (classe)',
    'vue « classe », réservée au prof',
  ],
  [
    'src/gl/components/GLStatsView.jsx',
    'Termes du glossaire scientifique (classe)',
    'vue « classe », réservée au prof',
  ],
  [
    'src/gl/components/GLStatsView.jsx',
    '🔍 Rechercher un joueur',
    'vue « classe », réservée au prof',
  ],
  ['src/gl/components/GLStatsView.jsx', 'Rechercher un joueur', 'vue « classe », réservée au prof'],
  [
    'src/gl/components/GLStatsView.jsx',
    'Aucun joueur ne correspond',
    'vue « classe », réservée au prof',
  ],
  [
    'src/gl/components/spell-cast/GLSpellCastRosterSection.jsx',
    'Aucun joueur assigné aux équipes',
    'consigne au prof (« Assignez… depuis la console »)',
  ],
  // — Jeu classique : branches que « Tenir à deux » n'affiche pas ———————————————
  [
    'src/gl/components/GLStatsView.jsx',
    'Cumul sur toute la vie en classe',
    'jeu classique (cœurs et gemmes)',
  ],
  // — Avant le miroir : vitrine des invités et des parents ——————————————————————
  [
    'src/gl/constants/glDiscoveryTour.js',
    'Le plateau de démonstration',
    'Mode Découverte des invités',
  ],
  ['src/gl/constants/glDiscoveryTour.js', 'L’introduction, le plateau', 'vitrine des parents'],
  [
    'src/gl/constants/glDiscoveryTour.js',
    'Les équipes rencontrent ces questions sur le plateau',
    'vitrine des parents',
  ],
  // — Projection (lot projection-4) : le bouton du parchemin de fin de tour, texte d'avant ce
  //   chantier, que la détection voit depuis que son `onClick` n'a plus de `=>` ——————————
  [
    'src/gl/components/tenir/GLProjectionView.jsx',
    'Voir le plateau',
    'bouton de la carte « À la prochaine séance » (projection-3) : à relire par Oliv',
  ],
  // — À relire par Oliv : phrases à réécrire au-delà du mot (rapport du lot ecrans-6) ——
  [
    'src/gl/components/GLMarketView.jsx',
    'Joueur',
    'repli d’un pseudo absent : à relire (proposition au rapport)',
  ],
  [
    'src/gl/components/GLMarketPlacePanels.jsx',
    'Joueur',
    'repli d’un pseudo absent : à relire (proposition au rapport)',
  ],
  [
    'src/gl/components/GLMarketView.jsx',
    'Dès qu’un joueur coche',
    'à réécrire (« joueur » = l’une des deux parties)',
  ],
  [
    'src/gl/components/GLMarketView.jsx',
    'Les offres sont figées : un joueur',
    'à réécrire (proposition au rapport)',
  ],
  [
    'src/gl/components/GLMarketView.jsx',
    'L’autre joueur a accepté.',
    'à réécrire (proposition au rapport)',
  ],
  [
    'src/gl/components/GLMarketView.jsx',
    'En attente de l’autre joueur.',
    'à réécrire (proposition au rapport)',
  ],
  [
    'src/gl/components/spell-cast/GLSpellCastRosterSection.jsx',
    'Seuls ces joueurs peuvent alimenter',
    'à réécrire : ce sont les élèves d’un peuple, pas une équipe (proposition au rapport)',
  ],
  // — « chapitre » (T2, 30/12/2026) : la branche du prof, à côté de « monde » pour l'élève ————
  ...['Ce chapitre', 'Biomes du chapitre'].map((debut) => [
    'src/gl/components/GLEcosystemsView.jsx',
    debut,
    'branche du prof (`staff`)',
  ]),
  ...['Aucun biome du catalogue', 'Contenus → Chapitres'].map((debut) => [
    'src/gl/components/GLSpeciesCatalog.jsx',
    debut,
    'branche du prof (`isStaff`)',
  ]),
  ...['Aucun sort n’est lié à ce chapitre', 'Contenus → Chapitres'].map((debut) => [
    'src/gl/components/GLSpellCatalog.jsx',
    debut,
    'message d’administration, réservé au prof',
  ]),
  // — Récit : le nom commun garde sa place ————————————————————————————————————
];

/** Exceptions des catalogues : [fichier, chemin du champ, raison]. */
const LISTE_BLANCHE_CATALOGUES = [
  [
    'questions-lecture.json',
    'ep-III-03',
    '« un feuillet vide » dans le carnet de la voyageuse : à relire par Oliv',
  ],
  [
    'sorts.json',
    'SL027',
    'Mentorat « tu expliques à la classe » : catalogue hors du lot, à relire par Oliv',
  ],
  ...[
    ['missions.json', 'mis-16'],
    ['missions.json', 'mis-20'],
    ['olu-lignes.json', 'olu-32'],
    ['olu-lignes.json', 'olu-48'],
    ['sorts.json', 'SL033'],
    ['sorts.json', 'SL049'],
  ].map(([fichier, id]) => [
    fichier,
    id,
    '« chapitre » pour « monde » (T2, 30/12/2026) : catalogue hors du lot, à relire par Oliv',
  ]),
  [
    'sorts.json',
    'SL050',
    '« la classe choisit… sort de classe libre » : catalogue hors du lot, à relire par Oliv',
  ],
  [
    'trame-reparer.json',
    'classement.consigne',
    '« les 6 espèces du plateau » : catalogue hors du lot, à relire par Oliv',
  ],
];

function lister(dir, exclus) {
  return fs
    .readdirSync(path.join(ROOT, dir))
    .filter((f) => /\.(jsx?|mjs)$/.test(f) && !exclus.includes(f))
    .map((f) => `${dir}/${f}`);
}

/**
 * Chaînes d'une source JS / JSX : `{ texte, ligne, avant, genre }`. `avant` est le code (sans
 * commentaires ni littéraux) qui précède un littéral, pour en lire la clé ou l'attribut.
 */
function extraireChaines(source) {
  const sortie = [];
  const n = source.length;
  let i = 0;
  let ligne = 1;
  let code = '';
  while (i < n) {
    const c = source[i];
    const d = source[i + 1];
    if (c === '\n') {
      ligne += 1;
      code += c;
      i += 1;
    } else if (c === '/' && d === '/') {
      while (i < n && source[i] !== '\n') i += 1;
    } else if (c === '/' && d === '*') {
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') {
          ligne += 1;
          code += '\n';
        }
        i += 1;
      }
      i += 2;
    } else if ((c === "'" || c === '"') && !/[\p{L}]/u.test(source[i - 1] || '')) {
      // Une apostrophe collée à une lettre (texte JSX « l'intro ») n'ouvre pas de chaîne.
      let j = i + 1;
      let s = '';
      while (j < n && source[j] !== c && source[j] !== '\n') {
        if (source[j] === '\\') {
          s += source[j + 1];
          j += 2;
        } else {
          s += source[j];
          j += 1;
        }
      }
      if (source[j] !== c) {
        code += c;
        i += 1;
      } else {
        sortie.push({ texte: s, ligne, avant: code.slice(-80), genre: 'litteral' });
        code += c + c;
        i = j + 1;
      }
    } else if (c === '`') {
      const debut = ligne;
      let j = i + 1;
      let s = '';
      while (j < n && source[j] !== '`') {
        if (source[j] === '\\') {
          s += source[j + 1];
          j += 2;
        } else if (source[j] === '$' && source[j + 1] === '{') {
          let profondeur = 1;
          j += 2;
          s += '{…}';
          while (j < n && profondeur > 0) {
            if (source[j] === '{') profondeur += 1;
            else if (source[j] === '}') profondeur -= 1;
            else if (source[j] === '\n') ligne += 1;
            j += 1;
          }
        } else {
          if (source[j] === '\n') ligne += 1;
          s += source[j];
          j += 1;
        }
      }
      sortie.push({ texte: s, ligne: debut, avant: code.slice(-80), genre: 'litteral' });
      code += '``';
      i = j + 1;
    } else {
      code += c;
      i += 1;
    }
  }
  // Texte JSX : après la fin d'une balise (ou une expression `}`), jusqu'à `<` ou `{`.
  const re =
    /(?:<[A-Za-z][\w.]*(?:\s[^<>]*?)?|<\/[\w.]*|<)>([^<>{}]+)(?=<|\{)|\}([^<>{}]+)(?=<\/|<[A-Za-z]|\{)/g;
  let m;
  while ((m = re.exec(code))) {
    const texte = m[1] ?? m[2];
    if (!/\p{L}{2}/u.test(texte)) continue;
    if (/&&|\|\||=>|\?\./.test(texte)) continue;
    // Après `}` : écarter ce qui est du code (appel, opérateur, clé d'objet).
    if (
      m[2] !== undefined &&
      /[;=]|=>|&&|\|\||\breturn\b|\bconst\b|\bif\b|\w\.\w|\w\(|^\s*[,)]|\w:\s*$|\?\s*\(/.test(texte)
    ) {
      continue;
    }
    const ligneTexte =
      code.slice(0, m.index).split('\n').length + (texte.match(/^\s*/)[0].split('\n').length - 1);
    sortie.push({ texte, ligne: ligneTexte, avant: '', genre: 'jsx' });
  }
  return sortie;
}

/** La chaîne extraite s'affiche-t-elle ? (voir « Méthode » en tête de fichier) */
function estAffichee(chaine) {
  const t = chaine.texte;
  if (!/\p{L}/u.test(t)) return false;
  if (chaine.genre !== 'litteral') return true;
  if (!/\s/.test(t) && /^[a-z0-9_.\-:/#@$[\]{}…=?&%*]+$/.test(t)) return false;
  if (/(^|\s)gl-|--/.test(t) && /^[\w-]+(\s+[\w-]+)*$/.test(t)) return false;
  const cle = /([\w-]+)\s*[:=]\s*\{?\s*(?:\w+\s*\?\s*)?(?:''\s*:\s*)?$/.exec(chaine.avant);
  if (cle && CLES_MUETTES.has(cle[1])) return false;
  if (/(import|from|require\()\s*$/.test(chaine.avant)) return false;
  if (/(===|!==|\bcase)\s*$/.test(chaine.avant)) return false;
  return true;
}

const reduire = (s) => String(s).replace(/\s+/g, ' ').trim();

function motRefuse(texte) {
  for (const { re, conseil } of MOTS_REFUSES) {
    const m = re.exec(texte);
    if (m) return { mot: m[0], conseil };
  }
  return null;
}

function exceptionDe(fichier, texte, utilisees) {
  const t = reduire(texte);
  const idx = LISTE_BLANCHE.findIndex(([f, debut]) => f === fichier && t.startsWith(debut));
  if (idx >= 0) utilisees.add(idx);
  return idx >= 0;
}

test('l’extracteur garde les chaînes affichées et laisse le code', () => {
  const source = [
    "// Le plateau d'un commentaire",
    "const k = 'feuillet';",
    "const t = { body: 'Regardez le plateau.', bodyTeacher: 'Le MJ prépare la classe.' };",
    'if (x === \'Joueur\') return <p className="gl-plateau">Le plateau garde ses pages</p>;',
    '/* bloc : le joueur */',
    "<span title={`Niveau ${n}`}>{n} joueur{n > 1 ? 's' : ''}</span>",
  ].join('\n');
  const vues = extraireChaines(source)
    .filter(estAffichee)
    .map((c) => reduire(c.texte));
  assert.ok(vues.includes('Regardez le plateau.'));
  assert.ok(vues.includes('Le plateau garde ses pages'));
  assert.ok(vues.includes('joueur'));
  assert.ok(!vues.some((v) => /commentaire|bloc|MJ prépare/.test(v)), vues.join(' | '));
  assert.ok(!vues.includes('feuillet'));
  assert.ok(!vues.includes('Joueur'));
  assert.equal(motRefuse('Le chemin, le paysage, la caravane, Mon sac.'), null);
  assert.equal(motRefuse('J’ai traversé le seuil sans y prendre de forme.'), null);
  assert.equal(motRefuse('Ouvre le Seuil.').mot, 'Seuil');
});

test('registre élève : aucun mot hors du voyage dans une chaîne affichée', () => {
  const fautes = [];
  const utilisees = new Set();
  for (const rel of REGISTRE_ELEVE) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `${rel} n'existe plus : mettre la liste à jour`);
    const source = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const chaine of extraireChaines(source)) {
      if (!estAffichee(chaine)) continue;
      const trouve = motRefuse(chaine.texte);
      if (!trouve || exceptionDe(rel, chaine.texte, utilisees)) continue;
      fautes.push(
        `${rel}:${chaine.ligne} « ${trouve.mot} » → ${trouve.conseil} — ${reduire(chaine.texte).slice(0, 110)}`,
      );
    }
  }
  assert.deepEqual(fautes, [], `Mot hors du voyage à l'écran d'un élève :\n${fautes.join('\n')}`);
  const orphelines = LISTE_BLANCHE.filter((_, i) => !utilisees.has(i)).map(
    ([f, debut]) => `${f} — « ${debut} »`,
  );
  assert.deepEqual(
    orphelines,
    [],
    `Exception de la liste blanche qui ne sert plus (à retirer) :\n${orphelines.join('\n')}`,
  );
});

/**
 * Les trois mots de DEC-113 (« feuillet », « maître du jeu », « Carnet de la caravane ») sur
 * **tout** `src/gl`, pas seulement le registre élève (lot fin-1 : le balayage de fin de chantier
 * devient un test). Hors contrôle : les écrans du prof et ceux d'avant le miroir, listés
 * ci-dessous avec leur raison. Même lecteur, même liste blanche que le test du registre.
 */
const HORS_ECRAN_ELEVE = new Map([
  ['src/gl/components/admin', 'administration du jeu (prof)'],
  [
    'src/gl/components/mj',
    'console du prof (le jet des dés passe par `GLTourDesSaisie`, lu à part)',
  ],
  ['src/gl/components/settings', 'réglages (prof)'],
  ['src/gl/components/parents', 'vitrine des parents (avant le miroir)'],
  ['src/gl/assets', 'manifeste des images (clés, aucun texte)'],
  ['src/gl/components/GLAuthView.jsx', 'connexion (avant le miroir)'],
  ['src/gl/components/tenir/GLClassLinkEntry.jsx', 'lien de classe (avant le miroir)'],
  ['src/gl/components/tenir/GLEquipeAppareils.jsx', 'appareils de l’équipe (avant le miroir)'],
  ['src/gl/components/GLGuestDemoBoard.jsx', 'Mode Découverte des invités (vitrine)'],
  ['src/gl/components/GLChaptersAdminView.jsx', 'chapitres (prof)'],
  ['src/gl/components/GLContentsAdminView.jsx', 'contenus (prof)'],
  ['src/gl/components/GLFeuilletZonePlateauPanel.jsx', 'éditeur de zones (prof)'],
  ['src/gl/components/GLKingdomZoneFeuilletLinker.jsx', 'éditeur de la carte du royaume (prof)'],
  ['src/gl/components/GLPlateauMapEditor.jsx', 'éditeur de plateau (prof)'],
  ['src/gl/components/GLSettingsView.jsx', 'réglages (prof)'],
  ['src/gl/hooks/useGlFeuilletBulkEdit.js', 'édition en masse des pages (prof)'],
  ['src/gl/hooks/useGlSpellsBulkEdit.js', 'édition en masse des sorts (prof)'],
  ['src/gl/utils/glContentLibraryDisplay.js', 'bibliothèque de contenus (prof)'],
  ['src/gl/utils/glSettingsForm.js', 'formulaire des réglages (prof)'],
  [
    'src/gl/utils/glFeuilletZones.js',
    'chargeur des zones du jeu classique (avertissements de console)',
  ],
]);
/**
 * Exceptions propres à ce balayage (fichiers hors du registre élève) : [fichier, début de la
 * chaîne, raison]. Une exception qui ne sert plus fait échouer le test.
 */
const LISTE_BLANCHE_DEC_113 = [
  [
    'src/gl/components/GLProfileEditor.jsx',
    'Maître du jeu',
    'libellé du rôle `gl_mj` : le prof seul le lit dans son propre profil',
  ],
];
/** Le jet des dés de la carte du moment vit sous `mj/` : lu quand même. */
const LUS_SOUS_MJ = new Set(['src/gl/components/mj/GLTourDesSaisie.jsx']);
/** Mot entier : « Feuillette ton journal » (feuilleter) reste permis. */
const MOTS_DEC_113 = [
  { re: /\bfeuillets?\b/iu, conseil: '« page »' },
  { re: /ma[iî]tre du jeu/iu, conseil: '« le prof »' },
  {
    re: /carnet de la caravane/iu,
    conseil: '« Les pages de la caravane » (« carnet » = le Carnet de Sélène)',
  },
  {
    re: /\b(?:votre|ton|vos|tes)\s+carnets?\b/iu,
    conseil: '« les pages de la caravane », « tes pages » ou « ton journal » (DEC-113)',
  },
  { re: /sortilège/iu, conseil: '« sort »' },
];
/** Les réponses du serveur qu'un élève lit autour d'un sort : refus, journal, encart. */
const SERVEUR_DES_SORTS = [
  'lib/glJournalPresent.js',
  'lib/glPlayerJournal.js',
  'lib/glSpellCast.js',
  'lib/glVoyageur.js',
  'routes/gl/games/spell-casts.js',
];
/** Un sélecteur CSS ou une adresse d'API ne s'affiche pas. */
const estCode = (texte) => /(^|\s|,)\.gl-|^\/api\//.test(texte.trim());

function sourcesEleveGL(dir = 'src/gl') {
  const sortie = [];
  for (const entree of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entree.name}`;
    if (entree.isDirectory()) {
      if (!HORS_ECRAN_ELEVE.has(rel)) sortie.push(...sourcesEleveGL(rel));
      else for (const f of LUS_SOUS_MJ) if (f.startsWith(`${rel}/`)) sortie.push(f);
    } else if (/\.(jsx?|mjs)$/.test(entree.name) && !HORS_ECRAN_ELEVE.has(rel)) {
      sortie.push(rel);
    }
  }
  return sortie;
}

test('DEC-113 : ni « feuillet », ni « maître du jeu », ni « Carnet de la caravane » sur un écran d’élève de src/gl', () => {
  const sources = sourcesEleveGL();
  assert.ok(sources.length > REGISTRE_ELEVE.length, 'le balayage couvre plus que le registre');
  const fautes = [];
  const utilisees = new Set();
  for (const rel of sources) {
    const source = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const chaine of extraireChaines(source)) {
      if (!estAffichee(chaine)) continue;
      if (estCode(chaine.texte)) continue;
      const trouve = MOTS_DEC_113.find(({ re }) => re.test(chaine.texte));
      if (!trouve || exceptionDe(rel, chaine.texte, new Set())) continue;
      const t = reduire(chaine.texte);
      const idx = LISTE_BLANCHE_DEC_113.findIndex(([f, debut]) => f === rel && t.startsWith(debut));
      if (idx >= 0) {
        utilisees.add(idx);
        continue;
      }
      fautes.push(
        `${rel}:${chaine.ligne} → ${trouve.conseil} — ${reduire(chaine.texte).slice(0, 110)}`,
      );
    }
  }
  assert.deepEqual(fautes, [], `Mot de DEC-113 à l'écran d'un élève :\n${fautes.join('\n')}`);
  const orphelines = LISTE_BLANCHE_DEC_113.filter((_, i) => !utilisees.has(i)).map(
    ([f, debut]) => `${f} — « ${debut} »`,
  );
  assert.deepEqual(orphelines, [], `Exception qui ne sert plus :\n${orphelines.join('\n')}`);
});

test('« sort », jamais « sortilège », dans ce que le serveur répond à un élève', () => {
  const fautes = [];
  for (const rel of SERVEUR_DES_SORTS) {
    for (const chaine of extraireChaines(fs.readFileSync(path.join(ROOT, rel), 'utf8'))) {
      if (estAffichee(chaine) && /sortilège/iu.test(chaine.texte))
        fautes.push(`${rel}:${chaine.ligne} — ${reduire(chaine.texte).slice(0, 110)}`);
    }
  }
  assert.deepEqual(fautes, [], fautes.join('\n'));
});

/** Ce que le serveur dit à un élève (journal de la partie, refus, badges) : « monde » aussi (T2). */
const SERVEUR_DU_VOYAGE = [
  'lib/glJournalPresentTenir.js',
  'lib/glRewardsCatalog.js',
  'lib/glSpellCast.js',
  'lib/glSpellFenetres.js',
  'lib/glTrameDefis.js',
];

test('« monde », jamais « chapitre », dans ce que le serveur dit à un élève', () => {
  const fautes = [];
  for (const rel of SERVEUR_DU_VOYAGE) {
    for (const chaine of extraireChaines(fs.readFileSync(path.join(ROOT, rel), 'utf8'))) {
      // Une phrase, pas une clé (`voyage.chapitres`) ni une valeur de réglage (`chapitre`).
      if (!/\s/.test(chaine.texte.trim()) || !estAffichee(chaine)) continue;
      if (/\bchapitres?\b/iu.test(chaine.texte))
        fautes.push(`${rel}:${chaine.ligne} — ${reduire(chaine.texte).slice(0, 110)}`);
    }
  }
  assert.deepEqual(fautes, [], fautes.join('\n'));
});

test('une page ne se « gagne » pas : elle se reçoit ou se trouve (DEC-178, T1)', () => {
  const fautes = [];
  for (const rel of REGISTRE_ELEVE) {
    for (const chaine of extraireChaines(fs.readFileSync(path.join(ROOT, rel), 'utf8'))) {
      if (!estAffichee(chaine)) continue;
      if (/\bpages?\b[^.!?]*\bgagn|\bgagn[^.!?]*\bpages?\b/iu.test(chaine.texte))
        fautes.push(`${rel}:${chaine.ligne} — ${reduire(chaine.texte).slice(0, 110)}`);
    }
  }
  assert.deepEqual(fautes, [], fautes.join('\n'));
});

test('aide par onglet (data/gl/help.default.json) : titre et texte d’élève dans les mots du voyage', () => {
  const { entries } = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'data', 'gl', 'help.default.json'), 'utf8'),
  );
  const fautes = [];
  for (const [cle, entree] of Object.entries(entries)) {
    if (AIDE_HORS_REGISTRE.has(cle)) continue;
    for (const champ of ['title', 'body']) {
      const trouve = motRefuse(entree[champ] || '');
      if (trouve) fautes.push(`${cle}.${champ} « ${trouve.mot} » → ${trouve.conseil}`);
    }
  }
  assert.deepEqual(fautes, [], `Aide d'onglet hors du voyage :\n${fautes.join('\n')}`);
});

test('catalogues « Tenir à deux » : champs visibles dans les mots du voyage', () => {
  const dir = path.join(ROOT, 'data', 'gl', 'tenir');
  const fautes = [];
  const utilisees = new Set();
  function parcourir(noeud, chemin, fichier, idParent) {
    if (Array.isArray(noeud)) {
      noeud.forEach((v, i) => parcourir(v, `${chemin}[${i}]`, fichier, idParent));
      return;
    }
    if (!noeud || typeof noeud !== 'object') return;
    const id = noeud.id || noeud.code || noeud.feuillet_code || idParent;
    for (const [cle, valeur] of Object.entries(noeud)) {
      if (typeof valeur === 'string' && CHAMPS_CATALOGUE.test(cle)) {
        const trouve = motRefuse(valeur);
        if (!trouve) continue;
        const champ = `${chemin}.${cle}`.replace(/^\./, '');
        const idx = LISTE_BLANCHE_CATALOGUES.findIndex(
          ([f, marque]) => f === fichier && (marque === id || champ === marque),
        );
        if (idx >= 0) {
          utilisees.add(idx);
          continue;
        }
        fautes.push(
          `${fichier} ${champ}${id ? ` (${id})` : ''} « ${trouve.mot} » → ${trouve.conseil}`,
        );
      } else {
        parcourir(valeur, `${chemin}.${cle}`, fichier, id);
      }
    }
  }
  for (const fichier of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    parcourir(JSON.parse(fs.readFileSync(path.join(dir, fichier), 'utf8')), '', fichier, null);
  }
  assert.deepEqual(fautes, [], `Catalogue hors du voyage :\n${fautes.join('\n')}`);
  const orphelines = LISTE_BLANCHE_CATALOGUES.filter((_, i) => !utilisees.has(i)).map(
    ([f, marque]) => `${f} — ${marque}`,
  );
  assert.deepEqual(
    orphelines,
    [],
    `Exception de catalogue qui ne sert plus :\n${orphelines.join('\n')}`,
  );
});

test('les onglets d’un élève portent les noms du voyage', async () => {
  const runtime = await import(path.join(ROOT, 'src', 'gl', 'constants', 'app-runtime.js'));
  const libelles = runtime.GL_PLAYER_TABS.map((t) => t.label);
  // Lot ecrans-8 : cinq onglets, dans l'ordre du parcours.
  assert.deepEqual(libelles, ['Mon sac', 'Le chemin', 'Le carnet', 'La nature', 'La caravane']);
  assert.equal(runtime.GL_SEUIL_TAB.id, 'seuil');
  assert.equal(runtime.GL_SEUIL_TAB.label, 'Mon sac');
  assert.equal(runtime.GL_COMPRENDRE_LABEL, 'Comprendre le jeu');
  const sousOnglets = [
    ...runtime.GL_CARNET_SUB_TABS,
    ...runtime.GL_NATURE_SUB_TABS,
    ...runtime.GL_CARAVANE_SUB_TABS,
    ...runtime.GL_COMPRENDRE_SUB_TABS,
  ].map((t) => t.label);
  assert.deepEqual(sousOnglets, [
    'Les pages de la caravane',
    'Mes pages',
    'Le récit',
    'Les biomes',
    'Les espèces',
    'Les mots',
    'Le Marché',
    'Mon journal',
    'Forum',
    'Le monde',
    'Les règles',
    'Le lexique du voyage',
  ]);
  // Aucun libellé de la barre ne nomme le voile : pas de pictogramme à poser à côté.
  for (const libelle of [...libelles, ...sousOnglets, runtime.GL_COMPRENDRE_LABEL]) {
    assert.ok(!/voile/i.test(libelle), `« ${libelle} » nomme le voile`);
  }
});
