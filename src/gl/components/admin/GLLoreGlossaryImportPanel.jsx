import { useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { invalidateGlLoreGlossaryLinkIndex } from '../../hooks/useGlLoreGlossaryLinkIndex.js';
import { downloadGlFile } from '../../utils/downloadGlFile.js';
import { GLButton } from '../ui/GLButton.jsx';
import { fileToDataUrl } from '../../../shared/platform/fileToDataUrl.js';

export function GLLoreGlossaryImportPanel() {
  const [file, setFile] = useState(null);
  const [dryRun, setDryRun] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [report, setReport] = useState(null);

  async function runImport(event) {
    event.preventDefault();
    if (!file) {
      setError('Sélectionnez un fichier XLSX');
      return;
    }
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const result = await apiGL('/api/gl/lore/admin/glossary/import', 'POST', {
        fileName: file.name,
        fileDataBase64: await fileToDataUrl(file),
        dryRun,
      });
      setReport(result?.report || result);
      setInfo(dryRun ? 'Simulation terminée.' : 'Import appliqué.');
      if (!dryRun) invalidateGlLoreGlossaryLinkIndex();
    } catch (err) {
      setError(err.message || 'Import impossible');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="gl-admin-import-panel">
      <h3>Import glossaire lore (XLSX)</h3>
      <p className="gl-hint">
        Feuille attendue : glossaire (cf. data/gl/glossaire-lore-gnomes-et-licornes.xlsx).
      </p>
      <div className="gl-admin-import-actions">
        <GLButton
          type="button"
          disabled={loading}
          onClick={() =>
            downloadGlFile(
              '/api/gl/lore/admin/glossary/import/template',
              'modele-glossaire-lore.xlsx',
            )
          }
        >
          Modèle XLSX
        </GLButton>
        <GLButton
          type="button"
          disabled={loading}
          onClick={() =>
            downloadGlFile('/api/gl/lore/admin/glossary/export', 'export-glossaire-lore.xlsx')
          }
        >
          Exporter le catalogue
        </GLButton>
      </div>
      <form onSubmit={runImport}>
        <input
          type="file"
          accept=".xlsx,.xls"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
        <label>
          <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} />
          Simulation (dry-run)
        </label>
        <GLButton type="submit" disabled={loading}>
          {loading ? 'Import…' : 'Importer'}
        </GLButton>
      </form>
      {error ? <p className="gl-error">{error}</p> : null}
      {info ? <p className="gl-success">{info}</p> : null}
      {report ? <pre className="gl-admin-report">{JSON.stringify(report, null, 2)}</pre> : null}
    </section>
  );
}
