import './kiosk.css';

/**
 * Écran d'attente d'une borne (Visite sans compte, Plan) : le nom du site et une seule consigne.
 * C'est un bouton plein écran, au doigt comme au clavier.
 *
 * @param {object} props
 * @param {string} props.title
 * @param {string} [props.cta] consigne
 * @param {string} [props.notice] message qui remplace la consigne (visite fermée) : plus de départ
 * @param {boolean} [props.busy] départ en cours
 * @param {() => void} props.onStart
 */
export function KioskAttractScreen({
  title,
  cta = 'Touche l’écran pour commencer',
  notice = '',
  busy = false,
  onStart,
}) {
  if (notice) {
    return (
      <main className="kiosk-attract" data-testid="kiosk-attract">
        <span className="kiosk-attract__title">{title}</span>
        <p className="kiosk-attract__notice" role="status">
          {notice}
        </p>
      </main>
    );
  }
  return (
    <button
      type="button"
      className="kiosk-attract"
      data-testid="kiosk-attract"
      aria-busy={busy}
      onClick={() => {
        if (!busy) onStart?.();
      }}
    >
      <span className="kiosk-attract__title">{title}</span>
      <span className="kiosk-attract__cta">{busy ? 'Un instant…' : cta}</span>
    </button>
  );
}
