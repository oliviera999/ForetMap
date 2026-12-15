'use strict';

// Lot reseau-1 du chantier G&L « recette » (DEC-128) — images des mascottes en cache :
// - pack publié : `Cache-Control: public, max-age=604800, stale-while-revalidate=86400`, ETag ;
// - pack non publié : `private, no-cache` ;
// - le statut « publié » se lit une fois et se garde en mémoire (cinq minutes au plus),
//   invalidé à la publication, au retrait et à la suppression.
// Même route pour Gnomes & Licornes (pions, oiseau) et la Visite de ForêtMap (guide).

require('./helpers/setup');
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, initDatabase } = require('../database');
const { ensureRbacBootstrap } = require('../lib/rbac');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');
const {
  PUBLISH_STATE_TTL_MS,
  readVisitMascotPackPublishState,
  invalidateVisitMascotPackPublishState,
  visitMascotPackPublishStateSize,
} = require('../lib/visitMascotPackPublishCache');

const TINY_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO5qXg8AAAAASUVORK5CYII=';
const PUBLIE = 'public, max-age=604800, stale-while-revalidate=86400';

describe('Statut « publié » des packs gardé en mémoire', () => {
  it('une seule lecture tant que le statut est frais, relu après cinq minutes', async () => {
    invalidateVisitMascotPackPublishState();
    let lectures = 0;
    const lire = async () => {
      lectures += 1;
      return { id: 'p1', is_published: 1 };
    };
    const t0 = 1_000_000;
    assert.deepEqual(await readVisitMascotPackPublishState('p1', lire, { now: t0 }), {
      published: true,
    });
    await readVisitMascotPackPublishState('p1', lire, { now: t0 + 1000 });
    await readVisitMascotPackPublishState('p1', lire, { now: t0 + PUBLISH_STATE_TTL_MS - 1 });
    assert.equal(lectures, 1);
    await readVisitMascotPackPublishState('p1', lire, { now: t0 + PUBLISH_STATE_TTL_MS });
    assert.equal(lectures, 2);
  });

  it('invalidé pour un pack, ou pour tous', async () => {
    invalidateVisitMascotPackPublishState();
    let publie = 1;
    let lectures = 0;
    const lire = async (id) => {
      lectures += 1;
      return { id, is_published: publie };
    };
    await readVisitMascotPackPublishState('a', lire);
    await readVisitMascotPackPublishState('b', lire);
    publie = 0;
    invalidateVisitMascotPackPublishState('a');
    assert.deepEqual(await readVisitMascotPackPublishState('a', lire), { published: false });
    assert.deepEqual(await readVisitMascotPackPublishState('b', lire), { published: true });
    assert.equal(lectures, 3);
    invalidateVisitMascotPackPublishState();
    assert.equal(visitMascotPackPublishStateSize(), 0);
  });

  it('un pack absent n’est pas gardé (relu à chaque fois) ; identifiant vide : null', async () => {
    invalidateVisitMascotPackPublishState();
    let lectures = 0;
    const lire = async () => {
      lectures += 1;
      return null;
    };
    assert.equal(await readVisitMascotPackPublishState('x', lire), null);
    assert.equal(await readVisitMascotPackPublishState('x', lire), null);
    assert.equal(lectures, 2);
    assert.equal(await readVisitMascotPackPublishState('', lire), null);
    assert.equal(lectures, 2);
  });
});

describe('GET /api/visit/mascot-packs/:packId/assets/:filename — en-têtes de cache', () => {
  let token;
  let packId;

  const prof = (method, url) => request(app)[method](url).set('Authorization', `Bearer ${token}`);

  before(async () => {
    await initSchema();
    await initDatabase();
    await ensureRbacBootstrap();
    token = await ensureAdminTeacherAuthToken();
    const cree = await prof('post', '/api/visit/mascot-packs').send({ is_published: 1 });
    assert.equal(cree.status, 201, JSON.stringify(cree.body));
    packId = cree.body.id;
    const depot = await prof('post', `/api/visit/mascot-packs/${packId}/assets`).send({
      filename: 'frame-0.png',
      image_data: TINY_PNG_B64,
    });
    assert.equal(depot.status, 201, JSON.stringify(depot.body));
  });

  after(async () => {
    if (packId) await prof('delete', `/api/visit/mascot-packs/${packId}`);
  });

  it('pack publié : une semaine en cache, ETag, revalidation légère (304)', async () => {
    const url = `/api/visit/mascot-packs/${packId}/assets/frame-0.png`;
    const res = await request(app).get(url);
    assert.equal(res.status, 200);
    assert.equal(res.headers['cache-control'], PUBLIE);
    assert.match(res.headers['content-type'], /^image\/png/);
    assert.ok(res.headers.etag, 'ETag servi');
    const revalide = await request(app).get(url).set('If-None-Match', res.headers.etag);
    assert.equal(revalide.status, 304);
  });

  it('retrait de la publication : effet immédiat (invalidation), puis brouillon en no-cache', async () => {
    const url = `/api/visit/mascot-packs/${packId}/assets/frame-0.png`;
    // Le statut « publié » est en mémoire après la lecture précédente.
    assert.equal((await request(app).get(url)).status, 200);
    const retrait = await prof('put', `/api/visit/mascot-packs/${packId}`).send({
      is_published: 0,
    });
    assert.equal(retrait.status, 200, JSON.stringify(retrait.body));
    // Sans jeton : refusé tout de suite, sans attendre les cinq minutes.
    assert.equal((await request(app).get(url)).status, 403);
    // Le studio (visit.manage) lit toujours le brouillon, jamais depuis un cache partagé.
    const brouillon = await prof('get', url);
    assert.equal(brouillon.status, 200);
    assert.equal(brouillon.headers['cache-control'], 'private, no-cache');
    // Republié : de nouveau public et en cache.
    const republie = await prof('put', `/api/visit/mascot-packs/${packId}`).send({
      is_published: 1,
    });
    assert.equal(republie.status, 200);
    const res = await request(app).get(url);
    assert.equal(res.status, 200);
    assert.equal(res.headers['cache-control'], PUBLIE);
  });

  it('pack supprimé : 404 tout de suite', async () => {
    const cree = await prof('post', '/api/visit/mascot-packs').send({ is_published: 1 });
    const id = cree.body.id;
    await prof('post', `/api/visit/mascot-packs/${id}/assets`).send({
      filename: 'f.png',
      image_data: TINY_PNG_B64,
    });
    const url = `/api/visit/mascot-packs/${id}/assets/f.png`;
    assert.equal((await request(app).get(url)).status, 200);
    assert.equal((await prof('delete', `/api/visit/mascot-packs/${id}`)).status, 200);
    assert.equal((await request(app).get(url)).status, 404);
  });
});
