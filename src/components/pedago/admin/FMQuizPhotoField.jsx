import { useEffect, useState } from 'react';
import { api } from '../../../services/api.js';
import { quizApiPaths } from '../../../services/quizApi.js';
import { FallbackImage } from '../../../shared/components/FallbackImage.jsx';
import { PLANT_PHOTO_KIND_ENUM } from '../../../shared/enums/biodivEnums.js';
import { QuestionPhotoUrlField } from '../../../shared/qcm/QuestionPhotoUrlField.jsx';
import { champsPhotoRepris, nomDansBonneReponse } from '../../../utils/quizPlantPhotoReuse.js';
import { FmField, FmInput } from './fmQuizFormControls.jsx';
import './fmQuizPhotoField.css';

const PHOTO_FIELD_UI = {
  Field: FmField,
  Input: FmInput,
  errorClassName: 'pedago-qcm-admin__error',
  hintClassName: 'section-sub',
};

/** Photos des fiches liées à la question enregistrée ; `null` tant qu'elles ne sont pas lues. */
function useLinkedPlantPhotos(questionCode) {
  const [state, setState] = useState({ code: null, plants: null, error: '' });
  useEffect(() => {
    if (!questionCode) return undefined;
    let active = true;
    api(quizApiPaths.adminPlantPhotos(questionCode))
      .then((data) => {
        const plants = Array.isArray(data?.plants) ? data.plants : [];
        if (active) setState({ code: questionCode, plants, error: '' });
      })
      .catch(() => {
        const error = 'Photos des fiches liées : chargement impossible.';
        if (active) setState({ code: questionCode, plants: [], error });
      });
    return () => {
      active = false;
    };
  }, [questionCode]);
  return state.code === questionCode ? state : { plants: null, error: '' };
}

function PlantPhotoPicker({ form, selectedCode, avis, onPick }) {
  const { plants, error } = useLinkedPlantPhotos(selectedCode);
  if (error) return <p className="pedago-qcm-admin__error">{error}</p>;
  if (!plants?.length) return null;

  return (
    <section className="fm-photo-picker" aria-label="Reprendre la photo d’une fiche liée">
      <h5>Reprendre la photo d’une fiche liée</h5>
      <p className="section-sub">
        Attention : une photo peut donner la réponse. Relisez l’énoncé et les choix avant de la
        reprendre. Avant de répondre, l’élève voit la photo, le crédit et la licence ; la légende ne
        s’affiche qu’après.
      </p>
      {plants.map((plant) => {
        const nom = nomDansBonneReponse(form, plant);
        return (
          <div key={plant.plant_id} className="fm-photo-picker__plant">
            <strong>{plant.name}</strong>
            {nom ? (
              <p className="fm-photo-picker__alerte">
                ⚠️ « {nom} » figure dans la bonne réponse : cette photo risque de la donner.
              </p>
            ) : null}
            <div className="fm-photo-picker__photos">
              {plant.photos.map((photo) => {
                const mention = [photo.credit, photo.licence].filter(Boolean).join(' — ');
                return (
                  <button
                    key={photo.id}
                    type="button"
                    className="fm-photo-picker__photo"
                    aria-pressed={form.photo_url === photo.url}
                    onClick={() => onPick(plant, photo)}
                  >
                    <FallbackImage
                      src={photo.url}
                      thumbWidth={250}
                      fallback={<span className="section-sub">Image indisponible</span>}
                    />
                    <span>
                      {plant.name} : {PLANT_PHOTO_KIND_ENUM.labels[photo.kind] || 'Photo'}
                    </span>
                    <small>{mention || 'Crédit non renseigné'}</small>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      <div role="status">
        {avis
          ? [
              'Photo reprise. Rien n’est enregistré tant que vous n’avez pas cliqué sur « Enregistrer ».',
              ...avis,
            ].map((ligne) => (
              <p key={ligne} className="section-sub">
                {ligne}
              </p>
            ))
          : null}
      </div>
    </section>
  );
}

/** Adresse de la photo d'une question, précédée des photos des fiches liées à reprendre. */
export function FMQuizPhotoField(ctx) {
  const { form, setField, selectedCode, savedQuestion } = ctx;
  // Dernière reprise : `avis` vaut pour cette question jusqu'à l'enregistrement suivant.
  const [reprise, setReprise] = useState({ n: 0, code: null, saved: null, avis: null });
  const enCours = reprise.code === selectedCode && reprise.saved === savedQuestion;

  function reprendre(plant, photo) {
    const { champs, avis } = champsPhotoRepris(plant, photo);
    for (const [key, value] of Object.entries(champs)) setField(key, value);
    setReprise((prev) => ({ n: prev.n + 1, code: selectedCode, saved: savedQuestion, avis }));
  }

  return (
    <div className="fm-photo-field">
      <PlantPhotoPicker
        form={form}
        selectedCode={selectedCode}
        avis={enCours ? reprise.avis : null}
        onPick={reprendre}
      />
      {/* Remonté à chaque reprise : la photo reprise devient l'origine du champ, son crédit est
          donc vidé si l'adresse est ensuite changée à la main. */}
      <QuestionPhotoUrlField
        key={reprise.n}
        {...ctx}
        savedQuestion={enCours ? null : savedQuestion}
        ui={PHOTO_FIELD_UI}
      />
    </div>
  );
}
