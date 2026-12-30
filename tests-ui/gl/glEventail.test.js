import { describe, test, expect } from 'vitest';
import { ECART_EVENTAIL, eventailDesPions } from '../../src/gl/utils/glEventail.js';

const sur = (id, position_marker_id) => ({ id, position_marker_id });

describe('eventailDesPions : les pions d’une même case s’écartent', () => {
  test('une équipe seule sur sa case, ou hors du chemin, reste au centre', () => {
    expect(eventailDesPions([sur(1, 10), sur(2, 11), sur(3, null), sur(4, null)], 1).size).toBe(0);
    expect(eventailDesPions(null).size).toBe(0);
  });

  test('deux pions : côte à côte, sur un seul rang', () => {
    const places = eventailDesPions([sur(1, 10), sur(2, 10)], 1);
    // L'équipe active en dernier : dessinée par-dessus l'autre.
    expect(places.get(2)).toEqual({ x: -ECART_EVENTAIL, y: 0, rang: 1, fond: 0 });
    expect(places.get(1)).toEqual({ x: ECART_EVENTAIL, y: 0, rang: 1, fond: 0 });
  });

  test('quatre pions au départ : deux rangs, l’équipe active devant, aucune place partagée', () => {
    const places = eventailDesPions([sur(1, 10), sur(2, 10), sur(3, 10), sur(4, 10)], 2);
    expect(places.get(2).rang).toBe(1);
    expect([1, 2, 3, 4].filter((id) => places.get(id).rang === 0)).toHaveLength(2);
    expect(new Set([...places.values()].map((p) => `${p.x}:${p.y}`)).size).toBe(4);
    // Tout le groupe connaît la hauteur du rang de derrière : il descend d'un même pas.
    expect([...places.values()].every((p) => p.fond === ECART_EVENTAIL)).toBe(true);
  });

  test('trois pions : deux derrière, un devant ; deux cases ne se mélangent pas', () => {
    const places = eventailDesPions(
      [sur(1, 10), sur(2, 10), sur(3, 10), sur(4, 20), sur(5, 20)],
      3,
    );
    expect(places.get(3)).toEqual({ x: 0, y: 0, rang: 1, fond: ECART_EVENTAIL });
    expect(places.get(1).rang).toBe(0);
    expect(places.get(4).x).toBe(-places.get(5).x);
  });

  test('l’équipe de l’écran : devant, au bout du rang où flotte son nom', () => {
    const quatre = [sur(1, 10), sur(2, 10), sur(3, 10), sur(4, 10)];
    const places = eventailDesPions(quatre, 2, { ecranId: 1 });
    expect(places.get(1)).toMatchObject({ x: ECART_EVENTAIL, y: 0, rang: 1 });
    expect(places.get(2)).toMatchObject({ x: -ECART_EVENTAIL, y: 0, rang: 1 });
    // À droite du plateau, les fanions flottent vers la gauche : le groupe se retourne.
    const camp = eventailDesPions(quatre, 2, { ecranId: 1, versLaGauche: (id) => id === 10 });
    expect(camp.get(1).x).toBe(-ECART_EVENTAIL);
  });
});
