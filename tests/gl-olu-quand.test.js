'use strict';

/**
 * Olu dit la phrase qui correspond à ce qui s'est passé (plan « le tour au tableau », lot L1 ;
 * audit du 14/12/2026 § 5.5). Une ligne d'Olu peut porter un `quand` : la ou les conditions sur
 * l'évènement (type, verdict de fouille, réponse juste ou non, faces des dés…) sous lesquelles
 * elle se dit. Noyau pur `src/shared/glOluQuandCore.js` (miroir `lib/shared/`), chargeur
 * `importOluLignes` (clé `quand` validée, colonne `quand_json`), route `GET …/tenir/olu`.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const {
  QUAND_CLES,
  MOMENTS_A_QUAND,
  ligneConvient,
  validerQuand,
  precisionQuand,
  lignesLesPlusPrecises,
} = require('../lib/shared/glOluQuandCore');

const evt = (eventType, payload = {}, teamId = 2) => ({ eventType, payload, teamId });

// ---------------------------------------------------------------------
// Noyau pur
// ---------------------------------------------------------------------

test('ligneConvient : sans condition (null, {}), toute ligne convient', () => {
  assert.equal(ligneConvient(null, evt('fouille')), true);
  assert.equal(ligneConvient(undefined, evt('fouille')), true);
  assert.equal(ligneConvient({}, evt('fouille')), true);
});

test('ligneConvient : evenement (une valeur ou une liste)', () => {
  assert.equal(ligneConvient({ evenement: 'dice_roll' }, evt('dice_roll')), true);
  assert.equal(ligneConvient({ evenement: 'dice_roll' }, evt('avance_libre')), false);
  assert.equal(ligneConvient({ evenement: ['spell_cast', 'spell_file'] }, evt('spell_file')), true);
  assert.equal(ligneConvient({ evenement: ['spell_cast'] }, evt('spell_effect')), false);
});

test('ligneConvient : verdict de fouille ou de sonde', () => {
  const q = { evenement: 'fouille', verdict: 'chaud' };
  assert.equal(ligneConvient(q, evt('fouille', { verdict: 'chaud' })), true);
  assert.equal(ligneConvient(q, evt('fouille', { verdict: 'froid' })), false);
  assert.equal(ligneConvient(q, evt('fouille', {})), false, 'sans verdict : ne convient pas');
  assert.equal(
    ligneConvient({ verdict: ['tiede', 'chaud'] }, evt('chasse_sonde', { verdict: 'tiede' })),
    true,
  );
});

test('ligneConvient : réponse juste ou non', () => {
  assert.equal(ligneConvient({ correct: true }, evt('qcm_answer', { correct: true })), true);
  assert.equal(ligneConvient({ correct: true }, evt('qcm_answer', { correct: false })), false);
  assert.equal(ligneConvient({ correct: false }, evt('qcm_answer', { correct: false })), true);
  assert.equal(ligneConvient({ correct: false }, evt('qcm_answer', {})), false);
});

test('ligneConvient : faces (multiset, ordre indifférent) et nombre de dés', () => {
  assert.equal(ligneConvient({ faces: [6, 6] }, evt('dice_roll', { faces: [6, 6] })), true);
  assert.equal(ligneConvient({ faces: [6, 6] }, evt('dice_roll', { faces: [6, 5] })), false);
  assert.equal(ligneConvient({ faces: [2, 3] }, evt('dice_roll', { faces: [3, 2] })), true);
  assert.equal(ligneConvient({ faces: [6, 6] }, evt('dice_roll', { faces: [6] })), false);
  assert.equal(ligneConvient({ faces: [1, 1] }, evt('avance_libre', { cases: 2 })), false);
  assert.equal(ligneConvient({ des: 2 }, evt('dice_roll', { faces: [4, 1] })), true);
  assert.equal(ligneConvient({ des: 2 }, evt('dice_roll', { faces: [4] })), false);
  assert.equal(ligneConvient({ des: 1 }, evt('avance_libre', { cases: 3 })), false);
});

test('ligneConvient : pourUneAutre (les dés prêtés à une autre équipe)', () => {
  const prete = evt('dice_roll', { faces: [3, 4], beneficiaryTeamId: 5 }, 2);
  const pourSoi = evt('dice_roll', { faces: [3, 4], beneficiaryTeamId: 2 }, 2);
  const sansBeneficiaire = evt('dice_roll', { faces: [3, 4] }, 2);
  assert.equal(ligneConvient({ pourUneAutre: true }, prete), true);
  assert.equal(ligneConvient({ pourUneAutre: true }, pourSoi), false);
  assert.equal(ligneConvient({ pourUneAutre: true }, sansBeneficiaire), false);
  assert.equal(ligneConvient({ pourUneAutre: false }, pourSoi), true);
  assert.equal(ligneConvient({ pourUneAutre: false }, prete), false);
});

test('ligneConvient : sort (code) et raison (recul du voile)', () => {
  assert.equal(ligneConvient({ sort: 'SL002' }, evt('spell_effect', { spellCode: 'SL002' })), true);
  assert.equal(
    ligneConvient({ sort: 'SL002' }, evt('spell_effect', { spellCode: 'SL005' })),
    false,
  );
  assert.equal(
    ligneConvient({ sort: ['SL037', 'SL039'] }, evt('spell_cast', { spellCode: 'SL039' })),
    true,
  );
  assert.equal(
    ligneConvient(
      { evenement: 'voile_recul', raison: 'lumiere' },
      evt('voile_recul', { reason: 'lumiere' }),
    ),
    true,
  );
  assert.equal(
    ligneConvient(
      { evenement: 'voile_recul', raison: 'lumiere' },
      evt('voile_recul', { reason: 'carnet_complet' }),
    ),
    false,
  );
});

test('ligneConvient : sansEffet (case posée sans se jouer, `payload.sansEffet === true`)', () => {
  const posee = evt('marker_arrival', { markerLabel: 'Brume', sansEffet: true });
  const jouee = evt('marker_arrival', { markerLabel: 'Brume' });
  const q = { evenement: 'marker_arrival', sansEffet: false };
  assert.equal(ligneConvient(q, jouee), true, 'sans le champ : la case se joue');
  assert.equal(ligneConvient(q, posee), false);
  assert.equal(ligneConvient({ sansEffet: true }, posee), true);
  assert.equal(ligneConvient({ sansEffet: true }, jouee), false);
  // Seul `true` compte : une valeur approchante ne pose pas la case sans effet.
  assert.equal(ligneConvient({ sansEffet: true }, evt('marker_arrival', { sansEffet: 1 })), false);
  assert.equal(ligneConvient(q, evt('marker_arrival', { sansEffet: 'true' })), true);
});

test('olu-96 (« Lisez ce que dit la case ») ne se dit pas sur une case posée sans effet', () => {
  const { lignes } = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'data', 'gl', 'tenir', 'olu-lignes.json'), 'utf8'),
  );
  const olu96 = lignes.find((l) => l.id === 'olu-96');
  assert.deepEqual(olu96.quand, { evenement: 'marker_arrival', sansEffet: false });
  assert.equal(ligneConvient(olu96.quand, evt('marker_arrival', { markerLabel: 'Brume' })), true);
  assert.equal(
    ligneConvient(olu96.quand, evt('marker_arrival', { markerLabel: 'Brume', sansEffet: true })),
    false,
  );
});

test('olu-25 : la révélation d’une fouille se dit, celle de la Lanterne non (`via`)', () => {
  const { lignes } = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'data', 'gl', 'tenir', 'olu-lignes.json'), 'utf8'),
  );
  const { quand, texte } = lignes.find((l) => l.id === 'olu-25');
  assert.deepEqual(quand, { evenement: 'page_revelee', via: 'fouille' });
  assert.equal(
    texte,
    "La page dort encore ici. Mais vos yeux de Licornes ont montré l'endroit à toute la caravane.",
  );
  assert.equal(ligneConvient(quand, evt('page_revelee', { via: 'fouille' })), true);
  assert.equal(ligneConvient(quand, evt('page_revelee', { via: 'lanterne' })), false);
  assert.equal(ligneConvient(quand, evt('page_revelee')), false);
  assert.deepEqual(validerQuand({ via: ['fouille', 'lanterne'] }).erreurs, []);
  assert.equal(validerQuand({ via: 3 }).erreurs.length, 1);
});

test('ligneConvient : toutes les clés doivent tenir ; clé inconnue ou quand mal formé → ne convient pas', () => {
  const q = { evenement: 'dice_roll', des: 2 };
  assert.equal(ligneConvient(q, evt('dice_roll', { faces: [1, 2] })), true);
  assert.equal(ligneConvient(q, evt('dice_roll', { faces: [1] })), false);
  assert.equal(ligneConvient(q, evt('avance_libre', { faces: [1, 2] })), false);
  assert.equal(ligneConvient({ humeur: 'gaie' }, evt('dice_roll')), false);
  assert.equal(ligneConvient('dice_roll', evt('dice_roll')), false);
  assert.equal(ligneConvient([], evt('dice_roll')), false);
  // Un évènement sans payload ne lève pas.
  assert.equal(ligneConvient({ verdict: 'chaud' }, { eventType: 'fouille' }), false);
  assert.equal(ligneConvient({ evenement: 'fouille' }, null), false);
});

test('QUAND_CLES : liste figée des dix clés', () => {
  assert.deepEqual([...QUAND_CLES].sort(), [
    'correct',
    'des',
    'evenement',
    'faces',
    'pourUneAutre',
    'raison',
    'sansEffet',
    'sort',
    'verdict',
    'via',
  ]);
  assert.ok(Object.isFrozen(QUAND_CLES));
  for (const m of ['jet', 'question', 'fouille', 'tenir', 'voile', 'sort', 'sonde']) {
    assert.ok(MOMENTS_A_QUAND.includes(m), m);
  }
});

test('validerQuand : accepte les clés connues, refuse le reste avec une raison', () => {
  assert.deepEqual(validerQuand(undefined), { quand: null, erreurs: [] });
  assert.deepEqual(validerQuand(null), { quand: null, erreurs: [] });
  assert.deepEqual(validerQuand({}), { quand: null, erreurs: [] });
  const ok = validerQuand({ evenement: 'fouille', verdict: ['froid', 'tiede'] });
  assert.deepEqual(ok.erreurs, []);
  assert.deepEqual(ok.quand, { evenement: 'fouille', verdict: ['froid', 'tiede'] });
  assert.deepEqual(validerQuand({ faces: [6, 6], des: 2, pourUneAutre: true }).erreurs, []);
  assert.deepEqual(validerQuand({ correct: false, sort: 'SL002', raison: 'lumiere' }).erreurs, []);
  assert.deepEqual(validerQuand({ evenement: 'marker_arrival', sansEffet: false }).erreurs, []);
  const refus = [
    'dice_roll',
    ['dice_roll'],
    { humeur: 'gaie' },
    { evenement: '' },
    { evenement: [] },
    { verdict: 'brulant' },
    { correct: 'oui' },
    { faces: [7] },
    { faces: [] },
    { faces: '6,6' },
    { des: 0 },
    { des: 1.5 },
    { pourUneAutre: 1 },
    { sansEffet: 'non' },
    { sort: 42 },
  ];
  for (const raw of refus) {
    const r = validerQuand(raw);
    assert.ok(r.erreurs.length > 0, `refusé : ${JSON.stringify(raw)}`);
    assert.equal(r.quand, null);
  }
});

test('precisionQuand et lignesLesPlusPrecises : une ligne précise passe avant une générique', () => {
  assert.equal(precisionQuand(null), 0);
  assert.equal(precisionQuand({}), 0);
  assert.equal(precisionQuand({ evenement: 'dice_roll' }), 1);
  assert.equal(precisionQuand({ evenement: 'dice_roll', des: 2 }), 1);
  // Un moment rare (un double, des dés prêtés) passe devant les lignes ordinaires du moment.
  assert.equal(precisionQuand({ faces: [6, 6] }), 2);
  assert.equal(precisionQuand({ pourUneAutre: true }), 2);
  const lignes = [
    { id: 'a', quand: null },
    { id: 'b', quand: { evenement: 'dice_roll' } },
    { id: 'c', quand: { evenement: 'dice_roll', des: 2 } },
  ];
  assert.deepEqual(
    lignesLesPlusPrecises(lignes).map((l) => l.id),
    ['b', 'c'],
  );
  assert.deepEqual(
    lignesLesPlusPrecises([...lignes, { id: 'd', quand: { faces: [6, 6] } }]).map((l) => l.id),
    ['d'],
  );
  assert.deepEqual(
    lignesLesPlusPrecises([{ id: 'a' }]).map((l) => l.id),
    ['a'],
  );
  assert.deepEqual(lignesLesPlusPrecises([]), []);
});

// ---------------------------------------------------------------------
// Chargeur et route
// ---------------------------------------------------------------------

let db;
let importOluLignes;

before(async () => {
  db = require('../database');
  await db.initSchema();
  ({ importOluLignes } = require('../lib/glTenirImport'));
});

// Les imports de ce fichier n'écrivent que des lignes de test : le catalogue réel est rechargé à
// la fin (les lignes `olu-tq-*` en sortent, désactivées), pour les fichiers de test suivants.
after(async () => {
  const reel = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'data', 'gl', 'tenir', 'olu-lignes.json'), 'utf8'),
  );
  await importOluLignes(db, reel, {});
  require('../routes/gl/games/tenir').invalidateOluCache();
});

const ligneJson = (over = {}) => ({
  id: 'olu-tq-01',
  moment: 'fouille',
  expression: 'joie',
  texte: 'Chaud ! Une page dort tout près.',
  variables: [],
  quand: { evenement: 'fouille', verdict: 'chaud' },
  ...over,
});

test('import : `quand` écrit dans quand_json ; absent → NULL ; relancer donne la même base', async () => {
  const json = {
    format: 'test',
    lignes: [
      ligneJson(),
      ligneJson({ id: 'olu-tq-02', quand: undefined, texte: 'On fouille.' }),
      ligneJson({
        id: 'olu-tq-03',
        moment: 'arrivee',
        texte: '{equipe} s’arrête sur « {case} ».',
        variables: ['equipe', 'case'],
        quand: undefined,
      }),
    ],
  };
  for (let i = 0; i < 2; i += 1) {
    const rep = await importOluLignes(db, json, { strict: true });
    assert.equal(rep.refuse, false, rep.errors.join(' ; '));
    assert.equal(rep.upserted, 3);
  }
  const rows = await db.queryAll(
    "SELECT id, quand_json, variables_json FROM gl_tenir_olu_lignes WHERE id LIKE 'olu-tq-%' ORDER BY id",
  );
  assert.deepEqual(JSON.parse(rows[0].quand_json), { evenement: 'fouille', verdict: 'chaud' });
  assert.equal(rows[1].quand_json, null);
  assert.deepEqual(JSON.parse(rows[2].variables_json), ['equipe', 'case']);
});

test('import : `quand` avec une clé inconnue → refus strict, ligne écartée en tolérant', async () => {
  const json = {
    format: 'test',
    lignes: [ligneJson({ id: 'olu-tq-04', quand: { evenement: 'fouille', humeur: 'gaie' } })],
  };
  const strict = await importOluLignes(db, json, { strict: true, dryRun: true });
  assert.equal(strict.refuse, true);
  assert.match(strict.errors.join(' ; '), /olu-tq-04.*quand/);
  const tolerant = await importOluLignes(db, json, { dryRun: true });
  assert.equal(tolerant.refuse, false);
  assert.equal(tolerant.ecartees, 1);
});

test('import : les nouveaux moments (main, question_posee, arrivee, sonde, camp) sont acceptés', async () => {
  const json = {
    format: 'test',
    lignes: ['main', 'question_posee', 'arrivee', 'sonde', 'camp'].map((moment, i) =>
      ligneJson({ id: `olu-tq-m${i}`, moment, quand: undefined, texte: 'Une ligne.' }),
    ),
  };
  const rep = await importOluLignes(db, json, { strict: true, dryRun: true });
  assert.equal(rep.refuse, false, rep.errors.join(' ; '));
});

test('GET …/tenir/olu sert `quand` (objet ou null) et les nouveaux moments', async () => {
  const { app } = require('../server');
  const { createTenirGame } = require('./helpers/glTenirFixtures');
  await importOluLignes(
    db,
    {
      format: 'test',
      lignes: [ligneJson(), ligneJson({ id: 'olu-tq-02', quand: undefined, texte: 'On fouille.' })],
    },
    {},
  );
  require('../routes/gl/games/tenir').invalidateOluCache();
  const ctx = await createTenirGame({ stamp: `olu-quand-${Date.now()}` });
  const res = await request(app)
    .get(`/api/gl/games/${ctx.game.id}/tenir/olu`)
    .set({ Authorization: `Bearer ${ctx.players[0].token}` })
    .expect(200);
  const precise = res.body.lignes.find((l) => l.id === 'olu-tq-01');
  const generique = res.body.lignes.find((l) => l.id === 'olu-tq-02');
  assert.deepEqual(precise.quand, { evenement: 'fouille', verdict: 'chaud' });
  assert.equal(generique.quand, null);
  assert.equal(res.body.moments.turn_change, 'main');
  assert.equal(res.body.moments.marker_question_presented, 'question_posee');
  assert.equal(res.body.moments.marker_arrival, 'arrivee');
  assert.equal(res.body.moments.chasse_sonde, 'sonde');
  assert.equal(res.body.moments.arrivee_camp, 'camp');
  assert.equal(res.body.moments.vent_caravane, 'jet');
});

test('renderOluLine (serveur) substitue `{case}`', () => {
  const { renderOluLine } = require('../lib/glTenirOlu');
  assert.equal(
    renderOluLine('{equipe} sur « {case} ».', { equipe: 'Licornes A', case: 'La clairière' }),
    'Licornes A sur « La clairière ».',
  );
  assert.equal(renderOluLine('Sur « {case} ».', {}), 'Sur « {case} ».');
});
