import { useEffect, useRef } from 'react';
import { instantaneDesSons, sonsDuTour } from '../utils/glTourSons.js';
import {
  debloquerSons,
  playTourSound,
  readProjectionSonActive,
} from '../utils/glVoyageurSounds.js';

/** Écart entre deux sons nés de la même lecture (ms) : ils se suivent, ils ne se couvrent pas. */
export const TOUR_SONS_ECART_MS = 450;

/**
 * Joue les sons du tour sur un écran de la table (lot ecrans-11, étape 5) : à chaque lecture de
 * l'état, les sons nés depuis la précédente (`sonsDuTour`). La première lecture ne sonne pas.
 *
 * - `surface` : `projection` (0,22) ou `tablette` (0,10) ; `null` (compte d'un élève, console) :
 *   rien, jamais.
 * - Au tableau, rien ne sonne avant « Activer le son » sur ce poste (`readProjectionSonActive`).
 * - Le voile qui avance n'ajoute aucun son : `onPalir()` demande à la musique de pâlir.
 * - Un toucher de l'écran débloque le contexte audio (les sons du tour arrivent sans geste).
 */
export function useGlTourSons({
  surface = null,
  pret = true,
  events = [],
  carnet = null,
  auCamp = false,
  teamId = null,
  teams = [],
  roster = [],
  plateau = null,
  onPalir = null,
}) {
  const actif = surface === 'projection' || surface === 'tablette';
  const precedent = useRef(null);
  const contexte = useRef({});
  contexte.current = { surface, teamId, teams, roster, plateau, onPalir };
  const instantane = actif ? instantaneDesSons({ pret, events, carnet, auCamp }) : null;
  const cle = instantane
    ? `${instantane.dernierId}|${instantane.carnetLu}|${instantane.kraaAt || ''}|${instantane.pagesTrouvees}|${instantane.auCamp}`
    : '';
  const instantaneRef = useRef(instantane);
  instantaneRef.current = instantane;

  useEffect(() => {
    if (!actif || typeof document === 'undefined') return undefined;
    const debloquer = () => debloquerSons();
    document.addEventListener('pointerdown', debloquer, { once: true });
    return () => document.removeEventListener('pointerdown', debloquer);
  }, [actif]);

  useEffect(() => {
    const apres = instantaneRef.current;
    if (!apres) {
      precedent.current = null;
      return undefined;
    }
    const avant = precedent.current;
    precedent.current = apres;
    const c = contexte.current;
    const sons = sonsDuTour({ avant, apres, ...c });
    if (!sons.length) return undefined;
    const timers = [];
    let rang = 0;
    for (const son of sons) {
      if (son.kind === 'palir') {
        c.onPalir?.();
        continue;
      }
      if (c.surface === 'projection' && !readProjectionSonActive()) continue;
      const jouer = () => playTourSound(son.kind, { surface: c.surface, ...son.options });
      if (rang === 0) jouer();
      else timers.push(setTimeout(jouer, rang * TOUR_SONS_ECART_MS));
      rang += 1;
    }
    return () => timers.forEach(clearTimeout);
  }, [cle]);
}
