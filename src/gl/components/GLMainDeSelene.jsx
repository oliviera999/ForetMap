import '../../shared/fonts/glMainSelene.js';
import '../styles/gl-mains.css';
import { estDeLaMainDeSelene, signatureDeSelene } from '../utils/glMainDeLaPage.js';

/**
 * L'écriture de Sélène sur ses pages (`DEC-202`) : la classe de leur titre et leur signature. La
 * police et sa feuille arrivent avec ce module, donc avec les écrans qui montrent une page (tous
 * chargés à la demande) : ne pas l'importer du shell ni de l'écran de connexion.
 */

/** Classe du titre d'une page. Une page servie sans titre n'est pas titrée par elle. */
export function classeDuTitreDeSelene(page) {
  return page?.titre && estDeLaMainDeSelene(page) ? 'gl-main-selene gl-main-selene--titre' : '';
}

/** « — S. », au bas du texte ; rien si la page n'est pas signée ainsi. */
export function GLSignatureDeSelene({ page }) {
  const signature = signatureDeSelene(page);
  if (!signature) return null;
  return (
    <p className="gl-main-selene gl-main-selene--signature" data-testid="gl-page-signature">
      {signature}
    </p>
  );
}
