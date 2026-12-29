'use strict';

/**
 * Écritures directes en base (admin, mode productivité) :
 * - `foretmap_sql_execute` : une instruction SQL (DML ; DDL / DCL selon le réglage) ;
 * - `foretmap_sql_batch` : plusieurs INSERT / UPDATE / DELETE, tout ou rien ;
 * - `foretmap_rows` : insérer, modifier, poser ou supprimer des lignes sans écrire de SQL.
 * Mêmes droits, mêmes refus et même exécution pour les trois (`lib/mcp/sqlWrite/execute.js`).
 *
 * Réglages : `mcp.sql_write_enabled` (outil), `mcp.sql_ddl_enabled` (DDL/DCL),
 * `mcp.sql_max_affected_rows`, `mcp.confirm_mode` — ouverts par défaut, verrouillables par
 * `MCP_SQL_WRITE_ENABLED`, `MCP_SQL_DDL_ENABLED`… Le SQL d'écriture **contourne la logique
 * métier** : il est réservé aux corrections de données.
 * Confirmation par code pour DDL/DCL, UPDATE/DELETE sans WHERE ou dont le WHERE est
 * toujours vrai (`1=1`, `col = col`, `LIKE '%'`, `… OR 1=1`), tables d'autorisation,
 * dépassement de `max_affected_rows`.
 *
 * Décision d'Oliv du 22/11/2026 : le connecteur **garde** ses écritures de structure en prod
 * (aucune règle changée ici). Un DDL réussi reçoit seulement une mention d'information
 * (`schema_drift_note`) : l'écart apparaîtra dans `foretmap_db_status` (contrôle d'écart,
 * `lib/schemaFingerprint.js`) tant qu'il n'est pas repris en migration.
 */

const { z } = require('zod');
const { SCOPES } = require('../config');
const { confirmationFields } = require('../confirm');
const { MAX_AFFECTED_HARD, sqlBatch, sqlExecute } = require('../sqlWrite/execute');
const { rowsHandler } = require('../sqlWrite/rows');
const { sqlParams } = require('./common');

const SCHEMA_DRIFT_NOTE =
  'Information : ce changement de structure apparaîtra comme un écart dans foretmap_db_status ' +
  '(et npm run db:status, rapport de santé) tant qu’il n’est pas repris en migration ' +
  '(migrations/NNN_*.sql par PR, puis node scripts/schema-fingerprint.js --write).';

/**
 * Ajoute la mention d'information à la réponse d'un DDL exécuté (ni simulé, ni refusé, ni en
 * attente de confirmation). Ne change rien d'autre : même objet enrichi d'un champ.
 * @param {object} result réponse de `sqlExecute`
 */
function withSchemaDriftNote(result) {
  if (
    result &&
    typeof result === 'object' &&
    result.kind === 'ddl' &&
    result.executed === true &&
    result.dry_run === false
  ) {
    return { ...result, schema_drift_note: SCHEMA_DRIFT_NOTE };
  }
  return result;
}

/** Droits communs : écriture OAuth, permission dédiée, profil administrateur, réglage. */
const WRITE_REQUIRES = Object.freeze({
  scope: SCOPES.WRITE,
  permission: ['mcp.use', 'mcp.sql_execute'],
  role: 'admin',
  flag: 'sql_write',
});

const WRITE_ANNOTATIONS = Object.freeze({
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
});

const scrubMode = (ctx) => (ctx.privacyBypass ? 'secrets' : 'full');

const expectRows = z
  .number()
  .int()
  .min(0)
  .max(MAX_AFFECTED_HARD)
  .optional()
  .describe('Nombre exact de lignes attendu ; un autre compte annule tout');

const writeFields = {
  dry_run: z.boolean().optional().describe('Exécuter puis annuler ; défaut false'),
  max_affected_rows: z
    .number()
    .int()
    .min(1)
    .max(MAX_AFFECTED_HARD)
    .optional()
    .describe('Plafond de lignes affectées (défaut : réglage mcp.sql_max_affected_rows)'),
  ...confirmationFields,
};

const cell = z.union([z.string().max(1_000_000), z.number(), z.boolean(), z.null()]);
/** Colonne → valeur ; un objet ou une liste est écrit en JSON. */
const rowValues = z.record(
  z.string().min(1).max(64),
  z.union([cell, z.array(z.unknown()), z.record(z.string(), z.unknown())]),
);

function buildDirectWriteTools() {
  return [
    {
      name: 'foretmap_sql_batch',
      title: 'Exécuter plusieurs écritures SQL, tout ou rien (admin)',
      description:
        'De 1 à 200 instructions INSERT / REPLACE / UPDATE / DELETE dans UNE transaction : si l’une échoue ou touche un autre nombre de lignes que expect_rows, rien n’est écrit. Valeurs par « ? » + params (texte libre admis : accents, « … », tirets, points-virgules). LAST_INSERT_ID() relie une ligne fille à la ligne mère créée juste avant. dry_run=true exécute tout puis annule, et rend les comptes et un échantillon. Renvoie results par instruction et, quand l’inverse exact est connu (200 lignes au plus), undo : les instructions à repasser dans ce même outil pour revenir en arrière. Mêmes refus, plafond et confirmation que foretmap_sql_execute ; CONTOURNE LA LOGIQUE MÉTIER.',
      inputSchema: z.strictObject({
        statements: z
          .array(
            z.strictObject({
              sql: z.string().min(6).max(8000).describe('Une instruction (sans « ; » final)'),
              params: sqlParams,
              expect_rows: expectRows,
            }),
          )
          .min(1)
          .max(200),
        ...writeFields,
      }),
      annotations: WRITE_ANNOTATIONS,
      requires: WRITE_REQUIRES,
      scrub: scrubMode,
      handler: sqlBatch,
    },
    {
      name: 'foretmap_rows',
      title: 'Insérer, modifier ou supprimer des lignes (admin)',
      description:
        'Écrit des lignes dans une table (gl_* comprises) sans écrire de SQL. action=insert (rows : liste d’objets colonne → valeur) ; update (where + values) ; upsert (where + values : modifie la ligne, ou la crée) ; delete (where). where : égalités par colonne, null = vide, liste = une des valeurs. expect : valeurs que la ligne doit encore porter, sinon rien n’est écrit (modification faite entre-temps). where sur toute la clé primaire exige exactement une ligne. Objets et listes écrits en JSON, dates ISO acceptées, colonnes vérifiées contre la table. Transaction unique, dry_run, undo prêt pour foretmap_sql_batch. Mêmes refus que foretmap_sql_execute ; CONTOURNE LA LOGIQUE MÉTIER. Structure : foretmap_describe_schema.',
      inputSchema: z.strictObject({
        action: z.enum(['insert', 'update', 'upsert', 'delete']),
        table: z.string().min(1).max(64).describe('Nom de la table'),
        rows: z.array(rowValues).min(1).max(200).optional().describe('insert : lignes à créer'),
        where: rowValues.optional().describe('update, upsert, delete : ligne(s) visée(s)'),
        values: rowValues.optional().describe('update, upsert : colonnes à écrire'),
        expect: z
          .record(z.string().min(1).max(64), cell)
          .optional()
          .describe('update, delete : valeurs actuelles attendues'),
        expect_rows: expectRows,
        ...writeFields,
      }),
      annotations: WRITE_ANNOTATIONS,
      requires: WRITE_REQUIRES,
      scrub: scrubMode,
      handler: rowsHandler,
    },
  ];
}

function buildSqlExecuteTools() {
  return [
    {
      name: 'foretmap_sql_execute',
      title: 'Exécuter une instruction SQL (écriture, admin)',
      description:
        'Une seule instruction SQL en ÉCRITURE (INSERT/UPDATE/DELETE ; DDL/DCL si le réglage mcp.sql_ddl_enabled le permet). CONTOURNE LA LOGIQUE MÉTIER (statuts, avancement des projets, progression, notifications, journal) : pour les tâches, projets, inscriptions et validations, utilise foretmap_tasks / foretmap_api ; réserve cet outil aux corrections de données. Valeurs par « ? » + params (texte libre admis : accents, « … », tirets, points-virgules). expect_rows annule si le compte diffère. Plusieurs instructions liées : foretmap_sql_batch ; lignes par table et clé : foretmap_rows. Transaction + délai max. dry_run=true : exécute puis annule (DML) ou valide sans exécuter (DDL). Renvoie affected_rows, échantillon, undo (instructions inverses quand elles sont exactes), migration_sql idempotente à verser par PR pour le corpus. LOAD DATA / INTO OUTFILE / SHUTDOWN / SET PASSWORD interdits. Colonnes secrètes (password_hash, jetons, secrets) refusées, y compris dans la liste d’un INSERT ou REPLACE ; INSERT/REPLACE sans liste de colonnes refusé. DDL, sans WHERE, WHERE toujours vrai (1=1, col=col, LIKE %, OR 1=1), plafond et tables d’autorisation exigent une confirmation par code e-mail selon le réglage mcp.confirm_mode (confirmation_id + confirmation_code).',
      inputSchema: z.strictObject({
        sql: z.string().min(6).max(8000).describe('Une instruction SQL (sans « ; » final)'),
        params: sqlParams,
        expect_rows: expectRows,
        ...writeFields,
      }),
      annotations: WRITE_ANNOTATIONS,
      requires: WRITE_REQUIRES,
      scrub: scrubMode,
      handler: async (...callArgs) => withSchemaDriftNote(await sqlExecute(...callArgs)),
    },
    ...buildDirectWriteTools(),
  ];
}

module.exports = { buildSqlExecuteTools, withSchemaDriftNote, SCHEMA_DRIFT_NOTE };
