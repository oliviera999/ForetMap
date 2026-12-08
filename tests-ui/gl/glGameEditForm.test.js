import { describe, test, expect } from 'vitest';
import { canEditGameChapter } from '../../src/gl/utils/glGameStatus.js';
import {
  EMPTY_GAME_EDIT_FORM,
  buildGameEditPayload,
  formatGameTimestamp,
  gameToEditForm,
} from '../../src/gl/utils/glGameEditForm.js';

describe('gameToEditForm', () => {
  test('retourne le formulaire vide pour une partie absente', () => {
    expect(gameToEditForm(null)).toEqual(EMPTY_GAME_EDIT_FORM);
    expect(gameToEditForm(undefined)).toEqual(EMPTY_GAME_EDIT_FORM);
  });

  test('ne partage pas la référence du formulaire vide', () => {
    const a = gameToEditForm(null);
    a.name = 'modifié';
    expect(EMPTY_GAME_EDIT_FORM.name).toBe('');
  });

  test('normalise les identifiants en chaînes', () => {
    const form = gameToEditForm({ id: 1, name: 'Partie', chapter_id: 3, class_id: 5 });
    expect(form.name).toBe('Partie');
    expect(form.chapterId).toBe('3');
    expect(form.classId).toBe('5');
  });

  test('mappe les retriggers et tri-états', () => {
    const form = gameToEditForm({
      zone_content_retrigger: 'every_arrival',
      lore_feuillet_retrigger: 'once_per_team',
      lore_effacement_enabled: 1,
      lore_gemme_costs_enabled: 0,
      lore_heart_rewards_enabled: null,
    });
    expect(form.zoneContentRetrigger).toBe('every_arrival');
    expect(form.loreFeuilletRetrigger).toBe('once_per_team');
    expect(form.loreEffacementEnabled).toBe('1');
    expect(form.loreGemmeCostsEnabled).toBe('0');
    expect(form.loreHeartRewardsEnabled).toBe('');
  });

  test('mappe le mode de déplacement plateau', () => {
    const form = gameToEditForm({
      board_movement_mode: 'numbered_path',
      board_path_start_index: 1,
    });
    expect(form.boardMovementMode).toBe('numbered_path');
    expect(form.boardPathStartIndex).toBe('1');
  });
});

describe('buildGameEditPayload', () => {
  const fullForm = {
    name: 'Partie',
    chapterId: '3',
    classId: '5',
    zoneContentRetrigger: 'every_arrival',
    loreFeuilletRetrigger: 'once_per_game',
    loreEffacementEnabled: '1',
    loreGemmeCostsEnabled: '0',
    loreHeartRewardsEnabled: '',
  };

  test('inclut chapitre et classe en brouillon', () => {
    const payload = buildGameEditPayload(fullForm, 'draft');
    expect(payload.name).toBe('Partie');
    expect(payload.chapterId).toBe(3);
    expect(payload.classId).toBe(5);
  });

  test('omet la classe hors brouillon mais garde le chapitre en pause', () => {
    const payload = buildGameEditPayload(fullForm, 'paused');
    expect(payload.chapterId).toBe(3);
    expect(payload).not.toHaveProperty('classId');
  });

  test('omet chapitre et classe en cours', () => {
    const payload = buildGameEditPayload(fullForm, 'live');
    expect(payload).not.toHaveProperty('chapterId');
    expect(payload).not.toHaveProperty('classId');
  });

  test('P4 : « Tenir » en pause, le chapitre n’est plus envoyé', () => {
    const payload = buildGameEditPayload(fullForm, 'paused', { tenir: true });
    expect(payload).not.toHaveProperty('chapterId');
  });

  test('P4 : « Tenir » en brouillon, le chapitre reste envoyé', () => {
    const payload = buildGameEditPayload(fullForm, 'draft', { tenir: true });
    expect(payload.chapterId).toBe(3);
  });

  test('J28 : chapitre identique à celui de la partie omis (pause, jeu classique)', () => {
    const payload = buildGameEditPayload(fullForm, 'paused', { currentChapterId: 3 });
    expect(payload).not.toHaveProperty('chapterId');
    expect(payload.name).toBe('Partie');
  });

  test('J28 : chapitre identique omis en brouillon aussi (id numérique ou chaîne)', () => {
    expect(buildGameEditPayload(fullForm, 'draft', { currentChapterId: '3' })).not.toHaveProperty(
      'chapterId',
    );
  });

  test('J28 : chapitre différent de celui de la partie envoyé', () => {
    const payload = buildGameEditPayload(fullForm, 'paused', { currentChapterId: 1 });
    expect(payload.chapterId).toBe(3);
  });

  test('J28 : « Tenir » en pause avec un formulaire périmé, chapitre omis', () => {
    const payload = buildGameEditPayload(fullForm, 'paused', {
      tenir: true,
      currentChapterId: 1,
    });
    expect(payload).not.toHaveProperty('chapterId');
  });

  test('J28 : partie sans chapitre, chapitre choisi envoyé', () => {
    const payload = buildGameEditPayload(fullForm, 'draft', { currentChapterId: null });
    expect(payload.chapterId).toBe(3);
  });

  test('retriggers vides deviennent null', () => {
    const payload = buildGameEditPayload(
      { ...fullForm, zoneContentRetrigger: '', loreFeuilletRetrigger: '' },
      'draft',
    );
    expect(payload.zoneContentRetrigger).toBeNull();
    expect(payload.loreFeuilletRetrigger).toBeNull();
  });

  test('tri-états convertis en booléens, vide omis', () => {
    const payload = buildGameEditPayload(fullForm, 'draft');
    expect(payload.loreEffacementEnabled).toBe(true);
    expect(payload.loreGemmeCostsEnabled).toBe(false);
    expect(payload).not.toHaveProperty('loreHeartRewardsEnabled');
  });

  test('inclut le mode de déplacement plateau', () => {
    const payload = buildGameEditPayload(
      { ...fullForm, boardMovementMode: 'numbered_path', boardPathStartIndex: '1' },
      'draft',
    );
    expect(payload.boardMovementMode).toBe('numbered_path');
    expect(payload.boardPathStartIndex).toBe(1);
  });
});

describe('canEditGameChapter (P4)', () => {
  test('jeu classique : brouillon et pause', () => {
    expect(canEditGameChapter('draft')).toBe(true);
    expect(canEditGameChapter('paused')).toBe(true);
    expect(canEditGameChapter('live')).toBe(false);
    expect(canEditGameChapter('paused', { tenir: false })).toBe(true);
  });

  test('« Tenir à deux » : brouillon seulement', () => {
    expect(canEditGameChapter('draft', { tenir: true })).toBe(true);
    expect(canEditGameChapter('paused', { tenir: true })).toBe(false);
    expect(canEditGameChapter('live', { tenir: true })).toBe(false);
  });
});

describe('formatGameTimestamp', () => {
  test('renvoie une chaîne vide pour une valeur absente', () => {
    expect(formatGameTimestamp('')).toBe('');
    expect(formatGameTimestamp(null)).toBe('');
    expect(formatGameTimestamp(undefined)).toBe('');
  });

  test('formate une date valide en heure locale', () => {
    const out = formatGameTimestamp('2024-01-01T10:30:00Z');
    expect(typeof out).toBe('string');
    expect(out.length).toBeGreaterThan(0);
  });
});
