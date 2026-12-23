'use strict';

/**
 * Signalement d'un commentaire contextuel : une seule écriture pour ForêtMap et G&L
 * (`createContextCommentReport`), et un seul calcul de l'acteur (`getActor`).
 */

require('./helpers/setup');
const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const { initSchema, queryAll, execute } = require('../database');
const { createContextCommentReport } = require('../lib/shared/contextCommentsCore');
const { getActor } = require('../lib/shared/participationGuards');

const COMMENT_ID = crypto.randomUUID();
const PLAYER = { userType: 'gl_player', userId: '41' };

before(async () => {
  await initSchema();
  await execute(
    `INSERT INTO context_comments (id, context_type, context_id, author_user_type, author_user_id, body)
     VALUES (?, 'gl_chapter', '1', 'gl_player', '40', 'Message à signaler')`,
    [COMMENT_ID],
  );
});

after(async () => {
  await execute('DELETE FROM context_comments WHERE id = ?', [COMMENT_ID]);
});

test('un seul signalement ouvert par personne et par commentaire', async () => {
  const first = await createContextCommentReport(COMMENT_ID, PLAYER, 'Propos blessants');
  assert.equal(first.status, 201);
  assert.ok(first.reportId > 0);

  assert.deepEqual(await createContextCommentReport(COMMENT_ID, PLAYER, 'Encore'), {
    status: 409,
    error: 'Signalement déjà envoyé pour ce commentaire',
  });

  // Même identifiant, autre type de compte : c'est une autre personne.
  const other = await createContextCommentReport(
    COMMENT_ID,
    { userType: 'student', userId: '41' },
    'Propos blessants',
  );
  assert.equal(other.status, 201);

  // Un signalement traité n'empêche pas d'en envoyer un nouveau.
  await execute("UPDATE context_comment_reports SET status = 'resolved' WHERE id = ?", [
    first.reportId,
  ]);
  const again = await createContextCommentReport(COMMENT_ID, PLAYER, 'Récidive');
  assert.equal(again.status, 201);

  const rows = await queryAll(
    `SELECT reporter_user_type, reporter_user_id, reason, status
       FROM context_comment_reports WHERE comment_id = ? ORDER BY id`,
    [COMMENT_ID],
  );
  assert.deepEqual(
    rows.map((r) => [r.reporter_user_type, r.reporter_user_id, r.reason, r.status]),
    [
      ['gl_player', '41', 'Propos blessants', 'resolved'],
      ['student', '41', 'Propos blessants', 'open'],
      ['gl_player', '41', 'Récidive', 'open'],
    ],
  );
});

test('getActor : session G&L (sans canonicalUserId) et session ForêtMap', () => {
  assert.deepEqual(getActor({ product: 'gl', userType: 'GL_Player', userId: 41 }), PLAYER);
  assert.deepEqual(getActor({ userType: 'student', userId: 'a', canonicalUserId: 'b' }), {
    userType: 'student',
    userId: 'b',
  });
  assert.equal(getActor({ product: 'gl', userType: 'gl_guest', userId: null }), null);
  assert.equal(getActor(undefined), null);
});
