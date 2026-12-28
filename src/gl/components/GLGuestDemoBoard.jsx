import '../styles/gl-decouverte.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { withAppBase } from '../../shared/appBase.js';
import { apiGL } from '../services/apiGL.js';
import { getRuntimeFeuilletZonesForPlateau } from '../data/glFeuilletZonesBundle.js';
import { GLMascotCatalogProvider, useGLMascotCatalog } from '../context/GLMascotCatalogContext.jsx';
import { GLGameBoard } from './GLGameBoard.jsx';
import { GLTenirBandeau } from './tenir/GLTenirBandeau.jsx';
import { GLTenirMoment } from './tenir/GLTenirMoment.jsx';
import { GLFeuilletDiscoveryPopover } from './GLFeuilletDiscoveryPopover.jsx';
import { GLButton } from './ui/GLButton.jsx';
import { GL_DISCOVERY_TAB } from '../constants/app-runtime.js';
import { TENIR_OLU_FALLBACK } from '../constants/tenirTextes.js';
import { ROLES_TENIR } from '../../shared/glSortMomentsCore.js';
import { momentDeLEquipe, retourDuMoment } from '../utils/glTenirMoment.js';
import { peupleDeLEquipe, useGlTableDeJeu } from '../utils/glTableDeJeu.js';
import {
  VITRINE_DES,
  VITRINE_FOUILLES_PAR_TOUR,
  VITRINE_SOUFFLE_MS,
  chapitreDuPlateau1,
  cheminDeLaVitrine,
  jetDeLaVitrine,
  lancerUnDe,
  mascotteDeLaVitrine,
  verdictDeFouille,
  voileApresLeTour,
} from '../utils/glVitrineTenir.js';

const DEMO_TEAM_ID = 1;
/** Mascotte de repli tant que le catalogue n'a aucun pack publié (avatar SVG). */
const DEMO_MASCOT_FALLBACK_ID = 'liche';
/** Nom de l'équipe de la vitrine (fanion : 12 caractères au plus). */
const DEMO_TEAM_NAME = 'Visiteurs';
const DEMO_TEAM_COLOR = '#2f7d4f';

/**
 * Fond du plateau de l'ancienne vitrine : la médiathèque d'abord, sinon l'ancien fichier statique
 * `/gl/boards/<fichier>` du paquet de zones. Gardé pour ses tests ; le plateau de la vitrine
 * passe désormais par `GLGameBoard`, qui résout le fond comme une vraie partie.
 */
export function guestBoardImageUrl({ zones, conventionBoard = null, placeholderUrl = '' }) {
  if (conventionBoard && conventionBoard !== placeholderUrl) return conventionBoard;
  const file = (zones || []).find((z) => z.boardImage)?.boardImage;
  if (!file) return '/maps/map-foret.svg';
  return withAppBase(`/gl/boards/${file}`);
}

/**
 * Une ligne d'Olu du catalogue de repli (textes déjà relus contre les garde-fous). L'équipe de la
 * vitrine n'a pas de nom à elle : « l'équipe avance », plutôt que « Visiteurs avance » (D9).
 */
function ligneDOlu(moment) {
  const ligne = TENIR_OLU_FALLBACK[moment]?.[0];
  if (!ligne) return null;
  return { ...ligne, moment, texte: ligne.texte.replace('{equipe}', 'l’équipe') };
}

/**
 * Le mur de fin : les quatre pages sont lues. Le jeu ne crée pas de compte : c'est le prof qui le
 * donne. Un seul geste de sortie, le code de la classe quand l'écran sait l'ouvrir, et
 * « Recommencer » partout.
 *
 * Il prend la place de la carte du moment, là où le visiteur vient de toucher, et son titre reçoit
 * le focus : posé sous l'écran, on ne le voyait pas (audit du 28/12/2026, D1).
 */
function GLGuestDemoWall({
  kioskMode,
  demoProfile,
  onRestart,
  onNavigate,
  onExitGuest,
  onClassCode,
}) {
  const titreRef = useRef(null);
  useEffect(() => {
    // Après la feuille de lecture, qui rend le focus au bouton d'où elle a été ouverte.
    const t = setTimeout(() => {
      titreRef.current?.focus({ preventScroll: true });
      titreRef.current?.closest('section')?.scrollIntoView?.({ block: 'nearest' });
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const recommencer = (variant) => (
    <GLButton type="button" variant={variant} onClick={() => onRestart?.()}>
      Recommencer
    </GLButton>
  );
  let texte;
  let actions;
  if (kioskMode) {
    texte =
      'Vous avez goûté au début de l’aventure. En classe, elle continue en équipe, plateau après plateau.';
    actions = recommencer('primary');
  } else if (demoProfile === 'parents') {
    texte =
      'Vous avez vu le début de l’aventure. Votre enfant la continue en classe, avec son équipe et son enseignant.';
    actions = (
      <>
        <GLButton type="button" variant="primary" onClick={() => onNavigate?.('parents')}>
          Revenir à la page parents
        </GLButton>
        {recommencer('secondary')}
      </>
    );
  } else {
    texte =
      'Tu as goûté au début de l’aventure. Pour la continuer avec ta classe, il te faut un compte : c’est ton prof qui te le donne. Demande-lui ton pseudo.';
    actions = (
      <>
        <GLButton type="button" variant="primary" onClick={() => onExitGuest?.()}>
          Retour à la connexion
        </GLButton>
        {recommencer('secondary')}
        {onClassCode ? (
          <GLButton
            type="button"
            variant="ghost"
            onClick={() => onClassCode()}
            data-testid="gl-guest-demo-class-code"
          >
            J’ai le code de la classe
          </GLButton>
        ) : null}
      </>
    );
  }
  return (
    <section
      className="gl-feui-discovery gl-feui-boite gl-guest-demo-wall fade-in"
      aria-labelledby="gl-guest-demo-wall-title"
      data-testid="gl-guest-demo-wall"
    >
      <header className="gl-feui-discovery__head">
        <p className="gl-feui-discovery__eyebrow">Le carnet</p>
        <h3 id="gl-guest-demo-wall-title" ref={titreRef} tabIndex={-1}>
          Le journal s’interrompt ici
        </h3>
      </header>
      <div className="gl-feui-discovery__body">
        <p>{texte}</p>
      </div>
      <footer className="gl-feui-discovery__foot">{actions}</footer>
    </section>
  );
}

/**
 * La table de la vitrine : un tour de « Tenir à deux » joué en local, avec les vrais écrans
 * d'équipe — le plateau de la partie en présentation `tenir` (cases gravées, figurine et son
 * fanion, lanterne, plumes de l'oiseau, voile), le bandeau et la carte du moment, pilotée par
 * `momentDeLEquipe`. Rien n'est écrit côté serveur ; deux lectures : les pages de l'arc découverte
 * et le catalogue de rendu des mascottes. Le chapitre et ses cases viennent du jeu, qui les a déjà
 * lus pour la visite (`plateauServi`).
 */
function GLGuestDemoTable({
  onExitGuest,
  brandThemeStyle = null,
  demoProfile = null,
  kioskMode = false,
  onRestart,
  onNavigate,
  onClassCode = null,
  modules = null,
  plateauServi = null,
  reprise = false,
}) {
  const feuilletZones = useMemo(() => getRuntimeFeuilletZonesForPlateau(1), []);
  const { mascots, loaded: catalogueCharge } = useGLMascotCatalog();
  const table = useGlTableDeJeu(modules?.tableDeJeuEnabled !== false);

  const [feuillets, setFeuillets] = useState({ statut: 'chargement', items: [] });
  const [tour, setTour] = useState({
    numero: 1,
    phase: 'jeu',
    aLance: false,
    fouilles: VITRINE_FOUILLES_PAR_TOUR,
  });
  const [caseEquipe, setCaseEquipe] = useState(0);
  const [voile, setVoile] = useState(-1);
  const [fouilleMode, setFouilleMode] = useState(false);
  /** Zones trouvées, dans l'ordre : `{ zoneId, lue }`. */
  const [pages, setPages] = useState([]);
  const [empreintes, setEmpreintes] = useState([]);
  const [kraa, setKraa] = useState(null);
  const [dernierVerdict, setDernierVerdict] = useState(null);
  const [retourAcquitte, setRetourAcquitte] = useState(null);
  const [apresJet, setApresJet] = useState(null);
  const [olu, setOlu] = useState(() => ligneDOlu('ouverture'));
  const [lecture, setLecture] = useState(null);
  /** La page à l'écran est dénouée (son texte se voit) : la fermer la compte comme lue (D13). */
  const denoueeRef = useRef(false);
  const ecranRef = useRef(null);
  const empreinteIdRef = useRef(0);

  // « Recommencer » : le bouton touché a disparu, le focus revient à l'écran de jeu.
  useEffect(() => {
    if (reprise) ecranRef.current?.focus();
  }, [reprise]);

  // Le texte des pages de l'arc découverte (liste blanche du serveur).
  useEffect(() => {
    let annule = false;
    apiGL('/api/gl/lore/demo-feuillets')
      .then((data) => {
        if (annule) return;
        setFeuillets({ statut: 'pret', items: Array.isArray(data?.items) ? data.items : [] });
      })
      .catch(() => {
        if (!annule) setFeuillets({ statut: 'erreur', items: [] });
      });
    return () => {
      annule = true;
    };
  }, []);

  // Le chemin d'une vraie partie du plateau 1 (cases du chapitre) ; sinon un chemin de repli. Les
  // pages de la vitrine sont celles du plateau 1 : un autre chapitre ne prête pas ses cases.
  const chapitre = chapitreDuPlateau1([plateauServi?.chapter]);
  const cases = chapitre ? plateauServi.markers : null;
  const chemin = useMemo(() => cheminDeLaVitrine(cases, feuilletZones), [cases, feuilletZones]);
  const chapter = useMemo(
    () => ({
      ...(chapitre || {}),
      title: chapitre?.title || 'Plateau 1',
      chapter_plateau_number: 1,
    }),
    [chapitre],
  );
  const mascotte = mascotteDeLaVitrine(mascots);
  const team = useMemo(() => {
    const caseCourante = chemin[Math.min(caseEquipe, chemin.length - 1)] || chemin[0];
    return {
      id: DEMO_TEAM_ID,
      name: DEMO_TEAM_NAME,
      color: DEMO_TEAM_COLOR,
      mascot_id: mascotte?.id || DEMO_MASCOT_FALLBACK_ID,
      type: mascotte?.type || 'gnome',
      position_marker_id: caseCourante?.id ?? null,
      position_x_pct: Number(caseCourante?.x_pct ?? 10),
      position_y_pct: Number(caseCourante?.y_pct ?? 72),
    };
  }, [chemin, caseEquipe, mascotte?.id, mascotte?.type]);
  const teams = useMemo(() => [team], [team]);

  const trouvees = useMemo(() => new Set(pages.map((p) => p.zoneId)), [pages]);
  const nonLues = pages.filter((p) => !p.lue);
  const carnet = useMemo(
    () => ({
      // Comme le carnet servi : le centre des pages trouvées seulement, jamais de polygone.
      pages: pages.map((p) => {
        const zone = feuilletZones.find((z) => z.zoneId === p.zoneId);
        return {
          zoneKey: p.zoneId,
          etat: 'trouvee',
          trouveePar: { id: DEMO_TEAM_ID },
          contour: zone ? { x: zone.centreXp / 100, y: zone.centreYp / 100 } : null,
        };
      }),
      empreintes,
      kraa,
    }),
    [pages, empreintes, kraa, feuilletZones],
  );
  const tenirLayers = useMemo(() => ({ carnet, voilePosition: voile }), [carnet, voile]);

  const auCamp = caseEquipe >= chemin.length - 1;
  const maintenant = [];
  if (tour.phase === 'jeu') {
    if (!tour.aLance && !auCamp) maintenant.push({ geste: 'lancer', role: ROLES_TENIR.lancer });
    if (tour.fouilles > 0) maintenant.push({ geste: 'fouiller', role: ROLES_TENIR.fouiller });
    if (nonLues.length) maintenant.push({ geste: 'lire', role: ROLES_TENIR.lire });
  }
  const retour =
    dernierVerdict && dernierVerdict.at !== retourAcquitte
      ? retourDuMoment({ verdict: dernierVerdict })
      : null;
  const moment = momentDeLEquipe({
    phase: tour.phase,
    maintenant,
    fouilleMode: fouilleMode && tour.fouilles > 0,
    fouillesRestantes: tour.fouilles,
    des: VITRINE_DES,
    retour,
    tourJoue: tour.aLance && tour.fouilles <= 0,
  });
  const toutesLues =
    feuilletZones.length > 0 && pages.length >= feuilletZones.length && !nonLues.length;

  // Ce qu'il y a à toucher reste à l'écran : sur un téléphone, la carte du moment change de hauteur
  // d'un geste à l'autre et le bouton suivant passait sous la barre du bas (audit du 28/12, D4).
  let aToucher = maintenant[0]?.geste || '';
  if (retour) aToucher = 'retour';
  if (fouilleMode && tour.fouilles > 0 && !retour) aToucher = 'paysage';
  const aToucherAvant = useRef(aToucher);
  useEffect(() => {
    if (aToucherAvant.current === aToucher) return;
    aToucherAvant.current = aToucher;
    ecranRef.current
      ?.querySelector(
        aToucher === 'paysage'
          ? '.gl-tenir-ecran__plateau'
          : '[data-geste], [data-testid="gl-tenir-continuer"]',
      )
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [aToucher]);

  // Le tour est joué (rien d'ouvert) : le voile avance, puis le tour suivant s'ouvre seul.
  const tourFini = tour.phase === 'jeu' && maintenant.length === 0 && !retour && !lecture;
  useEffect(() => {
    if (!tourFini || toutesLues) return undefined;
    setTour((t) => ({ ...t, phase: 'souffle' }));
    setVoile((v) => voileApresLeTour(v, caseEquipe));
    setOlu(ligneDOlu('voile'));
    return undefined;
  }, [tourFini, toutesLues, caseEquipe]);
  useEffect(() => {
    if (tour.phase !== 'souffle') return undefined;
    const t = setTimeout(() => {
      setTour((prev) => ({
        numero: prev.numero + 1,
        phase: 'jeu',
        aLance: false,
        fouilles: VITRINE_FOUILLES_PAR_TOUR,
      }));
      setApresJet(null);
      setOlu(ligneDOlu('ouverture'));
    }, VITRINE_SOUFFLE_MS);
    return () => clearTimeout(t);
  }, [tour.phase]);

  const acquitter = useCallback(() => {
    if (dernierVerdict) setRetourAcquitte(dernierVerdict.at);
  }, [dernierVerdict]);

  const lancer = useCallback(() => {
    const faces = Array.from({ length: VITRINE_DES }, () => lancerUnDe());
    const jet = jetDeLaVitrine({ depart: caseEquipe, nbCases: chemin.length, faces, chemin });
    setCaseEquipe(jet.arrivee);
    setTour((t) => ({ ...t, aLance: true }));
    setApresJet({ cle: `jet:${Date.now()}`, texte: jet.texte });
    setOlu(ligneDOlu('jet'));
  }, [caseEquipe, chemin]);

  const ouvrirPage = useCallback(() => {
    const page = nonLues[0];
    if (page) setLecture(page.zoneId);
  }, [nonLues]);
  const noterDenouee = useCallback(() => {
    denoueeRef.current = true;
  }, []);

  const onGeste = useCallback(
    (geste) => {
      // Le geste suivant acquitte le retour resté à l'écran (comme l'écran d'équipe).
      acquitter();
      if (geste === 'lancer') lancer();
      else if (geste === 'fouiller') {
        setFouilleMode(true);
        setOlu(ligneDOlu('fouille'));
      } else if (geste === 'lire') ouvrirPage();
    },
    [acquitter, lancer, ouvrirPage],
  );

  const onFouille = useCallback(
    ({ x, y }) => {
      if (!fouilleMode || tour.fouilles <= 0) return;
      const { verdict, zoneId } = verdictDeFouille({ x, y }, feuilletZones, trouvees);
      const at = Date.now();
      setTour((t) => ({ ...t, fouilles: Math.max(0, t.fouilles - 1) }));
      setFouilleMode(false);
      setKraa({ x, y, etat: verdict, at: new Date(at).toISOString() });
      if (verdict === 'page_trouvee' && zoneId) {
        setPages((prev) => [...prev, { zoneId, lue: false }]);
      } else {
        empreinteIdRef.current += 1;
        const id = empreinteIdRef.current;
        setEmpreintes((prev) => [...prev, { id, x, y, verdict, teamId: DEMO_TEAM_ID }]);
      }
      setDernierVerdict({ verdict, at });
      setOlu(null);
    },
    [fouilleMode, tour.fouilles, feuilletZones, trouvees],
  );

  const pageServie = (zoneId) => {
    const zone = feuilletZones.find((z) => z.zoneId === zoneId);
    const code = zone ? String(zone.feuilletCode) : null;
    return feuillets.items.find((f) => String(f?.feuilletCode || '').trim() === code) || null;
  };
  const pageOuverte = lecture ? feuilletZones.find((z) => z.zoneId === lecture) || null : null;
  const feuilletOuvert = pageOuverte ? pageServie(lecture) : null;
  // Une page qui n'a pas pu être servie compte (la visite avance), mais ne se propose pas à relire.
  const lues = pages.filter((p) => p.lue && pageServie(p.zoneId));
  const lectureChargement = Boolean(pageOuverte) && feuillets.statut === 'chargement';
  const lectureErreur =
    pageOuverte && !lectureChargement && !feuilletOuvert
      ? 'Cette page ne se lit pas pour le moment.'
      : '';

  const fermerLecture = useCallback(() => {
    const zoneId = lecture;
    const denouee = denoueeRef.current;
    denoueeRef.current = false;
    setLecture(null);
    // Rouleau refermé sans dénouer la ficelle : la page reste à lire.
    if (!zoneId || !denouee) return;
    setPages((prev) => prev.map((p) => (p.zoneId === zoneId ? { ...p, lue: true } : p)));
  }, [lecture]);

  const round = { number: tour.numero, phase: tour.phase };

  return (
    <article className="gl-panel gl-guest-demo-board fade-in" data-testid="gl-guest-demo-board">
      <header className="gl-guest-demo-board__head">
        <h2>{GL_DISCOVERY_TAB.label}</h2>
        <p className="gl-hint">
          Lance les dés, puis fouille le paysage pour trouver les pages du carnet de Sélène. Rien
          n’est enregistré.
        </p>
      </header>

      <section
        className={`gl-tenir-ecran gl-tenir-ecran--tablette gl-guest-demo-board__ecran${
          fouilleMode ? ' is-fouille' : ''
        }${table.active ? ` ${table.className}` : ''}`}
        style={table.style}
        data-peuple={table.active ? peupleDeLEquipe(team) : undefined}
        ref={ecranRef}
        tabIndex={-1}
        aria-label={`Équipe ${team.name}`}
        data-testid="gl-tenir-equipe"
        data-mascotte={mascotte?.id || ''}
        data-catalogue={catalogueCharge ? 'charge' : 'attente'}
      >
        <GLTenirBandeau team={team} round={round} table={table.active} />
        <div className="gl-tenir-ecran__corps">
          <div
            className={`gl-tenir-ecran__plateau${fouilleMode ? ' is-fouille' : ''}`}
            data-testid="gl-tenir-plateau"
          >
            <GLGameBoard
              chapter={chapter}
              markers={chemin}
              teams={teams}
              gameId={null}
              watchTeamId={DEMO_TEAM_ID}
              currentTeamId={DEMO_TEAM_ID}
              canMoveMascot={false}
              canRequestAction={false}
              markerArrivalEnabled={false}
              boardMovement={{ isNumberedPath: true, startIndex: 0 }}
              showPlateauMarkers
              tenirLayers={tenirLayers}
              fouilleMode={fouilleMode && tour.fouilles > 0}
              onFouille={onFouille}
              presentation="tenir"
              tableDeJeu={table.active}
              brandThemeStyle={brandThemeStyle}
            />
          </div>
          <div className="gl-tenir-ecran__action" data-testid="gl-tenir-action">
            {toutesLues ? (
              <GLGuestDemoWall
                kioskMode={kioskMode}
                demoProfile={demoProfile}
                onRestart={onRestart}
                onNavigate={onNavigate}
                onExitGuest={onExitGuest}
                onClassCode={onClassCode}
              />
            ) : (
              <GLTenirMoment
                moment={moment}
                teamName={team.name}
                des={VITRINE_DES}
                retour={retour}
                apresJet={apresJet}
                olu={{ line: olu }}
                onGeste={onGeste}
                onArreterFouille={() => setFouilleMode(false)}
                onContinuer={acquitter}
                table={table.active}
              />
            )}
          </div>
        </div>
      </section>

      <GLFeuilletDiscoveryPopover
        open={Boolean(pageOuverte)}
        feuillet={feuilletOuvert}
        adresse="tu"
        pendantTour
        premiereFois={!pages.find((p) => p.zoneId === lecture)?.lue}
        loading={lectureChargement}
        error={lectureErreur}
        onClose={fermerLecture}
        showMarkRead={false}
        onOuverte={noterDenouee}
        themeStyle={brandThemeStyle}
      />

      {lues.length ? (
        <section className="gl-guest-demo-pages" aria-labelledby="gl-guest-demo-pages-titre">
          <h3 id="gl-guest-demo-pages-titre">Relire une page</h3>
          <ul className="gl-guest-demo-pages__liste">
            {lues.map((p) => (
              <li key={p.zoneId}>
                <GLButton
                  type="button"
                  variant="secondary"
                  onClick={() => setLecture(p.zoneId)}
                  data-testid="gl-guest-demo-relire"
                >
                  {pageServie(p.zoneId).titre || 'Page du carnet'}
                </GLButton>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}

/**
 * Vitrine « Découvrir sans compte » : un aperçu fidèle d'une partie « Tenir à deux ».
 *
 * La figurine s'anime avec un vrai pack publié : la vitrine lit le catalogue **de rendu**
 * (`GET /api/gl/mascots/affichage`, ouvert à l'invité de la découverte), comme une tablette
 * d'équipe. Sans ce catalogue, le plateau ne connaissait aucune mascotte et rendait l'avatar de
 * repli.
 *
 * @param {object} props
 * @param {() => void} [props.onExitGuest] retour à l'écran de connexion (mur de fin).
 * @param {'parents'|null} [props.demoProfile] vitrine parents : le mur renvoie à l'onglet
 *   « Pour les parents » au lieu de renvoyer à la connexion.
 * @param {boolean} [props.kioskMode] borne : le mur ne propose que de recommencer.
 * @param {() => void} [props.onRestart] remise à zéro de la borne (ailleurs, « Recommencer » remonte
 *   la table).
 * @param {{ chapter: object, markers: Array<object> }|null} [props.plateauServi] le chapitre de la
 *   visite et ses cases, déjà lus par `useGlGameRuntime` ; sans lui, le chemin de repli.
 * @param {(tab: string) => void} [props.onNavigate] navigation vers un onglet.
 * @param {() => void} [props.onClassCode] « J'ai le code de la classe » sur le mur de fin (absent
 *   si l'écran ne sait pas ouvrir l'entrée de la tablette d'équipe).
 * @param {object|null} [props.modules] modules G&L (`tableDeJeuEnabled` : la table de jeu).
 */
export function GLGuestDemoBoard(props) {
  const [visite, setVisite] = useState(0);
  const recommencer = () => {
    if (props.kioskMode && props.onRestart) props.onRestart();
    else setVisite((n) => n + 1);
  };
  return (
    <GLMascotCatalogProvider token={null} affichage>
      <GLGuestDemoTable {...props} key={visite} reprise={visite > 0} onRestart={recommencer} />
    </GLMascotCatalogProvider>
  );
}
