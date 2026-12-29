import { useState } from 'react';
import { JournalImportCard } from '../../shared/journal/JournalImportCard.jsx';
import { importTypeMeta, importTargetNav } from '../../utils/fmJournalMeta.js';
import { SpeciesObservationDialog } from '../observations/SpeciesObservationDialog.jsx';
import { FM_JOURNAL_UI } from './journalUi.js';

const META = { importTypeMeta, importTargetNav };

/**
 * Carte d'import du carnet ForetMap : carte partagée, métadonnées et thème du produit. Une
 * observation n'a pas d'écran à elle dans l'application : sa fiche s'ouvre ici.
 */
export function UserJournalImportCard({ onNavigateTab, ...props }) {
  const [observationId, setObservationId] = useState(null);
  const handleOpen = (nav) => {
    if (nav.focusType === 'species_observation') setObservationId(nav.focusRef);
    else onNavigateTab(nav);
  };
  return (
    <>
      <JournalImportCard
        {...props}
        onNavigateTab={onNavigateTab ? handleOpen : null}
        meta={META}
        ui={FM_JOURNAL_UI}
      />
      {observationId ? (
        <SpeciesObservationDialog
          observationId={observationId}
          onClose={() => setObservationId(null)}
        />
      ) : null}
    </>
  );
}
