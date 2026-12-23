import { useMemo } from 'react';
import { api } from '../services/api';
import { useBiodivPedago } from '../contexts/BiodivPedagoContext.jsx';
import { createTermLinkIndexCache, useTermLinkIndex } from '../shared/glossary/termLinkIndex.js';
import { filterGlossaryItemsByDepth } from '../utils/foretmapGlossaryAutolink.js';

/**
 * Index des termes actifs du glossaire ForetMap, partagé par tous les écrans.
 *
 * Pendant de `useGlGlossaryLinkIndex` (GL). Un seul chargement pour toute la
 * session (`createTermLinkIndexCache`) : quatre écrans montés en même temps ne
 * déclenchent qu'une requête. La route est publique et rend la même liste à tout
 * le monde : le cache n'a pas à distinguer les comptes.
 * L'échec est silencieux : index vide = pas d'auto-liens, jamais d'écran cassé.
 *
 * Barrière de vocabulaire douce (chantier collège, flux C2) : l'index rendu ne garde que les
 * termes dont la profondeur est dans le palier de l'apprenant (règle `glossary_depth_max` du
 * contexte ; `null` = pas de filtre). Le cache module reste **complet** : changer de palier
 * (aperçu prof, séance) ne recharge rien. La fiche d'un terme reste toujours consultable.
 */

const glossaryIndexCache = createTermLinkIndexCache(() => api('/api/glossary/terms'));

/** Réinitialise le cache mémoire (tests, ou rechargement forcé de l'index). */
export function resetGlossaryLinkIndexCache() {
  glossaryIndexCache.clear();
}

/**
 * @param {{ enabled?: boolean }} [options] `enabled: false` n'effectue aucun appel.
 * @returns {Array<{ glossary_code: string, terme: string, variantes?: string, niveau?: string }>}
 */
export function useGlossaryLinkIndex({ enabled = true } = {}) {
  const items = useTermLinkIndex(glossaryIndexCache, { enabled });
  const { palierRule } = useBiodivPedago();
  const depthMax = palierRule('glossary_depth_max');

  return useMemo(() => filterGlossaryItemsByDepth(items, depthMax), [items, depthMax]);
}
