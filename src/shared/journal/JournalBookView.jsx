import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../ui/Button.jsx';
import { renderMarkdownToSafeHtml } from '../platform/markdown.js';
import { formatDateTime } from '../utils/formatDateTime.js';
import { buildJournalTimeline } from './journalFeed.js';
import { filterRowsByLocalPeriod } from './journalPeriod.js';
import { useJournalEmbedTitles } from './useJournalEmbedTitles.js';
import { getBrandOrgName } from '../brand/brandNames.js';
import { useHtmlAsIs, assetsNotInBody } from './journalImages.js';
import { hasPendingJournalImages, waitForJournalImages } from './journalPrint.js';

/** Options du livre : cibles tactiles de 44 px. */
const OPTION_STYLE = { display: 'flex', alignItems: 'center', gap: 6, minHeight: 44 };
const DATE_STYLE = { minHeight: 44 };

function BookArticlePage({
  article,
  adapter,
  ui,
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
  const displayHtml = useHtmlImages(hydratedHtml);
  const Img = ImageComponent;
  const p = ui.classPrefix;
  const extra = ui.placeLine(article);
  const assets = assetsNotInBody(article.assets, article.bodyMarkdown);
  const title = String(article.title || '').trim() || 'Article sans titre';
  return (
    <section className={`${p}-book__page`} id={`journal-book-a-${article.id}`}>
      <h2>{title}</h2>
      <p className={ui.hintClassName || ''}>
        {article.createdAt ? formatDateTime(article.createdAt) : null}
        {extra ? <> · {extra}</> : null}
      </p>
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
              alt={`Illustration ${index + 1} de l’article « ${title} »`}
              decoding="async"
              className={`${p}__asset-thumb`}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}

/**
 * Vue « livre » imprimable du carnet : couverture, sommaire, pages articles, annexes
 * (éléments ajoutés), colophon. Impression via window.print() (@media print), une fois les images là.
 *
 * @param {object} props
 * @param {object[]} props.articles
 * @param {object[]} props.imports
 * @param {import('./journalAdapter.js').JournalAdapter} props.adapter
 * @param {object} props.ui habillage produit ; ses mots (`ui.words`) nomment le livre, et
 *   `ui.placeLine` dit le lieu d'un article
 * @param {string} props.ownerLabel
 * @param {string} [props.productLabel] défaut : `ui.words.name`
 * @param {string} [props.orgName] Établissement mentionné au colophon ; marque du build par défaut.
 * @param {boolean} [props.yearbook=false] options livre de l’année (période + épinglés)
 * @param {() => void} [props.onClose]
 * @param {(type: string) => { label: string, icon?: string }} props.importTypeMeta
 * @param {import('react').ElementType} [props.ImageComponent] composant des illustrations
 * @param {(html: string) => string} [props.useHtmlImages] réécriture des `<img>` du Markdown
 */
export function JournalBookView({
  articles = [],
  imports = [],
  adapter,
  ui,
  ownerLabel,
  productLabel = ui.words.name,
  orgName = getBrandOrgName(),
  yearbook = false,
  onClose = null,
  importTypeMeta,
  ImageComponent = 'img',
  useHtmlImages = useHtmlAsIs,
}) {
  const p = ui.classPrefix;
  const Btn = ui.Button || Button;
  const btnProps = { type: 'button', variant: 'secondary', ...(ui.modalButtonProps || {}) };
  const primaryProps = { type: 'button', variant: 'primary', ...(ui.primaryButtonProps || {}) };

  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [preface, setPreface] = useState('');
  const [preparing, setPreparing] = useState(false);
  const bookRef = useRef(null);

  const filteredArticles = useMemo(() => {
    let rows = Array.isArray(articles) ? [...articles] : [];
    if (pinnedOnly) rows = rows.filter((a) => a.pinned);
    return filterRowsByLocalPeriod(rows, periodStart, periodEnd);
  }, [articles, pinnedOnly, periodStart, periodEnd]);

  const filteredImports = useMemo(() => {
    let rows = Array.isArray(imports) ? [...imports] : [];
    if (pinnedOnly) rows = rows.filter((i) => i.pinned);
    return filterRowsByLocalPeriod(rows, periodStart, periodEnd);
  }, [imports, pinnedOnly, periodStart, periodEnd]);

  const tocArticles = useMemo(
    () =>
      buildJournalTimeline({
        articles: filteredArticles,
        imports: [],
        sortOrder: 'oldest',
      }).map((e) => e.data),
    [filteredArticles],
  );

  const importsByType = useMemo(() => {
    const map = new Map();
    for (const item of filteredImports) {
      const type = item.resourceType || 'other';
      if (!map.has(type)) map.set(type, []);
      map.get(type).push(item);
    }
    return [...map.entries()];
  }, [filteredImports]);

  const schoolYear = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    return m >= 8 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
  }, []);

  useEffect(() => {
    document.body.classList.add('journal-book-open');
    return () => document.body.classList.remove('journal-book-open');
  }, []);

  async function handlePrint() {
    const book = bookRef.current;
    if (hasPendingJournalImages(book)) {
      setPreparing(true);
      await waitForJournalImages(book);
      if (!book.isConnected) return; // livre refermé pendant l'attente
      setPreparing(false);
    }
    window.print();
  }

  return (
    <div ref={bookRef} className={`${p}-book fm-journal-book`} data-testid="journal-book">
      <div className={`${p}-book__toolbar fm-journal-book__toolbar fm-journal-book__no-print`}>
        {onClose ? (
          <Btn {...btnProps} onClick={onClose}>
            {ui.words.back}
          </Btn>
        ) : null}
        <Btn
          {...primaryProps}
          onClick={handlePrint}
          loading={preparing}
          loadingLabel="Préparation des images…"
        >
          Imprimer / PDF
        </Btn>
      </div>

      {yearbook ? (
        <div
          className={`${p}-book__options fm-journal-book__no-print`}
          style={{ display: 'grid', gap: 8, marginBottom: 16 }}
        >
          <label className={ui.hintClassName || ''} style={OPTION_STYLE}>
            <input
              type="checkbox"
              checked={pinnedOnly}
              onChange={(e) => setPinnedOnly(e.target.checked)}
            />{' '}
            Articles et découvertes épinglés seulement
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <label className={ui.hintClassName || ''} style={OPTION_STYLE}>
              Du{' '}
              <input
                type="date"
                style={DATE_STYLE}
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
              />
            </label>
            <label className={ui.hintClassName || ''} style={OPTION_STYLE}>
              au{' '}
              <input
                type="date"
                style={DATE_STYLE}
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
              />
            </label>
          </div>
          <label className={ui.hintClassName || ''}>
            Préface (optionnel)
            <textarea
              rows={3}
              value={preface}
              onChange={(e) => setPreface(e.target.value)}
              style={{ display: 'block', width: '100%', marginTop: 4 }}
              maxLength={2000}
            />
          </label>
        </div>
      ) : null}

      <header className={`${p}-book__cover fm-journal-book__cover`}>
        <p className={ui.hintClassName || ''}>{productLabel}</p>
        <h1>{ui.words.titleOf(ownerLabel)}</h1>
        <p>Année scolaire {schoolYear}</p>
        {preface.trim() ? (
          <p
            style={{ marginTop: 24, fontStyle: 'italic', maxWidth: '36rem', marginInline: 'auto' }}
          >
            {preface.trim()}
          </p>
        ) : null}
      </header>

      <nav className={`${p}-book__toc fm-journal-book__toc`} aria-label="Sommaire">
        <h2>Sommaire</h2>
        {tocArticles.length === 0 ? (
          <p className={ui.hintClassName || ''}>Aucun article dans cette sélection.</p>
        ) : (
          <ol>
            {tocArticles.map((a) => (
              <li key={a.id}>
                <a href={`#journal-book-a-${a.id}`}>
                  {String(a.title || '').trim() || 'Article sans titre'}
                </a>
              </li>
            ))}
          </ol>
        )}
      </nav>

      {tocArticles.map((article) => (
        <BookArticlePage
          key={article.id}
          article={article}
          adapter={adapter}
          ui={ui}
          ImageComponent={ImageComponent}
          useHtmlImages={useHtmlImages}
        />
      ))}

      <section className={`${p}-book__annex fm-journal-book__annex`}>
        <h2>Annexes — Mes découvertes</h2>
        {importsByType.length === 0 ? (
          <p className={ui.hintClassName || ''}>Aucun élément ajouté dans cette sélection.</p>
        ) : (
          importsByType.map(([type, items]) => {
            const meta = importTypeMeta(type);
            return (
              <div key={type}>
                <h3>
                  {meta.icon ? <span aria-hidden="true">{meta.icon} </span> : null}
                  {meta.label}
                </h3>
                <ul className="fm-journal-book__annex-list">
                  {items.map((item) => (
                    <li key={item.id}>
                      <strong>{item.title || item.resourceRef}</strong>
                      {item.createdAt ? (
                        <span className={ui.hintClassName || ''}>
                          {' '}
                          — {formatDateTime(item.createdAt)}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </section>

      <footer className={`${p}-book__colophon fm-journal-book__colophon`}>
        <p className={ui.hintClassName || ''}>
          {[productLabel, orgName, ui.words.personal].filter(Boolean).join(' · ')} ·{' '}
          {formatDateTime(new Date().toISOString())}
        </p>
      </footer>
    </div>
  );
}
