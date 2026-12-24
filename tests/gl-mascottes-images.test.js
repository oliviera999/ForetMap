'use strict';

/**
 * Lot `mascottes-2` (`DEC-164`) : les écrans qui montrent une équipe sans charger le catalogue
 * des mascottes (choix de l'équipe au lien de classe, « Mon sac ») reçoivent l'image d'idle de
 * sa mascotte, pack **publié** seulement. Route publique : aucune donnée d'élève, aucune bourse.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');
const { createVisitMascotPack } = require('./helpers/glFixtures');
const { upsertGlSetting } = require('../lib/glSettings');
const { getGlMascotPortraits, firstMascotIdleFrame } = require('../lib/glUnifiedMascotCatalog');
const { buildVoyageurView } = require('../lib/glVoyageur');

let ctx;
let lien;
const packs = {};

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  packs.publie = await createVisitMascotPack({ label: 'Gnome peint test', type: 'gnome' });
  packs.brouillon = await createVisitMascotPack({ label: 'Gnome brouillon', published: false });
  packs.temoin = await createVisitMascotPack({ label: 'Oiseau test' });
  const ids = [packs.publie.catalogId, packs.brouillon.catalogId, packs.temoin.catalogId, null];
  for (let i = 0; i < 4; i += 1) {
    await db.execute('UPDATE gl_teams SET mascot_id = ? WHERE id = ?', [ids[i], ctx.teams[i].id]);
  }
  await upsertGlSetting('gameplay.oiseau_temoin_pack_id', packs.temoin.catalogId);
  const cree = await request(app)
    .get(`/api/gl/classes/${ctx.cls.id}/lien`)
    .set('Authorization', `Bearer ${ctx.adminToken}`);
  assert.equal(cree.status, 200, JSON.stringify(cree.body));
  lien = cree.body;
});

after(async () => {
  await upsertGlSetting('gameplay.oiseau_temoin_pack_id', '');
  for (const p of Object.values(packs)) {
    await db.execute('DELETE FROM visit_mascot_packs WHERE id = ?', [p.id]);
  }
});

test('firstMascotIdleFrame : idle, sinon premier état illustré, sinon null', () => {
  assert.equal(
    firstMascotIdleFrame({
      spriteCut: { stateFrames: { walking: { srcs: ['/w.png'] }, idle: { srcs: ['/i.png'] } } },
    }),
    '/i.png',
  );
  assert.equal(
    firstMascotIdleFrame({ spriteCut: { stateFrames: { walking: { srcs: ['/w.png'] } } } }),
    '/w.png',
  );
  assert.equal(firstMascotIdleFrame({ spriteCut: { stateFrames: {} } }), null);
  assert.equal(firstMascotIdleFrame(null), null);
});

test('lien de classe : image d’idle du pack publié, rien pour un brouillon, le témoin ou sans mascotte', async () => {
  const res = await request(app).post('/api/gl/class-link/open').send({ code: lien.code });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const parEquipe = new Map(res.body.teams.map((t) => [t.teamId, t]));
  const publie = parEquipe.get(Number(ctx.teams[0].id));
  assert.equal(publie.mascotId, packs.publie.catalogId);
  assert.match(publie.mascotImage, new RegExp(`${packs.publie.id}/.*idle_0\\.png$`));
  assert.equal(parEquipe.get(Number(ctx.teams[1].id)).mascotImage, null, 'brouillon');
  assert.equal(parEquipe.get(Number(ctx.teams[2].id)).mascotImage, null, 'oiseau témoin');
  assert.equal(parEquipe.get(Number(ctx.teams[3].id)).mascotImage, null, 'sans mascotte');
  for (const t of res.body.teams) {
    assert.deepEqual(Object.keys(t).sort(), [
      'color',
      'mascotCadre',
      'mascotId',
      'mascotImage',
      'name',
      'teamId',
      'type',
    ]);
  }
  const brut = JSON.stringify(res.body);
  assert.ok(!/pseudo|healthPoints|powerPoints|gemmes|coeurs/.test(brut), 'ni élève ni bourse');
});

test('getGlMascotPortraits : seuls les identifiants demandés et publiés répondent', async () => {
  const images = await getGlMascotPortraits([
    packs.publie.catalogId,
    packs.brouillon.catalogId,
    'srv-inconnu',
    '',
  ]);
  assert.deepEqual([...images.keys()], [packs.publie.catalogId]);
  assert.equal((await getGlMascotPortraits([])).size, 0);
});

test('« Mon sac » : l’expédition porte l’image de la mascotte de l’équipe en cours', async () => {
  const eleve = ctx.players.find((p) => Number(p.teamId) === Number(ctx.teams[0].id));
  const vue = await buildVoyageurView(db, eleve.id);
  assert.equal(vue.expedition.mascotId, packs.publie.catalogId);
  assert.match(vue.expedition.mascotImage, /idle_0\.png$/);
  const autre = ctx.players.find((p) => Number(p.teamId) === Number(ctx.teams[1].id));
  assert.equal((await buildVoyageurView(db, autre.id)).expedition.mascotImage, null);
});
