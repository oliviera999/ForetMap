import { BottomSheet } from '../../shared/ui/BottomSheet.jsx';
import { GLIconePeinte } from './GLIconePeinte.jsx';
import { flechesDansLesOnglets } from '../utils/glOngletsFleches.js';

function GlNavTabButton({
  tab,
  activeTab,
  onTabChange,
  tabIdPrefix,
  panelIdPrefix,
  className = 'gl-tab',
  showLabel = true,
  /**
   * Compte d'un élève, table de jeu allumée (lot ecrans-8) : l'icône peinte de l'onglet (28 px)
   * quand la médiathèque l'a, sinon le libellé seul — jamais d'emoji. Le prof garde ses emoji.
   */
  peint = false,
}) {
  const tabDomId = `${tabIdPrefix}-${tab.id}`;
  const panelId = `${panelIdPrefix}-${tab.id}`;
  const isActive = activeTab === tab.id;
  return (
    <button
      id={tabDomId}
      type="button"
      role="tab"
      className={`${className}${isActive ? ' is-active' : ''}`}
      aria-selected={isActive}
      aria-controls={panelId}
      tabIndex={isActive ? 0 : -1}
      aria-label={showLabel ? undefined : tab.label}
      onClick={() => onTabChange(tab.id)}
      onKeyDown={flechesDansLesOnglets}
    >
      {peint ? (
        <GLIconePeinte cle={tab.peinte} className="gl-tab-icone" />
      ) : (
        <span className="gl-tab-icon foretmap-emoji-text-mixed" aria-hidden>
          {tab.icon || '📌'}
        </span>
      )}
      {showLabel ? <span className="gl-tab-label">{tab.label}</span> : null}
    </button>
  );
}

/**
 * Tiroir « Plus » de la navigation mobile G&L : feuille basse partagée (`BottomSheet`),
 * onglets restants en grille dans le corps ; choisir un onglet referme le tiroir.
 */
export function GLMobileNavDrawer({
  open,
  onClose,
  tabs,
  activeTab,
  onTabChange,
  tabIdPrefix,
  panelIdPrefix,
  peint = false,
}) {
  function handleSelect(tabId) {
    onTabChange(tabId);
    onClose();
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Navigation"
      closeLabel="Fermer le menu"
      className="gl-nav-drawer"
      overlayClassName="gl-nav-drawer-overlay"
      initialSnap="half"
    >
      <div className="gl-nav-drawer-tabs" role="tablist" aria-label="Tous les onglets">
        {tabs.map((tab) => (
          <GlNavTabButton
            key={tab.id}
            tab={tab}
            activeTab={activeTab}
            onTabChange={handleSelect}
            tabIdPrefix={tabIdPrefix}
            panelIdPrefix={panelIdPrefix}
            className="gl-nav-drawer-tab"
            peint={peint}
          />
        ))}
      </div>
    </BottomSheet>
  );
}

export function GLNavTabButton(props) {
  return <GlNavTabButton {...props} />;
}

/**
 * Barre du bas d'un téléphone. Compte d'un élève (`DEC-111`, lot compte-1) : ses cinq onglets,
 * sans « Plus » ni feuille « Navigation » — `onOpenDrawer` absent. Le staff, qui en a davantage,
 * garde trois onglets épinglés et « Plus ».
 */
export function GLBottomNav({
  primaryTabs,
  overflowCount = 0,
  activeTab,
  onTabChange,
  onOpenDrawer = null,
  tabIdPrefix,
  panelIdPrefix,
  peint = false,
  /**
   * « Plus » est en surbrillance quand l'onglet affiché est l'un de ceux du tiroir. `null` : tout
   * onglet qui n'est pas épinglé (comportement d'avant).
   */
  moreActive = null,
}) {
  const avecPlus = typeof onOpenDrawer === 'function';
  const showMoreActive =
    moreActive == null ? primaryTabs.every((tab) => tab.id !== activeTab) : !!moreActive;
  return (
    // Le repère `nav` autour de la liste d'onglets : `role="tablist"` posé sur `<nav>` l'effaçait.
    <nav className="gl-bottom-nav-repere" aria-label="Navigation du jeu">
      <div
        className={`gl-bottom-nav${avecPlus ? '' : ' gl-bottom-nav--tous'}`}
        role="tablist"
        aria-label="Navigation principale"
        data-onglets={primaryTabs.length}
      >
        {primaryTabs.map((tab) => (
          <GlNavTabButton
            key={tab.id}
            tab={tab}
            activeTab={activeTab}
            onTabChange={onTabChange}
            tabIdPrefix={tabIdPrefix}
            panelIdPrefix={panelIdPrefix}
            className="gl-bottom-nav-item"
            showLabel
            peint={peint}
          />
        ))}
        {avecPlus ? (
          <button
            type="button"
            className={`gl-bottom-nav-item gl-bottom-nav-more${showMoreActive ? ' is-active' : ''}`}
            aria-label={`Plus d'onglets${overflowCount > 0 ? ` (${overflowCount} disponibles)` : ''}`}
            aria-haspopup="dialog"
            onClick={onOpenDrawer}
          >
            <span className="gl-tab-icon foretmap-emoji-text-mixed" aria-hidden>
              ⋯
            </span>
            <span className="gl-tab-label">Plus</span>
          </button>
        ) : null}
      </div>
    </nav>
  );
}
