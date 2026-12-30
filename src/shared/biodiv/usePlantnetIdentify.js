import { useState } from 'react';
import { compressImageWithPreset } from '../platform/image';
import {
  PLANTNET_IDENTIFY_MAX_IMAGES,
  buildPlantnetIdentifyImages,
  newPlantnetIdentifySlot,
} from './plantnetIdentify.js';

/**
 * État d'une identification Pl@ntNet : 1 à 5 images avec leur organe, l'appel au serveur, les
 * propositions reçues. Le transport est injecté (chaque produit a sa route) ; appliquer une
 * proposition reste l'affaire de l'écran.
 *
 * @param {object} options
 * @param {(body: { images: object[], nbResults: number, lang: string }) => Promise<object>} options.identify
 *   appel de la route d'identification du produit
 * @param {(message: string) => void} [options.notify] message court à la personne
 */
export function usePlantnetIdentify({ identify, notify }) {
  const [slots, setSlots] = useState(() => [newPlantnetIdentifySlot()]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [predictions, setPredictions] = useState([]);

  const addSlot = () => {
    setSlots((prev) =>
      prev.length >= PLANTNET_IDENTIFY_MAX_IMAGES ? prev : [...prev, newPlantnetIdentifySlot()],
    );
  };

  const removeSlot = (key) => {
    setSlots((prev) => {
      const next = prev.filter((r) => r.key !== key);
      return next.length === 0 ? [newPlantnetIdentifySlot()] : next;
    });
  };

  const setSlotOrgan = (key, organ) => {
    setSlots((prev) => prev.map((r) => (r.key === key ? { ...r, organ } : r)));
  };

  const chooseFile = async (key, file) => {
    if (!file) return;
    try {
      const imageData = await compressImageWithPreset(file, 'plant');
      setSlots((prev) =>
        prev.map((r) => (r.key === key ? { ...r, imageData, fileName: file.name || '' } : r)),
      );
    } catch {
      notify?.('Impossible de lire cette image.');
    }
  };

  const run = async () => {
    const images = buildPlantnetIdentifyImages(slots);
    if (images.length === 0) {
      notify?.('Ajoute au moins une photo (1 à 5).');
      return;
    }
    setLoading(true);
    setError('');
    setPredictions([]);
    try {
      const data = await identify({ images, nbResults: 10, lang: 'fr' });
      const preds = Array.isArray(data?.predictions) ? data.predictions : [];
      setPredictions(preds);
      if (preds.length === 0) {
        notify?.('Aucune espèce proposée — essaie d’autres photos ou organes.');
      }
    } catch (e) {
      setError(e?.message || 'Identification indisponible');
      notify?.(String(e?.message || 'Identification indisponible'));
    } finally {
      setLoading(false);
    }
  };

  return {
    slots,
    loading,
    error,
    predictions,
    addSlot,
    removeSlot,
    setSlotOrgan,
    chooseFile,
    run,
  };
}
