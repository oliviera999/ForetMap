import '../styles/gl-charte.css';
import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBodyScrollLock } from '../../shared/platform/bodyScrollLock.js';
import { useDialogA11y } from '../../shared/platform/useDialogA11y.js';
import { libelleCategorieLexique } from '../constants/lexiqueVoyage.js';
import { apiGL } from '../services/apiGL.js';
import { GLButton } from './ui/GLButton.jsx';
import { GLDepart } from './GLDepart.jsx';
import { GLLearnAndImport } from './GLLearnAndImport.jsx';

const CATEGORY_ACCENT = {
  cosmologie: '#6d28d9',
  menace: '#b91c1c',
  peuple: '#047857',
  personnage: '#2563eb',
  creature: '#d97706',
  objet: '#78716c',
  lieu: '#0d9488',
  rituel: '#7c3aed',
  concept: '#4f46e5',
  epoque: '#57534e',
};

export function GLLoreGlossaryPopover({
  open = false,
  loreCode = null,
  onClose,
  onOpenFullGlossary,
  // Notes d'auteur (« Rôle récit », « Correspondance réelle ») : au prof seulement (QV5).
  isStaff = false,
}) {
  const titleId = useId();
  const [term, setTerm] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Accessibilité clavier : focus initial dans le popover, piège de focus (Tab/Shift+Tab),
  // fermeture sur Échap et retour du focus à l'élément déclencheur à la fermeture.
  // Surcouche montée en permanence par l'application : `active` arme l'accessibilité
  // clavier à l'ouverture (`docs/AUDIT_UI_2026-09-16.md` B1).
  const dialogRef = useDialogA11y(
    () => {
      onClose?.();
    },
    { active: open },
  );
  // Comme les autres fiches : la page ne défile pas derrière le lexique (B17).
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open || !loreCode) {
      setTerm(null);
      setRelated([]);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const data = await apiGL(`/api/gl/lore/glossary/${encodeURIComponent(loreCode)}`);
        if (cancelled) return;
        setTerm(data?.term || null);
        setRelated(Array.isArray(data?.relatedTerms) ? data.relatedTerms : []);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Terme introuvable');
          setTerm(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, loreCode]);

  if (!open) return null;

  const accent = CATEGORY_ACCENT[String(term?.categorie || '').toLowerCase()] || '#047c8c';

  return createPortal(
    <div
      className="gl-lore-glossary-popover-overlay"
      role="presentation"
      onClick={() => onClose?.()}
    >
      <div
        ref={dialogRef}
        className="gl-lore-glossary-popover"
        role="dialog"
        aria-modal="true"
        aria-labelledby={term?.terme ? titleId : undefined}
        aria-label={term?.terme ? undefined : 'Le lexique du voyage'}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        style={{ '--gl-lore-accent': accent }}
      >
        <header>
          <p className="gl-lore-glossary-popover__cat">{libelleCategorieLexique(term)}</p>
          <h3 id={titleId}>{term?.terme || '…'}</h3>
        </header>
        {loading ? <p className="gl-hint">Chargement…</p> : null}
        {error ? <p className="gl-error">{error}</p> : null}
        {term ? (
          <div className="gl-lore-glossary-popover__body">
            {term.definition_courte ? (
              <p className="gl-lore-glossary-popover__short">{term.definition_courte}</p>
            ) : null}
            {term.definition_complete ? <p>{term.definition_complete}</p> : null}
            {isStaff && term.role_recit ? (
              <p>
                <strong>Rôle récit :</strong> {term.role_recit}
              </p>
            ) : null}
            {isStaff && term.correspondance_reelle ? (
              <p>
                <strong>Correspondance réelle :</strong> {term.correspondance_reelle}
              </p>
            ) : null}
            {related.length ? (
              <ul className="gl-lore-glossary-popover__related">
                {related.map((r) => (
                  <li key={r.lore_code}>{r.terme}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {term && loreCode ? (
          <GLLearnAndImport
            resourceType="lore_glossary"
            resourceRef={loreCode}
            title={term.terme || loreCode}
            acknowledgeLabel="J'ai lu"
            learnedLabel="✓ Lu"
          />
        ) : null}
        <footer>
          {onOpenFullGlossary ? (
            <GLButton
              type="button"
              variant="ghost"
              onClick={() => {
                onOpenFullGlossary?.();
                onClose?.();
              }}
            >
              Ouvrir le lexique
            </GLButton>
          ) : null}
          <GLButton type="button" onClick={() => onClose?.()}>
            Revenir au jeu
          </GLButton>
        </footer>
        <GLDepart racine=".gl-lore-glossary-popover-overlay" />
      </div>
    </div>,
    document.body,
  );
}
