import { describe, test, expect } from 'vitest';
import {
  splitMarkdownByBiomes,
  buildEcosystemSections,
} from '../../src/gl/utils/glEcosystemSections.js';

describe('splitMarkdownByBiomes', () => {
  test('retourne le texte entier pour un seul biome', () => {
    const biomes = [{ slug: 'sahara', nom: 'Désert chaud (Sahara)' }];
    const map = splitMarkdownByBiomes('## Biotope\n\nChaleur extrême', biomes);
    expect(map.get('sahara')).toBe('## Biotope\n\nChaleur extrême');
  });

  test('répartit les sections ## par nom de biome (ancien format)', () => {
    const biomes = [
      { slug: 'sahara', nom: 'Désert chaud (Sahara)' },
      { slug: 'jungle_afc', nom: "Jungle d'Afrique centrale" },
    ];
    const markdown = [
      'Intro commune',
      '## Désert chaud (Sahara)',
      'Milieu aride.',
      "## Jungle d'Afrique centrale",
      'Milieu humide.',
    ].join('\n\n');
    const map = splitMarkdownByBiomes(markdown, biomes);
    expect(map.get('sahara')).toMatch(/Intro commune/);
    expect(map.get('sahara')).toMatch(/Milieu aride/);
    expect(map.get('jungle_afc')).toMatch(/Milieu humide/);
    // Le titre qui redit exactement le nom de l'onglet n'est plus recopié en paragraphe nu.
    expect(map.get('sahara')).toBe('Intro commune\n\nMilieu aride.');
    expect(map.get('jungle_afc')).toBe('Milieu humide.');
  });
});

/*
 * Décision B1 (24/11) : sur un plateau à deux biomes, chaque onglet montre le texte de son biome.
 * Jeux d'essai : extraits abrégés, de même structure, de `data/gl/sim/contenu-prod-2026-11-07.json`
 * (instantané du contenu de prod du 7/11, `gl_chapters.biotope_markdown` et `biocenose_markdown`,
 * chapitres 3 à 7). Images de préambule : `<img>` et légende en deux paragraphes au plateau 1 ;
 * `![…](…)` et légende sur la ligne suivante, sans ligne vide, aux plateaux 3 et 4.
 */
const BIOTOPE = '## Le biotope — milieu de vie';
const BIOCENOSE = '## La biocénose — communauté du vivant';
const img = (file, alt) =>
  `<img src="/uploads/media-library/image/${file}" alt="${alt}" class="gl-content-image" data-gl-frame='{"aspectRatio":"auto","objectFit":"cover"}' loading="lazy" />`;
const md = (file, alt) => `![${alt}](/uploads/media-library/image/${file})`;

const PLATEAU_1 = {
  biomes: [
    { slug: 'jungle_afc', nom: "Jungle d'Afrique centrale" },
    { slug: 'savane', nom: 'Savane tropicale' },
  ],
  biotope: [
    img('gl-biome-jungle-afc-scene-liane.png', "La jungle d'Afrique centrale"),
    '  ',
    "*La jungle d'Afrique centrale.*",
    '',
    img('gl-biome-savane-01.png', 'La savane africaine'),
    '  ',
    '*La savane africaine.*',
    '',
    BIOTOPE,
    '',
    "### Jungle d'Afrique centrale",
    '',
    "Sur l'équateur, il pleut presque chaque jour et il ne fait jamais froid (*climat équatorial*).",
    '',
    '### Savane',
    '',
    'Plus au sud, sous un ciel qui ne connaît pas l’hiver, deux saisons seulement (*climat tropical*).',
  ].join('\n'),
  biocenose: [
    BIOCENOSE,
    '',
    "### Jungle d'Afrique centrale",
    '',
    'Une *biodiversité* immense : sur un seul arbre, plus d’espèces d’insectes que dans toute une forêt tempérée.',
    '',
    '### Savane',
    '',
    'Des hardes de gnous et de zèbres broutent l’herbe (*herbivores*).',
    '',
    img('gl-coupe-savane-sol.png', "Coupe de la savane : la vie sous l'herbe"),
    '',
    "*Coupe de la savane : la vie sous l'herbe.*",
  ].join('\n'),
};

const PLATEAU_2 = {
  biomes: [
    { slug: 'sahara', nom: 'Désert chaud (Sahara)' },
    { slug: 'foret_mediterraneenne', nom: 'Forêt méditerranéenne' },
  ],
  biotope: [
    BIOTOPE,
    '',
    '### Le Sahara',
    '',
    img('gl-biome-sahara-01.png', 'Le Sahara'),
    '',
    'Là où l’eau cachée remonte à la surface (*nappe phréatique*), l’oasis verdit.',
    '',
    '### Forêt méditerranéenne',
    '',
    img('gl-biome-foret-mediterraneenne-01.png', 'La forêt méditerranéenne'),
    '',
    'Un climat étrange : l’hiver est doux et humide, l’été brûlant et sec (*climat méditerranéen*).',
  ].join('\n'),
  biocenose: [
    BIOCENOSE,
    '',
    '### Le Sahara',
    '',
    'La vie y résiste à condition de ruser : le fennec ne sort qu’à la nuit (*nocturne*).',
    '',
    img('gl-coupe-sahara-sol.png', 'Coupe du désert : la vie cachée sous le sable'),
    '',
    '***Coupe du désert : la vie cachée sous le sable.***',
    '',
    '### Forêt méditerranéenne',
    '',
    'Des feuilles petites, dures, vernies (*sclérophylles*).',
  ].join('\n'),
};

const PLATEAU_3 = {
  biomes: [
    { slug: 'foret_caducifoliee', nom: 'Forêt caducifoliée tempérée' },
    { slug: 'landes', nom: 'Landes atlantiques' },
  ],
  biotope: [
    md('gl-biome-foret-caducifoliee-scene-cerf.png', 'La forêt caducifoliée'),
    '*La forêt caducifoliée.*',
    '',
    md('gl-biome-landes-scene.png', 'Les landes atlantiques'),
    '*Les landes atlantiques.*',
    '',
    BIOTOPE,
    '',
    '### Forêt caducifoliée',
    'Au sol, un tapis de feuilles mortes se transforme en terre noire et grasse (*humus*).',
    '',
    '### Landes atlantiques',
    'Par endroits, l’eau stagne et les plantes mortes s’accumulent sans pourrir (*tourbière*).',
  ].join('\n'),
  biocenose: [
    BIOCENOSE,
    '',
    '### Forêt caducifoliée',
    'Le cerf brame en octobre, le sanglier retourne la terre.',
    '',
    '### Landes atlantiques',
    'Un océan bas de bruyères et d’ajoncs (*callune*).',
  ].join('\n'),
};

const PLATEAU_4 = {
  biomes: [
    { slug: 'taiga', nom: 'Taïga (forêt boréale)' },
    { slug: 'toundra', nom: 'Toundra arctique' },
  ],
  biotope: [
    md('gl-biome-taiga-scene-voyage.png', 'La taïga'),
    '*La taïga.*',
    '',
    md('gl-biome-toundra-scene-ete.png', 'La toundra — été polaire'),
    '*La toundra — été polaire.*',
    '',
    md('gl-biome-toundra-scene-ours-blanc.png', 'La toundra — nuit polaire'),
    '*La toundra — nuit polaire.*',
    '',
    BIOTOPE,
    '',
    '### Taïga',
    'La plus vaste forêt du monde, une ceinture sombre de conifères (*forêt boréale*).',
    '',
    '### La limite des arbres',
    'Plus au nord, la forêt s’éclaircit, les épicéas rapetissent et se tordent, puis s’arrêtent net.',
    '',
    '### Toundra — été polaire',
    'Trop de froid, trop de vent, et une terre gelée en permanence (*pergélisol*).',
    '',
    '### Toundra — nuit polaire',
    'Puis le soleil se couche et ne revient plus (*nuit polaire*).',
  ].join('\n'),
  biocenose: [
    BIOCENOSE,
    '',
    '### Taïga',
    'Sapins et épicéas gardent leurs aiguilles toute l’année (*conifères* persistants).',
    '',
    '### Toundra — été polaire',
    'Des tapis de mousses, de lichens et de minuscules fleurs surgissent.',
    '',
    '### Toundra — nuit polaire',
    'L’ours blanc n’hiberne pas : il chasse le phoque sur la banquise (*prédateur*).',
  ].join('\n'),
};

/** Lignes non vides de l'entrée, hors titres de biome exacts (retirés : l'onglet porte le nom). */
function lignesAttendues(markdown, titresRetires) {
  return markdown
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => !titresRetires.includes(l));
}

function expectAucunTextePerdu(markdown, map, titresRetires) {
  const tout = [...map.values()].join('\n');
  for (const ligne of lignesAttendues(markdown, titresRetires)) {
    expect(tout, `ligne perdue : ${ligne.slice(0, 60)}`).toContain(ligne);
  }
}

describe('splitMarkdownByBiomes — format des chapitres (titre commun, puis ### par biome)', () => {
  test('plateau 1 : le texte de la savane est dans la savane, pas dans la jungle', () => {
    const { biomes, biotope, biocenose } = PLATEAU_1;
    const bio = splitMarkdownByBiomes(biotope, biomes);
    const cen = splitMarkdownByBiomes(biocenose, biomes);
    expect(bio.get('savane')).toContain('Plus au sud');
    expect(cen.get('savane')).toContain('gnous');
    expect(bio.get('jungle_afc')).not.toContain('Plus au sud');
    expect(cen.get('jungle_afc')).not.toContain('gnous');
    expect(bio.get('jungle_afc')).toContain('climat équatorial');
    // L'image de la savane du préambule et sa légende vont dans la savane.
    expect(bio.get('savane')).toContain('gl-biome-savane-01.png');
    expect(bio.get('savane')).toContain('*La savane africaine.*');
    expect(bio.get('jungle_afc')).not.toContain('gl-biome-savane-01.png');
    expect(bio.get('jungle_afc')).not.toContain('La savane africaine');
    expect(bio.get('jungle_afc')).toContain('gl-biome-jungle-afc-scene-liane.png');
    // Les deux parts du biotope commencent par le titre commun ; celles de la biocénose aussi.
    expect(bio.get('jungle_afc').startsWith(BIOTOPE)).toBe(true);
    expect(bio.get('savane').startsWith(BIOTOPE)).toBe(true);
    expect(cen.get('jungle_afc').startsWith(BIOCENOSE)).toBe(true);
    expect(cen.get('savane').startsWith(BIOCENOSE)).toBe(true);
    // Les titres qui redisent le nom de l'onglet sont retirés.
    expect(bio.get('savane')).not.toMatch(/^#+\s*Savane\s*$/m);
    expect(bio.get('jungle_afc')).not.toMatch(/Jungle d'Afrique centrale$/m);
    const retires = ["### Jungle d'Afrique centrale", '### Savane'];
    expectAucunTextePerdu(biotope, bio, retires);
    expectAucunTextePerdu(biocenose, cen, retires);
  });

  test('plateau 2 : « nappe phréatique » au Sahara, « sclérophylles » en forêt', () => {
    const { biomes, biotope, biocenose } = PLATEAU_2;
    const bio = splitMarkdownByBiomes(biotope, biomes);
    const cen = splitMarkdownByBiomes(biocenose, biomes);
    expect(bio.get('sahara')).toContain('nappe phréatique');
    expect(bio.get('foret_mediterraneenne')).not.toContain('nappe phréatique');
    expect(cen.get('foret_mediterraneenne')).toContain('sclérophylles');
    expect(cen.get('sahara')).not.toContain('sclérophylles');
    expect(cen.get('sahara')).toContain('gl-coupe-sahara-sol.png');
    expect(cen.get('foret_mediterraneenne')).not.toContain('gl-coupe-sahara-sol.png');
    // « Le Sahara » ne redit pas exactement le nom de l'onglet : il reste en ###.
    expect(bio.get('sahara')).toContain('### Le Sahara');
    expect(bio.get('foret_mediterraneenne')).not.toContain('### Forêt méditerranéenne');
    const retires = ['### Forêt méditerranéenne'];
    expectAucunTextePerdu(biotope, bio, retires);
    expectAucunTextePerdu(biocenose, cen, retires);
  });

  test('plateau 3 : « humus » côté forêt, « tourbière » côté landes (légende sans ligne vide)', () => {
    const { biomes, biotope, biocenose } = PLATEAU_3;
    const bio = splitMarkdownByBiomes(biotope, biomes);
    const cen = splitMarkdownByBiomes(biocenose, biomes);
    expect(bio.get('foret_caducifoliee')).toContain('humus');
    expect(bio.get('landes')).not.toContain('humus');
    expect(bio.get('landes')).toContain('tourbière');
    expect(bio.get('foret_caducifoliee')).not.toContain('tourbière');
    expect(bio.get('landes')).toContain('gl-biome-landes-scene.png');
    expect(bio.get('landes')).toContain('*Les landes atlantiques.*');
    expect(bio.get('foret_caducifoliee')).not.toContain('gl-biome-landes-scene.png');
    expect(cen.get('landes')).toContain('callune');
    expect(cen.get('foret_caducifoliee')).not.toContain('callune');
    const retires = ['### Forêt caducifoliée', '### Landes atlantiques'];
    expectAucunTextePerdu(biotope, bio, retires);
    expectAucunTextePerdu(biocenose, cen, retires);
  });

  test('plateau 4 : la limite des arbres dans la taïga, les deux toundras gardées en ###', () => {
    const { biomes, biotope, biocenose } = PLATEAU_4;
    const bio = splitMarkdownByBiomes(biotope, biomes);
    const cen = splitMarkdownByBiomes(biocenose, biomes);
    expect(bio.get('taiga')).toContain('### La limite des arbres');
    expect(bio.get('taiga')).toContain('les épicéas rapetissent');
    expect(bio.get('toundra')).not.toContain('La limite des arbres');
    for (const part of [bio.get('toundra'), cen.get('toundra')]) {
      expect(part).toContain('### Toundra — été polaire');
      expect(part).toContain('### Toundra — nuit polaire');
    }
    expect(bio.get('taiga')).not.toContain('Toundra');
    // Les deux images de la toundra du préambule vont dans la toundra.
    expect(bio.get('toundra')).toContain('gl-biome-toundra-scene-ete.png');
    expect(bio.get('toundra')).toContain('gl-biome-toundra-scene-ours-blanc.png');
    expect(bio.get('taiga')).not.toContain('gl-biome-toundra');
    expect(bio.get('taiga')).toContain('gl-biome-taiga-scene-voyage.png');
    expect(bio.get('taiga').startsWith(BIOTOPE)).toBe(true);
    expect(bio.get('toundra').startsWith(BIOTOPE)).toBe(true);
    const retires = ['### Taïga'];
    expectAucunTextePerdu(biotope, bio, retires);
    expectAucunTextePerdu(biocenose, cen, retires);
  });

  test('un biome seul (chapitre 7) : texte entier inchangé', () => {
    const markdown = [
      md('gl-biome-toundra-scene-ete.png', 'La toundra — été polaire'),
      '*La toundra — été polaire.*',
      '',
      BIOTOPE,
      '',
      '### Toundra — été polaire',
      'Une plaine rase.',
      '',
      '### Toundra — hiver polaire',
      'Une étendue blanche.',
    ].join('\n');
    const map = splitMarkdownByBiomes(markdown, [{ slug: 'toundra', nom: 'Toundra arctique' }]);
    expect(map.get('toundra')).toBe(markdown);
  });
});

describe('buildEcosystemSections', () => {
  test('sans biome catalogue : une section générique', () => {
    const sections = buildEcosystemSections([], 'Biotope A', 'Biocénose B');
    expect(sections).toHaveLength(1);
    expect(sections[0]).toMatchObject({
      slug: null,
      nom: 'Écosystème',
      biotopeMarkdown: 'Biotope A',
      biocenoseMarkdown: 'Biocénose B',
    });
  });

  test('plusieurs biomes : une section par écosystème', () => {
    const sections = buildEcosystemSections(
      [
        { slug: 'sahara', nom: 'Désert chaud (Sahara)' },
        { slug: 'jungle_afc', nom: "Jungle d'Afrique centrale" },
      ],
      '## Désert chaud (Sahara)\n\nSec',
      "## Jungle d'Afrique centrale\n\nHumide",
    );
    expect(sections).toHaveLength(2);
    expect(sections[0].biotopeMarkdown).toMatch(/Sec/);
    expect(sections[1].biocenoseMarkdown).toMatch(/Humide/);
  });

  test('plateau 1 au format des chapitres : la savane a son biotope et sa biocénose', () => {
    const sections = buildEcosystemSections(
      PLATEAU_1.biomes,
      PLATEAU_1.biotope,
      PLATEAU_1.biocenose,
    );
    const savane = sections.find((s) => s.slug === 'savane');
    expect(savane.biotopeMarkdown).toContain('Plus au sud');
    expect(savane.biocenoseMarkdown).toContain('gnous');
  });
});
