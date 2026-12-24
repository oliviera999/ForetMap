import { useState } from 'react';
import { GLButton } from '../ui/GLButton.jsx';
import { copyTextToClipboard } from '../../../shared/platform/clipboardText.js';
import { downloadTextFile } from '../../../shared/utils/downloadTextFile.js';
import {
  buildCredentialsCsv,
  countDistributablePasswords,
  credentialStatusLabel,
} from '../../utils/glPlayerCredentials.js';

/**
 * Identifiants créés (pseudo + mot de passe en clair), affichés UNE fois après une création ou
 * un import : c'est le seul moment où le staff peut les récupérer pour les distribuer.
 *
 * @param {Array<object>} props.credentials entrées `{ pseudo, firstName, lastName, className, password, generated, reusedExisting }`
 * @param {string} [props.filename] nom du CSV téléchargé
 */
export function GLPlayerCredentialsTable({ credentials, filename = 'identifiants-joueurs.csv' }) {
  // '' | 'ok' | 'echec' : un échec reste affiché, sinon le prof croit les mots de passe copiés.
  const [copyState, setCopyState] = useState('');
  const rows = Array.isArray(credentials) ? credentials : [];
  if (rows.length === 0) return null;
  const distributable = countDistributablePasswords(rows);

  async function copyAll() {
    const text = rows
      .filter((c) => c.password)
      .map((c) => `${c.pseudo}\t${c.password}`)
      .join('\n');
    if (await copyTextToClipboard(text)) {
      setCopyState('ok');
      setTimeout(() => setCopyState((prev) => (prev === 'ok' ? '' : prev)), 2500);
    } else {
      setCopyState('echec');
    }
  }

  return (
    <section className="gl-admin-credentials" aria-label="Identifiants à distribuer">
      <p className="gl-warning">
        <strong>À noter maintenant :</strong> ces mots de passe ne sont affichés qu’une seule fois
        et ne sont stockés nulle part en clair. Les élèves devront changer un mot de passe généré à
        leur première connexion.
      </p>
      <div className="gl-inline-actions">
        <GLButton
          type="button"
          variant="secondary"
          onClick={() =>
            downloadTextFile(filename, buildCredentialsCsv(rows), 'text/csv;charset=utf-8')
          }
        >
          Télécharger (CSV)
        </GLButton>
        <GLButton
          type="button"
          variant="secondary"
          onClick={copyAll}
          disabled={distributable === 0}
        >
          {copyState === 'ok' ? 'Copié !' : 'Copier pseudo + mot de passe'}
        </GLButton>
        <span className="gl-hint">
          {distributable} mot{distributable > 1 ? 's' : ''} de passe à distribuer
        </span>
      </div>
      {copyState === 'echec' ? (
        <p className="gl-error" role="alert">
          Copie impossible : téléchargez le CSV, ou sélectionnez les mots de passe dans le tableau.
        </p>
      ) : null}
      <div className="fm-table-wrap gl-table-scroll">
        <table className="fm-table fm-table--dense fm-table--wrap gl-admin-credentials__table">
          <thead>
            <tr>
              <th>Élève</th>
              <th>Classe</th>
              <th>Pseudo</th>
              <th>Mot de passe</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((entry) => (
              <tr key={`${entry.row ?? ''}-${entry.pseudo}`}>
                <td>{`${entry.firstName || ''} ${entry.lastName || ''}`.trim() || '—'}</td>
                <td>{entry.className || '—'}</td>
                <td>
                  <code>{entry.pseudo}</code>
                </td>
                <td>{entry.password ? <code>{entry.password}</code> : <span>—</span>}</td>
                <td>{credentialStatusLabel(entry)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
