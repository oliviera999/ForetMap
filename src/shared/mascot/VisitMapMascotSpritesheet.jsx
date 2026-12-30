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
  const sheet = mascotConfig?.spritesheet || null;

  useEffect(() => {
    setImgError(false);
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
        <div
          key={spriteAnimKey}
          className={`visit-map-mascot-spritesheet${sheet.pixelated ? ' visit-map-mascot-spritesheet--pixelated' : ''}`}
          style={{
            width: `${sheet.frameWidth}px`,
            height: `${sheet.frameHeight}px`,
            backgroundImage: `url("${sheet.src}")`,
            backgroundPositionX: `-${spriteStartCol * sheet.frameWidth}px`,
            backgroundPositionY: `-${Math.max(0, Number(stateSpec.row) || 0) * sheet.frameHeight}px`,
            '--visit-sprite-frames': Math.max(1, Number(stateSpec.frames) || 1),
            '--visit-sprite-fps': Math.max(1, Number(stateSpec.fps) || 1),
            '--visit-sprite-frame-width': `${sheet.frameWidth}px`,
            '--visit-sprite-start-x': `${-spriteStartCol * sheet.frameWidth}px`,
          }}
          role="presentation"
          aria-hidden="true"
        />
      ) : null}
      {/* Précharge l'image pour détecter rapidement les assets manquants. */}
      {canRender ? (
        <img
          src={sheet.src}
          alt=""
          aria-hidden="true"
          className="visit-map-mascot-sprite-preload"
          onError={() => setImgError(true)}
        />
      ) : null}
    </div>
  );
}

export default VisitMapMascotSpritesheet;
