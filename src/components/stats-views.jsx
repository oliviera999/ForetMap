import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useLatestRequest } from '../shared/hooks/useLatestRequest.js';
import { api } from '../services/api';
import { downloadApiFile } from '../utils/downloadApiFile.js';
import { personalDataExportFilename } from '../shared/personalDataExport.js';
import { statusBadge } from '../utils/badges';
import { getDefaultAvatarUrl, getStudentAvatarUrl } from '../utils/avatar';
import { getRoleTerms } from '../utils/n3-terminology';
import { StudentAvatar } from './student-avatar';
import { DefaultAvatarCredit } from './DefaultAvatarCredit.jsx';
import { estimateDataUrlBytes } from '../shared/platform/dataUrlBytes.js';
import { compressImageWithPreset } from '../shared/platform/image';
import { MarkdownTextarea } from '../shared/richtext/MarkdownTextarea.jsx';
import { TotpProfileSection } from './auth/TotpProfileSection.jsx';
import {
  deriveProfileTypeLabel,
  profileUpdateEndpoint,
  buildVisitMascotOptions,
  validateProfileEditorFields,
  validatePasswordChangeFields,
  buildProfilePatchPayload,
  isTeacherLikeAccount,
  isProfileEmailChange,
  TEACHER_PASSWORD_MIN_LENGTH,
} from '../utils/studentProfileFields.js';

function profileFieldsOf(user) {
  return {
    pseudo: user?.pseudo ?? null,
    email: user?.email ?? null,
    description: user?.description ?? null,
    visit_mascot_catalog_id: user?.visit_mascot_catalog_id ?? null,
    biodiv_pedago_level: user?.biodiv_pedago_level ?? null,
    pedago_content_level: user?.pedago_content_level ?? null,
  };
}
import { useHelp } from '../hooks/useHelp';
import { useVisitMascotRegistry } from '../hooks/useVisitMascotCatalogExtras.js';
import { HelpPanel } from './HelpPanel';
import { resolveHelpPanelSection } from '../utils/helpResolve';
import { usePublicSettings } from '../contexts/PublicSettingsContext.jsx';
import { useBiodivPedago } from '../contexts/BiodivPedagoContext.jsx';
import { STAFF_CONTENT_LEVEL_OPTIONS, staffContentLevelLabel } from '../utils/staffContentLevel.js';
import { StatCard, StatsSummaryGrid } from '../shared/components/StatsSummaryGrid.jsx';
import { TimedToast } from '../shared/components/TimedToast.jsx';
import { TeacherObservationsPanel } from './stats/TeacherObservationsPanel.jsx';
import { TeacherLeaderboard } from './stats/TeacherLeaderboard.jsx';
import { RewardsShowcase } from './rewards/RewardsShowcase.jsx';
import { MyRewardsPanel } from './rewards/MyRewardsPanel.jsx';
import { applyPresenceUpdateToRows } from '../shared/presenceListPatch.js';
import { deriveStudentProgressionView } from '../utils/studentStatsProgression.js';
import { useSession } from '../contexts/SessionContext.jsx';
import {
  IconBiodiv,
  IconCamera,
  IconCheck,
  IconFolder,
  IconGlossary,
  IconHourglass,
  IconLeaf,
  IconMarker,
  IconQuiz,
  IconReports,
  IconStats,
  IconTelescope,
  IconUser,
  IconWarning,
} from '../shared/icons.jsx';
import { getPseudoExample } from '../shared/brand/pseudoExample.js';

/**
 * « Mes badges » dans « Mes statistiques » : consultation (aucune célébration ici — elle a
 * lieu à l'arrivée dans l'application et dans l'onglet Séances). Module « Récompenses » éteint
 * ou route indisponible : le bloc n'apparaît pas.
 */
function StatsRewardsBlock() {
  const publicSettings = usePublicSettings();
  const enabled = publicSettings?.modules?.rewards_enabled !== false;
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!enabled) {
      setData(null);
      return undefined;
    }
    let cancelled = false;
    api('/api/rewards/me')
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  if (!enabled || !data) return null;
  return (
    <div className="stats-rewards" data-testid="stats-rewards">
      <MyRewardsPanel data={data} readOnly headingLevel={3} testId="stats-rewards-panel" />
    </div>
  );
}

function StudentStats({ student }) {
  const { isN3Affiliated = false } = useSession();
  const roleTerms = getRoleTerms(isN3Affiliated);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    api(`/api/stats/me/${student.id}`)
      .then(setData)
      .catch((err) => {
        console.error('[ForetMap] stats n3beur', err);
        setError(err?.message || 'Impossible de charger tes stats pour l’instant.');
      });
  }, [student.id]);

  if (!data) {
    return error ? (
      <div className="empty" style={{ minHeight: '40vh' }}>
        <div className="empty-icon">
          <IconWarning size={28} />
        </div>
        <p>{error}</p>
      </div>
    ) : (
      <div className="loader" style={{ height: '60vh' }}>
        <div className="loader-leaf">
          <IconLeaf size={48} />
        </div>
        <p>Chargement…</p>
      </div>
    );
  }

  const { stats, assignments } = data;
  // Un compte hors groupe n3 (visiteur, personnel, encadrant) n'a ni palier n3beur ni tâches :
  // le serveur ne renvoie alors ni `progression` ni `assignments`, et sa fiche se limite au
  // volet biodiversité & tutoriels (docs/reference/foretmap/stats-forum-et-suivi.md).
  const isN3beur = data?.is_n3beur !== false;
  const {
    ranks: RANKS,
    autoProgressionEnabled,
    taskTier,
    taskTierIndex,
    actualTier,
    nextRank,
    progressPct,
    profileAheadOfTasks,
    profileBehindOfTasks,
    showTaskObjective,
    tasksRemaining,
  } = deriveStudentProgressionView(data?.progression, stats.done);

  return (
    <div className="fade-in">
      <div className="stats-title-row">
        <div className="stats-title-left">
          <StudentAvatar student={data} size={34} />
          <h2 className="section-title" style={{ marginBottom: 0 }}>
            <IconStats size={20} /> Mes statistiques
          </h2>
        </div>
        {isN3beur && (
          <span
            style={{
              background: 'var(--parchment)',
              borderRadius: 20,
              padding: '4px 12px',
              fontSize: 'var(--text-sm)',
              fontWeight: 'var(--fw-semibold)',
              color: 'var(--soil)',
            }}
            title="Palier n3beur actuel"
          >
            Profil actuel : {actualTier.icon} {actualTier.label}
          </span>
        )}
      </div>
      <p className="section-sub">
        Salut {data.first_name} ! Voici ton bilan terrain — merci pour ce que tu fais pousser.
      </p>
      {data.pseudo && (
        <p className="section-sub" style={{ marginTop: 0 }}>
          Pseudo public : @{data.pseudo}
        </p>
      )}
      {data.description && (
        <p className="section-sub" style={{ marginTop: 0 }}>
          {data.description}
        </p>
      )}
      {isN3beur && !autoProgressionEnabled && (
        <p
          className="section-sub"
          style={{
            marginTop: 10,
            padding: '10px 12px',
            background: '#fef9c3',
            borderRadius: 10,
            color: '#713f12',
            fontSize: 'var(--text-sm)',
            lineHeight: 'var(--lh-normal)',
          }}
        >
          La montée de palier auto est coupée : ton badge affiché suit un réglage manuel. La barre
          ci-dessous reste un repère (objectifs de tâches validées).
        </p>
      )}

      {isN3beur && profileAheadOfTasks && (
        <p
          className="section-sub"
          style={{ marginTop: 8, fontSize: 'var(--text-sm)', color: 'var(--ink-soft)' }}
        >
          Objectif tâches validées : {taskTier.icon} {taskTier.label} (ton profil attribué est plus
          avancé).
        </p>
      )}
      {isN3beur && profileBehindOfTasks && (
        <p
          className="section-sub"
          style={{ marginTop: 8, fontSize: 'var(--text-sm)', color: 'var(--ink-soft)' }}
        >
          Objectif tâches validées : {taskTier.icon} {taskTier.label} — ton profil sera mis à jour
          automatiquement.
        </p>
      )}
      {isN3beur && (
        <>
          <div className="rank-progress">
            <div
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}
            >
              <span
                style={{
                  fontSize: 'var(--text-sm)',
                  fontWeight: 'var(--fw-semibold)',
                  color: 'var(--forest)',
                }}
              >
                {showTaskObjective ? 'Objectif (tâches validées)' : 'Progression'} : {taskTier.icon}{' '}
                {taskTier.label}
              </span>
              {nextRank && (
                <span style={{ fontSize: 'var(--text-xs)', color: '#aaa' }}>
                  Prochain palier : {nextRank.icon} {nextRank.label} ({tasksRemaining} tâche
                  {tasksRemaining > 1 ? 's' : ''} restante{tasksRemaining > 1 ? 's' : ''})
                </span>
              )}
              {!nextRank && (
                <span
                  style={{
                    fontSize: 'var(--text-xs)',
                    color: taskTier.color,
                    fontWeight: 'var(--fw-semibold)',
                  }}
                >
                  Palier maximum atteint (tâches validées) !
                </span>
              )}
            </div>
            <div className="rank-bar-bg">
              <div className="rank-bar-fill" style={{ width: `${progressPct}%` }} />
            </div>
            <div className="rank-steps">
              {RANKS.map((r, i) => (
                <span
                  key={`${r.roleSlug || r.label}-${r.min}`}
                  className={taskTierIndex >= 0 && i <= taskTierIndex ? 'current' : ''}
                  title={r.label}
                >
                  {r.icon}
                </span>
              ))}
            </div>
          </div>

          <StatsSummaryGrid>
            <StatCard
              icon={<IconCheck size={20} />}
              value={stats.done}
              label="Tâches validées"
              highlight
            />
            <StatCard icon={<IconHourglass size={20} />} value={stats.pending} label="En cours" />
            <StatCard
              icon={<IconReports size={20} />}
              value={stats.submitted}
              label={`En attente ${roleTerms.teacherShort}`}
            />
            <StatCard icon={<IconBiodiv size={20} />} value={stats.total} label="Total prises" />
          </StatsSummaryGrid>
        </>
      )}

      <h3
        style={{
          fontFamily: 'Playfair Display,serif',
          fontSize: 'var(--text-md)',
          margin: '20px 0 10px',
          color: 'var(--forest)',
        }}
      >
        Biodiversité & tutoriels
      </h3>
      <StatsSummaryGrid>
        <StatCard
          icon={<IconLeaf size={20} />}
          value={Number(stats.plant_species_observed ?? 0).toLocaleString('fr-FR')}
          label="Espèces observées (fiches)"
        />
        <StatCard
          icon={<IconTelescope size={20} />}
          value={Number(stats.plant_observation_events ?? 0).toLocaleString('fr-FR')}
          label="Observations fiches plantes"
        />
        <StatCard
          icon={<IconGlossary size={20} />}
          value={Number(stats.tutorials_read ?? 0).toLocaleString('fr-FR')}
          label="Tutoriels lus"
        />
      </StatsSummaryGrid>

      <StatsRewardsBlock />

      {isN3beur && (
        <>
          <h3
            style={{
              fontFamily: 'Playfair Display,serif',
              fontSize: 'var(--text-md)',
              marginBottom: 12,
              color: 'var(--forest)',
            }}
          >
            Activité récente
          </h3>
          <div className="activity-list">
            {assignments.length === 0 ? (
              <div className="empty">
                <div className="empty-icon">
                  <IconLeaf size={28} />
                </div>
                <p>Aucune tâche prise pour l'instant</p>
              </div>
            ) : (
              assignments.slice(0, 10).map((a, i) => (
                <div
                  key={
                    a?.id != null
                      ? String(a.id)
                      : `activity-${a?.task_id ?? 'x'}-${a?.assigned_at ?? i}-${i}`
                  }
                  className="activity-item"
                >
                  <div className={`activity-dot ${a.status}`} />
                  <div className="activity-info">
                    <div className="activity-title">{a.title}</div>
                    <div className="activity-meta">
                      {a.zone_name && (
                        <>
                          <IconMarker size={12} /> {a.zone_name} ·{' '}
                        </>
                      )}
                      {new Date(a.assigned_at).toLocaleDateString('fr-FR', {
                        day: '2-digit',
                        month: 'short',
                      })}
                    </div>
                  </div>
                  {statusBadge(a.status)}
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}

function StudentProfileEditor({ student, onUpdated, onClose }) {
  const { isN3Affiliated = false } = useSession();
  const roleTerms = getRoleTerms(isN3Affiliated);
  const fallbackDisplayName = String(
    student?.display_name || student?.displayName || student?.email || 'Utilisateur',
  ).trim();
  const displayFirstName = String(student?.first_name || '').trim() || fallbackDisplayName;
  const displayLastName = String(student?.last_name || '').trim();
  const profileType = deriveProfileTypeLabel(student, roleTerms);

  const [pseudo, setPseudo] = useState(student?.pseudo || '');
  const [email, setEmail] = useState(student?.email || '');
  const [description, setDescription] = useState(student?.description || '');
  const [visitMascotCatalogId, setVisitMascotCatalogId] = useState(
    student?.visit_mascot_catalog_id || '',
  );
  const [biodivPedagoLevel, setBiodivPedagoLevel] = useState(student?.biodiv_pedago_level || '');
  // Niveau de contenu d'un compte non élève (demande du 22/11/2026) : '' = niveau des groupes.
  const [pedagoContentLevel, setPedagoContentLevel] = useState(student?.pedago_content_level || '');
  const [contentLevelResetting, setContentLevelResetting] = useState(false);
  const initialFieldsRef = useRef(profileFieldsOf(student));
  const isTeacherProfile = isTeacherLikeAccount(student);
  const { staffDefaultLearner } = useBiodivPedago();
  const staffDefaultLevelLabel = staffContentLevelLabel(staffDefaultLearner);
  // Registre des mascottes proposées : le profil propose exactement les mêmes que le plan.
  const { extras: visitMascotPackExtras, offeredIds: visitMascotOfferedIds } =
    useVisitMascotRegistry();
  // « Proposée aux visiteurs » se règle sur la mascotte elle-même (publication au studio), plus
  // par une liste blanche de réglages — mais la restriction reste à appliquer : c'est le registre
  // qui la porte. `null` (registre pas encore lu) = aucune restriction, le temps de la réponse.
  const visitMascotOptions = useMemo(
    () => buildVisitMascotOptions(visitMascotOfferedIds, visitMascotPackExtras),
    [visitMascotOfferedIds, visitMascotPackExtras],
  );
  const [avatarPreview, setAvatarPreview] = useState(getStudentAvatarUrl(student));
  const [avatarData, setAvatarData] = useState(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  // Mot de passe actuel exigé par le serveur pour changer d'adresse e-mail (AC3).
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');
  const emailChanged = isProfileEmailChange(initialFieldsRef.current.email, email);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordErr, setPasswordErr] = useState('');
  const [passwordOk, setPasswordOk] = useState('');
  const [exportLoading, setExportLoading] = useState(false);
  const [exportErr, setExportErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [avatarProcessing, setAvatarProcessing] = useState(false);
  const [err, setErr] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const galleryInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  const onAvatarSelected = async (file) => {
    if (!file) return;
    if (!String(file.type || '').startsWith('image/')) {
      setErr('Format image invalide (image requise)');
      return;
    }
    setErr('');
    setAvatarProcessing(true);
    try {
      // Uniformise les uploads (galerie/caméra) et limite la taille.
      const compressed = await compressImageWithPreset(file, 'taskForm');
      if (estimateDataUrlBytes(compressed) > 2 * 1024 * 1024) {
        setErr('Image trop lourde après compression (max 2 Mo)');
        return;
      }
      setAvatarData(compressed);
      setAvatarPreview(compressed);
      setRemoveAvatar(false);
    } catch (e) {
      setErr(e?.message || 'Image invalide');
    } finally {
      setAvatarProcessing(false);
    }
  };

  const save = async () => {
    setErr('');
    setOkMsg('');
    const validationError = validateProfileEditorFields({
      pseudo,
      email,
      description,
    });
    if (validationError) return setErr(validationError);

    const payload = buildProfilePatchPayload(initialFieldsRef.current, {
      pseudo,
      email,
      description,
      visit_mascot_catalog_id: visitMascotCatalogId,
      biodiv_pedago_level: biodivPedagoLevel,
      // Seul un compte non élève règle ce niveau (le serveur refuse un élève, 403).
      ...(isTeacherProfile ? { pedago_content_level: pedagoContentLevel } : {}),
    });
    if (avatarData) payload.avatarData = avatarData;
    if (removeAvatar) payload.removeAvatar = true;
    if (Object.keys(payload).length === 0) {
      setOkMsg('Aucune modification à enregistrer');
      return;
    }
    if ('email' in payload && emailChanged) {
      if (!emailCurrentPassword) {
        return setErr('Mot de passe actuel requis pour changer d’adresse e-mail');
      }
      payload.currentPassword = emailCurrentPassword;
    }

    setLoading(true);
    try {
      const updated = await api(profileUpdateEndpoint(student), 'PATCH', payload);
      onUpdated(updated);
      initialFieldsRef.current = profileFieldsOf(updated);
      setPseudo(updated?.pseudo || '');
      setEmail(updated?.email || '');
      setDescription(updated?.description || '');
      setVisitMascotCatalogId(updated?.visit_mascot_catalog_id || '');
      setBiodivPedagoLevel(updated?.biodiv_pedago_level || '');
      setPedagoContentLevel(updated?.pedago_content_level || '');
      setAvatarData(null);
      setRemoveAvatar(false);
      setEmailCurrentPassword('');
      setAvatarPreview(getStudentAvatarUrl(updated));
      setOkMsg('Profil mis à jour');
    } catch (e) {
      setErr(e.message || 'Impossible de mettre à jour le profil');
    }
    setLoading(false);
  };

  /**
   * « Revenir au niveau de mes groupes » : efface tout de suite le choix enregistré (NULL en
   * base) ; le niveau redevient calculé (groupes, sinon cycle 3) et suit les changements de
   * groupe. Les autres champs du formulaire ne sont pas envoyés.
   */
  const resetContentLevel = async () => {
    setErr('');
    setOkMsg('');
    setContentLevelResetting(true);
    try {
      const updated = await api(profileUpdateEndpoint(student), 'PATCH', {
        pedago_content_level: null,
      });
      onUpdated(updated);
      initialFieldsRef.current = {
        ...initialFieldsRef.current,
        pedago_content_level: updated?.pedago_content_level ?? null,
      };
      setPedagoContentLevel(updated?.pedago_content_level || '');
      setOkMsg('Niveau de contenu : retour au niveau de tes groupes');
    } catch (e) {
      setErr(e.message || 'Impossible de revenir au niveau de tes groupes');
    }
    setContentLevelResetting(false);
  };

  /**
   * Changement de mot de passe authentifié (`POST /api/auth/me/password`) : la réponse porte
   * un jeton neuf (les autres sessions sont révoquées), remis à la session via `onUpdated`.
   */
  const changePassword = async () => {
    setPasswordErr('');
    setPasswordOk('');
    const validationError = validatePasswordChangeFields({ newPassword, confirmPassword });
    if (validationError) return setPasswordErr(validationError);
    setPasswordLoading(true);
    try {
      const res = await api('/api/auth/me/password', 'POST', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      // Compte sans mot de passe (Google) : rien n'est changé, un lien de définition part vers
      // l'adresse du compte (A3, audit du 19/11/2026). La session reste telle quelle.
      if (res?.linkSent) {
        setPasswordOk(
          res.message || 'Un lien pour définir ton mot de passe t’a été envoyé par e-mail.',
        );
      } else {
        onUpdated({ authToken: res?.authToken, auth: res?.auth, passwordMustReset: false });
        setPasswordOk('Mot de passe changé');
      }
    } catch (e) {
      setPasswordErr(e.message || 'Impossible de changer le mot de passe');
    }
    setPasswordLoading(false);
  };

  const exportMyData = async () => {
    setExportErr('');
    setExportLoading(true);
    try {
      await downloadApiFile('/api/auth/me/export', personalDataExportFilename('mes-donnees'));
    } catch (e) {
      setExportErr(e.message || 'Export impossible');
    }
    setExportLoading(false);
  };

  return (
    <div className="fade-in">
      <h2 className="section-title">
        <IconUser size={20} /> Mon profil
      </h2>
      {student?.passwordMustReset && (
        <div className="auth-error">
          <IconWarning size={14} /> Ton mot de passe est provisoire : choisis-en un nouveau
          ci-dessous.
        </div>
      )}
      <p className="section-sub">
        Modifie ton pseudo, ton mail et ta description. Ton mail reste privé.
      </p>

      <div className="field">
        <label>Photo de profil</label>
        <div className="profile-avatar-row">
          {avatarPreview ? (
            <img
              src={avatarPreview}
              alt="Aperçu avatar"
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                objectFit: 'cover',
                border: '1px solid #ddd',
              }}
            />
          ) : (
            <StudentAvatar student={student} size={52} style={{ border: '1px solid #ddd' }} />
          )}
          <div className="profile-avatar-help">
            Par défaut, l&apos;avatar est dessiné par l&apos;application elle-même, sans passer par
            un service extérieur. Tu peux aussi prendre une photo directement.{' '}
            <DefaultAvatarCredit compact />
          </div>
        </div>
        <div className="profile-avatar-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              if (galleryInputRef.current) galleryInputRef.current.value = '';
              galleryInputRef.current?.click();
            }}
            disabled={loading || avatarProcessing}
          >
            <IconFolder size={14} /> Choisir une photo
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              if (cameraInputRef.current) cameraInputRef.current.value = '';
              cameraInputRef.current?.click();
            }}
            disabled={loading || avatarProcessing}
          >
            <IconCamera size={14} /> Prendre une photo
          </button>
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => onAvatarSelected(e.target.files?.[0])}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={(e) => onAvatarSelected(e.target.files?.[0])}
          />
        </div>
        <div className="profile-avatar-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setAvatarData(null);
              setRemoveAvatar(true);
              setAvatarPreview(getDefaultAvatarUrl(student));
              setErr('');
            }}
            disabled={loading || avatarProcessing}
          >
            Utiliser l&apos;avatar par défaut
          </button>
        </div>
        {avatarProcessing && (
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-base)', marginTop: 6 }}>
            Traitement de la photo en cours…
          </div>
        )}
      </div>

      <div className="field">
        <label>Nom complet</label>
        <input value={`${displayFirstName} ${displayLastName}`.trim()} disabled />
      </div>
      <div className="field">
        <label>Type de profil</label>
        <input value={profileType} disabled />
      </div>
      <div className="field">
        <label>Pseudo</label>
        <input
          value={pseudo}
          onChange={(e) => setPseudo(e.target.value)}
          placeholder={getPseudoExample()}
        />
      </div>
      <div className="field">
        <label>Mail</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="moi@exemple.com"
        />
      </div>
      {emailChanged && (
        <div className="field" data-testid="profile-email-current-password">
          <label htmlFor="profile-email-current-password">
            Mot de passe actuel (requis pour changer de mail)
          </label>
          <input
            id="profile-email-current-password"
            type="password"
            value={emailCurrentPassword}
            onChange={(e) => setEmailCurrentPassword(e.target.value)}
            autoComplete="current-password"
          />
          <small style={{ display: 'block', opacity: 0.75, marginTop: 4 }}>
            Tes autres appareils seront déconnectés et ton ancienne adresse sera prévenue.
          </small>
        </div>
      )}
      <div className="field">
        <label>Mascotte préférée (visite)</label>
        <select
          value={visitMascotCatalogId}
          onChange={(e) => setVisitMascotCatalogId(e.target.value)}
        >
          <option value="">Défaut global du site</option>
          {visitMascotOptions.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>
      {isTeacherProfile ? (
        <div className="field" data-testid="profile-pedago-content-level">
          <label htmlFor="profile-pedago-content-level-select">Niveau de contenu</label>
          <select
            id="profile-pedago-content-level-select"
            value={pedagoContentLevel}
            onChange={(e) => setPedagoContentLevel(e.target.value)}
          >
            <option value="">
              {staffDefaultLevelLabel
                ? `Niveau de mes groupes (${staffDefaultLevelLabel})`
                : 'Niveau de mes groupes'}
            </option>
            {STAFF_CONTENT_LEVEL_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <small className="profile-content-level__hint">
            Règle les fiches, le vocabulaire du glossaire, les quiz, les questions de validation et
            le réseau trophique que tu consultes, comme pour un élève de ce niveau. Tes droits et
            les écrans de gestion ne changent pas. Sans choix : le niveau le plus haut de tes
            groupes, sinon le cycle 3. « Complet (vue gestion) » montre tout. Le menu Aperçu simule
            un autre niveau le temps de la session.
          </small>
          {initialFieldsRef.current.pedago_content_level ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm profile-content-level__reset"
              onClick={resetContentLevel}
              disabled={contentLevelResetting || loading}
              data-testid="profile-pedago-content-level-reset"
            >
              {contentLevelResetting ? 'Retour…' : 'Revenir au niveau de mes groupes'}
            </button>
          ) : null}
        </div>
      ) : (
        <div className="field" data-testid="profile-biodiv-pedago-level">
          <label>Niveau d’affichage biodiversité</label>
          <select value={biodivPedagoLevel} onChange={(e) => setBiodivPedagoLevel(e.target.value)}>
            <option value="">— Hériter (carte / groupe / établissement) —</option>
            <option value="college">Collège (plus simple)</option>
            <option value="lycee">Lycée</option>
            <option value="universite">Université</option>
          </select>
          <small style={{ display: 'block', opacity: 0.75, marginTop: 4 }}>
            Par défaut, cette préférence ne peut que simplifier l’affichage. Un administrateur peut
            autoriser à relever le niveau dans les paramètres du site.
          </small>
        </div>
      )}
      <div className="field">
        <label>Description</label>
        <MarkdownTextarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          maxLength={300}
          placeholder="Je participe souvent à l'arrosage."
        />
      </div>
      {err && (
        <div className="auth-error">
          <IconWarning size={14} /> {err}
        </div>
      )}
      {okMsg && <div className="fm-toast fm-toast--inline">{okMsg}</div>}
      <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
        <button
          className="btn btn-primary"
          onClick={save}
          disabled={loading || avatarProcessing}
          style={{ flex: 1 }}
        >
          {loading ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <button className="btn btn-ghost" onClick={onClose} disabled={loading} style={{ flex: 1 }}>
          Fermer
        </button>
      </div>

      <h3 className="section-title" style={{ marginTop: 18 }}>
        Changer mon mot de passe
      </h3>
      <p className="section-sub">
        Renseigne ton mot de passe actuel, puis le nouveau deux fois. Tes autres appareils seront
        déconnectés. Compte Google sans mot de passe : un lien pour en définir un t’est envoyé par
        mail.
        {isTeacherProfile &&
          ` Compte enseignant : ${TEACHER_PASSWORD_MIN_LENGTH} caractères minimum.`}
      </p>
      <div className="field">
        <label>Mot de passe actuel</label>
        <input
          type="password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          placeholder="••••"
          autoComplete="current-password"
        />
      </div>
      <div className="field">
        <label>Nouveau mot de passe</label>
        <input
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          autoComplete="new-password"
        />
      </div>
      <div className="field">
        <label>Confirmer le nouveau mot de passe</label>
        <input
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          autoComplete="new-password"
        />
      </div>
      {passwordErr && (
        <div className="auth-error">
          <IconWarning size={14} /> {passwordErr}
        </div>
      )}
      {passwordOk && <div className="fm-toast fm-toast--inline">{passwordOk}</div>}
      <button
        className="btn btn-secondary"
        onClick={changePassword}
        disabled={passwordLoading || !newPassword}
      >
        {passwordLoading ? 'Changement…' : 'Changer le mot de passe'}
      </button>

      {/* Comptes administrateur et n3boss seulement (rien pour un élève). */}
      <TotpProfileSection account={student} request={api} onUpdated={onUpdated} />

      <h3 className="section-title" style={{ marginTop: 18 }}>
        Mes données
      </h3>
      <p className="section-sub">
        Télécharge une archive avec tout ce que l’application garde sur toi : profil, tâches,
        observations, carnet, messages et photos.
      </p>
      {exportErr && (
        <div className="auth-error">
          <IconWarning size={14} /> {exportErr}
        </div>
      )}
      <button
        type="button"
        className="btn btn-secondary"
        onClick={exportMyData}
        disabled={exportLoading}
        data-testid="profile-export-data"
      >
        {exportLoading ? 'Préparation de l’archive…' : 'Télécharger mes données'}
      </button>
    </div>
  );
}

/**
 * @param {object} props
 * @param {boolean} [props.canReadAllStats] `stats.read.all` : le bloc Quiz (statistiques de
 *   tout l'établissement, route réservée) n'est chargé qu'avec ce droit.
 * @param {boolean} [props.classTeacherMode] prof de classe : ses élèves sont des visiteurs,
 *   sans tâches — libellés « élèves » et pas de compteurs de tâches.
 */
function TeacherStats({ canReadAllStats = true, classTeacherMode = false } = {}) {
  const publicSettings = usePublicSettings();
  const { isN3Affiliated = false, hasPermission } = useSession();
  // Badges (lot F) : vitrine du groupe filtré et badge manuel, module récompenses allumé.
  const rewardsEnabled = publicSettings?.modules?.rewards_enabled !== false;
  const canAwardRewards =
    rewardsEnabled && typeof hasPermission === 'function' && !!hasPermission('rewards.award');
  const baseRoleTerms = getRoleTerms(isN3Affiliated);
  const roleTerms = classTeacherMode
    ? { ...baseRoleTerms, studentPlural: 'élèves', studentSingular: 'élève' }
    : baseRoleTerms;
  const { isHelpEnabled, hasSeenSection, markSectionSeen, trackPanelOpen, trackPanelDismiss } =
    useHelp({ publicSettings, isTeacher: true });
  const helpGroupFilters = resolveHelpPanelSection('groupFilters', publicSettings);
  const [students, setStudents] = useState(null);
  const [site, setSite] = useState(null);
  const [groups, setGroups] = useState([]);
  const [filterGroupId, setFilterGroupId] = useState('');
  const [observations, setObservations] = useState([]);
  const [obsLoading, setObsLoading] = useState(false);
  const [obsError, setObsError] = useState('');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState(null);
  const [quizStats, setQuizStats] = useState(null);
  const [quizStatsError, setQuizStatsError] = useState('');

  const loadQuizStats = useCallback(() => {
    api('/api/quiz/stats')
      .then((payload) => {
        setQuizStats(payload);
        setQuizStatsError('');
      })
      .catch((err) => {
        setQuizStats(null);
        setQuizStatsError(err?.message || 'Stats quiz indisponibles.');
      });
  }, []);

  const load = useCallback(
    () =>
      api(`/api/stats/all${filterGroupId ? `?group_id=${encodeURIComponent(filterGroupId)}` : ''}`)
        .then((payload) => {
          const rows = Array.isArray(payload) ? payload : (payload?.students ?? []);
          setStudents(rows);
          setSite(Array.isArray(payload) ? null : (payload?.site ?? null));
          setError('');
        })
        .catch((err) => {
          console.error('[ForetMap] stats tous', err);
          setStudents([]);
          setSite(null);
          setError(err?.message || 'Impossible de charger les statistiques.');
          setToast('Impossible de charger les statistiques.');
        }),
    [filterGroupId],
  );

  // Garde anti-course : changer de groupe pendant un chargement ne doit pas afficher les
  // carnets du groupe précédent (audit 2026-09-13 §2.5).
  const latestObservations = useLatestRequest();
  const loadObservations = useCallback(async () => {
    const isCurrent = latestObservations();
    setObsLoading(true);
    setObsError('');
    try {
      const payload = await api(
        `/api/user-journal/feed${filterGroupId ? `?group_id=${encodeURIComponent(filterGroupId)}` : ''}`,
      );
      if (!isCurrent()) return;
      setObservations(Array.isArray(payload?.articles) ? payload.articles : []);
    } catch (err) {
      if (!isCurrent()) return;
      setObservations([]);
      setObsError(err?.message || 'Impossible de charger les carnets.');
    } finally {
      if (isCurrent()) setObsLoading(false);
    }
  }, [filterGroupId, latestObservations]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (canReadAllStats) loadQuizStats();
  }, [canReadAllStats, loadQuizStats]);
  useEffect(() => {
    api('/api/groups/options')
      .then((payload) => setGroups(Array.isArray(payload?.groups) ? payload.groups : []))
      .catch(() => setGroups([]));
  }, []);

  useEffect(() => {
    const onRealtime = (e) => {
      if (e.detail && e.detail.domain === 'students') load();
      if (e.detail && e.detail.domain === 'observations') loadObservations();
    };
    window.addEventListener('foretmap_realtime', onRealtime);
    return () => window.removeEventListener('foretmap_realtime', onRealtime);
  }, [load, loadObservations]);

  useEffect(() => {
    const onPresence = (e) => {
      const payload = e?.detail;
      if (!payload || String(payload.product || 'foret') === 'gl') return;
      setStudents((prev) => (prev ? applyPresenceUpdateToRows(prev, payload) : prev));
    };
    window.addEventListener('foretmap_presence', onPresence);
    return () => window.removeEventListener('foretmap_presence', onPresence);
  }, []);

  if (students === null)
    return (
      <div className="loader" style={{ height: '60vh' }}>
        <div className="loader-leaf">
          <IconLeaf size={48} />
        </div>
        <p>Chargement…</p>
      </div>
    );

  const data = students;
  const totalValidated = data.reduce((s, d) => s + d.stats.done, 0);
  const totalPending = data.reduce((s, d) => s + d.stats.pending, 0);
  const activeStudents = data.filter((d) => d.stats.total > 0).length;
  const siteSpecies = Number(site?.plant_species_observed ?? 0);
  const siteObsEvents = Number(site?.plant_observation_events ?? 0);
  const siteTutorials = Number(site?.tutorials_read ?? 0);

  return (
    <div className="fade-in">
      {toast && <TimedToast msg={toast} onDone={() => setToast(null)} />}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 4,
        }}
      >
        <h2 className="section-title">
          <IconStats size={20} />{' '}
          {classTeacherMode
            ? 'Statistiques de mes élèves'
            : `Statistiques des ${roleTerms.studentPlural}`}
        </h2>
        {isHelpEnabled && (
          <HelpPanel
            sectionId="stats-group-filter"
            title={helpGroupFilters.title}
            entries={helpGroupFilters.items}
            isTeacher
            isPulsing={!hasSeenSection('stats-group-filter')}
            onMarkSeen={markSectionSeen}
            onOpen={trackPanelOpen}
            onDismiss={trackPanelDismiss}
          />
        )}
      </div>
      <p className="section-sub">
        {data.length} {data.length > 1 ? roleTerms.studentPlural : roleTerms.studentSingular} dans
        les stats collectives
      </p>
      {error && (
        <div className="auth-error" style={{ marginBottom: 10 }}>
          <IconWarning size={14} /> {error}
        </div>
      )}

      {!classTeacherMode && (
        <StatsSummaryGrid
          style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', marginBottom: 16 }}
        >
          <StatCard
            icon={<IconCheck size={20} />}
            value={totalValidated}
            label="Tâches validées"
            highlight
          />
          <StatCard icon={<IconHourglass size={20} />} value={totalPending} label="En cours" />
          <StatCard icon={<IconUser size={20} />} value={activeStudents} label="Actifs" />
        </StatsSummaryGrid>
      )}

      <p className="section-sub" style={{ marginTop: 0, marginBottom: 8 }}>
        Tout le site (biodiversité & tutoriels)
      </p>
      <StatsSummaryGrid
        style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', marginBottom: 20 }}
      >
        <StatCard
          icon={<IconLeaf size={20} />}
          value={siteSpecies.toLocaleString('fr-FR')}
          label="Espèces observées (catalogue)"
        />
        <StatCard
          icon={<IconTelescope size={20} />}
          value={siteObsEvents.toLocaleString('fr-FR')}
          label="Observations fiches plantes"
        />
        <StatCard
          icon={<IconGlossary size={20} />}
          value={siteTutorials.toLocaleString('fr-FR')}
          label="Marquages tutoriel lus"
        />
      </StatsSummaryGrid>

      {canReadAllStats && (
        <section className="card" style={{ marginBottom: 20, padding: 14 }}>
          <h3 className="section-title" style={{ fontSize: 'var(--text-md)', marginBottom: 8 }}>
            <IconQuiz size={16} /> Quiz (QCM)
          </h3>
          {quizStatsError ? <p className="section-sub">{quizStatsError}</p> : null}
          {quizStats?.byCategory?.length > 0 ? (
            <div className="fm-table-wrap">
              <table className="fm-table">
                <thead>
                  <tr>
                    <th>Catégorie</th>
                    <th>Tentatives</th>
                    <th>Réussites</th>
                    <th>Taux</th>
                  </tr>
                </thead>
                <tbody>
                  {quizStats.byCategory.map((row) => {
                    const attempts = Number(row.attempts || 0);
                    const correct = Number(row.correct || 0);
                    const rate = attempts > 0 ? Math.round((correct / attempts) * 100) : 0;
                    return (
                      <tr key={row.categorie_slug}>
                        <td>{row.categorie_slug}</td>
                        <td>{attempts}</td>
                        <td>{correct}</td>
                        <td>{rate}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="section-sub">Aucune tentative enregistrée pour l’instant.</p>
          )}
        </section>
      )}

      <div className="field" style={{ marginBottom: 12 }}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Rechercher un(e) ${roleTerms.studentSingular}…`}
          style={{ background: 'white' }}
        />
      </div>
      <div className="field" style={{ marginBottom: 12 }}>
        <select value={filterGroupId} onChange={(e) => setFilterGroupId(e.target.value)}>
          <option value="">Tous les groupes</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </div>

      <TeacherObservationsPanel
        roleTerms={roleTerms}
        observations={observations}
        obsLoading={obsLoading}
        obsError={obsError}
        onLoad={loadObservations}
      />

      {rewardsEnabled && filterGroupId && (
        <RewardsShowcase groupId={filterGroupId} canAward={canAwardRewards} />
      )}

      <TeacherLeaderboard
        students={data}
        search={search}
        roleTerms={roleTerms}
        presenceEnabled={publicSettings?.modules?.presence_enabled !== false}
        canAwardRewards={canAwardRewards}
        rewardsEnabled={rewardsEnabled}
      />
    </div>
  );
}

export { StudentStats, StudentProfileEditor, TeacherStats };
