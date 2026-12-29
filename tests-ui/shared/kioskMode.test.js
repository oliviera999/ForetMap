import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { readKioskModeFromSearch } from '../../src/shared/kiosk/kioskMode.js';
import { retenirLienDeSortie } from '../../src/shared/kiosk/kioskLinks.js';
import { restaurerAccueilBorne, retirerClesLocales } from '../../src/shared/kiosk/kioskReset.js';

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(() => {
  window.history.replaceState(null, '', '/');
  document.body.innerHTML = '';
});

describe('mode borne partagé', () => {
  test('lecture de l’adresse', () => {
    expect(readKioskModeFromSearch('')).toEqual({ kiosk: false, idleSeconds: 120 });
    expect(readKioskModeFromSearch('?kiosque=1&inactivite=45')).toEqual({
      kiosk: true,
      idleSeconds: 45,
    });
    expect(readKioskModeFromSearch('?kiosque=0').kiosk).toBe(false);
  });

  test('un rechargement rend l’adresse d’accueil, sans le lieu ouvert par le visiteur', () => {
    window.history.replaceState(null, '', '/plan?kiosque=1&map_id=annexe&code=secret');
    restaurerAccueilBorne({ typeDeNavigation: 'navigate', sansParametres: ['code'] });
    window.history.replaceState(null, '', '/plan?kiosque=1&map_id=lycee&lieu=z1');
    restaurerAccueilBorne({ typeDeNavigation: 'reload' });
    expect(window.location.search).toBe('?kiosque=1&map_id=annexe');
  });

  test('une nouvelle adresse ouverte à la main devient l’accueil', () => {
    window.history.replaceState(null, '', '/?kiosque=1');
    restaurerAccueilBorne({ typeDeNavigation: 'navigate' });
    window.history.replaceState(null, '', '/?kiosque=1&inactivite=60');
    restaurerAccueilBorne({ typeDeNavigation: 'navigate' });
    window.history.replaceState(null, '', '/?kiosque=1');
    restaurerAccueilBorne({ typeDeNavigation: 'reload' });
    expect(window.location.search).toBe('?kiosque=1&inactivite=60');
  });

  test('un lien vers la même page qui perdrait la borne est retenu', () => {
    window.history.replaceState(null, '', '/?kiosque=1');
    const essai = (href, options) => {
      document.body.innerHTML = `<a href="${href}">lien</a>`;
      const event = { target: document.querySelector('a'), preventDefault: vi.fn() };
      retenirLienDeSortie(event, options);
      return event.preventDefault.mock.calls.length > 0;
    };
    expect(essai('/?seance=x', { memeRecherche: true })).toBe(true);
    expect(essai('/?kiosque=1#haut', { memeRecherche: true })).toBe(false);
    expect(essai('https://fr.wikipedia.org/', { memeRecherche: true })).toBe(true);
    // Comportement de G&L, sans l'option.
    expect(essai('/?seance=x')).toBe(false);
  });

  test('retrait par préfixe : les autres clés restent', () => {
    window.localStorage.setItem('plan:map-id', '"a"');
    window.localStorage.setItem('staff-plan:map-id', '"b"');
    retirerClesLocales(['plan:']);
    expect(Object.keys(window.localStorage)).toEqual(['staff-plan:map-id']);
  });
});
