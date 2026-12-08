'use strict';

/**
 * Import de joueurs Gnomes & Licornes depuis des lignes CSV/XLSX déjà parsées.
 *
 * Extrait de `routes/gl/admin.js` (POST /players/import). Depuis l'unification des identités
 * (migration 211, `docs/AUDIT_COMPTES_2026-09.md`) :
 *
 *  - le mot de passe et l'e-mail vivent sur le compte `users` créé ou RAPPROCHÉ par le pont
 *    (`upsertForetmapUserForGlPlayer` : même e-mail, ou même pseudo + prénom/nom) — importer
 *    dans le jeu un élève déjà inscrit à ForetMap ne crée plus de compte en doublon ;
 *  - les mots de passe générés sont RESTITUÉS dans le rapport (`credentials`), une seule fois :
 *    sans cela, un fichier sans colonne « Mot de passe » produisait des comptes inutilisables ;
 *  - les hachages bcrypt sont calculés en parallèle borné avant les insertions (E2).
 *
 * L'unicité pseudo (`gl_players`) et e-mail (`users`) est vérifiée par `WHERE … IN (…)` sur les
 * valeurs du fichier, jamais en chargeant toute la table.
 */

const { getPasswordMinLength } = require('../passwordReset');
const bcrypt = require('bcryptjs');
const logger = require('../logger');
const { queryAll, execute } = require('../../database');
const {
  PSEUDO_RE,
  buildPlayerImportPayload,
  validatePlayerImportPayload,
} = require('../glPlayersImport');
const { PSEUDO_INVALID_MSG } = require('../shared/pseudo');
const { getDefaultVitalityFromSettings } = require('../glVitality');
const { getGameplaySettings } = require('../glSettings');
const {
  upsertForetmapUserForGlPlayer,
  findReusableStudentUserForGlPlayer,
} = require('../glGroupBridge');
const { isGlPseudoOtherAccountIdentifier } = require('../glPlayerIdentity');
const { buildGeneratedPassword, PLAYER_EMAIL_RE } = require('./adminRouteHelpers');
const { mapWithConcurrency } = require('../shared/mapWithConcurrency');

const BCRYPT_CONCURRENCY = 4;

function normalizeLower(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

/** Pseudos déjà pris parmi les pseudos candidats (minuscules) du fichier importé. */
async function loadKnownPseudos(candidates) {
  if (candidates.length === 0) return new Set();
  const rows = await queryAll(
    `SELECT pseudo FROM gl_players WHERE LOWER(TRIM(pseudo)) IN (${candidates.map(() => '?').join(', ')})`,
    candidates,
  );
  return new Set(rows.map((row) => normalizeLower(row.pseudo)));
}

/**
 * Pseudos candidats (minuscules) égaux au pseudo ou à l'e-mail d'un compte `users` (A6 (b)) :
 * présélection en une requête ; chaque ligne touchée est ensuite revue avec le compte que le
 * pont rapprocherait (`isGlPseudoOtherAccountIdentifier`).
 */
async function loadPseudosMatchingAccounts(candidates) {
  if (candidates.length === 0) return new Set();
  const placeholders = candidates.map(() => '?').join(', ');
  const rows = await queryAll(
    `SELECT LOWER(TRIM(pseudo)) AS pseudo_key, LOWER(TRIM(email)) AS email_key
       FROM users
      WHERE LOWER(TRIM(pseudo)) IN (${placeholders}) OR LOWER(TRIM(email)) IN (${placeholders})`,
    [...candidates, ...candidates],
  );
  const hits = new Set();
  for (const row of rows) {
    if (row.pseudo_key) hits.add(row.pseudo_key);
    if (row.email_key) hits.add(row.email_key);
  }
  return hits;
}

/**
 * E-mails candidats déjà portés par un compte `users` qui ne peut PAS être rapproché : un
 * compte non-élève, ou un élève déjà lié à un autre joueur. Un élève ForetMap libre portant
 * cet e-mail sera au contraire réutilisé par le pont (rapprochement), donc n'est pas une erreur.
 */
async function loadBlockedEmails(candidates) {
  if (candidates.length === 0) return new Set();
  const placeholders = candidates.map(() => '?').join(', ');
  const rows = await queryAll(
    `SELECT u.email
       FROM users u
       LEFT JOIN gl_players p ON p.linked_foretmap_user_id = u.id
      WHERE u.email IS NOT NULL
        AND LOWER(TRIM(u.email)) IN (${placeholders})
        AND (u.user_type <> 'student' OR p.id IS NOT NULL)`,
    candidates,
  );
  return new Set(rows.map((row) => normalizeLower(row.email)));
}

/**
 * Résout chaque nom de classe du fichier (minuscules) en une classe cible unique (A12, audit
 * G&L du 30/11). Les noms ne sont pas uniques en base : une classe de l'an dernier désactivée,
 * la classe de démonstration ou deux classes actives peuvent porter le même nom. Seules les
 * classes actives hors démonstration sont candidates ; zéro ou plusieurs candidates → erreur
 * de ligne explicite, jamais un choix silencieux.
 *
 * @returns {Promise<Map<string, {classId: number, name: string} | {error: string}>>}
 */
async function resolveImportClasses(candidates) {
  const resolved = new Map();
  if (candidates.length === 0) return resolved;
  const rows = await queryAll(
    `SELECT id, name, is_active, is_demo
       FROM gl_classes
      WHERE LOWER(TRIM(name)) IN (${candidates.map(() => '?').join(', ')})
      ORDER BY id`,
    candidates,
  );
  const byName = new Map();
  for (const row of rows) {
    const key = normalizeLower(row.name);
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(row);
  }
  for (const key of candidates) {
    const homonyms = byName.get(key) || [];
    const eligible = homonyms.filter((row) => Number(row.is_active) && !Number(row.is_demo));
    if (homonyms.length === 0) {
      resolved.set(key, { error: 'Classe introuvable' });
    } else if (eligible.length === 0) {
      resolved.set(key, { error: 'Classe désactivée ou de démonstration' });
    } else if (eligible.length > 1) {
      resolved.set(key, { error: `Nom de classe ambigu (${eligible.length} classes actives)` });
    } else {
      resolved.set(key, { classId: Number(eligible[0].id), name: eligible[0].name });
    }
  }
  return resolved;
}

/**
 * Valide puis (hors dryRun) crée les joueurs GL décrits par les lignes importées.
 *
 * @param {Array<object>} parsedRows — lignes brutes issues de `resolveImportRows`
 *   (déjà bornées par MAX_IMPORT_ROWS côté route).
 * @param {{ dryRun?: boolean }} options
 * @returns {Promise<{totals: {received: number, valid: number, skipped_invalid: number, created: number, reused_existing: number}, errors: Array, credentials: Array, classes: Array}>}
 *   `classes` : `{ name, classId, className }` pour chaque nom de classe du fichier retenu par au
 *   moins une ligne valide (`name` tel qu'écrit dans le fichier, `className` le nom en base).
 *   `credentials` : identifiants des comptes créés (mot de passe en clair, généré ou fourni),
 *   à distribuer aux élèves — jamais renvoyé ailleurs.
 */
async function importPlayersFromRows(parsedRows, { dryRun = false } = {}) {
  const payloads = parsedRows.map((row) => buildPlayerImportPayload(row));
  const classCandidates = [
    ...new Set(payloads.filter((p) => p.className).map((p) => normalizeLower(p.className))),
  ];
  const classByName = await resolveImportClasses(classCandidates);
  // Classes effectivement retenues, restituées dans le rapport (simulation comprise) : le
  // prof voit avant d'importer dans quelle classe iront les élèves.
  const retainedClasses = new Map();
  const pseudoCandidates = [
    ...new Set(payloads.filter((p) => p.pseudo).map((p) => p.pseudo.toLowerCase())),
  ];
  const emailCandidates = [
    ...new Set(payloads.filter((p) => p.email).map((p) => p.email.toLowerCase())),
  ];
  const knownPseudos = await loadKnownPseudos(pseudoCandidates);
  const pseudosMatchingAccounts = await loadPseudosMatchingAccounts(pseudoCandidates);
  const blockedEmails = await loadBlockedEmails(emailCandidates);
  const seenEmails = new Set();

  const errors = [];
  const validRows = [];
  // Plancher réglable (`security.password_min_length`), le même que ForetMap (CDG-47).
  const passwordMinLength = await getPasswordMinLength();
  for (let i = 0; i < payloads.length; i += 1) {
    const rowNumber = i + 2;
    const payload = payloads[i];
    const rowErrors = validatePlayerImportPayload(payload, rowNumber, { passwordMinLength });
    const normalizedPseudo = payload.pseudo ? payload.pseudo.toLowerCase() : null;
    const normalizedClass = payload.className ? normalizeLower(payload.className) : null;

    if (normalizedPseudo && !PSEUDO_RE.test(normalizedPseudo)) {
      rowErrors.push({
        row: rowNumber,
        field: 'pseudo',
        error: PSEUDO_INVALID_MSG,
      });
    }
    if (normalizedPseudo && knownPseudos.has(normalizedPseudo)) {
      rowErrors.push({ row: rowNumber, field: 'pseudo', error: 'Pseudo déjà utilisé' });
    }
    const normalizedEmail = payload.email ? payload.email.toLowerCase() : null;
    if (normalizedEmail && !PLAYER_EMAIL_RE.test(normalizedEmail)) {
      rowErrors.push({ row: rowNumber, field: 'email', error: 'Email invalide' });
    }
    if (
      normalizedEmail &&
      (blockedEmails.has(normalizedEmail) || seenEmails.has(normalizedEmail))
    ) {
      rowErrors.push({ row: rowNumber, field: 'email', error: 'Email déjà utilisé' });
    }
    const classTarget = normalizedClass ? classByName.get(normalizedClass) : null;
    const classId = classTarget?.classId || null;
    if (!classId) {
      rowErrors.push({
        row: rowNumber,
        field: 'className',
        error: classTarget?.error || 'Classe introuvable',
      });
    }
    // A6 (b) : pseudo de jeu égal au pseudo ou à l'e-mail d'un autre compte → refusé, sauf le
    // compte que le pont rapprocherait pour cette ligne (même e-mail, ou pseudo + prénom/nom).
    if (!rowErrors.length && normalizedPseudo && pseudosMatchingAccounts.has(normalizedPseudo)) {
      const reusable = await findReusableStudentUserForGlPlayer({
        classId,
        email: normalizedEmail,
        pseudo: normalizedPseudo,
        firstName: payload.firstName,
        lastName: payload.lastName,
      });
      if (
        await isGlPseudoOtherAccountIdentifier(normalizedPseudo, {
          reusableUserId: reusable?.id || null,
        })
      ) {
        rowErrors.push({ row: rowNumber, field: 'pseudo', error: 'Pseudo déjà utilisé' });
      }
    }
    if (rowErrors.length) {
      errors.push(...rowErrors);
      continue;
    }
    knownPseudos.add(normalizedPseudo);
    if (normalizedEmail) seenEmails.add(normalizedEmail);
    if (!retainedClasses.has(normalizedClass)) {
      retainedClasses.set(normalizedClass, {
        name: payload.className,
        classId,
        className: classTarget.name,
      });
    }
    validRows.push({
      rowNumber,
      firstName: payload.firstName,
      lastName: payload.lastName,
      pseudo: normalizedPseudo,
      email: normalizedEmail,
      classId,
      className: payload.className,
      password: payload.password || null,
    });
  }

  let created = 0;
  let reusedExisting = 0;
  const credentials = [];
  if (!dryRun && validRows.length > 0) {
    const gameplayDefaults = getDefaultVitalityFromSettings(await getGameplaySettings());
    // Hachages en amont, en parallèle borné : le coût bcrypt domine l'import.
    const hashed = await mapWithConcurrency(validRows, BCRYPT_CONCURRENCY, async (row) => {
      const generated = !row.password;
      const effectivePassword = row.password || buildGeneratedPassword();
      return {
        ...row,
        effectivePassword,
        generated,
        passwordHash: await bcrypt.hash(effectivePassword, 10),
      };
    });
    for (const row of hashed) {
      try {
        const foretmapLink = await upsertForetmapUserForGlPlayer({
          classId: row.classId,
          firstName: row.firstName,
          lastName: row.lastName,
          pseudo: row.pseudo,
          email: row.email,
          passwordHash: row.passwordHash,
          passwordMustReset: row.generated,
        });
        if (!foretmapLink.ok) {
          errors.push({
            row: row.rowNumber,
            field: 'pseudo',
            error: foretmapLink.error || 'Liaison ForetMap impossible',
          });
          continue;
        }
        try {
          await execute(
            `INSERT INTO gl_players
            (class_id, team_id, first_name, last_name, pseudo,
             linked_foretmap_user_id, is_active, health_points, power_points, created_at, updated_at)
           VALUES (?, NULL, ?, ?, ?, ?, 1, ?, ?, NOW(), NOW())`,
            [
              row.classId,
              row.firstName,
              row.lastName,
              row.pseudo,
              foretmapLink.user.id,
              gameplayDefaults.health,
              gameplayDefaults.power,
            ],
          );
        } catch (insertErr) {
          // Pas de miroir `users` orphelin si le profil de jeu n'a pas pu être créé (CDG-34).
          if (foretmapLink.created) {
            await execute("DELETE FROM users WHERE id = ? AND auth_provider = 'gl_bridge'", [
              foretmapLink.user.id,
            ]);
          }
          throw insertErr;
        }
        created += 1;
        if (foretmapLink.reusedExisting) reusedExisting += 1;
        credentials.push({
          row: row.rowNumber,
          pseudo: row.pseudo,
          firstName: row.firstName,
          lastName: row.lastName,
          className: row.className,
          classId: row.classId,
          // Compte ForetMap existant rapproché : son mot de passe est conservé, celui du
          // fichier (ou généré) n'a PAS été appliqué — l'élève garde ses identifiants.
          password: foretmapLink.reusedExisting ? null : row.effectivePassword,
          generated: foretmapLink.reusedExisting ? false : row.generated,
          reusedExisting: !!foretmapLink.reusedExisting,
          emailConflict: !!foretmapLink.emailConflict,
        });
      } catch (err) {
        const code = String(err?.code || '');
        if (code === 'ER_DUP_ENTRY') {
          errors.push({
            row: row.rowNumber,
            field: 'pseudo',
            error: 'Pseudo déjà utilisé',
          });
          continue;
        }
        // Toute autre erreur reste une erreur de LIGNE : relancer ici perdait le rapport des
        // joueurs déjà créés (mots de passe générés compris). Journal sans donnée nominative.
        logger.error(
          { err: { code: code || null, errno: err?.errno ?? null }, row: row.rowNumber },
          'gl.players.import : ligne non créée',
        );
        errors.push({
          row: row.rowNumber,
          field: 'row',
          error: 'Création impossible pour cette ligne (erreur serveur)',
        });
      }
    }
  }

  return {
    totals: {
      received: parsedRows.length,
      valid: validRows.length,
      skipped_invalid: errors.length > 0 ? parsedRows.length - validRows.length : 0,
      created,
      reused_existing: reusedExisting,
    },
    errors,
    credentials,
    classes: [...retainedClasses.values()],
  };
}

module.exports = { importPlayersFromRows };
