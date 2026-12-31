import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { GLButton } from '../../ui/GLButton.jsx';
import { TEXTES_DE_FIN } from '../../../utils/glTenirMoment.js';

/** Un geste du prof part après cet appui tenu (ms, `DEC-129`). */
export const APPUI_LONG_MS = 1000;

/** Textes des gestes du prof au tableau (`sources/textes.md`, section 3, `DEC-129`). */
export const TEXTES_DES_GESTES_DU_PROF = Object.freeze({
  ouvrir: 'Ouvrir le tour',
  jeu: 'À vous de jouer',
  deGris: 'Lancer le dé gris',
  suite: TEXTES_DE_FIN.suite,
  clore: 'Clore le tour',
});
export const AIDE_APPUI_LONG = 'Maintenir une seconde';

/**
 * Le geste du prof que la projection pilotée offre à cet instant (pur ; lot projection-3,
 * `DEC-129`), ou `null`. Les mêmes routes que la console ; le serveur les rejoue.
 *
 * - aucun tour, ou tour clos : « Ouvrir le tour » ;
 * - ouverture : « À vous de jouer » (passage en jeu) ;
 * - jeu : « Lancer le dé gris » quand le voile se joue (`finDeLOrdre === 'voile'`), « Passer à la
 *   suite » quand il est fermé par l'escalier ou éteint pour la partie : sans ce geste, le tour ne
 *   se finissait que depuis la console. Au tableau, une fois que la dernière équipe de l'ordre a dit
 *   « Nous avons fini » ; sur les tablettes, pendant tout le jeu (il n'y a pas d'ordre au tableau).
 *   Laisser dormir un voile ouvert (« Le voile dort ») reste à la console ;
 * - souffle, une fois le dé gris roulé : « Clore le tour » ;
 * - partie close (camp) : rien.
 *
 * @param {object} p
 * @param {object|null} p.tour `GET /tenir/tour`
 * @param {boolean} [p.auCamp] la partie est close
 * @param {boolean} [p.derniereFinie] au tableau, la dernière équipe a dit « Nous avons fini »
 * @param {'voile'|'suite'|'dort'} [p.finDeLOrdre]
 * @param {boolean} [p.desEnCours] le dé gris roule encore sur la projection
 * @returns {'ouvrir'|'jeu'|'deGris'|'suite'|'clore'|null}
 */
export function gesteDuProf({
  tour = null,
  auCamp = false,
  derniereFinie = false,
  finDeLOrdre = 'voile',
  desEnCours = false,
} = {}) {
  if (!tour || auCamp) return null;
  const round = tour.round || null;
  const phase = round?.phase || null;
  if (!round || !phase || phase === 'clos') return 'ouvrir';
  if (phase === 'ouverture') return 'jeu';
  if (phase === 'jeu') {
    if (tour.surface === 'tableau' && !derniereFinie) return null;
    return finDeLOrdre === 'voile' ? 'deGris' : 'suite';
  }
  if (phase === 'souffle') return desEnCours ? null : 'clore';
  return null;
}

/**
 * Un bouton qui ne part qu'après un appui tenu `APPUI_LONG_MS` (geste du prof au tableau,
 * `DEC-129`) : un anneau se remplit pendant l'appui ; relâché avant, rien ne part. « Maintenir
 * une seconde » est écrit dessous. Au clavier : Espace ou Entrée tenus. Un appui ne part qu'une
 * fois. Le pointeur est capturé pendant l'appui (une relecture de l'écran ne l'interrompt pas).
 *
 * @param {object} p
 * @param {string} p.libelle
 * @param {Function} p.onAppui
 * @param {boolean} [p.disabled]
 * @param {string} [p.geste] `data-geste`
 * @param {string} [p.aide]
 */
export function GLAppuiLong({ libelle, onAppui, disabled = false, geste, aide = AIDE_APPUI_LONG }) {
  const aideId = useId();
  const [maintenu, setMaintenu] = useState(false);
  const timer = useRef(null);
  const onAppuiRef = useRef(onAppui);
  onAppuiRef.current = onAppui;
  const arreter = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setMaintenu(false);
  }, []);
  const commencer = useCallback(() => {
    if (disabled || timer.current) return false;
    setMaintenu(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setMaintenu(false);
      onAppuiRef.current?.();
    }, APPUI_LONG_MS);
    return true;
  }, [disabled]);
  useEffect(() => () => timer.current && clearTimeout(timer.current), []);
  useEffect(() => {
    if (disabled) arreter();
  }, [disabled, arreter]);
  const touche = (e) => e.key === ' ' || e.key === 'Enter';
  return (
    <div className="gl-appui-long" data-testid="gl-appui-long">
      <GLButton
        type="button"
        className={`gl-appui-long__bouton${maintenu ? ' is-maintenu' : ''}`}
        data-geste={geste}
        data-maintenu={maintenu ? 'true' : undefined}
        disabled={disabled}
        aria-describedby={aideId}
        // Le pointeur est capturé le temps de l'appui : un écran qui se relit (temps réel) et
        // déplace le bouton sous le doigt ne l'interrompt pas ; seul le relâcher l'arrête.
        onPointerDown={(e) => {
          if (!commencer()) return;
          try {
            e.currentTarget.setPointerCapture?.(e.pointerId);
          } catch (_) {
            /* capture indisponible : l'appui vaut quand même */
          }
        }}
        onPointerUp={arreter}
        onPointerCancel={arreter}
        onLostPointerCapture={arreter}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (!touche(e)) return;
          e.preventDefault();
          if (!e.repeat) commencer();
        }}
        onKeyUp={(e) => {
          if (touche(e)) arreter();
        }}
      >
        <svg className="gl-appui-long__anneau" viewBox="0 0 36 36" aria-hidden="true">
          <circle className="gl-appui-long__fond" cx="18" cy="18" r="15" />
          <circle className="gl-appui-long__plein" cx="18" cy="18" r="15" pathLength="100" />
        </svg>
        <span>{libelle}</span>
      </GLButton>
      <p id={aideId} className="gl-appui-long__aide">
        {aide}
      </p>
    </div>
  );
}

/**
 * Le geste du prof de la projection pilotée (lot projection-3) : un seul à la fois
 * (`gesteDuProf`), en appui long. Ne fait rien d'autre que l'appeler ; le refus éventuel est dit
 * par la projection.
 *
 * @param {object} p
 * @param {'ouvrir'|'jeu'|'deGris'|'suite'|'clore'|null} p.geste
 * @param {Function} p.onGeste `(geste) => Promise`
 * @param {boolean} [p.occupe]
 */
export function GLProjectionGesteDuProf({ geste = null, onGeste = null, occupe = false }) {
  if (!geste || !TEXTES_DES_GESTES_DU_PROF[geste]) return null;
  return (
    <section
      className="gl-projection-prof"
      data-testid="gl-projection-geste-prof"
      data-geste={geste}
      aria-label="Geste du prof"
    >
      <GLAppuiLong
        libelle={TEXTES_DES_GESTES_DU_PROF[geste]}
        geste={geste}
        disabled={occupe}
        onAppui={() => onGeste?.(geste)}
      />
    </section>
  );
}
