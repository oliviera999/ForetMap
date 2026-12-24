import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

/**
 * O9 (audit « shared » du 20/12/2026) — les écrans d'administration G&L qui empilent plusieurs
 * blocs les montrent en sections repliables, dont l'état est mémorisé sur l'appareil.
 */

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: (...args) => apiGLMock(...args) }));
vi.mock('../../src/gl/utils/downloadGlFile.js', () => ({ downloadGlFile: vi.fn() }));

import { GLUsersAdminView } from '../../src/gl/components/GLUsersAdminView.jsx';
import { GLLearningLinksPanel } from '../../src/gl/components/admin/GLLearningLinksPanel.jsx';
import { GLLearningLocksPanel } from '../../src/gl/components/admin/GLLearningLocksPanel.jsx';
import { GLChaptersImportExportPanel } from '../../src/gl/components/admin/GLChaptersImportExportPanel.jsx';
import { GLTenirCataloguesCard } from '../../src/gl/components/admin/GLTenirCataloguesCard.jsx';
import { GLQcmCatalogPanel } from '../../src/gl/components/admin/GLQcmCatalogPanel.jsx';

const ADMIN = { userType: 'gl_admin', roleSlug: 'gl_admin', userId: 1 };

/** Section qui porte ce titre ; le titre reste un vrai titre (`<h3>`). */
function section(titre) {
  const trouve = screen.getByRole('heading', { name: titre, level: 3 }).closest('details');
  expect(trouve, `« ${titre} » n’est pas une section repliable`).not.toBeNull();
  return trouve;
}

/** jsdom ne simule pas le clic natif sur `<summary>` : on pose l'état puis l'évènement. */
function basculer(details, ouvert) {
  details.open = ouvert;
  fireEvent(details, new Event('toggle'));
}

beforeEach(() => {
  window.localStorage.clear();
  apiGLMock.mockReset();
  apiGLMock.mockImplementation(async (url) => {
    if (url === '/api/gl/admin/classes' || String(url).startsWith('/api/gl/admin/players'))
      return [];
    return {};
  });
});

describe('gestion des utilisateurs', () => {
  const TITRES = [
    'Classes',
    'Joueurs',
    'Import joueurs (CSV / XLSX)',
    'Export joueurs',
    'Comptes maître du jeu',
  ];

  test('cinq sections, ouvertes la première fois', async () => {
    render(<GLUsersAdminView auth={ADMIN} />);
    await waitFor(() => expect(apiGLMock).toHaveBeenCalled());
    for (const titre of TITRES) expect(section(titre).open, titre).toBe(true);
  });

  test('une section repliée le reste à la visite suivante, les autres ne bougent pas', async () => {
    const { unmount } = render(<GLUsersAdminView auth={ADMIN} />);
    basculer(section('Classes'), false);
    unmount();
    render(<GLUsersAdminView auth={ADMIN} />);
    expect(section('Classes').open).toBe(false);
    expect(section('Joueurs').open).toBe(true);
    await waitFor(() => expect(apiGLMock).toHaveBeenCalled());
  });
});

test.each([
  ['Conditionnement par QCM', GLLearningLinksPanel, true],
  ['Lecteurs bloqués par le conditionnement', GLLearningLocksPanel, true],
  ['Import / export chapitres (XLSX)', GLChaptersImportExportPanel, false],
  [
    'Catalogues Tenir à deux (zones, questions, péripéties, Olu, parures…)',
    GLTenirCataloguesCard,
    false,
  ],
])('%s : section à état mémorisé', async (titre, Panneau, ouverteAuDepart) => {
  const { unmount } = render(<Panneau />);
  expect(section(titre).open).toBe(ouverteAuDepart);
  basculer(section(titre), !ouverteAuDepart);
  unmount();
  render(<Panneau />);
  expect(section(titre).open).toBe(!ouverteAuDepart);
});

describe('catalogue de questions', () => {
  const props = {
    title: 'Import QCM biomes (XLSX)',
    scopeQueryKey: 'biomeSlug',
    scopeLabel: 'Biome slug',
    listMeta: () => '',
    adminBasePath: '/api/gl/admin/qcm',
    questionsListPath: '/api/gl/admin/qcm/questions',
    qcmSet: 'biome',
  };

  test('repliée, elle s’ouvre de force pendant une recherche, sans oublier l’état choisi', async () => {
    render(<GLQcmCatalogPanel {...props} showQuestionList />);
    const details = section('Import QCM biomes (XLSX)');
    expect(details.open).toBe(true);
    basculer(details, false);
    const recherche = screen.getByPlaceholderText('trame…');
    fireEvent.change(recherche, { target: { value: 'marais' } });
    expect(details.open).toBe(true);
    expect(window.localStorage.getItem('foretmap.adminSection.gl-qcm-biome')).toBe('0');
    fireEvent.change(recherche, { target: { value: '' } });
    expect(details.open).toBe(false);
  });

  test('QCM biomes et QCM lore ont chacun leur état', () => {
    const { unmount } = render(<GLQcmCatalogPanel {...props} />);
    basculer(section(props.title), false);
    unmount();
    render(<GLQcmCatalogPanel {...props} qcmSet="lore" />);
    expect(section(props.title).open).toBe(true);
  });
});

test('la feuille des sections arrive avec l’administration, pas à la connexion du jeu', () => {
  const lire = (f) => fs.readFileSync(path.resolve(process.cwd(), f), 'utf8');
  expect(lire('src/gl/styles/gl-admin.css')).toContain('shared/styles/disclosure.css');
  expect(lire('src/index.css')).toContain('shared/styles/disclosure.css');
  for (const f of ['src/gl/main.jsx', 'src/shared/styles/shared-controls.css']) {
    expect(lire(f), f).not.toMatch(/disclosure\.css|plant-more|admin-section/);
  }
});
