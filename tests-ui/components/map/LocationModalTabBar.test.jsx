import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LocationModalTabBar } from '../../../src/components/map/LocationModalTabBar.jsx';

const TABS = [
  { id: 'tasks', label: '✅ Tâches' },
  { id: 'info', label: 'ℹ️ Info' },
];

describe('LocationModalTabBar', () => {
  test("l'onglet actif est mis en avant (gras + fond forêt)", () => {
    render(<LocationModalTabBar tabs={TABS} activeTab="tasks" onSelect={() => {}} />);
    const active = screen.getByRole('button', { name: '✅ Tâches' });
    const inactive = screen.getByRole('button', { name: 'ℹ️ Info' });
    expect(active.style.fontWeight).toBe('700');
    expect(active.style.background).toBe('var(--forest)');
    expect(active.style.color).toBe('white');
    expect(inactive.style.fontWeight).toBe('400');
    // Longhand : jsdom 31 resérialise le raccourci `background: transparent` en `none`.
    expect(inactive.style.backgroundColor).toBe('transparent');
  });

  test('liste vide : aucun bouton rendu', () => {
    render(<LocationModalTabBar tabs={[]} activeTab="info" onSelect={() => {}} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('boutons type="button" (pas de submit implicite dans un formulaire)', () => {
    render(<LocationModalTabBar tabs={TABS} activeTab="info" onSelect={() => {}} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    for (const b of buttons) expect(b.getAttribute('type')).toBe('button');
  });

  test('clic sur un onglet appelle onSelect avec son id', () => {
    const onSelect = vi.fn();
    render(<LocationModalTabBar tabs={TABS} activeTab="info" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: '✅ Tâches' }));
    expect(onSelect).toHaveBeenCalledWith('tasks');
  });
});
