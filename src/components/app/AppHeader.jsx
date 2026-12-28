import { NotificationCenter } from '../notifications-center';
import { StudentAvatar } from '../student-avatar';
import { Tooltip } from '../../shared/components/Tooltip.jsx';
import { withAppBase } from '../../services/api';
import { resolveRealtimeTooltip } from '../../utils/helpResolve';
import {
  IconDownload,
  IconEdit,
  IconKey,
  IconLogout,
  IconOffline,
  IconOutbox,
} from '../../shared/icons.jsx';
import { AppPreviewMenu } from './AppPreviewMenu.jsx';
import { useAppDialogs } from '../../shared/components/AppDialogsProvider.jsx';
// Pastille `.app-version-badge` : feuille partagée avec G&L (voir `GLAppVersionBadge`).
import '../../shared/styles/version-badge.css';
import { getBuildBrand } from '../../shared/brand/brandNames.js';

/**
 * Bouton de l'écran « Hors ligne » : nuage barré sans réseau, pastille du nombre d'envois en
 * attente (rouge si l'un d'eux a été refusé).
 */
export function OfflineCenterButton({
  pendingCount = 0,
  refusedCount = 0,
  networkMode = 'online',
  onOpen,
}) {
  const total = pendingCount + refusedCount;
  const offline = networkMode !== 'online';
  const label = [
    offline
      ? networkMode === 'unreachable'
        ? 'Réseau trop faible'
        : 'Hors ligne'
      : 'Hors ligne et envois',
    total > 0 ? `${total} envoi${total > 1 ? 's' : ''} en attente` : null,
  ]
    .filter(Boolean)
    .join(' — ');
  return (
    <button
      type="button"
      className={`lock-btn notif-bell offline-center-btn${offline || total > 0 ? ' has-unread' : ''}`}
      aria-label={label}
      title={label}
      onClick={onOpen}
    >
      {offline ? <IconOffline /> : <IconOutbox />}
      {total > 0 ? (
        <span className={`notif-badge${refusedCount > 0 ? ' is-refused' : ''}`}>
          {total > 99 ? '99+' : total}
        </span>
      ) : null}
    </button>
  );
}

/**
 * En-tête applicatif — extrait de `src/App.jsx` (audit §6.1, étape 1).
 *
 * Composant feuille purement piloté par props : logo, badge version,
 * pastille temps réel, centre de notifications, badge utilisateur,
 * menu Aperçu / connexion prof / déconnexion. Aucun état déplacé — les
 * handlers (changement de vue rôle, connexion prof, déconnexion…) restent
 * définis dans `App` et sont passés en callbacks.
 */
export function AppHeader({
  // PWA / installation
  isStandaloneMode,
  deferredInstallPrompt,
  onInstallClick,
  // Version & temps réel
  isTeacher,
  effectiveIsTeacher,
  appVersion,
  teacherSyncStatus,
  publicSettings,
  // Centre de notifications
  notificationRoleKey,
  notifications,
  notificationsUnreadCount,
  notificationPrefs,
  notificationMetrics,
  onNotificationTogglePref,
  onNotificationOpenAction,
  onNotificationMarkAsRead,
  onNotificationMarkAllRead,
  onNotificationRemove,
  onNotificationClearRead,
  onNotificationOpenPanel,
  onNotificationResetMetrics,
  // Badge utilisateur & profil
  currentUser,
  currentUserLabel,
  canOpenUserDialogs,
  canOpenTeacherStatsFromBadge,
  roleTerms,
  onOpenStats,
  onOpenTeacherStatsTab,
  onOpenProfile,
  // Menu Aperçu : bascule de vue rôle (prof / élève / natif)
  roleViewMode,
  canSwitchToStudentView,
  canSwitchToTeacherView,
  onRoleViewModeSelect,
  // Connexion professeur & déconnexion
  isTeacherAccount = false,
  onRequestPin,
  onLogout,
  // Aide contextuelle
  helpText,
  // Écran « Hors ligne » (envois en attente, sortie terrain, stockage)
  offlineCenter = null,
}) {
  // `App` rend le fournisseur de dialogues sous lui : la confirmation de déconnexion (actions
  // hors ligne non envoyées) est donc demandée d'ici et passée au gestionnaire.
  const { confirm } = useAppDialogs();
  return (
    <header className="app-header">
      <div className="logo">
        <img
          className="app-header-logo"
          src={withAppBase('/app-logo-n3.png')}
          alt=""
          width={28}
          height={28}
          decoding="async"
        />
        {/* `<h1>` et non `<span>` : chaque écran a désormais un titre de niveau 1,
            que `axe` réclamait sur les six vues élève (`page-has-heading-one`).
            Les styles sont neutralisés dans `.logo-title` — rendu inchangé. */}
        <h1 className="logo-title">{getBuildBrand().appName || 'Application'}</h1>
      </div>
      <div className="header-right">
        {!isStandaloneMode && deferredInstallPrompt && (
          <button
            type="button"
            className="lock-btn install-btn"
            aria-label="Installer l'application"
            title="Installer l'application"
            onClick={onInstallClick}
          >
            <IconDownload size={16} /> <span className="lock-label">Installer</span>
          </button>
        )}
        {isTeacher && (
          <span
            className="app-version-badge"
            title={`Version installée: ${appVersion != null ? appVersion : 'chargement…'}`}
            aria-label={`Version ${appVersion != null ? appVersion : 'en chargement'}`}
          >
            <span className="app-version-badge__version">
              v{appVersion != null ? appVersion : '…'}
            </span>
            <span className="app-version-badge__status">à jour</span>
          </span>
        )}
        {effectiveIsTeacher && (
          <span
            className="realtime-prof-wrap"
            title={resolveRealtimeTooltip(teacherSyncStatus, publicSettings)}
            aria-label={
              resolveRealtimeTooltip(teacherSyncStatus, publicSettings) || 'État du temps réel'
            }
            role="status"
          >
            <span className={`realtime-dot realtime-dot--${teacherSyncStatus}`} aria-hidden />
          </span>
        )}
        {offlineCenter ? <OfflineCenterButton {...offlineCenter} /> : null}
        <NotificationCenter
          roleKey={notificationRoleKey}
          unreadCount={notificationsUnreadCount}
          items={notifications}
          prefs={notificationPrefs}
          metrics={notificationMetrics}
          onTogglePref={onNotificationTogglePref}
          onOpenAction={onNotificationOpenAction}
          onMarkAsRead={onNotificationMarkAsRead}
          onMarkAllRead={onNotificationMarkAllRead}
          onRemove={onNotificationRemove}
          onClearRead={onNotificationClearRead}
          onOpenPanel={onNotificationOpenPanel}
          onResetMetrics={onNotificationResetMetrics}
          helpText={helpText('header.notifications')}
        />
        <Tooltip text={helpText('header.userBadge')}>
          <button
            type="button"
            className="user-badge"
            onClick={() => {
              if (canOpenUserDialogs) {
                onOpenStats();
                return;
              }
              if (canOpenTeacherStatsFromBadge) {
                onOpenTeacherStatsTab();
              }
            }}
            style={{
              cursor: canOpenUserDialogs || canOpenTeacherStatsFromBadge ? 'pointer' : 'default',
            }}
            aria-label={
              canOpenUserDialogs
                ? `${currentUserLabel} — voir mes statistiques`
                : canOpenTeacherStatsFromBadge
                  ? `${currentUserLabel} — ouvrir les statistiques ${roleTerms.studentPlural}`
                  : currentUserLabel
            }
          >
            <StudentAvatar student={currentUser} size={20} style={{ border: 'none' }} />
            <span className="user-badge-text">{currentUserLabel}</span>
          </button>
        </Tooltip>
        {canOpenUserDialogs && (
          <Tooltip text={helpText('header.profileEdit')}>
            <button className="lock-btn" aria-label="Modifier mon profil" onClick={onOpenProfile}>
              <IconEdit />
            </button>
          </Tooltip>
        )}
        {isTeacher && (
          <AppPreviewMenu
            roleViewMode={roleViewMode}
            canSwitchToStudentView={canSwitchToStudentView}
            canSwitchToTeacherView={canSwitchToTeacherView}
            onRoleViewModeSelect={onRoleViewModeSelect}
            roleTerms={roleTerms}
            helpText={helpText}
          />
        )}
        {/* Sert à passer d'une session élève à un compte enseignant : inutile, et refusé
            pour un prof de classe, quand un compte enseignant est déjà connecté. */}
        {!isTeacherAccount && (
          <Tooltip text={helpText('header.teacherLogin')}>
            <button
              className="lock-btn"
              aria-label="Connexion professeur"
              onClick={() => onRequestPin()}
            >
              <IconKey />
            </button>
          </Tooltip>
        )}
        <Tooltip text={helpText('header.logout')}>
          <button
            className="lock-btn"
            aria-label="Déconnexion"
            onClick={() => onLogout?.({ confirm })}
          >
            <IconLogout />
          </button>
        </Tooltip>
      </div>
    </header>
  );
}
