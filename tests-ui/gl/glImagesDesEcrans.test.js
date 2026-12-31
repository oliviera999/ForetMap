import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { estImageDesEcrans, TABLE_DE_JEU_IMAGE_KEYS } from '../../lib/glImagesDesEcrans.js';
import { variablesDeLaTable } from '../../src/gl/utils/glTableDeJeu.js';
import {
  CARTE_DU_GESTE,
  carteJobDuRole,
  CARTES_TEAM_SPIRIT,
  carteTeamSpirit,
  PEUPLES_DES_CARTES,
} from '../../src/gl/utils/glCartesEnPapier.js';
import { cleIconeSort } from '../../src/gl/components/GLPicto.jsx';
import { GL_SCENES_PAR_BIOME } from '../../src/gl/utils/glMondeDeLaTable.js';
import album from '../../data/gl/olu/album.json';

/**
 * La médiathèque marque « Utilisée » les images que les écrans demandent par leur clé
 * (`estImageDesEcrans`). Ce test relit les écrans : une image demandée et oubliée de la liste
 * passerait pour inutile, donc bonne à supprimer.
 */
const cleReelle = (cle) => cle.replace(/^GL_/, '');

function fichiersDeCode(dossier) {
  return fs.readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = path.join(dossier, e.name);
    if (e.isDirectory()) return fichiersDeCode(chemin);
    return /\.jsx?$/.test(e.name) ? [chemin] : [];
  });
}

/** Clés écrites en toutes lettres : `'GL_page_rouleau'`, `GL_symbole_recit:`. */
function clesEcrites() {
  const cles = new Set();
  for (const fichier of fichiersDeCode(path.resolve('src/gl'))) {
    const code = fs.readFileSync(fichier, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, cle] of code.matchAll(/'(GL_[a-z][a-z0-9_-]*[a-z0-9])'/g)) cles.add(cle);
  }
  return [...cles];
}

/** Clés composées : tables des mondes, cartes, album d'Olu, scènes de fond. */
function clesComposees() {
  const demandees = [];
  const noter = (cle) => {
    demandees.push(cle);
    return null;
  };
  for (const plateau of [undefined, 1, 2, 3, 4]) variablesDeLaTable(noter, plateau);
  for (const peuple of PEUPLES_DES_CARTES) {
    for (const role of Object.values(CARTE_DU_GESTE)) demandees.push(carteJobDuRole(role, peuple));
    for (const { numero } of CARTES_TEAM_SPIRIT) {
      demandees.push(carteTeamSpirit(numero, peuple).cle);
    }
  }
  demandees.push(...album.pages.map((page) => page.cle).filter(Boolean));
  // Les scènes `recit_*` ont déjà leur emplacement (chapitre) dans la médiathèque.
  demandees.push(
    ...Object.values(GL_SCENES_PAR_BIOME).filter((c) => typeof c === 'string' && /^joie_/.test(c)),
  );
  return [...new Set(demandees)];
}

describe('images demandées par les écrans', () => {
  test('toute clé écrite ou composée dans src/gl est reconnue', () => {
    const cles = [...clesEcrites(), ...clesComposees(), cleIconeSort('SL037')];
    expect(cles.length).toBeGreaterThan(70);
    expect(cles.filter((cle) => !estImageDesEcrans(cleReelle(cle)))).toEqual([]);
  });

  test('la liste ne garde aucune image que plus aucun écran ne demande', () => {
    const demandees = new Set([...clesEcrites(), ...clesComposees()].map(cleReelle));
    const slugs = TABLE_DE_JEU_IMAGE_KEYS.map((row) => row.slug);
    expect(slugs.filter((slug) => !demandees.has(slug))).toEqual([]);
  });
});
