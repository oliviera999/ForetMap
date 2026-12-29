import { useCallback, useEffect, useId, useState } from 'react';
import '../styles/gl-seuil.css';
import { apiGL, getGlSession } from '../services/apiGL.js';
import { GLButton } from './ui/GLButton.jsx';
import { useIconePeinte } from './GLIconePeinte.jsx';

/**
 * L'album d'Olu (`DEC-198`, `DEC-199`) : une page arrive au camp de chaque monde, la classe la
 * regarde et répond à Olu. Tout vient de `GET /api/gl/olu/album`, qui ne sert que les pages
 * ouvertes ; répondre à Olu n'enregistre rien.
 *
 * - `useAlbumOlu` lit la route (compte d'un élève : sa classe ; prof : `gameId`) ;
 * - `GLAlbumOlu` est la ligne repliée de « Mon sac », sous les marges du copiste, à la veillée
 *   seulement ;
 * - `GLAlbumOluPages` est le bloc lui-même, repris en « grand texte » par la console du prof
 *   (`mj/GLAlbumOluProf.jsx`).
 */

const PAGES_VUES_KEY = 'gl_olu_album_pages_vues';

function cleDesPagesVues() {
  const id = getGlSession()?.auth?.userId;
  return id == null ? PAGES_VUES_KEY : `${PAGES_VUES_KEY}:${id}`;
}

function lirePagesVues() {
  try {
    return String(localStorage.getItem(cleDesPagesVues()) || '').split(',');
  } catch (_) {
    return [];
  }
}

function ecrirePagesVues(numeros) {
  try {
    localStorage.setItem(cleDesPagesVues(), numeros.join(','));
  } catch (_) {
    // noop : sans mémoire locale, la ligne se déplie encore à la prochaine visite.
  }
}

/**
 * Lit l'album. Pour un élève, un échec se tait : la ligne reste cachée (`failed` et `error`
 * servent à l'écran du prof).
 * @param {{ gameId?: number|null, actif?: boolean }} [options]
 */
export function useAlbumOlu({ gameId = null, actif = true } = {}) {
  const [album, setAlbum] = useState(null);
  const [loading, setLoading] = useState(actif);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    if (!actif) {
      setAlbum(null);
      setLoading(false);
      return null;
    }
    setLoading(true);
    setError('');
    setFailed(false);
    try {
      const suffixe = gameId ? `?gameId=${encodeURIComponent(gameId)}` : '';
      const payload = await apiGL(`/api/gl/olu/album${suffixe}`);
      setAlbum(payload || null);
      return payload || null;
    } catch (err) {
      setAlbum(null);
      setFailed(true);
      setError(String(err?.message || ''));
      return null;
    } finally {
      setLoading(false);
    }
  }, [actif, gameId]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { album, loading, error, failed, reload };
}

function formaterDate(value) {
  const d = new Date(value || '');
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Le portrait collé dans l'album ; sans image, sa description en texte. */
function Portrait({ cle, alt }) {
  const url = useIconePeinte(cle);
  const [enPanne, setEnPanne] = useState(false);
  if (!cle) return null;
  if (!url || enPanne) return <p className="gl-album-olu__alt">{alt}</p>;
  return (
    <img
      className="gl-album-olu__portrait"
      src={url}
      alt={alt}
      decoding="async"
      draggable={false}
      onError={() => setEnPanne(true)}
    />
  );
}

/** Une page de monde : la phrase d'Olu, la question, puis la réponse dépliée par le bouton. */
function PageDuMonde({ page }) {
  const [repondu, setRepondu] = useState(false);
  const reponseId = useId();
  return (
    <>
      <Portrait cle={page.cle} alt={page.alt} />
      <p className="gl-album-olu__olu">{page.olu}</p>
      <p className="gl-album-olu__question">Est-ce bien lui ?</p>
      <GLButton
        type="button"
        aria-expanded={repondu}
        aria-controls={reponseId}
        onClick={() => setRepondu((v) => !v)}
      >
        Répondre à Olu
      </GLButton>
      {/* La région reste montée, vide : un lecteur d'écran annonce ce qui y arrive. */}
      <div id={reponseId} className="gl-album-olu__reponse" aria-live="polite">
        {repondu ? (
          <>
            <p className="gl-album-olu__voix">La classe</p>
            <p>{page.classe}</p>
            <p className="gl-album-olu__voix">Olu</p>
            <p>{page.suite}</p>
          </>
        ) : null}
      </div>
    </>
  );
}

/** La dernière page : vide tant que la classe n'y a rien mis. */
function DernierePage({ page }) {
  const date = formaterDate(page.at);
  return (
    <>
      <p className="gl-album-olu__olu">{page.olu}</p>
      {page.classe ? (
        <>
          <p className="gl-album-olu__mot">{page.classe}</p>
          <p className="gl-album-olu__signature">
            {page.signature}
            {date ? `, ${date}` : ''}
          </p>
          <p className="gl-album-olu__voix">Olu</p>
          <p>{page.suite}</p>
        </>
      ) : null}
    </>
  );
}

function PageDeLAlbum({ page, ouverte: ouverteAuDepart, niveau }) {
  const [ouverte, setOuverte] = useState(ouverteAuDepart);
  const corpsId = useId();
  const Titre = `h${niveau}`;
  return (
    <li className="gl-album-olu__page" data-testid={`gl-album-olu-page-${page.page}`}>
      <Titre className="gl-album-olu__titre">
        <button
          type="button"
          className="gl-seuil-repli__ligne"
          aria-expanded={ouverte}
          aria-controls={corpsId}
          onClick={() => setOuverte((v) => !v)}
        >
          <span>{page.titre}</span>
          <span className="gl-seuil-repli__chevron" aria-hidden="true" />
        </button>
      </Titre>
      {/* Repliée, la page garde sa réponse dépliée : elle est cachée, pas démontée. */}
      <div id={corpsId} className="gl-album-olu__corps" hidden={!ouverte}>
        {page.plateau == null ? <DernierePage page={page} /> : <PageDuMonde page={page} />}
      </div>
    </li>
  );
}

/**
 * Les pages ouvertes, la plus récente d'abord ; les autres repliées sous leur titre.
 * @param {{ pages: object[], grandTexte?: boolean, enTete?: number|null, niveau?: number }} props
 *   `enTete` : numéro de la page à montrer d'abord, dépliée (la page du monde, chez le prof) ;
 *   `grandTexte` : lisible au vidéoprojecteur ; `niveau` : niveau de titre des pages.
 */
export function GLAlbumOluPages({ pages, grandTexte = false, enTete = null, niveau = 3 }) {
  const recentes = [...pages].sort((a, b) => b.page - a.page);
  const premiere = recentes.find((p) => p.page === enTete) || recentes[0];
  if (!premiere) return null;
  return (
    <ol
      className={`gl-album-olu${grandTexte ? ' gl-album-olu--grand-texte' : ''}`}
      data-testid="gl-album-olu-pages"
    >
      {/* La clé dit aussi qui est en tête : une page qui y passe se déplie. */}
      {[premiere, ...recentes.filter((p) => p !== premiere)].map((page) => (
        <PageDeLAlbum
          key={`${page.page}${page === premiere ? '-tete' : ''}`}
          page={page}
          ouverte={page === premiere}
          niveau={niveau}
        />
      ))}
    </ol>
  );
}

/**
 * La ligne « L'album d'Olu » de « Mon sac ». Aucune page ouverte, ou un tour ouvert : rien. Elle
 * se déplie seule une fois, quand une page est arrivée depuis la dernière visite.
 * @param {{ album: { pages: object[] }|null, tourOuvert?: boolean }} props
 */
export function GLAlbumOlu({ album, tourOuvert = false }) {
  const pages = Array.isArray(album?.pages) ? album.pages : [];
  const numeros = pages.map((p) => p.page).join(',');
  const visible = !tourOuvert && pages.length > 0;
  const [deplie, setDeplie] = useState(false);
  const corpsId = useId();

  useEffect(() => {
    if (!visible) return;
    const vues = lirePagesVues();
    if (numeros.split(',').some((n) => !vues.includes(n))) setDeplie(true);
    ecrirePagesVues(numeros.split(','));
  }, [visible, numeros]);

  if (!visible) return null;
  return (
    <section className="gl-seuil-repli" data-testid="gl-album-olu">
      <button
        type="button"
        className="gl-seuil-repli__ligne"
        aria-expanded={deplie}
        aria-controls={corpsId}
        onClick={() => setDeplie((v) => !v)}
        data-testid="gl-album-olu-ligne"
      >
        <span>{`L'album d'Olu : ${pages.length > 1 ? `${pages.length} pages` : '1 page'}`}</span>
        <span className="gl-seuil-repli__chevron" aria-hidden="true" />
      </button>
      {deplie ? (
        <div id={corpsId} className="gl-seuil-repli__corps">
          <GLAlbumOluPages pages={pages} />
        </div>
      ) : null}
    </section>
  );
}
