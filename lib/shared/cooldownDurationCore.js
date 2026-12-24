/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/utils/cooldownDuration.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

// =====================================================================
// Durées du verrou de re-tentative — 100 % pur, COMMUN aux deux produits.
//
// Le délai se règle en HEURES (défaut 1 h) depuis le lot 2 de l'audit
// docs/AUDIT_VALIDATION_QUIZ_2026-09.md ; il se réglait en jours (défaut 3 j), ce qui
// faisait du verrou une sanction plutôt qu'un temps de relecture. Toutes les phrases
// affichées à l'élève et au professeur passent par `formatHoursLabel` /
// `formatRemainingLabel` : une seule façon d'écrire « 6 h », « 1 j 12 h », « 45 min ».
//
// Source de vérité : ce module ESM. Miroir CJS `lib/shared/cooldownDurationCore.js`, généré
// par `npm run sync:shared-cores` (enchaîné par le build) pour l'API sans dossier `src/`.
// Un test compare encore les deux (tests-ui/shared/cooldownDuration.test.js).
// =====================================================================

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;
/** Borne haute du réglage : 365 jours. */
const MAX_COOLDOWN_HOURS = 365 * 24;

/**
 * Délai de verrou par défaut, en heures — SOURCE UNIQUE.
 *
 * Il valait 3 jours, puis 6 heures, et le nombre était recopié à la main dans une dizaine
 * d'endroits (catalogue des réglages, résolveur de cascade, replis du front, éditeurs).
 * Chaque changement de défaut demandait donc de les retrouver tous : le catalogue, les
 * formulaires et les phrases d'aide pouvaient annoncer trois valeurs différentes. Tout le
 * monde lit désormais cette constante (le serveur via le miroir CJS).
 */
const DEFAULT_RETRY_COOLDOWN_HOURS = 1;

/** Borne le délai en heures (0 = pas de verrou). Valeur illisible → `fallback`. */
function clampCooldownHours(value, fallback = DEFAULT_RETRY_COOLDOWN_HOURS) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(MAX_COOLDOWN_HOURS, Math.floor(n)));
}

/** Heures → millisecondes. */
function hoursToMs(hours) {
  return clampCooldownHours(hours, 0) * MS_PER_HOUR;
}

/** Heures restantes, arrondies au supérieur (0 si rien ne reste). */
function remainingHours(remainingMs) {
  const ms = Number(remainingMs) || 0;
  if (ms <= 0) return 0;
  return Math.ceil(ms / MS_PER_HOUR);
}

/** Jours restants, arrondis au supérieur — conservé pour les clients qui le lisaient. */
function remainingDays(remainingMs) {
  const ms = Number(remainingMs) || 0;
  if (ms <= 0) return 0;
  return Math.ceil(ms / MS_PER_DAY);
}

function plural(n, singular, pluralForm = `${singular}s`) {
  return n > 1 ? pluralForm : singular;
}

/**
 * Libellé d'un DÉLAI réglé (heures entières) : « aucun délai », « 6 h », « 1 jour »,
 * « 2 jours », « 1 j 12 h ».
 */
function formatHoursLabel(hours) {
  const h = clampCooldownHours(hours, 0);
  if (h <= 0) return 'aucun délai';
  if (h < 24) return `${h} h`;
  const days = Math.floor(h / 24);
  const rest = h % 24;
  if (rest === 0) return `${days} ${plural(days, 'jour')}`;
  return `${days} j ${rest} h`;
}

/**
 * Libellé d'un délai réglé **en secondes** (Gnomes & Licornes, `DEC-193`) : « aucun délai »,
 * « 10 min », « 1 h », « 1 h 30 ». ForêtMap règle le sien en heures entières (`formatHoursLabel`).
 */
function formatSecondsLabel(seconds) {
  const s = Math.max(0, Math.trunc(Number(seconds) || 0));
  if (s <= 0) return 'aucun délai';
  const minutes = Math.ceil(s / 60);
  if (minutes < 60) return `${minutes} min`;
  if (minutes % 60 === 0) return formatHoursLabel(minutes / 60);
  if (minutes >= 24 * 60) return formatHoursLabel(Math.ceil(minutes / 60));
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

/**
 * Libellé d'un temps RESTANT (millisecondes) : « 45 min », « 3 h », « 1 j 2 h ».
 * Arrondi au supérieur pour ne jamais promettre une levée plus tôt que la vraie.
 */
function formatRemainingLabel(remainingMs) {
  const ms = Number(remainingMs) || 0;
  if (ms <= 0) return '';
  if (ms < MS_PER_HOUR) return `${Math.max(1, Math.ceil(ms / MS_PER_MINUTE))} min`;
  const hours = remainingHours(ms);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  if (rest === 0) return `${days} ${plural(days, 'jour')}`;
  return `${days} j ${rest} h`;
}

/**
 * Libellé du temps restant d'un bloc `cooldown` renvoyé par le serveur : préfère
 * `remaining_label` (calculé côté serveur), sinon recalcule depuis `remaining_ms`, puis
 * `remaining_hours`, puis l'ancien `remaining_days`.
 */
function cooldownRemainingLabel(cooldown) {
  if (!cooldown) return '';
  if (cooldown.remaining_label) return String(cooldown.remaining_label);
  if (Number(cooldown.remaining_ms) > 0) return formatRemainingLabel(Number(cooldown.remaining_ms));
  if (Number(cooldown.remaining_hours) > 0) {
    return formatRemainingLabel(Number(cooldown.remaining_hours) * MS_PER_HOUR);
  }
  if (Number(cooldown.remaining_days) > 0) {
    return formatRemainingLabel(Number(cooldown.remaining_days) * MS_PER_DAY);
  }
  return '';
}

/**
 * Délai réglé (heures) d'un challenge ou d'un bloc `cooldown` : `retry_cooldown_hours`,
 * `retry_hours`, ou l'ancien `retry_days` × 24.
 */
function cooldownRetryHours(source) {
  if (!source) return 0;
  const direct = source.retry_cooldown_hours ?? source.retry_hours ?? source.retryCooldownHours;
  if (direct != null && Number.isFinite(Number(direct))) return clampCooldownHours(direct, 0);
  const legacyDays = source.retry_cooldown_days ?? source.retry_days ?? source.retryCooldownDays;
  if (legacyDays != null && Number.isFinite(Number(legacyDays))) {
    return clampCooldownHours(Number(legacyDays) * 24, 0);
  }
  // Un challenge porte aussi le délai dans son bloc `cooldown` (serveurs antérieurs au lot 2).
  if (source.cooldown && typeof source.cooldown === 'object') {
    return cooldownRetryHours(source.cooldown);
  }
  return 0;
}

/**
 * Délai réglé en secondes, quand le produit le sert ainsi (champ additif de G&L :
 * `retry_cooldown_seconds` d'un challenge, `retry_seconds` d'un bloc `cooldown`), sinon `null`.
 */
function cooldownRetrySeconds(source) {
  if (!source || typeof source !== 'object') return null;
  const direct = source.retry_cooldown_seconds ?? source.retry_seconds;
  if (direct != null && Number.isFinite(Number(direct))) return Math.max(0, Number(direct));
  if (source.cooldown && typeof source.cooldown === 'object') {
    return cooldownRetrySeconds(source.cooldown);
  }
  return null;
}

/** Libellé du délai réglé : en secondes s'il est servi ainsi, sinon en heures entières. */
function cooldownRetryLabel(source) {
  const seconds = cooldownRetrySeconds(source);
  return seconds != null
    ? formatSecondsLabel(seconds)
    : formatHoursLabel(cooldownRetryHours(source));
}

module.exports = {
  MS_PER_MINUTE,
  MS_PER_HOUR,
  MS_PER_DAY,
  MAX_COOLDOWN_HOURS,
  DEFAULT_RETRY_COOLDOWN_HOURS,
  clampCooldownHours,
  hoursToMs,
  remainingHours,
  remainingDays,
  formatHoursLabel,
  formatSecondsLabel,
  formatRemainingLabel,
  cooldownRemainingLabel,
  cooldownRetryHours,
  cooldownRetrySeconds,
  cooldownRetryLabel,
};
