import { lazy } from 'react';
import { importerAvecReprise } from './importerAvecReprise.js';
import { isDeviceOffline } from './networkStatus.js';

/**
 * Écran chargé à la demande **qu'on peut recharger** après un échec.
 *
 * `React.lazy` mémorise définitivement une promesse rejetée : un écran dont le code n'a pas
 * pu être téléchargé (mode avion, réseau coupé) restait cassé jusqu'au rechargement de la
 * page. Ici, l'échec est marqué (`isScreenLoadError`) et l'écran garde de quoi repartir de
 * zéro (`resetFailedScreens`), ce que fait `ScreenLoadBoundary` au retour du réseau.
 *
 * Avant d'en arriver là, le téléchargement est retenté deux fois tout seul
 * (`importerAvecReprise`, audit du 20/12/2026, O2). Hors ligne, l'échec est certain : le message
 * vient tout de suite, et l'écran repart au retour du réseau.
 */

const SCREEN_LOAD_ERROR = Symbol.for('foretmap.screenLoadError');

/** Écrans dont le dernier chargement a échoué, à relancer au prochain essai. */
const failedScreens = new Set();

/** Vrai si l'erreur vient du téléchargement du code d'un écran `lazyScreen`. */
export function isScreenLoadError(error) {
  return !!error && typeof error === 'object' && error[SCREEN_LOAD_ERROR] === true;
}

const canRetryNow = () => !isDeviceOffline();

/**
 * @param {() => Promise<{ default: import('react').ComponentType<any> }>} loader
 * @param {Parameters<typeof importerAvecReprise>[1]} [options]
 * @returns {import('react').ComponentType<any>}
 */
export function lazyScreen(loader, options) {
  const entry = { Component: null, reset: null };
  const load = () =>
    importerAvecReprise(loader, { reprendre: canRetryNow, ...options }).catch((cause) => {
      failedScreens.add(entry);
      const error = cause instanceof Error ? cause : new Error(String(cause));
      try {
        error[SCREEN_LOAD_ERROR] = true;
      } catch {
        /* erreur gelée : elle remontera sans marque, comme avant */
      }
      throw error;
    });
  entry.reset = () => {
    entry.Component = lazy(load);
  };
  entry.reset();

  function LazyScreen(props) {
    const Current = entry.Component;
    return <Current {...props} />;
  }
  return LazyScreen;
}

/** Réarme les écrans en échec : leur prochain rendu retente le téléchargement. */
export function resetFailedScreens() {
  for (const entry of failedScreens) entry.reset();
  failedScreens.clear();
}
