import { useEffect, useId, useState } from 'react';

import { withAppBase } from '../../shared/appBase.js';
import { apiGL } from '../services/apiGL.js';
import { setGlSocketIoAllowWebsocket } from '../utils/glSocketIoTransport.js';
import { GLBrandBandeau, GLBrandHub } from './GLBrandHub.jsx';
import { GLIntroOverlay, hasSeenGlIntro } from './GLIntroOverlay.jsx';
import { tableDeJeuActive, useGlTableDeJeu } from '../utils/glTableDeJeu.js';
import { isModuleEnabled } from '../constants/modules.js';
import {
  GL_AUTH_BACK_COVER,
  GL_AUTH_BASELINE,
  GL_AUTH_CTA_LABEL,
  pickGlAuthTagline,
} from '../constants/authCover.js';
import { GLButton } from './ui/GLButton.jsx';
import { GLField } from './ui/GLField.jsx';
import { GLInput } from './ui/GLInput.jsx';
import { GLSurface } from './ui/GLSurface.jsx';
import { ScrollProgressBar } from '../../shared/components/ScrollProgressBar.jsx';
import { PrivacyNoticeLink } from '../../shared/privacy/PrivacyNoticeLink.jsx';

const OAUTH_ERROR_MESSAGES = {
  oauth_not_configured: 'Connexion Google indisponible (configuration serveur incomplète).',
  oauth_google_refused: 'Connexion Google annulée.',
  oauth_invalid_state: 'Connexion Google invalide (session expirée).',
  oauth_missing_code: 'Connexion Google impossible (code manquant).',
  oauth_missing_id_token: 'Connexion Google impossible (token manquant).',
  oauth_claims_invalid: 'Connexion Google refusée (compte non vérifié).',
  oauth_email_not_allowed: 'Adresse Google non autorisée.',
  oauth_gl_staff_denied: 'Ce compte Google n’a pas accès Gnomes & Licornes.',
  oauth_gl_player_denied:
    'Aucun compte joueur Gnomes & Licornes n’est associé à cette adresse Google.',
  oauth_gl_login_denied: 'Ce compte Google n’a pas accès Gnomes & Licornes.',
  oauth_server_error: 'Erreur serveur pendant la connexion Google.',
};

function startGlGoogleAuth() {
  window.location.assign(withAppBase('/api/gl/auth/google/start'));
}

function readResetParamsFromHash() {
  const hashRaw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  if (!hashRaw) return { token: '', type: '' };
  const params = new URLSearchParams(hashRaw);
  return {
    token: params.get('resetToken') || '',
    type: params.get('resetType') || '',
  };
}

/**
 * Écran de connexion G&L (`DEC-112`, lot compte-1) : titre, accroche, phrase d'appel, sous-titre ;
 * « Connecte-toi avec ton pseudo. » ; pseudo, mot de passe, « Franchir le miroir » ; puis **une
 * rangée de liens discrets** (« Mot de passe oublié ? », « J'ai le code de la classe »,
 * « Découvrir sans compte »). « Revoir l'intro » est sous la carte, à côté de « Vos données ». La
 * version n'est plus affichée ici (elle reste dans « Vos données » et l'administration).
 * Le formulaire d'abord (`DEC-173`) : bandeau bas, carte, « Vos données », puis les vignettes ;
 * pseudo, mot de passe et bouton se voient sans défiler, de 866 × 577 à 390 × 844.
 */
export function GLAuthView({
  onLogin,
  oauthNotice,
  config,
  /** « J'ai le code de la classe » : ouvre l'entrée d'une tablette d'équipe (lot 2). */
  onClassCode = null,
  /**
   * Phrase posée au-dessus du formulaire par l'appelant : vitrine `?demo=parents` dont la
   * découverte est fermée (audit « Découvrir sans compte » du 14/12/2026, M2).
   */
  notice = '',
}) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [platformTitle, setPlatformTitle] = useState('Gnomes & Licornes');
  const [platformSubtitle, setPlatformSubtitle] = useState('');
  const [platformLogoUrl, setPlatformLogoUrl] = useState('');
  const [brandSlots, setBrandSlots] = useState(null);
  const [modules, setModules] = useState(config?.modules || null);
  const [modulesLoaded, setModulesLoaded] = useState(Boolean(config?.modules));
  const [allowGoogle, setAllowGoogle] = useState(false);
  const [guestModeEnabled, setGuestModeEnabled] = useState(Boolean(config?.guestModeEnabled));
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  /** Entrée en découverte en cours : « … » se lit sur son lien, pas sur « Franchir le miroir ». */
  const [guestBusy, setGuestBusy] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [forceIntro, setForceIntro] = useState(false);
  const [introDismissed, setIntroDismissed] = useState(false);
  // Accroche tirée une fois par chargement (les trois registres tournent au hasard).
  const [tagline] = useState(() => pickGlAuthTagline());

  const introModuleEnabled =
    modulesLoaded && isModuleEnabled(modules || config?.modules, 'introEnabled');
  const shouldShowIntro =
    introModuleEnabled && !introDismissed && (forceIntro || !hasSeenGlIntro());

  const fieldIdPrefix = useId();
  const fieldIds = {
    identifier: `${fieldIdPrefix}-identifier`,
    password: `${fieldIdPrefix}-password`,
    forgotEmail: `${fieldIdPrefix}-forgot-email`,
    resetToken: `${fieldIdPrefix}-reset-token`,
    resetPassword: `${fieldIdPrefix}-reset-password`,
  };

  useEffect(() => {
    apiGL('/api/gl/auth/config')
      .then((data) => {
        if (data?.title) setPlatformTitle(String(data.title));
        if (data?.subtitle) setPlatformSubtitle(String(data.subtitle));
        if (data?.brand?.logoUrl) setPlatformLogoUrl(String(data.brand.logoUrl));
        if (data?.brand?.slots) setBrandSlots(data.brand.slots);
        if (data?.modules) setModules(data.modules);
        setModulesLoaded(true);
        setGlSocketIoAllowWebsocket(data?.realtime?.allow_websocket === true);
        const googleReady = !!(data?.allowGoogleStaff || data?.allowGooglePlayer);
        setAllowGoogle(googleReady);
        if (typeof data?.guestModeEnabled === 'boolean') {
          setGuestModeEnabled(data.guestModeEnabled);
        }
      })
      .catch(() => {
        setAllowGoogle(false);
        setModulesLoaded(true);
      });
  }, []);

  useEffect(() => {
    if (!config || typeof config !== 'object') return;
    if (config.title) setPlatformTitle(String(config.title));
    if (config.subtitle) setPlatformSubtitle(String(config.subtitle));
    if (config?.brand?.logoUrl) setPlatformLogoUrl(String(config.brand.logoUrl));
    if (config?.brand?.slots) setBrandSlots(config.brand.slots);
    if (config?.modules) {
      setModules(config.modules);
      setModulesLoaded(true);
    }
    if (typeof config?.guestModeEnabled === 'boolean') {
      setGuestModeEnabled(config.guestModeEnabled);
    }
    if (config.realtime) {
      setGlSocketIoAllowWebsocket(config.realtime.allow_websocket === true);
    }
  }, [config]);

  useEffect(() => {
    if (oauthNotice?.error) {
      setError(OAUTH_ERROR_MESSAGES[oauthNotice.error] || 'Connexion Google refusée.');
    }
    if (oauthNotice?.success) {
      setInfo('Connexion Google réussie.');
      setError('');
    }
  }, [oauthNotice]);

  useEffect(() => {
    const { token } = readResetParamsFromHash();
    if (!token) return;
    setShowForgot(true);
    setResetToken(token);
    const cleanUrl = `${window.location.pathname}${window.location.search}`;
    window.history.replaceState({}, document.title, cleanUrl);
  }, []);

  async function login(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const data = await apiGL('/api/gl/auth/login', 'POST', {
        identifier: identifier.trim(),
        password,
      });
      onLogin(data);
    } catch (err) {
      setError(err.message || 'Connexion impossible');
    } finally {
      setBusy(false);
    }
  }

  async function enterGuestMode() {
    setBusy(true);
    setGuestBusy(true);
    setError('');
    setInfo('');
    try {
      const data = await apiGL('/api/gl/auth/guest', 'POST');
      if (!data?.authToken || !data?.auth) {
        setError('Réponse serveur invalide');
        return;
      }
      onLogin({ authToken: data.authToken, auth: data.auth });
    } catch (err) {
      setError(err.message || 'Mode découverte indisponible');
    } finally {
      setBusy(false);
      setGuestBusy(false);
    }
  }

  async function requestPasswordReset() {
    const email = forgotEmail.trim();
    if (!email) {
      setError('Email requis');
      return;
    }
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const data = await apiGL('/api/gl/auth/forgot-password', 'POST', { email });
      setInfo(data?.message || 'Si un compte existe, un email de réinitialisation a été envoyé.');
    } catch (err) {
      setError(err.message || 'Impossible d’envoyer l’email');
    } finally {
      setBusy(false);
    }
  }

  async function confirmPasswordReset() {
    if (!resetToken.trim() || !resetPassword) {
      setError('Token et nouveau mot de passe requis');
      return;
    }
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await apiGL('/api/gl/auth/reset-password', 'POST', {
        token: resetToken.trim(),
        password: resetPassword,
      });
      setInfo('Mot de passe réinitialisé — tu peux te connecter.');
      setResetPassword('');
      setShowForgot(false);
    } catch (err) {
      setError(err.message || 'Réinitialisation impossible');
    } finally {
      setBusy(false);
    }
  }

  const slots = brandSlots || config?.brand?.slots;
  const onKeyDown = (e) => e.key === 'Enter' && login(e);
  // Table de jeu (lot ecrans-8) : fond bois sous l'image d'accueil, formulaire sur une carte de
  // parchemin. Avant le miroir, le vrai monde : jamais de matière de peuple ici.
  const table = useGlTableDeJeu(tableDeJeuActive(modules || config?.modules));

  return (
    <main
      className={`gl-auth auth-wrap${table.active ? ` ${table.className}` : ''}`}
      style={table.style}
    >
      <GLIntroOverlay
        open={shouldShowIntro}
        onComplete={() => {
          setIntroDismissed(true);
          setForceIntro(false);
        }}
      />
      <ScrollProgressBar />
      <GLBrandBandeau hero={slots?.hero} />

      <GLSurface className="gl-auth-card fade-in" variant="elevated">
        <div className="gl-auth-tete">
          {platformLogoUrl ? (
            <img
              src={platformLogoUrl}
              alt="Logo plateforme"
              className="gl-auth-logo"
              width={64}
              height={64}
              decoding="async"
            />
          ) : null}
          <header className="gl-auth-cover">
            <h1 className="gl-auth-title">{platformTitle}</h1>
            <p className="gl-auth-tagline" data-testid="gl-auth-tagline">
              {tagline.text}
            </p>
            <p className="gl-auth-baseline gl-hint">{GL_AUTH_BASELINE}</p>
            {platformSubtitle ? <p className="gl-hint">{platformSubtitle}</p> : null}
          </header>
        </div>
        <p className="gl-hint">Connecte-toi avec ton pseudo.</p>

        {notice ? (
          <p className="gl-hint" role="status" data-testid="gl-auth-notice">
            {notice}
          </p>
        ) : null}
        {info ? <div className="gl-success-banner">{info}</div> : null}
        {error ? (
          <p className="gl-error">
            {/* ⚠ en texte (U+FE0E) : il prend la couleur du thème, pas celle d'un émoji. */}
            {'\u26A0\uFE0E'} {error}
          </p>
        ) : null}

        <form onSubmit={login} className="gl-form">
          <GLField htmlFor={fieldIds.identifier} label="Ton pseudo">
            <GLInput
              id={fieldIds.identifier}
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              autoComplete="username"
              onKeyDown={onKeyDown}
            />
          </GLField>
          <GLField htmlFor={fieldIds.password} label="Mot de passe">
            <GLInput
              id={fieldIds.password}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              onKeyDown={onKeyDown}
            />
          </GLField>
          <GLButton type="submit" variant="primary" loading={busy && !guestBusy}>
            {busy && !guestBusy ? '…' : GL_AUTH_CTA_LABEL}
          </GLButton>
          {/* Deux liens sous le bouton (coherence-1) : le code de la classe, le mot de passe
              oublié ; les autres entrées dans « Plus ». */}
          <div className="gl-auth-liens" data-testid="gl-auth-liens">
            {onClassCode ? (
              <button
                type="button"
                className="gl-auth-lien"
                onClick={onClassCode}
                disabled={busy}
                data-testid="gl-auth-class-code"
              >
                J’ai le code de la classe
              </button>
            ) : null}
            <button
              type="button"
              className="gl-auth-lien"
              onClick={() => {
                setShowForgot((v) => !v);
                setError('');
                setInfo('');
              }}
              disabled={busy}
              aria-expanded={showForgot}
            >
              {showForgot ? 'Masquer mot de passe oublié' : 'Mot de passe oublié ?'}
            </button>
          </div>
          {guestModeEnabled || allowGoogle ? (
            <details className="gl-auth-plus" data-testid="gl-auth-plus">
              <summary className="gl-auth-lien">Plus</summary>
              <div className="gl-auth-liens">
                {guestModeEnabled ? (
                  <button
                    type="button"
                    className="gl-auth-lien"
                    onClick={enterGuestMode}
                    disabled={busy}
                    aria-busy={guestBusy || undefined}
                  >
                    {guestBusy ? 'Découvrir sans compte…' : 'Découvrir sans compte'}
                  </button>
                ) : null}
                {allowGoogle ? (
                  <button
                    type="button"
                    className="gl-auth-lien"
                    onClick={() => startGlGoogleAuth()}
                    disabled={busy}
                  >
                    Continuer avec Google
                  </button>
                ) : null}
              </div>
            </details>
          ) : null}
        </form>

        {showForgot ? (
          <div className="gl-forgot-panel gl-form">
            <p className="gl-hint" style={{ marginTop: 0 }}>
              Saisis l’adresse e-mail de ton compte joueur ou MJ/Admin. Si elle est reconnue, un
              lien de réinitialisation t’est envoyé.
            </p>
            <GLField htmlFor={fieldIds.forgotEmail} label="E-mail">
              <GLInput
                id={fieldIds.forgotEmail}
                type="email"
                value={forgotEmail}
                onChange={(event) => setForgotEmail(event.target.value)}
                autoComplete="email"
                placeholder="moi@exemple.com"
              />
            </GLField>
            <GLButton type="button" variant="ghost" onClick={requestPasswordReset} disabled={busy}>
              Envoyer un lien de réinitialisation
            </GLButton>
            <GLField
              htmlFor={fieldIds.resetToken}
              label="Code reçu par e-mail (si le lien ne s’ouvre pas)"
            >
              <GLInput
                id={fieldIds.resetToken}
                value={resetToken}
                onChange={(event) => setResetToken(event.target.value)}
                placeholder="Coller le token du mail"
                autoComplete="off"
              />
            </GLField>
            <GLField htmlFor={fieldIds.resetPassword} label="Nouveau mot de passe">
              <GLInput
                id={fieldIds.resetPassword}
                type="password"
                value={resetPassword}
                onChange={(event) => setResetPassword(event.target.value)}
                autoComplete="new-password"
              />
            </GLField>
            <GLButton type="button" variant="ghost" onClick={confirmPasswordReset} disabled={busy}>
              Valider la réinitialisation
            </GLButton>
          </div>
        ) : null}

        <details className="gl-auth-backcover">
          <summary>Lire la quatrième de couverture</summary>
          {GL_AUTH_BACK_COVER.map((paragraph) => (
            <p key={paragraph.slice(0, 24)} className="gl-auth-backcover__text">
              {paragraph}
            </p>
          ))}
        </details>
      </GLSurface>
      {/* Notice publique « Vos données », lisible avant toute connexion (audit RGPD du
          30/09/2026, RG1). */}
      <p className="gl-auth-privacy">
        <PrivacyNoticeLink />
        {introModuleEnabled ? (
          <button
            type="button"
            className="gl-auth-lien"
            onClick={() => {
              setIntroDismissed(false);
              setForceIntro(true);
            }}
            disabled={busy || shouldShowIntro}
          >
            Revoir l&apos;intro
          </button>
        ) : null}
      </p>
      {/* Les vignettes après le formulaire, à l'œil comme au lecteur d'écran (DEC-173). */}
      <GLBrandHub slots={slots} sansHero />
    </main>
  );
}
