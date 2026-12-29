import { useState } from 'react';
import { PrefillSourceBadge } from '../../../shared/biodiv/PrefillSourceBadge.jsx';
import { resolveExternalImageUrl } from '../../../shared/privacy/externalAssets.js';
import { GL_SPECIES_FIELD_LABELS } from '../../utils/glSpeciesFieldLabels.js';
import { GLButton } from '../ui/GLButton.jsx';

/**
 * Propositions d'une pré-saisie, à reprendre une par une. Rien n'est coché au départ ; un champ
 * déjà rempli montre ce que la reprise remplacerait. La source de chaque proposition reste
 * visible. Un texte à relire (`aRelire`) ne se coche qu'à la main. Sert à la pré-saisie des sources externes et à Pl@ntNet.
 *
 * @param {object} props
 * @param {Array<object>} props.propositions (`glSpeciesPrefillPropositions`, `glSpeciesPlantnetPropositions`)
 * @param {Array<object>} [props.photos] photos proposées (une seule à choisir)
 * @param {boolean} [props.disabled]
 * @param {(choisies: Array<object>) => void} props.onApply reprend les propositions choisies
 * @param {() => void} props.onClose écarte les propositions
 */
export function GLSpeciesPrefillChoices({
  propositions,
  photos = [],
  disabled = false,
  onApply,
  onClose,
}) {
  const [coches, setCoches] = useState({});
  const [photoChoisie, setPhotoChoisie] = useState('');
  const [photosAbsentes, setPhotosAbsentes] = useState({});

  const choisies = [
    ...propositions.filter((p) => coches[p.id]),
    ...photos.filter((p) => p.id === photoChoisie),
  ];
  const vides = propositions.filter((p) => !p.actuelle && !p.aRelire);

  if (propositions.length === 0 && photos.length === 0) {
    return (
      <div className="gl-species-prefill__choix">
        <p className="gl-hint">
          Rien de nouveau : la fiche dit déjà tout ce que la source propose.
        </p>
        <GLButton type="button" variant="ghost" size="sm" onClick={onClose}>
          Fermer
        </GLButton>
      </div>
    );
  }

  return (
    <div className="gl-species-prefill__choix">
      {vides.length > 0 ? (
        <GLButton
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={() =>
            setCoches((prev) => ({
              ...prev,
              ...Object.fromEntries(vides.map((p) => [p.id, true])),
            }))
          }
        >
          Cocher les champs encore vides
        </GLButton>
      ) : null}
      {propositions.some((p) => p.aRelire) ? (
        <p className="gl-hint">Ce qui est à relire se coche à part, après lecture.</p>
      ) : null}
      <ul className="gl-species-prefill__liste">
        {propositions.map((p) => (
          <li key={p.id}>
            <label className="gl-species-prefill__ligne">
              <input
                type="checkbox"
                checked={Boolean(coches[p.id])}
                disabled={disabled}
                onChange={(e) => setCoches((prev) => ({ ...prev, [p.id]: e.target.checked }))}
              />
              <strong>{GL_SPECIES_FIELD_LABELS[p.champ] || p.champ}</strong>
              <PrefillSourceBadge sourceMeta={{ source: p.source }} />
              {p.confiance != null ? (
                <small className="gl-hint">confiance {Math.round(p.confiance * 100)} %</small>
              ) : null}
            </label>
            <p className="gl-species-prefill__valeur">{p.valeur}</p>
            {p.actuelle ? (
              <p className="gl-species-prefill__actuelle">
                Remplacerait : <span>{p.actuelle}</span>
              </p>
            ) : null}
            {p.remarque ? <p className="gl-hint">{p.remarque}</p> : null}
          </li>
        ))}
      </ul>
      {photos.length > 0 ? (
        <fieldset className="gl-species-prefill__photos">
          <legend>Photo (une seule, avec son crédit et sa licence)</legend>
          <label className="gl-species-prefill__ligne">
            <input
              type="radio"
              name="gl-species-prefill-photo"
              checked={photoChoisie === ''}
              disabled={disabled}
              onChange={() => setPhotoChoisie('')}
            />
            Ne reprendre aucune photo
          </label>
          <ul className="gl-species-prefill__grille">
            {photos.map((photo, index) => (
              <li key={photo.id}>
                <label className="gl-species-prefill__ligne">
                  <input
                    type="radio"
                    name="gl-species-prefill-photo"
                    checked={photoChoisie === photo.id}
                    disabled={disabled}
                    onChange={() => setPhotoChoisie(photo.id)}
                  />
                  Photo {index + 1}
                  <PrefillSourceBadge sourceMeta={{ source: photo.source }} />
                </label>
                {photosAbsentes[photo.id] ? (
                  <p className="gl-hint">Aperçu indisponible.</p>
                ) : (
                  <img
                    src={resolveExternalImageUrl(photo.url)}
                    alt=""
                    loading="lazy"
                    onError={() => setPhotosAbsentes((prev) => ({ ...prev, [photo.id]: true }))}
                  />
                )}
                <p className="gl-hint">
                  {photo.credit || 'Crédit non fourni'} — {photo.licence || 'licence non fournie'}
                  {photo.page ? (
                    <>
                      {' · '}
                      <a href={photo.page} target="_blank" rel="noopener noreferrer">
                        page de la photo
                      </a>
                    </>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : null}
      <div className="gl-inline-actions">
        <GLButton
          type="button"
          variant="primary"
          disabled={disabled || choisies.length === 0}
          onClick={() => onApply(choisies)}
        >
          Reprendre la sélection ({choisies.length})
        </GLButton>
        <GLButton type="button" variant="ghost" onClick={onClose}>
          Écarter
        </GLButton>
      </div>
    </div>
  );
}
