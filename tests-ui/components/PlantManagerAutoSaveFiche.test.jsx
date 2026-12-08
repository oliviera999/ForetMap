import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

/**
 * Audit G&L du 02/12/2026, E31 (a) — fiche biodiversité ForetMap (`PlantManager`), montée pour
 * de vrai.
 *
 * `commitPlantForm` prend l'id dans sa fermeture mais relit le corps dans `formRef.current`.
 * Le prof tape dans la fiche A pendant qu'un PUT de A est en vol (la frappe part en file), ferme
 * A et ouvre B : à la fin du PUT, la saisie en file repartait avec l'ancien `onSave`, donc
 * `PUT /api/plants/A` avec le contenu de B.
 */

const ACTIVE_MAP_ID = vi.hoisted(() => 'foret');
const PLANTS = vi.hoisted(() => [
  { id: 1, name: 'Plante A', emoji: '🌿', entity_kind: 'taxon', map_ids: [] },
  { id: 2, name: 'Plante B', emoji: '🌱', entity_kind: 'taxon', map_ids: [] },
]);
const DETAILS = vi.hoisted(() => ({
  1: { id: 1, name: 'Plante A', description: 'a', edit_revision: 1, map_ids: [] },
  2: { id: 2, name: 'Plante B', description: 'b', edit_revision: 1, map_ids: [] },
}));
/** PUT de fiche retenu : la promesse est résolue par le test. */
const gates = vi.hoisted(() => ({ put: null }));

vi.mock('../../src/services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    api: vi.fn(async (path, method, body) => {
      if (String(path).includes('/observation-counts')) return { counts: {} };
      if (String(path).includes('/gating/summary')) return { items: [] };
      if (/\/api\/maps\/[^/]+\/species/.test(String(path))) {
        return { species: PLANTS.map((p) => ({ plant_id: p.id, sources: ['registre'] })) };
      }
      if (method === 'PUT' && /^\/api\/plants\/\d+$/.test(String(path))) {
        const gate = gates.put;
        gates.put = null;
        if (gate) await gate.promise;
        return { ok: true, edit_revision: Number(body?.expected_revision || 1) + 1 };
      }
      return {};
    }),
    getAuthToken: () => 'jeton-de-test',
  };
});
vi.mock('../../src/services/plantCatalogDetail.js', () => ({
  fetchPlantDetail: vi.fn(async (_api, id) => ({ ...DETAILS[Number(id)] })),
}));
vi.mock('../../src/contexts/DataContext.jsx', () => ({
  useData: () => ({ plants: PLANTS, zones: [], markers: [], activeMapId: ACTIVE_MAP_ID }),
}));
vi.mock('../../src/contexts/PublicSettingsContext.jsx', () => ({
  usePublicSettings: () => ({ modules: {} }),
}));
vi.mock('../../src/contexts/SessionContext.jsx', () => ({
  useSession: () => ({ canParticipateContextComments: true }),
}));
vi.mock('../../src/hooks/useHelp', () => ({
  useHelp: () => ({
    isHelpEnabled: false,
    hasSeenSection: () => true,
    markSectionSeen: vi.fn(),
    trackPanelOpen: vi.fn(),
    trackPanelDismiss: vi.fn(),
  }),
}));

const { api } = await import('../../src/services/api');
const { PlantManager } = await import('../../src/components/foretmap-views.jsx');

const MAPS = [{ id: ACTIVE_MAP_ID, name: 'Forêt' }];

function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

async function advance(ms) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/** PUT de fiche envoyés, résumés en `PUT /api/plants/:id Nom|description`. */
function plantPuts() {
  return vi
    .mocked(api)
    .mock.calls.filter(([path, method]) => method === 'PUT' && /^\/api\/plants\/\d+$/.test(path))
    .map(([path, , body]) => `PUT ${path} ${body.name}|${body.description}`);
}

async function openFiche(name) {
  fireEvent.click(await screen.findByRole('button', { name: `Modifier la fiche de ${name}` }));
  await advance(50);
}

function nameInput() {
  return screen.getByLabelText('Nom *');
}

beforeEach(() => {
  gates.put = null;
  vi.mocked(api).mockClear();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('PlantManager — saisie en file d’une fiche quittée (E31 a)', () => {
  test('fermer A et ouvrir B pendant le PUT de A : aucun PUT de A avec le contenu de B', async () => {
    render(<PlantManager onRefresh={vi.fn(async () => {})} onOpenPlant={vi.fn()} maps={MAPS} />);
    await openFiche('Plante A');

    gates.put = deferred();
    const putGate = gates.put;
    fireEvent.change(nameInput(), { target: { value: 'Plante A1' } });
    await advance(900);
    expect(plantPuts()).toEqual(['PUT /api/plants/1 Plante A1|a']);

    // Frappe pendant le PUT de A : son minuteur tombe pendant le vol, la saisie est en file.
    fireEvent.change(nameInput(), { target: { value: 'Plante A12' } });
    await advance(900);

    // On ferme A et on ouvre B, où l'on tape.
    fireEvent.click(screen.getByRole('button', { name: 'Fermer l’édition' }));
    await advance(50);
    await openFiche('Plante B');
    fireEvent.change(nameInput(), { target: { value: 'Plante B bis' } });

    await act(async () => {
      putGate.resolve();
      await vi.advanceTimersByTimeAsync(0);
    });
    await advance(2000);

    const puts = plantPuts();
    expect(
      puts.filter((line) => line.includes('Plante B') && line.includes('/api/plants/1 ')),
    ).toEqual([]);
    expect(puts.filter((line) => line.startsWith('PUT /api/plants/1 '))).toEqual([
      'PUT /api/plants/1 Plante A1|a',
    ]);
    // La frappe de B part pour B.
    expect(puts.at(-1)).toBe('PUT /api/plants/2 Plante B bis|b');
  });
});
