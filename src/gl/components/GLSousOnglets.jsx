import '../styles/gl-charte.css';
/**
 * Barre de sous-onglets d'un regroupement de la navigation (« Le carnet », « La nature », « La
 * caravane », « Comprendre le jeu »). Elle ne montre que les sous-onglets qu'on lui donne : un
 * sous-onglet fermé est absent, jamais grisé.
 *
 * `sansEmoji` : compte d'un élève, table de jeu allumée — le libellé seul. Le prof, une session
 * invitée et la table éteinte gardent l'emoji d'avant.
 */
export function GLSousOnglets({
  groupe,
  label,
  subTabs = [],
  activeSubTab,
  onSubTabChange,
  sansEmoji = false,
  /** Ancre de la visite d'Olu, écrite en clair à l'appel (`data-gl-tour="subnav-…"`). */
  ...ancres
}) {
  if (!subTabs.length) return null;
  return (
    <div
      className={`gl-subtabs gl-${groupe}-view__tabs`}
      {...ancres}
      role="tablist"
      aria-label={label}
    >
      {subTabs.map((subTab) => (
        <button
          key={subTab.id}
          type="button"
          role="tab"
          id={`gl-${groupe}-subtab-${subTab.id}`}
          aria-selected={activeSubTab === subTab.id}
          aria-controls={`gl-${groupe}-panel-${subTab.id}`}
          className={activeSubTab === subTab.id ? 'is-active' : ''}
          onClick={() => onSubTabChange?.(subTab.id)}
        >
          {sansEmoji || !subTab.icon ? null : (
            <>
              <span className="foretmap-emoji-text-mixed" aria-hidden>
                {subTab.icon}
              </span>{' '}
            </>
          )}
          {subTab.label}
        </button>
      ))}
    </div>
  );
}

/** Attributs du panneau d'un sous-onglet (`role="tabpanel"`), accordés à `GLSousOnglets`. */
export function panneauDeSousOnglet(groupe, activeSubTab) {
  return {
    role: 'tabpanel',
    id: `gl-${groupe}-panel-${activeSubTab}`,
    'aria-labelledby': `gl-${groupe}-subtab-${activeSubTab}`,
  };
}

/** Attente d'une vue chargée à la demande. */
export function GLOngletEnChargement() {
  return <div className="gl-tab-loading" role="status" aria-busy="true" aria-label="Chargement" />;
}
