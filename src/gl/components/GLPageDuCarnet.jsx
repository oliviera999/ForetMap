import { useEffect, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { isLearnedIn } from '../utils/glLearningFields.js';
import { GLMonteQuandOuvert } from '../utils/lazyAvecReprise.jsx';
import { GLJournalImportButton } from './GLJournalImportButton.jsx';
import { GLPageFeuilleADemande } from './glMorceauxADemande.js';
import { GLTracePassage } from './GLTracePassage.jsx';

/** « Ajouter à mon journal », une fois la page lue (le serveur le contrôle aussi). */
function PageAuJournal({ page, lue }) {
  const [acquise, setAcquise] = useState(false);
  const [dejaAuJournal, setDejaAuJournal] = useState(false);
  const code = page.feuilletCode;
  useEffect(() => {
    if (!lue) return undefined;
    let annule = false;
    const lire = (chemin, poser) =>
      Promise.resolve()
        .then(() => apiGL(chemin))
        .then((res) => {
          if (!annule) poser(res);
        })
        .catch(() => {});
    lire('/api/gl/learning/me', (res) => setAcquise(isLearnedIn(res, 'feuillet', code)));
    lire('/api/gl/player-journal/me/imports/refs', (res) =>
      setDejaAuJournal(
        (res?.refs || []).some(
          (r) => r?.resourceType === 'feuillet' && String(r?.resourceRef) === code,
        ),
      ),
    );
    return () => {
      annule = true;
    };
  }, [code, lue]);
  return (
    <GLJournalImportButton
      resourceType="feuillet"
      resourceRef={code}
      title={page.titre || 'Une page'}
      learned={acquise}
      alreadyImported={dejaAuJournal}
      onImported={() => setDejaAuJournal(true)}
    />
  );
}

/**
 * Une page du carnet, ouverte dans la feuille commune, avec ce que le carnet y ajoute : la trace
 * de passage et « Ajouter à mon journal ». « Mes pages » et la page du soir ouvrent la même.
 *
 * @param {object} p
 * @param {object|null} p.page la page servie par la liste ; `null` : rien d'ouvert
 * @param {boolean} [p.prof] lecture du prof : la page n'est jamais marquée lue
 */
export function GLPageDuCarnet({
  page,
  gameId = null,
  offreGameId = null,
  prof = false,
  onClose,
  onLue,
  onOfferte,
  glossaryLinkItems = [],
  onOpenGlossaryTerm,
}) {
  return (
    <GLMonteQuandOuvert ouvert={!!page}>
      <GLPageFeuilleADemande
        open={!!page}
        feuillet={page}
        gameId={gameId}
        offreGameId={offreGameId}
        onClose={onClose}
        showMarkRead={!prof}
        onMarkRead={() => onLue?.(page)}
        onOfferte={onOfferte}
        glossaryLinkItems={glossaryLinkItems}
        onOpenGlossaryTerm={onOpenGlossaryTerm}
        complement={({ lue }) =>
          page ? (
            <>
              <GLTracePassage type="feuillet" reference={page.feuilletCode} />
              <PageAuJournal key={page.feuilletCode} page={page} lue={lue} />
            </>
          ) : null
        }
      />
    </GLMonteQuandOuvert>
  );
}
