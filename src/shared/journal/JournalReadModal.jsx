import { useEffect, useMemo, useState } from 'react';
import { DialogShell } from '../components/DialogShell.jsx';
import { Button } from '../ui/Button.jsx';
import { renderMarkdownToSafeHtml } from '../platform/markdown.js';
import { formatDateTime } from '../utils/formatDateTime.js';
import { downloadTextFile } from '../utils/downloadTextFile.js';
import { buildJournalExport, resolveExportEmbeds } from './journalExport.js';
import { buildJournalTimeline } from './journalFeed.js';
import { useJournalEmbedTitles } from './useJournalEmbedTitles.js';
import { JournalBookView } from './JournalBookView.jsx';
import { useHtmlAsIs, assetsNotInBody } from './journalImages.js';

function ReadArticle({
  article,
  adapter,
  ui,
  articleExtraLine,
  ImageComponent = 'img',
  useHtmlImages = useHtmlAsIs,
}) {
  const html = useMemo(
    () =>
      article?.bodyMarkdown
        ? renderMarkdownToSafeHtml(article.bodyMarkdown, {
            allowImages: true,
            allowJournalEmbeds: true,
          })
        : '',
    [article?.bodyMarkdown],
  );
  const hydratedHtml = useJournalEmbedTitles(html, adapter.resolveEmbeds);
  // Illustrations servies derrière jeton : le produit passe un hook de réécriture (blob) et son
  // composant image. Par défaut, rien n'est transformé.
  const displayHtml = useHtmlImages(hydratedHtml);
  const Img = ImageComponent;
  const p = ui.classPrefix;
  const extra = typeof articleExtraLine === 'function' ? articleExtraLine(article) : null;
  const usage = article.usage && typeof article.usage === 'object' ? article.usage : null;
  const assets = assetsNotInBody(article.assets, article.bodyMarkdown);
  return (
    <article className={`${p}-read-article`}>
      <header>
        <h3>{String(article.title || '').trim() || 'Article sans titre'}</h3>
        <p className={`${ui.hintClassName || ''} ${p}-read-meta`.trim()}>
          {article.updatedAt ? <>Modifié le {formatDateTime(article.updatedAt)}</> : null}
          {article.createdAt ? <> · créé le {formatDateTime(article.createdAt)}</> : null}
          {usage ? (
            <>
              {' · '}
              {usage.charCount ?? 0} caractères ·{' '}
              {usage.assetCount ?? (article.assets?.length || 0)} illustration(s)
            </>
          ) : null}
        </p>
        {extra ? <p className={ui.hintClassName || ''}>{extra}</p> : null}
      </header>
      {html ? (
        <div
          className={ui.markdownClassName || ''}
          dangerouslySetInnerHTML={{ __html: displayHtml }}
        />
      ) : (
        <p className={ui.hintClassName || ''}>Article sans texte.</p>
      )}
      {assets.length > 0 ? (
        <div className={`${p}__assets-inline`}>
          {assets.map((a, index) => (
            <Img
              key={a.id}
              src={a.url}
              alt={`Illustration ${index + 1} de l’article`}
              loading="lazy"
              decoding="async"
              className={`${p}__asset-thumb`}
            />
          ))}
        </div>
      ) : null}
    </article>
  );
}

function ReadImport({ item, meta, ui }) {
  const typeMeta = meta.importTypeMeta(item.resourceType);
  const p = ui.classPrefix;
  return (
    <article className={`${ui.cardClassName || ''} ${p}__import`.trim()}>
      <div className={`${p}__import-main`}>
        <span className={`${p}__import-icon`} aria-hidden="true">
          {typeMeta.icon}
        </span>
        <div>
          <p className={`${p}__import-kind`}>{typeMeta.label}</p>
          <h3 className={`${p}__import-title`}>{item.title || item.resourceRef}</h3>
          {item.createdAt ? (
            <p className={ui.hintClassName || ''}>Importé le {formatDateTime(item.createdAt)}</p>
          ) : null}
        </div>
      </div>
    </article>
  );
}

/**
 * Lecture d'un carnet par un professeur (ForetMap) ou le maître du jeu (G&L) : comptages,
 * articles (dates, volumes, texte enrichi, illustrations), éléments importés filtrables par
 * type, export Markdown / vue livre. Composant unique ; le produit fournit son adaptateur
 * (route de lecture), ses métadonnées d'imports, ses libellés et son habillage.
 *
 * @param {object} props
 * @param {string|number} props.subjectId identifiant du propriétaire du carnet
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {import('./journalAdapter.js').JournalAdapter} props.adapter
 * @param {{ importTypeMeta: (type: string) => { label: string, icon?: string } }} props.meta
 * @param {object} props.ui habillage produit (`FM_JOURNAL_UI` / `GL_JOURNAL_UI`)
 * @param {object} props.texts
 * @param {(subject: object|null, subjectId) => string} props.texts.subjectLabel
 * @param {(subject: object|null, subjectId) => string} props.texts.fileName nom du fichier exporté
 * @param {string} props.texts.empty message quand le carnet est vide
 * @param {(article: object) => string|null} [props.articleExtraLine] ligne produit sous le titre (zone…)
 * @param {import('react').ElementType} [props.ImageComponent] composant des illustrations
 *        (servies derrière jeton, voir `src/shared/media/authedImages.jsx`)
 * @param {(html: string) => string} [props.useHtmlImages] hook de réécriture des `<img>` du
 *        Markdown rendu (même raison ; identité par défaut)
 */
export function JournalReadModal({
  subjectId,
  open,
  onClose,
  adapter,
  meta,
  ui,
  texts,
  articleExtraLine = null,
  ImageComponent = 'img',
  useHtmlImages = useHtmlAsIs,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [importFilter, setImportFilter] = useState('all');
  const [bookOpen, setBookOpen] = useState(false);
  const p = ui.classPrefix;
  const Btn = ui.Button || Button;
  const btnProps = { type: 'button', variant: 'secondary', ...(ui.modalButtonProps || {}) };

  useEffect(() => {
    if (!open || !subjectId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    setBookOpen(false);
    adapter
      .fetchSubjectJournal(subjectId)
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message || 'Lecture impossible');
        setData(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, subjectId, adapter]);

  const subject = data?.user ?? data?.player ?? null;
  const articles = useMemo(() => (Array.isArray(data?.articles) ? data.articles : []), [data]);
  const imports = useMemo(() => (Array.isArray(data?.imports) ? data.imports : []), [data]);
  const importTypes = useMemo(() => [...new Set(imports.map((i) => i.resourceType))], [imports]);
  const timeline = useMemo(
    () =>
      buildJournalTimeline({
        articles,
        imports:
          importFilter === 'all' ? imports : imports.filter((i) => i.resourceType === importFilter),
        kindFilter: importFilter === 'all' ? 'all' : 'all',
        sortOrder: 'recent',
      }).filter((entry) => {
        if (importFilter === 'all') return true;
        if (entry.kind === 'import') return entry.data.resourceType === importFilter;
        return true;
      }),
    [articles, imports, importFilter],
  );
  const subjectLabel = texts.subjectLabel(subject, subjectId);
  const title = ui.words.titleOf(subjectLabel);

  async function handleExport() {
    const embedCards = await resolveExportEmbeds(articles, adapter.resolveEmbeds);
    downloadTextFile(
      texts.fileName(subject, subjectId),
      buildJournalExport({
        title,
        articles,
        imports,
        importTypeMeta: meta.importTypeMeta,
        articleExtraLine,
        embedCards,
      }),
      'text/markdown;charset=utf-8',
    );
  }

  if (bookOpen && data) {
    return (
      <DialogShell
        open={open}
        onClose={onClose}
        overlayClassName={`fm-modal-overlay ${p}-read-modal`}
        dialogClassName={`fm-modal-panel animate-pop ${ui.modalBodyClassName || ''} ${p}-read-modal__body`}
        ariaLabelledBy={`${p}-read-title`}
      >
        <JournalBookView
          articles={articles}
          imports={imports}
          adapter={adapter}
          ui={ui}
          ownerLabel={subjectLabel}
          productLabel={texts.productLabel || undefined}
          yearbook
          onClose={() => setBookOpen(false)}
          importTypeMeta={meta.importTypeMeta}
          articleExtraLine={articleExtraLine}
          ImageComponent={ImageComponent}
          useHtmlImages={useHtmlImages}
        />
      </DialogShell>
    );
  }

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      overlayClassName={`fm-modal-overlay ${p}-read-modal`}
      dialogClassName={`fm-modal-panel animate-pop ${ui.modalBodyClassName || ''} ${p}-read-modal__body`}
      ariaLabelledBy={`${p}-read-title`}
    >
      <header className={ui.modalHeadClassName || ''}>
        <h2 id={`${p}-read-title`}>{title}</h2>
        <Btn {...btnProps} onClick={onClose} aria-label="Fermer">
          ✕
        </Btn>
      </header>
      <div>
        {loading ? <p className={ui.hintClassName || ''}>Chargement…</p> : null}
        {error ? <p className={ui.errorClassName || ''}>{error}</p> : null}
        {!loading && !error && data ? (
          articles.length > 0 || imports.length > 0 ? (
            <div className={`${p}-read-list`}>
              <div className={`${p}-read-summary ${ui.actionsClassName || ''}`.trim()}>
                <p className={ui.hintClassName || ''} style={{ margin: 0 }}>
                  <strong>{articles.length}</strong> article(s) · <strong>{imports.length}</strong>{' '}
                  élément(s) appris
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {importTypes.length > 1 ? (
                    <label className={ui.hintClassName || ''}>
                      Filtrer :{' '}
                      <select
                        value={importFilter}
                        onChange={(e) => setImportFilter(e.target.value)}
                        aria-label="Filtrer les imports par type"
                      >
                        <option value="all">Tous les types</option>
                        {importTypes.map((t) => (
                          <option key={t} value={t}>
                            {meta.importTypeMeta(t).label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  <Btn {...btnProps} onClick={() => setBookOpen(true)}>
                    Imprimer / PDF
                  </Btn>
                  <Btn {...btnProps} onClick={handleExport}>
                    Exporter (.md)
                  </Btn>
                </div>
              </div>
              {timeline.map((entry) =>
                entry.kind === 'article' ? (
                  <ReadArticle
                    key={`a-${entry.data.id}`}
                    article={entry.data}
                    adapter={adapter}
                    ui={ui}
                    articleExtraLine={articleExtraLine}
                    ImageComponent={ImageComponent}
                    useHtmlImages={useHtmlImages}
                  />
                ) : (
                  <ReadImport key={`i-${entry.data.id}`} item={entry.data} meta={meta} ui={ui} />
                ),
              )}
            </div>
          ) : (
            <p className={ui.hintClassName || ''}>{texts.empty}</p>
          )
        ) : null}
      </div>
      <Btn {...btnProps} onClick={onClose}>
        Fermer
      </Btn>
    </DialogShell>
  );
}
