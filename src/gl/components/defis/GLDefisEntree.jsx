import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useOverlayHistoryBack } from '../../../shared/platform/useOverlayHistoryBack.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLIconePeinte } from '../GLIconePeinte.jsx';
import { useGlTableDeJeu } from '../../utils/glTableDeJeu.js';
import { SOUS_TITRES_DE_LA_VEILLEE, TITRE_DE_LA_VEILLEE } from './veilleeTitres.js';

const GLDefisView = lazy(() =>
  import('./GLDefisView.jsx').then((m) => ({ default: m.GLDefisView })),
);

/** Une page ouverte par-dessus la veillée ; son image qui s'en va (`GLDepart`) ne compte pas. */
const PAGE_OUVERTE = ':not(.fm-depart) > .gl-page-feuille';

/** Durée du scintillement de la page révélée sur le plateau, à la fermeture de la veillée. */
export const SCINTILLEMENT_MS = 2400;

/**
 * À la fermeture de la veillée, la page qu'un défi vient de révéler scintille sur le plateau de
 * la tablette (une animation courte ; en mouvement réduit, la feuille de style la remplace par un
 * contour fixe). Rien si le plateau n'est pas à l'écran (compte d'un élève).
 * @param {string[]} zones clés des zones révélées
 * @param {Document} [doc]
 * @returns {number} contours touchés
 */
export function scintillerPagesRevelees(
  zones,
  doc = typeof document !== 'undefined' ? document : null,
) {
  if (!doc || !zones?.length) return 0;
  let n = 0;
  for (const zone of new Set(zones.map(String))) {
    const cle = String(zone).replace(/["\\]/g, '');
    for (const el of doc.querySelectorAll(`.gl-chasse-contour[data-zone-key="${cle}"]`)) {
      el.classList.add('gl-veillee-scintille');
      n += 1;
      setTimeout(() => el.classList.remove('gl-veillee-scintille'), SCINTILLEMENT_MS);
    }
  }
  return n;
}

/**
 * Entrée de la veillée (DEC-133 : « La veillée » nomme le moment ; « Défis de la Trame » reste
 * le nom de l'activité) — Seuil de l'élève (« Mon sac »), tablette d'équipe hors tour : un
 * bouton, puis la veillée **en plein écran**, posée sur la table de jeu (toile de la veillée,
 * plaque de laiton, symbole de la Trame), titre « La veillée » et sous-titre « Retissez la
 * Trame » (« Retisse la Trame » pour un élève). Rien n'est chargé tant que le bouton n'est pas
 * touché ; « Revenir au jeu », Échap ou le retour du navigateur ramènent à l'écran d'où l'on vient.
 *
 * `adresse` : `vous` (tablette d'équipe) ou `tu` (compte d'un élève). `table` : la table de jeu
 * est allumée (`modules.table_de_jeu_enabled`). `plateau` : celui de la partie, pour la table de
 * son monde (lot fonds-1 ; omis : `GL_table_bois`). `boutonProps` : attributs en plus sur le bouton
 * (la carte du moment y pose `data-geste`).
 */
export function GLDefisEntree({
  gameId,
  label = 'La veillée',
  adresse = 'tu',
  table = true,
  plateau = undefined,
  boutonProps = null,
}) {
  const [ouvert, setOuvert] = useState(false);
  const fermerRef = useRef(null);
  const boutonRef = useRef(null);
  const revelees = useRef([]);
  const decor = useGlTableDeJeu(table, plateau);
  const fermer = useCallback(() => {
    setOuvert(false);
    // Le focus revient au bouton qui a ouvert la vue.
    boutonRef.current?.focus?.();
    const zones = revelees.current;
    revelees.current = [];
    // Après le retrait de la feuille : le plateau est de nouveau à l'écran.
    if (zones.length) setTimeout(() => scintillerPagesRevelees(zones), 0);
  }, []);
  useOverlayHistoryBack(ouvert, fermer);

  useEffect(() => {
    if (!ouvert) return undefined;
    fermerRef.current?.focus?.();
    const onKey = (event) => {
      // Une page gagnée, ouverte par-dessus, se ferme d'abord : Échap ne quitte pas la veillée.
      if (event.key === 'Escape' && !document.querySelector(PAGE_OUVERTE)) fermer();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [ouvert, fermer]);

  if (!gameId) return null;
  const vue = ouvert ? (
    <div
      className={`gl-defis-plein gl-veillee-plein${decor.className ? ` ${decor.className}` : ''}`}
      style={decor.style}
      role="dialog"
      aria-modal="true"
      aria-label={TITRE_DE_LA_VEILLEE}
      data-testid="gl-defis-plein"
      data-table={decor.active ? 'true' : undefined}
    >
      <header className="gl-defis-plein__tete gl-veillee-plein__tete">
        <div className="gl-veillee-plein__titre">
          <GLIconePeinte cle="GL_symbole_trame" className="gl-veillee-plein__symbole" />
          <div>
            <h2>{TITRE_DE_LA_VEILLEE}</h2>
            <p className="gl-veillee-plein__sous-titre" data-testid="gl-veillee-sous-titre">
              {SOUS_TITRES_DE_LA_VEILLEE[adresse === 'vous' ? 'vous' : 'tu']}
            </p>
          </div>
        </div>
        <GLButton
          ref={fermerRef}
          type="button"
          variant="ghost"
          onClick={fermer}
          data-testid="gl-defis-fermer"
        >
          Revenir au jeu
        </GLButton>
      </header>
      <div className="gl-defis-plein__corps">
        <Suspense fallback={<div className="gl-tab-loading" role="status" aria-busy="true" />}>
          <GLDefisView
            gameId={gameId}
            veillee
            table={decor.active}
            onReussite={(r) => {
              if (r?.piste) revelees.current.push(String(r.piste));
            }}
          />
        </Suspense>
      </div>
    </div>
  ) : null;
  return (
    <div className="gl-defis-entree" data-testid="gl-defis-entree">
      <GLButton
        ref={boutonRef}
        type="button"
        variant="secondary"
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        onClick={() => setOuvert(true)}
        data-testid="gl-defis-entree-bouton"
        {...(boutonProps || {})}
      >
        {label}
      </GLButton>
      {vue && typeof document !== 'undefined' ? createPortal(vue, document.body) : vue}
    </div>
  );
}
