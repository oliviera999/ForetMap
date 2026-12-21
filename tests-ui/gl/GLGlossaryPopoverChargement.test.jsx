import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { GLGlossaryPopover } from '../../src/gl/components/GLGlossaryPopover.jsx';

// Chargement de la fiche glossaire G&L (constat B17 de l'audit du 20/12/2026) : une seule requête
// par ouverture, un dialogue toujours nommé, une erreur annoncée. Codes propres à ce fichier : le
// cache des fiches est au niveau du module.

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
}));

import { apiGL } from '../../src/gl/services/apiGL.js';

function detail(code, terme) {
  return {
    term: { glossary_code: code, terme, categorie: 'biome', definition_courte: 'Définition.' },
    relatedTerms: [],
    relatedSpecies: [],
  };
}

describe('GLGlossaryPopover — chargement', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
  });

  afterEach(() => {
    document.body.classList.remove('gl-glossary-popover-open');
    document.body.style.overflow = '';
  });

  test('sans biomeSlugs (piste « Tenir à deux ») : une seule requête par ouverture', async () => {
    vi.mocked(apiGL).mockResolvedValue(detail('GL9001', 'Lisière'));
    render(<GLGlossaryPopover open glossaryCode="GL9001" lectureSeule onClose={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Lisière/ })).toBeInTheDocument();
    });
    expect(apiGL).toHaveBeenCalledTimes(1);
    expect(apiGL).toHaveBeenCalledWith('/api/gl/glossary/GL9001');
  });

  test('un tableau de biomes recréé à l’identique ne relance pas la requête', async () => {
    let resolve;
    vi.mocked(apiGL).mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    const { rerender } = render(
      <GLGlossaryPopover open glossaryCode="GL9002" biomeSlugs={['sahara']} onClose={vi.fn()} />,
    );
    rerender(
      <GLGlossaryPopover open glossaryCode="GL9002" biomeSlugs={['sahara']} onClose={vi.fn()} />,
    );
    resolve(detail('GL9002', 'Erg'));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Erg/ })).toBeInTheDocument();
    });
    expect(apiGL).toHaveBeenCalledTimes(1);
    expect(apiGL).toHaveBeenCalledWith('/api/gl/glossary/GL9002?biomeSlugs=sahara');
  });

  test('pendant le chargement, le dialogue garde un nom accessible', () => {
    vi.mocked(apiGL).mockImplementation(() => new Promise(() => {}));
    render(<GLGlossaryPopover open glossaryCode="GL9003" onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Glossaire scientifique' })).toBeInTheDocument();
  });

  test('une fiche introuvable est annoncée (role="alert")', async () => {
    vi.mocked(apiGL).mockRejectedValue(new Error('Fiche introuvable'));
    render(<GLGlossaryPopover open glossaryCode="GL9004" onClose={vi.fn()} />);
    const alerte = await screen.findByRole('alert');
    expect(alerte).toHaveTextContent('Fiche introuvable');
    expect(screen.getByRole('dialog', { name: 'Glossaire scientifique' })).toBeInTheDocument();
  });
});
