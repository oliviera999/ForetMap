// @vitest-environment jsdom
//
// « Signaler ou proposer » suit le lieu de la fiche, pas la fiche elle-même. La feuille ne se
// démonte pas quand on touche un autre lieu (feuille non bloquante, enchaînement voulu des
// lieux) : sans remise à zéro, le brouillon tapé sur A partait attaché à B, et « Message
// envoyé » restait affiché sur toutes les fiches suivantes (audit du 20/12/2026, B9).

import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../src/shared/ui/BottomSheet.jsx', () => ({
  BottomSheet: ({ children }) => <div>{children}</div>,
}));

const { PlanPlaceSheet } = await import('../../src/plan/components/PlanPlaceSheet.jsx');

const placeA = { id: 'a', kind: 'marker', label: 'Salle A', category_ids: [] };
const placeB = { id: 'b', kind: 'marker', label: 'Salle B', category_ids: [] };
const placeC = { id: 'c', kind: 'marker', label: 'Salle C', category_ids: [] };

function sheet(place, onSuggest) {
  return <PlanPlaceSheet place={place} onClose={() => {}} categories={[]} onSuggest={onSuggest} />;
}

describe('PlanPlaceSheet — signaler ou proposer', () => {
  it('le brouillon commencé sur un lieu ne suit pas la fiche vers un autre lieu', () => {
    const { rerender } = render(sheet(placeA, vi.fn()));
    fireEvent.click(screen.getByText(/Signaler un problème/));
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'La porte est condamnée depuis la rentrée' },
    });

    rerender(sheet(placeB, vi.fn()));
    // Formulaire replié, sans la saisie du lieu précédent.
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByText(/Signaler un problème/));
    expect(screen.getByRole('textbox').value).toBe('');
  });

  it('après un envoi, la fiche suivante propose de nouveau le formulaire', async () => {
    const sent = [];
    const onSuggestFor = (id) => async (body) => {
      sent.push({ id, body });
    };
    const { rerender } = render(sheet(placeA, onSuggestFor('a')));
    fireEvent.click(screen.getByText(/Signaler un problème/));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Néon cassé' } });
    await act(async () => {
      fireEvent.click(screen.getByText('Envoyer'));
    });
    expect(sent).toEqual([{ id: 'a', body: 'Néon cassé' }]);
    expect(screen.getByText(/Message envoyé/)).toBeTruthy();

    rerender(sheet(placeC, onSuggestFor('c')));
    expect(screen.queryByText(/Message envoyé/)).toBeNull();
    expect(screen.getByText(/Signaler un problème/)).toBeTruthy();
  });

  it('un même lieu rafraîchi garde le brouillon en cours', () => {
    const { rerender } = render(sheet(placeA, vi.fn()));
    fireEvent.click(screen.getByText(/Signaler un problème/));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Brouillon' } });
    rerender(sheet({ ...placeA, label: 'Salle A (renommée)' }, vi.fn()));
    expect(screen.getByRole('textbox').value).toBe('Brouillon');
  });
});
