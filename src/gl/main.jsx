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
import '../shared/styles/forum.css';
import '../shared/styles/visit-map-mascot.css';
import '../shared/styles/map-fullscreen.css';
import '../shared/styles/empty-state.css';
import './styles/gl-base.css';
import './styles/gl-theme.css';
import './styles/gl-tenir.css';
// La table de jeu (lot ecrans-7) : après `gl-tenir.css`, elle l'habille sous `.gl-table`.
import './styles/gl-table.css';
import { AppGL } from './AppGL.jsx';
import { ErrorBoundary } from '../components/ErrorBoundary.jsx';
import { ImageLightboxProvider } from '../shared/components/ImageLightboxProvider.jsx';
import { AppDialogsProvider } from '../shared/components/AppDialogsProvider.jsx';
import { isPrivacyNoticePath } from '../shared/privacy/privacyNoticePath.js';
import { PrivacyNoticePage } from '../shared/privacy/PrivacyNoticePage.jsx';
import { installDragReleaseClickGuard } from '../shared/platform/dragReleaseClickGuard.js';

installDragReleaseClickGuard();
document.body.classList.add('gl-body');

// Notice « Vos données » (`/confidentialite`), lisible sans compte (audit RGPD du 30/09/2026, RG1).
const showPrivacyNotice = isPrivacyNoticePath(window.location.pathname);

ReactDOM.createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    {showPrivacyNotice ? (
      <PrivacyNoticePage product="gl" />
    ) : (
      <AppDialogsProvider>
        <ImageLightboxProvider>
          <AppGL />
        </ImageLightboxProvider>
      </AppDialogsProvider>
    )}
  </ErrorBoundary>,
);
