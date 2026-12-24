import { GLButton } from '../ui/GLButton.jsx';
import { RECIT_MOMENTS_NOMS } from '../../../shared/glRecitCore.js';

/**
 * « Le récit » à la console du prof (chantier G&L « pages », lot recit-1, `DEC-170`) : une ligne,
 * un « Montrer » par moment **ouvert**. La projection rejoue ses planches ; rien d'autre ne
 * change. Un moment fermé n'apparaît pas.
 *
 * @param {object} p
 * @param {Array<{ moment: string }>|null} [p.recit] `tour.recit`
 * @param {boolean} [p.busy]
 * @param {(moment: string) => void} p.onMontrer
 */
export function GLRecitConsole({ recit = null, busy = false, onMontrer }) {
  const ouverts = (Array.isArray(recit) ? recit : []).filter((m) => RECIT_MOMENTS_NOMS[m?.moment]);
  if (!ouverts.length) return null;
  return (
    <section className="gl-recit-console" aria-label="Le récit" data-testid="gl-recit-console">
      <strong>Le récit</strong>{' '}
      {ouverts.map(({ moment }) => (
        <span key={moment} className="gl-recit-console__moment">
          {RECIT_MOMENTS_NOMS[moment]}{' '}
          <GLButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => onMontrer(moment)}
            aria-label={`Montrer : ${RECIT_MOMENTS_NOMS[moment]}`}
            data-testid={`gl-recit-montrer-${moment}`}
          >
            Montrer
          </GLButton>
        </span>
      ))}
    </section>
  );
}
