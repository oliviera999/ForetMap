'use strict';

// =====================================================================
// Statistiques par question de Gnomes & Licornes (T7, audit des transferts du 29/12/2026).
//
// Repérer les questions à relire : taux de réussite, répartition des choix, « suspectes
// d'abord ». Calculs communs avec ForetMap (`lib/quizQuestionStats.js`), tables de G&L seules.
//
// Rien par élève ni par équipe ne sort d'ici, et sous `MIN_ATTEMPTS_FOR_FLAG` réponses la ligne
// ne porte que leur nombre : trop peu pour juger, et le résultat d'un élève s'y lirait.
//
// - Les anciennes tentatives (sans lettre) comptent dans le taux, pas dans la répartition.
// - La répartition porte sur la version actuelle de la question.
// - Les réponses des tablettes d'équipe viennent d'un compteur à part, sans équipe ni date
//   (`gl_qcm_team_answers`, migration 436). Sans auteur connu, elles n'entrent pas dans la
//   discrimination.
// - Les essais du prof hors partie (« Présenter », dans l'administration) sont écartés ; ce
//   qu'il valide au tableau pour une équipe compte.
// =====================================================================

const {
  MIN_ATTEMPTS_FOR_FLAG,
  MAX_ROWS,
  decorate,
  assembleItemAnalysis,
  withItemSignals,
} = require('../quizQuestionStats');

/** Table des questions de chaque jeu (`gl_qcm_attempts.question_dataset`). */
const QUESTION_TABLES = Object.freeze({
  qcm: 'gl_qcm_questions',
  qcm_lore: 'gl_qcm_lore_questions',
});

const HORS_ESSAIS_DU_PROF = "NOT (a.reader_user_type = 'gl_admin' AND a.game_id IS NULL)";

/** Ligne servie : effectif seul sous le seuil, sinon taux, répartition et signaux. */
function toStatRow(question, base, analysis) {
  const row = {
    question_code: question.question_code,
    question: question.question,
    categorie_slug: question.categorie_slug,
    attempts: base.attempts,
    assez_de_reponses: base.attempts >= MIN_ATTEMPTS_FOR_FLAG,
    success_rate: null,
    suspect: false,
    signaux: { reussite_faible: false, attracteur: false, discrimination_negative: false },
    choix_connus: 0,
    repartition: [],
    attracteurs: [],
    distracteurs_morts: [],
  };
  if (!row.assez_de_reponses) return row;
  // Un choix « attire » dès une réponse d'écart : sans assez de choix connus, rien n'est dit.
  const assezDeChoix = analysis.version.choix_connus >= MIN_ATTEMPTS_FOR_FLAG;
  const flagged = withItemSignals(base, {
    ...analysis,
    attracteurs: assezDeChoix ? analysis.attracteurs : [],
  });
  return {
    ...row,
    success_rate: base.success_rate,
    suspect: flagged.suspect,
    signaux: flagged.signaux,
    choix_connus: analysis.version.choix_connus,
    repartition: assezDeChoix
      ? analysis.repartition.map((r) => ({
          ...r,
          texte: String(question[`choix_${r.lettre.toLowerCase()}`] || '').trim(),
        }))
      : [],
    attracteurs: flagged.attracteurs,
    distracteurs_morts: analysis.distracteurs_morts,
  };
}

/** Suspectes d'abord, puis la réussite la plus basse ; les trop peu répondues à la fin. */
function compareStatRows(a, b) {
  return (
    Number(b.assez_de_reponses) - Number(a.assez_de_reponses) ||
    Number(b.suspect) - Number(a.suspect) ||
    (a.success_rate ?? 0) - (b.success_rate ?? 0) ||
    b.attempts - a.attempts ||
    a.question_code.localeCompare(b.question_code)
  );
}

/**
 * Statistiques des questions actives d'un jeu qui ont reçu au moins une réponse.
 *
 * @param {{ queryAll: Function }} db
 * @param {'qcm'|'qcm_lore'} dataset
 */
async function listGlQuestionStats(db, dataset) {
  const table = QUESTION_TABLES[dataset];
  if (!table) throw new Error(`Jeu de questions inconnu : ${dataset}`);

  const accountCounts = await db.queryAll(
    `SELECT a.question_code, a.question_empreinte, a.choix_lettre, COUNT(*) AS n,
            SUM(CASE WHEN a.is_correct = 1 THEN 1 ELSE 0 END) AS correct
       FROM gl_qcm_attempts a
      WHERE a.question_dataset = ? AND ${HORS_ESSAIS_DU_PROF}
      GROUP BY a.question_code, a.question_empreinte, a.choix_lettre`,
    [dataset],
  );
  const teamCounts = await db.queryAll(
    `SELECT question_code, NULLIF(question_empreinte, '') AS question_empreinte,
            NULLIF(choix_lettre, '') AS choix_lettre, reponses AS n, justes AS correct
       FROM gl_qcm_team_answers
      WHERE question_dataset = ?`,
    [dataset],
  );
  const counts = [...accountCounts, ...teamCounts];
  const questions = await db.queryAll(
    `SELECT q.question_code, q.question, q.categorie_slug,
            q.choix_a, q.choix_b, q.choix_c, q.choix_d, q.choix_e, q.reponse_correcte
       FROM ${table} q
      WHERE q.statut = 'actif'
        AND (EXISTS (SELECT 1 FROM gl_qcm_attempts a
                      WHERE a.question_dataset = ? AND a.question_code = q.question_code
                        AND ${HORS_ESSAIS_DU_PROF})
             OR EXISTS (SELECT 1 FROM gl_qcm_team_answers t
                         WHERE t.question_dataset = ? AND t.question_code = q.question_code))`,
    [dataset, dataset],
  );
  // Discrimination : comptes de joueur seulement (le prof répond pour plusieurs équipes).
  const perUser = await db.queryAll(
    `SELECT reader_user_id AS user_id, question_code, question_empreinte, COUNT(*) AS n,
            SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct,
            SUBSTRING_INDEX(GROUP_CONCAT(is_correct ORDER BY id), ',', 1) AS first_correct
       FROM gl_qcm_attempts
      WHERE reader_user_type = 'gl_player'
      GROUP BY reader_user_id, question_code, question_empreinte`,
  );

  const totals = new Map();
  for (const c of counts) {
    const t = totals.get(c.question_code) || { attempts: 0, correct: 0 };
    t.attempts += Number(c.n) || 0;
    t.correct += Number(c.correct) || 0;
    totals.set(c.question_code, t);
  }
  const analysis = assembleItemAnalysis({
    codes: questions.map((q) => q.question_code),
    questions,
    counts,
    perUser,
  });
  const rows = questions
    .map((q) =>
      toStatRow(
        q,
        decorate({ question_code: q.question_code, ...totals.get(q.question_code) }),
        analysis.get(q.question_code),
      ),
    )
    .sort(compareStatRows);

  return {
    stats: rows.slice(0, MAX_ROWS),
    questions_repondues: rows.length,
    questions_a_relire: rows.filter((r) => r.suspect).length,
    min_attempts_for_flag: MIN_ATTEMPTS_FOR_FLAG,
  };
}

module.exports = { listGlQuestionStats };
