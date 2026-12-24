import { GLBrandPageBanner } from './GLBrandPageBanner.jsx';
import { GLSpellCatalog } from './GLSpellCatalog.jsx';
import { GLButton } from './ui/GLButton.jsx';
import { GLGlossaryMarkdown } from './GLGlossaryMarkdown.jsx';

export function GLSpellsView({
  gameState,
  brandSlots,
  onOpenSpell,
  canSpellCast = false,
  onLaunchSpell,
  glossaryLinkItems = [],
  onOpenGlossaryTerm,
  /** Niveau du titre : 2 en onglet (le prof), 3 comme bloc de « Mon sac » (lot ecrans-8). */
  headingLevel = 2,
}) {
  const introMarkdown = String(gameState?.game?.sortileges_markdown || '').trim();
  const chapterSpells = Array.isArray(gameState?.game?.chapter_spells)
    ? gameState.game.chapter_spells
    : [];
  const Titre = headingLevel === 3 ? 'h3' : 'h2';

  return (
    <article className="gl-panel gl-spells-panel gl-grimoire gl-markdown fade-in">
      <Titre className="gl-spells-panel__title">Sortilèges</Titre>
      {brandSlots?.card_spells ? <GLBrandPageBanner slot={brandSlots.card_spells} /> : null}
      {introMarkdown ? (
        <GLGlossaryMarkdown
          className="gl-spells-intro"
          markdown={introMarkdown}
          glossaryItems={glossaryLinkItems}
          onOpenGlossaryTerm={onOpenGlossaryTerm}
          allowImages
        />
      ) : null}
      {canSpellCast ? (
        <p className="gl-spells-launch-bar">
          <GLButton type="button" onClick={() => onLaunchSpell?.(null)}>
            Lancer un sortilège
          </GLButton>
        </p>
      ) : null}
      <GLSpellCatalog chapterSpells={chapterSpells} onOpenSpell={onOpenSpell} />
    </article>
  );
}
