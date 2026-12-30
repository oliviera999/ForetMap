import { MascotSpeaker } from '../../../shared/components/MascotSpeaker.jsx';
import '../../styles/gl-table-anim.css';
import { useGlNarrator } from '../../hooks/useGlNarrator.js';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion.js';
import { typographieInsecable } from '../../utils/glGuillemets.js';
import { useOluPeint } from '../../hooks/useOluPeint.js';
import { GL_OLU_PORTRAIT, nomDOlu } from '../GLOluMedaillonPeint.jsx';

export { GL_OLU_PORTRAIT };

/**
 * Taille du médaillon : 72 px sur un petit écran, 88 px sur une tablette de 1 024 px, 104 px au
 * plus. En projection, la bande sous le plateau fixe sa taille (`gl-tenir.css`).
 */
export const OLU_MEDAILLON = 'clamp(72px, 8.6vw, 104px)';

/** En tête de la bulle de l'erreur du jour (DEC-107), mot pour mot. */
export const TITRE_BETISE_DU_JOUR = 'La bêtise du jour';

/**
 * Bulle d'Olu commentateur (« Tenir à deux ») : une ligne par événement, cachée tant qu'Olu
 * est figé (passage de l'oiseau). Aucun texte n'est inventé côté client hors repli.
 *
 * Le nom (lot coherence-1) : avec le médaillon, la phrase seule (le portrait dit qui parle) ;
 * sans médaillon (texte seul), « Olu : » devant — jamais « OLU : ».
 *
 * Table de jeu (lot ecrans-11, étape 2) : Olu parle depuis un **médaillon peint**,
 * `GL_olu_portrait`, le même dans tous les mondes (DEC-196) ; repli : son portrait actuel,
 * `MascotSpeaker`, dans un cercle de laiton — posé dans un coin ; sa ligne devient une **note
 * épinglée** sur parchemin (punaise de laiton, − 1,5°). Le texte ne change pas, mot pour mot. Sans
 * `table` (console du prof, interrupteur coupé) : le paragraphe d'avant.
 *
 * DEC-107 — deux formes de plus, sur l'écran d'équipe seulement :
 * - l'erreur du jour (`line.moment === 'erreur'`) : une bulle à part, encre ocre sur papier,
 *   avec en tête « La bêtise du jour », puis la phrase, puis, une fois l'équipe désignée par le
 *   prof, « {équipe} a trouvé : {correction} » (`line.trouvee`) ;
 * - la bulle repliée (`line.moment === 'repliee'`, pendant une question, une fouille, une sonde
 *   ou une lecture sans ligne propre à l'état) : la tête d'Olu seule, sans texte.
 */
export function GLOluBulle({
  line,
  speakerName = 'Olu',
  frozen = false,
  table = false,
  surface = 'tablette',
}) {
  if (!line || frozen) return null;
  if (line.moment === 'repliee') return <GLOluRepliee line={line} table={table} />;
  if (line.moment === 'erreur') return <GLOluBetise line={line} table={table} />;
  if (table) {
    return <GLOluNote line={line} surface={surface} />;
  }
  return (
    <p
      className={`gl-olu-bulle gl-olu-bulle--${line.expression || 'neutre'}`}
      role="status"
      data-testid="gl-olu-bulle"
      data-moment={line.moment || ''}
    >
      {nomDOlu(speakerName) ? (
        <strong>
          {nomDOlu(speakerName)}
          {'\u00a0'}:{' '}
        </strong>
      ) : null}
      {typographieInsecable(line.texte)}
    </p>
  );
}

/**
 * Le médaillon d'Olu (table de jeu) : son portrait peint (`GL_olu_portrait`), son cercle vide le
 * temps de lire la médiathèque, son portrait actuel si l'image n'existe pas.
 */
function GLOluMedaillon({ expression }) {
  const { url: portrait, attente, enPanne } = useOluPeint();
  const { narrator } = useGlNarrator();
  const repli = !portrait && !attente;
  return (
    <span
      className={`gl-olu-medaillon${repli ? ' gl-olu-medaillon--repli' : ''}`}
      data-testid="gl-olu-medaillon"
      data-repli={repli ? 'true' : undefined}
      data-attente={attente ? 'true' : undefined}
      aria-hidden="true"
    >
      {portrait ? (
        <img src={portrait} alt="" decoding="async" draggable={false} onError={enPanne} />
      ) : null}
      {repli ? (
        <MascotSpeaker
          className="gl-olu-medaillon__mascotte"
          narrator={narrator}
          expression={expression || 'neutre'}
          size="face"
        />
      ) : null}
    </span>
  );
}

/** Olu en portrait : le médaillon dans un coin, la note épinglée. */
function GLOluNote({ line, surface }) {
  const reduit = usePrefersReducedMotion();
  return (
    <div
      className={`gl-olu-portrait gl-olu-portrait--${surface === 'projection' ? 'projection' : 'tablette'}${
        reduit ? ' is-reduit' : ''
      }`}
      style={{ '--gl-olu-medaillon': OLU_MEDAILLON }}
      data-testid="gl-olu-portrait"
      data-reduit={reduit ? 'true' : undefined}
    >
      <GLOluMedaillon expression={line.expression} />
      <p
        className={`gl-olu-bulle gl-olu-bulle--${line.expression || 'neutre'} gl-olu-note`}
        role="status"
        data-testid="gl-olu-bulle"
        data-moment={line.moment || ''}
      >
        <span className="gl-olu-note__punaise" aria-hidden="true" />
        {typographieInsecable(line.texte)}
      </p>
    </div>
  );
}

/**
 * L'erreur du jour (DEC-107) : pas la bulle du guide — une bulle à part, d'une autre teinte,
 * sous son étiquette. Sur la table, le médaillon d'Olu reste dans son coin : c'est lui qui la dit.
 */
function GLOluBetise({ line, table }) {
  const bulle = (
    <div
      className={`gl-olu-betise${table ? ' gl-olu-betise--table' : ''}`}
      role="status"
      data-testid="gl-olu-bulle"
      data-moment="erreur"
      data-betise="true"
    >
      <p className="gl-olu-betise__titre" data-testid="gl-olu-betise-titre">
        {TITRE_BETISE_DU_JOUR}
      </p>
      <p className="gl-olu-betise__texte" data-testid="gl-olu-betise-texte">
        {typographieInsecable(line.texte)}
      </p>
      {line.trouvee ? (
        <p className="gl-olu-betise__trouvee" data-testid="gl-olu-betise-trouvee">
          {typographieInsecable(line.trouvee)}
        </p>
      ) : null}
    </div>
  );
  if (!table) return bulle;
  return (
    <div
      className="gl-olu-portrait gl-olu-portrait--tablette gl-olu-portrait--betise"
      style={{ '--gl-olu-medaillon': OLU_MEDAILLON }}
      data-testid="gl-olu-portrait"
    >
      <GLOluMedaillon expression={line.expression} />
      {bulle}
    </div>
  );
}

/** La bulle repliée sur la tête d'Olu : aucun texte, rien à lire (DEC-107). */
function GLOluRepliee({ line, table }) {
  const { narrator } = useGlNarrator();
  if (table) {
    return (
      <div
        className="gl-olu-portrait gl-olu-portrait--tablette gl-olu-portrait--repliee"
        style={{ '--gl-olu-medaillon': OLU_MEDAILLON }}
        data-testid="gl-olu-repliee"
        aria-hidden="true"
      >
        <GLOluMedaillon expression={line.expression} />
      </div>
    );
  }
  return (
    <span className="gl-olu-repliee" data-testid="gl-olu-repliee" aria-hidden="true">
      <MascotSpeaker narrator={narrator} expression={line.expression || 'neutre'} size="face" />
    </span>
  );
}
