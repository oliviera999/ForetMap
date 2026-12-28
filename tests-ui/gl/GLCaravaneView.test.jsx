import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GLCaravaneView } from '../../src/gl/components/GLCaravaneView.jsx';
import { GL_MODULE_DEFAULTS } from '../../src/gl/constants/modules.js';
import { filterGlSubTabs } from '../../src/gl/utils/glAppShellHelpers.js';

vi.mock('../../src/gl/components/GLMarketView.jsx', () => ({
  GLMarketView: () => <div data-testid="vue-marche" />,
}));
vi.mock('../../src/gl/components/GLPlayerJournalView.jsx', () => ({
  GLPlayerJournalView: ({ auth }) => <div data-testid="vue-journal">{auth?.displayName}</div>,
}));
vi.mock('../../src/gl/components/GLForumView.jsx', () => ({
  GLForumView: () => <div data-testid="vue-forum" />,
}));

const allModules = Object.fromEntries(Object.keys(GL_MODULE_DEFAULTS).map((k) => [k, true]));
const tout = filterGlSubTabs('caravane', allModules, { vitalityEnabled: true });

describe('GLCaravaneView — « La caravane » (lot ecrans-8)', () => {
  test('Le Marché, Mon journal, puis le Forum', async () => {
    const user = userEvent.setup();
    const onSubTabChange = vi.fn();
    render(
      <GLCaravaneView
        activeSubTab="market"
        onSubTabChange={onSubTabChange}
        subTabs={tout}
        includeMarket
      />,
    );
    expect(screen.getByRole('tablist', { name: 'La caravane' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((t) => t.textContent.replace(/^\P{L}+/u, ''))).toEqual([
      'Le Marché',
      'Mon journal',
      'Forum',
    ]);
    expect(screen.getByRole('tab', { name: /Le Marché/ })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByTestId('vue-marche')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Mon journal/ }));
    expect(onSubTabChange).toHaveBeenCalledWith('my-journal');
  });

  test('le journal de l’élève et le forum se montrent à leur sous-onglet', async () => {
    const { rerender } = render(
      <GLCaravaneView
        activeSubTab="my-journal"
        onSubTabChange={() => {}}
        subTabs={tout}
        auth={{ userType: 'gl_player', displayName: 'joueur-a' }}
      />,
    );
    // Le journal reçoit la session : son livre porte le nom du joueur connecté.
    expect(await screen.findByTestId('vue-journal')).toHaveTextContent('joueur-a');
    rerender(<GLCaravaneView activeSubTab="forum" onSubTabChange={() => {}} subTabs={tout} />);
    expect(await screen.findByTestId('vue-forum')).toBeInTheDocument();
  });

  test('modules éteints : le Forum et le Marché sont absents, jamais grisés', () => {
    const modules = { ...allModules, forumEnabled: false, marketEnabled: false };
    render(
      <GLCaravaneView
        activeSubTab="my-journal"
        onSubTabChange={() => {}}
        subTabs={filterGlSubTabs('caravane', modules, { vitalityEnabled: true })}
      />,
    );
    expect(screen.queryByRole('tab', { name: /Forum/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Marché/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(1);
    expect(document.querySelector('button[disabled]')).toBeNull();
  });

  test('prof hors aperçu : le Marché dit où le tester', () => {
    render(
      <GLCaravaneView
        activeSubTab="market"
        onSubTabChange={() => {}}
        subTabs={tout}
        includeMarket={false}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(/aperçu joueur/i);
    expect(screen.queryByTestId('vue-marche')).not.toBeInTheDocument();
  });
});
