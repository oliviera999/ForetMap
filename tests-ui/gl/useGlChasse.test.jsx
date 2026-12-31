import { afterEach, describe, test, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useGlChasse } from '../../src/gl/hooks/useGlChasse.js';
import { TROUVAILLE_MS } from '../../src/gl/utils/glTrouvaille.js';
import { PARCHEMIN_FERME_MS } from '../../src/gl/hooks/useGlParchemin.js';
import { brancherLesAnimations } from './animationsDeTest.js';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

/**
 * « Tenir à deux » — la chasse côté écran, et la sonde (chantier G&L « décisions », lot
 * moteur-4) : le même toucher du plateau envoie une fouille ou une sonde, selon ce que le
 * plateau attend. La sonde ne lit que « chaud », « tiède » ou « froid ».
 */
const fouilles = () =>
  apiGlMock.mock.calls
    .filter(([path, method]) => method === 'POST' && String(path).endsWith('/chasse/fouiller'))
    .map(([, , corps]) => corps);

function brancher(reponse = { verdict: 'froid', zoneKey: null, question: null }) {
  apiGlMock.mockImplementation(async (path, method) => {
    if (method === 'POST' && String(path).endsWith('/chasse/fouiller')) {
      return typeof reponse === 'function' ? reponse() : reponse;
    }
    return { pages: [], empreintes: [], fouilles: { quota: 2, restantes: 2 } };
  });
}

describe('useGlChasse — fouille et sonde par le même toucher', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    brancher();
  });

  test('plateau armé pour une fouille : le toucher n’envoie pas `sonde`', async () => {
    const { result } = renderHook(() => useGlChasse({ gameId: 7 }));
    await waitFor(() => expect(result.current.carnet).not.toBeNull());
    expect(result.current.fouilleMode).toBe(false);
    expect(result.current.sondeMode).toBe(false);
    act(() => result.current.setFouilleMode(true));
    expect(result.current.fouilleMode).toBe(true);
    expect(result.current.sondeMode).toBe(false);
    await act(async () => {
      await result.current.fouiller({ x: 0.2, y: 0.3 });
    });
    expect(fouilles()).toEqual([{ x: 0.2, y: 0.3 }]);
    expect(result.current.dernierVerdict).toMatchObject({ verdict: 'froid' });
    expect(result.current.dernierVerdict.sonde).toBeUndefined();
    expect(result.current.fouilleMode).toBe(false);
  });

  test('plateau armé pour une sonde : le toucher envoie `sonde: true`, le verdict s’en souvient, le plateau se désarme', async () => {
    brancher({ sonde: true, verdict: 'chaud', zoneKey: null, question: null, sondesRestantes: 0 });
    const onChanged = vi.fn();
    const { result } = renderHook(() => useGlChasse({ gameId: 7, onChanged }));
    await waitFor(() => expect(result.current.carnet).not.toBeNull());
    act(() => result.current.setFouilleMode(true, { sonde: true }));
    expect(result.current.fouilleMode).toBe(true);
    expect(result.current.sondeMode).toBe(true);
    // Le plateau appelle `onFouille({ x, y })`, sans rien savoir de la sonde.
    await act(async () => {
      await result.current.fouiller({ x: 0.5, y: 0.6 });
    });
    expect(fouilles()).toEqual([{ x: 0.5, y: 0.6, sonde: true }]);
    expect(result.current.dernierVerdict).toMatchObject({ verdict: 'chaud', sonde: true });
    expect(result.current.question).toBeNull();
    expect(result.current.fouilleMode).toBe(false);
    expect(result.current.sondeMode).toBe(false);
    expect(onChanged).toHaveBeenCalled();
  });

  test('la réponse d’une fouille donne tout de suite le compte qui reste', async () => {
    brancher({
      verdict: 'froid',
      zoneKey: null,
      question: null,
      fouilles: { quota: 2, utilisees: 1, restantes: 1 },
    });
    const { result } = renderHook(() => useGlChasse({ gameId: 7, teamId: 3 }));
    await waitFor(() => expect(result.current.carnet).not.toBeNull());
    expect(result.current.fouillesApres).toBeNull();
    const avant = Date.now();
    await act(async () => {
      await result.current.fouiller({ x: 0.2, y: 0.3 });
    });
    expect(result.current.fouillesApres).toMatchObject({ teamId: 3, fouilles: { restantes: 1 } });
    expect(result.current.fouillesApres.at).toBeGreaterThanOrEqual(avant);
  });

  test('deux lectures du carnet se croisent : la dernière demandée gagne', async () => {
    const { result } = renderHook(() => useGlChasse({ gameId: 7 }));
    await waitFor(() => expect(result.current.carnet).not.toBeNull());
    const reponses = [];
    apiGlMock.mockImplementation(() => new Promise((ok) => reponses.push(ok)));
    let lectures;
    act(() => {
      lectures = [result.current.refresh(), result.current.refresh()];
    });
    await act(async () => {
      reponses[1]({ pages: [], empreintes: [], fouilles: { quota: 2, restantes: 0 } });
      await lectures[1];
      reponses[0]({ pages: [], empreintes: [], fouilles: { quota: 2, restantes: 1 } });
      await lectures[0];
    });
    expect(result.current.carnet.fouilles.restantes).toBe(0);
  });

  test('armer une fouille désarme la sonde ; la console peut demander une sonde elle-même', async () => {
    const { result } = renderHook(() => useGlChasse({ gameId: 7 }));
    await waitFor(() => expect(result.current.carnet).not.toBeNull());
    act(() => result.current.setFouilleMode(true, { sonde: true }));
    act(() => result.current.setFouilleMode(true));
    expect(result.current.fouilleMode).toBe(true);
    expect(result.current.sondeMode).toBe(false);
    act(() => result.current.setFouilleMode(false, { sonde: true }));
    expect(result.current.sondeMode).toBe(false);
    // Le prof, pour l'équipe active : `sonde` et `teamId` dits par l'appelant.
    await act(async () => {
      await result.current.fouiller({ x: 0.1, y: 0.1, teamId: 3, sonde: true });
    });
    expect(fouilles()).toEqual([{ x: 0.1, y: 0.1, teamId: 3, sonde: true }]);
  });

  test('poste du prof (`teamId`) : chaque geste porte l’équipe, même si l’appelant passe `null` ; aucune main à rendre', async () => {
    const { result } = renderHook(() => useGlChasse({ gameId: 7, teamId: 4 }));
    await waitFor(() => expect(result.current.carnet).not.toBeNull());
    await act(async () => {
      await result.current.fouiller({ x: 0.2, y: 0.3 });
    });
    expect(fouilles()).toEqual([{ x: 0.2, y: 0.3, teamId: 4 }]);
    // Le carnet de la classe appelle `ouvrir(zoneKey, null)` : l'équipe du poste vaut quand même.
    await act(async () => {
      await result.current.ouvrir('z1', null);
    });
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/chasse/pages/z1/ouvrir', 'POST', {
      teamId: 4,
    });
    // Une équipe nommée par l'appelant prime.
    await act(async () => {
      await result.current.ouvrir('z2', 9);
    });
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/chasse/pages/z2/ouvrir', 'POST', {
      teamId: 9,
    });
    // Fermer une page : le prof ne tient aucune main, rien n'est demandé au serveur.
    act(() => result.current.closePage());
    expect(apiGlMock.mock.calls.some(([path]) => String(path).endsWith('/tenir/main/rendre'))).toBe(
      false,
    );
  });

  test('sonde refusée (« Pas de sonde ce tour-ci. ») : le message du serveur, aucun verdict', async () => {
    brancher(() => {
      const err = new Error('Pas de sonde ce tour-ci.');
      err.code = 'PAS_DE_SONDE';
      throw err;
    });
    const { result } = renderHook(() => useGlChasse({ gameId: 7 }));
    await waitFor(() => expect(result.current.carnet).not.toBeNull());
    act(() => result.current.setFouilleMode(true, { sonde: true }));
    await act(async () => {
      await result.current.fouiller({ x: 0.5, y: 0.6 });
    });
    expect(result.current.error).toBe('Pas de sonde ce tour-ci.');
    expect(result.current.dernierVerdict).toBeNull();
  });
});

// Chantier « recette », lot tablette-5 (DEC-128) : la question servie par toute fouille qui
// tombe dans une zone s'affiche, première ou non — et même quand la réponse de la fouille s'est
// perdue (le carnet relu la ressert, `questionOuverte`).
describe('useGlChasse — chaque fouille dans une zone pose sa question (DEC-128)', () => {
  const question = (code) => ({
    questionCode: code,
    presentationToken: `jeton-${code}`,
    question: `Question ${code} ?`,
    choices: [
      { id: 0, text: 'A' },
      { id: 1, text: 'B' },
    ],
  });
  const CARNET = { pages: [], empreintes: [], fouilles: { quota: 2, restantes: 2 } };

  beforeEach(() => {
    apiGlMock.mockReset();
  });

  test('deux fouilles sur la même zone, un « pas encore » entre elles : deux questions', async () => {
    let n = 0;
    apiGlMock.mockImplementation(async (path, method) => {
      if (method === 'POST' && String(path).endsWith('/chasse/fouiller')) {
        n += 1;
        return { verdict: 'zone', zoneKey: 'cz-p2-05', question: question(`Q${n}`) };
      }
      if (method === 'POST' && String(path).endsWith('/chasse/repondre')) {
        return { correct: false, zoneKey: 'cz-p2-05', feedback: 'Pas encore.' };
      }
      return CARNET;
    });
    const { result } = renderHook(() => useGlChasse({ gameId: 7 }));
    await waitFor(() => expect(result.current.carnet).not.toBeNull());
    await act(async () => {
      await result.current.fouiller({ x: 0.4, y: 0.4 });
    });
    expect(result.current.question).toMatchObject({ zoneKey: 'cz-p2-05' });
    expect(result.current.question.question.questionCode).toBe('Q1');
    await act(async () => {
      await result.current.repondre(1);
    });
    expect(result.current.question).toBeNull();
    expect(result.current.dernierVerdict).toMatchObject({ verdict: 'pas_encore' });
    await act(async () => {
      await result.current.fouiller({ x: 0.4, y: 0.4 });
    });
    expect(result.current.question).toMatchObject({ zoneKey: 'cz-p2-05' });
    expect(result.current.question.question.questionCode).toBe('Q2');
  });

  test('fouille jouée mais réponse perdue (refus `ETAT_PERIME` au renvoi) : le carnet relu ressert la question', async () => {
    let jouee = false;
    apiGlMock.mockImplementation(async (path, method) => {
      if (method === 'POST' && String(path).endsWith('/chasse/fouiller')) {
        jouee = true;
        const err = new Error('L’équipe vient de jouer : l’écran se met à jour.');
        err.code = 'ETAT_PERIME';
        throw err;
      }
      return jouee
        ? { ...CARNET, questionOuverte: { zoneKey: 'cz-p2-05', question: question('Q9') } }
        : CARNET;
    });
    const { result } = renderHook(() => useGlChasse({ gameId: 7 }));
    await waitFor(() => expect(result.current.carnet).not.toBeNull());
    expect(result.current.question).toBeNull();
    await act(async () => {
      await result.current.fouiller({ x: 0.4, y: 0.4 });
    });
    expect(result.current.question).toMatchObject({ zoneKey: 'cz-p2-05' });
    expect(result.current.question.question.questionCode).toBe('Q9');
  });

  test('écran rechargé pendant une question : elle se reprend à l’ouverture ; une sonde n’en reprend aucune', async () => {
    apiGlMock.mockImplementation(async () => ({
      ...CARNET,
      questionOuverte: { zoneKey: 'cz-p1-01', question: question('Q3') },
    }));
    const { result } = renderHook(() => useGlChasse({ gameId: 7 }));
    await waitFor(() => expect(result.current.question).not.toBeNull());
    expect(result.current.question.question.questionCode).toBe('Q3');
    // Une question déjà à l'écran n'est pas remplacée par celle du carnet.
    act(() => result.current.oublierQuestion());
    apiGlMock.mockImplementation(async (path, method) => {
      if (method === 'POST') throw Object.assign(new Error('x'), { code: 'PAS_DE_SONDE' });
      return { ...CARNET, questionOuverte: { zoneKey: 'cz-p1-01', question: question('Q4') } };
    });
    act(() => result.current.setFouilleMode(true, { sonde: true }));
    await act(async () => {
      await result.current.fouiller({ x: 0.1, y: 0.1 });
    });
    expect(result.current.question).toBeNull();
  });
});

describe('useGlChasse — la trouvaille mise en scène (`enScene`)', () => {
  const kraa = { x: 0.4, y: 0.6, etat: 'zone', at: '2026-12-31T10:00:00.000Z' };
  const question = { questionCode: 'q1', presentationToken: 'j1', choices: [] };
  const trouve = { verdict: 'zone', zoneKey: 'z1', question, kraa };
  let anims;
  const ouvrir = async (props = {}) => {
    const rendu = renderHook((p) => useGlChasse({ gameId: 7, enScene: true, ...p }), {
      initialProps: props,
    });
    await act(async () => {});
    return rendu;
  };
  const fouiller = (result) =>
    act(async () => {
      await result.current.fouiller({ x: 0.4, y: 0.6 });
    });

  beforeEach(() => {
    apiGlMock.mockReset();
    brancher(trouve);
    vi.useFakeTimers();
    anims = brancherLesAnimations();
  });
  afterEach(() => {
    anims.debrancher();
    vi.useRealTimers();
  });

  test('l’oiseau part aussitôt, la question s’ouvre seule à la fin de sa scène', async () => {
    const { result } = await ouvrir();
    await fouiller(result);
    expect(result.current.trouvaille).toMatchObject({ x: 0.4, y: 0.6 });
    // Le carnet relu n'a pas encore cet oiseau : celui de la réponse passe devant.
    expect(result.current.carnet.kraa).toEqual(kraa);
    expect(result.current.question).toBeNull();
    act(() => vi.advanceTimersByTime(TROUVAILLE_MS));
    expect(result.current.trouvaille).toBeNull();
    expect(result.current.question).toMatchObject({ zoneKey: 'z1', question });
    expect(result.current.question.ouverteAt).toBe(Date.now());
  });

  test('un toucher l’ouvre plus tôt, une seule fois ; un tour qui finit l’oublie', async () => {
    const { result } = await ouvrir();
    await fouiller(result);
    act(() => result.current.montrerQuestion());
    expect(result.current.question?.zoneKey).toBe('z1');
    act(() => result.current.oublierQuestion());
    act(() => vi.advanceTimersByTime(TROUVAILLE_MS));
    expect(result.current.question).toBeNull();

    await fouiller(result);
    act(() => result.current.oublierQuestion());
    act(() => vi.advanceTimersByTime(TROUVAILLE_MS));
    act(() => result.current.montrerQuestion());
    expect(result.current.question).toBeNull();
    expect(result.current.trouvaille).toBeNull();
  });

  test('la réponse : le parchemin se renroule, puis le verdict se lit', async () => {
    const { result } = await ouvrir();
    await fouiller(result);
    act(() => result.current.montrerQuestion());
    apiGlMock.mockImplementation(async (path) =>
      String(path).endsWith('/chasse/repondre')
        ? { correct: true, zoneKey: 'z1', feedback: 'Oui.' }
        : { pages: [] },
    );
    await act(async () => {
      await result.current.repondre('a');
    });
    expect(result.current.question).toMatchObject({ ferme: true });
    expect(result.current.dernierVerdict).toMatchObject({ verdict: 'zone' });
    act(() => vi.advanceTimersByTime(PARCHEMIN_FERME_MS));
    expect(result.current.question).toBeNull();
    expect(result.current.dernierVerdict).toMatchObject({ verdict: 'page_trouvee' });
  });

  test('le tour change pendant que le parchemin se renroule : ni question, ni retour en retard', async () => {
    const { result } = await ouvrir();
    await fouiller(result);
    act(() => result.current.montrerQuestion());
    apiGlMock.mockImplementation(async (path) =>
      String(path).endsWith('/chasse/repondre')
        ? { correct: true, zoneKey: 'z1', feedback: 'Oui.' }
        : { pages: [] },
    );
    await act(async () => {
      await result.current.repondre('a');
    });
    act(() => result.current.oublierQuestion());
    act(() => vi.advanceTimersByTime(PARCHEMIN_FERME_MS * 2));
    expect(result.current.question).toBeNull();
    expect(result.current.dernierVerdict).toMatchObject({ verdict: 'zone' });
  });

  test('sans animation possible, ou en mouvement réduit : la question tout de suite', async () => {
    anims.debrancher();
    const { result } = await ouvrir();
    await fouiller(result);
    expect(result.current.trouvaille).toBeNull();
    expect(result.current.question?.zoneKey).toBe('z1');
    expect(result.current.question.ouverteAt).toBeUndefined();
    anims = brancherLesAnimations();
    const avant = window.matchMedia;
    window.matchMedia = (media) => ({
      matches: media.includes('reduce'),
      media,
      addEventListener() {},
      removeEventListener() {},
    });
    const reduit = await ouvrir();
    await fouiller(reduit.result);
    window.matchMedia = avant;
    expect(reduit.result.current.question?.zoneKey).toBe('z1');
    expect(reduit.result.current.trouvaille).toBeNull();
  });
});
