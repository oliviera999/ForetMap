import { useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { downloadGlFile } from '../../utils/downloadGlFile.js';
import { GLAdminSection } from '../ui/GLAdminSection.jsx';
import { GLButton } from '../ui/GLButton.jsx';
import { GLField } from '../ui/GLField.jsx';
import { GLInput } from '../ui/GLInput.jsx';
import { GLSelect } from '../ui/GLSelect.jsx';
import { GLPlayerCredentialsTable } from './GLPlayerCredentialsTable.jsx';
import { fileToDataUrl } from '../../../shared/platform/fileToDataUrl.js';
import { getBuildBrand } from '../../../shared/brand/brandNames.js';

/** E29 — libellés des champs du fichier, à la place des clés techniques du rapport. */
const IMPORT_FIELD_LABELS = {
  firstName: 'Prénom',
  lastName: 'Nom',
  className: 'Classe',
  pseudo: 'Pseudo',
  email: 'E-mail',
  password: 'Mot de passe',
};
const MAX_ERRORS_SHOWN = 20;

function importErrorText(item) {
  const label = IMPORT_FIELD_LABELS[item?.field];
  return label
    ? `Ligne ${item.row} — ${label} : ${item.error}`
    : `Ligne ${item.row} — ${item.error}`;
}

export function GLPlayersImportPanel({ onReload }) {
  const [file, setFile] = useState(null);
  const [dryRun, setDryRun] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [report, setReport] = useState(null);
  const { appName } = getBuildBrand();

  async function downloadTemplate(format) {
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const filename =
        format === 'xlsx' ? 'foretmap-gl-modele-joueurs.xlsx' : 'foretmap-gl-modele-joueurs.csv';
      await downloadGlFile(
        `/api/gl/admin/players/import/template?format=${encodeURIComponent(format)}`,
        filename,
      );
      setInfo(`Modèle ${format.toUpperCase()} téléchargé.`);
    } catch (err) {
      setError(err.message || 'Erreur de téléchargement');
    } finally {
      setLoading(false);
    }
  }

  async function runImport(event) {
    event.preventDefault();
    if (!file) {
      setError('Sélectionnez un fichier CSV/XLSX');
      return;
    }
    setLoading(true);
    setError('');
    setInfo('');
    setReport(null);
    try {
      const fileDataBase64 = await fileToDataUrl(file);
      const result = await apiGL('/api/gl/admin/players/import', 'POST', {
        fileName: file.name,
        fileDataBase64,
        dryRun,
      });
      setReport(result?.report || null);
      setInfo(dryRun ? 'Simulation terminée.' : 'Import terminé.');
      if (!dryRun) await onReload?.();
    } catch (err) {
      setError(err.message || 'Import impossible');
    } finally {
      setLoading(false);
    }
  }

  return (
    <GLAdminSection id="joueurs-import" title="Import joueurs (CSV / XLSX)">
      {error ? <p className="gl-error">{error}</p> : null}
      {info ? <p className="gl-hint">{info}</p> : null}

      <div className="gl-inline-actions">
        <GLButton
          type="button"
          variant="secondary"
          onClick={() => downloadTemplate('csv')}
          disabled={loading}
        >
          Modèle CSV
        </GLButton>
        <GLButton
          type="button"
          variant="secondary"
          onClick={() => downloadTemplate('xlsx')}
          disabled={loading}
        >
          Modèle XLSX
        </GLButton>
      </div>

      <form className="gl-form" onSubmit={runImport}>
        <GLField label="Fichier à importer">
          <GLInput
            type="file"
            accept=".csv,.xlsx"
            onChange={(event) => setFile(event.target.files?.[0] || null)}
          />
        </GLField>
        <GLField label="Mode">
          <GLSelect
            value={dryRun ? 'dry' : 'apply'}
            onChange={(e) => setDryRun(e.target.value === 'dry')}
          >
            <option value="dry">Simulation (dry-run)</option>
            <option value="apply">Importer réellement</option>
          </GLSelect>
        </GLField>
        <GLButton type="submit" disabled={loading}>
          {loading ? 'Traitement…' : 'Lancer l’import'}
        </GLButton>
      </form>

      {report ? (
        <div className="gl-admin-import-report">
          <p>
            Reçues : <strong>{report?.totals?.received || 0}</strong> · Valides :{' '}
            <strong>{report?.totals?.valid || 0}</strong> · Ignorées :{' '}
            <strong>{report?.totals?.skipped_invalid || 0}</strong> · Créées :{' '}
            <strong>{report?.totals?.created || 0}</strong>
            {Number(report?.totals?.reused_existing || 0) > 0 ? (
              <>
                {' '}
                · Comptes {appName} existants rapprochés :{' '}
                <strong>{report.totals.reused_existing}</strong>
              </>
            ) : null}
          </p>
          {Array.isArray(report?.classes) && report.classes.length > 0 ? (
            <ul className="gl-admin-import-report__classes">
              {report.classes.map((item) => (
                <li key={item.classId ?? item.name}>
                  Classe retenue : <strong>{item.className}</strong>
                  {item.name && item.name !== item.className
                    ? ` (écrit « ${item.name} » dans le fichier)`
                    : ''}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="gl-hint">
            Un élève déjà inscrit à {appName} (même e-mail, ou même pseudo et même nom) est rattaché
            à son compte existant : il garde son mot de passe {appName}.
          </p>
          <GLPlayerCredentialsTable
            credentials={report?.credentials}
            filename="identifiants-joueurs-import.csv"
          />
          {Array.isArray(report?.errors) && report.errors.length > 0 ? (
            <>
              <p>
                {report.errors.length > MAX_ERRORS_SHOWN
                  ? `${report.errors.length} erreurs (${MAX_ERRORS_SHOWN} premières affichées)`
                  : `${report.errors.length} erreur${report.errors.length > 1 ? 's' : ''}`}
              </p>
              <ul>
                {report.errors.slice(0, MAX_ERRORS_SHOWN).map((item, idx) => (
                  <li key={`${item.row}-${item.field}-${idx}`}>{importErrorText(item)}</li>
                ))}
              </ul>
            </>
          ) : (
            <p className="gl-hint">Aucune erreur détectée.</p>
          )}
        </div>
      ) : null}
    </GLAdminSection>
  );
}
