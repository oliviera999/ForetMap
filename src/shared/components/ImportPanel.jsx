import { useState } from 'react';

/**
 * Panneau d'import de fichier tableur générique (audit 2026-07, P1).
 *
 * Mutualise l'UI et l'état communs aux panneaux d'import (`TaskImportPanel`,
 * `StudentImportPanel`, `PlantImportPanel`, et `GLPlayersImportPanel` dans G&L) : conteneur repliable ou carte,
 * boutons « Modèle CSV / XLSX », input fichier (même `accept`), case
 * « Simulation (sans création) », bouton Importer et rapport (totaux +
 * erreurs tronquées). Les adaptateurs ne fournissent que le spécifique :
 * endpoints/appels API (`onImport`), messages, `totalsRenderer` et styles.
 *
 * Deux modes :
 * - flux standard (défaut) : le panneau rend modèles + fichier + simulation +
 *   rapport et pilote `importing`/`report` autour de `onImport` ;
 * - slot `body` (panneaux atypiques, ex. biodiversité) : le panneau fournit le
 *   conteneur et l'état partagé (`file`, `importing`, `report`) et l'adaptateur
 *   rend son propre corps.
 *
 * Un produit qui n'a pas les classes de ForetMap (`.btn`…) fournit ses contrôles : `Button`,
 * `renderFileInput`, `classNames`, `reportRenderer`.
 */

/** Bouton par défaut : classes de ForetMap. */
function ForetButton({ variant, ...props }) {
  const className = variant === 'primary' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm';
  return <button className={className} {...props} />;
}

const DRY_RUN_LABEL_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  fontSize: 'var(--text-sm)',
  color: '#374151',
};

/**
 * Clé React stable d'un bouton « Modèle » (audit ForetMap du 19/11, F6) : un libellé JSX
 * (`<>Modèle <strong>CSV</strong></>`) se convertissait en `[object Object]`, la même clé pour
 * tous les boutons. On prend `key` s'il est fourni, sinon la position (complétée du libellé
 * quand il est textuel). Les appelants n'ont rien à changer.
 */
export function importTemplateButtonKey(button, index) {
  const explicit = button?.key;
  if (explicit != null && explicit !== '') return `k:${String(explicit)}`;
  const label = button?.label;
  if (typeof label === 'string' || typeof label === 'number') return `l:${index}:${label}`;
  return `i:${index}`;
}

/** `accept` commun des imports CSV / XLSX. */
export const SPREADSHEET_IMPORT_ACCEPT =
  '.csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv';

/** Liste d'erreurs de rapport tronquée (« Ligne N (champ): message » + suffixe). */
export function ImportReportErrors({ errors, limit = 15, moreLabel }) {
  if (!Array.isArray(errors) || errors.length === 0) return null;
  return (
    <div
      style={{
        maxHeight: 120,
        overflow: 'auto',
        fontSize: 'var(--text-sm)',
        color: 'var(--ink-danger)',
      }}
    >
      {errors.slice(0, limit).map((item, idx) => (
        <div key={`${item.row}-${item.field}-${idx}`}>
          Ligne {item.row} ({item.field}): {item.error}
        </div>
      ))}
      {errors.length > limit && <div>{moreLabel(errors.length - limit)}</div>}
    </div>
  );
}

/** Messages d'information (doublons fusionnés, etc.). */
export function ImportReportInfos({ infos, limit = 15, moreLabel }) {
  if (!Array.isArray(infos) || infos.length === 0) return null;
  return (
    <div
      style={{
        maxHeight: 120,
        overflow: 'auto',
        fontSize: 'var(--text-sm)',
        color: '#1e3a8a',
        marginBottom: 6,
      }}
      data-testid="import-report-infos"
    >
      {infos.slice(0, limit).map((item, idx) => (
        <div key={`${item.code || 'info'}-${idx}`}>{item.message || String(item)}</div>
      ))}
      {infos.length > limit && (
        <div>
          {moreLabel ? moreLabel(infos.length - limit) : `… ${infos.length - limit} de plus`}
        </div>
      )}
    </div>
  );
}

export function ImportPanel({
  /**
   * 'details' (panneau repliable .plant-more), 'card' (carte blanche + <h3>) ou 'bare' (sans
   * conteneur ni titre : l'appelant les fournit).
   */
  variant = 'details',
  title,
  /** Style du conteneur (variante 'card' uniquement, ex. opacité sans permission). */
  containerStyle,
  /** Style du <h3> (variante 'card' uniquement). */
  titleStyle,
  /** Nœud(s) d'introduction rendus avant la rangée des modèles. */
  intro = null,
  /** Boutons modèles : [{ key?, label, onClick, disabled? }]. */
  templateButtons = [],
  /** Style additionnel de la rangée des modèles (ex. marginBottom). */
  templateRowStyle,
  /** Désactive les boutons modèles pendant l'import. */
  templatesDisabledWhenBusy = false,
  fileAccept = SPREADSHEET_IMPORT_ACCEPT,
  dryRunLabel = 'Simulation (sans création)',
  /** Case « Simulation » cochée au départ. */
  defaultDryRun = false,
  importLabel = 'Importer',
  importBusyLabel = 'Import…',
  /** Désactivation additionnelle du bouton Importer (ex. permission manquante). */
  importDisabled = false,
  /** Style du paragraphe « Fichier sélectionné ». */
  selectedFileStyle,
  /** Style du bloc rapport. */
  reportBoxStyle,
  /** Rend la ligne des totaux du rapport : (report) => nœud. */
  totalsRenderer,
  /** Rend le rapport entier à la place du bloc standard : (report) => nœud. */
  reportRenderer,
  /**
   * Garde le rapport affiché quand on choisit un autre fichier (il n'est remplacé qu'au
   * lancement suivant) : pour un rapport qu'on ne peut pas redemander, ex. des mots de passe.
   */
  keepReportOnFileChange = false,
  /** Bouton du produit : { variant: 'primary' | 'secondary', onClick, disabled, children }. */
  Button = ForetButton,
  /** Champ fichier du produit : (inputProps) => nœud. */
  renderFileInput = (inputProps) => <input {...inputProps} />,
  /** Classes du produit ({ templates, actions, dryRun }) ; elles remplacent le style par défaut. */
  classNames = {},
  errorLimit = 15,
  /** Libellé du surplus d'erreurs : (count) => texte. */
  errorsMoreLabel,
  /** Appelé quand « Importer » est cliqué sans fichier (toast/erreur d'aide). */
  onMissingFile,
  /** Appelé juste avant l'import (ex. effacer un bandeau d'erreur). */
  onImportStart,
  /** Import de l'adaptateur : async ({ file, dryRun, setReport }) — gère API et messages. */
  onImport,
  /** Slot corps complet : ({ file, setFile, importing, setImporting, report, setReport }) => nœud. */
  body = null,
}) {
  const [file, setFile] = useState(null);
  const [dryRun, setDryRun] = useState(defaultDryRun);
  const [importing, setImporting] = useState(false);
  const [report, setReport] = useState(null);

  const runImport = async () => {
    if (!file) {
      onMissingFile?.();
      return;
    }
    setImporting(true);
    setReport(null);
    onImportStart?.();
    try {
      await onImport({ file, dryRun, setReport });
    } finally {
      setImporting(false);
    }
  };

  const content = body ? (
    body({ file, setFile, importing, setImporting, report, setReport })
  ) : (
    <>
      {intro}
      <div
        className={classNames.templates}
        style={
          classNames.templates
            ? templateRowStyle
            : { display: 'flex', flexWrap: 'wrap', gap: 8, ...(templateRowStyle || {}) }
        }
      >
        {templateButtons.map((b, index) => (
          <Button
            key={importTemplateButtonKey(b, index)}
            variant="secondary"
            onClick={b.onClick}
            disabled={(templatesDisabledWhenBusy && importing) || Boolean(b.disabled)}
          >
            {b.label}
          </Button>
        ))}
      </div>
      <div
        className={classNames.actions}
        style={
          classNames.actions
            ? undefined
            : { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }
        }
      >
        {renderFileInput({
          type: 'file',
          accept: fileAccept,
          onChange: (e) => {
            setFile(e.target.files?.[0] || null);
            if (!keepReportOnFileChange) setReport(null);
          },
        })}
        <label
          className={classNames.dryRun}
          style={classNames.dryRun ? undefined : DRY_RUN_LABEL_STYLE}
        >
          <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} />
          {dryRunLabel}
        </label>
        <Button variant="primary" onClick={runImport} disabled={importing || importDisabled}>
          {importing ? importBusyLabel : importLabel}
        </Button>
      </div>
      {file && (
        <p style={selectedFileStyle}>
          Fichier sélectionné: <strong>{file.name}</strong>
        </p>
      )}
      {report && reportRenderer ? reportRenderer(report) : null}
      {report && !reportRenderer && (
        <div style={reportBoxStyle}>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-strong)', marginBottom: 4 }}>
            {totalsRenderer(report)}
          </div>
          <ImportReportInfos infos={report?.infos} limit={errorLimit} />
          <ImportReportErrors
            errors={report?.errors}
            limit={errorLimit}
            moreLabel={errorsMoreLabel}
          />
        </div>
      )}
    </>
  );

  if (variant === 'bare') return content;
  if (variant === 'card') {
    return (
      <div style={containerStyle}>
        <h3 style={titleStyle}>{title}</h3>
        {content}
      </div>
    );
  }
  return (
    <details className="plant-more" style={{ marginBottom: 10 }}>
      <summary>{title}</summary>
      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>{content}</div>
    </details>
  );
}
