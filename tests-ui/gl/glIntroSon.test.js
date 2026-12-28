import { describe, test, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Le son de l'introduction (`public/gl/intro/index.html`, page statique) : S4, S5 et S7 de l'audit
 * des sons du 28/12/2026. Le bloc « AUDIO » de la page est exécuté tel quel, sur de faux lecteurs.
 */
const PAGE = readFileSync(join(process.cwd(), 'public/gl/intro/index.html'), 'utf8');
const BLOC = PAGE.slice(PAGE.indexOf('   AUDIO — boucle'), PAGE.indexOf('   API Tweaks'));
const CODE = `/*${BLOC.slice(0, BLOC.lastIndexOf('/* ===='))}`;

class FauxLecteur {
  constructor() {
    this.paused = true;
    this.volume = 1;
    this.lectures = 0;
  }
  play() {
    this.paused = false;
    this.lectures += 1;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

let page;
/** Monte la page : `recherche`, l'adresse ; rend de quoi ouvrir, changer de scène, couper. */
function monter(recherche = '') {
  let images = [];
  let horloge = 0;
  const elements = {};
  const bouton = (id) => {
    const el = document.createElement('button');
    elements[id] = el;
    return el;
  };
  const loop = new FauxLecteur();
  const final = new FauxLecteur();
  elements['aud-loop'] = loop;
  elements['aud-final'] = final;
  for (const id of ['sound', 'open-btn', 'opening']) bouton(id);
  const corps = `
    let idx = -1, started = false;
    const SCENES = [{ id: 'boite' }, { id: 'marche' }, { id: 'bienvenue' }];
    const hintEl = document.createElement('div');
    function go(n) { idx = n; accorderSon(); }
    ${CODE}
    return { aller: go };`;
  const faux = {
    getElementById: (id) => elements[id],
    createElement: (nom) => document.createElement(nom),
  };
  // eslint-disable-next-line no-new-func
  const { aller } = new Function(
    'document',
    'window',
    'performance',
    'requestAnimationFrame',
    'setTimeout',
    corps,
  )(
    faux,
    { location: { search: recherche } },
    { now: () => horloge },
    (cb) => images.push(cb),
    (cb) => cb(),
  );
  const finir = async () => {
    await Promise.resolve();
    await Promise.resolve();
    for (let i = 0; i < 6; i += 1) {
      horloge += 1000;
      const lot = images;
      images = [];
      lot.forEach((cb) => cb(horloge));
    }
  };
  return { loop, final, aller, finir, elements };
}

describe('intro : le son', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  test('S7 : rien ne se télécharge avant d’être joué', () => {
    const balises = PAGE.match(/<audio[^>]*>/g);
    expect(balises).toHaveLength(2);
    for (const balise of balises) expect(balise).toContain('preload="none"');
  });

  test('S5 : ouverte avec ?son=coupe, l’intro est muette ; ♪ l’allume', async () => {
    page = monter('?son=coupe');
    page.elements['open-btn'].click();
    await page.finir();
    expect(page.loop.lectures).toBe(0);
    expect(page.elements.sound.getAttribute('aria-pressed')).toBe('false');
    page.elements.sound.click();
    await page.finir();
    expect(page.loop.paused).toBe(false);
    expect(page.loop.volume).toBeCloseTo(0.55);
    expect(page.elements.sound.getAttribute('aria-pressed')).toBe('true');
  });

  test('ouverte seule : la boucle part à « Ouvrir la boîte », le morceau final à la dernière scène', async () => {
    page = monter();
    expect(page.loop.lectures).toBe(0);
    page.elements['open-btn'].click();
    await page.finir();
    expect(page.loop.volume).toBeCloseTo(0.55);
    page.aller(2);
    await page.finir();
    expect(page.loop.paused).toBe(true);
    expect(page.final.volume).toBeCloseTo(0.7);
    // Revenir en arrière rend la boucle.
    page.aller(1);
    await page.finir();
    expect(page.final.paused).toBe(true);
    expect(page.loop.volume).toBeCloseTo(0.55);
  });

  test('la boucle encore en chargement quand on passe à la fin : une seule musique joue', async () => {
    page = monter();
    let charger;
    page.loop.play = () => {
      page.loop.paused = false;
      return new Promise((ok) => (charger = ok));
    };
    page.elements['open-btn'].click();
    page.aller(2);
    // Le chargement finit pendant le fondu de sortie.
    charger();
    await page.finir();
    await page.finir();
    expect(page.loop.paused).toBe(true);
    expect(page.final.paused).toBe(false);
    expect(page.final.volume).toBeCloseTo(0.7);
  });

  test('S4 : à la dernière scène, couper puis remettre le son rend le morceau final', async () => {
    page = monter();
    page.elements['open-btn'].click();
    await page.finir();
    page.aller(2);
    await page.finir();
    page.elements.sound.click();
    expect(page.final.paused).toBe(true);
    page.elements.sound.click();
    await page.finir();
    expect(page.final.paused).toBe(false);
    expect(page.final.volume).toBeCloseTo(0.7);
    expect(page.loop.paused).toBe(true);
  });
});
