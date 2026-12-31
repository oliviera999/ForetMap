import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { imageDeLaTable } from '../../utils/glTableDeJeu.js';
import { useGlAssetsReady } from '../GLFeuilletIllustration.jsx';
import { GLSignatureDeSelene, classeDuTitreDeSelene } from '../GLMainDeSelene.jsx';
import { GLDepart } from '../GLDepart.jsx';
import { GLPageTexte } from '../GLPageTexte.jsx';
import { joinClassNames } from '../../../shared/utils/classNames.js';
import { GLButton } from '../ui/GLButton.jsx';
import '../../styles/gl-recit.css';

/**
 * Le récit en planches (chantier G&L « pages », lot recit-1, `DEC-167`, `DEC-170`). Chargé à la
 * demande, avec sa feuille `gl-recit.css` : par la projection quand un moment se joue, et par
 * « Le récit » du compte. Une planche porte une scène et son texte, ou une page entière.
 */

/** Les feuilles de parchemin (médiathèque, lot fonds-1) : au tableau, avec sa plume ; au compte, nue. */
const CLE_FEUILLE = 'GL_page_feuille';
const CLE_FEUILLE_NUE = 'GL_page_feuille_nue';
/** Au-delà de ce nombre de signes, une page projetée se lit sur deux colonnes. */
const DEUX_COLONNES_SIGNES = 600;
/** Taille du texte d'une page projetée : de la plus grande à la plus petite qui tient (px). */
const PAGE_TAILLES = Object.freeze([40, 36, 32, 29, 26, 24, 22, 20, 18, 16]);
/** Deux appuis rapprochés n'avancent que d'une planche (ms). */
const ANTI_DOUBLE_MS = 350;
/** Le récit et la phrase gardée s'effacent vers le plateau (ms). */
const RECIT_DEPART_MS = 450;

/** L'adresse d'une image, relue quand l'index de la médiathèque arrive ; `null` sans image. */
function useImage(cle) {
  useGlAssetsReady();
  const [enErreur, setEnErreur] = useState(null);
  const url = cle ? imageDeLaTable(cle) : null;
  return { url: url !== enErreur ? url : null, onError: () => setEnErreur(url) };
}

/** Une ponctuation double ne passe pas seule à la ligne : en grand, sur deux colonnes, ça se voit. */
const ponctuationTenue = (texte) => String(texte || '').replace(/ (?=[?!;:»])/g, '\u00a0');

function useFeuille(cle) {
  const { url } = useImage(cle);
  return url ? { '--gl-recit-feuille': `url(${JSON.stringify(url)})` } : undefined;
}

/**
 * Le texte d'une page tient dans sa feuille : la plus grande taille qui n'y déborde pas. Rejoué
 * quand la fenêtre change de taille et quand les polices arrivent.
 */
function useTailleQuiTient(ref, cle) {
  useLayoutEffect(() => {
    const boite = ref.current;
    if (!boite) return undefined;
    const ajuster = () => {
      for (const taille of PAGE_TAILLES) {
        boite.style.fontSize = `${taille}px`;
        if (
          boite.scrollHeight <= boite.clientHeight + 1 &&
          boite.scrollWidth <= boite.clientWidth + 1
        ) {
          return;
        }
      }
    };
    ajuster();
    let monte = true;
    document.fonts?.ready?.then(() => {
      if (monte) ajuster();
    });
    window.addEventListener('resize', ajuster);
    return () => {
      monte = false;
      window.removeEventListener('resize', ajuster);
    };
  }, [ref, cle]);
}

/** Une scène entière (jamais rognée) et son texte sur un bandeau ; sans image, le texte seul. */
function PlancheScene({ planche }) {
  const { url, onError } = useImage(planche.scene);
  return (
    <div
      className={`gl-recit__scene${url ? '' : ' gl-recit__scene--texte'}`}
      data-testid="gl-recit-scene"
      data-image={url ? 'oui' : 'non'}
    >
      {url ? (
        <div className="gl-recit__image">
          <img src={url} alt="" decoding="async" draggable={false} onError={onError} />
        </div>
      ) : null}
      <p className="gl-recit__texte" aria-live="polite">
        {planche.texte}
      </p>
    </div>
  );
}

/** Une page entière, sur la feuille de parchemin, pour être lue à voix haute. */
function PlanchePage({ page }) {
  const feuille = useFeuille(CLE_FEUILLE);
  const texteRef = useRef(null);
  useTailleQuiTient(texteRef, page.feuilletCode);
  const longue = String(page.texte || '').length > DEUX_COLONNES_SIGNES;
  return (
    <div
      className={`gl-recit__page${feuille ? ' has-feuille' : ''}${longue ? ' is-longue' : ''}`}
      style={feuille}
      data-testid="gl-recit-page"
    >
      {page.titre ? (
        <h2 className={joinClassNames('gl-recit__page-titre', classeDuTitreDeSelene(page))}>
          {page.titre}
        </h2>
      ) : null}
      <div ref={texteRef} className="gl-recit__page-texte">
        <GLPageTexte texte={ponctuationTenue(page.texte)} />
      </div>
      <GLSignatureDeSelene page={page} />
    </div>
  );
}

/**
 * Le clavier du tableau : espace et flèches avancent. Un appui sur un bouton garde son geste, une
 * touche tenue ne fait défiler qu'une planche.
 */
function useClavier(onSuite, onRetour = null) {
  const gestes = useRef({ onSuite, onRetour });
  gestes.current = { onSuite, onRetour };
  useEffect(() => {
    const appui = (e) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === ' ' && e.target?.closest?.('button, input, select, textarea, a')) return;
      if ([' ', 'ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key)) {
        e.preventDefault();
        gestes.current.onSuite();
      } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key) && gestes.current.onRetour) {
        e.preventDefault();
        gestes.current.onRetour();
      }
    };
    window.addEventListener('keydown', appui);
    return () => window.removeEventListener('keydown', appui);
  }, []);
}

/**
 * Un moment du récit, plein écran, à la projection : ses planches l'une après l'autre. « Suite »
 * d'un clic n'importe où, d'espace ou d'une flèche ; « Passer », discret, toujours là.
 *
 * @param {object} p
 * @param {Array<object>} p.planches planches servies par `GET /tenir/recit`
 * @param {(pages: string[]) => void} p.onFin fini ou passé ; `pages` : codes des pages montrées
 *   jusqu'au bout
 * @param {(pages: string[]) => void} [p.onPages] à chaque page montrée jusqu'au bout
 */
export function GLRecitPlanches({ planches, onFin, onPages = null }) {
  const [rang, setRang] = useState(0);
  const lues = useRef([]);
  const dernierAppui = useRef(0);
  const planche = planches[Math.min(rang, planches.length - 1)];
  // La scène suivante se charge pendant qu'on lit celle-ci.
  useImagePrechargee(planches[rang + 1]?.scene);

  const suite = useCallback(() => {
    const maintenant = Date.now();
    if (maintenant - dernierAppui.current < ANTI_DOUBLE_MS) return;
    dernierAppui.current = maintenant;
    const code = planches[rang]?.page?.feuilletCode;
    if (code && !lues.current.includes(code)) {
      lues.current = [...lues.current, code];
      onPages?.(lues.current);
    }
    if (rang + 1 >= planches.length) onFin(lues.current);
    else setRang(rang + 1);
  }, [planches, rang, onFin, onPages]);
  useClavier(suite, () => setRang((r) => Math.max(0, r - 1)));

  if (!planche) return null;
  return (
    // Un clic n'importe où avance ; au clavier, `useClavier` (fenêtre) et les deux boutons.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <div
      className="gl-recit"
      role="dialog"
      aria-modal="true"
      aria-label="Le récit"
      data-testid="gl-recit"
      data-planche={planche.code}
      onClick={suite}
    >
      {planche.page ? (
        <PlanchePage key={planche.code} page={planche.page} />
      ) : (
        <PlancheScene key={planche.code} planche={planche} />
      )}
      <Gestes onSuite={suite} onPasser={() => onFin(lues.current)} />
      <GLDepart racine=".gl-recit" ms={RECIT_DEPART_MS} />
    </div>
  );
}

function useImagePrechargee(cle) {
  useEffect(() => {
    const url = cle ? imageDeLaTable(cle) : null;
    if (!url || typeof Image === 'undefined') return;
    const image = new Image();
    image.src = url;
  }, [cle]);
}

/** « Passer » et « Suite », hors du clic qui avance : un appui, un geste. */
function Gestes({ onSuite, onPasser = null }) {
  const seul = (geste) => (e) => {
    e.stopPropagation();
    geste();
  };
  return (
    <div className="gl-recit__gestes">
      {onPasser ? (
        <button
          type="button"
          className="gl-recit__passer"
          onClick={seul(onPasser)}
          data-testid="gl-recit-passer"
        >
          Passer
        </button>
      ) : null}
      <GLButton
        type="button"
        className="gl-recit__suite"
        onClick={seul(onSuite)}
        data-testid="gl-recit-suite"
      >
        Suite
      </GLButton>
    </div>
  );
}

/** La phrase gardée reste vingt secondes, ou s'en va d'un clic (ms). */
export const PHRASE_GARDEE_MS = 20000;

/**
 * La phrase que la classe a le plus gardée (`DEC-186`), sur parchemin. Jamais un nombre ni un nom
 * d'élève : le serveur ne les donne pas.
 */
export function GLPhraseGardee({ phrase, titre = null, onFin }) {
  const finRef = useRef(onFin);
  finRef.current = onFin;
  useEffect(() => {
    const timer = setTimeout(() => finRef.current(), PHRASE_GARDEE_MS);
    return () => clearTimeout(timer);
  }, []);
  useClavier(onFin);
  return (
    // Un clic n'importe où ferme ; au clavier, `useClavier` (fenêtre) et « Suite ».
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <div
      className="gl-recit gl-recit--phrase"
      role="dialog"
      aria-modal="true"
      aria-label="La phrase gardée"
      data-testid="gl-phrase-gardee"
      onClick={onFin}
    >
      <figure className="gl-recit__phrase">
        <figcaption>La phrase gardée</figcaption>
        <blockquote>« {phrase} »</blockquote>
        <p>{titre ? `Sélène, « ${titre} »` : 'Sélène'}</p>
      </figure>
      <Gestes onSuite={onFin} />
      <GLDepart racine=".gl-recit" ms={RECIT_DEPART_MS} />
    </div>
  );
}

/**
 * « Le récit » d'un compte : les planches des moments ouverts, l'une sous l'autre, image et texte.
 * @param {{ moments: Array<{ moment: string, nom: string, planches: Array<object> }> }} p
 */
export function GLRecitListe({ moments }) {
  const feuille = useFeuille(CLE_FEUILLE_NUE);
  return (
    <div className="gl-recit-liste" data-testid="gl-recit-liste">
      {moments.map((m) => (
        <section key={m.moment} className="gl-recit-liste__moment" data-moment={m.moment}>
          <h3>{m.nom}</h3>
          {m.planches.map((p) =>
            p.page ? (
              <article
                key={p.code}
                className={`gl-recit-liste__page${feuille ? ' has-feuille' : ''}`}
                style={feuille}
                data-testid="gl-recit-liste-page"
              >
                {p.page.titre ? (
                  <h4 className={classeDuTitreDeSelene(p.page) || undefined}>{p.page.titre}</h4>
                ) : null}
                <GLPageTexte texte={ponctuationTenue(p.page.texte)} />
                <GLSignatureDeSelene page={p.page} />
              </article>
            ) : (
              <SceneDeListe key={p.code} planche={p} />
            ),
          )}
        </section>
      ))}
    </div>
  );
}

function SceneDeListe({ planche }) {
  const { url, onError } = useImage(planche.scene);
  return (
    <figure className="gl-recit-liste__scene" data-testid="gl-recit-liste-scene">
      {url ? <img src={url} alt="" loading="lazy" decoding="async" onError={onError} /> : null}
      <figcaption>{planche.texte}</figcaption>
    </figure>
  );
}
