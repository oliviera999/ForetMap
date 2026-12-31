import { TEXTES_DU_MOMENT } from '../../utils/glTenirMoment.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLIndicesCaravane } from './GLIndicesCaravane.jsx';

/**
 * Ce qui se pose sur le plateau de l'écran d'équipe pour le mettre en grand (`useGlGrandPlateau`) :
 * un seul bouton, « Agrandir la carte » puis « Fermer » au même endroit (le focus y revient de
 * lui-même), et, en grand, pendant une fouille ou une sonde, la barre qui remplace la carte du
 * moment : la phrase, le compte des fouilles, les indices, un refus éventuel (la colonne qui le dit
 * d'ordinaire est recouverte), « Arrêter de fouiller ».
 */
export function GLGrandPlateauCommandes({
  grand,
  /** Question ouverte : le plateau est flou et hors d'atteinte, rien à agrandir. */
  cache = false,
  /** `fouille` | `sonde` | `null` : ce que le toucher du paysage envoie. */
  visee = null,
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
        <div className="gl-grand-plateau__barre" data-testid="gl-grand-plateau-barre">
          <p className="gl-grand-plateau__phrase">
            {visee === 'sonde' ? TEXTES_DU_MOMENT.sonde : TEXTES_DU_MOMENT.fouille}
            {visee === 'fouille' && compte ? ` · ${compte}` : ''}
          </p>
          <GLIndicesCaravane carnet={carnet} taille="carte" />
          {erreur ? (
            <p className="gl-grand-plateau__erreur" role="alert">
              {erreur}
            </p>
          ) : null}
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
      ) : null}
    </>
  );
}
