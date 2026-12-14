import { GLButton } from './ui/GLButton.jsx';
import { GLErreurTexte } from './ui/GLErreurTexte.jsx';
import { FixedToast } from '../../shared/components/FixedToast.jsx';

/**
 * Bannières et toasts du shell AppGL — extraits de `src/gl/AppGL.jsx` (O5).
 *
 * Composant feuille purement piloté par props : erreur globale, aperçu
 * « vue joueur » du staff, prise de contrôle (impersonation), narration MJ
 * et toast de changement de tour. L'état (toasts temporisés, session,
 * mode de vue) reste dans `AppGL` — aucun état déplacé.
 */
export function GLAppBanners({
  error,
  onDismissError,
  isStaffPlayerPreview,
  isGuestMode = false,
  onQuitGuest,
  onGuestLogin,
  /** Vitrine `?demo=parents` : libellé adapté, « Quitter la découverte ». */
  guestDemoProfile = null,
  /** Borne `?kiosque=1` : aucun bouton, rappel de la remise à zéro. */
  kioskMode = false,
  kioskIdleSeconds = 0,
  impersonationBanner,
  impersonatedDisplayName,
  onStopImpersonation,
  narrationText,
  turnTeamLabel,
  roundLabel,
  spellRejectedText,
  /** « Tenir à deux » : un tour est ouvert et l'élève n'est pas sur l'écran de son équipe. */
  tourOuvertLabel = null,
  onGoToTour = null,
}) {
  const sortieInvite =
    typeof onGuestLogin === 'function'
      ? onGuestLogin
      : typeof onQuitGuest === 'function'
        ? onQuitGuest
        : null;
  return (
    <>
      {tourOuvertLabel ? (
        <div className="role-preview-banner fade-in" role="status" data-testid="gl-tour-ouvert">
          <div className="role-preview-banner__text" style={{ flex: '1 1 200px' }}>
            <strong>Le tour est ouvert</strong>
            <span>{tourOuvertLabel}</span>
          </div>
          {typeof onGoToTour === 'function' ? (
            <GLButton type="button" size="sm" onClick={onGoToTour}>
              Rejoindre mon équipe
            </GLButton>
          ) : null}
        </div>
      ) : null}
      {error ? (
        // `role="alert"` : la seule bannière qui compte doit être annoncée (audit août § 5.2.4).
        <div className="gl-error-banner" role="alert">
          <GLErreurTexte message={error} />
          {typeof onDismissError === 'function' ? (
            <GLButton type="button" variant="ghost" size="sm" onClick={onDismissError}>
              Fermer
            </GLButton>
          ) : null}
        </div>
      ) : null}

      {isGuestMode && kioskMode ? (
        <div
          className="role-preview-banner role-preview-banner--guest role-preview-banner--kiosk fade-in"
          role="status"
        >
          <span className="role-preview-banner__icon" aria-hidden>
            🧭
          </span>
          <div className="role-preview-banner__text" style={{ flex: '1 1 200px' }}>
            <strong>Borne de démonstration</strong>
            <span>
              Touchez, lancez le dé, ouvrez les fiches : rien n’est enregistré.
              {kioskIdleSeconds > 0
                ? ` L’écran revient à l’accueil après ${kioskIdleSeconds} s sans geste.`
                : ''}
            </span>
          </div>
        </div>
      ) : null}

      {isGuestMode && !kioskMode ? (
        <div className="role-preview-banner role-preview-banner--guest fade-in" role="status">
          <span className="role-preview-banner__icon" aria-hidden>
            🧭
          </span>
          <div className="role-preview-banner__text" style={{ flex: '1 1 200px' }}>
            <strong>
              {guestDemoProfile === 'parents' ? 'Mode découverte · parents' : 'Mode découverte'}
            </strong>
            <span>
              {guestDemoProfile === 'parents'
                ? 'Vous voyez le jeu comme votre enfant. Rien de ce que vous faites ici n’est enregistré.'
                : 'Connecte-toi pour continuer l’aventure.'}
            </span>
          </div>
          {/* Un seul geste de sortie : « Se connecter » et « Quitter la découverte » menaient au
              même écran (audit du 14/12/2026, O3). Les parents ne se connectent pas. */}
          {sortieInvite ? (
            <div className="impersonation-banner-actions">
              <GLButton
                type="button"
                size="sm"
                variant="primary"
                onClick={sortieInvite}
                data-testid="gl-guest-banner-exit"
              >
                {guestDemoProfile === 'parents' ? 'Quitter la découverte' : 'Retour à la connexion'}
              </GLButton>
            </div>
          ) : null}
        </div>
      ) : null}

      {isStaffPlayerPreview ? (
        <div className="role-preview-banner fade-in" role="status">
          <span className="role-preview-banner__icon" aria-hidden>
            🎮
          </span>
          <div className="role-preview-banner__text">
            <strong>Vue joueur (aperçu)</strong>
            <span>
              Navigation limitée aux onglets joueur. Tes droits MJ/admin restent actifs côté
              serveur.
            </span>
          </div>
        </div>
      ) : null}

      {impersonationBanner ? (
        <div
          className="role-preview-banner role-preview-banner--impersonation fade-in"
          role="status"
        >
          <span className="role-preview-banner__icon" aria-hidden>
            👤
          </span>
          <div className="role-preview-banner__text" style={{ flex: '1 1 200px' }}>
            <strong>{impersonationBanner.title}</strong>
            <span>
              Tu navigues avec l’identité de{' '}
              <strong>{String(impersonatedDisplayName || 'joueur')}</strong>. Les actions sont
              enregistrées pour ce compte.
            </span>
          </div>
          <div className="impersonation-banner-actions">
            <GLButton
              type="button"
              size="sm"
              onClick={() => {
                onStopImpersonation?.();
              }}
            >
              {impersonationBanner.stopLabel}
            </GLButton>
          </div>
        </div>
      ) : null}

      {narrationText ? (
        <div className="gl-narration-banner fade-in" role="status">
          <strong>Narration du prof :</strong> {narrationText}
        </div>
      ) : null}

      {turnTeamLabel ? (
        <FixedToast className="fm-toast--turn gl-turn-toast">
          C’est au tour de <strong>{turnTeamLabel}</strong>.
        </FixedToast>
      ) : null}

      {roundLabel ? (
        <FixedToast className="fm-toast--turn gl-turn-toast">
          Nouveau tour : <strong>{roundLabel}</strong>. À vous de jouer !
        </FixedToast>
      ) : null}

      {spellRejectedText ? (
        <FixedToast className="fm-toast--turn gl-spell-rejected-toast">
          Sortilège refusé par le prof : <strong>{spellRejectedText}</strong>.
        </FixedToast>
      ) : null}
    </>
  );
}
