import { getBuildBrand } from '../../shared/brand/brandNames.js';

export const GL_TAB_STORAGE_KEY = 'gl_active_tab';

/**
 * Navigation d'un élève (chantier G&L « décisions », lot ecrans-8) : **cinq onglets, dans l'ordre
 * du parcours** — Mon sac, Le chemin, Le carnet, La nature, La caravane — et, hors de la barre,
 * « Comprendre le jeu » (le bouton du dock). `tab` vaut toujours l'identifiant d'un sous-onglet ;
 * un identifiant de regroupement se replie sur son premier sous-onglet visible
 * (`src/gl/utils/glAppShellHelpers.js`, qui porte aussi la table des anciens identifiants).
 *
 * `peinte` : clé de l'icône peinte de la médiathèque (28 px), montrée à l'élève quand la table de
 * jeu est allumée ; sans image, le libellé seul, sans emoji. `icon` : l'emoji d'avant, gardé pour
 * le prof, pour une session invitée et table éteinte.
 */

/** Onglets épinglés sur la barre du bas (téléphone) ; les autres passent dans « Plus ». */
export const GL_MOBILE_PRIMARY_TAB_IDS = ['seuil', 'maps', 'carnet'];

/**
 * « Mon sac » : l'espace personnel de l'élève — niveau du voyageur, expédition en cours, grimoire
 * (module `voyageurEnabled`, `routes/gl/voyageur.js`). L'identifiant `seuil` ne se renomme pas.
 */
export const GL_SEUIL_TAB = { id: 'seuil', label: 'Mon sac', icon: '🌗', peinte: 'GL_icone_sac' };

/** « Le chemin » : l'écran d'équipe pendant le tour, le plateau le reste du temps. */
export const GL_CHEMIN_TAB = {
  id: 'maps',
  label: 'Le chemin',
  icon: '🗺️',
  peinte: 'GL_icone_chemin',
};

/**
 * Sous-onglets de « Le carnet ». `chasse` : seulement quand une partie « Tenir à deux » en cours
 * sert le carnet de la caravane ; `module` : clé `modules.*` requise.
 */
export const GL_CARNET_SUB_TABS = [
  { id: 'pages-caravane', label: 'Les pages de la caravane', icon: '📖', chasse: true },
  { id: 'selene-carnet', label: 'Mes pages', icon: '📒', module: 'loreCarnetEnabled' },
  { id: 'history', label: 'Le récit', icon: '📜', module: 'journalEnabled' },
];

export const GL_CARNET_SUB_TAB_IDS = GL_CARNET_SUB_TABS.map((tab) => tab.id);

export const GL_CARNET_TAB = {
  id: 'carnet',
  label: 'Le carnet',
  icon: '📒',
  peinte: 'GL_icone_carnet',
};

/** Sous-onglets de « La nature ». */
export const GL_NATURE_SUB_TABS = [
  { id: 'ecosystemes', label: 'Les biomes', icon: '🌿' },
  { id: 'biodiversite', label: 'Les espèces', icon: '🦋' },
  { id: 'glossary', label: 'Les mots', icon: '📚' },
];

export const GL_NATURE_SUB_TAB_IDS = GL_NATURE_SUB_TABS.map((tab) => tab.id);

export const GL_NATURE_TAB = {
  id: 'nature',
  label: 'La nature',
  icon: '🌳',
  peinte: 'GL_icone_nature',
};

/**
 * Sous-onglets de « La caravane » (`module` = clé `modules.*` ; le Marché exige aussi la
 * vitalité). Le Forum vient en dernier, seulement si son module est allumé.
 */
export const GL_CARAVANE_SUB_TABS = [
  { id: 'market', label: 'Le Marché', icon: '🤝', module: 'marketEnabled', requiresVitality: true },
  { id: 'my-journal', label: 'Mon journal', icon: '📔', module: 'playerJournalEnabled' },
  { id: 'forum', label: 'Forum', icon: '💬', module: 'forumEnabled', absentSiVide: true },
];

export const GL_CARAVANE_SUB_TAB_IDS = GL_CARAVANE_SUB_TABS.map((tab) => tab.id);

export const GL_CARAVANE_TAB = {
  id: 'caravane',
  label: 'La caravane',
  icon: '👥',
  peinte: 'GL_icone_caravane',
};

/**
 * « Comprendre le jeu » : le monde (l'introduction), les règles, le lexique du voyage. Hors de la
 * barre d'un élève et du prof — le bouton du dock y mène. Une session invitée (Mode Découverte,
 * vitrine des parents) garde, elle, son entrée « Le monde G&L », qui montre ces mêmes pages.
 * L'identifiant `monde-gl` ne se renomme pas.
 */
export const GL_COMPRENDRE_SUB_TABS = [
  { id: 'world', label: 'Le monde', icon: '🌍' },
  { id: 'rules', label: 'Les règles', icon: '📖' },
  // `compteRequis` : sa route (`/api/gl/lore/glossary`) est fermée aux invités ; l'onglet est
  // donc absent d'une session de découverte (audit « Découvrir sans compte » du 14/12, O4).
  {
    id: 'lore-glossary',
    label: 'Le lexique du voyage',
    icon: '📜',
    module: 'loreGlossaryEnabled',
    compteRequis: true,
  },
];

export const GL_COMPRENDRE_SUB_TAB_IDS = GL_COMPRENDRE_SUB_TABS.map((tab) => tab.id);

export const GL_COMPRENDRE_LABEL = 'Comprendre le jeu';
export const GL_COMPRENDRE_ICONE = 'GL_icone_comprendre';

export const GL_MONDE_TAB = {
  id: 'monde-gl',
  label: `Le monde ${getBuildBrand().glShortName || 'du jeu'}`,
  icon: '🌍',
};

/** Onglet plateau démo — visible uniquement en Mode Découverte. */
export const GL_DISCOVERY_TAB = { id: 'discovery', label: 'Découverte', icon: '🧭' };

export const GL_GUEST_TAB_IDS = ['monde-gl', 'discovery', 'nature'];

/**
 * Onglet « Pour les parents » — visible seulement dans la vitrine `?demo=parents`
 * (session invitée ouverte par cette URL, `src/gl/utils/glDemoMode.js`).
 */
export const GL_PARENTS_TAB = { id: 'parents', label: 'Pour les parents', icon: '👪' };

/** Onglets d'une session invitée selon le profil de démonstration (`null` = Mode Découverte nu). */
export const GL_GUEST_PROFILE_TAB_IDS = Object.freeze({
  parents: [GL_PARENTS_TAB.id, ...GL_GUEST_TAB_IDS],
});

/** Les cinq onglets d'un élève, dans l'ordre du parcours. */
export const GL_PLAYER_TABS = [
  GL_SEUIL_TAB,
  GL_CHEMIN_TAB,
  GL_CARNET_TAB,
  GL_NATURE_TAB,
  GL_CARAVANE_TAB,
];

/** Console du prof : la première entrée de sa barre. */
export const GL_MJ_TAB = { id: 'mj', label: 'Console du prof', icon: '🎲' };

/**
 * Vues que la barre d'un élève n'a plus, et que le prof garde, après les cinq onglets : le
 * journal de la partie, les statistiques de la classe, les tutoriels et le catalogue des
 * sortilèges du chapitre (`module` = clé `modules.*` requise).
 */
export const GL_STAFF_VIEW_TABS = [
  { id: 'journal', label: 'Journal', icon: '📓', module: 'journalEnabled' },
  { id: 'stats', label: 'Statistiques', icon: '📊' },
  { id: 'tutorials', label: 'Tutoriels', icon: '🎓', module: 'tutorialsEnabled' },
  { id: 'spells', label: 'Sortilèges', icon: '✨' },
];

/** « Administrer » : à la fin de la barre du prof, une seule entrée pour ce qui se règle hors séance. */
export const GL_ADMIN_TAB = { id: 'administrer', label: 'Administrer', icon: '⚙️' };

/** Sous-onglets d'« Administrer » ; leurs identifiants ne changent pas. */
export const GL_ADMIN_EXTRA_TABS = [
  { id: 'contents', label: 'Contenus', icon: '🧩' },
  { id: 'users', label: 'Gestion utilisateurs', icon: '👥' },
  { id: 'mascots', label: 'Gestion mascottes', icon: '🧙' },
  { id: 'settings', label: 'Réglages plateforme', icon: '⚙️' },
];

export const GL_VALID_TABS = new Set([
  GL_ADMIN_TAB.id,
  ...GL_PLAYER_TABS.map((tab) => tab.id),
  GL_MJ_TAB.id,
  ...GL_STAFF_VIEW_TABS.map((tab) => tab.id),
  ...GL_ADMIN_EXTRA_TABS.map((tab) => tab.id),
  ...GL_CARNET_SUB_TAB_IDS,
  ...GL_NATURE_SUB_TAB_IDS,
  ...GL_CARAVANE_SUB_TAB_IDS,
  GL_MONDE_TAB.id,
  ...GL_COMPRENDRE_SUB_TAB_IDS,
  GL_DISCOVERY_TAB.id,
  GL_PARENTS_TAB.id,
  'auth',
]);
