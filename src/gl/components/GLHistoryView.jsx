import { useMemo, useState } from 'react';
import { GLGlossaryMarkdown } from './GLGlossaryMarkdown.jsx';
import { GLChapterScenes } from './GLChapterIllustration.jsx';
import { GLIllustrationFigure, useGlAssetsReady } from './GLFeuilletIllustration.jsx';
import { chapterIllustrations, findRecitSceneByName } from '../assets/index.js';
import { hasStorySceneRefs, splitStoryByScenes } from '../utils/glStorySceneRefs.js';
import { useGlMarkdownWithLegacyMedia } from '../hooks/useGlMarkdownWithLegacyMedia.js';
import { useGLSession } from '../hooks/useGLSession.js';
import { useGlLearningProgress } from '../hooks/useGlLearningProgress.js';
import { GLLearningAcknowledgeButton } from './GLLearningAcknowledgeButton.jsx';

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
 * « Marquer comme lu » sous l'Histoire : chaque élève valide depuis son compte (`gl_player`),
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
        labelAction="Marquer comme lu"
        labelDone="Histoire lue ✓"
        titleDone="Histoire lue"
        isDone={progress.isLearned('chapter_story', ref)}
        onAcknowledged={() => progress.markLocal('chapter_story', ref)}
      />
    </div>
  );
}

export function GLHistoryView({ gameState, glossaryLinkItems = [], onOpenGlossaryTerm }) {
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
