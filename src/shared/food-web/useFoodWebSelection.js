import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addToSelection,
  defaultSelectionDepth,
  filterSelectionCandidates,
  readStoredSelection,
  removeFromSelection,
  selectionCandidates,
  toggleInSelection,
  writeStoredSelection,
} from './foodWebSelectionModel.js';
import { normalizeSeedIds } from './foodWebProfileModel.js';

/** `sessionStorage` du navigateur, ou `null` (rendu serveur, accès refusé). */
function sessionStore() {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

const NONE = Object.freeze([]);

/**
 * Sélection d'espèces du réseau trophique (chantier collège du 22/11/2026, lot 2 ; commune à
 * ForetMap et à G&L). Le **périmètre** (`scopeId`) est une carte ici, un biome là.
 *
 * - `selection` : liste ordonnée d'identifiants ; `toggle` / `add` / `remove` / `clear` ;
 * - pré-remplie par une demande (séance `plantIds` / `highlightPlantId`, « Voir le réseau »
 *   d'une fiche), appliquée une fois par `requestKey`, et **toujours modifiable** ensuite ;
 * - au changement de périmètre : conservée (ForetMap : une espèce absente de la nouvelle carte
 *   reste, grisée) ou, avec `keepOnScopeChange: false`, celle mémorisée pour le nouveau (G&L : une
 *   espèce n'a sa fiche que dans un biome) ;
 * - mémoire de session légère par périmètre (`sessionStorage`, accès protégés), sous
 *   `storagePrefix` ;
 * - profondeur : choix de l'élève, sinon défaut (`defaultSelectionDepth`) ; « seulement les
 *   liens entre mes espèces » (0) n'existe qu'à partir de deux espèces ;
 * - candidats : liens filtrés par profil **avant cadrage**, espèces phares en tête
 *   (`loadFeatured`, fonction stable, facultative), recherche sans accents, espèces sans lien
 *   trouvables (`plants` : `{ id, name, emoji }`).
 *
 * @param {{ enabled: boolean, scopeId: string|null, requested?: number[], requestKey?: unknown,
 *   profileItems: object[], plants?: object[], storagePrefix?: string,
 *   loadFeatured?: ((scopeId: string) => Promise<number[]>)|null, keepOnScopeChange?: boolean }} options
 */
export function useFoodWebSelection({
  enabled,
  scopeId,
  requested = NONE,
  requestKey = null,
  profileItems,
  plants = NONE,
  storagePrefix = undefined,
  loadFeatured = null,
  keepOnScopeChange = true,
}) {
  const [selection, setSelection] = useState(() => {
    const asked = normalizeSeedIds(requested);
    if (asked.length) return asked;
    return enabled ? readStoredSelection(sessionStore(), scopeId, storagePrefix) : [];
  });
  const [depthChoice, setDepthChoice] = useState(null);
  const [featuredIds, setFeaturedIds] = useState([]);
  const [query, setQuery] = useState('');

  // Nouveau périmètre sans report : la sélection qu'on y avait laissée, ajustée pendant le rendu
  // (rien de l'ancienne ne s'affiche ni ne s'enregistre sous le nouveau).
  const [shownScope, setShownScope] = useState(scopeId);
  if (shownScope !== scopeId) {
    setShownScope(scopeId);
    if (!keepOnScopeChange) {
      setSelection(enabled ? readStoredSelection(sessionStore(), scopeId, storagePrefix) : []);
      setDepthChoice(null);
    }
  }

  // Demande extérieure (fiche, séance) : elle remplace la sélection, une fois par clé.
  const appliedRequestRef = useRef(null);
  useEffect(() => {
    const asked = normalizeSeedIds(requested);
    const key = `${requestKey ?? ''}|${asked.join(',')}`;
    if (appliedRequestRef.current === key) return;
    appliedRequestRef.current = key;
    if (asked.length === 0) return;
    setSelection(asked);
    setDepthChoice(null);
  }, [requested, requestKey]);

  // Mémoire de session par périmètre (confort seulement).
  useEffect(() => {
    if (!enabled) return;
    writeStoredSelection(sessionStore(), scopeId, selection, storagePrefix);
  }, [enabled, scopeId, selection, storagePrefix]);

  // Espèces phares du périmètre, en tête des candidats.
  useEffect(() => {
    if (!enabled || !scopeId || !loadFeatured) {
      setFeaturedIds([]);
      return undefined;
    }
    let cancelled = false;
    loadFeatured(scopeId)
      .then((ids) => {
        if (!cancelled) setFeaturedIds(ids);
      })
      .catch(() => {
        if (!cancelled) setFeaturedIds([]);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, scopeId, loadFeatured]);

  // Changer de périmètre remet la recherche à zéro : elle portait sur une autre liste.
  useEffect(() => {
    setQuery('');
  }, [scopeId]);

  const toggle = useCallback((id) => setSelection((cur) => toggleInSelection(cur, id)), []);
  const add = useCallback((id) => setSelection((cur) => addToSelection(cur, id)), []);
  const remove = useCallback((id) => setSelection((cur) => removeFromSelection(cur, id)), []);
  const clear = useCallback(() => {
    setSelection([]);
    setDepthChoice(null);
  }, []);
  const has = useCallback((id) => selection.includes(Number(id)), [selection]);

  const fallbackDepth = useMemo(
    () => defaultSelectionDepth(profileItems, selection),
    [profileItems, selection],
  );
  const depth =
    depthChoice == null || (depthChoice === 0 && selection.length < 2)
      ? fallbackDepth
      : depthChoice;

  const candidates = useMemo(
    () => (enabled ? selectionCandidates(profileItems, { featuredIds, plants }) : []),
    [enabled, profileItems, featuredIds, plants],
  );
  const listed = useMemo(() => filterSelectionCandidates(candidates, query), [candidates, query]);

  return {
    selection,
    toggle,
    add,
    remove,
    clear,
    has,
    depth,
    setDepth: setDepthChoice,
    candidates,
    query,
    setQuery,
    ...listed,
  };
}
