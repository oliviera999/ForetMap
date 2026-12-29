'use strict';

/**
 * « Écouter » sur la fiche espèce : chaque enregistrement existe, reste léger, porte une licence
 * libre et son crédit, et ne répond qu'au nom scientifique de **son** espèce. Aucune base requise.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readdirSync, statSync } = require('node:fs');
const { join } = require('node:path');
const pistesGl = require('../data/gl/audio-pack/PISTES.json');

const PUBLIC = join(__dirname, '..', 'public');
const DOSSIER = '/sons/especes/';

async function charger() {
  const { SPECIES_SOUNDS, SOUND_LICENCES } = await import('../src/constants/speciesSounds.js');
  const { findSpeciesSound } = await import('../src/utils/speciesSound.js');
  return { SPECIES_SOUNDS, SOUND_LICENCES, findSpeciesSound };
}

test('chaque son : fichier présent et léger, licence libre, auteur et source', async () => {
  const { SPECIES_SOUNDS, SOUND_LICENCES } = await charger();
  // Ni usage non commercial (NC) ni interdiction de modifier (ND) : les extraits sont montés.
  assert.deepEqual(Object.keys(SOUND_LICENCES).sort(), ['cc-by', 'cc-by-sa', 'cc0']);
  for (const s of SPECIES_SOUNDS) {
    const fichier = join(PUBLIC, s.url);
    assert.ok(existsSync(fichier), `${s.id} : ${s.url} absent`);
    assert.ok(statSync(fichier).size <= 500 * 1024, `${s.id} : plus de 500 Ko`);
    assert.ok(SOUND_LICENCES[s.licence], `${s.id} : licence « ${s.licence} »`);
    assert.ok(s.auteur && s.quoi, `${s.id} : auteur ou description manquant`);
    assert.match(s.source, /^https:\/\/www\.inaturalist\.org\/observations\/\d+$/, s.id);
    assert.ok(s.fichiersSources.length > 0, `${s.id} : enregistrement d'origine`);
    assert.ok(s.duree > 0 && s.duree <= 45, `${s.id} : durée`);
    if (s.extrait) {
      const [debut, fin] = s.extrait;
      assert.ok(debut >= 0 && fin > debut && fin <= s.duree, `${s.id} : extrait hors du fichier`);
    }
  }
});

test('aucune espèce en double, aucun corvidé, aucun fichier orphelin', async () => {
  const { SPECIES_SOUNDS } = await charger();
  const noms = SPECIES_SOUNDS.flatMap((s) => s.noms);
  assert.equal(new Set(noms).size, noms.length);
  assert.equal(new Set(SPECIES_SOUNDS.map((s) => s.id)).size, SPECIES_SOUNDS.length);
  for (const nom of noms) {
    assert.match(nom, /^[A-Z][a-z]+ [a-z]+( [a-z]+)?$/, `${nom} : nom d'espèce complet attendu`);
    assert.doesNotMatch(nom, /^(Corvus|Coloeus|Pica|Garrulus|Pyrrhocorax|Nucifraga|Cyanopica) /);
  }
  const declares = SPECIES_SOUNDS.map((s) => s.url).filter((u) => u.startsWith(DOSSIER));
  const presents = readdirSync(join(PUBLIC, DOSSIER)).map((f) => DOSSIER + f);
  assert.deepEqual(presents.sort(), declares.sort());
});

test('un son repris de Gnomes & Licornes garde les crédits de son registre', async () => {
  const { SPECIES_SOUNDS } = await charger();
  for (const s of SPECIES_SOUNDS) {
    assert.equal(Boolean(s.piste), !s.url.startsWith(DOSSIER), `${s.id} : origine du fichier`);
    if (!s.piste) continue;
    const p = pistesGl.pistes.find((x) => x.cles.includes(s.piste));
    assert.ok(p, `${s.piste} : absente de PISTES.json`);
    assert.equal(`public${s.url}`, p.fichier);
    assert.equal(s.licence, p.licence);
    assert.equal(s.source, p.source);
    assert.equal(s.duree, p.dureeSecondes);
    assert.equal(p.identifiant, `sound ${s.fichiersSources[0]}`);
    if (p.credit) assert.ok(p.credit.startsWith(`${s.auteur}, `), `${s.id} : auteur`);
  }
});

test('la correspondance se fait par nom scientifique, jamais par nom commun ni par genre', async () => {
  const { findSpeciesSound } = await charger();
  const id = (plant) => findSpeciesSound(plant)?.id ?? null;
  assert.equal(id({ scientific_name: 'Turdus merula' }), 'merle-noir');
  assert.equal(id({ scientific_name: ' turdus  merula ' }), 'merle-noir');
  assert.equal(id({ scientific_name: 'Turdus merula Linnaeus, 1758' }), 'merle-noir');
  assert.equal(
    id({ scientific_name: 'Hyla meridionalis (Boettger, 1874)' }),
    'rainette-meridionale',
  );
  assert.equal(
    id({
      scientific_name: 'Streptopelia senegalensis',
      accepted_scientific_name: 'Spilopelia senegalensis',
    }),
    'tourterelle-maillee',
  );
  assert.equal(id({ scientific_name: 'Apis mellifera intermissa' }), 'abeille-domestique');

  // La cigale du jardin est *Cicada orni* ; celle du jeu, *Lyristes plebejus*, chante autrement.
  assert.equal(id({ name: 'Cigale', scientific_name: 'Cicada orni' }), 'cigale-de-lorne');
  assert.equal(id({ name: 'Cigale', scientific_name: 'Lyristes plebejus' }), null);

  for (const autre of [
    'Turdus',
    'Turdus sp.',
    'Turdus philomelos',
    'Turdus merula mauritanicus',
    'Passer hispaniolensis',
    'Passer domesticus × hispaniolensis',
    'Canis lupaster',
    '',
    null,
  ]) {
    assert.equal(id({ name: 'Merle noir', scientific_name: autre }), null, String(autre));
  }
  assert.equal(findSpeciesSound(null), null);
});
