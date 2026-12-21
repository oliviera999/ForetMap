import '../styles/gl-charte.css';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { lockBodyScroll } from '../../shared/platform/bodyScrollLock.js';
import { createPortal } from 'react-dom';
import { useDialogA11y } from '../../shared/platform/useDialogA11y.js';
import { usePrefersReducedMotion } from '../../shared/hooks/usePrefersReducedMotion.js';
import { apiGL } from '../services/apiGL.js';
import { GLButton } from './ui/GLButton.jsx';
import { GLLearningAcknowledgeButton } from './GLLearningAcknowledgeButton.jsx';
import { GLJournalImportButton } from './GLJournalImportButton.jsx';
import { GLGlossaryInlineText } from './GLGlossaryMarkdown.jsx';
import {
  GLOSSARY_CLOSE_MS,
  GLOSSARY_NIVEAU_LABELS,
  createGlossaryDetailCache,
  glossaryCacheKey,
  glossaryCategoryAccent,
} from '../../shared/glossary/glossaryCardCore.js';

// Mécanique commune aux deux fiches de glossaire (ForetMap et G&L) : noyau partagé du lot 7.
const CLOSE_MS = GLOSSARY_CLOSE_MS;

const CATEGORY_ACCENT = {
  ecologie: '#059669',
  climat: '#0284c7',
  faune: '#d97706',
  flore: '#16a34a',
  biome: '#047857',
  ecosysteme: '#0d9488',
  conservation: '#7c3aed',
  geographie: '#2563eb',
  geologie: '#78716c',
  interaction: '#ea580c',
  methode_svt: '#4f46e5',
};

const NIVEAU_LABELS = GLOSSARY_NIVEAU_LABELS;

const detailCache = createGlossaryDetailCache();

// Défaut stable : un `[]` écrit dans la signature serait un tableau neuf à chaque rendu.
const NO_BIOME_SLUGS = [];

function cacheKey(code, biomeSlugs) {
  return glossaryCacheKey(code, biomeSlugs);
}

function categoryAccent(categorie) {
  return glossaryCategoryAccent(categorie, CATEGORY_ACCENT, '#047c8c');
}

export function GLGlossaryPopover({
  open = false,
  glossaryCode = null,
  biomeSlugs = NO_BIOME_SLUGS,
  onClose,
  onOpenFullGlossary,
  showFullGlossaryLink = true,
  learningProgress,
  glossaryLinkItems = [],
  /**
   * Le mot ouvert comme **piste** depuis l'écran d'équipe (« Tenir à deux », décision I2) : une
   * feuille à lire, puis on revient au jeu. Ni bouton d'accusé, ni import au journal, ni lien
   * vers le glossaire complet, ni terme lié à ouvrir ; un seul bouton, « Revenir au jeu ».
   */
  lectureSeule = false,
}) {
  const titleId = useId();
  // Clé de contenu des biomes : l'effet de chargement en dépend plutôt que de l'identité du
  // tableau, pour qu'un tableau recréé à l'identique ne relance pas la requête.
  const biomeKey = Array.isArray(biomeSlugs) ? biomeSlugs.filter(Boolean).join(',') : '';
  const [activeCode, setActiveCode] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  const requestClose = useCallback(() => {
    if (isClosing) return;
    if (prefersReducedMotion) {
      onClose?.();
      return;
    }
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setIsClosing(false);
      onClose?.();
    }, CLOSE_MS);
  }, [isClosing, onClose, prefersReducedMotion]);

  // Surcouche montée en permanence par l'application : `active` arme l'accessibilité
  // clavier à l'ouverture (`docs/AUDIT_UI_2026-09-16.md` B1).
  const dialogRef = useDialogA11y(
    () => {
      requestClose();
    },
    { active: open },
  );

  useEffect(
    () => () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (open) {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setIsClosing(false);
      setActiveCode(String(glossaryCode || '').trim() || null);
    }
  }, [open, glossaryCode]);

  useEffect(() => {
    if (!open || !activeCode) {
      setDetail(null);
      setError('');
      setLoading(false);
      return undefined;
    }

    const slugs = biomeKey ? biomeKey.split(',') : [];
    const key = cacheKey(activeCode, slugs);
    const cached = detailCache.get(key);
    if (cached) {
      setDetail(cached);
      setError('');
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    setDetail(null);

    const params = biomeKey ? `?biomeSlugs=${encodeURIComponent(biomeKey)}` : '';

    apiGL(`/api/gl/glossary/${encodeURIComponent(activeCode)}${params}`)
      .then((data) => {
        if (cancelled) return;
        detailCache.set(key, data);
        setDetail(data);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message || 'Fiche introuvable');
        setDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, activeCode, biomeKey]);

  useEffect(() => {
    if (!open && !isClosing) return undefined;
    const body = document.body;
    body.classList.add('gl-glossary-popover-open');
    const releaseBodyScroll = lockBodyScroll();
    return () => {
      body.classList.remove('gl-glossary-popover-open');
      releaseBodyScroll();
    };
  }, [open, isClosing]);

  function openRelatedTerm(code) {
    const next = String(code || '').trim();
    if (!next) return;
    setActiveCode(next);
  }

  function openGlossaryTerm(code) {
    const next = String(code || '').trim();
    if (!next) return;
    if (next === activeCode) return;
    openRelatedTerm(next);
  }

  function openFullGlossary() {
    const code = activeCode;
    onClose?.();
    onOpenFullGlossary?.(code);
  }

  if ((!open && !isClosing) || typeof document === 'undefined' || !document.body) {
    return null;
  }

  const term = detail?.term;
  const activeGlossaryCode = String(activeCode || '').trim();
  const isLearned = learningProgress?.isGlossaryLearned?.(activeGlossaryCode) || !!term?.learned;
  const accent = categoryAccent(term?.categorie);
  const overlayClass = ['gl-glossary-popover', isClosing ? 'is-closing' : '']
    .filter(Boolean)
    .join(' ');

  return createPortal(
    <div
      className={overlayClass}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`gl-glossary-popover__panel${prefersReducedMotion ? '' : ' animate-pop'}`}
        role="dialog"
        aria-modal="true"
        // Pendant le chargement, le titre cède la place à un squelette : le dialogue garde un nom
        // par `aria-label` (modèle `GLLoreGlossaryPopover`).
        aria-labelledby={loading && !term ? undefined : titleId}
        aria-label={loading && !term ? 'Glossaire scientifique' : undefined}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        style={{ '--gl-glossary-accent': accent }}
      >
        <div className="gl-glossary-popover__category-strip" aria-hidden="true" />

        <header className="gl-glossary-popover__header">
          {loading && !term ? (
            <div className="gl-glossary-popover__skeleton gl-glossary-popover__skeleton-title" />
          ) : (
            <h3 id={titleId}>{term?.terme || 'Glossaire scientifique'}</h3>
          )}
        </header>

        {error ? (
          <p className="gl-error gl-glossary-popover__error" role="alert">
            {error}
          </p>
        ) : null}

        {loading && !term && !error ? (
          <div className="gl-glossary-popover__body gl-glossary-popover__body--loading">
            <div className="gl-glossary-popover__skeleton" />
            <div className="gl-glossary-popover__skeleton gl-glossary-popover__skeleton--short" />
            <div className="gl-glossary-popover__skeleton" />
          </div>
        ) : null}

        {term && !error ? (
          <div key={activeCode} className="gl-glossary-popover__content fade-in">
            <div className="gl-glossary-popover__badges stagger">
              {term.categorie_label || term.categorie ? (
                <span className="gl-badge gl-glossary-popover__badge-cat">
                  {term.categorie_label || term.categorie}
                </span>
              ) : null}
              {term.niveau ? (
                <span className="gl-badge gl-badge--info">
                  {NIVEAU_LABELS[term.niveau] || term.niveau}
                </span>
              ) : null}
            </div>

            <div className="gl-glossary-popover__body">
              {term.definition_courte ? (
                <p className="gl-glossary-popover__lead">
                  <GLGlossaryInlineText
                    text={term.definition_courte}
                    glossaryItems={glossaryLinkItems}
                    onOpenGlossaryTerm={openGlossaryTerm}
                  />
                </p>
              ) : null}
              {term.definition_complete ? (
                <p className="gl-glossary-popover__text">
                  <GLGlossaryInlineText
                    text={term.definition_complete}
                    glossaryItems={glossaryLinkItems}
                    onOpenGlossaryTerm={openGlossaryTerm}
                  />
                </p>
              ) : null}
              {term.exemple ? (
                <p className="gl-glossary-popover__text">
                  <strong>Exemple :</strong>{' '}
                  <GLGlossaryInlineText
                    text={term.exemple}
                    glossaryItems={glossaryLinkItems}
                    onOpenGlossaryTerm={openGlossaryTerm}
                  />
                </p>
              ) : null}
              {term.etymologie ? (
                <p className="gl-glossary-popover__text">
                  <strong>Étymologie :</strong>{' '}
                  <GLGlossaryInlineText
                    text={term.etymologie}
                    glossaryItems={glossaryLinkItems}
                    onOpenGlossaryTerm={openGlossaryTerm}
                  />
                </p>
              ) : null}
            </div>

            {!lectureSeule &&
            Array.isArray(detail.relatedTerms) &&
            detail.relatedTerms.length > 0 ? (
              <div className="gl-glossary-popover__related">
                <h4>Termes liés</h4>
                <div className="gl-glossary-chips">
                  {detail.relatedTerms.map((t) => (
                    <button
                      key={t.glossary_code}
                      type="button"
                      className={`gl-glossary-chip${activeCode === t.glossary_code ? ' is-active' : ''}`}
                      onClick={() => openRelatedTerm(t.glossary_code)}
                    >
                      {t.terme}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <footer className="gl-glossary-popover__footer">
          <GLButton
            type="button"
            onClick={requestClose}
            data-testid={lectureSeule ? 'gl-piste-revenir' : 'gl-glossary-revenir'}
          >
            Revenir au jeu
          </GLButton>
          {activeGlossaryCode && learningProgress && !lectureSeule ? (
            <GLLearningAcknowledgeButton
              acknowledgePath={`/api/gl/learning/glossary/${encodeURIComponent(activeGlossaryCode)}`}
              resourceType="glossary"
              resourceRef={activeGlossaryCode}
              itemTitle={term?.terme}
              labelAction="J'ai lu"
              labelDone="✓ Lu"
              titleDone="Tu as confirmé avoir appris ce terme"
              confirmIntro={
                <>
                  En validant, tu confirmes avoir compris le terme{' '}
                  <strong>« {term?.terme || activeGlossaryCode} »</strong>.
                </>
              }
              confirmCheckboxLabel="Je confirme avoir lu et compris cette définition."
              isDone={isLearned}
              onAcknowledged={() => learningProgress.markLocal('glossary', activeGlossaryCode)}
            />
          ) : null}
          {activeGlossaryCode && !lectureSeule ? (
            <GLJournalImportButton
              resourceType="glossary"
              resourceRef={activeGlossaryCode}
              title={term?.terme}
              learned={isLearned}
            />
          ) : null}
          {showFullGlossaryLink && !lectureSeule ? (
            <GLButton type="button" variant="ghost" onClick={openFullGlossary}>
              Voir le glossaire scientifique complet
            </GLButton>
          ) : null}
        </footer>
      </div>
    </div>,
    document.body,
  );
}
