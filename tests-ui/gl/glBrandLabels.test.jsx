import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

/** Marque et nom du jeu dans les écrans G&L (chantier « audit shared — la suite », vague B). */
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: vi.fn(), saveGlSession: vi.fn() }));

import { GLForetmapLinkPanel } from '../../src/gl/components/GLForetmapLinkPanel.jsx';
import { GLClassesPanel } from '../../src/gl/components/admin/GLClassesPanel.jsx';
import { GLPlayersPanel } from '../../src/gl/components/admin/GLPlayersPanel.jsx';
import { GLPlateauMarkerScaleSettings } from '../../src/gl/components/settings/GLPlateauMarkerScaleSettings.jsx';
import { GLKioskAttractOverlay } from '../../src/gl/components/GLKioskAttractOverlay.jsx';

const REFERENCE = globalThis.__FORETMAP_BRAND__;
afterEach(() => {
  globalThis.__FORETMAP_BRAND__ = REFERENCE;
});

function texteDesEcrans(brand) {
  globalThis.__FORETMAP_BRAND__ = brand;
  const { container } = render(
    <>
      <GLForetmapLinkPanel enabled profile={{}} />
      <GLClassesPanel classes={[]} />
      <GLPlayersPanel classes={[]} players={[]} classFilter="" />
      <GLPlateauMarkerScaleSettings value={100} onChange={() => {}} />
      <GLKioskAttractOverlay onStart={() => {}} />
    </>,
  );
  return container.textContent;
}

describe('écrans G&L et marque du build', () => {
  test('autre installation : ses noms, aucun nom d’origine', () => {
    const texte = texteDesEcrans({ appName: 'Bois Vivant', glName: 'Lutins', glShortName: 'LU' });
    expect(texte).not.toMatch(/For[eê]t ?Map|Lyautey|Gnomes & Licornes|G&L/);
    expect(screen.getByRole('heading', { name: 'Liaison Bois Vivant' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Rattacher mon compte élève Bois Vivant' }),
    ).toBeInTheDocument();
    expect(texte).toContain('Groupe Bois Vivant');
    expect(texte).toContain('Réglage partagé avec Bois Vivant');
    expect(texte).toContain('Lutins');
  });

  test('sans nom : des phrases entières', () => {
    const texte = texteDesEcrans({});
    expect(screen.getByRole('heading', { name: 'Liaison de compte' })).toBeInTheDocument();
    expect(texte).toContain('Ton compte de jeu et ton compte élève ne font qu’un');
    expect(texte).toContain('Groupe lié');
    expect(texte).toContain('Réglage partagé avec le site');
  });
});
