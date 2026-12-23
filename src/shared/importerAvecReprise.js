/**
 * Import à la demande (`() => import('…')`) avec de nouvelles tentatives : un Wi-Fi saturé ou une
 * coupure d'une seconde ne laisse plus un écran cassé. Une seule implémentation pour les
 * produits : `lazyScreen` (ForêtMap, plans, entrée de G&L) et `lazyAvecReprise` (sections de G&L).
 */

/** Nouvelles tentatives après un premier échec de chargement. */
export const REPRISES_DU_MORCEAU = 2;
/** Pause avant chaque nouvelle tentative (ms). */
const PAUSES_MS = [700, 1800];
/** Un chargement qui ne répond pas au bout de ce délai compte comme un échec (ms). */
const DELAI_MAX_MS = 20_000;

function pause(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** Le chargement, borné dans le temps : un morceau qui pend ne bloque pas l'écran sans fin. */
function chargerBorne(charger, delaiMaxMs) {
  if (!(delaiMaxMs > 0)) return charger();
  let minuteur = null;
  const echeance = new Promise((_, reject) => {
    minuteur = setTimeout(() => reject(new Error('Chargement trop long')), delaiMaxMs);
  });
  return Promise.race([charger(), echeance]).finally(() => clearTimeout(minuteur));
}

/**
 * Charge un morceau de l'application, avec de nouvelles tentatives. Lève la dernière erreur si
 * toutes échouent.
 * @param {() => Promise<any>} charger `() => import('…')`
 * @param {{ reprises?: number, pauses?: number[], delaiMaxMs?: number, attendre?: (ms: number) => Promise<void>, reprendre?: () => boolean }} [options]
 *   `reprendre` : faux pour ne pas retenter (appareil hors ligne, où l'échec est certain)
 */
export async function importerAvecReprise(
  charger,
  {
    reprises = REPRISES_DU_MORCEAU,
    pauses = PAUSES_MS,
    delaiMaxMs = DELAI_MAX_MS,
    attendre = pause,
    reprendre = () => true,
  } = {},
) {
  let derniere = null;
  for (let essai = 0; essai <= reprises; essai += 1) {
    try {
      return await chargerBorne(charger, delaiMaxMs);
    } catch (err) {
      derniere = err;
      if (essai >= reprises || !reprendre()) break;
      await attendre(pauses[Math.min(essai, pauses.length - 1)] || 0);
    }
  }
  throw derniere || new Error('Chargement impossible');
}
