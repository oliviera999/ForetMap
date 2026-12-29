'use strict';

/**
 * Liens entre questions G&L (QCM biomes et lore) et termes de glossaire, posés par les imports
 * d'après les mots-clés (`gl_resource_question_links`, origine `import`).
 */

const { chunkRows, expandMultiRowInsertSql } = require('../shared/xlsxImportCore');

/**
 * Liens de glossaire des questions d'un import G&L (biomes et lore), d'après leurs mots-clés :
 * rend leur nombre, et les écrit sauf en essai à blanc. `matchCodes(payload)` rend les codes des
 * termes reconnus.
 */
async function syncImportedGlossaryLinks(
  { execute, queryAll },
  validRows,
  dryRun,
  { dataset, resourceType, matchCodes },
) {
  let count = 0;
  const refsByCode = new Map();
  for (const { payload } of validRows) {
    const codes = matchCodes(payload);
    count += codes.length;
    refsByCode.set(payload.question_code, codes);
  }
  if (!dryRun) {
    await replaceImportedGlossaryLinks(execute, queryAll, { dataset, resourceType, refsByCode });
  }
  return count;
}

/**
 * Aligne les liens glossaire d'origine `import` (ceux du rapprochement par mots-clés) sur
 * `refsByCode` (`Map(question_code → [resource_ref])`), **pour les seules questions du
 * fichier** : les liens des autres questions du jeu ne sont pas touchés (audit du 19/11/2026,
 * C6). Un lien qui correspond toujours reste en place tel quel — son `is_gating`, posé par le
 * MJ, survit à l'import ; seuls les liens **non bloquants** qui ne correspondent plus sont
 * retirés, et les nouveaux créés non bloquants. Un lien bloquant a été relu (par le MJ, ou par
 * la curation de la migration 228, qui l'a rangé sous l'origine `import` d'après le texte de la
 * question et non ses mots-clés) : il se retire dans l'écran des liens, comme dans le quiz
 * ForêtMap (audit de décembre 2026, D9). Les liens d'une autre origine (manual, point4, auto…) et les
 * autres types de ressource ne sont jamais concernés.
 */
async function replaceImportedGlossaryLinks(
  execute,
  queryAll,
  { dataset, resourceType, refsByCode },
) {
  const cle = (code, ref) => `${String(code).toUpperCase()}\u0000${String(ref).toUpperCase()}`;
  const voulus = new Set();
  const paires = [];
  for (const [code, refs] of refsByCode) {
    for (const ref of refs) {
      if (voulus.has(cle(code, ref))) continue;
      voulus.add(cle(code, ref));
      paires.push([dataset, code, resourceType, ref]);
    }
  }
  const perimes = [];
  for (const chunk of chunkRows([...refsByCode.keys()])) {
    const rows = await queryAll(
      `SELECT id, question_code, resource_ref FROM gl_resource_question_links
        WHERE question_dataset = ? AND resource_type = ? AND origin = 'import'
          AND is_gating = 0 AND question_code IN (${chunk.map(() => '?').join(', ')})`,
      [dataset, resourceType, ...chunk],
    );
    for (const row of rows) {
      if (!voulus.has(cle(row.question_code, row.resource_ref))) perimes.push(row.id);
    }
  }
  for (const chunk of chunkRows(perimes)) {
    await execute(
      `DELETE FROM gl_resource_question_links WHERE id IN (${chunk.map(() => '?').join(', ')})`,
      chunk,
    );
  }
  for (const chunk of chunkRows(paires)) {
    await execute(
      expandMultiRowInsertSql(
        `INSERT IGNORE INTO gl_resource_question_links
          (question_dataset, question_code, resource_type, resource_ref, status, origin, is_gating)
         VALUES (?, ?, ?, ?, 'approved', 'import', 0)`,
        chunk.length,
      ),
      chunk.flat(),
    );
  }
}

module.exports = { syncImportedGlossaryLinks, replaceImportedGlossaryLinks };
