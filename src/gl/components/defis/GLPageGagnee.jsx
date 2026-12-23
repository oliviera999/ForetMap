import { useState } from 'react';
import { apiGL, getGlSession } from '../../services/apiGL.js';
import { GLMonteQuandOuvert } from '../../utils/lazyAvecReprise.jsx';
import { GLPageFeuilleADemande } from '../glMorceauxADemande.js';
import { GLButton } from '../ui/GLButton.jsx';

/**
 * « Lire la page » : la page qu'un défi vient de donner s'ouvre dans la feuille commune
 * (`DEC-183`), sur le compte d'un élève comme sur la tablette de l'équipe.
 * @param {{ gameId: number, feuilletCode: string, libelle: string }} p
 */
export function GLPageGagnee({ gameId, feuilletCode, libelle }) {
  const [ouverte, setOuverte] = useState(false);
  const [lecture, setLecture] = useState({ data: null, error: '' });
  const ouvrir = async () => {
    setOuverte(true);
    setLecture({ data: null, error: '' });
    try {
      const data = await apiGL(`/api/gl/lore/feuillets/${encodeURIComponent(feuilletCode)}`);
      setLecture({ data, error: '' });
    } catch (err) {
      setLecture({ data: null, error: err?.message || 'Chargement du carnet impossible' });
    }
  };
  // Sur le compte d'un élève, la page lue l'est aussi pour son équipe.
  const lue = () => {
    if (getGlSession()?.auth?.userType !== 'gl_player') return;
    Promise.resolve(
      apiGL(
        `/api/gl/lore/games/${Number(gameId)}/feuillets/${encodeURIComponent(feuilletCode)}/read`,
        'POST',
        {},
      ),
    ).catch(() => {});
  };
  return (
    <>
      <GLButton type="button" variant="primary" onClick={ouvrir}>
        {libelle}
      </GLButton>
      <GLMonteQuandOuvert ouvert={ouverte}>
        <GLPageFeuilleADemande
          open={ouverte}
          feuillet={lecture.data?.feuillet || null}
          offreGameId={lecture.data?.offreGameId ?? null}
          loading={!lecture.data && !lecture.error}
          error={lecture.error}
          gameId={gameId}
          onMarkRead={lue}
          onClose={() => setOuverte(false)}
        />
      </GLMonteQuandOuvert>
    </>
  );
}
