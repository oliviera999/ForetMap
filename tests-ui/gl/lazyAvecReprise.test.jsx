import { Suspense, useState } from 'react';
import { describe, test, expect, vi, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import {
  GLMonteQuandOuvert,
  GLMorceauIndisponible,
  lazyAvecReprise,
  morceauADemande,
  PRECHARGE_APRES_MS,
  useGlPrechargeAuRepos,
} from '../../src/gl/utils/lazyAvecReprise.jsx';
import { importerAvecReprise, REPRISES_DU_MORCEAU } from '../../src/shared/importerAvecReprise.js';

const sansAttendre = { attendre: () => Promise.resolve(), delaiMaxMs: 0 };

function Section() {
  return <p>section chargée</p>;
}

function monter(Composant) {
  return render(
    <Suspense fallback={<p>Chargement de la section…</p>}>
      <Composant />
    </Suspense>,
  );
}

describe('lazyAvecReprise — un morceau qui ne se charge pas (K8)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  test('un échec passager : nouvelle tentative, la section s’affiche', async () => {
    const charger = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'))
      .mockResolvedValue({ default: Section });
    monter(lazyAvecReprise(charger, sansAttendre));
    expect(await screen.findByText('section chargée')).toBeInTheDocument();
    expect(charger).toHaveBeenCalledTimes(2);
  });

  test('toutes les tentatives échouent : message de mise à jour et « Recharger », plus de « Chargement… »', async () => {
    const charger = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    monter(lazyAvecReprise(charger, sansAttendre));
    const message = await screen.findByTestId('gl-morceau-indisponible');
    expect(message).toHaveTextContent('L’application vient d’être mise à jour');
    expect(screen.queryByText('Chargement de la section…')).toBeNull();
    expect(charger).toHaveBeenCalledTimes(1 + REPRISES_DU_MORCEAU);
    expect(screen.getByRole('button', { name: 'Recharger' })).toBeInTheDocument();
  });

  test('« Recharger » recharge la page', () => {
    const recharger = vi.fn();
    render(<GLMorceauIndisponible onRecharger={recharger} />);
    fireEvent.click(screen.getByRole('button', { name: 'Recharger' }));
    expect(recharger).toHaveBeenCalledTimes(1);
  });

  test('appareil hors ligne : la phrase parle du réseau, pas d’une mise à jour', () => {
    render(<GLMorceauIndisponible horsLigne />);
    const message = screen.getByTestId('gl-morceau-indisponible');
    expect(message).toHaveTextContent('Pas de réseau pour l’instant.');
    expect(message).not.toHaveTextContent('mise à jour');
    expect(screen.getByRole('button', { name: 'Recharger' })).toBeInTheDocument();
  });

  test('un chargement qui pend est abandonné, puis retenté', async () => {
    const charger = vi
      .fn()
      .mockImplementationOnce(() => new Promise(() => {}))
      .mockResolvedValue({ default: Section });
    const module = await importerAvecReprise(charger, {
      attendre: () => Promise.resolve(),
      delaiMaxMs: 20,
    });
    expect(module.default).toBe(Section);
    expect(charger).toHaveBeenCalledTimes(2);
  });

  test('les pauses entre deux tentatives suivent la liste', async () => {
    const attendre = vi.fn().mockResolvedValue();
    const charger = vi.fn().mockRejectedValue(new Error('non'));
    await expect(
      importerAvecReprise(charger, { attendre, pauses: [10, 30], delaiMaxMs: 0 }),
    ).rejects.toThrow('non');
    expect(attendre.mock.calls.map((c) => c[0])).toEqual([10, 30]);
  });
});

describe('morceauADemande — ce qui ne sert pas au premier écran (lot allege-2)', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function Panneau({ titre }) {
    return <p>{titre}</p>;
  }

  test('un décor qui ne vient pas : son repli, aucun message par-dessus la carte', async () => {
    const charger = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const Decor = morceauADemande(charger, sansAttendre, () => <i data-testid="repli" />);
    monter(Decor);
    expect(await screen.findByTestId('repli')).toBeInTheDocument();
    expect(charger).toHaveBeenCalledTimes(1 + REPRISES_DU_MORCEAU);
    expect(screen.queryByTestId('gl-morceau-indisponible')).toBeNull();
  });

  test('préchargé, il se rend tout de suite, sans repli d’attente', async () => {
    const charger = vi.fn().mockResolvedValue({ default: Panneau });
    const Morceau = morceauADemande(charger, sansAttendre);
    await expect(Morceau.precharger()).resolves.toBe(true);
    render(
      <Suspense fallback={<p>en attente</p>}>
        <Morceau titre="La question" />
      </Suspense>,
    );
    // Rendu synchrone : aucune attente, le repli ne paraît jamais.
    expect(screen.getByText('La question')).toBeInTheDocument();
    expect(screen.queryByText('en attente')).toBeNull();
    expect(charger).toHaveBeenCalledTimes(1);
  });

  test('pas encore chargé : un seul chargement, partagé avec le préchargement', async () => {
    const charger = vi.fn().mockResolvedValue({ default: Panneau });
    const Morceau = morceauADemande(charger, sansAttendre);
    render(
      <Suspense fallback={<p>en attente</p>}>
        <Morceau titre="La fiche" />
      </Suspense>,
    );
    Morceau.precharger();
    expect(await screen.findByText('La fiche')).toBeInTheDocument();
    expect(charger).toHaveBeenCalledTimes(1);
  });

  test('monté avant la fin du chargement, il n’est jamais remonté ensuite (état gardé)', async () => {
    let montages = 0;
    function Compteur({ titre }) {
      const [n] = useState(() => {
        montages += 1;
        return montages;
      });
      return (
        <p>
          {titre} #{n}
        </p>
      );
    }
    const Morceau = morceauADemande(vi.fn().mockResolvedValue({ default: Compteur }), sansAttendre);
    const { rerender } = render(
      <Suspense fallback={null}>
        <Morceau titre="La question" />
      </Suspense>,
    );
    expect(await screen.findByText('La question #1')).toBeInTheDocument();
    rerender(
      <Suspense fallback={null}>
        <Morceau titre="La question, relue" />
      </Suspense>,
    );
    expect(screen.getByText('La question, relue #1')).toBeInTheDocument();
    expect(montages).toBe(1);
  });

  test('un préchargement raté ne lève pas, et le montage réessaie', async () => {
    const charger = vi
      .fn()
      .mockRejectedValueOnce(new Error('réseau'))
      .mockRejectedValueOnce(new Error('réseau'))
      .mockRejectedValueOnce(new Error('réseau'))
      .mockResolvedValue({ default: Panneau });
    const Morceau = morceauADemande(charger, sansAttendre);
    await expect(Morceau.precharger()).resolves.toBe(false);
    render(
      <Suspense fallback={null}>
        <Morceau titre="Le mot" />
      </Suspense>,
    );
    expect(await screen.findByText('Le mot')).toBeInTheDocument();
  });

  test('échec définitif : « Recharger », comme lazyAvecReprise', async () => {
    const Morceau = morceauADemande(
      vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
      sansAttendre,
    );
    render(
      <Suspense fallback={null}>
        <Morceau />
      </Suspense>,
    );
    expect(await screen.findByTestId('gl-morceau-indisponible')).toBeInTheDocument();
  });

  test('GLMonteQuandOuvert : rien ni chargé ni rendu avant la première ouverture, puis gardé monté', async () => {
    const charger = vi.fn().mockResolvedValue({
      default: ({ open }) => (open ? <p>ouvert</p> : <p>fermé, encore monté</p>),
    });
    const Morceau = morceauADemande(charger, sansAttendre);
    const { rerender } = render(
      <GLMonteQuandOuvert ouvert={false}>
        <Morceau open={false} />
      </GLMonteQuandOuvert>,
    );
    expect(charger).not.toHaveBeenCalled();
    rerender(
      <GLMonteQuandOuvert ouvert>
        <Morceau open />
      </GLMonteQuandOuvert>,
    );
    expect(await screen.findByText('ouvert')).toBeInTheDocument();
    rerender(
      <GLMonteQuandOuvert ouvert={false}>
        <Morceau open={false} />
      </GLMonteQuandOuvert>,
    );
    expect(screen.getByText('fermé, encore monté')).toBeInTheDocument();
  });

  test('useGlPrechargeAuRepos : après le premier écran, et seulement actif', () => {
    vi.useFakeTimers();
    const a = { precharger: vi.fn() };
    const b = { precharger: vi.fn() };
    const liste = [a, b];
    const { rerender } = renderHook(({ actif }) => useGlPrechargeAuRepos(liste, actif), {
      initialProps: { actif: false },
    });
    act(() => vi.advanceTimersByTime(PRECHARGE_APRES_MS * 3));
    expect(a.precharger).not.toHaveBeenCalled();
    rerender({ actif: true });
    act(() => vi.advanceTimersByTime(PRECHARGE_APRES_MS - 1));
    expect(a.precharger).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(4000));
    expect(a.precharger).toHaveBeenCalledTimes(1);
    expect(b.precharger).toHaveBeenCalledTimes(1);
  });
});
