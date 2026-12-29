import { describe, test, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

/**
 * Gardes de rendu et de câblage du shell `App` — les deux branches (authentifiée et
 * invitée) doivent monter sans lever, et `onPersistVisitMascotId` doit atteindre les deux
 * zones qui portent le sélecteur de mascotte (plan et onglet Visite).
 *
 * Sans cette prop, le choix d'un **compte connecté** retombait silencieusement sur le
 * stockage local du navigateur : la mascotte ne suivait pas l'élève d'un appareil à
 * l'autre et une tablette partagée transmettait le choix au suivant.
 *
 * `App` n'avait jusqu'ici aucun test de rendu — une référence à un `const` déclaré plus
 * bas dans le corps du composant (zone morte temporelle) y passait donc inaperçue alors
 * qu'elle casse tout l'écran authentifié. D'où le montage réel du composant, avec de
 * simples sondes à la place des grosses vues.
 */

const probes = vi.hoisted(() => ({
  mapTasks: [],
  pedago: [],
  unauthenticated: [],
  header: [],
  rewardsHost: [],
  notebook: [],
}));
const session = vi.hoisted(() => ({ stored: null, claims: null }));
const dataSyncCalls = vi.hoisted(() => []);
const tokenRenewalCalls = vi.hoisted(() => []);
// Réglages publics servis par le bootstrap simulé : `modules` est remplacé par test.
const bootstrap = vi.hoisted(() => ({ modules: {} }));

vi.mock('../src/components/app/MapTasksArea.jsx', () => ({
  MapTasksArea: (props) => {
    probes.mapTasks.push(props);
    return <div data-testid="map-tasks-area" />;
  },
}));
vi.mock('../src/components/app/PedagoTabs.jsx', () => ({
  PedagoTabs: (props) => {
    probes.pedago.push(props);
    return <div data-testid="pedago-tabs" />;
  },
}));
vi.mock('../src/components/app/AppHeader.jsx', () => ({
  AppHeader: (props) => {
    probes.header.push(props);
    return <div data-testid="app-header" />;
  },
}));
vi.mock('../src/components/rewards/RewardsCelebrationHost.jsx', () => ({
  RewardsCelebrationHost: (props) => {
    probes.rewardsHost.push(props);
    return <div data-testid="rewards-celebration-host" />;
  },
}));
vi.mock('../src/components/app/appLazyViews.js', async (importOriginal) => ({
  ...(await importOriginal()),
  ObservationNotebookLazy: (props) => {
    probes.notebook.push(props);
    return <div data-testid="notebook" />;
  },
}));
vi.mock('../src/components/app/UnauthenticatedShell.jsx', () => ({
  UnauthenticatedShell: (props) => {
    probes.unauthenticated.push(props);
    return <div data-testid="unauthenticated-shell" />;
  },
}));

// Seuls la session et le transport sont simulés : le reste du module (withAppBase,
// helpers d'URL…) reste réel, sinon les vues du shell cassent à l'import.
const apiMock = vi.hoisted(() => vi.fn(async () => []));
vi.mock('../src/services/api', async (importOriginal) => ({
  ...(await importOriginal()),
  api: apiMock,
  getAuthClaims: () => session.claims,
  getStoredSession: () => session.stored,
  saveStoredSession: vi.fn(),
  clearStoredSession: vi.fn(),
}));

// Le cycle de données et le temps réel sont testés ailleurs : neutralisés ici pour que le
// rendu reste synchrone et sans minuterie. On conserve les arguments : `hasAuthenticatedShell`
// mal câblé (session enseignante sans `teacher.access`) laissait l'écran sur le loader.
vi.mock('../src/hooks/useAppDataSync', () => ({
  useAppDataSync: (params) => {
    dataSyncCalls.push(params);
    return {
      maps: [],
      activeMapId: 'm1',
      setActiveMapId: vi.fn(),
      zones: [],
      setZones: vi.fn(),
      tasks: [],
      setTasks: vi.fn(),
      taskProjects: [],
      setTaskProjects: vi.fn(),
      archivedTasks: [],
      setArchivedTasks: vi.fn(),
      archivedTaskProjects: [],
      setArchivedTaskProjects: vi.fn(),
      plants: [],
      setPlants: vi.fn(),
      markers: [],
      setMarkers: vi.fn(),
      tutorials: [],
      loading: false,
      refreshMs: 60000,
      serverDown: false,
      retryingServer: false,
      fetchAll: vi.fn(),
      retryServerNow: vi.fn(),
    };
  },
}));
vi.mock('../src/hooks/useAuthTokenRenewal', () => ({
  useAuthTokenRenewal: (params) => {
    tokenRenewalCalls.push(params);
  },
  shouldAskTokenRenewal: () => false,
}));
vi.mock('../src/hooks/useAppDataPolling', () => ({ useAppDataPolling: () => {} }));
vi.mock('../src/hooks/useForetmapRealtime', () => ({ useForetmapRealtime: () => 'off' }));
vi.mock('../src/hooks/useAppBootstrap', () => ({
  useAppBootstrap: () => ({
    appVersion: '1.0.0',
    publicSettings: { modules: bootstrap.modules },
    publicSettingsReady: true,
  }),
}));

const { App } = await import('../src/App.jsx');
const { AppBorne } = await import('../src/components/app/AppBorne.jsx');
const { AppVisite } = await import('../src/components/app/AppVisite.jsx');

const STUDENT_SESSION = {
  stored: { student: { id: 'S1', first_name: 'Ada', last_name: 'L' } },
  claims: { roleSlug: 'eleve', userId: 'S1', permissions: [] },
};
const TEACHER_SESSION = {
  stored: { user: { id: 'T1', userType: 'teacher', displayName: 'Prof Martin' } },
  claims: { roleSlug: 'prof', userId: 'T1', permissions: ['teacher.access'] },
};
/** Prof qui gère les trois modules pédagogiques activables (séances, clés, individus). */
const MANAGER_TEACHER_SESSION = {
  stored: { user: { id: 'T3', userType: 'teacher', displayName: 'Prof Gestionnaire' } },
  claims: {
    roleSlug: 'prof',
    userId: 'T3',
    permissions: ['teacher.access', 'plants.manage', 'id_keys.manage', 'individuals.manage'],
  },
};
/**
 * Prof de classe tel que livré : session enseignante valide, jeton posé, sans
 * `teacher.access` (verrou réservé aux profils admin et prof).
 */
const CLASS_TEACHER_SESSION_WITHOUT_TEACHER_ACCESS = {
  stored: { token: 'jwt', user: { id: 'T2', userType: 'teacher', displayName: 'Prof Classe' } },
  claims: {
    roleSlug: 'prof_classe',
    userType: 'teacher',
    userId: 'T2',
    permissions: ['groups.read', 'groups.manage', 'stats.read.group'],
  },
};

async function renderAppWith({ stored, claims }, Racine = App) {
  session.stored = stored;
  session.claims = claims;
  render(<Racine />);
  await waitFor(() => expect(probes.mapTasks.length).toBeGreaterThan(0));
  return { mapTasks: probes.mapTasks.at(-1), pedago: probes.pedago.at(-1) };
}

beforeEach(() => {
  window.localStorage.clear();
  bootstrap.modules = {};
  probes.mapTasks.length = 0;
  probes.pedago.length = 0;
  probes.unauthenticated.length = 0;
  probes.header.length = 0;
  probes.rewardsHost.length = 0;
  probes.notebook.length = 0;
  dataSyncCalls.length = 0;
  tokenRenewalCalls.length = 0;
  apiMock.mockClear();
});

describe('App — câblage de la persistance mascotte visite', () => {
  test('session élève : le plan et les onglets pédago reçoivent un persisteur', async () => {
    const { mapTasks, pedago } = await renderAppWith(STUDENT_SESSION);
    expect(typeof mapTasks.onPersistVisitMascotId).toBe('function');
    expect(typeof pedago.onPersistVisitMascotId).toBe('function');
  });

  test('session prof : idem (la mascotte vit aussi dans le compte prof)', async () => {
    const { mapTasks, pedago } = await renderAppWith(TEACHER_SESSION);
    expect(typeof mapTasks.onPersistVisitMascotId).toBe('function');
    expect(typeof pedago.onPersistVisitMascotId).toBe('function');
  });

  test('le persisteur appelle bien la route étroite du compte', async () => {
    const { mapTasks } = await renderAppWith(STUDENT_SESSION);
    await mapTasks.onPersistVisitMascotId('sprout');
    expect(apiMock).toHaveBeenCalledWith('/api/visit/mascot-preference', 'PUT', {
      visit_mascot_catalog_id: 'sprout',
    });
  });

  /**
   * Régression : la porte d'entrée exigeait `teacher.access`, pas une session. Un compte
   * enseignant sans cette permission se connectait (200, jeton posé) puis retombait sur
   * `UnauthenticatedShell` — sans message, en connexion classique comme en OAuth Google,
   * puisque le blocage est côté client, après le jeton.
   */
  test('prof de classe sans teacher.access : la session ouvre bien l’application', async () => {
    const { mapTasks } = await renderAppWith(CLASS_TEACHER_SESSION_WITHOUT_TEACHER_ACCESS);
    expect(probes.unauthenticated).toHaveLength(0);
    expect(mapTasks).toBeTruthy();
    // Régression du correctif incomplet : la porte d'entrée passait, mais le cycle
    // de données (`loading` reste true tant que `fetchAll` n'a pas fini) et le
    // renouvellement de jeton restaient calés sur `teacher.access` — écran figé
    // sur « Chargement de la forêt… », session morte au bout d'1 h 30.
    expect(dataSyncCalls.at(-1)?.hasAuthenticatedShell).toBe(true);
    expect(tokenRenewalCalls.at(-1)?.enabled).toBe(true);
  });

  test('sans session : le shell invité est rendu, sans persisteur de compte', async () => {
    session.stored = null;
    session.claims = null;
    render(<App />);
    await waitFor(() => expect(probes.unauthenticated.length).toBeGreaterThan(0));
    expect(probes.mapTasks).toHaveLength(0);
    expect(dataSyncCalls.at(-1)?.hasAuthenticatedShell).toBe(false);
    expect(tokenRenewalCalls.at(-1)?.enabled).toBe(false);
    // Le choix d'un visiteur reste local à son appareil : aucune route compte n'est appelée.
    expect(apiMock).not.toHaveBeenCalledWith(
      '/api/visit/mascot-preference',
      expect.anything(),
      expect.anything(),
    );
  });
});

describe('App — mode borne de la Visite', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  test('?kiosque=1 sans session : le shell invité reçoit la borne', async () => {
    window.history.replaceState(null, '', '/?kiosque=1');
    session.stored = null;
    session.claims = null;
    render(<AppBorne />);
    await waitFor(() => expect(probes.unauthenticated.length).toBeGreaterThan(0));
    expect(probes.unauthenticated.at(-1).borne).toMatchObject({ active: true, fermee: false });
  });

  test('?kiosque=1 avec un compte connecté : aucun effet', async () => {
    window.history.replaceState(null, '', '/?kiosque=1');
    window.localStorage.setItem('foretmap_active_map', 'n3');
    await renderAppWith(STUDENT_SESSION, AppBorne);
    expect(probes.unauthenticated).toHaveLength(0);
    expect(window.localStorage.getItem('foretmap_active_map')).toBe('n3');
  });
});

describe('App — entrée par le QR code de la Visite (?visite=1)', () => {
  beforeEach(() => window.history.replaceState(null, '', '/?visite=1'));
  afterEach(() => window.history.replaceState(null, '', '/'));

  test('sans session : la Visite s’ouvre, le paramètre quitte l’adresse', async () => {
    session.stored = null;
    session.claims = null;
    render(<AppVisite />);
    await waitFor(() => expect(probes.unauthenticated.at(-1)?.showPublicVisit).toBe(true));
    expect(window.location.search).toBe('');
  });

  test('module Visite éteint : écran de connexion', async () => {
    session.stored = null;
    session.claims = null;
    const modules = bootstrap.modules;
    bootstrap.modules = { ...modules, visit_enabled: false };
    try {
      render(<AppVisite />);
      await waitFor(() => expect(window.location.search).toBe(''));
      expect(probes.unauthenticated.at(-1)).toMatchObject({ showPublicVisit: false });
      expect(probes.unauthenticated.at(-1).borne.active).toBe(false);
    } finally {
      bootstrap.modules = modules;
    }
  });

  test('compte connecté : l’application s’ouvre comme d’habitude', async () => {
    await renderAppWith(STUDENT_SESSION, AppVisite);
    expect(probes.unauthenticated).toHaveLength(0);
    expect(window.location.search).toBe('');
  });
});

/**
 * Double authentification : un retour Google ou Moodle d'un compte administrateur ou n3boss
 * ne porte pas de session mais l'étape du second facteur. `App` doit la remettre à l'écran de
 * connexion (et non la traiter comme une « réponse Google invalide »), sans poser de session.
 */
describe('App — retour Google / Moodle exigeant le second facteur', () => {
  test('l’étape est transmise au shell invité, aucune session n’est enregistrée', async () => {
    const { saveStoredSession } = await import('../src/services/api');
    saveStoredSession.mockClear();
    const payload = {
      type: 'mfa',
      mfaToken: 'jeton-intermediaire',
      stage: 'verify',
      next: 'teacher',
    };
    const raw = btoa(JSON.stringify(payload))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    window.history.replaceState({}, '', `/#oauth=${raw}`);
    session.stored = null;
    session.claims = null;
    try {
      render(<App />);
      await waitFor(() =>
        expect(probes.unauthenticated.at(-1)?.mfaChallenge?.mfaToken).toBe('jeton-intermediaire'),
      );
      expect(typeof probes.unauthenticated.at(-1)?.onMfaChallengeConsumed).toBe('function');
      expect(saveStoredSession).not.toHaveBeenCalled();
      expect(window.location.hash).toBe('');
    } finally {
      window.history.replaceState({}, '', '/');
    }
  });
});

/**
 * CDG-27 — session élève expirée ou révoquée. Sur 401 `SESSION_REVOKED`, `api()` vide le
 * stockage et émet `foretmap_teacher_expired` ; l'écouteur ne vidait que `authClaims` /
 * `sessionUser`, or la porte d'entrée est `student || isTeacherAccount` : un élève restait
 * dans l'application (toast « Session n3boss expirée. », polling en échec silencieux).
 */
describe('App — session élève expirée ou révoquée (CDG-27)', () => {
  async function expectShellClosed() {
    await waitFor(() => expect(probes.unauthenticated.length).toBeGreaterThan(0));
    expect(dataSyncCalls.at(-1)?.hasAuthenticatedShell).toBe(false);
    expect(tokenRenewalCalls.at(-1)?.enabled).toBe(false);
  }

  test('401 SESSION_REVOKED (mot de passe changé) : retour à l’écran de connexion', async () => {
    await renderAppWith(STUDENT_SESSION);
    expect(probes.unauthenticated).toHaveLength(0);
    const { clearStoredSession } = await import('../src/services/api');
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent('foretmap_teacher_expired', {
          detail: { deleted: false, reason: 'password_changed' },
        }),
      );
    });
    await expectShellClosed();
    expect(clearStoredSession).toHaveBeenCalled();
    // Le toast est porté par le shell invité (sonde) : message générique, sans « n3boss ».
    const toast = probes.unauthenticated.at(-1).toast;
    expect(toast).toBe('Session expirée : veuillez vous reconnecter.');
  });

  test('401 mfa_required (double authentification devenue obligatoire) : message dédié', async () => {
    await renderAppWith(TEACHER_SESSION);
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent('foretmap_teacher_expired', {
          detail: { deleted: false, reason: 'mfa_required' },
        }),
      );
    });
    await waitFor(() => expect(probes.unauthenticated.length).toBeGreaterThan(0));
    expect(probes.unauthenticated.at(-1).toast).toMatch(/double authentification/i);
  });

  test('401 deleted:true (compte supprimé) : fermeture avec le message « compte supprimé »', async () => {
    await renderAppWith(STUDENT_SESSION);
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent('foretmap_teacher_expired', {
          detail: { deleted: true, reason: 'account_deleted' },
        }),
      );
    });
    await expectShellClosed();
    expect(probes.unauthenticated.at(-1).toast).toBe(
      'Votre compte a été supprimé par un responsable.',
    );
  });
});

/**
 * Ouverture précise depuis une notification : la cible serveur (`target`) devient une
 * demande à usage unique transmise à la vue concernée, puis consommée par elle — un
 * remontage de la carte ou de la liste ne doit pas la rejouer.
 */
describe('App — ouverture de la cible d’une notification', () => {
  async function openFromNotification(target) {
    const { stored, claims } = TEACHER_SESSION;
    await renderAppWith({ stored, claims });
    await waitFor(() => expect(probes.header.length).toBeGreaterThan(0));
    await act(async () => {
      probes.header.at(-1).onNotificationOpenAction({ id: 'srv-1', target });
    });
  }

  test('message sur un lieu : demande de lieu vers la carte, consommée une fois', async () => {
    await openFromNotification({ type: 'place', kind: 'marker', id: '12', mapId: 'n3' });
    await waitFor(() =>
      expect(probes.mapTasks.at(-1).mapPlaceRequest).toMatchObject({
        kind: 'marker',
        id: '12',
        mapId: 'n3',
      }),
    );
    expect(window.localStorage.getItem('foretmap_active_map')).toBe('n3');
    const { nonce } = probes.mapTasks.at(-1).mapPlaceRequest;
    expect(nonce).toBeTruthy();
    await act(async () => {
      probes.mapTasks.at(-1).onMapPlaceRequestHandled(nonce);
    });
    await waitFor(() => expect(probes.mapTasks.at(-1).mapPlaceRequest).toBeNull());
  });

  test('tâche à valider : demande de focus avec le filtre « à valider »', async () => {
    await openFromNotification({ type: 'task', id: '42', mapId: 'm1', filter: 'to_validate' });
    await waitFor(() =>
      expect(probes.mapTasks.at(-1).tasksFocusRequest).toMatchObject({
        taskId: '42',
        filter: 'to_validate',
      }),
    );
    expect(typeof probes.mapTasks.at(-1).onTasksFocusRequestHandled).toBe('function');
  });

  test('lien direct ?tache= : la tâche est ouverte après chargement, l’adresse est nettoyée', async () => {
    window.history.replaceState(null, '', '/?tache=42&carte=n3');
    try {
      await renderAppWith(STUDENT_SESSION);
      await waitFor(() =>
        expect(probes.mapTasks.at(-1).tasksFocusRequest).toMatchObject({ taskId: '42' }),
      );
      expect(window.location.search).not.toContain('tache=');
    } finally {
      window.sessionStorage.clear();
      window.history.replaceState(null, '', '/');
    }
  });

  test('réglages : la section demandée est posée pour la vue Réglages', async () => {
    await openFromNotification({ type: 'settings', section: 'accueil' });
    expect(window.sessionStorage.getItem('foretmap:settings:focus')).toBe('accueil');
  });
});

/**
 * Mémoire du dernier plan consulté (`foretmap_active_map`).
 *
 * Elle n'est plus écrite par un effet sur `activeMapId` — cet effet mémorisait aussi les
 * plans posés par la résolution automatique, ce qui figeait sur l'appareil un plan que
 * personne n'avait choisi et neutralisait le réglage « plan ouvert par défaut ». Le
 * sélecteur de plan doit donc porter lui-même la mémorisation, et la Visite invitée doit
 * rouvrir ce plan : sans cela, le visiteur qui revient retombe sur le plan des réglages.
 */
describe('App — mémoire du dernier plan consulté', () => {
  const MAP_KEY = 'foretmap_active_map';

  test('le sélecteur de plan mémorise le choix de l’utilisateur', async () => {
    const { mapTasks } = await renderAppWith(STUDENT_SESSION);
    expect(window.localStorage.getItem(MAP_KEY)).toBeNull();
    mapTasks.onMapChange('n3');
    expect(window.localStorage.getItem(MAP_KEY)).toBe('n3');
  });

  test('un choix vide n’efface pas la mémoire', async () => {
    window.localStorage.setItem(MAP_KEY, 'n3');
    const { mapTasks } = await renderAppWith(STUDENT_SESSION);
    mapTasks.onMapChange('');
    expect(window.localStorage.getItem(MAP_KEY)).toBe('n3');
  });

  /** Ouvre l'écran invité puis lance la visite publique, comme le bouton « Visiter ». */
  async function startGuestVisit() {
    session.stored = null;
    session.claims = null;
    render(<App />);
    await waitFor(() => expect(probes.unauthenticated.length).toBeGreaterThan(0));
    await act(async () => {
      probes.unauthenticated.at(-1).onVisitGuest();
    });
    await waitFor(() => expect(probes.unauthenticated.at(-1).showPublicVisit).toBe(true));
    return probes.unauthenticated.at(-1);
  }

  test('la Visite invitée rouvre le dernier plan consulté', async () => {
    window.localStorage.setItem(MAP_KEY, 'n3');
    const shell = await startGuestVisit();
    expect(shell.visitInitialMapId).toBe('n3');
  });

  test('sans mémoire, la Visite invitée retombe sur le plan du contexte', async () => {
    const shell = await startGuestVisit();
    // Ni mémoire ni réglage « plan par défaut (visite publique) » dans ce montage :
    // la carte active du shell fait office de repli.
    expect(shell.visitInitialMapId).toBe('m1');
  });
});

/**
 * Modules pédagogiques activables (`ui.modules.{id_keys,individuals,pedago_sessions,rewards}_enabled`,
 * décision du 25/09/2026). Les onglets eux-mêmes sont testés dans `StudentBottomNav` /
 * `TeacherTopTabs` ; ici, on vérifie que le shell transmet bien les interrupteurs aux zones qui
 * montent les vues — un drapeau oublié laisserait une vue appeler une API en 503.
 */
describe('App — câblage des modules pédagogiques activables', () => {
  test('par défaut (réglages absents) : tout est allumé', async () => {
    const { mapTasks, pedago } = await renderAppWith(STUDENT_SESSION);
    expect(pedago.idKeysEnabled).toBe(true);
    expect(pedago.individualsEnabled).toBe(true);
    expect(pedago.pedagoSessionsEnabled).toBe(true);
    expect(pedago.sessionsProps.rewardsEnabled).toBe(true);
    expect(typeof mapTasks.onStartPedagoSession).toBe('function');
  });

  test('modules éteints, compte sans droit de gestion : vues non montées, bouton retiré', async () => {
    bootstrap.modules = {
      id_keys_enabled: false,
      individuals_enabled: false,
      pedago_sessions_enabled: false,
      rewards_enabled: false,
    };
    // Élève, et prof qui n'a que `teacher.access` : aucun des deux ne gère ces modules.
    for (const sessionCase of [STUDENT_SESSION, TEACHER_SESSION]) {
      probes.mapTasks.length = 0;
      probes.pedago.length = 0;
      const { mapTasks, pedago } = await renderAppWith(sessionCase);
      expect(pedago.idKeysEnabled).toBe(false);
      expect(pedago.individualsEnabled).toBe(false);
      expect(pedago.pedagoSessionsEnabled).toBe(false);
      expect(pedago.idKeysOffForLearners).toBe(false);
      expect(pedago.sessionsProps.rewardsEnabled).toBe(false);
      expect(mapTasks.onStartPedagoSession).toBeNull();
      cleanup();
    }
  });

  /**
   * Décision du 25/09 révisée : un module éteint l'est pour les élèves. Le prof qui porte la
   * permission de gestion garde onglets et vues (avec bandeau), et peut lancer une séance.
   */
  test('modules éteints, prof gestionnaire : vues montées avec bandeau, séance lançable', async () => {
    bootstrap.modules = {
      id_keys_enabled: false,
      individuals_enabled: false,
      pedago_sessions_enabled: false,
      rewards_enabled: false,
    };
    const { mapTasks, pedago } = await renderAppWith(MANAGER_TEACHER_SESSION);
    expect(pedago.idKeysEnabled).toBe(true);
    expect(pedago.individualsEnabled).toBe(true);
    expect(pedago.pedagoSessionsEnabled).toBe(true);
    expect(pedago.idKeysOffForLearners).toBe(true);
    expect(pedago.individualsOffForLearners).toBe(true);
    expect(pedago.pedagoSessionsOffForLearners).toBe(true);
    expect(pedago.sessionsProps.canManage).toBe(true);
    expect(pedago.sessionsProps.rewardsEnabled).toBe(false);
    expect(typeof mapTasks.onStartPedagoSession).toBe('function');
  });

  test('modules allumés, prof gestionnaire : aucun bandeau', async () => {
    const { pedago } = await renderAppWith(MANAGER_TEACHER_SESSION);
    expect(pedago.idKeysOffForLearners).toBe(false);
    expect(pedago.individualsOffForLearners).toBe(false);
    expect(pedago.pedagoSessionsOffForLearners).toBe(false);
  });
});

describe('App — célébration des badges à l’arrivée', () => {
  test('session élève, module allumé : l’hôte de célébration est monté et actif', async () => {
    await renderAppWith(STUDENT_SESSION);
    expect(probes.rewardsHost.length).toBeGreaterThan(0);
    expect(probes.rewardsHost.at(-1).enabled).toBe(true);
  });

  test('module « Récompenses » éteint : hôte inactif (aucun appel)', async () => {
    bootstrap.modules = { rewards_enabled: false };
    await renderAppWith(STUDENT_SESSION);
    expect(probes.rewardsHost.at(-1).enabled).toBe(false);
  });

  test('sans session : aucun hôte de célébration', async () => {
    session.stored = null;
    session.claims = null;
    render(<App />);
    await waitFor(() => expect(probes.unauthenticated.length).toBeGreaterThan(0));
    expect(probes.rewardsHost.filter((p) => p.enabled).length).toBe(0);
  });
});

/**
 * Navigation du shell (lot 6, U10 de l'audit UI/UX du 19/11/2026) : posé AVANT le passage de
 * la barre élève en pôles, pour qu'une zone morte temporelle ou une prop oubliée dans
 * `StudentBottomNav` / `TeacherTopTabs` fasse tomber le montage réel d'`App`, pas seulement
 * les tests unitaires des composants.
 */
describe('App — montage des navigations', () => {
  test('session élève : la navigation principale est montée avec l’onglet actif marqué', async () => {
    await renderAppWith(STUDENT_SESSION);
    const nav = document.querySelector('nav.bottom-nav');
    expect(nav).not.toBeNull();
    expect(nav.getAttribute('aria-label')).toBe('Navigation principale');
    expect(nav.querySelector('[aria-current="page"]')).not.toBeNull();
  });

  test('prof de classe sans teacher.access : navigation apprenant, pas la barre prof', async () => {
    await renderAppWith(CLASS_TEACHER_SESSION_WITHOUT_TEACHER_ACCESS);
    expect(document.querySelector('nav.bottom-nav')).not.toBeNull();
    expect(document.querySelector('nav.teacher-nav')).toBeNull();
  });

  test('session prof : la barre en pôles est montée, pôle actif marqué', async () => {
    await renderAppWith(TEACHER_SESSION);
    const nav = document.querySelector('nav.teacher-nav');
    expect(nav).not.toBeNull();
    expect(nav.querySelector('[aria-current="true"]')).not.toBeNull();
  });
});

/** « Mon carnet » : le nom de la couverture et l'ouverture des fiches viennent du shell. */
describe('App — câblage du carnet', () => {
  async function openNotebook(sessionToUse, pole) {
    await renderAppWith(sessionToUse);
    fireEvent.click(screen.getByRole('button', { name: pole }));
    fireEvent.click(await screen.findByRole('button', { name: /carnet/i }));
    await waitFor(() => expect(probes.notebook.length).toBeGreaterThan(0));
    return probes.notebook.at(-1);
  }

  test('élève : son nom, une zone ouvre sa fiche sur le plan, une clé son onglet', async () => {
    const notebook = await openNotebook(STUDENT_SESSION, 'Moi');
    expect(notebook.bookOwnerLabel).toBe('Ada L');
    act(() => notebook.onNavigateTab({ focusType: 'zone', focusRef: 'mare', mapId: 'm1' }));
    await waitFor(() =>
      expect(probes.mapTasks.at(-1).mapPlaceRequest).toMatchObject({ kind: 'zone', id: 'mare' }),
    );
    act(() => notebook.onNavigateTab({ focusType: 'id_key', focusRef: '7' }));
    await waitFor(() => expect(probes.pedago.at(-1).idKeysInitialKey).toBe('7'));
    expect(probes.pedago.at(-1).tab).toBe('id-keys');
  });

  test('prof : le nom de sa session', async () => {
    expect((await openNotebook(TEACHER_SESSION, /^Suivi/)).bookOwnerLabel).toBe('Prof Martin');
  });
});
