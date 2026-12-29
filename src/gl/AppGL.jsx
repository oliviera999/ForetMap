import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { lazyScreen } from '../shared/lazyScreen.jsx';
import { consumeOauthHash } from '../shared/platform/oauthHash.js';
import { useGLSession } from './hooks/useGLSession.js';
import { apiGL } from './services/apiGL.js';
import { defaultTabForGlAuth, readGlOauthReturn } from './utils/glAuthReturn.js';
import { buildProjectionSession, readProjectionTokenFromUrl } from './utils/glGuestMode.js';
import { readClassLinkTokenFromUrl, removeClassLinkTokenFromUrl } from './utils/glTeamSession.js';
import { isGlDemoRequested, readGlDemoModeFromUrl } from './utils/glDemoMode.js';
import { GLAuthView } from './components/GLAuthView.jsx';
import { GLLoginFrame, GLShellLoading } from './components/app/GLLoginFrame.jsx';
import { GLShellLoadBoundary } from './components/app/GLShellLoadBoundary.jsx';

/*
 * Écran de connexion allégé (lot `allege-1`, `DEC-125`). Avant ce lot, `AppGL` importait
 * statiquement tout le jeu — barre, onglets, plateau, temps réel (`socket.io-client`), Markdown,
 * réseau trophique, visite guidée, visionneuse d'images… — et chaque tablette téléchargeait
 * 1,4 Mo de JavaScript avant d'afficher le formulaire, puis à nouveau après chaque déploiement.
 *
 * Ici ne reste que ce qui précède une session : connexion, intro, quatrième de couverture, lien
 * de classe, jeton de projection, retour OAuth. Le shell connecté (`components/app/GLAppShell.jsx`)
 * et l'entrée d'une tablette d'équipe (choix d'équipe, avec ses mascottes) partent à la demande.
 * Méthode reprise du lot K de ForêtMap (audit UI/UX du 19/11/2026, U1 : `src/App.jsx`,
 * `src/shared/lazyScreen.jsx`) ; garde-fous `tests/gl-login-entry-lazy.test.js` et plafond
 * `gl.html` de `scripts/check-bundle-budget.js`.
 */
const loadGlConnectedApp = () => import('./components/app/GLAppShell.jsx');
const GLConnectedApp = lazyScreen(() =>
  loadGlConnectedApp().then((m) => ({ default: m.GLConnectedApp })),
);
const loadGlClassLinkEntry = () => import('./components/tenir/GLClassLinkEntry.jsx');
const GLClassLinkEntry = lazyScreen(() =>
  loadGlClassLinkEntry().then((m) => ({ default: m.GLClassLinkEntry })),
);

/**
 * Précharge le jeu quand le navigateur est inactif, une fois l'écran de connexion affiché : la
 * connexion ne fait alors plus attendre. Avec une session déjà ouverte, inutile — le premier
 * rendu le demande lui-même. Un échec est sans conséquence : le rendu relancera le
 * téléchargement. Même patron que `preloadAuthenticatedShell` de `src/App.jsx`.
 */
const IDLE_PRELOAD_DELAY_MS = 1500;
function scheduleIdlePreload() {
  if (typeof window === 'undefined') return () => {};
  const preload = () => {
    loadGlConnectedApp().catch(() => {});
    loadGlClassLinkEntry().catch(() => {});
  };
  let idleId = null;
  const timer = window.setTimeout(() => {
    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(preload, { timeout: 5000 });
    } else {
      preload();
    }
  }, IDLE_PRELOAD_DELAY_MS);
  return () => {
    window.clearTimeout(timer);
    if (idleId != null && typeof window.cancelIdleCallback === 'function') {
      window.cancelIdleCallback(idleId);
    }
  };
}

const CLASS_LINK_CLOSED = Object.freeze({ open: false, token: null, notice: '' });
/** Sans session, aucune configuration n'est chargée : l'écran de connexion lit la sienne. */
const NO_CONFIG = Object.freeze({});

/** Cadre du message d'échec de chargement : le fond de la table, comme pendant l'attente. */
const inLoginFrame = (content) => <GLLoginFrame>{content}</GLLoginFrame>;

export function AppGL() {
  const sessionApi = useGLSession();
  const { session, updateSession, visiteFinie } = sessionApi;
  // Le navigateur propose l'installation une seule fois, souvent avant que le jeu soit chargé :
  // sa proposition est mise de côté pour l'invitation du shell (`GLInstallInvite`).
  const installPromptRef = useRef(null);
  useEffect(() => {
    const noter = (event) => {
      event.preventDefault();
      installPromptRef.current = event.type === 'appinstalled' ? null : event;
    };
    window.addEventListener('beforeinstallprompt', noter);
    window.addEventListener('appinstalled', noter);
    return () => {
      window.removeEventListener('beforeinstallprompt', noter);
      window.removeEventListener('appinstalled', noter);
    };
  }, []);
  // Lien de classe (« Tenir à deux », lot 2) : `gl.html?classe=<jeton>` (QR) ou le bouton
  // « J'ai le code de la classe » ouvrent l'entrée d'une tablette d'équipe. Le jeton est lu une
  // fois puis retiré de l'adresse.
  const [classLink, setClassLink] = useState(() => {
    const classToken = readClassLinkTokenFromUrl();
    return { open: !!classToken, token: classToken, notice: '' };
  });
  useEffect(() => {
    if (classLink.token) removeClassLinkTokenFromUrl();
  }, [classLink.token]);
  // Le logo envoyé depuis la charte prime aussi à l'arrivée par le lien de classe, avant toute
  // session. Sans réponse, le logotype du jeu reste.
  const [classLinkLogoUrl, setClassLinkLogoUrl] = useState('');
  useEffect(() => {
    if (!classLink.open) return undefined;
    let actif = true;
    apiGL('/api/gl/auth/config')
      .then((data) => actif && setClassLinkLogoUrl(String(data?.brand?.logoUrl || '')))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [classLink.open]);
  const openClassLink = useCallback((notice = '') => {
    setClassLink({ open: true, token: null, notice: notice || '' });
  }, []);
  // Projection « Tenir à deux » : `gl.html?projection=<jeton>` ouvre une session invitée
  // lecture seule sur UNE partie, puis retire le jeton de l'URL.
  useEffect(() => {
    const projectionToken = readProjectionTokenFromUrl();
    if (!projectionToken) return;
    const next = buildProjectionSession(projectionToken);
    if (next) updateSession(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('projection');
      window.history.replaceState(null, '', url.toString());
    } catch (_) {
      /* URL non modifiable : sans importance */
    }
  }, [updateSession]);
  /*
   * Modes de démonstration (`?demo=parents`, `?kiosque=1`) : le shell ouvre lui-même la session
   * invitée et garde, après « Quitter la découverte », son propre écran de connexion. Il est donc
   * monté dès le chargement quand l'adresse en demande un.
   */
  const [demoAtLoad] = useState(() => isGlDemoRequested(readGlDemoModeFromUrl()));
  // Onglet d'arrivée choisi à la connexion, lu par le shell à son montage.
  const [initialTab, setInitialTab] = useState(null);
  const [oauthNotice, setOauthNotice] = useState(null);
  useEffect(() => {
    const oauthResult = readGlOauthReturn(consumeOauthHash());
    if (!oauthResult) return;

    if (oauthResult.kind === 'error') {
      setOauthNotice({ error: oauthResult.code });
      return;
    }
    if (oauthResult.kind === 'session') {
      setInitialTab(defaultTabForGlAuth(oauthResult.auth));
      updateSession({ token: oauthResult.token, auth: oauthResult.auth });
      setOauthNotice({ success: true });
      return;
    }
    setOauthNotice({ error: 'oauth_invalid_payload' });
  }, [updateSession]);

  const showShell = !classLink.open && !!(session?.token || demoAtLoad);
  useEffect(() => {
    if (showShell) return undefined;
    return scheduleIdlePreload();
  }, [showShell]);

  if (classLink.open) {
    return (
      <GLLoginFrame>
        <GLShellLoadBoundary>
          <Suspense fallback={<GLShellLoading />}>
            <main className="gl-auth auth-wrap">
              <GLClassLinkEntry
                initialToken={classLink.token}
                notice={classLink.notice}
                logoUrl={classLinkLogoUrl}
                onSession={(next) => {
                  updateSession(next);
                  setClassLink(CLASS_LINK_CLOSED);
                }}
                onCancel={() => setClassLink(CLASS_LINK_CLOSED)}
              />
            </main>
          </Suspense>
        </GLShellLoadBoundary>
      </GLLoginFrame>
    );
  }

  if (!showShell) {
    return (
      <GLLoginFrame>
        <GLAuthView
          config={NO_CONFIG}
          oauthNotice={oauthNotice}
          visiteFinie={!!visiteFinie}
          onClassCode={() => openClassLink('')}
          onLogin={(data, tab) => {
            setInitialTab(tab || defaultTabForGlAuth(data?.auth));
            setOauthNotice(null);
            updateSession({ token: data.authToken, auth: data.auth });
          }}
        />
      </GLLoginFrame>
    );
  }

  return (
    <GLShellLoadBoundary frame={inLoginFrame}>
      <Suspense
        fallback={
          <GLLoginFrame>
            <GLShellLoading />
          </GLLoginFrame>
        }
      >
        <GLConnectedApp
          sessionApi={sessionApi}
          onOpenClassLink={openClassLink}
          initialTab={initialTab}
          installPromptRef={installPromptRef}
        />
      </Suspense>
    </GLShellLoadBoundary>
  );
}
