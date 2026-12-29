import { describe, test, expect } from 'vitest';
import {
  resolveSettingLabel,
  resolveSettingOptionLabel,
  buildSettingSections,
  filterSettingSections,
  countSectionRows,
} from '../../src/utils/settingsAdminSections.js';
import { KEYS_HANDLED_BY_PANEL } from '../../src/constants/settingsAdminMeta.js';

const ROLE_TERMS = {
  studentSingular: 'n3beur',
  teacherSingular: 'n3boss',
  teacherShort: 'n3boss',
};

describe('resolveSettingLabel', () => {
  test('libellé statique des clés connues', () => {
    expect(resolveSettingLabel('ui.auth.allow_register', ROLE_TERMS)).toBe(
      'Autoriser la création de comptes (formulaire et première connexion Google)',
    );
    expect(resolveSettingLabel('ui.auth.allow_google_auto_register', ROLE_TERMS)).toBe(
      'Créer un compte à la première connexion Google (désactivé = connexion seule ; ' +
        'sans effet si la création de comptes est fermée ci-dessus)',
    );
  });
  test('libellés dynamiques construits depuis la terminologie des rôles', () => {
    expect(resolveSettingLabel('ui.auth.allow_google_student', ROLE_TERMS)).toBe(
      'Afficher "Google n3beur"',
    );
    expect(resolveSettingLabel('ui.auth.allow_google_teacher', ROLE_TERMS)).toBe(
      'Afficher "Google n3boss"',
    );
    expect(resolveSettingLabel('ui.map.default_map_student', ROLE_TERMS)).toBe(
      'Carte par défaut (n3beur)',
    );
    expect(resolveSettingLabel('ui.map.default_map_teacher', ROLE_TERMS)).toBe(
      'Carte par défaut (n3boss)',
    );
  });
  test('double authentification : libellé et valeurs explicites (section Sécurité)', () => {
    expect(resolveSettingLabel('security.totp.enforcement', ROLE_TERMS)).toMatch(
      /Double authentification/,
    );
    expect(resolveSettingOptionLabel('security.totp.enforcement', 'required')).toMatch(
      /Obligatoire/,
    );
    expect(resolveSettingOptionLabel('security.totp.enforcement', 'enroll')).toMatch(/Transition/);
    expect(resolveSettingOptionLabel('security.totp.enforcement', 'off')).toMatch(/Désactivée/);
    const [section] = buildSettingSections([{ key: 'security.totp.enforcement', type: 'enum' }]);
    expect(section.id).toBe('security');
  });
  test('clé inconnue → humanisation du dernier segment', () => {
    expect(resolveSettingLabel('xyz.some_new_flag', ROLE_TERMS)).toBe('Some New Flag');
  });
});

describe('buildSettingSections', () => {
  const settings = [
    { key: 'system.maintenance_mode', type: 'boolean' },
    { key: 'ui.auth.welcome_message', type: 'string' },
    { key: 'ui.auth.allow_register', type: 'boolean' },
    { key: 'xyz.unknown_key', type: 'string' },
  ];
  test('groupe par section, sections triées par ordre, lignes par ordre de champ', () => {
    const sections = buildSettingSections(settings);
    expect(sections.map((s) => s.id)).toEqual(['auth', 'operations', 'other']);
    expect(sections[0].title).toBe('Accueil & authentification');
    expect(sections[0].rows.map((r) => r.key)).toEqual([
      'ui.auth.allow_register', // order 10
      'ui.auth.welcome_message', // order 60
    ]);
  });
  test('clé inconnue : section inférée (other), ordre de champ 999, _multiline false', () => {
    const sections = buildSettingSections(settings);
    const other = sections.find((s) => s.id === 'other');
    expect(other.rows[0]._fieldOrder).toBe(999);
    expect(other.rows[0]._multiline).toBe(false);
  });
  test('métadonnée multiline propagée sur la ligne', () => {
    const [auth] = buildSettingSections([{ key: 'ui.auth.welcome_message' }]);
    expect(auth.rows[0]._multiline).toBe(true);
  });
  test('entrée absente → aucune section', () => {
    expect(buildSettingSections(undefined)).toEqual([]);
  });
  test('ui.map.show_tutorial_dots exclu de la grille (case dédiée Cartes & plans)', () => {
    const sections = buildSettingSections([
      { key: 'ui.map.show_tutorial_dots', type: 'boolean' },
      { key: 'ui.auth.allow_register', type: 'boolean' },
    ]);
    const keys = sections.flatMap((s) => s.rows.map((r) => r.key));
    expect(keys).toContain('ui.auth.allow_register');
    expect(keys).not.toContain('ui.map.show_tutorial_dots');
  });
});

describe('filterSettingSections + countSectionRows', () => {
  const sections = buildSettingSections([
    { key: 'system.maintenance_mode', type: 'boolean', scope: 'admin' },
    {
      key: 'security.password_min_length',
      type: 'number',
      scope: 'admin',
      constraints: { min: 4 },
    },
    { key: 'ui.auth.allow_register', type: 'boolean', scope: 'public' },
  ]);
  test('requête vide → même référence, comptage total', () => {
    expect(filterSettingSections(sections, '', ROLE_TERMS)).toBe(sections);
    expect(countSectionRows(sections)).toBe(3);
  });
  test('filtre sur le libellé (insensible à la casse), sections vides retirées', () => {
    const out = filterSettingSections(sections, 'MAINTENANCE', ROLE_TERMS);
    expect(out.map((s) => s.id)).toEqual(['operations']);
    expect(countSectionRows(out)).toBe(1);
  });
  test('filtre sur le titre de section → toutes les lignes de la section', () => {
    const out = filterSettingSections(sections, 'sécurité', ROLE_TERMS);
    expect(out.map((s) => s.id)).toEqual(['security']);
    expect(countSectionRows(out)).toBe(1);
  });
  test('filtre sur la clé brute et sur le texte d’aide (contraintes)', () => {
    expect(countSectionRows(filterSettingSections(sections, 'password_min', ROLE_TERMS))).toBe(1);
    expect(countSectionRows(filterSettingSections(sections, 'min 4', ROLE_TERMS))).toBe(1);
  });
  test('filtre sur la portée (Public)', () => {
    const out = filterSettingSections(sections, 'public', ROLE_TERMS);
    expect(out.map((s) => s.id)).toEqual(['auth']);
  });
  test('aucune correspondance → liste vide', () => {
    expect(filterSettingSections(sections, 'zzz-introuvable', ROLE_TERMS)).toEqual([]);
    expect(countSectionRows([])).toBe(0);
  });
});

describe('réglages du verrou pédagogique (learning.gating.*)', () => {
  const KEYS = [
    'learning.gating.enabled',
    'learning.gating.default_mode',
    'learning.gating.default_required_correct',
    'learning.gating.allowed_wrong_attempts',
    'learning.gating.retry_cooldown_hours',
    'learning.gating.lock_mode',
    'learning.gating.cooldown_scope',
    'learning.gating.max_questions_per_session',
    'learning.gating.reflection_seconds',
    'learning.gating.announce_on_button',
  ];

  test('chaque clé a un libellé explicite (et non le dernier segment humanisé)', () => {
    for (const key of KEYS) {
      const label = resolveSettingLabel(key, ROLE_TERMS);
      expect(label).not.toBe('Enabled');
      expect(label.length).toBeGreaterThan(10);
    }
    expect(resolveSettingLabel('learning.gating.enabled', ROLE_TERMS)).toMatch(/questions/i);
  });

  test('elles sont exclues de la grille générique (panneau dédié FMLearningGatingSettings)', () => {
    // Les clés learning.gating.* figurent dans KEYS_HANDLED_BY_PANEL : un panneau
    // dédié les édite ; les laisser dans buildSettingSections exposerait deux UI.
    const sections = buildSettingSections(KEYS.map((key) => ({ key, scope: 'teacher' })));
    expect(sections).toEqual([]);
  });
});

describe('KEYS_HANDLED_BY_PANEL (panneaux dédiés)', () => {
  test('exclut plan map_id, code d’accès plan et marque forêt', () => {
    expect(KEYS_HANDLED_BY_PANEL.has('ui.plan.map_id')).toBe(true);
    expect(KEYS_HANDLED_BY_PANEL.has('security.plan_access_code_hash')).toBe(true);
    expect(KEYS_HANDLED_BY_PANEL.has('ui.foret.brand')).toBe(true);
    expect(KEYS_HANDLED_BY_PANEL.has('ui.staff_plan.allowed_role_slugs')).toBe(true);
    expect(KEYS_HANDLED_BY_PANEL.has('security.staff_plan_access_code_hash')).toBe(true);
    const sections = buildSettingSections([
      { key: 'ui.plan.map_id', type: 'string' },
      { key: 'security.plan_access_code_hash', type: 'string' },
      { key: 'ui.foret.brand', type: 'string' },
      { key: 'ui.auth.allow_register', type: 'boolean' },
    ]);
    const keys = sections.flatMap((s) => s.rows.map((r) => r.key));
    expect(keys).toContain('ui.auth.allow_register');
    expect(keys).not.toContain('ui.plan.map_id');
    expect(keys).not.toContain('security.plan_access_code_hash');
    expect(keys).not.toContain('ui.foret.brand');
  });
});
