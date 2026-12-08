import { useEffect, useRef, useState } from 'react';
import { useBodyScrollLock } from '../../shared/platform/bodyScrollLock.js';
import { useOverlayHistoryBack } from '../../shared/platform/useOverlayHistoryBack.js';
import { createPortal } from 'react-dom';
import { apiGL } from '../services/apiGL.js';
import { GLButton } from './ui/GLButton.jsx';

function formatVitalitySummary(vitality) {
  if (!vitality) return null;
  const parts = [];
  const health = Number(vitality.healthDelta) || 0;
  const power = Number(vitality.powerDelta) || 0;
  // Jeu classique seulement : une partie « Tenir » ne touche jamais aux cœurs (M1).
  if (health !== 0) {
    parts.push(`${health > 0 ? '+' : ''}${health} cœur${Math.abs(health) > 1 ? 's' : ''}`);
  }
  if (power !== 0) {
    parts.push(`${power > 0 ? '+' : ''}${power} gemme${Math.abs(power) > 1 ? 's' : ''}`);
  }
  if (!parts.length) return null;
  const targetLabel = vitality.target === 'players' ? ' (joueurs ciblés)' : ' (équipe entière)';
  return `${parts.join(', ')}${targetLabel}`;
}

/**
 * Lot J (audit du 03/12/2026) — ce que le serveur a compté quand le prof a posé une équipe sur
 * le camp d'une partie « Tenir » (`summary` de `…/events`, `present-arrival`, `apply-effects`).
 * Écran du prof seulement.
 */
export function texteArriveeCamp(summary, nomEquipe = 'L’équipe') {
  if (!summary) return '';
  if (summary.camp && summary.premiereArrivee) {
    return `${nomEquipe} arrive au camp la première : l’Avant-garde est à elle.`;
  }
  if (summary.camp) return `${nomEquipe} arrive au camp.`;
  if (summary.dejaArrivee) {
    return `L’arrivée de ${nomEquipe} était déjà comptée : l’équipe est seulement déplacée.`;
  }
  return `${nomEquipe} n’arrive pas au camp : aucune arrivée n’est comptée.`;
}

/** Lot J : la question posée au prof, et son aide (l'effet d'un oui). */
export const QUESTION_ARRIVEE_CAMP = 'Compter comme arrivée au camp ?';
export const AIDE_ARRIVEE_CAMP =
  'Oui : l’équipe arrive au camp — l’Avant-garde si elle est la première, et « un seul dé » est effacé. La case du camp ne se joue pas. Non : simple correction de position.';

export function GLMarkerEffectPopover({
  open,
  marker,
  gameId,
  teamId = null,
  arrival,
  vitality = null,
  autoMove = null,
  loading,
  error: externalError,
  canApplyEffects = false,
  onClose,
  onApplied,
  themeStyle = null,
  /** Lot J : la présentation attend la réponse du prof à « Compter comme arrivée au camp ? ». */
  questionCamp = false,
  onRepondreCamp = null,
  /** Lot J : « Appliquer les effets (MJ) » peut poser l'équipe au camp (« Tenir », prof). */
  campPossible = false,
}) {
  useOverlayHistoryBack(open, onClose);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useBodyScrollLock(open);
  // Refus de « Appliquer les effets (MJ) » : dit au prof, la fenêtre reste ouverte.
  const [applyError, setApplyError] = useState('');
  // J12 — garde de double clic : un seul envoi à la fois (ref, lue avant tout rendu), bouton
  // désactivé pendant l'envoi.
  const [applying, setApplying] = useState(false);
  const applyingRef = useRef(false);
  // Lot J : question avant « Appliquer », puis ce que le serveur a compté.
  const [questionAvantApplication, setQuestionAvantApplication] = useState(false);
  const [arriveeAppliquee, setArriveeAppliquee] = useState(null);
  useEffect(() => {
    setApplyError('');
    setQuestionAvantApplication(false);
    setArriveeAppliquee(null);
  }, [open, marker?.id, teamId]);

  if (!open) return null;

  const vitalitySummary = formatVitalitySummary(vitality);
  const vitalityApplied = vitality?.applied === true;
  const vitalityAlreadyApplied = vitality?.alreadyApplied === true;
  const showManualApply =
    canApplyEffects &&
    arrival?.resolvedEffect &&
    !vitalityApplied &&
    !vitalityAlreadyApplied &&
    (Number(vitality?.healthDelta) !== 0 || Number(vitality?.powerDelta) !== 0);

  // « Tenir à deux » : un sort ou le vent a posé l'équipe ici, la case ne s'est pas jouée. Le
  // prof (lui seul reçoit `effetPossible`) choisit de l'appliquer ou non.
  const sansEffet = arrival?.sansEffet === true;
  const choixDuProf = sansEffet && canApplyEffects && arrival?.effetPossible !== undefined;

  async function applyEffects(compterArrivee) {
    if (!gameId || !marker?.id || teamId == null) return;
    if (applyingRef.current) return;
    // Lot J : la case peut poser l'équipe au camp — le prof répond d'abord.
    if (campPossible && compterArrivee === undefined) {
      setQuestionAvantApplication(true);
      return;
    }
    applyingRef.current = true;
    setApplying(true);
    try {
      const reponse = await apiGL(
        `/api/gl/games/${gameId}/markers/${marker.id}/apply-effects`,
        'POST',
        {
          teamId: Number(teamId),
          reason: marker.label,
          ...(compterArrivee === true ? { compterArrivee: true } : {}),
        },
      );
      setQuestionAvantApplication(false);
      onApplied?.();
      // Lot J : le prof a choisi de compter l'arrivée — la fenêtre dit ce qui a été compté.
      if (compterArrivee === true && reponse?.summary) {
        setArriveeAppliquee(reponse.summary);
        return;
      }
      onClose?.();
    } catch (err) {
      setApplyError(err?.message || 'La case n’a pas pu être appliquée.');
    } finally {
      applyingRef.current = false;
      setApplying(false);
    }
  }

  const content = (
    <div
      className="fm-modal-overlay gl-marker-effect-overlay"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="fm-modal-panel gl-marker-effect-popover"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gl-marker-effect-title"
        style={themeStyle || undefined}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="gl-marker-effect-popover__header">
          <h2 id="gl-marker-effect-title">{marker?.label || 'Repère'}</h2>
          <button type="button" className="gl-icon-btn" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </header>
        {questionCamp || questionAvantApplication ? (
          <div className="gl-marker-effect-popover__body" data-testid="gl-camp-question">
            {marker?.description ? <p>{marker.description}</p> : null}
            <p>
              <strong>{QUESTION_ARRIVEE_CAMP}</strong>
            </p>
            <p className="gl-hint">{AIDE_ARRIVEE_CAMP}</p>
          </div>
        ) : null}
        {arriveeAppliquee || arrival?.summary ? (
          <p role="status" data-testid="gl-camp-resultat">
            {texteArriveeCamp(arriveeAppliquee || arrival.summary)}
          </p>
        ) : null}
        {loading ? <p className="gl-hint">Chargement…</p> : null}
        {externalError ? (
          <p className="gl-error" role="alert">
            {externalError}
          </p>
        ) : null}
        {!loading && !externalError && arrival ? (
          <div className="gl-marker-effect-popover__body">
            {marker?.description ? <p>{marker.description}</p> : null}
            {arrival.effetMecanique ? (
              <p>
                <strong>Effet :</strong> {arrival.effetMecanique}
              </p>
            ) : null}
            {arrival.effectSummary ? <p>{arrival.effectSummary}</p> : null}
            {sansEffet ? (
              <p className="gl-hint">
                Un sort ou le vent a posé l’équipe ici : la case ne se joue pas.
              </p>
            ) : null}
            {choixDuProf && arrival.effetPossible ? (
              <p>
                <strong>Si vous l’appliquez :</strong> {arrival.effetPossible}
              </p>
            ) : null}
            {vitalitySummary ? (
              <p className="gl-feuillet-popover__mechanics" aria-label="Effets vitalité">
                {vitalityApplied ? (
                  <span className="gl-hint">Appliqué : {vitalitySummary}</span>
                ) : vitalityAlreadyApplied ? (
                  <span className="gl-hint">Effets déjà appliqués pour cette équipe.</span>
                ) : (
                  <span>{vitalitySummary}</span>
                )}
              </p>
            ) : null}
            {arrival.passTurn ? (
              <p className="gl-hint">Cette équipe doit passer son tour.</p>
            ) : null}
            {autoMove?.applied ? (
              <p className="gl-hint">
                Déplacement automatique : {autoMove.steps > 0 ? '+' : ''}
                {autoMove.steps} case(s)
                {autoMove.targetMarkerLabel ? ` → ${autoMove.targetMarkerLabel}` : ''}. Les effets
                de la case d&apos;arrivée ne s&apos;appliquent pas.
              </p>
            ) : arrival.resolvedEffect?.deltaMove ? (
              <p className="gl-hint">
                Déplacement suggéré : {arrival.resolvedEffect.deltaMove > 0 ? '+' : ''}
                {arrival.resolvedEffect.deltaMove} case(s) — activez le déplacement auto dans les
                réglages ou appliquez manuellement sur la carte.
              </p>
            ) : null}
          </div>
        ) : null}
        {applyError ? (
          <p className="gl-error" role="alert">
            {applyError}
          </p>
        ) : null}
        {questionCamp ? (
          <footer className="gl-marker-effect-popover__footer">
            <GLButton type="button" onClick={() => onRepondreCamp?.(true)}>
              Oui, compter l’arrivée
            </GLButton>
            <GLButton type="button" variant="secondary" onClick={() => onRepondreCamp?.(false)}>
              Non, seulement déplacer
            </GLButton>
          </footer>
        ) : questionAvantApplication ? (
          <footer className="gl-marker-effect-popover__footer">
            <GLButton type="button" onClick={() => applyEffects(true)} disabled={applying}>
              Oui, compter l’arrivée
            </GLButton>
            <GLButton
              type="button"
              variant="secondary"
              onClick={() => applyEffects(false)}
              disabled={applying}
            >
              Non, seulement appliquer
            </GLButton>
            <GLButton
              type="button"
              variant="ghost"
              onClick={() => setQuestionAvantApplication(false)}
              disabled={applying}
            >
              Annuler
            </GLButton>
          </footer>
        ) : arriveeAppliquee ? (
          <footer className="gl-marker-effect-popover__footer">
            <GLButton type="button" onClick={onClose}>
              Fermer
            </GLButton>
          </footer>
        ) : (
          <footer className="gl-marker-effect-popover__footer">
            {showManualApply || choixDuProf ? (
              <GLButton type="button" onClick={() => applyEffects()} disabled={applying}>
                Appliquer les effets (MJ)
              </GLButton>
            ) : null}
            <GLButton type="button" variant="secondary" onClick={onClose}>
              {choixDuProf ? 'Ne pas appliquer' : 'Fermer'}
            </GLButton>
          </footer>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
