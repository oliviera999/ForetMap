import { describe, expect, it } from 'vitest';
import {
  buildCooldownLockMessage,
  buildGatingQuizIntroMessage,
  buildGatingRules,
  buildGlAckWarning,
  buildGlLockedPageMessage,
  buildGlRetryAtMessage,
  buildQuestionLockMessage,
  buildWrongAnswerNotice,
  createGlGatingHandlers,
  createFmGatingHandlers,
  formatRetryClock,
  formatRetryDelayWords,
} from '../../src/shared/utils/learningGatingChallengeClient.js';

// Lot contenu-3 : voix G&L du conditionnement. ForêtMap a ses propres phrases (sans l'option).
import { cooldownRetryLabel, formatSecondsLabel } from '../../src/shared/utils/cooldownDuration.js';

describe('voix G&L — délai en toutes lettres et heure de réessai', () => {
  it('formatRetryDelayWords', () => {
    expect(formatRetryDelayWords(1)).toBe('1 heure');
    expect(formatRetryDelayWords(2)).toBe('2 heures');
    expect(formatRetryDelayWords(0.5)).toBe('30 minutes');
    expect(formatRetryDelayWords(0)).toBe('');
  });

  it('formatRetryClock : heure du jour de l’appareil', () => {
    expect(formatRetryClock(new Date(2026, 10, 24, 15, 42, 0))).toBe('15 h 42');
    expect(formatRetryClock(new Date(2026, 10, 24, 9, 5, 0).toISOString())).toBe('9 h 05');
    expect(formatRetryClock(null)).toBe('');
  });

  it('avertissement sous le bouton : Histoire, ailleurs, délai 0, tolérance 2', () => {
    expect(buildGlAckWarning({ resourceType: 'chapter_story', hours: 1 })).toBe(
      '1 question sur ce que tu viens de lire. Si tu te trompes, tu pourras réessayer dans 1 heure.',
    );
    expect(buildGlAckWarning({ resourceType: 'glossary', hours: 2 })).toBe(
      '1 question avant de valider. Si tu te trompes, tu pourras réessayer dans 2 heures.',
    );
    expect(buildGlAckWarning({ resourceType: 'species', hours: 0 })).toBe(
      '1 question avant de valider. Si tu te trompes, tu peux réessayer tout de suite.',
    );
    expect(buildGlAckWarning({ resourceType: 'species', hours: 1, tolerance: 2 })).toBe(
      '1 question avant de valider. Tu as droit à 2 erreurs ; ensuite, tu pourras réessayer dans 1 heure.',
    );
  });

  it('introduction du contrôle : « Prends ton temps » dans les deux produits', () => {
    const gl = buildGatingQuizIntroMessage(1, 'x', { retry_cooldown_hours: 1 }, 's', {
      voix: 'gl',
    });
    expect(gl).toContain('Prends ton temps : si tu te trompes, tu pourras réessayer dans 1 heure.');
    expect(gl).not.toContain('Attention');
    const fm = buildGatingQuizIntroMessage(1, 'x', { retry_cooldown_hours: 1 }, 's');
    expect(fm).toContain('Prends ton temps : si tu te trompes, tu pourras réessayer dans 1 h.');
    const gl0 = buildGatingQuizIntroMessage(1, 'x', { retry_cooldown_hours: 0 }, 's', {
      voix: 'gl',
    });
    expect(gl0).toContain('Si tu te trompes, tu peux réessayer tout de suite.');
  });

  it('délai servi en secondes (`DEC-193`) : « 10 minutes », jamais « 1 heure »', () => {
    const gl = buildGatingQuizIntroMessage(
      1,
      'x',
      { retry_cooldown_hours: 1, retry_cooldown_seconds: 600 },
      's',
      { voix: 'gl' },
    );
    expect(gl).toContain('tu pourras réessayer dans 10 minutes.');
    expect(gl).not.toContain('heure');
    expect(cooldownRetryLabel({ retry_cooldown_hours: 1, retry_cooldown_seconds: 600 })).toBe(
      '10 min',
    );
    expect(cooldownRetryLabel({ retry_cooldown_hours: 1 })).toBe('1 h');
    expect([0, 600, 3600, 5400].map(formatSecondsLabel)).toEqual([
      'aucun délai',
      '10 min',
      '1 h',
      '1 h 30',
    ]);
  });

  it('après une erreur et pendant le délai : l’heure, jamais « erreur commise »', () => {
    const until = new Date(2026, 10, 24, 15, 42, 0).toISOString();
    expect(buildGlRetryAtMessage({ locked: true, locked_until: until })).toBe(
      'Relis le texte : tu pourras réessayer à 15 h 42.',
    );
    expect(buildGlLockedPageMessage({ locked: true, locked_until: until })).toBe(
      'Pas encore validé. Tu pourras réessayer à 15 h 42.',
    );
    const lock = {
      locked: true,
      locked_until: until,
      wrong_attempts: 1,
      remaining_label: '40 min',
    };
    expect(buildCooldownLockMessage(lock, 'x', { voix: 'gl' })).toBe(
      'Pas encore validé. Tu pourras réessayer à 15 h 42.',
    );
    // Moins d'une heure à attendre : les minutes qui restent (`DEC-193`), jamais « 1 h ».
    const bientot = {
      locked: true,
      locked_until: new Date(Date.now() + 6.5 * 60000).toISOString(),
    };
    expect(buildGlLockedPageMessage(bientot)).toBe('Pas encore validé. Encore 7 min.');
    expect(buildGlRetryAtMessage(bientot)).toBe(
      'Relis le texte : tu pourras réessayer dans 7 min.',
    );
    // Question en pause : la phrase de G&L ne suit pas celle de ForêtMap.
    expect(buildQuestionLockMessage({ ...lock, scope: 'question' }, { voix: 'gl' })).toBe(
      'Cette question est bloquée pendant 40 min. Tu peux continuer avec les autres questions de la fiche.',
    );
  });

  it('règles du contrôle en G&L : ni « ratée » ni délai répété', () => {
    const challenge = {
      required: true,
      ask_count: 1,
      pending_count: 1,
      retry_cooldown_hours: 1,
      cooldown_scope: 'resource',
    };
    const gl = buildGatingRules(challenge, { voix: 'gl' }).join(' ');
    expect(gl).not.toMatch(/raté|bloquée/);
    expect(buildGatingRules(challenge).join(' ')).not.toMatch(/raté|bloquée/);
    // Tolérance : après une erreur sans délai, la phrase de G&L ne suit pas celle de ForêtMap.
    const reste = { locked: false, retry_hours: 6, allowed_wrong_attempts: 2, attempts_left: 1 };
    expect(buildWrongAnswerNotice(reste, { voix: 'gl' })).toBe(
      'Il te reste 1 erreur possible : la suivante bloquera la validation pendant 6 h.',
    );
  });

  it('les poignées G&L portent la voix, celles de ForêtMap non', () => {
    expect(createGlGatingHandlers(() => null).voix).toBe('gl');
    expect(createFmGatingHandlers(() => null).voix).toBeUndefined();
  });
});
