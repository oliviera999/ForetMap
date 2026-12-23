import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion.js';
import { glOverlayQueue, useGlOverlay } from '../../utils/glOverlayQueue.js';
import { phaseEleve } from '../../constants/tenirPhases.js';
import { GL_ICONE_VOILE } from '../../utils/glTableDeJeu.js';
import { useSceneDuMonde } from '../../utils/glMondeDeLaTable.js';
import { feuilletIllustration } from '../../assets/index.js';
import { useGlAssetsReady } from '../GLFeuilletIllustration.jsx';
import { GLIconePeinte } from '../GLIconePeinte.jsx';
import { GLMascotAvatar } from '../GLMascotAvatar.jsx';
import '../../styles/gl-table-anim.css';

/**
 * Les moments forts du tour, au tableau (chantier G&L « décisions », lot ecrans-11, étape 1 ;
 * décision 34 : « un jeu de plateau qui s'anime »). Doc : `docs/GL_TABLE_DE_JEU.md`, § 14.
 *
 * Quatre courtes scènes, **montées par la projection seule** (jamais la tablette d'équipe) :
 *
 * | Moment          | D'où il se déduit (entre deux lectures de la projection)              |
 * | --------------- | --------------------------------------------------------------------- |
 * | Le tour s'ouvre | `round.number` augmente (tour non clos)                                |
 * | Le voile avance | `voilePosition` augmente                                               |
 * | Une page tient  | une page du carnet passe à `tenue`                                     |
 * | Le camp         | une équipe de plus arrive au camp (`tour.teams[].auCamp`)              |
 *
 * Règles : 3 s au plus ; un seul à la fois, par la file des surcouches (`moment`, après le
 * retour d'une question) ; **jamais au-dessus d'une question** — un moment né pendant une
 * question est oublié, une question qui s'ouvre ferme le moment en cours ; mouvement réduit :
 * un simple bandeau immobile de 2 s ; interrupteur `table_de_jeu` coupé : rien. Un moment qui
 * n'a pas pu se montrer en dix secondes est oublié (aucune attente sans sortie). Aucune bourse,
 * aucun texte nouveau hors « Tour {n} » : le reste vient de la phase ou du carnet. Décoratif
 * (`aria-hidden`) : ce qu'il montre se lit déjà dans le bandeau et le carnet.
 */

/** Durée d'un moment fort animé (ms) : trois secondes au plus. */
export const MOMENT_FORT_MS = 3000;
/** Durée du bandeau qui le remplace en mouvement réduit (ms). */
export const MOMENT_BANDEAU_MS = 2000;
/** Un moment qui attend sa place plus longtemps est oublié (ms). */
export const MOMENT_ATTENTE_MAX_MS = 10000;

/**
 * Ce que la projection sait du tour, réduit à ce qui fait un moment fort (pur). `null` tant que
 * la projection n'a rien lu : la première lecture ne fait jamais de moment.
 */
export function instantaneDuTour({
  pret = true,
  round = null,
  voile = -1,
  carnet = null,
  auCamp,
  equipesDuTour = null,
}) {
  if (!pret) return null;
  const pages = Array.isArray(carnet?.pages) ? carnet.pages : null;
  return {
    tour: Number(round?.number) || 0,
    phase: String(round?.phase || ''),
    voile: Number.isFinite(Number(voile)) ? Number(voile) : -1,
    // `null` : carnet pas lu — une page n'y « passe » à tenue qu'entre deux lectures du carnet.
    tenues: pages
      ? pages.filter((p) => p?.etat === 'tenue').map((p, i) => String(p.zoneKey ?? i))
      : null,
    pages: pages || [],
    auCamp: !!auCamp,
    // Les équipes arrivées au camp (la projection se ferme quand la partie finit : le camp se
    // lit à l'arrivée des équipes, pas à la fin de la partie). `null` : tour pas lu.
    auCampIds: Array.isArray(equipesDuTour)
      ? equipesDuTour
          .filter((t) => t?.auCamp)
          .map((t) => Number(t.id))
          .sort((a, b) => a - b)
      : null,
  };
}

/** Clé stable d'un instantané (pour les dépendances d'effet). */
function cleInstantane(s) {
  if (!s) return '';
  return `${s.tour}|${s.phase}|${s.voile}|${s.tenues ? s.tenues.join(',') : '-'}|${s.auCamp}|${
    s.auCampIds ? s.auCampIds.join(',') : '-'
  }`;
}

/**
 * Les moments forts nés entre deux instantanés (pur), dans l'ordre du jeu : tour, voile, pages,
 * camp. Au camp, rien d'autre ne se dit.
 */
export function momentsNouveaux(avant, apres) {
  if (!avant || !apres) return [];
  if (apres.auCamp) return avant.auCamp ? [] : [{ type: 'camp', equipes: apres.auCampIds }];
  const moments = [];
  if (apres.tour > avant.tour && apres.tour > 0 && apres.phase !== 'clos') {
    moments.push({ type: 'tour', numero: apres.tour });
  }
  if (apres.voile > avant.voile) {
    moments.push({ type: 'voile' });
  }
  if (avant.tenues && apres.tenues) {
    const deja = new Set(avant.tenues);
    for (const cle of apres.tenues) {
      if (deja.has(cle)) continue;
      const page = apres.pages.find((p) => String(p?.zoneKey) === cle) || null;
      moments.push({
        type: 'page',
        zoneKey: cle,
        titre: String(page?.titre || '').trim(),
        feuilletCode: page?.feuilletCode || null,
      });
    }
  }
  // Le camp : une équipe de plus y arrive (les figurines de celles qui y sont, autour du feu).
  if (avant.auCampIds && apres.auCampIds) {
    const deja = new Set(avant.auCampIds);
    if (apres.auCampIds.some((id) => !deja.has(id))) {
      moments.push({ type: 'camp', equipes: apres.auCampIds });
    }
  }
  return moments;
}

let sequence = 0;

/**
 * @param {object} p
 * @param {boolean} [p.pret] la projection a lu la partie et le tour
 * @param {object|null} p.round tour servi
 * @param {number} p.voile position du voile
 * @param {object|null} p.carnet carnet de la classe
 * @param {boolean} p.auCamp partie finie
 * @param {Array<object>|null} [p.equipesDuTour] équipes du tour servi (`auCamp` de chacune)
 * @param {Array<object>} [p.teams] équipes de la partie (figurines du camp ; jamais leur bourse)
 * @param {boolean} [p.questionOuverte] une question de case est posée
 * @param {boolean} [p.active] table de jeu allumée
 * @param {object|null} [p.monde] monde en cours (`mondeEnCours`) : la scène du camp
 * @param {boolean} [p.suspendu] le récit se joue (lot recit-1) : un moment né pendant ses planches
 *   attend sa place sans être oublié
 * @param {object} [p.queue] file des surcouches (tests)
 */
export function GLMomentFort({
  pret = true,
  round = null,
  voile = -1,
  carnet = null,
  auCamp = false,
  equipesDuTour = null,
  teams = [],
  questionOuverte = false,
  active = true,
  monde = null,
  suspendu = false,
  queue = glOverlayQueue,
}) {
  const reduit = usePrefersReducedMotion();
  const [file, setFile] = useState([]);
  const precedent = useRef(null);
  const instantane = instantaneDuTour({ pret, round, voile, carnet, auCamp, equipesDuTour });
  const cle = cleInstantane(instantane);
  const instantaneRef = useRef(instantane);
  instantaneRef.current = instantane;
  const questionRef = useRef(questionOuverte);
  questionRef.current = questionOuverte;

  // Un moment naît entre deux lectures ; pendant une question, il est oublié.
  useEffect(() => {
    const apres = instantaneRef.current;
    if (!apres) return;
    const avant = precedent.current;
    precedent.current = apres;
    if (!active || questionRef.current) return;
    const nouveaux = momentsNouveaux(avant, apres);
    if (!nouveaux.length) return;
    const ne = Date.now();
    setFile((f) => [...f, ...nouveaux.map((m) => ({ ...m, id: (sequence += 1), ne }))]);
  }, [cle, active]);

  // Une question s'ouvre, ou la table s'éteint : plus rien à montrer.
  useEffect(() => {
    if (questionOuverte || !active) setFile([]);
  }, [questionOuverte, active]);

  const courant = file[0] || null;
  const visible = useGlOverlay('moment', !!courant && !questionOuverte && active, {
    onEvict: () => setFile([]),
    queue,
  });
  const duree = reduit ? MOMENT_BANDEAU_MS : MOMENT_FORT_MS;
  const idCourant = courant?.id ?? null;

  // Montré : il se ferme seul au bout de sa durée. En attente : oublié passé dix secondes.
  useEffect(() => {
    if (idCourant == null || (suspendu && !visible)) return undefined;
    const retirer = () => setFile((f) => f.filter((m) => m.id !== idCourant));
    const delai = visible ? duree : MOMENT_ATTENTE_MAX_MS;
    const timer = setTimeout(retirer, delai);
    return () => clearTimeout(timer);
  }, [idCourant, visible, duree, suspendu]);

  if (!active || !courant || !visible) return null;
  return (
    <div
      className={`gl-moment-fort gl-moment-fort--${courant.type}${reduit ? ' is-reduit' : ''}`}
      style={{ '--gl-moment-duree': `${duree}ms` }}
      data-testid="gl-moment-fort"
      data-moment={courant.type}
      data-duree={duree}
      data-reduit={reduit ? 'true' : undefined}
      aria-hidden="true"
    >
      {courant.type === 'tour' ? <MomentTour numero={courant.numero} /> : null}
      {courant.type === 'voile' ? <MomentVoile /> : null}
      {courant.type === 'page' ? <MomentPage moment={courant} /> : null}
      {courant.type === 'camp' ? (
        <MomentCamp teams={teams} equipes={courant.equipes} monde={monde} />
      ) : null}
    </div>
  );
}

/** Le tour s'ouvre : un parchemin se déroule, « Tour {n} » en Cinzel, puis s'enroule. */
function MomentTour({ numero }) {
  return (
    <div className="gl-moment-fort__parchemin" data-testid="gl-moment-fort-tour">
      <span className="gl-moment-fort__rouleau" />
      <strong className="gl-titre-monde gl-moment-fort__titre">{`Tour ${numero}`}</strong>
      <span className="gl-moment-fort__rouleau" />
    </div>
  );
}

/**
 * Le voile avance : le nom de la phase, et le pictogramme du voile en repère fixe à côté
 * (sans image, le texte seul). Le voile lui-même reste la perte de couleur du plateau (lot
 * ecrans-9) ; la musique pâlit (étape 5). Jamais une forme qui avance.
 */
function MomentVoile() {
  return (
    <div className="gl-moment-fort__ruban" data-testid="gl-moment-fort-voile">
      <GLIconePeinte cle={GL_ICONE_VOILE} className="gl-icone-voile" />
      <span>{phaseEleve('souffle')}</span>
    </div>
  );
}

/**
 * Une page tient : la vignette passe du gris à la couleur, de gauche à droite ; deux fils, un
 * doré (Licornes) et un brun (Gnomes), se rejoignent et se nouent. Sans vignette : le titre de
 * la page sur parchemin.
 */
function MomentPage({ moment }) {
  const pret = useGlAssetsReady();
  const [url, setUrl] = useState(() => feuilletIllustration(moment.feuilletCode));
  useEffect(() => {
    setUrl(feuilletIllustration(moment.feuilletCode));
  }, [moment.feuilletCode, pret]);
  return (
    <div className="gl-moment-fort__page" data-testid="gl-moment-fort-page">
      {url ? (
        <span
          className="gl-moment-fort__vignette"
          style={{ '--gl-moment-vignette': `url(${JSON.stringify(url)})` }}
          data-testid="gl-moment-fort-vignette"
        >
          <span className="gl-moment-fort__vignette-gris" />
          <span className="gl-moment-fort__vignette-couleur" />
        </span>
      ) : (
        <p className="gl-moment-fort__titre-page" data-testid="gl-moment-fort-titre-page">
          {moment.titre}
        </p>
      )}
      <svg
        className="gl-moment-fort__fils"
        viewBox="0 0 200 60"
        focusable="false"
        data-testid="gl-moment-fort-fils"
      >
        <path
          className="gl-moment-fort__fil gl-moment-fort__fil--licornes"
          d="M0 12 C60 12 80 30 100 30"
        />
        <path
          className="gl-moment-fort__fil gl-moment-fort__fil--gnomes"
          d="M200 48 C140 48 120 30 100 30"
        />
        <circle className="gl-moment-fort__noeud" cx="100" cy="30" r="5" />
      </svg>
    </div>
  );
}

/**
 * Le camp : la scène du monde en fond (parchemin sans elle), les figurines des équipes autour
 * d'un feu. Jamais une bourse.
 */
function MomentCamp({ teams, equipes = null, monde }) {
  const scene = useSceneDuMonde(monde);
  // Les figurines des équipes arrivées au camp (toutes si on ne le sait pas).
  const auCamp = Array.isArray(equipes) && equipes.length ? new Set(equipes) : null;
  const figurines = (teams || []).filter((t) => !auCamp || auCamp.has(Number(t.id)));
  return (
    <div
      className={`gl-moment-fort__camp${scene ? ' has-scene' : ''}`}
      style={scene ? { '--gl-moment-scene': `url(${JSON.stringify(scene)})` } : undefined}
      data-testid="gl-moment-fort-camp"
      data-scene={scene ? 'image' : 'parchemin'}
    >
      <span className="gl-moment-fort__feu" />
      <ul className="gl-moment-fort__figurines">
        {figurines.map((t) => (
          <li key={t.id} className="gl-moment-fort__figurine">
            <GLMascotAvatar
              mascotId={t.mascot_id}
              size={64}
              fallbackType={t.type}
              fallbackPrimaryColor={t.color || undefined}
              fallbackLabel={t.name}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
