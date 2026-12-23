/**
 * Logique pure de la vue des réglages plateforme GL (`GLSettingsView`).
 * Constantes de toggles/options + helpers de normalisation et validation,
 * sans dépendance React. Couverts par `tests-ui/gl/glSettingsForm.test.js`.
 */

import { getBuildBrand } from '../../shared/brand/brandNames.js';
import {
  DEFAULT_MARKER_BACKGROUNDS,
  normalizeMarkerBackgrounds,
} from '../../shared/glMarkerBackgroundsCore.js';

/** Options d'affichage du fond de repère par mode (label / emoji / icône). */
export const MARKER_BACKGROUND_UI_MODES = Object.freeze([
  { value: 'transparent', label: 'Transparent' },
  { value: 'classic', label: 'Classique (orange / blanc)' },
  { value: 'custom', label: 'Couleur personnalisée' },
]);

export const MARKER_BACKGROUND_MODE_LABELS = Object.freeze({
  label: 'Libellé (texte)',
  emoji: 'Emoji',
  icon: 'Icône',
});

/** Lit et normalise les fonds de repères depuis l'objet settings admin. */
export function readMarkerBackgroundsSetting(settings) {
  const raw = settings?.['gameplay.marker_backgrounds'];
  return normalizeMarkerBackgrounds(raw ?? DEFAULT_MARKER_BACKGROUNDS);
}

/** Déduit le mode UI (transparent / classic / custom) pour un mode de repère. */
export function markerBackgroundUiMode(value) {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();
  if (normalized === 'transparent' || normalized === 'classic') return normalized;
  if (/^#[0-9a-f]{6}$/i.test(String(value || '').trim())) return 'custom';
  return 'transparent';
}

/** Valeur stockée API à partir du mode UI et d'une couleur hex optionnelle. */
export function markerBackgroundStoredValue(uiMode, customHex, fallbackHex = '#fb923c') {
  if (uiMode === 'transparent' || uiMode === 'classic') return uiMode;
  const raw = String(customHex || fallbackHex || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toLowerCase();
  return 'transparent';
}

/**
 * « Découvrir sans compte » (`platform.guest_mode_enabled`) : allumé si la clé est absente,
 * coupé sinon, sauf valeur `true` exacte — même lecture que le serveur (`lib/glGuestMode.js`),
 * pour que l'interrupteur ne dise jamais « allumé » quand le serveur refuse.
 */
export function readGuestModeEnabledSetting(settings) {
  const value = settings?.['platform.guest_mode_enabled'];
  if (value === undefined || value === null) return true;
  return value === true;
}

/** Interrupteur « Découvrir sans compte » des réglages plateforme (audit du 14/12/2026, O5). */
export const GUEST_MODE_TOGGLE = Object.freeze({
  key: 'platform.guest_mode_enabled',
  label: 'Découvrir sans compte (mode découverte, vitrine parents, borne)',
  hint: 'Allumé par défaut. Coupé : le bouton « Découvrir sans compte » disparaît de l’écran de connexion, la vitrine (?demo=parents) et la borne (?kiosque=1) affichent que la découverte est fermée, et les visites en cours s’arrêtent à la requête suivante. La variable d’environnement GL_GUEST_MODE_DISABLED=1 le coupe aussi, quel que soit cet interrupteur.',
});

/** Repères visibles par défaut si le réglage plateforme est absent. */
export function readPlateauMarkersVisibleSetting(settings) {
  const value = settings?.['gameplay.plateau_markers_visible'];
  if (value == null) return true;
  return value === true || value === 'true';
}

/** Numéros de parcours masqués par défaut sur la carte en partie. */
export function readPlateauMarkerNumbersVisibleSetting(settings) {
  const value = settings?.['gameplay.plateau_marker_numbers_visible'];
  if (value == null) return false;
  return value === true || value === 'true';
}

/**
 * Lit un drapeau gameplay **actif par défaut** (absent / illisible = vrai),
 * aligné sur ForetMap `placeFocusSettings.readBool` (ANIM-24).
 */
function readGameplayFlagDefaultOn(settings, key) {
  const value = settings?.[key];
  if (value === true || value === 1 || value === '1' || value === 'true') return true;
  if (value === false || value === 0 || value === '0' || value === 'false') return false;
  return true;
}

/** Zoom sur le repère / la zone avant le popover d'arrivée (défaut : actif). */
export function readBoardFocusEnabledSetting(settings) {
  return readGameplayFlagDefaultOn(settings, 'gameplay.board_focus_enabled');
}

/** Retour à la vue d'avant à la fermeture du popover (défaut : actif). */
export function readBoardFocusRestoreSetting(settings) {
  return readGameplayFlagDefaultOn(settings, 'gameplay.board_focus_restore_on_close');
}

/** Durées proposées pour le zoom du plateau (ms, bornes serveur 150..800). */
export const BOARD_FOCUS_DURATION_OPTIONS = Object.freeze([
  { value: 200, label: 'Rapide (0,2 s)' },
  { value: 350, label: 'Normal (0,35 s, défaut)' },
  { value: 500, label: 'Doux (0,5 s)' },
  { value: 800, label: 'Lent (0,8 s)' },
]);

/** Durée du zoom du plateau, bornée 150..800 (défaut 350). */
export function readBoardFocusDurationSetting(settings) {
  const n = Number(settings?.['gameplay.board_focus_duration_ms']);
  if (!Number.isFinite(n)) return 350;
  return Math.min(800, Math.max(150, Math.round(n)));
}

/** Toggles d'affichage repères / zones feuillets sur la carte en partie. */
export const MAP_DISPLAY_TOGGLES = [
  {
    key: 'gameplay.plateau_markers_visible',
    label: 'Repères visibles sur la carte',
    hint: 'Affiche les repères interactifs sur le plateau en partie (défaut : visible).',
    readChecked: readPlateauMarkersVisibleSetting,
  },
  {
    key: 'gameplay.plateau_marker_numbers_visible',
    label: 'Numéros de parcours sur les repères',
    hint: 'Affiche 1, 2, 3… sur chaque repère en mode « parcours numéroté » (défaut : masqué).',
    readChecked: readPlateauMarkerNumbersVisibleSetting,
  },
  {
    key: 'gameplay.plateau_zones_visible',
    label: 'Zones feuillets visibles sur la carte',
    hint: 'Affiche les polygones de zones feuillets sur le plateau en partie (défaut : masqué).',
    readChecked: readGameplayFlag,
  },
  {
    key: 'gameplay.marker_effect_auto_move_enabled',
    label: 'Déplacement auto (effet de case)',
    hint: "En parcours numéroté, applique automatiquement le delta de cases des repères (sans effet sur la case d'arrivée).",
    readChecked: readGameplayFlag,
  },
  {
    key: 'gameplay.board_focus_enabled',
    label: 'Zoom sur le repère ou la zone avant le popover',
    hint: "À l'arrivée de la mascotte, la carte zoome brièvement sur le repère ou la zone, puis ouvre le popover (question, effet, contenu, feuillet). Défaut : actif.",
    readChecked: readBoardFocusEnabledSetting,
  },
  {
    key: 'gameplay.board_focus_restore_on_close',
    label: 'Revenir à la vue d’avant à la fermeture du popover',
    hint: 'La carte reprend son zoom et son centrage d’avant le zoom (défaut : actif).',
    readChecked: readBoardFocusRestoreSetting,
  },
  {
    key: 'gameplay.board_focus_fx_emoji',
    label: 'Effet : l’emoji du lieu s’envole pendant le zoom',
    hint: 'L’emoji du repère ou de la zone grossit très vite en s’effaçant pendant le zoom, et atterrit au retour (défaut : actif).',
    readChecked: (settings) => readGameplayFlagDefaultOn(settings, 'gameplay.board_focus_fx_emoji'),
  },
  {
    key: 'gameplay.board_focus_fx_spotlight',
    label: 'Effet : projecteur sur le lieu',
    hint: 'Le reste du plateau s’assombrit pendant le zoom et tant que le popover est ouvert (défaut : actif).',
    readChecked: (settings) =>
      readGameplayFlagDefaultOn(settings, 'gameplay.board_focus_fx_spotlight'),
  },
  {
    key: 'gameplay.board_focus_fx_sparkles',
    label: 'Effet : étincelles à l’arrivée',
    hint: 'Une couronne d’étincelles dorées jaillit du lieu pendant le zoom (défaut : actif).',
    readChecked: (settings) =>
      readGameplayFlagDefaultOn(settings, 'gameplay.board_focus_fx_sparkles'),
  },
];

/** Toggles gameplay (modes standard puis complet), avec libellé et aide. */
export const GAMEPLAY_TOGGLES = [
  {
    key: 'gameplay.turns_enabled',
    camel: 'turnsEnabled',
    label: 'Tours de jeu',
    hint: 'Mode classique : le MJ lance un tour, chaque équipe joue et déplace sa mascotte une fois par tour.',
  },
  {
    key: 'gameplay.narration_enabled',
    camel: 'narrationEnabled',
    label: 'Narration MJ',
    hint: 'Le MJ peut envoyer un message narratif aux joueurs (mode standard).',
  },
  {
    key: 'gameplay.player_actions_enabled',
    camel: 'playerActionsEnabled',
    label: 'Actions joueurs',
    hint: 'Les joueurs peuvent proposer une action que le MJ valide (mode complet).',
  },
  {
    key: 'gameplay.scoring_enabled',
    camel: 'scoringEnabled',
    label: 'Score par équipe',
    hint: 'Tableau de score et bonus à la validation des actions (mode complet).',
  },
  {
    key: 'gameplay.vitality_enabled',
    camel: 'vitalityEnabled',
    label: 'Points de vie et de pouvoir',
    hint: 'Bourses persistantes par joueur. En « Tenir à deux » : une seule monnaie, les gemmes (💎). Jeu classique : PV (❤️) et points de pouvoir (💎), gérés par le MJ.',
  },
  {
    key: 'gameplay.market_hearts_enabled',
    camel: 'marketHeartsEnabled',
    label: 'Cœurs échangeables sur le Marché',
    hint: 'Jeu classique seulement — en « Tenir à deux », il n’y a qu’une monnaie, les gemmes, et ce réglage est sans effet. Désactivé par défaut : seules les gemmes (💎) circulent. À laisser désactivé si un cœur peut être retiré pour un écart de conduite — sinon la sanction se rachète ou se fait offrir.',
  },
  {
    key: 'gameplay.market_feuillets_enabled',
    camel: 'marketFeuilletsEnabled',
    label: 'Feuillets échangeables sur le Marché',
    hint: 'Activé par défaut : un feuillet donné est recopié (le donneur garde le sien) et devient lisible par toute l’équipe du receveur. Nécessite le module Carnet de Sélène.',
  },
  {
    key: 'gameplay.team_composition_profile_recipes_enabled',
    camel: 'teamCompositionProfileRecipesEnabled',
    label: 'Recettes d’équipes fondées sur le profil',
    hint: 'Activé par défaut : la composition automatique propose aussi « Mixte », « Complémentarité » et « Groupes de besoin », calculées à la volée depuis les actions de jeu (rien n’est enregistré ni affiché aux élèves). Désactiver ne laisse que l’aléatoire, l’aléatoire à mémoire et la reconduction.',
  },
];

/** Drapeaux d'activation des modules GL côté interface. */
export const MODULE_TOGGLES = [
  {
    key: 'modules.mascot_packs_enabled',
    label: 'Studio mascottes',
    hint: 'Affiche la gestion mascottes/packs.',
  },
  {
    key: 'modules.context_comments_enabled',
    label: 'Commentaires contextuels',
    hint: 'Prépare le module commentaires GL.',
  },
  {
    key: 'modules.forum_enabled',
    label: 'Forum',
    hint: 'Active le forum GL (API refusée si coupé).',
  },
  {
    key: 'modules.presence_enabled',
    label: 'Présence en ligne',
    hint: 'Pastilles « en ligne » sur les stats MJ/admin (staff uniquement).',
  },
  {
    key: 'modules.notifications_enabled',
    label: 'Notifications',
    hint: 'Prépare le centre de notifications GL.',
  },
  { key: 'modules.tutorials_enabled', label: 'Tutoriels', hint: 'Prépare le module tutoriels GL.' },
  { key: 'modules.help_enabled', label: 'Aide contextuelle', hint: 'Prépare l’onboarding GL.' },
  {
    key: 'modules.intro_enabled',
    label: 'Intro cinématique',
    hint: 'Écran d’introduction avant la connexion (1ère visite + lien « Revoir l’intro »).',
  },
  {
    key: 'modules.journal_enabled',
    label: 'Journal/Histoire',
    hint: 'Affiche l’onglet Histoire et la timeline évènements de partie.',
  },
  {
    key: 'modules.voyageur_enabled',
    label: 'Mon sac (l’espace personnel de l’élève)',
    hint: 'Onglet d’accueil des joueurs : niveau à deux regards (proche / loin), expédition en cours et grimoire personnel (sortilèges lançables hors séance). Éteint, les joueurs arrivent sur Le chemin.',
  },
  {
    key: 'modules.voyageur_sounds_enabled',
    label: 'Sons du jeu',
    hint: 'Petits sons synthétisés (« +1 », niveau atteint, sortilèges, gestes de mascotte), à volume bas. Chaque élève peut aussi les couper depuis Mon sac. Éteindre ici les coupe pour toute la plateforme (utile en classe), y compris les sons du tour : dés, réponses, pages, oiseau, au tableau et sur les tablettes d’équipe.',
  },
  {
    key: 'modules.table_de_jeu_enabled',
    label: 'Table de jeu (habillage, animations, plumes de l’oiseau)',
    hint: 'Les écrans des élèves deviennent une table de jeu : bois sous le paysage, parchemin, plaques de laiton, jetons de verre, cadre du peuple de l’équipe. Éteint : l’affichage d’avant, sans rien changer aux règles ni aux données.',
  },
  {
    key: 'modules.rewards_enabled',
    label: 'Badges individuels',
    hint: 'Badges par paliers (Fil, Nœud, Étoffe) calculés sur ce que chaque élève fait vraiment, célébrés en privé avec Olu, vitrine du prof sans classement. Aucun badge ne donne de ressource. Éteint, l’API /api/gl/rewards répond 503 et les écrans se taisent.',
  },
  {
    key: 'modules.player_journal_enabled',
    label: 'Mon journal (carnet personnel)',
    hint: 'Carnet éditable par chaque joueur (texte, images, encarts).',
  },
  {
    key: 'modules.zone_music_enabled',
    label: 'Musique des zones',
    hint: 'Ambiance sonore par zone sur la carte de jeu (fondus en transition). Les zones se définissent dans Contenus → Chapitres.',
  },
  {
    key: 'modules.market_enabled',
    label: 'Marché',
    hint: 'Échanges de gemmes entre joueurs de la classe (nécessite la vitalité). Les cœurs ne circulent que si « Cœurs échangeables sur le Marché » est activé.',
  },
  {
    key: 'modules.spell_cast_enabled',
    label: 'Lancement de sortilèges',
    hint: 'Assistant MJ : pool multi-équipes (gemmes/cœurs). Activer aussi la vitalité et « MJ only » pour réserver le lancement au staff.',
  },
  {
    key: 'modules.virtual_dice_enabled',
    label: 'Dés virtuels',
    hint: 'Bouton et lanceur de dés D6 sur la carte de jeu (jusqu’à 5 dés).',
  },
  {
    key: 'modules.lore_carnet_enabled',
    label: 'Carnet de Sélène',
    hint: 'Feuillets narratifs, découverte par zone et onglet carnet.',
  },
  {
    key: 'modules.lore_glossary_enabled',
    label: 'Lexique du lore',
    hint: 'Glossaire narratif distinct du glossaire SVT.',
  },
];

/** Champs de contenu révélables en aperçu d'un feuillet verrouillé (liste du carnet). */
export const FEUILLET_PREVIEW_FIELD_OPTIONS = Object.freeze([
  { value: 'incipit', label: 'Incipit (phrase d’accroche)' },
  { value: 'ideeCle', label: 'Idée-clé' },
  { value: 'imageUrl', label: 'Illustration (vignette)' },
  { value: 'ancrageScientifique', label: 'Ancrage scientifique' },
]);

const FEUILLET_PREVIEW_FIELD_VALUES = new Set(FEUILLET_PREVIEW_FIELD_OPTIONS.map((o) => o.value));

/**
 * Lit la liste des champs d'aperçu (feuillet non découvert) depuis les réglages.
 * Défaut : `['incipit']` si le réglage est absent. Filtre les valeurs inconnues.
 */
export function readFeuilletPreviewFields(settings) {
  const raw = settings?.['gameplay.lore_feuillet_preview_fields'];
  if (!Array.isArray(raw)) return ['incipit'];
  const out = [];
  for (const value of raw) {
    const field = String(value || '').trim();
    if (FEUILLET_PREVIEW_FIELD_VALUES.has(field) && !out.includes(field)) out.push(field);
  }
  return out;
}

/** Calcule la nouvelle liste d'aperçu après (dé)cochage d'un champ. */
export function toggleFeuilletPreviewField(current, field, checked) {
  const base = Array.isArray(current) ? current.filter((f) => f !== field) : [];
  return checked && FEUILLET_PREVIEW_FIELD_VALUES.has(field) ? [...base, field] : base;
}

/** Canaux d'acquisition ③ : élément consultable dont la consultation gatée peut donner un feuillet. */
export const FEUILLET_ACQUISITION_CHANNEL_OPTIONS = Object.freeze([
  { value: 'species', label: 'Fiches espèces' },
  { value: 'glossary', label: 'Glossaire scientifique' },
  { value: 'lore_glossary', label: 'Lexique du lore' },
  { value: 'tutorial', label: 'Tutoriels' },
  { value: 'content_page', label: 'Pages de contenu' },
  { value: 'ecosystem', label: 'Écosystèmes' },
]);

const FEUILLET_ACQUISITION_CHANNEL_VALUES = new Set(
  FEUILLET_ACQUISITION_CHANNEL_OPTIONS.map((o) => o.value),
);

/** Lit la liste des canaux d'acquisition activés (défaut : tous). */
export function readFeuilletAcquisitionChannels(settings) {
  const raw = settings?.['gameplay.lore_feuillet_acquisition_channels'];
  if (!Array.isArray(raw)) return FEUILLET_ACQUISITION_CHANNEL_OPTIONS.map((o) => o.value);
  const out = [];
  for (const v of raw) {
    const c = String(v || '').trim();
    if (FEUILLET_ACQUISITION_CHANNEL_VALUES.has(c) && !out.includes(c)) out.push(c);
  }
  return out;
}

/** Calcule la nouvelle liste de canaux après (dé)cochage. */
export function toggleFeuilletAcquisitionChannel(current, channel, checked) {
  const base = Array.isArray(current) ? current.filter((c) => c !== channel) : [];
  return checked && FEUILLET_ACQUISITION_CHANNEL_VALUES.has(channel) ? [...base, channel] : base;
}

/**
 * Options du mode de contribution au lancement de sortilèges.
 * G12 — l'ordre suit la prudence décroissante : le défaut (`self_only`) en tête, les
 * modes qui laissent un élève dépenser la vitalité d'un camarade signalés comme tels.
 * Le MJ et l'admin, eux, répartissent toujours pour qui ils veulent.
 */
export const SPELL_CAST_CONTRIBUTION_OPTIONS = [
  { value: 'self_only', label: 'Chaque joueur saisit uniquement sa contribution (défaut)' },
  {
    value: 'coordinator',
    label: '⚠️ Coordinateur : un élève dépense les points de toute l’équipe',
  },
  { value: 'both', label: '⚠️ Les deux : un élève peut dépenser les points d’un camarade' },
];

/** Options de portée d'équipe pour le lancement de sortilèges. */
export const SPELL_CAST_TEAM_SCOPE_OPTIONS = [
  { value: 'own_team', label: 'Uniquement son équipe (défaut)' },
  { value: 'mj_any', label: 'Joueur : son équipe · MJ : toutes les équipes' },
  { value: 'any_team', label: '⚠️ Toutes les équipes de la partie, joueurs compris' },
];

/** Options du mode d'approbation des sortilèges (mode classique). */
export const SPELL_CAST_APPROVAL_MODE_OPTIONS = [
  { value: 'per_spell', label: 'Par sort (selon le catalogue de sortilèges)' },
  { value: 'auto', label: 'Automatique (lancement immédiat)' },
  { value: 'mj_required', label: 'Validation du MJ obligatoire' },
];

/** Options de l'acteur qui déplace la mascotte (mode classique). */
export const MASCOT_MOVE_ACTOR_OPTIONS = [
  { value: 'mj', label: 'Maître du jeu (contrôle libre)' },
  { value: 'players', label: 'Joueurs (un déplacement par tour)' },
];

/**
 * Pack de l'oiseau témoin (chantier G&L « décisions », lot ecrans-10, décision 41) : identifiant
 * de catalogue (`srv-…`) du pack publié qui anime l'oiseau posé sur le plateau. Posé, ce pack
 * n'est plus proposé à une équipe. Vide (défaut) : la silhouette, rien n'est exclu.
 */
export const OISEAU_TEMOIN_SETTING = Object.freeze({
  key: 'gameplay.oiseau_temoin_pack_id',
  label: 'Pack de l’oiseau témoin (identifiant du studio)',
  hint:
    'Le pack publié qui anime l’oiseau posé sur le plateau « Tenir à deux ». Il n’est alors ' +
    'plus proposé aux équipes. Vide : l’oiseau garde sa silhouette, et le pack reste proposé.',
});

/** Identifiant du pack de l'oiseau témoin, `''` sans réglage. */
export function readOiseauTemoinPackId(settings) {
  return String(settings?.[OISEAU_TEMOIN_SETTING.key] ?? '')
    .replace(/^"|"$/g, '')
    .trim();
}

/**
 * Lit un drapeau gameplay booléen depuis l'objet `settings` (les valeurs
 * peuvent être un booléen ou la chaîne `'true'`).
 */
export function readGameplayFlag(settings, key) {
  const value = settings?.[key];
  return value === true || value === 'true';
}

/**
 * Lit une valeur de réglage texte de type énumération en retirant les guillemets
 * encadrants éventuels et en appliquant une valeur par défaut.
 */
export function readSelectSetting(settings, key, fallback) {
  return String(settings?.[key] || fallback).replace(/^"|"$/g, '');
}

/**
 * Normalise une valeur de points (PV/PP) lue des réglages en chaîne pour un
 * champ contrôlé : nombre tel quel, sinon `Number(...)` ou repli 3.
 */
export function normalizeInitialPoints(raw) {
  return String(typeof raw === 'number' ? raw : Number(raw) || 3);
}

/**
 * Construit l'état initial du formulaire depuis l'objet `settings` chargé.
 * Renvoie titre/sous-titre (chaînes) et PV/PP initiaux normalisés.
 */
export function settingsToIdentityFields(settings) {
  const next = settings || {};
  return {
    title: String(next['platform.title'] || getBuildBrand().glName),
    subtitle: String(next['platform.subtitle'] || ''),
    defaultHealthPoints: normalizeInitialPoints(next['gameplay.default_health_points']),
    defaultPowerPoints: normalizeInitialPoints(next['gameplay.default_power_points']),
  };
}

/** Valide que les PV/PP initiaux sont des entiers entre 0 et 99. */
export function areVitalityValuesValid(health, power) {
  return (
    Number.isInteger(health) &&
    health >= 0 &&
    health <= 99 &&
    Number.isInteger(power) &&
    power >= 0 &&
    power <= 99
  );
}

/**
 * Calcule les changements gameplay à appliquer pour un profil de séance.
 * Renvoie la liste des `[key, value]` dont la valeur diffère de l'état courant.
 */
export function gameplayPresetChanges(settings, preset) {
  if (!preset?.settings) return [];
  return Object.entries(preset.settings).filter(
    ([key, value]) => readGameplayFlag(settings, key) !== value,
  );
}
