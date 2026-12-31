import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  getGlToken: () => 'jeton',
  getGlSession: () => ({ auth: { userType: 'gl_player', userId: 7 } }),
}));

import { brancherLesAnimations } from './animationsDeTest.js';
import { GLDefiPlayer, etatDeVerification } from '../../src/gl/components/defis/GLDefiPlayer.jsx';
import {
  GLDefisView,
  defisDuTiroir,
  ligneOluVeillee,
} from '../../src/gl/components/defis/GLDefisView.jsx';
import {
  textesVeillee,
  texteDeReussite,
  decoderEntites,
} from '../../src/gl/components/defis/veilleeTextes.js';

const cartes = [
  { code: 'P', nom: 'Herbe', role: 'producteur' },
  { code: 'H', nom: 'Zèbre', role: 'consommateur' },
  { code: 'C', nom: 'Lion', role: 'consommateur' },
];
const retisser = (extra = {}) => ({
  id: 4,
  type: 'retisser',
  libelle: 'Retisser',
  unite: 'savane:5',
  mode: 'individuel',
  statut: 'en_cours',
  revision: 0,
  indices: 0,
  titre: 'Savane',
  niveau: 5,
  cartes,
  fleches: [],
  posees: 0,
  trouvees: 0,
  manquent: null,
  verifications: 0,
  positions: {},
  complet: false,
  critere:
    'Chaque animal a trouvé quelque chose à manger, chaque plante a une suite, et une flèche au moins va vers les décomposeurs.',
  ...extra,
});

function erreur(status, body) {
  const err = new Error(body.error || 'erreur');
  err.status = status;
  err.body = body;
  return err;
}

const dernierPut = () => apiGlMock.mock.calls.filter((c) => c[1] === 'PUT').at(-1);

describe('GLDefiPlayer — « Vérifier ensemble » (DEC-132)', () => {
  beforeEach(() => {
    // Accolades : `mockReset()` renvoie le mock, que vitest prendrait pour un nettoyage.
    apiGlMock.mockReset();
  });

  test('Retisser : la flèche est posée sans verdict, puis « Vérifier » rend le sens et les liens manquants', async () => {
    apiGlMock.mockImplementation(async (path, method, body) => {
      if (method === 'POST' && path.endsWith('/defis')) return { defi: retisser() };
      if (method === 'PUT' && !body.etat.verifie) {
        return {
          defi: retisser({
            revision: body.revision + 1,
            fleches: body.etat.fleches.map((f) => ({ ...f, classement: 'posee', message: '' })),
            posees: body.etat.fleches.length,
          }),
          reussite: null,
        };
      }
      if (method === 'PUT') {
        return {
          defi: retisser({
            revision: body.revision + 1,
            verifications: 1,
            manquent: 2,
            fleches: [
              {
                de: 'H',
                vers: 'P',
                classement: 'inversee',
                message:
                  'Regarde le sens : la flèche va de celui qui est mangé vers celui qui mange.',
              },
            ],
          }),
          reussite: null,
        };
      }
      return {};
    });
    render(<GLDefiPlayer gameId={7} cible={{ type: 'retisser', unite: 'savane:5' }} />);
    await waitFor(() => screen.getByTestId('gl-trame-board'));
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/defis', 'POST', {
      type: 'retisser',
      unite: 'savane:5',
    });
    // Aucune flèche : le compteur, et pas de bouton.
    expect(screen.getByTestId('gl-trame-compteur').textContent).toBe('0 flèches posées');
    expect(screen.queryByTestId('gl-trame-verifier')).toBeNull();
    // Critère en minuscule après « Pour finir : ».
    expect(screen.getByTestId('gl-defi-critere').textContent).toBe(
      'Pour finir\u00a0: chaque animal a trouvé quelque chose à manger, chaque plante a une suite, et une flèche au moins va vers les décomposeurs.',
    );
    fireEvent.click(screen.getByTestId('gl-trame-carte-H'));
    fireEvent.click(screen.getByTestId('gl-trame-carte-P'));
    // Tout de suite : la flèche est là, posée, sans verdict.
    expect(document.querySelectorAll('line.gl-trame-trait.is-posee')).toHaveLength(1);
    expect(screen.getByTestId('gl-trame-compteur').textContent).toBe('1 flèche posée');
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/defis/4', 'PUT', {
        revision: 0,
        etat: { fleches: [{ de: 'H', vers: 'P' }], positions: {} },
      }),
    );
    // Sur le compte d'un élève : « Vérifier ».
    const bouton = await waitFor(() => screen.getByTestId('gl-trame-verifier'));
    expect(bouton.textContent).toBe('Vérifier');
    await waitFor(() => expect(screen.getByTestId('gl-trame-verifier').disabled).toBe(false));
    fireEvent.click(screen.getByTestId('gl-trame-verifier'));
    await waitFor(() => screen.getByTestId('gl-trame-manquent'));
    expect(dernierPut()[2].etat).toEqual({
      fleches: [{ de: 'H', vers: 'P' }],
      positions: {},
      verifie: true,
    });
    expect(screen.getByTestId('gl-trame-manquent').textContent).toBe('Il manque encore 2 liens.');
    expect(document.querySelectorAll('line.is-inversee')).toHaveLength(1);
    expect(screen.getByRole('list', { name: 'Flèches posées' }).textContent).toContain(
      'Regarde le sens',
    );
  });

  test('Le bon rôle : bouton absent tant que tout n’est pas placé ; toucher une tuile, puis sa colonne', async () => {
    const reponses = [];
    apiGlMock.mockImplementation(async (path, method, body) => {
      if (method === 'POST') return { defi: ranger() };
      if (method === 'PUT') {
        reponses.push(body);
        if (!body.etat.verifie) {
          return { defi: ranger({ revision: body.revision + 1, rangement: body.etat.rangement }) };
        }
        // Vérification : SP2 juste (fixée, son pourquoi), SP1 fausse (rendue à la pile).
        return {
          defi: ranger({
            revision: body.revision + 1,
            verifications: 1,
            rangement: { SP2: 'consommateur' },
            rangementVerifie: [
              { code: 'SP1', juste: false, message: 'Pas encore.' },
              { code: 'SP2', juste: true, message: 'Il broute l’herbe.' },
            ],
          }),
        };
      }
      return {};
    });
    render(<GLDefiPlayer gameId={7} cible={{ type: 'ranger', unite: 'role:savane' }} />);
    await waitFor(() => screen.getByTestId('gl-trame-pile'));
    // Une seule liste de cartes : la pile, puis les colonnes (plus de double liste).
    expect(document.querySelectorAll('[data-testid="gl-trame-tuile-SP1"]')).toHaveLength(1);
    expect(screen.getByTestId('gl-trame-compteur').textContent).toBe('0 sur 2 placées');
    expect(screen.getByTestId('gl-trame-tout-placer').textContent).toBe(
      'Place toutes les cartes avant de vérifier.',
    );
    expect(screen.queryByTestId('gl-trame-verifier')).toBeNull();

    fireEvent.click(screen.getByTestId('gl-trame-tuile-bouton-SP1'));
    expect(screen.getByTestId('gl-trame-tuile-bouton-SP1').getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(screen.getByTestId('gl-trame-ranger-vers-consommateur'));
    expect(screen.getByTestId('gl-trame-range-SP1')).toBeTruthy();
    // Une tuile posée se reprend d'un toucher.
    fireEvent.click(screen.getByTestId('gl-trame-tuile-bouton-SP1'));
    expect(screen.queryByTestId('gl-trame-range-SP1')).toBeNull();
    fireEvent.click(screen.getByTestId('gl-trame-tuile-bouton-SP1'));
    fireEvent.click(screen.getByTestId('gl-trame-ranger-vers-consommateur'));
    fireEvent.click(screen.getByTestId('gl-trame-tuile-bouton-SP2'));
    fireEvent.click(screen.getByTestId('gl-trame-ranger-vers-consommateur'));
    expect(screen.getByTestId('gl-trame-compteur').textContent).toBe('2 sur 2 placées');
    // Aucun verdict avant la vérification.
    expect(screen.queryByTestId('gl-trame-retour-SP1')).toBeNull();
    await waitFor(() => expect(screen.getByTestId('gl-trame-verifier').disabled).toBe(false));
    fireEvent.click(screen.getByTestId('gl-trame-verifier'));
    await waitFor(() => screen.getByTestId('gl-trame-retour-SP1'));
    expect(reponses.at(-1).etat).toEqual({
      rangement: { SP1: 'consommateur', SP2: 'consommateur' },
      verifie: true,
    });
    // La fausse est revenue à la pile, avec « Pas encore. », jamais la bonne colonne.
    expect(screen.getByTestId('gl-trame-pile').textContent).toContain('Herbe à éléphant');
    expect(screen.getByTestId('gl-trame-retour-SP1').textContent).toBe('Pas encore.');
    expect(screen.getByTestId('gl-defi').textContent).not.toMatch(/faux|raté|Non[ ,.]/);
    // La juste est fixée, avec son pourquoi.
    expect(screen.getByTestId('gl-trame-retour-SP2').textContent).toBe('Il broute l’herbe.');
    expect(screen.getByTestId('gl-trame-tuile-bouton-SP2').disabled).toBe(true);
    // Reposer la fausse efface son seul verdict.
    fireEvent.click(screen.getByTestId('gl-trame-tuile-bouton-SP1'));
    fireEvent.click(screen.getByTestId('gl-trame-ranger-vers-producteur'));
    expect(screen.queryByTestId('gl-trame-retour-SP1')).toBeNull();
    expect(screen.getByTestId('gl-trame-retour-SP2')).toBeTruthy();
  });

  describe('attente de débat', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    test('équipe : le bouton « Vérifier ensemble » s’allume 8 s après le dernier déplacement', async () => {
      vi.useFakeTimers({
        toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
      });
      apiGlMock.mockResolvedValue({
        defi: ranger({ mode: 'equipe', rangement: { SP1: 'producteur', SP2: 'consommateur' } }),
      });
      render(
        <GLDefiPlayer
          gameId={7}
          cible={{ type: 'ranger', unite: 'role:savane' }}
          delaiDebatSecondes={8}
        />,
      );
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      const bouton = screen.getByTestId('gl-trame-verifier');
      expect(bouton.textContent).toBe('Vérifier ensemble');
      expect(bouton.disabled).toBe(true);
      expect(screen.getByTestId('gl-trame-attente').textContent).toBe(
        'Mettez-vous d’accord\u00a0: le bouton s’allume dans 8 s.',
      );
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      expect(screen.getByTestId('gl-trame-attente').textContent).toContain('dans 3 s.');
      await act(async () => {
        vi.advanceTimersByTime(3100);
      });
      expect(screen.getByTestId('gl-trame-verifier').disabled).toBe(false);
      expect(screen.queryByTestId('gl-trame-attente')).toBeNull();
      // Un déplacement relance l'attente.
      fireEvent.click(screen.getByTestId('gl-trame-tuile-bouton-SP1'));
      fireEvent.click(screen.getByTestId('gl-trame-tuile-bouton-SP1'));
      fireEvent.click(screen.getByTestId('gl-trame-ranger-vers-producteur'));
      expect(screen.getByTestId('gl-trame-verifier').disabled).toBe(true);
    });
  });

  test('coup de pouce : après trois vérifications sans réussite, l’indice passe au premier plan', async () => {
    apiGlMock.mockImplementation(async (path, method) => {
      if (method === 'POST' && path.endsWith('/indice')) {
        return {
          indice: { rang: 0, genre: 'consigne', message: 'Relis la consigne.' },
          indices: 1,
        };
      }
      return { defi: retisser({ verifications: 2 }) };
    });
    const { unmount } = render(
      <GLDefiPlayer gameId={7} cible={{ type: 'retisser', unite: 'savane:5' }} />,
    );
    await waitFor(() => screen.getByTestId('gl-trame-board'));
    expect(screen.queryByTestId('gl-defi-coup-de-pouce')).toBeNull();
    unmount();
    apiGlMock.mockImplementation(async (path, method) => {
      if (method === 'POST' && path.endsWith('/indice')) {
        return {
          indice: { rang: 0, genre: 'consigne', message: 'Relis la consigne.' },
          indices: 1,
        };
      }
      return { defi: retisser({ verifications: 3 }) };
    });
    render(<GLDefiPlayer gameId={7} cible={{ type: 'retisser', unite: 'savane:6' }} />);
    const pouce = await waitFor(() => screen.getByTestId('gl-defi-coup-de-pouce'));
    expect(pouce.textContent).toContain(
      'Besoin d’un coup de pouce\u00a0? Un indice ne coûte rien.',
    );
    // Un seul bouton « Un indice », au premier plan.
    expect(screen.getAllByTestId('gl-defi-indice')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('gl-defi-indice'));
    await waitFor(() => screen.getByTestId('gl-defi-indice-texte'));
  });

  test('adresse : « vous » pour un défi d’équipe, « tu » sur le compte d’un élève', async () => {
    apiGlMock.mockResolvedValue({ defi: retisser({ mode: 'equipe' }) });
    const { unmount } = render(
      <GLDefiPlayer gameId={7} cible={{ type: 'retisser', unite: 'savane:5' }} />,
    );
    await waitFor(() => screen.getByTestId('gl-defi-consigne'));
    expect(screen.getByTestId('gl-defi-consigne').textContent).toBe(
      'Reliez les cartes\u00a0: chaque flèche va de celui qui est mangé vers celui qui mange. Touchez une carte, puis celle qui la mange.',
    );
    expect(screen.getByTestId('gl-defi').getAttribute('data-adresse')).toBe('vous');
    unmount();
    apiGlMock.mockResolvedValue({ defi: retisser() });
    render(<GLDefiPlayer gameId={7} cible={{ type: 'retisser', unite: 'savane:5' }} />);
    await waitFor(() => screen.getByTestId('gl-defi-consigne'));
    expect(screen.getByTestId('gl-defi-consigne').textContent).toBe(
      'Relie les cartes\u00a0: chaque flèche va de celui qui est mangé vers celui qui mange. Touche une carte, puis celle qui la mange.',
    );
  });

  test('révision dépassée : le défi est rechargé et l’élève en est prévenu', async () => {
    apiGlMock.mockImplementation(async (path, method) => {
      if (method === 'POST' && path.endsWith('/defis')) return { defi: retisser() };
      if (method === 'PUT')
        throw erreur(409, { code: 'edit_conflict', error: 'modifié', revision: 3 });
      return {
        defi: retisser({
          revision: 3,
          fleches: [{ de: 'H', vers: 'C', classement: 'posee', message: '' }],
        }),
      };
    });
    render(<GLDefiPlayer gameId={7} cible={{ type: 'retisser', unite: 'savane:5' }} />);
    await waitFor(() => screen.getByTestId('gl-trame-board'));
    fireEvent.click(screen.getByTestId('gl-trame-carte-P'));
    fireEvent.click(screen.getByTestId('gl-trame-carte-H'));
    await waitFor(() => screen.getByText(/modifié sur un autre appareil/));
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/defis/4');
    expect(
      screen.getByRole('button', {
        name: 'Retirer la flèche de la carte « Zèbre » vers la carte « Lion »',
      }),
    ).toBeTruthy();
  });

  test('réussite avec une page : « Lire la page » ouvre la feuille ; rien ne s’ouvre seul (DEC-183)', async () => {
    apiGlMock.mockImplementation(async (path, method) => {
      if (String(path).startsWith('/api/gl/lore/feuillets/ep-9')) {
        return {
          offreGameId: null,
          feuillet: {
            feuilletCode: 'ep-9',
            titre: 'La mare',
            texte: 'La mare dort encore sous la brume.',
            progressStatus: 'discovered',
            luParMoi: true,
          },
        };
      }
      if (method === 'POST') {
        return { defi: retisser({ fleches: [{ de: 'P', vers: 'H', classement: 'posee' }] }) };
      }
      return {
        defi: retisser({ statut: 'reussi', complet: true, revision: 1 }),
        reussite: {
          premiere: true,
          page: true,
          pageGagnee: { feuilletCode: 'ep-9', titre: 'La mare' },
          pagesEpuisees: false,
          message: null,
          piste: null,
        },
      };
    });
    render(<GLDefiPlayer gameId={7} cible={{ type: 'retisser', unite: 'savane:5' }} />);
    fireEvent.click(await screen.findByTestId('gl-trame-verifier'));
    const reussi = await screen.findByTestId('gl-defi-reussi');
    expect(reussi.querySelector('p').textContent).toBe(
      'Défi réussi. Une page rejoint ton carnet\u00a0: «\u00a0La mare\u00a0».',
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Lire la page' }));
    expect(await screen.findByRole('dialog', { name: 'La mare' })).toBeTruthy();
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/lore/feuillets/ep-9');
  });

  test('texte de réussite : page, piste, les deux, aucune, aux deux adresses', () => {
    const page = { page: true, pageGagnee: { feuilletCode: 'x', titre: 'La mare' } };
    const dit = (r, adresse) => texteDeReussite(r, adresse).replaceAll('\u00a0', ' ');
    expect(dit(page, 'vous')).toBe('Défi réussi. Une page rejoint votre carnet : « La mare ».');
    expect(dit({ ...page, piste: 'z1' }, 'tu')).toBe(
      'Défi réussi. Une page rejoint ton carnet : « La mare ». Et une page se révèle sur le paysage : elle dort encore.',
    );
    for (const adresse of ['tu', 'vous']) {
      expect(dit({ piste: 'z1' }, adresse)).toBe(textesVeillee(adresse).reussite);
      expect(dit({}, adresse)).toBe('Défi réussi. La Trame se resserre.');
      expect(dit(null, adresse)).toBe('Défi réussi. La Trame se resserre.');
    }
    // La série épuisée se dit après, et n'annonce aucune page.
    expect(dit({ message: 'Le carnet de ce monde n’a plus de page en attente.' }, 'tu')).toBe(
      'Défi réussi. La Trame se resserre. Le carnet de ce monde n’a plus de page en attente.',
    );
    // Une page du Passeur marquée « avertissement » n'a pas de titre servi.
    expect(dit({ page: true, pageGagnee: { feuilletCode: 'x', titre: null } }, 'tu')).toBe(
      'Défi réussi. Une page rejoint ton carnet.',
    );
  });

  test('réussite : le texte de la veillée (la page se révèle sur le paysage), jamais de ressource annoncée', async () => {
    const onReussi = vi.fn();
    apiGlMock.mockImplementation(async (path, method, body) => {
      if (method === 'POST' && path.endsWith('/indice')) {
        return {
          indice: {
            rang: 3,
            genre: 'revelation',
            lien: { de: 'H', vers: 'C' },
            message: 'Un lien.',
          },
          indices: 4,
        };
      }
      if (method === 'POST') {
        return {
          defi: retisser({
            fleches: [{ de: 'P', vers: 'H', classement: 'posee', message: '' }],
            posees: 1,
          }),
        };
      }
      if (!body.etat.verifie) return { defi: retisser({ revision: body.revision + 1 }) };
      return {
        defi: retisser({ statut: 'reussi', complet: true, revision: 1, verifications: 1 }),
        reussite: {
          premiere: true,
          page: false,
          pageGagnee: null,
          pagesEpuisees: false,
          message: null,
          piste: 'z1',
        },
      };
    });
    render(
      <GLDefiPlayer
        gameId={7}
        cible={{ type: 'retisser', unite: 'savane:5' }}
        onReussi={onReussi}
      />,
    );
    await waitFor(() => screen.getByTestId('gl-trame-board'));
    fireEvent.click(screen.getByTestId('gl-defi-indice'));
    await waitFor(() => screen.getByTestId('gl-defi-indice-texte'));
    expect(document.querySelectorAll('line.is-suggestion')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('gl-trame-verifier'));
    await waitFor(() => screen.getByTestId('gl-defi-reussi'));
    const texte = screen.getByTestId('gl-defi-reussi').textContent;
    expect(texte).toBe(
      'Défi réussi. La Trame se resserre\u00a0: une page de veillée se révèle sur le paysage. Elle dort encore\u00a0: ta caravane peut la trouver\u00a0!',
    );
    expect(texte).not.toMatch(/rejoint les pages|gemme|cœur|point/i);
    expect(onReussi).toHaveBeenCalledWith(expect.objectContaining({ piste: 'z1' }));
    expect(screen.queryByTestId('gl-trame-verifier')).toBeNull();
  });

  test('La trame altérée : une prédiction par carte ; « Vérifier » ; la fausse revient sans la réponse', async () => {
    const alteree = (extra = {}) => ({
      id: 5,
      type: 'alteree',
      libelle: 'La trame altérée',
      unite: 'savane:C',
      mode: 'individuel',
      statut: 'en_cours',
      revision: 0,
      titre: 'Savane',
      cartes,
      liens: [
        { de: 'P', vers: 'H' },
        { de: 'H', vers: 'C' },
      ],
      retiree: 'C',
      predictions: {},
      verification: null,
      verifications: 0,
      complet: false,
      ...extra,
    });
    apiGlMock.mockImplementation(async (path, method, body) => {
      if (method === 'POST') return { defi: alteree() };
      if (!body.etat.verifie) {
        return {
          defi: alteree({ revision: body.revision + 1, predictions: body.etat.predictions }),
        };
      }
      return {
        defi: alteree({
          revision: body.revision + 1,
          verifications: 1,
          predictions: { H: 'augmente' },
          verification: [
            { code: 'P', juste: false, message: 'Pas encore.' },
            {
              code: 'H',
              juste: true,
              message: '« Lion » ne mange plus « Zèbre » : il y en a davantage.',
            },
          ],
        }),
        reussite: null,
      };
    });
    render(<GLDefiPlayer gameId={7} cible={{ type: 'alteree', unite: 'savane:C' }} />);
    await waitFor(() => screen.getByTestId('gl-trame-board'));
    expect(screen.queryByTestId('gl-trame-verifier')).toBeNull();
    expect(screen.getByTestId('gl-trame-compteur').textContent).toBe('0 sur 2 placées');
    // Le sens des quatre boutons est écrit en toutes lettres.
    expect(screen.getByTestId('gl-trame-prediction-legende').textContent).toMatch(
      /il y en a plus.*il y en a moins.*il n’y en a plus.*pas de changement/,
    );
    expect(screen.getByText('carte retirée')).toBeTruthy();
    fireEvent.click(screen.getByTestId('gl-trame-prediction-P-rien'));
    fireEvent.click(screen.getByTestId('gl-trame-prediction-H-augmente'));
    await waitFor(() => expect(screen.getByTestId('gl-trame-verifier').disabled).toBe(false));
    fireEvent.click(screen.getByTestId('gl-trame-verifier'));
    await waitFor(() => screen.getByTestId('gl-trame-retour-P'));
    expect(screen.getByTestId('gl-trame-retour-P').textContent).toContain('Pas encore.');
    expect(screen.getByTestId('gl-trame-retour-H').textContent).toContain('il y en a davantage');
    expect(dernierPut()[2].etat).toEqual({
      predictions: { P: 'rien', H: 'augmente' },
      verifie: true,
    });
    // La prédiction juste est fixée ; la fausse est à refaire.
    expect(screen.getByTestId('gl-trame-prediction-H-rien').disabled).toBe(true);
    expect(screen.getByTestId('gl-trame-prediction-P-rien').disabled).toBe(false);
    expect(screen.getByTestId('gl-trame-prediction-P-rien').getAttribute('aria-checked')).toBe(
      'false',
    );
  });

  test('Réparer : des tuiles (photo, indice) dans trois colonnes ; la leçon après la vérification, puis les mesures', async () => {
    const reparer = (extra = {}) => ({
      id: 6,
      type: 'reparer',
      libelle: 'Réparer la trame',
      unite: 'p1',
      mode: 'individuel',
      statut: 'en_cours',
      revision: 0,
      titre: 'Réparer la trame',
      aClasser: [
        {
          code: 'G',
          nom: 'Gorille',
          indice: 'Sa forêt est coupée.',
          photoUrl: '/gorille.jpg',
          photoCredit: null,
        },
        { code: 'Z', nom: 'Zèbre', indice: 'Il vit en grands troupeaux.', photoUrl: null },
      ],
      categories: ['en_danger', 'fragile', 'pas_menace'],
      rangement: {},
      rangementVerifie: null,
      rangementComplet: false,
      lecon: null,
      leconLue: false,
      especes: [],
      mesures: [],
      choix: {},
      mesuresVerifiees: null,
      requises: 2,
      pourquoi: '',
      verifications: 0,
      complet: false,
      ...extra,
    });
    apiGlMock.mockImplementation(async (path, method, body) => {
      if (method === 'POST') return { defi: reparer() };
      const range = body.etat.verifie || body.etat.leconLue;
      return {
        defi: reparer({
          revision: body.revision + 1,
          rangement: body.etat.rangement,
          leconLue: body.etat.leconLue === true,
          choix: body.etat.mesures || {},
          rangementComplet: !!range,
          lecon: range ? 'Sous les tropiques, beaucoup d’espèces sont en danger.' : null,
          especes: range
            ? [{ code: 'G', nom: 'Gorille', menace: 'La forêt est coupée.', signalee: true }]
            : [],
          mesures: range ? [{ code: 'M1', texte: 'Créer une aire protégée' }] : [],
        }),
        reussite: null,
      };
    });
    render(<GLDefiPlayer gameId={7} cible={{ type: 'reparer', unite: 'p1' }} />);
    await waitFor(() => screen.getByTestId('gl-trame-pile'));
    // Photo de l'espèce quand la fiche en a une ; sinon le nom seul. L'indice de chaque espèce.
    expect(screen.getByTestId('gl-trame-tuile-G').querySelector('img')).toBeTruthy();
    expect(screen.getByTestId('gl-trame-tuile-Z').querySelector('img')).toBeNull();
    expect(screen.getByTestId('gl-trame-indice-G').textContent).toBe('Sa forêt est coupée.');
    expect(screen.queryByTestId('gl-trame-lecon')).toBeNull();
    fireEvent.click(screen.getByTestId('gl-trame-tuile-bouton-G'));
    fireEvent.click(screen.getByTestId('gl-trame-ranger-vers-en_danger'));
    fireEvent.click(screen.getByTestId('gl-trame-tuile-bouton-Z'));
    fireEvent.click(screen.getByTestId('gl-trame-ranger-vers-pas_menace'));
    expect(screen.getByTestId('gl-trame-range-G')).toBeTruthy();
    // Rangées, mais pas vérifiées : pas de leçon.
    await waitFor(() => expect(apiGlMock.mock.calls.filter((c) => c[1] === 'PUT')).toHaveLength(1));
    expect(screen.queryByTestId('gl-trame-lecon')).toBeNull();
    await waitFor(() => expect(screen.getByTestId('gl-trame-verifier').disabled).toBe(false));
    fireEvent.click(screen.getByTestId('gl-trame-verifier'));
    await waitFor(() => screen.getByTestId('gl-trame-lecon'));
    expect(screen.queryByTestId('gl-trame-mesures')).toBeNull();
    fireEvent.click(screen.getByTestId('gl-trame-lecon-lue'));
    await waitFor(() => screen.getByTestId('gl-trame-mesures'));
    expect(screen.getByText(/signalée par une Licorne/)).toBeTruthy();
    fireEvent.click(screen.getByTestId('gl-trame-mesure-G-M1'));
    await waitFor(() => expect(dernierPut()[2].etat.mesures).toEqual({ G: ['M1'] }));
  });

  test('Le bon pays : l’indice de chaque carte, les pays en colonnes ; consigne au « tu »', async () => {
    apiGlMock.mockResolvedValue({
      defi: ranger({
        libelle: 'Le bon pays',
        titre: 'Le bon pays',
        unite: 'pays:p1',
        famille: 'pays',
        consigne: "Lis l'indice de chaque carte, puis range-la dans le pays où elle vit.",
        cartes: [{ code: 'SP1', nom: 'Okapi', indice: 'Vit seul et discret.', generique: false }],
        categories: [
          { code: 'jungle_afc', nom: 'Jungle d’Afrique centrale', aide: null },
          { code: 'savane', nom: 'Savane tropicale', aide: null },
        ],
      }),
    });
    render(<GLDefiPlayer gameId={7} cible={{ type: 'ranger', unite: 'pays:p1' }} />);
    await waitFor(() => screen.getByTestId('gl-trame-indice-SP1'));
    expect(screen.getByTestId('gl-trame-indice-SP1').textContent).toBe('Vit seul et discret.');
    expect(screen.getByTestId('gl-trame-ranger-vers-savane').textContent).toBe('Savane tropicale');
    expect(screen.getByTestId('gl-defi-consigne').textContent).toBe(
      'Lis l’indice de chaque carte, puis range-la dans le pays où elle vit.',
    );
  });

  test('Les fils de l’adaptation : le plateau de flèches, la consigne de la veillée, le critère', async () => {
    apiGlMock.mockResolvedValue({
      defi: {
        ...retisser(),
        type: 'adaptation',
        libelle: 'Les fils de l’adaptation',
        titre: "Les fils de l'adaptation · Savane",
        unite: 'adaptation:savane',
        niveau: null,
        consigne: 'Relie chaque contrainte du milieu au problème qu’elle pose.',
        critere: 'Chaque contrainte du milieu mène à son problème.',
        cartes: [
          { code: 'A', nom: 'La saison sèche dure', role: 'fil' },
          { code: 'B', nom: 'Il faut trouver de l’eau', role: 'fil' },
        ],
      },
    });
    render(<GLDefiPlayer gameId={7} cible={{ type: 'adaptation', unite: 'adaptation:savane' }} />);
    await waitFor(() => screen.getByTestId('gl-trame-board'));
    expect(screen.getByRole('heading', { level: 4 }).textContent).toBe(
      "Les fils de l'adaptation · Savane",
    );
    expect(screen.getByTestId('gl-defi-consigne').textContent).toBe(
      'Relie chaque contrainte du milieu au problème qu’elle pose, puis à l’espèce qui a la solution.',
    );
    expect(screen.getByTestId('gl-defi-critere').textContent).toBe(
      'Pour finir\u00a0: chaque contrainte du milieu mène à son problème.',
    );
    // Une carte de texte : le nom seul, sans icône ni rôle.
    expect(screen.getByTestId('gl-trame-carte-A').textContent).toBe('La saison sèche dure');
  });
});

describe('états de vérification (pur)', () => {
  const t = textesVeillee('vous');
  test('ranger, altérée, Réparer : tout placé ; fils : une flèche au moins', () => {
    const r = ranger();
    expect(etatDeVerification(r, { rangement: { SP1: 'producteur' } }, t)).toMatchObject({
      pret: false,
      compteur: '1 sur 2 placées',
      toutPlacer: true,
    });
    expect(
      etatDeVerification(r, { rangement: { SP1: 'producteur', SP2: 'consommateur' } }, t).pret,
    ).toBe(true);
    expect(etatDeVerification(retisser(), { fleches: [] }, t)).toMatchObject({
      pret: false,
      compteur: '0 flèches posées',
      toutPlacer: false,
    });
    expect(t.toutPlacer).toBe('Placez toutes les cartes avant de vérifier.');
    expect(t.manquent(1)).toBe('Il manque encore un lien.');
    expect(t.manquent(3)).toBe('Il manque encore 3 liens.');
    expect(decoderEntites('A. Semadi, &amp; B. Faye')).toBe('A. Semadi, & B. Faye');
    expect(decoderEntites('&amp;amp; &#233;t&#xE9;')).toBe('&amp; été');
  });
});

describe('GLDefisView — la veillée (DEC-133, DEC-135)', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
  });

  const liste = {
    actifs: true,
    mode: 'individuel',
    tourOuvert: false,
    defiDuSoir: { type: 'retisser', unite: 'savane:7' },
    delaiDebatSecondes: 0,
    types: [{ type: 'retisser', libelle: 'Retisser' }],
    defis: [
      {
        type: 'retisser',
        unite: 'savane:5',
        biomeNom: 'Savane',
        niveau: 5,
        disponible: true,
        statut: 'reussi',
        defiId: 4,
      },
      {
        type: 'retisser',
        unite: 'savane:7',
        biomeNom: 'Savane',
        niveau: 7,
        disponible: true,
        statut: null,
        defiId: null,
      },
      {
        type: 'retisser',
        unite: 'savane:9',
        biomeNom: 'Savane',
        niveau: 9,
        disponible: false,
        statut: null,
        defiId: null,
      },
      {
        type: 'retisser',
        unite: 'savane:12',
        biomeNom: 'Savane',
        niveau: 12,
        disponible: false,
        statut: null,
        defiId: null,
      },
    ],
    pages: { utilisees: 1, plafond: 2 },
    aReparer: [{ code: 'SP1', nom: 'Gorille' }],
  };

  test('série de pages épuisée : aucune page promise avant de vérifier', async () => {
    apiGlMock.mockResolvedValue({ ...liste, pages: { utilisees: 0, plafond: 2, epuisees: true } });
    render(<GLDefisView gameId={7} />);
    await waitFor(() => screen.getByTestId('gl-defis'));
    expect(screen.queryByTestId('gl-defis-pages')).toBeNull();
    expect(screen.getByTestId('gl-defis').textContent).not.toMatch(/cette semaine/);
  });

  test('le défi du soir et « Commencer » ; « Autres défis » ; aucun niveau fermé, seul le prochain', async () => {
    apiGlMock.mockResolvedValue(liste);
    render(<GLDefisView gameId={7} />);
    await waitFor(() => screen.getByTestId('gl-defis'));
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/defis');
    const soir = screen.getByTestId('gl-veillee-soir');
    expect(soir.querySelector('h3').textContent).toBe('Le défi du soir');
    expect(screen.getByTestId('gl-veillee-soir-nom').textContent).toBe(
      'Retisser · Savane · 7\u00a0cartes',
    );
    expect(screen.getByTestId('gl-veillee-commencer').textContent).toBe('Commencer');
    const tiroir = screen.getByTestId('gl-veillee-tiroir');
    expect(tiroir.querySelector('summary').textContent).toBe('Autres défis');
    // Le défi du soir n'est pas répété dans le tiroir ; les niveaux fermés n'y sont pas.
    expect(screen.queryByTestId('gl-defi-ouvrir-retisser-savane:7')).toBeNull();
    expect(screen.getByTestId('gl-defi-ouvrir-retisser-savane:5')).toBeTruthy();
    expect(screen.queryByTestId('gl-defi-ouvrir-retisser-savane:9')).toBeNull();
    expect(screen.queryByTestId('gl-defi-ouvrir-retisser-savane:12')).toBeNull();
    expect(screen.getAllByTestId('gl-veillee-prochain')).toHaveLength(1);
    expect(screen.getByTestId('gl-veillee-prochain').textContent).toBe(
      'Prochain niveau : 9 cartes',
    );
    expect(screen.getByTestId('gl-defis').textContent).not.toMatch(/s’ouvre quand|verrouill/);
    // M8 : une seule limite de veillée — l'écran dit ce qu'il reste, pas un score.
    expect(screen.getByTestId('gl-defis-pages').textContent).toBe(
      'Encore 1 page possible cette semaine.',
    );
    expect(screen.getByTestId('gl-defis-a-reparer').textContent).toContain('Gorille');
    expect(screen.getByTestId('gl-defis').textContent).not.toMatch(/classement|rang|score/i);
    apiGlMock.mockResolvedValue({ defi: retisser({ unite: 'savane:7', niveau: 7 }) });
    fireEvent.click(screen.getByTestId('gl-veillee-commencer'));
    await waitFor(() => screen.getByTestId('gl-defi'));
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/defis', 'POST', {
      type: 'retisser',
      unite: 'savane:7',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Retour aux défis' }));
    expect(screen.queryByTestId('gl-defi')).toBeNull();
  });

  test('tout est réussi : pas de défi du soir, le tiroir ouvert', async () => {
    apiGlMock.mockResolvedValue({ ...liste, defiDuSoir: null });
    render(<GLDefisView gameId={7} />);
    await waitFor(() => screen.getByTestId('gl-defis'));
    expect(screen.queryByTestId('gl-veillee-soir')).toBeNull();
    expect(screen.getByTestId('gl-veillee-tiroir').hasAttribute('open')).toBe(true);
  });

  test('équipe pendant un tour : les défis attendent ; partie hors « Tenir » ou défis fermés : un mot, sans erreur', async () => {
    apiGlMock.mockResolvedValue({
      ...liste,
      mode: 'equipe',
      tourOuvert: true,
      pages: { utilisees: null, plafond: 2 },
    });
    const { unmount } = render(<GLDefisView gameId={7} />);
    await waitFor(() => screen.getByTestId('gl-defis-attendre'));
    expect(screen.getByTestId('gl-veillee-commencer').disabled).toBe(true);
    expect(screen.getByTestId('gl-defi-ouvrir-retisser-savane:5').disabled).toBe(true);
    expect(screen.queryByTestId('gl-defis-pages')).toBeNull();
    // L'équipe : le rappel au « vous ».
    expect(
      screen.getByText('Un défi réussi compte pour chaque membre présent de l’équipe.'),
    ).toBeTruthy();
    unmount();
    apiGlMock.mockRejectedValue(erreur(409, { code: 'TENIR_DISABLED', error: 'pas tenir' }));
    render(<GLDefisView gameId={7} />);
    await waitFor(() => screen.getByTestId('gl-defis-fermes'));
    expect(document.querySelector('.gl-error-banner')).toBeNull();
  });

  test('le prof lance pour une équipe : la liste et le défi portent son teamId', async () => {
    apiGlMock.mockResolvedValue({ ...liste, mode: 'equipe', tourOuvert: true });
    render(<GLDefisView gameId={7} teamId={12} />);
    await waitFor(() => screen.getByTestId('gl-defis'));
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/defis?teamId=12');
    // Le prof n'attend pas la fin du tour.
    expect(screen.queryByTestId('gl-defis-attendre')).toBeNull();
    apiGlMock.mockResolvedValue({ defi: retisser({ mode: 'equipe' }) });
    fireEvent.click(screen.getByTestId('gl-veillee-commencer'));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/defis', 'POST', {
        type: 'retisser',
        unite: 'savane:7',
        teamId: 12,
      }),
    );
  });

  test('« ranger » se range en deux rubriques du tiroir, une par famille', async () => {
    apiGlMock.mockResolvedValue({
      actifs: true,
      mode: 'individuel',
      tourOuvert: false,
      defiDuSoir: null,
      pages: { utilisees: 0, plafond: 4 },
      types: [
        { type: 'ranger', famille: 'role', libelle: 'Le bon rôle' },
        { type: 'ranger', famille: 'pays', libelle: 'Le bon pays' },
        { type: 'adaptation', libelle: 'Les fils de l’adaptation' },
      ],
      defis: [
        {
          type: 'ranger',
          famille: 'role',
          unite: 'role:savane',
          titre: 'Le bon rôle · Savane',
          plateau: 1,
          disponible: true,
          statut: null,
        },
        {
          type: 'ranger',
          famille: 'pays',
          unite: 'pays:p1',
          titre: 'Le bon pays',
          plateau: 1,
          disponible: true,
          statut: 'reussi',
        },
        {
          type: 'adaptation',
          unite: 'adaptation:savane',
          titre: "Les fils de l'adaptation · Savane",
          plateau: 1,
          disponible: true,
          statut: null,
        },
      ],
      aReparer: [],
    });
    render(<GLDefisView gameId={7} />);
    await waitFor(() => screen.getByTestId('gl-defis'));
    const role = document.querySelector('[data-type="ranger"][data-famille="role"]');
    const pays = document.querySelector('[data-type="ranger"][data-famille="pays"]');
    expect(role.querySelector('h5').textContent).toBe('Le bon rôle');
    expect(role.querySelectorAll('li')).toHaveLength(1);
    expect(screen.getByTestId('gl-defi-ouvrir-ranger-role:savane').textContent).toBe('Savane');
    expect(pays.querySelectorAll('li')).toHaveLength(1);
    expect(screen.getByTestId('gl-defi-ouvrir-ranger-pays:p1').textContent).toContain('Monde 1');
    expect(screen.getByTestId('gl-defi-ouvrir-adaptation-adaptation:savane').textContent).toBe(
      'Savane',
    );
  });

  test('purs : le tiroir sans le défi du soir, un seul prochain niveau ; les lignes d’Olu de la veillée', () => {
    const { ouverts, prochain } = defisDuTiroir(liste.defis, liste.defiDuSoir);
    expect(ouverts.map((d) => d.unite)).toEqual(['savane:5']);
    expect(prochain.unite).toBe('savane:9');
    const lignes = [
      { id: 'olu-105', moment: 'veillee', expression: 'joie', texte: 'La veillée commence.' },
      { id: 'olu-106', moment: 'veillee', expression: 'pensif', texte: 'On vérifie ensemble.' },
      { id: 'olu-1', moment: 'ouverture', texte: 'Autre.' },
    ];
    expect(ligneOluVeillee(lignes, 'ouverture')).toMatchObject({
      id: 'olu-105',
      moment: 'veillee',
    });
    expect(ligneOluVeillee(lignes, 'defi')).toMatchObject({ id: 'olu-106' });
    expect(ligneOluVeillee([], 'defi')).toBeNull();
  });
});

// Ensemble unifié (M21) : « Le bon rôle », « Le bon pays », « Les fils de l'adaptation ».
function ranger(extra = {}) {
  return {
    id: 9,
    type: 'ranger',
    libelle: 'Le bon rôle',
    consigne: 'Range chaque être vivant selon son rôle dans la Trame.',
    unite: 'role:savane',
    mode: 'individuel',
    statut: 'en_cours',
    revision: 0,
    indices: 0,
    titre: 'Le bon rôle · Savane',
    niveau: null,
    famille: 'role',
    cartes: [
      { code: 'SP1', nom: 'Herbe à éléphant', indice: null, generique: false },
      { code: 'SP2', nom: 'Zèbre des plaines', indice: null, generique: false },
    ],
    categories: [
      { code: 'producteur', nom: 'Producteur', aide: 'fabrique sa matière avec la lumière' },
      { code: 'consommateur', nom: 'Consommateur', aide: null },
    ],
    rangement: {},
    rangementVerifie: [],
    verifications: 0,
    complet: false,
    bilan: null,
    ...extra,
  };
}

describe('GLDefiPlayer — la veillée s’anime', () => {
  let animations;
  beforeEach(() => {
    apiGlMock.mockReset();
    animations = brancherLesAnimations();
  });
  afterEach(() => animations.debrancher());
  const CIBLE = { type: 'retisser', unite: 'savane:5' };
  const fleche = { de: 'P', vers: 'H' };

  test('les cartes se posent à l’ouverture ; un toucher les pose toutes, sans en jouer une', async () => {
    apiGlMock.mockResolvedValue({ defi: retisser() });
    render(<GLDefiPlayer gameId={1} cible={CIBLE} />);
    const defi = await screen.findByTestId('gl-trame-board');
    expect(defi.closest('.gl-defi')).toHaveClass('is-pose');
    // Pendant la pose, une carte ne reçoit pas le doigt (`pointer-events`) : c'est le défi qui l'a.
    fireEvent.pointerDown(screen.getByTestId('gl-defi'));
    expect(screen.getByTestId('gl-defi')).not.toHaveClass('is-pose');
    expect(screen.getByTestId('gl-trame-carte-P')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByTestId('gl-trame-carte-P'));
    expect(screen.getByTestId('gl-trame-carte-P')).toHaveAttribute('aria-pressed', 'true');
  });

  test('une flèche ne se retrace pas quand son verdict arrive ; la réussite se déroule', async () => {
    apiGlMock.mockImplementation(async (path, method, body) => {
      if (method === 'POST') {
        return { defi: retisser({ fleches: [{ ...fleche, classement: 'posee', message: '' }] }) };
      }
      return {
        defi: retisser({
          revision: body.revision + 1,
          statut: 'reussi',
          fleches: [{ ...fleche, classement: 'trouvee', message: 'Lien trouvé.' }],
        }),
        reussite: { premiere: true },
      };
    });
    render(<GLDefiPlayer gameId={1} cible={CIBLE} />);
    await screen.findByTestId('gl-trame-board');
    const trait = document.querySelector('.gl-trame-trait');
    fireEvent.click(screen.getByTestId('gl-trame-verifier'));
    const reussite = await screen.findByTestId('gl-defi-reussi');
    expect(document.querySelector('.gl-trame-trait')).toBe(trait);
    expect(trait).toHaveClass('is-trouvee');
    expect(animations.jouees.some((a) => a.el === reussite)).toBe(true);
    expect(screen.getByTestId('gl-defi')).not.toHaveClass('est-rouvert');
  });

  test('un défi déjà réussi qu’on rouvre ne rejoue rien', async () => {
    apiGlMock.mockResolvedValue({ defi: retisser({ statut: 'reussi' }) });
    render(<GLDefiPlayer gameId={1} cible={CIBLE} />);
    await screen.findByTestId('gl-defi-reussi');
    expect(screen.getByTestId('gl-defi')).not.toHaveClass('is-pose');
    expect(screen.getByTestId('gl-defi')).toHaveClass('est-rouvert');
    expect(animations.jouees).toHaveLength(0);
  });
});
