import { MascotSpeaker } from '../../../shared/components/MascotSpeaker.jsx';
import '../../styles/gl-table-anim.css';
import { useGlNarrator } from '../../hooks/useGlNarrator.js';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion.js';
import { useIconePeinte } from '../GLIconePeinte.jsx';

/** Clé de médiathèque du médaillon peint d'Olu (lot ecrans-11) ; sans elle, le portrait actuel. */
export const GL_OLU_PORTRAIT = 'GL_olu_portrait';

/** Taille du médaillon (px) : 72 sur la tablette, 112 en projection. */
export const OLU_MEDAILLON_PX = Object.freeze({ tablette: 72, projection: 112 });

/**
 * Bulle d'Olu commentateur (« Tenir à deux ») : une ligne par événement, cachée tant qu'Olu
 * est figé (passage de l'oiseau). Aucun texte n'est inventé côté client hors repli.
 *
 * Table de jeu (lot ecrans-11, étape 2) : Olu parle depuis un **médaillon peint**
 * (`GL_olu_portrait` ; repli : son portrait actuel, `MascotSpeaker`, dans un cercle de laiton),
 * posé dans un coin ; sa ligne devient une **note épinglée** sur parchemin (punaise de laiton,
 * − 1,5°). Le texte ne change pas, mot pour mot. Sans `table` (console du prof, interrupteur
 * coupé) : le paragraphe d'avant.
 */
export function GLOluBulle({
  line,
  speakerName = 'OLU',
  frozen = false,
  table = false,
  surface = 'tablette',
}) {
  if (!line || frozen) return null;
  if (table) return <GLOluNote line={line} speakerName={speakerName} surface={surface} />;
  return (
    <p
      className={`gl-olu-bulle gl-olu-bulle--${line.expression || 'neutre'}`}
      role="status"
      data-testid="gl-olu-bulle"
      data-moment={line.moment || ''}
    >
      {speakerName ? <strong>{speakerName} : </strong> : null}
      {line.texte}
    </p>
  );
}

/** Olu en portrait : le médaillon dans un coin, la note épinglée. */
function GLOluNote({ line, speakerName, surface }) {
  const portrait = useIconePeinte(GL_OLU_PORTRAIT);
  const { narrator } = useGlNarrator();
  const reduit = usePrefersReducedMotion();
  const taille = OLU_MEDAILLON_PX[surface] || OLU_MEDAILLON_PX.tablette;
  return (
    <div
      className={`gl-olu-portrait gl-olu-portrait--${surface === 'projection' ? 'projection' : 'tablette'}${
        reduit ? ' is-reduit' : ''
      }`}
      style={{ '--gl-olu-medaillon': `${taille}px` }}
      data-testid="gl-olu-portrait"
      data-reduit={reduit ? 'true' : undefined}
    >
      <span
        className={`gl-olu-medaillon${portrait ? '' : ' gl-olu-medaillon--repli'}`}
        data-testid="gl-olu-medaillon"
        data-repli={portrait ? undefined : 'true'}
        aria-hidden="true"
      >
        {portrait ? (
          <img src={portrait} alt="" decoding="async" draggable={false} />
        ) : (
          <MascotSpeaker
            className="gl-olu-medaillon__mascotte"
            narrator={narrator}
            expression={line.expression || 'neutre'}
            size="face"
          />
        )}
      </span>
      <p
        className={`gl-olu-bulle gl-olu-bulle--${line.expression || 'neutre'} gl-olu-note`}
        role="status"
        data-testid="gl-olu-bulle"
        data-moment={line.moment || ''}
      >
        <span className="gl-olu-note__punaise" aria-hidden="true" />
        {speakerName ? <strong>{speakerName} : </strong> : null}
        {line.texte}
      </p>
    </div>
  );
}
