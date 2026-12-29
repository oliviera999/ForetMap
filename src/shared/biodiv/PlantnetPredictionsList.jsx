import { pickPlantnetVernacularName } from './plantnetIdentify.js';

/**
 * Liste des propositions d'espèces Pl@ntNet — commune à ForetMap et G&L.
 * Présentation pure : libellé (nom scientifique) + score % + nom usuel, et un bouton « Utiliser pour
 * le formulaire » par proposition. `null` si aucune proposition.
 *
 * @param {object} props
 * @param {Array} props.predictions prédictions Pl@ntNet (`scientificName`, `score`, `commonNames`…)
 * @param {boolean} [props.applying] import des photos en cours (libellé du bouton)
 * @param {boolean} [props.disabled] désactive les boutons
 * @param {(pred: object) => void} props.onApply applique une proposition au formulaire
 * @param {string} [props.boutonClassName] classes du bouton, propres au produit
 * @param {string} [props.applyLabel] libellé du bouton
 */
export function PlantnetPredictionsList({
  predictions = [],
  applying = false,
  disabled = false,
  onApply,
  boutonClassName = 'btn btn-ghost btn-sm',
  applyLabel = 'Utiliser pour le formulaire',
}) {
  if (!predictions || predictions.length === 0) return null;
  return (
    <div className="species-prefill__propositions">
      <strong>Propositions</strong>
      {predictions.map((p, idx) => {
        const label =
          String(p.scientificName || p.scientificNameWithoutAuthor || '').trim() ||
          `Taxon ${idx + 1}`;
        const scorePct =
          p.score != null && Number.isFinite(Number(p.score))
            ? Math.round(Number(p.score) * 1000) / 10
            : null;
        const vern = pickPlantnetVernacularName(p.commonNames);
        return (
          <div key={`pn-id-${idx}-${label}`} className="species-prefill__proposition">
            <div className="species-prefill__proposition-texte">
              <div className="species-prefill__proposition-nom">
                {label}
                {scorePct != null ? ` — ${scorePct} %` : ''}
              </div>
              {vern && <div className="species-prefill__proposition-usuel">{vern}</div>}
            </div>
            <button
              type="button"
              className={boutonClassName}
              disabled={disabled}
              onClick={() => onApply(p)}
            >
              {applying ? 'Import des photos…' : applyLabel}
            </button>
          </div>
        );
      })}
    </div>
  );
}
