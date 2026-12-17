import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  CARTES_TEAM_SPIRIT,
  LUMIERE_VIGNETTES_MAX,
  bilanLumiereAJouer,
  carteDeRole,
  carteTeamSpirit,
  gesteQuiAttendLEquipe,
  texteDuBilanLumiere,
  vignetteDeRole,
  vignettesDuBilan,
} from '../../src/gl/utils/glCartesEnPapier.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

/**
 * Chantier G&L « projection », lot cartes-1 : les cartes en papier visibles dans l'app — rôle
 * illustré (`DEC-156`), bilan Team Spirit en cartes (`DEC-157`, `DEC-160`), moment Lumière
 * (`DEC-158`). Fonctions pures.
 */

const MEDIAS = path.resolve(__dirname, '../../data/gl/medias-table');
const existe = (cle) => fs.existsSync(path.join(MEDIAS, `${cle}.webp`));

describe('carteDeRole (DEC-156)', () => {
  test('chaque geste a sa carte Job, comme roleDuGeste', () => {
    expect(carteDeRole('lancer', 5, 'gnome')).toBe('GL_carte_job_gnome_gestionnaire');
    expect(carteDeRole('fouiller', 5, 'gnome')).toBe('GL_carte_job_gnome_eclaireur');
    expect(carteDeRole('repondre', 5, 'licorne')).toBe('GL_carte_job_licorne_operateur');
    expect(carteDeRole('sonder', 5, 'licorne')).toBe('GL_carte_job_licorne_operateur');
    expect(carteDeRole('lire', 5, 'gnome')).toBe('GL_carte_job_gnome_secretaire');
    expect(carteDeRole('jeter', 5, 'licorne')).toBe('GL_carte_job_licorne_assistant');
  });

  test('à quatre, l’Assistante ou l’Assistant répond et sonde', () => {
    expect(carteDeRole('repondre', 4, 'gnome')).toBe('GL_carte_job_gnome_assistant');
    expect(carteDeRole('sonder', 4, 'gnome')).toBe('GL_carte_job_gnome_assistant');
    expect(carteDeRole('lancer', 4, 'gnome')).toBe('GL_carte_job_gnome_gestionnaire');
    expect(carteDeRole('repondre', 0, 'gnome')).toBe('GL_carte_job_gnome_operateur');
  });

  test('le type `unicorn` des équipes est le peuple licorne', () => {
    expect(carteDeRole('lancer', 5, 'unicorn')).toBe('GL_carte_job_licorne_gestionnaire');
  });

  test('sans rôle ou sans peuple : aucune carte', () => {
    expect(carteDeRole('trame', 5, 'gnome')).toBeNull();
    expect(carteDeRole('suivante', 5, 'gnome')).toBeNull();
    expect(carteDeRole(null, 5, 'gnome')).toBeNull();
    expect(carteDeRole('lancer', 5, 'neutre')).toBeNull();
    expect(carteDeRole('lancer', 5, null)).toBeNull();
  });

  test('toutes les clés désignent une image livrée', () => {
    for (const peuple of ['gnome', 'licorne']) {
      for (const geste of ['lancer', 'fouiller', 'repondre', 'sonder', 'lire', 'jeter']) {
        for (const effectif of [4, 5])
          expect(existe(carteDeRole(geste, effectif, peuple))).toBe(true);
      }
    }
  });

  test('vignetteDeRole : la clé et le nom du rôle (texte alternatif)', () => {
    expect(vignetteDeRole('lancer', 5, 'gnome')).toEqual({
      cle: 'GL_carte_job_gnome_gestionnaire',
      nom: 'Gestionnaire',
    });
    expect(vignetteDeRole('repondre', 4, 'licorne')).toEqual({
      cle: 'GL_carte_job_licorne_assistant',
      nom: 'Assistante ou Assistant',
    });
    expect(vignetteDeRole('trame', 5, 'gnome')).toBeNull();
  });
});

describe('gesteQuiAttendLEquipe (lecture seule)', () => {
  const round = { phase: 'jeu', equipeActiveId: 3 };
  const team = (extra = {}) => ({ id: 3, hasRolledDiceThisRound: true, ...extra });
  test('dans l’ordre de la phrase du bandeau', () => {
    expect(gesteQuiAttendLEquipe({ round, team: team(), questionPosee: true })).toBe('repondre');
    expect(gesteQuiAttendLEquipe({ round, team: team({ hasRolledDiceThisRound: false }) })).toBe(
      'lancer',
    );
    expect(gesteQuiAttendLEquipe({ round, team: team({ sondeDue: true }) })).toBe('sonder');
    expect(gesteQuiAttendLEquipe({ round, team: team({ fouilles: { restantes: 2 } }) })).toBe(
      'fouiller',
    );
    expect(gesteQuiAttendLEquipe({ round, team: team({ fouilles: { restantes: 0 } }) })).toBeNull();
  });
  test('rien hors jeu, sans équipe active, pour une autre équipe', () => {
    expect(
      gesteQuiAttendLEquipe({ round: { ...round, phase: 'souffle' }, team: team() }),
    ).toBeNull();
    expect(gesteQuiAttendLEquipe({ round: { phase: 'jeu' }, team: team() })).toBeNull();
    expect(
      gesteQuiAttendLEquipe({ round, team: { id: 4, hasRolledDiceThisRound: false } }),
    ).toBeNull();
  });
});

describe('bilan en cartes (DEC-157, DEC-160)', () => {
  test('l’ordre des règles : 1 et 2 Question, 3 Écoute, 4 Orga, 5 Règles, 6 Équipe', () => {
    expect(CARTES_TEAM_SPIRIT.map((c) => [c.numero, c.carte])).toEqual([
      [1, 'question'],
      [2, 'question'],
      [3, 'ecoute'],
      [4, 'orga'],
      [5, 'regles'],
      [6, 'equipe'],
    ]);
  });
  test('la carte du peuple de l’équipe, ou le numéro seul sans peuple', () => {
    expect(carteTeamSpirit(3, 'gnome').cle).toBe('GL_carte_ts_gnome_ecoute');
    expect(carteTeamSpirit(6, 'unicorn').cle).toBe('GL_carte_ts_licorne_equipe');
    expect(carteTeamSpirit(1, 'neutre')).toMatchObject({ numero: 1, cle: null });
    expect(carteTeamSpirit(7, 'gnome')).toBeNull();
    for (const peuple of ['gnome', 'licorne']) {
      for (let n = 1; n <= 6; n += 1) expect(existe(carteTeamSpirit(n, peuple).cle)).toBe(true);
    }
  });
});

describe('moment Lumière (DEC-158)', () => {
  test('au plus 12 vignettes, des deux peuples, mêmes cartes pour la même graine', () => {
    expect(vignettesDuBilan(0)).toEqual([]);
    expect(vignettesDuBilan(3, 7)).toHaveLength(3);
    const douze = vignettesDuBilan(24, 42);
    expect(douze).toHaveLength(LUMIERE_VIGNETTES_MAX);
    expect(douze.filter((c) => c.includes('_gnome_'))).toHaveLength(6);
    expect(douze.filter((c) => c.includes('_licorne_'))).toHaveLength(6);
    expect(vignettesDuBilan(24, 42)).toEqual(douze);
    for (const cle of douze) expect(existe(cle)).toBe(true);
  });

  test('la phrase, mot pour mot, avec ou sans la jauge', () => {
    expect(texteDuBilanLumiere(18, true)).toBe('La caravane garde 18 cartes : la Lumière grandit.');
    expect(texteDuBilanLumiere(18, false)).toBe('La caravane garde 18 cartes.');
    expect(texteDuBilanLumiere(1, false)).toBe('La caravane garde 1 carte.');
    for (const t of [texteDuBilanLumiere(18, true), texteDuBilanLumiere(1, false)]) {
      expect(findForbiddenString(t)).toBeNull();
    }
  });

  test('le dernier bilan nouveau, une fois par séance ; rien quand aucune carte n’est gardée', () => {
    const evts = [
      { id: 4, eventType: 'team_spirit', payload: {} },
      { id: 5, eventType: 'lumiere_bilan', payload: { cartesGardees: 18, seance: 2 } },
    ];
    expect(bilanLumiereAJouer(evts, { depuisId: 4 })).toEqual({
      id: 5,
      cartesGardees: 18,
      seance: 2,
    });
    expect(bilanLumiereAJouer(evts, { depuisId: 5 })).toBeNull();
    expect(bilanLumiereAJouer(evts, { depuisId: 4, dejaJoues: new Set([2]) })).toBeNull();
    expect(
      bilanLumiereAJouer([{ id: 9, eventType: 'lumiere_bilan', payload: { cartesGardees: 0 } }]),
    ).toBeNull();
  });
});
