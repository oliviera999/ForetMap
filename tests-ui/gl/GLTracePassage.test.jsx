import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
  getGlSession: vi.fn(),
}));

import { apiGL, getGlSession } from '../../src/gl/services/apiGL.js';
import { GLTracePassage, traceText } from '../../src/gl/components/GLTracePassage.jsx';

const ELEVE = { token: 'tok', auth: { userType: 'gl_player', userId: '7' } };

/** Chantier G&L « décisions », contenu-5.6 : traces de passage, textes mot pour mot. */
const CAS = [
  {
    type: 'feuillet',
    ref: 'rep-I-01',
    un: "Quelqu'un de la caravane a déjà lu cette page.",
    quatre: '4 de la caravane ont déjà lu cette page.',
  },
  {
    type: 'species',
    ref: 'SP0001',
    un: "Quelqu'un de la caravane a déjà étudié cette espèce.",
    quatre: '4 de la caravane ont déjà étudié cette espèce.',
  },
];

describe('GLTracePassage', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
    vi.mocked(getGlSession).mockReset();
    vi.mocked(getGlSession).mockReturnValue(ELEVE);
  });

  for (const cas of CAS) {
    test(`${cas.type} : 4 → « ${cas.quatre} »`, async () => {
      vi.mocked(apiGL).mockResolvedValue({ count: 4 });
      render(<GLTracePassage type={cas.type} reference={cas.ref} />);
      expect(await screen.findByText(cas.quatre)).toBeInTheDocument();
      expect(apiGL).toHaveBeenCalledWith(`/api/gl/learning/traces/${cas.type}/${cas.ref}`);
    });

    test(`${cas.type} : 1 → « ${cas.un} »`, async () => {
      vi.mocked(apiGL).mockResolvedValue({ count: 1 });
      render(<GLTracePassage type={cas.type} reference={cas.ref} />);
      expect(await screen.findByText(cas.un)).toBeInTheDocument();
    });

    test(`${cas.type} : 0 → rien n’est rendu`, async () => {
      vi.mocked(apiGL).mockResolvedValue({ count: 0 });
      const { container } = render(<GLTracePassage type={cas.type} reference={cas.ref} />);
      await waitFor(() => expect(apiGL).toHaveBeenCalled());
      expect(container).toBeEmptyDOMElement();
      expect(screen.queryByTestId('gl-trace-passage')).not.toBeInTheDocument();
    });

    test(`${cas.type} : sans compte d’élève, aucun appel`, async () => {
      for (const session of [
        null,
        { token: 'tok', auth: { userType: 'gl_guest' } },
        { token: 'tok', auth: { userType: 'gl_admin' } },
      ]) {
        vi.mocked(getGlSession).mockReturnValue(session);
        const { container, unmount } = render(
          <GLTracePassage type={cas.type} reference={cas.ref} />,
        );
        expect(container).toBeEmptyDOMElement();
        unmount();
      }
      expect(apiGL).not.toHaveBeenCalled();
    });
  }

  test('traceText : 0 ou type inconnu → null', () => {
    expect(traceText('species', 0)).toBeNull();
    expect(traceText('lore_glossary', 3)).toBeNull();
    expect(traceText('feuillet', 2)).toBe('2 de la caravane ont déjà lu cette page.');
  });
});
