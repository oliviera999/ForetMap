import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { DialogShell } from '../../src/shared/components/DialogShell.jsx';
import { DepartContext } from '../../src/shared/components/departContext.js';
import { DEPART_MS, DepartEnDouceur } from '../../src/shared/components/DepartEnDouceur.jsx';
import { brancherLesAnimations } from '../gl/animationsDeTest.js';

let animations;
beforeEach(() => {
  vi.useFakeTimers();
  animations = brancherLesAnimations();
});
afterEach(() => {
  document.querySelectorAll('.fm-depart').forEach((e) => e.remove());
  animations.debrancher();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const copie = () => document.querySelector('.fm-depart');
/** `queueMicrotask` : la copie se pose juste après le démontage. */
const laisserPartir = () => act(async () => {});

const app = (
  open,
  { depart = DepartEnDouceur, classe, children = <p id="texte">Bonjour</p> } = {},
) => (
  <DepartContext.Provider value={depart}>
    <DialogShell open={open} ariaLabel="Une fiche" overlayClassName={classe}>
      {children}
    </DialogShell>
  </DepartContext.Provider>
);

describe('DepartEnDouceur — une fenêtre s’efface au lieu de disparaître', () => {
  test('la vraie fenêtre est partie tout de suite ; une copie inerte s’efface, puis s’en va', async () => {
    const { rerender } = render(app(true));
    expect(copie()).toBeNull();
    rerender(app(false));
    await laisserPartir();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(copie()).toHaveTextContent('Bonjour');
    expect(copie()).toHaveAttribute('inert');
    expect(copie()).toHaveAttribute('aria-hidden', 'true');
    // Rien ne se retrouve en double, ni par un identifiant, ni par un rôle.
    expect(copie().querySelector('[id], [role], [data-testid]')).toBeNull();
    expect(animations.jouees).toHaveLength(1);
    act(() => vi.advanceTimersByTime(DEPART_MS));
    expect(copie()).toBeNull();
  });

  test('un formulaire garde ce qu’on y a choisi', async () => {
    const formulaire = (
      <>
        <textarea defaultValue="" aria-label="Texte" />
        <select aria-label="Liste" defaultValue="b">
          <option value="a">A</option>
          <option value="b">B</option>
        </select>
      </>
    );
    const { rerender } = render(app(true, { children: formulaire }));
    screen.getByLabelText('Texte').value = 'écrit à la main';
    rerender(app(false, { children: formulaire }));
    await laisserPartir();
    expect(copie().querySelector('textarea').value).toBe('écrit à la main');
    expect(copie().querySelector('select').value).toBe('b');
  });

  test('rien ne s’efface quand seul le contenu change', async () => {
    const { rerender } = render(app(true, { children: <DepartEnDouceur key="1" /> }));
    rerender(app(true, { children: <DepartEnDouceur key="2" /> }));
    await laisserPartir();
    expect(copie()).toBeNull();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  test('une autre fenêtre s’ouvre : jamais l’ancienne par-dessus', async () => {
    const deux = (a, b) => (
      <>
        <div key="a">{app(a)}</div>
        <div key="b">{app(b)}</div>
      </>
    );
    // À sa place, d'un même geste.
    const { rerender } = render(deux(true, false));
    rerender(deux(false, true));
    await laisserPartir();
    expect(copie()).toBeNull();
    // Pendant qu'elle s'efface.
    rerender(deux(false, false));
    await laisserPartir();
    expect(copie()).not.toBeNull();
    rerender(deux(true, false));
    expect(copie()).toBeNull();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  test('une fenêtre qui a déjà joué sa sortie ne la rejoue pas', async () => {
    const classe = 'modal-overlay fm-is-exiting';
    const { rerender } = render(app(true, { classe }));
    rerender(app(false, { classe }));
    await laisserPartir();
    expect(copie()).toBeNull();
  });

  test('mouvement réduit : elle disparaît d’un coup', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    }));
    const { rerender } = render(app(true));
    rerender(app(false));
    await laisserPartir();
    expect(copie()).toBeNull();
  });

  test('sans application qui la demande (G&L, plan) : `DialogShell` se ferme comme avant', async () => {
    const { rerender } = render(app(true, { depart: null }));
    rerender(app(false, { depart: null }));
    await laisserPartir();
    expect(copie()).toBeNull();
    expect(animations.jouees).toHaveLength(0);
  });
});
