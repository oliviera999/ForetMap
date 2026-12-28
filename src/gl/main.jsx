import '../shared/zodJitless.js';
import ReactDOM from 'react-dom/client';
import '../shared/fonts/glFonts.js';
// Tokens typographiques communs aux deux produits (G&L ne charge jamais src/index.css).
import '../shared/styles/typography-tokens.css';
import '../shared/styles/spacing-tokens.css';
import '../shared/styles/state-inks.css';
import '../shared/styles/color-tokens.css';
import '../shared/styles/role-preview-banner.css';
import '../shared/styles/z-layers.css';
import '../shared/styles/motion.css';
import '../shared/styles/speech-bubble.css';
import '../shared/styles/mascot-speaker.css';
import '../shared/styles/guided-tour.css';
import '../shared/styles/tooltip.css';
import '../shared/styles/floating-dock.css';
import '../shared/styles/tour-editor.css';
import '../shared/styles/modal-shell.css';
import '../shared/styles/bottom-sheet.css';
import '../shared/styles/toast-shell.css';
import '../shared/styles/status-sticky.css';
import '../shared/styles/learning-gating.css';
import '../shared/styles/food-web-graph.css';
import '../shared/styles/shared-controls.css';
import '../shared/styles/form-controls.css';
import '../shared/styles/surfaces.css';
import '../shared/styles/presence-badge.css';
import '../shared/styles/map-action.css';
import '../shared/styles/data-list.css';
import '../shared/styles/journal-staff-feed.css';
import '../shared/styles/forum.css';
import '../shared/styles/visit-map-mascot.css';
import '../shared/styles/map-fullscreen.css';
import '../shared/styles/empty-state.css';
import './styles/gl-base.css';
import './styles/gl-theme.css';
import { Suspense } from 'react';
import { AppGL } from './AppGL.jsx';
import { ErrorBoundary } from '../shared/components/ErrorBoundary.jsx';
import { isPrivacyNoticePath } from '../shared/privacy/privacyNoticePath.js';
import { lazyScreen } from '../shared/lazyScreen.jsx';
import { GLLoginFrame, GLShellLoading } from './components/app/GLLoginFrame.jsx';
import { GLShellLoadBoundary } from './components/app/GLShellLoadBoundary.jsx';
import { installDragReleaseClickGuard } from '../shared/platform/dragReleaseClickGuard.js';
import { withAppBase } from '../shared/appBase.js';
import { registerServiceWorker } from '../shared/pwa/registerServiceWorker.js';

// Notice « Vos données » : page à part, chargée à la demande (lot `allege-1`, `DEC-125`). Les
// fournisseurs de dialogues et de visionneuse vivent avec le jeu connecté
// (`components/app/GLAppShell.jsx`) : l'écran de connexion n'en consomme aucun.
const PrivacyNoticePage = lazyScreen(() =>
  import('../shared/privacy/PrivacyNoticePage.jsx').then((m) => ({
    default: m.PrivacyNoticePage,
  })),
);

installDragReleaseClickGuard();
document.body.classList.add('gl-body');

// Notice « Vos données » (`/confidentialite`), lisible sans compte (audit RGPD du 30/09/2026, RG1).
const showPrivacyNotice = isPrivacyNoticePath(window.location.pathname);

ReactDOM.createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    {showPrivacyNotice ? (
      <GLShellLoadBoundary frame={(content) => <GLLoginFrame>{content}</GLLoginFrame>}>
        <Suspense
          fallback={
            <GLLoginFrame>
              <GLShellLoading />
            </GLLoginFrame>
          }
        >
          <PrivacyNoticePage product="gl" />
        </Suspense>
      </GLShellLoadBoundary>
    ) : (
      <AppGL />
    )}
  </ErrorBoundary>,
);

// Service worker du produit (`/sw.js`, servi selon le host par `lib/pwaRoutes.js`) : même
// enregistrement et même politique de mise à jour que ForêtMap (`src/main.jsx`), détaillés
// dans `src/shared/pwa/registerServiceWorker.js`. Pas de bandeau de mise à jour ici : le HTML
// du jeu part du réseau d'abord (`PWA_PROFILES.gl`, scripts/build-pwa.js), donc une page
// ouverte en ligne est toujours la version du serveur ; le service worker lui-même passe à la
// nouvelle version quand plus aucun onglet G&L ne l'utilise.
registerServiceWorker({ swUrl: withAppBase('/sw.js') });
