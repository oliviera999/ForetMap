'use strict';

/**
 * « Composer des équipes » d'un groupe ForetMap (`POST /api/groups/:id/teams/compose`).
 * Aucune écriture : les équipes proposées ne sont pas enregistrées.
 *
 * Le tirage est celui du moteur partagé avec Gnomes & Licornes
 * (`lib/shared/teamCompositionCore.js`) ; ce module en est l'adaptateur ForetMap : comptes à
 * identifiant texte, prénoms suivis de l'initiale, équilibre facultatif sur la participation.
 *
 * Les chiffres de participation ne servent qu'au calcul : ils ne figurent ni dans la réponse,
 * ni dans les journaux, et rien n'y indique quelle équipe en a le plus.
 */

const crypto = require('node:crypto');
const {
  listScopedStudents,
  fetchAssignmentStatusCountsByStudent,
} = require('./stats/statsReadModel');
const {
  createSeededRng,
  seedFromLabel,
  generateSeedLabel,
  computeComposition,
} = require('./shared/teamCompositionCore');

const MIN_TEAM_COUNT = 2;
const MAX_STUDENTS = 200;
/** Paires « ensemble » (et autant de « séparés ») par demande. */
const MAX_PAIRS = 100;

/** `size` : effectifs seuls ; `participation` : effectifs, puis tâches validées. */
const BALANCES = Object.freeze(['size', 'participation']);
const BALANCE_WEIGHTS = Object.freeze({
  size: Object.freeze({ size: 1 }),
  participation: Object.freeze({ size: 1, inter: 1 }),
});

/**
 * Tirages essayés tant qu'une demande « ensemble » / « séparés » n'est pas tenue : la recherche
 * locale peut rester bloquée là où un autre départ aboutit. Graines dérivées de celle du
 * tirage : le résultat reste reproductible.
 */
const MAX_ATTEMPTS = 8;

/** Demande que la classe du jour ne permet pas (→ 400, message affichable). */
class GroupTeamsError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GroupTeamsError';
    this.status = 400;
  }
}

function collapseSpaces(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Prénom et nom affichables ; sans prénom, le pseudo tient lieu de prénom. */
function nameParts(student) {
  const first = collapseSpaces(student.first_name);
  if (first) return { first, last: collapseSpaces(student.last_name) };
  return { first: collapseSpaces(student.pseudo) || 'Élève', last: '' };
}

/**
 * « Prénom N. » pour chaque élève. Deux élèves qui porteraient le même libellé reçoivent
 * autant de lettres du nom qu'il en faut (« Lina Be. » / « Lina Bo. »), et un numéro si leurs
 * noms sont identiques.
 * @param {Array<{ id: string, first_name?: string, last_name?: string, pseudo?: string }>} students
 * @returns {Map<string, string>} identifiant → libellé
 */
function buildShortLabels(students) {
  const label = ({ first, last }, letters) => {
    if (!last) return first;
    if (letters >= last.length) return `${first} ${last}`;
    const initial = last[0].toLocaleUpperCase('fr-FR');
    return `${first} ${initial}${last.slice(1, letters).trimEnd().toLocaleLowerCase('fr-FR')}.`;
  };
  const key = (text) => text.toLocaleLowerCase('fr-FR');
  const out = new Map();
  let open = students.map((s) => ({ id: String(s.id), parts: nameParts(s) }));
  for (let letters = 1; open.length; letters += 1) {
    const byLabel = new Map();
    for (const row of open) {
      const k = key(label(row.parts, letters));
      if (!byLabel.has(k)) byLabel.set(k, []);
      byLabel.get(k).push(row);
    }
    open = [];
    for (const rows of byLabel.values()) {
      if (rows.length === 1) {
        out.set(rows[0].id, label(rows[0].parts, letters));
      } else if (rows.every((r) => letters >= r.parts.last.length)) {
        rows.forEach((r, i) => out.set(r.id, `${label(r.parts, letters)} (${i + 1})`));
      } else {
        open.push(...rows);
      }
    }
  }
  return out;
}

/** Nombre d'équipes demandé, ou déduit d'une taille maximale (`⌈n / taille⌉`). */
function resolveTeamCount({ teamCount, teamSize, studentCount }) {
  const count = teamCount ?? Math.ceil(studentCount / teamSize);
  if (count < MIN_TEAM_COUNT) {
    throw new GroupTeamsError(
      'Cette taille ne donne qu’une seule équipe : choisissez une taille plus petite.',
    );
  }
  if (count > studentCount) {
    throw new GroupTeamsError(
      `Pas assez d’élèves présents (${studentCount}) pour former ${count} équipes.`,
    );
  }
  return count;
}

/**
 * Participation ramenée à un rang entre 0 et 1 (ex æquo au même rang) : un élève très actif ne
 * pèse pas plus que « le premier de la liste ».
 * @param {number[]} values tâches validées, dans l'ordre du vivier
 */
function participationProfiles(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const span = Math.max(1, values.length - 1);
  return new Map(
    values.map((value, i) => {
      const firstRank = sorted.indexOf(value);
      const lastRank = sorted.lastIndexOf(value);
      return [i, { composite: (firstRank + lastRank) / 2 / span }];
    }),
  );
}

/**
 * Compose les équipes. Pur : aucun accès base.
 *
 * @param {object} params
 * @param {Array<{ id: string, first_name?: string, last_name?: string, pseudo?: string }>} params.students
 *   élèves actifs du groupe
 * @param {number|null} [params.teamCount]
 * @param {number|null} [params.teamSize] taille maximale d'une équipe (si `teamCount` est absent)
 * @param {string[]} [params.absentIds] élèves absents (un identifiant étranger au groupe est ignoré)
 * @param {Array<[string, string]>} [params.together]
 * @param {Array<[string, string]>} [params.apart]
 * @param {Map<string, number>|null} [params.participation] tâches validées par élève
 * @param {string|null} [params.seed] graine : même demande et même graine, mêmes équipes
 */
function composeGroupTeams({
  students,
  teamCount = null,
  teamSize = null,
  absentIds = [],
  together = [],
  apart = [],
  participation = null,
  seed = null,
}) {
  const absent = new Set(absentIds.map(String));
  // Ordre stable (identifiant) : le tirage ne dépend que de la graine, pas de l'ordre SQL.
  const all = [...students].sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1));
  const present = all.filter((s) => !absent.has(String(s.id)));
  if (present.length < MIN_TEAM_COUNT) {
    throw new GroupTeamsError('Il faut au moins deux élèves présents pour former des équipes.');
  }
  if (present.length > MAX_STUDENTS) {
    throw new GroupTeamsError(
      `Trop d’élèves (${present.length}) : ${MAX_STUDENTS} au plus, choisissez un sous-groupe.`,
    );
  }
  const count = resolveTeamCount({ teamCount, teamSize, studentCount: present.length });

  // Le moteur travaille sur des nombres : rang de l'élève dans le vivier du jour.
  const known = new Set(all.map((s) => String(s.id)));
  const indexById = new Map(present.map((s, i) => [String(s.id), i]));
  const toIndexes = (pairs) => {
    const out = [];
    for (const [a, b] of pairs) {
      if (!known.has(String(a)) || !known.has(String(b))) {
        throw new GroupTeamsError(
          '« Ensemble » / « séparés » : un des élèves choisis n’est pas dans ce groupe.',
        );
      }
      // Un absent ne contraint personne.
      if (indexById.has(String(a)) && indexById.has(String(b))) {
        out.push([indexById.get(String(a)), indexById.get(String(b))]);
      }
    }
    return out;
  };
  const locks = { together: toIndexes(together), apart: toIndexes(apart) };
  const hasLocks = locks.together.length + locks.apart.length > 0;

  const seedLabel = seed || generateSeedLabel(createSeededRng(crypto.randomInt(2 ** 32)));
  const request = {
    players: present.map((_, playerId) => ({ playerId })),
    teamCount: count,
    weights: participation ? BALANCE_WEIGHTS.participation : BALANCE_WEIGHTS.size,
    profiles: participation
      ? participationProfiles(present.map((s) => Number(participation.get(String(s.id))) || 0))
      : null,
    locks: hasLocks ? locks : null,
  };
  let best = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const rng = createSeededRng(seedFromLabel(attempt ? `${seedLabel}#${attempt}` : seedLabel));
    const draw = computeComposition({ ...request, rng });
    const unmet = draw.raw.lockViolations + draw.raw.size;
    if (!best || unmet < best.unmet) best = { slots: draw.slots, unmet };
    if (unmet === 0) break;
  }

  const labels = buildShortLabels(all);
  const teamOf = new Map();
  best.slots.forEach((slot, t) => slot.forEach((i) => teamOf.set(i, t)));
  const warningsFor = (code, pairs, isUnmet) =>
    pairs
      .filter(([a, b]) => isUnmet(teamOf.get(a), teamOf.get(b)))
      .map(([a, b]) => ({
        code,
        labels: [a, b].map((i) => labels.get(String(present[i].id))),
      }));

  return {
    seed: seedLabel,
    student_count: present.length,
    // Membres par ordre alphabétique : l'ordre ne dit rien d'autre.
    teams: best.slots.map((slot, i) => ({
      name: `Équipe ${i + 1}`,
      members: slot
        .map((index) => ({
          user_id: String(present[index].id),
          label: labels.get(String(present[index].id)),
        }))
        .sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    })),
    warnings: [
      ...warningsFor('together', locks.together, (a, b) => a !== b),
      ...warningsFor('apart', locks.apart, (a, b) => a === b),
    ],
  };
}

/**
 * Élèves du périmètre, participation si elle est demandée, puis composition.
 * @param {{ studentIds: string[] }} scope `getScopedStudentIds(auth, { groupId })`
 * @param {object} options demande normalisée de la route
 */
async function buildGroupTeams(scope, { balance = 'size', ...options }) {
  const bounded = { all: false, studentIds: scope.studentIds };
  const students = await listScopedStudents(bounded, 'dashboard');
  const counts =
    balance === 'participation' ? await fetchAssignmentStatusCountsByStudent(bounded) : null;
  return composeGroupTeams({
    ...options,
    students,
    participation: counts && new Map([...counts].map(([id, agg]) => [id, agg.done])),
  });
}

module.exports = {
  BALANCES,
  MIN_TEAM_COUNT,
  MAX_STUDENTS,
  MAX_PAIRS,
  GroupTeamsError,
  buildShortLabels,
  composeGroupTeams,
  buildGroupTeams,
};
