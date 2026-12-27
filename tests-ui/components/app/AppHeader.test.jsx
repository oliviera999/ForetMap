/**
 * Bandeau d'en-tête : le bouton au nom de la personne doit porter ce nom dans son intitulé
 * accessible (règle « label-content-name-mismatch », relevée par `e2e/a11y.spec.js`).
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

vi.mock('../../../src/components/notifications-center', () => ({ NotificationCenter: () => null }));

import { AppHeader } from '../../../src/components/app/AppHeader.jsx';
import { AppDialogsProvider } from '../../../src/shared/components/AppDialogsProvider.jsx';

function monter(props = {}) {
  render(
    <AppDialogsProvider>
      <AppHeader
        currentUser={{ id: 'u1' }}
        currentUserLabel="Compte Essai"
        roleTerms={{ studentPlural: 'élèves' }}
        publicSettings={{}}
        notifications={[]}
        helpText={() => ''}
        onOpenStats={vi.fn()}
        onOpenTeacherStatsTab={vi.fn()}
        {...props}
      />
    </AppDialogsProvider>,
  );
}

describe('AppHeader — bouton au nom de la personne', () => {
  test.each([
    [{ canOpenUserDialogs: true }, 'Compte Essai — voir mes statistiques'],
    [{ canOpenTeacherStatsFromBadge: true }, 'Compte Essai — ouvrir les statistiques élèves'],
    [{}, 'Compte Essai'],
  ])('%o', (props, nom) => {
    monter(props);
    expect(screen.getByRole('button', { name: nom }).textContent).toContain('Compte Essai');
  });
});
