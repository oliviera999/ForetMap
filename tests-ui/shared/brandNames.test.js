import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// Noms de marque du front (`src/shared/brand/`) et textes qui en dépendent. Ces
// textes sont calculés au chargement du module : chaque cas recharge donc les modules, comme
// le ferait un build fait pour une autre installation.

const REFERENCE_BRAND = globalThis.__FORETMAP_BRAND__;
const OTHER_BRAND = {
  appName: 'EdenMap',
  appShortName: 'EdenMap',
  orgName: 'Collège Jean Moulin',
  orgShortName: 'Jean Moulin',
  glName: 'Le Jeu',
  glShortName: 'LJ',
};

async function loadTexts(brand) {
  globalThis.__FORETMAP_BRAND__ = brand;
  vi.resetModules();
  const [, pseudo, text, oauth, variants, moodle, help, gating, glRuntime, glCredentials] =
    await Promise.all([
      import('../../src/shared/brand/brandNames.js'),
      import('../../src/shared/brand/pseudoExample.js'),
      import('../../src/shared/brand/brandText.js'),
      import('../../src/utils/appShellHelpers.js'),
      import('../../src/plan/utils/planVariants.js'),
      import('../../src/utils/moodleAdminReport.js'),
      import('../../src/constants/help.js'),
      import('../../src/shared/utils/learningGatingPolicyText.js'),
      import('../../src/gl/constants/app-runtime.js'),
      import('../../src/gl/utils/glPlayerCredentials.js'),
    ]);
  return {
    pseudoExample: pseudo.getPseudoExample(),
    brandText: text.brandText,
    oauth: { ...oauth.OAUTH_ERROR_MESSAGES, visitor: oauth.OAUTH_VISITOR_CREATED_WARNING },
    planTitle: variants.PLAN_VARIANT.defaultTitle,
    staffTitle: variants.STAFF_PLAN_VARIANT.defaultTitle,
    conflict: moodle.CONFLICT_KIND_LABELS.member_removed_on_mirror,
    logout: help.HELP_TOOLTIPS.header.logout.text,
    glWorldTab: glRuntime.GL_MONDE_TAB.label,
    glCredential: glCredentials.credentialStatusLabel({ reusedExisting: true }),
    gatingSource: gating.SOURCE_LABELS.fm_default,
  };
}

beforeEach(() => vi.resetModules());
afterEach(() => {
  globalThis.__FORETMAP_BRAND__ = REFERENCE_BRAND;
});

describe('textes de marque du front', () => {
  test('installation de référence : ForêtMap et Lyautey', async () => {
    const texts = await loadTexts(REFERENCE_BRAND);
    expect(texts.planTitle).toBe('Plan Lyautey');
    expect(texts.staffTitle).toBe('Plan personnels — Lyautey');
    expect(texts.logout).toBe('Quitter ForêtMap proprement.');
    expect(texts.conflict).toBe('Retiré côté ForêtMap, toujours dans Moodle');
    expect(texts.gatingSource).toBe('ForêtMap (par élève)');
    expect(texts.oauth.oauth_invalid_state).toMatch(/Réessayez depuis ForêtMap\.$/);
    expect(texts.oauth.oauth_account_not_found).toMatch(/^Aucun compte ForêtMap pour cette/);
    expect(texts.pseudoExample).toBe('momo_lyautey');
    expect(texts.glWorldTab).toBe('Le monde G&L');
    expect(texts.glCredential).toBe('Compte ForêtMap existant (mot de passe conservé)');
  });

  test('autre installation : ses noms partout, aucun nom d’origine', async () => {
    const texts = await loadTexts(OTHER_BRAND);
    expect(texts.planTitle).toBe('Plan Jean Moulin');
    expect(texts.staffTitle).toBe('Plan personnels — Jean Moulin');
    expect(texts.logout).toBe('Quitter EdenMap proprement.');
    expect(texts.conflict).toBe('Retiré côté EdenMap, toujours dans Moodle');
    expect(texts.gatingSource).toBe('EdenMap (par élève)');
    expect(texts.oauth.oauth_email_not_allowed).toMatch(/non autorisée pour EdenMap\./);
    expect(texts.oauth.visitor).toMatch(/sur la fiche EdenMap,/);
    expect(texts.pseudoExample).toBe('momo_jean_moulin');
    expect(texts.glWorldTab).toBe('Le monde LJ');
    expect(texts.glCredential).toBe('Compte EdenMap existant (mot de passe conservé)');
    expect(JSON.stringify(texts)).not.toMatch(/For[eê]tMap|Lyautey|G&L/i);
  });

  test('sans nom : une formulation entière, ni trou ni séparateur orphelin', async () => {
    const texts = await loadTexts({ appName: '', orgShortName: '' });
    expect(texts.planTitle).toBe('Plan');
    expect(texts.staffTitle).toBe('Plan personnels');
    expect(texts.logout).toBe('Quitter l’application proprement.');
    expect(texts.conflict).toBe('Retiré côté application, toujours dans Moodle');
    expect(texts.oauth.oauth_account_not_found).toMatch(/^Aucun compte pour cette/);
    expect(texts.pseudoExample).toBe('momo');
    expect(texts.glWorldTab).toBe('Le monde du jeu');
    expect(texts.glCredential).toBe('Compte élève existant (mot de passe conservé)');
    for (const message of Object.values(texts.oauth)) expect(message).not.toMatch(/ {2}| \./);
  });

  test('brandText : repli dès qu’un nom utilisé est vide, jeton inconnu intact', async () => {
    const { brandText } = await loadTexts({ ...OTHER_BRAND, orgName: '' });
    expect(brandText('{app} du {org}', '{app} seul')).toBe('EdenMap seul');
    expect(brandText('{glShort} et {count}')).toBe('LJ et {count}');
  });
});
