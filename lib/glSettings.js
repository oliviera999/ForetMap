const db = require('../database');
const { queryAll, execute } = db;
const gatingCore = require('./shared/gatingSettingsCore');
const { castValue, metaOf, gatingRegistryEntries } = require('./shared/settingsRegistryCore');
const { createSettingsStore } = require('./shared/settingsStore');
const { normalizeMarkerBackgrounds, validateMarkerBackgrounds } = require('./glMarkerBackgrounds');
const {
  DEFAULT_FEUILLET_PREVIEW_FIELDS,
  normalizeFeuilletPreviewFields,
} = require('./glLoreFeuilletPreview');
const {
  DEFAULT_ACQUISITION_CHANNELS,
  normalizeAcquisitionChannels,
} = require('./glFeuilletAcquisitionChannels');
const { DEFAULT_GL_BRAND, normalizeBrand } = require('./glBrand');

// =====================================================================
// Réglages GL (`gl_settings`) — registre déclaratif + un seul magasin.
//
// Historiquement : listes de clés + défauts ici, validateurs dans `routes/gl/admin.js`,
// trois caches TTL 30 s invalidés à la main par l'appelant. Désormais : un registre
// `GL_SETTINGS_REGISTRY` au format du noyau commun (`lib/shared/settingsRegistryCore.js`)
// qui porte types, défauts, bornes ET messages d'erreur historiques (`errorMessage`), et un
// magasin unique (`lib/shared/settingsStore.js`) au cache versionné par écriture.
// Les signatures publiques (`getGameplaySettings`, `getGlModulesSettings`,
// `getGlGatingSettings`, `invalidate*Cache`, `set*CacheForTests`, `upsertGlSetting`) et
// leurs formes de retour (camelCase) sont inchangées.
// =====================================================================

const MARKER_QUESTION_RETRIGGER_VALUES = new Set([
  'every_arrival',
  'once_per_team',
  'once_per_game',
]);
const LORE_SPOILER_LEVELS = new Set(['cle', 'recit', 'secret']);
const SPELL_CAST_CONTRIBUTION_MODES = new Set(['coordinator', 'self_only', 'both']);
const SPELL_CAST_TEAM_SCOPES = new Set(['any_team', 'own_team', 'mj_any']);
const SPELL_CAST_APPROVAL_MODES = new Set(['auto', 'mj_required', 'per_spell']);
const MASCOT_MOVE_ACTORS = new Set(['players', 'mj']);

const DEFAULT_GAMEPLAY = {
  turnsEnabled: false,
  narrationEnabled: false,
  playerActionsEnabled: false,
  scoringEnabled: false,
  markerQuestionRetrigger: 'every_arrival',
  zoneContentRetrigger: 'once_per_game',
  vitalityEnabled: false,
  defaultHealthPoints: 3,
  defaultPowerPoints: 3,
  // Plafonds de jeu — 0 = illimité (comportement historique). Tant qu'ils valent 0, les
  // cœurs s'accumulent sans redescendre et les sortilèges de vie n'ont pas de prise ;
  // les fixer (5 est la valeur discutée) rend le capital de nouveau tendu. Le plafond
  // bloque les gains mais ne confisque jamais un solde déjà supérieur (cf. glVitality).
  maxHealthPoints: 0,
  maxPowerPoints: 0,
  // G12 — défauts prudents pour une classe : un joueur ne renseigne que SA part et ne
  // vise que SON équipe. Dépenser la vitalité d'autrui reste possible, mais c'est un
  // choix explicite de l'admin (modes `coordinator` / `both`) — jamais l'état sorti d'usine.
  spellCastContributionMode: 'self_only',
  spellCastTeamScope: 'own_team',
  spellCastMjOnly: false,
  spellCastApprovalMode: 'per_spell',
  mascotMoveActor: 'mj',
  qcmMjOnly: false,
  // 0 = illimité (pas de plafond explicite). Le carnet personnel n'impose aucune
  // limite par défaut ; un MJ/admin peut éventuellement en définir une via les réglages.
  playerJournalMaxChars: 0,
  playerJournalMaxAssets: 0,
  loreFeuilletRetrigger: 'once_per_team',
  loreFeuilletPreviewFields: [...DEFAULT_FEUILLET_PREVIEW_FIELDS],
  // Acquisition ③ éteinte par défaut (chantier « pages », DEC-175 : une page, une voie) : un mot
  // du glossaire ne donne plus de page. Reste pilotable via Réglages GL → Carnet de Sélène.
  loreFeuilletAcquisitionEnabled: false,
  loreFeuilletAcquisitionChannels: [...DEFAULT_ACQUISITION_CHANNELS],
  loreEffacementEnabled: true,
  // M18 (audit du 01/12/2026) : une page ne coûte pas de gemme par défaut. En « Tenir », elle
  // n'en coûte jamais, quelle que soit la valeur (lib/glLoreFeuilletEffects.js).
  loreGemmeCostsEnabled: false,
  loreHeartRewardsEnabled: true,
  loreSpoilerMaxLevel: 'recit',
  plateauMarkersVisible: true,
  plateauZonesVisible: false,
  plateauMarkerNumbersVisible: false,
  markerBackgrounds: normalizeMarkerBackgrounds(null),
  markerEffectAutoMoveEnabled: false,
  // Marché : les cœurs ne circulent pas par défaut. Dès lors qu'un cœur peut être
  // retiré pour un écart de conduite, le laisser s'échanger permettrait de racheter
  // — ou de se faire offrir — la sanction. Les gemmes, elles, restent échangeables.
  marketHeartsEnabled: false,
  // Marché : les feuillets s'échangent (copie — le donneur garde le sien).
  marketFeuilletsEnabled: true,
  // Composition automatique des équipes : recettes fondées sur les six axes de profil
  // (mixte, complémentarité, groupes de besoin). Un établissement peut les couper d'un geste ;
  // les recettes aléatoires / reconduction restent toujours disponibles.
  teamCompositionProfileRecipesEnabled: true,
  // Zoom sur le repère ou la zone avant d'ouvrir son popover d'arrivée, puis retour à la vue
  // d'avant à la fermeture (parité avec `ui.place_focus.*` côté ForetMap).
  boardFocusEnabled: true,
  boardFocusDurationMs: 350,
  boardFocusRestoreOnClose: true,
  // Effets visuels de ce zoom : emoji qui s'envole / atterrit, projecteur, étincelles.
  boardFocusFxEmoji: true,
  boardFocusFxSpotlight: true,
  boardFocusFxSparkles: true,
  // Ancien déclenchement des zones feuillets à la traversée : coupé en mode « Tenir à deux »
  // (double débit zone + feuillet, cf. migration 330 § 7.3).
  feuilletZoneTraversalEnabled: true,
  // « Tenir à deux » v2 (docs/GL_TENIR_A_DEUX_REGLES.md § 15). Défauts = profil `complet`
  // de data/gl/tenir/reglages-defaut.json ; la migration 330 les pose en base.
  tenirEnabled: true,
  tenirSurface: 'tableau',
  tenirDesMode: 'physique',
  tenirDesModeParSurface: { tableau: 'physique', hybride: 'physique', tablette: 'serveur' },
  tenirDesCount: 2,
  tenirDesPhysiquesValidation: 'prof',
  tenirQuestionsDeCase: true,
  tenirCoupDeMain: true,
  // Ensemble unifié (M9) : plafond de difficulté des questions de case par plateau, et part des
  // questions tirées dans un biome déjà traversé (spirale, à partir du plateau 2).
  tenirQuestionsDifficulteMaxParPlateau: { 1: 2, 2: 3, 3: 3, 4: 3 },
  // En pour cent (le registre arrondit les nombres) : 10 = une question sur dix (DEC-152).
  tenirQuestionsSpirale: 10,
  tenirVent: true,
  tenirVentCases: 3,
  // Ensemble unifié (M2, 17 novembre 2026) : 2 fouilles par équipe et par tour, pour les deux
  // peuples ; 1 sous le voile. Ancienne forme : objet { gnome: 1, unicorn: 2 }.
  tenirFouillesParTour: 2,
  tenirFouillesSousVoile: 1,
  tenirFouilleSeuils: { chaud: 0.06, tiede: 0.15 },
  tenirZonesParPlateau: { 1: 8, 2: 8, 3: 10, 4: 10 },
  tenirPistesParSemaine: 1,
  // Ensemble unifié (M8) : une seule limite de veillée — pages gagnées par élève et par semaine
  // ISO, toutes sources (tenir en veillée, défis de la Trame). Remplace
  // `tenir_pages_veillee_par_semaine` et `tenir_defis_pages_par_semaine` (2 + 2).
  tenirPagesParSemaine: 4,
  tenirVoile: true,
  // E1 (équilibrage du 7 novembre 2026, choix d'Oliv) : seul le plateau 1 ralentit ; la
  // tension monte ensuite chapitre après chapitre. Ancienne valeur : { 1: 4, 2: 4, 3: 5, 4: 6 }.
  tenirVoileBonusParPlateau: { 1: 3, 2: 4, 3: 5, 4: 6 },
  tenirPalissementPct: 10,
  tenirPalissementMax: 50,
  tenirReculCarnetComplet: 3,
  tenirReculLumiere: 5,
  tenirMarche: true,
  tenirMarchePendantTour: true,
  // Marché à deux portes (`DEC-109`, 09/12/2026) : en « Tenir », le Marché se fait par des dons
  // et au Comptoir. Les annonces (« Je cherche / J'offre / Je propose ») et l'échange à deux
  // restent derrière ce réglage, éteint par défaut : éteint, le serveur en refuse la création
  // (409 `MARCHE_ANNONCES_FERMEES`) ; ce qui était ouvert se lit et se clôt.
  tenirMarcheAnnonces: false,
  // Lot 2 (étape 2.10) : lecture pendant le tour (false = « À lire en veillée », profil court).
  tenirLecturePendantTour: true,
  // Lot 2 (étape 2.12) : défi de case — actif, déclenchement (`arret` | `passage`), recul du voile.
  tenirDefisCase: true,
  tenirDefiDeclenchement: 'arret',
  tenirDefiRecul: 2,
  // Lot 3 : défis de la Trame (Retisser, Réparer, La trame altérée, Les fils cachés).
  tenirDefis: true,
  tenirDefisParPeuple: true,
  tenirDefisModeEquipe: true,
  tenirParures: true,
  // Ensemble unifié (M17) : la Lumière, version simple — active, palier 100, recul d'office.
  tenirLumiere: true,
  tenirLumierePalier: 100,
  tenirChapardeur: true,
  tenirPeripeties: true,
  tenirOluErreurDuJour: true,
  // Ensemble unifié (M8) : l'escalier du chapitre 1 — une partie créée au plateau 1 ouvre ses
  // règles séance après séance (`src/shared/glTenirEscalierCore.js`). Remplace le profil
  // `prologue`. L'état vit dans la partie (surcharges `escalier`, `escalier_pas`).
  tenirEscalier: true,
  // Correctifs de la simulation du 7 novembre 2026 (choix C1, C3, C4, C5).
  tenirProgressionAppliqueCase: false,
  // Décision du 29/11/2026 : le sort Relance est éteint par défaut, rallumable sans déploiement
  // (`SORTS_A_REGLAGE` de `src/shared/glTenirEscalierCore.js`). Éteint, aucun jet n'attend.
  tenirRelance: false,
  tenirRelancesMaxParTour: 1,
  // M3 : cases positives → leur mouvement, sans ressource (option `ressource_peuple` retirée).
  tenirCasesPositives: 'neutre',
  tenirPeripetiesCasesNeutres: true,
  // Équilibrage E2 à E5 (bilan du 7 novembre 2026, docs/GL_TENIR_A_DEUX_REGLES.md § 15).
  tenirPalissementRangPlancher: 8,
  tenirSurplusReserve: true,
  tenirOluBoursePleine: true,
  // Ensemble unifié (M23, PR 1b) : délai d'attente après une mauvaise réponse à une fiche, en
  // secondes. 0 = aucun délai (une erreur ne coûte rien) ; une valeur > 0 le rétablit, arrondi
  // à l'heure supérieure (le verrou du conditionnement compte en heures).
  tenirDelaiFicheSecondes: 0,
  // Ensemble unifié (M13, PR 3) : délai de débat — sur une question de case, le bouton de
  // réponse s'allume après ce délai, le temps que l'équipe se mette d'accord. 0 = tout de suite.
  tenirDelaiDebatSecondes: 8,
  tenirSablierSecondes: 180,
  // Sabliers réglables d'un clic (14 novembre 2026) : défauts = comportement d'avant.
  tenirSablierActif: true,
  tenirSablierPhaseSecondes: 0,
  tenirSablierPhaseAuto: false,
  tenirTrimestres: { 1: ['09-01', '12-20'], 2: ['01-05', '03-31'], 3: ['04-01', '07-10'] },
  tenirTitrePrefixeDouble: 'Très Grands',
  // L'oiseau témoin (chantier G&L « décisions », lot ecrans-10, décision 41) : identifiant de
  // catalogue (`srv-…`) du pack qui anime l'oiseau posé sur le plateau. Ce pack n'est alors
  // plus proposé à une équipe (listes de choix, affectation, composition). Vide : la
  // silhouette SVG, et rien n'est exclu.
  oiseauTemoinPackId: '',
};

const DEFAULT_MODULES = {
  mascotPacksEnabled: true,
  contextCommentsEnabled: true,
  forumEnabled: true,
  notificationsEnabled: true,
  tutorialsEnabled: true,
  helpEnabled: true,
  journalEnabled: true,
  zoneMusicEnabled: false,
  marketEnabled: false,
  spellCastEnabled: false,
  virtualDiceEnabled: false,
  playerJournalEnabled: true,
  loreCarnetEnabled: true,
  loreGlossaryEnabled: true,
  introEnabled: true,
  /** Présence « en ligne » (pastilles MJ/admin) — cœur partagé `presenceCore`. */
  presenceEnabled: true,
  /** Le Seuil : accueil joueur, niveau du voyageur et grimoire personnel (migration 317). */
  voyageurEnabled: true,
  /** Sons synthétisés du voyageur (« +1 », niveau, sortilèges, gestes) — coupables par l'élève. */
  voyageurSoundsEnabled: true,
  /** Badges individuels « Tenir à deux » sur le moteur commun (`/api/gl/rewards`, migration 339). */
  rewardsEnabled: true,
  /**
   * Table de jeu (décision 40 du chantier G&L « décisions ») : habillage bois, parchemin,
   * laiton et verre des écrans d'élève. Éteint : l'affichage d'avant, sans rien changer aux
   * règles ni aux données. Aucun effet serveur.
   */
  tableDeJeuEnabled: true,
};

function camelKeyFor(settingKey) {
  switch (settingKey) {
    case 'gameplay.turns_enabled':
      return 'turnsEnabled';
    case 'gameplay.narration_enabled':
      return 'narrationEnabled';
    case 'gameplay.player_actions_enabled':
      return 'playerActionsEnabled';
    case 'gameplay.scoring_enabled':
      return 'scoringEnabled';
    case 'gameplay.marker_question_retrigger':
      return 'markerQuestionRetrigger';
    case 'gameplay.zone_content_retrigger':
      return 'zoneContentRetrigger';
    case 'gameplay.vitality_enabled':
      return 'vitalityEnabled';
    case 'gameplay.default_health_points':
      return 'defaultHealthPoints';
    case 'gameplay.default_power_points':
      return 'defaultPowerPoints';
    case 'gameplay.max_health_points':
      return 'maxHealthPoints';
    case 'gameplay.max_power_points':
      return 'maxPowerPoints';
    case 'gameplay.spell_cast_contribution_mode':
      return 'spellCastContributionMode';
    case 'gameplay.spell_cast_team_scope':
      return 'spellCastTeamScope';
    case 'gameplay.spell_cast_mj_only':
      return 'spellCastMjOnly';
    case 'gameplay.spell_cast_approval_mode':
      return 'spellCastApprovalMode';
    case 'gameplay.mascot_move_actor':
      return 'mascotMoveActor';
    case 'gameplay.qcm_mj_only':
      return 'qcmMjOnly';
    case 'gameplay.player_journal_max_chars':
      return 'playerJournalMaxChars';
    case 'gameplay.player_journal_max_assets':
      return 'playerJournalMaxAssets';
    case 'gameplay.lore_feuillet_retrigger':
      return 'loreFeuilletRetrigger';
    case 'gameplay.lore_feuillet_preview_fields':
      return 'loreFeuilletPreviewFields';
    case 'gameplay.lore_feuillet_acquisition_enabled':
      return 'loreFeuilletAcquisitionEnabled';
    case 'gameplay.lore_feuillet_acquisition_channels':
      return 'loreFeuilletAcquisitionChannels';
    case 'gameplay.lore_effacement_enabled':
      return 'loreEffacementEnabled';
    case 'gameplay.lore_gemme_costs_enabled':
      return 'loreGemmeCostsEnabled';
    case 'gameplay.lore_heart_rewards_enabled':
      return 'loreHeartRewardsEnabled';
    case 'gameplay.lore_spoiler_max_level':
      return 'loreSpoilerMaxLevel';
    case 'gameplay.plateau_markers_visible':
      return 'plateauMarkersVisible';
    case 'gameplay.plateau_zones_visible':
      return 'plateauZonesVisible';
    case 'gameplay.plateau_marker_numbers_visible':
      return 'plateauMarkerNumbersVisible';
    case 'gameplay.marker_backgrounds':
      return 'markerBackgrounds';
    case 'gameplay.marker_effect_auto_move_enabled':
      return 'markerEffectAutoMoveEnabled';
    case 'gameplay.market_hearts_enabled':
      return 'marketHeartsEnabled';
    case 'gameplay.market_feuillets_enabled':
      return 'marketFeuilletsEnabled';
    case 'gameplay.team_composition_profile_recipes_enabled':
      return 'teamCompositionProfileRecipesEnabled';
    case 'gameplay.board_focus_enabled':
      return 'boardFocusEnabled';
    case 'gameplay.board_focus_duration_ms':
      return 'boardFocusDurationMs';
    case 'gameplay.board_focus_restore_on_close':
      return 'boardFocusRestoreOnClose';
    case 'gameplay.board_focus_fx_emoji':
      return 'boardFocusFxEmoji';
    case 'gameplay.board_focus_fx_spotlight':
      return 'boardFocusFxSpotlight';
    case 'gameplay.board_focus_fx_sparkles':
      return 'boardFocusFxSparkles';
    case 'gameplay.feuillet_zone_traversal_enabled':
      return 'feuilletZoneTraversalEnabled';
    case 'gameplay.oiseau_temoin_pack_id':
      return 'oiseauTemoinPackId';
    default:
      return tenirCamelKeyFor(settingKey);
  }
}

/** Clés « Tenir à deux » : `gameplay.tenir_xxx_yyy` → `tenirXxxYyy` (dérivation mécanique). */
const TENIR_SETTING_KEYS = Object.freeze([
  'gameplay.tenir_enabled',
  'gameplay.tenir_surface',
  'gameplay.tenir_des_mode',
  'gameplay.tenir_des_mode_par_surface',
  'gameplay.tenir_des_count',
  'gameplay.tenir_des_physiques_validation',
  'gameplay.tenir_questions_de_case',
  'gameplay.tenir_coup_de_main',
  'gameplay.tenir_questions_difficulte_max_par_plateau',
  'gameplay.tenir_questions_spirale',
  'gameplay.tenir_vent',
  'gameplay.tenir_vent_cases',
  'gameplay.tenir_fouilles_par_tour',
  'gameplay.tenir_fouilles_sous_voile',
  'gameplay.tenir_fouille_seuils',
  'gameplay.tenir_zones_par_plateau',
  'gameplay.tenir_pistes_par_semaine',
  'gameplay.tenir_pages_par_semaine',
  'gameplay.tenir_voile',
  'gameplay.tenir_voile_bonus_par_plateau',
  'gameplay.tenir_palissement_pct',
  'gameplay.tenir_palissement_max',
  'gameplay.tenir_recul_carnet_complet',
  'gameplay.tenir_recul_lumiere',
  'gameplay.tenir_marche',
  'gameplay.tenir_marche_pendant_tour',
  'gameplay.tenir_marche_annonces',
  'gameplay.tenir_lecture_pendant_tour',
  'gameplay.tenir_defis_case',
  'gameplay.tenir_defi_declenchement',
  'gameplay.tenir_defi_recul',
  'gameplay.tenir_defis',
  'gameplay.tenir_defis_par_peuple',
  'gameplay.tenir_defis_mode_equipe',
  'gameplay.tenir_parures',
  'gameplay.tenir_lumiere',
  'gameplay.tenir_lumiere_palier',
  'gameplay.tenir_chapardeur',
  'gameplay.tenir_peripeties',
  'gameplay.tenir_olu_erreur_du_jour',
  'gameplay.tenir_escalier',
  'gameplay.tenir_progression_applique_case',
  'gameplay.tenir_relance',
  'gameplay.tenir_relances_max_par_tour',
  'gameplay.tenir_cases_positives',
  'gameplay.tenir_peripeties_cases_neutres',
  'gameplay.tenir_palissement_rang_plancher',
  'gameplay.tenir_surplus_reserve',
  'gameplay.tenir_olu_bourse_pleine',
  'gameplay.tenir_delai_fiche_secondes',
  'gameplay.tenir_delai_debat_secondes',
  'gameplay.tenir_sablier_secondes',
  'gameplay.tenir_sablier_actif',
  'gameplay.tenir_sablier_phase_secondes',
  'gameplay.tenir_sablier_phase_auto',
  'gameplay.tenir_trimestres',
  'gameplay.tenir_titre_prefixe_double',
]);

function tenirCamelKeyFor(settingKey) {
  if (!TENIR_SETTING_KEYS.includes(settingKey)) return null;
  return String(settingKey)
    .slice('gameplay.'.length)
    .replace(/_([a-z0-9])/g, (_m, c) => c.toUpperCase());
}

function moduleCamelKeyFor(settingKey) {
  switch (settingKey) {
    case 'modules.mascot_packs_enabled':
      return 'mascotPacksEnabled';
    case 'modules.context_comments_enabled':
      return 'contextCommentsEnabled';
    case 'modules.forum_enabled':
      return 'forumEnabled';
    case 'modules.notifications_enabled':
      return 'notificationsEnabled';
    case 'modules.tutorials_enabled':
      return 'tutorialsEnabled';
    case 'modules.help_enabled':
      return 'helpEnabled';
    case 'modules.journal_enabled':
      return 'journalEnabled';
    case 'modules.zone_music_enabled':
      return 'zoneMusicEnabled';
    case 'modules.market_enabled':
      return 'marketEnabled';
    case 'modules.spell_cast_enabled':
      return 'spellCastEnabled';
    case 'modules.virtual_dice_enabled':
      return 'virtualDiceEnabled';
    case 'modules.player_journal_enabled':
      return 'playerJournalEnabled';
    case 'modules.lore_carnet_enabled':
      return 'loreCarnetEnabled';
    case 'modules.lore_glossary_enabled':
      return 'loreGlossaryEnabled';
    case 'modules.intro_enabled':
      return 'introEnabled';
    case 'modules.presence_enabled':
      return 'presenceEnabled';
    case 'modules.voyageur_enabled':
      return 'voyageurEnabled';
    case 'modules.voyageur_sounds_enabled':
      return 'voyageurSoundsEnabled';
    case 'modules.rewards_enabled':
      return 'rewardsEnabled';
    case 'modules.table_de_jeu_enabled':
      return 'tableDeJeuEnabled';
    default:
      return null;
  }
}

// ---------------------------------------------------------------------
// Normaliseurs de lecture (inchangés : bornage tolérant, jamais d'exception).
// ---------------------------------------------------------------------

function parseVitalityDefaultSetting(raw, fallback) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(99, Math.floor(n)));
}

// 0 = pas de plafond de jeu ; sinon un entier borné par le plafond technique.
function parseVitalityCapSetting(raw, fallback) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const floored = Math.floor(n);
  if (floored <= 0) return 0;
  return Math.max(1, Math.min(99, floored));
}

function parsePlayerJournalLimitSetting(raw, fallback, { min = 100, max = 200000 } = {}) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const floored = Math.floor(n);
  // 0 (ou valeur négative) = illimité : aucun plafond explicite n'est appliqué.
  if (floored <= 0) return 0;
  return Math.max(min, Math.min(max, floored));
}

// ---------------------------------------------------------------------
// Registre GL. Chaque descripteur : `group` (gameplay / modules / gating / platform),
// type, défaut (repris de DEFAULT_GAMEPLAY / DEFAULT_MODULES via camelKeyFor), bornes,
// et `errorMessage` = message historique du validateur de route correspondant.
// ---------------------------------------------------------------------

/** Un entier strict (la route refusait 3.5 alors que `castValue` arrondit). */
const requireInteger = (_casted, raw) => (Number.isInteger(Number(raw)) ? null : 'Entier attendu');
/** Un booléen JSON strict : la route refusait `'true'`, `1`… (contrairement à `castValue`). */
const requireBoolean = (_casted, raw) =>
  typeof raw === 'boolean' ? null : 'Valeur booléenne attendue';

function gameplayDefault(key) {
  return DEFAULT_GAMEPLAY[camelKeyFor(key)];
}

function glBoolean(key, errorMessage) {
  return {
    group: 'gameplay',
    type: 'boolean',
    default: gameplayDefault(key),
    validate: requireBoolean,
    errorMessage,
  };
}

function glEnum(key, valuesSet, errorMessage) {
  return {
    group: 'gameplay',
    type: 'enum',
    values: [...valuesSet],
    default: gameplayDefault(key),
    errorMessage,
  };
}

const GENERIC_BOOLEAN_MESSAGE = 'La valeur doit être booléenne';

const TENIR_SURFACES = new Set(['tableau', 'hybride', 'tablette']);
/** Cases positives à ressource du plateau en mode tenir (choix C4). */
const TENIR_CASES_POSITIVES = new Set(['neutre', 'brut']);
const TENIR_DES_MODES = new Set(['serveur', 'physique']);
/** Fouille d'une équipe sous le voile (lot 2). */
/** Déclenchement d'un défi de case : à l'arrêt sur la case, ou au passage (lot 2). */
const TENIR_DEFI_DECLENCHEMENTS = new Set(['arret', 'passage']);
const TENIR_DES_VALIDATIONS = new Set(['prof', 'auto']);

/** Entier strict borné (message générique dérivé des bornes). */
function glInteger(key, min, max) {
  return {
    group: 'gameplay',
    type: 'number',
    min,
    max,
    default: gameplayDefault(key),
    validate: requireInteger,
    errorMessage: `La valeur doit être un entier entre ${min} et ${max}`,
  };
}

/** Objet JSON validé clé par clé (`validate` renvoie un message ou null). */
function glJsonObject(key, validate, errorMessage) {
  return {
    group: 'gameplay',
    type: 'json',
    shape: 'object',
    default: gameplayDefault(key),
    validate,
    errorMessage,
  };
}

function isNonNegativeInteger(v) {
  return Number.isInteger(Number(v)) && Number(v) >= 0;
}

function isUnitFraction(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 1;
}

/** Toutes les `keys` présentes, chaque valeur acceptée par `check`, aucune clé étrangère. */
function validateJsonMap(value, keys, check) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'Objet attendu';
  for (const k of keys) {
    if (!(k in value)) return `Clé manquante : ${k}`;
    if (!check(value[k])) return `Valeur invalide pour ${k}`;
  }
  for (const k of Object.keys(value)) if (!keys.includes(k)) return `Clé inconnue : ${k}`;
  return null;
}

const MONTH_DAY_RE = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
function validateTrimestres(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'Objet attendu';
  for (const k of ['1', '2', '3']) {
    const range = value[k];
    if (!Array.isArray(range) || range.length !== 2) return `Trimestre ${k} : [début, fin]`;
    if (!range.every((d) => MONTH_DAY_RE.test(String(d)))) return `Trimestre ${k} : MM-JJ`;
  }
  return null;
}

const GL_GAMEPLAY_REGISTRY = {
  // Ces cinq interrupteurs n'avaient pas de validateur de route (valeur persistée telle
  // quelle, relue comme `=== true`) ; ils rejoignent la règle commune : un booléen JSON.
  'gameplay.turns_enabled': glBoolean('gameplay.turns_enabled', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.narration_enabled': glBoolean('gameplay.narration_enabled', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.player_actions_enabled': glBoolean(
    'gameplay.player_actions_enabled',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.scoring_enabled': glBoolean('gameplay.scoring_enabled', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.marker_question_retrigger': glEnum(
    'gameplay.marker_question_retrigger',
    MARKER_QUESTION_RETRIGGER_VALUES,
    'Valeur marker_question_retrigger invalide',
  ),
  'gameplay.zone_content_retrigger': glEnum(
    'gameplay.zone_content_retrigger',
    MARKER_QUESTION_RETRIGGER_VALUES,
    'Valeur zone_content_retrigger invalide',
  ),
  'gameplay.vitality_enabled': glBoolean(
    'gameplay.vitality_enabled',
    'La valeur de vitality_enabled doit être booléenne',
  ),
  // Vitalité : entier 0..99 ; le clamp historique reste en `normalize` (sans effet sur une
  // valeur déjà valide, filet pour une lecture hors bornes).
  'gameplay.default_health_points': {
    group: 'gameplay',
    type: 'number',
    min: 0,
    max: 99,
    default: DEFAULT_GAMEPLAY.defaultHealthPoints,
    validate: requireInteger,
    normalize: (n) => parseVitalityDefaultSetting(n, DEFAULT_GAMEPLAY.defaultHealthPoints),
    errorMessage: 'La valeur doit être un entier entre 0 et 99',
  },
  'gameplay.default_power_points': {
    group: 'gameplay',
    type: 'number',
    min: 0,
    max: 99,
    default: DEFAULT_GAMEPLAY.defaultPowerPoints,
    validate: requireInteger,
    normalize: (n) => parseVitalityDefaultSetting(n, DEFAULT_GAMEPLAY.defaultPowerPoints),
    errorMessage: 'La valeur doit être un entier entre 0 et 99',
  },
  // Plafond de jeu : 0 = illimité (défaut historique), sinon 1..99. Le plafond technique
  // de la colonne reste 99 quoi qu'il arrive.
  'gameplay.max_health_points': {
    group: 'gameplay',
    type: 'number',
    min: 0,
    max: 99,
    default: DEFAULT_GAMEPLAY.maxHealthPoints,
    validate: requireInteger,
    normalize: (n) => parseVitalityCapSetting(n, DEFAULT_GAMEPLAY.maxHealthPoints),
    errorMessage: 'La valeur doit être 0 (illimité) ou un entier entre 1 et 99',
  },
  'gameplay.max_power_points': {
    group: 'gameplay',
    type: 'number',
    min: 0,
    max: 99,
    default: DEFAULT_GAMEPLAY.maxPowerPoints,
    validate: requireInteger,
    normalize: (n) => parseVitalityCapSetting(n, DEFAULT_GAMEPLAY.maxPowerPoints),
    errorMessage: 'La valeur doit être 0 (illimité) ou un entier entre 1 et 99',
  },
  'gameplay.spell_cast_contribution_mode': glEnum(
    'gameplay.spell_cast_contribution_mode',
    SPELL_CAST_CONTRIBUTION_MODES,
    'Mode de contribution invalide (coordinator, self_only, both)',
  ),
  'gameplay.spell_cast_team_scope': glEnum(
    'gameplay.spell_cast_team_scope',
    SPELL_CAST_TEAM_SCOPES,
    'Périmètre équipe invalide (any_team, own_team, mj_any)',
  ),
  'gameplay.spell_cast_mj_only': glBoolean(
    'gameplay.spell_cast_mj_only',
    'La valeur de spell_cast_mj_only doit être booléenne',
  ),
  'gameplay.spell_cast_approval_mode': glEnum(
    'gameplay.spell_cast_approval_mode',
    SPELL_CAST_APPROVAL_MODES,
    'Mode d’approbation invalide (auto, mj_required, per_spell)',
  ),
  'gameplay.mascot_move_actor': glEnum(
    'gameplay.mascot_move_actor',
    MASCOT_MOVE_ACTORS,
    'Acteur de déplacement invalide (players, mj)',
  ),
  'gameplay.qcm_mj_only': glBoolean(
    'gameplay.qcm_mj_only',
    'La valeur de qcm_mj_only doit être booléenne',
  ),
  // Carnet personnel : 0 = illimité ; sinon entier dans [500, 200000] (resp. [1, 200]).
  'gameplay.player_journal_max_chars': {
    group: 'gameplay',
    type: 'number',
    min: 0,
    max: 200000,
    default: DEFAULT_GAMEPLAY.playerJournalMaxChars,
    validate: (n, raw) => requireInteger(n, raw) || (n > 0 && n < 500 ? 'Hors plage' : null),
    normalize: (n) =>
      parsePlayerJournalLimitSetting(n, DEFAULT_GAMEPLAY.playerJournalMaxChars, {
        min: 500,
        max: 200000,
      }),
    errorMessage: 'La valeur doit être 0 (illimité) ou un entier entre 500 et 200000',
  },
  'gameplay.player_journal_max_assets': {
    group: 'gameplay',
    type: 'number',
    min: 0,
    max: 200,
    default: DEFAULT_GAMEPLAY.playerJournalMaxAssets,
    validate: requireInteger,
    normalize: (n) =>
      parsePlayerJournalLimitSetting(n, DEFAULT_GAMEPLAY.playerJournalMaxAssets, {
        min: 1,
        max: 200,
      }),
    errorMessage: 'La valeur doit être 0 (illimité) ou un entier entre 1 et 200',
  },
  'gameplay.lore_feuillet_retrigger': glEnum(
    'gameplay.lore_feuillet_retrigger',
    MARKER_QUESTION_RETRIGGER_VALUES,
    'Valeur lore_feuillet_retrigger invalide',
  ),
  'gameplay.lore_feuillet_preview_fields': {
    group: 'gameplay',
    type: 'json',
    shape: 'array',
    default: DEFAULT_GAMEPLAY.loreFeuilletPreviewFields,
    normalize: normalizeFeuilletPreviewFields,
    errorMessage: 'La valeur de lore_feuillet_preview_fields doit être une liste',
  },
  'gameplay.lore_feuillet_acquisition_enabled': glBoolean(
    'gameplay.lore_feuillet_acquisition_enabled',
    'La valeur de lore_feuillet_acquisition_enabled doit être booléenne',
  ),
  'gameplay.lore_feuillet_acquisition_channels': {
    group: 'gameplay',
    type: 'json',
    shape: 'array',
    default: DEFAULT_GAMEPLAY.loreFeuilletAcquisitionChannels,
    normalize: normalizeAcquisitionChannels,
    errorMessage: 'La valeur de lore_feuillet_acquisition_channels doit être une liste',
  },
  'gameplay.lore_effacement_enabled': glBoolean(
    'gameplay.lore_effacement_enabled',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.lore_gemme_costs_enabled': glBoolean(
    'gameplay.lore_gemme_costs_enabled',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.lore_heart_rewards_enabled': glBoolean(
    'gameplay.lore_heart_rewards_enabled',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.lore_spoiler_max_level': glEnum(
    'gameplay.lore_spoiler_max_level',
    LORE_SPOILER_LEVELS,
    'Niveau spoiler lore invalide (cle, recit, secret)',
  ),
  'gameplay.plateau_markers_visible': glBoolean(
    'gameplay.plateau_markers_visible',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.plateau_zones_visible': glBoolean(
    'gameplay.plateau_zones_visible',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.plateau_marker_numbers_visible': glBoolean(
    'gameplay.plateau_marker_numbers_visible',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  // Fonds de repères : deux messages distincts (objet attendu / valeur d'un mode) — la
  // forme est donc laissée à `validate` (`shape: 'any'`), sans `errorMessage` unique.
  'gameplay.marker_backgrounds': {
    group: 'gameplay',
    type: 'json',
    shape: 'any',
    default: DEFAULT_GAMEPLAY.markerBackgrounds,
    validate: (value) => validateMarkerBackgrounds(value).error,
    normalize: normalizeMarkerBackgrounds,
  },
  'gameplay.marker_effect_auto_move_enabled': glBoolean(
    'gameplay.marker_effect_auto_move_enabled',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.market_hearts_enabled': glBoolean(
    'gameplay.market_hearts_enabled',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.market_feuillets_enabled': glBoolean(
    'gameplay.market_feuillets_enabled',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.team_composition_profile_recipes_enabled': glBoolean(
    'gameplay.team_composition_profile_recipes_enabled',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.board_focus_enabled': glBoolean(
    'gameplay.board_focus_enabled',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.board_focus_duration_ms': {
    group: 'gameplay',
    type: 'number',
    min: 150,
    max: 800,
    default: DEFAULT_GAMEPLAY.boardFocusDurationMs,
    validate: requireInteger,
    errorMessage: 'La valeur doit être un entier entre 150 et 800',
  },
  'gameplay.board_focus_restore_on_close': glBoolean(
    'gameplay.board_focus_restore_on_close',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.board_focus_fx_emoji': glBoolean(
    'gameplay.board_focus_fx_emoji',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.board_focus_fx_spotlight': glBoolean(
    'gameplay.board_focus_fx_spotlight',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.board_focus_fx_sparkles': glBoolean(
    'gameplay.board_focus_fx_sparkles',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.feuillet_zone_traversal_enabled': glBoolean(
    'gameplay.feuillet_zone_traversal_enabled',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  // --- « Tenir à deux » v2 --------------------------------------------------------------
  'gameplay.tenir_enabled': glBoolean('gameplay.tenir_enabled', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.tenir_surface': glEnum(
    'gameplay.tenir_surface',
    TENIR_SURFACES,
    'Surface invalide (tableau, hybride, tablette)',
  ),
  'gameplay.tenir_des_mode': glEnum(
    'gameplay.tenir_des_mode',
    TENIR_DES_MODES,
    'Mode de dés invalide (serveur, physique)',
  ),
  'gameplay.tenir_des_mode_par_surface': glJsonObject(
    'gameplay.tenir_des_mode_par_surface',
    (value) => validateJsonMap(value, [...TENIR_SURFACES], (v) => TENIR_DES_MODES.has(v)),
    'tenir_des_mode_par_surface : objet { tableau, hybride, tablette } → serveur | physique',
  ),
  'gameplay.tenir_des_count': glInteger('gameplay.tenir_des_count', 1, 5),
  'gameplay.tenir_des_physiques_validation': glEnum(
    'gameplay.tenir_des_physiques_validation',
    TENIR_DES_VALIDATIONS,
    'Validation des dés physiques invalide (prof, auto)',
  ),
  'gameplay.tenir_questions_de_case': glBoolean(
    'gameplay.tenir_questions_de_case',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.tenir_coup_de_main': glBoolean('gameplay.tenir_coup_de_main', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.tenir_questions_difficulte_max_par_plateau': glJsonObject(
    'gameplay.tenir_questions_difficulte_max_par_plateau',
    (value) =>
      validateJsonMap(
        value,
        ['1', '2', '3', '4'],
        (v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 5,
      ),
    'tenir_questions_difficulte_max_par_plateau : objet { 1, 2, 3, 4 } → entier de 1 à 5',
  ),
  'gameplay.tenir_questions_spirale': glInteger('gameplay.tenir_questions_spirale', 0, 100),
  'gameplay.tenir_vent': glBoolean('gameplay.tenir_vent', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.tenir_vent_cases': glInteger('gameplay.tenir_vent_cases', 1, 12),
  // M2 : un entier pour les deux peuples (une ancienne valeur objet en base retombe au défaut).
  'gameplay.tenir_fouilles_par_tour': glInteger('gameplay.tenir_fouilles_par_tour', 0, 10),
  'gameplay.tenir_fouilles_sous_voile': glInteger('gameplay.tenir_fouilles_sous_voile', 0, 10),
  'gameplay.tenir_fouille_seuils': glJsonObject(
    'gameplay.tenir_fouille_seuils',
    (value) => validateJsonMap(value, ['chaud', 'tiede'], isUnitFraction),
    'tenir_fouille_seuils : objet { chaud, tiede } → nombre entre 0 et 1',
  ),
  'gameplay.tenir_zones_par_plateau': glJsonObject(
    'gameplay.tenir_zones_par_plateau',
    (value) => validateJsonMap(value, ['1', '2', '3', '4'], isNonNegativeInteger),
    'tenir_zones_par_plateau : objet { 1, 2, 3, 4 } → entier ≥ 0',
  ),
  'gameplay.tenir_pistes_par_semaine': glInteger('gameplay.tenir_pistes_par_semaine', 0, 20),
  'gameplay.tenir_pages_par_semaine': glInteger('gameplay.tenir_pages_par_semaine', 0, 20),
  'gameplay.tenir_voile': glBoolean('gameplay.tenir_voile', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.tenir_voile_bonus_par_plateau': glJsonObject(
    'gameplay.tenir_voile_bonus_par_plateau',
    (value) => validateJsonMap(value, ['1', '2', '3', '4'], isNonNegativeInteger),
    'tenir_voile_bonus_par_plateau : objet { 1, 2, 3, 4 } → entier ≥ 0',
  ),
  'gameplay.tenir_palissement_pct': glInteger('gameplay.tenir_palissement_pct', 0, 100),
  'gameplay.tenir_palissement_max': glInteger('gameplay.tenir_palissement_max', 0, 100),
  'gameplay.tenir_recul_carnet_complet': glInteger('gameplay.tenir_recul_carnet_complet', 0, 20),
  'gameplay.tenir_recul_lumiere': glInteger('gameplay.tenir_recul_lumiere', 0, 20),
  'gameplay.tenir_marche': glBoolean('gameplay.tenir_marche', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.tenir_marche_pendant_tour': glBoolean(
    'gameplay.tenir_marche_pendant_tour',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.tenir_marche_annonces': glBoolean(
    'gameplay.tenir_marche_annonces',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.tenir_lecture_pendant_tour': glBoolean(
    'gameplay.tenir_lecture_pendant_tour',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.tenir_defis_case': glBoolean('gameplay.tenir_defis_case', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.tenir_defi_declenchement': glEnum(
    'gameplay.tenir_defi_declenchement',
    TENIR_DEFI_DECLENCHEMENTS,
    'tenir_defi_declenchement : arret ou passage',
  ),
  'gameplay.tenir_defi_recul': glInteger('gameplay.tenir_defi_recul', 0, 10),
  'gameplay.tenir_defis': glBoolean('gameplay.tenir_defis', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.tenir_defis_par_peuple': glBoolean(
    'gameplay.tenir_defis_par_peuple',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.tenir_defis_mode_equipe': glBoolean(
    'gameplay.tenir_defis_mode_equipe',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.tenir_parures': glBoolean('gameplay.tenir_parures', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.tenir_lumiere': glBoolean('gameplay.tenir_lumiere', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.tenir_lumiere_palier': glInteger('gameplay.tenir_lumiere_palier', 1, 999),
  'gameplay.tenir_chapardeur': glBoolean('gameplay.tenir_chapardeur', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.tenir_peripeties': glBoolean('gameplay.tenir_peripeties', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.tenir_olu_erreur_du_jour': glBoolean(
    'gameplay.tenir_olu_erreur_du_jour',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.tenir_escalier': glBoolean('gameplay.tenir_escalier', GENERIC_BOOLEAN_MESSAGE),
  'gameplay.tenir_progression_applique_case': glBoolean(
    'gameplay.tenir_progression_applique_case',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.tenir_relance': glBoolean('gameplay.tenir_relance', GENERIC_BOOLEAN_MESSAGE),
  // 0 = illimité (comportement d'avant le 7 novembre 2026).
  'gameplay.tenir_relances_max_par_tour': glInteger('gameplay.tenir_relances_max_par_tour', 0, 12),
  'gameplay.tenir_cases_positives': glEnum(
    'gameplay.tenir_cases_positives',
    TENIR_CASES_POSITIVES,
    'tenir_cases_positives : neutre ou brut',
  ),
  'gameplay.tenir_peripeties_cases_neutres': glBoolean(
    'gameplay.tenir_peripeties_cases_neutres',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  // E3 : plancher de pâlissement — une zone de rang < plancher est traitée comme de ce rang (0 = désactivé).
  'gameplay.tenir_palissement_rang_plancher': glInteger(
    'gameplay.tenir_palissement_rang_plancher',
    0,
    99,
  ),
  // E4 : un gain au-dessus du plafond va à la réserve de la caravane de l'équipe.
  'gameplay.tenir_surplus_reserve': glBoolean(
    'gameplay.tenir_surplus_reserve',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  // E5 : Olu signale une fois par séance les bourses pleines d'une équipe.
  'gameplay.tenir_olu_bourse_pleine': glBoolean(
    'gameplay.tenir_olu_bourse_pleine',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  // M23 : 0 = aucun délai après une mauvaise réponse à une fiche ; au plus une semaine.
  'gameplay.tenir_delai_fiche_secondes': glInteger(
    'gameplay.tenir_delai_fiche_secondes',
    0,
    604800,
  ),
  // M13 : délai de débat avant de répondre à une question de case (0 = aucun, une minute au plus).
  'gameplay.tenir_delai_debat_secondes': glInteger('gameplay.tenir_delai_debat_secondes', 0, 60),
  'gameplay.tenir_sablier_secondes': glInteger('gameplay.tenir_sablier_secondes', 10, 3600),
  // Interrupteur commun à tous les sabliers (équipe active, phase, défis).
  'gameplay.tenir_sablier_actif': glBoolean(
    'gameplay.tenir_sablier_actif',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  // Sablier de phase (hybride et tablette, pendant « jeu ») : durée en secondes, 0 = sans.
  'gameplay.tenir_sablier_phase_secondes': glInteger(
    'gameplay.tenir_sablier_phase_secondes',
    0,
    3600,
  ),
  // À la fin du sablier de phase, la console ouverte passe au souffle toute seule.
  'gameplay.tenir_sablier_phase_auto': glBoolean(
    'gameplay.tenir_sablier_phase_auto',
    GENERIC_BOOLEAN_MESSAGE,
  ),
  'gameplay.tenir_trimestres': glJsonObject(
    'gameplay.tenir_trimestres',
    validateTrimestres,
    'tenir_trimestres : objet { 1, 2, 3 } → ["MM-JJ", "MM-JJ"]',
  ),
  'gameplay.tenir_titre_prefixe_double': {
    group: 'gameplay',
    type: 'string',
    maxLength: 60,
    default: DEFAULT_GAMEPLAY.tenirTitrePrefixeDouble,
    errorMessage: 'Le préfixe doit être un texte de 60 caractères au plus',
  },
  // Pack de l'oiseau témoin (lot ecrans-10) : identifiant de catalogue, vide par défaut.
  'gameplay.oiseau_temoin_pack_id': {
    group: 'gameplay',
    type: 'string',
    maxLength: 120,
    default: DEFAULT_GAMEPLAY.oiseauTemoinPackId,
    errorMessage: 'L’identifiant du pack doit être un texte de 120 caractères au plus',
  },
};

const GL_MODULES_REGISTRY = {};
for (const camel of Object.keys(DEFAULT_MODULES)) {
  // Clé SQL reconstruite depuis le nom camel (mascotPacksEnabled → modules.mascot_packs_enabled).
  const key = `modules.${camel.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}`;
  GL_MODULES_REGISTRY[key] = {
    group: 'modules',
    type: 'boolean',
    default: DEFAULT_MODULES[camel],
    validate: requireBoolean,
    errorMessage: 'La valeur d’un module doit être booléenne',
  };
}

const GL_SETTINGS_REGISTRY = Object.freeze({
  ...GL_GAMEPLAY_REGISTRY,
  ...GL_MODULES_REGISTRY,
  // Conditionnement « marquer comme lu/appris » par reussite QCM (backbone GL — OFF par defaut).
  // Cles et defauts DERIVES du catalogue commun (lib/shared/gatingSettingsCore.js),
  // partage avec ForetMap. Ajouter un reglage la-bas l'ajoute ici : c'est ainsi que
  // GL herite de la tolerance d'essais, du plafond par session et de l'annonce, nes
  // cote ForetMap — et que ForetMap ne peut plus diverger a son tour.
  ...gatingRegistryEntries('gl', { group: 'gating' }),
  // Identité visuelle : objet JSON normalisé par `glBrand` (lu par `routes/gl/auth.js`).
  'platform.brand': {
    group: 'platform',
    type: 'json',
    shape: 'object',
    default: normalizeBrand(DEFAULT_GL_BRAND),
    normalize: normalizeBrand,
    errorMessage: 'La valeur de platform.brand doit etre un objet JSON',
  },
  // « Découvrir sans compte » (mode découverte, vitrine parents, borne) : lu à chaque requête
  // par `lib/glGuestMode.js`. Booléen strict (audit du 14/12/2026, O5) : la chaîne `"false"`
  // était enregistrée telle quelle et coupait le mode par accident — `"true"` aussi.
  'platform.guest_mode_enabled': {
    group: 'platform',
    type: 'boolean',
    default: true,
    validate: requireBoolean,
    errorMessage: 'Le mode découverte se règle par un booléen (true ou false)',
  },
  'gl.classes.team_templates': {
    group: 'platform',
    type: 'json',
    shape: 'object',
    default: {},
    validate: (v) => require('./gl/teamTemplates').normalizeTeamTemplates(v).error || null,
    normalize: (v) => require('./gl/teamTemplates').normalizeTeamTemplates(v).templates,
    errorMessage: 'Gabarits d’équipes invalides',
  },
});

function keysOfGroup(group) {
  return Object.keys(GL_SETTINGS_REGISTRY).filter(
    (key) => GL_SETTINGS_REGISTRY[key].group === group,
  );
}

const GAMEPLAY_KEYS = keysOfGroup('gameplay');
const MODULE_KEYS = keysOfGroup('modules');
const GATING_KEYS = gatingCore.gatingKeysFor('gl');
const DEFAULT_GATING = Object.freeze(gatingCore.buildGatingSettings({}, 'gl'));

const CACHE_TTL_MS = 30_000;

/**
 * Magasin unique `gl_settings` : cache plat versionné par écriture (toute écriture SQL du
 * process le périme), TTL 30 s en garde-fou. `allowUnknownKeys` : la table porte aussi des
 * clés libres (`platform.title`, intro, aide…) que le registre ne décrit pas.
 */
const store = createSettingsStore({
  table: 'gl_settings',
  registry: GL_SETTINGS_REGISTRY,
  // Certains tests remplacent `database.js` par une base factice sans version d'écriture
  // (`require.cache`) : repli sur le seul TTL plutôt que d'échouer au chargement.
  writeVersion: typeof db.getDataWriteVersion === 'function' ? db.getDataWriteVersion : () => 0,
  queryAll,
  execute,
  ttlMs: CACHE_TTL_MS,
  allowUnknownKeys: true,
});

// Correspondance inverse dérivée de camelKeyFor (G10) : plus de liste manuelle à
// maintenir — toute clé gameplay/module connue est couverte automatiquement.
let settingKeyByCamelCache = null;
function settingKeyForCamel(camel) {
  if (!settingKeyByCamelCache) {
    settingKeyByCamelCache = new Map();
    for (const key of GAMEPLAY_KEYS) {
      const camelKey = camelKeyFor(key);
      if (camelKey) settingKeyByCamelCache.set(camelKey, key);
    }
    for (const key of MODULE_KEYS) {
      const camelKey = moduleCamelKeyFor(key);
      if (camelKey) settingKeyByCamelCache.set(camelKey, key);
    }
  }
  return settingKeyByCamelCache.get(camel) || null;
}

// ---------------------------------------------------------------------
// Dérivés par domaine (camelCase), mémoïsés par identité du plat partagé du magasin :
// un plat frais = les trois objets reconstruits une fois, puis resservis tels quels.
// ---------------------------------------------------------------------

let derived = { flat: null, gameplay: null, modules: null, gating: null };

/**
 * Snapshots de test par domaine (`set*CacheForTests`) : ils court-circuitent la base et
 * — comme les anciens caches — ne tombent que sur leur TTL, un `invalidate*Cache()` ou
 * une écriture du même domaine via `upsertGlSetting`.
 */
const testSnapshots = { gameplay: null, modules: null, gating: null };

function buildGameplayFromFlat(flat) {
  const out = {};
  for (const key of GAMEPLAY_KEYS) out[camelKeyFor(key)] = flat[key];
  return out;
}

function buildModulesFromFlat(flat) {
  const out = {};
  for (const key of MODULE_KEYS) out[moduleCamelKeyFor(key)] = flat[key];
  return out;
}

function buildGatingFromFlat(flat) {
  const raw = {};
  for (const key of GATING_KEYS) {
    const name = gatingCore.gatingNameForKey('gl', key);
    if (name) raw[name] = flat[key];
  }
  // La normalisation (bornage, enums, booleens tolerants) est celle du coeur commun :
  // une valeur illisible retombe sur le defaut plutot que de casser une lecture.
  return gatingCore.buildGatingSettings(raw, 'gl');
}

const DOMAIN_BUILDERS = {
  gameplay: buildGameplayFromFlat,
  modules: buildModulesFromFlat,
  gating: buildGatingFromFlat,
};

async function readDomain(domain, forceRefresh) {
  if (forceRefresh) {
    testSnapshots[domain] = null;
    store.invalidate();
  }
  const snapshot = testSnapshots[domain];
  if (snapshot) {
    if (snapshot.expiresAt > Date.now()) return snapshot.value;
    testSnapshots[domain] = null;
  }
  const flat = await store.loadFlatShared();
  if (derived.flat !== flat) derived = { flat, gameplay: null, modules: null, gating: null };
  if (!derived[domain]) derived[domain] = DOMAIN_BUILDERS[domain](flat);
  return derived[domain];
}

function setDomainSnapshotForTests(domain, defaults, value, ttlMs) {
  if (value == null) {
    testSnapshots[domain] = null;
    return;
  }
  testSnapshots[domain] = { value: { ...defaults, ...value }, expiresAt: Date.now() + ttlMs };
}

function domainOfKey(key) {
  const meta = metaOf(GL_SETTINGS_REGISTRY, key);
  if (meta && DOMAIN_BUILDERS[meta.group]) return meta.group;
  return null;
}

async function getGameplaySettings({ forceRefresh = false } = {}) {
  return readDomain('gameplay', forceRefresh);
}

async function getGlModulesSettings({ forceRefresh = false } = {}) {
  return readDomain('modules', forceRefresh);
}

async function getGlGatingSettings({ forceRefresh = false } = {}) {
  return readDomain('gating', forceRefresh);
}

/**
 * « Tenir à deux » (M23) : secondes du réglage `tenir_delai_fiche_secondes` → heures entières du
 * verrou de nouvelle tentative (0 = aucun délai ; sinon arrondi à l'heure supérieure, le verrou
 * du conditionnement compte en heures).
 */
function heuresDuDelaiFiche(secondes) {
  const s = Math.max(0, Math.trunc(Number(secondes) || 0));
  return s > 0 ? Math.ceil(s / 3600) : 0;
}

/**
 * Réglages de conditionnement servis au **moteur** G&L (`lib/pedago/gatingProducts.js`). Quand
 * le mode « Tenir » est actif, le délai après une mauvaise réponse à une fiche est imposé par
 * `gameplay.tenir_delai_fiche_secondes` (`retryCooldownForcedHours`, qui prime sur toutes les
 * couches de la politique) : à 0, une erreur ne coûte rien. Mode coupé : rien n'est imposé.
 */
async function getGlGatingSiteSettings() {
  const [site, gameplay] = await Promise.all([getGlGatingSettings(), getGameplaySettings()]);
  if (gameplay?.tenirEnabled !== true) return site;
  return {
    ...site,
    retryCooldownForcedHours: heuresDuDelaiFiche(gameplay.tenirDelaiFicheSecondes),
  };
}

function invalidateGameplayCache() {
  testSnapshots.gameplay = null;
  store.invalidate();
}

function invalidateModulesCache() {
  testSnapshots.modules = null;
  store.invalidate();
}

function invalidateGatingCache() {
  testSnapshots.gating = null;
  store.invalidate();
}

/** Test helper : court-circuiter la lecture BDD en injectant un snapshot. */
function setGameplayCacheForTests(value, ttlMs = CACHE_TTL_MS) {
  setDomainSnapshotForTests('gameplay', DEFAULT_GAMEPLAY, value, ttlMs);
}

function setModulesCacheForTests(value, ttlMs = CACHE_TTL_MS) {
  setDomainSnapshotForTests('modules', DEFAULT_MODULES, value, ttlMs);
}

/** Test helper : injecter un snapshot de reglages gating (court-circuite la BDD). */
function setGatingCacheForTests(value, ttlMs = CACHE_TTL_MS) {
  setDomainSnapshotForTests('gating', DEFAULT_GATING, value, ttlMs);
}

/**
 * Valide une valeur candidate pour une clé GL via le registre (`castValue`, messages
 * historiques par `errorMessage`). Une clé hors registre (`platform.title`, …) est rendue
 * telle quelle : le contrat « clé sans validateur persistée en l'état » est conservé.
 * @returns {{ value: any } | { error: string }}
 */
function validateGlSettingValue(key, value) {
  const meta = metaOf(GL_SETTINGS_REGISTRY, key);
  if (!meta) return { value };
  try {
    return { value: castValue(meta, value) };
  } catch (error) {
    return { error: error.message };
  }
}

/**
 * Upsert d'un reglage GL dans gl_settings (valeur serialisee en JSON).
 *
 * **Invalide désormais le cache** (et le snapshot de test du domaine concerné, comme le
 * faisait la route après chaque PUT) : l'appelant n'a plus rien à faire. La valeur est
 * écrite telle quelle — la validation (route via `validateGlSettingValue`, cœur de
 * conditionnement via `setGlGatingSetting`) a lieu en amont.
 */
async function upsertGlSetting(key, value, userId = null) {
  await store.upsert(key, value, { validate: false, extraColumns: { updated_by: userId } });
  const domain = domainOfKey(key);
  if (domain) testSnapshots[domain] = null;
}

/**
 * Ecrit un reglage de gating GL (valide, persiste dans gl_settings, invalide le cache).
 * @returns {{ ok: true, key: string, value: any } | { ok: false, error: string }}
 */
async function setGlGatingSetting(key, value, updatedBy = null) {
  const name = gatingCore.gatingNameForKey('gl', key);
  if (!name) return { ok: false, error: 'Cle de reglage gating inconnue' };
  // Refus explicite hors bornes plutot que bornage silencieux : borner sans le dire
  // ferait croire au MJ que sa valeur a ete prise en compte.
  const checked = gatingCore.validateGatingSetting(name, value);
  if (!checked.ok) return { ok: false, error: checked.error };
  await upsertGlSetting(key, checked.value, updatedBy == null ? null : String(updatedBy));
  invalidateGatingCache();
  // Sévérité ou interrupteur global : le cache des questions réservées au tirage est périmé.
  require('./learningGatingLockMode').invalidateStrictCodesCache();
  return { ok: true, key, value: checked.value };
}

module.exports = {
  GL_SETTINGS_REGISTRY,
  GAMEPLAY_KEYS,
  MODULE_KEYS,
  GATING_KEYS,
  DEFAULT_GATING,
  getGlGatingSettings,
  getGlGatingSiteSettings,
  heuresDuDelaiFiche,
  invalidateGatingCache,
  setGatingCacheForTests,
  setGlGatingSetting,
  upsertGlSetting,
  validateGlSettingValue,
  MARKER_QUESTION_RETRIGGER_VALUES,
  LORE_SPOILER_LEVELS,
  SPELL_CAST_CONTRIBUTION_MODES,
  SPELL_CAST_TEAM_SCOPES,
  SPELL_CAST_APPROVAL_MODES,
  MASCOT_MOVE_ACTORS,
  TENIR_SURFACES,
  TENIR_DES_MODES,
  TENIR_DES_VALIDATIONS,
  TENIR_SETTING_KEYS,
  DEFAULT_GAMEPLAY,
  DEFAULT_MODULES,
  camelKeyFor,
  settingKeyForCamel,
  moduleCamelKeyFor,
  getGameplaySettings,
  getGlModulesSettings,
  invalidateGameplayCache,
  invalidateModulesCache,
  setGameplayCacheForTests,
  setModulesCacheForTests,
};
