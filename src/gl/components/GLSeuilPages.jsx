import '../styles/gl-carnets.css';
import { useEffect, useRef, useState } from 'react';
import { MES_PAGES_TEXTES, PAGE_DU_SOIR_TEXTES as T } from '../constants/mesPagesTextes.js';
import { useGlMesPages } from '../hooks/useGlMesPages.js';
import { getGlSession } from '../services/apiGL.js';
import {
  lirePagesAnnoncees,
  lirePagesVues,
  pageDuSoir,
  pageDuSoirMontree,
  pagesNeuves,
  retenirPageDuSoir,
  retenirPagesAnnoncees,
} from '../utils/glMesPages.js';
import { GLIconePeinte } from './GLIconePeinte.jsx';
import { GLPageDuCarnet } from './GLPageDuCarnet.jsx';
import { GLButton } from './ui/GLButton.jsx';

/**
 * Les pages dans « Mon sac » ouvert, à la veillée (chantier « pages », lot carnets-1) : « n pages
 * neuves dans ton carnet », dite une fois, et la page du soir (`DEC-185`) — une au plus par jour
 * et par compte, la plus ancienne non lue, le prologue d'abord. Elle attend sur la toile : elle ne
 * s'ouvre jamais seule, et « Plus tard » la remet à un autre jour.
 *
 * Monté seulement à la veillée : pendant un tour, rien n'est demandé ni montré.
 */
export function GLSeuilPages({ gameId = null, teamId = null, onNavigateTab }) {
  const playerId = getGlSession()?.auth?.userId ?? null;
  const { pages, offreGameId, recharger, marquerLue } = useGlMesPages({ gameId, teamId });
  const [neuves, setNeuves] = useState(0);
  const [codeDuSoir, setCodeDuSoir] = useState(null);
  const [ouverte, setOuverte] = useState(false);

  // Décidé une fois par visite, à la première lecture du carnet : la page lue n'en amène pas une
  // autre, et la ligne ne change pas sous les yeux.
  const decide = useRef(false);
  useEffect(() => {
    if (!pages || decide.current) return;
    decide.current = true;
    const arrivees = pagesNeuves(pages, lirePagesVues(playerId));
    const annoncees = lirePagesAnnoncees(playerId);
    if (arrivees.some((p) => !annoncees.includes(p.feuilletCode))) setNeuves(arrivees.length);
    retenirPagesAnnoncees(playerId, arrivees);

    const attend = pageDuSoirMontree(playerId) ? null : pageDuSoir(pages);
    if (attend) {
      setCodeDuSoir(attend.feuilletCode);
      retenirPageDuSoir(playerId);
    }
  }, [pages, playerId]);

  const page = pages?.find((p) => p.feuilletCode === codeDuSoir) || null;
  const ranger = () => {
    setOuverte(false);
    setCodeDuSoir(null);
  };

  return (
    <>
      {neuves > 0 ? (
        <button
          type="button"
          className="gl-seuil-pages-neuves"
          data-testid="gl-pages-neuves"
          onClick={() => onNavigateTab?.('selene-carnet')}
        >
          {MES_PAGES_TEXTES.pagesNeuves(neuves)}
        </button>
      ) : null}
      {page ? (
        <section
          className="gl-page-du-soir"
          aria-labelledby="gl-page-du-soir"
          data-testid="gl-page-du-soir"
        >
          <GLIconePeinte cle="GL_page_rouleau" className="gl-page-du-soir__rouleau" />
          <h3 id="gl-page-du-soir">{T.titre}</h3>
          <div className="gl-page-du-soir__gestes">
            <GLButton type="button" variant="primary" onClick={() => setOuverte(true)}>
              {T.ouvrir}
            </GLButton>
            <GLButton type="button" variant="ghost" onClick={ranger}>
              {T.plusTard}
            </GLButton>
          </div>
        </section>
      ) : null}
      <GLPageDuCarnet
        page={ouverte ? page : null}
        gameId={gameId}
        offreGameId={offreGameId}
        onClose={ranger}
        onLue={marquerLue}
        onOfferte={recharger}
      />
    </>
  );
}
