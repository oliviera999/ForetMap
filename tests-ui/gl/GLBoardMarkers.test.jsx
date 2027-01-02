import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GLBoardMarkers } from '../../src/gl/components/GLBoardMarkers.jsx';

describe('GLBoardMarkers', () => {
  test('affiche le label en mode texte', () => {
    render(
      <GLBoardMarkers
        markers={[
          {
            id: 1,
            label: 'Départ',
            x_pct: 10,
            y_pct: 20,
            event_type: 'start',
            display_mode: 'label',
          },
        ]}
      />,
    );
    expect(screen.getByRole('button', { name: 'Départ' })).toHaveTextContent('Départ');
    expect(document.querySelector('.gl-board-marker--label')).toBeTruthy();
  });

  test('affiche emoji en mode question avec aria-label sur le label', () => {
    render(
      <GLBoardMarkers
        markers={[
          {
            id: 2,
            label: 'Question foret',
            x_pct: 40,
            y_pct: 55,
            event_type: 'question',
            display_mode: 'emoji',
            emoji: '❓',
          },
        ]}
      />,
    );
    const btn = screen.getByRole('button', { name: 'Question foret' });
    expect(btn).toHaveTextContent('❓');
    expect(btn).not.toHaveTextContent('Question foret');
    expect(document.querySelector('.gl-board-marker--emoji')).toBeTruthy();
    expect(document.querySelector('.foretmap-emoji-text-mixed')).toBeNull();
  });

  test('affiche emoji rameau sans classe foretmap-emoji-text-mixed', () => {
    render(
      <GLBoardMarkers
        markers={[
          {
            id: 4,
            label: 'Repère nature',
            x_pct: 20,
            y_pct: 40,
            event_type: 'point',
            display_mode: 'emoji',
            emoji: '🌿',
          },
        ]}
      />,
    );
    const emojiSpan = document.querySelector('.gl-board-marker__emoji');
    expect(emojiSpan).toBeTruthy();
    expect(emojiSpan.textContent).toContain('🌿');
    expect(emojiSpan.classList.contains('foretmap-emoji-text-mixed')).toBe(false);
  });

  test('affiche le numéro de parcours quand markerPathNumbers est fourni', () => {
    const pathNumbers = new Map([
      [1, 1],
      [2, 2],
    ]);
    render(
      <GLBoardMarkers
        markers={[
          { id: 1, label: 'Départ', x_pct: 10, y_pct: 20, order_index: 0 },
          { id: 2, label: 'Arrivée', x_pct: 80, y_pct: 70, order_index: 1 },
        ]}
        markerPathNumbers={pathNumbers}
      />,
    );
    expect(screen.getByRole('button', { name: 'Repère 1 · Départ' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Repère 2 · Arrivée' })).toBeTruthy();
    expect(document.querySelectorAll('.gl-board-marker__path-number')).toHaveLength(2);
    expect(document.querySelector('.gl-board-marker__path-number')?.textContent).toBe('1');
  });

  test('affiche icône en mode icon', () => {
    render(
      <GLBoardMarkers
        markers={[
          {
            id: 3,
            label: 'Trésor',
            x_pct: 70,
            y_pct: 30,
            event_type: 'point',
            display_mode: 'icon',
            icon_url: '/uploads/media-library/image/test.png',
          },
        ]}
      />,
    );
    const btn = screen.getByRole('button', { name: 'Trésor' });
    expect(btn.querySelector('.gl-board-marker__icon')).toBeTruthy();
    expect(document.querySelector('.gl-board-marker--icon')).toBeTruthy();
  });

  // Chantier « écrans de séance », étape 3 : au tableau, rien ne se touche.
  test('statique (projection) : la case se lit, ce n’est plus un bouton', () => {
    const clics = [];
    render(
      <GLBoardMarkers
        statique
        onMarkerClick={(m) => clics.push(m.id)}
        markerPathNumbers={new Map([[1, 3]])}
        markers={[
          {
            id: 1,
            label: 'Étape',
            x_pct: 10,
            y_pct: 20,
            event_type: 'point',
            display_mode: 'label',
          },
        ]}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    const repere = screen.getByRole('img', { name: 'Repère 3 · Étape' });
    expect(repere.tagName).toBe('SPAN');
    expect(repere.getAttribute('type')).toBeNull();
    expect(repere.className).toBe(
      'gl-board-marker gl-board-marker--label gl-board-marker--statique',
    );
    // Même place et même contenu que le bouton : seul le geste disparaît.
    expect(repere.style.left).toBe('10%');
    expect(repere.style.top).toBe('20%');
    expect(repere).toHaveTextContent('Étape');
    expect(repere.dataset.pathNumber).toBe('3');
    repere.click();
    expect(clics).toEqual([]);
  });
});

// Lot ecrans-9 : en « Tenir », table de jeu allumée, la case est gravée dans la pierre peinte.
describe('GLBoardMarkers — cases gravées (`graves`)', () => {
  const REPERES = [
    {
      id: 1,
      label: 'Départ',
      x_pct: 10,
      y_pct: 20,
      event_type: 'start',
      emoji: '🏁',
      display_mode: 'emoji',
    },
    {
      id: 2,
      label: 'Le gué',
      x_pct: 20,
      y_pct: 20,
      event_type: 'question',
      emoji: '❓',
      display_mode: 'emoji',
    },
    {
      id: 3,
      label: 'Trame 1',
      x_pct: 30,
      y_pct: 20,
      event_type: 'event',
      emoji: '✨',
      display_mode: 'emoji',
      event_config: { eventMeta: { tonalite: 'trame' } },
    },
    {
      id: 4,
      label: 'Souffle 1',
      x_pct: 40,
      y_pct: 20,
      event_type: 'souffle',
      emoji: '🌫️',
      display_mode: 'emoji',
    },
    {
      id: 5,
      label: 'Étape',
      x_pct: 50,
      y_pct: 20,
      event_type: 'point',
      emoji: '📍',
      display_mode: 'emoji',
    },
  ];
  const NUMEROS = new Map(REPERES.map((m, i) => [m.id, i + 1]));

  test('en « Tenir » : le symbole de la sorte, plus aucun emoji ; le numéro reste', () => {
    const { container } = render(
      <GLBoardMarkers graves markers={REPERES} markerPathNumbers={NUMEROS} />,
    );
    expect(container.querySelector('.gl-board-marker__emoji')).toBeNull();
    for (const m of REPERES) expect(container.textContent).not.toContain(m.emoji);
    const symboles = [...container.querySelectorAll('.gl-board-marker .gl-symbole-grave')].map(
      (s) => s.getAttribute('data-symbole'),
    );
    // La tonalité « trame » prime sur `event_type: 'event'`. Le départ et l'étape n'ont aucun
    // dessin : le panneau peint et la pierre nue suffisent.
    expect(symboles).toEqual(['GL_symbole_question', 'GL_symbole_trame', 'GL_symbole_souffle']);
    expect(container.querySelectorAll('.gl-board-marker--grave')).toHaveLength(5);
    expect(container.querySelectorAll('.gl-board-marker__path-number')).toHaveLength(5);
    expect(container.querySelector('.gl-board-marker__path-number').textContent).toBe('1');
  });

  test('le nom et l’infobulle gardent le mot de la case', () => {
    render(<GLBoardMarkers graves markers={REPERES} markerPathNumbers={NUMEROS} />);
    expect(screen.getByRole('button', { name: 'Repère 1 · Départ' })).toBeTruthy();
    // Le libellé ne dit pas la sorte : le mot s'y ajoute.
    const gue = screen.getByRole('button', { name: 'Repère 2 · Le gué (Question)' });
    expect(gue).toHaveAttribute('title', 'Repère 2 · Le gué (Question)');
    expect(screen.getByRole('button', { name: 'Repère 3 · Trame 1' })).toBeTruthy();
  });

  test('une case sans dessin reste un repère : même nom, même infobulle, même toucher', () => {
    const clics = [];
    const { container } = render(
      <GLBoardMarkers
        graves
        markers={[REPERES[4]]}
        selectedMarkerId={5}
        onMarkerClick={(m) => clics.push(m.id)}
      />,
    );
    const repere = screen.getByRole('button', { name: 'Étape' });
    expect(repere).toHaveAttribute('title', 'Étape');
    expect(repere.className).toBe('gl-board-marker gl-board-marker--grave is-selected');
    expect(container.querySelector('.gl-symbole-grave')).toBeNull();
    expect(repere).toBeEmptyDOMElement();
    repere.click();
    expect(clics).toEqual([5]);
  });

  test('une case « Défi d’équipe » porte les deux mains, et le dit dans son nom', () => {
    const defi = {
      id: 9,
      label: 'Étape',
      x_pct: 60,
      y_pct: 20,
      event_type: 'behavior',
      emoji: '📍',
      display_mode: 'emoji',
      event_config_json: JSON.stringify({ version: 2, tenir: { defi: true } }),
    };
    render(<GLBoardMarkers graves markers={[defi]} />);
    const repere = screen.getByRole('button', { name: 'Étape (Défi)' });
    expect(repere.querySelector('[data-symbole="GL_symbole_defi"]')).not.toBeNull();
  });

  test('statique (projection) : gravé aussi, toujours une image nommée', () => {
    render(<GLBoardMarkers graves statique markers={[REPERES[3]]} />);
    const repere = screen.getByRole('img', { name: 'Souffle 1' });
    expect(repere.className).toBe(
      'gl-board-marker gl-board-marker--grave gl-board-marker--statique',
    );
    expect(repere.querySelector('[data-symbole="GL_symbole_souffle"]')).not.toBeNull();
  });

  test('hors « Tenir » ou interrupteur coupé (`graves` faux) : l’emoji d’aujourd’hui', () => {
    const { container } = render(<GLBoardMarkers markers={REPERES} />);
    expect(container.querySelector('.gl-symbole-grave')).toBeNull();
    expect(container.querySelectorAll('.gl-board-marker__emoji')).toHaveLength(5);
    expect(container.querySelector('.gl-board-marker--grave')).toBeNull();
    expect(screen.getByRole('button', { name: 'Le gué' })).toBeTruthy();
  });
});
