import { glTabLabel, resolveGlTabDestination } from './glAppShellHelpers.js';

/**
 * Cible d'un avis de la cloche (`cible` : « onglet » ou « onglet#endroit », écrite par
 * `lib/glNotificationTextes.js`) → l'écran à ouvrir **pour cette session**. `null` si l'avis n'en a
 * pas, ou si l'écran lui est fermé (module éteint, forum vide, pas de partie en cours) : le bouton
 * est alors absent, jamais grisé, et l'avis ne mène jamais ailleurs que là où il le dit.
 *
 * Pendant une question, rien n'emmène l'élève ailleurs ; pendant un tour, « Mon sac » est fermé et ne
 * montre ni ses badges ni ses sorts. Le bouton revient à la veillée, l'avis reste non lu.
 * @param {string|null|undefined} cible
 * @param {Parameters<typeof resolveGlTabDestination>[1] & { tour?: boolean, question?: boolean }} ctx
 * @returns {{ tab: string, endroit: string|null, label: string }|null}
 */
export function resolveGlNotificationCible(cible, ctx) {
  const [tab, endroit] = String(cible || '').split('#');
  if (!tab || ctx?.question || (ctx?.tour && endroit)) return null;
  if (resolveGlTabDestination(tab, ctx) !== tab) return null;
  return { tab, endroit: endroit || null, label: `Ouvrir « ${glTabLabel(tab)} »` };
}
