import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const apiMock = vi.fn();
vi.mock('../../src/services/api', () => ({ api: (...args) => apiMock(...args) }));
const copyMock = vi.fn(async () => true);
vi.mock('../../src/shared/platform/clipboardText.js', () => ({
  copyTextToClipboard: (...args) => copyMock(...args),
}));

import { ComposeTeamsDialog } from '../../src/components/groups/ComposeTeamsDialog.jsx';
import { collectGroupStudents, teamWarningText } from '../../src/utils/groupTeams.js';

const eleve = (id, label, extra = {}) => ({
  user_id: id,
  user_type: 'student',
  user_label: label,
  is_active: true,
  ...extra,
});
const GROUPS = [
  {
    id: 'g1',
    name: '5e fictive',
    members: [
      eleve('u3', 'Zoé Test'),
      eleve('u1', 'Ana Test'),
      eleve('u9', 'Parti Test', { is_active: false }),
      { user_id: 'p1', user_type: 'teacher', user_label: 'Prof Test', is_active: true },
    ],
  },
  {
    id: 'g2',
    name: 'Demi-groupe',
    parent_group_id: 'g1',
    members: [eleve('u1', 'Ana Test'), eleve('u2', 'Élie Test')],
  },
  { id: 'g3', name: 'Autre', members: [eleve('u8', 'Ailleurs Test')] },
];
const RESULT = {
  group: { id: 'g1', name: '5e fictive' },
  seed: 'brume-1234',
  student_count: 3,
  teams: [
    { name: 'Équipe 1', members: [{ user_id: 'u1', label: 'Ana T.' }] },
    {
      name: 'Équipe 2',
      members: [
        { user_id: 'u2', label: 'Élie T.' },
        { user_id: 'u3', label: 'Zoé T.' },
      ],
    },
  ],
  warnings: [{ code: 'together', labels: ['Ana T.', 'Zoé T.'] }],
};

const mount = () =>
  render(<ComposeTeamsDialog group={GROUPS[0]} groups={GROUPS} onClose={vi.fn()} />);
const lastBody = () => apiMock.mock.calls.at(-1)[2];

beforeEach(() => {
  apiMock.mockReset();
  apiMock.mockResolvedValue(RESULT);
  copyMock.mockClear();
});
afterEach(() => cleanup());

describe('collectGroupStudents', () => {
  test('élèves actifs du groupe et de ses sous-groupes, une fois chacun, triés', () => {
    expect(collectGroupStudents(GROUPS, 'g1')).toEqual([
      { id: 'u1', label: 'Ana Test' },
      { id: 'u2', label: 'Élie Test' },
      { id: 'u3', label: 'Zoé Test' },
    ]);
  });
  test('demande non tenue : une phrase', () => {
    expect(teamWarningText({ code: 'apart', labels: ['A', 'B'] })).toBe(
      'A et B n’ont pas pu être séparés',
    );
  });
});

describe('ComposeTeamsDialog', () => {
  test('compose avec absents, « séparés » et participation, puis refait un tirage', async () => {
    mount();
    fireEvent.click(screen.getByLabelText('Zoé Test'));
    expect(screen.getByText(/Élèves présents \(2 sur 3\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Nombre d’équipes' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Nombre d’équipes' }), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByLabelText('Premier élève'), { target: { value: 'u1' } });
    fireEvent.change(screen.getByLabelText('Ensemble ou séparés'), { target: { value: 'apart' } });
    fireEvent.change(screen.getByLabelText('Second élève'), { target: { value: 'u2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }));
    fireEvent.click(screen.getByLabelText(/tâches validées/));
    fireEvent.click(screen.getByRole('button', { name: 'Composer les équipes' }));

    await screen.findByRole('button', { name: 'Refaire un tirage' });
    expect(apiMock).toHaveBeenCalledWith('/api/groups/g1/teams/compose', 'POST', {
      team_count: 2,
      absent_user_ids: ['u3'],
      together: [],
      apart: [['u1', 'u2']],
      balance: 'participation',
    });
    expect(screen.getByText('Ana T. et Zoé T. n’ont pas pu être mis ensemble.')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Refaire un tirage' }));
    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(2));
  });

  test('par défaut : quatre élèves au plus par équipe, équilibre sur la taille seule', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Composer les équipes' }));
    await screen.findByRole('button', { name: 'Imprimer' });
    expect(lastBody()).toMatchObject({ team_size: 4, balance: 'size', absent_user_ids: [] });
  });

  test('copie et feuille imprimée : équipes, prénom et initiale, rien d’autre', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Composer les équipes' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Copier' }));
    await screen.findByText('Équipes copiées.');
    expect(copyMock).toHaveBeenCalledWith(
      'Équipes — 5e fictive\nÉquipe 1 : Ana T.\nÉquipe 2 : Élie T., Zoé T.',
    );
    const sheet = screen.getByTestId('teams-print-sheet');
    expect(sheet.parentElement).toBe(document.body);
    expect(sheet.textContent).toBe('Équipes — 5e fictiveÉquipe 1Ana T.Équipe 2Élie T.Zoé T.');
  });

  test('changer un choix retire les équipes affichées', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Composer les équipes' }));
    await screen.findByRole('button', { name: 'Imprimer' });
    fireEvent.click(screen.getByLabelText('Ana Test'));
    expect(screen.queryByRole('button', { name: 'Imprimer' })).toBeNull();
    expect(screen.queryByTestId('teams-print-sheet')).toBeNull();
  });

  test('refus du serveur et nombre invalide', async () => {
    apiMock.mockRejectedValue(new Error('Pas assez d’élèves présents (3) pour former 9 équipes.'));
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Composer les équipes' }));
    expect(within(await screen.findByRole('alert')).getByText(/Pas assez/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '1' } });
    expect(screen.getByRole('button', { name: 'Composer les équipes' })).toBeDisabled();
  });
});
