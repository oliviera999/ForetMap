// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const apiMock = vi.fn();
let permissions = ['plants.manage'];
vi.mock('../../../src/services/api.js', () => ({
  api: (...args) => apiMock(...args),
  getAuthClaims: () => ({ displayName: 'Mme Martin', permissions }),
}));

const { ProjectionPage } = await import('../../../src/components/pedago/ProjectionPage.jsx');
const { quizProjectionHref, readProjection, sessionProjectionHref } =
  await import('../../../src/utils/projectionLink.js');

const SEANCE = {
  slug: 'qui-mange-qui',
  title: 'Qui mange qui',
  level: 'college',
  steps: [
    { title: 'Observer', body: 'Regardez **sans toucher**.', action: { type: 'message' } },
    {
      title: 'Mini-quiz',
      body: 'Une question sur le réseau.',
      action: { type: 'open_quiz', payload: { notionNiveau: 'cycle4' } },
    },
    { title: 'Bilan', body: 'On note.', action: { type: 'message' } },
  ],
};
const CHOIX = [
  { id: 0, text: 'La mésange' },
  { id: 1, text: 'La chenille' },
];
let tirages;

const chemins = () => apiMock.mock.calls.map(([p]) => p);
const touche = (key, cible = document.body) => fireEvent.keyDown(cible, { key });
const ouvrir = (adresse) => {
  window.history.replaceState(null, '', adresse);
  return render(<ProjectionPage />);
};

beforeEach(() => {
  permissions = ['plants.manage'];
  sessionStorage.clear();
  tirages = ['Q1', 'Q2', 'Q3'];
  apiMock.mockReset();
  apiMock.mockImplementation(async (path) => {
    if (path.startsWith('/api/pedago-sessions/')) return SEANCE;
    if (path.startsWith('/api/quiz/draw')) return { question_code: tirages.shift() };
    const [, code, reponse] = path.match(/questions\/(\w+)\/projection(\?reponse=1)?$/);
    return {
      questionCode: code,
      question: `Énoncé ${code}`,
      choices: CHOIX,
      ...(reponse ? { correctChoiceId: 1, explication: 'Elle mange la feuille.' } : {}),
    };
  });
});
afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

describe('ProjectionPage', () => {
  it('parcourt la séance au clavier : étape, question, réponse au geste, question suivante', async () => {
    ouvrir('/?projeter=seance&id=qui-mange-qui');
    expect(await screen.findByRole('heading', { name: 'Observer' })).toBeInTheDocument();
    expect(screen.getByText('Étape 1 sur 3')).toBeInTheDocument();
    expect(screen.getByText('sans toucher').tagName).toBe('STRONG');

    touche('ArrowRight');
    expect(await screen.findByText('Énoncé Q1')).toBeInTheDocument();
    expect(window.location.search).toContain('etape=2&question=Q1');
    // Avant le geste : ni à l'écran, ni demandée au serveur.
    expect(screen.queryByText(/Bonne réponse/)).toBeNull();
    expect(chemins().some((p) => p.includes('reponse=1'))).toBe(false);

    touche(' ');
    expect(await screen.findByText('✓ Bonne réponse')).toBeInTheDocument();
    expect(screen.getByText('Elle mange la feuille.')).toBeInTheDocument();
    expect(screen.getByText('La chenille').closest('li')).toHaveClass('projection__juste');

    touche(' ');
    expect(await screen.findByText('Énoncé Q2')).toBeInTheDocument();
    expect(screen.queryByText(/Bonne réponse/)).toBeNull();
    touche('ArrowLeft');
    expect(await screen.findByText('Énoncé Q1')).toBeInTheDocument();
    expect(screen.queryByText(/Bonne réponse/)).toBeNull();

    touche('ArrowRight');
    expect(await screen.findByText('Énoncé Q2')).toBeInTheDocument();
    touche('ArrowRight');
    expect(await screen.findByRole('heading', { name: 'Bilan' })).toBeInTheDocument();
    expect(window.location.search).toContain('etape=3');
    expect(window.location.search).not.toContain('question=');
  });

  it('ne demande rien de nominatif et n’envoie aucune réponse d’élève', async () => {
    const { container } = ouvrir('/?projeter=seance&id=qui-mange-qui&etape=2');
    await screen.findByText('Énoncé Q1');
    touche(' ');
    await screen.findByText('✓ Bonne réponse');
    // Liste fermée des appels : la séance, le tirage, la question, puis sa réponse.
    expect(chemins()).toEqual([
      '/api/pedago-sessions/qui-mange-qui',
      '/api/quiz/draw?niveau=college&notionNiveau=cycle4',
      '/api/quiz/questions/Q1/projection',
      '/api/quiz/questions/Q1/projection?reponse=1',
    ]);
    expect(apiMock.mock.calls.every(([, methode]) => !methode)).toBe(true);
    expect(container.textContent).not.toContain('Martin');
  });

  it('recharger garde l’étape et la question, réponse de nouveau cachée', async () => {
    ouvrir('/?projeter=seance&id=qui-mange-qui&etape=2&question=Q7');
    expect(await screen.findByText('Énoncé Q7')).toBeInTheDocument();
    expect(screen.queryByText(/Bonne réponse/)).toBeNull();
    expect(chemins().some((p) => p.includes('/draw'))).toBe(false);
  });

  it('question imposée par la séance : pas de tirage, puis l’étape suivante', async () => {
    const steps = [
      { ...SEANCE.steps[1], action: { type: 'open_quiz', payload: { questionCode: 'QF9' } } },
      SEANCE.steps[2],
    ];
    const base = apiMock.getMockImplementation();
    apiMock.mockImplementation(async (p) =>
      p.startsWith('/api/pedago-sessions/') ? { ...SEANCE, steps } : base(p),
    );
    ouvrir('/?projeter=seance&id=qui-mange-qui');
    await screen.findByText('Énoncé QF9');
    touche(' ');
    await screen.findByText('✓ Bonne réponse');
    touche(' ');
    expect(await screen.findByRole('heading', { name: 'Bilan' })).toBeInTheDocument();
    expect(chemins().some((p) => p.includes('/draw'))).toBe(false);
  });

  it('touche pressée dès que la question paraît : elle n’est pas perdue', async () => {
    // L'observateur réagit au tout premier affichage, avant les effets différés de React.
    const presse = new MutationObserver(() => {
      if (!screen.queryByText('Énoncé Q1')) return;
      presse.disconnect();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    });
    presse.observe(document.body, { childList: true, subtree: true });
    ouvrir('/?projeter=quiz');
    expect(await screen.findByText('✓ Bonne réponse')).toBeInTheDocument();
  });

  it('quiz libre : filtres repris de l’adresse, une question déjà vue est retirée au sort', async () => {
    tirages = ['Q1', 'Q1', 'Q2'];
    ouvrir('/?projeter=quiz&niveau=lycee&illustrated=1');
    await screen.findByText('Énoncé Q1');
    expect(chemins()[0]).toBe('/api/quiz/draw?niveau=lycee&illustrated=1');
    touche('ArrowRight');
    expect(await screen.findByText('Énoncé Q2')).toBeInTheDocument();
  });

  it('Espace sur un bouton atteint au clavier, touche tenue : pas de second geste', async () => {
    ouvrir('/?projeter=quiz');
    await screen.findByText('Énoncé Q1');
    touche(' ', screen.getByRole('button', { name: 'Sablier' }));
    fireEvent.keyDown(document.body, { key: ' ', repeat: true });
    expect(chemins().some((p) => p.includes('reponse=1'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Montrer la réponse' }));
    expect(await screen.findByText('✓ Bonne réponse')).toBeInTheDocument();
  });

  it('une panne s’affiche et « Réessayer » relance', async () => {
    const base = apiMock.getMockImplementation();
    apiMock.mockImplementationOnce(async () => {
      throw new Error('Aucune question disponible');
    });
    ouvrir('/?projeter=quiz');
    expect(await screen.findByRole('alert')).toHaveTextContent('Aucune question disponible');
    apiMock.mockImplementation(base);
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('Énoncé Q1')).toBeInTheDocument();
  });

  it('sans le droit du professeur : rien n’est demandé au serveur', async () => {
    permissions = [];
    ouvrir('/?projeter=seance&id=qui-mange-qui');
    expect(screen.getByRole('alert')).toHaveTextContent('réservée au professeur');
    await waitFor(() => expect(apiMock).not.toHaveBeenCalled());
  });
});

describe('projectionLink', () => {
  it('écrit et relit les filtres du tirage, sans les vides', () => {
    const href = quizProjectionHref({ niveau: 'college', difficulte: '', palierMax: 2 }, 'QF1');
    expect(href).toContain('/?projeter=quiz&niveau=college&palierMax=2&question=QF1');
    expect(readProjection(href.slice(href.indexOf('?')))).toEqual({
      seance: null,
      filtres: { niveau: 'college', palierMax: '2' },
      etape: 0,
      question: 'QF1',
    });
    expect(sessionProjectionHref({ slug: 'a-b' })).toContain('/?projeter=seance&id=a-b');
  });
});
