// « Mon journal » sans réseau : ce que G&L branche sur la mécanique partagée (compte joueur
// seulement, monde connu au moment d'écrire). La mécanique : `offlineJournalAdapter.test.js`.
import { beforeEach, describe, expect, test, vi } from 'vitest';

const apiGL = vi.fn();
let session = null;
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGL(...args),
  getGlSession: () => session,
}));

const { GL_JOURNAL_DRAFT_QUEUE_STORAGE_KEY } =
  await import('../../src/gl/services/joueurConnecte.js');
const { createPlayerJournalOfflineAdapter, mondeDeLaPartie } =
  await import('../../src/gl/services/playerJournalOfflineAdapter.js');

const GAME = {
  status: 'live',
  chapter_id: 7,
  chapter_title: 'Chapitre 1 — Tropiques africains',
  chapter_plateau_number: 1,
};
const panne = () =>
  Object.assign(new Error('Serveur injoignable'), { code: 'GL_PANNE_RESEAU', network: true });
const stored = () => JSON.parse(localStorage.getItem(GL_JOURNAL_DRAFT_QUEUE_STORAGE_KEY) || '[]');

beforeEach(() => {
  localStorage.removeItem(GL_JOURNAL_DRAFT_QUEUE_STORAGE_KEY);
  apiGL.mockReset();
  session = { token: 't', auth: { userType: 'gl_player', userId: 12 } };
});

async function ecrireSansReseau(game) {
  const adapter = createPlayerJournalOfflineAdapter({ getGame: () => game });
  const { article } = await adapter.createArticle();
  apiGL.mockRejectedValueOnce(panne());
  const content = { title: '', bodyMarkdown: 'Un soir au camp.' };
  const saved = await adapter.updateArticle(article.id, content).catch((err) => err);
  return { adapter, article, saved };
}

describe('« Mon journal » sans réseau', () => {
  test('le brouillon garde le monde, et part avec lui', async () => {
    const { adapter, article, saved } = await ecrireSansReseau(GAME);
    expect(article).toMatchObject({ chapterId: 7, chapterPlateau: 1 });
    expect(saved.article).toMatchObject({ local: true, chapterTitle: GAME.chapter_title });
    apiGL.mockResolvedValueOnce({ article: { id: 3 } });
    await adapter.flushDrafts();
    expect(apiGL).toHaveBeenLastCalledWith('/api/gl/player-journal/me/articles', 'POST', {
      client_uuid: expect.any(String),
      title: '',
      bodyMarkdown: 'Un soir au camp.',
      chapterId: 7,
    });
    // Le premier essai, en ligne, laissait le serveur décider seul du monde.
    expect(apiGL.mock.calls[0][2]).not.toHaveProperty('chapterId');
  });

  test('prof qui a pris le contrôle du compte : rien n’est gardé au nom de l’élève', async () => {
    session = { token: 't', auth: { userType: 'gl_player', userId: 12, impersonating: true } };
    const { saved } = await ecrireSansReseau(GAME);
    expect(saved).toBeInstanceOf(Error);
    expect(stored()).toEqual([]);
  });

  test('hors partie : `null` part ; partie inconnue : rien ne part, le serveur décide', async () => {
    await ecrireSansReseau({ ...GAME, status: 'ended' });
    await ecrireSansReseau(null);
    const [finie, inconnue] = stored();
    expect(finie.chapterId).toBeNull();
    expect(inconnue).not.toHaveProperty('chapterId');
    expect(mondeDeLaPartie({ ...GAME, status: 'paused' }).chapterId).toBe(7);
  });

  test.each([
    ['équipe', { userType: 'gl_guest', teamSession: { gameId: 1 }, userId: 'equipe-1' }],
    ['projection', { userType: 'gl_guest', projection: true, userId: 'projection' }],
    ['prof', { userType: 'gl_admin', userId: 1 }],
    ['invité', { userType: 'gl_guest' }],
  ])('%s : rien n’est gardé sur l’appareil', async (_nom, auth) => {
    session = { token: 't', auth };
    const { saved } = await ecrireSansReseau(GAME);
    expect(saved).toBeInstanceOf(Error);
    expect(stored()).toEqual([]);
  });

  test('mot de passe à changer : refus passager, le texte attend', async () => {
    const { adapter } = await ecrireSansReseau(GAME);
    apiGL.mockRejectedValueOnce(
      Object.assign(new Error('Mot de passe à mettre à jour avant de continuer'), {
        status: 403,
        body: { mustResetPassword: true },
      }),
    );
    const out = await adapter.flushDrafts();
    expect(out).toMatchObject({ synced: 0, refused: [], remaining: 1 });
    expect(stored()[0].refused).toBe(false);
  });
});
