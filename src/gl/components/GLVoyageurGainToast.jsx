import { useEffect, useRef, useState } from 'react';
import { GL_VOYAGEUR_GAIN_EVENT } from '../services/glVoyageurEvents.js';
import { playVoyageurSound } from '../utils/glVoyageurSounds.js';
import { useGlOverlay } from '../utils/glOverlayQueue.js';
import { GLPicto, GL_PICTOS } from './GLPicto.jsx';

const REGARD_LABELS = {
  proche: { emoji: '🍄', picto: GL_PICTOS.regardProche, label: 'regard du proche' },
  loin: { emoji: '🦄', picto: GL_PICTOS.regardLoin, label: 'regard du loin' },
};

const CHIP_LIFETIME_MS = 2600;
const RIEN = Object.freeze({ proche: 0, loin: 0 });

/** Pastilles à afficher pour un gain `{ proche, loin }` (pure, testable). */
export function gainToChips(gain) {
  const chips = [];
  for (const regard of ['proche', 'loin']) {
    const n = Number(gain?.[regard]) || 0;
    if (n > 0) chips.push({ regard, text: `+${n} ${REGARD_LABELS[regard].label}` });
  }
  return chips;
}

/**
 * « +1 » (audit expérience joueur, S1) : chaque fois qu'une réponse de l'API signale que le
 * voyageur a grandi (`voyageurGain`, relayé par `apiGL`), une pastille s'envole en bas de
 * l'écran. Annoncée poliment aux lecteurs d'écran.
 *
 * Surcouches (lot ecrans-8) :
 * - `retenu` — un tour est ouvert sur l'écran d'équipe : aucune pastille ne paraît ; les gains
 *   s'additionnent et paraissent quand le tour se termine. Seul le **moment** d'affichage
 *   change, jamais le compte.
 * - Le toast prend sa place dans la file (`glOverlayQueue`, rang « gain ») : il attend qu'une
 *   surcouche déjà ouverte se ferme, et cède à une question, sans rien perdre.
 */
export function GLVoyageurGainToast({ retenu = false }) {
  const [chips, setChips] = useState([]);
  const [enAttente, setEnAttente] = useState(RIEN);
  const seq = useRef(0);
  const timers = useRef(new Set());

  useEffect(() => {
    const onGain = (event) => {
      const proche = Number(event.detail?.proche) || 0;
      const loin = Number(event.detail?.loin) || 0;
      if (proche <= 0 && loin <= 0) return;
      setEnAttente((prev) => ({
        proche: prev.proche + Math.max(0, proche),
        loin: prev.loin + Math.max(0, loin),
      }));
    };
    window.addEventListener(GL_VOYAGEUR_GAIN_EVENT, onGain);
    return () => window.removeEventListener(GL_VOYAGEUR_GAIN_EVENT, onGain);
  }, []);

  useEffect(() => {
    const enCours = timers.current;
    return () => {
      for (const t of enCours) clearTimeout(t);
      enCours.clear();
    };
  }, []);

  const aDire = enAttente.proche > 0 || enAttente.loin > 0;
  // La place est tenue tant qu'il y a une pastille à montrer ou à l'écran.
  const sonTour = useGlOverlay('gain', (aDire && !retenu) || chips.length > 0);

  useEffect(() => {
    if (!sonTour || retenu || !aDire) return;
    const next = gainToChips(enAttente).map((chip) => {
      seq.current += 1;
      return { ...chip, id: seq.current };
    });
    setEnAttente(RIEN);
    if (!next.length) return;
    setChips((prev) => [...prev, ...next].slice(-4));
    // Un son par regard gagné, le second légèrement décalé pour qu'ils ne se couvrent pas.
    next.forEach((chip, i) => {
      const play = () => playVoyageurSound(`gain-${chip.regard}`);
      if (i === 0) play();
      else {
        const son = setTimeout(() => {
          timers.current.delete(son);
          play();
        }, 220 * i);
        timers.current.add(son);
      }
    });
    const ids = new Set(next.map((c) => c.id));
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setChips((prev) => prev.filter((c) => !ids.has(c.id)));
    }, CHIP_LIFETIME_MS);
    timers.current.add(timer);
  }, [sonTour, retenu, aDire, enAttente]);

  return (
    <div className="gl-voyageur-gain" role="status" aria-live="polite">
      {/* Une question a pris la place : les pastilles s'effacent, sans rien perdre du compte. */}
      {(sonTour ? chips : []).map((chip) => (
        <span
          key={chip.id}
          className={`gl-voyageur-gain__chip gl-voyageur-gain__chip--${chip.regard}`}
        >
          <GLPicto {...REGARD_LABELS[chip.regard].picto} /> {chip.text}
        </span>
      ))}
    </div>
  );
}
