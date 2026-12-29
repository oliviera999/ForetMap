import { useEffect, useState } from 'react';
import { DialogShell } from '../../../shared/components/DialogShell.jsx';
import { useAppDialogs } from '../../../shared/components/AppDialogsProvider.jsx';
import { apiGL } from '../../services/apiGL.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLField } from '../ui/GLField.jsx';
import { GLInput } from '../ui/GLInput.jsx';
import { GLTextarea } from '../ui/GLTextarea.jsx';
import { GLAlbumOluPages, useAlbumOlu } from '../GLAlbumOlu.jsx';

/** Longueurs acceptées par le serveur (`lib/glAlbumOlu.js`). */
const TEXTE_MAX = 280;
const SIGNATURE_MAX = 60;
const DERNIERE_PAGE = 5;

/**
 * « L'album d'Olu », côté prof (`DEC-198`, `DEC-199`) : le bloc que lisent les élèves dans « Mon
 * sac », pour la classe d'une partie, en **grand texte**. La page du monde de cette partie est
 * montrée d'abord, dépliée. Une page fermée n'est pas annoncée : l'écran peut être projeté.
 *
 * Une fois la dernière page ouverte, le prof y colle ce que la classe montre à Olu
 * (`POST /api/gl/olu/album/derniere-page`) ; le serveur rejoue les droits et les conditions.
 */
export function GLAlbumOluProf({ gameId, onClose }) {
  const { album, loading, error, failed, reload } = useAlbumOlu({ gameId });
  const [collee, setCollee] = useState(false);

  const pages = Array.isArray(album?.pages) ? album.pages : [];
  const plateau = album?.partie?.plateau ?? null;
  const pageDuMonde = pages.find((p) => p.plateau != null && p.plateau === plateau);
  const derniere = pages.find((p) => p.page === DERNIERE_PAGE) || null;

  return (
    <DialogShell
      open
      onClose={onClose}
      dialogClassName="log-modal fade-in gl-album-olu-prof"
      ariaLabel="L'album d'Olu"
      showCloseButton
      closeButtonClassName="gl-copiste-prof__fermer"
      closeButtonLabel="Fermer"
    >
      <h3 className="gl-album-olu-prof__titre">L&apos;album d&apos;Olu</h3>
      {failed ? (
        <p className="gl-error" role="alert">
          {error || 'L’album d’Olu ne s’ouvre pas pour l’instant.'}
        </p>
      ) : null}
      {loading && !album ? <p className="gl-hint">Ouverture de l’album…</p> : null}
      {album && !pages.length ? <p>Les pages arrivent au camp de chaque monde.</p> : null}
      <GLAlbumOluPages
        pages={pages}
        grandTexte
        niveau={4}
        enTete={collee ? DERNIERE_PAGE : (pageDuMonde?.page ?? null)}
      />
      {derniere && album.dernierePageGameId ? (
        <DernierePageForm
          gameId={album.dernierePageGameId}
          page={derniere}
          onCollee={async (remplie) => {
            await reload();
            setCollee(remplie);
          }}
        />
      ) : null}
    </DialogShell>
  );
}

/** Ce que la classe montre à Olu, et sa signature. Un texte vide efface la page. */
function DernierePageForm({ gameId, page, onCollee }) {
  const { confirm } = useAppDialogs();
  const enPlace = page.classe || '';
  const signatureEnPlace = page.signature || '';
  const [texte, setTexte] = useState(enPlace);
  const [signature, setSignature] = useState(signatureEnPlace);
  const [busy, setBusy] = useState(false);
  const [echec, setEchec] = useState('');

  // Relue après un collage (ou un effacement) : les champs montrent ce qui est dans l'album.
  useEffect(() => {
    setTexte(enPlace);
    setSignature(signatureEnPlace);
  }, [enPlace, signatureEnPlace]);

  const efface = !texte.trim();
  const incomplet = efface ? !enPlace : !signature.trim();

  async function coller(e) {
    e.preventDefault();
    if (busy || incomplet) return;
    if (efface) {
      const ok = await confirm({
        message: 'Effacer la dernière page de l’album ?',
        confirmLabel: 'Effacer',
      });
      if (!ok) return;
    }
    setBusy(true);
    setEchec('');
    try {
      await apiGL('/api/gl/olu/album/derniere-page', 'POST', { gameId, texte, signature });
      await onCollee(!efface);
    } catch (err) {
      setEchec(err?.message || 'La page ne se colle pas pour l’instant.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="gl-album-olu-prof__form" onSubmit={coller}>
      <GLField label="Ce que la classe montre à Olu">
        <GLTextarea
          rows={3}
          maxLength={TEXTE_MAX}
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
        />
      </GLField>
      <GLField label="Signé (la classe, jamais le nom d'un élève)">
        <GLInput
          type="text"
          maxLength={SIGNATURE_MAX}
          autoComplete="off"
          value={signature}
          onChange={(e) => setSignature(e.target.value)}
        />
      </GLField>
      {echec ? (
        <p className="gl-error" role="alert">
          {echec}
        </p>
      ) : null}
      <GLButton type="submit" disabled={busy || incomplet}>
        Coller dans l&apos;album
      </GLButton>
    </form>
  );
}
