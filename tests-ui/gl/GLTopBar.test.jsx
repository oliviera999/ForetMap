import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { GLTopBar } from '../../src/gl/components/GLTopBar.jsx';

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

    test('médaillon rond, nom et bourse en jeton ; pas de version', () => {
      render(barreEleve());
      const banniere = screen.getByRole('banner');
      expect(banniere).toHaveClass('gl-topbar--table');
      const compte = screen.getByTestId('gl-topbar-compte');
      expect(within(compte).getByTestId('gl-topbar-medaillon')).toHaveClass('gl-topbar-medaillon');
      expect(within(compte).getByText('joueur-a')).toBeInTheDocument();
      const bourse = within(compte).getByRole('status', { name: '3 gemmes' });
      expect(bourse.querySelector('.gl-jeton-gemme')).not.toBeNull();
      expect(screen.queryByLabelText(/Version/)).not.toBeInTheDocument();
      // Le « ? » reste dans le dock : la barre n'en porte pas.
      expect(within(banniere).queryByText('?')).toBeNull();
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
});
