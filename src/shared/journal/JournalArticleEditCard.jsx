import { useRef } from 'react';
import { AutoSaveStatus } from '../components/AutoSaveStatus.jsx';
import { Button } from '../ui/Button.jsx';
import { joinClassNames } from '../utils/classNames.js';
import { useHtmlAsIs } from './journalImages.js';
import { buildEditorMetaParts, draftStatusLine, isArticleOnServer } from './journalArticleMeta.js';
import { useJournalArticleEditor } from './useJournalArticleEditor.js';
import { useJournalEmbedTitles } from './useJournalEmbedTitles.js';

/**
 * Carte d'édition d'un article de carnet, pendant de `JournalArticleReadCard` : titre, texte,
 * barre d'outils, aperçu, illustrations, état de l'enregistrement. La logique est dans
 * `useJournalArticleEditor` ; les classes, les boutons et les mots viennent de `ui` (l'habillage
 * de l'application, `journalUi.js`), le brouillon hors ligne de son `adapter`.
 *
 * Chaque application garde ses champs propres : `children` se place entre l'en-tête et la ligne
 * de date (la zone, côté ForetMap), et `EmbedPicker` est son sélecteur d'éléments.
 *
 * @param {object} props
 * @param {object} props.article
 * @param {{ maxChars?: number, maxAssets?: number }} [props.limits]
 * @param {import('./journalAdapter.js').JournalAdapter} props.adapter
 * @param {object} props.ui habillage de l'application
 * @param {import('react').ComponentType<{ open: boolean, onClose: () => void, onInsert: Function }>}
 *   props.EmbedPicker
 * @param {object} [props.embedPickerProps] contexte de ce sélecteur (sorts du chapitre)
 * @param {boolean} [props.showPlace=false] écrit le lieu de l'article à côté de sa date, quand
 *   l'élève ne le choisit pas
 * @param {object} [props.extraValue] champs propres enregistrés avec l'article
 * @param {object} [props.embedOptions]
 * @param {(err: Error) => void} [props.onApiError]
 */
export function JournalArticleEditCard({
  article,
  limits,
  adapter,
  ui,
  EmbedPicker,
  embedPickerProps = null,
  showPlace = false,
  extraValue = null,
  embedOptions,
  onApiError,
  onStopEdit = null,
  onArticleChange = null,
  onLateError = null,
  onDelete,
  onTogglePin,
  ImageComponent = 'img',
  useHtmlImages = useHtmlAsIs,
  children = null,
}) {
  const ed = useJournalArticleEditor({
    article,
    limits,
    adapter,
    extraValue,
    onArticleChange,
    onLateError,
    onApiError,
    embedOptions,
    onDelete,
    onTogglePin,
  });
  const fileRef = useRef(null);
  const p = ui.classPrefix;
  const Btn = ui.Button || Button;
  const btnProps = { type: 'button', variant: 'secondary', ...(ui.buttonProps || {}) };
  const Img = ImageComponent;
  const hydratedPreview = useJournalEmbedTitles(ed.previewHtml, adapter.resolveEmbeds);
  // Les illustrations sont servies derrière un jeton, qu'un `dangerouslySetInnerHTML` n'envoie
  // pas : leurs adresses sont réécrites en URL blob.
  const previewWithImages = useHtmlImages(hydratedPreview);
  const metaParts = buildEditorMetaParts({
    updatedAt: ed.updatedAt,
    createdAt: article.createdAt,
    maxChars: ed.maxChars,
    charCount: ed.charCount,
    placeLabel: showPlace ? ui.placeOf(article)?.label : null,
  });

  return (
    <article
      className={joinClassNames(
        ui.cardClassName,
        `${p}__article`,
        'fade-in',
        ed.pinned ? 'is-pinned' : '',
      )}
      data-testid="journal-article-edit"
    >
      <header className={`${p}__article-head`}>
        <input
          type="text"
          className={`${p}__article-title`}
          value={ed.title}
          maxLength={255}
          onChange={(e) => ed.setTitle(e.target.value)}
          placeholder="Titre de l’article (optionnel)"
          aria-label="Titre de l’article"
        />
        {onStopEdit ? (
          <Btn {...btnProps} onClick={onStopEdit} aria-label="Terminer l’édition">
            Terminer
          </Btn>
        ) : null}
        {onTogglePin && isArticleOnServer(article) ? (
          <Btn
            {...btnProps}
            onClick={ed.handleTogglePin}
            disabled={ed.pinning}
            aria-pressed={ed.pinned}
            aria-label={ed.pinned ? 'Désépingler l’article' : 'Épingler l’article'}
          >
            {ed.pinned ? 'Épinglé' : 'Épingler'}
          </Btn>
        ) : null}
        <Btn
          {...btnProps}
          onClick={ed.handleDelete}
          disabled={ed.deleting}
          aria-label="Supprimer l’article"
        >
          {ed.deleting ? 'Suppression…' : 'Supprimer'}
        </Btn>
      </header>

      {children}

      <p className={joinClassNames(ui.hintClassName, `${p}__article-meta`)}>
        {metaParts.length ? metaParts.join(' · ') : null}{' '}
        <AutoSaveStatus status={ed.saveStatus} className={`${p}__saved`} />
      </p>

      {article.local ? (
        <p className={joinClassNames(ui.hintClassName, `${p}__draft-status`)} role="status">
          {draftStatusLine(article)}
        </p>
      ) : null}

      {ed.saveError || ed.autoSaveError ? (
        <p className={ui.errorClassName}>{ed.saveError || ed.autoSaveError}</p>
      ) : null}

      <div className={joinClassNames(`${p}__toolbar`, ui.toolbarClassName)}>
        <Btn {...btnProps} onClick={() => ed.setEmbedPickerOpen(true)}>
          Insérer un élément
        </Btn>
        {/* Un vrai bouton, pour le clavier : le champ de fichier, masqué, ne se focalise pas. */}
        <Btn
          {...btnProps}
          onClick={() => fileRef.current?.click()}
          disabled={ed.uploading || ed.assetsFull}
          aria-busy={ed.uploading || undefined}
        >
          {ed.uploading ? 'Envoi…' : 'Ajouter une image'}
        </Btn>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          disabled={ed.uploading || ed.assetsFull}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            ed.handleImageUpload(file);
          }}
        />
        <Btn {...btnProps} onClick={() => ed.setShowPreview((v) => !v)}>
          {ed.showPreview ? 'Masquer l’aperçu' : 'Aperçu'}
        </Btn>
      </div>

      <textarea
        ref={ed.textareaRef}
        className={`${p}__textarea`}
        rows={10}
        value={ed.body}
        onChange={(e) => ed.handleBodyChange(e.target.value)}
        placeholder="Écris ici, ou publie simplement des images…"
        aria-label="Contenu de l’article"
      />

      {ed.showPreview && ed.previewHtml ? (
        <div className={`${p}__preview`}>
          <h3>Aperçu</h3>
          <div
            className={ui.markdownClassName}
            dangerouslySetInnerHTML={{ __html: previewWithImages }}
          />
        </div>
      ) : null}

      {ed.assets.length > 0 ? (
        <details className={`${p}__assets`}>
          <summary>
            {ui.words.assets} ({ed.assets.length})
          </summary>
          <ul>
            {ed.assets.map((asset) => (
              <li key={asset.id}>
                <Img src={asset.url} alt="" loading="lazy" className={`${p}__asset-thumb`} />
                <Btn {...btnProps} onClick={() => ed.removeAsset(asset.id)}>
                  Supprimer
                </Btn>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <EmbedPicker
        {...embedPickerProps}
        open={ed.embedPickerOpen}
        onClose={() => ed.setEmbedPickerOpen(false)}
        onInsert={ed.insertEmbed}
      />
    </article>
  );
}
