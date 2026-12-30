import { useEffect, useRef } from 'react';
import { instantaneDesSons, sonsDuTour } from '../utils/glTourSons.js';
import { readProjectionSonActive } from '../utils/glProjectionSon.js';
import { cleEnregistree } from '../utils/glSonsEnregistres.js';
import { debloquerSons, dureeDuSon, playTourSound } from '../utils/glVoyageurSounds.js';

/** Écart entre deux sons (ms). */
export const TOUR_SONS_ECART_MS = 450;
/** Un son plus long que cela (carnet complet, camp) se laisse finir avant le suivant. */
const SON_LONG_MS = 1000;
/** Un bruit (fouille, sort) ne retient le suivant que ce temps : sa fin se laisse recouvrir. */
const BRUIT_RETIENT_MS = 900;
/** Des cubes qui roulent puis se posent (1,2 s au tableau), leur son compris. */
const DES_MONTRES_MS = 1650;
/** Attente la plus longue dans la file (ms) : au-delà, le son arriverait trop tard, il est oublié. */
export const TOUR_SONS_ATTENTE_MAX_MS = 2700;

/**
 * Joue les sons du tour sur un écran de la table (lot ecrans-11, étape 5) : à chaque lecture de
 * l'état, les sons nés depuis la précédente (`sonsDuTour`). La première lecture ne sonne pas.
 *
 * - `surface` : `projection` (0,22) ou `tablette` (0,10) ; `null` (compte d'un élève, console) :
 *   rien, jamais.
 * - Au tableau, rien ne sonne avant « Activer le son » sur ce poste (`readProjectionSonActive`).
 * - Le voile qui avance n'ajoute aucun son : `onPalir()` demande à la musique de pâlir.
 * - Un toucher de l'écran débloque le contexte audio (les sons du tour arrivent sans geste).
 * - Les sons dus attendent leur tour dans une file propre au crochet : une nouvelle lecture de
 *   l'état ne les annule pas, elle ajoute les siens derrière. La file se vide au démontage.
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
  verdictAuTableau = true,
  desMontres = false,
  onPalir = null,
}) {
  const actif = surface === 'projection' || surface === 'tablette';
  const precedent = useRef(null);
  const contexte = useRef({});
  contexte.current = {
    surface,
    teamId,
    teams,
    roster,
    plateau,
    verdictAuTableau,
    desMontres,
    onPalir,
  };
  const instantane = actif ? instantaneDesSons({ pret, events, carnet, auCamp }) : null;
  const cle = instantane
    ? `${instantane.dernierId}|${instantane.pagesTrouvees}|${instantane.auCamp}`
    : '';
  const instantaneRef = useRef(instantane);
  instantaneRef.current = instantane;

  useEffect(() => {
    if (!actif || typeof document === 'undefined') return undefined;
    const debloquer = () => debloquerSons();
    document.addEventListener('pointerdown', debloquer, { once: true });
    return () => document.removeEventListener('pointerdown', debloquer);
  }, [actif]);

  // La file : l'heure où le prochain son peut partir, et les minuteurs en attente.
  const file = useRef({ libreA: 0, timers: new Set() });
  useEffect(() => {
    const { timers } = file.current;
    return () => {
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, []);

  useEffect(() => {
    const apres = instantaneRef.current;
    if (!apres) {
      precedent.current = null;
      return;
    }
    const avant = precedent.current;
    precedent.current = apres;
    const c = contexte.current;
    const sons = sonsDuTour({ avant, apres, ...c });
    for (const son of sons) {
      if (son.kind === 'palir') {
        c.onPalir?.();
        continue;
      }
      if (!sonneIci(c.surface)) continue;
      const f = file.current;
      const maintenant = Date.now();
      if (son.kind === 'des-montres') {
        // Les cubes roulent, se posent et sonnent (`useGlSonDesDes`) : la suite vient après eux.
        const pose = son.options.roulent ? DES_MONTRES_MS : TOUR_SONS_ECART_MS;
        f.libreA = Math.max(f.libreA, maintenant + pose);
        continue;
      }
      const attente = Math.max(0, f.libreA - maintenant);
      if (attente > TOUR_SONS_ATTENTE_MAX_MS) continue;
      const duree = dureeDuSon(son.kind, son.options);
      const bruit = cleEnregistree(son.kind, son.options) != null;
      let retient = duree > SON_LONG_MS ? duree : TOUR_SONS_ECART_MS;
      // La note du motif suit le papier : elle se laisse entendre.
      if (son.kind === 'page-trouvee') retient = Math.max(duree, TOUR_SONS_ECART_MS);
      else if (bruit) retient = Math.min(retient, BRUIT_RETIENT_MS);
      f.libreA = maintenant + attente + retient;
      const jouer = () => {
        // Le son a pu être coupé pendant l'attente.
        if (sonneIci(c.surface)) playTourSound(son.kind, { surface: c.surface, ...son.options });
      };
      if (attente === 0) jouer();
      else {
        const timer = setTimeout(() => {
          f.timers.delete(timer);
          jouer();
        }, attente);
        f.timers.add(timer);
      }
    }
  }, [cle]);
}

/**
 * Les dés sonnent quand ils se posent, pas quand ils partent. `pose` : ce qui vient de se poser
 * (identifiant du jet), `null` tant que les cubes roulent ou qu'il n'y a pas de jet.
 */
export function useGlSonDesDes({ surface = null, pose = null, people = null }) {
  const peuple = useRef(people);
  peuple.current = people;
  useEffect(() => {
    if (pose == null || !surface || !sonneIci(surface)) return;
    playTourSound('des', { surface, people: peuple.current });
  }, [pose, surface]);
}

/** Au tableau, rien avant « Activer le son » sur ce poste ; ailleurs, toujours. */
function sonneIci(surface) {
  return surface !== 'projection' || readProjectionSonActive();
}
