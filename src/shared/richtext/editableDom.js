// Gestes communs d'une surface `contenteditable` : paragraphes et position du curseur.
// Une seule version pour l'éditeur ForêtMap (`RichTextEditor.jsx`), d'où ils viennent, et celui de
// G&L (`GLRichTextEditor.jsx`) — audit shared du 20/12/2026, B16.

import { runExecCommand } from './richTextCore.js';

/**
 * Remplace les blocs `<div>` par des paragraphes. Selon le navigateur, la touche Entrée crée un
 * `<div>` ; l'assainissement ne garde pas cette balise et collerait les deux lignes
 * (« abc<div>def</div> » → « abcdef »).
 * @param {unknown} html
 * @returns {string}
 */
export function divBlocksToParagraphs(html) {
  return String(html ?? '')
    .replace(/<div(?:\s[^>]*)?>/gi, '<p>')
    .replace(/<\/div\s*>/gi, '</p>');
}

/** Demande au navigateur des paragraphes `<p>` plutôt que des `<div>` à la touche Entrée. */
export function requestParagraphSeparator() {
  runExecCommand('defaultParagraphSeparator', 'p');
}

/**
 * Juste avant Entrée : repose le séparateur (Chrome l'ignore pendant l'événement de focus) et
 * range une première ligne encore nue dans un paragraphe, pour un espacement égal.
 */
export function prepareParagraphOnEnter(root) {
  requestParagraphSeparator();
  const anchor = window.getSelection()?.anchorNode;
  if (root && anchor && (anchor === root || anchor.parentNode === root)) {
    runExecCommand('formatBlock', '<p>');
  }
}

/** Chemin d'indices de `target` depuis `root`, `null` s'il est en dehors. */
function nodePath(root, target) {
  const path = [];
  let node = target;
  while (node && node !== root) {
    const parent = node.parentNode;
    if (!parent) return null;
    path.unshift(Array.prototype.indexOf.call(parent.childNodes, node));
    node = parent;
  }
  return node === root ? path : null;
}

function resolvePoint(root, { path, offset }) {
  let node = root;
  for (const index of path) {
    node = node.childNodes[index];
    if (!node) return null;
  }
  const max = node.nodeType === 3 ? node.textContent.length : node.childNodes.length;
  return { node, offset: Math.min(offset, max) };
}

function readCaretPath(root) {
  if (document.activeElement !== root) return null;
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const start = nodePath(root, range.startContainer);
  const end = nodePath(root, range.endContainer);
  if (!start || !end) return null;
  return {
    start: { path: start, offset: range.startOffset },
    end: { path: end, offset: range.endOffset },
  };
}

function selectRange(range) {
  const selection = window.getSelection();
  if (!selection) return;
  selection.removeAllRanges();
  selection.addRange(range);
}

function endOf(root) {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.collapse(false);
  return range;
}

/**
 * Réécrit `innerHTML` sans renvoyer le curseur au début : après une conversion `<div>` → `<p>`,
 * la structure est identique et le même chemin retrouve le même endroit.
 */
export function rewriteEditableHtml(root, html) {
  const caret = readCaretPath(root);
  root.innerHTML = html;
  if (!caret) return;
  const start = resolvePoint(root, caret.start);
  const end = resolvePoint(root, caret.end);
  if (!start || !end) {
    selectRange(endOf(root));
    return;
  }
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  selectRange(range);
}

/** Sélection courante si elle est dans `root`, sinon `null`. À garder avant un dialogue. */
export function saveEditableRange(root) {
  const selection = window.getSelection();
  if (!root || !selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  return root.contains(range.commonAncestorContainer) ? range.cloneRange() : null;
}

/** Rend le focus et la sélection gardée ; à défaut, place le curseur à la fin du texte. */
export function restoreEditableRange(root, range) {
  if (!root) return;
  root.focus();
  selectRange(range || endOf(root));
}
