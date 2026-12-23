import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { downloadGlFile } from '../../src/gl/utils/downloadGlFile.js';
import { GLPlayersImportPanel } from '../../src/gl/components/admin/GLPlayersImportPanel.jsx';
import {
  buildCredentialsCsv,
  credentialStatusLabel,
  countDistributablePasswords,
} from '../../src/gl/utils/glPlayerCredentials.js';

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: (...args) => apiGLMock(...args) }));
vi.mock('../../src/gl/utils/downloadGlFile.js', () => ({ downloadGlFile: vi.fn() }));

// E29 — marque factice : le nom affiché vient de `getBuildBrand()`, jamais d'une chaîne en dur.
globalThis.__FORETMAP_BRAND__ = { appName: 'Bois Vivant', glName: 'Royaume test' };

describe('glPlayerCredentials — mise en forme des identifiants restitués', () => {
  test('libellés de statut et CSV à distribuer', () => {
    const rows = [
      {
        pseudo: 'aurore',
        firstName: 'Aurore',
        lastName: 'Dupont',
        className: '6e A',
        password: 'abc',
        generated: true,
      },
      {
        pseudo: 'lea',
        firstName: 'Léa',
        lastName: 'Martin',
        className: '6e A',
        password: 'x"y',
        generated: false,
      },
      {
        pseudo: 'noe',
        firstName: 'Noé',
        lastName: 'Durand',
        className: '6e A',
        password: null,
        reusedExisting: true,
      },
    ];
    expect(credentialStatusLabel(rows[0])).toBe('Mot de passe généré');
    expect(credentialStatusLabel(rows[1])).toBe('Mot de passe du fichier');
    expect(credentialStatusLabel(rows[2])).toMatch(/existant/);
    expect(countDistributablePasswords(rows)).toBe(2);
    const csv = buildCredentialsCsv(rows);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('"Aurore";"Dupont";"6e A";"aurore";"abc";"Mot de passe généré"');
    expect(csv).toContain('"x""y"');
  });
});

describe('GLPlayersImportPanel — identifiants affichés une seule fois', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
  });

  test('après un import réel, le rapport liste pseudo + mot de passe des comptes créés', async () => {
    apiGLMock.mockResolvedValue({
      report: {
        totals: { received: 2, valid: 2, created: 2, skipped_invalid: 0, reused_existing: 1 },
        errors: [],
        credentials: [
          {
            row: 2,
            pseudo: 'aurore',
            firstName: 'Aurore',
            lastName: 'Dupont',
            className: '6e A',
            password: 'k7mnp2q4rs',
            generated: true,
          },
          {
            row: 3,
            pseudo: 'lea',
            firstName: 'Léa',
            lastName: 'Martin',
            className: '6e A',
            password: null,
            reusedExisting: true,
          },
        ],
      },
    });
    const onReload = vi.fn();
    render(<GLPlayersImportPanel onReload={onReload} />);

    const file = new File(['Prénom;Nom'], 'joueurs.csv', { type: 'text/csv' });
    const input = document.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Simulation/ }));
    fireEvent.click(screen.getByRole('button', { name: /Lancer l’import/i }));

    await waitFor(() => expect(apiGLMock).toHaveBeenCalled());
    expect(await screen.findByText('k7mnp2q4rs')).toBeInTheDocument();
    expect(screen.getByText('aurore')).toBeInTheDocument();
    expect(screen.getByText(/Comptes Bois Vivant existants rapprochés/i)).toBeInTheDocument();
    expect(screen.getByText(/existant \(mot de passe conservé\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Télécharger \(CSV\)/i })).toBeInTheDocument();
    expect(onReload).toHaveBeenCalled();
  });
});

/**
 * E29 (audit G&L 2026-12-01, lot I) — le rapport ne montrait ni la classe retenue ni le nombre de
 * lignes ignorées ; les erreurs portaient la clé technique (« className: ») et étaient coupées à
 * 20 sans total ; « ForetMap » était écrit en dur.
 */
async function runSimulation(report) {
  apiGLMock.mockResolvedValue({ report });
  render(<GLPlayersImportPanel onReload={vi.fn()} />);
  const file = new File(['Prénom;Nom'], 'joueurs.csv', { type: 'text/csv' });
  fireEvent.change(document.querySelector('input[type="file"]'), { target: { files: [file] } });
  fireEvent.click(screen.getByRole('button', { name: /Lancer l’import/i }));
  await screen.findByText(/Simulation terminée/);
}

describe('GLPlayersImportPanel — rapport lisible (E29)', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
  });

  test('classe retenue, lignes ignorées et libellés de champ en français', async () => {
    await runSimulation({
      totals: { received: 3, valid: 2, created: 0, skipped_invalid: 1, reused_existing: 0 },
      classes: [{ name: '6a', classId: 4, className: '6e A' }],
      errors: [{ row: 4, field: 'className', error: 'Classe inconnue' }],
      credentials: [],
    });
    expect(
      screen.getByText(
        (_, el) =>
          el?.tagName === 'LI' &&
          el.textContent === 'Classe retenue : 6e A (écrit « 6a » dans le fichier)',
      ),
    ).toBeInTheDocument();
    expect(document.querySelector('.gl-admin-import-report p').textContent).toContain(
      'Ignorées : 1',
    );
    expect(screen.getByText('Ligne 4 — Classe : Classe inconnue')).toBeInTheDocument();
    expect(screen.queryByText(/className/)).toBeNull();
  });

  test('plus de 20 erreurs : total annoncé, 20 premières affichées', async () => {
    const errors = Array.from({ length: 25 }, (_, i) => ({
      row: i + 2,
      field: 'pseudo',
      error: 'Pseudo requis',
    }));
    await runSimulation({
      totals: { received: 25, valid: 0, created: 0, skipped_invalid: 25, reused_existing: 0 },
      classes: [],
      errors,
      credentials: [],
    });
    expect(screen.getByText('25 erreurs (20 premières affichées)')).toBeInTheDocument();
    expect(screen.getAllByText(/— Pseudo : Pseudo requis/)).toHaveLength(20);
  });

  test('le nom du logiciel vient de la marque, pas d’un « ForetMap » écrit en dur', async () => {
    await runSimulation({
      totals: { received: 1, valid: 1, created: 0, skipped_invalid: 0, reused_existing: 0 },
      classes: [],
      errors: [],
      credentials: [],
    });
    expect(screen.getByText(/déjà inscrit à Bois Vivant/)).toBeInTheDocument();
    expect(screen.queryByText(/ForetMap/)).toBeNull();
  });
});

/** O10 (audit « shared » du 20/12/2026) — l'import des joueurs passe par le panneau partagé. */
describe('GLPlayersImportPanel — modèle, simulation, rapport (O10)', () => {
  const IDENTIFIANTS = {
    totals: { received: 1, valid: 1, created: 1, skipped_invalid: 0, reused_existing: 0 },
    errors: [],
    classes: [],
    credentials: [
      { row: 2, pseudo: 'aurore', firstName: 'Aurore', password: 'k7mnp2q4rs', generated: true },
    ],
  };
  const choisir = (nom) =>
    fireEvent.change(screen.getByLabelText('Fichier à importer'), {
      target: { files: [new File(['Prénom;Nom'], nom, { type: 'text/csv' })] },
    });
  const lancer = () => fireEvent.click(screen.getByRole('button', { name: 'Lancer l’import' }));

  beforeEach(() => {
    apiGLMock.mockReset();
    downloadGlFile.mockReset();
  });

  test('la simulation est cochée d’office : rien n’est écrit sans la décocher', async () => {
    apiGLMock.mockResolvedValue({ report: { ...IDENTIFIANTS, credentials: [] } });
    const onReload = vi.fn();
    render(<GLPlayersImportPanel onReload={onReload} />);
    expect(screen.getByRole('checkbox', { name: /Simulation/ })).toBeChecked();
    choisir('joueurs.csv');
    expect(screen.getByText('joueurs.csv')).toBeInTheDocument();
    lancer();
    expect(await screen.findByText('Simulation terminée.')).toBeInTheDocument();
    expect(apiGLMock).toHaveBeenCalledWith(
      '/api/gl/admin/players/import',
      'POST',
      expect.objectContaining({ fileName: 'joueurs.csv', dryRun: true }),
    );
    expect(onReload).not.toHaveBeenCalled();
  });

  test('choisir un autre fichier n’efface pas les mots de passe à distribuer', async () => {
    apiGLMock.mockResolvedValue({ report: IDENTIFIANTS });
    render(<GLPlayersImportPanel onReload={vi.fn()} />);
    choisir('6a.csv');
    fireEvent.click(screen.getByRole('checkbox', { name: /Simulation/ }));
    lancer();
    expect(await screen.findByText('k7mnp2q4rs')).toBeInTheDocument();
    choisir('6b.csv');
    expect(screen.getByText('k7mnp2q4rs')).toBeInTheDocument();
  });

  test('sans fichier : message, aucun appel ; échec du serveur : message affiché', async () => {
    render(<GLPlayersImportPanel onReload={vi.fn()} />);
    lancer();
    expect(screen.getByText('Sélectionnez un fichier CSV/XLSX')).toBeInTheDocument();
    expect(apiGLMock).not.toHaveBeenCalled();
    apiGLMock.mockRejectedValue(new Error('Fichier illisible'));
    choisir('joueurs.csv');
    lancer();
    expect(await screen.findByText('Fichier illisible')).toBeInTheDocument();
    expect(screen.queryByText('Sélectionnez un fichier CSV/XLSX')).toBeNull();
    expect(screen.getByRole('button', { name: 'Lancer l’import' })).toBeEnabled();
  });

  test.each([
    ['Modèle CSV', 'csv'],
    ['Modèle XLSX', 'xlsx'],
  ])('%s : téléchargé et confirmé', async (libelle, format) => {
    downloadGlFile.mockResolvedValue();
    render(<GLPlayersImportPanel onReload={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: libelle }));
    expect(await screen.findByText(`${libelle} téléchargé.`)).toBeInTheDocument();
    expect(downloadGlFile).toHaveBeenCalledWith(
      `/api/gl/admin/players/import/template?format=${format}`,
      `foretmap-gl-modele-joueurs.${format}`,
    );
  });

  test('les contrôles sont ceux du jeu, pas ceux de l’application forêt', () => {
    const { container } = render(<GLPlayersImportPanel onReload={vi.fn()} />);
    expect(container.querySelector('.btn')).toBeNull();
    expect(screen.getByRole('button', { name: 'Lancer l’import' })).toHaveClass('gl-btn');
  });
});
