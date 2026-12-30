import { useEffect, useMemo, useState } from 'react';
import { GLGlossaryMarkdown } from './GLGlossaryMarkdown.jsx';
import { useGlMarkdownWithLegacyMedia } from '../hooks/useGlMarkdownWithLegacyMedia.js';
import { buildEcosystemSections } from '../utils/glEcosystemSections.js';
import { prepareEcosystemSectionMarkdown } from '../utils/glEcosystemMarkdown.js';
import { biomeAssetSlug } from '../data/biomes.registry.js';
import { biomeImg, GL_ASSET_PLACEHOLDER_URL } from '../assets/index.js';
import { useGlAssetsReady } from './GLFeuilletIllustration.jsx';

function GLEcosystemIllustration({ biomeSlug, kind, className }) {
  const assetsReady = useGlAssetsReady();
  if (!assetsReady || !biomeSlug || !biomeAssetSlug(biomeSlug, kind)) return null;
  const src = biomeImg(biomeSlug, kind);
  // Cadres vides (coherence-1) : jamais l'image « Illustration à venir » à un élève.
  if (!src || src === GL_ASSET_PLACEHOLDER_URL) return null;
  return (
    <figure className={className || 'gl-ecosystem-section__figure'}>
      <img src={src} alt="" loading="lazy" />
    </figure>
  );
}

function GLEcosystemSection({ section, showHeading, glossaryLinkItems, onOpenGlossaryTerm }) {
  const slug = section.slug;
  const showBiomeHero = !!slug && !!biomeAssetSlug(slug, 'biome');
  const showBiocenoseArt = !!slug && !!biomeAssetSlug(slug, 'biocenose');

  const preparedMarkdown = useMemo(
    () =>
      prepareEcosystemSectionMarkdown(section.biotopeMarkdown, section.biocenoseMarkdown, slug, {
        showBiomeHero,
        showBiocenoseArt,
      }),
    [section.biotopeMarkdown, section.biocenoseMarkdown, slug, showBiomeHero, showBiocenoseArt],
  );
  const resolved = useGlMarkdownWithLegacyMedia(preparedMarkdown);

  if (!resolved && !showBiomeHero && !showBiocenoseArt) return null;

  return (
    <section
      className="gl-ecosystem-section"
      aria-labelledby={showHeading ? `gl-eco-${slug || 'default'}` : undefined}
    >
      {showHeading ? (
        <h3 id={`gl-eco-${slug || 'default'}`} className="gl-ecosystem-section__title">
          {section.nom}
        </h3>
      ) : null}

      {showBiomeHero ? (
        <GLEcosystemIllustration
          biomeSlug={slug}
          kind="biome"
          className="gl-ecosystem-section__figure gl-ecosystem-section__figure--hero"
        />
      ) : null}

      {showBiocenoseArt ? (
        <GLEcosystemIllustration
          biomeSlug={slug}
          kind="biocenose"
          className="gl-ecosystem-section__figure gl-ecosystem-section__figure--biocenose"
        />
      ) : null}

      {resolved ? (
        <GLGlossaryMarkdown
          markdown={resolved}
          glossaryItems={glossaryLinkItems}
          onOpenGlossaryTerm={onOpenGlossaryTerm}
          allowImages
        />
      ) : null}
    </section>
  );
}

/** Texte que le chapitre n'a pas rempli : il ne compte pas comme un contenu. */
const TEXTE_PAR_DEFAUT = 'Biotope non renseigné.';

/** Une section montre-t-elle quelque chose (texte, ou illustration du biome) ? */
function sectionAContenu(section) {
  const textes = [section?.biotopeMarkdown, section?.biocenoseMarkdown]
    .map((t) => String(t || '').trim())
    .filter((t) => t && t !== TEXTE_PAR_DEFAUT);
  if (textes.length) return true;
  const slug = section?.slug;
  return !!slug && (!!biomeAssetSlug(slug, 'biome') || !!biomeAssetSlug(slug, 'biocenose'));
}

export function GLEcosystemsView({
  gameState,
  glossaryLinkItems = [],
  onOpenGlossaryTerm,
  focusEcosystemSlug = null,
  onEcosystemFocusHandled,
  /** Le prof lit « chapitre » ; un élève, « monde » (les mots du voyage). */
  staff = false,
}) {
  const rawBiotope = String(gameState?.game?.biotope_markdown || '').trim();
  const biocenoseMarkdown = gameState?.game?.biocenose_markdown || '';
  const biotopeMarkdown =
    rawBiotope || (String(biocenoseMarkdown || '').trim() ? '' : TEXTE_PAR_DEFAUT);
  const biomes = Array.isArray(gameState?.game?.chapter_biomes)
    ? gameState.game.chapter_biomes
    : [];

  const sections = useMemo(
    () => buildEcosystemSections(biomes, biotopeMarkdown, biocenoseMarkdown),
    [biomes, biotopeMarkdown, biocenoseMarkdown],
  );

  const tabbedSections = sections.filter((s) => s.slug);
  const useTabs = tabbedSections.length > 1;
  const [activeSlug, setActiveSlug] = useState(null);

  useEffect(() => {
    if (!useTabs) {
      setActiveSlug(null);
      return;
    }
    setActiveSlug((prev) => {
      if (prev && tabbedSections.some((s) => s.slug === prev)) return prev;
      return tabbedSections[0]?.slug ?? null;
    });
  }, [useTabs, tabbedSections]);

  // Deep-link depuis le carnet : ouvre l'onglet du biome ciblé une fois les sections prêtes.
  useEffect(() => {
    if (!focusEcosystemSlug) return;
    if (tabbedSections.some((s) => s.slug === focusEcosystemSlug)) {
      setActiveSlug(focusEcosystemSlug);
    }
    onEcosystemFocusHandled?.();
  }, [focusEcosystemSlug, tabbedSections, onEcosystemFocusHandled]);

  const visibleSections = useMemo(() => {
    if (!useTabs) return sections;
    return sections.filter((s) => s.slug === activeSlug);
  }, [sections, useTabs, activeSlug]);

  const showSectionHeadings =
    !useTabs && (sections.length > 1 || (sections.length === 1 && sections[0].slug));
  // Rien à montrer (aucun chapitre lu, ou un chapitre sans biome ni texte) : l'écran le dit au
  // lieu de laisser le titre seul (audit du 14/12/2026, M8).
  const vide = !sections.some(sectionAContenu);

  return (
    <article className="gl-panel gl-markdown gl-ecosystems-view fade-in">
      <h2>Les biomes</h2>

      {vide ? (
        <p className="gl-hint gl-ecosystems-view__vide" role="status" data-testid="gl-biomes-vide">
          Aucun biome à montrer pour le moment. Ils apparaissent ici quand un{' '}
          {staff ? 'chapitre' : 'monde'} est ouvert.
        </p>
      ) : null}

      {!vide && useTabs ? (
        <>
          <p className="gl-ecosystems-view__intro">
            {staff ? 'Ce chapitre' : 'Ce monde'} a plusieurs biomes. Choisis un biome pour le
            découvrir.
          </p>
          <div
            className="gl-ecosystems-view__tabs gl-species-catalog__tabs"
            role="tablist"
            aria-label={staff ? 'Biomes du chapitre' : 'Biomes de ce monde'}
          >
            {tabbedSections.map((section) => (
              <button
                key={section.slug}
                type="button"
                role="tab"
                aria-selected={activeSlug === section.slug}
                className={activeSlug === section.slug ? 'is-active' : ''}
                onClick={() => setActiveSlug(section.slug)}
              >
                {section.nom}
              </button>
            ))}
          </div>
        </>
      ) : null}

      {(vide ? [] : visibleSections).map((section) => (
        <GLEcosystemSection
          key={section.slug || 'default'}
          section={section}
          showHeading={showSectionHeadings}
          glossaryLinkItems={glossaryLinkItems}
          onOpenGlossaryTerm={onOpenGlossaryTerm}
        />
      ))}
    </article>
  );
}
