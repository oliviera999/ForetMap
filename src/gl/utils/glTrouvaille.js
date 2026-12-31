/**
 * La trouvaille d'une fouille, mise en scène : l'oiseau vole jusqu'au point, creuse, saute de
 * joie, un rouleau en sort, et la question s'ouvre. Durées et fonctions pures, sans React.
 */

/** L'oiseau creuse, une fois posé (ms). */
export const TROUVAILLE_CREUSE_MS = 600;
/** De la réponse du serveur à la question : 0,9 s de vol, 0,6 s à creuser, 0,7 s de joie (ms). */
export const TROUVAILLE_MS = 2200;
/** Le rouleau sort du sol quand l'oiseau a fini de creuser, et arrive avec la question (ms). */
export const ROULEAU_SORT_A_MS = 1450;
export const ROULEAU_VOL_MS = TROUVAILLE_MS - ROULEAU_SORT_A_MS;
/** Un second toucher trop proche du premier ne coupe pas la scène (ms). */
export const TROUVAILLE_SANS_TOUCHER_MS = 600;

const instant = (kraa) => Date.parse(kraa?.at || '') || 0;

/**
 * Le carnet avec l'oiseau le plus récent des deux : celui de la fouille qu'on vient de jouer
 * (`oiseau`), ou celui du carnet. Rend le même objet quand rien ne change.
 */
export function oiseauLePlusRecent(carnet, oiseau) {
  if (!carnet || !oiseau || instant(oiseau) <= instant(carnet.kraa)) return carnet;
  return { ...carnet, kraa: oiseau };
}

/**
 * En lecture seule : la dernière fouille qui a ouvert une question, d'identifiant supérieur à
 * `depuisId` ; `null` sinon.
 * @returns {{ id: number, teamId: number, x: number, y: number }|null}
 */
export function trouvailleALire(events, { depuisId = 0 } = {}) {
  let trouvee = null;
  for (const e of Array.isArray(events) ? events : []) {
    const id = Number(e?.id) || 0;
    if (id <= depuisId || e.eventType !== 'fouille' || (trouvee && id < trouvee.id)) continue;
    const { x, y, verdict } = e.payload || {};
    if (verdict !== 'zone' || !Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) continue;
    trouvee = { id, teamId: Number(e.teamId), x: Number(x), y: Number(y) };
  }
  return trouvee;
}

const TROUVER = new Set(['page_trouvee', 'page_reparee', 'page_tenue']);

/**
 * Les pages gagnées pendant ce tour (trouvées, réparées ou tenues) : leurs jetons se posent en
 * dernier sur la carte de fin de tour.
 * @returns {Set<string>} clés de zone
 */
export function pagesGagneesCeTour({ events = [], round = null } = {}) {
  const numero = Number(round?.number) || 0;
  return new Set(
    (Array.isArray(events) ? events : [])
      .filter(
        (e) =>
          numero > 0 &&
          TROUVER.has(e?.eventType) &&
          Number(e.payload?.roundNumber) === numero &&
          e.payload?.zoneKey,
      )
      .map((e) => String(e.payload.zoneKey)),
  );
}
