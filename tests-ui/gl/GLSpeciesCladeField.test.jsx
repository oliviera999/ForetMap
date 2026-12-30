import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const apiGL = vi.hoisted(() => vi.fn());
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL }));

const { GLSpeciesCladeField } =
  await import('../../src/gl/components/admin/GLSpeciesCladeField.jsx');

describe('GLSpeciesCladeField', () => {
  beforeEach(() => {
    apiGL.mockReset();
  });

  test('propose les groupes et remonte le choix', async () => {
    apiGL.mockResolvedValue({ items: [{ id: 'oiseaux', parent_id: null, name: 'Oiseaux' }] });
    const onChange = vi.fn();
    render(<GLSpeciesCladeField value="" onChange={onChange} />);
    await screen.findByRole('option', { name: 'Oiseaux' });
    fireEvent.change(screen.getByLabelText('Groupe dans la classification'), {
      target: { value: 'oiseaux' },
    });
    expect(onChange).toHaveBeenCalledWith('clade_id', 'oiseaux');
  });

  test('liste illisible : la fiche garde son groupe, et l’écran le dit', async () => {
    apiGL.mockRejectedValue(new Error('hors ligne'));
    render(<GLSpeciesCladeField value="insectes" onChange={() => {}} />);
    expect(await screen.findByText(/n’a pas pu être lue/)).toBeInTheDocument();
    expect(screen.getByLabelText('Groupe dans la classification')).toHaveValue('insectes');
  });
});
