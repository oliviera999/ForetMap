import { useCallback, useMemo, useState } from 'react';
import { TutorialReadAcknowledgeButton } from './TutorialReadAcknowledge';
import { DialogShell } from '../shared/components/DialogShell.jsx';
import { IconClose, IconTuto } from '../shared/icons.jsx';
import { useGatingSummary } from '../hooks/useGatingSummary';
import { KIOSK_ACTIVITY_EVENT } from '../shared/kiosk/useKioskIdleReset.js';
import { privacyNoticeHref } from '../shared/privacy/privacyNoticePath.js';
import { grantEmbedConsentForHost, hasEmbedConsentForHost } from '../utils/embedConsent.js';
import { toYoutubeNocookieEmbed } from '../utils/youtubeNocookie.js';
import { tutorialPreviewPayload } from '../utils/tutorialPreviewPayload.js';

/**
 * Vrai si la source de l'aperçu est servie par NOTRE origine (chemin relatif ou URL
 * absolue de même origine). C'est le critère du bac à sable (C5, audit 2026-09) : le
 * contenu de notre origine est assaini côté serveur et affiché SANS `allow-scripts` —
 * la combinaison `allow-same-origin` + `allow-scripts` annulait le sandbox et donnait
 * à une fiche importée l'origine de l'application (jeton en localStorage). Un site
 * externe (`type = 'link'`), lui, garde ses scripts : le navigateur l'isole déjà par
 * son origine propre.
 */
export function isAppOriginPreviewSource(source, appOrigin) {
  const s = String(source || '').trim();
  if (!s) return false;
  try {
    return new URL(s, appOrigin).origin === String(appOrigin || '');
  } catch (_) {
    return false;
  }
}

// Réexport : la fonction vit dans un module sans composant (voir son en-tête).
export { tutorialPreviewPayload };

/**
 * Indique si la modale peut afficher un document (iframe non vide).
 */
export function tutorialPreviewCanEmbed(t) {
  const p = tutorialPreviewPayload(t);
  if (!p) return false;
  const source =
    (p.preview_url && String(p.preview_url).trim()) ||
    (p.source_file_path && String(p.source_file_path).trim()) ||
    (p.type === 'link' ? String(p.source_url || '').trim() : '');
  return !!source;
}

function hostOf(url, appOrigin) {
  try {
    return new URL(url, appOrigin).hostname;
  } catch {
    return '';
  }
}

/**
 * @param {object} props
 * @param {object|null} props.tutorial
 * @param {() => void} props.onClose
 * @param {{ isRead: boolean, onAcknowledged: (id: number) => void, onForceLogout?: () => void }|null} [props.readAcknowledge]
 * @param {'tu'|'vous'} [props.addressing] tutoiement (élèves) ou vouvoiement (visite / personnels)
 */
export function TutorialPreviewModal({
  tutorial,
  onClose,
  readAcknowledge = null,
  addressing = 'tu',
}) {
  const previewTutorialIds = useMemo(() => {
    const n = Number(tutorial?.id);
    return Number.isFinite(n) && n > 0 ? [n] : [];
  }, [tutorial?.id]);
  const { summaries: gatingSummaries } = useGatingSummary('tutorial', previewTutorialIds);

  const rawSource =
    (tutorial?.preview_url && String(tutorial.preview_url).trim()) ||
    tutorial?.source_file_path ||
    (tutorial?.type === 'link' ? String(tutorial.source_url || '').trim() : '') ||
    '';
  const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const appOriginSource = isAppOriginPreviewSource(rawSource, appOrigin);
  const embedSource = appOriginSource ? rawSource : toYoutubeNocookieEmbed(rawSource);
  const thirdPartyHost = appOriginSource ? '' : hostOf(embedSource, appOrigin);

  const [consentTick, setConsentTick] = useState(0);
  // consentTick force la relecture de sessionStorage après « Afficher ici ».
  const consentedThirdParty =
    Boolean(thirdPartyHost) && consentTick >= 0 && hasEmbedConsentForHost(thirdPartyHost);
  const showFacade = Boolean(rawSource) && !appOriginSource && !consentedThirdParty;

  const handleGrant = useCallback(() => {
    if (thirdPartyHost) grantEmbedConsentForHost(thirdPartyHost);
    setConsentTick((n) => n + 1);
  }, [thirdPartyHost]);

  const handleAppOriginFrameLoad = useCallback((event) => {
    const frame = event.currentTarget;
    let doc = null;
    try {
      doc = frame.contentDocument;
    } catch (_) {
      return;
    }
    if (!doc) return;
    // Borne : lire et faire défiler le tutoriel compte comme un geste (`useKioskIdleReset`).
    for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
      doc.addEventListener(
        type,
        () => window.dispatchEvent(new CustomEvent(KIOSK_ACTIVITY_EVENT)),
        { passive: true },
      );
    }
    doc.addEventListener('click', (ev) => {
      const anchor = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
      if (!anchor) return;
      const glossaryCode = anchor.classList.contains('fm-glossary-inline-link')
        ? anchor.getAttribute('data-glossary-code')
        : null;
      if (glossaryCode) {
        ev.preventDefault();
        window.postMessage(
          { type: 'foretmap:glossary', code: glossaryCode },
          window.location.origin,
        );
        return;
      }
      const href = (anchor.getAttribute('href') || '').trim();
      if (!href || href.toLowerCase().startsWith('javascript:')) return;
      const target = (anchor.getAttribute('target') || '').toLowerCase();
      if (target === '_blank' || target === '_top') {
        ev.preventDefault();
        frame.contentWindow.location.href = anchor.href;
      }
    });
  }, []);

  if (!tutorial) return null;
  const canEmbed = !!rawSource;
  const tutoIdNum = Number(tutorial.id);
  const showReadFooter = readAcknowledge && Number.isFinite(tutoIdNum) && tutoIdNum > 0;
  const vous = addressing === 'vous';
  const facadeText = vous
    ? `Ce contenu est hébergé par ${thirdPartyHost}. L’afficher ici permet à ce service de déposer ses propres cookies et de connaître votre adresse IP.`
    : `Ce contenu est hébergé par ${thirdPartyHost}. L’afficher ici permet à ce service de déposer ses propres cookies et de connaître ton adresse IP.`;

  return (
    <DialogShell
      open={!!tutorial}
      onClose={onClose}
      overlayClassName="modal-overlay modal-overlay--tuto-preview"
      dialogClassName="log-modal tuto-preview-modal"
      ariaLabelledBy="tuto-preview-title"
      closeOnOverlay
    >
      <div className="tuto-preview-modal__head">
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Fermer l’aperçu"
        >
          <IconClose size={16} />
        </button>
        <h3 id="tuto-preview-title">
          <IconTuto size={18} /> {tutorial.title}
        </h3>
      </div>
      {canEmbed ? (
        <div className="tuto-preview-modal__body">
          {showFacade ? (
            <div className="tuto-preview-facade" data-testid="tuto-embed-facade">
              <p>{facadeText}</p>
              <div className="tuto-preview-facade__actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ minHeight: 44 }}
                  onClick={handleGrant}
                  data-testid="tuto-embed-show"
                >
                  Afficher ici
                </button>
                <a
                  href={embedSource}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}
                >
                  Ouvrir dans un nouvel onglet
                </a>
              </div>
              <p className="tuto-preview-facade__notice">
                <a href={privacyNoticeHref()} target="_blank" rel="noopener noreferrer">
                  Vos données
                </a>
              </p>
            </div>
          ) : (
            <iframe
              title={`Aperçu : ${tutorial.title}`}
              src={embedSource}
              className="tuto-preview-frame"
              referrerPolicy={appOriginSource ? undefined : 'no-referrer'}
              sandbox={
                appOriginSource
                  ? 'allow-same-origin allow-popups'
                  : 'allow-same-origin allow-scripts allow-popups allow-forms'
              }
              onLoad={appOriginSource ? handleAppOriginFrameLoad : undefined}
            />
          )}
        </div>
      ) : (
        <div className="tuto-preview-modal__body tuto-preview-modal__body--empty">
          <div className="empty" style={{ padding: 18 }}>
            <p>Aperçu non disponible pour ce tutoriel.</p>
          </div>
        </div>
      )}
      {showReadFooter ? (
        <div className="tuto-preview-modal__foot">
          <TutorialReadAcknowledgeButton
            tutorialId={tutoIdNum}
            tutorialTitle={tutorial.title}
            isRead={readAcknowledge.isRead}
            gatingSummary={gatingSummaries.get(String(tutoIdNum)) || null}
            onAcknowledged={readAcknowledge.onAcknowledged}
            onForceLogout={readAcknowledge.onForceLogout}
          />
        </div>
      ) : null}
    </DialogShell>
  );
}
