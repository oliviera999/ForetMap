import { useEffect, useMemo, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion.js';
import { glOverlayQueue } from '../../../utils/glOverlayQueue.js';
import {
  VERDICT_MS,
  dernierDeGris,
  dernierJet,
  peripetieEnCours,
  plusGrandId,
  verdictEnProjection,
} from '../../../utils/glProjectionMoments.js';
import { GLPeripetieOverlay } from '../GLPeripetieOverlay.jsx';
import { GLProjectionDes } from './GLProjectionDes.jsx';
import { GLProjectionVerdict } from './GLProjectionVerdict.jsx';

/**
 * Les moments du tour en projection (lot L4a ; audit du 14/12/2026, T3, T4, T6) : les dés, le dé
 * gris du voile, le verdict d'une question et la péripétie. Monté par `GLProjectionView` sur le
 * plateau ; il ne lit que les évènements déjà servis à la projection et n'agit sur rien.
 *
 * - **La première lecture ne montre rien** (même règle que `GLMomentFort`) : ce qui était déjà
 *   dans la partie à l'ouverture de la projection est vu. Ensuite, chaque évènement ne compte
 *   qu'une fois : un rechargement ou un évènement temps réel relu ne rejoue ni les dés ni le
 *   verdict.
 * - **Au tableau seulement** (`tableau`) pour ce qui est d'une équipe — dés, verdict, péripétie :
 *   en surface « Tablettes », chaque équipe les voit chez elle, la projection garde le plateau.
 *   Le dé gris du voile est à toute la caravane : il se montre sur les deux surfaces.
 * - **Rien ne s'empile** : dés et verdict passent par la file des surcouches ; une question
 *   posée ou une péripétie les ferme. La péripétie attend la fin des dés qui l'ont amenée.
 * - **Péripétie** : plein écran, son texte, 30 s, puis elle se ferme sur la projection seule
 *   (`peripetiePassable` faux : pas de « On passe » ; le lot L6 l'ouvrira en mode piloté).
 *
 * @param {object} p
 * @param {boolean} p.pret la projection a lu la partie et le tour
 * @param {Array<object>} [p.events] évènements de la partie
 * @param {object|null} [p.round] tour servi
 * @param {Array<object>} [p.teams] équipes (pour les noms)
 * @param {boolean} [p.tableau] surface « Tableau »
 * @param {boolean} [p.table] table de jeu allumée (scène de la péripétie)
 * @param {object|null} [p.monde] monde en cours (scène de la péripétie)
 * @param {boolean} [p.peripetiePassable] « On passe » affiché (L6, mode piloté)
 * @param {Function} [p.onPasserPeripetie]
 * @param {Function} [p.onDesFinis] `(courant)` : des dés (jet ou dé gris) ont fini d'être
 *   montrés — posés, fermés d'office ou oubliés (lot projection-3 : le pion et le geste suivant
 *   attendent ce moment, `DEC-130`)
 * @param {object} [p.queue] file des surcouches (tests)
 */
export function GLProjectionMoments({
  pret = false,
  events = [],
  round = null,
  teams = [],
  tableau = false,
  table = false,
  monde = null,
  peripetiePassable = false,
  onPasserPeripetie = null,
  onDesFinis = null,
  queue = glOverlayQueue,
}) {
  const reduit = usePrefersReducedMotion();
  // Plus grand identifiant d'évènement déjà lu : `null` avant la première lecture.
  const luRef = useRef(null);
  // Dés à montrer, dans l'ordre (un jet, puis le dé gris s'ils arrivent ensemble).
  const [des, setDes] = useState([]);
  const [verdict, setVerdict] = useState(null);
  const [passees, setPassees] = useState(() => new Set());
  const tableauRef = useRef(tableau);
  tableauRef.current = tableau;
  const roundRef = useRef(round);
  roundRef.current = round;

  useEffect(() => {
    if (!pret) return;
    const liste = Array.isArray(events) ? events : [];
    const lu = luRef.current;
    luRef.current = Math.max(lu ?? 0, plusGrandId(liste));
    if (lu == null) return;
    const nouveaux = [];
    const jet = tableauRef.current ? dernierJet(liste, { depuisId: lu }) : null;
    if (jet) nouveaux.push({ jet });
    const gris = dernierDeGris(liste, { depuisId: lu });
    if (gris) nouveaux.push({ deGris: gris });
    if (nouveaux.length) setDes((d) => [...d, ...nouveaux]);
    const v = tableauRef.current
      ? verdictEnProjection({ round: roundRef.current, events: liste, maintenant: Date.now() })
      : null;
    if (v && v.id > lu) setVerdict(v);
  }, [pret, events]);

  // Le verdict n'est retenu que dans les `VERDICT_MS` qui suivent la réponse
  // (`verdictEnProjection`) ; il reste ensuite `VERDICT_MS` à l'écran, comptés depuis sa
  // découverte par la projection : une horloge de poste en avance ou en retard ne l'abrège pas.
  const idVerdict = verdict?.id ?? null;
  useEffect(() => {
    if (idVerdict == null) return undefined;
    const timer = setTimeout(() => setVerdict((v) => (v?.id === idVerdict ? null : v)), VERDICT_MS);
    return () => clearTimeout(timer);
  }, [idVerdict]);

  const courant = des[0] || null;
  const peripetie = useMemo(
    () => (tableau ? peripetieEnCours(events, { maintenant: Date.now(), passees }) : null),
    [tableau, events, passees],
  );
  const nomDe = (teamId) => (teams || []).find((t) => Number(t.id) === Number(teamId))?.name || '';

  return (
    <>
      <GLProjectionDes
        jet={courant?.jet || null}
        deGris={courant?.deGris || null}
        reducedMotion={reduit}
        people={
          (teams || []).find((t) => Number(t.id) === Number(courant?.jet?.teamId))?.type || null
        }
        onFini={(fini) => {
          setDes((d) => d.slice(1));
          onDesFinis?.(fini);
        }}
        queue={queue}
      />
      <GLProjectionVerdict
        verdict={verdict}
        equipe={verdict ? nomDe(verdict.teamId) : ''}
        onEvict={() => setVerdict(null)}
        queue={queue}
      />
      {/* La péripétie attend la fin des dés qui l'ont amenée (même rechargement). */}
      <GLPeripetieOverlay
        pret={pret}
        peripetie={courant ? null : peripetie}
        teamName={peripetie ? nomDe(peripetie.teamId) : ''}
        passable={peripetiePassable}
        onPasser={(p) => {
          setPassees((s) => new Set([...s, p.id]));
          onPasserPeripetie?.(p);
        }}
        table={table}
        monde={monde}
      />
    </>
  );
}
