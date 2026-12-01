import { useEffect, useState } from 'react';
// Styles admin/MJ : extraits de gl-theme.css, livrés avec le chunk lazy de cette vue.
import '../styles/gl-admin.css';
import { apiGL } from '../services/apiGL.js';
import { GLClassesPanel } from './admin/GLClassesPanel.jsx';
import { GLPlayersPanel } from './admin/GLPlayersPanel.jsx';
import { GLPlayersImportPanel } from './admin/GLPlayersImportPanel.jsx';
import { GLPlayersExportPanel } from './admin/GLPlayersExportPanel.jsx';
import { GLStaffAccountsPanel } from './admin/GLStaffAccountsPanel.jsx';
import { canGlStaffImpersonate, isGlStaffAuth } from '../utils/glStaffView.js';
import { useLatestRequest } from '../../shared/hooks/useLatestRequest.js';

export function GLUsersAdminView({
  auth = null,
  onImpersonationApplied = null,
  onClassesChange = null,
}) {
  const [classes, setClasses] = useState([]);
  const [players, setPlayers] = useState([]);
  const [error, setError] = useState('');
  const [classFilter, setClassFilter] = useState('');
  // « Dernière réponse gagne » (audit 2026-11-30, E22) : un filtre changé pendant un chargement
  // en vol ne doit pas être écrasé par la réponse du filtre précédent.
  const latest = useLatestRequest();

  async function reload(nextClassFilter = classFilter) {
    const isCurrent = latest();
    try {
      const playersUrl = nextClassFilter
        ? `/api/gl/admin/players?classId=${encodeURIComponent(nextClassFilter)}`
        : '/api/gl/admin/players';
      const [nextClasses, nextPlayers] = await Promise.all([
        apiGL('/api/gl/admin/classes'),
        apiGL(playersUrl),
      ]);
      if (!isCurrent()) return;
      setClasses(nextClasses || []);
      setPlayers(nextPlayers || []);
      setError('');
      // Synchronise la liste partagée (sélecteur de création de partie côté MJ).
      onClassesChange?.(nextClasses || []);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err.message || 'Chargement impossible');
    }
  }

  useEffect(() => {
    reload(classFilter);
  }, [classFilter]);

  return (
    <section className="gl-panel gl-users-admin">
      <h2>Gestion utilisateurs</h2>
      {error ? <p className="gl-error">{error}</p> : null}

      <GLClassesPanel classes={classes} onReload={() => reload(classFilter)} />
      <GLPlayersPanel
        classes={classes}
        players={players}
        classFilter={classFilter}
        onClassFilterChange={setClassFilter}
        onReload={() => reload(classFilter)}
        canImpersonate={canGlStaffImpersonate(auth)}
        onImpersonationApplied={onImpersonationApplied}
      />
      <GLPlayersImportPanel onReload={() => reload(classFilter)} />
      <GLPlayersExportPanel classFilter={classFilter} />
      {/* Comptes maître du jeu : administrateur du jeu seul (recours A9, détachement). */}
      {isGlStaffAuth(auth) && auth?.roleSlug === 'gl_admin' ? (
        <GLStaffAccountsPanel currentAdminId={auth?.userId ?? null} />
      ) : null}
    </section>
  );
}
