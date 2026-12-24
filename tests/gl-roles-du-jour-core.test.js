'use strict';

/**
 * Les rôles du jour (chantier G&L « projection », lot `roles-1`, `DEC-159`) : le calcul pur de la
 * distribution (miroir CJS de `src/shared/glRolesDuJourCore.js`).
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('../lib/shared/glRolesDuJourCore');
const { roleDuGeste } = require('../lib/shared/glSortMomentsCore');

const roleDe = (lignes, id) =>
  lignes
    .filter((l) => l.playerId === id)
    .map((l) => l.role)
    .join('+');

test('cinq présents : le membre i prend le rôle (i + k) mod 5, ordre stable par identifiant', () => {
  const ids = [42, 7, 19, 3, 25];
  const k0 = core.distribuerRoles(ids, 0);
  // Ordre stable : 3, 7, 19, 25, 42.
  assert.equal(roleDe(k0, 3), 'gestionnaire');
  assert.equal(roleDe(k0, 7), 'eclaireur');
  assert.equal(roleDe(k0, 19), 'operateur');
  assert.equal(roleDe(k0, 25), 'secretaire');
  assert.equal(roleDe(k0, 42), 'assistant');
  const k1 = core.distribuerRoles(ids, 1);
  assert.equal(roleDe(k1, 3), 'eclaireur');
  assert.equal(roleDe(k1, 42), 'gestionnaire');
  // Sur cinq séances, chacun a porté chaque rôle une fois (rotation équitable).
  for (const id of ids) {
    const vus = new Set();
    for (let k = 0; k < 5; k += 1) vus.add(roleDe(core.distribuerRoles(ids, k), id));
    assert.equal(vus.size, 5);
  }
  // Une ligne par rôle, dans l'ordre des rôles.
  assert.deepEqual(
    k0.map((l) => l.role),
    core.ROLES_DU_JOUR,
  );
});

test("quatre présents : pas d'Opératrice ou d'Opérateur distinct, rotation sur quatre rôles", () => {
  const ids = [1, 2, 3, 4];
  for (let k = 0; k < 8; k += 1) {
    const lignes = core.distribuerRoles(ids, k);
    assert.equal(lignes.length, 4);
    assert.ok(!lignes.some((l) => l.role === 'operateur'));
    assert.equal(new Set(lignes.map((l) => l.playerId)).size, 4);
  }
  // La question de case revient à l'Assistante ou l'Assistant (règle existante).
  assert.equal(core.roleCleDuGeste('repondre', 4), 'assistant');
  assert.equal(core.roleCleDuGeste('sonder', 4), 'assistant');
  assert.equal(core.roleCleDuGeste('repondre', 5), 'operateur');
  assert.equal(core.NOMS_DES_ROLES[core.roleCleDuGeste('repondre', 4)], roleDuGeste('repondre', 4));
  assert.equal(core.NOMS_DES_ROLES[core.roleCleDuGeste('lancer', 5)], roleDuGeste('lancer', 5));
  assert.equal(core.roleCleDuGeste('trame'), null);
});

test('trois présents : les rôles restants, dans l’ordre, à qui en a le moins (deux au plus)', () => {
  const ids = [10, 20, 30];
  for (let k = 0; k < 6; k += 1) {
    const lignes = core.distribuerRoles(ids, k);
    assert.equal(lignes.length, 4, 'quatre rôles distribués');
    const parEleve = ids.map((id) => lignes.filter((l) => l.playerId === id).length);
    assert.deepEqual(
      [...parEleve].sort(),
      [1, 1, 2],
      `k=${k} : un élève porte deux rôles, les autres un`,
    );
  }
  // k = 0 : 10 Gestionnaire, 20 Éclaireur, 30 Secrétaire ; l'Assistant va au premier de la
  // rotation à égalité (10).
  const k0 = core.distribuerRoles(ids, 0);
  assert.equal(roleDe(k0, 10), 'gestionnaire+assistant');
  assert.equal(roleDe(k0, 20), 'eclaireur');
  assert.equal(roleDe(k0, 30), 'secretaire');
  // Le cumul tourne d'une séance à l'autre.
  const cumul = (k) =>
    ids.find((id) => core.distribuerRoles(ids, k).filter((l) => l.playerId === id).length === 2);
  assert.notEqual(cumul(0), cumul(1));
  // Deux présents : deux rôles chacun ; un seul : les quatre.
  assert.deepEqual(
    [1, 2].map((id) => core.distribuerRoles([1, 2], 0).filter((l) => l.playerId === id).length),
    [2, 2],
  );
  assert.equal(core.distribuerRoles([9], 3).length, 4);
  assert.deepEqual(core.distribuerRoles([], 0), []);
});

test('nouveau chapitre : la rotation repart de 0 (tour 1 → séance 0)', () => {
  assert.equal(core.seanceDuChapitre(1), 0);
  assert.equal(core.seanceDuChapitre(2), 1);
  assert.equal(core.seanceDuChapitre(7), 6);
  assert.equal(core.seanceDuChapitre(0), 0);
  assert.equal(core.seanceDuChapitre(null), 0);
  const ids = [5, 6, 7, 8, 9];
  // Une nouvelle partie (nouveau chapitre) au tour 1 : même distribution qu'au premier tour.
  assert.deepEqual(
    core.distribuerRoles(ids, core.seanceDuChapitre(1)),
    core.distribuerRoles(ids, 0),
  );
});

test('absences en cours d’ouverture : le calcul se refait sur les présents', () => {
  const cinq = core.distribuerRoles([1, 2, 3, 4, 5], 2);
  const quatre = core.distribuerRoles([1, 2, 4, 5], 2);
  assert.equal(core.effectifDuJour(cinq), 5);
  assert.equal(core.effectifDuJour(quatre), 4);
  assert.ok(!quatre.some((l) => l.playerId === 3));
  assert.ok(!quatre.some((l) => l.role === 'operateur'));
  // Doublons et identifiants invalides écartés.
  assert.deepEqual(core.distribuerRoles([1, 1, '2', 0, -3, 'x', 3, 4, 5], 2), cinq);
});

test('échange de deux membres : chacun prend les rôles de l’autre', () => {
  const lignes = core.distribuerRoles([1, 2, 3], 0);
  const echange = core.echangerRoles(lignes, 1, 3);
  assert.equal(roleDe(echange, 3), 'gestionnaire+assistant');
  assert.equal(roleDe(echange, 1), 'secretaire');
  assert.equal(roleDe(echange, 2), 'eclaireur');
  assert.equal(core.echangerRoles(lignes, 1, 1), null);
  assert.equal(core.echangerRoles(lignes, 1, 99), null);
  // L'original n'est pas modifié.
  assert.equal(roleDe(lignes, 1), 'gestionnaire+assistant');
});

test('prénoms, regroupement par élève et phrase de « Mon sac »', () => {
  const lignes = [
    { playerId: 1, role: 'gestionnaire', prenom: 'Inès' },
    { playerId: 2, role: 'eclaireur', prenom: 'Malo' },
    { playerId: 3, role: 'secretaire', prenom: 'Lou' },
    { playerId: 1, role: 'assistant', prenom: 'Inès' },
  ];
  assert.equal(core.prenomsDuRole(lignes, 'gestionnaire'), 'Inès');
  assert.equal(core.prenomsDuRole(lignes, 'operateur'), null);
  assert.equal(core.prenomsDuRole(lignes, null), null);
  assert.equal(
    core.prenomsDuRole(
      [
        { playerId: 1, role: 'secretaire', prenom: 'A' },
        { playerId: 6, role: 'secretaire', prenom: 'B' },
      ],
      'secretaire',
    ),
    'A et B',
  );
  assert.deepEqual(core.rolesDeLEleve(lignes, 1), ['gestionnaire', 'assistant']);
  assert.deepEqual(core.rolesParEleve(lignes), [
    { playerId: 1, prenom: 'Inès', roles: ['gestionnaire', 'assistant'] },
    { playerId: 2, prenom: 'Malo', roles: ['eclaireur'] },
    { playerId: 3, prenom: 'Lou', roles: ['secretaire'] },
  ]);
  const suite = (roles, effectif) => core.phraseDuSac(roles, effectif).split('\u00a0: ')[1];
  assert.equal(
    core.phraseDuSac(['secretaire']),
    'Aujourd’hui, tu es Secrétaire\u00a0: tu lis les pages et tu les fais tenir.',
  );
  assert.equal(suite(['eclaireur']), 'tu montres où chercher.');
  assert.equal(suite(['gestionnaire']), 'tu lances les dés.');
  assert.equal(suite(['operateur']), 'tu réponds à la question et tu sondes.');
  assert.equal(suite(['assistant'], 5), 'tu proposes les sorts.');
  // À quatre, l'Assistante ou l'Assistant répond et sonde aussi : les deux gestes.
  assert.equal(
    suite(['assistant'], 4),
    'tu réponds à la question, tu sondes et tu proposes les sorts.',
  );
  assert.equal(
    core.phraseDuSac(['gestionnaire', 'assistant'], 6),
    'Aujourd’hui, tu es Gestionnaire et Assistante ou Assistant\u00a0: tu lances les dés et tu proposes les sorts.',
  );
  // Premier monde : un geste que l'escalier n'a pas ouvert ne s'annonce pas (`DEC-108`).
  const debut = (roles, effectif, fermes) => core.phraseDuSac(roles, effectif, fermes);
  assert.equal(
    debut(['secretaire'], 5, ['tenir', 'sorts']),
    'Aujourd’hui, tu es Secrétaire\u00a0: tu lis les pages.',
  );
  assert.equal(debut(['assistant'], 5, ['sorts']), 'Aujourd’hui, tu es Assistante ou Assistant.');
  assert.equal(
    debut(['assistant'], 4, ['sorts']).split('\u00a0: ')[1],
    'tu réponds à la question et tu sondes.',
  );
  assert.equal(core.phraseDuSac([]), null);
  // Formes doubles, jamais de point médian.
  for (const nom of Object.values(core.NOMS_DES_ROLES)) assert.ok(!nom.includes('·'));
});

test('six présents : deux élèves partagent un rôle (la rotation sur cinq continue)', () => {
  const lignes = core.distribuerRoles([1, 2, 3, 4, 5, 6], 0);
  assert.equal(lignes.length, 6);
  assert.equal(lignes.filter((l) => l.role === 'gestionnaire').length, 2);
  assert.equal(core.effectifDuJour(lignes), 6);
});
