import { GLGlossaryMarkdown } from './GLGlossaryMarkdown.jsx';
import { guillemetsInsecables } from '../utils/glGuillemets.js';

/**
 * Texte d'une page (ou d'un texte de catalogue lu comme une page) rendu en Markdown
 * (`DEC-116`, chantier G&L « interface joueurs », lot textes-1).
 *
 * Avant, `<p>{page.texte}</p>` laissait voir les astérisques de l'italique et du gras. Le rendu
 * est celui de la page « Le récit » (`GLGlossaryMarkdown` : `marked` puis le nettoyage
 * DOMPurify commun) : italique, gras, paragraphes. Rien d'autre :
 *
 * - aucune image (`allowImages` coupé) ;
 * - aucun lien : un lien Markdown `[mot](adresse)` ou une image `![mot](adresse)` garde son
 *   seul libellé ; aucun lien de glossaire (le texte se lit du fond de la salle en projection) ;
 * - aucun HTML brut : une balise écrite dans le texte est retirée avant le rendu.
 */

const BALISE_HTML = /<\/?[a-zA-Z][^<>]*>/g;
const IMAGE_MD = /!\[([^\]]*)\]\([^)]*\)/g;
const LIEN_MD = /\[([^\]]+)\]\([^)]*\)/g;

/**
 * Prépare le texte d'une page pour le rendu Markdown : sans balise, sans image, sans lien.
 * @param {unknown} texte
 * @returns {string}
 */
export function texteDePagePourMarkdown(texte) {
  // DEC-128 : une espace insécable à l'intérieur des guillemets (`utils/glGuillemets.js`).
  return guillemetsInsecables(
    String(texte ?? '')
      .replace(BALISE_HTML, '')
      .replace(IMAGE_MD, '$1')
      .replace(LIEN_MD, '$1'),
  );
}

/**
 * @param {{ texte?: string|null, className?: string, tag?: string }} props
 */
export function GLPageTexte({ texte, className = '', tag = 'div' }) {
  const markdown = texteDePagePourMarkdown(texte);
  if (!markdown.trim()) return null;
  return (
    <GLGlossaryMarkdown
      markdown={markdown}
      glossaryItems={[]}
      allowImages={false}
      className={`gl-page-texte${className ? ` ${className}` : ''}`}
      tag={tag}
    />
  );
}
