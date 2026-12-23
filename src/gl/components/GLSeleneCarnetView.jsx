import '../styles/gl-carnets.css';
import { useEffect, useMemo, useState } from 'react';
import { MES_PAGES_TEXTES as T } from '../constants/mesPagesTextes.js';
import { provenanceDeLaPage } from '../constants/pageTextes.js';
import { useGlMesPages } from '../hooks/useGlMesPages.js';
import { getGlSession } from '../services/apiGL.js';
import {
  estALire,
  lirePagesVues,
  pagesArrivees,
  pagesParMonde,
  retenirPagesVues,
} from '../utils/glMesPages.js';
import { GLPageDuCarnet } from './GLPageDuCarnet.jsx';
import { GLPagesDuProf } from './GLPagesDuProf.jsx';

/** Une page du carnet : son titre, ce qu'elle a de neuf, d'où elle vient, la phrase gardée. */
function LignePage({ page, neuve, playerId, onOuvrir }) {
  const provenance = provenanceDeLaPage(page, { playerId });
  const phrase = page.maPhrase?.texte;
  return (
    <li>
      <button type="button" className="gl-mes-pages__page" onClick={() => onOuvrir(page)}>
        <span className="gl-mes-pages__titre">
          <strong>{page.titre || 'Une page'}</strong>
          {neuve ? <span className="gl-mes-pages__pastille is-neuve">{T.neuve}</span> : null}
          {estALire(page) ? <span className="gl-mes-pages__pastille">{T.aLire}</span> : null}
        </span>
        {provenance ? <span className="gl-mes-pages__provenance">{provenance}</span> : null}
        {phrase ? <span className="gl-mes-pages__phrase">{T.taPhrase(phrase)}</span> : null}
      </button>
    </li>
  );
}

/** Un monde du carnet, replié ou non au départ ; l'élève l'ouvre et le ferme ensuite. */
function Monde({ monde, ouvert, children }) {
  const [ouvertAuDepart] = useState(ouvert);
  return (
    <details
      className="gl-mes-pages__monde"
      open={ouvertAuDepart}
      data-testid={`gl-mes-pages-monde-${monde.numero}`}
    >
      <summary>
        <h3>{monde.titre}</h3>
      </summary>
      {children}
      {monde.enCours ? <p className="gl-mes-pages__dorment">{T.dorment}</p> : null}
    </details>
  );
}

/**
 * « Mes pages » (chantier « pages », lot carnets-1, `DEC-180`) : les pages que l'élève a, et
 * elles seules, de monde en monde. Le monde en cours est ouvert, les autres repliés — sauf un
 * monde où une page vient d'arriver. Ni compteur, ni filtre, ni page qui manque à l'appel.
 */
function MesPages({
  gameState,
  equipe,
  glossaryLinkItems,
  onOpenGlossaryTerm,
  focusFeuilletCode,
  onFeuilletFocusHandled,
}) {
  const game = gameState?.game;
  const gameId = game?.id ?? null;
  const teamId = equipe?.id ?? gameState?.teams?.[0]?.id ?? null;
  const playerId = getGlSession()?.auth?.userId ?? null;
  const { pages, offreGameId, error, recharger, marquerLue } = useGlMesPages({ gameId, teamId });
  const [activeCode, setActiveCode] = useState(null);

  // Ce que l'appareil avait déjà montré à ce compte, figé le temps de la visite.
  const [vues] = useState(() => lirePagesVues(playerId));
  const arrivees = useMemo(
    () => new Set(pagesArrivees(pages || [], vues).map((p) => p.feuilletCode)),
    [pages, vues],
  );
  useEffect(() => {
    if (pages) retenirPagesVues(playerId, pages);
  }, [pages, playerId]);

  // Hors partie : le monde le plus avancé où l'élève a une page.
  const mondes = useMemo(() => {
    const tous = pagesParMonde(pages || [], { arrivees });
    const enCours = Number(game?.chapter_plateau_number) || tous.at(-1)?.numero || null;
    return pagesParMonde(pages || [], { mondeEnCours: enCours, arrivees });
  }, [pages, arrivees, game?.chapter_plateau_number]);

  // Une page désignée ailleurs (récit, journal) s'ouvre une fois la liste chargée, si l'élève l'a.
  useEffect(() => {
    if (!focusFeuilletCode || !pages) return;
    if (pages.some((p) => p.feuilletCode === focusFeuilletCode)) setActiveCode(focusFeuilletCode);
    onFeuilletFocusHandled?.();
  }, [focusFeuilletCode, pages, onFeuilletFocusHandled]);

  return (
    <article className="gl-panel gl-selene-carnet gl-mes-pages fade-in" aria-label="Mes pages">
      <p className="gl-mes-pages__accroche">{T.accroche}</p>
      {error ? <p className="gl-error">{error}</p> : null}
      {!pages && !error ? <p className="gl-hint">Chargement…</p> : null}
      {pages && !pages.length ? <p data-testid="gl-mes-pages-vide">{T.vide}</p> : null}
      {pages?.length
        ? mondes.map((monde) => (
            <Monde
              key={`${monde.numero}-${monde.enCours}`}
              monde={monde}
              ouvert={monde.enCours || monde.pages.some((p) => arrivees.has(p.feuilletCode))}
            >
              <ul className="gl-mes-pages__liste">
                {monde.pages.map((page) => (
                  <LignePage
                    key={page.feuilletCode}
                    page={page}
                    neuve={arrivees.has(page.feuilletCode) && estALire(page)}
                    playerId={playerId}
                    onOuvrir={(p) => setActiveCode(p.feuilletCode)}
                  />
                ))}
              </ul>
            </Monde>
          ))
        : null}

      <GLPageDuCarnet
        page={pages?.find((p) => p.feuilletCode === activeCode) || null}
        gameId={gameId}
        offreGameId={offreGameId}
        onClose={() => setActiveCode(null)}
        onLue={marquerLue}
        onOfferte={recharger}
        glossaryLinkItems={glossaryLinkItems}
        onOpenGlossaryTerm={onOpenGlossaryTerm}
      />
    </article>
  );
}

/** L'onglet « Mes pages » : le carnet de l'élève, ou la vue complète du prof. */
export function GLSeleneCarnetView({ isMj = false, ...props }) {
  return isMj ? <GLPagesDuProf {...props} /> : <MesPages {...props} />;
}
