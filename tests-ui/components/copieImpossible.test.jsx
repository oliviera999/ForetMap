import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

// Audit du 20/12/2026, O7 : tous les boutons « Copier » de ForêtMap passent par
// `copyTextToClipboard` et disent quand la copie échoue. Neuf appels directs à
// `navigator.clipboard` échouaient en silence, ou annonçaient « copié » sans avoir rien copié.

const apiMock = vi.fn();
vi.mock('../../src/services/api', async (importOriginal) => ({
  ...(await importOriginal()),
  api: (...args) => apiMock(...args),
}));
vi.mock('../../src/shared/components/MediaLibraryMenu.jsx', () => ({
  MediaLibraryMenu: ({ onPickUrl }) => (
    <button type="button" onClick={() => onPickUrl('/uploads/essai.png')}>
      Copier un média
    </button>
  ),
}));

const { BackupCodesPanel } = await import('../../src/shared/auth/TotpChallenge.jsx');
const { TaskDoneRefusedNotice } =
  await import('../../src/components/tasks/TaskDoneRefusedNotice.jsx');
const { OfflineCenterDialog } =
  await import('../../src/components/offline/OfflineCenterDialog.jsx');
const { MediaLibraryView } = await import('../../src/components/media-library-views.jsx');
const { default: MascotPackToolView } = await import('../../src/components/MascotPackToolView.jsx');
const { default: MascotPackWysiwygEditor } =
  await import('../../src/components/MascotPackWysiwygEditor.jsx');
const { default: MascotPackImagesPanel } =
  await import('../../src/components/mascot/MascotPackImagesPanel.jsx');
const { SessionSharePanel } = await import('../../src/components/pedago/SessionTeacherPanels.jsx');

const PACK = {
  mascotPackVersion: 1,
  id: 'essai',
  label: 'Essai',
  renderer: 'sprite_cut',
  framesBase: '/assets/mascots/essai/frames/',
  stateFrames: { idle: { files: ['idle-0.png'], fps: 4 } },
};
const rien = () => {};

async function cliquer(nom) {
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name: nom })[0]);
  });
}

describe.each([
  ['refusée', { writeText: () => Promise.reject(new Error('refus')) }],
  ['absente (page en http)', undefined],
])('copie %s : l’échec se lit', (_cas, clipboard) => {
  const origine = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
    document.execCommand = vi.fn(() => false);
    apiMock.mockReset();
  });
  afterEach(() => {
    if (origine) Object.defineProperty(navigator, 'clipboard', origine);
    else delete navigator.clipboard;
    delete document.execCommand;
  });

  test('codes de secours', async () => {
    render(<BackupCodesPanel codes={['aaaa-1111']} onContinue={rien} />);
    await cliquer('Copier les codes');
    expect(screen.getByRole('alert')).toHaveTextContent('Copie impossible');
    expect(screen.getByRole('button', { name: 'Copier les codes' })).toBeInTheDocument();
  });

  test('rapport de tâche refusé', async () => {
    const onToast = vi.fn();
    render(
      <TaskDoneRefusedNotice
        items={[{ client_uuid: 'a', task_title: 'Arroser', comment: 'Fait' }]}
        onDismiss={rien}
        onToast={onToast}
      />,
    );
    await cliquer('Copier le commentaire');
    expect(onToast.mock.calls[0][0]).toContain('Copie impossible');
  });

  test('envoi hors ligne refusé', async () => {
    const onToast = vi.fn();
    const entry = {
      kind: 'task_done',
      key: 'k',
      title: 'Arroser',
      detail: 'Trois arrosoirs',
      queued_at: 1,
      refused: true,
      error: '',
      error_code: '',
      dismissible: true,
    };
    render(
      <OfflineCenterDialog onClose={rien} entries={[entry]} onFlushNow={rien} onToast={onToast} />,
    );
    await cliquer('Copier le texte');
    expect(onToast.mock.calls[0][0]).toContain('Copie impossible');
  });

  test('adresse d’un média : elle s’affiche pour être copiée à la main', async () => {
    render(<MediaLibraryView canManage />);
    await cliquer('Copier un média');
    expect(
      screen.getByText(/Copie impossible\. URL du média : \/uploads\/essai\.png/),
    ).toBeTruthy();
  });

  test('outil de pack mascotte : JSON', async () => {
    render(<MascotPackToolView />);
    fireEvent.click(screen.getByRole('tab', { name: 'JSON / export' }));
    await cliquer('Copier JSON');
    expect(screen.getByText(/Copie impossible/)).toHaveAttribute('role', 'status');
  });

  test('éditeur de pack mascotte : forme unifiée', async () => {
    render(<MascotPackWysiwygEditor pack={PACK} onPackChange={rien} hidePreview />);
    await act(async () => {
      fireEvent.click(screen.getByText('Copier', { selector: 'button' }));
    });
    expect(screen.getByText(/Copie impossible/)).toHaveAttribute('role', 'status');
  });

  test('images d’un pack mascotte', async () => {
    render(
      <MascotPackImagesPanel
        packUuid="00000000-0000-4000-8000-000000000001"
        packAssets={[]}
        libAssets={[]}
        globalAssets={[{ id: 'p', source: 'public', filename: 'a.png', url: '/assets/a.png' }]}
        editorPack={{ stateFrames: {} }}
        packVersion={1}
        targetState="idle"
        sourceFilter="site"
        search=""
      />,
    );
    await cliquer('Copier URL');
    expect(screen.getByText(/Copie impossible\. URL : \/assets\/a\.png/)).toBeTruthy();
  });

  test('lien d’une séance', async () => {
    apiMock.mockResolvedValue({ link: 'https://exemple.test/?seance=x', isPublished: true });
    render(<SessionSharePanel session={{ id: 1, title: 'Sol' }} onClose={rien} />);
    await screen.findByText('https://exemple.test/?seance=x');
    await cliquer('Copier le lien');
    expect(screen.getByRole('alert')).toHaveTextContent('Copie impossible');
  });
});

test('aucun appel direct au presse-papiers dans src/components ni src/shared', () => {
  const racine = path.join(process.cwd(), 'src');
  const fautifs = [];
  const parcourir = (dossier) => {
    for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
      const chemin = path.join(dossier, e.name);
      if (e.isDirectory()) parcourir(chemin);
      else if (
        /\.jsx?$/.test(e.name) &&
        e.name !== 'clipboardText.js' &&
        /navigator\??\.clipboard/.test(fs.readFileSync(chemin, 'utf8'))
      ) {
        fautifs.push(path.relative(racine, chemin));
      }
    }
  };
  parcourir(path.join(racine, 'components'));
  parcourir(path.join(racine, 'shared'));
  expect(fautifs).toEqual([]);
});
