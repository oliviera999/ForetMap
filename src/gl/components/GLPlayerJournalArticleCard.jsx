import { useMemo } from 'react';
import { GLPlayerJournalEmbedPicker } from './GLPlayerJournalEmbedPicker.jsx';
import { JournalArticleEditCard } from '../../shared/journal/JournalArticleEditCard.jsx';
import { JournalArticleReadCard } from '../../shared/journal/JournalArticleReadCard.jsx';
import { GLJournalImage, useGlJournalHtmlImages } from '../services/glJournalImages.js';
import { GL_JOURNAL_UI } from './journalUi.js';

const NO_SPELLS = [];

/**
 * Article du journal G&L : lecture par défaut, édition sur demande
 * (`src/shared/journal/JournalArticleReadCard` et `JournalArticleEditCard`).
 * Champs propres — sorts du chapitre pour l’insertion, et le monde, affiché mais jamais demandé.
 * Un brouillon écrit sans réseau (`article.local`) le dit, et ne s'épingle qu'une fois envoyé.
 *
 * @param {import('../../shared/journal/journalAdapter.js').JournalAdapter} props.adapter
 *   adaptateur du fil (`GLPlayerJournalView`), qui tolère l'absence de réseau
 */
export function GLPlayerJournalArticleCard({
  chapterSpells = NO_SPELLS,
  editing = false,
  onStartEdit = null,
  ...cardProps
}) {
  const embedPickerProps = useMemo(() => ({ chapterSpells }), [chapterSpells]);
  if (editing) {
    return (
      <JournalArticleEditCard
        {...cardProps}
        ui={GL_JOURNAL_UI}
        showPlace
        EmbedPicker={GLPlayerJournalEmbedPicker}
        embedPickerProps={embedPickerProps}
        ImageComponent={GLJournalImage}
        useHtmlImages={useGlJournalHtmlImages}
      />
    );
  }
  return (
    <JournalArticleReadCard
      article={cardProps.article}
      adapter={cardProps.adapter}
      ui={GL_JOURNAL_UI}
      onEdit={onStartEdit}
      onDelete={cardProps.onDelete}
      onTogglePin={cardProps.onTogglePin}
      ImageComponent={GLJournalImage}
      useHtmlImages={useGlJournalHtmlImages}
    />
  );
}
