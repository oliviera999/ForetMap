import { useCallback, useEffect, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { useAppDialogs } from '../../../shared/components/AppDialogsProvider.jsx';
import { GLAdminSection } from '../ui/GLAdminSection.jsx';
import { GLBadge } from '../ui/GLBadge.jsx';
import { GLButton } from '../ui/GLButton.jsx';
import { getBuildBrand } from '../../../shared/brand/brandNames.js';

/**
 * Libellés de marque (E33, audit du 02/12/2026) : le nom du logiciel vient de `getBuildBrand()`,
 * jamais d'une chaîne en dur ; sans nom configuré, « compte enseignant ».
 */
function brandLabels() {
  const { appName } = getBuildBrand();
  return {
    account: appName ? `compte ${appName}` : 'compte enseignant',
    teacher: appName ? `enseignant ${appName}` : 'enseignant',
  };
}

function linkLabel(item, account) {
  const linked = item.linkedForetmapUser;
  if (!linked) return `Aucun ${account} lié`;
  const label = account.charAt(0).toUpperCase() + account.slice(1);
  if (!linked.exists) return `${label} lié : supprimé`;
  const name = linked.displayName || linked.email || linked.id;
  return `${label} lié : ${name}${linked.isActive ? '' : ' (désactivé)'}`;
}

/**
 * Comptes maître du jeu (lignes `gl_admins`) — réservé à l'administrateur du jeu.
 * « Détacher du compte » (nom du logiciel) remet le lien à vide (recours A9, décision du prof du
 * 01/12/2026) : la prochaine connexion d'un enseignant avec cette adresse s'y rattache.
 */
export function GLStaffAccountsPanel({ currentAdminId = null }) {
  const { confirm } = useAppDialogs();
  const { account, teacher } = brandLabels();
  const [items, setItems] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await apiGL('/api/gl/admin/staff');
      setItems(Array.isArray(data?.items) ? data.items : []);
      setError('');
    } catch (err) {
      setError(err.message || 'Comptes maître du jeu indisponibles');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function detach(item) {
    const ok = await confirm({
      message: `Détacher « ${item.displayName} » de son ${account} ? Le prochain enseignant qui se connecte avec l’adresse ${item.email} reprendra ce compte maître du jeu.`,
      danger: true,
      // E40 bis (audit 03/12) : sans libellé, le bouton rouge disait « Supprimer ».
      confirmLabel: 'Détacher',
    });
    if (!ok) return;
    setBusyId(item.id);
    setError('');
    setInfo('');
    try {
      await apiGL(`/api/gl/admin/staff/${item.id}/detacher-foretmap`, 'POST');
      setInfo(`« ${item.displayName} » est détaché de son ${account}.`);
      await load();
    } catch (err) {
      setError(err.message || 'Détachement impossible');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <GLAdminSection id="comptes-mj" title="Comptes maître du jeu" testId="gl-staff-accounts">
      <p className="gl-hint">
        Chaque compte maître du jeu appartient à un seul {teacher}. Si une adresse a été
        réattribuée, ou si l’ancien titulaire est désactivé, détachez le lien : le prochain
        enseignant qui se connecte avec cette adresse reprend le compte.
      </p>
      {error ? <p className="gl-error">{error}</p> : null}
      {info ? <p className="gl-hint">{info}</p> : null}
      <ul className="gl-staff-accounts__list">
        {items.map((item) => (
          <li key={item.id} className="gl-inline-actions">
            <div>
              <strong>{item.displayName}</strong> · {item.email}{' '}
              <GLBadge>{item.role === 'admin' ? 'Admin' : 'MJ'}</GLBadge>
              {item.isActive ? null : <GLBadge>désactivé</GLBadge>}
              <p className="gl-hint">{linkLabel(item, account)}</p>
            </div>
            {item.foretmapUserId && String(item.id) !== String(currentAdminId) ? (
              <GLButton
                type="button"
                variant="ghost"
                disabled={busyId != null}
                onClick={() => detach(item)}
              >
                Détacher du {account}
              </GLButton>
            ) : null}
          </li>
        ))}
        {!items.length && !error ? <li className="gl-hint">Aucun compte maître du jeu.</li> : null}
      </ul>
    </GLAdminSection>
  );
}
