import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { getBuildBrand } from '../../shared/brand/brandNames.js';
import { useStickyHeaderScrolled } from '../../shared/hooks/useStickyHeaderScrolled.js';
import { GL_MOBILE_PRIMARY_TAB_IDS } from '../constants/app-runtime.js';
import { MEDIA } from '../../shared/breakpoints.js';
import { useMediaQuery } from '../../shared/hooks/useMediaQuery.js';
import { GLAppVersionBadge } from './GLAppVersionBadge.jsx';
import { GLLogo } from './GLLogo.jsx';
import { GLBottomNav, GLMobileNavDrawer, GLNavTabButton } from './GLMobileNav.jsx';
import { GLMascotAvatar } from './GLMascotAvatar.jsx';
import { GLVitalityBadge } from './GLVitalityDisplay.jsx';
import { GLButton } from './ui/GLButton.jsx';

export const GL_TAB_ID_PREFIX = 'gl-tab';
export const GL_TABPANEL_ID_PREFIX = 'gl-tabpanel';

/**
 * Au plus cinq onglets tiennent dans la barre du bas d'un téléphone, même en 360 px (`DEC-111`,
 * libellé sur deux lignes permis) : un élève y a tous les siens, sans « Plus ». Au-delà (staff),
 * trois onglets épinglés et « Plus ».
 */
export const GL_BOTTOM_NAV_MAX_TABS = 5;

export function GLTopBar({
  tabs,
  activeTab,
  onTabChange,
  auth,
  platformTitle,
  platformSubtitle,
  brandLogoUrl,
  onLogout,
  onOpenProfile,
  onOpenStats = null,
  playerMascotId,
  vitalityEnabled = false,
  playerHealthPoints = null,
  playerPowerPoints = null,
  /** Ensemble unifié (M1) : une seule monnaie — la barre ne montre que les gemmes. */
  gemmesSeules = false,
  playerPlume = false,
  showVersion = false,
  appVersion = null,
  canSwitchGlPlayerView = false,
  glViewMode = 'native',
  onGlViewModeNative = null,
  onGlViewModePlayer = null,
  isGuestMode = false,
  /**
   * Mode séance (console du prof, écran « Jouer le tour ») : `{ partie, tour }`. La barre se
   * réduit à une ligne ; « Menu » redéplie les onglets et le compte.
   */
  seance = null,
  /**
   * Table de jeu (lot ecrans-7), compte d'un élève seulement : la barre tient en une ligne — le
   * médaillon rond de sa mascotte et son nom (qui ouvrent « Mon profil » et « Déconnexion »),
   * sa bourse (la gemme unique, `DEC-114`), puis ses commandes (`actions`). Le staff garde sa barre.
   */
  table = false,
  /**
   * Commandes de l'écran d'un élève (`DEC-111`, lot compte-1) : « Comprendre le jeu » et la
   * cloche, en icônes, à droite de la barre — plus aucun bouton flottant. `null` : le staff garde
   * son empilement flottant.
   */
  actions = null,
  /**
   * Sur « Le chemin » du compte d'un élève (lot charte-1, `DEC-161`) : ref de rappel de
   * l'élément où se loge le bandeau de l'équipe — un seul bandeau. Absent : rien.
   */
  emplacementBandeau = undefined,
}) {
  const isScrolled = useStickyHeaderScrolled();
  const [compteOuvert, setCompteOuvert] = useState(false);
  const compteId = useId();
  const compteRef = useRef(null);
  // Le menu du compte se referme à Échap, ou au toucher hors de lui.
  useEffect(() => {
    if (!compteOuvert) return undefined;
    const fermerSiDehors = (event) => {
      if (compteRef.current && !compteRef.current.contains(event.target)) setCompteOuvert(false);
    };
    const fermerAEchap = (event) => {
      if (event.key === 'Escape') setCompteOuvert(false);
    };
    document.addEventListener('pointerdown', fermerSiDehors);
    document.addEventListener('keydown', fermerAEchap);
    return () => {
      document.removeEventListener('pointerdown', fermerSiDehors);
      document.removeEventListener('keydown', fermerAEchap);
    };
  }, [compteOuvert]);
  const compactNav = useMediaQuery(MEDIA.phone);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const enSeance = !!seance;
  const [menuDeplie, setMenuDeplie] = useState(false);
  // Le menu déplié ne survit pas à l'écran du tour : la séance suivante repart d'une ligne.
  useEffect(() => {
    if (!enSeance) setMenuDeplie(false);
  }, [enSeance]);
  // « Menu » et « Réduire le menu » sont deux boutons de deux rendus : le bouton touché
  // disparaît. Le focus passe à celui qui le remplace, sinon le clavier retombe en haut de page.
  const boutonMenuRef = useRef(null);
  const basculeRef = useRef(false);
  useEffect(() => {
    if (!basculeRef.current) return;
    basculeRef.current = false;
    boutonMenuRef.current?.focus?.();
  }, [menuDeplie]);
  function basculerMenu(deplie) {
    basculeRef.current = true;
    setMenuDeplie(deplie);
  }
  const brand = getBuildBrand();
  const title = String(platformTitle || brand.glName);
  const subtitle = String(platformSubtitle || 'Le jeu de Sciences et Technologie');

  const primaryTabIds = useMemo(() => new Set(GL_MOBILE_PRIMARY_TAB_IDS), []);

  const primaryTabs = useMemo(
    () => tabs.filter((tab) => primaryTabIds.has(tab.id)),
    [tabs, primaryTabIds],
  );

  // Un élève : ses onglets tous en bas, sans « Plus » ni feuille « Navigation ».
  const tousEnBas = tabs.length <= GL_BOTTOM_NAV_MAX_TABS;
  const ongletsDuBas = tousEnBas ? tabs : primaryTabs;
  const overflowCount = tousEnBas ? 0 : Math.max(0, tabs.length - primaryTabs.length);
  // Compte d'un élève, table allumée (lot ecrans-8) : icônes peintes ou libellés seuls, sans emoji.
  const peint = table && !isGuestMode;

  function handleTabChange(tabId) {
    onTabChange(tabId);
    setDrawerOpen(false);
  }

  const bourse =
    vitalityEnabled && playerPowerPoints != null && (gemmesSeules || playerHealthPoints != null) ? (
      <GLVitalityBadge
        health={playerHealthPoints}
        power={playerPowerPoints}
        gemmesSeules={gemmesSeules}
        plume={playerPlume}
        onClick={typeof onOpenStats === 'function' ? onOpenStats : null}
      />
    ) : null;
  const nomAffiche = auth?.displayName || auth?.roleSlug || 'Session';
  const commandes = actions ? (
    <div className="gl-topbar-actions" data-testid="gl-topbar-actions">
      {actions}
    </div>
  ) : null;

  // Table de jeu, compte d'un élève : médaillon et nom (qui ouvrent le compte), puis la bourse.
  const compteTable = (
    <div className="gl-user gl-user--table" data-testid="gl-topbar-compte">
      <div className="gl-compte" ref={compteRef}>
        <button
          type="button"
          className="gl-compte__bouton"
          aria-expanded={compteOuvert}
          aria-controls={compteId}
          onClick={() => setCompteOuvert((v) => !v)}
          data-testid="gl-topbar-compte-bouton"
        >
          {playerMascotId ? (
            <span
              className="gl-topbar-mascot gl-topbar-medaillon"
              aria-hidden="true"
              data-testid="gl-topbar-medaillon"
            >
              <GLMascotAvatar mascotId={playerMascotId} size={40} cadrage="buste" />
            </span>
          ) : null}
          <span className="gl-user-name" title={nomAffiche}>
            {nomAffiche}
          </span>
        </button>
        {compteOuvert ? (
          <div className="gl-compte__menu" id={compteId}>
            {/* Deux boutons secondaires, contour de laiton (`DEC-162`). */}
            <GLButton
              type="button"
              variant="secondary"
              onClick={() => {
                setCompteOuvert(false);
                onOpenProfile?.();
              }}
            >
              Mon profil
            </GLButton>
            <GLButton type="button" variant="secondary" onClick={onLogout}>
              Déconnexion
            </GLButton>
          </div>
        ) : null}
      </div>
      {bourse}
      {commandes}
    </div>
  );

  const userChrome = isGuestMode ? (
    <div className="gl-user">
      <span className="gl-user-name">{auth?.displayName || 'Visiteur'}</span>
      {/* Pas de bouton de sortie ici : le bandeau « Mode découverte » porte le seul geste
          (« Retour à la connexion », ou « Quitter la découverte » pour les parents). */}
      {commandes}
    </div>
  ) : (
    <div className="gl-user">
      {showVersion ? <GLAppVersionBadge appVersion={appVersion} /> : null}
      {playerMascotId ? (
        <span className="gl-topbar-mascot" aria-hidden="true">
          <GLMascotAvatar mascotId={playerMascotId} size={32} cadrage="buste" />
        </span>
      ) : null}
      {bourse}
      <span className="gl-user-name" title={nomAffiche}>
        {nomAffiche}
      </span>
      {canSwitchGlPlayerView ? (
        <>
          {glViewMode !== 'native' && typeof onGlViewModeNative === 'function' ? (
            <button
              type="button"
              className="gl-logout"
              aria-label="Revenir au rôle normal"
              title="Revenir au rôle normal"
              onClick={onGlViewModeNative}
            >
              ↩️
            </button>
          ) : null}
          {glViewMode !== 'player' && typeof onGlViewModePlayer === 'function' ? (
            <button
              type="button"
              className="gl-logout"
              aria-label="Passer en vue joueur"
              title="Passer en vue joueur (aperçu)"
              onClick={onGlViewModePlayer}
            >
              🎮
            </button>
          ) : null}
        </>
      ) : null}
      <button type="button" className="gl-logout" onClick={onOpenProfile}>
        Mon profil
      </button>
      <button type="button" className="gl-logout" onClick={onLogout}>
        Déconnexion
      </button>
      {commandes}
    </div>
  );

  if (enSeance && !menuDeplie) {
    // Une ligne : rien ne doit prendre la place du tour. La navigation du bas (écran étroit)
    // disparaît avec les onglets ; « Menu » rend tout.
    return (
      <div
        className={`gl-topbar gl-topbar--seance${isScrolled ? ' is-scrolled' : ''}`}
        role="banner"
        data-testid="gl-topbar-seance"
      >
        <div className="gl-topbar-seance__titre">
          <strong className="gl-topbar-seance__partie">{seance.partie || title}</strong>
          {seance.tour ? <span className="gl-topbar-seance__tour">{seance.tour}</span> : null}
        </div>
        <button
          type="button"
          className="gl-logout"
          ref={boutonMenuRef}
          aria-expanded="false"
          data-testid="gl-topbar-menu"
          onClick={() => basculerMenu(true)}
        >
          Menu
        </button>
      </div>
    );
  }

  return (
    <>
      <div
        className={`gl-topbar${isScrolled ? ' is-scrolled' : ''}${compactNav ? ' gl-topbar--compact' : ''}${
          table && !isGuestMode ? ' gl-topbar--table' : ''
        }`}
        role="banner"
      >
        <div className="gl-brand">
          <div className="gl-brand-header">
            {/* Le logo porte le nom ; le titre écrit, que les barres étroites masquent, se tait. */}
            <GLLogo logoUrl={brandLogoUrl} alt={title} className="gl-brand-logo" />
            <div>
              <div className="gl-brand-title" aria-hidden="true">
                {title}
              </div>
              {!compactNav && !(table && !isGuestMode) ? (
                <div className="gl-brand-subtitle">{subtitle}</div>
              ) : null}
            </div>
          </div>
        </div>

        {!compactNav ? (
          <nav className="gl-tabs" role="tablist" aria-label="Navigation du jeu">
            {tabs.map((tab) => (
              <GLNavTabButton
                key={tab.id}
                tab={tab}
                activeTab={activeTab}
                onTabChange={handleTabChange}
                tabIdPrefix={GL_TAB_ID_PREFIX}
                panelIdPrefix={GL_TABPANEL_ID_PREFIX}
                peint={peint}
              />
            ))}
          </nav>
        ) : null}

        {table && !isGuestMode ? compteTable : userChrome}
        {/* Une section : le bandeau logé (un `<header>`) n'y devient pas un second repère « banner ». */}
        {emplacementBandeau ? (
          <section className="gl-topbar__bandeau" ref={emplacementBandeau} />
        ) : null}
        {enSeance ? (
          <button
            type="button"
            className="gl-logout gl-topbar-seance__replier"
            ref={boutonMenuRef}
            aria-expanded="true"
            data-testid="gl-topbar-menu"
            onClick={() => basculerMenu(false)}
          >
            Réduire le menu
          </button>
        ) : null}
      </div>

      {compactNav ? (
        <>
          <GLBottomNav
            primaryTabs={ongletsDuBas}
            overflowCount={overflowCount}
            activeTab={activeTab}
            onTabChange={handleTabChange}
            onOpenDrawer={tousEnBas ? null : () => setDrawerOpen(true)}
            tabIdPrefix={GL_TAB_ID_PREFIX}
            panelIdPrefix={GL_TABPANEL_ID_PREFIX}
            peint={peint}
            moreActive={
              !tousEnBas &&
              tabs.some((tab) => tab.id === activeTab) &&
              !primaryTabIds.has(activeTab)
            }
          />
          {drawerOpen && !tousEnBas ? (
            <GLMobileNavDrawer
              open={drawerOpen}
              onClose={() => setDrawerOpen(false)}
              tabs={tabs}
              activeTab={activeTab}
              onTabChange={handleTabChange}
              tabIdPrefix={GL_TAB_ID_PREFIX}
              panelIdPrefix={GL_TABPANEL_ID_PREFIX}
              peint={peint}
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}
