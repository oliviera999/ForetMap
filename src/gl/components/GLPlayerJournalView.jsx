import { useMemo, useState } from 'react';
import { getBuildBrand } from '../../shared/brand/brandNames.js';
import { playerJournalAdapter } from '../services/playerJournalAdapter.js';
import { useJournalFeed } from '../../shared/journal/useJournalFeed.js';
import { JournalFeedToolbar } from '../../shared/journal/JournalFeedToolbar.jsx';
import { JournalBookView } from '../../shared/journal/JournalBookView.jsx';
import { GLButton } from './ui/GLButton.jsx';
import { GLPlayerJournalArticleCard } from './GLPlayerJournalArticleCard.jsx';
import { GLPlayerJournalImportCard } from './GLPlayerJournalImportCard.jsx';
import { GLJournalImage, useGlJournalHtmlImages } from '../services/glJournalImages.js';
import { GL_JOURNAL_UI } from './journalUi.js';
import { GLHelpPanel } from './GLHelpPanel.jsx';
import { useGlHelpContent } from '../hooks/useGlHelpContent.js';
import { importTypeMeta } from '../utils/glJournalImportMeta.js';

/** Intro de « Mon journal » (DEC-113, mot pour mot). */
const JOURNAL_INTRO =
  "Feuillette ton journal : ce que tu as écrit et ce que tu as lu. Écris ce que tu veux, ou ajoute une page, une espèce ou un mot que tu as lu. Le prof peut le lire pour t'accompagner.";

/** Seconde façon de remplir un journal vide (DEC-118 ; une page : DEC-172, on garde une phrase). */
const JOURNAL_AJOUT =
  "garde une phrase d'une page, ou touche « J'ai lu » sur une fiche d'espèce ou un mot, puis « + Ajouter à mon journal ».";

/**
 * « Mon journal » G&L : lecture-first, édition ciblée, impression livre.
 * `auth` : session en cours ; `displayName` est le pseudo du joueur connecté.
 */
export function GLPlayerJournalView({ gameState, auth = null, onNavigateTab }) {
  const feed = useJournalFeed(playerJournalAdapter);
  const { title: helpTitle, body: helpBody } = useGlHelpContent('tab:my-journal');
  const [bookOpen, setBookOpen] = useState(false);

  const chapterSpells = useMemo(() => {
    const rows = Array.isArray(gameState?.game?.chapter_spells)
      ? gameState.game.chapter_spells
      : [];
    return rows.map((r) => String(r.spell_code || r.spellCode || '').trim()).filter(Boolean);
  }, [gameState?.game?.chapter_spells]);

  if (bookOpen) {
    return (
      <JournalBookView
        articles={feed.articles}
        imports={feed.imports}
        adapter={playerJournalAdapter}
        ui={GL_JOURNAL_UI}
        ownerLabel={String(auth?.displayName || '').trim()}
        productLabel={getBuildBrand().glName}
        yearbook
        onClose={() => setBookOpen(false)}
        importTypeMeta={importTypeMeta}
        ImageComponent={GLJournalImage}
        useHtmlImages={useGlJournalHtmlImages}
      />
    );
  }

  return (
    <section className="gl-panel gl-player-journal fade-in">
      <header className="gl-player-journal__header">
        <div>
          <h2>Mon journal</h2>
          {/* DEC-113 : « carnet » ne désigne que le Carnet de Sélène ; ici, « ton journal ». */}
          <p className="gl-hint gl-player-journal__intro" data-testid="gl-journal-intro">
            {JOURNAL_INTRO}
          </p>
        </div>
      </header>

      <GLHelpPanel helpKey="tab:my-journal" title={helpTitle} body={helpBody} defaultOpen={false} />

      <div className="gl-player-journal__actions gl-inline-actions">
        <GLButton type="button" onClick={feed.createArticle} disabled={feed.creating}>
          {feed.creating ? 'Création…' : '+ Nouvel article'}
        </GLButton>
        {feed.totalCount > 0 ? (
          <GLButton type="button" variant="secondary" onClick={() => setBookOpen(true)}>
            Imprimer mon journal
          </GLButton>
        ) : null}
        {feed.error ? (
          <GLButton type="button" variant="secondary" onClick={feed.reload}>
            Réessayer
          </GLButton>
        ) : null}
      </div>

      {!feed.loading && feed.totalCount > 0 ? (
        <JournalFeedToolbar feed={feed} ui={GL_JOURNAL_UI} />
      ) : null}

      {feed.error ? <p className="gl-error">{feed.error}</p> : null}

      {feed.loading ? (
        <p className="gl-hint">Chargement de ton journal…</p>
      ) : feed.totalCount === 0 ? (
        <div className="gl-player-journal__empty">
          <p className="gl-hint">Ton journal est encore vide. Deux façons de le remplir :</p>
          <ul className="gl-hint">
            <li>
              <strong>Écris un article</strong> — clique sur « + Nouvel article » (texte, images, ou
              les deux).
            </li>
            <li>
              <strong>Ajoute ce que tu as lu</strong> — {JOURNAL_AJOUT}
            </li>
          </ul>
        </div>
      ) : feed.timeline.length === 0 ? (
        <p className="gl-hint gl-player-journal__empty">
          Aucune entrée ne correspond à ta recherche ou à ce filtre.
        </p>
      ) : (
        <div className="gl-player-journal__articles">
          {feed.timeline.map((entry) =>
            entry.kind === 'article' ? (
              <GLPlayerJournalArticleCard
                key={`a-${entry.data.id}`}
                article={entry.data}
                limits={feed.limits}
                chapterSpells={chapterSpells}
                editing={String(feed.editingId) === String(entry.data.id)}
                onStartEdit={(id) => feed.setEditingId(id)}
                onStopEdit={() => feed.setEditingId(null)}
                onArticleChange={feed.applyArticle}
                onDelete={feed.deleteArticle}
                onTogglePin={feed.pinArticle}
              />
            ) : (
              <GLPlayerJournalImportCard
                key={`i-${entry.data.id}`}
                item={entry.data}
                onNavigateTab={onNavigateTab}
                onDelete={feed.deleteImport}
                onTogglePin={feed.pinImport}
              />
            ),
          )}
        </div>
      )}
    </section>
  );
}
