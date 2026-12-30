import { useEffect, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { SORT_MOMENTS } from '../../shared/glSortMomentsCore.js';
import { GLButton } from './ui/GLButton.jsx';
import { GLGemme } from './GLGemme.jsx';
import { GLSortPrix } from './GLSortPrix.jsx';
import { GLPictoSort } from './GLPicto.jsx';
import { majusculeInitiale } from '../utils/glMajuscule.js';

/** Les fenêtres des sorts qui se jouent depuis « Mon sac » : au camp, en veillée, au 3e trimestre. */
export const FENETRES_DU_SAC = SORT_MOMENTS.find((m) => m.key === 'fin_chapitre').fenetres;

/**
 * Les sorts du chapitre qui se jouent depuis « Mon sac » (`DEC-108`, lot compte-2) : ceux des
 * fenêtres `seuil`, `seuil_veillee` et `trimestre_3` (Mentorat, Lettre, Esquive, Choix,
 * Consécration…), tels que le serveur les sert à l'équipe de l'élève par `GET …/tenir/sorts` —
 * déjà filtrés : son peuple, ouverts par l'escalier, dans leur fenêtre, payables. Un sort fermé
 * n'y est pas, donc l'écran n'en montre aucun.
 *
 * `actif` : seulement à la veillée d'une partie « Tenir à deux » en cours, quand l'élève peut
 * lancer. `relire` : toute valeur dont le changement fait relire la liste (la bourse de
 * l'élève : payer un sort change ce qui reste payable).
 *
 * @returns {Array<object>} sorts servis (`code`, `nom`, `emoji`, `cout`, `effetCourt`, `fenetre`)
 */
export function useSortsDuSac({ gameId = null, actif = false, relire = null } = {}) {
  const [sorts, setSorts] = useState([]);
  useEffect(() => {
    if (!actif || !gameId) {
      setSorts([]);
      return undefined;
    }
    let annule = false;
    apiGL(`/api/gl/games/${gameId}/tenir/sorts`)
      .then((data) => {
        if (annule) return;
        const moments = Array.isArray(data?.moments) ? data.moments : [];
        setSorts(
          moments
            .flatMap((m) => (Array.isArray(m?.sorts) ? m.sorts : []))
            .filter((s) => s?.ouvert !== false && FENETRES_DU_SAC.includes(String(s?.fenetre))),
        );
      })
      // Liste indisponible : la carte se passe de ces sorts, sans message d'erreur ni bloc vide.
      .catch(() => {
        if (!annule) setSorts([]);
      });
    return () => {
      annule = true;
    };
  }, [gameId, actif, relire]);
  return sorts;
}

/** Un sort du chapitre qui se lance d'ici : son nom, son prix, ce qu'il fait, « Lancer ». */
export function GLSeuilSortDuSac({ sort, onLancer }) {
  return (
    <li className="gl-seuil-spell is-ready" data-spell={sort.code} data-testid="gl-seuil-sort">
      <div className="gl-seuil-spell__head">
        <span className="gl-seuil-spell__emoji" aria-hidden>
          <GLPictoSort sort={sort} />
        </span>
        <div>
          <strong>{sort.nom}</strong>
          <GLSortPrix sort={sort} tenir className="gl-seuil-spell__prix" />
        </div>
        {/* Sur la ligne du nom : la carte reste courte, le sac tient en peu d'écrans. */}
        <GLButton
          type="button"
          variant="primary"
          size="sm"
          className="gl-seuil-spell__lancer"
          aria-label={`Lancer ${sort.nom}`}
          onClick={() => onLancer(sort.code)}
        >
          Lancer
        </GLButton>
      </div>
      {sort.effetCourt ? (
        <p className="gl-seuil-spell__desc">{majusculeInitiale(sort.effetCourt)}</p>
      ) : null}
    </li>
  );
}

/**
 * Le but de l'année en jauge (`DEC-108`) : la Consécration, avec son prix et ce que la bourse de
 * l'élève en couvre déjà. Ce n'est pas un bouton — rien ne s'y lance tant que sa fenêtre et sa
 * bourse ne l'ouvrent pas ; alors elle arrive dans la liste des sorts qui se lancent d'ici.
 *
 * La bourse est celle de l'élève, sur son écran personnel (elle est déjà dans la barre) ; sans
 * elle, la carte dit seulement le prix.
 *
 * @param {{ code, nom, emoji, cout, ouverte }} props.but servi par le serveur (`butDeLAnnee`)
 * @param {number|null} [props.gemmes] gemmes de l'élève
 */
export function GLSeuilButEnJauge({ but, gemmes = null }) {
  const cout = Math.max(0, Number(but?.cout) || 0);
  if (!but?.nom || !cout) return null;
  const a = gemmes == null ? null : Math.min(cout, Math.max(0, Math.trunc(Number(gemmes) || 0)));
  return (
    <li className="gl-seuil-spell gl-seuil-but" data-spell={but.code} data-testid="gl-seuil-but">
      <div className="gl-seuil-spell__head">
        <span className="gl-seuil-spell__emoji" aria-hidden>
          <GLPictoSort sort={but} repli="🏅" />
        </span>
        <div>
          <strong>{but.nom}</strong>
          <GLSortPrix sort={{ cout }} tenir className="gl-seuil-spell__prix" />
        </div>
      </div>
      {a == null ? null : (
        <div className="gl-seuil-but__jauge">
          <div
            className="gl-seuil-jauge"
            role="progressbar"
            aria-label={`${but.nom} : ${a} gemme${a > 1 ? 's' : ''} sur ${cout}`}
            aria-valuemin={0}
            aria-valuemax={cout}
            aria-valuenow={a}
            style={{ '--gl-seuil-jauge': `${Math.round((a / cout) * 100)}%` }}
          >
            <span />
          </div>
          <span className="gl-seuil-but__compte" aria-hidden="true">
            {a} sur {cout} <GLGemme />
          </span>
        </div>
      )}
      <p className="gl-seuil-spell__status">
        {but.ouverte
          ? 'Le but de l’année : elle se demande au troisième trimestre, nous y sommes.'
          : 'Le but de l’année : elle s’ouvre au troisième trimestre.'}
      </p>
    </li>
  );
}
