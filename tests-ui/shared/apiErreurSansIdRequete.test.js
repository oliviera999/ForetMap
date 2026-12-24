import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api } from '../../src/services/api.js';
import { planApi } from '../../src/plan/planApi.js';

// Audit du 20/12/2026, O3 : « [requête …] » ne se lit plus dans les messages de ForêtMap et des
// plans ; l'identifiant reste sur l'erreur (comme dans G&L) et, pour une panne du serveur, dans
// la console du navigateur.
function repond(status, error) {
  const corps = JSON.stringify({ error });
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status,
    headers: {
      get: (nom) => (/^x-request-id$/i.test(nom) ? 'req-4f2a' : 'application/json'),
    },
    json: async () => JSON.parse(corps),
    text: async () => corps,
  });
}

const PRODUITS = [
  ['ForêtMap', (chemin) => api(chemin, 'POST', {})],
  ['Plan', (chemin) => planApi(chemin, 'POST', {})],
  ['Plan des personnels', (chemin) => planApi(chemin, 'POST', {}, () => 'jeton')],
];

describe.each(PRODUITS)('%s — message d’erreur sans identifiant de requête', (_nom, appeler) => {
  let console_;
  beforeEach(() => {
    console_ = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  test('refus : la phrase du serveur seule, l’identifiant sur l’erreur', async () => {
    repond(409, 'Ce nom est déjà pris');
    const err = await appeler('/api/essai').catch((e) => e);
    expect(err.message).toBe('Ce nom est déjà pris');
    expect(err.requestId).toBe('req-4f2a');
    expect(err.status).toBe(409);
    expect(console_).not.toHaveBeenCalled();
  });

  test('panne du serveur : l’identifiant se lit dans la console', async () => {
    repond(500, 'Enregistrement impossible');
    const err = await appeler('/api/essai').catch((e) => e);
    expect(err.message).toBe('Enregistrement impossible');
    expect(err.requestId).toBe('req-4f2a');
    expect(console_).toHaveBeenCalledTimes(1);
    expect(String(console_.mock.calls[0][0])).toContain('[requête req-4f2a]');
  });
});
