'use strict';

/**
 * Les musiques de Gnomes & Licornes (audit des sons du 28/12/2026, § 4) : toute piste que le jeu
 * peut jouer est déclarée dans `data/gl/audio-pack/PISTES.json` (outil, identifiant, date,
 * licence) et mesurée dans `src/gl/utils/glPistesAudio.js`. Aucune base requise.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, statSync } = require('node:fs');
const { join } = require('node:path');
const registre = require('../data/gl/audio-pack/PISTES.json');

const declarees = new Map(registre.pistes.flatMap((p) => p.cles.map((cle) => [cle, p])));

test('chaque piste déclarée dit d’où elle vient et sous quelle licence', () => {
  for (const p of registre.pistes) {
    const nom = p.cles[0];
    assert.ok(p.outil, `${nom} : outil`);
    assert.ok(p.identifiant, `${nom} : identifiant`);
    // Une archive de musée n'a pas toujours de date : on l'écrit, et sa fiche (`source`) en répond.
    if (p.creeLe === 'inconnue') assert.ok(p.source, `${nom} : ni date ni fiche`);
    else assert.match(p.creeLe, /^\d{4}-\d{2}-\d{2}$/, `${nom} : date`);
    assert.ok(registre.licences[p.licence], `${nom} : licence « ${p.licence} » inconnue`);
    if (p.licence.startsWith('cc-by')) assert.ok(p.credit, `${nom} : crédit obligatoire`);
    if (p.fichier) assert.ok(existsSync(join(__dirname, '..', p.fichier)), p.fichier);
  }
  assert.equal(
    declarees.size,
    registre.pistes.reduce((n, p) => n + p.cles.length, 0),
    'une clé est déclarée deux fois',
  );
});

test('toute piste que le jeu peut choisir est déclarée et mesurée', async () => {
  const { toutesLesClesAudio } = await import('../src/gl/utils/resolvePlateauAudioSlug.js');
  const { mesuresDeLaPiste, lectureDeLaPiste, GL_MUSIQUE_NIVEAU_LUFS } =
    await import('../src/gl/utils/glPistesAudio.js');
  for (const cle of toutesLesClesAudio()) {
    const p = declarees.get(cle);
    assert.ok(p, `${cle} : absente de PISTES.json`);
    const m = mesuresDeLaPiste(cle);
    assert.ok(m, `${cle} : jamais mesurée`);
    assert.equal(m.lufs, p.lufs, `${cle} : niveau différent dans les deux fichiers`);
    assert.ok(m.debut >= 0 && m.fin > m.debut && m.fin <= p.dureeSecondes + 0.1, `${cle} : bornes`);
    // Toutes sortent au même niveau, sans être amplifiées.
    const { gain } = lectureDeLaPiste(cle);
    assert.ok(gain > 0 && gain < 1);
    assert.ok(Math.abs(m.lufs + 20 * Math.log10(gain) - GL_MUSIQUE_NIVEAU_LUFS) < 0.01);
  }
});

test('deux pistes par milieu du voyage, la même jamais deux fois', async () => {
  const { resolvePlateauAudioSlugs } = await import('../src/gl/utils/resolvePlateauAudioSlug.js');
  const cles = [...declarees.keys()].filter((c) => !c.startsWith('intro:'));
  for (const [plateau, biome] of [
    [1, 'jungle_afc'],
    [1, 'savane'],
    [2, 'sahara'],
    [2, 'foret_mediterraneenne'],
    [3, 'foret_caducifoliee'],
    [3, 'landes'],
    [4, 'taiga'],
    [4, 'toundra_ete'],
    [4, 'toundra_hiver'],
  ]) {
    const pistes = resolvePlateauAudioSlugs(plateau, biome, null, cles).map((c) =>
      declarees.get(c),
    );
    assert.equal(pistes.length, 2, biome);
    assert.notEqual(pistes[0].identifiant, pistes[1].identifiant, biome);
  }
  assert.deepEqual(resolvePlateauAudioSlugs(1, 'savane', null, []), []);
});

test('paysage sonore : chaque milieu joué a le sien, léger, déclaré, et ses mentions se voient', async () => {
  const { PAYSAGES } = await import('../src/gl/utils/glPaysageSonore.js');
  assert.deepEqual(Object.keys(PAYSAGES).sort(), [
    'foret_caducifoliee',
    'foret_mediterraneenne',
    'jungle_afc',
    'landes',
    'sahara',
    'savane',
    'taiga',
    'toundra_ete',
    'toundra_hiver',
  ]);
  for (const paysage of Object.values(PAYSAGES)) {
    for (const son of [paysage.fond, ...paysage.sons]) {
      const p = declarees.get(`paysage:${son.cle}`);
      assert.ok(p, `${son.cle} : absent de PISTES.json`);
      assert.equal(p.fichier, `public${son.url}`);
      // Chargés en mémoire à la projection : courts et légers.
      assert.ok(statSync(join(__dirname, '..', p.fichier)).size < 400_000, `${son.cle} : poids`);
      assert.ok(p.dureeSecondes < 60, `${son.cle} : durée`);
      assert.ok(son.gain > 0 && son.gain <= 1, `${son.cle} : gain`);
      if (son.boucle) assert.ok(son.boucle.fin < p.dureeSecondes, `${son.cle} : boucle`);
      // Discret : un animal ne passe que quelques secondes, fondu de fin compris dans le fichier.
      if (son.passage) {
        const { debut, fin } = son.passage;
        assert.ok(fin - debut >= 2 && fin - debut <= 9, `${son.cle} : passage`);
        assert.ok(debut >= 0 && fin + 1.5 <= p.dureeSecondes, `${son.cle} : passage hors fichier`);
      }
      if (p.licence.startsWith('cc-by')) {
        // La mention montrée nomme la même licence, et l'auteur déclaré.
        const nom = p.licence === 'cc-by-sa' ? /, CC BY-SA 3\.0,/ : /, CC BY 4\.0,/;
        assert.match(son.credit || '', nom, `${son.cle} : mention`);
        assert.ok(son.credit.includes(` : ${p.credit.split(',')[0]},`), `${son.cle} : auteur`);
      } else assert.equal(son.credit || null, null, `${son.cle} : mention de trop`);
      if (p.licence !== 'maison')
        assert.match(p.source || '', /^https:\/\//, `${son.cle} : source`);
    }
  }
});

test('sons enregistrés du jeu : déclarés, libres de droits, courts, légers et au même niveau', async () => {
  const { GL_SONS_ENREGISTRES, urlDuSon } = await import('../src/gl/utils/glSonsEnregistres.js');
  const cles = Object.keys(GL_SONS_ENREGISTRES);
  assert.deepEqual(
    [...declarees.keys()].filter((c) => c.startsWith('son:')).sort(),
    cles.map((c) => `son:${c}`).sort(),
  );
  let poids = 0;
  for (const cle of cles) {
    const p = declarees.get(`son:${cle}`);
    assert.equal(p.fichier, `public${urlDuSon(cle)}`);
    assert.equal(p.licence, 'cc0', `${cle} : aucun crédit n’est montré, seul le CC0 convient`);
    assert.match(p.source || '', /^https:\/\/freesound\.org\/s\/\d+\/$/, `${cle} : source`);
    assert.equal(p.dureeSecondes, GL_SONS_ENREGISTRES[cle], `${cle} : durée`);
    assert.ok(p.dureeSecondes <= 2.1, `${cle} : trop long`);
    assert.ok(Math.abs(p.lufs + 20) <= 1.6, `${cle} : niveau`);
    poids += statSync(join(__dirname, '..', p.fichier)).size;
  }
  // Tous chargés au premier toucher d'une tablette.
  assert.ok(poids < 260_000, `${poids} octets`);
});
