'use strict';

/**
 * Olu dit la phrase qui correspond à ce qui s'est passé (plan « le tour au tableau » du
 * 14/12/2026, lot L1 ; audit `docs/AUDIT_GL_TABLEAU_TABLETTE_2026-12-14.md` § 5.5) — contrôle du
 * corpus `data/gl/tenir/olu-lignes.json` et de son jumeau `exemple/`.
 *
 * - toute ligne active des moments où une phrase pourrait contredire l'évènement
 *   (`MOMENTS_A_QUAND` : jet, question, fouille, tenir, voile, sort, sonde) porte un `quand` ;
 * - tout `quand` n'utilise que les clés de `QUAND_CLES` et se valide comme à l'import ;
 * - un `quand.evenement` est un évènement qui porte bien le moment de la ligne
 *   (`EVENT_MOMENTS`) — sinon la ligne ne se dirait jamais ;
 * - un `quand.sort` est un sort du catalogue ;
 * - les nouveaux moments ont leurs lignes ; `{case}` ne sert qu'au moment `arrivee`.
 *
 * Contrôle statique, sans base : il tourne dans l'étape CI « Contenu pédagogique ».
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  QUAND_CLES,
  MOMENTS_A_QUAND,
  validerQuand,
  ligneConvient,
} = require('../../lib/shared/glOluQuandCore');
const { EVENT_MOMENTS } = require('../../lib/glTenirOlu');
const { findForbiddenString } = require('../../lib/shared/glGardeFousCore');

const DIR = path.join(__dirname, '..', '..', 'data', 'gl', 'tenir');
const FICHIERS = ['olu-lignes.json', path.join('exemple', 'olu-lignes.json')];
const lire = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')).lignes;
const actives = (lignes) => lignes.filter((l) => l.actif !== false);
const CODES_SORTS = new Set(
  JSON.parse(fs.readFileSync(path.join(DIR, 'sorts.json'), 'utf8')).sorts.map((s) => s.code),
);

for (const fichier of FICHIERS) {
  test(`${fichier} : toute ligne active de ${MOMENTS_A_QUAND.join(', ')} porte un quand`, () => {
    const sans = actives(lire(fichier))
      .filter((l) => MOMENTS_A_QUAND.includes(l.moment))
      .filter((l) => !l.quand || !Object.keys(l.quand).length)
      .map((l) => l.id);
    assert.deepEqual(sans, [], `lignes sans quand : ${sans.join(', ')}`);
  });

  test(`${fichier} : tout quand n'utilise que QUAND_CLES et se valide`, () => {
    const erreurs = [];
    for (const l of lire(fichier)) {
      if (l.quand == null) continue;
      for (const cle of Object.keys(l.quand)) {
        if (!QUAND_CLES.includes(cle)) erreurs.push(`${l.id} : clé ${cle}`);
      }
      for (const e of validerQuand(l.quand).erreurs) erreurs.push(`${l.id} : ${e}`);
    }
    assert.deepEqual(erreurs, []);
  });

  test(`${fichier} : un quand.evenement porte le moment de sa ligne ; un quand.sort existe`, () => {
    const erreurs = [];
    for (const l of lire(fichier)) {
      const q = l.quand || {};
      for (const e of [].concat(q.evenement ?? [])) {
        if (EVENT_MOMENTS[e] !== l.moment) {
          erreurs.push(`${l.id} : ${e} porte « ${EVENT_MOMENTS[e] ?? 'rien'} », pas ${l.moment}`);
        }
      }
      for (const code of [].concat(q.sort ?? [])) {
        if (!CODES_SORTS.has(code)) erreurs.push(`${l.id} : sort ${code} inconnu`);
      }
    }
    assert.deepEqual(erreurs, []);
  });

  test(`${fichier} : variables tirées du texte ; {case} au seul moment arrivee ; aucun mot interdit`, () => {
    for (const l of lire(fichier)) {
      const trouvees = [...l.texte.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
      assert.deepEqual([...new Set(trouvees)].sort(), [...(l.variables || [])].sort(), l.id);
      for (const v of trouvees) assert.ok(['equipe', 'n', 'biome', 'case'].includes(v), l.id);
      if (trouvees.includes('case')) assert.equal(l.moment, 'arrivee', l.id);
      assert.equal(findForbiddenString(l.texte), null, l.id);
    }
  });
}

test('les moments du tour au tableau ont leurs lignes (main, question posée, arrivée, sonde, camp)', () => {
  const lignes = actives(lire('olu-lignes.json'));
  const du = (moment) => lignes.filter((l) => l.moment === moment);
  for (const moment of ['main', 'question_posee', 'arrivee', 'camp']) {
    assert.ok(du(moment).length >= 2, `${moment} : au moins deux lignes`);
  }
  // `olu-51` (« On peut passer, mais c'est moins drôle ») est éteinte depuis la relecture de la
  // vague 1 : il reste deux lignes de péripétie, plus le repli de l'écran.
  assert.ok(du('peripetie').length >= 2, 'péripétie : deux lignes au moins');
  assert.ok(
    du('arrivee').every((l) => l.texte.includes('{case}')),
    'une ligne d’arrivée nomme la case',
  );
  // La sonde (une par verdict : une sonde ne dit jamais `zone`, `verdictDeSonde`).
  for (const verdict of ['froid', 'tiede', 'chaud']) {
    const evt = { eventType: 'chasse_sonde', teamId: 1, payload: { verdict } };
    const dites = du('sonde').filter((l) => ligneConvient(l.quand, evt));
    assert.equal(dites.length, 1, `sonde ${verdict} : une ligne`);
  }
});

test('une fouille, une réponse, un dé gris : jamais une ligne qui contredit l’évènement', () => {
  const lignes = actives(lire('olu-lignes.json'));
  const dites = (eventType, payload) =>
    lignes
      .filter((l) => l.moment === EVENT_MOMENTS[eventType])
      .filter((l) => ligneConvient(l.quand, { eventType, teamId: 1, payload }))
      .map((l) => l.texte);
  for (const t of dites('fouille', { verdict: 'froid' }))
    assert.doesNotMatch(t, /Chaud|Brûlant|Tiède/);
  for (const t of dites('fouille', { verdict: 'chaud' })) assert.doesNotMatch(t, /Froid|Tiède/);
  for (const t of dites('qcm_answer', { correct: false })) assert.doesNotMatch(t, /Juste/);
  for (const t of dites('qcm_answer', { correct: true }))
    assert.doesNotMatch(t, /Pas cette fois|Pas encore/);
  for (const t of dites('voile_avance', { total: 3 })) assert.doesNotMatch(t, /dort|recule/);
  for (const t of dites('dice_roll', { faces: [2, 3], total: 5 })) assert.doesNotMatch(t, /Double/);
  assert.ok(dites('fouille', { verdict: 'froid' }).length > 0);
  assert.ok(dites('qcm_answer', { correct: true }).length > 0);
});
