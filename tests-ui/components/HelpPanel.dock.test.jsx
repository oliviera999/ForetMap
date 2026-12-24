// O8 — l'aide de ForêtMap passe par le dock partagé (`shared/help/HelpDock`), sans rien perdre :
// « Ne plus afficher », métriques, pulsation tenue par `useHelp`, textes réglés par l'admin.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';

import { HelpPanel } from '../../src/components/HelpPanel.jsx';
import { PublicSettingsProvider } from '../../src/contexts/PublicSettingsContext.jsx';
import { useHelp } from '../../src/hooks/useHelp.js';

const startTour = vi.fn();
vi.mock('../../src/contexts/TourContext.jsx', () => ({ useTour: () => ({ startTour }) }));

const ENTRIES = [
  { text: 'Pour les élèves.', textTeacher: 'Pour les profs.' },
  { text: 'Pour tout le monde.' },
];

/** Un écran de ForêtMap : le panneau branché sur `useHelp`, comme la carte ou les tâches. */
function Ecran({ sectionId = 'map', isTeacher = false, ...props }) {
  const help = useHelp({ publicSettings: {}, isTeacher });
  return (
    <HelpPanel
      sectionId={sectionId}
      title="Aide carte"
      entries={ENTRIES}
      isTeacher={isTeacher}
      isPulsing={!help.hasSeenSection(sectionId)}
      onMarkSeen={help.markSectionSeen}
      onOpen={help.trackPanelOpen}
      onDismiss={help.trackPanelDismiss}
      {...props}
    />
  );
}

const rendre = (props = {}, settings = {}) =>
  render(
    <PublicSettingsProvider value={settings}>
      <Ecran {...props} />
    </PublicSettingsProvider>,
  );
const bouton = () => screen.getByRole('button', { name: "Ouvrir l'aide : Aide carte" });
const ouvrir = () => {
  fireEvent.click(bouton());
  return screen.getByRole('dialog', { name: 'Aide carte' });
};
const lire = (key) => JSON.parse(window.localStorage.getItem(key) || 'null');

describe('HelpPanel — dock partagé', () => {
  beforeEach(() => {
    window.localStorage.clear();
    startTour.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  test('la fenêtre est celle du dock partagé, avec les classes de ForêtMap', () => {
    rendre();
    const dialog = ouvrir();
    expect(dialog).toHaveClass('fm-help-dock-dialog', 'log-modal', 'fm-help-panel');
    expect(dialog.parentElement).toHaveClass('fm-modal-overlay', 'modal-overlay--help-panel');
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((n) => n.textContent),
    ).toEqual(['Pour les élèves.', 'Pour tout le monde.']);
  });

  test('l’infobulle dit ce que le bouton ouvre', () => {
    const { unmount } = rendre();
    fireEvent.focus(bouton());
    expect(screen.getByRole('tooltip')).toHaveTextContent('Aide et visite guidée de cet écran');
    unmount();
    // Une aide qui ne porte pas sur l'écran entier garde son propre nom.
    rendre({ sectionId: 'tasks-group-filter' });
    fireEvent.focus(bouton());
    expect(screen.getByRole('tooltip')).toHaveTextContent('Aide carte');
  });

  test('ouvrir ne fait pas taire le bouton ; « Ne plus afficher » si, et pour de bon', () => {
    const { unmount } = rendre();
    expect(bouton()).toHaveClass('is-pulsing');
    const dialog = ouvrir();
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Fermer' }).at(-1));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(bouton()).toHaveClass('is-pulsing');

    fireEvent.click(within(ouvrir()).getByRole('button', { name: 'Ne plus afficher' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(bouton()).not.toHaveClass('is-pulsing');
    expect(lire('foretmap_help_seen')).toEqual({ map: true });
    expect(lire('foretmap_help_metrics')).toMatchObject({
      panelOpenCount: 2,
      panelDismissCount: 1,
      bySection: { map: { openCount: 2, dismissCount: 1 } },
    });
    // Une seule mémoire : le dock n'écrit pas la sienne à côté.
    expect(Object.keys(window.localStorage).sort()).toEqual([
      'foretmap_help_metrics',
      'foretmap_help_seen',
    ]);
    unmount();
    rendre();
    expect(bouton()).not.toHaveClass('is-pulsing');
  });

  test('visite guidée : proposée là où elle existe, relancée même déjà vue', () => {
    const { unmount } = rendre();
    fireEvent.click(within(ouvrir()).getByRole('button', { name: '▶ Visite guidée' }));
    expect(startTour).toHaveBeenCalledWith('map', { force: true });
    expect(screen.queryByRole('dialog')).toBeNull();
    unmount();
    rendre({ sectionId: 'tasks-group-filter' });
    expect(within(ouvrir()).queryByRole('button', { name: '▶ Visite guidée' })).toBeNull();
  });

  test('les textes réglés par l’admin valent sur tous les écrans, sans que chacun les passe', () => {
    rendre(
      {},
      {
        content: {
          help: {
            registry: {
              chrome: {
                panelTitlePrefix: '🌿',
                panelCloseCta: 'J’ai lu',
                panelDismissCta: 'Compris',
              },
            },
          },
        },
      },
    );
    const dialog = ouvrir();
    expect(within(dialog).getByRole('heading')).toHaveTextContent('🌿 Aide carte');
    expect(within(dialog).getAllByRole('button', { name: 'J’ai lu' }).length).toBe(2);
    expect(within(dialog).getByRole('button', { name: 'Compris' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Fermer' })).toBeNull();
  });

  test('Échap ferme et rend le focus au bouton « ? »', async () => {
    rendre();
    bouton().focus();
    const dialog = ouvrir();
    await act(async () => {
      fireEvent.keyDown(dialog, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(bouton()).toHaveFocus();
  });
});
