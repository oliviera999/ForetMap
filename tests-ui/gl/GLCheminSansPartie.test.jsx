import { expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GLCheminSansPartie } from '../../src/gl/components/mj/GLCheminSansPartie.jsx';

test('« Le chemin » sans partie : une phrase et le bouton vers la console', () => {
  const ouvrir = vi.fn();
  render(<GLCheminSansPartie onOuvrirLaConsole={ouvrir} />);
  expect(screen.getByText(/Aucune partie n’est ouverte/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Ouvrir la console du prof' }));
  expect(ouvrir).toHaveBeenCalledTimes(1);
});

test('partie en train de se rouvrir : l’attente, pas « aucune partie »', () => {
  render(<GLCheminSansPartie chargement onOuvrirLaConsole={() => {}} />);
  expect(screen.getByRole('status')).toHaveTextContent('Chargement de la partie…');
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
