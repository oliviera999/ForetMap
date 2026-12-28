/** Repli neutre : aucun produit ne fournit de réécriture d'images. */
export function useHtmlAsIs(html) {
  return html;
}

/**
 * Illustrations à montrer en vignettes sous le texte : celles que le texte n'affiche pas déjà.
 * « Ajouter une image » insère l'image dans le corps de l'article ET l'enregistre comme
 * illustration ; la carte de lecture la montrait donc deux fois. Les illustrations sans place
 * dans le texte (anciennes observations reprises, image retirée du texte mais gardée) restent
 * en vignettes. La comparaison ignore la requête d'une URL signée (G&L), qui change d'un
 * chargement à l'autre.
 *
 * @param {Array<{ url?: string }>} assets
 * @param {string} bodyMarkdown
 * @returns {Array<object>}
 */
export function assetsNotInBody(assets, bodyMarkdown) {
  const list = Array.isArray(assets) ? assets : [];
  const body = String(bodyMarkdown || '');
  if (!body) return list;
  return list.filter((a) => {
    const path = String(a?.url || '').split('?')[0];
    return !path || !body.includes(path);
  });
}

/** Balise `<img>` ou image Markdown, telles que le serveur les reconnaît. */
const IMAGE_TAG_RE = /<img\b[^>]*>|!\[[^\]]*\]\([^)]*\)/gi;
/** Repère provisoire d'une image retirée (caractère d'usage privé, jamais tapé). */
const REMOVED = '\uE000';

function imagePath(url) {
  return String(url || '')
    .trim()
    .split(/[?#]/)[0];
}

/** Adresse d'une image écrite dans le texte, en HTML ou en Markdown. */
function imageTagUrl(tag) {
  const match = tag.startsWith('!')
    ? tag.match(/\]\(\s*<?([^\s<>)]+)/)
    : tag.match(/\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  return match ? match[1] || match[2] || match[3] || '' : '';
}

/**
 * Retire du texte toutes les occurrences d'une illustration supprimée (`<img>` et `![]()`), avec
 * les lignes vides qu'elle laisse ; les autres images ne bougent pas. L'adresse est comparée sans
 * sa requête (URL signée en G&L). `asset_path`, s'il est connu, couvre l'ancienne forme
 * `/uploads/<asset_path>` du texte ForetMap (le serveur la réécrit en route API à la lecture).
 *
 * @param {string} bodyMarkdown
 * @param {{ url?: string, asset_path?: string }} asset
 * @returns {string}
 */
export function removeImageFromBody(bodyMarkdown, asset) {
  const body = String(bodyMarkdown || '');
  const paths = [
    imagePath(asset?.url),
    asset?.asset_path ? imagePath(`/uploads/${asset.asset_path}`) : '',
  ].filter(Boolean);
  const marked = body.replace(IMAGE_TAG_RE, (tag) =>
    paths.includes(imagePath(imageTagUrl(tag))) ? REMOVED : tag,
  );
  if (marked === body) return body;
  return marked.replace(/(\n*)\uE000(?:\n*\uE000)*(\n*)/g, (run, before, after, offset, whole) => {
    if (offset === 0 || offset + run.length === whole.length) return '';
    return before.length > after.length ? before : after;
  });
}
