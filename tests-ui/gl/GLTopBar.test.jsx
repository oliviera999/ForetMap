import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { GLTopBar } from '../../src/gl/components/GLTopBar.jsx';
import { GL_MODULE_DEFAULTS } from '../../src/gl/constants/modules.js';
import { filterGlTabs } from '../../src/gl/utils/glAppShellHelpers.js';

describe('GLTopBar', () => {
  test('affiche une icone et un libelle pour chaque onglet', () => {
    const onTabChange = vi.fn();
    render(
      <GLTopBar
        tabs={[
          { id: 'maps', label: 'Le chemin', icon: '🗺️' },
          { id: 'forum', label: 'Forum', icon: '💬' },
        ]}
        activeTab="maps"
        onTabChange={onTabChange}
        auth={{ displayName: 'MJ Test' }}
        onLogout={() => {}}
      />,
    );

    expect(screen.getByRole('tab', { name: 'Le chemin' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Forum' })).toBeInTheDocument();
    expect(screen.getByText('🗺️')).toHaveClass('gl-tab-icon');
    expect(screen.getByText('💬')).toHaveClass('gl-tab-icon');
  });

  test('affiche la pastille version pour le staff admin', () => {
    render(
      <GLTopBar
        tabs={[{ id: 'maps', label: 'Le chemin', icon: '🗺️' }]}
        activeTab="maps"
        onTabChange={() => {}}
        auth={{ displayName: 'MJ Test', userType: 'gl_admin' }}
        onLogout={() => {}}
        showVersion
        appVersion="1.57.23"
      />,
    );

    expect(screen.getByLabelText('Version 1.57.23')).toBeInTheDocument();
    expect(screen.getByText('v1.57.23')).toBeInTheDocument();
  });

  test('mode découverte : aucun bouton de sortie dans la barre (le bandeau porte le seul)', () => {
    render(
      <GLTopBar
        tabs={[{ id: 'maps', label: 'Découverte', icon: '🧭' }]}
        activeTab="maps"
        onTabChange={() => {}}
        auth={{ displayName: 'Visiteur', userType: 'gl_guest' }}
        onLogout={() => {}}
        isGuestMode
      />,
    );

    expect(screen.getByText('Visiteur')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Quitter la découverte' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Déconnexion' })).toBeNull();
  });

  test('masque la pastille version pour les joueurs', () => {
    render(
      <GLTopBar
        tabs={[{ id: 'maps', label: 'Le chemin', icon: '🗺️' }]}
        activeTab="maps"
        onTabChange={() => {}}
        auth={{ displayName: 'Joueur', userType: 'gl_player' }}
        onLogout={() => {}}
        showVersion={false}
        appVersion="1.57.23"
      />,
    );

    expect(screen.queryByLabelText(/Version/)).not.toBeInTheDocument();
  });

  describe('table de jeu (lot ecrans-7) : la barre d’un élève en une ligne', () => {
    const barreEleve = (props = {}) => (
      <GLTopBar
        tabs={[{ id: 'maps', label: 'Le chemin', icon: '🗺️' }]}
        activeTab="maps"
        onTabChange={() => {}}
        auth={{ displayName: 'joueur-a', userType: 'gl_player' }}
        onLogout={props.onLogout || (() => {})}
        onOpenProfile={props.onOpenProfile || (() => {})}
        playerMascotId="sprout"
        vitalityEnabled
        playerPowerPoints={3}
        gemmesSeules
        showVersion={false}
        appVersion="1.57.23"
        table
        {...props}
      />
    );

    test('médaillon rond, nom et bourse avec la gemme ; pas de version', () => {
      render(barreEleve());
      const banniere = screen.getByRole('banner');
      expect(banniere).toHaveClass('gl-topbar--table');
      const compte = screen.getByTestId('gl-topbar-compte');
      expect(within(compte).getByTestId('gl-topbar-medaillon')).toHaveClass('gl-topbar-medaillon');
      expect(within(compte).getByText('joueur-a')).toBeInTheDocument();
      const bourse = within(compte).getByRole('status', { name: '3 gemmes' });
      // Une seule gemme (DEC-114) : `GLGemme`, plus la pièce dorée.
      expect(bourse.querySelector('[data-testid="gl-gemme"]')).not.toBeNull();
      expect(bourse.querySelector('.gl-jeton-gemme')).toBeNull();
      expect(screen.queryByLabelText(/Version/)).not.toBeInTheDocument();
      // Le « ? » reste dans le dock : la barre n'en porte pas.
      expect(within(banniere).queryByText('?')).toBeNull();
    });

    test('pseudo long (DEC-124) : nom complet au survol et dans le nom du bouton du compte', () => {
      const pseudo = 'Bartholomeo-Licorne-des-Brumes-x';
      expect(pseudo).toHaveLength(32);
      const { unmount } = render(
        barreEleve({ auth: { displayName: pseudo, userType: 'gl_player' } }),
      );
      const nom = within(screen.getByTestId('gl-topbar-compte')).getByText(pseudo);
      expect(nom).toHaveClass('gl-user-name');
      expect(nom).toHaveAttribute('title', pseudo);
      expect(screen.getByTestId('gl-topbar-compte-bouton')).toHaveAccessibleName(pseudo);
      unmount();
      // Hors table (barre classique) : même attribut.
      render(barreEleve({ table: false, auth: { displayName: pseudo, userType: 'gl_player' } }));
      expect(screen.getByText(pseudo)).toHaveAttribute('title', pseudo);
    });

    test('commandes de l’élève (DEC-111) : à droite de la barre, après la bourse', () => {
      render(
        barreEleve({
          actions: (
            <>
              <button type="button">Comprendre le jeu</button>
              <button type="button">Notifications (0 non lues)</button>
            </>
          ),
        }),
      );
      const compte = screen.getByTestId('gl-topbar-compte');
      const commandes = within(compte).getByTestId('gl-topbar-actions');
      expect(
        within(commandes)
          .getAllByRole('button')
          .map((b) => b.textContent),
      ).toEqual(['Comprendre le jeu', 'Notifications (0 non lues)']);
      // La bourse précède les commandes.
      const bourse = within(compte).getByRole('status', { name: '3 gemmes' });
      expect(bourse.compareDocumentPosition(commandes) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });

    test('« Mon profil » et « Déconnexion » restent atteignables au clavier, derrière le nom', () => {
      const onOpenProfile = vi.fn();
      const onLogout = vi.fn();
      render(barreEleve({ onOpenProfile, onLogout }));
      expect(screen.queryByRole('button', { name: 'Mon profil' })).toBeNull();
      const bouton = screen.getByTestId('gl-topbar-compte-bouton');
      expect(bouton.tagName).toBe('BUTTON');
      expect(bouton).toHaveAttribute('aria-expanded', 'false');
      bouton.focus();
      expect(bouton).toHaveFocus();
      fireEvent.click(bouton);
      expect(bouton).toHaveAttribute('aria-expanded', 'true');
      const menu = document.getElementById(bouton.getAttribute('aria-controls'));
      expect(menu).not.toBeNull();
      // Deux boutons secondaires de la charte (`DEC-162`), par `GLButton`.
      for (const nom of ['Mon profil', 'Déconnexion']) {
        expect(within(menu).getByRole('button', { name: nom })).toHaveClass(
          'gl-btn',
          'gl-btn--secondary',
        );
      }
      fireEvent.click(within(menu).getByRole('button', { name: 'Mon profil' }));
      expect(onOpenProfile).toHaveBeenCalledTimes(1);
      // Le menu s'est refermé ; on le rouvre, puis Échap le referme.
      fireEvent.click(bouton);
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(bouton).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(bouton);
      fireEvent.click(screen.getByRole('button', { name: 'Déconnexion' }));
      expect(onLogout).toHaveBeenCalledTimes(1);
    });

    test('table éteinte : la barre d’avant (« Mon profil » et « Déconnexion » visibles)', () => {
      render(barreEleve({ table: false }));
      expect(screen.getByRole('banner')).not.toHaveClass('gl-topbar--table');
      expect(screen.getByRole('button', { name: 'Mon profil' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Déconnexion' })).toBeInTheDocument();
    });

    test('staff : AppGL ne lui pose pas la table — sa barre garde la version', () => {
      render(
        <GLTopBar
          tabs={[{ id: 'maps', label: 'Le chemin', icon: '🗺️' }]}
          activeTab="maps"
          onTabChange={() => {}}
          auth={{ displayName: 'MJ Test', userType: 'gl_admin' }}
          onLogout={() => {}}
          showVersion
          appVersion="1.57.23"
        />,
      );
      expect(screen.getByRole('banner')).not.toHaveClass('gl-topbar--table');
      expect(screen.getByLabelText('Version 1.57.23')).toBeInTheDocument();
    });
  });

  describe('cinq onglets (lot ecrans-8)', () => {
    const allModules = Object.fromEntries(Object.keys(GL_MODULE_DEFAULTS).map((k) => [k, true]));
    const options = { modules: allModules, vitalityEnabled: true, chasse: true };
    const barre = (props = {}) => (
      <GLTopBar
        tabs={filterGlTabs({ ...options, showStaffAdminUi: false })}
        activeTab="seuil"
        onTabChange={() => {}}
        auth={{ displayName: 'joueur-a', userType: 'gl_player' }}
        onLogout={() => {}}
        table
        {...props}
      />
    );

    test('élève : cinq onglets dans l’ordre du parcours, sans emoji', () => {
      render(barre());
      const onglets = within(
        screen.getByRole('tablist', { name: 'Navigation du jeu' }),
      ).getAllByRole('tab');
      expect(onglets.map((o) => o.textContent)).toEqual([
        'Mon sac',
        'Le chemin',
        'Le carnet',
        'La nature',
        'La caravane',
      ]);
      // Sans image dans la médiathèque : le libellé seul — ni emoji, ni icône de repli.
      for (const onglet of onglets) {
        expect(onglet.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
        expect(onglet.querySelector('.gl-tab-icon')).toBeNull();
        expect(onglet.querySelector('img')).toBeNull();
      }
      for (const retire of [
        /aventure/i,
        'Le monde G&L',
        'Les joueurs',
        'Journal',
        'Statistiques',
      ]) {
        expect(screen.queryByRole('tab', { name: retire })).not.toBeInTheDocument();
      }
    });

    test('table éteinte : l’élève retrouve les emoji d’avant, sur les mêmes cinq onglets', () => {
      render(barre({ table: false }));
      expect(screen.getAllByRole('tab')).toHaveLength(5);
      expect(screen.getByText('🗺️')).toHaveClass('gl-tab-icon');
    });

    test('prof : Console du prof d’abord, ses emoji, et toutes ses vues', () => {
      render(
        barre({
          tabs: filterGlTabs({ ...options, showStaffAdminUi: true }),
          activeTab: 'mj',
          auth: { displayName: 'MJ Test', userType: 'gl_admin' },
          canSwitchGlPlayerView: true,
          table: false,
        }),
      );
      // Sa barre tient sur deux rangées (marque et compte, puis onglets) : cf. `.gl-topbar--prof`.
      expect(document.querySelector('.gl-topbar')).toHaveClass('gl-topbar--prof');
      const onglets = screen.getAllByRole('tab');
      expect(onglets.map((o) => o.querySelector('.gl-tab-label').textContent)).toEqual([
        'Console du prof',
        'Le chemin',
        'Le carnet',
        'La nature',
        'La caravane',
        'Journal',
        'Statistiques',
        'Sorts',
        'Administrer',
      ]);
      expect(screen.getByText('🎲')).toHaveClass('gl-tab-icon');
      expect(screen.getByText('🗺️')).toHaveClass('gl-tab-icon');
    });
  });
});
