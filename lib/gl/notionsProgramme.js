'use strict';

/**
 * Notions du programme dans Gnomes & Licornes (migration 433).
 *
 * Même règle que le quiz ForetMap, dans le cœur commun : une question hérite des notions de sa
 * catégorie (sauf exclusion), et peut en recevoir d'autres (ajout). Tables `gl_*` propres à G&L,
 * référentiel `curriculum_notions` commun, lu seulement.
 *
 * Pour le prof et l'administration. Le tirage des questions ne lit rien d'ici.
 */

const {
  curriculumNiveauLabel,
  normalizeNotionId,
  notionAppliesSql,
} = require('../shared/curriculumNotionsCore');

const GL_QCM_CONTENT = Object.freeze({
  categoryLinks: 'gl_qcm_category_notions',
  categoryLinkColumn: 'categorie_slug',
  categoryColumn: 'categorie_slug',
  overrides: 'gl_qcm_question_notions',
  codeColumn: 'question_code',
  // Une question de cycle 4 ou de lycée n'hérite pas d'une notion d'un niveau plus bas.
  entryMap: Object.freeze({ '6ème': 'cycle3', 'cycle 4': 'cycle4', lycee: 'seconde' }),
});

/** Évènements du journal qui prouvent qu'une question a été posée (case, puis fouille). */
const EVENEMENTS_QUESTION_POSEE = Object.freeze(['marker_question_presented', 'fouille']);

const NOTION_COLUMNS = 'n.id, n.niveau, n.theme, n.notion';

function presentNotion(row) {
  return {
    id: String(row.id),
    niveau: row.niveau,
    niveau_label: curriculumNiveauLabel(row.niveau),
    theme: row.theme,
    notion: row.notion,
    ...(row.questions == null ? {} : { questions: Number(row.questions) }),
  };
}

/** Filtre SQL « la question `alias` travaille cette notion » : `{ clause, params }`. */
function buildGlNotionFilter(notionId, alias = 'q') {
  const applies = notionAppliesSql(GL_QCM_CONTENT, alias);
  return {
    clause: `EXISTS (SELECT 1 FROM curriculum_notions n WHERE n.id = ? AND ${applies.sql})`,
    params: [notionId, ...applies.params],
  };
}

/** Notions d'une question, dans l'ordre du programme (cycle 3 d'abord). */
async function listGlQuestionNotions(deps, questionCode) {
  const applies = notionAppliesSql(GL_QCM_CONTENT, 'q');
  const rows = await deps.queryAll(
    `SELECT ${NOTION_COLUMNS}
       FROM gl_qcm_questions q
       JOIN curriculum_notions n ON ${applies.sql}
      WHERE q.question_code = ?
      ORDER BY n.niveau ASC, n.sort_order ASC, n.id ASC`,
    [...applies.params, questionCode],
  );
  return rows.map(presentNotion);
}

/** Notions travaillées par au moins une question active, avec leur nombre de questions. */
async function listGlNotions(deps) {
  const applies = notionAppliesSql(GL_QCM_CONTENT, 'q');
  const rows = await deps.queryAll(
    `SELECT ${NOTION_COLUMNS}, COUNT(*) AS questions
       FROM curriculum_notions n
       JOIN gl_qcm_questions q ON q.statut = 'actif' AND ${applies.sql}
      GROUP BY n.id, n.niveau, n.theme, n.notion, n.sort_order
      ORDER BY n.niveau ASC, n.sort_order ASC, n.id ASC`,
    applies.params,
  );
  return rows.map(presentNotion);
}

function codeQuestionDuJournal(payloadJson) {
  try {
    const code = JSON.parse(payloadJson)?.questionCode;
    return code ? String(code) : null;
  } catch {
    return null;
  }
}

/**
 * Ce qu'une partie a fait travailler : notions des questions de science posées, pour la partie
 * entière. Source : le journal, qui note chaque question posée, tablettes d'équipe comprises
 * (`gl_qcm_attempts` ne les a pas). Une question posée plusieurs fois compte une fois.
 *
 * Les questions du récit et de lecture ne sont pas dans `gl_qcm_questions` : elles ne comptent
 * pas. Rien par élève, rien par équipe, aucun résultat.
 */
async function loadNotionsTravaillees(deps, gameId) {
  const events = await deps.queryAll(
    `SELECT payload_json FROM gl_game_events
      WHERE game_id = ? AND event_type IN (${EVENEMENTS_QUESTION_POSEE.map(() => '?').join(', ')})
        AND payload_json LIKE '%"questionCode"%'`,
    [gameId, ...EVENEMENTS_QUESTION_POSEE],
  );
  const codes = [
    ...new Set(events.map((row) => codeQuestionDuJournal(row.payload_json)).filter(Boolean)),
  ];
  if (codes.length === 0) return { questions: 0, sans_notion: 0, notions: [] };

  const placeholders = codes.map(() => '?').join(', ');
  const applies = notionAppliesSql(GL_QCM_CONTENT, 'q');
  const rows = await deps.queryAll(
    `SELECT q.question_code, ${NOTION_COLUMNS}
       FROM gl_qcm_questions q
       LEFT JOIN curriculum_notions n ON ${applies.sql}
      WHERE q.question_code IN (${placeholders})
      ORDER BY n.niveau ASC, n.sort_order ASC, n.id ASC`,
    [...applies.params, ...codes],
  );

  const questions = new Set();
  const avecNotion = new Set();
  const parNotion = new Map();
  for (const row of rows) {
    questions.add(row.question_code);
    if (row.id == null) continue;
    avecNotion.add(row.question_code);
    const notion = parNotion.get(row.id) || { ...row, questions: 0 };
    notion.questions += 1;
    parNotion.set(row.id, notion);
  }
  return {
    questions: questions.size,
    sans_notion: questions.size - avecNotion.size,
    notions: [...parNotion.values()].map(presentNotion),
  };
}

module.exports = {
  GL_QCM_CONTENT,
  normalizeNotionId,
  buildGlNotionFilter,
  listGlQuestionNotions,
  listGlNotions,
  loadNotionsTravaillees,
};
