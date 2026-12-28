import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useAppDialogs } from '../components/AppDialogsProvider.jsx';
import { useDebouncedAutoSave } from '../hooks/useDebouncedAutoSave.js';
import {
  applyJournalEmbed,
  applyMarkdownHtmlImage,
  renderMarkdownToSafeHtml,
} from '../platform/markdown.js';
import { compressImageWithPreset, isLikelyImageFile } from '../platform/image.js';
import { isEmptyJournalContent } from './journalDraftQueue.js';
import { removeImageFromBody } from './journalImages.js';

const IMAGE_FALLBACK = 'Import image impossible';

/**
 * Éditeur d'un article de carnet — toute la logique, aucun rendu : titre et corps auto-
 * enregistrés, illustrations (ajout compressé, retrait), insertion d'encarts à la position
 * du curseur, aperçu Markdown, états « suppression » / « épinglage ». Les deux produits en
 * portaient chacun une copie (audit 2026-09-13, §4.5) ; la carte produit ne garde que son
 * habillage et ses champs propres (zone côté ForetMap, sorts du chapitre côté G&L).
 *
 * @param {object} params
 * @param {object} params.article
 * @param {{ maxChars?: number, maxAssets?: number }} [params.limits]
 * @param {import('./journalAdapter.js').JournalAdapter} params.adapter
 * @param {object} [params.extraValue] champs produit joints à l'auto-save et au `PUT` (ex. `{ zoneId }`)
 * @param {(saved: object) => void} [params.onSaved] reçoit l'article renvoyé par le serveur
 * @param {(articleId: string|number, patch: object) => void} [params.onArticleChange] reporte
 *   l'article dans le fil (`useJournalFeed().applyArticle`) : à chaque enregistrement, et à la
 *   fermeture de l'éditeur avec la saisie du moment (la carte de lecture qui prend le relais
 *   montre ce qui vient d'être écrit, même si le dernier enregistrement est encore en vol)
 * @param {(err: Error, fallback: string) => void} [params.onLateError] échec d'une image arrivé une
 *   fois l'éditeur fermé (`useJournalFeed().reportError`)
 * @param {(err: Error) => void} [params.onApiError] hook d'erreur produit (compte supprimé…)
 * @param {object} [params.embedOptions] options d'`applyJournalEmbed` (ex. `{ variant: 'fm' }`)
 * @param {(articleId: string|number) => Promise<unknown>} [params.onDelete]
 * @param {(articleId: string|number, pinned: boolean) => Promise<unknown>} [params.onTogglePin]
 */
export function useJournalArticleEditor({
  article,
  limits,
  adapter,
  extraValue = null,
  onSaved,
  onArticleChange,
  onLateError,
  onApiError,
  embedOptions,
  onDelete,
  onTogglePin,
}) {
  const { confirm } = useAppDialogs();
  const textareaRef = useRef(null);
  const [title, setTitle] = useState(article.title || '');
  const [body, setBody] = useState(article.bodyMarkdown || '');
  const [assets, setAssets] = useState(Array.isArray(article.assets) ? article.assets : []);
  const [usage, setUsage] = useState(article.usage || { charCount: 0, assetCount: 0 });
  const [updatedAt, setUpdatedAt] = useState(article.updatedAt || null);
  const [saveError, setSaveError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [embedPickerOpen, setEmbedPickerOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pinning, setPinning] = useState(false);
  const pinned = !!article.pinned;

  const maxChars = Number(limits?.maxChars) || 0;
  const maxAssets = Number(limits?.maxAssets) || 0;
  const charCount = useMemo(() => [...body].length, [body]);
  const charsOver = maxChars > 0 && charCount > maxChars;
  const assetsFull = maxAssets > 0 && (usage.assetCount || 0) >= maxAssets;

  const previewHtml = useMemo(() => {
    if (!showPreview || !body.trim()) return '';
    return renderMarkdownToSafeHtml(body, { allowImages: true, allowJournalEmbeds: true });
  }, [body, showPreview]);

  // Sérialisation stable des champs produit : une même valeur ne relance pas l'auto-save.
  const extraKey = JSON.stringify(extraValue ?? null);
  const extraFields = useMemo(() => (extraValue ? { ...extraValue } : {}), [extraKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dernière saisie connue, lue à la réponse du serveur, à l'arrivée d'une image et à la
  // fermeture de l'éditeur.
  const latestRef = useRef({ title, body, assets, usage, updatedAt, extraFields });
  latestRef.current = { title, body, assets, usage, updatedAt, extraFields };
  /** Écrit le corps, et le rend lisible tout de suite, avant même le rendu suivant. */
  const writeBody = useCallback((next) => {
    latestRef.current.body = next;
    setBody(next);
  }, []);
  const onArticleChangeRef = useRef(onArticleChange);
  onArticleChangeRef.current = onArticleChange;
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const persist = useCallback(async () => {
    const sentTitle = title;
    const sentBody = body;
    try {
      const data = await adapter.updateArticle(article.id, {
        title: sentTitle,
        bodyMarkdown: sentBody,
        ...extraFields,
      });
      const saved = data?.article;
      // La saisie a pu continuer pendant la requête : ne pas l'écraser par la réponse. Le titre
      // local reste affiché tel quel (le serveur ne fait que le rogner — le remplacer mangeait
      // l'espace qu'on venait de taper) ; le corps renvoyé (URL d'illustrations réécrites,
      // images refusées retirées) n'est repris que si rien n'a bougé depuis l'envoi.
      const bodyUnchanged = latestRef.current.body === sentBody;
      const nextBody =
        bodyUnchanged && typeof saved?.bodyMarkdown === 'string' ? saved.bodyMarkdown : sentBody;
      if (bodyUnchanged && nextBody !== sentBody) writeBody(nextBody);
      if (saved?.usage) setUsage(saved.usage);
      if (Array.isArray(saved?.assets)) setAssets(saved.assets);
      if (saved?.updatedAt) setUpdatedAt(saved.updatedAt);
      if (saved) {
        onSaved?.(saved);
        // Réponse d'un envoi dépassé (saisie poursuivie, ou éditeur fermé entre-temps) : le
        // fil garde la saisie la plus récente, l'envoi suivant la portera au serveur.
        const latest = latestRef.current;
        onArticleChangeRef.current?.(article.id, {
          ...saved,
          title: latest.title === sentTitle ? (saved.title ?? sentTitle) : latest.title,
          bodyMarkdown: bodyUnchanged ? nextBody : latest.body,
        });
      }
      return { title: sentTitle, body: nextBody, ...extraFields };
    } catch (err) {
      onApiError?.(err);
      throw err;
    }
  }, [adapter, article.id, title, body, extraFields, onSaved, onApiError, writeBody]);

  // Fermeture de l'éditeur (« Terminer », autre article ouvert) : la carte de lecture affiche
  // la saisie du moment ; la réponse de l'enregistrement de sortie la remplacera ensuite.
  useEffect(() => {
    const articleId = article.id;
    return () => {
      const last = latestRef.current;
      onArticleChangeRef.current?.(articleId, {
        title: last.title,
        bodyMarkdown: last.body,
        assets: last.assets,
        usage: { ...last.usage, charCount: [...last.body].length },
        ...(last.updatedAt ? { updatedAt: last.updatedAt } : {}),
        ...last.extraFields,
      });
    };
  }, [article.id]);

  const autoSaveValue = useMemo(
    () => ({ title, body, ...extraFields }),
    [title, body, extraFields],
  );

  const { status: saveStatus, error: autoSaveError } = useDebouncedAutoSave({
    value: autoSaveValue,
    resetKey: article.id,
    // Article ouvert et encore vide : rien à enregistrer, nulle part.
    enabled: !article.unsaved || !isEmptyJournalContent({ title, bodyMarkdown: body }),
    canSave: () => {
      if (charsOver) return `Texte trop long (${charCount} / ${maxChars} caractères)`;
      return true;
    },
    onSave: persist,
  });

  const handleBodyChange = useCallback(
    (next) => {
      writeBody(next);
      if (autoSaveError) setSaveError('');
    },
    [autoSaveError, writeBody],
  );

  /**
   * Transforme la dernière saisie à la sélection courante du textarea et y ramène le curseur.
   * `keepFocus` (résultat arrivé après une attente) : le curseur reste où l'élève écrit.
   */
  const applyAtSelection = useCallback(
    (transform, { keepFocus = false } = {}) => {
      const el = textareaRef.current;
      const current = latestRef.current.body;
      const start = el?.selectionStart ?? current.length;
      const end = el?.selectionEnd ?? start;
      const result = transform(current, start, end);
      // Rendu tout de suite : sinon une lettre tapée avant le rendu repartait de l'ancien texte
      // du champ (l'insertion était perdue), et le curseur se plaçait dans ce même ancien texte.
      flushSync(() => handleBodyChange(result.value));
      requestAnimationFrame(() => {
        if (!el) return;
        const active = document.activeElement;
        if (keepFocus && active && active !== el && active !== document.body) return;
        el.focus();
        el.setSelectionRange(result.selectionStart, result.selectionEnd);
      });
    },
    [handleBodyChange],
  );

  const handleImageUpload = useCallback(
    async (file) => {
      if (!file || !isLikelyImageFile(file)) {
        setSaveError('Format d’image non reconnu (JPEG, PNG ou WebP).');
        return;
      }
      if (assetsFull) {
        setSaveError(`Nombre maximum d’illustrations atteint (${maxAssets}).`);
        return;
      }
      setUploading(true);
      setSaveError('');
      try {
        const mediaData = await compressImageWithPreset(file, 'glInline');
        const typed = latestRef.current;
        const saved = await adapter.addArticleAsset(article.id, mediaData, {
          title: typed.title,
          bodyMarkdown: typed.body,
          ...typed.extraFields,
        });
        const url = String(saved?.asset?.url || '').trim();
        if (!url) throw new Error('URL illustration manquante');
        const { assets: knownAssets, usage: knownUsage } = latestRef.current;
        const nextAssets = [...knownAssets, saved.asset];
        const nextUsage = {
          ...knownUsage,
          assetCount: saved.usage?.assetCount ?? (knownUsage.assetCount || 0) + 1,
        };
        // L'article existe désormais, et le fil connaît l'image même si l'éditeur est déjà fermé.
        onArticleChangeRef.current?.(article.id, {
          assets: nextAssets,
          usage: nextUsage,
          unsaved: false,
          local: false,
          offlineError: '',
        });
        if (!mountedRef.current) return;
        // Après la sélection, jamais à sa place : un passage sélectionné n'est pas effacé.
        applyAtSelection(
          (value, _start, end) =>
            applyMarkdownHtmlImage(value, end, end, url, file.name || 'Illustration', null),
          { keepFocus: true },
        );
        setUsage(nextUsage);
        setAssets(nextAssets);
      } catch (err) {
        onApiError?.(err);
        if (mountedRef.current) setSaveError(err.message || IMAGE_FALLBACK);
        else onLateError?.(err, IMAGE_FALLBACK);
      } finally {
        setUploading(false);
      }
    },
    [adapter, article.id, assetsFull, maxAssets, applyAtSelection, onApiError, onLateError],
  );

  const insertEmbed = useCallback(
    (type, ref) => {
      applyAtSelection((value, start, end) =>
        applyJournalEmbed(value, start, end, type, ref, embedOptions),
      );
    },
    [applyAtSelection, embedOptions],
  );

  const removeAsset = useCallback(
    async (assetId) => {
      if (!(await confirm({ message: 'Supprimer cette illustration ?', danger: true }))) {
        return;
      }
      try {
        const res = await adapter.removeArticleAsset(article.id, assetId);
        setSaveError('');
        const removed = latestRef.current.assets.find((a) => a.id === assetId);
        if (removed) writeBody(removeImageFromBody(latestRef.current.body, removed));
        setAssets((prev) => prev.filter((a) => a.id !== assetId));
        setUsage((u) => ({
          ...u,
          assetCount: res?.usage?.assetCount ?? Math.max(0, (u.assetCount || 0) - 1),
        }));
      } catch (err) {
        onApiError?.(err);
        setSaveError(err.message || 'Suppression impossible');
      }
    },
    [adapter, article.id, onApiError, confirm, writeBody],
  );

  const handleDelete = useCallback(async () => {
    if (deleting) return;
    if (
      !(await confirm({
        message: 'Supprimer cet article ? Cette action est définitive.',
        danger: true,
      }))
    ) {
      return;
    }
    setDeleting(true);
    try {
      await onDelete?.(article.id);
    } finally {
      setDeleting(false);
    }
  }, [deleting, onDelete, article.id, confirm]);

  const handleTogglePin = useCallback(async () => {
    if (pinning) return;
    setPinning(true);
    try {
      await onTogglePin?.(article.id, !pinned);
    } finally {
      setPinning(false);
    }
  }, [pinning, onTogglePin, article.id, pinned]);

  return {
    textareaRef,
    title,
    setTitle,
    body,
    handleBodyChange,
    assets,
    usage,
    updatedAt,
    saveError,
    autoSaveError,
    saveStatus,
    uploading,
    showPreview,
    setShowPreview,
    embedPickerOpen,
    setEmbedPickerOpen,
    deleting,
    pinning,
    pinned,
    maxChars,
    maxAssets,
    charCount,
    charsOver,
    assetsFull,
    previewHtml,
    handleImageUpload,
    insertEmbed,
    removeAsset,
    handleDelete,
    handleTogglePin,
  };
}
