import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { useLatestRequest } from '../../shared/hooks/useLatestRequest.js';
import { LEXIQUE_CATEGORIES, libelleCategorieLexique } from '../constants/lexiqueVoyage.js';
import { GLListeDeMots, grouperLesMots } from './GLListeDeMots.jsx';

const CATEGORY_OPTIONS = [{ value: '', label: 'Toutes les familles' }, ...LEXIQUE_CATEGORIES];
const RANG = new Map(LEXIQUE_CATEGORIES.map(({ label }, rang) => [label, rang]));

export function GLLoreGlossaryView({
  focusCode,
  activeTermCode = null,
  onOpenPopover,
  onFocusHandled,
  /** Session d'équipe : on lui dit « vous ». */
  enEquipe = false,
}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [categorie, setCategorie] = useState('');
  const [search, setSearch] = useState('');
  const latest = useLatestRequest();

  const loadList = useCallback(async () => {
    const isCurrent = latest();
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (categorie) params.set('categorie', categorie);
      if (search.trim()) params.set('q', search.trim());
      const data = await apiGL(`/api/gl/lore/glossary?${params.toString()}`);
      if (!isCurrent()) return;
      setItems(Array.isArray(data?.items) ? data.items : []);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err.message || 'Chargement lexique impossible');
      setItems([]);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [latest, categorie, search]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (!focusCode) return;
    onOpenPopover?.(focusCode);
    onFocusHandled?.();
  }, [focusCode, onFocusHandled, onOpenPopover]);

  const groupes = useMemo(
    () =>
      grouperLesMots(items, libelleCategorieLexique).sort(
        (a, b) => (RANG.get(a.label) ?? RANG.size) - (RANG.get(b.label) ?? RANG.size),
      ),
    [items],
  );

  return (
    <GLListeDeMots
      className="gl-lore-glossary"
      titre="Le lexique du voyage"
      intro={`Les mots de l’histoire : les lieux, les objets, les personnages. ${enEquipe ? 'Touchez' : 'Touche'} un mot pour lire ce qu’il veut dire.`}
      data-gl-tour="lore-glossary-filters"
      recherche={search}
      onRecherche={setSearch}
      filtres={[
        { label: 'Famille', value: categorie, onChange: setCategorie, options: CATEGORY_OPTIONS },
      ]}
      groupes={groupes}
      codeDe={(item) => item.lore_code}
      activeCode={activeTermCode}
      onOuvrir={onOpenPopover}
      loading={loading}
      error={error}
    />
  );
}
