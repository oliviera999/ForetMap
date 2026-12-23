import { useState, useEffect, useRef, useId } from 'react';
import {
  api,
  AccountDeletedError,
  getAuthUserId,
  isLikelyNetworkTransportFailure,
} from '../../services/api';
import { compressImageWithPreset, isLikelyImageFile } from '../../shared/platform/image';
import { useDialogA11y } from '../../shared/platform/useDialogA11y';
import {
  armNativeFilePickerGuard,
  disarmNativeFilePickerGuard,
} from '../../shared/platform/overlayHistory';
import { formatDateTimeFr } from '../../shared/platform/datetime-fr';
import { readTaskLogCommentDraft, writeTaskLogCommentDraft } from '../../utils/taskLogDraft.js';
import {
  TASK_DONE_COMMENT_MAX,
  enqueueTaskDone,
  newTaskDoneClientUuid,
} from '../../utils/taskDoneQueue.js';
import { deleteOfflinePhoto, putOfflinePhoto } from '../../utils/offlinePhotoStore.js';
import { notifyOutboxChanged } from '../../services/offlineOutbox.js';
import { AuthedImage } from '../AuthedImage.jsx';
import { DialogShell } from '../../shared/components/DialogShell.jsx';
import { MarkdownTextarea } from '../../shared/richtext/MarkdownTextarea.jsx';
import { MarkdownContent } from '../MarkdownContent.jsx';
import { TimedToast } from '../../shared/components/TimedToast.jsx';
import { useAppDialogs } from '../../shared/components/AppDialogsProvider.jsx';
import { useSession } from '../../contexts/SessionContext.jsx';
import { usePublicSettings } from '../../contexts/PublicSettingsContext.jsx';
import { RewardAwardButton } from '../rewards/RewardAwardDialog.jsx';
import {
  IconCamera,
  IconCheck,
  IconClose,
  IconDelete,
  IconFolder,
  IconNotebook,
  IconReports,
} from '../../shared/icons.jsx';

/** Photo jointe sans réseau, que l'appareil n'a pas pu garder (stockage plein ou indisponible). */
export const TASK_DONE_OFFLINE_PHOTO_MESSAGE =
  'Pas de réseau : la photo ne peut pas être gardée sur l’appareil (stockage plein ou indisponible). Retire-la pour que ta tâche parte toute seule, ou réessaie quand le réseau revient.';

/**
 * Rapport « tâche faite ».
 * @param {boolean} [offlineAllowed] vrai si le serveur n'exigera rien de plus à l'arrivée
 *   (tutoriels liés déjà lus) : le marquage peut alors être gardé sans réseau
 * @param {(task: object) => void} [onQueued] le marquage a été mis en file (pas de réseau)
 */
function LogModal({
  task,
  student,
  onClose,
  onDone,
  onForceLogout,
  offlineAllowed = false,
  onQueued = null,
}) {
  // Pas d'entrée d'historique : même conflit popstate / caméra native que le formulaire tâche.
  const dialogRef = useDialogA11y(onClose, { historyBack: false });
  const commentFieldId = useId();
  const [comment, setComment] = useState(() => readTaskLogCommentDraft(task?.id));
  const [imageData, setImageData] = useState(null);
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const galleryInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  // Une clé par ouverture du rapport : un nouvel essai après une réponse perdue réutilise la
  // même, et le serveur ne publie pas le rapport deux fois (migration 299).
  const clientUuidRef = useRef(null);
  if (!clientUuidRef.current) clientUuidRef.current = newTaskDoneClientUuid();

  useEffect(() => {
    setComment(readTaskLogCommentDraft(task?.id));
  }, [task?.id]);

  useEffect(() => {
    const id = task?.id;
    if (id == null || id === '') return undefined;
    const t = setTimeout(() => writeTaskLogCommentDraft(id, comment), 200);
    return () => {
      clearTimeout(t);
      writeTaskLogCommentDraft(id, comment);
    };
  }, [comment, task?.id]);

  const handleFile = async (e) => {
    disarmNativeFilePickerGuard();
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isLikelyImageFile(file)) {
      setErr('Format image invalide (image requise)');
      return;
    }
    setErr('');
    try {
      const compressed = await compressImageWithPreset(file, 'taskForm');
      setImageData(compressed);
      setPreview(compressed);
    } catch (errImg) {
      setErr(errImg?.message || 'Image invalide');
    }
  };

  /**
   * Sans réseau : garde le marquage (son commentaire, et sa photo dans IndexedDB) sur
   * l'appareil, s'il peut l'être.
   * @returns {Promise<'queued'|'photo_refused'|null>} `queued` : en file, la modale peut se
   *   fermer ; `photo_refused` : la photo n'a pas pu être gardée (message déjà affiché)
   */
  const keepOffline = async () => {
    const userId = getAuthUserId();
    if (!offlineAllowed || !userId || String(comment || '').length > TASK_DONE_COMMENT_MAX) {
      return null;
    }
    if (imageData) {
      const photoKept = await putOfflinePhoto(clientUuidRef.current, {
        userId,
        dataUrl: imageData,
        kind: 'task_done',
      });
      if (!photoKept) {
        setErr(TASK_DONE_OFFLINE_PHOTO_MESSAGE);
        return 'photo_refused';
      }
    }
    const kept = enqueueTaskDone({
      user_id: userId,
      task_id: String(task.id),
      task_title: task.title || '',
      client_uuid: clientUuidRef.current,
      comment: comment || '',
      student_id: student?.id != null ? String(student.id) : '',
      first_name: student?.first_name || '',
      last_name: student?.last_name || '',
      has_photo: !!imageData,
    });
    if (!kept) {
      if (imageData) await deleteOfflinePhoto(clientUuidRef.current);
      return null;
    }
    writeTaskLogCommentDraft(task.id, '');
    notifyOutboxChanged({ reason: 'queued', kind: 'task_done' });
    onQueued?.(task);
    onClose();
    return 'queued';
  };

  const submit = async () => {
    setSaving(true);
    setErr('');
    try {
      const response = await api(`/api/tasks/${task.id}/done`, 'POST', {
        comment,
        imageData,
        firstName: student.first_name,
        lastName: student.last_name,
        studentId: student.id,
        client_uuid: clientUuidRef.current,
      });
      writeTaskLogCommentDraft(task.id, '');
      await onDone?.(response);
      onClose();
    } catch (e) {
      if (e instanceof AccountDeletedError) {
        onForceLogout?.();
        return;
      }
      if (isLikelyNetworkTransportFailure(e)) {
        const outcome = await keepOffline();
        if (outcome === 'queued') return;
        if (outcome === 'photo_refused') {
          setSaving(false);
          return;
        }
      }
      const missing = e?.body?.missing_tutorials;
      if (Array.isArray(missing) && missing.length > 0) {
        const titles = missing.map((m) => m.title).filter(Boolean);
        setErr(
          titles.length
            ? `${e.message || 'Tutoriels requis'} : ${titles.map((t) => `« ${t} »`).join(', ')}.`
            : e.message,
        );
      } else {
        setErr(e.message);
      }
      setSaving(false);
    }
  };

  return (
    <DialogShell
      open
      onClose={onClose}
      overlayClassName="modal-overlay"
      dialogClassName="log-modal fade-in"
      ariaLabel="Rapport de tâche"
      closeOnOverlay
      dialogRef={dialogRef}
    >
      <button className="modal-close" aria-label="Fermer la fenêtre" onClick={onClose}>
        <IconClose size={16} />
      </button>
      <h3>
        <IconReports size={18} /> Rapport de tâche
      </h3>
      <p style={{ fontSize: 'var(--text-sm)', color: '#777', marginBottom: 16 }}>
        <strong>{task.title}</strong> — commentaire et photo facultatifs : tu peux marquer la tâche
        terminée tout de suite.
      </p>
      {err && (
        <p
          role="alert"
          style={{ color: 'var(--ink-alert)', fontSize: 'var(--text-sm)', marginBottom: 8 }}
        >
          {err}
        </p>
      )}

      <div className="field">
        <label htmlFor={commentFieldId}>Commentaire (optionnel)</label>
        <MarkdownTextarea
          id={commentFieldId}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={3}
          placeholder="Comment ça s'est passé ? Des observations sur l'être vivant ?"
        />
      </div>

      <div className="field">
        <label>Photo (optionnel)</label>
        {!preview ? (
          <div
            className="img-upload-area img-upload-area--split"
            role="group"
            aria-label="Photo du rapport : galerie ou appareil photo"
          >
            <div style={{ marginBottom: 6 }}>
              <IconCamera size={28} />
            </div>
            <div
              style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-faint)', marginBottom: 10 }}
            >
              Galerie ou appareil photo
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  if (galleryInputRef.current) galleryInputRef.current.value = '';
                  armNativeFilePickerGuard();
                  galleryInputRef.current?.click();
                }}
              >
                <IconFolder size={14} /> Choisir une photo
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  if (cameraInputRef.current) cameraInputRef.current.value = '';
                  armNativeFilePickerGuard();
                  cameraInputRef.current?.click();
                }}
              >
                <IconCamera size={14} /> Prendre une photo
              </button>
            </div>
            <input ref={galleryInputRef} type="file" accept="image/*" onChange={handleFile} />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFile}
            />
          </div>
        ) : (
          <div className="img-preview-wrap">
            <img src={preview} className="img-preview" alt="Aperçu de la pièce jointe" />
            <button
              className="img-remove"
              aria-label="Retirer la photo"
              onClick={() => {
                setImageData(null);
                setPreview(null);
              }}
            >
              <IconClose size={16} />
            </button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
        <button className="btn btn-primary" style={{ flex: 1 }} onClick={submit} disabled={saving}>
          {saving ? (
            'Envoi…'
          ) : (
            <>
              <IconCheck size={15} /> Marquer comme terminée
            </>
          )}
        </button>
        <button className="btn btn-ghost" onClick={onClose}>
          Annuler
        </button>
      </div>
    </DialogShell>
  );
}

function TaskLogsViewer({ task, onClose }) {
  const { confirm } = useAppDialogs();
  const { hasPermission } = useSession();
  const publicSettings = usePublicSettings();
  // « Décerner un badge » à l'auteur d'un compte rendu (permission, module allumé).
  const canAwardRewards =
    publicSettings?.modules?.rewards_enabled !== false &&
    typeof hasPermission === 'function' &&
    !!hasPermission('rewards.award');
  const dialogRef = useDialogA11y(onClose);
  const [logs, setLogs] = useState([]);
  const [toast, setToast] = useState(null);

  const loadLogs = () => {
    api(`/api/tasks/${task.id}/logs`)
      .then((data) => setLogs(Array.isArray(data) ? data : []))
      .catch((err) => {
        console.error('[ForetMap] logs tâche', err);
        setLogs([]);
      });
  };

  useEffect(() => {
    let cancelled = false;
    api(`/api/tasks/${task.id}/logs`)
      .then((data) => {
        if (cancelled) return;
        setLogs(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('[ForetMap] logs tâche', err);
        setLogs([]);
      });
    return () => {
      cancelled = true;
    };
  }, [task.id]);

  const deleteLog = async (logId) => {
    try {
      await api(`/api/tasks/${task.id}/logs/${logId}`, 'DELETE');
      setToast('Rapport retiré — c’est noté.');
      loadLogs();
    } catch (e) {
      setToast('Oups : ' + e.message);
    }
  };

  return (
    <DialogShell
      open
      onClose={onClose}
      overlayClassName="modal-overlay"
      dialogClassName="log-modal fade-in"
      ariaLabel={`Rapports de la tâche ${task.title}`}
      closeOnOverlay
      dialogRef={dialogRef}
    >
      {toast && <TimedToast msg={toast} onDone={() => setToast(null)} />}
      <button className="modal-close" aria-label="Fermer la fenêtre" onClick={onClose}>
        <IconClose size={16} />
      </button>
      <h3>
        <IconReports size={18} /> Rapports — {task.title}
      </h3>
      {logs.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">
            <IconNotebook size={28} />
          </div>
          <p>Pas encore de retour sur cette mission — à toi d’ouvrir le bal !</p>
        </div>
      ) : (
        logs.map((l) => (
          <div key={l.id} className="log-entry fade-in">
            <div className="log-entry-header">
              <span className="log-entry-author">
                {l.student_first_name} {l.student_last_name}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>{formatDateTimeFr(l.created_at)}</span>
                <RewardAwardButton
                  studentId={l.student_id}
                  studentName={[l.student_first_name, l.student_last_name]
                    .filter(Boolean)
                    .join(' ')}
                  enabled={canAwardRewards}
                />
                <button
                  className="btn btn-danger btn-sm"
                  style={{ padding: '4px 8px', minHeight: 'auto', fontSize: 'var(--text-xs)' }}
                  onClick={async () => {
                    if (await confirm({ message: 'Supprimer ce rapport ?', danger: true })) {
                      deleteLog(l.id);
                    }
                  }}
                  aria-label="Supprimer ce rapport"
                  title="Supprimer ce rapport"
                >
                  <IconDelete size={15} />
                </button>
              </div>
            </div>
            {l.comment && <MarkdownContent className="log-comment">{l.comment}</MarkdownContent>}
            {l.image_url && (
              <AuthedImage
                src={l.image_url}
                className="log-image"
                alt={`Photo du rapport de ${[l.student_first_name, l.student_last_name]
                  .filter(Boolean)
                  .join(' ')}`.trim()}
                loading="lazy"
              />
            )}
          </div>
        ))
      )}
    </DialogShell>
  );
}

export { LogModal, TaskLogsViewer };
