import { AuthedImage } from '../AuthedImage.jsx';
import {
  OBSERVATION_STATUS_LABELS,
  OBSERVATION_TEXTS as T,
  detectionModeLabel,
} from './observationTexts.js';
import './speciesObservations.css';

export function formatObservationDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

export function observationPlace(item) {
  return item.zone_name || item.marker_label || item.place_label || '';
}

/**
 * Observation envoyée, en lecture : espèce, statut, date et lieu, texte, photos, note de
 * l'enseignant. Commune à « Mes observations » et à la fiche ouverte depuis le carnet.
 *
 * @param {object} props
 * @param {object} props.observation réponse de `GET /api/species-observations/:id`
 * @param {import('react').ReactNode} [props.children] actions
 */
export function SpeciesObservationCard({ observation: o, children = null }) {
  const place = observationPlace(o);
  return (
    <>
      <div className="species-obs-card__head">
        <span className="species-obs-card__title">
          {o.plant_name
            ? `${o.plant_emoji ? `${o.plant_emoji} ` : ''}${o.plant_name}`
            : 'Espèce non précisée'}
        </span>
        <span className={`species-obs-status species-obs-status--${o.status}`}>
          {OBSERVATION_STATUS_LABELS[o.status] || o.status}
        </span>
      </div>
      <p className="species-obs-card__meta">
        {formatObservationDate(o.observed_at)}
        {o.map_label ? ` · ${o.map_label}` : ''}
        {place ? ` · ${place}` : ''}
        {o.detection_mode ? ` · ${detectionModeLabel(o.detection_mode)}` : ''}
      </p>
      {o.text ? <p className="species-obs-card__text">{o.text}</p> : null}
      {Array.isArray(o.photos) && o.photos.length > 0 ? (
        <div className="species-obs-card__photos">
          {o.photos.map((ph) => (
            <AuthedImage key={ph.id} src={ph.url} alt="Photo de l’observation" />
          ))}
        </div>
      ) : null}
      {o.decision_note ? (
        <p className="species-obs-card__note">
          <strong>{T.teacherNote} :</strong> {o.decision_note}
        </p>
      ) : null}
      {children}
    </>
  );
}
