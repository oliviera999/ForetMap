'use strict';

// Notice « Vos données » (audit sécurité/RGPD du 30/09/2026, RG1) : ce que le serveur doit
// garantir pour qu'elle dise vrai.
//  1. Les durées affichées recopient les constantes du code : une purge raccourcie ou allongée
//     sans mise à jour de la notice ferait tomber ce test.
//  2. Le contact « données personnelles » est un réglage public, servi à TOUS les produits
//     (la notice se lit sans compte sur ForetMap, G&L, le plan et le plan des personnels).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');

function readConst(file, name) {
  const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const match = new RegExp(`const ${name} = ([0-9 *]+);`).exec(source);
  assert.ok(match, `${name} introuvable dans ${file}`);
  return match[1]
    .split('*')
    .map((part) => Number(part.trim()))
    .reduce((a, b) => a * b, 1);
}

async function loadNotice() {
  // Windows : `import()` exige une URL `file://`, pas un chemin `C:\…`.
  return import(pathToFileURL(path.join(ROOT, 'src/shared/privacy/privacyNoticeContent.js')).href);
}

test('notice : les durées de conservation affichées sont celles du code', async () => {
  const { PRIVACY_RETENTION: R } = await loadNotice();
  const purge = require('../scripts/purge-audit-logs');
  const { IDENTITY_SETTINGS } = require('../lib/settings/identity');

  assert.equal(R.securityDays, purge.DEFAULT_RETENTION_DAYS);
  assert.equal(R.historyDays, purge.DEFAULT_HISTORY_RETENTION_DAYS);
  assert.equal(R.activityDays, purge.DEFAULT_ACTIVITY_RETENTION_DAYS);
  assert.equal(R.usageCountersDays, purge.DEFAULT_VISITS_RETENTION_DAYS);
  assert.equal(R.ipFullDays, purge.DEFAULT_IP_RETENTION_DAYS);
  assert.equal(
    R.accountMonthsAfterDeparture,
    require('../lib/retention/policy').ACCOUNT_RETENTION_MONTHS,
  );
  assert.equal(R.sessionMinutes * 60, IDENTITY_SETTINGS['security.jwt_ttl_base_seconds'].default);
  assert.equal(
    R.sessionMaxHours * 3600,
    IDENTITY_SETTINGS['security.jwt_sliding_max_seconds'].default,
  );
  assert.equal(R.notificationsDays, readConst('lib/notifications.js', 'DEFAULT_RETENTION_DAYS'));
  assert.equal(R.notificationsDays, readConst('lib/glNotifications.js', 'DEFAULT_RETENTION_DAYS'));
  assert.equal(
    R.passwordResetMinutes,
    readConst('lib/passwordReset.js', 'PASSWORD_RESET_TTL_MINUTES'),
  );
  assert.equal(R.guestVisitHours * 3600, readConst('routes/visit.js', 'ANON_TTL_SECONDS'));
  assert.equal(R.planAccessDays * 86400, readConst('lib/planAccess.js', 'PLAN_ACCESS_TTL_SECONDS'));
  assert.equal(
    R.staffPlanAccessDays * 86400,
    readConst('lib/staffPlanAccess.js', 'STAFF_PLAN_ACCESS_TTL_SECONDS'),
  );
  assert.equal(R.oauthLtiMinutes * 60 * 1000, readConst('routes/auth.js', 'OAUTH_STATE_TTL_MS'));
  assert.equal(R.oauthLtiMinutes * 60 * 1000, readConst('lib/lti/oidc.js', 'TTL_MS'));
  // Durées des laissez-passer réglables : défaut et plafond du registre (`lib/settings/plan.js`).
  const { PLAN_SETTINGS } = require('../lib/settings/plan');
  for (const key of ['security.plan_access_pass_days', 'security.enov_plan_access_pass_days']) {
    assert.equal(PLAN_SETTINGS[key].default, R.planAccessDays, key);
    assert.equal(PLAN_SETTINGS[key].max, R.planAccessMaxDays, key);
  }
  const staffDays = PLAN_SETTINGS['security.staff_plan_access_pass_days'];
  assert.equal(staffDays.default, R.staffPlanAccessDays);
  assert.equal(staffDays.max, R.staffPlanAccessMaxDays);
});

test('réglage privacy.data_contact : public, texte borné, vide par défaut', async () => {
  const { PRIVACY_SETTINGS } = require('../lib/settings/privacy');
  const { PRIVACY_CONTACT_MAX_LENGTH } = await loadNotice();
  const meta = PRIVACY_SETTINGS['privacy.data_contact'];
  assert.ok(meta, 'réglage absent du registre');
  assert.equal(meta.scope, 'public');
  assert.equal(meta.type, 'string');
  assert.equal(meta.default, '');
  assert.equal(meta.maxLength, PRIVACY_CONTACT_MAX_LENGTH);
});

test('réglage privacy.data_contact : servi à chaque produit par /api/settings/public', () => {
  const { PUBLIC_SETTINGS_SCOPES, scopePublicSettings } = require('../lib/publicSettingsScope');
  const nested = {
    privacy: { data_contact: 'DPO : dpo@exemple.invalid', external_assets_mode: 'local' },
    ui: { auth: { allow_register: true } },
  };
  for (const product of Object.keys(PUBLIC_SETTINGS_SCOPES)) {
    const scoped = scopePublicSettings(nested, product);
    assert.equal(
      scoped?.privacy?.data_contact,
      'DPO : dpo@exemple.invalid',
      `contact absent pour le produit ${product}`,
    );
  }
});

test('notice du plan e-nov : celle du plan public, sous son propre nom', async () => {
  const { buildPrivacyNotice, PRIVACY_NOTICE_PRODUCTS } = await loadNotice();
  const { PRODUCT_IDS } = require('../lib/products');
  // Chaque produit du registre a sa notice : un produit ajouté sans elle ne la servirait pas.
  for (const id of PRODUCT_IDS) assert.ok(PRIVACY_NOTICE_PRODUCTS.includes(id), id);

  const brand = { orgName: 'Lycée Test', orgShortName: 'Test' };
  const enov = buildPrivacyNotice({ product: 'enov', brand });
  const plan = buildPrivacyNotice({ product: 'plan', brand });
  assert.equal(enov.productName, 'Plan e-nov Test');
  // Même contenu (aucune donnée, cookie de code), nom du produit mis à part.
  const strip = (notice) =>
    JSON.stringify(notice.sections).split(notice.productName).join('<produit>');
  assert.equal(strip(enov), strip(plan));
  assert.equal(enov.product, 'plan', 'mise en page du plan public');
});

test('notice ForêtMap : choix fait au quiz et temps de réponse (finalité, agrégats), tutoyée', async () => {
  const { buildPrivacyNotice } = await loadNotice();
  const notice = buildPrivacyNotice({ product: 'foret' });
  const donnees = notice.sections.find((s) => s.id === 'donnees');
  const line = donnees.items.find((item) => item.includes('le choix que tu as fait'));
  assert.ok(line, 'phrase sur le choix fait au quiz absente');
  assert.match(line, /le temps mis à répondre/);
  assert.match(line, /servent à améliorer les questions/);
  assert.match(line, /aucun nom d’élève/);
  assert.doesNotMatch(line, /\bvous\b/i, 'texte élève tutoyé');
  // G&L garde le choix du joueur (migration 446), jamais le temps mis à répondre.
  const gl = JSON.stringify(buildPrivacyNotice({ product: 'gl' }).sections);
  assert.match(gl, /à chaque réponse à un QCM, le choix que tu as fait/);
  assert.ok(!gl.includes('temps mis à répondre'));
  for (const product of ['plan', 'staff']) {
    const text = JSON.stringify(buildPrivacyNotice({ product }).sections);
    assert.ok(!text.includes('le choix que tu as fait'), `${product} : phrase absente`);
  }
});

test('notice ForêtMap : section « Tes badges » (sources, qui les voit, durée), tutoyée', async () => {
  const { buildPrivacyNotice, PRIVACY_RETENTION: R } = await loadNotice();
  const notice = buildPrivacyNotice({ product: 'foret' });
  const badges = notice.sections.find((s) => s.id === 'badges');
  assert.ok(badges, 'section badges absente');
  const text = [...badges.paragraphs, ...badges.items].join(' ');
  for (const source of ['tâches validées', 'observations validées', 'quiz', 'tutoriels']) {
    assert.ok(text.includes(source), `source manquante : ${source}`);
  }
  assert.match(text, /qui les voit/);
  assert.match(text, /nulle part en public/);
  assert.match(text, /autant que ton compte/);
  assert.equal(R.accountMonthsAfterDeparture, 12);
  assert.match(text, /1 an après ton départ/);
  assert.doesNotMatch(text, /\bvous\b/i, 'texte élève tutoyé');
  for (const product of ['gl', 'plan', 'staff']) {
    assert.ok(
      !buildPrivacyNotice({ product }).sections.some((s) => s.id === 'badges'),
      `${product} : pas de section badges`,
    );
  }
});

test('notice : les durées des observations sont celles de la purge planifiée', async () => {
  const { PRIVACY_RETENTION: R } = await loadNotice();
  const policy = require('../lib/retention/policy');
  assert.equal(R.observationRefusedPhotoDays, policy.OBSERVATION_REFUSED_PHOTO_RETENTION_DAYS);
  assert.equal(R.observationRefusedDays, policy.OBSERVATION_REFUSED_RETENTION_DAYS);
  assert.equal(R.observationPendingDays, policy.OBSERVATION_PENDING_RETENTION_DAYS);
  // La purge applique bien ces durées : la catégorie est branchée et les annonce.
  const { CATEGORY_KEYS } = require('../lib/retention/retentionPurge');
  assert.ok(CATEGORY_KEYS.includes('observations'));
});

test('notice ForêtMap : section « Tes observations de terrain » (collecte, finalité, qui les voit, durées), tutoyée', async () => {
  const { buildPrivacyNotice, PRIVACY_RETENTION: R } = await loadNotice();
  const notice = buildPrivacyNotice({ product: 'foret' });
  const section = notice.sections.find((s) => s.id === 'observations');
  assert.ok(section, 'section observations absente');
  const text = [...section.paragraphs, ...section.items].join(' ');

  // Collecte : observations ET photos ; finalité : l'inventaire de l'établissement.
  assert.match(text, /ce que tu écris et les photos que tu ajoutes/);
  assert.match(text, /inventaire des êtres vivants de l’établissement/);
  // Retrait des informations cachées (annoncé seulement parce qu'il est testé :
  // tests/species-observations-exif.test.js).
  assert.match(text, /position GPS/);
  assert.match(text, /effacées à l’envoi/);
  // Qui les voit (tests/species-observations-visibility.test.js).
  assert.match(text, /toi, et les enseignants chargés de les vérifier/);
  assert.match(text, /Les autres élèves ne voient ni ton texte ni tes photos/);
  // Durées : chaque nombre affiché vient de la table des durées.
  assert.ok(text.includes(`au bout de ${R.observationRefusedPhotoDays} jours`), 'photo refusée');
  assert.ok(text.includes(`au bout de ${R.observationRefusedDays} jours`), 'observation refusée');
  assert.equal(R.observationPendingDays, 365);
  assert.match(text, /personne ne l’a examinée au bout de 1 an/);
  assert.match(text, /autant que ton compte/);
  assert.match(text, /1 an après ton départ/);
  assert.match(text, /export de tes données/);
  assert.doesNotMatch(text, /\bvous\b|\bvotre\b|\bvos\b/i, 'texte élève tutoyé');

  // Le reste de la notice dit la même chose.
  const all = (id) => {
    const s = notice.sections.find((x) => x.id === id);
    return [...s.paragraphs, ...s.items].join(' ');
  };
  assert.match(all('finalites'), /inventaire des êtres vivants/);
  assert.match(all('donnees'), /photos, observations/);
  assert.doesNotMatch(all('destinataires'), /observations partagées/);
  assert.match(all('destinataires'), /ni tes observations de terrain ni leurs photos/);

  // Rien n'est retiré de l'existant : la section des durées annonce toujours l'effacement
  // des observations et des photos avec le compte.
  assert.match(JSON.stringify(notice.sections), /observations, messages et photos sont effacés/);

  for (const product of ['gl', 'plan', 'staff', 'enov']) {
    assert.ok(
      !buildPrivacyNotice({ product }).sections.some((s) => s.id === 'observations'),
      `${product} : pas de section observations`,
    );
  }
});

test('notice ForêtMap : aucun nom de marque ou d’établissement en dur dans la section observations', async () => {
  const { buildPrivacyNotice } = await loadNotice();
  const brand = { appName: 'LogicielTemoin', orgName: 'EtablissementTemoin', orgShortName: 'ET' };
  const section = buildPrivacyNotice({ product: 'foret', brand }).sections.find(
    (s) => s.id === 'observations',
  );
  const text = [...section.paragraphs, ...section.items].join(' ');
  assert.doesNotMatch(text, /For[êe]t\s?Map|Lyautey|lycée/i);
});
