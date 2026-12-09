import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GLJournalImportButton } from '../../src/gl/components/GLJournalImportButton.jsx';

vi.mock('../../src/gl/services/playerJournalAdapter.js', () => ({
  playerJournalAdapter: { importResource: vi.fn() },
}));

// DEC-118 : une seule action par ressource (« J'ai lu ») ; la phrase « Marque-le comme appris
// (parfois après un court quiz) pour l'ajouter à ton journal. » disparaît, l'ajout reste.
describe('GLJournalImportButton', () => {
  beforeEach(() => {
    localStorage.setItem('gl_session', JSON.stringify({ auth: { userType: 'gl_player' } }));
  });
  afterEach(() => {
    localStorage.removeItem('gl_session');
  });

  test('ressource pas encore lue : rien, pas de phrase d’explication', () => {
    const { container } = render(
      <GLJournalImportButton resourceType="species" resourceRef="SP1" learned={false} />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(document.body.textContent).not.toMatch(/Marque-le comme appris/);
  });

  test('ressource lue : l’ajout au journal reste', () => {
    render(<GLJournalImportButton resourceType="species" resourceRef="SP1" learned />);
    expect(
      screen.getByRole('button', { name: /Ajouter .* à mon journal|Ajouter à mon journal/ }),
    ).toBeInTheDocument();
  });
});
