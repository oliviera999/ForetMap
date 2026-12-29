import { useState } from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FMLearningGatingSettings } from '../../src/components/settings/FMLearningGatingSettings.jsx';
import { DEFAULT_RETRY_COOLDOWN_HOURS } from '../../src/shared/utils/cooldownDuration.js';
import { retryHoursLabel } from '../../src/shared/utils/learningGatingPolicyText.js';

/**
 * Écran « Validation des lectures » (ForêtMap) — audit shared/refacto/bugs du 20/12/2026,
 * B6 (champ vidé enregistré à 0 ou au minimum, enregistrement à chaque frappe, champ « délai
 * libre » non remonté) et B18 (« 6 h par défaut » écrit en dur). Version correcte : l'écran
 * G&L (`GLGatingSettings`, audit 19/11, E12).
 */

vi.mock('../../src/services/api.js', () => ({
  api: vi.fn(async () => ({ policy: null, effective: {} })),
}));

const INITIAL = {
  'learning.gating.enabled': true,
  'learning.gating.default_mode': 'threshold',
  'learning.gating.default_required_correct': 2,
  'learning.gating.allowed_wrong_attempts': 1,
  'learning.gating.max_questions_per_session': 3,
  'learning.gating.retry_cooldown_hours': 6,
};

let saved = [];

/** Premier champ du libellé : celui du site (les préréglages par type en ont d'homonymes). */
function field(label) {
  return screen.getAllByLabelText(label)[0];
}

/** Reproduit le parent réel : la valeur enregistrée revient dans `get` au rendu suivant. */
function Harness() {
  const [values, setValues] = useState(INITIAL);
  const get = (key, fallback) => (key in values ? values[key] : fallback);
  const saveSetting = (key, value) => {
    saved.push({ key, value });
    setValues((prev) => ({ ...prev, [key]: value }));
  };
  return <FMLearningGatingSettings get={get} saveSetting={saveSetting} savingKey="" />;
}

describe('FMLearningGatingSettings — champs numériques (audit 20/12, B6)', () => {
  beforeEach(() => {
    saved = [];
  });

  test.each([
    ['Nombre de bonnes réponses attendues (mode seuil)'],
    ["Questions posées d'affilée au maximum"],
    ['Erreurs tolérées avant blocage'],
    ['Délai en heures (valeur libre)'],
    ['Temps de réflexion avant de valider une réponse (secondes)'],
  ])('« %s » vidé puis quitté n’enregistre rien', (label) => {
    render(<Harness />);
    const input = field(label);
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(saved).toEqual([]);
  });

  test('une saisie n’est enregistrée qu’en quittant le champ, une seule fois et bornée', async () => {
    render(<Harness />);
    const input = field("Questions posées d'affilée au maximum");
    fireEvent.change(input, { target: { value: '1' } });
    fireEvent.change(input, { target: { value: '12' } });
    expect(saved).toEqual([]);
    fireEvent.blur(input);
    expect(saved).toEqual([{ key: 'learning.gating.max_questions_per_session', value: 10 }]);
    await waitFor(() => expect(field("Questions posées d'affilée au maximum")).toHaveValue(10));
  });

  test('temps de réflexion : 3 s par défaut, 0 accepté, 30 au plus', () => {
    render(<Harness />);
    const reflexion = () => field('Temps de réflexion avant de valider une réponse (secondes)');
    expect(reflexion()).toHaveValue(3);
    for (const [saisie, valeur] of [
      ['0', 0],
      ['45', 30],
    ]) {
      fireEvent.change(reflexion(), { target: { value: saisie } });
      fireEvent.blur(reflexion());
      expect(saved.at(-1)).toEqual({ key: 'learning.gating.reflection_seconds', value: valeur });
      expect(reflexion()).toHaveValue(valeur);
    }
  });

  test('le champ libre suit la liste : un passage sans saisie ne ré-enregistre pas l’ancienne valeur', async () => {
    render(<Harness />);
    expect(field('Délai en heures (valeur libre)')).toHaveValue(6);
    fireEvent.change(field('Délai avant nouvelle tentative après une erreur'), {
      target: { value: '24' },
    });
    await waitFor(() => expect(field('Délai en heures (valeur libre)')).toHaveValue(24));
    const free = field('Délai en heures (valeur libre)');
    fireEvent.focus(free);
    fireEvent.blur(free);
    expect(saved).toEqual([{ key: 'learning.gating.retry_cooldown_hours', value: 24 }]);
  });

  test('une valeur libre saisie part bien', () => {
    render(<Harness />);
    const free = field('Délai en heures (valeur libre)');
    fireEvent.change(free, { target: { value: '30' } });
    fireEvent.blur(free);
    expect(saved).toEqual([{ key: 'learning.gating.retry_cooldown_hours', value: 30 }]);
  });
});

describe('FMLearningGatingSettings — délai par défaut affiché (audit 20/12, B18)', () => {
  test('la phrase d’aide annonce le défaut réel, pas « 6 h »', () => {
    render(<Harness />);
    const expected = `${retryHoursLabel(DEFAULT_RETRY_COOLDOWN_HOURS)} par défaut`;
    expect(screen.getByText(new RegExp(expected))).toBeInTheDocument();
    expect(screen.queryByText(/6 h par défaut/)).toBeNull();
  });
});
