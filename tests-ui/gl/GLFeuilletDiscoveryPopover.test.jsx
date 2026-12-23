import { describe, test, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GLFeuilletDiscoveryPopover } from '../../src/gl/components/GLFeuilletDiscoveryPopover.jsx';

describe('GLFeuilletDiscoveryPopover', () => {
  test("affiche l'illustration quand imageUrl est présent", async () => {
    const imageUrl = '/uploads/media-library/image/scene-test.png';
    render(
      <GLFeuilletDiscoveryPopover
        open
        feuillet={{
          titre: 'Feuillet illustré',
          displayText: 'Texte du feuillet',
          imageUrl,
        }}
        onClose={() => {}}
      />,
    );
    await screen.findByText('Texte du feuillet');
    const img = document.querySelector('.gl-page-feuille__image img');
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe(imageUrl);
  });

  test("n'affiche pas d'illustration sans imageUrl", async () => {
    render(
      <GLFeuilletDiscoveryPopover
        open
        feuillet={{
          titre: 'Feuillet texte',
          displayText: 'Texte seul',
        }}
        onClose={() => {}}
      />,
    );
    expect(await screen.findByText('Texte seul')).toBeTruthy();
    expect(document.querySelector('.gl-page-feuille__image img')).toBeNull();
  });

  test('mêmes contrats de fermeture : « J’ai lu » marque puis ferme, la sortie ferme seulement', async () => {
    const onClose = vi.fn();
    const onMarkRead = vi.fn();
    const props = { feuillet: { titre: 'Page', displayText: 'Un mot.' }, onClose, onMarkRead };
    const { rerender } = render(<GLFeuilletDiscoveryPopover open {...props} />);
    fireEvent.click(await screen.findByRole('button', { name: 'J’ai lu' }));
    expect(onMarkRead).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(onMarkRead).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(2);
    rerender(<GLFeuilletDiscoveryPopover open={false} {...props} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<GLFeuilletDiscoveryPopover open showMarkRead={false} {...props} />);
    expect(screen.getByRole('dialog', { name: 'Page' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'J’ai lu' })).toBeNull();
  });
});
