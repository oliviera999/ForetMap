const test = require('node:test');
const assert = require('node:assert/strict');

async function loadModule() {
  return import('../src/shared/mascot/visitMascotCatalog.js');
}

test('catalogue mascotte expose un défaut valide', async () => {
  const { getVisitMascotCatalog, getDefaultVisitMascotId, getVisitMascotById } = await loadModule();
  const list = getVisitMascotCatalog();
  assert.ok(Array.isArray(list));
  assert.ok(list.length > 0);
  const def = getDefaultVisitMascotId();
  assert.ok(def);
  assert.ok(getVisitMascotById(def));
});

test('mascotte visite par défaut : Renard 2', async () => {
  const { getDefaultVisitMascotId } = await loadModule();
  assert.equal(getDefaultVisitMascotId(), 'renard2-cut-spritesheet');
});

test('normalizeVisitMascotId retombe sur la mascotte par défaut', async () => {
  const { normalizeVisitMascotId, getDefaultVisitMascotId } = await loadModule();
  const def = getDefaultVisitMascotId();
  assert.equal(normalizeVisitMascotId('inconnue'), def);
  assert.equal(normalizeVisitMascotId(''), def);
});

test('normalizeVisitMascotId respecte la liste autorisée et le défaut configuré', async () => {
  const { normalizeVisitMascotId, getDefaultVisitMascotId } = await loadModule();
  const options = {
    allowedMascotIds: ['sprout-rive', 'renard2-cut-spritesheet'],
    defaultMascotId: 'sprout-rive',
  };
  assert.equal(normalizeVisitMascotId('sprout-rive', [], options), 'sprout-rive');
  assert.equal(normalizeVisitMascotId('fox-backpack-spritesheet', [], options), 'sprout-rive');
  assert.equal(
    getDefaultVisitMascotId(options.allowedMascotIds, [], options.defaultMascotId),
    'sprout-rive',
  );
});

const SRV_PACK_EXTRAS = [
  {
    id: 'srv-pack-test',
    label: 'Pack test',
    renderer: 'sprite_cut',
    fallbackSilhouette: 'gnome',
    spriteCut: {
      frameWidth: 32,
      frameHeight: 32,
      stateFrames: { idle: { srcs: ['/x.png'], fps: 8 } },
    },
  },
];

test('buildVisitMascotSelectionOptions : packs et catalogue livré traités à égalité', async () => {
  const { buildVisitMascotSelectionOptions, normalizeVisitMascotId } = await loadModule();

  // Liste vide = aucune restriction : tout est proposé, packs compris.
  const all = buildVisitMascotSelectionOptions(SRV_PACK_EXTRAS, []);
  assert.ok(all.some((entry) => entry.id === 'renard2-cut-spritesheet'));
  assert.ok(all.some((entry) => entry.id === 'srv-pack-test'));
  assert.ok(all.some((entry) => entry.id === 'gnome1'));

  // Liste restreinte : elle s'applique aux packs comme aux mascottes livrées.
  const restricted = buildVisitMascotSelectionOptions(SRV_PACK_EXTRAS, ['renard2-cut-spritesheet']);
  assert.deepEqual(
    restricted.map((entry) => entry.id),
    ['renard2-cut-spritesheet'],
  );
  assert.equal(
    normalizeVisitMascotId('srv-pack-test', SRV_PACK_EXTRAS, {
      allowedMascotIds: ['renard2-cut-spritesheet'],
    }),
    'renard2-cut-spritesheet',
  );
});

test('un pack peut être autorisé et devenir la mascotte par défaut', async () => {
  const { buildVisitMascotSelectionOptions, normalizeVisitMascotId, getDefaultVisitMascotId } =
    await loadModule();
  const allowed = ['srv-pack-test', 'sprout-rive'];
  const options = buildVisitMascotSelectionOptions(SRV_PACK_EXTRAS, allowed);
  assert.deepEqual(options.map((entry) => entry.id).sort(), ['sprout-rive', 'srv-pack-test']);
  assert.equal(getDefaultVisitMascotId(allowed, SRV_PACK_EXTRAS, 'srv-pack-test'), 'srv-pack-test');
  assert.equal(
    normalizeVisitMascotId('inconnue', SRV_PACK_EXTRAS, {
      allowedMascotIds: allowed,
      defaultMascotId: 'srv-pack-test',
    }),
    'srv-pack-test',
  );
});

test('resolveVisitMascotEntry priorise les packs serveur (extras) sur le catalogue statique', async () => {
  const { resolveVisitMascotEntry } = await loadModule();
  const extras = [
    {
      id: 'olu-spritesheet',
      label: 'OLU pack',
      renderer: 'sprite_cut',
      fallbackSilhouette: 'olu',
      spriteCut: {
        frameWidth: 32,
        frameHeight: 32,
        stateFrames: { idle: { srcs: ['/pack/olu-idle.png'], fps: 8 } },
      },
    },
  ];
  const entry = resolveVisitMascotEntry('olu-spritesheet', extras);
  assert.equal(entry?.renderer, 'sprite_cut');
  assert.equal(entry?.spriteCut?.stateFrames?.idle?.srcs?.[0], '/pack/olu-idle.png');
});

test('catalogue inclut SPR0UT et SCR4P avec états étendus', async () => {
  const { getVisitMascotById, getVisitMascotSupportedStates } = await loadModule();

  const sprout = getVisitMascotById('sprout-rive');
  const scrap = getVisitMascotById('scrap-rive');

  assert.ok(sprout);
  assert.ok(scrap);
  assert.equal(sprout.renderer, 'rive');
  assert.equal(scrap.renderer, 'rive');
  assert.equal(sprout.fallbackSilhouette, 'sprout');
  assert.equal(scrap.fallbackSilhouette, 'scrap');

  const sproutStates = getVisitMascotSupportedStates('sprout-rive');
  const scrapStates = getVisitMascotSupportedStates('scrap-rive');

  for (const wanted of ['idle', 'walking', 'happy', 'talk', 'alert', 'angry', 'surprise']) {
    assert.ok(sproutStates.includes(wanted), `sprout etat manquant: ${wanted}`);
    assert.ok(scrapStates.includes(wanted), `scrap etat manquant: ${wanted}`);
  }
});

test('catalogue inclut OLU spritesheet avec palette complète', async () => {
  const { getVisitMascotById, getVisitMascotSupportedStates } = await loadModule();
  const olu = getVisitMascotById('olu-spritesheet');
  assert.ok(olu);
  assert.equal(olu.renderer, 'spritesheet');
  assert.equal(olu.fallbackSilhouette, 'olu');
  const states = getVisitMascotSupportedStates('olu-spritesheet');
  for (const wanted of [
    'idle',
    'walking',
    'running',
    'talk',
    'happy',
    'happy_jump',
    'spin',
    'inspect',
    'map_read',
    'alert',
    'celebrate',
    'surprise',
  ]) {
    assert.ok(states.includes(wanted), `olu etat manquant: ${wanted}`);
  }
});

test('catalogue inclut oiseau tan spritesheet (idle 1 frame, marche 2 frames)', async () => {
  const { getVisitMascotById } = await loadModule();
  const bird = getVisitMascotById('tan-bird-spritesheet');
  assert.ok(bird);
  assert.equal(bird.renderer, 'spritesheet');
  assert.equal(bird.fallbackSilhouette, 'tanBird');
  assert.equal(bird.spritesheet.frameWidth, 712);
  assert.equal(bird.spritesheet.frameHeight, 637);
  assert.equal(bird.spritesheet.stateFrames.idle.frames, 1);
  assert.equal(bird.spritesheet.stateFrames.walking.frames, 2);
  assert.equal(bird.spritesheet.stateFrames.running.frames, 2);
  assert.equal(bird.spritesheet.pixelated, false);
});

test('catalogue inclut renard sac spritesheet (grille 6x4, etats complets)', async () => {
  const { getVisitMascotById, getVisitMascotSupportedStates } = await loadModule();
  const fox = getVisitMascotById('fox-backpack-spritesheet');
  assert.ok(fox);
  assert.equal(fox.renderer, 'spritesheet');
  assert.equal(fox.fallbackSilhouette, 'backpackFox');
  assert.equal(fox.spritesheet.frameWidth, 153);
  assert.equal(fox.spritesheet.frameHeight, 160);
  assert.equal(fox.spritesheet.pixelated, true);
  assert.equal(fox.spritesheet.stateFrames.talk.col, 0);
  assert.equal(fox.spritesheet.stateFrames.talk.frames, 4);
  const states = getVisitMascotSupportedStates('fox-backpack-spritesheet');
  for (const wanted of [
    'idle',
    'walking',
    'running',
    'talk',
    'happy',
    'happy_jump',
    'spin',
    'inspect',
    'map_read',
    'alert',
    'angry',
    'celebrate',
    'surprise',
  ]) {
    assert.ok(states.includes(wanted), `fox etat manquant: ${wanted}`);
  }
});

test('catalogue inclut Renard 2 sprite_cut (srcs multiples, pas d’atlas)', async () => {
  const { getVisitMascotById, getVisitMascotSupportedStates } = await loadModule();
  const r2 = getVisitMascotById('renard2-cut-spritesheet');
  assert.ok(r2);
  assert.equal(r2.renderer, 'sprite_cut');
  assert.equal(r2.fallbackSilhouette, 'backpackFox2');
  assert.equal(r2.spriteCut.frameWidth, 153);
  assert.equal(r2.spriteCut.frameHeight, 160);
  assert.equal(r2.spriteCut.pixelated, true);
  const walk = r2.spriteCut.stateFrames.walking;
  assert.ok(Array.isArray(walk.srcs));
  assert.ok(walk.srcs.length >= 2);
  assert.ok(walk.srcs.every((u) => String(u).startsWith('/assets/mascots/renard2-cut/frames/')));
  const states = getVisitMascotSupportedStates('renard2-cut-spritesheet');
  assert.ok(states.includes('idle'));
  assert.ok(states.includes('walking'));
});

test('catalogue inclut gnome1 sprite_cut (planche pixel art découpée)', async () => {
  const { getVisitMascotById, getVisitMascotSupportedStates } = await loadModule();
  const gnome = getVisitMascotById('gnome1');
  assert.ok(gnome);
  assert.equal(gnome.renderer, 'sprite_cut');
  assert.equal(gnome.fallbackSilhouette, 'gnome');
  assert.equal(gnome.spriteCut.frameWidth, 113);
  assert.equal(gnome.spriteCut.frameHeight, 173);
  assert.equal(gnome.spriteCut.pixelated, true);
  const idle = gnome.spriteCut.stateFrames.idle;
  assert.ok(Array.isArray(idle.srcs));
  assert.equal(idle.srcs.length, 3);
  assert.ok(idle.srcs.every((u) => String(u).startsWith('/assets/mascots/gnome1/frames/')));
  const states = getVisitMascotSupportedStates('gnome1');
  for (const wanted of ['idle', 'walking', 'celebrate', 'talk', 'running']) {
    assert.ok(states.includes(wanted), `gnome1 etat manquant: ${wanted}`);
  }
});
