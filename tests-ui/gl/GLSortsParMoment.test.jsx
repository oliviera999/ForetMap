import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { GLSortsParMoment } from '../../src/gl/components/tenir/GLSortsParMoment.jsx';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

const moments = [
  {
    key: 'avant',
    label: 'Avant de lancer',
    sorts: [
      {
        code: 'SL042',
        nom: 'Sentier',
        cout: 2,
        ressource: 'gemmes',
        ouvert: true,
        effetCourt: 'la prochaine case Souffle n’a pas d’effet',
      },
    ],
  },
  {
    key: 'apres',
    label: 'Après le jet',
    sorts: [
      {
        code: 'SL002',
        nom: 'Progression',
        cout: 1,
        ressource: 'gemmes',
        ouvert: false,
        message:
          'Ce sort se lance en phase « jeu », juste après le jet de l’équipe — avant tout autre geste de l’équipe.',
      },
    ],
  },
];

describe('GLSortsParMoment — sorts rangés par moment du tour', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ teamId: 2, moments });
  });

  test('un titre par moment ; un sort hors fenêtre reste visible, grisé, avec son message', async () => {
    const onJeter = vi.fn();
    render(<GLSortsParMoment gameId={7} onJeter={onJeter} />);
    await waitFor(() => screen.getByText('Avant de lancer'));
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/sorts');
    expect(screen.getByText('Après le jet')).toBeTruthy();
    // M10 : jeter un sort est le geste de l'Assistante ou de l'Assistant.
    expect(screen.getByText('C’est le moment de l’Assistante ou de l’Assistant.')).toBeTruthy();

    // Le prix par `GLSortPrix` (DEC-114) : la gemme dessinée est décorative, « gemmes » se lit.
    const ouvert = screen.getByRole('button', { name: /Sentier · 2 gemmes/ });
    expect(within(ouvert).getByTestId('gl-gemme')).toBeTruthy();
    expect(ouvert.disabled).toBe(false);
    fireEvent.click(ouvert);
    expect(onJeter).toHaveBeenCalledWith('SL042');

    const ferme = screen.getByRole('button', { name: /Progression/ });
    expect(ferme.disabled).toBe(true);
    expect(screen.getByText(/avant tout autre geste de l’équipe/)).toBeTruthy();
    fireEvent.click(ferme);
    expect(onJeter).toHaveBeenCalledTimes(1);
  });

  test('l’effet sous le bouton, avec sa majuscule ; la liste est amenée à l’écran une seule fois', async () => {
    const amener = vi.fn();
    const avant = window.HTMLElement.prototype.scrollIntoView;
    window.HTMLElement.prototype.scrollIntoView = amener;
    try {
      const { rerender } = render(<GLSortsParMoment gameId={7} refreshKey="a" />);
      const effet = await screen.findByText('La prochaine case Souffle n’a pas d’effet');
      expect(effet.tagName).toBe('P');
      expect(effet.previousElementSibling).toBe(screen.getByRole('button', { name: /Sentier/ }));
      expect(amener).toHaveBeenCalledTimes(1);
      expect(amener.mock.contexts[0]).toBe(screen.getByTestId('gl-sorts-moments'));
      rerender(<GLSortsParMoment gameId={7} refreshKey="b" />);
      await waitFor(() => expect(apiGlMock).toHaveBeenCalledTimes(2));
      expect(amener).toHaveBeenCalledTimes(1);
    } finally {
      window.HTMLElement.prototype.scrollIntoView = avant;
    }
  });

  test('`conseil={false}` (carte du moment, qui a sa plaque de rôle) : pas de « C’est le moment de… »', async () => {
    render(<GLSortsParMoment gameId={7} conseil={false} onJeter={vi.fn()} />);
    await waitFor(() => screen.getByText('Avant de lancer'));
    expect(screen.queryByText(/C’est le moment de/)).toBeNull();
  });

  test('le prof lit les sorts d’une équipe ; une clé de rafraîchissement relit les fenêtres', async () => {
    const { rerender } = render(<GLSortsParMoment gameId={7} teamId={3} refreshKey="1:jeu:4" />);
    await waitFor(() => screen.getByText('Avant de lancer'));
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/sorts?teamId=3');
    rerender(<GLSortsParMoment gameId={7} teamId={3} refreshKey="1:jeu:5" />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalledTimes(2));
  });
});
