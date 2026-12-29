import { useEffect, useMemo, useRef, useState } from 'react';
import { withAppBase } from '../appBase.js';

/**
 * Images servies derrière une route authentifiée (un `<img src="/api/…">` n'envoie pas le jeton
 * Bearer, d'où un 401) : téléchargées avec le jeton, affichées par une URL `blob:`.
 *
 * Commun à ForêtMap et G&L. Chaque produit crée son instance avec **son** lecteur de jeton et ses
 * adresses protégées (`src/services/authedImageCache.js`, `src/gl/services/glJournalImages.js`) :
 * les caches et les jetons ne se croisent pas.
 *
 * Cache : une entrée par couple jeton × URL, partagée entre composants :
 * - compteur de références : l'URL blob n'est révoquée qu'une fois le dernier utilisateur
 *   parti, après un court délai (liste → détail sans re-téléchargement) ;
 * - annulation (`AbortController`) si plus personne n'attend l'image ;
 * - au plus `MAX_CONCURRENT` téléchargements simultanés.
 */
const MAX_CONCURRENT = 4;
const RELEASE_DELAY_MS = 30_000;

function revoke(objectUrl) {
  if (objectUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(objectUrl);
}

function resolveAuthedImageUrl(src) {
  const s = String(src || '');
  return s.startsWith('http') || s.startsWith('blob:') || s.startsWith('data:')
    ? s
    : withAppBase(s);
}

function applySources(html, resolved) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const img of doc.querySelectorAll('img[data-authed-src]')) {
    const src = img.getAttribute('data-authed-src');
    const url = resolved.get(src);
    if (url) {
      img.setAttribute('src', url);
      img.removeAttribute('data-authed-src');
    } else if (url === null) {
      img.remove();
    }
  }
  return doc.body.innerHTML;
}

/**
 * @param {object} options
 * @param {() => string|null} options.getToken jeton de session du produit
 * @param {(src: string) => boolean} options.isProtectedSrc adresse à charger avec le jeton dans un
 *   fragment HTML
 */
export function createAuthedImages({ getToken, isProtectedSrc }) {
  /** @type {Map<string, { refs: number, promise: Promise<string>, url: string, controller: AbortController, timer: ReturnType<typeof setTimeout> | null, objectUrl: string }>} */
  const entries = new Map();
  const queue = [];
  let active = 0;

  function pump() {
    while (active < MAX_CONCURRENT && queue.length > 0) {
      const job = queue.shift();
      if (job.controller.signal.aborted) {
        job.reject(new DOMException('Aborted', 'AbortError'));
        continue;
      }
      active += 1;
      job
        .run()
        .then(job.resolve, job.reject)
        .finally(() => {
          active -= 1;
          pump();
        });
    }
  }

  function schedule(controller, run) {
    return new Promise((resolve, reject) => {
      queue.push({ controller, run, resolve, reject });
      pump();
    });
  }

  /**
   * @param {string} src
   * @returns {{ key: string, promise: Promise<string> }}
   */
  function acquire(src) {
    const token = getToken() || '';
    const url = resolveAuthedImageUrl(src);
    const key = `${token}\u0000${url}`;
    const existing = entries.get(key);
    if (existing) {
      existing.refs += 1;
      if (existing.timer) {
        clearTimeout(existing.timer);
        existing.timer = null;
      }
      return { key, promise: existing.promise };
    }
    const controller = new AbortController();
    const entry = { refs: 1, url, controller, timer: null, objectUrl: '', promise: null };
    entry.promise = schedule(controller, async () => {
      const headers = new Headers();
      if (token) headers.set('Authorization', `Bearer ${token}`);
      const res = await fetch(url, { headers, signal: controller.signal });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      entry.objectUrl = URL.createObjectURL(blob);
      return entry.objectUrl;
    });
    // Un échec ne doit pas rester en cache : la prochaine demande retentera.
    entry.promise.catch(() => {
      if (entries.get(key) === entry) entries.delete(key);
    });
    entries.set(key, entry);
    return { key, promise: entry.promise };
  }

  /** @param {string} key */
  function release(key) {
    const entry = entries.get(key);
    if (!entry) return;
    entry.refs -= 1;
    if (entry.refs > 0) return;
    const drop = () => {
      if (entries.get(key) !== entry || entry.refs > 0) return;
      entries.delete(key);
      entry.controller.abort();
      revoke(entry.objectUrl);
    };
    if (!entry.objectUrl) {
      drop();
      return;
    }
    entry.timer = setTimeout(drop, RELEASE_DELAY_MS);
  }

  /** Tests uniquement : vide le cache sans attendre les délais. */
  function resetForTests() {
    for (const entry of entries.values()) {
      if (entry.timer) clearTimeout(entry.timer);
      entry.controller.abort();
      revoke(entry.objectUrl);
    }
    entries.clear();
    queue.length = 0;
    active = 0;
  }

  function sizeForTests() {
    return entries.size;
  }

  /**
   * Image protégée. Avec `loading="lazy"`, le téléchargement n'est lancé qu'à l'approche de la
   * zone visible. Pendant le chargement et en cas d'échec, un emplacement de même classe garde la
   * place de l'image.
   */
  function AuthedImage({ src, alt = '', loading, className = '', style, ...imgProps }) {
    const [state, setState] = useState({ src: '', url: '', failed: false });
    const [visible, setVisible] = useState(loading !== 'lazy');
    const placeholderRef = useRef(null);

    useEffect(() => {
      if (visible) return undefined;
      const node = placeholderRef.current;
      if (!node || typeof IntersectionObserver === 'undefined') {
        setVisible(true);
        return undefined;
      }
      const observer = new IntersectionObserver(
        (items) => {
          if (items.some((item) => item.isIntersecting)) {
            setVisible(true);
            observer.disconnect();
          }
        },
        { rootMargin: '200px' },
      );
      observer.observe(node);
      return () => observer.disconnect();
    }, [visible]);

    useEffect(() => {
      if (!src || !visible) return undefined;
      let cancelled = false;
      const { key, promise } = acquire(src);
      promise.then(
        (url) => {
          if (!cancelled) setState({ src, url, failed: false });
        },
        () => {
          if (!cancelled) setState({ src, url: '', failed: true });
        },
      );
      return () => {
        cancelled = true;
        release(key);
      };
    }, [src, visible]);

    const ready = state.src === src && state.url;
    if (!src) return null;
    if (!ready) {
      const failed = state.src === src && state.failed;
      return (
        <span
          ref={placeholderRef}
          className={`authed-image-placeholder${failed ? ' is-failed' : ''} ${className}`.trim()}
          style={style}
          role={alt ? 'img' : undefined}
          aria-label={alt ? (failed ? `${alt} (image indisponible)` : alt) : undefined}
          aria-hidden={alt ? undefined : 'true'}
          data-testid="authed-image-placeholder"
        >
          {failed ? <span aria-hidden="true">🖼️</span> : null}
        </span>
      );
    }
    return (
      <img
        src={state.url}
        alt={alt}
        decoding="async"
        className={className || undefined}
        style={style}
        {...imgProps}
      />
    );
  }

  /**
   * Sépare le HTML en une version « sans source protégée » (affichable tout de suite, sans
   * requête vouée au 401) et la liste des adresses à charger avec le jeton.
   */
  function stripProtectedSources(source) {
    if (!source || typeof DOMParser === 'undefined') return { html: source, srcs: [] };
    const doc = new DOMParser().parseFromString(source, 'text/html');
    const srcs = [];
    for (const img of doc.querySelectorAll('img[src]')) {
      const src = img.getAttribute('src') || '';
      if (!isProtectedSrc(src)) continue;
      img.setAttribute('data-authed-src', src);
      img.removeAttribute('src');
      if (!srcs.includes(src)) srcs.push(src);
    }
    return { html: srcs.length ? doc.body.innerHTML : source, srcs };
  }

  /**
   * Réécrit les `<img>` d'un fragment HTML servi derrière JWT (carnet, observations).
   * Les images passent par le cache partagé : retaper le texte d'un article ne
   * re-télécharge pas ses illustrations.
   */
  function useAuthedHtmlImages(html) {
    const stripped = useMemo(() => stripProtectedSources(html || ''), [html]);
    const [resolved, setResolved] = useState(() => new Map());
    const srcsKey = stripped.srcs.join('\n');

    useEffect(() => {
      const srcs = srcsKey ? srcsKey.split('\n') : [];
      if (srcs.length === 0) return undefined;
      let cancelled = false;
      const keys = srcs.map((src) => {
        const { key, promise } = acquire(src);
        promise.then(
          (url) => {
            if (!cancelled) setResolved((prev) => new Map(prev).set(src, url));
          },
          () => {
            if (!cancelled) setResolved((prev) => new Map(prev).set(src, null));
          },
        );
        return key;
      });
      return () => {
        cancelled = true;
        for (const key of keys) release(key);
      };
    }, [srcsKey]);

    return useMemo(() => {
      if (stripped.srcs.length === 0) return stripped.html;
      return applySources(stripped.html, resolved);
    }, [stripped, resolved]);
  }

  return { AuthedImage, useAuthedHtmlImages, resetForTests, sizeForTests };
}
