import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

/**
 * O7 (audit « shared » du 20/12/2026) — les copies de G&L passent par `copyTextToClipboard` :
 * repli quand le navigateur refuse `navigator.clipboard` (salle en HTTP, tablette ancienne), et
 * échec toujours annoncé.
 */

vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: vi.fn() }));
vi.mock('../../src/gl/components/admin/content-library/GLContentLibraryConsultSection.jsx', () => ({
  GLContentLibraryConsultSection: ({ onPickUrl }) => (
    <button type="button" onClick={() => onPickUrl('/uploads/gl/marais.jpg')}>
      Choisir le média
    </button>
  ),
}));

import { apiGL } from '../../src/gl/services/apiGL.js';
import { GLPlayerCredentialsTable } from '../../src/gl/components/admin/GLPlayerCredentialsTable.jsx';
import { GLContentLibraryView } from '../../src/gl/components/admin/GLContentLibraryView.jsx';
import { GLSpellTenirEditor } from '../../src/gl/components/admin/GLSpellTenirEditor.jsx';
import { GLPlateauMapEditor } from '../../src/gl/components/GLPlateauMapEditor.jsx';

const clipboardAvant = navigator.clipboard;
const execCommandAvant = document.execCommand;
let copies;

/** `navigator.clipboard` refuse ; le repli `execCommand` réussit ou échoue selon le test. */
function installerPressePapiers({ repli }) {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockRejectedValue(new Error('NotAllowedError')) },
    configurable: true,
  });
  document.execCommand = vi.fn(() => {
    // `copyTextToClipboard` pose une zone de texte hors écran : c'est elle qui est copiée.
    if (repli) copies.push(document.querySelector('body > textarea[readonly]')?.value);
    return repli;
  });
}

beforeEach(() => {
  copies = [];
  vi.mocked(apiGL).mockReset();
  vi.mocked(apiGL).mockResolvedValue({});
});

afterEach(() => {
  Object.defineProperty(navigator, 'clipboard', { value: clipboardAvant, configurable: true });
  document.execCommand = execCommandAvant;
});

const IDENTIFIANTS = [{ row: 2, pseudo: 'aurore', password: 'k7mnp2q4rs', generated: true }];

describe('identifiants des joueurs', () => {
  test('le repli copie pseudo et mot de passe', async () => {
    installerPressePapiers({ repli: true });
    render(<GLPlayerCredentialsTable credentials={IDENTIFIANTS} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copier pseudo + mot de passe' }));
    expect(await screen.findByRole('button', { name: 'Copié !' })).toBeInTheDocument();
    expect(copies).toEqual(['aurore\tk7mnp2q4rs']);
  });

  test('un échec est annoncé, avec les deux autres façons de garder les mots de passe', async () => {
    installerPressePapiers({ repli: false });
    render(<GLPlayerCredentialsTable credentials={IDENTIFIANTS} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copier pseudo + mot de passe' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Copie impossible.*CSV/);
    expect(screen.queryByRole('button', { name: 'Copié !' })).toBeNull();
  });
});

describe('bibliothèque de contenus', () => {
  test('repli réussi : « URL du média copiée »', async () => {
    installerPressePapiers({ repli: true });
    render(<GLContentLibraryView />);
    fireEvent.click(screen.getByRole('button', { name: 'Choisir le média' }));
    expect(await screen.findByText('URL du média copiée')).toBeInTheDocument();
    expect(copies).toEqual(['/uploads/gl/marais.jpg']);
  });

  test('échec : le message le dit et donne l’adresse à recopier', async () => {
    installerPressePapiers({ repli: false });
    render(<GLContentLibraryView />);
    fireEvent.click(screen.getByRole('button', { name: 'Choisir le média' }));
    expect(
      await screen.findByText('Copie impossible. URL du média : /uploads/gl/marais.jpg'),
    ).toBeInTheDocument();
  });
});

describe('entrée sorts.json', () => {
  const entree = { spell_code: 'SL036', nom: 'Farce' };

  test.each([
    [true, /Entrée copiée/, /Copie impossible/],
    [false, /Copie impossible/, /Entrée copiée/],
  ])('repli %s : un seul message, le bon', async (repli, attendu, absent) => {
    installerPressePapiers({ repli });
    vi.mocked(apiGL).mockResolvedValue({
      spell: { ...entree, cout: 1, ressource: 'gemmes', fenetre: 'jeu', execution: 'auto' },
      dansFichier: true,
      entreeFichier: entree,
    });
    render(<GLSpellTenirEditor code="SL036" />);
    const bouton = await screen.findByRole('button', { name: /Copier l’entrée sorts\.json/ });
    await waitFor(() => expect(bouton).toBeEnabled());
    fireEvent.click(bouton);
    expect(await screen.findByText(attendu)).toBeInTheDocument();
    expect(screen.queryByText(absent)).toBeNull();
  });
});

describe('zones du plateau', () => {
  test('repli réussi : le JSON est copié', async () => {
    installerPressePapiers({ repli: true });
    render(
      <GLPlateauMapEditor
        zones={[]}
        onZonesChange={vi.fn()}
        mapGestures={{}}
        plateauNumber={1}
        showMarkers={false}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Copier JSON' }));
    expect(await screen.findByText('JSON copié dans le presse-papiers')).toBeInTheDocument();
    expect(copies).toHaveLength(1);
  });
});

test('aucun composant de src/gl n’appelle navigator.clipboard directement', () => {
  const racine = path.resolve(process.cwd(), 'src/gl');
  const fautifs = fs
    .readdirSync(racine, { recursive: true })
    .filter((f) => /\.jsx?$/.test(f))
    .filter((f) => /navigator\.clipboard/.test(fs.readFileSync(path.join(racine, f), 'utf8')));
  expect(fautifs).toEqual([]);
});
