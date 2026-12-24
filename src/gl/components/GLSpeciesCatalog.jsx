import { useEffect, useMemo, useState } from 'react';
import { FallbackImage } from '../../shared/components/FallbackImage.jsx';
import { apiGL } from '../services/apiGL.js';
import { GLSpeciesDetailModal } from './GLSpeciesDetailModal.jsx';

/**
 * « La nature » (`DEC-118`) : les espèces se rangent en trois familles lisibles d'un élève de
 * 6e, sans la taxonomie (Amphibiens, Insectes, Mammifères…) en porte d'entrée. Les champignons
 * sont rangés à part, même saisis en `flore` : ce ne sont pas des plantes.
 */
export const GL_SPECIES_FAMILIES = [
  { key: 'animaux', label: 'Les animaux' },
  { key: 'plantes', label: 'Les plantes' },
  { key: 'champignons', label: 'Les champignons' },
];

const CHAMPIGNON_RE = /champignon|fung|fongi|mycète|mycete|lichen/i;

/** Famille d'une espèce : `animaux`, `plantes` ou `champignons`. */
export function speciesFamily(item) {
  const groupe = String(item?.groupe || '');
  if (CHAMPIGNON_RE.test(groupe)) return 'champignons';
  return item?.type === 'flore' ? 'plantes' : 'animaux';
}

/** Espèces par famille, chacune triée par nom commun. */
export function groupSpeciesByFamily(items) {
  const byFamily = { animaux: [], plantes: [], champignons: [] };
  for (const item of items) byFamily[speciesFamily(item)].push(item);
  for (const rows of Object.values(byFamily)) {
    rows.sort((a, b) => String(a.nom_commun || '').localeCompare(String(b.nom_commun || ''), 'fr'));
  }
  return byFamily;
}

function GLSpeciesTile({ species, onSelect, isLearned }) {
  const nomCommun = String(species.nom_commun || '').trim() || 'Espèce';

  return (
    <button
      type="button"
      className={`gl-species-tile${isLearned ? ' gl-species-tile--learned' : ''}`}
      aria-label={`Ouvrir la fiche de ${nomCommun}`}
      onClick={() => onSelect(species)}
    >
      <span className="gl-species-tile__media" aria-hidden="true">
        {species.photo_locale || species.photo_url ? (
          <FallbackImage
            src={species.photo_url}
            thumbSrc={species.photo_locale || undefined}
            thumbWidth={250}
            fallback={<span className="gl-species-tile__placeholder" />}
          />
        ) : (
          <span className="gl-species-tile__placeholder" />
        )}
        <span className="gl-species-tile__hint">{isLearned ? 'Lue' : 'Fiche'}</span>
      </span>
      <span className="gl-species-tile__labels">
        <span className="gl-species-tile__name">{nomCommun}</span>
        {isLearned ? (
          <span className="gl-species-tile__learned-badge" aria-hidden>
            ✓
          </span>
        ) : null}
      </span>
    </button>
  );
}

function GLSpeciesCatalogPanel({
  biomeSlug,
  biomeNom,
  gameId,
  loreCarnetEnabled,
  onOpenGlossaryTerm,
  glossaryLinkItems = [],
  learningProgress,
  isStaff = false,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState([]);
  const [selectedSpecies, setSelectedSpecies] = useState(null);

  useEffect(() => {
    if (!biomeSlug) {
      setItems([]);
      setError('');
      setSelectedSpecies(null);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    setSelectedSpecies(null);
    apiGL(`/api/gl/species?biomeSlug=${encodeURIComponent(biomeSlug)}`)
      .then((data) => {
        if (cancelled) return;
        setItems(Array.isArray(data?.items) ? data.items : []);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message || 'Chargement des espèces impossible');
        setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [biomeSlug]);

  const grouped = useMemo(() => groupSpeciesByFamily(items), [items]);

  if (loading) return <p className="gl-hint">Chargement du catalogue…</p>;
  if (error) return <p className="gl-error">{error}</p>;
  if (items.length === 0) {
    return (
      <p className="gl-hint">Aucune espèce importée pour le biome « {biomeNom || biomeSlug} ».</p>
    );
  }

  return (
    <div className="gl-species-catalog">
      {biomeNom ? (
        <p className="gl-species-catalog__intro">
          Biome : <strong>{biomeNom}</strong> — {items.length} espèce(s)
        </p>
      ) : null}
      {GL_SPECIES_FAMILIES.map(({ key, label }) => {
        const rows = grouped[key];
        if (rows.length === 0) return null;
        return (
          <section
            key={key}
            className="gl-species-catalog__section"
            data-testid={`gl-species-famille-${key}`}
          >
            <h3>{label}</h3>
            <div className="gl-species-catalog__grid gl-species-catalog__grid--dense">
              {rows.map((species) => {
                const code = String(species.species_code || '').trim();
                const learned = learningProgress?.isSpeciesLearned?.(code) || !!species.learned;
                return (
                  <GLSpeciesTile
                    key={species.species_code || species.id}
                    species={species}
                    onSelect={setSelectedSpecies}
                    isLearned={learned}
                  />
                );
              })}
            </div>
          </section>
        );
      })}
      <GLSpeciesDetailModal
        species={selectedSpecies}
        biomeNom={biomeNom}
        gameId={gameId}
        loreCarnetEnabled={loreCarnetEnabled}
        onClose={() => setSelectedSpecies(null)}
        onOpenGlossaryTerm={onOpenGlossaryTerm}
        glossaryLinkItems={glossaryLinkItems}
        learningProgress={learningProgress}
        staff={isStaff}
      />
    </div>
  );
}

/**
 * @param {{ biomes?: Array<{ slug: string, nom?: string }>, onOpenGlossaryTerm?: (code: string) => void }} props
 */
export function GLSpeciesCatalog({
  biomes = [],
  gameId = null,
  loreCarnetEnabled = false,
  onOpenGlossaryTerm,
  glossaryLinkItems = [],
  learningProgress,
  // Le message d'administration (« Un MJ peut en choisir… ») n'est montré qu'au staff (I8).
  isStaff = false,
}) {
  const normalizedBiomes = useMemo(
    () =>
      (Array.isArray(biomes) ? biomes : [])
        .filter((b) => b && b.slug)
        .map((b) => ({ slug: String(b.slug), nom: String(b.nom || b.slug) })),
    [biomes],
  );
  const [activeSlug, setActiveSlug] = useState(null);

  useEffect(() => {
    if (normalizedBiomes.length === 0) {
      setActiveSlug(null);
      return;
    }
    setActiveSlug((prev) => {
      if (prev && normalizedBiomes.some((b) => b.slug === prev)) return prev;
      return normalizedBiomes[0].slug;
    });
  }, [normalizedBiomes]);

  if (normalizedBiomes.length === 0) {
    if (!isStaff) return <p className="gl-hint">Les espèces de ce monde arrivent bientôt.</p>;
    return (
      <p className="gl-hint">
        Aucun biome du catalogue n’est lié à ce chapitre. Un MJ peut en choisir dans{' '}
        <strong>Contenus → Chapitres → Biomes (catalogue espèces)</strong>.
      </p>
    );
  }

  const activeBiome = normalizedBiomes.find((b) => b.slug === activeSlug) || normalizedBiomes[0];

  return (
    <div className="gl-species-catalog-multi">
      {normalizedBiomes.length > 1 ? (
        <>
          <p className="gl-species-catalog__intro">
            Écosystèmes de ce chapitre :{' '}
            <strong>{normalizedBiomes.map((b) => b.nom).join(', ')}</strong>
          </p>
          <div
            className="gl-species-catalog__tabs"
            role="tablist"
            aria-label="Écosystèmes du chapitre"
          >
            {normalizedBiomes.map((biome) => (
              <button
                key={biome.slug}
                type="button"
                role="tab"
                aria-selected={activeBiome.slug === biome.slug}
                className={activeBiome.slug === biome.slug ? 'is-active' : ''}
                onClick={() => setActiveSlug(biome.slug)}
              >
                {biome.nom}
              </button>
            ))}
          </div>
        </>
      ) : null}
      <GLSpeciesCatalogPanel
        key={activeBiome.slug}
        biomeSlug={activeBiome.slug}
        biomeNom={activeBiome.nom}
        gameId={gameId}
        loreCarnetEnabled={loreCarnetEnabled}
        onOpenGlossaryTerm={onOpenGlossaryTerm}
        glossaryLinkItems={glossaryLinkItems}
        learningProgress={learningProgress}
        isStaff={isStaff}
      />
    </div>
  );
}
