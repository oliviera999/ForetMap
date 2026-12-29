import { lazyScreen } from '../../shared/lazyScreen.jsx';
import { PublicSettingsProvider } from '../../contexts/PublicSettingsContext.jsx';
import { BiodivPedagoProvider } from '../../contexts/BiodivPedagoContext.jsx';
import { AppStatusSticky } from '../../shared/components/AppStatusSticky.jsx';
import { TimedToast as Toast } from '../../shared/components/TimedToast.jsx';
import { oauthFeedbackDurationMs } from '../../utils/appShellHelpers';
import { TabSuspense } from '../TabSuspense.jsx';
import { AuthScreen } from '../auth-views';
import { AppFooter } from './AppFooter.jsx';
import { getContentText } from '../../utils/content';
import { getBuildBrand } from '../../shared/brand/brandNames.js';

const VisitViewLazy = lazyScreen(() =>
  import('../visit-views').then((m) => ({ default: m.VisitView })),
);

/** Écran d'attente du mode borne : hors du premier chargement, presque personne ne le voit. */
const KioskAttractScreenLazy = lazyScreen(() =>
  import('../../shared/kiosk/KioskAttractScreen.jsx').then((m) => ({
    default: m.KioskAttractScreen,
  })),
);

/** Visite invitée : aucun tutoriel proposé (constante de module — évite un tableau recréé à chaque rendu). */
const GUEST_VISIT_TUTORIALS = [];

/**
 * Shell affiché tant qu'aucune session n'est établie : écran de connexion, ou visite
 * publique invitée (avec son onboarding mascotte). Extrait du retour anticipé d'App.jsx
 * — iso-rendu, les gestionnaires d'état restent côté App.
 *
 * @param {object} props
 * @param {object|null} props.publicSettings Réglages publics (contexte + textes).
 * @param {string|null} props.toast Message de toast courant.
 * @param {() => void} props.onToastDone Fin d'affichage du toast.
 * @param {string|null} [props.oauthFeedback] Message OAuth long (bandeau persistant).
 * @param {() => void} [props.onOauthFeedbackDismiss] Fermeture du bandeau OAuth.
 * @param {object|null} [props.mfaChallenge] Étape « second facteur » transmise par un retour
 *   Google / Moodle (double authentification d'un compte administrateur ou n3boss).
 * @param {() => void} [props.onMfaChallengeConsumed] L'écran de connexion a repris l'étape.
 * @param {object|null} [props.borne] Mode borne (`useBorneVisite`) : écran d'attente à la place
 *   de l'écran de connexion.
 * @param {boolean} props.showPublicVisit Visite invitée active (sinon écran de connexion).
 * @param {string} props.visitInitialMapId Carte initiale de la visite invitée.
 * @param {boolean} props.guestVisitNeedsMascotChoice Onboarding mascotte invité en attente.
 * @param {() => void} props.onGuestBackToAuth Retour à l'écran de connexion depuis la visite.
 * @param {() => void} props.onGuestMascotChoiceDone Choix de mascotte invité confirmé.
 * @param {(session: object) => void} props.onLogin Connexion réussie (élève ou prof).
 * @param {() => void} props.onVisitGuest Entrée en visite invitée.
 * @param {string|number|null} props.appVersion Version applicative.
 * @param {string} props.footerVersionPrefix Libellé « Version » du pied de page.
 * @param {boolean} props.isN3Affiliated Vocabulaire n3 (terminologie alternative).
 */
export function UnauthenticatedShell({
  publicSettings,
  toast,
  onToastDone,
  oauthFeedback = null,
  onOauthFeedbackDismiss,
  mfaChallenge = null,
  onMfaChallengeConsumed,
  borne = null,
  showPublicVisit,
  visitInitialMapId,
  guestVisitNeedsMascotChoice,
  onGuestBackToAuth,
  onGuestMascotChoiceDone,
  onLogin,
  onVisitGuest,
  appVersion,
  footerVersionPrefix,
  isN3Affiliated,
}) {
  return (
    <PublicSettingsProvider value={publicSettings}>
      <BiodivPedagoProvider isGuestVisit={!!showPublicVisit}>
        <>
          <AppStatusSticky />
          {toast && (
            <Toast msg={toast} onDone={onToastDone} durationMs={oauthFeedbackDurationMs(toast)} />
          )}
          {showPublicVisit ? (
            <div id="app">
              {/* `<main>` : repère principal de la visite invitée (cf. audit §6). */}
              <main className="main main--guest-visit">
                <TabSuspense>
                  <VisitViewLazy
                    student={null}
                    borne={!!borne?.active}
                    isTeacher={false}
                    initialMapId={visitInitialMapId}
                    onBackToAuth={onGuestBackToAuth}
                    availableTutorials={GUEST_VISIT_TUTORIALS}
                    requireGuestMascotChoice={guestVisitNeedsMascotChoice}
                    onGuestMascotChoiceDone={onGuestMascotChoiceDone}
                  />
                </TabSuspense>
              </main>
              <AppFooter versionPrefix={footerVersionPrefix} appVersion={appVersion} />
            </div>
          ) : borne?.active ? (
            <TabSuspense>
              <KioskAttractScreenLazy
                title={getContentText(publicSettings, 'auth.title', getBuildBrand().appName)}
                notice={borne.fermee ? 'La visite est fermée pour le moment.' : ''}
                busy={borne.depart}
                onStart={borne.demarrer}
              />
            </TabSuspense>
          ) : (
            <AuthScreen
              onLogin={onLogin}
              appVersion={appVersion}
              uiSettings={publicSettings}
              onVisitGuest={onVisitGuest}
              isN3Affiliated={isN3Affiliated}
              oauthFeedback={oauthFeedback}
              onOauthFeedbackDismiss={onOauthFeedbackDismiss}
              initialMfaChallenge={mfaChallenge}
              onMfaChallengeConsumed={onMfaChallengeConsumed}
            />
          )}
        </>
      </BiodivPedagoProvider>
    </PublicSettingsProvider>
  );
}
