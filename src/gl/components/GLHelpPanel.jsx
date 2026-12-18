import { useEffect, useState } from 'react';

import { GLOluMedaillonPeint } from './GLOluMedaillonPeint.jsx';
import { GLButton } from './ui/GLButton.jsx';
import { renderGlHelpBody } from './glHelpBody.jsx';

const STORAGE_PREFIX = 'gl_help_seen:';

function readSeen(key) {
  try {
    return localStorage.getItem(`${STORAGE_PREFIX}${key}`) === '1';
  } catch (_) {
    return false;
  }
}

function writeSeen(key) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, '1');
  } catch (_) {
    // noop
  }
}

/**
 * Affiche un encadré d'aide contextuelle GL avec mémorisation par clé.
 *
 * L'en-tête porte le médaillon peint d'Olu (`GL_olu_portrait`, lot coherence-1 ; repli : le
 * portrait `face` du narrateur) — décoratif (`aria-hidden`), donc
 * jamais porteur d'information, et éteint par le seul interrupteur global partagé avec
 * ForetMap (`docs/MASCOT_NARRATEUR_OLU.md` §8.2 et §9.4).
 */
export function GLHelpPanel({ helpKey, title, body, defaultOpen = true }) {
  const [seen, setSeen] = useState(true);
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => {
    setSeen(readSeen(helpKey));
  }, [helpKey]);

  if (!helpKey || !String(body || '').trim()) return null;
  return (
    <aside className={`gl-help-panel ${seen ? 'is-seen' : 'is-pulse'}`}>
      <header>
        <strong className="gl-help-panel__title">
          <GLOluMedaillonPeint className="gl-help-panel__portrait" />
          <span>{title || 'Aide'}</span>
        </strong>
        <GLButton
          variant="secondary"
          size="sm"
          onClick={() => {
            setOpen((v) => !v);
            if (!seen) {
              writeSeen(helpKey);
              setSeen(true);
            }
          }}
        >
          {open ? 'Masquer' : 'Voir l’aide'}
        </GLButton>
      </header>
      {open ? <div className="gl-help-panel-body">{renderGlHelpBody(body)}</div> : null}
    </aside>
  );
}
