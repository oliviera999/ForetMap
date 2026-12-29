/** Boutons et champs ForêtMap injectés dans les panneaux de questions partagés (`src/shared/qcm/`). */

export function FmButton({ type = 'button', variant, onClick, disabled, children }) {
  const className =
    variant === 'ghost' ? 'btn-ghost' : variant === 'secondary' ? 'btn-ghost' : 'btn-primary';
  return (
    <button type={type} className={className} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function FmField({ label, children }) {
  return (
    <label className="pedago-filter-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function FmInput(props) {
  return <input className="form-input" {...props} />;
}

export function FmSelect({ children, ...props }) {
  return (
    <select className="form-select" {...props}>
      {children}
    </select>
  );
}

/** Filtre « Photo » du catalogue et de l'éditeur (paramètre `photo` de la liste admin). */
export const PHOTO_FILTER_OPTIONS = [
  { value: '', label: 'Toutes' },
  { value: 'disponible', label: 'Sans photo, photo disponible' },
];
