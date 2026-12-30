import { useCallback, useMemo, useState } from 'react';
import { AccountDeletedError } from '../../services/api';
import { useAuthedHtmlImages } from '../../hooks/useAuthedHtmlImages.js';
import { AuthedImage } from '../AuthedImage.jsx';
import { UserJournalEmbedPicker } from './UserJournalEmbedPicker.jsx';
import { JournalArticleEditCard } from '../../shared/journal/JournalArticleEditCard.jsx';
import { JournalArticleReadCard } from '../../shared/journal/JournalArticleReadCard.jsx';
import { FM_JOURNAL_UI } from './journalUi.js';

const EMBED_OPTIONS = { variant: 'fm' };

/**
 * Article du carnet ForetMap : lecture par défaut, édition sur demande
 * (`src/shared/journal/JournalArticleReadCard` et `JournalArticleEditCard`).
 * Champ propre au produit — la zone. Un brouillon écrit sans réseau (`article.local`) le dit,
 * et n'est pas épinglable tant qu'il n'est pas envoyé.
 *
 * @param {import('../../shared/journal/journalAdapter.js').JournalAdapter} props.adapter
 *   adaptateur du fil (`UserJournalView`), qui tolère l'absence de réseau
 */
export function UserJournalArticleCard({
  article,
  zones = [],
  editing = false,
  onStartEdit = null,
  onForceLogout,
  ...cardProps
}) {
  if (editing) {
    return (
      <UserJournalArticleEditor
        {...cardProps}
        article={article}
        zones={zones}
        onForceLogout={onForceLogout}
      />
    );
  }
  return (
    <JournalArticleReadCard
      article={article}
      adapter={cardProps.adapter}
      ui={FM_JOURNAL_UI}
      onEdit={onStartEdit}
      onDelete={cardProps.onDelete}
      onTogglePin={cardProps.onTogglePin}
      ImageComponent={AuthedImage}
      useHtmlImages={useAuthedHtmlImages}
    />
  );
}

/** Édition : la carte commune, plus la zone choisie et la déconnexion d'un compte supprimé. */
function UserJournalArticleEditor({ article, zones, onForceLogout, ...cardProps }) {
  const [zoneId, setZoneId] = useState(article.zoneId || '');
  const extraValue = useMemo(() => ({ zoneId: zoneId || null }), [zoneId]);
  // Pas de reprise de la zone renvoyée par le serveur : elle est celle envoyée, et la reprendre
  // annulait un changement de zone fait pendant l'enregistrement.
  const onApiError = useCallback(
    (err) => {
      if (err instanceof AccountDeletedError) onForceLogout?.();
    },
    [onForceLogout],
  );

  return (
    <JournalArticleEditCard
      {...cardProps}
      article={article}
      ui={FM_JOURNAL_UI}
      extraValue={extraValue}
      embedOptions={EMBED_OPTIONS}
      onApiError={onApiError}
      EmbedPicker={UserJournalEmbedPicker}
      ImageComponent={AuthedImage}
      useHtmlImages={useAuthedHtmlImages}
    >
      {zones.length > 0 ? (
        <label className="fm-journal-field">
          Zone (optionnel)
          <select value={zoneId || ''} onChange={(e) => setZoneId(e.target.value)}>
            <option value="">— Aucune —</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name || z.id}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </JournalArticleEditCard>
  );
}
