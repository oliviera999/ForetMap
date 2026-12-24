/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glRolesDuJourCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Les rôles du jour (« Tenir à deux », chantier G&L « projection », lot `roles-1`, `DEC-159`) :
 * la distribution des cinq rôles de l'équipe au début de la séance, calculée par l'application.
 * Noyau partagé serveur / client (miroir CJS `lib/shared/glRolesDuJourCore.js`, régénéré par
 * `npm run sync:shared-cores`).
 *
 * Les rôles restent **conseillés, jamais bloquants** (règles v4.1, § 2, M10) : le serveur garde la
 * distribution pour la montrer, il ne la lit jamais pour accorder ou refuser un geste
 * (`glTenirPermissionsCore` n'en sait rien).
 *
 * La rotation : membres présents de l'équipe triés par un ordre stable (identifiant de l'élève),
 * séance `k` du chapitre (tour 1 → `k = 0`) ; le membre `i` prend le rôle `(i + k) mod 5`. À
 * quatre présents ou moins, pas d'Opératrice ou d'Opérateur distinct : l'Assistante ou
 * l'Assistant le cumule (règle existante, `roleDuGeste`), la rotation tourne sur quatre rôles.
 * Moins de quatre : les rôles restants vont, dans l'ordre, à qui en a le moins (un élève peut en
 * porter deux). Une partie « Tenir à deux » couvre un seul chapitre (le chapitre ne change plus
 * une fois la partie démarrée) : un nouveau chapitre, équipes rebrassées, repart de `k = 0`.
 *
 * Fonctions PURES, sans base ni réseau.
 */

/** Les cinq rôles, dans l'ordre de la rotation. */
const ROLES_DU_JOUR = Object.freeze([
  'gestionnaire',
  'eclaireur',
  'operateur',
  'secretaire',
  'assistant',
]);

/** Nom de chaque rôle, en formes doubles (mêmes noms que `ROLES_TENIR`). */
const NOMS_DES_ROLES = Object.freeze({
  gestionnaire: 'Gestionnaire',
  eclaireur: 'Éclaireuse ou Éclaireur',
  operateur: 'Opératrice ou Opérateur',
  secretaire: 'Secrétaire',
  assistant: 'Assistante ou Assistant',
});

/** Rôle de chaque geste du tour (la sonde revient à qui vient de répondre). */
const ROLE_DU_GESTE = Object.freeze({
  lancer: 'gestionnaire',
  fouiller: 'eclaireur',
  repondre: 'operateur',
  sonder: 'operateur',
  lire: 'secretaire',
  jeter: 'assistant',
  marche: 'gestionnaire',
});

const estRole = (role) => ROLES_DU_JOUR.includes(String(role || ''));

/** Les rôles à distribuer pour `n` présents : les cinq, ou quatre sans l'Opératrice ou l'Opérateur. */
function rolesADistribuer(n) {
  const effectif = Math.max(0, Math.trunc(Number(n) || 0));
  if (effectif <= 0) return [];
  return effectif >= 5 ? [...ROLES_DU_JOUR] : ROLES_DU_JOUR.filter((r) => r !== 'operateur');
}

/** Séance du chapitre (`k`, à partir de 0) pour un numéro de tour de la partie (1 → 0). */
function seanceDuChapitre(roundNumber) {
  const n = Math.trunc(Number(roundNumber) || 0);
  return n > 1 ? n - 1 : 0;
}

/**
 * La distribution d'une équipe à la séance `k` : une ligne par rôle porté, `{ playerId, role }`,
 * dans l'ordre des rôles. Les identifiants sont triés (ordre stable) ; doublons et valeurs
 * invalides sont écartés. Plus de cinq présents : la rotation sur cinq donne le même rôle à deux
 * élèves (ils le partagent).
 *
 * @param {Array<number|string>} presents identifiants des membres présents
 * @param {number} k séance du chapitre (`seanceDuChapitre`)
 * @returns {Array<{ playerId: number, role: string }>}
 */
function distribuerRoles(presents, k = 0) {
  const ids = [
    ...new Set(
      (Array.isArray(presents) ? presents : [])
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  ].sort((a, b) => a - b);
  const n = ids.length;
  const roles = rolesADistribuer(n);
  if (!n) return [];
  const m = roles.length;
  const decalage = ((Math.trunc(Number(k) || 0) % m) + m) % m;
  /** @type {Map<number, string[]>} */
  const parEleve = new Map(ids.map((id) => [id, []]));
  const pris = new Set();
  ids.forEach((id, i) => {
    const role = roles[(i + decalage) % m];
    parEleve.get(id).push(role);
    pris.add(role);
  });
  // Moins de quatre : les rôles restants, dans l'ordre, à qui en a le moins ; à égalité, au
  // premier dans l'ordre de la rotation (le membre `k mod n` d'abord), pour que le cumul tourne.
  const depart = ((Math.trunc(Number(k) || 0) % n) + n) % n;
  const tour = ids.map((_, j) => ids[(depart + j) % n]);
  for (const role of roles) {
    if (pris.has(role)) continue;
    let choisi = tour[0];
    for (const id of tour) {
      if (parEleve.get(id).length < parEleve.get(choisi).length) choisi = id;
    }
    parEleve.get(choisi).push(role);
    pris.add(role);
  }
  const lignes = [];
  for (const role of ROLES_DU_JOUR) {
    for (const id of ids) {
      if (parEleve.get(id).includes(role)) lignes.push({ playerId: id, role });
    }
  }
  return lignes;
}

/**
 * L'échange de deux membres de l'équipe (geste du prof à la console) : chacun prend les rôles de
 * l'autre. `null` si l'un des deux ne porte aucun rôle ou si c'est le même élève.
 *
 * @param {Array<{ playerId: number, role: string }>} lignes
 * @param {number} a
 * @param {number} b
 * @returns {Array<{ playerId: number, role: string }>|null}
 */
function echangerRoles(lignes, a, b) {
  const liste = Array.isArray(lignes) ? lignes : [];
  const x = Number(a);
  const y = Number(b);
  if (!Number.isInteger(x) || !Number.isInteger(y) || x === y) return null;
  const porte = (id) => liste.some((l) => Number(l.playerId) === id);
  if (!porte(x) || !porte(y)) return null;
  return liste.map((l) => {
    const id = Number(l.playerId);
    if (id === x) return { ...l, playerId: y };
    if (id === y) return { ...l, playerId: x };
    return { ...l };
  });
}

/** Nombre d'élèves qui portent un rôle ce jour-là (l'effectif de la distribution). */
function effectifDuJour(lignes) {
  const ids = new Set(
    (Array.isArray(lignes) ? lignes : [])
      .filter((l) => estRole(l?.role))
      .map((l) => Number(l.playerId)),
  );
  return ids.size;
}

/**
 * Le rôle (clé) qu'appelle un geste pour une équipe de `effectif` présents : la sonde et la
 * question de case reviennent à l'Assistante ou l'Assistant à quatre ou moins. `null` pour un
 * geste sans rôle.
 */
function roleCleDuGeste(geste, effectif = 5) {
  const role = ROLE_DU_GESTE[String(geste || '')] || null;
  if (!role) return null;
  const e = Number(effectif);
  if (role === 'operateur' && e > 0 && e <= 4) return 'assistant';
  return role;
}

/**
 * Les prénoms de qui porte un rôle, joints par « et » (deux élèves peuvent partager un rôle au-delà
 * de cinq). Chaque ligne porte son `prenom` (servi par le serveur). `null` si personne.
 *
 * @param {Array<{ role: string, prenom?: string|null }>} lignes
 * @param {string|null} role
 * @returns {string|null}
 */
function prenomsDuRole(lignes, role) {
  if (!estRole(role)) return null;
  const prenoms = (Array.isArray(lignes) ? lignes : [])
    .filter((l) => l?.role === role)
    .map((l) => String(l.prenom || '').trim())
    .filter(Boolean);
  return prenoms.length ? prenoms.join(' et ') : null;
}

/**
 * Les prénoms de qui porte le rôle qu'appelle un geste (la plaque de la carte du moment, la
 * commande pilotée) ; `null` sans rôle du jour.
 */
function prenomsDuGeste(lignes, geste, effectif = 5) {
  return prenomsDuRole(lignes, roleCleDuGeste(geste, effectif));
}

/** Les rôles d'un élève (clés), dans l'ordre des rôles. */
function rolesDeLEleve(lignes, playerId) {
  const id = Number(playerId);
  return ROLES_DU_JOUR.filter((r) =>
    (Array.isArray(lignes) ? lignes : []).some((l) => l?.role === r && Number(l.playerId) === id),
  );
}

/** Les noms de plusieurs rôles, joints par « et » (« Gestionnaire et Secrétaire »). */
function nomsDesRoles(roles) {
  const noms = (Array.isArray(roles) ? roles : []).filter(estRole).map((r) => NOMS_DES_ROLES[r]);
  return noms.join(' et ');
}

/**
 * Les rôles de l'équipe regroupés par élève, dans l'ordre des rôles : `{ playerId, prenom,
 * roles }` (un élève qui en porte deux apparaît une fois, ses deux rôles ensemble).
 */
function rolesParEleve(lignes) {
  const out = [];
  for (const role of ROLES_DU_JOUR) {
    for (const l of Array.isArray(lignes) ? lignes : []) {
      if (l?.role !== role) continue;
      const id = Number(l.playerId);
      let e = out.find((x) => x.playerId === id);
      if (!e) {
        e = { playerId: id, prenom: l.prenom ? String(l.prenom) : null, roles: [] };
        out.push(e);
      }
      e.roles.push(role);
    }
  }
  return out;
}

/**
 * Ce que fait chaque rôle, au « tu » (le compte d'un élève) : une ou deux propositions. Un geste
 * que l'escalier du premier monde ouvre plus tard porte son module.
 */
const GESTES_DES_ROLES = Object.freeze({
  gestionnaire: ['tu lances les dés'],
  eclaireur: ['tu montres où chercher'],
  operateur: ['tu réponds à la question', 'tu sondes'],
  secretaire: ['tu lis les pages', { module: 'tenir', texte: 'tu les fais tenir' }],
  assistant: [{ module: 'sorts', texte: 'tu proposes les sorts' }],
});

/**
 * « Aujourd'hui, tu es Secrétaire : tu lis les pages et tu les fais tenir. » (Mon sac), ou `null`
 * sans rôle. À quatre présents ou moins, l'Assistante ou l'Assistant répond et sonde aussi : la
 * phrase dit les deux gestes. Un geste pas encore ouvert ne s'annonce pas (`DEC-108`) ; s'il n'en
 * reste aucun, le rôle seul : « Aujourd'hui, tu es Assistante ou Assistant. »
 *
 * @param {string[]} roles les rôles de l'élève
 * @param {number} [effectif] élèves de l'équipe qui portent un rôle (`effectifDuJour`)
 * @param {string[]} [fermes] modules de l'escalier pas encore ouverts (`tenir`, `sorts`)
 */
function phraseDuSac(roles, effectif = 5, fermes = []) {
  const noms = nomsDesRoles(roles);
  if (!noms) return null;
  const e = Number(effectif);
  const cumule = roles.includes('assistant') && e > 0 && e <= 4;
  const gestes = ROLES_DU_JOUR.filter((r) => roles.includes(r) || (r === 'operateur' && cumule))
    .flatMap((r) => GESTES_DES_ROLES[r])
    .filter((g) => !g.module || !fermes.includes(g.module))
    .map((g) => g.texte || g);
  if (!gestes.length) return `Aujourd’hui, tu es ${noms}.`;
  const suite =
    gestes.length > 1 ? `${gestes.slice(0, -1).join(', ')} et ${gestes.at(-1)}` : gestes[0];
  return `Aujourd’hui, tu es ${noms}\u00a0: ${suite}.`;
}

module.exports = {
  ROLES_DU_JOUR,
  NOMS_DES_ROLES,
  rolesADistribuer,
  seanceDuChapitre,
  distribuerRoles,
  echangerRoles,
  effectifDuJour,
  roleCleDuGeste,
  prenomsDuRole,
  prenomsDuGeste,
  rolesDeLEleve,
  nomsDesRoles,
  rolesParEleve,
  phraseDuSac,
};
