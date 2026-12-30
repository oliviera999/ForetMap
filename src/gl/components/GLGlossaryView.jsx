import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { useLatestRequest } from '../../shared/hooks/useLatestRequest.js';
import { glGlossaryDepthMax } from '../utils/glGlossaryDepth.js';
import { GLListeDeMots, grouperLesMots } from './GLListeDeMots.jsx';

const CATEGORY_OPTIONS = [
  { value: '', label: 'Toutes catégories' },
  { value: 'ecologie', label: 'Écologie' },
  { value: 'climat', label: 'Climat' },
  { value: 'faune', label: 'Faune' },
  { value: 'flore', label: 'Flore' },
  { value: 'biome', label: 'Biome' },
  { value: 'ecosysteme', label: 'Écosystème' },
  { value: 'conservation', label: 'Conservation' },
  { value: 'geographie', label: 'Géographie' },
  { value: 'geologie', label: 'Géologie' },
  { value: 'interaction', label: 'Interactions' },
  { value: 'methode_svt', label: 'Méthode SVT' },
  { value: 'evolution', label: 'Évolution' },
];

/** Familles que la base connaît sans libellé du serveur (table partagée avec l'autre produit). */
const AUTRES_FAMILLES = {
  evolution: 'Évolution',
  cycle_de_vie: 'Cycle de vie',
  eau_aquaponie: 'L’eau',
  taxonomie: 'Classer les êtres vivants',
  sol: 'Le sol',
  paysage: 'Le paysage',
  agroecologie: 'Agroécologie',
};

const NIVEAU_OPTIONS = [
  { value: '', label: 'Tous niveaux' },
  { value: 'base', label: 'Base' },
  { value: 'approfondissement', label: 'Approfondissement' },
  { value: 'avance', label: 'Avancé' },
];

export function GLGlossaryView({
  gameState,
  focusCode,
  activeTermCode = null,
  onOpenPopover,
  onFocusHandled,
  learningProgress,
  /** Session d'équipe : on lui dit « vous ». */
  enEquipe = false,
  /** Écran du prof : la liste s'ouvre sur tous les niveaux. */
  staff = false,
}) {
  // Mémoïsé (audit 2026-11-30, E22) : sans partie chargée, un `[]` neuf à chaque rendu
  // relançait le chargement en boucle. La clé texte des slugs garde aussi la liste stable
  // quand l'état de partie est relu avec les mêmes biomes.
  const rawChapterBiomes = gameState?.game?.chapter_biomes;
  const chapterBiomes = useMemo(
    () => (Array.isArray(rawChapterBiomes) ? rawChapterBiomes : []),
    [rawChapterBiomes],
  );
  const biomeSlugsKey = useMemo(
    () =>
      chapterBiomes
        .map((b) => b.slug)
        .filter(Boolean)
        .join(','),
    [chapterBiomes],
  );
  const biomeLabel = useMemo(
    () => chapterBiomes.map((b) => b.nom || b.slug).join(', '),
    [chapterBiomes],
  );

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [categorie, setCategorie] = useState('');
  const [niveauChoisi, setNiveauChoisi] = useState(null);
  const [search, setSearch] = useState('');
  // Sans choix du lecteur : les mots de son niveau. Une recherche porte sur tous les mots, pour
  // qu'aucun ne paraisse absent du glossaire ; le menu le montre.
  const niveau = niveauChoisi ?? (search.trim() ? '' : (glGlossaryDepthMax(staff) ?? ''));

  // « Dernière réponse gagne » (E22) : un filtre changé pendant un chargement en vol ne doit
  // pas être écrasé par la réponse du filtre précédent.
  const latest = useLatestRequest();

  const loadList = useCallback(async () => {
    const isCurrent = latest();
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (biomeSlugsKey) params.set('biomeSlugs', biomeSlugsKey);
      if (categorie) params.set('categorie', categorie);
      if (niveau) params.set('niveau', niveau);
      if (search.trim()) params.set('q', search.trim());
      const data = await apiGL(`/api/gl/glossary?${params.toString()}`);
      if (!isCurrent()) return;
      setItems(Array.isArray(data?.items) ? data.items : []);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err.message || 'Chargement glossaire impossible');
      setItems([]);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [latest, biomeSlugsKey, categorie, niveau, search]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (!focusCode) return;
    // Venu d'un mot précis (« Voir tous les mots de la nature », journal) : il est dans la liste.
    setNiveauChoisi('');
    onOpenPopover?.(focusCode);
    onFocusHandled?.();
  }, [focusCode, onFocusHandled, onOpenPopover]);

  const groupes = useMemo(
    () =>
      grouperLesMots(
        items,
        (item) => AUTRES_FAMILLES[item.categorie] || item.categorie_label || item.categorie,
      ).sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    [items],
  );
  const codeDe = (terme) => String(terme.glossary_code || '').trim();

  return (
    <GLListeDeMots
      titre="Les mots de la nature"
      intro={
        <>
          {biomeLabel ? (
            <>
              Les biomes de ce monde : <strong>{biomeLabel}</strong>.{' '}
            </>
          ) : null}
          {enEquipe ? 'Touchez' : 'Touche'} un mot pour lire sa définition.
          {niveau
            ? ` ${enEquipe ? 'Choisissez' : 'Choisis'} «\u00a0Tous niveaux\u00a0» pour en voir d’autres.`
            : null}
        </>
      }
      data-gl-tour="glossary-filters"
      recherche={search}
      onRecherche={setSearch}
      filtres={[
        { label: 'Catégorie', value: categorie, onChange: setCategorie, options: CATEGORY_OPTIONS },
        { label: 'Niveau', value: niveau, onChange: setNiveauChoisi, options: NIVEAU_OPTIONS },
      ]}
      groupes={groupes}
      codeDe={codeDe}
      estLu={(terme) => learningProgress?.isGlossaryLearned?.(codeDe(terme)) || !!terme.learned}
      activeCode={activeTermCode}
      onOuvrir={onOpenPopover}
      loading={loading}
      error={error}
    />
  );
}
