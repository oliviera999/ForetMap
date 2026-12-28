import { lazy, Suspense } from 'react';
import { GL_CARAVANE_TAB } from '../constants/app-runtime.js';
import { GLOngletEnChargement, GLSousOnglets, panneauDeSousOnglet } from './GLSousOnglets.jsx';

const GLForumView = lazy(() =>
  import('./GLForumView.jsx').then((m) => ({ default: m.GLForumView })),
);
const GLMarketView = lazy(() =>
  import('./GLMarketView.jsx').then((m) => ({ default: m.GLMarketView })),
);
const GLPlayerJournalView = lazy(() =>
  import('./GLPlayerJournalView.jsx').then((m) => ({ default: m.GLPlayerJournalView })),
);

/**
 * Onglet « La caravane » (lot ecrans-8) : le Marché, le journal de l'élève, le forum (seulement
 * si son module est allumé).
 *
 * `subTabs` : les sous-onglets visibles pour cette session (`filterGlSubTabs`) ; un sous-onglet
 * fermé est absent, jamais grisé.
 */
export function GLCaravaneView({
  activeSubTab,
  onSubTabChange,
  subTabs = [],
  sansEmoji = false,
  gameState,
  heartsTradable = false,
  gemmesSeules = false,
  includeMarket,
  canModerateForum,
  auth,
  token,
  classId,
  playerId,
  selfHealthPoints,
  selfPowerPoints,
  onTradeCompleted,
  onNavigateFromJournal,
}) {
  const groupe = GL_CARAVANE_TAB.id;
  return (
    <div className="gl-caravane-view fade-in">
      <GLSousOnglets
        groupe={groupe}
        data-gl-tour="subnav-caravane"
        label={GL_CARAVANE_TAB.label}
        subTabs={subTabs}
        activeSubTab={activeSubTab}
        onSubTabChange={onSubTabChange}
        sansEmoji={sansEmoji}
      />

      <div {...panneauDeSousOnglet(groupe, activeSubTab)}>
        <Suspense fallback={<GLOngletEnChargement />}>
          {activeSubTab === 'market' && includeMarket ? (
            <GLMarketView
              token={token}
              classId={classId}
              playerId={playerId}
              heartsTradable={heartsTradable}
              gemmesSeules={gemmesSeules}
              selfHealthPoints={selfHealthPoints}
              selfPowerPoints={selfPowerPoints}
              onTradeCompleted={onTradeCompleted}
            />
          ) : null}
          {activeSubTab === 'my-journal' ? (
            <GLPlayerJournalView
              gameState={gameState}
              auth={auth}
              onNavigateTab={onNavigateFromJournal}
            />
          ) : null}
          {activeSubTab === 'forum' ? (
            <GLForumView canModerate={canModerateForum} auth={auth} token={token} />
          ) : null}
        </Suspense>
        {activeSubTab === 'market' && !includeMarket ? (
          <p className="gl-market-placeholder" role="status">
            Le marché d&apos;échanges est réservé aux joueurs. Activez l&apos;aperçu joueur depuis
            la barre supérieure pour le tester.
          </p>
        ) : null}
      </div>
    </div>
  );
}
