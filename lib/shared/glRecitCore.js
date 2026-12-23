/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glRecitCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Le récit en planches (chantier G&L « pages », lot recit-1, `DEC-167`, `DEC-170`) : trois moments
 * par monde. Cœur PUR, lu par le serveur (`lib/glRecit.js`, le chargeur du catalogue) et par les
 * écrans. Miroir CJS `lib/shared/glRecitCore.js`, régénéré par `npm run sync:shared-cores`.
 *
 * | Moment      | S'ouvre                                                                  |
 * | ----------- | ------------------------------------------------------------------------ |
 * | `ouverture` | au premier tour                                                          |
 * | `route`     | au tour 3 ; au premier monde, quand le voile s'ouvre (l'escalier)         |
 * | `camp`      | quand toutes les équipes sont au camp, ou que la partie finit            |
 */

/** Les trois moments, dans l'ordre du récit. */
const RECIT_MOMENTS = Object.freeze(['ouverture', 'route', 'camp']);

/** Leur nom à l'écran (`sources/textes.md`, § 8). */
const RECIT_MOMENTS_NOMS = Object.freeze({
  ouverture: 'Ouverture',
  route: 'En route',
  camp: 'Au camp',
});

/** Tour qui ouvre « En route », hors de l'escalier du premier monde. */
const RECIT_TOUR_ROUTE = 3;

/**
 * Le moment « En route » est-il dû ?
 * @param {{ plateau: number, tour: number, modules?: string[]|null }} p `modules` : ceux que
 *   l'escalier du chapitre 1 a ouverts, `null` quand la partie ne le monte pas
 */
function routeDue({ plateau, tour, modules = null }) {
  if (Number(plateau) === 1 && Array.isArray(modules)) return modules.includes('voile');
  return Number(tour) >= RECIT_TOUR_ROUTE;
}

/** Une planche porte une scène et son texte, ou une page ; jamais les deux, jamais rien. */
function planchePorteUneChose(planche) {
  return Boolean(planche?.scene) !== Boolean(planche?.feuillet_code);
}

/**
 * La ligne du camp (`DEC-168`, `sources/textes.md`, § 3) : « Pages offertes à la caravane :
 * « {titre} », par {équipe}. », plusieurs pages séparées par « · ». Vide sans page offerte. Une
 * page sans titre ou sans équipe ne se dit pas.
 * @param {Array<{ titre?: string|null, equipe?: string|null }>} offres
 */
function lignePagesOffertes(offres) {
  const dites = (Array.isArray(offres) ? offres : [])
    .filter((o) => String(o?.titre || '').trim() && String(o?.equipe || '').trim())
    .map((o) => `« ${String(o.titre).trim()} », par ${String(o.equipe).trim()}`);
  return dites.length ? `Pages offertes à la caravane : ${dites.join(' · ')}.` : '';
}

module.exports = {
  RECIT_MOMENTS,
  RECIT_MOMENTS_NOMS,
  RECIT_TOUR_ROUTE,
  routeDue,
  planchePorteUneChose,
  lignePagesOffertes,
};
