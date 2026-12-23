import { useCallback, useEffect, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { GLAdminSection } from '../ui/GLAdminSection.jsx';
import { GLButton } from '../ui/GLButton.jsx';

/**
 * Contenus → Chapitres : carte « Catalogues Tenir à deux » (`data/gl/tenir/*.json`).
 * Comptes par table, écart entre l'empreinte du dépôt et celle mémorisée en base, bouton
 * « Synchroniser » (import tolérant) et rapport lisible du dernier chargement.
 * API : `GET /api/gl/admin/tenir/catalogues`, `POST /api/gl/admin/tenir/catalogues/sync`.
 */

const LIBELLES = {
  'reglages-defaut': 'Réglages par défaut',
  sorts: 'Sorts (grimoire v2)',
  'chasse-zones': 'Zones de chasse',
  'questions-lecture': 'Questions de lecture',
  'qcm-feedbacks-zones': 'Retours des QCM de zone',
  'questions-vives': 'Questions vives',
  peripeties: 'Péripéties',
  titres: 'Titres',
  missions: 'Missions',
  badges: 'Badges',
  'olu-lignes': "Lignes d'Olu",
  parures: 'Parures',
  'passeur-plateau4': 'Pages du Passeur',
  'recit-planches': 'Le récit : planches',
  'defis-cases': 'Défis de case',
  'trame-reseaux': 'Trame : réseaux trophiques',
  'trame-fils': 'Trame : fils cachés',
  'trame-reparer': 'Trame : réparer',
  'trame-ranger': 'Trame : ranger',
  'trame-adaptations': 'Trame : adaptations',
};

const STATUTS = {
  synchronise: 'synchronisé',
  refuse: 'refusé',
  dry_run: 'vérifié (sans écriture)',
  a_jour: 'à jour',
  absent: 'fichier absent',
  // Audit du 03/12/2026, C32 : le fichier a levé une erreur (JSON illisible, verrou…) ; les
  // suivants ont été synchronisés quand même.
  erreur: 'en erreur (non synchronisé)',
};

/** Statuts qui portent des comptes de lignes. */
const AVEC_COMPTES = new Set(['synchronise', 'dry_run', 'refuse']);

/** « … et N autres » quand le rapport compact a tronqué ses messages (C33). */
function reste(total, affiches) {
  const n = (Number(total) || 0) - affiches;
  return n > 0 ? `… et ${n} autre${n > 1 ? 's' : ''}` : null;
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('fr-FR');
}

function RapportFichier({ fichier }) {
  const errors = Array.isArray(fichier.errors) ? fichier.errors : [];
  const warnings = Array.isArray(fichier.warnings) ? fichier.warnings : [];
  const autresErreurs = reste(fichier.errorsTotal, errors.length);
  const autresAvertissements = reste(fichier.warningsTotal, warnings.length);
  return (
    <li>
      <strong>{LIBELLES[fichier.fichier] || fichier.fichier}</strong> :{' '}
      {STATUTS[fichier.status] || fichier.status}
      {AVEC_COMPTES.has(fichier.status)
        ? ` — ${fichier.count ?? 0} lignes, ${fichier.upserted ?? 0} écrites, ${fichier.desactives ?? 0} désactivées, ${fichier.ecartees ?? 0} écartées`
        : null}
      {AVEC_COMPTES.has(fichier.status) && fichier.conserves != null
        ? `, ${fichier.conserves} conservé${fichier.conserves > 1 ? 's' : ''} (modifiés à l'écran)`
        : null}
      {errors.length || warnings.length || autresErreurs || autresAvertissements ? (
        <ul className="gl-tenir-catalogues__messages">
          {errors.map((e, i) => (
            // Deux messages peuvent être identiques : clé indexée (C33).
            <li key={`e-${i}`} className="gl-error">
              {e}
            </li>
          ))}
          {autresErreurs ? <li className="gl-error">{autresErreurs}</li> : null}
          {warnings.map((w, i) => (
            <li key={`w-${i}`} className="gl-hint">
              {w}
            </li>
          ))}
          {autresAvertissements ? <li className="gl-hint">{autresAvertissements}</li> : null}
        </ul>
      ) : null}
    </li>
  );
}

export function GLTenirCataloguesCard() {
  const [etat, setEtat] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dernier, setDernier] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await apiGL('/api/gl/admin/tenir/catalogues');
      setEtat(data && typeof data === 'object' ? data : null);
      setError('');
    } catch (err) {
      setError(err?.message || 'Catalogues indisponibles');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const synchroniser = useCallback(
    async (dryRun) => {
      setBusy(true);
      setError('');
      try {
        const result = await apiGL('/api/gl/admin/tenir/catalogues/sync', 'POST', { dryRun });
        setDernier(result && typeof result === 'object' ? result : null);
        await load();
      } catch (err) {
        setError(err?.message || 'Synchronisation impossible');
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  const fichiers = Array.isArray(etat?.fichiers) ? etat.fichiers : [];
  const ecarts = Array.isArray(etat?.ecarts) ? etat.ecarts : [];
  const rapport = dernier || etat?.rapport || null;

  return (
    <GLAdminSection
      id="catalogues-tenir"
      title="Catalogues Tenir à deux (zones, questions, péripéties, Olu, parures…)"
      defaultOpen={false}
      testId="gl-tenir-catalogues"
    >
      <p className="gl-hint">
        Fichiers <code>data/gl/tenir/*.json</code> chargés en base au démarrage dès qu'ils changent.
        Une ligne invalide est écartée et rapportée, les autres sont écrites ; aucun état de partie
        n'est touché.
      </p>
      {error ? <p className="gl-error">{error}</p> : null}
      {etat?.syncDesactivee ? (
        <p className="gl-hint">
          Synchronisation automatique désactivée sur ce serveur (<code>GL_TENIR_SYNC=0</code>) : le
          bouton ci-dessous reste disponible.
        </p>
      ) : null}
      <div className="fm-table-wrap gl-admin-table-wrap">
        <table className="fm-table fm-table--zebra gl-admin-table">
          <thead>
            <tr>
              <th>Fichier</th>
              <th>Table</th>
              <th>Lignes actives</th>
              <th>Dépôt</th>
              <th>Base</th>
              <th>État</th>
            </tr>
          </thead>
          <tbody>
            {fichiers.map((f) => (
              <tr key={f.fichier} data-testid={`gl-tenir-catalogue-${f.fichier}`}>
                <td>{LIBELLES[f.fichier] || f.fichier}</td>
                <td>{f.table ? <code>{f.table}</code> : '—'}</td>
                <td>{f.count == null ? '—' : f.count}</td>
                <td>
                  <code>{f.hashDepot || '—'}</code>
                </td>
                <td>
                  <code>{f.hashBase || '—'}</code>
                </td>
                <td>{!f.present ? 'absent' : f.aJour ? 'à jour' : 'à synchroniser'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="gl-hint">
        {ecarts.length
          ? `${ecarts.length} fichier${ecarts.length > 1 ? 's' : ''} à synchroniser : ${ecarts.map((e) => LIBELLES[e] || e).join(', ')}.`
          : 'Tous les catalogues sont à jour.'}
      </p>
      <div className="gl-inline-actions">
        <GLButton type="button" onClick={() => synchroniser(false)} disabled={busy}>
          Synchroniser
        </GLButton>
        <GLButton type="button" variant="ghost" onClick={() => synchroniser(true)} disabled={busy}>
          Vérifier sans écrire
        </GLButton>
      </div>
      {rapport ? (
        <details open={Boolean(dernier)}>
          <summary>
            Rapport {rapport.dryRun ? 'de vérification' : 'de synchronisation'}
            {rapport.at ? ` du ${formatDate(rapport.at)}` : ''}
          </summary>
          <ul className="gl-tenir-catalogues__rapport">
            {(Array.isArray(rapport.files) ? rapport.files : [])
              .filter((f) => f.status !== 'a_jour')
              .map((f) => (
                <RapportFichier key={f.fichier} fichier={f} />
              ))}
          </ul>
        </details>
      ) : null}
    </GLAdminSection>
  );
}
