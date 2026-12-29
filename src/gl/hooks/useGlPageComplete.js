import { useEffect, useState } from 'react';
import { apiGL } from '../services/apiGL.js';

/** Au-delà, la page s'ouvre avec ce que l'on sait : un réseau lent ne la retient pas. */
const ATTENTE_MAX_MS = 2500;
/** Ce que la page servie à l'élève ajoute à celle que l'écran connaît déjà. */
const A_COMPLETER = [
  'texte',
  'texteAccessible',
  'imageUrl',
  'imageCoupeUrl',
  'ancrageScientifique',
  'maPhrase',
  'signature',
];
/** Ce que le serveur sait mieux que l'écran : d'où vient la page. */
const PROVENANCE = ['discoveredSource', 'discoveredByPlayerId', 'apporteePar'];

/**
 * Une page trouvée dans le paysage ou reçue d'une fiche n'arrive pas avec ce qui est propre à
 * l'élève (l'a-t-il lue, sa phrase, peut-il l'offrir) : la feuille le demande, depuis un compte
 * d'élève seulement. Une page que l'élève n'a pas, ou un réseau en panne : la page se lit telle
 * qu'elle est arrivée.
 *
 * @param {object|null} feuillet
 * @param {{ demander: boolean, gameId?: number|null }} options
 * @returns {{ page: object|null, offreGameId: number|null, etat: 'attente'|'su'|'absente'|'panne' }}
 */
export function useGlPageComplete(feuillet, { demander, gameId = null }) {
  const code = feuillet?.feuilletCode || null;
  const actif = demander && !!code;
  const [recu, setRecu] = useState(null);
  useEffect(() => {
    if (!actif) return undefined;
    let annule = false;
    const poser = (suite) => {
      if (!annule) setRecu({ code, ...suite });
    };
    const minuteur = setTimeout(
      () => setRecu((avant) => (avant?.code === code ? avant : { code, etat: 'panne' })),
      ATTENTE_MAX_MS,
    );
    const suffixe = gameId ? `?gameId=${Number(gameId)}` : '';
    Promise.resolve()
      .then(() => apiGL(`/api/gl/lore/feuillets/${encodeURIComponent(code)}${suffixe}`))
      .then((data) => {
        const page = data?.feuillet;
        if (page && page.progressStatus !== 'locked') {
          poser({ etat: 'su', page, offreGameId: data.offreGameId ?? null });
        } else poser({ etat: page ? 'absente' : 'panne' });
      })
      .catch((err) => poser({ etat: err?.status === 404 ? 'absente' : 'panne' }))
      .finally(() => clearTimeout(minuteur));
    return () => {
      annule = true;
      clearTimeout(minuteur);
    };
  }, [actif, code, gameId]);

  if (!actif) return { page: feuillet, offreGameId: null, etat: 'su' };
  if (recu?.code !== code) return { page: feuillet, offreGameId: null, etat: 'attente' };
  if (!recu.page) return { page: feuillet, offreGameId: null, etat: recu.etat };
  const page = { ...feuillet };
  for (const champ of A_COMPLETER) page[champ] = page[champ] ?? recu.page[champ] ?? null;
  for (const champ of PROVENANCE) page[champ] = recu.page[champ] ?? page[champ] ?? null;
  page.luParMoi = recu.page.luParMoi === true || feuillet.luParMoi === true;
  page.offrable = recu.page.offrable === true;
  return { page, offreGameId: recu.offreGameId, etat: 'su' };
}
