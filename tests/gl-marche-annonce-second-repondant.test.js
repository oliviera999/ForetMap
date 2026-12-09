'use strict';

/**
 * Audit G&L du 30/11/2026, constat S8 (lot 13) : une annonce à laquelle deux élèves répondent
 * passe `conclue` quel que soit l'échange qui aboutit. Avant, seule la première réponse était
 * liée (`gl_market_annonces.trade_id`) : l'échange du second répondant concluait sans fermer
 * l'annonce. Désormais l'échange ouvert depuis une annonce porte `annonce_id` (migration 401).
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, queryOne, queryAll, execute } = require('../database');
const {
  createTenirGame,
  ANNONCES_ALLUMEES,
  setPlayerBourses,
} = require('./helpers/glTenirFixtures');

let ctx;
const auth = (p) => ({ Authorization: `Bearer ${p.token}` });

before(async () => {
  await initSchema();
  // La place et l'échange à deux sont éteints par défaut (`DEC-109`) : allumés pour cette suite.
  ctx = await createTenirGame({ stamp: Date.now(), settings: ANNONCES_ALLUMEES });
  for (const p of ctx.players.slice(0, 3)) await setPlayerBourses(p.id, 3, 3);
});

test('S8 : annonce satisfaite par le second répondant → statut `conclue`', async () => {
  const [auteur, premier, second] = ctx.players;
  const created = await request(app)
    .post('/api/gl/market/annonces')
    .set(auth(auteur))
    .send({ type: 'propose', offre: { gemmes: 1 }, cherche: { gemmes: 1 } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const annonceId = created.body.id;

  const t1 = await request(app)
    .post(`/api/gl/market/annonces/${annonceId}/repondre`)
    .set(auth(premier));
  assert.equal(t1.status, 201, JSON.stringify(t1.body));
  const t2 = await request(app)
    .post(`/api/gl/market/annonces/${annonceId}/repondre`)
    .set(auth(second));
  assert.equal(t2.status, 201, JSON.stringify(t2.body));
  assert.notEqual(t2.body.id, t1.body.id, 'deux échanges distincts');

  const lien = await queryOne('SELECT annonce_id FROM gl_market_trades WHERE id = ?', [t2.body.id]);
  assert.equal(Number(lien.annonce_id), annonceId, 'l’échange porte son annonce');

  for (const p of [auteur, second]) {
    const acc = await request(app)
      .patch(`/api/gl/market/trades/${t2.body.id}/accept`)
      .set(auth(p))
      .send({ accepted: true });
    assert.equal(acc.status, 200, JSON.stringify(acc.body));
  }
  const annonce = await queryOne('SELECT statut FROM gl_market_annonces WHERE id = ?', [annonceId]);
  assert.equal(annonce.statut, 'conclue');
});

test('S19 : le second répondant reprend un échange existant → l’annonce satisfaite passe `conclue`, l’ancienne reste ouverte', async () => {
  const [auteur, b, c] = ctx.players;
  for (const p of [auteur, b, c]) await setPlayerBourses(p.id, 3, 5);
  const a1 = await request(app)
    .post('/api/gl/market/annonces')
    .set(auth(auteur))
    .send({ type: 'offre', offre: { gemmes: 1 } });
  assert.equal(a1.status, 201, JSON.stringify(a1.body));
  const t = await request(app).post(`/api/gl/market/annonces/${a1.body.id}/repondre`).set(auth(b));
  assert.equal(t.status, 201, JSON.stringify(t.body));

  const a2 = await request(app)
    .post('/api/gl/market/annonces')
    .set(auth(auteur))
    .send({ type: 'offre', offre: { gemmes: 2 } });
  assert.equal(a2.status, 201, JSON.stringify(a2.body));
  const tc = await request(app).post(`/api/gl/market/annonces/${a2.body.id}/repondre`).set(auth(c));
  assert.equal(tc.status, 201, JSON.stringify(tc.body));
  const repris = await request(app)
    .post(`/api/gl/market/annonces/${a2.body.id}/repondre`)
    .set(auth(b));
  assert.equal(repris.status, 201, JSON.stringify(repris.body));
  assert.equal(repris.body.id, t.body.id, 'l’échange en cours est repris');

  const lien = await queryOne('SELECT annonce_id FROM gl_market_trades WHERE id = ?', [t.body.id]);
  assert.equal(
    Number(lien.annonce_id),
    a2.body.id,
    'l’échange porte l’annonce à laquelle on répond',
  );

  for (const p of [auteur, b]) {
    const acc = await request(app)
      .patch(`/api/gl/market/trades/${t.body.id}/accept`)
      .set(auth(p))
      .send({ accepted: true });
    assert.equal(acc.status, 200, JSON.stringify(acc.body));
  }
  const s1 = await queryOne('SELECT statut FROM gl_market_annonces WHERE id = ?', [a1.body.id]);
  const s2 = await queryOne('SELECT statut FROM gl_market_annonces WHERE id = ?', [a2.body.id]);
  assert.equal(s2.statut, 'conclue', 'A2, satisfaite, passe `conclue`');
  assert.equal(s1.statut, 'ouverte', 'A1, détachée, reste ouverte');
});

// Audit du 02/12/2026, S25 : un échange déjà figé par « J'accepte » ne se reprend pas depuis une
// autre annonce — avant, la réponse passait (201) aux termes de la première annonce, et la
// conclusion fermait la mauvaise. Refus : l'élève reste sur la place et lit la raison.
const MESSAGE_FIGE =
  'Tu as déjà un échange en cours avec cette personne, et une case « J’accepte » y est cochée. Termine-le ou annule-le dans l’onglet Échanges, puis réponds de nouveau.';

/** A publie A1 (offre 1 gemme), B y répond, A coche « J'accepte » ; A publie A2 (offre 2). */
async function echangeFige(auteur, b) {
  for (const p of [auteur, b]) await setPlayerBourses(p.id, 3, 5);
  const a1 = await request(app)
    .post('/api/gl/market/annonces')
    .set(auth(auteur))
    .send({ type: 'offre', offre: { gemmes: 1 } });
  assert.equal(a1.status, 201, JSON.stringify(a1.body));
  const t = await request(app).post(`/api/gl/market/annonces/${a1.body.id}/repondre`).set(auth(b));
  assert.equal(t.status, 201, JSON.stringify(t.body));
  const coche = await request(app)
    .patch(`/api/gl/market/trades/${t.body.id}/accept`)
    .set(auth(auteur))
    .send({ accepted: true });
  assert.equal(coche.status, 200, JSON.stringify(coche.body));
  const a2 = await request(app)
    .post('/api/gl/market/annonces')
    .set(auth(auteur))
    .send({ type: 'offre', offre: { gemmes: 2 } });
  assert.equal(a2.status, 201, JSON.stringify(a2.body));
  return { a1: a1.body.id, a2: a2.body.id, tradeId: t.body.id };
}

const offreDe = async (tradeId, playerId) =>
  Number(
    (
      await queryOne(
        'SELECT offer_power FROM gl_market_trade_sides WHERE trade_id = ? AND player_id = ?',
        [tradeId, playerId],
      )
    ).offer_power,
  );

async function refusFige(auteur, b, { a1, a2, tradeId }) {
  const refus = await request(app).post(`/api/gl/market/annonces/${a2}/repondre`).set(auth(b));
  assert.equal(refus.status, 409, JSON.stringify(refus.body));
  assert.equal(refus.body.error, MESSAGE_FIGE);
  const lien = await queryOne('SELECT annonce_id FROM gl_market_trades WHERE id = ?', [tradeId]);
  assert.equal(Number(lien.annonce_id), a1, 'l’échange garde A1');
  const s2 = await queryOne('SELECT statut, trade_id FROM gl_market_annonces WHERE id = ?', [a2]);
  assert.equal(s2.statut, 'ouverte');
  assert.equal(s2.trade_id, null, 'A2 n’est rattachée à aucun échange');
  assert.equal(await offreDe(tradeId, auteur.id), 1, 'offre inchangée');
}

test('S25 : échange figé → reprise refusée ; la double acceptation conclut A1, A2 reste ouverte', async () => {
  const [, , , auteur, b] = ctx.players;
  const etat = await echangeFige(auteur, b);
  await refusFige(auteur, b, etat);

  const acc = await request(app)
    .patch(`/api/gl/market/trades/${etat.tradeId}/accept`)
    .set(auth(b))
    .send({ accepted: true });
  assert.equal(acc.status, 200, JSON.stringify(acc.body));
  const s1 = await queryOne('SELECT statut FROM gl_market_annonces WHERE id = ?', [etat.a1]);
  const s2 = await queryOne('SELECT statut FROM gl_market_annonces WHERE id = ?', [etat.a2]);
  assert.equal(s1.statut, 'conclue', 'A1, satisfaite, passe `conclue`');
  assert.equal(s2.statut, 'ouverte', 'A2 reste ouverte');
});

test('S25 : échange figé → reprise refusée ; A décoche, B répond à A2 → 201, l’échange porte A2', async () => {
  const [, , , , , auteur, b] = ctx.players;
  const etat = await echangeFige(auteur, b);
  await refusFige(auteur, b, etat);

  const decoche = await request(app)
    .patch(`/api/gl/market/trades/${etat.tradeId}/accept`)
    .set(auth(auteur))
    .send({ accepted: false });
  assert.equal(decoche.status, 200, JSON.stringify(decoche.body));
  const repris = await request(app)
    .post(`/api/gl/market/annonces/${etat.a2}/repondre`)
    .set(auth(b));
  assert.equal(repris.status, 201, JSON.stringify(repris.body));
  assert.equal(repris.body.id, etat.tradeId, 'l’échange en cours est repris');
  const lien = await queryOne('SELECT annonce_id FROM gl_market_trades WHERE id = ?', [
    etat.tradeId,
  ]);
  assert.equal(Number(lien.annonce_id), etat.a2, 'l’échange porte A2');
  assert.equal(await offreDe(etat.tradeId, auteur.id), 2, 'aux termes de A2');
});

// Audit du 03/12/2026, S29 et S30 (lot B, décision du prof : option A). À la reprise d'un
// échange depuis une autre annonce, les deux parts prennent les termes de la nouvelle annonce
// en une seule transaction : une part non couverte vaut zéro ; un pré-remplissage impossible
// répond 409 sans rien écrire (ni parts, ni rattachement d'annonce).
const MESSAGE_REPRISE =
  'Ton échange en cours avec cette personne ne peut pas prendre les termes de cette annonce. Termine-le ou annule-le dans l’onglet Échanges, puis réponds de nouveau.';

let ctx2;
const stamp2 = Date.now() + 1;

async function contexte2() {
  if (!ctx2) {
    ctx2 = await createTenirGame({
      stamp: stamp2,
      playerCount: 12,
      settings: ANNONCES_ALLUMEES,
    });
    for (const p of ctx2.players) await setPlayerBourses(p.id, 3, 5);
  }
  return ctx2;
}

async function publier(auteur, corps) {
  const res = await request(app).post('/api/gl/market/annonces').set(auth(auteur)).send(corps);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.id;
}

const repondre = (annonceId, p) =>
  request(app).post(`/api/gl/market/annonces/${annonceId}/repondre`).set(auth(p));

const pagesDe = async (tradeId, playerId) =>
  (
    await queryAll(
      'SELECT feuillet_code FROM gl_market_trade_side_feuillets WHERE trade_id = ? AND player_id = ?',
      [tradeId, playerId],
    )
  ).map((r) => r.feuillet_code);

test('S29 : reprise vers une annonce impossible à pré-remplir → 409, échange et annonces inchangés', async () => {
  const { players } = await contexte2();
  const [auteur, b] = players;
  const a1 = await publier(auteur, { type: 'offre', offre: { gemmes: 1 } });
  const t = await repondre(a1, b);
  assert.equal(t.status, 201, JSON.stringify(t.body));
  // A2 offre une page que l'auteur n'a pas (la création ne le vérifie pas).
  const a2 = await publier(auteur, { type: 'offre', offre: { feuillets: [`FX-${stamp2}`] } });

  const refus = await repondre(a2, b);
  assert.equal(refus.status, 409, JSON.stringify(refus.body));
  assert.equal(refus.body.error, MESSAGE_REPRISE);

  const lien = await queryOne('SELECT annonce_id FROM gl_market_trades WHERE id = ?', [t.body.id]);
  assert.equal(Number(lien.annonce_id), a1, 'l’échange garde A1');
  assert.equal(await offreDe(t.body.id, auteur.id), 1, 'part de l’auteur inchangée');
  assert.deepEqual(await pagesDe(t.body.id, auteur.id), [], 'aucune page ajoutée');
  const s1 = await queryOne('SELECT statut, trade_id FROM gl_market_annonces WHERE id = ?', [a1]);
  assert.equal(s1.statut, 'ouverte');
  assert.equal(Number(s1.trade_id), t.body.id, 'A1 reste rattachée à l’échange');
  const s2 = await queryOne('SELECT statut, trade_id FROM gl_market_annonces WHERE id = ?', [a2]);
  assert.equal(s2.statut, 'ouverte');
  assert.equal(s2.trade_id, null, 'A2 n’est rattachée à aucun échange');

  for (const p of [auteur, b]) {
    const acc = await request(app)
      .patch(`/api/gl/market/trades/${t.body.id}/accept`)
      .set(auth(p))
      .send({ accepted: true });
    assert.equal(acc.status, 200, JSON.stringify(acc.body));
  }
  const f1 = await queryOne('SELECT statut FROM gl_market_annonces WHERE id = ?', [a1]);
  const f2 = await queryOne('SELECT statut FROM gl_market_annonces WHERE id = ?', [a2]);
  assert.equal(f1.statut, 'conclue', 'A1, satisfaite, passe `conclue`');
  assert.equal(f2.statut, 'ouverte', 'A2 reste ouverte');
});

test('S30 : reprise vers une annonce `offre` → la part du répondant revient à zéro', async () => {
  const { players } = await contexte2();
  const [, , auteur, b] = players;
  const a1 = await publier(auteur, {
    type: 'propose',
    offre: { gemmes: 1 },
    cherche: { gemmes: 2 },
  });
  const t = await repondre(a1, b);
  assert.equal(t.status, 201, JSON.stringify(t.body));
  assert.equal(await offreDe(t.body.id, auteur.id), 1);
  assert.equal(await offreDe(t.body.id, b.id), 2);

  const a2 = await publier(auteur, { type: 'offre', offre: { gemmes: 3 } });
  const repris = await repondre(a2, b);
  assert.equal(repris.status, 201, JSON.stringify(repris.body));
  assert.equal(repris.body.id, t.body.id, 'l’échange en cours est repris');
  assert.equal(await offreDe(t.body.id, auteur.id), 3, 'part de l’auteur : termes de A2');
  assert.equal(await offreDe(t.body.id, b.id), 0, 'part du répondant, non couverte : zéro');
  const lien = await queryOne('SELECT annonce_id FROM gl_market_trades WHERE id = ?', [t.body.id]);
  assert.equal(Number(lien.annonce_id), a2);
  const s1 = await queryOne('SELECT statut, trade_id FROM gl_market_annonces WHERE id = ?', [a1]);
  assert.equal(s1.trade_id, null, 'A1 détachée');
  assert.equal(s1.statut, 'ouverte');
});

test('S30 : reprise vers une annonce `cherche` → la part de l’auteur revient à zéro', async () => {
  const { players } = await contexte2();
  const [, , , , auteur, b] = players;
  const a1 = await publier(auteur, {
    type: 'propose',
    offre: { gemmes: 1 },
    cherche: { gemmes: 2 },
  });
  const t = await repondre(a1, b);
  assert.equal(t.status, 201, JSON.stringify(t.body));

  const a2 = await publier(auteur, { type: 'cherche', cherche: { gemmes: 1 } });
  const repris = await repondre(a2, b);
  assert.equal(repris.status, 201, JSON.stringify(repris.body));
  assert.equal(await offreDe(t.body.id, auteur.id), 0, 'part de l’auteur, non couverte : zéro');
  assert.equal(await offreDe(t.body.id, b.id), 1, 'part du répondant : termes de A2');
});

test('S29 : « J’accepte » coché par le répondant avant la reprise → refus figé, rien d’écrit', async () => {
  const { players } = await contexte2();
  const [, , , , , , auteur, b] = players;
  const a1 = await publier(auteur, { type: 'offre', offre: { gemmes: 1 } });
  const t = await repondre(a1, b);
  assert.equal(t.status, 201, JSON.stringify(t.body));
  const coche = await request(app)
    .patch(`/api/gl/market/trades/${t.body.id}/accept`)
    .set(auth(b))
    .send({ accepted: true });
  assert.equal(coche.status, 200, JSON.stringify(coche.body));
  const a2 = await publier(auteur, { type: 'offre', offre: { gemmes: 2 } });
  await refusFige(auteur, b, { a1, a2, tradeId: t.body.id });
  assert.equal(await offreDe(t.body.id, b.id), 0);
});

test('S29 : `remplacerOffres` relit le gel sous verrou — échange figé entre-temps → TRADE_FROZEN, rien d’écrit', async () => {
  const { remplacerOffres } = require('../lib/glMarket');
  assert.equal(typeof remplacerOffres, 'function', 'remplacerOffres est exportée');
  const { players } = await contexte2();
  const [, , , , , , , , auteur, b] = players;
  const a1 = await publier(auteur, { type: 'offre', offre: { gemmes: 1 } });
  const t = await repondre(a1, b);
  assert.equal(t.status, 201, JSON.stringify(t.body));
  // « J'accepte » coché après la lecture de l'échange par la reprise, avant son écriture.
  await execute('UPDATE gl_market_trades SET frozen_at = NOW() WHERE id = ?', [t.body.id]);
  let apresAppele = false;
  await assert.rejects(
    remplacerOffres(
      t.body.id,
      [
        { playerId: auteur.id, offerPower: 3 },
        { playerId: b.id, offerPower: 2 },
      ],
      {
        apres: async () => {
          apresAppele = true;
        },
      },
    ),
    (err) => err.message === 'TRADE_FROZEN',
  );
  assert.equal(apresAppele, false, 'rien n’est détaché ni rattaché');
  assert.equal(await offreDe(t.body.id, auteur.id), 1);
  assert.equal(await offreDe(t.body.id, b.id), 0);
});

test('S29, non-régression : échange neuf depuis une annonce impossible à pré-remplir → 201, « à ajuster »', async () => {
  const { players } = await contexte2();
  const [, , , , , , , , , , auteur, b] = players;
  const a = await publier(auteur, { type: 'offre', offre: { feuillets: [`FY-${stamp2}`] } });
  const t = await repondre(a, b);
  assert.equal(t.status, 201, JSON.stringify(t.body));
  assert.equal(await offreDe(t.body.id, auteur.id), 0, 'échange ouvert, à ajuster');
  const lien = await queryOne('SELECT annonce_id FROM gl_market_trades WHERE id = ?', [t.body.id]);
  assert.equal(Number(lien.annonce_id), a);
  // Même annonce deux fois : comportement inchangé (§ 13.4, point 5).
  const encore = await repondre(a, b);
  assert.equal(encore.status, 201, JSON.stringify(encore.body));
  assert.equal(encore.body.id, t.body.id);
});
