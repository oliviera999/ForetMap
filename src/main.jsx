import './shared/zodJitless.js';
import { Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import './shared/fonts/foretmapFonts.js';
import './shared/styles/tooltip.css';
import './shared/styles/floating-dock.css';
import './shared/styles/presence-badge.css';
import './index.css';
import { App } from './App.jsx';
import { ErrorBoundary } from './shared/components/ErrorBoundary.jsx';
import { ScreenLoadBoundary } from './shared/components/ScreenLoadBoundary.jsx';
import { ImageLightboxProvider } from './shared/components/ImageLightboxProvider.jsx';
import { lazyScreen } from './shared/lazyScreen.jsx';
import { withAppBase } from './services/api';
import { registerServiceWorker } from './shared/pwa/registerServiceWorker.js';
import { isPrivacyNoticePath } from './shared/privacy/privacyNoticePath.js';
import { installDragReleaseClickGuard } from './shared/platform/dragReleaseClickGuard.js';

installDragReleaseClickGuard();

// Notice « Vos données » (`/confidentialite`) : page publique, montée à la place de
// l'application pour être lisible sans compte ni session (audit RGPD du 30/09/2026, RG1).
// Chargée à la demande (audit UI/UX du 19/11/2026, U1) : son texte n'a rien à faire dans le
// JavaScript de l'écran de connexion.
const showPrivacyNotice = isPrivacyNoticePath(window.location.pathname);
const PrivacyNoticePage = lazyScreen(() =>
  import('./shared/privacy/PrivacyNoticePage.jsx').then((m) => ({ default: m.PrivacyNoticePage })),
);

// Mode borne (`?kiosque=1`) : chargé à la demande. Ce test ne fait que choisir le code à
// charger ; `useBorneVisite` lit la valeur, et décide.
const AppBorne = lazyScreen(() =>
  import('./components/app/AppBorne.jsx').then((m) => ({ default: m.AppBorne })),
);
// Visite ouverte par son adresse (`?visite=1`, QR code d'un groupe) : même principe.
const AppVisite = lazyScreen(() =>
  import('./components/app/AppVisite.jsx').then((m) => ({ default: m.AppVisite })),
);
const visiteDemandee = /[?&]visite=1/.test(window.location.search);
const borneDemandee = /[?&]kios(que|k)=/.test(window.location.search);

// Projection au tableau (`/?projeter=…`, `utils/projectionLink.js`) : montée à la place de
// l'application, pour ne montrer à la classe ni menu, ni nom, ni outil du professeur.
const showProjection = new URLSearchParams(window.location.search).has('projeter');
const ProjectionPage = lazyScreen(() =>
  import('./components/pedago/ProjectionPage.jsx').then((m) => ({ default: m.ProjectionPage })),
);

ReactDOM.createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    {showPrivacyNotice ? (
      <Suspense fallback={null}>
        <PrivacyNoticePage product="foret" />
      </Suspense>
    ) : showProjection ? (
      <Suspense fallback={null}>
        <ProjectionPage />
      </Suspense>
    ) : (
      <ImageLightboxProvider>
        {borneDemandee || visiteDemandee ? (
          <ScreenLoadBoundary>
            <Suspense fallback={null}>{borneDemandee ? <AppBorne /> : <AppVisite />}</Suspense>
          </ScreenLoadBoundary>
        ) : (
          <App />
        )}
      </ImageLightboxProvider>
    )}
  </ErrorBoundary>,
);

// Politique de mise à jour : annonce (bandeau) plutôt que rechargement d'autorité.
// Détail et raisons dans `src/shared/pwa/registerServiceWorker.js`.
registerServiceWorker({ swUrl: withAppBase('/sw.js') });
