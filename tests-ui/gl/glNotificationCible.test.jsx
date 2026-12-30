import { describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GLNotificationsCenter } from '../../src/gl/components/GLNotificationsCenter.jsx';
import { GL_VALID_TABS } from '../../src/gl/constants/app-runtime.js';
import { filterGlTabs, glTabLabel } from '../../src/gl/utils/glAppShellHelpers.js';
import { resolveGlNotificationCible } from '../../src/gl/utils/glNotificationCible.js';
import textes from '../../lib/glNotificationTextes.js';

const TOUT = {
  voyageurEnabled: true,
  loreCarnetEnabled: true,
  journalEnabled: true,
  forumEnabled: true,
  marketEnabled: true,
  playerJournalEnabled: true,
};
const session = (modules = TOUT, options = {}) => ({
  modules,
  options,
  staff: false,
  tabs: filterGlTabs({ modules, ...options, showStaffAdminUi: false }),
});

describe('resolveGlNotificationCible', () => {
  test('l’écran, l’endroit et le libellé du bouton', () => {
    expect(resolveGlNotificationCible('seuil#badges', session())).toEqual({
      tab: 'seuil',
      endroit: 'badges',
      label: 'Ouvrir « Mon sac »',
    });
    expect(resolveGlNotificationCible('selene-carnet', session())).toMatchObject({
      tab: 'selene-carnet',
      endroit: null,
      label: 'Ouvrir « Mes pages »',
    });
  });

  test('sans cible, ou écran fermé pour l’élève : aucun bouton', () => {
    expect(resolveGlNotificationCible(null, session())).toBeNull();
    expect(resolveGlNotificationCible('forum', session(TOUT, { forumVide: true }))).toBeNull();
    const sansPages = session({ ...TOUT, loreCarnetEnabled: false });
    expect(resolveGlNotificationCible('selene-carnet', sansPages)).toBeNull();
    const sansSac = session({ ...TOUT, voyageurEnabled: false });
    expect(resolveGlNotificationCible('seuil#sorts', sansSac)).toBeNull();
  });

  test('pendant un tour, ni badges ni sorts du sac ; pendant une question, rien', () => {
    const tour = { ...session(), tour: true };
    expect(resolveGlNotificationCible('seuil#sorts', tour)).toBeNull();
    expect(resolveGlNotificationCible('seuil', tour)).toMatchObject({ tab: 'seuil' });
    expect(resolveGlNotificationCible('forum', tour)).toMatchObject({ tab: 'forum' });
    expect(resolveGlNotificationCible('forum', { ...tour, question: true })).toBeNull();
  });

  test('chaque cible écrite par le serveur existe et porte un nom', () => {
    const avis = [
      textes.donDePage('X'),
      textes.donDeRessources('des gemmes'),
      textes.pageOfferte(),
      textes.reponseForum('X'),
      ...Object.values(textes.REPONSES_DU_PROF),
    ];
    const cibles = avis.map((a) => a.cible).filter(Boolean);
    expect(cibles).toHaveLength(7);
    for (const cible of cibles) {
      const [tab, endroit = 'sorts'] = cible.split('#');
      expect(GL_VALID_TABS.has(tab), cible).toBe(true);
      expect(glTabLabel(tab), cible).not.toBe('');
      expect(['badges', 'sorts']).toContain(endroit);
    }
  });
});

describe('la cloche ouvre l’écran d’un avis', () => {
  const avis = (id, cible) => ({ id, category: 'badge', title: `Avis ${id}`, ts: 1e12, cible });

  test('un bouton par avis qui mène quelque part ; il ferme le panneau', () => {
    const onOuvrir = vi.fn();
    render(
      <GLNotificationsCenter
        items={[avis('srv-1', 'seuil#badges'), avis('srv-2', null)]}
        unreadCount={2}
        onMarkAllRead={() => {}}
        onClear={() => {}}
        cibleDe={(item) => resolveGlNotificationCible(item.cible, session())}
        onOuvrir={onOuvrir}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir « Mon sac »' }));
    expect(onOuvrir).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'srv-1' }),
      expect.objectContaining({ tab: 'seuil', endroit: 'badges' }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
