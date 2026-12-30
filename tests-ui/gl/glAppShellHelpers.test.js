import { describe, test, expect, beforeEach } from 'vitest';
import {
  decodeBase64UrlJson,
  readStoredGlTab,
  isGlAdminRole,
  defaultTabForGlAuth,
  toGameViewModel,
  readGlOauthReturn,
  filterGlTabs,
  filterGlSubTabs,
  glTabLabel,
  resolveGlNavActiveTab,
  resolveGlMainTabChange,
  resolveGlSubTab,
  resolveGlTabDestination,
  glOngletEnAttente,
} from '../../src/gl/utils/glAppShellHelpers.js';
import { parseOauthHash } from '../../src/shared/platform/oauthHash.js';
import { GL_TAB_STORAGE_KEY } from '../../src/gl/constants/app-runtime.js';
import { GL_MODULE_DEFAULTS } from '../../src/gl/constants/modules.js';

function encodeBase64Url(obj) {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('decodeBase64UrlJson', () => {
  test('décode un payload base64url avec padding implicite', () => {
    const payload = { type: 'gl_player', token: 'abc' };
    expect(decodeBase64UrlJson(encodeBase64Url(payload))).toEqual(payload);
  });

  test('retourne null sur une valeur illisible ou vide', () => {
    expect(decodeBase64UrlJson('%%%')).toBeNull();
    expect(decodeBase64UrlJson('')).toBeNull();
    expect(decodeBase64UrlJson(null)).toBeNull();
  });
});

describe('readStoredGlTab', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('retourne l’onglet mémorisé quand il est connu', () => {
    localStorage.setItem(GL_TAB_STORAGE_KEY, 'glossary');
    expect(readStoredGlTab()).toBe('glossary');
  });

  test('mappe les anciens identifiants d’onglet vers les nouveaux libellés', () => {
    localStorage.setItem(GL_TAB_STORAGE_KEY, 'biotope');
    expect(readStoredGlTab()).toBe('ecosystemes');
    localStorage.setItem(GL_TAB_STORAGE_KEY, 'biocenose');
    expect(readStoredGlTab()).toBe('biodiversite');
  });

  test('replie sur world si absent ou inconnu', () => {
    expect(readStoredGlTab()).toBe('world');
    localStorage.setItem(GL_TAB_STORAGE_KEY, 'onglet-fantome');
    expect(readStoredGlTab()).toBe('world');
  });
});

describe('isGlAdminRole / defaultTabForGlAuth', () => {
  test('gl_admin atterrit sur la console du prof, joueur sur le Seuil', () => {
    expect(isGlAdminRole({ userType: 'gl_admin' })).toBe(true);
    expect(isGlAdminRole({ userType: 'gl_player' })).toBe(false);
    expect(isGlAdminRole(null)).toBe(false);
    expect(defaultTabForGlAuth({ userType: 'gl_admin' })).toBe('mj');
    expect(defaultTabForGlAuth({ userType: 'gl_player' })).toBe('seuil');
    expect(defaultTabForGlAuth(null)).toBe('seuil');
  });

  test('joueur : retour sur les cartes quand le module du Seuil est éteint', () => {
    expect(defaultTabForGlAuth({ userType: 'gl_player' }, { voyageurEnabled: false })).toBe('maps');
    expect(defaultTabForGlAuth({ userType: 'gl_player' }, { voyageurEnabled: true })).toBe('seuil');
    expect(defaultTabForGlAuth({ userType: 'gl_admin' }, { voyageurEnabled: true })).toBe('mj');
  });
});

describe('toGameViewModel', () => {
  test('null reste null', () => {
    expect(toGameViewModel(null)).toBeNull();
  });

  test('normalise les collections manquantes en valeurs sûres', () => {
    const vm = toGameViewModel({ game: { id: 4 }, teams: 'oops' });
    expect(vm).toEqual({
      game: { id: 4 },
      teams: [],
      markers: [],
      scores: {},
      pendingActions: [],
      events: [],
      roster: [],
      vitality: null,
      tenir: null,
    });
  });

  test('préserve les collections fournies', () => {
    const raw = {
      game: { id: 1 },
      teams: [{ id: 9 }],
      markers: [{ id: 'm' }],
      scores: { 9: 3 },
      pendingActions: [{ id: 'a' }],
      events: [{ id: 'e' }],
      roster: [{ playerId: 2, teamId: 9 }],
      vitality: { enabled: true, byPlayerId: { 2: { health: 3, power: 3 } } },
      tenir: { enabled: true, surface: 'tablette', profil: 'complet' },
    };
    expect(toGameViewModel(raw)).toEqual(raw);
  });

  test('bloc tenir : conservé tel quel, sinon null (jamais perdu)', () => {
    expect(toGameViewModel({ game: { id: 1 }, tenir: 'oops' }).tenir).toBeNull();
    expect(toGameViewModel({ game: { id: 1 } }).tenir).toBeNull();
    const tenir = { enabled: true, surface: 'tableau' };
    expect(toGameViewModel({ game: { id: 1 }, tenir }).tenir).toBe(tenir);
  });
});

/** Du fragment de l'adresse (avec son `#`) au résultat, comme `AppGL`. */
const lireRetour = (hash) => readGlOauthReturn(parseOauthHash(hash));

describe('readGlOauthReturn', () => {
  test('hash vide ou sans clé oauth → null', () => {
    expect(lireRetour('')).toBeNull();
    expect(lireRetour('#foo=bar')).toBeNull();
  });

  test('oauth_error → erreur avec le code serveur', () => {
    expect(lireRetour('#oauth_error=oauth_google_refused')).toEqual({
      kind: 'error',
      code: 'oauth_google_refused',
    });
  });

  test('payload staff ou joueur valide → session', () => {
    const staff = encodeBase64Url({
      type: 'gl_staff',
      token: 'tok-s',
      auth: { userType: 'gl_admin' },
    });
    expect(lireRetour(`#oauth=${staff}`)).toEqual({
      kind: 'session',
      token: 'tok-s',
      auth: { userType: 'gl_admin' },
    });
    const player = encodeBase64Url({ type: 'gl_player', token: 'tok-p' });
    expect(lireRetour(`#oauth=${player}`)).toEqual({
      kind: 'session',
      token: 'tok-p',
      auth: null,
    });
  });

  test('payload illisible, type inconnu ou token manquant → invalid', () => {
    expect(lireRetour('#oauth=%%%')).toEqual({ kind: 'invalid' });
    const unknown = encodeBase64Url({ type: 'autre', token: 'tok' });
    expect(lireRetour(`#oauth=${unknown}`)).toEqual({ kind: 'invalid' });
    const noToken = encodeBase64Url({ type: 'gl_staff' });
    expect(lireRetour(`#oauth=${noToken}`)).toEqual({ kind: 'invalid' });
  });
});

describe('filterGlTabs — cinq onglets, dans l’ordre du parcours (lot ecrans-8)', () => {
  const allModules = Object.fromEntries(Object.keys(GL_MODULE_DEFAULTS).map((k) => [k, true]));

  test('élève : Mon sac, Le chemin, Le carnet, La nature, La caravane — et rien d’autre', () => {
    const tabs = filterGlTabs({
      modules: allModules,
      vitalityEnabled: true,
      chasse: true,
      showStaffAdminUi: false,
    });
    expect(tabs.map((t) => t.id)).toEqual(['seuil', 'maps', 'carnet', 'nature', 'caravane']);
    expect(tabs.map((t) => t.label)).toEqual([
      'Mon sac',
      'Le chemin',
      'Le carnet',
      'La nature',
      'La caravane',
    ]);
    // Chaque onglet a son icône peinte ; `GL_icone_seuil` n'est plus employée.
    expect(tabs.map((t) => t.peinte)).toEqual([
      'GL_icone_sac',
      'GL_icone_chemin',
      'GL_icone_carnet',
      'GL_icone_nature',
      'GL_icone_caravane',
    ]);
  });

  test('prof : Console du prof d’abord, les onglets sans « Mon sac », ses vues, l’administration', () => {
    const ids = filterGlTabs({
      modules: allModules,
      vitalityEnabled: true,
      chasse: true,
      showStaffAdminUi: true,
    }).map((t) => t.id);
    expect(ids).toEqual([
      'mj',
      'maps',
      'carnet',
      'nature',
      'caravane',
      'journal',
      'stats',
      'spells',
      'administrer',
    ]);
  });

  test('« Mon sac » mémorisé : rien chez un prof, l’écran de l’élève dans sa vue', () => {
    const prof = filterGlTabs({ modules: allModules, showStaffAdminUi: true });
    expect(
      resolveGlTabDestination('seuil', { tabs: prof, modules: allModules, staff: true }),
    ).toBeNull();
    // Prise de contrôle ou « vue joueur » : la barre de l'élève, « Mon sac » compris.
    const vueJoueur = filterGlTabs({ modules: allModules, showStaffAdminUi: false });
    expect(resolveGlTabDestination('seuil', { tabs: vueJoueur, modules: allModules })).toBe(
      'seuil',
    );
  });

  test('« Administrer » : quatre sous-onglets, leurs identifiants d’avant', () => {
    const tabs = filterGlTabs({ modules: allModules, showStaffAdminUi: true });
    expect(filterGlSubTabs('administrer', allModules).map((t) => t.id)).toEqual([
      'contents',
      'users',
      'mascots',
      'settings',
    ]);
    for (const id of ['contents', 'users', 'mascots', 'settings']) {
      expect(resolveGlNavActiveTab(id)).toBe('administrer');
      expect(resolveGlTabDestination(id, { tabs, modules: allModules, staff: true })).toBe(id);
    }
    expect(resolveGlMainTabChange('administrer', allModules)).toBe('contents');
    // La barre d'un élève ne l'a pas : aucun de ces identifiants n'y mène.
    const eleve = filterGlTabs({ modules: allModules, showStaffAdminUi: false });
    expect(resolveGlTabDestination('users', { tabs: eleve, modules: allModules })).toBeNull();
  });

  test('modules coupés → onglets et regroupements vides absents', () => {
    const modules = {
      ...allModules,
      journalEnabled: false,
      forumEnabled: false,
      playerJournalEnabled: false,
      loreCarnetEnabled: false,
      loreGlossaryEnabled: false,
      voyageurEnabled: false,
      marketEnabled: false,
    };
    const eleve = filterGlTabs({ modules, vitalityEnabled: true, showStaffAdminUi: false });
    // Ni « Mon sac » (module), ni « Le carnet » ni « La caravane » (aucun sous-onglet visible).
    expect(eleve.map((t) => t.id)).toEqual(['maps', 'nature']);
    const prof = filterGlTabs({ modules, vitalityEnabled: true, showStaffAdminUi: true });
    expect(prof.map((t) => t.id)).not.toContain('journal');
    expect(prof.map((t) => t.id)).toContain('stats');
  });

  test('session invitée : sa barre d’avant', () => {
    const ids = filterGlTabs({ modules: allModules, isGuest: true }).map((t) => t.id);
    expect(ids).toEqual(['monde-gl', 'discovery', 'nature']);
  });
});

describe('sous-onglets des regroupements', () => {
  const allModules = Object.fromEntries(Object.keys(GL_MODULE_DEFAULTS).map((k) => [k, true]));
  const tout = { vitalityEnabled: true, chasse: true };

  test('libellés et ordre des sous-onglets', () => {
    expect(filterGlSubTabs('carnet', allModules, tout).map((t) => t.label)).toEqual([
      'Les pages de la caravane',
      'Mes pages',
      'Le récit',
    ]);
    expect(filterGlSubTabs('nature', allModules, tout).map((t) => t.label)).toEqual([
      'Les biomes',
      'Les espèces',
      'Les mots',
    ]);
    expect(filterGlSubTabs('caravane', allModules, tout).map((t) => t.label)).toEqual([
      'Le Marché',
      'Mon journal',
      'Forum',
    ]);
    expect(filterGlSubTabs('monde-gl', allModules, tout).map((t) => t.label)).toEqual([
      'Le monde',
      'Les règles',
      'Le lexique du voyage',
    ]);
  });

  test('un sous-onglet fermé est absent : carnet de la chasse, Marché, modules', () => {
    expect(filterGlSubTabs('carnet', allModules, { chasse: false }).map((t) => t.id)).toEqual([
      'selene-carnet',
      'history',
    ]);
    expect(
      filterGlSubTabs('caravane', allModules, { vitalityEnabled: false }).map((t) => t.id),
    ).toEqual(['my-journal', 'forum']);
    expect(
      filterGlSubTabs('caravane', { ...allModules, forumEnabled: false }, tout).map((t) => t.id),
    ).toEqual(['market', 'my-journal']);
    expect(
      filterGlSubTabs('monde-gl', { ...allModules, loreGlossaryEnabled: false }, tout).map(
        (t) => t.id,
      ),
    ).toEqual(['world', 'rules']);
    expect(filterGlSubTabs('inconnu', allModules, tout)).toEqual([]);
  });

  test('surbrillance, repli d’un regroupement et sous-onglet actif', () => {
    expect(resolveGlNavActiveTab('glossary')).toBe('nature');
    expect(resolveGlNavActiveTab('history')).toBe('carnet');
    expect(resolveGlNavActiveTab('pages-caravane')).toBe('carnet');
    expect(resolveGlNavActiveTab('my-journal')).toBe('caravane');
    expect(resolveGlNavActiveTab('rules')).toBe('monde-gl');
    expect(resolveGlNavActiveTab('maps')).toBe('maps');
    expect(resolveGlNavActiveTab('seuil')).toBe('seuil');

    expect(resolveGlMainTabChange('carnet', allModules, tout)).toBe('pages-caravane');
    expect(resolveGlMainTabChange('carnet', allModules, { chasse: false })).toBe('selene-carnet');
    expect(resolveGlMainTabChange('nature', allModules, tout)).toBe('ecosystemes');
    expect(resolveGlMainTabChange('caravane', allModules, tout)).toBe('market');
    expect(resolveGlMainTabChange('maps', allModules, tout)).toBe('maps');

    expect(resolveGlSubTab('nature', 'biodiversite', allModules, tout)).toBe('biodiversite');
    expect(resolveGlSubTab('nature', 'biocenose', allModules, tout)).toBe('biodiversite');
    expect(resolveGlSubTab('nature', 'maps', allModules, tout)).toBe('ecosystemes');
    expect(resolveGlSubTab('carnet', 'pages-caravane', allModules, { chasse: false })).toBe(
      'selene-carnet',
    );
  });

  test('libellé de navigation d’un onglet', () => {
    expect(glTabLabel('ecosystemes')).toBe('Les biomes');
    expect(glTabLabel('seuil')).toBe('Mon sac');
    expect(glTabLabel('world')).toBe('Le monde');
    expect(glTabLabel('onglet-fantome')).toBe('');
  });
});

describe('table de correspondance des anciens identifiants d’onglet', () => {
  const allModules = Object.fromEntries(Object.keys(GL_MODULE_DEFAULTS).map((k) => [k, true]));
  const options = { vitalityEnabled: true, chasse: true };
  const eleve = {
    tabs: filterGlTabs({ modules: allModules, ...options, showStaffAdminUi: false }),
    modules: allModules,
    options,
    staff: false,
  };
  const prof = {
    tabs: filterGlTabs({ modules: allModules, ...options, showStaffAdminUi: true }),
    modules: allModules,
    options,
    staff: true,
  };

  test('élève : chaque ancien identifiant a une destination, jamais un écran vide', () => {
    const attendu = {
      adventure: 'pages-caravane',
      'monde-gl': 'world',
      joueurs: 'market',
      world: 'world',
      rules: 'rules',
      'lore-glossary': 'lore-glossary',
      tutorials: 'rules',
      spells: 'seuil',
      stats: 'seuil',
      journal: 'seuil',
      biotope: 'ecosystemes',
      biocenose: 'biodiversite',
    };
    for (const [ancien, destination] of Object.entries(attendu)) {
      expect(resolveGlTabDestination(ancien, eleve), ancien).toBe(destination);
    }
  });

  test('élève : les identifiants de sous-onglet qui survivent mènent à eux-mêmes', () => {
    for (const id of [
      'history',
      'selene-carnet',
      'ecosystemes',
      'biodiversite',
      'glossary',
      'market',
      'forum',
      'my-journal',
      'seuil',
      'maps',
    ]) {
      expect(resolveGlTabDestination(id, eleve), id).toBe(id);
    }
  });

  test('liens de piste (importTargetNav) : chaque cible ouvre un écran', async () => {
    const { IMPORT_TYPE_META } = await import('../../src/gl/utils/glJournalImportMeta.js');
    for (const meta of Object.values(IMPORT_TYPE_META)) {
      if (!meta.tab) continue;
      expect(resolveGlTabDestination(meta.tab, eleve), meta.tab).toBeTruthy();
      expect(resolveGlTabDestination(meta.tab, prof), meta.tab).toBe(meta.tab);
    }
  });

  test('prof : il garde toutes ses vues', () => {
    for (const id of ['journal', 'stats', 'spells', 'mj', 'contents', 'settings']) {
      expect(resolveGlTabDestination(id, prof), id).toBe(id);
    }
    expect(resolveGlTabDestination('adventure', prof)).toBe('pages-caravane');
    expect(resolveGlTabDestination('joueurs', prof)).toBe('market');
    // Onglet « Tutoriels » retiré (T21) : un onglet mémorisé mène aux règles.
    expect(resolveGlTabDestination('tutorials', prof)).toBe('rules');
  });

  test('onglet inconnu, ou fermé pour la session → null (l’appelant prend l’accueil)', () => {
    expect(resolveGlTabDestination('onglet-fantome', eleve)).toBeNull();
    expect(resolveGlTabDestination('mj', eleve)).toBeNull();
    const sansSac = {
      ...eleve,
      tabs: filterGlTabs({
        modules: { ...allModules, voyageurEnabled: false },
        ...options,
        showStaffAdminUi: false,
      }),
    };
    expect(resolveGlTabDestination('spells', sansSac)).toBeNull();
    // Un sous-onglet fermé se replie sur le premier visible de son regroupement.
    expect(
      resolveGlTabDestination('pages-caravane', { ...eleve, options: { vitalityEnabled: true } }),
    ).toBe('selene-carnet');
  });

  test('session invitée : « Le monde G&L » mène aux pages de « Comprendre le jeu »', () => {
    const invite = {
      tabs: filterGlTabs({ modules: allModules, isGuest: true }),
      modules: allModules,
      options: {},
      staff: false,
    };
    expect(resolveGlTabDestination('monde-gl', invite)).toBe('world');
    expect(resolveGlTabDestination('rules', invite)).toBe('rules');
    expect(resolveGlTabDestination('seuil', invite)).toBeNull();
    expect(resolveGlTabDestination('market', invite)).toBeNull();
  });

  test('onglet mémorisé : ancien regroupement, identifiant inconnu', () => {
    localStorage.setItem(GL_TAB_STORAGE_KEY, 'nature');
    expect(readStoredGlTab()).toBe('ecosystemes');
    localStorage.setItem(GL_TAB_STORAGE_KEY, 'adventure');
    expect(resolveGlNavActiveTab(readStoredGlTab())).toBe('carnet');
    localStorage.setItem(GL_TAB_STORAGE_KEY, 'joueurs');
    expect(resolveGlNavActiveTab(readStoredGlTab())).toBe('caravane');
    localStorage.setItem(GL_TAB_STORAGE_KEY, 'monde-gl');
    expect(readStoredGlTab()).toBe('world');
    // Vues retirées de la barre d'un élève : l'identifiant reste lisible, la garde le replie.
    localStorage.setItem(GL_TAB_STORAGE_KEY, 'stats');
    expect(readStoredGlTab()).toBe('stats');
    localStorage.setItem(GL_TAB_STORAGE_KEY, 'onglet-fantome');
    expect(readStoredGlTab()).toBe('world');
    localStorage.clear();
  });

  test('stockage indisponible : lecture sous try/catch, repli', () => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new Error('stockage bloqué');
    };
    try {
      expect(readStoredGlTab()).toBe('world');
    } finally {
      Storage.prototype.getItem = original;
    }
  });
});

describe('glOngletEnAttente (rechargement sur un onglet qui dépend du serveur)', () => {
  const modules = { ...GL_MODULE_DEFAULTS, marketEnabled: true, loreCarnetEnabled: true };
  const rien = { modules: false, reglages: false, partie: false };
  const tout = { modules: true, reglages: true, partie: true };

  test('le Marché attend les réglages, puis se replie s’ils le ferment', () => {
    const ctx = { modules, options: { vitalityEnabled: false, chasse: false } };
    expect(glOngletEnAttente('market', { ...ctx, connus: rien })).toBe(true);
    expect(glOngletEnAttente('market', { ...ctx, connus: { ...tout, reglages: false } })).toBe(
      true,
    );
    expect(glOngletEnAttente('market', { ...ctx, connus: { ...tout, partie: false } })).toBe(false);
    expect(glOngletEnAttente('market', { ...ctx, connus: tout })).toBe(false);
  });

  test('« Les pages de la caravane » attendent la partie, pas les réglages', () => {
    const ctx = { modules, options: { vitalityEnabled: true, chasse: false } };
    expect(
      glOngletEnAttente('pages-caravane', { ...ctx, connus: { ...tout, partie: false } }),
    ).toBe(true);
    expect(
      glOngletEnAttente('pages-caravane', { ...ctx, connus: { ...tout, reglages: false } }),
    ).toBe(false);
  });

  test('rien à attendre : onglet déjà là, écran du prof chez un élève, visiteur', () => {
    const options = { vitalityEnabled: true, chasse: true };
    expect(glOngletEnAttente('market', { modules, options, connus: rien })).toBe(false);
    expect(glOngletEnAttente('mj', { modules, connus: rien })).toBe(false);
    expect(glOngletEnAttente('market', { options: { invite: true }, connus: rien })).toBe(false);
  });
});
