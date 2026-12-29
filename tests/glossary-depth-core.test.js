'use strict';

/** Les valeurs recopiées dans le premier écran de G&L suivent les référentiels partagés. */

const { test } = require('node:test');
const assert = require('node:assert/strict');

test('les profondeurs du cœur sont celles du référentiel, dans le même ordre', async () => {
  const { GLOSSARY_DEPTHS } = await import('../src/shared/glossary/glossaryDepthCore.js');
  const { GLOSSARY_NIVEAU_ENUM } = await import('../src/shared/enums/pedagoEnums.js');
  assert.deepEqual([...GLOSSARY_DEPTHS], [...GLOSSARY_NIVEAU_ENUM.values]);
});

test('un joueur de G&L suit la règle de ForetMap pour la 6e, le prof voit tout', async () => {
  const { glGlossaryDepthMax } = await import('../src/gl/utils/glGlossaryDepth.js');
  const { palierRuleFor } = await import('../src/shared/pedagoVisibilityCore.js');
  assert.equal(
    glGlossaryDepthMax(),
    palierRuleFor('glossary_depth_max', { etape: 'college', niveau: 'cycle3' }),
  );
  assert.equal(glGlossaryDepthMax(true), null);
});
