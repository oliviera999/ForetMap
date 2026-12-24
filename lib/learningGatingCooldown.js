'use strict';

// =====================================================================
// Verrou de re-tentative (« cooldown ») du conditionnement « marquer comme acquis ».
// Apres une MAUVAISE reponse a une question bloquante DANS le flux de validation,
// la ressource (ou la seule question ratee, selon la portee) est verrouillee pendant N HEURES
// (reglage, defaut 1 h — il se reglait en jours, defaut 3 j, puis 6 h, cf. lot 2 de
// docs/AUDIT_VALIDATION_QUIZ_2026-09.md). Tant que le verrou court, la validation est
// refusee — meme si toutes les reponses sont bonnes.
//
// Deux tables miroirs isolees : resource_gating_cooldowns (ForetMap, cle user_id) et
// gl_resource_gating_cooldowns (GL, cle lecteur). Table et colonnes de la cle sont decrites
// par le catalogue des produits (`lib/pedago/gatingProductCatalog.js`) : le SQL est ecrit une fois.
// Aucune dependance vers learningGatingAcknowledge (evite un require circulaire) : la
// verification du lien bloquant approuve est refaite ici par une petite requete dediee.
// =====================================================================

const { isQuestionScopedCooldown } = require('./shared/gatingSettingsCore');
const duration = require('./shared/cooldownDurationCore');
const { gatingProductOrDefault } = require('./pedago/gatingProductCatalog');

const { MS_PER_DAY, MS_PER_HOUR } = duration;

/**
 * Date sentinelle d'une ligne de COMPTAGE (fautes sous la tolérance, pas un verrou).
 *
 * `locked_until` est NOT NULL : on ne peut pas y mettre NULL. `NOW()` était le choix
 * initial — « déjà dans le passé, donc non verrouillant » — mais `readWrongAttempts`
 * traite toute date échue comme « série soldée, compteur à zéro ». À la milliseconde
 * près, `NOW()` est échue : chaque faute sous la tolérance repartait de zéro, et le
 * verrou ne tombait jamais. 1970 est assez loin de toute date de déblocage réelle
 * (NOW()+N jours) pour que les deux cas ne se confondent pas.
 */
const COUNTING_LOCK_UNTIL = '1970-01-01 00:00:00';
const COUNTING_LOCK_UNTIL_SQL = `'${COUNTING_LOCK_UNTIL}'`;

/**
 * Date SQL `AAAA-MM-JJ HH:MM:SS` en **UTC** (audit ForetMap du 19/11/2026, P10).
 *
 * `locked_until` était calculé par la base (`DATE_ADD(NOW(), …)`), donc dans le fuseau de
 * la session MySQL, puis relu par mysql2 comme une date UTC (`timezone: 'Z'`,
 * `database.js`). Sur une base de production qui n'est pas en UTC, le verrou était décalé
 * du fuseau (une heure de verrou en plus ou en moins à Paris). L'échéance est désormais
 * calculée ici, en UTC, et c'est cette même convention qui sert à la relire.
 * @param {number} ms horodatage epoch
 */
function toUtcSqlDateTime(ms) {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

/**
 * Échéance UTC d'un verrou de `hours` heures posé à `nowMs`. `seconds` (délai que G&L compte en
 * secondes, `DEC-193`) prime quand il est donné.
 */
function lockedUntilFromNow(hours, nowMs = Date.now(), seconds = null) {
  const delai = seconds == null ? Number(hours) * MS_PER_HOUR : Number(seconds) * 1000;
  return toUtcSqlDateTime(nowMs + delai);
}

function parseLockedUntilMs(value) {
  if (value == null || value === '') return NaN;
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isFinite(t) ? t : NaN;
  }
  const s = String(value).trim();
  if (!s) return NaN;
  const t = Date.parse(s.includes('T') ? s : s.replace(' ', 'T'));
  return Number.isFinite(t) ? t : NaN;
}

/** Ligne de comptage (sentinelle 1970), pas un vrai verrou expiré. */
function isCountingOnlyLockedUntil(value) {
  const ms = parseLockedUntilMs(value);
  return Number.isFinite(ms) && ms < Date.UTC(1980, 0, 1);
}

/**
 * Code de question porte par la ligne de verrou, selon la portee choisie.
 * Chaine vide = verrou de portee RESSOURCE (comportement historique) ; un code =
 * verrou limite a cette seule question, l'eleve pouvant poursuivre sur les autres.
 */
function cooldownKeyQuestionCode(settings, questionCode) {
  return isQuestionScopedCooldown(settings) ? String(questionCode || '') : '';
}

/** Borne le delai de verrou en HEURES (0 = desactive). Defaut : celui du module de durees. */
function clampCooldownHours(value, fallback = duration.DEFAULT_RETRY_COOLDOWN_HOURS) {
  return duration.clampCooldownHours(value, fallback);
}

/**
 * Compatibilite : ancien bornage en jours (0..365). Ne sert plus qu'a convertir une valeur
 * exprimee en jours ; les appels internes passent par `clampCooldownHours`.
 */
function clampCooldownDays(value, fallback = 3) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(365, Math.floor(n)));
}

/**
 * Champs de duree communs a tous les etats de verrou (verrouille ou non). `retrySeconds` : le
 * delai exact de G&L (`DEC-193`) ; il ajoute `retry_seconds` et donne le libelle. Sans lui
 * (ForetMap), rien ne change.
 */
function durationFields(retryHours, remainingMs = 0, retrySeconds = null) {
  const hours = clampCooldownHours(retryHours, 0);
  const ms = Math.max(0, Number(remainingMs) || 0);
  return {
    retry_hours: hours,
    retry_label:
      retrySeconds == null
        ? duration.formatHoursLabel(hours)
        : duration.formatSecondsLabel(retrySeconds),
    ...(retrySeconds == null ? {} : { retry_seconds: Number(retrySeconds) }),
    // Conserves pour les clients qui les lisaient : arrondi au jour superieur.
    retry_days: hours > 0 ? Math.ceil(hours / 24) : 0,
    remaining_ms: ms,
    remaining_hours: duration.remainingHours(ms),
    remaining_days: duration.remainingDays(ms),
    remaining_label: duration.formatRemainingLabel(ms),
  };
}

/**
 * Etat de verrou pur (testable sans BDD).
 * @param {Date|string|null} lockedUntil
 * @param {number} retryHours delai regle, en heures
 * @param {number} nowMs
 * @param {number|null} [retrySeconds] delai exact en secondes (G&L)
 */
function buildCooldownState(lockedUntil, retryHours, nowMs = Date.now(), retrySeconds = null) {
  const unlocked = {
    locked: false,
    locked_until: null,
    ...durationFields(retryHours, 0, retrySeconds),
  };
  if (!lockedUntil) return unlocked;
  const untilMs = lockedUntil instanceof Date ? lockedUntil.getTime() : Date.parse(lockedUntil);
  if (!Number.isFinite(untilMs) || untilMs <= nowMs) return unlocked;
  const remainingMs = untilMs - nowMs;
  return {
    locked: true,
    locked_until: new Date(untilMs).toISOString(),
    ...durationFields(retryHours, remainingMs, retrySeconds),
  };
}

/** Jours restants (arrondi au superieur) avant deblocage — conserve pour compatibilite. */
function remainingCooldownDays(remainingMs) {
  return duration.remainingDays(remainingMs);
}

/**
 * Table des verrous du produit et clé du lecteur (`user_id`, ou couple GL). Seul « gl »
 * (casse ignorée) désigne GL, toute autre valeur ForetMap — lecture historique, inchangée.
 */
function cooldownStore(product) {
  const adapter = gatingProductOrDefault(product);
  return { table: adapter.tables.cooldowns, learner: adapter.learner };
}

/** Le lecteur/utilisateur est-il verrouille sur cette ressource ? Lit la table miroir du produit. */
async function getResourceCooldownState(
  db,
  {
    product,
    userId = null,
    reader = null,
    resourceType,
    resourceRef,
    retryHours = 0,
    retrySeconds = null,
    questionCode = null,
  } = {},
) {
  const hours = clampCooldownHours(retryHours, 0);
  const emptyLocked = {
    locked: false,
    locked_until: null,
    ...durationFields(hours, 0, retrySeconds),
  };
  // Delai a 0 = verrou desactive : on ne bloque jamais, meme si une ligne de verrou subsiste.
  if (!db || hours <= 0 || !resourceType || !resourceRef) return emptyLocked;

  // Verrou de portee ressource ('') OU verrou de la question interrogee : on prend
  // le plus contraignant (celui qui expire le plus tard).
  const codes = questionCode ? ['', String(questionCode)] : [''];
  const placeholders = codes.map(() => '?').join(', ');
  const { table, learner } = cooldownStore(product);
  if (!learner.isKnown({ userId, reader })) return emptyLocked;
  const row = await db.queryOne(
    `SELECT locked_until, wrong_attempts FROM ${table}
      WHERE ${learner.where}
        AND resource_type = ? AND resource_ref = ? AND question_code IN (${placeholders})
      ORDER BY locked_until DESC
      LIMIT 1`,
    [...learner.values({ userId, reader }), resourceType, resourceRef, ...codes],
  );
  return resourceCooldownStateFromRow(row, hours, retrySeconds);
}

/**
 * Etat de verrou a partir d'une ligne DEJA chargee — meme contrat que la fin de
 * `getResourceCooldownState`, partage pour que le chemin groupe (`/gating/summary`) et le
 * chemin unitaire (`/gating/challenge`) ne puissent pas diverger.
 *
 * `wrong_attempts` porte le compteur de la serie EN COURS : celui d'un verrou qui court, ou
 * celui d'une ligne de comptage (sentinelle 1970, fautes sous la tolerance). Il ne valait que
 * verrou pose : l'eleve qui avait deja consomme une faute relisait « tu as droit a 2 erreurs »
 * a chaque ouverture (docs/AUDIT_VALIDATION_QUIZ_2026-09.md, A6). Un vrai verrou expire remet
 * bien le compteur a zero (la serie est soldee).
 */
function resourceCooldownStateFromRow(row, retryHours, retrySeconds = null) {
  const hours = clampCooldownHours(retryHours, 0);
  if (hours <= 0) {
    return { locked: false, locked_until: null, ...durationFields(hours, 0, retrySeconds) };
  }
  const state = buildCooldownState(row?.locked_until || null, hours, Date.now(), retrySeconds);
  if (state.locked || isCountingOnlyLockedUntil(row?.locked_until)) {
    state.wrong_attempts = Number(row?.wrong_attempts) || 0;
  } else {
    state.wrong_attempts = 0;
  }
  return state;
}

/**
 * Regroupe les lignes de verrou d'UNE ressource : la ligne de portee ressource (`question_code`
 * vide) et les lignes par question (portee « question seule »).
 * @returns {{ resource: object|null, questions: Map<string, object> }}
 */
function groupCooldownRows(rows) {
  const grouped = { resource: null, questions: new Map() };
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row) continue;
    const code = String(row.question_code || '');
    if (!code) {
      // `ORDER BY locked_until DESC` + premier gagnant = le `LIMIT 1` historique.
      if (!grouped.resource) grouped.resource = row;
    } else if (!grouped.questions.has(code)) {
      grouped.questions.set(code, row);
    }
  }
  return grouped;
}

/** Toutes les lignes de verrou d'une ressource pour ce lecteur (portee ressource ET question). */
async function loadCooldownRowsForRef(
  db,
  { product, userId = null, reader = null, resourceType, resourceRef } = {},
) {
  if (!db || !resourceType || !resourceRef) return groupCooldownRows([]);
  const { table, learner } = cooldownStore(product);
  if (!learner.isKnown({ userId, reader })) return groupCooldownRows([]);
  const rows = await db.queryAll(
    `SELECT question_code, locked_until, wrong_attempts FROM ${table}
      WHERE ${learner.where}
        AND resource_type = ? AND resource_ref = ?
      ORDER BY locked_until DESC`,
    [...learner.values({ userId, reader }), resourceType, resourceRef],
  );
  return groupCooldownRows(rows);
}

/**
 * Dernière question manquée par ce lecteur pour cette ressource (ligne de verrou la plus
 * récente), repère de la rotation des questions (lot contenu-3). Le compteur `wrong_attempts`
 * ne survit pas à la fin du délai (`readWrongAttempts` le remet à zéro) ; `wrong_question_code`
 * reste sur la ligne. Best-effort : `null` si rien n'est lisible.
 */
async function loadLastMissedQuestionCode(
  db,
  { product, userId = null, reader = null, resourceType, resourceRef } = {},
) {
  if (!db || !resourceType || !resourceRef) return null;
  try {
    const { table, learner } = cooldownStore(product);
    if (!learner.isKnown({ userId, reader })) return null;
    const row = await db.queryOne(
      `SELECT wrong_question_code FROM ${table}
        WHERE ${learner.where}
          AND resource_type = ? AND resource_ref = ?
          AND wrong_question_code IS NOT NULL AND wrong_question_code <> ''
        ORDER BY updated_at DESC, locked_until DESC
        LIMIT 1`,
      [...learner.values({ userId, reader }), resourceType, resourceRef],
    );
    return row?.wrong_question_code ? String(row.wrong_question_code) : null;
  } catch (_err) {
    return null;
  }
}

/**
 * Lignes de verrou de PLUSIEURS ressources en une requete, regroupees par ressource
 * (`groupCooldownRows`). Pendant groupe de `loadCooldownRowsForRef`, pour `buildGatingSummary`
 * qui en emettait une par ressource (docs/AUDIT_CHARGE_BIODIVERSITE_2026-09.md, B4).
 *
 * @returns {Promise<Map<string, {resource: object|null, questions: Map<string, object>}>>}
 */
async function loadResourceCooldownRows(
  db,
  { product, userId = null, reader = null, resourceType, refs = [] } = {},
) {
  const unique = [
    ...new Set(
      (Array.isArray(refs) ? refs : [])
        .map((r) => String(r == null ? '' : r).trim())
        .filter(Boolean),
    ),
  ];
  if (!db || !resourceType || unique.length === 0) return new Map();
  const placeholders = unique.map(() => '?').join(', ');
  const { table, learner } = cooldownStore(product);
  if (!learner.isKnown({ userId, reader })) return new Map();
  const rows = await db.queryAll(
    `SELECT resource_ref, question_code, locked_until, wrong_attempts
       FROM ${table}
      WHERE ${learner.where}
        AND resource_type = ? AND resource_ref IN (${placeholders})
      ORDER BY locked_until DESC`,
    [...learner.values({ userId, reader }), resourceType, ...unique],
  );
  const rowsByRef = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const key = String(row.resource_ref);
    if (!rowsByRef.has(key)) rowsByRef.set(key, []);
    rowsByRef.get(key).push(row);
  }
  const byRef = new Map();
  for (const [key, list] of rowsByRef) byRef.set(key, groupCooldownRows(list));
  return byRef;
}

/**
 * Vue COMPLETE du verrou d'une ressource, portee « question seule » comprise — pure, partagee
 * par le challenge (chemin unitaire) et le resume (chemin groupe) pour qu'ils ne divergent pas.
 *
 * Portee `resource` : la ligne `question_code = ''` fait loi, comme avant.
 * Portee `question` (docs/AUDIT_VALIDATION_QUIZ_2026-09.md, A1 / lot 3) : chaque question ratee
 * porte son propre verrou ; l'eleve continue sur les autres questions bloquantes. La ressource
 * n'est « verrouillee » que s'il reste des reponses a donner et qu'aucune question n'est
 * posable — le temps restant est alors celui de la levee LA PLUS PROCHE.
 *
 * @param {object} params
 * @param {{resource: object|null, questions: Map<string, object>}|null} params.rows
 * @param {number} params.retryHours
 * @param {number|null} [params.retrySeconds] delai exact en secondes (G&L)
 * @param {string[]} params.gatingCodes codes bloquants (questions actives)
 * @param {Set<string>} params.correctSet codes deja reussis
 * @param {number} params.pendingCount bonnes reponses encore attendues
 * @param {number} [params.nowMs]
 * @returns {{ cooldown: object, questionStates: Map<string, object>, askableCodes: string[] }}
 */
function buildResourceCooldownView({
  rows = null,
  retryHours = 0,
  retrySeconds = null,
  gatingCodes = [],
  correctSet = new Set(),
  pendingCount = 0,
  nowMs = Date.now(),
} = {}) {
  const hours = clampCooldownHours(retryHours, 0);
  const grouped = rows && rows.questions instanceof Map ? rows : groupCooldownRows([]);
  const codes = Array.isArray(gatingCodes) ? gatingCodes : [];
  const correct = correctSet instanceof Set ? correctSet : new Set(correctSet || []);

  const questionStates = new Map();
  for (const code of codes) {
    const row = grouped.questions.get(code) || null;
    if (!row) continue;
    const state = buildCooldownState(row.locked_until || null, hours, nowMs, retrySeconds);
    state.wrong_attempts =
      state.locked || isCountingOnlyLockedUntil(row.locked_until)
        ? Number(row.wrong_attempts) || 0
        : 0;
    if (hours <= 0) {
      state.locked = false;
      state.locked_until = null;
    }
    questionStates.set(code, state);
  }
  const lockedCodes = codes.filter((c) => questionStates.get(c)?.locked);
  const askableCodes = codes.filter((c) => !correct.has(c) && !lockedCodes.includes(c));

  const resourceState = buildCooldownState(
    grouped.resource?.locked_until || null,
    hours,
    nowMs,
    retrySeconds,
  );
  resourceState.wrong_attempts =
    resourceState.locked || isCountingOnlyLockedUntil(grouped.resource?.locked_until)
      ? Number(grouped.resource?.wrong_attempts) || 0
      : 0;
  if (hours <= 0) {
    resourceState.locked = false;
    resourceState.locked_until = null;
  }

  if (resourceState.locked) {
    return {
      cooldown: { ...resourceState, scope: 'resource', locked_questions: [] },
      questionStates,
      askableCodes: [],
    };
  }

  if (lockedCodes.length > 0 && pendingCount > 0 && askableCodes.length === 0) {
    // Plus rien a poser : la ressource attend la levee la plus proche.
    let nearest = null;
    for (const code of lockedCodes) {
      const st = questionStates.get(code);
      if (!nearest || Date.parse(st.locked_until) < Date.parse(nearest.locked_until)) nearest = st;
    }
    return {
      cooldown: {
        ...nearest,
        scope: 'question',
        locked_questions: lockedCodes,
      },
      questionStates,
      askableCodes: [],
    };
  }

  // Deverrouille (ou partiellement verrouille) : le compteur annonce est celui de la serie la
  // plus avancee parmi ce qui va etre pose, pour que « il te reste N erreurs » ne mente pas.
  let wrongAttempts = resourceState.wrong_attempts;
  for (const code of askableCodes) {
    const st = questionStates.get(code);
    if (st && st.wrong_attempts > wrongAttempts) wrongAttempts = st.wrong_attempts;
  }
  return {
    cooldown: {
      ...resourceState,
      wrong_attempts: wrongAttempts,
      scope: lockedCodes.length > 0 ? 'question' : 'resource',
      locked_questions: lockedCodes,
    },
    questionStates,
    askableCodes,
  };
}

/** Le code est-il une question bloquante approuvee de la ressource ? (garde-fou anti-verrou parasite) */
async function isApprovedGatingLink(db, product, resourceType, resourceRef, questionCode) {
  if (!db || !resourceType || !resourceRef || !questionCode) return false;
  const { tables } = gatingProductOrDefault(product);
  const row = await db.queryOne(
    `SELECT 1 AS ok FROM ${tables.links}
      WHERE resource_type = ? AND resource_ref = ? AND question_code = ?
        AND status = 'approved' AND is_gating = 1
      LIMIT 1`,
    [resourceType, resourceRef, questionCode],
  );
  return !!row;
}

/** Essais rates deja comptes sur cette ressource, remis a zero si le verrou a expire. */
async function readWrongAttempts(
  db,
  { product, userId, reader, resourceType, resourceRef, keyCode = '' },
) {
  try {
    // Pas de garde sur le lecteur ici (historique) : une clé incomplète ne trouve aucune ligne,
    // ou fait échouer la requête, et le compteur vaut alors 0.
    const { table, learner } = cooldownStore(product);
    const row = await db.queryOne(
      `SELECT wrong_attempts, locked_until FROM ${table}
        WHERE ${learner.where}
          AND resource_type = ? AND resource_ref = ? AND question_code = ? LIMIT 1`,
      [...learner.values({ userId, reader }), resourceType, resourceRef, keyCode],
    );
    if (!row) return 0;
    // Comptage sous la tolérance : conserver le compteur. Confondre cette sentinelle
    // avec un vrai verrou expiré (date réelle déjà passée) remettait le compteur à
    // zéro à chaque faute — la tolérance ne s'épuisait jamais.
    if (isCountingOnlyLockedUntil(row.locked_until)) {
      return Number(row.wrong_attempts) || 0;
    }
    const untilMs = parseLockedUntilMs(row.locked_until);
    if (Number.isFinite(untilMs) && untilMs <= Date.now()) return 0;
    return Number(row.wrong_attempts) || 0;
  } catch (_err) {
    return 0;
  }
}

/** Borne le nombre d'essais rates toleres avant verrou (0 = verrou des la premiere erreur). */
function clampAllowedWrongAttempts(value, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(10, Math.floor(n)));
}

/**
 * Compte une faute SANS verrouiller (tolerance pas encore epuisee).
 * `locked_until` reçoit la sentinelle 1970 : la ligne existe pour porter le compteur,
 * `buildCooldownState` la lit comme non verrouillante, et `readWrongAttempts` ne la
 * confond pas avec un vrai verrou expiré. ON DUPLICATE KEY met aussi à jour
 * `locked_until` : après l'échéance d'un vrai verrou, la ligne redevient un comptage
 * plutôt que de rester une date réelle échue (qui remettrait le compteur à zéro).
 */
async function touchWrongAttempts(
  db,
  { product, userId, reader, resourceType, resourceRef, questionCode, attempts, keyCode = '' },
) {
  const { table, learner } = cooldownStore(product);
  if (!learner.isKnown({ userId, reader })) return;
  await db.execute(
    `INSERT INTO ${table}
      (${learner.insertColumns}, resource_type, resource_ref, question_code,
       locked_until, wrong_question_code, wrong_attempts)
     VALUES (${learner.insertPlaceholders}, ?, ?, ?, ${COUNTING_LOCK_UNTIL_SQL}, ?, ?)
     ON DUPLICATE KEY UPDATE
       locked_until = VALUES(locked_until),
       wrong_question_code = VALUES(wrong_question_code),
       wrong_attempts = VALUES(wrong_attempts),
       updated_at = NOW()`,
    [
      ...learner.values({ userId, reader }),
      resourceType,
      resourceRef,
      keyCode,
      questionCode,
      attempts,
    ],
  );
}

/**
 * Pose (ou repousse) le verrou : locked_until = maintenant + retryHours heures (ou `retrySeconds`
 * secondes, G&L), calculé en
 * UTC côté Node (P10) et non par `NOW()` de la base.
 */
async function registerResourceCooldown(
  db,
  {
    product,
    userId = null,
    reader = null,
    resourceType,
    resourceRef,
    questionCode = null,
    retryHours,
    retrySeconds = null,
    wrongAttempts = 1,
    keyCode = '',
    nowMs = Date.now(),
  },
) {
  const hours = clampCooldownHours(retryHours, 0);
  if (!db || hours <= 0 || !resourceType || !resourceRef) return null;

  const { table, learner } = cooldownStore(product);
  if (!learner.isKnown({ userId, reader })) return null;
  const lockedUntil = lockedUntilFromNow(hours, nowMs, retrySeconds);
  await db.execute(
    `INSERT INTO ${table}
      (${learner.insertColumns}, resource_type, resource_ref, question_code,
       locked_until, wrong_question_code, wrong_attempts)
     VALUES (${learner.insertPlaceholders}, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       locked_until = VALUES(locked_until),
       wrong_question_code = VALUES(wrong_question_code),
       wrong_attempts = VALUES(wrong_attempts),
       updated_at = NOW()`,
    [
      ...learner.values({ userId, reader }),
      resourceType,
      resourceRef,
      keyCode,
      lockedUntil,
      questionCode,
      wrongAttempts,
    ],
  );
  return getResourceCooldownState(db, {
    product,
    userId,
    reader,
    resourceType,
    resourceRef,
    retryHours: hours,
    retrySeconds,
    // Portee « question seule » : la ligne posee porte le code ; sans lui, l'etat relu ne
    // verrait que la portee ressource et dirait « pas verrouille » juste apres l'avoir ete.
    questionCode: keyCode || null,
  });
}

/**
 * Point d'entree des routes de reponse QCM : sur une MAUVAISE reponse a une question
 * liee a la ressource en cours de validation, pose le verrou. No-op si delai (heures) <= 0,
 * si la reponse est correcte, ou si le code n'est pas un lien bloquant approuve.
 * Best-effort : ne jette jamais (ne doit pas casser la reponse QCM).
 * @returns {Promise<object|null>} etat du verrou pose, ou null.
 */
async function maybeRegisterCooldownOnWrong(
  db,
  {
    product,
    userId = null,
    reader = null,
    resourceType,
    resourceRef,
    questionCode,
    isCorrect,
    retryHours,
    retrySeconds = null,
    allowedWrongAttempts = 0,
    cooldownScope = 'resource',
  } = {},
) {
  try {
    const hours = clampCooldownHours(retryHours, 0);
    if (hours <= 0 || isCorrect || !resourceType || !resourceRef || !questionCode) return null;
    if (!(await isApprovedGatingLink(db, product, resourceType, resourceRef, questionCode))) {
      return null;
    }

    const tolerance = clampAllowedWrongAttempts(allowedWrongAttempts);
    // Portee du verrou : ressource entiere ('') ou question seule.
    const keyCode = cooldownKeyQuestionCode({ cooldownScope }, questionCode);
    const previous = await readWrongAttempts(db, {
      product,
      userId,
      reader,
      resourceType,
      resourceRef,
      keyCode,
    });
    const attempts = previous + 1;

    // Sous la tolerance : la faute est comptee, la ressource reste ouverte. On
    // renvoie tout de meme l'etat pour que l'eleve sache combien d'essais restent.
    if (attempts <= tolerance) {
      await touchWrongAttempts(db, {
        product,
        userId,
        reader,
        resourceType,
        resourceRef,
        questionCode,
        attempts,
        keyCode,
      });
      return {
        locked: false,
        locked_until: null,
        ...durationFields(hours, 0, retrySeconds),
        wrong_attempts: attempts,
        allowed_wrong_attempts: tolerance,
        attempts_left: Math.max(0, tolerance - attempts),
        scope: keyCode ? 'question' : 'resource',
      };
    }

    const state = await registerResourceCooldown(db, {
      product,
      userId,
      reader,
      resourceType,
      resourceRef,
      questionCode,
      retryHours: hours,
      retrySeconds,
      wrongAttempts: attempts,
      keyCode,
    });
    if (state) {
      state.allowed_wrong_attempts = tolerance;
      state.attempts_left = 0;
      state.scope = keyCode ? 'question' : 'resource';
      state.locked_question_code = keyCode || null;
    }
    return state;
  } catch (_err) {
    return null; // defensif : ne jamais casser la reponse QCM
  }
}

module.exports = {
  MS_PER_DAY,
  MS_PER_HOUR,
  COUNTING_LOCK_UNTIL,
  clampCooldownHours,
  durationFields,
  toUtcSqlDateTime,
  lockedUntilFromNow,
  parseLockedUntilMs,
  isCountingOnlyLockedUntil,
  cooldownKeyQuestionCode,
  clampCooldownDays,
  clampAllowedWrongAttempts,
  readWrongAttempts,
  touchWrongAttempts,
  buildCooldownState,
  remainingCooldownDays,
  getResourceCooldownState,
  resourceCooldownStateFromRow,
  groupCooldownRows,
  loadCooldownRowsForRef,
  loadResourceCooldownRows,
  buildResourceCooldownView,
  isApprovedGatingLink,
  registerResourceCooldown,
  maybeRegisterCooldownOnWrong,
  loadLastMissedQuestionCode,
};
