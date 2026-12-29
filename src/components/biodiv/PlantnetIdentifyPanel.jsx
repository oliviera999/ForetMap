import { useState } from 'react';
import { api } from '../../services/api';
import { uploadPlantPhotoRequest } from './plantPhotoUpload.js';
import {
  filterNonEmptyIdentifySlots,
  derivePlantnetNameUpdate,
} from '../../utils/plantnetIdentify.js';
import { addFormPhoto } from '../../utils/plantPhotos.js';
import { usePlantnetIdentify } from '../../shared/biodiv/usePlantnetIdentify.js';
import { PlantnetIdentifyForm } from '../../shared/biodiv/PlantnetIdentifyForm.jsx';

/**
 * Ordre des champs pour les images envoyées à Pl@ntNet : la 1re image = illustration principale (`photo`),
 * les suivantes = autres cases photo du formulaire.
 */
const PLANTNET_IDENTIFY_PHOTO_FIELD_ORDER = [
  'photo',
  'photo_species',
  'photo_leaf',
  'photo_flower',
  'photo_fruit',
  'photo_harvest_part',
];

/** Habillage des boutons du formulaire partagé, dans ForetMap. */
const BOUTONS = {
  principal: 'btn btn-sm',
  secondaire: 'btn btn-secondary btn-sm',
  discret: 'btn btn-ghost btn-sm',
};

const identifyPlant = (body) => api('/api/plants/plantnet-identify', 'POST', body);

/**
 * Panneau d'identification Pl@ntNet du formulaire de fiche plante — extrait de `PlantEditForm`
 * (`foretmap-views.jsx`, O6). Les images, l'appel et les propositions sont communs avec G&L
 * (`src/shared/biodiv/`) ; ici, l'application au formulaire : noms via `setForm`, import des photos
 * via `/api/plants/:id/photo-upload`. Dérivation des noms : `utils/plantnetIdentify.js`.
 *
 * @param {object} props
 * @param {boolean} [props.saving] enregistrement de la fiche en cours (désactive les actions)
 * @param {string|number|null} [props.plantId] id de la fiche (pour l'upload des photos)
 * @param {() => Promise<string|number>} [props.onEnsurePlantId] crée la fiche si besoin, renvoie son id
 * @param {(updater: Function) => void} props.setForm setter du formulaire parent
 * @param {(msg: string) => void} [props.onToast] notification utilisateur
 * @param {(plantId: string|number, body: object) => Promise<object>} [props.onUploadPhoto]
 *   téléversement dans la file d’enregistrement de la fiche (adopte la révision renvoyée)
 */
export function PlantnetIdentifyPanel({
  saving = false,
  plantId = null,
  onEnsurePlantId = null,
  setForm,
  onToast,
  onUploadPhoto = null,
}) {
  const identification = usePlantnetIdentify({ identify: identifyPlant, notify: onToast });
  const [identifyApplying, setIdentifyApplying] = useState(false);

  const applyIdentifyPrediction = async (pred) => {
    if (!pred || typeof pred !== 'object') return;
    setForm((f) => ({ ...f, ...derivePlantnetNameUpdate(pred, f) }));

    const slots = filterNonEmptyIdentifySlots(identification.slots);
    if (slots.length === 0) {
      onToast?.(
        'Nom mis à jour — ajoute des photos d’identification pour les importer dans la fiche.',
      );
      return;
    }

    let targetId = plantId;
    if (!targetId && typeof onEnsurePlantId === 'function') {
      targetId = await onEnsurePlantId();
    }
    if (!targetId) {
      onToast?.('Enregistre la fiche (nom) pour importer les photos, puis réessaie.');
      return;
    }

    setIdentifyApplying(true);
    try {
      for (let i = 0; i < slots.length; i++) {
        const field = PLANTNET_IDENTIFY_PHOTO_FIELD_ORDER[i];
        if (!field) break;
        const imageData = slots[i].imageData;
        const position = i === 0 ? 'prepend' : 'append';
        const result = await uploadPlantPhotoRequest(
          targetId,
          { field, imageData, position },
          onUploadPhoto,
        );
        const newUrl = result?.url;
        if (!newUrl) continue;
        // Liste de photos du formulaire (migration 303) : la photo téléversée s'y ajoute,
        // sans auteur ni licence — à compléter dans la section « Photos ».
        setForm((prev) => ({
          ...prev,
          photos: addFormPhoto(
            prev.photos,
            { kind: field, url: newUrl, source: 'televersement' },
            position,
          ),
        }));
      }
      onToast?.('Proposition appliquée : noms et photos d’identification importés ✓');
    } catch (e) {
      onToast?.('Import des photos : ' + (e?.message || 'erreur'));
    } finally {
      setIdentifyApplying(false);
    }
  };

  return (
    <PlantnetIdentifyForm
      identification={identification}
      disabled={saving}
      applying={identifyApplying}
      onApply={applyIdentifyPrediction}
      boutons={BOUTONS}
      intro={
        <>
          Envoie 1 à 5 images de la <strong>même</strong> plante (feuille, fleur, fruit…), depuis la{' '}
          <strong>galerie</strong> ou en <strong>prenant une photo</strong> avec le téléphone
          (bouton « Appareil photo », caméra arrière si disponible). Le serveur appelle Pl@ntNet ;
          choisis une proposition puis « Utiliser pour le formulaire » : les noms sont renseignés et
          les images sont importées (la 1<sup>re</sup> sert de <strong>photo principale</strong>{' '}
          pour illustrer la fiche ; les suivantes remplissent les autres cases photo). Tu peux
          ensuite lancer la pré-saisie ci-dessous. Données soumises aux conditions d’usage{' '}
          <a href="https://my.plantnet.org/" target="_blank" rel="noreferrer">
            my.plantnet.org
          </a>
          .
        </>
      }
    />
  );
}
