import { useEffect, useMemo, useState } from 'react';
import { VISIT_MASCOT_STATE } from './visitMascotState.js';
import { VISIT_MASCOT_MISSING_SHEETS } from './visitMascotCatalog.js';

function resolveStateSpec(spritesheetConfig = null, mascotState = VISIT_MASCOT_STATE.IDLE) {
  const spec = spritesheetConfig?.stateFrames?.[mascotState];
  if (spec) return spec;
  const aliasKey = spritesheetConfig?.stateAliases?.[mascotState];
  if (aliasKey && spritesheetConfig?.stateFrames?.[aliasKey]) {
    return spritesheetConfig.stateFrames[aliasKey];
  }
  return spritesheetConfig?.stateFrames?.[VISIT_MASCOT_STATE.IDLE] || { row: 0, frames: 1, fps: 1 };
}

function VisitMapMascotSpritesheet({
  mascotState = VISIT_MASCOT_STATE.IDLE,
  mascotConfig = null,
  fallback,
  mascotId = '',
}) {
  const [imgError, setImgError] = useState(false);
  /** Taille de la planche entière, connue une fois l'image reçue : Safari ne la devine pas dans un SVG. */
  const [planche, setPlanche] = useState(null);
  const sheet = mascotConfig?.spritesheet || null;

  useEffect(() => {
    setImgError(false);
    setPlanche(null);
  }, [mascotId, sheet?.src]);
  const stateSpec = useMemo(() => resolveStateSpec(sheet, mascotState), [sheet, mascotState]);
  const canRender =
    !imgError &&
    !!sheet?.src &&
    !VISIT_MASCOT_MISSING_SHEETS.includes(sheet.src) &&
    Number(sheet?.frameWidth) > 0 &&
    Number(sheet?.frameHeight) > 0;
  const fallbackSilhouette = mascotConfig?.fallbackSilhouette || 'gnome';
  const spriteStartCol = Math.max(0, Number(stateSpec?.col) || 0);
  const spriteAnimKey = useMemo(
    () =>
      [
        mascotId,
        mascotState,
        spriteStartCol,
        stateSpec?.row ?? 0,
        stateSpec?.frames ?? 1,
        stateSpec?.fps ?? 1,
      ].join('|'),
    [mascotId, mascotState, spriteStartCol, stateSpec?.row, stateSpec?.frames, stateSpec?.fps],
  );

  return (
    <div
      className="visit-map-mascot-spritesheet-shell"
      data-renderer={canRender ? 'spritesheet' : 'fallback-static'}
      data-mascot-state={mascotState}
      data-spritesheet-status={canRender ? 'ready' : 'fallback'}
      data-mascot-id={mascotId}
      data-mascot-shape={fallbackSilhouette}
      aria-hidden="true"
    >
      <div className="visit-map-mascot-static" aria-hidden="true">
        {fallback}
      </div>
      {canRender ? (
        // Un `viewBox` d'une seule image : la planche se réduit avec elle, et ses autres rangées
        // restent hors du cadre quelle que soit la taille du pion.
        <svg
          key={spriteAnimKey}
          viewBox={`0 0 ${sheet.frameWidth} ${sheet.frameHeight}`}
          className={`visit-map-mascot-spritesheet${sheet.pixelated ? ' visit-map-mascot-spritesheet--pixelated' : ''}`}
          style={{
            width: `${sheet.frameWidth}px`,
            height: `${sheet.frameHeight}px`,
            '--visit-sprite-frames': Math.max(1, Number(stateSpec.frames) || 1),
            '--visit-sprite-fps': Math.max(1, Number(stateSpec.fps) || 1),
            '--visit-sprite-frame-width': `${sheet.frameWidth}px`,
            '--visit-sprite-start-x': `${-spriteStartCol * sheet.frameWidth}px`,
          }}
          aria-hidden="true"
        >
          {planche ? (
            <image
              href={sheet.src}
              y={-Math.max(0, Number(stateSpec.row) || 0) * sheet.frameHeight}
              width={planche.largeur}
              height={planche.hauteur}
            />
          ) : null}
        </svg>
      ) : null}
      {/* Précharge l'image pour détecter rapidement les assets manquants. */}
      {canRender ? (
        <img
          src={sheet.src}
          alt=""
          aria-hidden="true"
          className="visit-map-mascot-sprite-preload"
          onLoad={(event) =>
            setPlanche({
              largeur: event.currentTarget.naturalWidth,
              hauteur: event.currentTarget.naturalHeight,
            })
          }
          onError={() => setImgError(true)}
        />
      ) : null}
    </div>
  );
}

export default VisitMapMascotSpritesheet;
