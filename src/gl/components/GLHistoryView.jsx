import { Suspense, useEffect, useMemo, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { GLGlossaryMarkdown } from './GLGlossaryMarkdown.jsx';
import { GLChapterScenes } from './GLChapterIllustration.jsx';
import { GLIllustrationFigure, useGlAssetsReady } from './GLFeuilletIllustration.jsx';
import { chapterIllustrations, findRecitSceneByName } from '../assets/index.js';
import { hasStorySceneRefs, splitStoryByScenes } from '../utils/glStorySceneRefs.js';
import { useGlMarkdownWithLegacyMedia } from '../hooks/useGlMarkdownWithLegacyMedia.js';
import { useGLSession } from '../hooks/useGLSession.js';
import { useGlLearningProgress } from '../hooks/useGlLearningProgress.js';
import { GLLearningAcknowledgeButton } from './GLLearningAcknowledgeButton.jsx';
import { GLOngletEnChargement } from './GLSousOnglets.jsx';
import { GLRecitListeADemande } from './glMorceauxADemande.js';
import { GLErreurTexte } from './ui/GLErreurTexte.jsx';

/** Ligne de la tablette d'équipe (ou d'un invité) : la validation se fait depuis un compte. */
export const HISTOIRE_LIGNE_TABLETTE = "Chacune et chacun valide l'histoire depuis son compte.";

/** Dimensions réservées avant chargement (format paysage des scènes de récit). */
const RESERVED_WIDTH = 1536;
const RESERVED_HEIGHT = 1024;

/** Une figure du récit : image entière, légende ; portrait détecté au chargement. */
function GLHistoryFigure({ scene, first }) {
  const [portrait, setPortrait] = useState(false);
  const classes = ['gl-history__figure'];
  if (first) classes.push('gl-history__figure--first');
  if (portrait) classes.push('gl-history__figure--portrait');
  return (
    <GLIllustrationFigure
      src={scene.url}
      alt={scene.caption}
      caption={scene.caption}
      figureClassName={classes.join(' ')}
      imgProps={{
        width: RESERVED_WIDTH,
        height: RESERVED_HEIGHT,
        'data-scene-key': scene.key,
        onLoad: (event) => {
          const { naturalWidth, naturalHeight } = event.currentTarget || {};
          setPortrait(Boolean(naturalWidth && naturalHeight && naturalHeight > naturalWidth));
        },
      }}
    />
  );
}

/**
 * Regroupe les morceaux du récit : deux figures qui se suivent forment une rangée
 * (côte à côte sur un écran large, l'une sous l'autre sinon).
 */
function groupSegments(segments) {
  const groups = [];
  for (const segment of segments) {
    const last = groups[groups.length - 1];
    if (segment.type === 'scene' && last?.type === 'scenes') {
      last.scenes.push(segment);
    } else if (segment.type === 'scene') {
      groups.push({ type: 'scenes', scenes: [segment] });
    } else {
      groups.push(segment);
    }
  }
  return groups;
}

/**
 * « J'ai lu » (`DEC-118`) sous le récit : chaque élève valide depuis son compte (`gl_player`),
 * par une question sur le texte. La tablette d'équipe et un invité lisent une ligne, sans
 * bouton ; le prof ne voit rien ; un chapitre sans plateau (prologue, essais) non plus.
 */
function GLHistoryReading({ plateau }) {
  const { auth, token } = useGLSession();
  const userType = auth?.userType || null;
  const isPlayer = userType === 'gl_player';
  const progress = useGlLearningProgress(isPlayer ? token : null);
  if (plateau == null) return null;
  if (userType === 'gl_guest') {
    return (
      <p className="gl-history__reading-line" data-testid="gl-history-reading-line">
        {HISTOIRE_LIGNE_TABLETTE}
      </p>
    );
  }
  if (!isPlayer) return null;
  const ref = String(plateau);
  return (
    <div className="gl-history__reading" data-testid="gl-history-reading">
      <GLLearningAcknowledgeButton
        acknowledgePath={`/api/gl/learning/chapter-story/${encodeURIComponent(ref)}`}
        resourceType="chapter_story"
        resourceRef={ref}
        itemTitle="l'histoire de ce chapitre"
        labelAction="J'ai lu"
        labelDone="✓ Lu"
        titleDone="Récit lu"
        isDone={progress.isLearned('chapter_story', ref)}
        onAcknowledged={() => progress.markLocal('chapter_story', ref)}
      />
    </div>
  );
}

/** Partie « Tenir à deux » d'un monde en planches, avant son premier tour. */
export const RECIT_PAS_COMMENCE = 'Le récit commence avec le premier tour.';

/**
 * Le récit en planches d'une partie (lot recit-1, `DEC-170`) : `GET /tenir/recit`, relu quand le
 * tour change. `recit` : `null` tant que rien n'est lu, et pour toujours hors de « Tenir à deux ».
 */
function useRecitEnPlanches(gameState) {
  const gameId = gameState?.tenir?.enabled ? gameState?.game?.id : null;
  const etape = `${gameState?.game?.status || ''}:${gameState?.game?.current_round_number ?? ''}`;
  const [lu, setLu] = useState({ gameId: null, recit: null, erreur: '' });
  useEffect(() => {
    if (!gameId) return undefined;
    let annule = false;
    apiGL(`/api/gl/games/${gameId}/tenir/recit`)
      .then((recit) => !annule && setLu({ gameId, recit, erreur: '' }))
      .catch(
        (err) =>
          !annule &&
          // Une relecture qui échoue garde les planches déjà à l'écran.
          setLu((avant) =>
            avant.gameId === gameId && avant.recit
              ? avant
              : { gameId, recit: null, erreur: err?.message || 'Récit indisponible' },
          ),
      );
    return () => {
      annule = true;
    };
  }, [gameId, etape]);
  if (!gameId) return { tenir: false, recit: null, erreur: '' };
  return { tenir: true, ...(lu.gameId === gameId ? lu : { recit: null, erreur: '' }) };
}

/**
 * « Le récit » (onglet « Le carnet »). En « Tenir à deux », dans un monde qui a ses planches : les
 * moments **ouverts**, l'un sous l'autre — un moment fermé n'est ni montré ni annoncé
 * (`DEC-108`) —, sans « J'ai lu ». Partout ailleurs (jeu classique, épilogue, essais) : le récit
 * long du chapitre et ses scènes citées.
 */
export function GLHistoryView({ gameState, glossaryLinkItems = [], onOpenGlossaryTerm }) {
  const { tenir, recit, erreur } = useRecitEnPlanches(gameState);
  if (tenir && !(recit && recit.enPlanches === false)) {
    return (
      <article className="gl-panel gl-history fade-in">
        <h2>Le récit</h2>
        {erreur ? (
          <p role="alert">
            <GLErreurTexte message={erreur} />
          </p>
        ) : !recit ? (
          <GLOngletEnChargement />
        ) : recit.moments?.length ? (
          <Suspense fallback={<GLOngletEnChargement />}>
            <GLRecitListeADemande moments={recit.moments} />
          </Suspense>
        ) : (
          <p>{RECIT_PAS_COMMENCE}</p>
        )}
      </article>
    );
  }
  return (
    <GLHistoryLong
      gameState={gameState}
      glossaryLinkItems={glossaryLinkItems}
      onOpenGlossaryTerm={onOpenGlossaryTerm}
    />
  );
}

/** Le récit long du chapitre (`story_markdown`), ses scènes citées et « J'ai lu ». */
function GLHistoryLong({ gameState, glossaryLinkItems, onOpenGlossaryTerm }) {
  const chapterNumber = gameState?.game?.chapter_plateau_number ?? null;
  const assetsReady = useGlAssetsReady();
  const scenes = useMemo(
    () => (assetsReady && chapterNumber != null ? chapterIllustrations(chapterNumber) : []),
    [assetsReady, chapterNumber],
  );
  // Les références `![légende](scene:<nom>)` (ou `scene:N`, ou `<img src="scene:…">`) coupent
  // le récit : chaque scène devient une vraie figure légendée entre deux morceaux de texte.
  const storyMarkdown = useGlMarkdownWithLegacyMedia(gameState?.game?.story_markdown || '');
  const citesScenes = useMemo(() => hasStorySceneRefs(storyMarkdown), [storyMarkdown]);
  const groups = useMemo(() => {
    const { segments } = splitStoryByScenes(storyMarkdown, scenes, {
      lookupByName: assetsReady ? findRecitSceneByName : null,
    });
    return groupSegments(segments);
  }, [storyMarkdown, scenes, assetsReady]);

  let figureIndex = 0;
  return (
    <article className="gl-panel gl-markdown gl-history fade-in">
      <h2>Le récit</h2>
      {groups.length === 0 ? <p>Histoire non renseignée.</p> : null}
      {groups.map((group, index) => {
        if (group.type === 'text') {
          return (
            <GLGlossaryMarkdown
              key={`t-${index}`}
              markdown={group.markdown}
              glossaryItems={glossaryLinkItems}
              onOpenGlossaryTerm={onOpenGlossaryTerm}
              allowImages
            />
          );
        }
        const figures = group.scenes.map((scene) => {
          const first = figureIndex === 0;
          figureIndex += 1;
          return <GLHistoryFigure key={`${scene.key}-${index}`} scene={scene} first={first} />;
        });
        return figures.length > 1 ? (
          <div key={`f-${index}`} className="gl-history__figures">
            {figures}
          </div>
        ) : (
          figures[0]
        );
      })}
      {citesScenes ? null : (
        <GLHistoryGallery chapterNumber={chapterNumber} assetsReady={assetsReady} />
      )}
      <GLHistoryReading plateau={chapterNumber} />
    </article>
  );
}

/** Galerie de fin, seulement pour un récit qui ne cite aucune scène. */
function GLHistoryGallery({ chapterNumber, assetsReady }) {
  const hasScenes =
    assetsReady && chapterNumber != null && chapterIllustrations(chapterNumber).length > 0;
  if (!hasScenes) return null;
  return (
    <section className="gl-history__gallery" aria-label="Images du chapitre">
      <h3>Images du chapitre</h3>
      <GLChapterScenes
        chapterNumber={chapterNumber}
        alt="Scène du récit"
        className="gl-history__gallery-grid"
        figureClassName="gl-history__figure gl-history__figure--gallery"
      />
    </section>
  );
}
