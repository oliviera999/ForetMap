import { useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { downloadGlFile } from '../../utils/downloadGlFile.js';
import { GLAdminSection } from '../ui/GLAdminSection.jsx';
import { GLButton } from '../ui/GLButton.jsx';
import { GLField } from '../ui/GLField.jsx';
import { GLInput } from '../ui/GLInput.jsx';
import { GLPlayerCredentialsTable } from './GLPlayerCredentialsTable.jsx';
import { ImportPanel } from '../../../shared/components/ImportPanel.jsx';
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

/**
 * Rapport de l'import (simulation comprise) : totaux, classes retenues, identifiants à
 * distribuer, erreurs par ligne.
 */
function PlayersImportReport({ report }) {
  const { appName } = getBuildBrand();
  return (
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
        Un élève déjà inscrit à {appName} (même e-mail, ou même pseudo et même nom) est rattaché à
        son compte existant : il garde son mot de passe {appName}.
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
  );
}

/** Contrôles du jeu injectés dans le panneau d'import partagé. */
const IMPORT_CLASS_NAMES = {
  templates: 'gl-inline-actions',
  actions: 'gl-form',
  dryRun: 'gl-import-simulation',
};

function renderFileField(inputProps) {
  return (
    <GLField label="Fichier à importer">
      <GLInput {...inputProps} />
    </GLField>
  );
}

export function GLPlayersImportPanel({ onReload }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function downloadTemplate(format) {
    setDownloading(true);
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
      setDownloading(false);
    }
  }

  async function runImport({ file, dryRun, setReport }) {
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
    }
  }

  return (
    <GLAdminSection id="joueurs-import" title="Import joueurs (CSV / XLSX)">
      {error ? <p className="gl-error">{error}</p> : null}
      {info ? <p className="gl-hint">{info}</p> : null}

      <ImportPanel
        variant="bare"
        templateButtons={[
          { key: 'csv', label: 'Modèle CSV', format: 'csv' },
          { key: 'xlsx', label: 'Modèle XLSX', format: 'xlsx' },
        ].map(({ format, ...button }) => ({
          ...button,
          onClick: () => downloadTemplate(format),
          disabled: downloading,
        }))}
        templatesDisabledWhenBusy
        fileAccept=".csv,.xlsx"
        renderFileInput={renderFileField}
        defaultDryRun
        dryRunLabel="Simulation : vérifier le fichier sans créer de compte"
        importLabel="Lancer l’import"
        importBusyLabel="Traitement…"
        importDisabled={downloading}
        Button={GLButton}
        classNames={IMPORT_CLASS_NAMES}
        // Les mots de passe créés ne sont affichés qu'une fois : choisir un autre fichier ne
        // doit pas les effacer.
        keepReportOnFileChange
        reportRenderer={(report) => <PlayersImportReport report={report} />}
        onMissingFile={() => setError('Sélectionnez un fichier CSV/XLSX')}
        onImportStart={() => {
          setError('');
          setInfo('');
        }}
        onImport={runImport}
      />
    </GLAdminSection>
  );
}
