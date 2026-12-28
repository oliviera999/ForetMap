import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ZoneInfoModal } from '../../../src/components/map/ZoneInfoModal.jsx';

const apiMock = vi.fn();
let token = 'jwt';
vi.mock('../../../src/services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    api: (...args) => apiMock(...args),
    getAuthToken: () => token,
  };
});

vi.mock('../../../src/components/context-comments', () => ({
  ContextComments: ({ title, defaultOpen }) => (
    <div data-testid="context-comments" data-open={defaultOpen ? 'true' : 'false'}>
      {title}
    </div>
  ),
}));

vi.mock('../../../src/shared/platform/useDialogA11y', () => ({
  useDialogA11y: () => ({ current: null }),
}));

vi.mock('../../../src/shared/platform/useOverlayHistoryBack', () => ({
  useOverlayHistoryBack: () => {},
}));

vi.mock('../../../src/hooks/useAudienceGroupOptions', () => ({
  useAudienceGroupOptions: () => [],
}));

vi.mock('../../../src/shared/components/AppDialogsProvider.jsx', () => ({
  useAppDialogs: () => ({ confirm: vi.fn(async () => true) }),
}));

vi.mock('../../../src/components/map/useVisitMediaBlocks.js', () => ({
  useVisitMediaBlocks: () => ({
    visitEditorialBlocks: [],
    visitMediaOptions: [],
    photoOptions: [],
    imageBlocks: [],
    addImageBlock: vi.fn(),
    updateImageBlock: vi.fn(),
    removeImageBlock: vi.fn(),
    attachPhotoToVisit: vi.fn(),
  }),
}));

vi.mock('../../../src/components/map/useLocationModalData.js', () => ({
  useLocationModalData: () => ({
    linkedTasks: [],
    studentAssignableTasks: [],
    assignableTasks: [],
    linkedTutorialsDirect: [],
    linkedTutorialsAll: [],
    tutorialsOnlyViaTasks: [],
    linkedTutorialsVisible: [],
    assignableTutorials: [],
    livingNames: [],
    livingBeingsOnlyOnTasks: [],
    visitAsideTutorials: [],
    visitAsideSpecies: [],
    visitAsideShortDesc: '',
    showVisitAsideBlock: false,
    showTasksTab: false,
    showTutorialsTab: false,
  }),
}));

const ZONE = {
  id: 'z-emoji-1',
  name: 'Bassins Est',
  emoji: '💧',
  color: '#4a7c59',
  description: '',
  living_beings: [],
  living_beings_list: [],
  category_ids: [],
  categories: [],
  hidden_surfaces: [],
  search_aliases: '',
  visible_role_slugs: [],
  visible_group_ids: [],
  links: [],
  notes: [],
};

function renderModal(props = {}) {
  return render(
    <ZoneInfoModal
      zone={ZONE}
      plants={[]}
      tasks={[]}
      tutorials={[]}
      isTeacher
      student={null}
      markerEmojis={['🌱']}
      emojiParsingList={['🌱']}
      onClose={vi.fn()}
      onUpdate={vi.fn()}
      {...props}
    />,
  );
}

const ADD = 'Ajouter « Bassins Est » à mon carnet';

describe('ZoneInfoModal — ajouter la zone à son carnet', () => {
  beforeEach(() => {
    token = 'jwt';
    apiMock.mockReset();
    apiMock.mockRejectedValue(new Error('pas de réseau en test'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('le bouton envoie la zone, sans rien demander d’avoir « appris »', async () => {
    renderModal({ isTeacher: false });
    apiMock.mockImplementation(async (url) =>
      url === '/api/user-journal/me/imports' ? { import: { id: 1 } } : {},
    );
    fireEvent.click(screen.getByRole('button', { name: ADD }));
    expect(await screen.findByText('✓ Dans mon carnet')).toBeInTheDocument();
    expect(apiMock).toHaveBeenCalledWith(
      '/api/user-journal/me/imports',
      'POST',
      expect.objectContaining({ resourceType: 'zone', resourceRef: 'z-emoji-1' }),
    );
  });

  test('sans session : pas de bouton', () => {
    token = '';
    renderModal({ isTeacher: false });
    expect(screen.queryByRole('button', { name: ADD })).not.toBeInTheDocument();
  });
});
