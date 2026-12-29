import '../styles/gl-charte.css';
import { DialogShell } from '../../shared/components/DialogShell.jsx';
import { GLInstallInvite } from './GLInstallInvite.jsx';
import { GLProfileEditor } from './GLProfileEditor.jsx';
import { GLButton } from './ui/GLButton.jsx';

export function GLProfileModal({
  open,
  onClose,
  auth,
  profile,
  config,
  onSessionUpdated,
  onReloadProfile,
  onOpenStats = null,
  installPromptRef = null,
  staff = false,
}) {
  return (
    <DialogShell
      open={open}
      onClose={onClose}
      overlayClassName="fm-modal-overlay"
      dialogClassName="fm-modal-panel gl-profile-modal-body animate-pop"
      ariaLabel="Mon profil GL"
    >
      <div className="gl-profile-modal-head">
        <h2>Mon profil</h2>
        <div className="gl-profile-modal-actions">
          {typeof onOpenStats === 'function' ? (
            <GLButton type="button" variant="secondary" onClick={onOpenStats}>
              Ma bourse et mes progrès
            </GLButton>
          ) : null}
          <GLButton type="button" variant="secondary" onClick={onClose}>
            Fermer
          </GLButton>
        </div>
      </div>
      <GLProfileEditor
        auth={auth}
        profile={profile}
        config={config}
        onSessionUpdated={onSessionUpdated}
        onReloadProfile={onReloadProfile}
      />
      {installPromptRef ? (
        <GLInstallInvite installPromptRef={installPromptRef} staff={staff} permanente />
      ) : null}
    </DialogShell>
  );
}
