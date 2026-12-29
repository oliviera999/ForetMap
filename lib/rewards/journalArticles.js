'use strict';

/**
 * Badge « Plume verte » au moment où l'élève écrit (carnet ForetMap).
 *
 * Le carnet s'enregistre tout seul pendant la frappe : l'évaluation ne part donc qu'à
 * l'enregistrement où l'article **atteint** la longueur comptée (80 caractères écrits). Tous les
 * autres enregistrements s'arrêtent à une comparaison de deux longueurs, sans requête.
 */

const database = require('../../database');
const logger = require('../logger');
const { isModuleEnabled } = require('../shared/moduleGate');
const { countWrittenJournalChars } = require('../shared/journalCore');
const { CATALOGUE_BY_KEY } = require('./catalog');
const { isRewardEligibleStudent } = require('./foretEngine');
const { queueJournalRewards } = require('./hooks');
const metrics = require('./metrics');

const PLUME = CATALOGUE_BY_KEY.get('reportage.plume');

const isLongEnough = (body) => countWrittenJournalChars(body) >= metrics.JOURNAL_ARTICLE_MIN_LENGTH;

/**
 * À appeler après l'enregistrement d'un article. L'attribution se fait sans attendre ; le compte
 * rendu, lui, est lu tout de suite pour la réponse de l'API. Une panne est journalisée et
 * n'atteint jamais l'enregistrement.
 *
 * @param {string} userId
 * @param {{ articleId: number, previousBody?: string|null, body: string }} article
 * @returns {Promise<null|{ key: string, title: string, value: number,
 *   nextThreshold: number|null, tierReached: boolean }>} `null` : rien de nouveau à dire
 *   (longueur non franchie, module des badges éteint, compte sans badges, dernier palier passé)
 */
async function recordJournalArticle(userId, { articleId, previousBody = null, body }) {
  try {
    if (!isLongEnough(body) || isLongEnough(previousBody)) return null;
    void queueJournalRewards(userId, articleId);
    if (!(await isModuleEnabled('foret', 'rewards'))) return null;
    if (!(await isRewardEligibleStudent(userId))) return null;
    const value = await metrics.createMetricContext(database, userId).value(PLUME.metric);
    const nextThreshold = PLUME.tiers.find((tier) => tier > value) ?? null;
    const tierReached = PLUME.tiers.includes(value);
    if (nextThreshold == null && !tierReached) return null;
    return { key: PLUME.key, title: PLUME.title, value, nextThreshold, tierReached };
  } catch (err) {
    logger.error({ err, userId, articleId }, 'journal_badge_progress_failed');
    return null;
  }
}

module.exports = { recordJournalArticle };
