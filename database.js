require('dotenv').config({ quiet: true });
const mysql = require('mysql2/promise');
const crypto = require('node:crypto');
const path = require('path');
const fs = require('fs');
const logger = require('./lib/logger');
const { nowDbTimestamp } = require('./lib/shared/isoTimestamp');
const { imposerSessionUtc } = require('./lib/dbUtcSession');
const { inlineLegacyTutorialHtmlToDb } = require('./lib/inlineLegacyTutorialHtml');
const { dropLegacyScaffolding } = require('./lib/legacySchemaCleanup');

/**
 * Errnos MySQL attendus lors de migrations idempotentes (table / colonne / index / contrainte
 * déjà présents). Une base neuve rejoue tout le dossier après `schema_foretmap.sql`, qui
 * intègre déjà l'état final : ces erreurs disent « déjà fait », pas « cassé ».
 */
const MYSQL_MIGRATION_EXPECTED_ERRNO = new Set([
  1050, // ER_TABLE_EXISTS_ERROR
  1060, // ER_DUP_FIELDNAME
  1061, // ER_DUP_KEYNAME
  1022, // ER_DUP_KEY (contrainte / index déjà présent — ex. FK déjà dans schema_foretmap.sql)
  1091, // ER_CANT_DROP_FIELD_OR_KEY
  1826, // ER_FK_DUP_NAME
]);

/**
 * `ER_NO_SUCH_TABLE` (1146) n'est toléré que pour un énoncé qui **supprime** quelque chose
 * (`DROP TABLE`, `ALTER TABLE … DROP …`, `DROP INDEX`) : une table héritée qu'une base neuve
 * n'a jamais eue. Pour un `INSERT` / `UPDATE` / `DELETE` / `CREATE INDEX`, une table absente
 * est une faute de rédaction — la migration 237 écrivait dans `settings` au lieu
 * d'`app_settings` sans que rien ne le signale (audit du 13/09/2026, §2.1).
 */
const REMOVAL_STATEMENT_RE =
  /^\s*(?:DROP\s+(?:TABLE|INDEX|VIEW|TRIGGER)\b|ALTER\s+TABLE\s+[\s\S]*?\bDROP\b)/i;

function isRemovalStatement(stmt) {
  return REMOVAL_STATEMENT_RE.test(String(stmt || ''));
}

/**
 * Vrai si l'erreur d'une étape de migration signifie « déjà appliquée » et peut être ignorée.
 * @returns {{ ignore: boolean, reason: string|null }}
 */
/**
 * Première migration soumise à la règle stricte sur `ER_NO_SUCH_TABLE`. Les fichiers
 * antérieurs sont de l'histoire déjà appliquée en production : plusieurs touchent des tables
 * héritées (`students`…) qu'une base neuve n'a jamais eues, et les rejouer ne doit pas casser
 * `db:init`. Leur cas reste journalisé en `warn` pour rester visible.
 */
const MIGRATION_STRICT_NO_SUCH_TABLE_FROM = 242;

/**
 * Tables de l'ancien modèle de comptes, remplacées par `users` (migration 029) : les
 * migrations 007, 008, 024 et 029 les modifient encore, et une base neuve ne les a jamais
 * eues. Leur absence n'a rien à signaler.
 */
const LEGACY_TABLES_ABSENT_ON_FRESH_DB = new Set(['students', 'teachers']);

/** Nom de table extrait d'un message `Table 'db.nom' doesn't exist`, sinon `null`. */
function missingTableName(err) {
  const msg = String(err?.sqlMessage || err?.message || '');
  const m = /Table '(?:[^'.]+\.)?([^'.]+)' doesn't exist/i.exec(msg);
  return m ? m[1].toLowerCase() : null;
}

function migrationNumber(migrationFile) {
  const m = /^(\d{3})_/.exec(String(migrationFile || ''));
  return m ? Number(m[1]) : Number.NaN;
}

function classifyMigrationStmtError(err, stmt, migrationFile) {
  const num = typeof err?.errno === 'number' ? err.errno : null;
  if (num != null && MYSQL_MIGRATION_EXPECTED_ERRNO.has(num)) {
    return { ignore: true, reason: 'déjà appliquée' };
  }
  if (num === 1146 || err?.code === 'ER_NO_SUCH_TABLE') {
    if (isRemovalStatement(stmt)) {
      return { ignore: true, reason: 'table héritée absente (suppression)' };
    }
    const table = missingTableName(err);
    if (table && LEGACY_TABLES_ABSENT_ON_FRESH_DB.has(table)) {
      return { ignore: true, reason: `table héritée absente (${table})` };
    }
    const legacy = migrationNumber(migrationFile) < MIGRATION_STRICT_NO_SUCH_TABLE_FROM;
    return legacy
      ? { ignore: true, reason: 'table inexistante (migration historique)', warn: true }
      : { ignore: false, reason: 'table inexistante sur un énoncé d’écriture' };
  }
  // Schéma initial (schema_foretmap.sql) peut déjà intégrer des objets d’anciennes migrations : FK/index dupliqués (errno 121 dans le message, code 1005).
  const msg = String(err?.sqlMessage || err?.message || '');
  if (num === 1005 && /\b121\b|Duplicate key on write/i.test(msg)) {
    return { ignore: true, reason: 'contrainte ou index déjà présent' };
  }
  return { ignore: false, reason: null };
}

function migrationStmtSnippet(stmt) {
  const s = (stmt || '').replace(/\s+/g, ' ').trim();
  return s.length > 200 ? `${s.slice(0, 200)}…` : s;
}

function logMigrationStmtError(err, stmt, migrationFile) {
  const verdict = classifyMigrationStmtError(err, stmt, migrationFile);
  if (verdict.ignore) {
    const level = verdict.warn ? 'warn' : 'debug';
    logger[level](
      {
        err: verdict.warn ? err.sqlMessage || err.message : err,
        migrationFile,
        stmt: migrationStmtSnippet(stmt),
      },
      `Étape migration ignorée (${verdict.reason})`,
    );
    return true;
  }
  logger.warn(
    { err, migrationFile, stmt: migrationStmtSnippet(stmt), reason: verdict.reason },
    'Échec étape migration SQL',
  );
  return false;
}

function safePort(raw, fallback) {
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n >= 1 && n <= 65535 ? n : fallback;
}

function parseConnectTimeoutMs() {
  const n = parseInt(process.env.DB_CONNECT_TIMEOUT_MS, 10);
  return Number.isFinite(n) && n >= 1000 ? n : 10000;
}

function parseDbConnectionLimit() {
  const raw = String(process.env.FORETMAP_DB_CONNECTION_LIMIT || '').trim();
  if (!raw) return 30;
  const n = parseInt(raw, 10);
  if (Number.isFinite(n) && n >= 1 && n <= 100) return n;
  logger.warn({ raw }, 'FORETMAP_DB_CONNECTION_LIMIT invalide — repli 30');
  return 30;
}

/** Indique que `initDatabase()` a réussi au moins une fois (cycle de vie applicatif). */
let applicationDatabaseReady = false;

function isApplicationDatabaseReady() {
  return applicationDatabaseReady;
}

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: safePort(process.env.DB_PORT, 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: parseDbConnectionLimit(),
  queueLimit:
    String(process.env.NODE_ENV || '')
      .trim()
      .toLowerCase() === 'test'
      ? 0
      : 200,
  // Borne l'attente d'établissement TCP : sans cela, MySQL injoignable au niveau réseau
  // faisait s'empiler les requêtes longuement avant de remonter une erreur.
  connectTimeout: parseConnectTimeoutMs(),
  charset: 'utf8mb4',
  // Fuseau — indissociable de la migration 254, qui a converti 29 colonnes de dates texte
  // en DATETIME(3) / DATE.
  //
  // Avant 249, l'API renvoyait la chaîne stockée telle quelle, suffixée `Z`, donc non
  // ambiguë. Un DATETIME, lui, ne porte pas de fuseau : sans ce réglage, mysql2 construit
  // l'objet Date en interprétant la valeur dans le fuseau du processus Node. Mesuré sur
  // `audit_log.created_at` après conversion, pour une même ligne :
  //
  //     TZ=UTC              -> 2026-03-21T17:48:26.126Z   (juste, par hasard)
  //     TZ=America/New_York -> 2026-03-21T21:48:26.126Z   (4 h d'écart)
  //     TZ=Asia/Tokyo       -> 2026-03-21T08:48:26.126Z   (9 h d'écart)
  //
  // Les valeurs en base sont de l'heure UTC : `timezone: 'Z'` le dit à mysql2, et
  // l'aller-retour redonne exactement la chaîne d'avant migration, quel que soit le fuseau
  // du serveur. Un déploiement hors UTC décalerait sinon silencieusement chaque horodatage.
  timezone: 'Z',
  // `DATE` seul (échéance de tâche, date de récolte) reste une chaîne `YYYY-MM-DD`, comme
  // avant la migration. Sans cela mysql2 en ferait un Date, que `JSON.stringify` rendrait
  // en `2026-04-23T00:00:00.000Z` — et les champs `<input type="date">` du formulaire de
  // tâche cesseraient de se remplir.
  dateStrings: ['DATE'],
});

// `NOW()` et `CURRENT_TIMESTAMP` suivent la session MySQL : elle aussi en UTC (voir le module).
imposerSessionUtc(pool, {
  onError: (err) => logger.error({ err }, 'Session MySQL non mise en UTC : connexion fermée'),
});

// Empêche les erreurs de connexion idle de devenir des uncaughtException
pool.on('error', (err) => {
  logger.error({ err, msg: 'mysql_pool_connection_error' }, 'Erreur pool MySQL (connexion perdue)');
});

/**
 * Compteur de version « écriture RBAC » (O3) — incrémenté à TOUTE écriture touchant les tables
 * RBAC (`roles`/`user_roles`/`role_permissions`), détectée de façon centralisée ici (tous les
 * chemins d'écriture RBAC passent par `execute`/`tx.execute` ; aucune connexion brute n'écrit ces
 * tables). Inclus dans la clé du cache RBAC (`lib/rbac.js`) → invalidation **prouvablement complète** :
 * toute écriture (y compris SQL direct des tests) périme instantanément le cache, sans hook par route.
 *
 * Invariant dont dépendent les caches versionnés (`lib/shared/versionedLookupCache.js`,
 * `lib/shared/writeVersionCache.js`, `lib/shared/settingsStore.js`) : toute version
 * (RBAC, données, scope groupes) est incrémentée APRÈS que l'écriture est visible — après
 * `pool.execute` hors transaction, après `commit()` en transaction. Les caches relevant la
 * version AVANT leur lecture, une lecture commencée avant une écriture ne peut plus être
 * servie après elle (audit du 20/12/2026, B5). Ne pas déplacer un incrément avant l'écriture.
 * Compteurs par processus : deux processus Node simultanés ne s'invalident pas entre eux.
 */
let rbacWriteVersion = 0;
const RBAC_WRITE_RE =
  /^\s*(?:INSERT|UPDATE|DELETE|REPLACE|TRUNCATE)\b[\s\S]*\b(?:role_permissions|user_roles|roles)\b/i;
/** Vrai si `sql` est une écriture (INSERT/UPDATE/DELETE/REPLACE/TRUNCATE) touchant une table RBAC. */
function isRbacWriteSql(sql) {
  return typeof sql === 'string' && RBAC_WRITE_RE.test(sql);
}
function bumpRbacVersionIfRbacWrite(sql) {
  if (isRbacWriteSql(sql)) {
    rbacWriteVersion += 1;
  }
}
/** Version courante des écritures RBAC (clé de cache). */
function getRbacWriteVersion() {
  return rbacWriteVersion;
}

// --- Versions d'écriture données (audit charge serveur, pistes 3 et 4) -------------------
// Même principe que le versionnage RBAC ci-dessus : toute écriture SQL passée par les
// helpers (queryAll/queryOne/execute/withTransaction) incrémente une version globale
// (`dataWriteVersion`, exposée par GET /api/sync-state pour le polling différentiel du
// client) et, si elle touche une table du scope groupes, une version dédiée
// (`groupScopeWriteVersion`, clé du cache de lib/groupScope.js). Les écritures hors
// process (scripts CLI, SQL direct) ne sont pas vues : le client force donc un cycle
// complet périodique, et les écritures en connexion brute dans le process appellent
// noteExternalDataWrite().
let dataWriteVersion = 0;
let groupScopeWriteVersion = 0;
const SQL_WRITE_RE = /^\s*(?:INSERT|UPDATE|DELETE|REPLACE|TRUNCATE)\b/i;
// Tables dont dépendent getAllGroups() / getUserDirectGroupIds() (jointures comprises) et
// le périmètre cartes de lib/mapAccess.js (`group_scopes`, qui ne matche pas `\bgroups\b`).
const GROUP_SCOPE_WRITE_RE =
  /^\s*(?:INSERT|UPDATE|DELETE|REPLACE|TRUNCATE)\b[\s\S]*\b(?:groups|group_scopes|group_members|roles|gl_classes)\b/i;
function isSqlWrite(sql) {
  return typeof sql === 'string' && SQL_WRITE_RE.test(sql);
}

// --- Compteurs par domaine pour GET /api/sync-state (refetch ciblé côté client) ----------
// Chaque domaine = un endpoint du cycle fetchAll() du client ; sa liste de tables est
// l'UNION LARGE des tables que le fichier de route correspondant référence (jointures et
// sous-requêtes comprises) — le recouvrement entre domaines est voulu : il ne coûte qu'un
// refetch de trop, jamais une fraîcheur perdue. Règle de sûreté : une écriture qui ne
// matche AUCUN domaine et n'appartient pas aux familles explicitement sans rapport
// (GL hors gl_classes, forum, commentaires contextuels) bumpe TOUS les domaines.
const SYNC_DOMAIN_TABLES = {
  maps: ['maps'],
  // `zone_history` retirée (temps T2, audit du 25/09/2026, § 3.5) : plus aucune écriture
  // applicative ; la table attend son DROP (temps T3).
  zones: ['zones', 'zone_photos', 'visit_zones', 'maps', 'location_links'],
  // Couvre /api/tasks ET /api/task-projects (routes/tasks.js + routes/task-projects.js).
  tasks: [
    'tasks',
    'task_assignments',
    'task_logs',
    'task_markers',
    'task_projects',
    'task_referents',
    'task_species',
    'task_tutorials',
    'task_zones',
    'project_markers',
    'project_tutorials',
    'project_zones',
    'users',
    'roles',
    'user_roles',
    'groups',
    'group_members',
    'maps',
    'zones',
    'map_markers',
    'tutorials',
  ],
  // Règle : les tables dont une écriture change la RÉPONSE relue par le cycle `fetchAll`,
  // et elles seules. Le domaine `plants` ne pilote qu'un refetch de `GET /api/plants` —
  // la liste du catalogue. En sont donc sortis (audit 2026-09, B6) :
  //   - `user_plant_observation_events` : compteurs par utilisateur, servis par
  //     `/api/plants/me/observation-counts`, que le cycle ne rappelle pas. Chaque clic
  //     « espèce découverte » d'un élève faisait recharger le catalogue complet à toute
  //     la classe, pour une réponse identique au bit près ;
  //   - `glossary_terms`, `quiz_questions` et leurs tables de liaison espèces : lues par
  //     les routes **par fiche** (`/:id/glossary-terms`, `/:id/quiz-questions`), jamais par
  //     la liste. Elles restent suivies par le domaine `tutorials`.
  // Tables liées de la piste C (audit du 25/09/2026, § 2.3) : photos (migration 303), noms
  // (`plant_name_aliases`, lus par la liste depuis la 304 — hors domaine jusque-là, chaque
  // écriture retombait sur le repli « tout périmer ») et sosies (305). Toutes changent la
  // réponse de `GET /api/plants`.
  // `map_species` y entre aussi (migration 307) : `GET /api/plants` renvoie les cartes de
  // chaque fiche (`map_ids`), et la validation d'une observation d'espèce peut créer une ligne
  // du registre. Hors de tout domaine, cette écriture retombait sur le repli `bumpAll`.
  // Les tables d'observations elles-mêmes ne sont lues par aucun endpoint du cycle : elles
  // figurent dans `SYNC_IGNORED_TABLES_RE` ci-dessous.
  plants: ['plants', 'plant_photos', 'plant_name_aliases', 'plant_lookalikes', 'map_species'],
  markers: ['map_markers', 'marker_photos', 'visit_markers', 'maps', 'location_links'],
  tutorials: [
    'tutorials',
    'tutorial_markers',
    'tutorial_zones',
    'user_tutorial_reads',
    'glossary_terms',
    'glossary_term_tutorials',
    'quiz_questions',
    // Les liens question ↔ tutoriel vivent dans `resource_question_links` (ignorée) ; l'ancienne
    // table figée est supprimée (migration `retrait_t3_quiz_question_links`).
    'tasks',
    'task_tutorials',
    'task_markers',
    'task_zones',
    'zones',
    'maps',
    'map_markers',
  ],
  authMe: ['users', 'roles', 'user_roles', 'groups', 'group_members', 'gl_classes'],
};
const SYNC_DOMAIN_RES = Object.fromEntries(
  Object.entries(SYNC_DOMAIN_TABLES).map(([domain, tables]) => [
    domain,
    new RegExp(`\\b(?:${tables.join('|')})\\b`, 'i'),
  ]),
);
/**
 * Familles jamais lues par les endpoints du cycle fetchAll (gl_classes reste suivi : scope auth).
 *
 * Y figurer est **nécessaire** dès qu'une table sort d'un domaine : une écriture qui ne
 * correspond à aucun domaine ET n'est pas ignorée déclenche le repli conservateur, qui bumpe
 * TOUS les domaines — l'inverse du but recherché. Les quatre tables biodiversité ajoutées ici
 * (audit 2026-09, B6) ne sont lues que par des routes hors cycle : compteurs d'observation par
 * utilisateur, et routes par fiche (interactions, termes de glossaire, questions de quiz).
 */
//
// Les cinq tables du conditionnement des lectures (audit docs/AUDIT_VALIDATION_QUIZ_2026-09.md,
// constat C2) ne sont lues que par des routes hors cycle : challenge, résumé et accusés par
// ressource, écrans prof. Absentes d'ici, chaque réponse au Quiz libre (`user_quiz_attempts`),
// chaque verrou, chaque accusé glossaire et chaque lien créé par un prof retombait sur le
// repli `bumpAll` : tous les domaines invalidés, le catalogue complet rechargé chez toute la
// classe — le symptôme B6, sur les tables voisines.
//
// Les trois tables des observations d'espèces (migration 307) ne sont lues que par
// `/api/species-observations` (listes de l'élève et de l'enseignant), hors cycle : une
// observation soumise par un élève ne doit pas faire recharger le catalogue de toute la classe.
//
// Les deux tables de la double authentification (migration 320) ne sont lues que par
// `/api/auth/totp/*` : chaque connexion d'un administrateur ou d'un n3boss y écrit (pas
// consommé, compteur d'échecs) sans rien changer aux données du cycle.
//
// Les tables du connecteur MCP (`mcp_*`, migrations 324 et 325 : jetons, plans, mémoire,
// rapports de santé) et le journal des tâches planifiées (`scheduled_job_runs`) ne sont lues
// par aucune route du cycle : un appel de Claude ou un job quotidien ne doit pas faire
// recharger le catalogue de toute la classe.
const SYNC_IGNORED_TABLES_RE =
  /\b(?:gl_(?!classes\b)[a-z0-9_]+|mcp_[a-z0-9_]+|scheduled_job_runs|forum_[a-z0-9_]+|context_comment[a-z0-9_]*|user_plant_observation_events|species_interactions|glossary_term_species|user_quiz_attempts|resource_question_links|resource_gating_policy|resource_gating_cooldowns|learning_acknowledgements|species_observations|species_observation_photos|interaction_evidence|user_totp|user_totp_backup_codes)\b/i;
const syncDomainVersions = Object.fromEntries(
  Object.keys(SYNC_DOMAIN_TABLES).map((domain) => [domain, 0]),
);
/** Accumule dans `acc` (Set + bumpAll) les domaines concernés par une écriture SQL. */
function collectSyncDomainsForWriteSql(sql, acc) {
  let matched = false;
  for (const [domain, re] of Object.entries(SYNC_DOMAIN_RES)) {
    if (re.test(sql)) {
      acc.domains.add(domain);
      matched = true;
    }
  }
  if (!matched && !SYNC_IGNORED_TABLES_RE.test(sql)) acc.bumpAll = true;
}
function applySyncDomainBumps(acc) {
  if (acc.bumpAll) {
    for (const domain of Object.keys(syncDomainVersions)) syncDomainVersions[domain] += 1;
    return;
  }
  for (const domain of acc.domains) syncDomainVersions[domain] += 1;
}
function getSyncDomainVersions() {
  return { ...syncDomainVersions };
}

function bumpDataVersionsForSql(sql) {
  if (!isSqlWrite(sql)) return;
  dataWriteVersion += 1;
  if (GROUP_SCOPE_WRITE_RE.test(sql)) groupScopeWriteVersion += 1;
  const acc = { domains: new Set(), bumpAll: false };
  collectSyncDomainsForWriteSql(sql, acc);
  applySyncDomainBumps(acc);
}
/** Écriture faite hors helpers (connexion brute) : périme caches et sync-state. */
function noteExternalDataWrite() {
  dataWriteVersion += 1;
  groupScopeWriteVersion += 1;
  applySyncDomainBumps({ domains: new Set(), bumpAll: true });
}
function getDataWriteVersion() {
  return dataWriteVersion;
}
function getGroupScopeWriteVersion() {
  return groupScopeWriteVersion;
}

/** Exécute une requête et retourne les lignes (tableau). */
async function queryAll(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  bumpDataVersionsForSql(sql);
  return Array.isArray(rows) ? rows : [];
}

/** Exécute une requête et retourne la première ligne ou undefined. */
async function queryOne(sql, params = []) {
  const rows = await queryAll(sql, params);
  return rows[0];
}

/**
 * Exécute une requête (INSERT/UPDATE/DELETE).
 * Retourne { insertId, affectedRows }.
 */
async function execute(sql, params = []) {
  const [result] = await pool.execute(sql, params);
  bumpRbacVersionIfRbacWrite(sql);
  bumpDataVersionsForSql(sql);
  return {
    insertId: result.insertId,
    affectedRows: result.affectedRows,
  };
}

/**
 * Garde-fou de durée des transactions (C4, audit 2026-09) : `withTransaction` garde une
 * connexion du pool (30) et ses verrous jusqu'au commit. Une transaction lente est donc
 * journalisée (warn) au franchissement du seuil PUIS à sa fin avec la durée totale —
 * assez pour diagnostiquer un pool qui s'assèche. Pas d'abandon d'office par défaut :
 * tuer une transaction en vol (un import, typiquement) recréerait l'incohérence que la
 * transaction existe à prévenir (G4). Un plafond dur optionnel reste disponible via
 * FORETMAP_TX_MAX_MS (0 = désactivé) : au-delà, le travail est rejeté, sa connexion
 * détruite (jamais rendue au pool : MySQL annule la transaction) et tout `commit()` ou
 * requête tardif du travail abandonné refusé (audit du 19/11/2026, S12).
 */
const TX_SLOW_WARN_MS = readPositiveIntEnv('FORETMAP_TX_SLOW_WARN_MS', 10000);
const TX_MAX_MS = readPositiveIntEnv('FORETMAP_TX_MAX_MS', 0);

function readPositiveIntEnv(name, fallback) {
  const raw = process.env[name];
  if (raw == null || String(raw).trim() === '') return fallback;
  const n = Number.parseInt(String(raw).trim(), 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/**
 * Enveloppe `work(tx)` avec le garde-fou : warn au seuil, warn de bilan au dépassement,
 * rejet optionnel au plafond dur. Extrait de `withTransaction` pour être testable seul.
 * @param {Function} run exécute le travail et renvoie sa promesse
 * @param {{ slowWarnMs?: number, maxMs?: number, log?: object, now?: () => number }} [opts]
 */
async function runWithTxDurationGuard(run, opts = {}) {
  const slowWarnMs = opts.slowWarnMs ?? TX_SLOW_WARN_MS;
  const maxMs = opts.maxMs ?? TX_MAX_MS;
  const log = opts.log ?? logger;
  const now = opts.now ?? Date.now;

  const startedAt = now();
  let slowTimer = null;
  if (slowWarnMs > 0) {
    slowTimer = setTimeout(() => {
      log.warn(
        { tx_elapsed_ms: now() - startedAt, tx_slow_warn_ms: slowWarnMs },
        'Transaction lente : une connexion du pool est monopolisée au-delà du seuil',
      );
    }, slowWarnMs);
    if (typeof slowTimer.unref === 'function') slowTimer.unref();
  }

  let timeoutTimer = null;
  const guarded =
    maxMs > 0
      ? Promise.race([
          run(),
          new Promise((_, reject) => {
            timeoutTimer = setTimeout(() => {
              if (typeof opts.onTimeout === 'function') opts.onTimeout();
              reject(
                new Error(
                  `Transaction interrompue : durée maximale dépassée (FORETMAP_TX_MAX_MS=${maxMs} ms)`,
                ),
              );
            }, maxMs);
            if (typeof timeoutTimer.unref === 'function') timeoutTimer.unref();
          }),
        ])
      : run();

  try {
    return await guarded;
  } finally {
    if (slowTimer) clearTimeout(slowTimer);
    if (timeoutTimer) clearTimeout(timeoutTimer);
    const elapsed = now() - startedAt;
    if (slowWarnMs > 0 && elapsed >= slowWarnMs) {
      log.warn(
        { tx_elapsed_ms: elapsed, tx_slow_warn_ms: slowWarnMs },
        'Transaction terminée au-delà du seuil de durée',
      );
    }
  }
}

/** Erreur InnoDB « Deadlock found when trying to get lock; try restarting transaction ». */
function isDeadlockError(err) {
  return Boolean(err) && (err.code === 'ER_LOCK_DEADLOCK' || Number(err.errno) === 1213);
}

const TX_DEADLOCK_RETRIES = 2;

/**
 * Transaction avec relance sur interblocage InnoDB (1213), comme le recommande MySQL : tout a
 * été annulé par le rollback, `work(tx)` est rejoué (jusqu'à `TX_DEADLOCK_RETRIES` fois) après
 * une courte attente. Le banc de simulation « Tenir à deux » (équipes en parallèle) a relevé
 * une 500 sur le jet quand deux équipes écrivent le même tour au même instant. Le travail ne
 * doit produire aucun effet hors transaction avant le commit (règle déjà en vigueur : les
 * émissions temps réel suivent le commit).
 */
async function withTransaction(work, options = {}) {
  const retries = Number.isInteger(options.deadlockRetries)
    ? options.deadlockRetries
    : TX_DEADLOCK_RETRIES;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await runTransactionOnce(work);
    } catch (err) {
      if (!isDeadlockError(err) || attempt >= retries) throw err;
      const delayMs = 15 * (attempt + 1) + Math.floor(Math.random() * 25);
      logger.warn(
        { attempt: attempt + 1, retries, delayMs },
        'Interblocage InnoDB : transaction rejouée',
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

async function runTransactionOnce(work) {
  const conn = await pool.getConnection();
  // Bump de version RBAC reporté APRÈS le commit (O3) : pendant la transaction, les lectures RBAC
  // passent par le pool (état committé, sans voir les écritures en cours) — bumper avant commit
  // pourrait cacher une valeur pré-commit à la nouvelle version. On bumpe une fois, post-commit.
  let rbacDirty = false;
  // Bump données/scope groupes/domaines également différé post-commit, pour la même raison.
  let dataDirty = false;
  let scopeDirty = false;
  const txSyncAcc = { domains: new Set(), bumpAll: false };
  const noteTxWrite = (sql) => {
    if (!isSqlWrite(sql)) return;
    dataDirty = true;
    if (GROUP_SCOPE_WRITE_RE.test(sql)) scopeDirty = true;
    collectSyncDomainsForWriteSql(sql, txSyncAcc);
  };
  // Levé par le plafond dur (FORETMAP_TX_MAX_MS) : la connexion est détruite, et un travail
  // « zombie » qui continuerait à requêter ou à committer est refusé.
  let abortedByGuard = false;
  const assertNotAborted = () => {
    if (abortedByGuard) {
      throw new Error('Transaction interrompue par le garde-fou de durée : requête refusée');
    }
  };
  try {
    await conn.beginTransaction();
    const tx = {
      queryAll: async (sql, params = []) => {
        assertNotAborted();
        const [rows] = await conn.execute(sql, params);
        noteTxWrite(sql);
        return Array.isArray(rows) ? rows : [];
      },
      queryOne: async (sql, params = []) => {
        assertNotAborted();
        const [rows] = await conn.execute(sql, params);
        noteTxWrite(sql);
        return Array.isArray(rows) ? rows[0] : undefined;
      },
      execute: async (sql, params = []) => {
        assertNotAborted();
        const [result] = await conn.execute(sql, params);
        if (isRbacWriteSql(sql)) rbacDirty = true;
        noteTxWrite(sql);
        return {
          insertId: result.insertId,
          affectedRows: result.affectedRows,
        };
      },
    };
    const result = await runWithTxDurationGuard(
      async () => {
        const value = await work(tx);
        // Audit 19/11/2026 (S12) : un travail abandonné par le plafond dur ne committe jamais —
        // sa connexion a déjà été détruite (voir `finally`), et un `commit()` tardif aurait pu
        // valider la transaction d'un autre appelant sur une connexion réattribuée.
        assertNotAborted();
        await conn.commit();
        return value;
      },
      {
        onTimeout: () => {
          abortedByGuard = true;
        },
      },
    );
    if (rbacDirty) rbacWriteVersion += 1;
    if (dataDirty) dataWriteVersion += 1;
    if (scopeDirty) groupScopeWriteVersion += 1;
    if (dataDirty) applySyncDomainBumps(txSyncAcc);
    return result;
  } catch (err) {
    // Après abandon par le garde-fou, le travail « zombie » peut encore avoir une requête en
    // vol sur cette connexion : un ROLLBACK attendrait derrière elle, et l'appelant avec. La
    // connexion est détruite à la place — MySQL annule alors la transaction ouverte.
    if (!abortedByGuard) {
      try {
        await conn.rollback();
      } catch (_) {
        // Ignore rollback errors and propagate root cause.
      }
    }
    throw err;
  } finally {
    if (abortedByGuard) {
      // Jamais rendue au pool (S12) : le travail abandonné continue et ne doit pas toucher
      // une connexion réattribuée. Le pool en ouvrira une neuve.
      try {
        conn.destroy();
      } catch (_) {
        /* connexion déjà fermée */
      }
    } else {
      conn.release();
    }
  }
}

/** Vérifie que la connexion MySQL fonctionne. */
async function ping() {
  const conn = await pool.getConnection();
  try {
    await conn.ping();
  } finally {
    conn.release();
  }
}

/**
 * Retire les commentaires de ligne `--` jusqu'à la fin de ligne, sans couper
 * les URLs ou textes qui contiennent `--` à l'intérieur de chaînes SQL ('...').
 * Même règle de détection que splitSqlStatements : `--` seulement si le caractère
 * précédent est un blanc (ou début de fragment).
 */
function stripSqlLineCommentsRespectingStrings(s) {
  let out = '';
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    const next = i + 1 < s.length ? s[i + 1] : '';
    const prev = i > 0 ? s[i - 1] : '';

    if (!inDouble && !inBacktick && ch === "'") {
      if (inSingle && next === "'") {
        out += "''";
        i += 1;
        continue;
      }
      if (prev !== '\\') inSingle = !inSingle;
      out += ch;
      continue;
    }
    if (!inSingle && !inBacktick && ch === '"') {
      if (prev !== '\\') inDouble = !inDouble;
      out += ch;
      continue;
    }
    if (!inSingle && !inDouble && ch === '`') {
      inBacktick = !inBacktick;
      out += ch;
      continue;
    }

    if (
      !inSingle &&
      !inDouble &&
      !inBacktick &&
      ch === '-' &&
      next === '-' &&
      (i === 0 || /\s/.test(prev))
    ) {
      i += 1;
      while (i + 1 < s.length && s[i + 1] !== '\n' && s[i + 1] !== '\r') {
        i += 1;
      }
      continue;
    }

    out += ch;
  }
  return out;
}

/**
 * Retire les commentaires SQL (-- ligne et /* bloc *\/) d'un fragment SQL
 * pour éviter que des lignes de commentaire en tête de statement ne fassent
 * filtrer le vrai SQL qui suit.
 */
function stripSqlComments(fragment) {
  // Retire les commentaires de bloc /* ... */ (non greedy)
  let s = fragment.replace(/\/\*[\s\S]*?\*\//g, '');
  s = stripSqlLineCommentsRespectingStrings(s);
  return s.trim();
}

/**
 * Découpe un script SQL en statements en ignorant les ';' à l'intérieur
 * des chaînes (`'...'`, `"..."`, `` `...` ``) et des commentaires.
 */
function splitSqlStatements(sqlText) {
  const statements = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sqlText.length; i += 1) {
    const ch = sqlText[i];
    const next = i + 1 < sqlText.length ? sqlText[i + 1] : '';
    const prev = i > 0 ? sqlText[i - 1] : '';

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        current += ch;
      }
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }

    if (!inSingle && !inDouble && !inBacktick) {
      if (ch === '-' && next === '-' && (i === 0 || /\s/.test(prev))) {
        inLineComment = true;
        i += 1;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i += 1;
        continue;
      }
      if (ch === ';') {
        const stmt = stripSqlComments(current);
        if (stmt) statements.push(stmt);
        current = '';
        continue;
      }
    }

    current += ch;

    if (!inDouble && !inBacktick && ch === "'") {
      // MySQL autorise '' comme quote échappée.
      if (inSingle && next === "'") {
        current += next;
        i += 1;
        continue;
      }
      if (prev !== '\\') inSingle = !inSingle;
      continue;
    }
    if (!inSingle && !inBacktick && ch === '"') {
      if (prev !== '\\') inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble && ch === '`') {
      if (inBacktick && next === '`') {
        current += next;
        i += 1;
        continue;
      }
      inBacktick = !inBacktick;
    }
  }

  const tail = stripSqlComments(current);
  if (tail) statements.push(tail);
  return statements;
}

/**
 * Initialise le schéma MySQL (tables) à partir de sql/schema_foretmap.sql.
 * Idempotent : peut être rappelé sans effet de bord si les tables existent déjà.
 * @throws si le fichier est introuvable ou si l'exécution SQL échoue
 */
/**
 * Refuse MySQL 5.7 / moteurs trop anciens (fenêtres SQL, JSON, etc. exigés par les migrations).
 * Aligné sur docs/LOCAL_DEV.md : MariaDB 11.4 (ou MySQL 8+).
 */
async function assertSupportedSqlEngine(conn) {
  const [rows] = await conn.query('SELECT VERSION() AS v');
  const version = String(rows?.[0]?.v || '');
  const isMaria = /mariadb/i.test(version);
  const major = parseInt(version, 10);
  if (isMaria && Number.isFinite(major) && major >= 10) return;
  if (!isMaria && Number.isFinite(major) && major >= 8) return;
  throw new Error(
    `Moteur SQL non supporté (« ${version} »). ForetMap exige MariaDB 10+ ou MySQL 8+ ` +
      '(recommandé : MariaDB 11.4 via `npm run docker:up`, voir docs/LOCAL_DEV.md).',
  );
}

async function initSchema() {
  const schemaPath = path.join(__dirname, 'sql', 'schema_foretmap.sql');
  if (!fs.existsSync(schemaPath)) {
    throw new Error(
      `Fichier introuvable: ${schemaPath}\n` +
        'Vérifiez que le dossier sql/ et le fichier schema_foretmap.sql sont bien déployés sur le serveur.',
    );
  }
  const sql = fs.readFileSync(schemaPath, 'utf8');
  const statements = splitSqlStatements(sql);
  const conn = await pool.getConnection();
  try {
    await assertSupportedSqlEngine(conn);
    // Avant le schéma et les migrations, dont les écritures sont déjà en UTC (une seule fois).
    await require('./lib/datesUtc').convertirDatesEnUtc(conn, { logger });
    for (const stmt of statements) {
      if (stmt) await conn.query(stmt);
    }
    const [rows] = await conn.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = ? AND table_name = 'zones'",
      [process.env.DB_NAME],
    );
    if (!rows || rows.length === 0) {
      throw new Error(
        "La table zones n'a pas été créée. Vérifiez les erreurs MySQL ci-dessus ou exécutez sql/schema_foretmap.sql à la main (mysql -u user -p base < sql/schema_foretmap.sql).",
      );
    }
    await runMigrations(conn);
    // Échafaudage de schéma : objets que schema_foretmap.sql doit déclarer pour que les
    // migrations historiques se rejouent, mais qui ne doivent plus exister ensuite. Sans
    // ce passage, ils ressusciteraient au démarrage suivant (voir lib/legacySchemaCleanup.js).
    await dropLegacyScaffolding(conn);
  } finally {
    // `schema_foretmap.sql` ouvre par `SET FOREIGN_KEY_CHECKS=0` (portée session) et le
    // rétablit en fin de script. Si une exception survient avant ce rétablissement, la
    // connexion « empoisonnée » (FKC=0) retournerait au pool et désactiverait silencieusement
    // les FK pour la prochaine requête qui la réutilise (impact réel pour les tests appelant
    // initSchema() in-process). On réarme donc toujours FKC=1 avant de rendre la connexion.
    try {
      await conn.query('SET FOREIGN_KEY_CHECKS=1');
    } catch (_) {
      /* la connexion sera libérée quoi qu'il arrive */
    }
    conn.release();
  }
  try {
    const {
      countPendingGlPlayersForetmapSync,
      backfillGlPlayersForetmapLinks,
    } = require('./lib/glGroupBridge');
    const pendingGlSync = await countPendingGlPlayersForetmapSync();
    if (pendingGlSync > 0) {
      const result = await backfillGlPlayersForetmapLinks();
      logger.info(
        { pendingGlSync, result },
        'Pont GL → ForetMap : synchronisation joueurs existants',
      );
    }
  } catch (err) {
    logger.warn({ err }, 'Pont GL → ForetMap : backfill joueurs ignoré');
  }
  try {
    await inlineLegacyTutorialHtmlToDb({ queryAll, execute });
  } catch (err) {
    logger.warn({ err }, 'Incorporation fichiers tutoriels HTML (après schéma) ignorée');
  }
  // Normalisation des horodatages hérités : retirée avec la migration 254.
  //
  // Elle convergeait vers l'ISO-8601 UTC les colonnes temporelles en VARCHAR, où deux
  // écritures concurrentes — `toISOString()` côté application, `NOW()` côté SQL —
  // s'entrelaçaient au tri lexicographique de MySQL. Les 30 colonnes concernées sont
  // désormais des `DATETIME(3)` et des `DATE` : il n'y a plus de chaîne à trier, donc plus
  // rien à normaliser. Le module et son test ont été supprimés avec cette migration.
  try {
    // Fusion catalogue / packs : les mascottes livrées deviennent des lignes de
    // `visit_mascot_packs` (`origin = 'builtin'`), donc éditables et exportables comme les
    // autres. N'insère que ce qui est absent — une ligne modifiée par un prof n'est jamais
    // écrasée. `seedBuiltinMascotPacks` avale déjà ses erreurs ; le `try` est une seconde
    // ceinture, parce qu'un semis ne doit en aucun cas empêcher l'application de démarrer.
    const {
      seedBuiltinMascotPacks,
      alignUnrenderableBuiltinMascots,
    } = require('./lib/visitMascotBuiltinSeed');
    await seedBuiltinMascotPacks();
    // Rattrapage **unique** des installations semées avant que le semis ne sache retenir une
    // mascotte livrée dont le fichier d'animation manque. Après le semis : il corrige des
    // lignes, il faut donc qu'elles existent.
    await alignUnrenderableBuiltinMascots();
  } catch (err) {
    logger.warn({ err }, 'Semis des mascottes livrées ignoré');
  }
  try {
    // Matières de la table de jeu G&L (`data/gl/medias-table/`, DEC-119) : n'enregistre dans
    // la médiathèque que les clés absentes, jamais une image remplacée à la main. Le même
    // semis est relancé au démarrage du serveur (`server.js`, `onReady`), parce que `initSchema()`
    // ne tourne en prod qu'avec une migration. `GL_MEDIAS_TABLE_SEED=0` pour désactiver.
    const { seedGlMediasTable } = require('./lib/glMediasTableSeed');
    await seedGlMediasTable();
  } catch (err) {
    logger.warn({ err }, 'Semis des matières de la table de jeu ignoré');
  }
  try {
    // **Après** le semis, et pas avant : la traduction dépublie des lignes, il faut donc
    // qu'elles existent. Comme le semis, elle vit dans `initSchema()` — donc dans l'étape de
    // migration du déploiement, pas au démarrage du serveur. Elle lève la « liste figée » — `ui.visit.mascot.allowed_ids`, une liste
    // blanche d'identifiants qui rendait invisible toute mascotte ajoutée après coup — en
    // reportant la restriction sur `is_published`, puis en effaçant le réglage.
    const { migrateVisitMascotVisibilityToColumn } = require('./lib/visitMascotVisibility');
    await migrateVisitMascotVisibilityToColumn();
  } catch (err) {
    logger.warn({ err }, 'Bascule de la visibilité des mascottes ignorée');
  }
  // Catalogues « Tenir à deux » (data/gl/tenir/*.json) : chargés après les migrations dès
  // qu'une empreinte diffère de celle mémorisée (lib/glTenirSync.js). Non bloquant,
  // `GL_TENIR_SYNC=0` pour désactiver ; jamais d'état de partie touché.
  try {
    await syncTenirCataloguesAtInit();
  } catch (err) {
    logger.warn({ err }, 'Synchronisation des catalogues Tenir ignorée');
  }
}

/**
 * Synchronisation des catalogues « Tenir à deux » appelée par `initSchema()`. Elle reçoit
 * `withTransaction` (audit des bugs G&L du 30/11/2026, C14) : sans lui, chaque fichier
 * s'écrivait hors transaction sur le chemin de chaque déploiement, et une panne au milieu
 * laissait un catalogue amputé. `sync` : injection pour le test de câblage.
 */
async function syncTenirCataloguesAtInit({ sync } = {}) {
  const run = sync || require('./lib/glTenirSync').syncTenirCataloguesAtStartup;
  return run({ queryAll, queryOne, execute, withTransaction });
}

// Doublons de numéros HISTORIQUES (021_add_new_tutorials_seed / 021_visit_public_flow,
// 037_message_reactions / 037_visitor_role_default) : tolérés, mais tout NOUVEAU doublon
// fait échouer le démarrage — le runner saute silencieusement le second fichier d'un
// doublon sur une base migrée sans snapshot (schema_version déjà posé au même numéro).
const LEGACY_DUPLICATE_MIGRATION_NUMBERS = new Set([21, 37]);

/**
 * Détecte les numéros de migration partagés par plusieurs fichiers.
 * Lève si un doublon n'est pas dans la liste legacy tolérée.
 */
function assertNoNewDuplicateMigrationNumbers(files) {
  const byNum = new Map();
  for (const file of files) {
    const num = parseInt(file.slice(0, 3), 10);
    if (!byNum.has(num)) byNum.set(num, []);
    byNum.get(num).push(file);
  }
  for (const [num, group] of byNum) {
    if (group.length > 1 && !LEGACY_DUPLICATE_MIGRATION_NUMBERS.has(num)) {
      throw new Error(
        `Numéro de migration dupliqué (${String(num).padStart(3, '0')}) : ${group.join(', ')} — ` +
          'renuméroter le nouveau fichier (le runner sauterait silencieusement le second).',
      );
    }
  }
}

/**
 * Exécute les migrations du dossier migrations/ (fichiers 001_xxx.sql, 002_xxx.sql, ...).
 * Utilise la table schema_version pour ne ré-exécuter que les migrations manquantes.
 */
async function runMigrations(conn) {
  const migrationsDir = path.join(__dirname, 'migrations');
  if (!fs.existsSync(migrationsDir)) return;
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => /^\d{3}_.*\.sql$/.test(f))
    .sort();
  assertNoNewDuplicateMigrationNumbers(files);
  let current = -1;
  try {
    const [rows] = await conn.query('SELECT version FROM schema_version LIMIT 1');
    if (rows && rows[0]) current = rows[0].version;
  } catch (e) {
    if (e.errno === 1146 || e.code === 'ER_NO_SUCH_TABLE') {
      logger.debug({ err: e }, 'Table schema_version absente (première migration)');
    } else {
      logger.warn({ err: e }, 'Lecture schema_version en échec');
    }
  }
  if (current < 0 && files.length > 0) {
    const first = files[0];
    await applyOneMigration(conn, migrationsDir, first);
    await conn.query('UPDATE schema_version SET version = ?', [parseInt(first.slice(0, 3), 10)]);
    current = parseInt(first.slice(0, 3), 10);
  }
  const cursorBeforeRun = current;
  for (const file of files) {
    const num = parseInt(file.slice(0, 3), 10);
    // Saut des migrations déjà passées. Cas limite : à numéro ÉGAL à la version
    // courante, les deux fichiers d'un doublon legacy sont (ré)appliqués — les
    // migrations sont idempotentes, et c'est ce qui garantit qu'une migration
    // fraîche (sans snapshot) n'oublie pas le second fichier de 021/037.
    // Limite documentée : une base historique restée exactement à la version 21
    // ou 37 rejouera ces fichiers une fois au prochain démarrage (sans effet).
    if (num < current) continue;
    if (num === current && !LEGACY_DUPLICATE_MIGRATION_NUMBERS.has(num)) continue;
    await applyOneMigration(conn, migrationsDir, file);
    await conn.query('UPDATE schema_version SET version = ?', [num]);
  }
  // 217/218 (moteur d'équipes) ont pu arriver après qu'une base ait déjà 219 (Moodle) :
  // le curseur unique `schema_version` ne les rejoue alors jamais. Idempotentes.
  await replayMissedTeamCompositionMigrations(conn, migrationsDir);
  await recordMigrationFilesAndReportSkipped(conn, files, cursorBeforeRun);
}

/**
 * Audit ForetMap du 19/11/2026 (S13) : un fichier de numéro INFÉRIEUR au curseur
 * `schema_version` (arrivé après un numéro supérieur, typiquement deux PR parallèles) n'est
 * jamais appliqué — sans un mot. Le registre `schema_migration_files` liste les fichiers déjà
 * vus ; un fichier sous le curseur absent du registre est signalé (avertissement ici, `late`
 * dans `lib/migrationStatus.js`) et n'est PAS enregistré, pour le rester tant qu'il n'est pas
 * renuméroté au-dessus du curseur. Le premier passage (registre vide) enregistre tout : il ne
 * peut pas distinguer un fichier ancien d'un fichier en retard.
 *
 * Signalement seulement : rejouer d'office une migration hors de son ordre n'est pas décidé.
 * @returns {Promise<string[]>} fichiers ignorés
 */
async function recordMigrationFilesAndReportSkipped(conn, files, cursorBeforeRun) {
  let known;
  try {
    const [rows] = await conn.query('SELECT file_name FROM schema_migration_files');
    known = new Set((rows || []).map((r) => String(r.file_name)));
  } catch (err) {
    logger.warn({ err }, 'Registre des fichiers de migration illisible : contrôle S13 ignoré');
    return [];
  }
  const { findSkippedMigrationFiles } = require('./lib/migrationStatus');
  const skipped = findSkippedMigrationFiles(files, cursorBeforeRun, known);
  if (skipped.length > 0) {
    logger.warn(
      { skipped, schemaVersion: cursorBeforeRun },
      'Migrations jamais appliquées : numéro inférieur à schema_version — renuméroter au-dessus ' +
        'de la version courante',
    );
  }
  const skippedSet = new Set(skipped);
  const toRecord = files.filter((f) => !known.has(f) && !skippedSet.has(f));
  if (toRecord.length > 0) {
    await conn.query(
      `INSERT IGNORE INTO schema_migration_files (file_name) VALUES ${toRecord.map(() => '(?)').join(', ')}`,
      toRecord,
    );
  }
  return skipped;
}

async function applyOneMigration(conn, migrationsDir, file) {
  const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
  const statements = splitSqlStatements(sql);
  for (const stmt of statements) {
    try {
      await conn.query(stmt);
    } catch (err) {
      const ignored = logMigrationStmtError(err, stmt, file);
      if (!ignored) throw err;
    }
  }
}

/**
 * Rejoue 217/218 si le schéma Moodle (219) a été appliqué avant le merge du moteur d'équipes.
 */
async function replayMissedTeamCompositionMigrations(conn, migrationsDir) {
  const [clsRows] = await conn.query(
    `SELECT COUNT(*) AS c FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_classes'`,
  );
  if (!clsRows?.[0] || Number(clsRows[0].c) === 0) return;
  const [colRows] = await conn.query(
    `SELECT COUNT(*) AS c FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_classes' AND COLUMN_NAME = 'team_policy'`,
  );
  if (!colRows?.[0] || Number(colRows[0].c) === 0) {
    const file = '217_gl_classes_team_policy.sql';
    if (fs.existsSync(path.join(migrationsDir, file))) {
      await applyOneMigration(conn, migrationsDir, file);
    }
  }
  const [lockRows] = await conn.query(
    `SELECT COUNT(*) AS c FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_class_pairing_locks'`,
  );
  if (!lockRows?.[0] || Number(lockRows[0].c) === 0) {
    const file = '218_gl_class_pairing_locks.sql';
    if (fs.existsSync(path.join(migrationsDir, file))) {
      await applyOneMigration(conn, migrationsDir, file);
    }
  }
}

/**
 * Seed des données de démo si les tables sont vides (pas de migration destructive zone-*).
 */
async function seedData() {
  await execute(
    'INSERT IGNORE INTO maps (id, label, map_image_url, sort_order) VALUES (?, ?, ?, ?), (?, ?, ?, ?)',
    ['foret', 'Forêt comestible', '/maps/map-foret.svg', 1, 'n3', 'N3', '/maps/plan%20n3.jpg', 2],
  );

  const zoneCount = await queryOne('SELECT COUNT(*) AS c FROM zones').then((r) => r?.c ?? 0);
  if (zoneCount > 0) return;

  // `current_plant`, `stage` et `zone_history` ne sont plus écrits (piste C de l'audit du
  // 25/09/2026, § 3.5, temps T2) : l'espèce de chaque potager de démonstration est rattachée
  // par la jonction `zone_species`, plus bas, une fois les fiches créées.
  const iz = `INSERT INTO zones (id, map_id, name, x, y, width, height, special, shape) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
  const zones = [
    ['pg', 'foret', 'Plantes Grasses', 183, 88, 56, 38, 0, 'rect'],
    ['aromatiques', 'foret', 'Aromatiques (A)', 572, 258, 50, 46, 0, 'rect'],
    ['potager-n', 'foret', 'Potager Nord', 478, 262, 88, 88, 0, 'rect'],
    ['potager-s', 'foret', 'Potager Sud', 478, 356, 88, 88, 0, 'rect'],
    ['potager-ne', 'foret', 'Potager Nord-Est', 572, 262, 88, 88, 0, 'rect'],
    ['potager-se', 'foret', 'Potager Sud-Est', 572, 356, 88, 88, 0, 'rect'],
    ['butte-fleurie', 'foret', 'Butte fleurie', 295, 108, 100, 100, 1, 'circle'],
    ['sa', 'foret', 'Spirale Arom.', 430, 174, 36, 36, 1, 'circle'],
    ['compostage', 'foret', 'Compostage', 472, 116, 42, 36, 1, 'rect'],
    ['cuve', 'foret', 'Cuve à eau', 536, 95, 44, 33, 1, 'rect'],
    ['pergola', 'foret', 'Pergola', 293, 205, 90, 68, 1, 'rect'],
    ['fumier', 'foret', 'Fumier', 382, 262, 50, 55, 1, 'rect'],
    ['mare-g', 'foret', 'Mare', 220, 258, 76, 104, 1, 'ellipse'],
    ['mare-b', 'foret', 'Mare (bas)', 444, 470, 72, 44, 1, 'ellipse'],
    ['butte-b', 'foret', 'Butte', 392, 444, 60, 36, 1, 'ellipse'],
    ['ruches', 'foret', 'Ruches', 520, 447, 52, 50, 1, 'rect'],
  ];
  for (const z of zones) {
    await execute(iz, z);
  }
  /** Espèce cultivée dans chaque zone de démonstration (jonction `zone_species`). */
  const seedZoneSpecies = [
    ['pg', 'Cactus'],
    ['aromatiques', 'Menthe'],
    ['potager-n', 'Tomate'],
    ['potager-s', 'Laitue'],
    ['potager-ne', 'Carotte'],
    ['potager-se', 'Basilic'],
  ];

  const plantsCount = await queryOne('SELECT COUNT(*) AS c FROM plants').then((r) => r?.c ?? 0);
  if (plantsCount === 0) {
    const plants = [
      [
        'Laitue',
        '🥬',
        'Feuilles larges et tendres, vert clair. Se récolte avant la montée en graines.',
      ],
      ['Carotte', '🥕', 'Feuillage fin et plumeux. La racine orange se voit à la base du plant.'],
      ['Tomate', '🍅', 'Tiges poilues, odeur forte. Fruits rouges à maturité, verts avant.'],
      [
        'Basilic',
        '🌿',
        'Grandes feuilles ovales, brillantes, vert intense. Odeur très aromatique.',
      ],
      ['Menthe', '🌱', 'Petites feuilles dentées, très parfumées. Se propage rapidement.'],
      ['Courgette', '🥒', 'Grandes feuilles en étoile. Fleurs jaunes, fruits verts allongés.'],
      ['Radis', '🔴', 'Pousse rapide. Petites feuilles rugueuses, racine rouge visible.'],
      ['Persil', '🌿', 'Feuilles finement découpées, vert foncé, arôme frais.'],
      ['Haricot', '🫘', 'Tige grimpante ou buissonnante. Gousses vertes allongées.'],
      ['Fraisier', '🍓', 'Feuilles trilobées, stolons rampants. Petits fruits rouges parfumés.'],
      ['Romarin', '🌿', 'Feuilles en aiguilles, très aromatiques, tiges ligneuses.'],
      ['Sauge', '🌿', 'Feuilles grises-vertes, veloutées, odeur camphrée.'],
      ['Ciboulette', '🌱', "Tiges cylindriques creuses, vert brillant, goût d'oignon doux."],
      ['Poivron', '🫑', 'Feuilles luisantes, fruits charnus rouges, jaunes ou verts.'],
      ['Concombre', '🥒', 'Tiges grimpantes, grandes feuilles rugueuses, fruits allongés.'],
      ['Épinard', '🥬', 'Feuilles lisses ou frisées, vert foncé, riches en fer.'],
      ['Cactus', '🌵', "Tiges charnues et épineuses, stocke l'eau. Résistant à la sécheresse."],
    ];
    const insertPlantSql = `
      INSERT INTO plants (
        name, emoji, description, second_name, scientific_name,
        habitat, photo, nutrition, remark_1, remark_2, remark_3,
        reproduction, size, sources, ecosystem_role, geographic_origin,
        human_utility, harvest_part, planting_recommendations, preferred_nutrients,
        photo_species, photo_leaf, photo_flower, photo_fruit, photo_harvest_part
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    for (const p of plants) {
      await execute(insertPlantSql, [
        p[0],
        p[1],
        p[2],
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
      ]);
    }
  }
  for (const [zoneId, plantName] of seedZoneSpecies) {
    await execute(
      `INSERT IGNORE INTO zone_species (zone_id, plant_id)
       SELECT ?, id FROM plants WHERE name = ? ORDER BY id LIMIT 1`,
      [zoneId, plantName],
    );
  }

  const fmt = (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d.toISOString().split('T')[0];
  };
  const now = nowDbTimestamp();
  const tasks = [
    [
      crypto.randomUUID(),
      'Arroser les tomates',
      'Arrosoir rouge, 2L par plant',
      'foret',
      'potager-n',
      fmt(2),
      2,
      'available',
      now,
    ],
    [
      crypto.randomUUID(),
      'Récolter les laitues',
      'Couper à la base avec les ciseaux verts',
      'foret',
      'potager-s',
      fmt(1),
      3,
      'available',
      now,
    ],
    [
      crypto.randomUUID(),
      'Désherber Potager Sud-Est',
      'Retirer les mauvaises herbes autour du basilic',
      'foret',
      'potager-se',
      fmt(4),
      2,
      'available',
      now,
    ],
  ];
  for (const t of tasks) {
    await execute(
      'INSERT INTO tasks (id, title, description, map_id, zone_id, due_date, required_students, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      t,
    );
  }
  await execute(
    'INSERT IGNORE INTO task_zones (task_id, zone_id) SELECT id, zone_id FROM tasks WHERE zone_id IS NOT NULL',
  );
}

/**
 * Vérifie la connectivité BDD au démarrage du serveur.
 * La création des tables et le seed sont gérés via `npm run db:init`.
 */
async function initDatabase() {
  await ping();
  try {
    await inlineLegacyTutorialHtmlToDb({ queryAll, execute });
  } catch (err) {
    logger.warn({ err }, 'Incorporation fichiers tutoriels HTML (démarrage) ignorée');
  }
  applicationDatabaseReady = true;
}

/** Ferme le pool (arrêt gracieux). À n’appeler qu’au shutdown du processus. */
async function endPool() {
  applicationDatabaseReady = false;
  await pool.end();
}

module.exports = {
  isDeadlockError,
  TX_DEADLOCK_RETRIES,
  classifyMigrationStmtError,
  isRemovalStatement,
  pool,
  queryAll,
  queryOne,
  execute,
  withTransaction,
  // Exporté pour le test sans base du garde-fou de durée (C4, audit 2026-09).
  runWithTxDurationGuard,
  getRbacWriteVersion,
  isRbacWriteSql,
  getDataWriteVersion,
  getGroupScopeWriteVersion,
  getSyncDomainVersions,
  noteExternalDataWrite,
  ping,
  initSchema,
  syncTenirCataloguesAtInit,
  seedData,
  initDatabase,
  isApplicationDatabaseReady,
  endPool,
  assertNoNewDuplicateMigrationNumbers,
  // Exporté pour deux usages : les tests de migration, qui rejouent un fichier SQL avec le
  // MÊME découpage que le runner (les ';' des chaînes et des commentaires ne coupent pas un
  // statement), et scripts/import-foretmap-dump.js, qui rejoue un dump instruction par
  // instruction plutôt qu'en bloc (audit docs/AUDIT_BDD_2026-08.md §4.1).
  splitSqlStatements,
};
