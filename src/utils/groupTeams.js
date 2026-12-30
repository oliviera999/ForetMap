/**
 * « Composer des équipes » d'un groupe : élèves proposés et texte à copier. Le tirage est fait
 * par le serveur (`lib/groupTeams.js`).
 */

/**
 * Élèves actifs d'un groupe et de ses sous-groupes, chacun une fois, par ordre alphabétique —
 * le même ensemble que celui dans lequel le serveur tire.
 * @param {object[]} groups liste d'administration (`GET /api/groups`)
 * @param {string} groupId
 * @returns {Array<{ id: string, label: string }>}
 */
export function collectGroupStudents(groups = [], groupId) {
  const wanted = new Set([String(groupId)]);
  for (let size = 0; size !== wanted.size;) {
    size = wanted.size;
    for (const g of groups) {
      if (g.parent_group_id && wanted.has(String(g.parent_group_id))) wanted.add(String(g.id));
    }
  }
  const byId = new Map();
  for (const g of groups) {
    if (!wanted.has(String(g.id))) continue;
    for (const m of g.members || []) {
      if (m.user_type !== 'student' || m.is_active === false) continue;
      byId.set(String(m.user_id), { id: String(m.user_id), label: m.user_label });
    }
  }
  return [...byId.values()].sort((a, b) => a.label.localeCompare(b.label, 'fr'));
}

/** Équipes en texte simple, pour un message ou un cahier de textes. */
export function teamsToText(title, teams = []) {
  return [
    title,
    ...teams.map((t) => `${t.name} : ${t.members.map((m) => m.label).join(', ')}`),
  ].join('\n');
}

const WARNING_TEXTS = {
  together: 'n’ont pas pu être mis ensemble',
  apart: 'n’ont pas pu être séparés',
};

/** Phrase d'une demande « ensemble » / « séparés » non tenue. */
export function teamWarningText({ code, labels = [] }) {
  return `${labels.join(' et ')} ${WARNING_TEXTS[code] || ''}`.trim();
}
