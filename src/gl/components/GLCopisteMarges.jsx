import { useCallback, useEffect, useState } from 'react';
import '../../shared/fonts/glMainCopiste.js';
import '../styles/gl-mains.css';
import '../styles/gl-seuil.css';
import { apiGL, getGlSession } from '../services/apiGL.js';

/**
 * « Les marges du copiste » (chantier « décisions », lot contenu-6).
 *
 * Le copiste a tout écrit avant, pour « la classe qui viendra » ; ses notes au crayon ont pâli
 * avec le carnet. Chaque page de Sélène tenue par la caravane en fait reparaître une ; le reste
 * d'un monde et son enveloppe reparaissent quand le prof ouvre l'enveloppe au camp, juin quand il
 * ouvre le double fond. Tout vient de `GET /api/gl/copiste/marges` : ce fichier n'ouvre rien.
 *
 * - `useCopisteMarges` lit la route (compte d'un élève : sa caravane ; prof : `gameId`) ;
 * - `GLCopisteMarges` est le bloc, monté dans « Mon sac » entre le Mentorat et la garde-robe, et
 *   par la console du prof en « grand texte » ;
 * - `GLCopisteNouvelleNote` est la ligne du haut de « Mon sac », dite une fois par note reparue.
 *
 * À la veillée seulement : avec `tourOuvert`, ni le bloc ni la ligne ne se rendent. Le texte des
 * notes est celui du copiste, minuscules telles quelles ; il ne passe pas par le registre élève
 * (le copiste vit avant le miroir).
 *
 * Habillage : les titres de ses notes et de ses enveloppes sont de sa main (`DEC-203`), le texte se
 * lit en Caudex. Le papier réglé et le crayon sont posés par le lot ecrans-8 sur les classes
 * `gl-copiste-marges`, `__note`, `__note--eteinte`, `__enveloppe`.
 */

/** Dessin de l'enveloppe de chaque monde. */
const DESSINS = { baobab: '🌳', dune: '🏜️', feuille: '🍂', flocon: '❄️' };

const NOTES_VUES_KEY = 'gl_copiste_notes_vues';

/** Les passages que le copiste n'a pas pu lire : « […] », « [ici, je n'arrive pas à lire] ». */
const TROU = /(\[[^\]]*\])/;

function cleDesNotesVues() {
  const id = getGlSession()?.auth?.userId;
  return id == null ? NOTES_VUES_KEY : `${NOTES_VUES_KEY}:${id}`;
}

function lireNotesVues() {
  try {
    const brut = localStorage.getItem(cleDesNotesVues());
    const n = Number(brut);
    return brut != null && Number.isFinite(n) && n >= 0 ? n : 0;
  } catch (_) {
    return 0;
  }
}

function ecrireNotesVues(n) {
  try {
    localStorage.setItem(cleDesNotesVues(), String(n));
  } catch (_) {
    // noop : sans mémoire locale, la ligne se redit à la prochaine visite.
  }
}

/** Ce qui a reparu : les notes allumées et les enveloppes ouvertes. */
function compterReparus(marges) {
  const notes = Number(marges?.compteurs?.notesAllumees) || 0;
  const enveloppes = (marges?.enveloppes || []).filter((e) => e.ouverte).length;
  return notes + enveloppes;
}

/**
 * Lit les marges du copiste. Un élève reçoit celles de sa caravane ; le prof nomme une partie.
 * Pour un élève, un échec se tait : le bloc reste caché, « Mon sac » ne change pas (`error` et
 * `failed` servent à l'écran du prof).
 * @param {{ gameId?: number|null, actif?: boolean }} [options]
 */
export function useCopisteMarges({ gameId = null, actif = true } = {}) {
  const [marges, setMarges] = useState(null);
  const [loading, setLoading] = useState(actif);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    if (!actif) {
      setMarges(null);
      setLoading(false);
      return null;
    }
    setLoading(true);
    setError('');
    setFailed(false);
    try {
      const suffixe = gameId ? `?gameId=${encodeURIComponent(gameId)}` : '';
      const payload = await apiGL(`/api/gl/copiste/marges${suffixe}`);
      setMarges(payload || null);
      return payload || null;
    } catch (err) {
      setMarges(null);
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

  return { marges, loading, error, failed, reload };
}

/** Le texte d'une note ou d'une enveloppe : les crochets sont gardés, en gris clair. */
function TexteDuCopiste({ texte }) {
  const morceaux = String(texte || '').split(TROU);
  return (
    <>
      {morceaux.map((morceau, i) =>
        TROU.test(morceau) ? (
          <span key={i} className="gl-copiste-marges__trou">
            {morceau}
          </span>
        ) : (
          morceau
        ),
      )}
    </>
  );
}

function Enveloppe({ enveloppe }) {
  return (
    <aside className="gl-copiste-marges__enveloppe" data-testid={`gl-copiste-${enveloppe.code}`}>
      <p className="gl-copiste-marges__enveloppe-titre gl-main-copiste">
        <span className="foretmap-emoji-text-mixed" aria-hidden>
          {DESSINS[enveloppe.dessin] || '✉️'}
        </span>{' '}
        {enveloppe.titre}
      </p>
      {enveloppe.legende ? (
        <p className="gl-copiste-marges__legende">
          <em>{enveloppe.legende}</em>
        </p>
      ) : null}
      <p className="gl-copiste-marges__texte">
        <TexteDuCopiste texte={enveloppe.texte} />
      </p>
    </aside>
  );
}

/**
 * Le bloc « Les marges du copiste ». Caché tant qu'aucune note n'a reparu : le copiste apparaît
 * avec sa première note (sauf `montrerVide`, pour le prof qui prépare la lecture).
 *
 * @param {{ marges: object|null, tourOuvert?: boolean, grandTexte?: boolean,
 *   montrerVide?: boolean }} props `tourOuvert` : un tour est ouvert, le bloc ne se rend pas
 *   (les marges sont à la veillée) ; `grandTexte` : lisible en projection.
 */
export function GLCopisteMarges({
  marges,
  tourOuvert = false,
  grandTexte = false,
  montrerVide = false,
}) {
  if (tourOuvert || !marges) return null;
  const compteurs = marges.compteurs || {};
  const allumees = Number(compteurs.notesAllumees) || 0;
  const enveloppes = (marges.enveloppes || []).filter((e) => e.ouverte);
  if (allumees === 0 && enveloppes.length === 0 && !montrerVide) return null;

  // Une liasse dont rien n'a reparu ne se montre pas : ni son titre, ni ses lignes.
  const liasses = (marges.liasses || []).filter((l) => (l.notes || []).some((n) => n.allumee));
  const enveloppeDe = (liasse) => {
    const rang = /^copiste-p(\d)$/.exec(String(liasse.liasse || ''));
    return rang ? enveloppes.find((e) => Number(e.plateau) === Number(rang[1])) || null : null;
  };
  const montrees = new Set();

  return (
    <section
      className={`gl-copiste-marges${grandTexte ? ' gl-copiste-marges--grand-texte' : ''}`}
      aria-labelledby="gl-copiste-marges-titre"
      data-testid="gl-copiste-marges"
    >
      <h3 id="gl-copiste-marges-titre">Les marges du copiste</h3>
      <div className="gl-copiste-marges__compteurs">
        <p>
          Pages de Sélène tenues par la caravane :{' '}
          <strong>{Number(compteurs.pagesSelene) || 0}</strong>
        </p>
        <p>
          Notes du copiste :{' '}
          <strong>
            {allumees} / {Number(compteurs.notesTotal) || 41}
          </strong>
        </p>
      </div>
      {liasses.map((liasse) => {
        const enveloppe = enveloppeDe(liasse);
        if (enveloppe) montrees.add(enveloppe.code);
        return (
          <div key={liasse.liasse} className="gl-copiste-marges__monde">
            {liasse.titre ? <h4>{liasse.titre}</h4> : null}
            <ol className="gl-copiste-marges__notes">
              {liasse.notes.map((note) =>
                note.allumee ? (
                  <li key={note.code} className="gl-copiste-marges__note">
                    <p className="gl-copiste-marges__note-titre gl-main-copiste">{note.titre}</p>
                    <p className="gl-copiste-marges__texte">
                      <TexteDuCopiste texte={note.texte} />
                    </p>
                  </li>
                ) : (
                  <li
                    key={note.code}
                    className="gl-copiste-marges__note gl-copiste-marges__note--eteinte"
                  >
                    …
                  </li>
                ),
              )}
            </ol>
            {enveloppe ? <Enveloppe enveloppe={enveloppe} /> : null}
          </div>
        );
      })}
      {enveloppes
        .filter((e) => !montrees.has(e.code))
        .map((e) => (
          <Enveloppe key={e.code} enveloppe={e} />
        ))}
    </section>
  );
}

/**
 * La ligne du haut de « Mon sac » : une note a reparu depuis la dernière visite. Dite une fois
 * (mémoire locale, par compte) ; jamais pendant un tour.
 * @param {{ marges: object|null, tourOuvert?: boolean }} props
 */
export function GLCopisteNouvelleNote({ marges, tourOuvert = false }) {
  const reparus = compterReparus(marges);
  const [nouvelle, setNouvelle] = useState(false);

  useEffect(() => {
    if (tourOuvert || !marges) return;
    const vues = lireNotesVues();
    if (reparus > vues) setNouvelle(true);
    if (reparus !== vues) ecrireNotesVues(reparus);
  }, [marges, reparus, tourOuvert]);

  if (tourOuvert || !nouvelle || reparus === 0) return null;
  return (
    <p className="gl-copiste-nouvelle-note" role="status" data-testid="gl-copiste-nouvelle-note">
      Une note au crayon est apparue dans les marges.
    </p>
  );
}
