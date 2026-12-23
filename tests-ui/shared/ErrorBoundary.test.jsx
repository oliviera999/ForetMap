// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ErrorBoundary } from '../../src/shared/components/ErrorBoundary.jsx';

/** Dernier filet des cinq entrées : message, bouton habillé partout, rechargement, journal. */

const BOOM = new Error('rendu cassé');
function Broken() {
  throw BOOM;
}

let consoleError;
beforeEach(() => {
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  consoleError.mockRestore();
});

describe('ErrorBoundary', () => {
  test('sans erreur : rend ses enfants tels quels', () => {
    render(
      <ErrorBoundary>
        <p>Contenu</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('Contenu')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(consoleError).not.toHaveBeenCalled();
  });

  test('erreur de rendu : message, journalisation et rechargement au clic', () => {
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Une erreur s’est produite.')).toBeTruthy();
    const logged = consoleError.mock.calls.find((args) => args[0] === 'ErrorBoundary:');
    expect(logged?.[1]).toBe(BOOM);
    expect(logged?.[2]?.componentStack).toContain('Broken');

    // jsdom ne sait pas recharger une page, et `location.reload` n'y est pas remplaçable : il
    // signale l'appel par une erreur « navigation » sur sa console virtuelle.
    const navigations = [];
    const onJsdomError = (e) => navigations.push(String(e?.message));
    globalThis.jsdom.virtualConsole.on('jsdomError', onJsdomError);
    fireEvent.click(screen.getByRole('button', { name: 'Recharger la page' }));
    globalThis.jsdom.virtualConsole.off('jsdomError', onJsdomError);
    expect(navigations).toEqual([expect.stringMatching(/navigation/i)]);
  });

  test('bouton : classes partagées, aucune classe propre à ForêtMap', () => {
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    const button = screen.getByRole('button', { name: 'Recharger la page' });
    expect([...button.classList].sort()).toEqual(['shared-btn', 'shared-btn--primary']);
  });
});

describe('les cinq entrées montent ErrorBoundary et chargent les styles de son bouton', () => {
  const ROOT = path.resolve(__dirname, '../..');
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  test.each([
    ['ForêtMap', 'src/main.jsx', 'src/index.css'],
    ['G&L', 'src/gl/main.jsx', 'src/gl/main.jsx'],
    ['Plan', 'src/plan/main.jsx', 'src/plan/main.jsx'],
    ['Plan des personnels', 'src/staff/main.jsx', 'src/staff/main.jsx'],
    ['Plan e-nov', 'src/enov/main.jsx', 'src/enov/main.jsx'],
  ])('%s', (_label, entry, styles) => {
    expect(read(entry)).toMatch(/from '[./]+\/shared\/components\/ErrorBoundary\.jsx'/);
    expect(read(entry)).toContain('<ErrorBoundary>');
    expect(read(styles)).toMatch(/import '[./]+\/shared\/styles\/shared-controls\.css'/);
  });
});
