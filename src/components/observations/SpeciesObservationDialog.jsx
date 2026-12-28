import { useEffect, useState } from 'react';
import { DialogShell } from '../../shared/components/DialogShell.jsx';
import { getSpeciesObservation } from '../../services/observationsApi';
import { SpeciesObservationCard } from './SpeciesObservationCard.jsx';
import { OBSERVATION_TEXTS as T } from './observationTexts.js';

/**
 * Fiche d'une observation ouverte depuis le carnet. Relue auprès du serveur à chaque ouverture :
 * c'est lui qui dit si ce compte y a encore accès.
 *
 * @param {object} props
 * @param {string|number} props.observationId
 * @param {() => void} props.onClose
 */
export function SpeciesObservationDialog({ observationId, onClose }) {
  const [observation, setObservation] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getSpeciesObservation(observationId)
      .then((data) => {
        if (!cancelled) setObservation(data?.observation || null);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Chargement impossible');
      });
    return () => {
      cancelled = true;
    };
  }, [observationId]);

  return (
    <DialogShell
      open
      onClose={onClose}
      dialogClassName="log-modal fade-in species-obs-dialog"
      ariaLabelledBy="species-obs-view-title"
      showCloseButton
    >
      <h3 id="species-obs-view-title">{T.viewTitle}</h3>
      {error ? (
        <p className="species-obs-error" role="alert">
          {error}
        </p>
      ) : null}
      {!error && !observation ? <p className="species-obs-intro">Chargement…</p> : null}
      {observation ? (
        <div className="species-obs-card">
          <SpeciesObservationCard observation={observation} />
        </div>
      ) : null}
    </DialogShell>
  );
}
