import { TEXTES_DU_MOMENT } from '../../utils/glTenirMoment.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLIndicesCaravane } from './GLIndicesCaravane.jsx';

/**
 * Ce qui accompagne le plateau de l'écran d'équipe pour le mettre en grand (`useGlGrandPlateau`) :
 * un seul bouton, « Agrandir la carte » puis « Fermer » au même endroit (le focus y revient de
 * lui-même), et, en grand, pendant une fouille ou une sonde, la barre qui remplace la carte du
 * moment : la phrase, le compte des fouilles, « Arrêter de fouiller », un refus éventuel (la colonne
 * qui le dit d'ordinaire est recouverte), les indices.
 *
 * La barre n'est jamais posée sur la carte : elle a sa place à côté (`gl-grand-plateau.css`).
 */
export function GLGrandPlateauCommandes({
  grand,
  /** Question ouverte : le plateau est flou et hors d'atteinte, rien à agrandir. */
  cache = false,
  /** `fouille` | `sonde` | `null` : la barre à montrer. */
  visee = null,
  /**
   * Le toucher est parti, la barre reste le temps de voir le verdict : plus rien n'est attendu, la
   * phrase et le bouton s'effacent (absents, jamais grisés) en gardant leur place.
   */
  jouee = false,
  compte = null,
  carnet = null,
  occupe = false,
  erreur = '',
  onArreterFouille = null,
}) {
  if (cache) return null;
  const { visible } = grand;
  return (
    <>
      <button
        type="button"
        className="gl-grand-plateau__bouton"
        aria-label={visible ? 'Fermer la grande carte' : 'Agrandir la carte'}
        aria-expanded={visible ? undefined : false}
        onClick={visible ? grand.fermer : grand.ouvrir}
        data-testid="gl-grand-plateau-bouton"
      >
        <span aria-hidden="true">{visible ? '✕' : '⛶'}</span>
        {visible ? <span className="gl-grand-plateau__mot">Fermer</span> : null}
      </button>
      {visible && visee ? (
        <div
          className="gl-grand-plateau__barre"
          data-testid="gl-grand-plateau-barre"
          data-gl-barre-visee={visee}
        >
          {/* Le bouton avant la liste : l'ordre au clavier suit l'ordre à l'écran. */}
          <div className={`gl-grand-plateau__tete${jouee ? ' is-jouee' : ''}`}>
            <p className="gl-grand-plateau__phrase">
              {visee === 'sonde' ? TEXTES_DU_MOMENT.sonde : TEXTES_DU_MOMENT.fouille}
              {visee === 'fouille' && compte ? ` · ${compte}` : ''}
            </p>
            {visee === 'fouille' ? (
              <GLButton
                type="button"
                variant="secondary"
                disabled={occupe}
                onClick={() => onArreterFouille?.()}
              >
                Arrêter de fouiller
              </GLButton>
            ) : null}
          </div>
          {erreur ? (
            <p className="gl-grand-plateau__erreur" role="alert">
              {erreur}
            </p>
          ) : null}
          <GLIndicesCaravane carnet={carnet} taille="carte" />
        </div>
      ) : null}
    </>
  );
}
