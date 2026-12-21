// @vitest-environment jsdom
//
// Tablette de classe partagée (audit du 20/12/2026, B13) : l'ensemble des badges fêtés vit au
// niveau du module et la déconnexion ne recharge pas la page. L'élève B ne voyait donc jamais
// la célébration d'un badge déjà fêté pour l'élève A. Il est vidé à chaque déconnexion ou
// changement de compte, dans ForetMap comme dans Gnomes & Licornes.

import { describe, test, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  resetCelebratedRewards,
  useRewardsCelebration,
} from '../../../src/shared/rewards/useRewardsCelebration.js';
import { clearStoredSession, saveStoredSession } from '../../../src/services/api.js';
import { clearGlSession, saveGlSession } from '../../../src/gl/services/apiGL.js';

/** Le même badge, tout juste obtenu (non vu), tel que le serveur le décrit pour un élève. */
const premiereTache = () => [{ key: 'tasks.1', seen: false, title: '1re tâche' }];

/** A obtient le badge, la fenêtre « Nouveau badge ! » s'affiche puis se ferme. */
function celebrerPourA() {
  const { result, unmount } = renderHook(() => useRewardsCelebration(premiereTache()));
  expect(result.current.pending).toHaveLength(1);
  act(() => result.current.close());
  unmount();
}

/** B se connecte sur la même page et obtient le même badge. */
function pendingPourB() {
  const { result } = renderHook(() => useRewardsCelebration(premiereTache()));
  return result.current.pending;
}

describe('célébrations de badges sur une tablette partagée', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    resetCelebratedRewards();
  });

  test('sans changement de compte, un badge n’est fêté qu’une fois dans la page', () => {
    celebrerPourA();
    expect(pendingPourB()).toHaveLength(0);
  });

  test('ForetMap : après la déconnexion de A, B voit la célébration du même badge', () => {
    saveStoredSession({ user: { id: 'a', userType: 'student' } });
    celebrerPourA();
    clearStoredSession();
    saveStoredSession({ user: { id: 'b', userType: 'student' } });
    expect(pendingPourB()).toHaveLength(1);
  });

  test('ForetMap : changement de compte sans déconnexion (connexion par-dessus)', () => {
    saveStoredSession({ user: { id: 'a', userType: 'student' } });
    celebrerPourA();
    saveStoredSession({ user: { id: 'b', userType: 'student' } });
    expect(pendingPourB()).toHaveLength(1);
  });

  test('ForetMap : une mise à jour de la même session ne refête rien', () => {
    saveStoredSession({ user: { id: 'a', userType: 'student' } });
    celebrerPourA();
    saveStoredSession({ user: { id: 'a', userType: 'student', first_name: 'A' } });
    expect(pendingPourB()).toHaveLength(0);
  });

  test('G&L : après la déconnexion de A, B voit la célébration du même badge', () => {
    saveGlSession({ token: 'jeton-a', auth: { userType: 'gl_player', userId: '1' } });
    celebrerPourA();
    clearGlSession();
    saveGlSession({ token: 'jeton-b', auth: { userType: 'gl_player', userId: '2' } });
    expect(pendingPourB()).toHaveLength(1);
  });

  test('G&L : changement de compte sans déconnexion', () => {
    saveGlSession({ token: 'jeton-a', auth: { userType: 'gl_player', userId: '1' } });
    celebrerPourA();
    saveGlSession({ token: 'jeton-b', auth: { userType: 'gl_player', userId: '2' } });
    expect(pendingPourB()).toHaveLength(1);
  });

  test('G&L : un renouvellement de jeton du même compte ne refête rien', () => {
    saveGlSession({ token: 'jeton-a', auth: { userType: 'gl_player', userId: '1' } });
    celebrerPourA();
    saveGlSession({ token: 'jeton-a2', auth: { userType: 'gl_player', userId: '1' } });
    expect(pendingPourB()).toHaveLength(0);
  });
});
