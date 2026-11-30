'use strict';

/**
 * Migration « pages servies » (chantier G&L « décisions », lot contenu-5, étiquette
 * `mig-pages-servies` ; décisions I7 et « Mon sac » du 24/11/2026). Quatre blocs gardés par
 * l'ancien texte :
 *   A. `rules` encore à l'amorce de la migration 080 → le texte I.1 de
 *      `docs/prompts/gl-decisions/sources/pages-servies.md` ;
 *   B. `world` : deux phrases d'avant → remplacées ;
 *   C. grimoires des quatre mondes (par `slug`) qui disent encore « un cœur pour les Gnomes » → le
 *      gabarit I.3 ; l'épilogue perd la ligne « > Le grimoire complet est consultable… » ;
 *   D. `rules` qui porte « ## Le Seuil » → « ## Mon sac » et « Ton sac est ton espace à toi ».
 *
 * Le test rejoue le fichier, pose ses propres lignes d'avant, puis remet les tables en état. Le
 * fichier est retrouvé par son suffixe : son numéro se prend à la fusion.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, execute, queryOne, pool, splitSqlStatements } = require('../database');
const { createGlChapterWithMarker } = require('./helpers/glFixtures');

const ROOT = path.join(__dirname, '..');
const DOSSIER = path.join(ROOT, 'migrations');
const SUFFIXE = '_gl_pages_servies.sql';
const SOURCE = path.join(ROOT, 'docs', 'prompts', 'gl-decisions', 'sources', 'pages-servies.md');
const INSTANTANE = path.join(ROOT, 'data', 'gl', 'sim', 'contenu-prod-2026-11-07.json');

/** Page d'amorce d'une base neuve (migration 080). */
const AMORCE =
  '## Règles essentielles\n\n1. Le Maître du Jeu (MJ) pilote la partie.\n2. Chaque équipe agit à son tour.\n3. Les décisions se prennent en équipe.\n4. Le respect des autres équipes est obligatoire.';
const SEUIL_TITRE = '## Le Seuil';
const SEUIL_PHRASE = 'Le Seuil est ton espace à toi';
const SAC_TITRE = '## Mon sac';
const SAC_PHRASE =
  'Ton sac est ton espace à toi : ton expédition, tes défis, tes sortilèges, tes badges, et ce que tu peux faire entre deux séances.';

const MONDE_AVANT_1 =
  'À chacun sa voie : **Gnome**, dont les mains patientes réparent les fils rompus et redonnent vie à la terre ; ou **Licorne**, dont le regard démasque les poisons et dont le savoir devient pouvoir.';
const MONDE_APRES_1 =
  'Votre équipe reçoit une forme, et vous serez les deux avant la fin du voyage : **Gnome**, dont les mains patientes réparent les fils rompus et redonnent vie à la terre ; ou **Licorne**, dont le regard voit ce qui se cache et démasque les poisons.';
const MONDE_AVANT_2 = "une arme que vous n'attendiez pas";
const MONDE_APRES_2 = "un pouvoir que vous n'attendiez pas";

const GRIMOIRES = {
  'tropiques-africains': [
    'Tropiques africains',
    'Dans ce monde, le Souffle se fait à peine sentir : le vivant tient, à condition de le regarder de près.',
  ],
  'aride-chaud': [
    'Aride chaud',
    'Dans ce monde, le Souffle prend le visage de la Grise : les couleurs pâlissent.',
  ],
  'tempere-atlantique': [
    'Tempéré atlantique',
    'Dans ce monde, le Souffle prend le visage du Silence : les chants du vivant se taisent un à un.',
  ],
  'eurasie-continentale': [
    'Grand Nord',
    "Dans ce monde, le Souffle prend deux visages : le Détricotage dans la taïga, puis l'Effacement au-delà des arbres.",
  ],
};
const EPILOGUE = 'toundra-arctique';
const LIGNE_EPILOGUE = "> Le grimoire complet est consultable dans l'onglet **Sortilèges**.";

const grimoireAttendu = (titre, phrase) =>
  `## Grimoire du chapitre — ${titre}\n\nDeux peuples, deux gestes. Les **Gnomes** réparent : la main qui renoue un fil rompu et soigne une terre. Les **Licornes** révèlent : l'œil qui voit ce qui se cache et démasque un poison.\n\n${phrase}\n\nLes sortilèges de ce chapitre sont ci-dessous. Chacun dit ce qu'il coûte en gemmes et à quel moment du tour on peut le lancer. Le prof en ouvre de nouveaux au fil des séances.`;

/** Texte I.1 de la source, déplié : un paragraphe ou une puce par ligne. */
function texteI1() {
  if (!fs.existsSync(SOURCE)) return null;
  const md = fs.readFileSync(SOURCE, 'utf8');
  const debut = md.indexOf('```markdown\n', md.indexOf('### I.1')) + '```markdown\n'.length;
  const bloc = md.slice(debut, md.indexOf('\n```', debut));
  return bloc
    .split(/\n\s*\n/)
    .map((para) => {
      const items = [];
      for (const ligne of para.split('\n')) {
        if (/^(- |\d+\. |#+ )/.test(ligne) || items.length === 0) items.push(ligne.trim());
        else items[items.length - 1] += ` ${ligne.trim()}`;
      }
      return items.join('\n');
    })
    .join('\n\n');
}

/** Anciens grimoires (instantané du 07/11), par slug. */
function anciensGrimoires() {
  const { columns, rows } = JSON.parse(fs.readFileSync(INSTANTANE, 'utf8')).tables.gl_chapters;
  const out = {};
  for (const r of rows) {
    const o = Array.isArray(r) ? Object.fromEntries(columns.map((c, i) => [c, r[i]])) : r;
    out[o.slug] = o.sortileges_markdown;
  }
  return out;
}

let fichier = null;
const pagesDOrigine = {};
const chapitresDOrigine = {};
const chapitresCrees = [];

async function jouerLaMigration() {
  const sql = fs.readFileSync(fichier, 'utf8');
  const conn = await pool.getConnection();
  try {
    for (const stmt of splitSqlStatements(sql)) await conn.query(stmt);
  } finally {
    conn.release();
  }
}

const lirePage = (slug) =>
  queryOne('SELECT title, body_markdown, updated_by FROM gl_content_pages WHERE slug = ? LIMIT 1', [
    slug,
  ]);
const poserPage = (slug, corps) =>
  execute('UPDATE gl_content_pages SET body_markdown = ? WHERE slug = ?', [corps, slug]);
const lireGrimoire = async (slug) =>
  (await queryOne('SELECT sortileges_markdown FROM gl_chapters WHERE slug = ? LIMIT 1', [slug]))
    ?.sortileges_markdown ?? null;
const poserGrimoire = (slug, corps) =>
  execute('UPDATE gl_chapters SET sortileges_markdown = ? WHERE slug = ?', [corps, slug]);

before(async () => {
  await initSchema();
  const trouves = fs.readdirSync(DOSSIER).filter((f) => /^\d{3}_/.test(f) && f.endsWith(SUFFIXE));
  assert.equal(trouves.length, 1, `un seul fichier « NNN${SUFFIXE} » attendu`);
  fichier = path.join(DOSSIER, trouves[0]);
  for (const slug of ['rules', 'world']) {
    pagesDOrigine[slug] = await lirePage(slug);
    assert.ok(pagesDOrigine[slug], `la page « ${slug} » existe (migration 080)`);
  }
  for (const slug of [...Object.keys(GRIMOIRES), EPILOGUE]) {
    const row = await queryOne('SELECT id, sortileges_markdown FROM gl_chapters WHERE slug = ?', [
      slug,
    ]);
    if (row) {
      chapitresDOrigine[slug] = row.sortileges_markdown;
    } else {
      const { chapter } = await createGlChapterWithMarker({ slug });
      chapitresCrees.push(chapter.id);
    }
  }
});

after(async () => {
  for (const [slug, page] of Object.entries(pagesDOrigine)) {
    if (page) {
      await execute(
        'UPDATE gl_content_pages SET body_markdown = ?, updated_by = ? WHERE slug = ?',
        [page.body_markdown, page.updated_by, slug],
      );
    }
  }
  for (const [slug, corps] of Object.entries(chapitresDOrigine)) await poserGrimoire(slug, corps);
  for (const id of chapitresCrees) await execute('DELETE FROM gl_chapters WHERE id = ?', [id]);
});

test('base neuve : l’amorce de la 080 devient « Les règles du jeu » d’aujourd’hui, section « Mon sac »', async () => {
  await poserPage('rules', AMORCE);
  await jouerLaMigration();
  const page = (await lirePage('rules')).body_markdown;

  assert.ok(page.includes("l'Éclaireuse ou l'Éclaireur montre l'endroit"));
  assert.ok(page.includes(`${SAC_TITRE}\n\n${SAC_PHRASE}`));
  assert.ok(!page.includes('Seuil'), '« Seuil » reste dans la page');
  assert.ok(!/(?<!\p{L})MJ(?!\p{L})/u.test(page), '« MJ » reste dans la page');
  assert.ok(!/(?<!\p{L})partie(?!\p{L})/u.test(page), '« partie » reste dans la page');
  assert.ok(!page.includes('Maître du Jeu'));
  assert.equal((await lirePage('rules')).updated_by, 'seed:pages-servies');
  // Un paragraphe ou une puce par ligne : aucune ligne ne commence par une suite de phrase.
  for (const ligne of page.split('\n')) {
    assert.ok(!/^\s+\S/.test(ligne), `ligne pliée : « ${ligne} »`);
  }

  const i1 = texteI1();
  if (i1) {
    const attendu = i1
      .replace(SEUIL_TITRE, SAC_TITRE)
      .replace(SEUIL_PHRASE, 'Ton sac est ton espace à toi');
    assert.equal(page, attendu, 'la page est le texte I.1 de la source, section renommée');
  }
});

test('page comme en prod (I.1 avec « ## Le Seuil ») : seuls l’intitulé et la première phrase changent', async (t) => {
  const i1 = texteI1();
  if (!i1) {
    t.skip('sources du chantier retirées du dépôt');
    return;
  }
  assert.ok(i1.includes(SEUIL_TITRE) && i1.includes(SEUIL_PHRASE));
  await poserPage('rules', i1);
  await jouerLaMigration();
  const page = (await lirePage('rules')).body_markdown;
  assert.equal(
    page,
    i1.replace(SEUIL_TITRE, SAC_TITRE).replace(SEUIL_PHRASE, 'Ton sac est ton espace à toi'),
  );
  assert.ok(page.includes(`${SAC_TITRE}\n\n${SAC_PHRASE}`));
});

test('page réécrite à la main (ni amorce, ni « ## Le Seuil ») : intacte', async () => {
  const main =
    '## Nos règles\n\nUne page écrite par le prof. Le seuil du camp reste un nom commun.';
  await poserPage('rules', main);
  await jouerLaMigration();
  assert.equal((await lirePage('rules')).body_markdown, main);
});

test('« Introduction » : les deux phrases d’avant sont remplacées ; sans elles, intacte', async () => {
  const avant = `Bienvenue.\n\n${MONDE_AVANT_1}\n\nLe savoir est ${MONDE_AVANT_2}.`;
  await poserPage('world', avant);
  await jouerLaMigration();
  assert.equal(
    (await lirePage('world')).body_markdown,
    `Bienvenue.\n\n${MONDE_APRES_1}\n\nLe savoir est ${MONDE_APRES_2}.`,
  );

  const sans = 'Bienvenue dans **Gnomes & Licornes**, un univers fantastique et écologique.';
  await poserPage('world', sans);
  await jouerLaMigration();
  assert.equal((await lirePage('world')).body_markdown, sans);
});

test('grimoires : les anciens textes sont remplacés, l’épilogue perd sa ligne ; sans eux, intacts', async () => {
  const anciens = anciensGrimoires();
  for (const slug of [...Object.keys(GRIMOIRES), EPILOGUE]) {
    assert.ok(anciens[slug], `ancien grimoire « ${slug} » dans l’instantané`);
    await poserGrimoire(slug, anciens[slug]);
  }
  await jouerLaMigration();
  for (const [slug, [titre, phrase]] of Object.entries(GRIMOIRES)) {
    assert.equal(await lireGrimoire(slug), grimoireAttendu(titre, phrase), slug);
  }
  const epilogue = await lireGrimoire(EPILOGUE);
  assert.ok(!epilogue.includes(LIGNE_EPILOGUE));
  assert.ok(epilogue.startsWith('## Grimoire — Épilogue\n\n'));
  assert.ok(!/\s$/.test(epilogue), 'aucune ligne vide laissée en fin de texte');
  assert.equal(epilogue, anciens[EPILOGUE].split(`\n\n${LIGNE_EPILOGUE}`).join(''));

  const main = '## Grimoire écrit par le prof\n\nUn texte à garder.';
  for (const slug of [...Object.keys(GRIMOIRES), EPILOGUE]) await poserGrimoire(slug, main);
  await jouerLaMigration();
  for (const slug of [...Object.keys(GRIMOIRES), EPILOGUE]) {
    assert.equal(await lireGrimoire(slug), main, slug);
  }
});

test('second passage : sans effet', async () => {
  await poserPage('rules', AMORCE);
  await poserPage('world', `${MONDE_AVANT_1} ${MONDE_AVANT_2}`);
  const anciens = anciensGrimoires();
  for (const slug of [...Object.keys(GRIMOIRES), EPILOGUE])
    await poserGrimoire(slug, anciens[slug]);

  await jouerLaMigration();
  const lire = async () => ({
    rules: (await lirePage('rules')).body_markdown,
    world: (await lirePage('world')).body_markdown,
    grimoires: await Promise.all([...Object.keys(GRIMOIRES), EPILOGUE].map(lireGrimoire)),
  });
  const premier = await lire();
  await jouerLaMigration();
  assert.deepEqual(await lire(), premier);
});
