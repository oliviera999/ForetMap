import { GL_NATURE_SUB_TABS, GL_NATURE_TAB } from '../constants/app-runtime.js';
import { GLEcosystemsView } from './GLEcosystemsView.jsx';
import { GLBiodiversityView } from './GLBiodiversityView.jsx';
import { GLGlossaryView } from './GLGlossaryView.jsx';
import { GLSousOnglets, panneauDeSousOnglet } from './GLSousOnglets.jsx';

/**
 * Onglet « La nature » : les biomes (`ecosystemes`), les espèces (`biodiversite`), les mots
 * (glossaire scientifique).
 */
export function GLNatureView({
  activeSubTab,
  onSubTabChange,
  gameState,
  glossaryLinkItems = [],
  onOpenGlossaryTerm,
  glossaryFocusCode,
  glossaryPopoverCode,
  onGlossaryFocusHandled,
  ecosystemFocusSlug,
  onEcosystemFocusHandled,
  speciesFocusCode,
  onSpeciesFocusHandled,
  learningProgress,
  /** Vrai : une fiche validée nomme la partie affichée, et peut y donner une page. */
  loreCarnetEnabled = false,
  canManageContent = false,
  /** Compte d'un élève, table de jeu allumée : sous-onglets sans emoji (lot ecrans-8). */
  sansEmoji = false,
  enEquipe = false,
}) {
  return (
    <div className="gl-nature-view fade-in">
      <GLSousOnglets
        groupe={GL_NATURE_TAB.id}
        data-gl-tour="subnav-nature"
        label={GL_NATURE_TAB.label}
        subTabs={GL_NATURE_SUB_TABS}
        activeSubTab={activeSubTab}
        onSubTabChange={onSubTabChange}
        sansEmoji={sansEmoji}
      />

      <div {...panneauDeSousOnglet(GL_NATURE_TAB.id, activeSubTab)}>
        {activeSubTab === 'ecosystemes' ? (
          <GLEcosystemsView
            gameState={gameState}
            glossaryLinkItems={glossaryLinkItems}
            onOpenGlossaryTerm={onOpenGlossaryTerm}
            focusEcosystemSlug={ecosystemFocusSlug}
            onEcosystemFocusHandled={onEcosystemFocusHandled}
            staff={canManageContent}
          />
        ) : null}
        {activeSubTab === 'biodiversite' ? (
          <GLBiodiversityView
            gameState={gameState}
            onOpenGlossaryTerm={onOpenGlossaryTerm}
            glossaryLinkItems={glossaryLinkItems}
            learningProgress={learningProgress}
            loreCarnetEnabled={loreCarnetEnabled}
            speciesFocusCode={speciesFocusCode}
            onSpeciesFocusHandled={onSpeciesFocusHandled}
            canManageContent={canManageContent}
          />
        ) : null}
        {activeSubTab === 'glossary' ? (
          <GLGlossaryView
            gameState={gameState}
            focusCode={glossaryFocusCode}
            activeTermCode={glossaryPopoverCode}
            onOpenPopover={onOpenGlossaryTerm}
            onFocusHandled={onGlossaryFocusHandled}
            learningProgress={learningProgress}
            enEquipe={enEquipe}
            staff={canManageContent}
          />
        ) : null}
      </div>
    </div>
  );
}
