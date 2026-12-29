import { api } from '../../services/api';
import { useBiodivPedago } from '../../contexts/BiodivPedagoContext.jsx';
import { CladeBreadcrumb } from '../../shared/biodiv/CladeBreadcrumb.jsx';
import './plantCatalogCollege.css';

/** `?profile=college` demande au serveur le fil de l'arbre réduit. */
const loadPath = (cladeId, reduit) =>
  api(`/api/clades/${encodeURIComponent(cladeId)}/path${reduit ? '?profile=college' : ''}`);

/**
 * Fil de classification « Êtres vivants › … » — l'attribut partagé du groupe
 * s'affiche au survol (title) et en info-bulle accessible.
 *
 * Au collège (brique `nested_groups_full_tree` masquée), le fil suit l'arbre réduit aux
 * groupes d'usage (`?profile=college`, chantier collège, flux C4) ; « Pour aller plus loin »
 * affiche le fil complet. Si aucune boîte n'est marquée, le serveur rend le fil complet.
 * Rendu commun avec G&L : `src/shared/biodiv/CladeBreadcrumb.jsx`.
 */
export function PlantCladeBreadcrumb({ plant }) {
  const { canShow } = useBiodivPedago();
  return (
    <CladeBreadcrumb
      cle={plant?.clade_id ? String(plant.clade_id) : null}
      loadPath={loadPath}
      reduit={!canShow('nested_groups_full_tree')}
      classe="plant-clade-breadcrumb"
      classeBouton="btn btn-ghost btn-sm plant-clade-breadcrumb__depth"
    />
  );
}
