import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';

// La médiathèque de test : seules les clés de `images.cles` s'y résolvent.
const images = vi.hoisted(() => ({ cles: new Set() }));
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const reel = await importOriginal();
  return {
    ...reel,
    img: (cle) =>
      images.cles.has(cle) ? `/uploads/media-library/${cle}.webp` : reel.GL_ASSET_PLACEHOLDER_URL,
  };
});

import { GLPicto, GLPictoSort, GL_PICTOS, cleIconeSort } from '../../src/gl/components/GLPicto.jsx';
import { GLSeuilSortDuSac } from '../../src/gl/components/GLSeuilSorts.jsx';

const racine = path.resolve(__dirname, '../..');
const dossierTable = path.join(racine, 'data/gl/medias-table');
const aFaire = fs.readFileSync(path.join(dossierTable, 'ICONES_A_FAIRE.md'), 'utf8');

/** `DEC-164` (lot icones-1) : une image peinte, l'émoji en repli. */
describe('GLPicto — l’image peinte, l’émoji en repli', () => {
  beforeEach(() => {
    images.cles = new Set();
  });
  afterEach(() => cleanup());

  test('la clé manque : l’émoji de repli, décoratif', () => {
    render(<GLPicto cle="GL_icone_de" repli="🎲" testId="p" />);
    const p = screen.getByTestId('p');
    expect(p.tagName).toBe('SPAN');
    expect(p).toHaveTextContent('🎲');
    expect(p).toHaveAttribute('aria-hidden', 'true');
    expect(p).toHaveAttribute('data-picto', 'GL_icone_de');
  });

  test('la clé existe : l’image, alt vide quand un texte suit', () => {
    images.cles = new Set(['GL_icone_de']);
    render(<GLPicto cle="GL_icone_de" repli="🎲" testId="p" />);
    const p = screen.getByTestId('p');
    expect(p.tagName).toBe('IMG');
    expect(p).toHaveAttribute('src', '/uploads/media-library/GL_icone_de.webp');
    expect(p).toHaveAttribute('alt', '');
    expect(p).toHaveAttribute('aria-hidden', 'true');
    expect(p.style.getPropertyValue('--gl-picto-cote')).toBe('1.2em');
  });

  test('sans texte qui suit : le nom devient l’alt de l’image, ou l’étiquette du repli', () => {
    images.cles = new Set(['GL_icone_cloche']);
    const { unmount } = render(<GLPicto {...GL_PICTOS.cloche} nom="Notifications" />);
    expect(screen.getByRole('img', { name: 'Notifications' }).tagName).toBe('IMG');
    unmount();
    images.cles = new Set();
    render(<GLPicto {...GL_PICTOS.cloche} nom="Notifications" />);
    const repli = screen.getByRole('img', { name: 'Notifications' });
    expect(repli.tagName).toBe('SPAN');
    expect(repli).toHaveTextContent('🔔');
  });

  test('ni image ni repli : rien', () => {
    const { container } = render(<GLPicto cle="GL_icone_rien" />);
    expect(container).toBeEmptyDOMElement();
  });

  test('un sort : `GL_icone_sort_<code>`, l’émoji du sort en repli, ✨ sans émoji', () => {
    expect(cleIconeSort('SL037')).toBe('GL_icone_sort_SL037');
    expect(cleIconeSort('')).toBeNull();
    const { rerender } = render(<GLPictoSort sort={{ code: 'SL037', emoji: '🏮' }} testId="s" />);
    expect(screen.getByTestId('s')).toHaveTextContent('🏮');
    rerender(<GLPictoSort sort={{ code: 'SL037' }} testId="s" />);
    expect(screen.getByTestId('s')).toHaveTextContent('✨');
    cleanup();
    images.cles = new Set(['GL_icone_sort_SL037']);
    render(<GLPictoSort sort={{ spell_code: 'SL037', emoji: '🏮' }} testId="s2" />);
    expect(screen.getByTestId('s2')).toHaveAttribute(
      'src',
      '/uploads/media-library/GL_icone_sort_SL037.webp',
    );
  });

  test('« Mon sac » : le sort porte son icône peinte quand elle existe', () => {
    images.cles = new Set(['GL_icone_sort_SL027']);
    render(
      <ul>
        <GLSeuilSortDuSac
          sort={{ code: 'SL027', nom: 'Mentorat', emoji: '🧑‍🏫', cout: 2 }}
          onLancer={() => {}}
        />
      </ul>,
    );
    const carte = screen.getByTestId('gl-seuil-sort');
    expect(carte.querySelector('img[data-picto="GL_icone_sort_SL027"]')).not.toBeNull();
    expect(carte).not.toHaveTextContent('🧑‍🏫');
  });
});

describe('ICONES_A_FAIRE.md — la liste des images à peindre', () => {
  const livrees = new Set(fs.readdirSync(dossierTable).map((f) => f.replace(/\.(webp|png)$/i, '')));

  test('chaque picto de l’interface est livré dans le dossier ou listé à faire', () => {
    for (const { cle } of Object.values(GL_PICTOS)) {
      const ok = livrees.has(cle) || aFaire.includes(`\`${cle}\``);
      expect(ok, cle).toBe(true);
    }
  });

  test('chaque sort du catalogue (et du voyageur) a sa ligne', () => {
    const catalogue = JSON.parse(
      fs.readFileSync(path.join(racine, 'data/gl/tenir/sorts.json'), 'utf8'),
    );
    const codes = [...catalogue.sorts, ...catalogue.voyageur].map((s) => s.code);
    expect(codes.length).toBeGreaterThan(20);
    for (const code of codes) expect(aFaire, code).toContain(`\`${cleIconeSort(code)}\``);
  });

  test('aucune image listée « à faire » n’est déjà livrée', () => {
    const listees = [...aFaire.matchAll(/^\| `(GL_icone_[A-Za-z0-9_]+)` \|/gm)].map((m) => m[1]);
    expect(listees.length).toBeGreaterThan(40);
    for (const cle of listees) expect(livrees.has(cle), cle).toBe(false);
  });
});
