import { useEffect, useState } from 'react';
import { apiGL, getGlSession } from '../services/apiGL.js';

/** Textes des traces de passage (décision du 24/11/2026 à 13 h 53), mot pour mot. */
const TEXTES = {
  feuillet: {
    un: "Quelqu'un de la caravane a déjà lu cette page.",
    plusieurs: (n) => `${n} de la caravane ont déjà lu cette page.`,
  },
  species: {
    un: "Quelqu'un de la caravane a déjà étudié cette espèce.",
    plusieurs: (n) => `${n} de la caravane ont déjà étudié cette espèce.`,
  },
};

/** Texte d'une trace : `null` à 0 (rien ne s'affiche). */
export function traceText(type, count) {
  const textes = TEXTES[type];
  const n = Number(count);
  if (!textes || !Number.isFinite(n) || n < 1) return null;
  return n === 1 ? textes.un : textes.plusieurs(Math.trunc(n));
}

/**
 * Trace de passage : combien de membres de la caravane (la classe) sont déjà passés par cette
 * fiche d'espèce ou cette page du carnet. Jamais un prénom ni un score ; rien sur la tablette
 * d'équipe, la vitrine ni la projection : l'appel ne part que du compte d'un élève. À 0, rien
 * n'est rendu (pas de place réservée).
 *
 * @param {'species'|'feuillet'} type
 * @param {string} reference code de l'espèce ou de la page
 */
export function GLTracePassage({ type, reference }) {
  const [count, setCount] = useState(0);
  const ref = reference == null ? '' : String(reference);
  const isStudentAccount = getGlSession()?.auth?.userType === 'gl_player';

  useEffect(() => {
    setCount(0);
    if (!isStudentAccount || !TEXTES[type] || !ref) return undefined;
    let cancelled = false;
    Promise.resolve()
      .then(() => apiGL(`/api/gl/learning/traces/${type}/${encodeURIComponent(ref)}`))
      .then((res) => {
        if (!cancelled) setCount(Number(res?.count) || 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isStudentAccount, type, ref]);

  const text = isStudentAccount ? traceText(type, count) : null;
  if (!text) return null;
  return (
    <p className="gl-hint gl-trace-passage" data-testid="gl-trace-passage">
      {text}
    </p>
  );
}
