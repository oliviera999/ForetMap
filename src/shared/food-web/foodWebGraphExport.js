/**
 * Export image du graphe du réseau trophique — SVG et PNG (sorti de `FoodWebGraph.jsx`, flux
 * C3). Le CSS de la page ne s'applique pas hors DOM : les styles utiles sont embarqués.
 */

import { buildEdgeExportCss } from '../foodWebEdgeStyle.js';

/** Styles embarqués pour l'export SVG/PNG (le CSS de la page ne s'applique pas hors DOM). */
export const EXPORT_STYLE = `
  ${buildEdgeExportCss()}
  .pedago-foodweb-graph__node{fill:#dcfce7;stroke:#16a34a;stroke-width:1.5}
  .pedago-foodweb-graph__node.highlight{fill:#bbf7d0;stroke-width:2.5}
  .pedago-foodweb-graph__node.dim{opacity:.18}
  .pedago-foodweb-graph__node--env{fill:#f3f4f6;stroke:#94a3b8;stroke-dasharray:3 3}
  .pedago-foodweb-graph__node--outside{fill:#fff7ed;stroke:#ea9a5c;stroke-dasharray:5 3}
  .pedago-foodweb-graph__label{font:600 10px sans-serif;fill:#1f2937;paint-order:stroke;stroke:#ffffff;stroke-width:2.5px;stroke-linejoin:round}
  .pedago-foodweb-graph__label.dim{opacity:.2}
  .pedago-foodweb-graph__col-label{font:600 11px sans-serif;fill:#4b5563}
  .pedago-foodweb-graph__band-label{font:600 11px sans-serif;fill:#4b5563}
  .pedago-foodweb-graph__band-rule{stroke:#d7e3da;stroke-width:1;stroke-dasharray:4 4}
  .pedago-foodweb-graph__node-emoji{font:16px sans-serif}
  .pedago-foodweb-graph__edge-hit,.pedago-foodweb-graph__node-hit{fill:none}
  .pedago-foodweb-graph__credit{font:8px sans-serif;fill:#4b5563}
`;

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Côté d'une photo incorporée (pastille de 36 px, nette au double et un peu au-delà). */
const PHOTO_EXPORT_PX = 96;

/** Une photo du graphe, recadrée au carré, en `data:` ; `null` si elle ne se charge pas. */
function photoEnDonnees(href) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        const cote = Math.min(img.naturalWidth, img.naturalHeight);
        const canvas = document.createElement('canvas');
        canvas.width = PHOTO_EXPORT_PX;
        canvas.height = PHOTO_EXPORT_PX;
        canvas
          .getContext('2d')
          .drawImage(
            img,
            (img.naturalWidth - cote) / 2,
            (img.naturalHeight - cote) / 2,
            cote,
            cote,
            0,
            0,
            PHOTO_EXPORT_PX,
            PHOTO_EXPORT_PX,
          );
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch {
        // Image d'un autre domaine : le canevas refuse d'être relu.
        resolve(null);
      }
    };
    img.src = href;
  });
}

/**
 * Photos du graphe prêtes à incorporer : un fichier exporté ne va plus chercher d'image.
 * @returns {Promise<Map<string, string|null>>} adresse → `data:` (ou `null`)
 */
export async function photosDuGraphe(svg) {
  const adresses = new Set(
    [...svg.querySelectorAll('[data-fw-photo]')].map((n) => n.getAttribute('href')),
  );
  return new Map(
    await Promise.all([...adresses].map(async (href) => [href, await photoEnDonnees(href)])),
  );
}

/** Interligne des crédits écrits sous le graphe exporté. */
const CREDIT_LIGNE_PX = 11;

/** Crédits des photos vraiment incorporées, une ligne chacun : ils partent avec le fichier. */
function creditsIncorpores(svg, photos) {
  const lignes = [...svg.querySelectorAll('[data-fw-photo]')]
    .filter((image) => photos.get(image.getAttribute('href')))
    .map((image) => image.getAttribute('data-fw-credit'))
    .filter(Boolean);
  return [...new Set(lignes)].sort((a, b) => a.localeCompare(b, 'fr'));
}

/** Taille du fichier exporté : le graphe, plus les crédits de ses photos. */
export function tailleExport(svg, { width, height }, photos = new Map()) {
  const lignes = svg ? creditsIncorpores(svg, photos).length : 0;
  return { width, height: height + (lignes ? (lignes + 2) * CREDIT_LIGNE_PX : 0) };
}

/**
 * Sérialise le SVG du graphe pour l'export, cadré (pan / zoom neutralisés) et autonome.
 *
 * @param {SVGSVGElement|null} svg
 * @param {{ width: number, height: number }} size
 * @param {Map<string, string|null>} [photos] `photosDuGraphe` ; une photo sans données est
 *   remplacée par l'emoji du nœud ; le crédit des autres s'écrit sous le graphe
 * @returns {string} chaîne vide sans SVG
 */
export function serializeGraphSvg(svg, { width, height }, photos = new Map()) {
  if (!svg) return '';
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const total = tailleExport(svg, { width, height }, photos);
  clone.setAttribute('width', String(total.width));
  clone.setAttribute('height', String(total.height));
  if (total.height !== height) clone.setAttribute('viewBox', `0 0 ${width} ${total.height}`);
  ['Photos :', ...creditsIncorpores(svg, photos)].forEach((ligne, rang) => {
    if (total.height === height) return;
    const texte = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    texte.setAttribute('class', 'pedago-foodweb-graph__credit');
    texte.setAttribute('x', '12');
    texte.setAttribute('y', String(height + (rang + 1) * CREDIT_LIGNE_PX));
    texte.textContent = ligne;
    clone.appendChild(texte);
  });
  // neutralise pan/zoom pour un export cadré
  const inner = clone.querySelector('[data-fw-viewport]');
  if (inner) inner.setAttribute('transform', 'translate(0,0) scale(1)');
  for (const image of clone.querySelectorAll('[data-fw-photo]')) {
    const donnees = photos.get(image.getAttribute('href'));
    if (donnees) {
      image.setAttribute('href', donnees);
    } else {
      const texte = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      texte.setAttribute('class', 'pedago-foodweb-graph__node-emoji');
      texte.setAttribute('text-anchor', 'middle');
      texte.setAttribute('y', '5');
      texte.textContent = image.getAttribute('data-fw-photo');
      image.replaceWith(texte);
    }
  }
  const style = document.createElement('style');
  style.textContent = EXPORT_STYLE;
  clone.insertBefore(style, clone.firstChild);
  return new window.XMLSerializer().serializeToString(clone);
}

/** Le graphe sérialisé, photos et crédits compris. Sans photo (ForetMap), rien n'est attendu. */
async function graphePret(svg, size) {
  const photos = svg?.querySelector('[data-fw-photo]') ? await photosDuGraphe(svg) : new Map();
  return { str: serializeGraphSvg(svg, size, photos), taille: tailleExport(svg, size, photos) };
}

/** Télécharge le graphe en SVG. */
export async function exportGraphSvg(svg, size) {
  const { str } = await graphePret(svg, size);
  if (!str) return;
  download(new Blob([str], { type: 'image/svg+xml;charset=utf-8' }), 'reseau-trophique.svg');
}

/** Télécharge le graphe en PNG (double résolution, fond blanc). */
export async function exportGraphPng(svg, size) {
  const { str, taille } = await graphePret(svg, size);
  if (!str) return;
  const scale = 2;
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = taille.width * scale;
    canvas.height = taille.height * scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (blob) download(blob, 'reseau-trophique.png');
    }, 'image/png');
  };
  img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(str)))}`;
}
