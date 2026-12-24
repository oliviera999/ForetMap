import { useMemo } from 'react';
import { resolveRoleText } from '../constants/help';
import { hasDiscoveryTour } from '../constants/discoveryTour';
import { useTour } from '../contexts/TourContext.jsx';
import { usePublicSettings } from '../contexts/PublicSettingsContext.jsx';
import { HelpDock } from '../shared/help/HelpDock.jsx';
import { resolveHelpChrome } from '../utils/helpResolve.js';

/** Classes de ForêtMap, posées en plus des classes neutres du dock. */
const HELP_PANEL_CLASSES = Object.freeze({
  title: 'fm-help-panel__title',
  titleText: 'fm-help-panel__title-text',
  portrait: 'fm-help-panel__portrait',
  actions: 'fm-help-panel__actions',
  tourCta: 'btn btn-primary btn-sm fm-help-panel__tour-cta',
  closeCta: 'btn btn-ghost btn-sm',
  dismissCta: 'btn btn-secondary btn-sm',
});

/**
 * Aide « ? » d'un écran de ForêtMap : le dock partagé avec G&L et le Plan, nourri par le
 * registre d'aide. Propre à ForêtMap : « Ne plus afficher », la mémoire et les métriques de
 * `useHelp` (le bouton pulse jusqu'à « Ne plus afficher », pas jusqu'à la première ouverture).
 *
 * Les textes du cadre (préfixe, « Fermer », « Ne plus afficher ») viennent des réglages quand
 * l'écran ne les passe pas.
 */
function HelpPanel({
  sectionId,
  title,
  entries = [],
  isTeacher = false,
  isPulsing = false,
  panelTitlePrefix,
  closeButtonText,
  dismissButtonText,
  onMarkSeen,
  onOpen,
  onDismiss,
}) {
  const tour = useTour();
  const publicSettings = usePublicSettings();
  const chrome = resolveHelpChrome(publicSettings);

  const visibleEntries = useMemo(() => {
    return (entries || [])
      .map((entry) => resolveRoleText(entry, isTeacher))
      .map((text) => String(text || '').trim())
      .filter(Boolean);
  }, [entries, isTeacher]);

  if (visibleEntries.length === 0) return null;

  const canRunTour = hasDiscoveryTour(sectionId, isTeacher);

  return (
    <HelpDock
      helpKey={sectionId}
      title={title}
      titlePrefix={panelTitlePrefix ?? chrome.panelTitlePrefix}
      body={
        <ul className="fm-help-panel__list">
          {visibleEntries.map((item) => (
            <li key={item} className="fm-help-panel__item">
              {item}
            </li>
          ))}
        </ul>
      }
      // Portrait décoratif : jamais dans le nom accessible du dialogue.
      narrator={publicSettings?.content?.help?.narrator || {}}
      onStartTour={canRunTour ? () => tour?.startTour?.(sectionId, { force: true }) : null}
      tourVariant="primary"
      tooltipText={canRunTour ? '' : title}
      closeLabel={closeButtonText ?? chrome.panelCloseCta}
      dismissLabel={dismissButtonText ?? chrome.panelDismissCta}
      pulsing={!!isPulsing}
      onOpen={onOpen}
      onDismiss={(key) => {
        onMarkSeen?.(key);
        onDismiss?.(key);
      }}
      className={null}
      overlayClassName="modal-overlay modal-overlay--help-panel"
      dialogClassName="log-modal fm-help-panel fade-in"
      classNames={HELP_PANEL_CLASSES}
    />
  );
}

export { HelpPanel };
