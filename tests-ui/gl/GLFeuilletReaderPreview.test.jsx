import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

// L'illustration charge un runtime d'assets GL (import lourd / async) : on la neutralise.
vi.mock('../../src/gl/components/GLFeuilletIllustration.jsx', () => ({
  GLFeuilletIllustration: () => null,
}));

import { GLFeuilletReaderPreview } from '../../src/gl/components/admin/GLFeuilletReaderPreview.jsx';

describe('GLFeuilletReaderPreview', () => {
  test('rend le titre et le texte (le texte de Sélène, comme l’élève)', () => {
    render(
      <GLFeuilletReaderPreview
        form={{
          feuillet_code: 'FE0001',
          titre: 'Le vieux chêne',
          incipit: 'Une histoire ancienne.',
          texte_accessible: 'Version accessible du récit.',
          texte: 'Version narrative intégrale.',
        }}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Le vieux chêne' })).toBeInTheDocument();
    // DEC-172 : l'élève lit le texte intégral ; le résumé ne le remplace pas.
    expect(screen.getByText('Version narrative intégrale.')).toBeInTheDocument();
    expect(screen.queryByText('Version accessible du récit.')).not.toBeInTheDocument();
  });

  test('titre et signature de la main de Sélène, comme sur la feuille (`DEC-202`)', () => {
    const form = { feuillet_code: 'ep-IV-08', titre: 'Allez', texte: 'Voilà.', signature: '— S.' };
    const { rerender } = render(<GLFeuilletReaderPreview form={form} />);
    expect(screen.getByRole('heading', { name: 'Allez' })).toHaveClass('gl-main-selene');
    expect(screen.getByTestId('gl-page-signature')).toHaveTextContent('— S.');
    rerender(<GLFeuilletReaderPreview form={{ ...form, signature: 'Sélène, forme gnome' }} />);
    expect(screen.queryByTestId('gl-page-signature')).toBeNull();
    rerender(
      <GLFeuilletReaderPreview form={{ ...form, texte: '', texte_accessible: 'Résumé.' }} />,
    );
    expect(screen.getByRole('heading', { name: 'Allez' })).not.toHaveClass('gl-main-selene');
    expect(screen.queryByTestId('gl-page-signature')).toBeNull();
    rerender(<GLFeuilletReaderPreview form={{ ...form, feuillet_code: 'plume-12' }} />);
    expect(screen.getByRole('heading', { name: 'Allez' })).not.toHaveClass('gl-main-selene');
    expect(screen.queryByTestId('gl-page-signature')).toBeNull();
  });

  test('affiche le message d’aperçu vide quand form est vide', () => {
    render(<GLFeuilletReaderPreview form={{}} />);
    expect(screen.getByText('Aperçu vide — renseignez le contenu.')).toBeInTheDocument();
  });
});
