'use strict';

/**
 * Zones de chasse posées sur le dessin (chantier « finitions », `DEC-122`, lots `zones-1` et
 * `zones-2`).
 *
 * Les coordonnées de `data/gl/tenir/chasse-zones.json` sont des fractions de la largeur et de la
 * hauteur du fond de plateau servi en production (P1 : `GL_plateau-1_tropiques-africains.jpg`,
 * P2 : `GL_plateau-2_sahara-mediterranee.jpg`, P3 : `GL_plateau-3_forets-landes-atlantiques.jpg`,
 * P4 : le fond du chapitre « Grand Nord », `map_image_url` du chapitre, 1376 × 768, été et nuit
 * polaire sur la même image). Planches de contrôle : `docs/captures/tenir-v2/zones-plateau-N.jpg`.
 *
 * Pour les plateaux couverts (`PLATEAUX`) :
 * - aucune zone ne garde le gabarit octogonal provisoire (8 points dont les distances au centre
 *   ont un rapport min / max de 0,679 à 0,005 près), sauf celles de `OCTOGONES_LAISSES`, chacune
 *   avec sa raison ;
 * - aucun chevauchement entre deux zones d'un même plateau (y compris une zone `zf-…` reprise
 *   par `polygone_ref`), échantillonné sur une grille de 200 × 200 ;
 * - surface entre 0,003 et 0,012 du plateau, sauf exception de `SURFACES_HORS_BORNES` (bornes
 *   propres à la zone, pour qu'une dérive tombe quand même) ;
 * - 5 à 12 points, tout le contour à plus de 0,02 des bords de l'image (zones posées seulement :
 *   un octogone laissé garde son gabarit).
 * - une zone ne se cache pas sous les cases du chemin (`SOUS_LES_CASES_MAX` ; 30/12/2026 : les
 *   fourmis de `cz-p1-04` étaient posées sur les deux premières pierres). Les cases viennent de
 *   l'instantané de contenu du banc (`data/gl/sim/contenu-prod-*.json`).
 *
 * Le test lit le JSON du dépôt, pas la base.
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const ROOT = path.join(__dirname, '..', '..');
const ZONES = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'data', 'gl', 'tenir', 'chasse-zones.json'), 'utf8'),
).zones;
const ROYAUME = new Map(
  JSON.parse(
    fs.readFileSync(path.join(ROOT, 'src', 'gl', 'data', 'zones_feuillets.json'), 'utf8'),
  ).zones.map((z) => [z.zone_id, z]),
);

const PLATEAUX = [1, 2, 3, 4];

const SURFACE_MIN = 0.003;
const SURFACE_MAX = 0.012;
const POINTS_MIN = 5;
const POINTS_MAX = 12;
const MARGE_BORD = 0.02;

/** Diamètre d'une case à la projection (fraction de la largeur), et part cachée admise. */
const CASE_DIAMETRE = 0.055;
const SOUS_LES_CASES_MAX = 0.2;
/** Largeur / hauteur des fonds de plateau. */
const RAPPORT_IMAGE = 16 / 9;

const OCTOGONE_RAPPORT = 0.679;
const OCTOGONE_TOLERANCE = 0.005;

/** Octogones provisoires gardés exprès : ni le sujet ni le milieu de l'indice ne se lit sur le fond. */
const OCTOGONES_LAISSES = {
  'cz-p2-08':
    "plantes endémiques : aucune plante « qui n'existe nulle part ailleurs » ne se distingue sur " +
    "le fond ; l'arganier et le cèdre de l'Atlas, les deux endémiques dessinés, sont les sujets " +
    'de cz-p2-05 et cz-p2-06 (rapport zones-1, « À relire par Oliv »)',
};

/** Surfaces hors de [0,003 ; 0,012], avec leurs bornes propres et leur raison. */
const SURFACES_HORS_BORNES = {
  'cz-p1-06': {
    min: 0.014,
    max: 0.0155,
    raison: 'baobab, houppier et tronc (commit 8ebf900, chantier « interface joueurs »)',
  },
  'cz-p1-08': {
    min: 0.0027,
    max: 0.0031,
    raison: 'éléphant, petit sur le dessin (commit 8ebf900)',
  },
  'cz-p2-06': {
    min: 0.0125,
    max: 0.0135,
    raison: 'vieux cèdre de l’Atlas : le houppier seul fait déjà près de 0,012 du plateau',
  },
  'cz-p2-08': { min: 0.0018, max: 0.0022, raison: 'octogone laissé (voir OCTOGONES_LAISSES)' },
  'cz-p4-07': {
    min: 0.0122,
    max: 0.0132,
    raison: 'cercle de bœufs musqués : les cinq bêtes serrées font déjà près de 0,013 du plateau',
  },
};

function geometrie(zone) {
  if (Array.isArray(zone.polygone) && zone.polygone.length) return zone.polygone;
  if (zone.polygone_ref) return ROYAUME.get(zone.polygone_ref)?.polygone || null;
  return null;
}

function surface(points) {
  let s = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

function estGabaritOctogonal(points) {
  if (points.length !== 8) return false;
  const cx = points.reduce((acc, [x]) => acc + x, 0) / points.length;
  const cy = points.reduce((acc, [, y]) => acc + y, 0) / points.length;
  const distances = points.map(([x, y]) => Math.hypot(x - cx, y - cy));
  const rapport = Math.min(...distances) / Math.max(...distances);
  return Math.abs(rapport - OCTOGONE_RAPPORT) <= OCTOGONE_TOLERANCE;
}

function contient(points, x, y) {
  let dedans = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

function zonesDuPlateau(plateau) {
  return ZONES.filter((z) => z.plateau === plateau).map((z) => ({
    key: z.zone_key,
    points: geometrie(z),
  }));
}

test('dessin : chaque zone des plateaux couverts a une géométrie', () => {
  const sans = PLATEAUX.flatMap(zonesDuPlateau)
    .filter((z) => !Array.isArray(z.points) || z.points.length < 3)
    .map((z) => z.key);
  assert.deepEqual(sans, []);
});

test('dessin : aucune zone ne garde le gabarit octogonal provisoire, hors OCTOGONES_LAISSES', () => {
  const octogones = PLATEAUX.flatMap(zonesDuPlateau)
    .filter((z) => estGabaritOctogonal(z.points))
    .map((z) => z.key);
  const nonListes = octogones.filter((k) => !OCTOGONES_LAISSES[k]);
  assert.deepEqual(
    nonListes,
    [],
    `Octogones provisoires restants (tracer la zone sur le fond, ou la lister avec sa raison) : ${nonListes.join(', ')}`,
  );
  const listesRetraces = Object.keys(OCTOGONES_LAISSES).filter((k) => !octogones.includes(k));
  assert.deepEqual(
    listesRetraces,
    [],
    `Zones listées dans OCTOGONES_LAISSES mais retracées : retirer de la liste ${listesRetraces.join(', ')}`,
  );
});

test('dessin : aucun chevauchement entre deux zones d’un même plateau (grille 200 × 200)', () => {
  const N = 200;
  const chevauchements = new Set();
  for (const plateau of PLATEAUX) {
    const zones = zonesDuPlateau(plateau);
    for (let i = 0; i < N; i += 1) {
      for (let j = 0; j < N; j += 1) {
        const x = (i + 0.5) / N;
        const y = (j + 0.5) / N;
        const touchees = zones.filter((z) => contient(z.points, x, y)).map((z) => z.key);
        if (touchees.length > 1) chevauchements.add(touchees.sort().join(' / '));
      }
    }
  }
  assert.deepEqual([...chevauchements], []);
});

test('dessin : surfaces entre 0,003 et 0,012 du plateau, hors exceptions listées', () => {
  const hors = [];
  for (const z of PLATEAUX.flatMap(zonesDuPlateau)) {
    const s = surface(z.points);
    const borne = SURFACES_HORS_BORNES[z.key] || { min: SURFACE_MIN, max: SURFACE_MAX };
    if (s < borne.min || s > borne.max) hors.push(`${z.key} (${s.toFixed(4)})`);
  }
  assert.deepEqual(hors, []);
});

test('dessin : zones posées de 5 à 12 points, à plus de 0,02 des bords', () => {
  const fautes = [];
  for (const z of PLATEAUX.flatMap(zonesDuPlateau)) {
    if (OCTOGONES_LAISSES[z.key]) continue;
    if (z.points.length < POINTS_MIN || z.points.length > POINTS_MAX) {
      fautes.push(`${z.key} : ${z.points.length} points`);
    }
    const bord = Math.min(...z.points.map(([x, y]) => Math.min(x, 1 - x, y, 1 - y)));
    if (bord <= MARGE_BORD) fautes.push(`${z.key} : à ${bord.toFixed(3)} du bord`);
  }
  assert.deepEqual(fautes, []);
});

/** Cases du chapitre d'un plateau, en fractions de l'image, lues dans l'instantané de contenu. */
function casesDuPlateau(plateau) {
  const dossier = path.join(ROOT, 'data', 'gl', 'sim');
  const dernier = fs
    .readdirSync(dossier)
    .filter((f) => /^contenu-prod-\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort()
    .pop();
  const { tables } = JSON.parse(fs.readFileSync(path.join(dossier, dernier), 'utf8'));
  const lignes = ({ columns, rows }) =>
    rows.map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i]])));
  const chapitre = lignes(tables.gl_chapters).find((c) => Number(c.plateau_number) === plateau);
  return lignes(tables.gl_chapter_markers)
    .filter((m) => m.chapter_id === chapitre?.id)
    .map((m) => [Number(m.x_pct) / 100, Number(m.y_pct) / 100]);
}

test('dessin : aucune zone ne se cache sous les cases du chemin', () => {
  const N = 60;
  const cachees = [];
  for (const plateau of PLATEAUX) {
    const cases = casesDuPlateau(plateau);
    assert.ok(cases.length > 30, `plateau ${plateau} : ${cases.length} cases lues`);
    for (const z of zonesDuPlateau(plateau)) {
      const xs = z.points.map(([x]) => x);
      const ys = z.points.map(([, y]) => y);
      const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
      const [l, h] = [Math.max(...xs) - x0, Math.max(...ys) - y0];
      let dedans = 0;
      let sousCase = 0;
      for (let i = 0; i < N * N; i += 1) {
        const x = x0 + (((i % N) + 0.5) / N) * l;
        const y = y0 + ((Math.floor(i / N) + 0.5) / N) * h;
        if (!contient(z.points, x, y)) continue;
        dedans += 1;
        const cachee = cases.some(
          ([cx, cy]) => Math.hypot(x - cx, (y - cy) / RAPPORT_IMAGE) < CASE_DIAMETRE / 2,
        );
        if (cachee) sousCase += 1;
      }
      const part = sousCase / dedans;
      if (part > SOUS_LES_CASES_MAX) cachees.push(`${z.key} (${Math.round(part * 100)} %)`);
    }
  }
  assert.deepEqual(cachees, []);
});
