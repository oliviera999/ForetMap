/**
 * Bouton « Y aller » d'une fiche de lieu et sa ligne d'aide (Visite et carte de travail de
 * ForêtMap) : direction et distance à vol d'oiseau, jamais un itinéraire. Le guidage lui-même
 * vit dans `MapGuideBar`, hors de la fiche.
 *
 * @param {object} props
 * @param {(() => void)|null} props.onGoTo `null` = rien n'est rendu (carte sans calage, parcours en cours…)
 * @param {boolean} [props.isTarget] le lieu est déjà visé
 * @param {string} [props.distanceLabel] distance mise en forme, si la position est connue
 * @param {string} [props.testId]
 */
export function PlaceGoToAction({ onGoTo, isTarget = false, distanceLabel = '', testId }) {
  if (!onGoTo) return null;
  return (
    <div className="visit-detail-panel__go">
      <button
        type="button"
        className="btn btn-primary btn-sm visit-detail-panel__go-btn"
        data-testid={testId}
        title="Afficher la direction et la distance depuis ta position"
        onClick={() => onGoTo()}
      >
        {isTarget ? 'Revoir la direction' : 'Y aller'}
      </button>
      <p className="visit-detail-panel__go-hint section-sub">
        {isTarget && distanceLabel
          ? `À ${distanceLabel} à vol d’oiseau.`
          : 'Direction à vol d’oiseau, pas un itinéraire.'}
      </p>
    </div>
  );
}
