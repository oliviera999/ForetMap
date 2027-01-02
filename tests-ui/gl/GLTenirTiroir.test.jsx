import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import {
  GLTenirTiroir,
  LEGENDE_DES_PLUMES,
  NOM_DU_PANNEAU_DE_LECTURE,
  TITRE_DES_PLUMES,
} from '../../src/gl/components/tenir/GLTenirTiroir.jsx';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));
vi.mock('../../src/gl/components/GLRewardsPanel.jsx', () => ({
  GLRewardsPanel: ({ title }) => <div data-testid="gl-rewards-simule">{title}</div>,
}));

const membres = [
  { playerId: 10, teamId: 2, pseudo: 'joueur-a', powerPoints: 4 },
  { playerId: 11, teamId: 2, pseudo: 'joueur-b', powerPoints: 1 },
];
const casesAVenir = [
  { index: 4, label: 'Le gué', eventType: 'question', tonalite: null },
  { index: 5, label: null, eventType: 'event', tonalite: 'trame' },
  { index: 6, label: null, eventType: 'souffle', tonalite: 'souffle' },
];
const chasse = {
  carnet: {
    total: 2,
    tenues: 0,
    trouvees: 1,
    pages: [
      { zoneKey: 'z1', etat: 'trouvee', titre: 'Le fennec', indice: 'Près des dunes.' },
      { zoneKey: 'z2', etat: 'endormie', indice: 'Sous les grands arbres.' },
    ],
  },
  page: null,
  busy: false,
  ouvrir: vi.fn(),
};

function tiroir(props = {}) {
  return (
    <GLTenirTiroir
      ouvert
      id="tiroir-1"
      gameId={7}
      casesAVenir={casesAVenir}
      reserve={{ teamId: 2, power: 3 }}
      chasse={chasse}
      presence={{ confirmee: false, absents: [] }}
      membres={membres}
      peutLire
      onFermer={vi.fn()}
      {...props}
    />
  );
}

describe('GLTenirTiroir', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ defis: [], chimeres: [] });
    chasse.ouvrir.mockReset();
  });

  test('fermé par défaut : rien n’est rendu, rien n’est lu', () => {
    const { container } = render(tiroir({ ouvert: false }));
    expect(container).toBeEmptyDOMElement();
    expect(apiGlMock).not.toHaveBeenCalled();
  });

  test('ouvert : un panneau nommé « L’équipe », le focus sur « Fermer »', () => {
    render(tiroir());
    const panneau = screen.getByRole('dialog', { name: 'L’équipe' });
    expect(panneau).toHaveAttribute('id', 'tiroir-1');
    expect(screen.getByTestId('gl-tenir-tiroir-fermer')).toHaveFocus();
    expect(findForbiddenString(panneau.textContent)).toBeNull();
  });

  test('les cases à venir, une ligne par case : numéro, symbole gravé, libellé', () => {
    render(tiroir());
    const bloc = screen.getByTestId('gl-tenir-cases-a-venir');
    expect(within(bloc).getByRole('heading', { name: 'Les 3 cases à venir' })).toBeInTheDocument();
    const pastilles = within(bloc).getAllByRole('listitem');
    // Table de jeu (lot ecrans-9) : le symbole gravé du plateau, plus d'emoji.
    expect(pastilles.map((p) => p.textContent)).toEqual(['5Le gué', '6Trame', '7Souffle']);
    expect(
      pastilles.map((p) => p.querySelector('.gl-symbole-grave')?.getAttribute('data-symbole')),
    ).toEqual(['GL_symbole_question', 'GL_symbole_trame', 'GL_symbole_souffle']);
    // Le pictogramme est un décor : il n'est pas lu.
    expect(pastilles[0].querySelector('.gl-tenir-case__icone')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  test('une case à venir « Défi d’équipe » porte les deux mains', () => {
    render(
      tiroir({
        casesAVenir: [
          { index: 4, label: 'Étape', eventType: 'behavior', tonalite: null, defi: true },
        ],
      }),
    );
    const [pastille] = within(screen.getByTestId('gl-tenir-cases-a-venir')).getAllByRole(
      'listitem',
    );
    expect(pastille.querySelector('.gl-symbole-grave')).toHaveAttribute(
      'data-symbole',
      'GL_symbole_defi',
    );
  });

  test('interrupteur coupé ou poste du prof : l’emoji d’avant', () => {
    const { unmount } = render(tiroir({ modules: { tableDeJeuEnabled: false } }));
    const lire = () =>
      within(screen.getByTestId('gl-tenir-cases-a-venir'))
        .getAllByRole('listitem')
        .map((p) => p.textContent);
    expect(lire()).toEqual(['5❓Le gué', '6🧵Trame', '7🌫️Souffle']);
    unmount();
    render(tiroir({ auPoste: true }));
    expect(lire()).toEqual(['5❓Le gué', '6🧵Trame', '7🌫️Souffle']);
    expect(document.querySelector('.gl-symbole-grave')).toBeNull();
  });

  test('après le jet, plus de cases à venir : le bloc disparaît', () => {
    render(tiroir({ casesAVenir: [] }));
    expect(screen.queryByTestId('gl-tenir-cases-a-venir')).toBeNull();
  });

  test('la réserve de la caravane, seulement quand le réglage la sert', () => {
    const { rerender } = render(tiroir());
    expect(screen.getByTestId('gl-tenir-reserve')).toHaveTextContent(
      'Réserve de la caravane : 💎 3',
    );
    rerender(tiroir({ reserve: null }));
    expect(screen.queryByTestId('gl-tenir-reserve')).toBeNull();
  });

  test('le défi à préparer, en rappel', async () => {
    apiGlMock.mockImplementation(async (url) =>
      String(url).endsWith('/defis-case')
        ? {
            defis: [
              {
                id: 1,
                code: 'd-1',
                statut: 'a_preparer',
                titre: 'Le nid',
                consigne: 'Dessinez un nid.',
              },
            ],
          }
        : { chimeres: [] },
    );
    render(tiroir());
    await waitFor(() => expect(screen.getByTestId('gl-defis-case')).toHaveTextContent('Le nid'));
  });

  test('DEC-106 : aucun libellé de case coupé, même long (deux lignes au plus, par la feuille)', () => {
    const long = 'La très longue clairière des fougères arborescentes';
    render(
      tiroir({
        casesAVenir: [
          { index: 1, label: 'Carte question faune', eventType: 'question' },
          { index: 2, label: 'Chaleur sans soleil', tonalite: 'souffle' },
          { index: 3, label: long, eventType: 'story' },
        ],
      }),
    );
    const libelles = [
      ...screen.getByTestId('gl-tenir-cases-a-venir').querySelectorAll('.gl-tenir-case__libelle'),
    ].map((l) => l.textContent);
    expect(libelles).toEqual(['Carte question faune', 'Chaleur sans soleil', long]);
    expect(screen.getByTestId('gl-tenir-cases-a-venir').textContent).not.toContain('…');
  });

  test('DEC-106, l’ordre du tiroir : les cases à venir, la légende des plumes, la réserve — puis le reste', async () => {
    render(tiroir({ tablette: true, onChangerEquipe: vi.fn() }));
    await waitFor(() => expect(screen.getByTestId('gl-bestiaire')).toBeInTheDocument());
    const corps = screen.getByTestId('gl-tenir-tiroir').querySelector('.gl-tenir-tiroir__corps');
    // Les bourses (téléphone) restent devant ; rien d'autre ne passe avant les trois blocs.
    const tous = [...corps.children].map((el) => el.getAttribute('data-testid'));
    expect(tous.slice(0, 4)).toEqual([
      'gl-tenir-tiroir-bourses',
      'gl-tenir-cases-a-venir',
      'gl-tenir-legende-plumes',
      'gl-tenir-reserve',
    ]);
    expect(tous.indexOf('gl-bestiaire')).toBeGreaterThan(tous.indexOf('gl-tenir-reserve'));
    // coherence-1, étape 10 : les réglages (présences, « Changer d'équipe ») ferment le tiroir,
    // dans leur propre section, séparée du jeu.
    expect(tous.at(-1)).toBe('gl-tenir-tiroir-reglages');
    const reglages = screen.getByTestId('gl-tenir-tiroir-reglages');
    expect(within(reglages).getByTestId('gl-tenir-changer-equipe')).toBeInTheDocument();
    expect(reglages.lastElementChild).toHaveAttribute('data-testid', 'gl-tenir-changer-equipe');
  });

  test('DEC-106 : le tiroir « L’équipe » n’a plus le carnet, ni ses indices, ni la phrase de rôle', async () => {
    render(tiroir());
    const panneau = screen.getByRole('dialog', { name: 'L’équipe' });
    expect(screen.queryByTestId('gl-tenir-tiroir-carnet')).toBeNull();
    expect(screen.queryByTestId('gl-carnet-classe')).toBeNull();
    expect(screen.queryByTestId('gl-indices-caravane')).toBeNull();
    expect(panneau).not.toHaveTextContent('Carnet de la caravane');
    expect(panneau).not.toHaveTextContent('Sous les grands arbres.');
    expect(panneau).not.toHaveTextContent('Le fennec');
    expect(within(panneau).queryByRole('button', { name: 'Lire' })).toBeNull();
    // « C’est le moment de la ou du Secrétaire. » ne s'y affiche plus, droit de lire ou non.
    expect(panneau.textContent).not.toMatch(/Secrétaire/);
    // Le Bestiaire des chimères, lui, reste (page de classe).
    await waitFor(() => expect(within(panneau).getByTestId('gl-bestiaire')).toBeInTheDocument());
  });

  test('table de jeu : la légende des plumes en quatre puces, une image et un mot (DEC-106)', () => {
    const { unmount } = render(tiroir());
    const legende = screen.getByTestId('gl-tenir-legende-plumes');
    expect(within(legende).getByRole('heading', { name: TITRE_DES_PLUMES })).toBeInTheDocument();
    expect(TITRE_DES_PLUMES).toBe('Les plumes de l’oiseau');
    const puces = within(legende).getAllByRole('listitem');
    expect(puces.map((p) => p.textContent)).toEqual([
      'froid',
      'tiède',
      'chaud',
      'une page dort ici',
    ]);
    expect(LEGENDE_DES_PLUMES.map((p) => p.cle)).toEqual([
      'GL_plume_froid',
      'GL_plume_tiede',
      'GL_plume_chaud',
      'GL_plume_page',
    ]);
    // Sans image dans la médiathèque : le mot seul (aucune image cassée).
    expect(legende.querySelector('img')).toBeNull();
    // L'ancienne phrase d'une seule ligne a disparu.
    expect(legende).not.toHaveTextContent('couchée');
    expect(findForbiddenString(legende.textContent)).toBeNull();
    unmount();
    // Interrupteur coupé, ou poste du prof : pas de plumes, pas de légende.
    const coupe = render(tiroir({ modules: { tableDeJeuEnabled: false } }));
    expect(screen.queryByTestId('gl-tenir-legende-plumes')).toBeNull();
    coupe.unmount();
    render(tiroir({ auPoste: true }));
    expect(screen.queryByTestId('gl-tenir-legende-plumes')).toBeNull();
  });

  describe('geste « Lire » : le panneau s’ouvre sur le carnet, et sur lui seul', () => {
    test('le carnet, « Lire » ouvre une page ; ni cases, ni réserve, ni badges autour', async () => {
      render(tiroir({ section: 'carnet' }));
      const panneau = screen.getByRole('dialog', { name: NOM_DU_PANNEAU_DE_LECTURE });
      expect(NOM_DU_PANNEAU_DE_LECTURE).toBe('Les pages de la caravane');
      expect(panneau).toHaveAttribute('data-section', 'carnet');
      const carnet = screen.getByTestId('gl-tenir-tiroir-carnet');
      expect(carnet).toHaveFocus();
      expect(await within(carnet).findByTestId('gl-carnet-classe')).toHaveTextContent('Le fennec');
      fireEvent.click(within(carnet).getByRole('button', { name: 'Lire' }));
      expect(chasse.ouvrir).toHaveBeenCalledWith('z1', null);
      for (const absent of [
        'gl-tenir-cases-a-venir',
        'gl-tenir-reserve',
        'gl-tenir-legende-plumes',
        'gl-tenir-tiroir-bourses',
        'gl-bestiaire',
      ]) {
        expect(screen.queryByTestId(absent)).toBeNull();
      }
      expect(screen.queryByRole('button', { name: 'Mes badges' })).toBeNull();
      // Pas de phrase de rôle : la plaque de la carte du moment l'a déjà dit.
      expect(panneau.textContent).not.toMatch(/Secrétaire/);
      // « Fermer » reste, seul dans l'en-tête.
      expect(screen.getByTestId('gl-tenir-tiroir-fermer')).toBeInTheDocument();
      expect(within(panneau).queryByRole('heading', { name: 'L’équipe' })).toBeNull();
    });

    test('sans le droit de lire (défaut) : le carnet se consulte, sans « Lire »', async () => {
      render(tiroir({ section: 'carnet', peutLire: undefined }));
      const carnet = screen.getByTestId('gl-tenir-tiroir-carnet');
      expect(await within(carnet).findByTestId('gl-carnet-classe')).toBeInTheDocument();
      expect(within(carnet).queryByRole('button', { name: 'Lire' })).toBeNull();
    });

    test('sans carnet servi : le panneau retombe sur « L’équipe »', () => {
      render(tiroir({ section: 'carnet', chasse: null }));
      expect(screen.getByRole('dialog', { name: 'L’équipe' })).toHaveAttribute(
        'data-section',
        'equipe',
      );
      expect(screen.getByTestId('gl-tenir-cases-a-venir')).toBeInTheDocument();
      expect(screen.getByTestId('gl-tenir-tiroir-fermer')).toHaveFocus();
    });
  });

  test('les présences vivent ici : « Il manque quelqu’un ? »', () => {
    const onPresences = vi.fn();
    render(tiroir({ onPresences }));
    fireEvent.click(screen.getByRole('button', { name: 'Il manque quelqu’un ?' }));
    fireEvent.click(screen.getByRole('button', { name: /joueur-a/ }));
    fireEvent.click(screen.getByTestId('gl-presence-ok'));
    expect(onPresences).toHaveBeenCalledWith([10]);
  });

  test('compte d’un élève : « Mes badges », pas « Changer d’équipe »', () => {
    render(tiroir({ onChangerEquipe: vi.fn() }));
    expect(screen.queryByTestId('gl-tenir-changer-equipe')).toBeNull();
    const badges = screen.getByRole('button', { name: 'Mes badges' });
    expect(badges).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(badges);
    expect(screen.getByTestId('gl-rewards-simule')).toHaveTextContent('Mes badges');
    expect(screen.getByRole('button', { name: 'Fermer mes badges' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  test('tablette d’équipe : « Changer d’équipe », ni badges ni proposition de chimère', async () => {
    const onChangerEquipe = vi.fn();
    render(tiroir({ tablette: true, onChangerEquipe }));
    expect(screen.queryByRole('button', { name: 'Mes badges' })).toBeNull();
    await waitFor(() => expect(screen.getByTestId('gl-bestiaire')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Proposer/ })).toBeNull();
    fireEvent.click(screen.getByTestId('gl-tenir-changer-equipe'));
    expect(onChangerEquipe).toHaveBeenCalledTimes(1);
  });

  test('poste du prof (`auPoste`) : ni bourses, ni badges, ni chimère à proposer, ni « Changer d’équipe », ni défi', async () => {
    apiGlMock.mockResolvedValue({
      defis: [{ id: 1, code: 'D1', statut: 'a_preparer', titre: 'Le pont', consigne: 'Bâtir.' }],
      chimeres: [],
    });
    render(tiroir({ auPoste: true, tablette: true, onChangerEquipe: vi.fn() }));
    await waitFor(() => expect(screen.getByTestId('gl-bestiaire')).toBeInTheDocument());
    expect(screen.queryByTestId('gl-tenir-tiroir-bourses')).toBeNull();
    expect(screen.getByTestId('gl-tenir-tiroir').textContent).not.toMatch(/joueur-a💎|💎 4/);
    expect(screen.queryByRole('button', { name: 'Mes badges' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Proposer/ })).toBeNull();
    expect(screen.queryByTestId('gl-tenir-changer-equipe')).toBeNull();
    // Le prof lit les défis de toutes les équipes dans la console : pas de rappel ici.
    expect(screen.queryByTestId('gl-defis-case')).toBeNull();
    expect(apiGlMock.mock.calls.some(([p]) => String(p).endsWith('/defis-case'))).toBe(false);
    // Le carnet n'est plus ici : le geste « Lire » de la carte ouvre le panneau de lecture.
    expect(screen.queryByTestId('gl-tenir-tiroir-carnet')).toBeNull();
  });

  test('poste du prof, geste « Lire » : le carnet, avec « Lire »', async () => {
    render(tiroir({ auPoste: true, tablette: true, section: 'carnet' }));
    expect(
      await within(screen.getByTestId('gl-tenir-tiroir-carnet')).findByRole('button', {
        name: 'Lire',
      }),
    ).toBeInTheDocument();
  });

  test('les bourses y sont aussi (le téléphone n’a pas la place dans le bandeau)', () => {
    render(tiroir());
    const bourses = within(screen.getByTestId('gl-tenir-tiroir-bourses')).getAllByRole('listitem');
    expect(bourses.map((b) => b.textContent)).toEqual(['joueur-a💎 4', 'joueur-b💎 1']);
  });

  test('bourses du tiroir : un nom long y est entier', () => {
    render(tiroir({ membres: [{ ...membres[0], pseudo: 'bartholomeo.licorne' }] }));
    expect(screen.getByTestId('gl-tenir-tiroir-bourses')).toHaveTextContent('bartholomeo.licorne');
  });

  test('l’élève qui regarde ce tour le lit ici aussi ; aucune demande d’appareil en double', () => {
    render(tiroir({ spectateur: true }));
    expect(screen.getByTestId('gl-tenir-spectateur')).toBeInTheDocument();
    expect(screen.queryByTestId('gl-tenir-appareils')).toBeNull();
  });

  test('« Fermer » et Échap referment ; le focus revient d’où il venait', () => {
    const onFermer = vi.fn();
    function Ecran({ ouvert }) {
      return (
        <>
          <button type="button">L’équipe</button>
          {tiroir({ ouvert, onFermer })}
        </>
      );
    }
    const { rerender } = render(<Ecran ouvert={false} />);
    const bouton = screen.getByRole('button', { name: 'L’équipe' });
    bouton.focus();
    rerender(<Ecran ouvert />);
    expect(screen.getByTestId('gl-tenir-tiroir-fermer')).toHaveFocus();
    fireEvent.click(screen.getByTestId('gl-tenir-tiroir-fermer'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onFermer).toHaveBeenCalledTimes(2);
    rerender(<Ecran ouvert={false} />);
    expect(bouton).toHaveFocus();
  });
});

describe('GLTenirTiroir — les rôles du jour (lot roles-1)', () => {
  test('en tête du tiroir, chaque élève avec ses rôles ; deux rôles ensemble', () => {
    render(
      tiroir({
        rolesDuJour: [
          { playerId: 10, role: 'gestionnaire', prenom: 'Inès' },
          { playerId: 11, role: 'eclaireur', prenom: 'Malo' },
          { playerId: 10, role: 'assistant', prenom: 'Inès' },
        ],
      }),
    );
    const roles = screen.getByTestId('gl-tenir-tiroir-roles');
    expect(within(roles).getByRole('heading')).toHaveTextContent('Les rôles du jour');
    const lignes = within(roles).getAllByRole('listitem');
    expect(lignes.map((l) => l.textContent)).toEqual([
      'Gestionnaire et Assistante ou AssistantInès',
      'Éclaireuse ou ÉclaireurMalo',
    ]);
    expect(findForbiddenString(roles.textContent)).toBeNull();
  });

  test('sans rôles du jour : rien', () => {
    render(tiroir());
    expect(screen.queryByTestId('gl-tenir-tiroir-roles')).toBeNull();
  });
});
