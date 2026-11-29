import { useState } from 'react';
import { DialogShell } from '../../../shared/components/DialogShell.jsx';
import { useAppDialogs } from '../../../shared/components/AppDialogsProvider.jsx';
import { apiGL } from '../../services/apiGL.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLCopisteMarges, useCopisteMarges } from '../GLCopisteMarges.jsx';

/**
 * « Marges du copiste », côté prof (lot contenu-6) : le bloc que lisent les élèves dans « Mon
 * sac », pour la classe d'une partie, en **grand texte** (le prof le montre au vidéoprojecteur,
 * ou le lit). C'est le seul écran qui ouvre quelque chose :
 *
 * - « Ouvrir l'enveloppe « baobab » » (dune, feuille, flocon selon le monde), une fois la partie
 *   terminée : le reste des notes du monde et l'enveloppe reparaissent ;
 * - « Ouvrir le double fond », sur la partie du quatrième monde, une fois son enveloppe ouverte :
 *   les notes de juin reparaissent et la liasse de fin de Sélène est remise.
 *
 * Chaque geste demande une confirmation : les élèves le verront aussi sur leur compte. Les notes
 * éteintes restent des lignes pointillées, comme chez les élèves : l'écran peut être projeté.
 * Le serveur rejoue les droits et les conditions (`POST /api/gl/copiste/ouvrir`).
 */
export function GLCopisteMargesProf({ gameId, onClose }) {
  const { confirm } = useAppDialogs();
  const { marges, loading, error, failed, reload } = useCopisteMarges({ gameId });
  const [busy, setBusy] = useState(false);
  const [echec, setEchec] = useState('');

  const partie = marges?.partie || null;
  const enveloppeAOuvrir = !!partie?.tenir && partie.terminee && !partie.enveloppeOuverte;
  const doubleFondAOuvrir =
    !!partie?.tenir && partie.dernierMonde && partie.enveloppeOuverte && !partie.doubleFondOuvert;
  const libelleEnveloppe = `Ouvrir l'enveloppe « ${partie?.dessin || ''} »`;

  async function ouvrir(quoi, message) {
    const ok = await confirm({ message, confirmLabel: 'Ouvrir' });
    if (!ok) return;
    setBusy(true);
    setEchec('');
    try {
      await apiGL('/api/gl/copiste/ouvrir', 'POST', { gameId, quoi });
      await reload();
    } catch (err) {
      setEchec(err?.message || 'Ouverture impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogShell
      open
      onClose={onClose}
      dialogClassName="log-modal fade-in gl-copiste-prof"
      ariaLabel="Les marges du copiste"
      showCloseButton
      closeButtonClassName="gl-copiste-prof__fermer"
      closeButtonLabel="Fermer"
    >
      <div className="gl-copiste-prof__actions" data-testid="gl-copiste-prof">
        {enveloppeAOuvrir ? (
          <GLButton
            type="button"
            disabled={busy}
            onClick={() =>
              ouvrir(
                'enveloppe',
                `${libelleEnveloppe} ? Les élèves la verront aussi sur leur compte.`,
              )
            }
          >
            {libelleEnveloppe}
          </GLButton>
        ) : null}
        {doubleFondAOuvrir ? (
          <GLButton
            type="button"
            disabled={busy}
            onClick={() =>
              ouvrir(
                'double_fond',
                'Ouvrir le double fond ? Les élèves le verront aussi sur leur compte.',
              )
            }
          >
            Ouvrir le double fond
          </GLButton>
        ) : null}
      </div>
      {echec ? (
        <p className="gl-error" role="alert">
          {echec}
        </p>
      ) : null}
      {failed ? (
        <p className="gl-error" role="alert">
          {error || 'Les marges du copiste ne s’ouvrent pas pour l’instant.'}
        </p>
      ) : null}
      {loading && !marges ? <p className="gl-hint">Ouverture des marges…</p> : null}
      <GLCopisteMarges marges={marges} grandTexte montrerVide />
    </DialogShell>
  );
}
