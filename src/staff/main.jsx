import '../shared/zodJitless.js';
import ReactDOM from 'react-dom/client';
import '../shared/fonts/planFonts.js';
// Mêmes feuilles que le plan public : le plan des personnels est le même écran, pas un autre
// produit visuel. Seul `staff-plan.css` s'ajoute, pour la teinte et les blocs réservés.
import '../shared/styles/typography-tokens.css';
import '../shared/styles/spacing-tokens.css';
import '../shared/styles/state-inks.css';
import '../shared/styles/color-tokens.css';
import '../shared/styles/z-layers.css';
import '../shared/styles/motion.css';
import '../shared/styles/shared-controls.css';
import '../shared/styles/form-controls.css';
import '../shared/styles/surfaces.css';
import '../shared/styles/modal-shell.css';
import '../shared/styles/toast-shell.css';
import '../shared/styles/tooltip.css';
import '../shared/styles/map-action.css';
import '../shared/styles/map-overlay-labels.css';
import '../shared/styles/map-scale-compass.css';
import '../shared/styles/pct-map-layers.css';
import '../shared/styles/map-category-chips.css';
import '../shared/styles/bottom-sheet.css';
import '../plan/styles/plan.css';
import './styles/staff-plan.css';
import { AppPlan } from '../plan/AppPlan.jsx';
import { STAFF_PLAN_VARIANT } from '../plan/utils/planVariants.js';
import { consumeStaffOauthHash, staffOauthErrorMessage } from '../plan/staffSession.js';
import { StaffMfaGate } from '../plan/StaffMfaGate.jsx';
import { ErrorBoundary } from '../shared/components/ErrorBoundary.jsx';
import { AppDialogsProvider } from '../shared/components/AppDialogsProvider.jsx';
import { isPrivacyNoticePath } from '../shared/privacy/privacyNoticePath.js';
import { PrivacyNoticePage } from '../shared/privacy/PrivacyNoticePage.jsx';
import { installDragReleaseClickGuard } from '../shared/platform/dragReleaseClickGuard.js';
import { withAppBase } from '../shared/appBase.js';
import { safeSessionStorageSetItem } from '../shared/platform/browserStorage.js';
import { registerServiceWorker } from '../shared/pwa/registerServiceWorker.js';

installDragReleaseClickGuard();

// Le retour Google dépose le jeton dans `#oauth=` : on le recueille **avant** de monter
// l'application, pour que le premier appel à `/api/staff-plan/content` parte déjà signé et
// que l'écran de connexion ne clignote pas au retour.
const oauth = consumeStaffOauthHash();
if (oauth.status === 'error') {
  // Pas de toast disponible avant le montage : le message est déposé pour l'écran d'entrée.
  // Écriture sûre : stockage bloqué, on perd le message, pas la page (rien n'est encore monté).
  safeSessionStorageSetItem(
    'staffplan:oauth-error',
    staffOauthErrorMessage(oauth.code, oauth.role),
  );
}

document.body.classList.add(...STAFF_PLAN_VARIANT.bodyClass.split(' ').filter(Boolean));

// Notice « Vos données » (`/confidentialite`), lisible sans compte (audit RGPD du 30/09/2026, RG1).
const showPrivacyNotice = isPrivacyNoticePath(window.location.pathname);

ReactDOM.createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    {showPrivacyNotice ? (
      <PrivacyNoticePage product="staff" />
    ) : (
      <AppDialogsProvider>
        {/* Compte administrateur ou n3boss : double authentification avant le plan. */}
        <StaffMfaGate challenge={oauth.status === 'mfa' ? oauth.challenge : null}>
          <AppPlan variant={STAFF_PLAN_VARIANT} />
        </StaffMfaGate>
      </AppDialogsProvider>
    )}
  </ErrorBoundary>,
);

// Service worker du produit (`/sw.js`, servi selon le host par `lib/pwaRoutes.js`) : même
// enregistrement et même politique de mise à jour que ForêtMap (`src/main.jsx`), détaillés
// dans `src/shared/pwa/registerServiceWorker.js`. Pas de bandeau de mise à jour ici : une
// nouvelle version s'affiche au chargement suivant, car tant qu'elle attend d'être activée,
// la navigation repasse par le réseau (`hasWaitingUpdate`, src/shared/pwa/swTemplate.js).
registerServiceWorker({ swUrl: withAppBase('/sw.js') });
