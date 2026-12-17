import { useEffect, useState } from 'react';

import {
  safeLocalStorageGetItem,
  safeLocalStorageSetItem,
} from '../../shared/platform/browserStorage.js';
import { GL_COMPRENDRE_ICONE, GL_COMPRENDRE_LABEL } from '../constants/app-runtime.js';
import { GL_WELCOME_TOUR_KEY } from '../constants/glDiscoveryTour.js';
import { useGLTour } from '../context/GLTourContext.jsx';
import { useGlHelpContent } from '../hooks/useGlHelpContent.js';
import { useGlNarrator } from '../hooks/useGlNarrator.js';
import { useIconePeinte } from './GLIconePeinte.jsx';
// Le panneau (aide, monde, règles, lexique) est chargé à la demande (lot allege-2).
import { GLComprendrePanelADemande as GLComprendrePanel } from './glMorceauxADemande.js';
import { GLMonteQuandOuvert } from '../utils/lazyAvecReprise.jsx';
import { renderGlHelpBody } from './glHelpBody.jsx';

/** Identifiant du bouton du dock (il nomme le panneau des pages de « Comprendre le jeu »). */
export const GL_COMPRENDRE_BUTTON_ID = 'gl-comprendre-bouton';

const HELP_SEEN_PREFIX = 'gl_help_seen:';

/**
 * Le bouton du dock : **« Comprendre le jeu »** (lot ecrans-8), à la place du « ? ». Il ouvre
 * l'aide de l'écran affiché quand elle existe, et cinq entrées : le monde, les règles, le
 * lexique du voyage, l'intro à revoir, la visite d'Olu à refaire (`GLComprendrePanel`).
 *
 * L'icône peinte `GL_icone_comprendre` (28 px) quand la médiathèque l'a ; sinon le libellé seul,
 * sans emoji. Le bouton garde la classe `.gl-help-btn` : c'est l'ancre de la dernière bulle de
 * chaque visite d'Olu. Il pulse tant que l'aide de l'écran n'a jamais été ouverte (même mémoire
 * par clé qu'avant, `gl_help_seen:`).
 *
 * @param {object} props
 * @param {string} props.tab onglet affiché (identifiant de sous-onglet)
 * @param {string} [props.tabLabel] son libellé de navigation : titre de l'aide de l'écran
 * @param {boolean} [props.aideDeLOnglet=true] `false` quand l'écran porte déjà son aide
 * @param {Array<{id: string, label: string}>} [props.pages] pages visibles de « Comprendre le jeu »
 * @param {(tabId: string) => void} [props.onOuvrirPage]
 * @param {(() => void)|null} [props.onRevoirIntro] `null` : pas d'intro à revoir
 * @param {boolean} [props.visiteFermee] un tour est ouvert sur l'écran d'équipe : pas de visite
 */
export function GLHelpDock({
  tab,
  tabLabel = '',
  isStaff = false,
  aideDeLOnglet = true,
  pages = [],
  onOuvrirPage = null,
  onRevoirIntro = null,
  visiteFermee = false,
}) {
  const tour = useGLTour();
  const { narrator } = useGlNarrator();
  const icone = useIconePeinte(GL_COMPRENDRE_ICONE);
  const helpKey = tab && aideDeLOnglet ? `tab:${tab}` : '';
  const { title, body } = useGlHelpContent(helpKey, { isStaff });
  const aideTexte = helpKey ? String(body || '').trim() : '';
  const storageKey = `${HELP_SEEN_PREFIX}${helpKey}`;
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => safeLocalStorageGetItem(storageKey, null) === '1');
  useEffect(() => {
    setSeen(safeLocalStorageGetItem(storageKey, null) === '1');
  }, [storageKey]);

  if (!tab) return null;
  /*
   * « Refaire la visite d'Olu » la relance à la demande (`DEC-111`) : la visite de l'écran quand il
   * en a une, sinon l'accueil d'Olu (« Salut, moi c'est OLU »).
   */
  const cleVisite = tour?.hasTour?.(tab)
    ? tab
    : tour?.hasTour?.(GL_WELCOME_TOUR_KEY)
      ? GL_WELCOME_TOUR_KEY
      : null;
  const canRunTour = !visiteFermee && !!cleVisite;
  const pulse = !!aideTexte && !seen;

  return (
    <div className="gl-help-dock" data-gl-help-dock={tab}>
      <button
        type="button"
        id={GL_COMPRENDRE_BUTTON_ID}
        className={`gl-help-btn gl-help-btn--comprendre${icone ? ' gl-help-btn--icone' : ''}${
          pulse ? ' is-pulsing' : ''
        }`}
        aria-haspopup="dialog"
        aria-label={icone ? GL_COMPRENDRE_LABEL : undefined}
        title={icone ? GL_COMPRENDRE_LABEL : undefined}
        data-help-key={helpKey || undefined}
        onClick={() => {
          if (aideTexte && !seen) {
            safeLocalStorageSetItem(storageKey, '1');
            setSeen(true);
          }
          setOpen(true);
        }}
      >
        {icone ? (
          <img
            src={icone}
            alt=""
            aria-hidden="true"
            decoding="async"
            draggable={false}
            className="gl-icone-peinte gl-help-btn__icone"
          />
        ) : (
          GL_COMPRENDRE_LABEL
        )}
      </button>
      <GLMonteQuandOuvert ouvert={open}>
        <GLComprendrePanel
          open={open}
          onClose={() => setOpen(false)}
          aide={aideTexte ? { title: tabLabel || title, body: renderGlHelpBody(body) } : null}
          pages={pages}
          onOuvrirPage={onOuvrirPage}
          onRevoirIntro={onRevoirIntro}
          onRefaireVisite={canRunTour ? () => tour.startTour(cleVisite, { force: true }) : null}
          narrator={narrator}
        />
      </GLMonteQuandOuvert>
    </div>
  );
}
