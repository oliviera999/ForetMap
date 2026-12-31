import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { DialogShell } from '../../shared/components/DialogShell.jsx';
import { joinClassNames } from '../../shared/utils/classNames.js';
import { opaciteDeLEncre, palissementBorne } from '../../shared/glPagePalissementCore.js';
import { TEXTES_DE_LA_PAGE, provenanceDeLaPage } from '../constants/pageTextes.js';
import { useGlGatingSummary } from '../hooks/useGlGatingSummary.js';
import { useGlPageComplete } from '../hooks/useGlPageComplete.js';
import { useGlPhraseGardee } from '../hooks/useGlPhraseGardee.js';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js';
import { apiGL, getGlSession } from '../services/apiGL.js';
import { useGlOverlayActiveKind } from '../utils/glOverlayQueue.js';
import { blocsDeLaPage, paragraphesDeLaPage } from '../utils/glPageBlocs.js';
import {
  lirePlusSimple,
  pageDejaDenouee,
  retenirPageDenouee,
  retenirPlusSimple,
} from '../utils/glPageMemoire.js';
import { isGlStaffAuth } from '../utils/glStaffView.js';
import { imageDeLaTable } from '../utils/glTableDeJeu.js';
import { useTourOuvert } from '../utils/glTourOuvert.js';
import { playVoyageurSound } from '../utils/glVoyageurSounds.js';
import {
  GLFeuilletCoupeIllustration,
  GLFeuilletIllustration,
  useGlAssetsReady,
} from './GLFeuilletIllustration.jsx';
import { GLDepart } from './GLDepart.jsx';
import { GLGlossaryMarkdown } from './GLGlossaryMarkdown.jsx';
import { GLLearningAcknowledgeButton } from './GLLearningAcknowledgeButton.jsx';
import { GLSignatureDeSelene, classeDuTitreDeSelene } from './GLMainDeSelene.jsx';
import { htmlDeLaPhrase } from './GLPageTexte.jsx';
import { GLButton } from './ui/GLButton.jsx';
import '../styles/gl-page-feuille.css';

/** Le jeu passe : une question ou une péripétie qui arrive ferme la feuille. */
const LE_JEU_PASSE = new Set(['question', 'peripetie']);

const urlCss = (url) => (url ? `url(${JSON.stringify(url)})` : undefined);

/** Une phrase, telle qu'elle est écrite ; bouton quand la page est déroulée. */
function Phrase({ segment, choisie, gardee, onChoisir }) {
  const html = useMemo(() => ({ __html: htmlDeLaPhrase(segment.brut) }), [segment.brut]);
  const classe = joinClassNames(
    'gl-page-feuille__phrase',
    onChoisir ? 'is-bouton' : '',
    choisie ? 'is-choisie' : '',
    gardee ? 'is-gardee' : '',
  );
  if (!onChoisir || !segment.tete) {
    // Une phrase à cheval sur deux paragraphes (une page gardée entière) : son début est le bouton.
    return <span className={classe} dangerouslySetInnerHTML={html} />;
  }
  return (
    <span
      className={classe}
      data-phrase={segment.index}
      role="button"
      tabIndex={0}
      aria-pressed={choisie}
      onClick={() => onChoisir(segment.index)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onChoisir(segment.index);
      }}
      dangerouslySetInnerHTML={html}
    />
  );
}

/** Un bloc de la page : ses paragraphes. `refBloc` : le regard y va quand il se déroule. */
function Bloc({ paragraphes, neuf, refBloc, indexChoisi, gardee, onChoisir }) {
  return (
    <div
      ref={refBloc}
      className={joinClassNames('gl-page-feuille__bloc', neuf ? 'is-neuf' : '')}
      tabIndex={-1}
      data-testid="gl-page-bloc"
    >
      {paragraphes.map((p, i) =>
        p.filet ? (
          <hr key={i} />
        ) : (
          <p key={i}>
            {p.segments.map((s, j) => (
              <PhraseSuivie key={j} derniere={j === p.segments.length - 1} brut={s.brut}>
                <Phrase
                  segment={s}
                  choisie={s.index === indexChoisi}
                  gardee={gardee && s.index === indexChoisi}
                  onChoisir={onChoisir}
                />
              </PhraseSuivie>
            ))}
          </p>
        ),
      )}
    </div>
  );
}

/** L'espace ou le retour à la ligne entre deux phrases, hors du bouton. */
function PhraseSuivie({ brut, derniere, children }) {
  if (derniere) return children;
  return (
    <>
      {children}
      {/\n\s*$/.test(brut) ? <br /> : ' '}
    </>
  );
}

/** Le rouleau noué d'une page qui arrive : un toucher dénoue la ficelle. */
function Rouleau({ url, texte, onDenouer, onAbsent }) {
  return (
    <button
      type="button"
      className="gl-page-feuille__rouleau"
      data-feuille-focus=""
      onClick={onDenouer}
      data-testid="gl-page-rouleau"
    >
      <img src={url} alt="" onError={onAbsent} />
      <span className="gl-page-feuille__etiquette">{texte}</span>
    </button>
  );
}

/** « Offrir à la caravane » : le bouton, et le refus du serveur s'il y en a un. */
function Offrir({ gameId, code, t, onOfferte }) {
  const [etat, setEtat] = useState({ busy: false, message: '' });
  const offrir = async () => {
    setEtat({ busy: true, message: '' });
    try {
      const reponse = await apiGL(
        `/api/gl/lore/games/${Number(gameId)}/feuillets/${encodeURIComponent(code)}/offrir`,
        'POST',
        {},
      );
      onOfferte(reponse);
    } catch (err) {
      setEtat({ busy: false, message: err?.message || 'Action impossible' });
    }
  };
  return (
    <>
      {etat.message ? (
        <p className="gl-page-feuille__alerte" role="alert">
          {etat.message}
        </p>
      ) : null}
      <GLButton type="button" variant="secondary" loading={etat.busy} onClick={offrir}>
        {t.offrir}
      </GLButton>
    </>
  );
}

function Contenu({
  feuillet,
  t,
  adresse,
  auth,
  personnel,
  titreId,
  loading,
  error,
  gameId,
  offreGameId,
  premiereFois,
  onOuverte,
  palissementPct,
  question,
  statut,
  complement,
  showMarkRead,
  onMarkRead,
  onOfferte,
  onClose,
  sortie,
  glossaryLinkItems,
  onOpenGlossaryTerm,
  armeeRef,
  poserLeFocus,
}) {
  const code = feuillet?.feuilletCode || null;
  const eleve = auth?.userType === 'gl_player';
  const complete = useGlPageComplete(feuillet, {
    demander: eleve && offreGameId === undefined && !loading && !error,
    gameId,
  });
  const page = complete.page;
  const [lueIci, setLueIci] = useState(false);
  const [offerte, setOfferte] = useState(false);
  const lue = lueIci || page?.luParMoi === true;

  const texteDeSelene = page?.texte || page?.displayText || page?.texteAccessible || '';
  const texteSimple = page?.texteAccessible || '';
  const aTexteSimple = !!texteSimple && texteSimple !== texteDeSelene;
  const [veutSimple, setVeutSimple] = useState(lirePlusSimple);
  const variante = aTexteSimple && veutSimple ? 'simple' : 'selene';
  const texte = variante === 'simple' ? texteSimple : texteDeSelene;

  // --- L'arrivée : rouleau à la première ouverture, la page tout de suite ensuite -------------
  const mouvementReduit = usePrefersReducedMotion();
  const imagesPretes = useGlAssetsReady();
  const [vue, setVue] = useState(null);
  const [parLeRouleau, setParLeRouleau] = useState(false);
  const [relecture, setRelecture] = useState(false);
  const rouleauUrl = imageDeLaTable('GL_page_rouleau');
  if (vue === null && !loading && (feuillet || error)) {
    const luConnu = typeof feuillet?.luParMoi === 'boolean' || complete.etat !== 'attente';
    const dejaVue = pageDejaDenouee(auth, code);
    let neuve = null;
    if (personnel) neuve = false;
    else if (premiereFois !== null) neuve = premiereFois;
    else if (dejaVue) neuve = false;
    else if (luConnu) neuve = !lue;
    if (neuve === false || error) {
      setRelecture(true);
      setVue('page');
    } else if (neuve && (mouvementReduit || rouleauUrl || imagesPretes)) {
      setVue(!mouvementReduit && rouleauUrl ? 'rouleau' : 'page');
    }
  }
  const ouverte = vue === 'page';

  useEffect(() => {
    if (ouverte && !personnel && premiereFois === null && !error) retenirPageDenouee(auth, code);
    // `auth` : relu du stockage à chaque rendu, l'identité ne change pas sous une page ouverte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouverte, personnel, premiereFois, code, error]);

  // L'appelant sait que le texte est à l'écran (la ficelle est dénouée, ou il n'y en avait pas).
  const onOuverteRef = useRef(onOuverte);
  onOuverteRef.current = onOuverte;
  useEffect(() => {
    if (ouverte) onOuverteRef.current?.();
    // Le papier, chez l'équipe et l'élève ; le poste du prof reste silencieux.
    if (ouverte && !personnel && !error) playVoyageurSound('page-ouverte');
  }, [ouverte, personnel, error]);

  // Le focus suit : le rouleau, puis le titre. Au montage, c'est la coque qui commence (elle
  // retient d'abord d'où l'on vient, pour y revenir) ; `GLPageFeuille` le pose juste après elle.
  useEffect(() => {
    if (armeeRef.current) poserLeFocus();
  }, [vue, armeeRef, poserLeFocus]);

  // --- Dérouler ------------------------------------------------------------------------------
  const blocs = useMemo(() => blocsDeLaPage(paragraphesDeLaPage(texte)), [texte]);
  const [deroules, setDeroules] = useState({ selene: 1, simple: 1 });
  const visibles = relecture ? blocs.length : Math.min(deroules[variante], blocs.length);
  const deroulee = ouverte && visibles >= blocs.length;
  const [dernierDeroule, setDernierDeroule] = useState(null);
  const dernierBlocRef = useRef(null);
  useEffect(() => {
    if (!dernierDeroule || !dernierBlocRef.current) return;
    dernierBlocRef.current.focus({ preventScroll: true });
    dernierBlocRef.current.scrollIntoView?.({
      block: 'center',
      behavior: mouvementReduit ? 'auto' : 'smooth',
    });
    // Le regard ne bouge qu'au geste « Dérouler la suite ».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dernierDeroule]);
  const derouler = () => {
    setDeroules((avant) => ({ ...avant, [variante]: visibles + 1 }));
    setDernierDeroule(`${variante}:${visibles}`);
  };

  // --- Garder une phrase ---------------------------------------------------------------------
  const marquerLue = () => {
    if (!lue && showMarkRead) onMarkRead?.();
    setLueIci(true);
  };
  const phrase = useGlPhraseGardee({
    code,
    gameId: complete.offreGameId || offreGameId || gameId || null,
    initiale: page?.maPhrase || null,
    onGardee: marquerLue,
  });
  const phrasePossible = eleve && !!code && !!texte && complete.etat !== 'absente';
  const choisir =
    phrasePossible && deroulee ? (index) => phrase.choisir({ index, variante }) : null;
  const indexChoisi = phrase.choisie?.variante === variante ? phrase.choisie.index : null;

  // --- Le geste ------------------------------------------------------------------------------
  const { summaries } = useGlGatingSummary('feuillet', code ? [code] : [], eleve && !!code && !lue);
  const controle = summaries.get(String(code));
  const aValider = eleve && !lue && !question && controle?.required && !controle.satisfied;
  const inviter =
    phrasePossible && complete.etat !== 'attente' && !phrase.aUnePhrase && !question && !aValider;
  const jAiLu = !phrasePossible && !question && !personnel && !lue && showMarkRead && !!onMarkRead;

  // La question répondue s'efface : le focus ne se perd pas derrière la feuille.
  const statutRef = useRef(null);
  const avaitQuestion = useRef(!!question);
  useEffect(() => {
    if (avaitQuestion.current && !question) statutRef.current?.focus({ preventScroll: true });
    avaitQuestion.current = !!question;
  }, [question]);

  const pct = palissementBorne(palissementPct ?? page?.effacementPct);
  const provenance = provenanceDeLaPage(page, { adresse, playerId: eleve ? auth.userId : null });
  const incipit = String(page?.incipit || '').trim();
  const montrerIncipit = !!incipit && !memeDebut(texteDeSelene, incipit);
  const partieDOffre = complete.offreGameId ?? offreGameId ?? null;
  const etiquetteDeSortie = ouverte && inviter && deroulee && !lue ? t.plusTard : sortie;
  const basUrl = imageDeLaTable('GL_page_rouleau_ouvert');

  if (vue === 'rouleau') {
    return (
      <>
        <h2 id={titreId} className="fm-visually-hidden">
          {page?.titre || 'Page'}
        </h2>
        <Rouleau
          url={rouleauUrl}
          texte={t.ficelle}
          onAbsent={() => setVue('page')}
          onDenouer={() => {
            setParLeRouleau(true);
            setVue('page');
          }}
        />
        <GLButton type="button" variant="ghost" onClick={() => onClose?.()}>
          {sortie}
        </GLButton>
      </>
    );
  }

  return (
    <div
      className={joinClassNames(
        'gl-page-feuille__papier',
        parLeRouleau ? 'is-deroulee-du-rouleau' : '',
        pct > 0 ? 'is-palie' : '',
      )}
      style={{ '--feuille-opacite': opaciteDeLEncre(pct) }}
    >
      {parLeRouleau ? (
        <div className="gl-page-feuille__depart" aria-hidden="true">
          {basUrl ? <img src={basUrl} alt="" /> : null}
          <img className="gl-page-feuille__ficelle" src={rouleauUrl} alt="" />
        </div>
      ) : null}
      <header className="gl-page-feuille__tete">
        {provenance ? (
          <p className="gl-page-feuille__provenance" data-testid="gl-page-provenance">
            {provenance}
          </p>
        ) : null}
        <h2
          id={titreId}
          className={variante === 'simple' ? undefined : classeDuTitreDeSelene(page) || undefined}
          tabIndex={-1}
          data-feuille-focus=""
        >
          {page?.titre || 'Page'}
        </h2>
      </header>
      {error ? (
        <p className="gl-page-feuille__alerte" role="alert">
          {error}
        </p>
      ) : null}
      {!ouverte ? <p role="status">Ouverture de la page…</p> : null}
      {ouverte ? (
        <>
          {pct > 0 ? (
            <p className="gl-page-feuille__note">
              {/* Le chiffre reste au prof ; l'élève voit l'encre s'éclaircir (`DEC-181`). */}
              Cette page a pâli pour {adresse === 'tu' ? 'ton' : 'votre'} équipe
              {personnel ? ` (${pct} %)` : ''}.
            </p>
          ) : null}
          <GLFeuilletIllustration
            feuilletCode={code}
            fallbackUrl={page?.imageUrl}
            figureClassName="gl-page-feuille__image"
          />
          {aTexteSimple ? (
            <GLButton
              type="button"
              variant="ghost"
              className="gl-page-feuille__simple"
              onClick={() => {
                retenirPlusSimple(!veutSimple);
                setVeutSimple(!veutSimple);
              }}
            >
              {variante === 'simple' ? t.pageDeSelene : t.enPlusSimple}
            </GLButton>
          ) : null}
          {blocs.length ? (
            <div className="gl-page-feuille__encre gl-page-texte" data-testid="gl-page-encre">
              {montrerIncipit ? (
                <p
                  className="gl-page-feuille__incipit"
                  dangerouslySetInnerHTML={{ __html: htmlDeLaPhrase(incipit) }}
                />
              ) : null}
              {blocs.slice(0, visibles).map((paragraphes, i) => (
                <Bloc
                  key={`${variante}-${i}`}
                  paragraphes={paragraphes}
                  neuf={!relecture && i > 0}
                  refBloc={i === visibles - 1 ? dernierBlocRef : null}
                  indexChoisi={indexChoisi}
                  gardee={phrase.estGardee}
                  onChoisir={choisir}
                />
              ))}
            </div>
          ) : null}
          {/* Sous l'encre, pas dedans : une signature ne se choisit pas comme « ma phrase ». */}
          {deroulee && blocs.length && variante !== 'simple' ? (
            <GLSignatureDeSelene page={page} />
          ) : null}
          {!deroulee ? (
            <div className="gl-page-feuille__bas">
              {basUrl ? <img src={basUrl} alt="" /> : null}
              <GLButton type="button" onClick={derouler}>
                {t.suite}
              </GLButton>
            </div>
          ) : null}
        </>
      ) : null}
      {deroulee ? (
        <>
          {page?.imageCoupeUrl ? (
            <details className="gl-page-feuille__repli">
              <summary>{t.coupe}</summary>
              <GLFeuilletCoupeIllustration
                url={page.imageCoupeUrl}
                figureClassName="gl-page-feuille__image"
              />
            </details>
          ) : null}
          {page?.ancrageScientifique ? (
            <details className="gl-page-feuille__repli">
              <summary>{t.sciences}</summary>
              <GLGlossaryMarkdown
                markdown={page.ancrageScientifique}
                glossaryItems={glossaryLinkItems}
                onOpenGlossaryTerm={onOpenGlossaryTerm}
              />
            </details>
          ) : null}
          <section className="gl-page-feuille__geste">
            {question}
            {statut && !question ? (
              <p ref={statutRef} role="status" tabIndex={-1}>
                {statut}
              </p>
            ) : null}
            {aValider ? (
              <GLLearningAcknowledgeButton
                acknowledgePath={`/api/gl/learning/mark/feuillet/${encodeURIComponent(code)}`}
                resourceType="feuillet"
                resourceRef={code}
                requestBody={gameId ? { gameId: Number(gameId) } : undefined}
                isDone={false}
                itemTitle={page?.titre || 'Une page'}
                labelAction="J'ai lu"
                labelDone="✓ Lu"
                onAcknowledged={marquerLue}
              />
            ) : null}
            {inviter && phrase.etat === 'repos' ? (
              <p className="gl-page-feuille__invite">
                <strong>{t.choisir}</strong>
                <span>{t.aide}</span>
              </p>
            ) : null}
            {phrase.etat === 'gardee' ? (
              <p className="gl-page-feuille__gardee" role="status">
                {t.gardee}
              </p>
            ) : null}
            {phrase.etat === 'echec' ? (
              <div className="gl-page-feuille__echec">
                <p className="gl-page-feuille__alerte" role="alert">
                  {phrase.message}
                </p>
                <GLButton type="button" onClick={phrase.reessayer}>
                  Réessayer
                </GLButton>
              </div>
            ) : null}
            {jAiLu ? (
              <GLButton
                type="button"
                onClick={() => {
                  onMarkRead();
                  onClose?.();
                }}
              >
                J’ai lu
              </GLButton>
            ) : null}
            {typeof complement === 'function' ? complement({ lue }) : complement}
            {offerte ? <p role="status">{t.offerte}</p> : null}
            {!offerte && eleve && page?.offrable && partieDOffre ? (
              <Offrir
                gameId={partieDOffre}
                code={code}
                t={t}
                onOfferte={(reponse) => {
                  setOfferte(true);
                  onOfferte?.(reponse);
                }}
              />
            ) : null}
          </section>
        </>
      ) : null}
      <footer className="gl-page-feuille__sortie">
        <GLButton type="button" variant="ghost" onClick={() => onClose?.()}>
          {etiquetteDeSortie}
        </GLButton>
      </footer>
    </div>
  );
}

const lettres = (s) => String(s).replace(/[^\p{L}\p{N}]+/gu, '');
/** Le texte reprend-il déjà l'incipit en tête (le cas de tout le corpus) ? */
function memeDebut(texte, incipit) {
  return lettres(texte).startsWith(lettres(incipit));
}

/**
 * La feuille de lecture (chantier « pages », lot feuille-1, `DEC-168`, `DEC-172`, `DEC-182`) : une
 * seule façon de lire une page de Sélène, partout. Une feuille de parchemin par-dessus l'écran ;
 * de haut en bas : d'où elle vient, le titre, l'image, le texte, les replis, **un** geste, « Offrir
 * à la caravane » quand la page s'offre, la sortie.
 *
 * - Première ouverture : le rouleau, sa ficelle, puis la page se déroule bloc par bloc. Une page
 *   déjà lue, déjà dénouée ici, ou ouverte par le prof, s'ouvre entière.
 * - Le titre est de la main de Sélène, sa signature au bas du texte déroulé (`DEC-202`) ; ni l'un ni
 *   l'autre en « plus simple » : ce résumé n'est pas d'elle.
 * - Un geste : la question passée par l'appelant (`question`), le bouton de validation quand la
 *   page a une question de compréhension, sinon « Garde une phrase » (compte d'élève seulement).
 *   Sans rien de tout cela, « J'ai lu » si l'appelant le demande (`onMarkRead`).
 * - Pendant un tour, une question ou une péripétie la ferme d'office : elle n'est pas dans la file
 *   des surcouches, elle cède.
 *
 * Portail, Échap, retour du navigateur, piège et retour du focus : `DialogShell`.
 *
 * @param {object} p
 * @param {boolean} [p.open]
 * @param {object|null} p.feuillet la page, telle qu'une route la sert
 * @param {'tu'|'vous'} [p.adresse] par défaut « tu » sur un compte d'élève, « vous » ailleurs
 * @param {number|null} [p.gameId] partie en cours, si l'écran la connaît
 * @param {number|null} [p.offreGameId] partie où la page peut s'offrir. Donné (même `null`), la
 *   page est complète ; absent, la feuille demande ce qui manque
 * @param {boolean|null} [p.premiereFois] force (ou non) le rouleau ; `null` : la feuille le sait
 * @param {() => void} [p.onOuverte] la page est à l'écran, ficelle dénouée
 * @param {number} [p.palissementPct] sinon `feuillet.effacementPct`
 * @param {import('react').ReactNode} [p.question] carte de question à répondre
 * @param {string} [p.statut] ce que dit la page une fois tenue
 * @param {import('react').ReactNode|((etat: { lue: boolean }) => import('react').ReactNode)}
 *   [p.complement] ce que l'écran ajoute sous le geste
 * @param {() => void} [p.onMarkRead] la page vient d'être lue (une phrase, la question, « J'ai lu »)
 * @param {boolean} [p.pendantTour] sinon, lu dans `GLTourOuvertContext`
 */
export function GLPageFeuille({
  open = true,
  feuillet,
  adresse = null,
  loading = false,
  error = '',
  onClose,
  onMarkRead = null,
  showMarkRead = true,
  onOfferte = null,
  gameId = null,
  offreGameId,
  premiereFois = null,
  onOuverte = null,
  palissementPct,
  question = null,
  statut = '',
  complement = null,
  pendantTour,
  glossaryLinkItems = [],
  onOpenGlossaryTerm,
  themeStyle = null,
}) {
  const titreId = useId();
  const imagesPretes = useGlAssetsReady();
  const images = useMemo(
    () => ({
      '--feuille-papier-img': urlCss(imageDeLaTable('GL_page_feuille_nue')),
      '--feuille-plume-img': urlCss(imageDeLaTable('GL_page_marque_plume')),
    }),
    // Les adresses viennent de l'index de la médiathèque : relues quand il a fini de charger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [imagesPretes],
  );
  const tourLu = useTourOuvert();
  const auth = getGlSession()?.auth || null;
  const adresseLue = adresse || (auth?.userType === 'gl_player' ? 'tu' : 'vous');

  const jeu = useGlOverlayActiveKind();
  const jeuAvant = useRef(jeu);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const arrive = LE_JEU_PASSE.has(jeu) && !LE_JEU_PASSE.has(jeuAvant.current);
    jeuAvant.current = jeu;
    if (open && arrive) onCloseRef.current?.();
  }, [jeu, open]);

  const corpsRef = useRef(null);
  const armeeRef = useRef(false);
  const poserLeFocus = useCallback(() => {
    corpsRef.current?.querySelector('[data-feuille-focus]')?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    armeeRef.current = true;
    poserLeFocus();
    return () => {
      armeeRef.current = false;
    };
  }, [open, poserLeFocus]);

  if (!open) return null;
  return (
    <DialogShell
      onClose={onClose}
      overlayClassName="gl-page-feuille-fond"
      dialogClassName="gl-page-feuille"
      dialogStyle={{ ...themeStyle, ...images }}
      ariaLabelledBy={titreId}
    >
      <div ref={corpsRef} className="gl-page-feuille__corps" data-testid="gl-page-feuille">
        <Contenu
          key={feuillet?.feuilletCode || 'page'}
          feuillet={feuillet}
          t={TEXTES_DE_LA_PAGE[adresseLue]}
          adresse={adresseLue}
          auth={auth}
          personnel={isGlStaffAuth(auth)}
          titreId={titreId}
          loading={loading}
          error={error}
          gameId={gameId}
          offreGameId={offreGameId}
          premiereFois={premiereFois}
          onOuverte={onOuverte}
          palissementPct={palissementPct}
          question={question}
          statut={statut}
          complement={complement}
          showMarkRead={showMarkRead}
          onMarkRead={onMarkRead}
          onOfferte={onOfferte}
          onClose={onClose}
          sortie={(pendantTour ?? tourLu) ? 'Revenir au jeu' : 'Fermer'}
          glossaryLinkItems={glossaryLinkItems}
          onOpenGlossaryTerm={onOpenGlossaryTerm}
          armeeRef={armeeRef}
          poserLeFocus={poserLeFocus}
        />
        {/* Elle se renroule en partant ; sa ficelle dénouée ne revient pas. */}
        <GLDepart
          racine=".gl-page-feuille-fond"
          papier=".gl-page-feuille__papier"
          sans=".gl-page-feuille__depart"
        />
      </div>
    </DialogShell>
  );
}
