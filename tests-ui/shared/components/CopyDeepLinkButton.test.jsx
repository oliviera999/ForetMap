// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  CopyDeepLinkButton,
  DeepLinkShareFooter,
} from '../../../src/shared/components/CopyDeepLinkButton.jsx';

describe('CopyDeepLinkButton', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('ne rend rien sans URL', () => {
    const { container } = render(<CopyDeepLinkButton url="" />);
    expect(container).toBeEmptyDOMElement();
  });

  test('copie l’URL fournie au clic', async () => {
    const href = 'https://exemple.test/?fil=t1&message=p9';
    render(<CopyDeepLinkButton url={href} label="Copier le lien de cette discussion" />);
    const btn = screen.getByTestId('copy-deep-link');
    expect(btn).toHaveAttribute('aria-label', 'Copier le lien de cette discussion');
    fireEvent.click(btn);
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(href);
    });
    await waitFor(() => {
      expect(btn).toHaveAttribute('aria-label', 'Lien copié');
    });
  });

  test('le libellé ne s’écrit que sur demande (showLabel)', () => {
    const href = 'https://exemple.test/?lieu=cdi';
    const { rerender } = render(<CopyDeepLinkButton url={href} />);
    expect(screen.queryByText('Copier le lien')).toBeNull();
    rerender(<CopyDeepLinkButton url={href} showLabel />);
    expect(screen.getByText('Copier le lien')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copier le lien' })).toBeInTheDocument();
  });

  test('copie refusée : l’adresse s’écrit, et disparaît quand la copie passe', async () => {
    const href = 'https://exemple.test/?lieu=cdi';
    navigator.clipboard.writeText.mockRejectedValue(new Error('refus'));
    render(<CopyDeepLinkButton url={href} showLabel />);
    const btn = screen.getByTestId('copy-deep-link');
    fireEvent.click(btn);
    expect(await screen.findByRole('alert')).toHaveTextContent(`Copie impossible`);
    expect(screen.getByText(href)).toBeInTheDocument();
    expect(btn).toHaveAttribute('aria-label', 'Copier le lien');

    navigator.clipboard.writeText.mockResolvedValue(undefined);
    fireEvent.click(btn);
    await waitFor(() => expect(btn).toHaveAttribute('aria-label', 'Lien copié'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('DeepLinkShareFooter enveloppe le bouton', () => {
    render(
      <DeepLinkShareFooter
        url="https://exemple.test/?tache=42"
        label="Copier le lien de cette tâche"
      />,
    );
    expect(screen.getByTestId('copy-deep-link-footer')).toBeInTheDocument();
    expect(screen.getByTestId('copy-deep-link')).toBeInTheDocument();
  });
});
