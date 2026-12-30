import fs from 'node:fs';
import path from 'node:path';
import { describe, test, expect } from 'vitest';
import {
  collectBiomeIllustrationKeys,
  markdownImageMatchesCatalogKeys,
  stripMarkdownCatalogImages,
  stripRedundantEcosystemHeadings,
  prepareEcosystemMarkdown,
  prepareEcosystemSectionMarkdown,
  renameEcosystemHeadings,
} from '../../src/gl/utils/glEcosystemMarkdown.js';
import { applyGlLegacyMediaRefs, mapMarkdownImages } from '../../src/gl/utils/glLegacyMediaUrl.js';
import { GL_BIOME_REGISTRY } from '../../src/gl/data/biomes.registry.js';
import { buildEcosystemSections } from '../../src/gl/utils/glEcosystemSections.js';

/** Les noms servis par la base : ce sont ceux du registre. */
const nomDuBiome = (slug) =>
  GL_BIOME_REGISTRY.find((b) => b.slugCanonique === slug || b.aliases.includes(slug)).nom;

describe('collectBiomeIllustrationKeys', () => {
  test('inclut les clés catalogue et alias legacy pour le Sahara', () => {
    const keys = collectBiomeIllustrationKeys('sahara', ['biome', 'realiste', 'biocenose']);
    expect(keys.has('biome_sahara')).toBe(true);
    expect(keys.has('biome-realiste_sahara')).toBe(true);
    expect(keys.has('biocenose_sahara')).toBe(true);
    expect(keys.has('biome-sahara-01')).toBe(true);
    expect(keys.has('coupe-sahara-sol')).toBe(true);
  });
});

describe('stripMarkdownCatalogImages', () => {
  test('retire une image legacy déjà affichée par le registre', () => {
    const keys = collectBiomeIllustrationKeys('sahara', ['biome', 'realiste']);
    const raw =
      'Milieu aride.\n\n![Biome](/uploads/media-library/image/gl-biome-sahara-01.png)\n\nSuite.';
    const cleaned = stripMarkdownCatalogImages(raw, keys);
    expect(cleaned).not.toMatch(/!\[/);
    expect(cleaned).toMatch(/Milieu aride/);
    expect(cleaned).toMatch(/Suite/);
  });

  test('conserve les images non liées au catalogue', () => {
    const keys = collectBiomeIllustrationKeys('sahara', ['biome']);
    const raw = 'Texte ![autre](https://example.com/photo.jpg) fin.';
    expect(stripMarkdownCatalogImages(raw, keys)).toBe(raw);
  });
});

describe('markdownImageMatchesCatalogKeys', () => {
  test('reconnaît une clé stable directe', () => {
    const keys = new Set(['biocenose_sahara']);
    expect(markdownImageMatchesCatalogKeys('biocenose_sahara', keys)).toBe(true);
  });
});

describe('stripRedundantEcosystemHeadings', () => {
  test('retire les titres ## Biotope / ## Biocénose', () => {
    const raw = '## Biotope\n\nTexte\n\n## Biocénose\n\nEspèces';
    expect(stripRedundantEcosystemHeadings(raw)).toBe('Texte\n\nEspèces');
  });
});

describe('prepareEcosystemMarkdown', () => {
  test('combine retrait titres et images catalogue', () => {
    const raw = [
      '## Biotope',
      'Description.',
      '![coupe](/uploads/media-library/image/gl-coupe-sahara-sol.png)',
    ].join('\n\n');
    const out = prepareEcosystemMarkdown(raw, 'sahara', ['biocenose']);
    expect(out).not.toMatch(/## Biotope/);
    expect(out).not.toMatch(/!\[/);
    expect(out).toMatch(/Description/);
  });
});

describe('prepareEcosystemSectionMarkdown', () => {
  test('fusionne biotope et biocénose sans titres redondants', () => {
    const out = prepareEcosystemSectionMarkdown(
      '## Biotope\n\nMilieu sec',
      '## Biocénose\n\nEspèces',
      'sahara',
      { showBiomeHero: false, showBiocenoseArt: false },
    );
    expect(out).toMatch(/Milieu sec/);
    expect(out).toMatch(/Espèces/);
    expect(out).not.toMatch(/## Biotope/);
    expect(out).not.toMatch(/## Biocénose/);
  });
});

// DEC-118 : « biotope » et « biocénose » sont des mots du cycle 4 ; l'écran d'un élève dit
// « Le milieu de vie » et « Les êtres vivants qui y vivent ». Le texte des chapitres ne change pas.
describe('renameEcosystemHeadings', () => {
  test('renomme les deux titres longs, quel que soit le tiret', () => {
    const md = [
      '## Le biotope — milieu de vie',
      'Texte',
      '## La biocénose — communauté du vivant',
      '### Le biotope - milieu de vie',
      '## La biocenose – communaute du vivant',
    ].join('\n');
    expect(renameEcosystemHeadings(md).split('\n')).toEqual([
      '## Le milieu de vie',
      'Texte',
      '## Les êtres vivants qui y vivent',
      '### Le milieu de vie',
      '## Les êtres vivants qui y vivent',
    ]);
  });

  test('ne touche ni au texte courant ni à un autre titre', () => {
    const md = '## Savane\nLe biotope — milieu de vie, dans une phrase.';
    expect(renameEcosystemHeadings(md)).toBe(md);
  });

  test('prepareEcosystemSectionMarkdown applique le renommage', () => {
    const out = prepareEcosystemSectionMarkdown(
      '## Le biotope — milieu de vie\n\nSec',
      '## La biocénose — communauté du vivant\n\nFennec',
      null,
    );
    expect(out).toContain('## Le milieu de vie');
    expect(out).toContain('## Les êtres vivants qui y vivent');
    expect(out).not.toMatch(/biotope|bioc[eé]nose/i);
  });
});

// Étape 9 des corrections visuelles : les vrais textes des chapitres 3 à 7 (prod, 24/12/2026), dont
// les chapitres 3 et 4 portent des `<img …>` (éditeur visuel) au lieu de `![…](…)`.
describe('images des biomes, textes réels', () => {
  const { chapitres } = JSON.parse(
    fs.readFileSync(
      path.join(process.cwd(), 'tests/fixtures/gl-chapitres-biomes-prod-2026-12-24.json'),
      'utf8',
    ),
  );
  /** Lignes tout en italique qui ne suivent pas une image : des légendes orphelines. */
  const legendesOrphelines = (markdown) => {
    const lignes = markdown.split('\n').filter((l) => l.trim());
    return lignes.filter(
      (l, i) =>
        /^\s*(\*{3}[^*]+\*{3}|\*[^*]+\*)\s*$/.test(l) && !/!\[|<img/i.test(lignes[i - 1] || ''),
    );
  };
  const rendre = (chapitre, resoudre) =>
    buildEcosystemSections(
      chapitre.biomes.map((slug) => ({ slug, nom: nomDuBiome(slug) })),
      chapitre.biotope_markdown,
      chapitre.biocenose_markdown,
    ).map((s) =>
      applyGlLegacyMediaRefs(
        prepareEcosystemSectionMarkdown(s.biotopeMarkdown, s.biocenoseMarkdown, s.slug, {
          showBiomeHero: true,
          showBiocenoseArt: true,
        }),
        resoudre,
      ),
    );

  test.each(chapitres.map((c) => [c.id, c]))(
    'chapitre %i : ni adresse ancienne, ni légende orpheline, le texte entier',
    (_id, chapitre) => {
      expect(chapitre.biotope_markdown).toMatch(/\/image\/gl-/);
      for (const resoudre of [
        () => null,
        (cle) => `/uploads/media-library/image/2026/${cle}.webp`,
      ]) {
        const parts = rendre(chapitre, resoudre);
        expect(parts).toHaveLength(chapitre.biomes.length);
        for (const texte of parts) {
          expect(texte).not.toMatch(/\/image\/gl-/);
          expect(legendesOrphelines(texte)).toEqual([]);
        }
        // Aucun paragraphe du chapitre ne disparaît avec une image.
        const rendu = parts.join('\n');
        const paragraphes = `${chapitre.biotope_markdown}\n${chapitre.biocenose_markdown}`
          .split('\n')
          .filter((l) => l.trim().length > 90 && !/<img|!\[/.test(l));
        expect(paragraphes.length).toBeGreaterThan(1);
        for (const p of paragraphes) expect(rendu).toContain(p.trim());
      }
    },
  );
});

describe('mapMarkdownImages', () => {
  test('lit un `<img>` quel que soit l’ordre des attributs et ne change que son adresse', () => {
    const texte = `<img alt="a > b" data-gl-frame='{"src":"x"}' src='/uploads/media-library/image/gl-biome-sahara-01.png' loading="lazy" />`;
    expect(mapMarkdownImages(texte, () => '/n.webp')).toBe(
      `<img alt="a > b" data-gl-frame='{"src":"x"}' src="/n.webp" loading="lazy" />`,
    );
  });

  test('la légende part avec son image ; une phrase en italique dans le texte reste', () => {
    const retirer = () => null;
    expect(mapMarkdownImages('Avant\n\n![a](x.png)\n*Une légende.*\n\nAprès', retirer)).toBe(
      'Avant\n\nAprès',
    );
    expect(mapMarkdownImages('<img src="x.png">\n\n  \n***Légende***\nAprès', retirer)).toBe(
      'Après',
    );
    expect(mapMarkdownImages('![a](x.png)\n\n*Un mot* puis la suite.', retirer)).toBe(
      '*Un mot* puis la suite.',
    );
    // Une image gardée garde sa légende.
    const garde = '![a](x.png)\n*Une légende.*';
    expect(mapMarkdownImages(garde, () => undefined)).toBe(garde);
  });

  test('pour écrire en base, une image irrésolue n’est jamais retirée', () => {
    const texte = '![a](/uploads/media-library/image/gl-inconnue.png)\n*Légende.*';
    expect(applyGlLegacyMediaRefs(texte, () => null)).toBe('');
    expect(applyGlLegacyMediaRefs(texte, () => null, { garderNonResolues: true })).toBe(texte);
  });
});
