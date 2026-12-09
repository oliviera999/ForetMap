import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GLCarnetView } from '../../src/gl/components/GLCarnetView.jsx';
import { GL_MODULE_DEFAULTS } from '../../src/gl/constants/modules.js';
import { filterGlSubTabs } from '../../src/gl/utils/glAppShellHelpers.js';

vi.mock('../../src/gl/components/GLSeleneCarnetView.jsx', () => ({
  GLSeleneCarnetView: () => <div data-testid="vue-mes-pages" />,
}));
vi.mock('../../src/gl/components/GLHistoryView.jsx', () => ({
  GLHistoryView: () => <div data-testid="vue-recit" />,
}));

const allModules = Object.fromEntries(Object.keys(GL_MODULE_DEFAULTS).map((k) => [k, true]));
const tout = filterGlSubTabs('carnet', allModules, { chasse: true });

const chasse = {
  busy: false,
  page: null,
  error: '',
  ouvrir: vi.fn(),
  carnet: {
    total: 2,
    tenues: 1,
    trouvees: 1,
    pages: [
      { zoneKey: 'z1', indice: 'Près de la source', etat: 'trouvee' },
      { zoneKey: 'z2', indice: 'Sous le grand chêne', etat: 'endormie' },
    ],
  },
};

describe('GLCarnetView — « Le carnet » (lot ecrans-8)', () => {
  test('trois sous-onglets, dans l’ordre, sous le nom « Le carnet »', () => {
    render(<GLCarnetView activeSubTab="pages-caravane" onSubTabChange={() => {}} subTabs={tout} />);
    const barre = screen.getByRole('tablist', { name: 'Le carnet' });
    expect(barre).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((t) => t.textContent.replace(/^\P{L}+/u, ''))).toEqual([
      'Les pages de la caravane',
      'Mes pages',
      'Le récit',
    ]);
  });

  test('« Pages de la caravane » montre le carnet de la chasse ; sans droit de lire, aucun bouton', () => {
    const { rerender } = render(
      <GLCarnetView
        activeSubTab="pages-caravane"
        onSubTabChange={() => {}}
        subTabs={tout}
        chasse={chasse}
      />,
    );
    expect(screen.getByTestId('gl-carnet-classe')).toBeInTheDocument();
    expect(screen.getByText(/1 page tenue sur 2/)).toBeInTheDocument();
    // Un geste fermé est absent, pas grisé.
    expect(screen.queryByRole('button', { name: 'Lire' })).not.toBeInTheDocument();

    rerender(
      <GLCarnetView
        activeSubTab="pages-caravane"
        onSubTabChange={() => {}}
        subTabs={tout}
        chasse={chasse}
        peutLire
      />,
    );
    expect(screen.getByRole('button', { name: 'Lire' })).toBeEnabled();
  });

  test('bascule vers « Mes pages » et « Le récit »', async () => {
    const user = userEvent.setup();
    const onSubTabChange = vi.fn();
    const { rerender } = render(
      <GLCarnetView activeSubTab="selene-carnet" onSubTabChange={onSubTabChange} subTabs={tout} />,
    );
    expect(screen.getByTestId('vue-mes-pages')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Le récit/ }));
    expect(onSubTabChange).toHaveBeenCalledWith('history');

    rerender(
      <GLCarnetView activeSubTab="history" onSubTabChange={onSubTabChange} subTabs={tout} />,
    );
    expect(await screen.findByTestId('vue-recit')).toBeInTheDocument();
  });

  test('sans partie « Tenir à deux » en cours : pas de sous-onglet « Pages de la caravane »', () => {
    render(
      <GLCarnetView
        activeSubTab="selene-carnet"
        onSubTabChange={() => {}}
        subTabs={filterGlSubTabs('carnet', allModules, { chasse: false })}
      />,
    );
    expect(screen.queryByRole('tab', { name: /Les pages de la caravane/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(2);
  });

  test('compte d’un élève, table allumée : sous-onglets sans emoji', () => {
    render(
      <GLCarnetView
        activeSubTab="selene-carnet"
        onSubTabChange={() => {}}
        subTabs={tout}
        sansEmoji
      />,
    );
    for (const tab of screen.getAllByRole('tab')) {
      expect(tab.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });
});
