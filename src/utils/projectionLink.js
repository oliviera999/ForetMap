/**
 * Adresse de l'écran de projection (`ProjectionPage`), ouvert dans un onglet à part :
 * `/?projeter=seance&id=<slug>` ou `/?projeter=quiz&<filtres du tirage>`. L'étape (à partir
 * de 1) et la question affichée y sont tenues à jour : recharger l'onglet ne perd rien.
 */
import { withAppBase } from '../shared/appBase.js';

/** Filtres du tirage repris de l'onglet Quiz (mêmes noms que `GET /api/quiz/draw`). */
const FILTRES = [
  'categorieSlug',
  'niveau',
  'difficulte',
  'illustrated',
  'notionId',
  'notionNiveau',
  'palierMax',
];

export function sessionProjectionHref(session) {
  return withAppBase(`/?${new URLSearchParams({ projeter: 'seance', id: session.slug })}`);
}

/** @param {object} filtres filtres du tirage @param {string} [question] question déjà tirée */
export function quizProjectionHref(filtres, question = '') {
  const params = new URLSearchParams({ projeter: 'quiz' });
  for (const cle of FILTRES) if (filtres?.[cle]) params.set(cle, String(filtres[cle]));
  if (question) params.set('question', question);
  return withAppBase(`/?${params}`);
}

export function readProjection(search) {
  const params = new URLSearchParams(search);
  const etape = Number(params.get('etape'));
  return {
    seance: params.get('projeter') === 'seance' ? params.get('id') || '' : null,
    filtres: Object.fromEntries(FILTRES.map((c) => [c, params.get(c)]).filter(([, v]) => v)),
    etape: Number.isInteger(etape) && etape > 0 ? etape - 1 : 0,
    question: params.get('question') || null,
  };
}

/** Garde l'étape et la question dans l'adresse, sans ajouter d'entrée à l'historique. */
export function writeProjectionPosition({ etape, question }) {
  const url = new URL(window.location.href);
  url.searchParams.set('etape', String(etape + 1));
  if (question) url.searchParams.set('question', question);
  else url.searchParams.delete('question');
  window.history.replaceState(window.history.state, '', url);
}
