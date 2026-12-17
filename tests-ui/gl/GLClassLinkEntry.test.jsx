import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import {
  GLClassLinkEntry,
  formatDecompte,
} from '../../src/gl/components/tenir/GLClassLinkEntry.jsx';

const apiGlMock = vi.fn();
const demandeMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  apiGLAvecJeton: (...args) => demandeMock(...args),
}));

const ouverture = {
  className: 'Sixième B',
  game: { id: 7, name: 'Partie du jeudi', status: 'live' },
  teams: [
    { teamId: 11, name: 'Gnomes A', type: 'gnome', mascotId: null, color: '#65a30d' },
    { teamId: 12, name: 'Licornes A', type: 'unicorn', mascotId: null, color: '#a855f7' },
  ],
  phase: 'jeu',
};

describe('GLClassLinkEntry — « J’ai le code de la classe »', () => {
  // Accolades obligatoires : `mockReset()` renvoie le mock, et vitest rappellerait la valeur
  // renvoyée par `beforeEach` comme une fonction de nettoyage.
  beforeEach(() => {
    apiGlMock.mockReset();
    demandeMock.mockReset();
  });

  // Lot `mascottes-2` : les pions peints de l'équipe, au choix comme à l'attente.
  test('mascottes peintes : image servie avec l’équipe, au choix et pendant l’attente', async () => {
    apiGlMock
      .mockResolvedValueOnce({
        ...ouverture,
        teams: [
          { ...ouverture.teams[0], mascotId: 'srv-g', mascotImage: '/img/gnome.png' },
          { ...ouverture.teams[1], mascotId: 'srv-l', mascotImage: null },
        ],
      })
      .mockResolvedValueOnce({
        token: 'jeton',
        enAttente: true,
        demandeExpireDansSecondes: 120,
        gameId: 7,
        teamId: 11,
        teamName: 'Gnomes A',
      });
    demandeMock.mockResolvedValue({ statut: 'en_attente' });
    render(<GLClassLinkEntry initialToken="jeton-classe" onSession={vi.fn()} />);
    const gnomes = await screen.findByTestId('gl-class-link-team-11');
    expect(gnomes.querySelector('img')).toHaveAttribute('src', '/img/gnome.png');
    expect(gnomes.querySelector('.gl-mascot-avatar').getAttribute('data-gl-mascot-render')).toBe(
      'pack',
    );
    // Sans image servie : la silhouette, en repli.
    const licornes = screen.getByTestId('gl-class-link-team-12');
    expect(licornes.querySelector('.gl-mascot-avatar').getAttribute('data-gl-mascot-render')).toBe(
      'fallback',
    );
    fireEvent.click(gnomes);
    const attente = await screen.findByTestId('gl-class-link-attente');
    expect(attente.querySelector('img')).toHaveAttribute('src', '/img/gnome.png');
  });

  test('code saisi → équipes de la classe → mascotte touchée → demande → acceptée → session d’équipe', async () => {
    apiGlMock.mockResolvedValueOnce(ouverture).mockResolvedValueOnce({
      token: 'jeton',
      enAttente: true,
      demandeExpireDansSecondes: 120,
      gameId: 7,
      teamId: 12,
      teamName: 'Licornes A',
      className: 'Sixième B',
    });
    // La tablette attend : un appareil de l'équipe, ou le prof, l'accepte.
    demandeMock.mockResolvedValueOnce({ statut: 'en_attente' }).mockResolvedValue({
      statut: 'acceptee',
    });
    const onSession = vi.fn();
    render(<GLClassLinkEntry onSession={onSession} />);

    const champ = screen.getByTestId('gl-class-link-code');
    const continuer = screen.getByRole('button', { name: 'Continuer' });
    expect(continuer.disabled).toBe(true);
    fireEvent.change(champ, { target: { value: 'abcd-efgh' } });
    expect(champ.value).toBe('ABCDEFGH');
    fireEvent.click(continuer);

    await waitFor(() => screen.getByText('Touchez la mascotte de votre équipe.'));
    // La classe seule : jamais le nom de la partie (coherence-1, étape 4).
    expect(screen.getByText('Sixième B')).toBeTruthy();
    expect(screen.queryByText(/Partie du jeudi/)).toBeNull();
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/class-link/open', 'POST', {
      code: 'ABCDEFGH',
    });
    expect(screen.getByText('Sixième B')).toBeTruthy();
    // Une cible par équipe, large : la tablette se touche, elle ne se saisit pas.
    fireEvent.click(screen.getByTestId('gl-class-link-team-12'));
    const attente = await screen.findByTestId('gl-class-link-attente');
    // `DEC-112` : le texte mot pour mot, avec le décompte réel de la demande (2 min).
    expect(attente.textContent).toMatch(/Licornes A/);
    expect(attente.textContent).toMatch(
      /Votre demande attend une réponse\. Elle s’éteint dans 0[12]:[0-5]\d ; touchez alors votre équipe pour la renvoyer\./,
    );
    expect(screen.getByTestId('gl-class-link-decompte').textContent).toMatch(/^(02:00|01:5\d)$/);
    expect(onSession).not.toHaveBeenCalled();
    await waitFor(() => expect(onSession).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(demandeMock).toHaveBeenCalledWith('/api/gl/class-link/demande', 'jeton');
    expect(apiGlMock).toHaveBeenLastCalledWith('/api/gl/class-link/session', 'POST', {
      code: 'ABCDEFGH',
      teamId: 12,
    });
    const session = onSession.mock.calls[0][0];
    expect(session.token).toBe('jeton');
    expect(session.auth.userType).toBe('gl_guest');
    expect(session.auth.teamSession).toEqual({ gameId: 7, teamId: 12 });
  });

  test.each([
    ['refusee', /n’a pas été acceptée/],
    ['expiree', /^Votre demande s’est éteinte\. Touchez votre équipe pour la renvoyer\.$/],
  ])('demande %s : retour au choix de l’équipe, avec quoi faire', async (statut, message) => {
    apiGlMock.mockResolvedValueOnce(ouverture).mockResolvedValueOnce({
      token: 'jeton',
      enAttente: true,
      gameId: 7,
      teamId: 11,
      teamName: 'Gnomes A',
    });
    demandeMock.mockResolvedValue({ statut });
    const onSession = vi.fn();
    render(<GLClassLinkEntry initialToken="jeton-du-qr" onSession={onSession} />);
    fireEvent.click(await screen.findByTestId('gl-class-link-team-11'));
    await waitFor(() => screen.getByText(message));
    expect(screen.queryByTestId('gl-class-link-attente')).toBeNull();
    expect(screen.getByTestId('gl-class-link-team-11')).toBeTruthy();
    expect(onSession).not.toHaveBeenCalled();
  });

  test('QR scanné : le jeton de l’adresse ouvre directement le choix de l’équipe', async () => {
    apiGlMock.mockResolvedValueOnce(ouverture);
    render(<GLClassLinkEntry initialToken="jeton-du-qr" onSession={vi.fn()} />);
    await waitFor(() => screen.getByTestId('gl-class-link-team-11'));
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/class-link/open', 'POST', {
      token: 'jeton-du-qr',
    });
    expect(screen.queryByTestId('gl-class-link-code')).toBeNull();
    // `DEC-112` : plus de bouton « Actualiser », et la matière de la table de jeu.
    expect(screen.queryByRole('button', { name: 'Actualiser' })).toBeNull();
    expect(screen.getByTestId('gl-class-link').classList.contains('gl-table')).toBe(true);
  });

  test('table de jeu éteinte par les modules : pas de matière', async () => {
    apiGlMock.mockResolvedValueOnce(ouverture);
    render(
      <GLClassLinkEntry
        initialToken="jeton-du-qr"
        onSession={vi.fn()}
        modules={{ tableDeJeuEnabled: false }}
      />,
    );
    await waitFor(() => screen.getByTestId('gl-class-link-team-11'));
    expect(screen.getByTestId('gl-class-link').classList.contains('gl-table')).toBe(false);
  });

  test('aucune partie en cours : message d’attente, aucun bouton d’équipe', async () => {
    apiGlMock.mockResolvedValueOnce({ className: 'Sixième B', game: null, teams: [], phase: null });
    render(<GLClassLinkEntry initialToken="jeton" onSession={vi.fn()} />);
    await waitFor(() => screen.getByText(/Aucune partie n’est en cours/));
    expect(screen.queryByText('Touchez la mascotte de votre équipe.')).toBeNull();
  });

  test('panne réseau : la phrase vouvoie l’équipe, même avec un compte resté dans le navigateur', async () => {
    // Ce qu'`apiGL` rend pour un compte élève (« tu »), puis pour un compte de prof.
    for (const phrase of [
      'Pas de réseau pour l’instant. Réessaie dans un moment ; si ça dure, préviens ton professeur.',
      'Pas de réseau pour l’instant : le serveur ne répond pas. Réessayez dans un moment ; si ça ' +
        'dure, vérifiez la connexion de l’établissement — le site peut aussi être en maintenance.',
    ]) {
      apiGlMock.mockReset();
      apiGlMock.mockRejectedValueOnce(new Error(phrase));
      const { unmount } = render(<GLClassLinkEntry onSession={vi.fn()} />);
      fireEvent.change(screen.getByTestId('gl-class-link-code'), { target: { value: 'ABCDEFGH' } });
      fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
      await waitFor(() =>
        screen.getByText(
          'Pas de réseau pour l’instant. Réessayez dans un moment ; si ça dure, prévenez le prof.',
        ),
      );
      expect(screen.queryByText(/préviens ton professeur|connexion de l’établissement/)).toBeNull();
      unmount();
    }
  });

  test('code inconnu : le message du serveur, et on peut ressaisir', async () => {
    apiGlMock.mockRejectedValueOnce(new Error('Ce code de classe n’est pas reconnu.'));
    const onCancel = vi.fn();
    render(
      <GLClassLinkEntry onSession={vi.fn()} onCancel={onCancel} notice="Tablette déconnectée." />,
    );
    expect(screen.getByText('Tablette déconnectée.')).toBeTruthy();
    fireEvent.change(screen.getByTestId('gl-class-link-code'), { target: { value: 'ZZZZZZZZ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    await waitFor(() => screen.getByText('Ce code de classe n’est pas reconnu.'));
    expect(screen.getByTestId('gl-class-link-code')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retour à la connexion' }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('GLClassLinkEntry — la liste et le décompte vivent seuls (DEC-112)', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    demandeMock.mockReset();
    // Horloge entièrement simulée : la charge de la machine ne change rien au résultat.
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('formatDecompte : mm:ss, jamais négatif', () => {
    expect(formatDecompte(120)).toBe('02:00');
    expect(formatDecompte(119.2)).toBe('02:00');
    expect(formatDecompte(59)).toBe('00:59');
    expect(formatDecompte(0)).toBe('00:00');
    expect(formatDecompte(-4)).toBe('00:00');
    expect(formatDecompte(undefined)).toBe('00:00');
  });

  test('la liste des équipes se relit seule, sans bouton', async () => {
    const plusTard = {
      ...ouverture,
      teams: [
        ...ouverture.teams,
        { teamId: 13, name: 'Gnomes B', type: 'gnome', mascotId: null, color: '#ca8a04' },
      ],
    };
    apiGlMock.mockResolvedValueOnce(ouverture).mockResolvedValue(plusTard);
    render(<GLClassLinkEntry initialToken="jeton-du-qr" onSession={vi.fn()} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId('gl-class-link-team-11')).toBeTruthy();
    expect(screen.queryByTestId('gl-class-link-team-13')).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByTestId('gl-class-link-team-13')).toBeTruthy();
    expect(apiGlMock).toHaveBeenLastCalledWith('/api/gl/class-link/open', 'POST', {
      token: 'jeton-du-qr',
    });
  });

  test('le décompte de la demande descend chaque seconde', async () => {
    apiGlMock.mockResolvedValueOnce(ouverture).mockResolvedValueOnce({
      token: 'jeton',
      enAttente: true,
      demandeExpireDansSecondes: 120,
      gameId: 7,
      teamId: 11,
      teamName: 'Gnomes A',
    });
    demandeMock.mockResolvedValue({ statut: 'en_attente' });
    render(<GLClassLinkEntry initialToken="jeton-du-qr" onSession={vi.fn()} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    fireEvent.click(screen.getByTestId('gl-class-link-team-11'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId('gl-class-link-attente')).toBeTruthy();
    expect(screen.getByTestId('gl-class-link-decompte').textContent).toBe('02:00');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(screen.getByTestId('gl-class-link-decompte').textContent).toBe('01:30');
  });
});
