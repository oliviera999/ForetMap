import { useEffect, useState } from 'react';
import { resolveMarkerAppearance } from '../utils/glMarkerAppearance.js';
import { useResolveGlMarkerIconDisplayUrl } from '../hooks/useResolveGlMarkerIconDisplayUrl.js';
import { markerTonaliteCore } from '../../shared/glTenirCaseEffetCore.js';
import { isDefiMarker } from '../../shared/glMarkerEventConfigCore.js';
import { sorteDeCase } from '../utils/glTenirMoment.js';
import { GLSymboleGrave } from './tenir/glSymbolesGraves.jsx';

/** Sorte d'un repère du plateau : la tonalité (`trame`, `souffle`), puis le défi, puis le type. */
export function sorteDuRepere(marker) {
  return sorteDeCase({
    tonalite: markerTonaliteCore(marker),
    eventType: marker?.event_type ?? marker?.eventType ?? null,
    defi: isDefiMarker(marker),
  });
}

function markerValue(marker, key) {
  const raw = Number(marker?.[key]);
  if (!Number.isFinite(raw)) return 50;
  return Math.max(0, Math.min(100, raw));
}

function MarkerVisual({ appearance, label, resolveIconUrl }) {
  const [iconFailed, setIconFailed] = useState(false);
  const resolvedIconUrl =
    appearance.displayMode === 'icon' && appearance.iconUrl
      ? resolveIconUrl(appearance.iconUrl)
      : null;

  useEffect(() => {
    setIconFailed(false);
  }, [appearance.iconUrl, resolvedIconUrl]);

  if (appearance.displayMode === 'emoji' && appearance.emoji) {
    return (
      <span className="gl-board-marker__emoji" aria-hidden>
        {appearance.emoji}
      </span>
    );
  }

  if (appearance.displayMode === 'icon' && resolvedIconUrl && !iconFailed) {
    return (
      <img
        className="gl-board-marker__icon"
        src={resolvedIconUrl}
        alt=""
        aria-hidden
        onError={() => setIconFailed(true)}
      />
    );
  }

  return <span className="gl-board-marker__label">{label}</span>;
}

export function GLBoardMarkers({
  markers,
  selectedMarkerId = null,
  markerPathNumbers = null,
  onMarkerClick,
  onMarkerPointerDown,
  className = 'gl-board-marker',
  statique = false,
  /**
   * Table de jeu en « Tenir » (lot ecrans-9) : chaque case porte le trait de sa sorte, posé sur
   * la pierre peinte (rien sur le départ, une étape, l'Histoire ni le camp), plus d'emoji. Faux
   * ailleurs (jeu classique, éditeur, interrupteur coupé) : rien ne change.
   */
  graves = false,
  /** Le plus grand diamètre de chaque case, en px (`diametresMaxDesCases`), ou `null`. */
  diametresMax = null,
}) {
  const resolveIconUrl = useResolveGlMarkerIconDisplayUrl();
  if (!Array.isArray(markers) || markers.length === 0) return null;
  return markers.map((marker) => {
    const appearance = resolveMarkerAppearance(marker);
    const isSelected = selectedMarkerId != null && Number(selectedMarkerId) === Number(marker.id);
    const pathNumber =
      markerPathNumbers instanceof Map ? markerPathNumbers.get(Number(marker.id)) : null;
    const sorte = graves ? sorteDuRepere(marker) : null;
    const classes = [
      className,
      graves ? `${className}--grave` : `gl-board-marker--${appearance.displayMode}`,
    ];
    if (isSelected) classes.push('is-selected');
    const diametreMax = diametresMax?.get(Number(marker.id));
    if (diametreMax > 0) classes.push('gl-board-marker--bornee');
    // Le symbole gravé dit la sorte de la case : son mot (« Question », « Trame »…) reste dans
    // le nom du repère et son infobulle, ajouté quand le libellé ne le porte pas déjà.
    const nomDuRepere =
      sorte && !appearance.ariaLabel.toLowerCase().includes(sorte.mot.toLowerCase())
        ? `${appearance.ariaLabel} (${sorte.mot})`
        : appearance.ariaLabel;
    const ariaLabel =
      pathNumber != null
        ? `Repère ${pathNumber}${nomDuRepere ? ` · ${nomDuRepere}` : ''}`
        : nomDuRepere;
    // Projection (`statique`) : la case se lit, elle ne se touche pas — une image nommée, pas
    // un bouton (ni clic, ni focus clavier).
    const Case = statique ? 'span' : 'button';
    if (statique) classes.push(`${className}--statique`);
    return (
      <Case
        key={marker.id}
        type={statique ? undefined : 'button'}
        role={statique ? 'img' : undefined}
        className={classes.join(' ')}
        style={{
          left: `${markerValue(marker, 'x_pct')}%`,
          top: `${markerValue(marker, 'y_pct')}%`,
          ...(diametreMax > 0 ? { '--gl-case-max': `${diametreMax.toFixed(1)}px` } : {}),
        }}
        title={ariaLabel}
        aria-label={ariaLabel}
        data-marker-id={marker.id}
        data-path-number={pathNumber != null ? pathNumber : undefined}
        onClick={
          statique
            ? undefined
            : (event) => {
                event.stopPropagation();
                onMarkerClick?.(marker);
              }
        }
        onPointerDown={statique ? undefined : (event) => onMarkerPointerDown?.(event, marker)}
      >
        {pathNumber != null ? (
          <span className="gl-board-marker__path-number" aria-hidden>
            {pathNumber}
          </span>
        ) : null}
        {sorte ? (
          <GLSymboleGrave symbole={sorte.symbole} surLePlateau />
        ) : (
          <MarkerVisual
            appearance={appearance}
            label={marker.label}
            resolveIconUrl={resolveIconUrl}
          />
        )}
      </Case>
    );
  });
}
