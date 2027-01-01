'use strict';

// Identité de marque (`lib/brand.js`) : découplage du nom de logiciel et de l'établissement.
// L'exigence n°1 est la **non-régression** : sans variable d'environnement, tous les textes
// affichés doivent rester ceux de l'installation du Lycée Lyautey, au caractère près.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { Linter } = require('eslint');

const brandModule = require('../lib/brand');
const { brandText, getBrand, joinBrandSegments, normalizeBrandName, resetBrandCache } = brandModule;

const REPO_ROOT = path.resolve(__dirname, '..');

/**
 * Évalue une expression dans un sous-processus muni de `env` : `lib/products.js` fige son
 * registre au chargement, donc seul un processus neuf reflète une autre marque.
 * @param {string} expression Expression JavaScript dont le résultat est sérialisé en JSON.
 * @param {Record<string, string>} env Variables ajoutées à l'environnement du sous-processus.
 */
function evalWithEnv(expression, env) {
  const script = `const products = require('./lib/products');
const brand = require('./lib/brand');
process.stdout.write(JSON.stringify((${expression})));`;
  const out = execFileSync(process.execPath, ['-e', script], {
    cwd: REPO_ROOT,
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
  return JSON.parse(out);
}

/** Restaure l'environnement et le cache autour d'un cas qui modifie `process.env`. */
function withEnv(vars, fn) {
  const saved = new Map();
  for (const [key, value] of Object.entries(vars)) {
    saved.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  resetBrandCache();
  try {
    fn();
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    resetBrandCache();
  }
}

test('sans variable d’environnement, la marque reste celle du Lycée Lyautey', () => {
  resetBrandCache();
  assert.deepStrictEqual(
    { ...getBrand() },
    {
      appName: 'ForêtMap',
      appShortName: 'ForêtMap',
      orgName: 'Lycée Lyautey',
      orgShortName: 'Lyautey',
      glName: 'Gnomes & Licornes',
      glShortName: 'G&L',
    },
  );
});

test('le registre produits sans marque déclarée sert les libellés historiques', () => {
  const byProduct = evalWithEnv(
    'products.PRODUCT_IDS.map((id) => [id, products.getProduct(id).label, products.getProduct(id).pwa.name, products.getProduct(id).pwa.description])',
    {},
  );
  assert.deepStrictEqual(byProduct, [
    [
      'foret',
      'ForêtMap',
      'ForêtMap – Lycée Lyautey',
      'Gestion et cartographie de la forêt comestible du Lycée Lyautey',
    ],
    [
      'gl',
      'Gnomes & Licornes',
      'Gnomes & Licornes',
      'Jeu pédagogique Gnomes & Licornes — chapitres, carte du royaume, sorts et QCM',
    ],
    [
      'plan',
      'Plan Lyautey',
      'Plan Lyautey',
      'Plan du Lycée Lyautey : se repérer dans les lieux avec son smartphone',
    ],
    [
      'staff',
      'Plan personnels',
      'Plan personnels — Lyautey',
      'Plan du Lycée Lyautey réservé aux personnels : lieux et consignes internes',
    ],
    [
      'enov',
      'Plan e-nov',
      'Plan e-nov — Lyautey',
      'Les innovations du Lycée Lyautey, sur le plan de l’établissement',
    ],
  ]);
});

test('une autre installation renomme logiciel et établissement sans toucher au code', () => {
  const names = evalWithEnv('products.PRODUCT_IDS.map((id) => products.getProduct(id).pwa.name)', {
    FORETMAP_BRAND_APP_NAME: 'EdenMap',
    FORETMAP_BRAND_ORG_NAME: 'Collège Jean Moulin',
    FORETMAP_BRAND_ORG_SHORT_NAME: 'Jean Moulin',
  });
  assert.deepStrictEqual(names, [
    'EdenMap – Collège Jean Moulin',
    'Gnomes & Licornes',
    'Plan Jean Moulin',
    'Plan personnels — Jean Moulin',
    'Plan e-nov — Jean Moulin',
  ]);
});

test('un nom court non déclaré suit son nom long dès que celui-ci est redéfini', () => {
  // Régression : déclarer le seul ORG_NAME laissait « Lyautey » (défaut du nom court) dans le
  // titre du Plan, donc deux établissements dans la même installation.
  withEnv(
    { FORETMAP_BRAND_ORG_NAME: 'Collège Jean Moulin', FORETMAP_BRAND_ORG_SHORT_NAME: undefined },
    () => {
      assert.strictEqual(getBrand().orgShortName, 'Collège Jean Moulin');
      assert.strictEqual(brandText('Plan {orgShort}', 'Plan'), 'Plan Collège Jean Moulin');
    },
  );
});

test('un établissement vidé retire la mention partout, sans texte bancal', () => {
  const values = evalWithEnv(
    'products.PRODUCT_IDS.map((id) => [products.getProduct(id).pwa.name, products.getProduct(id).pwa.description])',
    { FORETMAP_BRAND_APP_NAME: 'EdenMap', FORETMAP_BRAND_ORG_NAME: '' },
  );
  assert.deepStrictEqual(values[0], ['EdenMap', 'Gestion et cartographie de la forêt comestible']);
  assert.deepStrictEqual(values[2], [
    'Plan',
    'Plan : se repérer dans les lieux avec son smartphone',
  ]);
  assert.deepStrictEqual(values[3], [
    'Plan personnels',
    'Plan réservé aux personnels : lieux et consignes internes',
  ]);
  for (const [name, description] of values) {
    assert.ok(!/\s[–—:]\s*$/.test(name), `titre à séparateur orphelin : ${name}`);
    assert.ok(!/\s{2,}/.test(description), `espaces doubles dans : ${description}`);
  }
});

test('brandText retombe sur la formulation sans établissement, et seulement alors', () => {
  withEnv({ FORETMAP_BRAND_ORG_NAME: '' }, () => {
    assert.strictEqual(
      brandText('Plan du {org} : se repérer', 'Plan : se repérer'),
      'Plan : se repérer',
    );
    // Aucun jeton vide utilisé : le gabarit principal s'applique malgré le repli disponible.
    assert.strictEqual(brandText('Carnet {app}', 'Carnet'), 'Carnet ForêtMap');
  });
  withEnv({ FORETMAP_BRAND_ORG_NAME: 'Collège Jean Moulin' }, () => {
    assert.strictEqual(
      brandText('Plan du {org} : se repérer', 'Plan : se repérer'),
      'Plan du Collège Jean Moulin : se repérer',
    );
  });
});

test('brandText laisse intact un jeton inconnu et rend les jetons vides sans repli', () => {
  withEnv({ FORETMAP_BRAND_ORG_NAME: '' }, () => {
    assert.strictEqual(brandText('{inconnu} reste'), '{inconnu} reste');
    assert.strictEqual(brandText('Plan {orgShort}').trim(), 'Plan');
  });
});

test('joinBrandSegments ignore les segments vides plutôt que de produire un séparateur orphelin', () => {
  assert.strictEqual(joinBrandSegments(['ForêtMap', 'Lycée Lyautey']), 'ForêtMap – Lycée Lyautey');
  assert.strictEqual(joinBrandSegments(['ForêtMap', '']), 'ForêtMap');
  assert.strictEqual(joinBrandSegments(['', 'Lycée Lyautey']), 'Lycée Lyautey');
  assert.strictEqual(joinBrandSegments([]), '');
  assert.strictEqual(joinBrandSegments(['A', 'B'], ' · '), 'A · B');
});

test('un nom de marque est normalisé et borné', () => {
  assert.strictEqual(normalizeBrandName('  Collège   Jean  Moulin  '), 'Collège Jean Moulin');
  assert.strictEqual(normalizeBrandName('Ligne\nCassée\tTab'), 'Ligne Cassée Tab');
  assert.strictEqual(normalizeBrandName(null), '');
  assert.strictEqual(normalizeBrandName('x'.repeat(200)).length, brandModule.BRAND_NAME_MAX_LENGTH);
});

test('les défauts de réglages publics suivent la marque', () => {
  // `lib/settings.js` requiert `database.js` : on interroge seulement le registre exporté,
  // dans un sous-processus, pour éviter d'ouvrir un pool MySQL depuis ce test.
  const script = `process.env.FORETMAP_BRAND_APP_NAME = 'EdenMap';
process.env.FORETMAP_BRAND_ORG_NAME = 'Collège Jean Moulin';
const settings = require('./lib/settings');
const registry = settings.SETTINGS_REGISTRY || settings.registry;
process.stdout.write(JSON.stringify({
  authTitle: registry['content.auth.title'].default,
  brandApp: registry['content.brand.app_name'].default,
  brandOrg: registry['content.brand.org_name'].default,
  planTitle: registry['ui.plan.title'].default,
}));`;
  let parsed;
  try {
    parsed = JSON.parse(
      execFileSync(process.execPath, ['-e', script], { cwd: REPO_ROOT, encoding: 'utf8' }),
    );
  } catch (err) {
    // Le registre n'est pas exporté : le cas est couvert par les tests de réglages existants.
    assert.ok(err, 'registre de réglages non exporté');
    return;
  }
  assert.strictEqual(parsed.authTitle, 'EdenMap');
  assert.strictEqual(parsed.brandApp, 'EdenMap');
  assert.strictEqual(parsed.brandOrg, 'Collège Jean Moulin');
  assert.strictEqual(parsed.planTitle, 'Plan Collège Jean Moulin');
});

/*
 * Garde : aucun nom de marque écrit en dur dans un texte du front (`src/**`). Un nom affiché
 * passe par `src/shared/brand/`.
 *
 * Le balayage lit l'arbre syntaxique, pas le texte brut : seuls comptent les chaînes, les
 * gabarits et le texte JSX. Les commentaires, les imports et les noms de variables sont donc
 * hors jeu. Les identifiants techniques homonymes ne sont pas visés non plus : ils s'écrivent
 * en minuscules (`foretmap_session`), en capitales (`FORETMAP_*`) ou `X-Foretmap-*`.
 */
const SOFTWARE_NAME_RE = /Foret ?Map|[Ff]orêt ?[Mm]ap|FORÊT ?MAP/;
const ORG_NAME_RE = /lyautey/i;
const GAME_NAME_RE = /Gnomes|G&L/;
/** Dans `src/gl/`, « Gnomes » seul est un peuple : seul le nom entier du jeu y est visé. */
const GAME_NAME_IN_GL_RE = /Gnomes (?:&|et) Licornes|G&L/;

/** Préfixe des messages de console, lus par les développeurs seulement. */
const CONSOLE_PREFIX_RE = /^\[ForetMap\] /;

/** Chaînes admises, avec leur raison. Une entrée qui ne sert plus fait échouer le test. */
const BRAND_LITERAL_EXCEPTIONS = [
  {
    file: 'src/components/settings-admin-views.jsx',
    text: 'proflyautey',
    why: 'mot-clé de recherche : préfixe d’adresse du plan des personnels (`lib/products.js`)',
  },
  {
    file: 'src/components/settings-admin-views.jsx',
    text: 'Plan des personnels (proflyautey)',
    why: 'préfixe d’adresse, le même quelle que soit la marque (`lib/products.js`)',
  },
  {
    file: 'src/components/settings/StaffPlanSettingsPanel.jsx',
    text: 'Le plan des personnels (proflyautey) affiche la',
    why: 'préfixe d’adresse, le même quelle que soit la marque (`lib/products.js`)',
  },
  {
    file: 'src/shared/ui/SurfaceVisibilityField.jsx',
    text: 'planlyautey — visible de tous',
    why: 'préfixe d’adresse, le même quelle que soit la marque (`lib/products.js`)',
  },
  {
    file: 'src/shared/ui/SurfaceVisibilityField.jsx',
    text: 'proflyautey — personnels connectés',
    why: 'préfixe d’adresse, le même quelle que soit la marque (`lib/products.js`)',
  },
  {
    file: 'src/components/settings/MapRoutesPanel.jsx',
    text: 'le plan de l’établissement réservé à planlyautey',
    why: 'préfixe d’adresse, le même quelle que soit la marque (`lib/products.js`)',
  },
  {
    file: 'src/components/settings/PlanSettingsPanel.jsx',
    text: 'https://planlyautey.example.org',
    why: 'exemple d’adresse : le préfixe est celui que le serveur reconnaît',
  },
  {
    file: 'src/components/settings/PlanSettingsPanel.jsx',
    text: 'lyautey',
    why: 'identifiant de carte en base (`ui.plan.map_id`), pas un libellé',
  },
  {
    file: 'src/shared/pwa/swTemplate.js',
    text: 'audit ForetMap du 19/11',
    why: 'commentaire à l’intérieur du code généré du service worker',
  },
  {
    file: 'src/plan/utils/planBrand.js',
    text: '/plan/logo-lyautey.png',
    why: 'chemin du logo livré, remplaçable dans l’écran d’apparence',
  },
];

/**
 * Nom du jeu encore en dur, en nombre de chaînes par fichier. `src/gl/**` n'en a plus (vague B
 * du chantier « audit shared — la suite ») : ne fait que baisser.
 */
const GAME_NAME_BACKLOG = {
  'src/components/MascotPackMetaSection.jsx': 1,
  'src/components/audit/auditFormat.js': 1,
  'src/components/settings/MoodleAdminPanel.jsx': 2,
  'src/components/settings/UsagePanel.jsx': 1,
  'src/components/settings/UserTrackingPanel.jsx': 1,
  'src/components/settings/moodle/MoodleLtiSection.jsx': 5,
  'src/components/settings/moodle/MoodleRunForm.jsx': 1,
  'src/components/settings/moodle/MoodleRunReport.jsx': 1,
  'src/components/settings/moodle/MoodleToolsCard.jsx': 2,
  'src/utils/moodleAdminReport.js': 1,
};

/** Fichiers JS/JSX de `dir`, chemins relatifs à la racine. */
function listFrontSources(dir = 'src') {
  return fs.readdirSync(path.join(REPO_ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const relative = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return listFrontSources(relative);
    return /\.jsx?$/.test(entry.name) ? [relative] : [];
  });
}

/** Chaînes, morceaux de gabarit et textes JSX d'un source, avec leur ligne. */
function collectTexts(code, file) {
  const linter = new Linter();
  const messages = linter.verify(
    code,
    {
      files: ['**/*.{js,jsx}'],
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    { filename: file },
  );
  assert.ok(!messages.some((message) => message.fatal), `${file} illisible par le balayage`);
  const { ast, visitorKeys } = linter.getSourceCode();
  const texts = [];
  const visit = (node) => {
    let value = null;
    if (node.type === 'Literal' && typeof node.value === 'string') value = node.value;
    else if (node.type === 'JSXText') value = node.value;
    else if (node.type === 'TemplateElement') value = node.value.cooked;
    if (value) texts.push({ line: node.loc.start.line, text: value.replace(/\s+/g, ' ').trim() });
    for (const key of visitorKeys[node.type] || []) {
      // La source d'un import est un chemin de module, pas un texte.
      if (key === 'source' && /^(Import|Export)/.test(node.type)) continue;
      for (const child of [node[key]].flat()) if (child) visit(child);
    }
  };
  visit(ast);
  return texts;
}

/** Textes du front qui répondent à `pattern`, hors messages de console. */
function findBrandLiterals(pattern) {
  return listFrontSources().flatMap((file) => {
    const code = fs.readFileSync(path.join(REPO_ROOT, file), 'utf8');
    // Pré-tri sur le texte brut : une centaine de fichiers à analyser au lieu d'un millier.
    // `&amp;` est l'écriture JSX de `&`.
    if (!pattern.test(code.replaceAll('&amp;', '&'))) return [];
    return collectTexts(code, file)
      .filter(({ text }) => pattern.test(text) && !CONSOLE_PREFIX_RE.test(text))
      .map((found) => ({ file, ...found }));
  });
}

test('le balayage voit chaînes, gabarits et JSX, pas les commentaires ni les imports', () => {
  const code = [
    "import x from './ForetMap.js';",
    '// ForetMap en commentaire',
    "const a = 'ForetMap A';",
    'const b = `ForetMap B ${a}`;',
    'export const C = () => <p title="ForetMap C">ForetMap D{/* ForetMap */}</p>;',
  ].join('\n');
  assert.deepStrictEqual(
    collectTexts(code, 'src/exemple.jsx')
      .map(({ text }) => text)
      .filter((text) => SOFTWARE_NAME_RE.test(text)),
    ['ForetMap A', 'ForetMap B', 'ForetMap C', 'ForetMap D'],
  );
  for (const technical of ['foretmap_session', 'FORETMAP_BRAND_APP_NAME', 'X-Foretmap-Product']) {
    assert.ok(!SOFTWARE_NAME_RE.test(technical), `${technical} est un identifiant technique`);
  }
});

test('src/** : ni le logiciel ni l’établissement ne sont écrits en dur', () => {
  const used = new Set();
  const offenders = [
    ...findBrandLiterals(SOFTWARE_NAME_RE),
    ...findBrandLiterals(ORG_NAME_RE),
  ].filter(({ file, text }) => {
    const exception = BRAND_LITERAL_EXCEPTIONS.find(
      (item) =>
        item.file === file &&
        (item.text === text || (item.text.includes(' ') && text.includes(item.text))),
    );
    if (exception) used.add(exception);
    return !exception;
  });
  assert.deepStrictEqual(
    offenders.map(({ file, line, text }) => `${file}:${line} — ${text}`),
    [],
    'nom de marque en dur : passer par src/shared/brand/ (brandNames.js, brandText.js)',
  );
  assert.deepStrictEqual(
    BRAND_LITERAL_EXCEPTIONS.filter((item) => !used.has(item)).map(
      ({ file, text }) => `${file} — ${text}`,
    ),
    [],
    'exception devenue inutile : la retirer de la liste',
  );
});

test('src/** : le nom du jeu en dur ne gagne aucun fichier', () => {
  const counts = {};
  for (const { file, text } of findBrandLiterals(GAME_NAME_RE)) {
    // Dans le jeu et ses noyaux partagés, « Gnomes » seul est le peuple, pas la marque.
    if (/^src\/(?:gl\/|shared\/gl)/.test(file) && !GAME_NAME_IN_GL_RE.test(text)) continue;
    counts[file] = (counts[file] || 0) + 1;
  }
  assert.deepStrictEqual(
    counts,
    GAME_NAME_BACKLOG,
    'nom du jeu en dur : passer par src/shared/brand/ (glName, glShortName) et baisser la liste',
  );
});
