import { useState } from 'react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

// Mécanique commune des popovers de fiche (audit du 20/12/2026, E1) : mêmes attentes pour les
// quatre fiches à fermeture animée, et le verrou de défilement du lexique du lore (reliquat B17).

const apiMock = vi.fn();
vi.mock('../../src/services/api', () => ({
  api: (...args) => apiMock(...args),
  getAuthToken: () => '',
  AccountDeletedError: class AccountDeletedError extends Error {},
}));
const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

import { GlossaryPopover } from '../../src/components/pedago/GlossaryPopover.jsx';
import { GLGlossaryPopover } from '../../src/gl/components/GLGlossaryPopover.jsx';
import { GLLoreGlossaryPopover } from '../../src/gl/components/GLLoreGlossaryPopover.jsx';
import { GLSpellPopover } from '../../src/gl/components/GLSpellPopover.jsx';
import { GLSpellCastResultPopover } from '../../src/gl/components/GLSpellCastResultPopover.jsx';
import { getBodyScrollLockCount } from '../../src/shared/platform/bodyScrollLock.js';
import { resetPrefersReducedMotionForTests } from '../../src/shared/hooks/usePrefersReducedMotion.js';

const CAST_RESULT = { spellCode: 'SORT', spellName: 'Sort lancé', casters: [] };

const POPOVERS = [
  ['GlossaryPopover', (props) => <GlossaryPopover glossaryCode="FM_ECO" {...props} />],
  ['GLGlossaryPopover', (props) => <GLGlossaryPopover glossaryCode="GL0001" {...props} />],
  ['GLSpellPopover', (props) => <GLSpellPopover spellCode="SORT" {...props} />],
  [
    'GLSpellCastResultPopover',
    (props) => <GLSpellCastResultPopover result={CAST_RESULT} {...props} />,
  ],
];

function setReducedMotion(reduced) {
  window.matchMedia = vi.fn((query) => ({
    matches: reduced,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  resetPrefersReducedMotionForTests();
}

async function wait(ms) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/** Un bouton ouvre la fiche ; `onClose` la ferme, comme dans les écrans. */
function Host({ renderPopover, onClose }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Ouvrant
      </button>
      {renderPopover({
        open,
        onClose: () => {
          onClose?.();
          setOpen(false);
        },
      })}
    </>
  );
}

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  vi.useFakeTimers();
  setReducedMotion(false);
  apiMock.mockReset().mockResolvedValue({});
  apiGlMock.mockReset().mockResolvedValue({});
});

afterEach(() => {
  vi.useRealTimers();
  window.matchMedia = originalMatchMedia;
  resetPrefersReducedMotionForTests();
});

async function openHost(renderPopover) {
  const onClose = vi.fn();
  const view = render(<Host renderPopover={renderPopover} onClose={onClose} />);
  const opener = screen.getByRole('button', { name: 'Ouvrant' });
  opener.focus();
  fireEvent.click(opener);
  await wait(0);
  return { ...view, onClose, opener, dialog: screen.getByRole('dialog') };
}

describe.each(POPOVERS)('%s — ouverture et fermeture', (_name, renderPopover) => {
  test('Échap : fermeture animée, focus rendu à l’ouvrant, défilement rendu', async () => {
    const { onClose, opener, dialog } = await openHost(renderPopover);
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(dialog.parentElement).toHaveClass('is-closing');
    await wait(199);
    expect(onClose).not.toHaveBeenCalled();
    expect(document.body.style.overflow).toBe('hidden');
    await wait(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(document.body.style.overflow).toBe('');
    expect(getBodyScrollLockCount()).toBe(0);
  });

  test('clic à l’extérieur : ferme ; clic dans le panneau : non', async () => {
    const { onClose, dialog } = await openHost(renderPopover);
    fireEvent.click(dialog);
    await wait(300);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(dialog.parentElement);
    await wait(200);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('deux demandes de fermeture n’en font qu’une', async () => {
    const { onClose, dialog } = await openHost(renderPopover);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(dialog.parentElement);
    await wait(500);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('mouvement réduit : fermeture immédiate, sans classe d’animation', async () => {
    setReducedMotion(true);
    const { onClose, dialog, opener } = await openHost(renderPopover);
    expect(dialog).not.toHaveClass('animate-pop');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  test('démontage pendant l’animation : défilement rendu, aucune fermeture tardive', async () => {
    const { onClose, unmount } = await openHost(renderPopover);
    fireEvent.keyDown(document, { key: 'Escape' });
    await wait(100);
    unmount();
    expect(document.body.style.overflow).toBe('');
    expect(getBodyScrollLockCount()).toBe(0);
    await wait(500);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('popovers imbriqués', () => {
  test('Échap ferme celui du dessus, le défilement reste bloqué jusqu’au dernier', async () => {
    const spellClose = vi.fn();
    const glossaryClose = vi.fn();
    const Page = ({ spell, glossary }) => (
      <>
        <GLSpellPopover open={spell} spellCode="SORT" onClose={spellClose} />
        <GLGlossaryPopover open={glossary} glossaryCode="GL0001" onClose={glossaryClose} />
      </>
    );
    const view = render(<Page spell glossary={false} />);
    await wait(0);
    const inSpell = document.activeElement;
    expect(document.querySelector('.gl-spell-popover__panel').contains(inSpell)).toBe(true);
    view.rerender(<Page spell glossary />);
    await wait(0);

    fireEvent.keyDown(document, { key: 'Escape' });
    await wait(200);
    expect(glossaryClose).toHaveBeenCalledTimes(1);
    expect(spellClose).not.toHaveBeenCalled();

    view.rerender(<Page spell glossary={false} />);
    await wait(0);
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.activeElement).toBe(inSpell);

    fireEvent.keyDown(document, { key: 'Escape' });
    await wait(200);
    expect(spellClose).toHaveBeenCalledTimes(1);
    view.rerender(<Page spell={false} glossary={false} />);
    expect(document.body.style.overflow).toBe('');
  });
});

describe('réouverture pendant la fermeture', () => {
  test('un autre code demandé pendant l’animation garde la fiche ouverte', async () => {
    const onClose = vi.fn();
    const view = render(<GLGlossaryPopover open glossaryCode="GL0001" onClose={onClose} />);
    await wait(0);
    fireEvent.keyDown(document, { key: 'Escape' });
    await wait(100);
    view.rerender(<GLGlossaryPopover open glossaryCode="GL0002" onClose={onClose} />);
    await wait(500);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog').parentElement).not.toHaveClass('is-closing');
  });
});

describe('reliquats de B17', () => {
  test('glossaire G&L : sans code, le lien vers le glossaire complet ferme sans rien ouvrir', async () => {
    const onClose = vi.fn();
    const onOpenFullGlossary = vi.fn();
    render(
      <GLGlossaryPopover
        open
        glossaryCode={null}
        onClose={onClose}
        onOpenFullGlossary={onOpenFullGlossary}
      />,
    );
    await wait(0);
    fireEvent.click(screen.getByRole('button', { name: /Voir tous les mots de la nature/ }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenFullGlossary).not.toHaveBeenCalled();
  });

  test('lexique du lore : le défilement de la page est bloqué, puis rendu', async () => {
    const view = render(<GLLoreGlossaryPopover open loreCode="LR001" onClose={vi.fn()} />);
    await wait(0);
    expect(document.body.style.overflow).toBe('hidden');
    view.rerender(<GLLoreGlossaryPopover open={false} loreCode={null} onClose={vi.fn()} />);
    expect(document.body.style.overflow).toBe('');

    view.rerender(<GLLoreGlossaryPopover open loreCode="LR001" onClose={vi.fn()} />);
    await wait(0);
    view.unmount();
    expect(document.body.style.overflow).toBe('');
    expect(getBodyScrollLockCount()).toBe(0);
  });
});
