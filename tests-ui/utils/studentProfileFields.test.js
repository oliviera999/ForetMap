import { describe, test, expect } from 'vitest';
import {
  estimateDataUrlBytes,
  deriveProfileTypeLabel,
  isTeacherLikeAccount,
  profileUpdateEndpoint,
  buildVisitMascotOptions,
  validateProfileEditorFields,
  validatePasswordChangeFields,
  buildProfilePatchPayload,
  isProfileEmailChange,
} from '../../src/utils/studentProfileFields.js';
import { getVisitMascotCatalog } from '../../src/shared/mascot/visitMascotCatalog.js';

const ROLE_TERMS = { teacherShort: 'n3boss', studentSingular: 'n3beur' };

describe('estimateDataUrlBytes', () => {
  test('0 pour un data URL vide ou sans payload', () => {
    expect(estimateDataUrlBytes('')).toBe(0);
    expect(estimateDataUrlBytes(null)).toBe(0);
    expect(estimateDataUrlBytes('data:image/png;base64,')).toBe(0);
  });

  test('décompte base64 avec padding (== / = / aucun)', () => {
    // 'a' → 'YQ==' (1 octet), 'ab' → 'YWI=' (2), 'abc' → 'YWJj' (3)
    expect(estimateDataUrlBytes('data:text/plain;base64,YQ==')).toBe(1);
    expect(estimateDataUrlBytes('data:text/plain;base64,YWI=')).toBe(2);
    expect(estimateDataUrlBytes('data:text/plain;base64,YWJj')).toBe(3);
  });
});

describe('deriveProfileTypeLabel / isTeacherLikeAccount / profileUpdateEndpoint', () => {
  test('admin par roleSlug', () => {
    const s = { id: 7, auth: { roleSlug: 'admin' } };
    expect(deriveProfileTypeLabel(s, ROLE_TERMS)).toBe('admin');
    expect(isTeacherLikeAccount(s)).toBe(true);
    expect(profileUpdateEndpoint(s)).toBe('/api/auth/me/profile');
  });

  test('prof par roleSlug → libellé enseignant + endpoint auth', () => {
    const s = { id: 7, auth: { roleSlug: 'prof' } };
    expect(deriveProfileTypeLabel(s, ROLE_TERMS)).toBe('n3boss');
    expect(profileUpdateEndpoint(s)).toBe('/api/auth/me/profile');
  });

  test('prof de classe : libellé réel du profil, jamais « n3boss »', () => {
    const s = { id: 7, auth: { roleSlug: 'prof_classe', userType: 'teacher' } };
    expect(deriveProfileTypeLabel(s, ROLE_TERMS)).toBe('Prof de classe');
    expect(profileUpdateEndpoint(s)).toBe('/api/auth/me/profile');
    const named = {
      auth: { roleSlug: 'prof_classe', roleDisplayName: 'Enseignant de 5e', userType: 'teacher' },
    };
    expect(deriveProfileTypeLabel(named, ROLE_TERMS)).toBe('Enseignant de 5e');
  });

  test('compte enseignant sur un autre profil (ex. visiteur) : nom du profil affiché', () => {
    const s = {
      auth: { roleSlug: 'visiteur', roleDisplayName: 'Visiteur', userType: 'teacher' },
    };
    expect(deriveProfileTypeLabel(s, ROLE_TERMS)).toBe('Visiteur');
  });

  test('eleve* par roleSlug → libellé élève + endpoint students', () => {
    const s = { id: 12, auth: { roleSlug: 'eleve_avance' } };
    expect(deriveProfileTypeLabel(s, ROLE_TERMS)).toBe('n3beur');
    expect(isTeacherLikeAccount(s)).toBe(false);
    expect(profileUpdateEndpoint(s)).toBe('/api/students/12/profile');
  });

  test('repli sur userType legacy (teacher/user → enseignant, student → élève)', () => {
    expect(deriveProfileTypeLabel({ auth: { userType: 'teacher' } }, ROLE_TERMS)).toBe('n3boss');
    expect(deriveProfileTypeLabel({ user_type: 'user' }, ROLE_TERMS)).toBe('n3boss');
    expect(isTeacherLikeAccount({ user_type: 'user' })).toBe(true);
    expect(deriveProfileTypeLabel({ user_type: 'student' }, ROLE_TERMS)).toBe('n3beur');
  });

  test('défaut élève si rien d’exploitable', () => {
    expect(deriveProfileTypeLabel({}, ROLE_TERMS)).toBe('n3beur');
    expect(profileUpdateEndpoint({ id: 3 })).toBe('/api/students/3/profile');
  });
});

describe('buildVisitMascotOptions', () => {
  const PACK_EXTRA = {
    id: 'srv-abeille',
    label: 'Abeille du verger',
    renderer: 'sprite_cut',
    fallbackSilhouette: 'gnome',
    spriteCut: { frameWidth: 32, frameHeight: 32, stateFrames: { idle: { srcs: ['/a.png'] } } },
  };

  test('catalogue complet si la liste autorisée est vide ou absente', () => {
    const full = getVisitMascotCatalog();
    expect(buildVisitMascotOptions(undefined)).toEqual(full);
    expect(buildVisitMascotOptions([])).toEqual(full);
    expect(buildVisitMascotOptions('')).toEqual(full);
  });

  test('la liste autorisée est acceptée en tableau comme en texte séparé par virgules', () => {
    expect(buildVisitMascotOptions('gnome1, sprout-rive').map((m) => m.id)).toEqual([
      'sprout-rive',
      'gnome1',
    ]);
  });

  test('filtre par ids autorisés (espaces tolérés, ids inconnus ignorés)', () => {
    const full = getVisitMascotCatalog();
    const firstId = full[0].id;
    const result = buildVisitMascotOptions([` ${firstId} `, 'id-inexistant']);
    expect(result.map((m) => m.id)).toEqual([firstId]);
  });

  test('les packs publiés sont proposés dans le profil, comme sur le plan', () => {
    const withPack = buildVisitMascotOptions([], [PACK_EXTRA]);
    expect(withPack.map((m) => m.id)).toContain('srv-abeille');
    // Et ils obéissent à la même liste autorisée que les mascottes livrées.
    expect(buildVisitMascotOptions(['gnome1'], [PACK_EXTRA]).map((m) => m.id)).toEqual(['gnome1']);
    expect(buildVisitMascotOptions(['srv-abeille'], [PACK_EXTRA]).map((m) => m.id)).toEqual([
      'srv-abeille',
    ]);
  });
});

describe('validateProfileEditorFields', () => {
  const valid = {
    pseudo: 'momo_lyautey',
    email: 'moi@exemple.com',
    description: 'Salut',
  };

  test('champs valides → pas d’erreur', () => {
    expect(validateProfileEditorFields(valid)).toBe('');
  });

  test('pseudo invalide (trop court ou caractères interdits) ; pseudo vide toléré', () => {
    expect(validateProfileEditorFields({ ...valid, pseudo: 'ab' })).toBe(
      'Pseudo invalide (3-50 caractères : lettres — y compris accentuées —, chiffres, . _ - +)',
    );
    expect(validateProfileEditorFields({ ...valid, pseudo: 'momo lyautey' })).toBe(
      'Pseudo invalide (3-50 caractères : lettres — y compris accentuées —, chiffres, . _ - +)',
    );
    expect(validateProfileEditorFields({ ...valid, pseudo: '   ' })).toBe('');
  });

  test('email invalide ; email vide toléré', () => {
    expect(validateProfileEditorFields({ ...valid, email: 'pas-un-mail' })).toBe('Email invalide');
    expect(validateProfileEditorFields({ ...valid, email: '' })).toBe('');
  });

  test('description > 300 caractères refusée', () => {
    expect(validateProfileEditorFields({ ...valid, description: 'x'.repeat(301) })).toBe(
      'Description trop longue (max 300 caractères)',
    );
    expect(validateProfileEditorFields({ ...valid, description: 'x'.repeat(300) })).toBe('');
  });
});

describe('buildProfilePatchPayload', () => {
  const initial = {
    pseudo: 'momo',
    email: 'moi@exemple.com',
    description: 'Salut',
    visit_mascot_catalog_id: 'gnome1',
    biodiv_pedago_level: 'college',
  };

  test('aucun changement → payload vide', () => {
    expect(buildProfilePatchPayload(initial, { ...initial })).toEqual({});
  });

  test('seuls les champs modifiés sont envoyés : une fiche incomplète n’écrase rien', () => {
    // Fiche initiale sans mascotte ni niveau (état reçu d'une session incomplète) :
    // modifier le pseudo ne doit pas renvoyer mascotte/niveau à null.
    const partial = { pseudo: 'momo', email: 'moi@exemple.com' };
    expect(buildProfilePatchPayload(partial, { ...partial, pseudo: 'momo2' })).toEqual({
      pseudo: 'momo2',
    });
  });

  test('valeurs normalisées : espaces retirés, vide → null', () => {
    expect(
      buildProfilePatchPayload(initial, { ...initial, pseudo: '  momo  ', description: '   ' }),
    ).toEqual({ description: null });
  });
});

describe('validatePasswordChangeFields', () => {
  test('exige un nouveau mot de passe et sa confirmation identique', () => {
    expect(validatePasswordChangeFields({ newPassword: '', confirmPassword: '' })).toBe(
      'Nouveau mot de passe requis',
    );
    expect(validatePasswordChangeFields({ newPassword: 'abcd', confirmPassword: 'abce' })).toBe(
      'Les deux mots de passe ne correspondent pas',
    );
    expect(validatePasswordChangeFields({ newPassword: 'abcd', confirmPassword: 'abcd' })).toBe('');
  });
});

describe('isProfileEmailChange (AC3 : mot de passe exigé pour changer de mail)', () => {
  test('casse et espaces ignorés, comme côté serveur', () => {
    expect(isProfileEmailChange('a@b.fr', ' A@B.FR ')).toBe(false);
    expect(isProfileEmailChange(null, '')).toBe(false);
  });

  test('ajout, retrait ou remplacement = changement', () => {
    expect(isProfileEmailChange(null, 'a@b.fr')).toBe(true);
    expect(isProfileEmailChange('a@b.fr', '')).toBe(true);
    expect(isProfileEmailChange('a@b.fr', 'c@b.fr')).toBe(true);
  });
});
