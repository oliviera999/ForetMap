import { useEffect, useMemo, useState } from 'react';
import {
  EVIDENCE_HYPOTHESIS_DASH,
  EVIDENCE_HYPOTHESIS_OPACITY,
} from '../../../shared/foodWebEdgeStyle.js';
import { decoderEntites } from './veilleeTextes.js';
import { GLPicto, GL_PICTOS } from '../GLPicto.jsx';
import { GLButton } from '../ui/GLButton.jsx';

/**
 * Trait d'un lien « incertain » : la convention du réseau trophique de l'app (tirets courts et
 * espacés, trait atténué) sert ici au lien « à discuter » et au lien révélé par un indice.
 */
const estIncertain = (classement) => classement === 'a_discuter' || classement === 'suggestion';

/** Pictogramme et libellé d'un classement : rien n'est porté par la couleur seule. */
export const TRAME_CLASSEMENT_UI = Object.freeze({
  // « Vérifier ensemble » (DEC-132) : une flèche posée n'a pas de verdict avant la vérification.
  posee: { picto: '→', label: 'Flèche posée' },
  trouvee: { picto: '✓', label: 'Lien trouvé' },
  inversee: { picto: '⇄', label: 'Regarde le sens' },
  a_discuter: { picto: '💬', peint: GL_PICTOS.discuter, label: 'À discuter' },
  fixe: { picto: '→', label: 'Lien du réseau' },
});

/**
 * Le picto d'un classement : l'icône peinte quand il en a une (`DEC-164`), sinon son signe ;
 * ✓, ⇄ et → restent du texte, à la couleur du thème.
 */
function PictoDuClassement({ classement }) {
  const ui = TRAME_CLASSEMENT_UI[classement];
  if (!ui) return null;
  return ui.peint ? <GLPicto cle={ui.peint.cle} repli={ui.picto} /> : ui.picto;
}

/** Rôle d'une carte, écrit sous son nom (DEC-135 : aucune icône inventée sur une tuile). */
const ROLE_UI = Object.freeze({
  producteur: { label: 'plante' },
  consommateur: { label: 'animal' },
  decomposeur: { label: 'décomposeur' },
});

/** Petits textes du plateau, selon l'adresse de l'écran (équipe : « vous » ; élève : « tu »). */
const BOARD_TEXTES = Object.freeze({
  vous: Object.freeze({
    arrivee: 'choisissez maintenant la carte d’arrivée.',
    suggestion: 'En pointillés : un lien à tracer vous-mêmes, de la carte',
  }),
  tu: Object.freeze({
    arrivee: 'choisis maintenant la carte d’arrivée.',
    suggestion: 'En pointillés : un lien à tracer toi-même, de la carte',
  }),
});

/** Largeur sous laquelle le plateau passe en liste (« relier à… ») : téléphone. */
export const TRAME_LISTE_MAX_PX = 640;

function useModeListe(force) {
  const [liste, setListe] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(`(max-width: ${TRAME_LISTE_MAX_PX}px)`).matches
      : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(`(max-width: ${TRAME_LISTE_MAX_PX}px)`);
    const onChange = (e) => setListe(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return force == null ? liste : force === 'liste';
}

/** Cartes disposées en ovale : positions en pourcentage du plateau (aucun glisser-déposer). */
export function dispositionEnOvale(codes) {
  const n = Math.max(1, codes.length);
  const out = {};
  codes.forEach((code, i) => {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
    out[code] = { x: 50 + 40 * Math.cos(angle), y: 50 + 38 * Math.sin(angle) };
  });
  return out;
}

function Carte({ carte, selectionnee, grisee, onToucher, disabled, compacte = false, children }) {
  const role = ROLE_UI[carte.role] || null;
  // Photo qui ne charge pas (Wi-Fi de la classe) : le nom seul, sans icône inventée.
  const [photoKo, setPhotoKo] = useState(false);
  return (
    <div className={`gl-trame-carte${grisee ? ' is-grisee' : ''}`}>
      <button
        type="button"
        className={`gl-trame-carte__bouton${selectionnee ? ' is-selectionnee' : ''}`}
        aria-pressed={selectionnee}
        disabled={disabled || grisee}
        onClick={() => onToucher?.(carte.code)}
        data-testid={`gl-trame-carte-${carte.code}`}
      >
        {carte.photoUrl && !photoKo ? (
          <img
            className="gl-trame-carte__photo"
            src={carte.photoUrl}
            alt=""
            loading="lazy"
            onError={() => setPhotoKo(true)}
          />
        ) : null}
        <span className="gl-trame-carte__nom">{carte.nom}</span>
        {role ? <span className="gl-trame-carte__role gl-hint">{role.label}</span> : null}
      </button>
      {carte.precision ? (
        <span className="gl-trame-carte__precision gl-hint">{carte.precision}</span>
      ) : null}
      {!compacte && carte.photoCredit ? (
        <span className="gl-trame-carte__credit gl-hint">
          Photo : {decoderEntites(carte.photoCredit)}
        </span>
      ) : null}
      {children}
    </div>
  );
}

/**
 * Plateau de cartes des défis de la Trame (Retisser, La trame altérée, Les fils cachés).
 *
 * Une flèche se pose par **appui sur la carte de départ, puis sur la carte d'arrivée** (au doigt
 * comme au clavier) et se retire par appui. Chaque flèche porte un pictogramme et un libellé
 * selon son classement ; « à discuter » garde une teinte neutre — jamais de rouge. Avant une
 * vérification (DEC-132), une flèche est seulement « posée » ; une flèche trouvée à une
 * vérification est fixée. Le compteur et le bouton de vérification sont au défi.
 *
 * Deux présentations, une seule façon de jouer (DEC-135) : plateau libre (tablette,
 * projection) et liste (téléphone) — toucher une carte, puis sa cible.
 *
 * @param {object} p
 * @param {Array} p.cartes `{ code, nom, role, photoUrl?, photoCredit?, precision? }`
 * @param {Array} p.fleches `{ de, vers, classement, message }` (flèches de l'élève, classées)
 * @param {Array} [p.liensFixes] `{ de, vers }` du réseau donné tissé (trame altérée)
 * @param {(de: string, vers: string) => void} [p.onAjouter]
 * @param {(de: string, vers: string) => void} [p.onRetirer]
 * @param {string} [p.grisee] code de la carte retirée
 * @param {{ de: string, vers: string }|null} [p.suggestion] lien révélé par un indice (pointillés)
 * @param {'plateau'|'liste'|null} [p.mode] force une présentation (sinon : selon la largeur)
 * @param {(carte: object) => import('react').ReactNode} [p.sousCarte] contenu sous chaque carte
 */
export function GLTrameBoard({
  cartes = [],
  fleches = [],
  liensFixes = [],
  onAjouter = null,
  onRetirer = null,
  grisee = null,
  suggestion = null,
  mode = null,
  sousCarte = null,
  flecheLabel = 'sert de nourriture à',
  disabled = false,
  adresse = 'tu',
}) {
  const mots = BOARD_TEXTES[adresse === 'vous' ? 'vous' : 'tu'];
  const liste = useModeListe(mode);
  const [depart, setDepart] = useState(null);
  const [annonce, setAnnonce] = useState('');
  const nom = useMemo(() => new Map(cartes.map((c) => [c.code, c.nom])), [cartes]);
  const positions = useMemo(() => dispositionEnOvale(cartes.map((c) => c.code)), [cartes]);
  const lecture = !onAjouter;
  // Demi-emprise d'une carte, en pourcentage du plateau (cartes plus petites à partir de 8).
  const demi = cartes.length > 7 ? { x: 10, y: 9 } : { x: 11.5, y: 13 };
  const credits = cartes.filter((c) => c.photoCredit);
  // Une flèche trouvée à une vérification est fixée : elle ne se retire plus.
  const retirable = (f) => !lecture && f.classement !== 'fixe' && f.classement !== 'trouvee';

  // Le classement d'une flèche arrive du serveur : il est dit à voix haute (aria-live).
  const derniere = fleches[fleches.length - 1] || null;
  const cleDerniere = derniere
    ? `${derniere.de}>${derniere.vers}:${derniere.classement}:${fleches.length}`
    : '';
  useEffect(() => {
    if (!derniere?.classement) return;
    setAnnonce(
      `${nom.get(derniere.de) || derniere.de} → ${nom.get(derniere.vers) || derniere.vers} : ${derniere.message || ''}`,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleDerniere]);

  const toucher = (code) => {
    if (lecture) return;
    if (depart == null) {
      setDepart(code);
      setAnnonce(`${nom.get(code)} : ${mots.arrivee}`);
      return;
    }
    if (depart === code) {
      setDepart(null);
      setAnnonce('Départ annulé.');
      return;
    }
    onAjouter(depart, code);
    setDepart(null);
  };

  const toutes = [
    ...liensFixes.map((l) => ({ ...l, classement: 'fixe' })),
    ...fleches.filter((f) => TRAME_CLASSEMENT_UI[f.classement]),
  ];

  return (
    <div
      className={`gl-trame-board${liste ? ' is-liste' : ' is-plateau'}`}
      data-testid="gl-trame-board"
      data-mode={liste ? 'liste' : 'plateau'}
    >
      <p className="sr-only" role="status" aria-live="polite" data-testid="gl-trame-annonce">
        {annonce}
      </p>

      {liste ? (
        <ul className="gl-trame-liste">
          {cartes.map((carte) => {
            const sortantes = toutes.filter((f) => f.de === carte.code);
            return (
              <li key={carte.code} className="gl-trame-liste__ligne">
                {/* DEC-135 : une seule façon de jouer — toucher une carte, puis sa cible. */}
                <Carte
                  carte={carte}
                  selectionnee={depart === carte.code}
                  grisee={grisee === carte.code}
                  onToucher={toucher}
                  disabled={disabled || lecture}
                >
                  {sousCarte ? sousCarte(carte) : null}
                </Carte>
                <ul className="gl-trame-liste__fleches">
                  {sortantes.map((f) => (
                    <li key={`${f.de}>${f.vers}`} className={`gl-trame-fleche is-${f.classement}`}>
                      <span aria-hidden="true">
                        <PictoDuClassement classement={f.classement} />
                      </span>{' '}
                      {flecheLabel} <strong>{nom.get(f.vers)}</strong>
                      {f.classement !== 'fixe' && f.message ? (
                        <span className="gl-hint"> · {f.message}</span>
                      ) : null}
                      {retirable(f) ? (
                        <GLButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="gl-trame-fleche__retirer"
                          onClick={() => onRetirer?.(f.de, f.vers)}
                          aria-label={`Retirer la flèche de la carte « ${nom.get(f.de)} » vers la carte « ${nom.get(f.vers)} »`}
                        >
                          retirer
                        </GLButton>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="gl-trame-plateau" data-dense={cartes.length > 7 ? 'true' : undefined}>
          <svg
            className="gl-trame-plateau__fleches"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              {['fixe', 'posee', 'trouvee', 'inversee', 'a_discuter', 'suggestion'].map((k) => (
                <marker
                  key={k}
                  id={`gl-trame-pointe-${k}`}
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" className={`gl-trame-pointe is-${k}`} />
                </marker>
              ))}
            </defs>
            {[...toutes, ...(suggestion ? [{ ...suggestion, classement: 'suggestion' }] : [])].map(
              (f) => {
                const a = positions[f.de];
                const b = positions[f.vers];
                if (!a || !b) return null;
                // La flèche part du bord de la carte et s'arrête au bord de l'autre : la pointe,
                // qui dit le sens, n'est jamais cachée sous une carte.
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const t = Math.min(
                  0.45,
                  demi.x / (Math.abs(dx) || 1e-6),
                  demi.y / (Math.abs(dy) || 1e-6),
                );
                const x1 = a.x + dx * t;
                const y1 = a.y + dy * t;
                // Une flèche de l'équipe garde sa clé quand le verdict arrive : elle ne se
                // retrace pas. Elle grandit depuis la carte de départ (`gl-veillee.css`).
                const duReseau = f.classement === 'fixe' || f.classement === 'suggestion';
                // Valeurs dynamiques passées en propriétés personnalisées seules (lues par
                // `gl-tenir.css` et `gl-veillee.css`) : pas de style en ligne (garde
                // `tests/inline-style-guard.test.js`).
                const incertain = estIncertain(f.classement);
                return (
                  <line
                    key={`${f.de}>${f.vers}${duReseau ? `:${f.classement}` : ''}`}
                    x1={x1}
                    y1={y1}
                    x2={b.x - dx * t}
                    y2={b.y - dy * t}
                    className={`gl-trame-trait is-${f.classement}`}
                    style={{
                      '--gl-trame-origine': `${x1}px ${y1}px`,
                      '--gl-trame-tirets': incertain ? EVIDENCE_HYPOTHESIS_DASH : undefined,
                      '--gl-trame-opacite': incertain ? EVIDENCE_HYPOTHESIS_OPACITY : undefined,
                    }}
                    markerEnd={`url(#gl-trame-pointe-${f.classement})`}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              },
            )}
          </svg>
          {cartes.map((carte) => (
            <div
              key={carte.code}
              className="gl-trame-plateau__case"
              style={{ left: `${positions[carte.code].x}%`, top: `${positions[carte.code].y}%` }}
            >
              <Carte
                carte={carte}
                selectionnee={depart === carte.code}
                grisee={grisee === carte.code}
                onToucher={toucher}
                disabled={disabled || lecture}
                compacte
              />
            </div>
          ))}
        </div>
      )}

      {/* Sur le plateau, ce qui va « sous la carte » est rangé dessous : rien ne se chevauche. */}
      {!liste && sousCarte ? (
        <ul className="gl-trame-sous-cartes">
          {cartes.map((carte) => (
            <li
              key={carte.code}
              className={`gl-trame-sous-cartes__ligne${grisee === carte.code ? ' is-grisee' : ''}`}
            >
              <strong>{carte.nom}</strong>
              {sousCarte(carte)}
            </li>
          ))}
        </ul>
      ) : null}

      {!liste && fleches.length ? (
        <ul className="gl-trame-legende" aria-label="Flèches posées">
          {fleches
            .filter((f) => TRAME_CLASSEMENT_UI[f.classement])
            .map((f) => (
              <li key={`${f.de}>${f.vers}`} className={`gl-trame-fleche is-${f.classement}`}>
                <span aria-hidden="true">
                  <PictoDuClassement classement={f.classement} />
                </span>{' '}
                <strong>{nom.get(f.de)}</strong> → <strong>{nom.get(f.vers)}</strong>
                {f.message ? <span className="gl-hint"> · {f.message}</span> : null}
                {retirable(f) ? (
                  <GLButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gl-trame-fleche__retirer"
                    onClick={() => onRetirer?.(f.de, f.vers)}
                    aria-label={`Retirer la flèche de la carte « ${nom.get(f.de)} » vers la carte « ${nom.get(f.vers)} »`}
                  >
                    retirer
                  </GLButton>
                ) : null}
              </li>
            ))}
        </ul>
      ) : null}
      {!liste && credits.length ? (
        <p className="gl-trame-carte__credit gl-hint" data-testid="gl-trame-credits">
          Photos : {credits.map((c) => `${c.nom} · ${decoderEntites(c.photoCredit)}`).join(' ; ')}
        </p>
      ) : null}
      {!liste && suggestion ? (
        <p className="gl-hint" data-testid="gl-trame-suggestion">
          {mots.suggestion} « {nom.get(suggestion.de)} » vers la carte « {nom.get(suggestion.vers)}{' '}
          ».
        </p>
      ) : null}
    </div>
  );
}
