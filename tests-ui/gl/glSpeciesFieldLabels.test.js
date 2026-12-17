import { describe, test, expect } from 'vitest';
import {
  GL_SPECIES_FIELD_LABELS,
  getGlSpeciesFieldLabel,
  sectionsDeLaFicheGl,
} from '../../src/gl/utils/glSpeciesFieldLabels.js';

/** Lot coherence-1, étape 8 : les libellés de la fiche côté élève ; l'administration inchangée. */
describe('glSpeciesFieldLabels — la fiche côté élève', () => {
  test('libellés d’élève', () => {
    expect(getGlSpeciesFieldLabel('description_courte', { eleve: true })).toBe('En bref');
    expect(getGlSpeciesFieldLabel('role_ecologique', { eleve: true })).toBe('Son rôle');
    expect(getGlSpeciesFieldLabel('adaptations_cles', { eleve: true })).toBe(
      'Ses astuces pour vivre là',
    );
    expect(getGlSpeciesFieldLabel('regime_alimentaire', { eleve: true })).toBe(
      'Régime alimentaire',
    );
  });

  test('l’administration garde ses libellés', () => {
    expect(getGlSpeciesFieldLabel('description_courte')).toBe('Description courte');
    expect(GL_SPECIES_FIELD_LABELS.role_ecologique).toBe('Rôle écologique');
    expect(GL_SPECIES_FIELD_LABELS.photo_credit).toBe('Crédit photo');
  });

  test('le crédit photo sort de la liste côté élève, pas pour le prof', () => {
    const champs = (staff) =>
      sectionsDeLaFicheGl({ type: 'faune' }, { staff }).flatMap((s) => s.fields);
    expect(champs(false)).not.toContain('photo_credit');
    expect(champs(false)).not.toContain('photo_licence');
    expect(champs(true)).toContain('photo_credit');
  });
});
