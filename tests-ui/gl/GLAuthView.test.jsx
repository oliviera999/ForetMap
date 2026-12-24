import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GLAuthView } from '../../src/gl/components/GLAuthView.jsx';

const apiGlMock = vi.fn();

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

vi.mock('../../src/services/api.js', () => ({
  withAppBase: (path) => path,
}));

describe('GLAuthView', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ title: 'G&L', subtitle: '', allowGoogleStaff: false });
  });

  // DEC-194 : le logotype du jeu porte le titre et « Le livre de Sélène ».
  test('le logotype remplace le titre et le sous-titre, le nom du jeu se dit une seule fois', async () => {
    apiGlMock.mockResolvedValue({
      title: 'Gnomes & Licornes',
      subtitle: 'Le livre de Sélène',
      brand: { slots: { hero: { imageUrl: '/uploads/h.webp', title: 'Gnomes & Licornes' } } },
    });
    const { container } = render(<GLAuthView onLogin={() => {}} />);
    await waitFor(() => expect(container.querySelector('.gl-auth-bandeau')).toBeTruthy());
    const logo = screen.getByRole('heading', { level: 1, name: 'Gnomes & Licornes' });
    expect(logo.querySelector('img').getAttribute('src')).toMatch(
      /^\/gl\/logo\/gl-logotype-tresse-fonce\.svg\?v=\d+$/,
    );
    // La place est réservée avant l'arrivée du dessin.
    expect(logo.querySelector('img').getAttribute('width')).toBe('2213');
    expect(logo.querySelector('img').getAttribute('decoding')).toBe('async');
    expect(container.textContent).not.toContain('Gnomes & Licornes');
    expect(screen.queryByText('Le livre de Sélène')).toBeNull();
    expect(container.innerHTML.split('Gnomes &amp; Licornes')).toHaveLength(2);
  });

  test('un logo envoyé depuis la charte prime', async () => {
    apiGlMock.mockResolvedValueOnce({
      title: 'G&L',
      subtitle: '',
      allowGoogleStaff: false,
      brand: { logoUrl: '/uploads/gl_brand/optim/logo-abc-w512.webp' },
    });
    render(<GLAuthView onLogin={() => {}} />);
    const logo = await screen.findByAltText('G&L');
    await waitFor(() =>
      expect(logo.getAttribute('src')).toBe('/uploads/gl_brand/optim/logo-abc-w512.webp'),
    );
  });

  // Chantier G&L « décisions », contenu-5.4 (I8) : l'image d'accueil de la marque est montée
  // par `GLBrandBandeau`, au-dessus de la carte de connexion — une seule fois.
  test('l’image d’accueil de la marque apparaît une seule fois', async () => {
    const heroUrl = '/uploads/gl_brand/optim/hero-abc-w1600.webp';
    apiGlMock.mockResolvedValueOnce({
      title: 'G&L',
      subtitle: '',
      allowGoogleStaff: false,
      brand: { slots: { hero: { imageUrl: heroUrl } } },
    });
    const { container } = render(<GLAuthView onLogin={() => {}} />);
    await waitFor(() => {
      expect(container.querySelectorAll('.gl-auth-bandeau')).toHaveLength(1);
    });
    const html = container.innerHTML;
    expect(html.split('hero-abc-w1600.webp').length - 1).toBe(1);
    expect(container.querySelector(`img[src="${heroUrl}"]`)).toBeNull();
  });

  describe('les vignettes de l’accueil', () => {
    const slots = {
      card_world: { imageUrl: '/uploads/m.webp', title: 'Un monde', tab: 'world' },
      card_rules: { imageUrl: '/uploads/r.webp', title: 'Les règles', tab: 'rules' },
      card_spells: { imageUrl: '/uploads/s.webp', title: 'Les sortilèges', tab: 'spells' },
    };
    const servir = (guestModeEnabled) =>
      apiGlMock.mockImplementation(async (url) =>
        url === '/api/gl/auth/guest'
          ? { authToken: 'jeton-invite', auth: { userType: 'gl_guest' } }
          : { title: 'G&L', guestModeEnabled, brand: { slots } },
      );

    test.each([
      ['Le monde', 'world'],
      ['Les règles du jeu', 'rules'],
      ['Essaie un tour', 'discovery'],
    ])('« %s » entre dans la vitrine, sur l’écran « %s »', async (nom, tab) => {
      servir(true);
      const onLogin = vi.fn();
      render(<GLAuthView onLogin={onLogin} />);
      fireEvent.click(await screen.findByRole('button', { name: nom }));
      await waitFor(() => expect(onLogin).toHaveBeenCalledTimes(1));
      expect(onLogin).toHaveBeenCalledWith(
        { authToken: 'jeton-invite', auth: { userType: 'gl_guest' } },
        tab,
      );
    });

    test('vitrine fermée : des images avec leur légende, rien à toucher', async () => {
      servir(false);
      render(<GLAuthView onLogin={() => {}} />);
      expect(await screen.findByText('Les sortilèges')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Les sortilèges' })).toBeNull();
      expect(screen.queryByText('Essaie un tour')).toBeNull();
    });
  });

  // D6 (audit du 20/12/2026) : `integration.google.enabled` coupé → les deux drapeaux sont faux.
  test('le bouton Google suit les drapeaux du serveur', async () => {
    const config = { title: 'G&L', subtitle: '', guestModeEnabled: true };
    apiGlMock.mockResolvedValue({ ...config, allowGoogleStaff: true, allowGooglePlayer: true });
    const { unmount } = render(<GLAuthView onLogin={() => {}} />);
    await screen.findByText('Continuer avec Google');
    unmount();
    apiGlMock.mockResolvedValue({ ...config, allowGoogleStaff: false, allowGooglePlayer: false });
    render(<GLAuthView onLogin={() => {}} />);
    await screen.findByText('Découvrir sans compte');
    expect(screen.queryByText('Continuer avec Google')).toBeNull();
  });

  // DEC-173 : le formulaire d'abord, à l'œil, au clavier et au lecteur d'écran.
  test('ordre de la page : bandeau, formulaire, quatrième de couverture, vignettes', async () => {
    const image = (nom) => `/uploads/gl_brand/${nom}.png`;
    apiGlMock.mockResolvedValue({
      title: 'G&L',
      brand: {
        logoUrl: image('logo'),
        slots: {
          hero: { imageUrl: image('hero'), title: 'Bandeau', frame: { focalX: 30, focalY: 70 } },
          card_world: { imageUrl: image('world'), title: 'Un monde' },
        },
      },
    });
    const { container } = render(<GLAuthView onLogin={() => {}} />);
    await screen.findByText('Un monde');
    const suite = [
      '.gl-auth-bandeau',
      '.gl-auth-title',
      '.gl-auth-logo',
      'input[autocomplete="username"]',
      'input[autocomplete="current-password"]',
      'button[type="submit"]',
      '.gl-auth-backcover',
      '.gl-brand-hub__cards',
    ].map((selecteur) => container.querySelector(selecteur));
    expect(suite).not.toContain(null);
    for (let i = 1; i < suite.length; i += 1) {
      expect(
        suite[i - 1].compareDocumentPosition(suite[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    // Le cadrage posé dans l'administration s'applique au bandeau.
    const cadre = container.querySelector('.gl-auth-bandeau__image');
    expect(cadre.style.getPropertyValue('--gl-hero-focal-x')).toBe('30%');
    expect(cadre.style.getPropertyValue('--gl-hero-focal-y')).toBe('70%');
  });

  test('soumet le formulaire et appelle onLogin', async () => {
    apiGlMock
      .mockResolvedValueOnce({ title: 'G&L', subtitle: '', allowGoogleStaff: false })
      .mockResolvedValueOnce({ authToken: 'tok' });
    const onLogin = vi.fn();
    render(<GLAuthView onLogin={onLogin} />);

    fireEvent.change(screen.getByLabelText(/Ton pseudo/), { target: { value: 'teamA' } });
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Franchir le miroir' }));

    await waitFor(() => expect(onLogin).toHaveBeenCalledTimes(1));
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/auth/login', 'POST', {
      identifier: 'teamA',
      password: '1234',
    });
  });

  test('affiche le panneau mot de passe oublié et envoie la demande', async () => {
    apiGlMock
      .mockResolvedValueOnce({ title: 'G&L', subtitle: '', allowGoogleStaff: false })
      .mockResolvedValueOnce({
        ok: true,
        message: 'Si un compte existe, un email de réinitialisation a été envoyé.',
      });
    render(<GLAuthView onLogin={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: /Mot de passe oublié/i }));
    fireEvent.change(screen.getByLabelText(/^E-mail$/i), { target: { value: 'mj@ecole.local' } });
    fireEvent.click(screen.getByRole('button', { name: /Envoyer un lien de réinitialisation/i }));

    await waitFor(() => {
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/auth/forgot-password', 'POST', {
        email: 'mj@ecole.local',
      });
    });
    expect(screen.getByText(/email de réinitialisation/i)).toBeInTheDocument();
  });

  test('affiche un message d’erreur si login échoue', async () => {
    apiGlMock
      .mockResolvedValueOnce({ title: 'G&L', subtitle: '', allowGoogleStaff: false })
      .mockRejectedValueOnce(new Error('Identifiant ou mot de passe incorrect'));
    render(<GLAuthView onLogin={() => {}} />);

    fireEvent.change(screen.getByLabelText(/Ton pseudo/), { target: { value: 'teamA' } });
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'bad' } });
    fireEvent.click(screen.getByRole('button', { name: 'Franchir le miroir' }));

    await waitFor(() => {
      expect(screen.getByText(/Identifiant ou mot de passe incorrect/)).toBeInTheDocument();
    });
  });

  test('affiche la page de garde (titre, accroche tournante, baseline, CTA miroir)', async () => {
    render(<GLAuthView onLogin={() => {}} />);

    expect(
      await screen.findByText(/découvre ce qui fait tenir le monde vivant/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Franchir le miroir' })).toBeInTheDocument();
    const tagline = screen.getByTestId('gl-auth-tagline');
    expect(tagline.textContent.trim().length).toBeGreaterThan(0);
    expect(screen.getByText('Lire la quatrième de couverture')).toBeInTheDocument();
    expect(screen.getByText(/Une voyageuse est partie avant toi/i)).toBeInTheDocument();
  });

  test('propose la notice « Vos données » avant toute connexion (RGPD, RG1)', async () => {
    render(<GLAuthView onLogin={() => {}} />);
    const link = await screen.findByRole('link', { name: 'Vos données' });
    expect(link.getAttribute('href')).toMatch(/\/confidentialite$/);
  });

  /**
   * `DEC-112` (lot compte-1) : pseudo, mot de passe, « Franchir le miroir », puis une rangée de
   * liens discrets ; « Revoir l'intro » sous la carte, à côté de « Vos données » ; plus de version.
   */
  describe('connexion en une porte (DEC-112)', () => {
    const config = {
      title: 'G&L',
      subtitle: 'L’aventure commence ici',
      allowGoogleStaff: false,
      guestModeEnabled: true,
      modules: { introEnabled: true },
    };

    test('ordre de la page de garde : logotype, accroche, phrase d’appel', async () => {
      apiGlMock.mockResolvedValue(config);
      const { container } = render(<GLAuthView onLogin={() => {}} config={config} />);
      await screen.findByRole('heading', { level: 1, name: 'G&L' });
      expect(
        [...container.querySelector('.gl-auth-tete').children].map((el) => el.className),
      ).toEqual(['gl-auth-title', 'gl-auth-cover']);
      const ordre = [...container.querySelector('.gl-auth-cover').children].map(
        (el) => el.className,
      );
      expect(ordre).toHaveLength(2);
      expect(ordre[0]).toContain('gl-auth-tagline');
      expect(ordre[1]).toContain('gl-auth-baseline');
    });

    test('sous « Franchir le miroir », deux liens discrets, les autres dans « Plus »', async () => {
      apiGlMock.mockResolvedValue(config);
      render(<GLAuthView onLogin={() => {}} config={config} onClassCode={() => {}} />);
      const liens = await screen.findByTestId('gl-auth-liens');
      await waitFor(() =>
        expect([...liens.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
          'J’ai le code de la classe',
          'Mot de passe oublié ?',
        ]),
      );
      // coherence-1, étape 10 : « Découvrir sans compte » est rangé dans « Plus ».
      const plus = screen.getByTestId('gl-auth-plus');
      expect(plus.querySelector('summary')).toHaveTextContent('Plus');
      expect([...plus.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
        'Découvrir sans compte',
      ]);
      for (const lien of liens.querySelectorAll('button')) {
        expect(lien).toHaveClass('gl-auth-lien');
        expect(lien).not.toHaveClass('gl-btn');
      }
      // « Franchir le miroir » précède la rangée.
      const cta = screen.getByRole('button', { name: 'Franchir le miroir' });
      expect(cta.compareDocumentPosition(liens) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });

    // Audit du 14/12/2026 (M8) : pendant l'entrée en découverte, « … » se lit sur son lien.
    test('« Découvrir sans compte » en cours : « Franchir le miroir » garde son libellé', async () => {
      let entrer = null;
      apiGlMock.mockImplementation(async (path) => {
        if (path === '/api/gl/auth/guest') {
          return new Promise((resolve) => {
            entrer = resolve;
          });
        }
        return config;
      });
      const onLogin = vi.fn();
      render(<GLAuthView onLogin={onLogin} config={config} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Découvrir sans compte' }));
      await waitFor(() => expect(entrer).not.toBeNull());
      expect(screen.getByRole('button', { name: 'Franchir le miroir' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '…' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Découvrir sans compte…' })).toHaveAttribute(
        'aria-busy',
        'true',
      );
      entrer({ authToken: 'jeton', auth: { userType: 'gl_guest' } });
      await waitFor(() => expect(onLogin).toHaveBeenCalledTimes(1));
    });

    test('« Revoir l’intro » est sous la carte, à côté de « Vos données »', async () => {
      apiGlMock.mockResolvedValue(config);
      const { container } = render(<GLAuthView onLogin={() => {}} config={config} />);
      const revoir = await screen.findByRole('button', { name: /Revoir l.intro/ });
      expect(container.querySelector('.gl-auth-card').contains(revoir)).toBe(false);
      const pied = container.querySelector('.gl-auth-privacy');
      expect(pied.contains(revoir)).toBe(true);
      expect(pied).toContainElement(screen.getByRole('link', { name: 'Vos données' }));
    });

    test('la version n’est plus affichée sur l’écran de connexion', async () => {
      apiGlMock.mockResolvedValue(config);
      render(<GLAuthView onLogin={() => {}} config={config} appVersion="1.271.11" />);
      await screen.findByRole('button', { name: 'Franchir le miroir' });
      expect(screen.queryByText(/Version/)).toBeNull();
      expect(screen.queryByText(/1\.271\.11/)).toBeNull();
    });
  });
});
