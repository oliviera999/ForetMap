import { lazy, Suspense } from 'react';
import { GL_CARNET_TAB } from '../constants/app-runtime.js';
import { GLSeleneCarnetView } from './GLSeleneCarnetView.jsx';
import { GLCarnetClasseView } from './tenir/GLCarnetClasseView.jsx';
import { GLOngletEnChargement, GLSousOnglets, panneauDeSousOnglet } from './GLSousOnglets.jsx';

const GLHistoryView = lazy(() =>
  import('./GLHistoryView.jsx').then((m) => ({ default: m.GLHistoryView })),
);

/**
 * Onglet « Le carnet » (lot ecrans-8) : les pages de la caravane (le carnet de la chasse :
 * trouvées, tenues), les pages de l'élève, le récit du chapitre.
 *
 * `subTabs` : les sous-onglets visibles pour cette session (`filterGlSubTabs`) — « Pages de la
 * caravane » n'y est que si une partie « Tenir à deux » en cours sert le carnet. Le droit de lire
 * une page vient du serveur (`peutLire`, droit servi `lire`) : sans lui, le carnet se consulte
 * sans bouton.
 */
export function GLCarnetView({
  activeSubTab,
  onSubTabChange,
  subTabs = [],
  sansEmoji = false,
  gameState,
  chasse = null,
  peutLire = false,
  glossaryLinkItems = [],
  loreGlossaryLinkItems = [],
  onOpenGlossaryTerm,
  onOpenLoreTerm,
  feuilletFocusCode,
  onFeuilletFocusHandled,
  isMj,
}) {
  const groupe = GL_CARNET_TAB.id;
  return (
    <div className="gl-carnet-view fade-in">
      <GLSousOnglets
        groupe={groupe}
        data-gl-tour="subnav-carnet"
        label={GL_CARNET_TAB.label}
        subTabs={subTabs}
        activeSubTab={activeSubTab}
        onSubTabChange={onSubTabChange}
        sansEmoji={sansEmoji}
      />

      <div {...panneauDeSousOnglet(groupe, activeSubTab)}>
        {activeSubTab === 'pages-caravane' ? (
          <GLCarnetClasseView chasse={chasse} readOnly={!peutLire} />
        ) : null}
        {activeSubTab === 'selene-carnet' ? (
          <GLSeleneCarnetView
            gameState={gameState}
            glossaryLinkItems={glossaryLinkItems}
            loreGlossaryLinkItems={loreGlossaryLinkItems}
            onOpenGlossaryTerm={onOpenGlossaryTerm}
            onOpenLoreTerm={onOpenLoreTerm}
            focusFeuilletCode={feuilletFocusCode}
            onFeuilletFocusHandled={onFeuilletFocusHandled}
            isMj={isMj}
          />
        ) : null}
        {activeSubTab === 'history' ? (
          <Suspense fallback={<GLOngletEnChargement />}>
            <GLHistoryView
              gameState={gameState}
              glossaryLinkItems={glossaryLinkItems}
              onOpenGlossaryTerm={onOpenGlossaryTerm}
            />
          </Suspense>
        ) : null}
      </div>
    </div>
  );
}
