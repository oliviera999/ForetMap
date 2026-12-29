'use strict';

/**
 * Dates en UTC (`docs/DATES_UTC.md`) : les connexions, puis la conversion de l'historique, jouée
 * comme sur une base dont le serveur est à UTC+1.
 */

require('./helpers/setup');
const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, pool, queryAll, queryOne, execute } = require('../database');
const { loadExpectedFingerprint } = require('../lib/schemaFingerprint');
const {
  COLONNES_DEJA_UTC,
  LIGNES_DEJA_UTC,
  convertirDatesEnUtc,
  requeteDeConversion,
} = require('../lib/datesUtc');

const JOB = 'dates_utc_test';
const HEURE = 3600 * 1000;
const POSEE = '2026-12-01 15:00:00';
const ETE = '2026-07-01 15:00:00';
const { tables } = loadExpectedFingerprint();

/** Une base née en UTC n'a que la ligne `*` : les autres tables sont inscrites comme déjà faites. */
async function inscrireLesAutres(conn, nommees) {
  const autres = Object.keys(tables).filter((t) => !nommees.includes(t));
  await conn.query(
    'INSERT IGNORE INTO schema_dates_utc (table_name, converted_at) VALUES ' +
      autres.map(() => '(?, UTC_TIMESTAMP())').join(', '),
    autres,
  );
}

/** Rejoue la conversion sur les seules tables nommées, dans la base de test. */
async function rejouer(nommees, fuseauSource) {
  const conn = await pool.getConnection();
  try {
    await conn.query('DELETE FROM schema_dates_utc WHERE table_name IN (?)', [['*', ...nommees]]);
    await inscrireLesAutres(conn, nommees);
    return await convertirDatesEnUtc(conn, { fuseauSource });
  } finally {
    conn.release();
  }
}

before(initSchema);

after(async () => {
  await execute('DELETE FROM scheduled_job_runs WHERE job = ?', [JOB]);
  await execute('DELETE FROM lti_nonces WHERE nonce LIKE ?', [`${JOB}%`]);
  await pool.end();
});

test('connexions : session en UTC, NOW() à l’heure de Node, y compris à plusieurs', async () => {
  const lignes = await Promise.all(
    Array.from({ length: 8 }, () =>
      queryOne('SELECT @@session.time_zone AS fuseau, NOW(3) AS maintenant'),
    ),
  );
  for (const { fuseau, maintenant } of lignes) {
    assert.equal(fuseau, '+00:00');
    assert.ok(Math.abs(maintenant.getTime() - Date.now()) < 60 * 1000);
  }
});

test('colonnes déclarées : toutes existent encore, en DATETIME', () => {
  const declarees = [
    ...Object.entries(COLONNES_DEJA_UTC),
    ...Object.entries(LIGNES_DEJA_UTC).map(([t, c]) => [t, Object.keys(c)]),
  ];
  for (const [table, colonnes] of declarees) {
    for (const colonne of colonnes) {
      assert.match(tables[table]?.columns[colonne]?.type || '', /^datetime/, `${table}.${colonne}`);
    }
  }
});

test('requête : chaque colonne DATETIME de la table est posée, l’ON UPDATE ne se déclenche pas', () => {
  const colonnes = Object.keys(tables.tutorials.columns).filter((c) => /_at$/.test(c));
  assert.equal(requeteDeConversion('tutorials', colonnes), null, 'tout y est déjà en UTC');
  const { sql, parametres } = requeteDeConversion('buildiot_avancement', [
    'created_at',
    'maj',
    'updated_at',
  ]);
  assert.equal(parametres, 2);
  assert.match(sql, /t\.`maj` = t\.`maj`/);
  assert.match(sql, /t\.`updated_at` = COALESCE\(CONVERT_TZ/);
});

test('conversion : NOW() ramené à l’UTC, colonne déjà en UTC intacte, une seule fois', async () => {
  await execute(
    "INSERT INTO scheduled_job_runs (job, outcome, started_at, finished_at) VALUES (?, 'success', ?, NULL)",
    [JOB, POSEE],
  );
  await execute('INSERT INTO lti_nonces (nonce, created_at, expires_at) VALUES (?, ?, ?)', [
    `${JOB}-1`,
    POSEE,
    POSEE,
  ]);
  const lire = async () => ({
    job: await queryOne('SELECT started_at, finished_at FROM scheduled_job_runs WHERE job = ?', [
      JOB,
    ]),
    nonce: await queryOne('SELECT created_at, expires_at FROM lti_nonces WHERE nonce = ?', [
      `${JOB}-1`,
    ]),
  });
  const avant = await lire();
  const bilan = await rejouer(['scheduled_job_runs', 'lti_nonces'], '+01:00');
  assert.equal(bilan.statut, 'converti');
  assert.equal(bilan.tables, 2, 'les tables déjà inscrites au registre ne sont pas reprises');

  const apres = await lire();
  assert.equal(avant.job.started_at - apres.job.started_at, HEURE);
  assert.equal(apres.job.finished_at, null);
  assert.equal(avant.nonce.created_at - apres.nonce.created_at, HEURE);
  assert.equal(avant.nonce.expires_at - apres.nonce.expires_at, 0);

  const conn = await pool.getConnection();
  try {
    const second = await convertirDatesEnUtc(conn, { fuseauSource: '+01:00' });
    assert.equal(second.statut, 'deja_fait');
  } finally {
    conn.release();
  }
  assert.deepEqual(await lire(), apres);
});

test('articles repris d’une observation : leur date est déjà en UTC, pas celle des autres', async () => {
  const uid = `dates-utc-${Date.now()}`;
  await execute(
    "INSERT INTO users (id, user_type, first_name, last_name, display_name, auth_provider, created_at, updated_at) VALUES (?, 'student', 'A', 'B', ?, 'local', NOW(), NOW())",
    [uid, uid],
  );
  const poser = async (modifie) =>
    (
      await execute(
        "INSERT INTO user_journal_articles (user_id, body_markdown, pinned, created_at, updated_at) VALUES (?, 'x', 0, ?, ?)",
        [uid, ETE, modifie],
      )
    ).insertId;
  const ordinaire = await poser(ETE);
  const repris = await poser(ETE);
  const reprisRetouche = await poser(POSEE);
  try {
    for (const [i, id] of [repris, reprisRetouche].entries()) {
      await execute(
        'INSERT INTO user_journal_observation_map (observation_id, article_id, created_at) VALUES (?, ?, NOW())',
        [2000000000 + i, id],
      );
    }
    await rejouer(['user_journal_articles'], '+01:00');
    const rows = await queryAll(
      'SELECT id, created_at, updated_at FROM user_journal_articles WHERE user_id = ? ORDER BY id',
      [uid],
    );
    const vus = rows.map((r) => [r.created_at.toISOString(), r.updated_at.toISOString()]);
    assert.deepEqual(vus, [
      ['2026-07-01T14:00:00.000Z', '2026-07-01T14:00:00.000Z'],
      ['2026-07-01T15:00:00.000Z', '2026-07-01T15:00:00.000Z'],
      ['2026-07-01T15:00:00.000Z', '2026-12-01T14:00:00.000Z'],
    ]);
    assert.ok(ordinaire < repris);
  } finally {
    await execute('DELETE FROM user_journal_observation_map WHERE article_id IN (?, ?)', [
      repris,
      reprisRetouche,
    ]);
    await execute('DELETE FROM user_journal_articles WHERE user_id = ?', [uid]);
    await execute('DELETE FROM users WHERE id = ?', [uid]);
  }
});

test('dernière connexion : l’heure de création suit created_at, une vraie connexion ne bouge pas', async () => {
  const uid = `dates-utc-ls-${Date.now()}`;
  for (const [id, vu] of [
    [`${uid}-a`, POSEE],
    [`${uid}-b`, '2026-12-02 09:30:00.123'],
  ]) {
    await execute(
      "INSERT INTO users (id, user_type, first_name, last_name, display_name, auth_provider, last_seen, created_at, updated_at) VALUES (?, 'student', 'A', 'B', ?, 'local', ?, ?, ?)",
      [id, id, vu, POSEE, POSEE],
    );
  }
  try {
    await rejouer(['users'], '+01:00');
    const rows = await queryAll(
      'SELECT last_seen, created_at FROM users WHERE id IN (?, ?) ORDER BY id',
      [`${uid}-a`, `${uid}-b`],
    );
    assert.deepEqual(
      rows.map((r) => [r.last_seen.toISOString(), r.created_at.toISOString()]),
      [
        ['2026-12-01T14:00:00.000Z', '2026-12-01T14:00:00.000Z'],
        ['2026-12-02T09:30:00.123Z', '2026-12-01T14:00:00.000Z'],
      ],
    );
  } finally {
    await execute('DELETE FROM users WHERE id IN (?, ?)', [`${uid}-a`, `${uid}-b`]);
  }
});

test('panne au milieu : la table revient en arrière et sera reprise', async () => {
  const conn = await pool.getConnection();
  const avant = await queryOne('SELECT started_at FROM scheduled_job_runs WHERE job = ?', [JOB]);
  try {
    await conn.query(
      "DELETE FROM schema_dates_utc WHERE table_name IN ('*', 'scheduled_job_runs')",
    );
    await inscrireLesAutres(conn, ['scheduled_job_runs']);
    const bancal = {
      query: (sql, p) =>
        sql.startsWith('UPDATE schema_dates_utc')
          ? Promise.reject(new Error('panne'))
          : conn.query(sql, p),
      beginTransaction: () => conn.beginTransaction(),
      commit: () => conn.commit(),
      rollback: () => conn.rollback(),
    };
    await assert.rejects(convertirDatesEnUtc(bancal, { fuseauSource: '+01:00' }), /panne/);
    const [reste] = await conn.query(
      "SELECT table_name FROM schema_dates_utc WHERE table_name IN ('*', 'scheduled_job_runs')",
    );
    assert.deepEqual(reste, []);
    const pendant = await queryOne('SELECT started_at FROM scheduled_job_runs WHERE job = ?', [
      JOB,
    ]);
    assert.equal(avant.started_at - pendant.started_at, 0);
    assert.equal((await convertirDatesEnUtc(conn, { fuseauSource: '+01:00' })).tables, 1);
  } finally {
    conn.release();
  }
  const apres = await queryOne('SELECT started_at FROM scheduled_job_runs WHERE job = ?', [JOB]);
  assert.equal(avant.started_at - apres.started_at, HEURE);
});
