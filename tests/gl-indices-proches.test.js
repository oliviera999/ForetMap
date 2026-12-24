require('./helpers/setup');
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const request = require('supertest');
const db = require('../database');
const { app } = require('../server');
const { ouvrirTourEnJeu } = require('./helpers/glTenirFixtures');
const { createPartieReelle, supprimerChapitreReel } = require('./helpers/glContenuReel');
const { indicesProches } = require('../lib/glIndicesProches');
const { clePeinture, rapportDuPlateau, RAPPORT_DEFAUT } = require('../lib/glPlateauImage');

const zone = (id, x, y, plus = {}) => ({
  id,
  zoneKey: `z${id}`,
  ordre: id,
  indice: `Là où ${id}`,
  centre: { x, y },
  ...plus,
});

describe('Trois indices près du pion (DEC-191) — choix pur', () => {
  test('les trois plus proches, dans l’ordre du chapitre (jamais la plus proche d’abord), des clés seules', () => {
    const zones = [zone(1, 0.9, 0.5), zone(2, 0.6, 0.5), zone(3, 0.4, 0.5), zone(4, 0.2, 0.5)];
    const out = indicesProches({ zones, pion: { x: 0.1, y: 0.5 }, rapport: 0.5 });
    assert.deepEqual(out, ['z2', 'z3', 'z4']);
  });

  test('la distance se mesure sur l’image : dy vaut moins que dx sur une peinture large', () => {
    // Deux pages plus proches des deux façons : la troisième place se joue entre z1 et z2.
    const zones = [zone(1, 0.75, 0.5), zone(2, 0.5, 0.1), zone(3, 0.52, 0.5), zone(4, 0.48, 0.5)];
    const pion = { x: 0.5, y: 0.5 };
    // En coordonnées normalisées, z1 (0,25) est plus près que z2 (0,40) ; sur une image deux
    // fois plus large que haute, z2 n'est plus qu'à 0,20.
    assert.deepEqual(indicesProches({ zones, pion, rapport: 1 }), ['z1', 'z3', 'z4']);
    assert.deepEqual(indicesProches({ zones, pion, rapport: 0.5 }), ['z2', 'z3', 'z4']);
  });

  test('égalité départagée par l’ordre ; pages trouvées, tenues ou pâlies écartées', () => {
    const zones = [
      zone(1, 0.6, 0.5, { ordre: 9 }),
      zone(2, 0.4, 0.5, { ordre: 2 }),
      zone(3, 0.5, 0.5),
      zone(4, 0.5, 0.52),
      zone(5, 0.5, 0.49),
      zone(6, 0.5, 0.9, { indice: ' ' }),
      zone(7, 0.5, 0.9, { centre: null }),
    ];
    const pages = new Map([
      [3, { etat: 'trouvee' }],
      [4, { etat: 'tenue' }],
      [5, { etat: 'palie' }],
      [1, { etat: 'revelee' }],
      [2, { etat: 'endormie' }],
    ]);
    assert.deepEqual(indicesProches({ zones, pages, pion: { x: 0.5, y: 0.5 } }), ['z2', 'z1']);
    assert.deepEqual(indicesProches({ zones, pages, pion: null }), []);
  });
});

describe('Rapport de la peinture', () => {
  test('la clé suit la convention de l’écran', () => {
    const index = {
      'plateau-1_tropiques': { relativePath: 'media-library/image/a.jpg' },
      'plateau-1_ambiance': { relativePath: 'media-library/audio/a.mp3' },
      'plateau-2_sahara_variante': { relativePath: 'media-library/image/b.jpg' },
      'plateau-2_sahara': { relativePath: 'media-library/image/c.jpg' },
      'plateau-3_a': { relativePath: 'media-library/image/d.jpg' },
      'plateau-3_fond': { relativePath: 'media-library/image/e.jpg' },
    };
    assert.equal(clePeinture(1, index), 'plateau-1_tropiques');
    assert.equal(clePeinture(2, index), 'plateau-2_sahara');
    assert.equal(clePeinture(3, index), 'plateau-3_fond');
    assert.equal(clePeinture(4, index), null);
    assert.equal(clePeinture(9, index), null);
  });

  test('image de uploads/ lue ; ailleurs ou absente, le rapport par défaut', async () => {
    const { UPLOADS_DIR } = require('../lib/uploads');
    const nom = `rapport-${process.pid}.png`;
    const fichier = path.join(UPLOADS_DIR, nom);
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    await require('sharp')({
      create: { width: 40, height: 10, channels: 3, background: '#fff' },
    })
      .png()
      .toFile(fichier);
    try {
      assert.equal(await rapportDuPlateau({ mapImageUrl: `/uploads/${nom}?v=2` }), 0.25);
      assert.equal(await rapportDuPlateau({ mapImageUrl: '/maps/map-foret.svg' }), RAPPORT_DEFAUT);
      const dehors = path.relative(UPLOADS_DIR, path.join(os.tmpdir(), 'x.png'));
      assert.equal(await rapportDuPlateau({ mapImageUrl: `/uploads/${dehors}` }), RAPPORT_DEFAUT);
    } finally {
      fs.rmSync(fichier, { force: true });
    }
  });
});

describe('GET /games/:id/chasse › indicesProches', () => {
  let ctx;
  before(async () => {
    await db.initSchema();
    ctx = await createPartieReelle({ stamp: Date.now() });
  });
  after(supprimerChapitreReel);
  const surface = (s) =>
    db.execute('UPDATE gl_games SET tenir_surface = ? WHERE id = ?', [s, ctx.game.id]);
  const lire = async (token = ctx.adminToken) => {
    const res = await request(app)
      .get(`/api/gl/games/${ctx.game.id}/chasse`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body;
  };

  test('au tableau, en jeu : trois clés, relues après un déplacement et une page trouvée', async () => {
    await surface('tableau');
    assert.equal((await lire()).indicesProches, undefined, 'hors tour : rien');
    await ouvrirTourEnJeu(request, app, ctx);
    const depart = await lire();
    assert.equal(depart.indicesProches.length, 3);
    for (const cle of depart.indicesProches) {
      assert.equal(typeof cle, 'string', 'ni coordonnée ni distance');
      const page = depart.pages.find((p) => p.zoneKey === cle);
      assert.ok(['endormie', 'revelee'].includes(page.etat));
    }

    const active = (
      await db.queryOne(
        'SELECT equipe_active_id AS id FROM gl_game_rounds WHERE game_id = ? ORDER BY round_number DESC LIMIT 1',
        [ctx.game.id],
      )
    ).id;
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      ctx.markers.at(-1).id,
      active,
    ]);
    const loin = await lire();
    assert.notDeepEqual(loin.indicesProches, depart.indicesProches);

    const premiere = ctx.zones.find((z) => z.zone_key === loin.indicesProches[0]);
    await db.execute(
      "UPDATE gl_game_chasse_pages SET etat = 'trouvee', trouvee_par_team_id = ? WHERE game_id = ? AND zone_id = ?",
      [active, ctx.game.id, premiere.id],
    );
    const apres = await lire();
    assert.ok(!apres.indicesProches.includes(premiere.zone_key));
  });

  test('sur tablette : absent ; la liste entière des indices reste servie', async () => {
    await surface('tablette');
    const corps = await lire(ctx.players[0].token);
    assert.equal(corps.indicesProches, undefined);
    assert.equal(corps.pages.length, 8);
    assert.ok(corps.pages.every((p) => p.indice));
  });
});
