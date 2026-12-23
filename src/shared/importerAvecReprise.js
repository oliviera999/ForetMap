/**
 * Import à la demande (`() => import('…')`) avec de nouvelles tentatives : un Wi-Fi saturé ou une
 * coupure d'une seconde ne laisse plus un écran cassé. Une seule implémentation pour les
 * produits : `lazyScreen` (ForêtMap, plans, entrée de G&L) et `lazyAvecReprise` (sections de G&L).
 */

/** Pause avant chaque nouvelle tentative (ms) : une tentative par pause. */
const PAUSES_MS = [700, 1800];
/** Nouvelles tentatives après un premier échec de chargement. */
export const REPRISES_DU_MORCEAU = PAUSES_MS.length;
/** Un chargement qui ne répond pas au bout de ce délai compte comme un échec (ms). */
const DELAI_MAX_MS = 20_000;

/** Attend `ms`, puis lève `erreur` si elle est donnée. */
const pause = (ms, erreur) =>
  new Promise((ok, ko) => {
    setTimeout(erreur ? ko : ok, ms, erreur);
  });

/**
 * Charge un morceau de l'application, avec de nouvelles tentatives. Lève la dernière erreur si
 * toutes échouent. Chaque tentative est bornée dans le temps : un morceau qui pend ne bloque pas
 * l'écran sans fin (`delaiMaxMs: 0` : sans borne). (Écrit court : ce module est dans les écrans de connexion.)
 * @param {() => Promise<any>} charger `() => import('…')`
 * @param {{ pauses?: number[], delaiMaxMs?: number, attendre?: (ms: number) => Promise<void>, reprendre?: () => boolean }} [options]
 *   `reprendre` : faux pour ne pas retenter (appareil hors ligne, où l'échec est certain)
 */
export async function importerAvecReprise(
  charger,
  { pauses = PAUSES_MS, delaiMaxMs = DELAI_MAX_MS, attendre = pause, reprendre = () => true } = {},
) {
  for (let essai = 0; ; essai += 1) {
    try {
      const morceau = charger();
      return await (delaiMaxMs
        ? Promise.race([morceau, pause(delaiMaxMs, new Error('Chargement trop long'))])
        : morceau);
    } catch (err) {
      if (essai >= pauses.length || !reprendre()) throw err;
      await attendre(pauses[essai]);
    }
  }
}
