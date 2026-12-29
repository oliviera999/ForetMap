import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { DialogShell } from '../../shared/components/DialogShell.jsx';
import {
  DEFAULT_PUBLIC_SETTINGS,
  isGuestVisitOpen,
  mergePublicSettings,
} from '../../shared/appPublicSettings.js';
import { getBuildBrand } from '../../shared/brand/brandNames.js';
import { qrCodeDataUrl } from '../../shared/qrCodeImage.js';
import { usePublicSettings } from '../../contexts/PublicSettingsContext.jsx';
import { guestVisitUrl, loginPageUrl } from '../../utils/accessLinks.js';
import { getContentText } from '../../utils/content';
import { PrintSheet } from './PrintSheet.jsx';

function AccessSheet({ groupName, appName, entries }) {
  return (
    <>
      <h1>{groupName}</h1>
      <p className="access-sheet__intro">
        {appName ? `${appName} : scannez` : 'Scannez'} le code, ou tapez l’adresse.
      </p>
      <div className="access-sheet__entries">
        {entries.map((entry) => (
          <section key={entry.url} className="access-sheet__entry">
            <h2>{entry.title}</h2>
            <p>{entry.text}</p>
            <img src={entry.qr} alt={`QR code : ${entry.title}`} />
            <p className="access-sheet__url">{entry.url}</p>
          </section>
        ))}
      </div>
    </>
  );
}

/** Entrées de la feuille : la Visite n'y est que si elle est ouverte aux personnes sans compte. */
async function buildEntries(visitOpen) {
  const entries = [
    {
      title: 'Me connecter',
      text: 'Avec mon compte : ma carte, mes tâches, mon carnet.',
      url: loginPageUrl(),
    },
  ];
  if (visitOpen) {
    entries.push({
      title: 'Faire la visite',
      text: 'Sans compte : la carte, ses lieux et leurs êtres vivants.',
      url: guestVisitUrl(),
    });
  }
  return Promise.all(entries.map(async (e) => ({ ...e, qr: await qrCodeDataUrl(e.url) })));
}

/**
 * « Feuille de QR codes » d'un groupe : l'écran de connexion et la Visite sans compte, à
 * imprimer. Le nom du groupe est écrit sur la feuille, jamais dans une adresse ; aucun des deux
 * codes ne connecte qui que ce soit.
 */
export function AccessSheetDialog({ group, onClose }) {
  const settings = usePublicSettings(DEFAULT_PUBLIC_SETTINGS);
  const appName = getContentText(settings, 'auth.title', getBuildBrand().appName);
  const [entries, setEntries] = useState(null);
  const [visitOpen, setVisitOpen] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    // Réglages relus à l'ouverture : la Visite a pu être fermée depuis le chargement de la page.
    api('/api/settings/public')
      .then((d) => mergePublicSettings(settings, d?.settings))
      .catch(() => settings)
      .then(async (current) => {
        const open = isGuestVisitOpen(current);
        const built = await buildEntries(open);
        if (cancelled) return;
        setVisitOpen(open);
        setEntries(built);
      })
      .catch(() => {
        if (!cancelled) setError('Les QR codes n’ont pas pu être préparés. Rouvrez cette fenêtre.');
      });
    return () => {
      cancelled = true;
    };
    // Une seule préparation par ouverture : un rafraîchissement des réglages ne la relance pas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sheet = entries && (
    <AccessSheet groupName={group.name} appName={appName} entries={entries} />
  );

  return (
    <DialogShell
      onClose={onClose}
      ariaLabel={`Feuille de QR codes — ${group.name}`}
      showCloseButton
      dialogClassName="log-modal fade-in group-sheet-dialog"
      dialogStyle={{ maxWidth: 720, width: '92vw' }}
    >
      <h3 style={{ marginTop: 0, paddingRight: 44 }}>Feuille de QR codes</h3>
      {error && (
        <p className="group-sheet-warning" role="alert">
          {error}
        </p>
      )}
      {!entries && !error && <p role="status">Préparation des QR codes…</p>}
      {entries && (
        <>
          {!visitOpen && (
            <p className="group-sheet-hint" role="status">
              La Visite sans compte est fermée dans les réglages : son QR code n’est pas proposé.
            </p>
          )}
          <div className="access-sheet">{sheet}</div>
          <div className="group-sheet-actions">
            <button type="button" className="btn btn-primary" onClick={() => window.print()}>
              Imprimer
            </button>
          </div>
          <PrintSheet testId="access-print-sheet">{sheet}</PrintSheet>
        </>
      )}
    </DialogShell>
  );
}
