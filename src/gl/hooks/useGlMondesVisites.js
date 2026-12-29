import { useEffect, useMemo, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { MONDES_DU_CARNET } from '../utils/glMesPages.js';

/** « Premier monde · Tropiques africains », comme dans « Mes pages » ; le titre du chapitre sinon. */
function titreDuMonde({ plateauNumber, title }) {
  const connu = plateauNumber > 0 && MONDES_DU_CARNET.find((m) => m.numero === plateauNumber);
  return connu ? connu.titre : title;
}

/**
 * Les mondes que l'élève a déjà visités, sans celui de la partie en cours
 * (`GET /api/gl/biomes/visited`). En cas d'erreur : aucun, le monde en cours reste lisible.
 * @param {{ actif?: boolean, chapterId?: number|null }} p
 * @returns {Array<{ cle: string, titre: string, biomes: Array<{ slug: string, nom: string }> }>}
 */
export function useGlMondesVisites({ actif = true, chapterId = null }) {
  const [mondes, setMondes] = useState([]);

  useEffect(() => {
    if (!actif) {
      setMondes([]);
      return undefined;
    }
    let annule = false;
    apiGL('/api/gl/biomes/visited')
      .then((data) => {
        if (!annule) setMondes(Array.isArray(data?.worlds) ? data.worlds : []);
      })
      .catch(() => {
        if (!annule) setMondes([]);
      });
    return () => {
      annule = true;
    };
  }, [actif, chapterId]);

  return useMemo(
    () =>
      mondes
        .filter((monde) => Number(monde.chapterId) !== Number(chapterId))
        .map((monde) => ({
          cle: String(monde.chapterId),
          titre: titreDuMonde(monde),
          biomes: monde.biomes || [],
        })),
    [mondes, chapterId],
  );
}
