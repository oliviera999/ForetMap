import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { api, getAuthClaims } from '../../services/api.js';
import { drawQuizQuestion, fetchProjectedQuestion } from '../../services/quizApi.js';
import { PEDAGO_STEP_ACTION } from '../../shared/enums/pedagoStepActions.js';
import { safeSessionStorageReadJson } from '../../shared/platform/browserStorage.js';
import { QcmQuestionPhoto } from '../../shared/qcm/QcmQuestionPhoto.jsx';
import { Button } from '../../shared/ui/Button.jsx';
import { readProjection, writeProjectionPosition } from '../../utils/projectionLink.js';
import { MarkdownContent } from '../MarkdownContent.jsx';
import { SESSION_TIMER_STORAGE_KEY, SessionTimerPanel } from './SessionTimerPanel.jsx';
import './projection.css';

/** Le hasard peut ressortir une question déjà montrée : quelques essais, puis on l'accepte. */
const ESSAIS_TIRAGE = 5;

/** Filtres du tirage d'une étape « Mini-quiz » : à défaut de notion, le public de la séance. */
function filtresDeSeance(payload, level) {
  return {
    niveau: level === 'college' ? 'college' : '',
    ...(payload.notionId
      ? { notionId: payload.notionId }
      : { notionNiveau: payload.notionNiveau || (level === 'universite' ? '' : level) }),
  };
}

/**
 * Écran à projeter au tableau : une séance étape par étape, ou un quiz tiré au hasard. Il
 * remplace l'application dans son onglet (`main.jsx`) et ne demande au serveur que les étapes
 * et les questions : aucun nom, aucun résultat. La réponse n'est demandée qu'au bouton
 * « Montrer la réponse », et rien n'est enregistré.
 *
 * Clavier : → et ← passent d'une question ou d'une étape à l'autre (comme une télécommande de
 * diaporama, PageDown / PageUp), ↓ et ↑ font défiler un long texte, Espace fait ce que dit le
 * bouton principal.
 */
export function ProjectionPage() {
  const autorise = !!getAuthClaims()?.permissions?.includes('plants.manage');
  if (!autorise) {
    return (
      <main className="projection projection--message">
        <p role="alert">
          La projection est réservée au professeur. Connectez-vous à l’application dans ce
          navigateur, puis rechargez cette page.
        </p>
      </main>
    );
  }
  return <Projection />;
}

function Projection() {
  const [depart] = useState(() => readProjection(window.location.search));
  const [seance, setSeance] = useState(null);
  const [erreurSeance, setErreurSeance] = useState('');
  const [etape, setEtape] = useState(depart.etape);
  // Questions déjà montrées, par étape : « ← » y revient.
  const [codes, setCodes] = useState(depart.question ? { [depart.etape]: [depart.question] } : {});
  const [rang, setRang] = useState(0);
  // Contenu reçu pour la question affichée : `{ cle, question }` ou `{ cle, erreur }`.
  const [vue, setVue] = useState(null);
  const [essai, setEssai] = useState(0);
  const [occupe, setOccupe] = useState(false);
  const [sablier, setSablier] = useState(
    () => !!safeSessionStorageReadJson(SESSION_TIMER_STORAGE_KEY, null)?.etat,
  );

  useEffect(() => {
    if (depart.seance === null) return;
    api(`/api/pedago-sessions/${encodeURIComponent(depart.seance)}`)
      .then((s) => {
        setSeance(s);
        // Séance raccourcie depuis : on reste sur sa dernière étape.
        setEtape((e) => Math.min(e, Math.max(0, s.steps.length - 1)));
      })
      .catch((err) => setErreurSeance(err.message || 'Séance introuvable'));
  }, [depart]);

  const etapes = seance?.steps || [];
  const courante = etapes[etape] || null;
  const libre = depart.seance === null;
  const payload =
    courante?.action?.type === PEDAGO_STEP_ACTION.OPEN_QUIZ ? courante.action.payload || {} : null;
  const quiz = libre || !!payload;
  const imposee = payload?.questionCode || null;
  const vues = codes[etape] || [];
  const code = imposee || vues[rang] || null;
  const cle = `${etape}/${rang}/${code || ''}/${essai}`;
  const contenuRef = useRef(null);
  const cleRef = useRef(cle);
  useLayoutEffect(() => {
    cleRef.current = cle;
    if (contenuRef.current) contenuRef.current.scrollTop = 0;
  }, [cle]);

  // Question à afficher : tirée si l'étape n'en a pas encore, puis chargée sans sa réponse.
  useEffect(() => {
    if (!quiz) return undefined;
    let annule = false;
    (async () => {
      try {
        if (!code) {
          const filtres = libre ? depart.filtres : filtresDeSeance(payload, seance.level);
          const tire = await tirer(filtres, vues);
          if (!annule) setCodes((c) => ({ ...c, [etape]: [...vues, tire] }));
          return;
        }
        const question = await fetchProjectedQuestion(code);
        if (!annule) setVue({ cle, question });
      } catch (err) {
        if (!annule) setVue({ cle, erreur: err.message || 'Question indisponible' });
      }
    })();
    return () => {
      annule = true;
    };
    // `cle` résume l'étape, le rang, la question et l'essai ; le reste ne change qu'avec eux.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz, cle]);

  useEffect(() => {
    if (libre || seance)
      writeProjectionPosition({ etape, question: quiz && !imposee ? code : null });
  }, [libre, seance, etape, quiz, imposee, code]);

  const { question = null, erreur = '' } = vue?.cle === cle ? vue : {};
  const montree = question?.correctChoiceId != null;
  // L'explication s'ajoute en bas : on la montre si elle ne tenait pas à l'écran.
  useEffect(() => {
    if (montree) contenuRef.current.scrollTop = contenuRef.current.scrollHeight;
  }, [montree]);
  const autreQuestion = quiz && !imposee;
  const resteEtape = etape < etapes.length - 1;

  function allerEtape(n) {
    setEtape(n);
    setRang(Math.max(0, (codes[n]?.length || 0) - 1));
  }
  // Au-delà des questions déjà montrées, l'effet ci-dessus en tire une nouvelle.
  const questionSuivante = () => setRang(rang + 1);

  function avancer() {
    if (rang < vues.length - 1) questionSuivante();
    else if (resteEtape) allerEtape(etape + 1);
    else if (libre && code) questionSuivante();
  }
  function reculer() {
    if (rang > 0) setRang(rang - 1);
    else if (etape > 0) allerEtape(etape - 1);
  }

  async function montrerReponse() {
    setOccupe(true);
    try {
      const complete = await fetchProjectedQuestion(code, { reponse: true });
      if (cleRef.current === cle) setVue({ cle, question: complete });
    } catch (err) {
      if (cleRef.current === cle) setVue({ cle, erreur: err.message || 'Réponse indisponible' });
    } finally {
      setOccupe(false);
    }
  }

  // Un seul bouton principal, qui change de nom : la barre d'espace fait toujours ce qu'il dit.
  let geste = { nom: 'Étape suivante', agir: avancer, inactif: !resteEtape };
  if (quiz && erreur) geste = { nom: 'Réessayer', agir: () => setEssai(essai + 1) };
  else if (quiz && !montree) {
    geste = { nom: 'Montrer la réponse', agir: montrerReponse, inactif: !question || occupe };
  } else if (autreQuestion) geste = { nom: 'Question suivante', agir: questionSuivante };

  // Avant l'affichage : une touche pressée dès que la question paraît fait le bon geste.
  const gestesRef = useRef({});
  useLayoutEffect(() => {
    gestesRef.current = { avancer, reculer, principal: geste.inactif ? () => {} : geste.agir };
  });
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      // Sablier en plein écran : ses touches restent à lui.
      if (e.target.closest?.('[role="dialog"]')) return;
      let agir = null;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') agir = gestesRef.current.avancer;
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') agir = gestesRef.current.reculer;
      else if (e.key === 'ArrowDown') agir = () => defiler(contenuRef.current, 1);
      else if (e.key === 'ArrowUp') agir = () => defiler(contenuRef.current, -1);
      // Espace sur un bouton atteint au clavier : le navigateur l'actionne déjà.
      else if (e.key === ' ' && !e.target.closest?.('button, a')) {
        agir = gestesRef.current.principal;
      }
      if (!agir) return;
      e.preventDefault();
      agir();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!libre && !courante) {
    return (
      <main className="projection projection--message">
        {erreurSeance || seance ? (
          <p role="alert">{erreurSeance || 'Cette séance n’a pas encore d’étape.'}</p>
        ) : (
          <p role="status">Chargement…</p>
        )}
      </main>
    );
  }

  return (
    <div className={`projection${quiz ? ' projection--quiz' : ''}`}>
      <header className="projection__entete">
        <span>{libre ? 'Quiz' : seance.title}</span>
        {libre ? null : (
          <span className="projection__etape">
            Étape {etape + 1} sur {etapes.length}
          </span>
        )}
      </header>

      <main className="projection__contenu" ref={contenuRef}>
        {libre ? null : <h1 className="projection__titre">{courante.title}</h1>}
        {!libre && courante.body ? (
          <MarkdownContent className="projection__consigne">{courante.body}</MarkdownContent>
        ) : null}
        {quiz && erreur ? <p role="alert">{erreur}</p> : null}
        {quiz && !erreur && !question ? <p role="status">Chargement…</p> : null}
        {quiz && question ? <QuestionProjetee question={question} montree={montree} /> : null}
      </main>

      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- un clic de souris ne prend pas le focus : la barre d'espace garde son rôle */}
      <footer onMouseDown={(e) => e.preventDefault()}>
        {sablier ? (
          <div className="projection__sablier">
            <SessionTimerPanel />
          </div>
        ) : null}
        <div className="projection__gestes">
          <Button variant="ghost" onClick={() => setSablier(!sablier)} aria-pressed={sablier}>
            Sablier
          </Button>
          <BoutonPleinEcran />
          <span className="projection__espace" />
          <Button onClick={reculer} disabled={etape === 0 && rang === 0}>
            ← Précédent
          </Button>
          <Button variant="primary" onClick={geste.agir} disabled={geste.inactif}>
            {geste.nom}
          </Button>
          {quiz && resteEtape ? (
            <Button onClick={() => allerEtape(etape + 1)}>Étape suivante →</Button>
          ) : null}
        </div>
      </footer>
    </div>
  );
}

/** Texte plus long que l'écran : les flèches ↓ et ↑ le font défiler. */
function defiler(contenu, sens) {
  contenu.scrollTop += (sens * contenu.clientHeight) / 3;
}

async function tirer(filtres, dejaVues) {
  let code = null;
  for (let i = 0; i < ESSAIS_TIRAGE; i += 1) {
    code = (await drawQuizQuestion(filtres))?.question_code;
    if (!dejaVues.includes(code)) break;
  }
  if (!code) throw new Error('Aucune question disponible');
  return code;
}

function QuestionProjetee({ question, montree }) {
  return (
    <div className="projection__question">
      <p className="projection__enonce">{question.question}</p>
      <div className="projection__corps">
        <QcmQuestionPhoto
          presentation={question}
          showLegende={montree}
          figureClassName="projection__photo"
        />
        <ol className="projection__choix">
          {question.choices.map((choix) => {
            const juste = montree && choix.id === question.correctChoiceId;
            return (
              <li key={choix.id} className={juste ? 'projection__juste' : undefined}>
                <strong aria-hidden="true">{'ABCDE'[choix.id]}</strong>
                <span>
                  {choix.text}
                  {juste ? <em>✓ Bonne réponse</em> : null}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <div role="status">
        {montree && question.explication ? (
          <p className="projection__explication">{question.explication}</p>
        ) : null}
      </div>
    </div>
  );
}

function BoutonPleinEcran() {
  const [plein, setPlein] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const lire = () => setPlein(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', lire);
    return () => document.removeEventListener('fullscreenchange', lire);
  }, []);
  if (!document.fullscreenEnabled) return null;
  const basculer = () => {
    const geste = plein ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    // Refus du navigateur : la page reste utilisable dans son onglet.
    geste?.catch?.(() => {});
  };
  return (
    <Button variant="ghost" onClick={basculer}>
      {plein ? 'Quitter la page en plein écran' : 'Page en plein écran'}
    </Button>
  );
}
