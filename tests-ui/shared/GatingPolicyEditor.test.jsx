import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GatingPolicyEditor } from '../../src/shared/components/GatingPolicyEditor.jsx';
import { DEFAULT_RETRY_COOLDOWN_HOURS } from '../../src/shared/utils/cooldownDuration.js';

describe('GatingPolicyEditor', () => {
  it('affiche la phrase Appliqué et le bouton enregistrer', () => {
    const onSave = vi.fn();
    render(
      <GatingPolicyEditor
        product="fm"
        layer="resource"
        site={{
          defaultMode: 'any',
          defaultRequiredCorrect: 1,
          allowedWrongAttempts: 0,
          maxQuestionsPerSession: 3,
          retryCooldownDays: 3,
          cooldownScope: 'resource',
        }}
        policy={{ mode: 'inherit' }}
        effective={{
          mode: 'any',
          requiredCorrect: 1,
          allowedWrongAttempts: 0,
          maxQuestionsPerSession: 3,
          retryCooldownDays: 3,
          cooldownScope: 'resource',
        }}
        gatingCount={2}
        onSave={onSave}
      />,
    );
    expect(screen.getByText(/Appliqué/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Enregistrer la politique/i })).toBeTruthy();
  });

  // Audit shared/refacto/bugs du 20/12/2026, B6 : `Number('')` vaut 0.
  it('un seuil vidé est enregistré avec la valeur de repli, pas 0', () => {
    const onSave = vi.fn();
    render(
      <GatingPolicyEditor
        product="fm"
        layer="type"
        site={{ defaultMode: 'any', defaultRequiredCorrect: 1 }}
        policy={{ mode: 'threshold', required_correct: 2 }}
        onSave={onSave}
      />,
    );
    fireEvent.change(screen.getByLabelText('Nombre de bonnes réponses (seuil N)'), {
      target: { value: '' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer la politique/i }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].required_correct).toBe(1);
  });

  // Audit 20/12/2026, B18 : le délai de repli n'est plus écrit en dur (6 h).
  it('côté jeu : le bouton commun, et une valeur héritée dite en mots', () => {
    render(
      <GatingPolicyEditor
        product="gl"
        layer="type"
        site={{ defaultMode: 'any', cooldownScope: 'resource', granularity: 'player' }}
        onSave={() => {}}
      />,
    );
    // `.btn` n'a pas de style dans G&L : le bouton sortait nu, 25 px de haut.
    expect(screen.getByRole('button', { name: 'Enregistrer la politique' })).toHaveClass('gl-btn');
    expect(screen.getByRole('option', { name: 'Hérite du site : Par joueur' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /: (resource|player)$/ })).toBeNull();
  });

  it('couche site : le délai hérité affiche le défaut réel', () => {
    render(<GatingPolicyEditor product="fm" layer="site" site={{ defaultMode: 'any' }} />);
    expect(screen.getByLabelText('Délai en heures')).toHaveValue(DEFAULT_RETRY_COOLDOWN_HOURS);
  });
});
