import { describe, test, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';

import { VisitPlaceSearch } from '../../../src/components/visit/VisitPlaceSearch.jsx';

const RESULTS = [{ place: { id: 1, kind: 'zone', name: 'Mare centrale' } }];

function Harness({ initial = '', onSelectResult = vi.fn(), clearOnSelect = true }) {
  const [query, setQuery] = useState(initial);
  return (
    <VisitPlaceSearch
      query={query}
      onQueryChange={setQuery}
      results={RESULTS}
      onSelectResult={(place) => {
        onSelectResult(place);
        if (clearOnSelect) setQuery('');
      }}
    />
  );
}

describe('VisitPlaceSearch — loupe repliable', () => {
  test('repliée par défaut : une loupe nommée, pas de champ', () => {
    render(<Harness />);
    const toggle = screen.getByTestId('visit-place-search-toggle');
    expect(toggle).toHaveAccessibleName('Rechercher un lieu');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('visit-place-search')).toBeNull();
  });

  test('clic sur la loupe : le champ se déplie et prend le focus', () => {
    render(<Harness />);
    fireEvent.click(screen.getByTestId('visit-place-search-toggle'));
    const input = screen.getByTestId('visit-place-search');
    expect(input).toHaveFocus();
    expect(screen.queryByTestId('visit-place-search-toggle')).toBeNull();
  });

  test('une saisie en cours garde le champ déplié', () => {
    render(<Harness initial="mare" />);
    expect(screen.getByTestId('visit-place-search')).toHaveValue('mare');
    expect(screen.getByRole('button', { name: /Mare centrale/ })).toBeInTheDocument();
  });

  test('Échap efface puis replie, et rend le focus à la loupe', () => {
    render(<Harness />);
    fireEvent.click(screen.getByTestId('visit-place-search-toggle'));
    const input = screen.getByTestId('visit-place-search');
    fireEvent.change(input, { target: { value: 'ma' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.getByTestId('visit-place-search')).toHaveValue('');
    fireEvent.keyDown(screen.getByTestId('visit-place-search'), { key: 'Escape' });
    expect(screen.getByTestId('visit-place-search-toggle')).toHaveFocus();
  });

  test('champ vide quitté : il se replie', () => {
    render(<Harness />);
    fireEvent.click(screen.getByTestId('visit-place-search-toggle'));
    fireEvent.blur(screen.getByTestId('visit-place-search'), { relatedTarget: null });
    expect(screen.getByTestId('visit-place-search-toggle')).toBeInTheDocument();
  });

  test('choix d’un lieu : rappel puis repli', () => {
    const onSelectResult = vi.fn();
    render(<Harness initial="mare" onSelectResult={onSelectResult} />);
    fireEvent.click(screen.getByRole('button', { name: /Mare centrale/ }));
    expect(onSelectResult).toHaveBeenCalledWith(RESULTS[0].place);
    expect(screen.getByTestId('visit-place-search-toggle')).toBeInTheDocument();
  });
});
