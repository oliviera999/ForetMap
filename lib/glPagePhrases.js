'use strict';

/**
 * « Garde une phrase » (chantier « pages », lot partage-1, DEC-168, DEC-186).
 *
 * Chaque élève garde une phrase par page qu'il a, depuis son compte. Le serveur refait la découpe
 * (`src/shared/glPagePhrasesCore.js`) et garde le **texte** : une page corrigée plus tard ne
 * change pas ce qui a été choisi. Garder sa première phrase vaut « J'ai lu », une seule fois ; une
 * page à question garde sa question, la phrase est alors en plus.
 *
 * La phrase est personnelle : elle n'est servie qu'à son auteur, et part avec son compte. La
 * phrase la plus gardée de la classe (projection) ne dit ni qui, ni combien.
 */

const { phraseDeLaPage } = require('./shared/glPagePhrasesCore');
const { buildReaderKey, recordLearningAck } = require('./shared/learningAckCore');
const { assertGatingSatisfiedForAcknowledge } = require('./learningGatingAcknowledge');
const { pagesSansTitre } = require('./glLoreFeuillets');
const { partieDeLEleve } = require('./glTeamContext');

const VARIANTES = Object.freeze(['selene', 'simple']);
/** En dessous, la phrase la plus gardée désignerait presque quelqu'un. */
const ELEVES_MIN = 2;

/** Texte découpé pour une variante ; `null` si la page n'a pas de texte simple. */
function texteDeVariante(page, variante) {
  if (variante === 'simple') return page.texte_accessible || null;
  return page.texte || page.texte_accessible || null;
}

/**
 * Garde (ou remplace) la phrase d'un élève pour une page qu'il a déjà ; la possession est
 * contrôlée par l'appelant.
 * @returns {Promise<{ maPhrase: object, premiereLecture: boolean }|null>} `null` : la page n'a pas
 *   cette phrase
 */
async function garderPhrase(db, { glAuth, page, variante, index, gameId = null }) {
  const texte = phraseDeLaPage(texteDeVariante(page, variante), index);
  if (!texte) return null;
  const playerId = Number(glAuth.userId);
  const code = String(page.feuillet_code);
  const partie = await partieDeLEleve(db, playerId, gameId);
  await db.execute(
    `INSERT INTO gl_player_feuillet_phrases
       (player_id, feuillet_code, game_id, variante, phrase_index, phrase_texte, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())
     ON DUPLICATE KEY UPDATE game_id = VALUES(game_id), variante = VALUES(variante),
       phrase_index = VALUES(phrase_index), phrase_texte = VALUES(phrase_texte), updated_at = NOW()`,
    [playerId, code, partie ? Number(partie.id) : null, variante, index, texte],
  );
  return {
    maPhrase: { texte, index, variante },
    premiereLecture: await poserLecture(db, glAuth, code),
  };
}

/** L'accusé « J'ai lu », si rien ne manque (question de la page). `true` la première fois. */
async function poserLecture(db, glAuth, code) {
  const gating = await assertGatingSatisfiedForAcknowledge(db, {
    product: 'gl',
    resourceType: 'feuillet',
    resourceRef: code,
    glAuth,
  });
  if (!gating.ok) return false;
  const { first } = await recordLearningAck(db, buildReaderKey(glAuth), 'feuillet', code);
  return first;
}

/**
 * Ce qu'un élève a lu lui-même et les phrases qu'il a gardées. « Lu » : une phrase gardée, un
 * « J'ai lu » (donc la question réussie, quand la page en a une) ou une page tenue par sa réponse.
 * @returns {Promise<{ lues: Set<string>, phrases: Map<string, { texte, index, variante }> }>}
 */
async function lecturesDeLEleve(db, playerId) {
  const [phrases, lectures] = await Promise.all([
    db.queryAll(
      `SELECT feuillet_code, variante, phrase_index, phrase_texte
         FROM gl_player_feuillet_phrases WHERE player_id = ?`,
      [playerId],
    ),
    db.queryAll(
      `SELECT target_code AS code FROM gl_learning_acknowledgements
        WHERE reader_user_type = 'gl_player' AND reader_user_id = ? AND target_type = 'feuillet'
        UNION
       SELECT z.feuillet_code FROM gl_game_chasse_ouvertures o
         JOIN gl_chasse_zones z ON z.id = o.zone_id
        WHERE o.player_id = ? AND o.reussie = 1`,
      [String(playerId), playerId],
    ),
  ]);
  const parCode = new Map(
    phrases.map((p) => [
      String(p.feuillet_code),
      { texte: p.phrase_texte, index: Number(p.phrase_index), variante: String(p.variante) },
    ]),
  );
  return {
    lues: new Set([...lectures.map((l) => String(l.code)), ...parCode.keys()]),
    phrases: parCode,
  };
}

/**
 * La phrase que la classe a le plus gardée depuis la clôture du tour précédent, pour l'ouverture
 * de la séance (DEC-186). Deux élèves au moins ; une page que la partie possède, et de préférence
 * toutes ses équipes ; à égalité, la plus ancienne. L'écran la signe « Sélène » : ni la version
 * simple, ni une Lettre écrite par un élève. Jamais un nom, jamais un nombre.
 * @returns {Promise<{ phrase: string, titre: string|null, feuilletCode: string }|null>}
 */
async function phraseLaPlusGardee(db, gameId) {
  const game = await db.queryOne('SELECT id, class_id FROM gl_games WHERE id = ? LIMIT 1', [
    gameId,
  ]);
  if (!game) return null;
  // Partie toute neuve (monde suivant) : la dernière clôture de la classe.
  const borne = await db.queryOne(
    `SELECT r.ended_at FROM gl_game_rounds r JOIN gl_games g ON g.id = r.game_id
      WHERE r.phase = 'clos' AND r.ended_at IS NOT NULL AND (g.id = ? OR g.class_id = ?)
      ORDER BY (g.id = ?) DESC, r.ended_at DESC LIMIT 1`,
    [game.id, game.class_id, game.id],
  );
  if (!borne) return null;
  const row = await db.queryOne(
    `SELECT p.feuillet_code, p.phrase_texte AS phrase, MIN(f.titre) AS titre
       FROM gl_player_feuillet_phrases p
       JOIN gl_players j ON j.id = p.player_id
       JOIN gl_lore_feuillets f ON f.feuillet_code = p.feuillet_code
       JOIN (SELECT feuillet_code, COUNT(DISTINCT team_id) AS equipes
               FROM gl_game_feuillet_states
              WHERE game_id = ? AND status <> 'locked'
              GROUP BY feuillet_code) s ON s.feuillet_code = p.feuillet_code
      WHERE p.updated_at >= ? AND p.variante = 'selene'
        AND f.statut = 'actif' AND p.feuillet_code NOT LIKE 'plume-%'
        AND j.class_id = ?
      GROUP BY p.feuillet_code, p.phrase_texte
     HAVING COUNT(DISTINCT p.player_id) >= ?
      ORDER BY (MIN(s.equipes) >= (SELECT COUNT(*) FROM gl_teams WHERE game_id = ?)) DESC,
               COUNT(DISTINCT p.player_id) DESC, MIN(p.updated_at) ASC, MIN(p.id) ASC
      LIMIT 1`,
    [game.id, borne.ended_at, game.class_id, ELEVES_MIN, game.id],
  );
  if (!row) return null;
  const sansTitre = (await pagesSansTitre(db)).has(String(row.feuillet_code));
  return {
    phrase: row.phrase,
    titre: sansTitre ? null : row.titre || null,
    feuilletCode: String(row.feuillet_code),
  };
}

module.exports = { VARIANTES, garderPhrase, lecturesDeLEleve, phraseLaPlusGardee };
