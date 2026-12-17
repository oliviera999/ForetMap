import { MascotSpeaker } from '../../../shared/components/MascotSpeaker.jsx';
import '../../styles/gl-table-anim.css';
import { useGlNarrator } from '../../hooks/useGlNarrator.js';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion.js';
import { useIconePeinte } from '../GLIconePeinte.jsx';
import { GL_OLU_PORTRAIT, nomDOlu } from '../GLOluMedaillonPeint.jsx';

export { GL_OLU_PORTRAIT };

/**
 * Le médaillon d'Olu par monde (DEC-139, DEC-142, DEC-145 ; loi d'Allen) : plateau 1 l'otocyon,
 * 2 le fennec, 3 le renard roux, 4 le renard polaire (taïga et toundra). Clé de médiathèque
 * `GL_olu_portrait_p<n>` ; `null` hors des plateaux 1 à 4 (le médaillon commun sert alors).
 */
export function cleOluPortrait(plateau) {
  const n = Number(plateau);
  return [1, 2, 3, 4].includes(n) ? `${GL_OLU_PORTRAIT}_p${n}` : null;
}

/** Taille du médaillon (px) : 72 sur la tablette, 112 en projection. */
export const OLU_MEDAILLON_PX = Object.freeze({ tablette: 72, projection: 112 });

/** En tête de la bulle de l'erreur du jour (DEC-107), mot pour mot. */
export const TITRE_BETISE_DU_JOUR = 'La bêtise du jour';

/**
 * Bulle d'Olu commentateur (« Tenir à deux ») : une ligne par événement, cachée tant qu'Olu
 * est figé (passage de l'oiseau). Aucun texte n'est inventé côté client hors repli.
 *
 * Le nom (lot coherence-1) : avec le médaillon, la phrase seule (le portrait dit qui parle) ;
 * sans médaillon (texte seul), « Olu : » devant — jamais « OLU : ».
 *
 * Table de jeu (lot ecrans-11, étape 2) : Olu parle depuis un **médaillon peint** — celui du
 * monde quand l'écran passe `plateau` (DEC-142, `cleOluPortrait`), sinon `GL_olu_portrait` ;
 * repli : son portrait actuel, `MascotSpeaker`, dans un cercle de laiton —
 * posé dans un coin ; sa ligne devient une **note épinglée** sur parchemin (punaise de laiton,
 * − 1,5°). Le texte ne change pas, mot pour mot. Sans `table` (console du prof, interrupteur
 * coupé) : le paragraphe d'avant.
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
  plateau = null,
}) {
  if (!line || frozen) return null;
  if (line.moment === 'repliee')
    return <GLOluRepliee line={line} table={table} plateau={plateau} />;
  if (line.moment === 'erreur') return <GLOluBetise line={line} table={table} plateau={plateau} />;
  if (table) {
    return <GLOluNote line={line} surface={surface} plateau={plateau} />;
  }
  return (
    <p
      className={`gl-olu-bulle gl-olu-bulle--${line.expression || 'neutre'}`}
      role="status"
      data-testid="gl-olu-bulle"
      data-moment={line.moment || ''}
    >
      {nomDOlu(speakerName) ? <strong>{nomDOlu(speakerName)} : </strong> : null}
      {line.texte}
    </p>
  );
}

/**
 * Le médaillon d'Olu (table de jeu) : le portrait peint du monde (`plateau`, `cleOluPortrait`),
 * sinon le portrait peint commun (`GL_olu_portrait`), sinon son portrait actuel en repli.
 */
function GLOluMedaillon({ expression, plateau = null }) {
  const portraitDuMonde = useIconePeinte(cleOluPortrait(plateau));
  const portraitCommun = useIconePeinte(GL_OLU_PORTRAIT);
  const portrait = portraitDuMonde || portraitCommun;
  const { narrator } = useGlNarrator();
  return (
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
          expression={expression || 'neutre'}
          size="face"
        />
      )}
    </span>
  );
}

/** Olu en portrait : le médaillon dans un coin, la note épinglée. */
function GLOluNote({ line, surface, plateau }) {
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
      <GLOluMedaillon expression={line.expression} plateau={plateau} />
      <p
        className={`gl-olu-bulle gl-olu-bulle--${line.expression || 'neutre'} gl-olu-note`}
        role="status"
        data-testid="gl-olu-bulle"
        data-moment={line.moment || ''}
      >
        <span className="gl-olu-note__punaise" aria-hidden="true" />
        {line.texte}
      </p>
    </div>
  );
}

/**
 * L'erreur du jour (DEC-107) : pas la bulle du guide — une bulle à part, d'une autre teinte,
 * sous son étiquette. Sur la table, le médaillon d'Olu reste dans son coin : c'est lui qui la dit.
 */
function GLOluBetise({ line, table, plateau }) {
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
        {line.texte}
      </p>
      {line.trouvee ? (
        <p className="gl-olu-betise__trouvee" data-testid="gl-olu-betise-trouvee">
          {line.trouvee}
        </p>
      ) : null}
    </div>
  );
  if (!table) return bulle;
  return (
    <div
      className="gl-olu-portrait gl-olu-portrait--tablette gl-olu-portrait--betise"
      style={{ '--gl-olu-medaillon': `${OLU_MEDAILLON_PX.tablette}px` }}
      data-testid="gl-olu-portrait"
    >
      <GLOluMedaillon expression={line.expression} plateau={plateau} />
      {bulle}
    </div>
  );
}

/** La bulle repliée sur la tête d'Olu : aucun texte, rien à lire (DEC-107). */
function GLOluRepliee({ line, table, plateau }) {
  const { narrator } = useGlNarrator();
  if (table) {
    return (
      <div
        className="gl-olu-portrait gl-olu-portrait--tablette gl-olu-portrait--repliee"
        style={{ '--gl-olu-medaillon': `${OLU_MEDAILLON_PX.tablette}px` }}
        data-testid="gl-olu-repliee"
        aria-hidden="true"
      >
        <GLOluMedaillon expression={line.expression} plateau={plateau} />
      </div>
    );
  }
  return (
    <span className="gl-olu-repliee" data-testid="gl-olu-repliee" aria-hidden="true">
      <MascotSpeaker narrator={narrator} expression={line.expression || 'neutre'} size="face" />
    </span>
  );
}
