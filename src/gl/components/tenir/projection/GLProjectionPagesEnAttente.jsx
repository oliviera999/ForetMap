import { useState } from 'react';
import { GLButton } from '../../ui/GLButton.jsx';
import { equipesLectrices, pagesEnAttenteDeLecteur } from '../../../utils/glProjectionColonne.js';

/** Titre du bloc, sous les pages de la caravane. */
export const TITRE_PAGES_EN_ATTENTE = 'Pages à faire tenir';

/** Après le toucher d'une page, au tableau (`sources/textes.md`, section 3, `DEC-129`). */
export const QUELLE_EQUIPE_LA_LIT = 'Quelle équipe la lit ?';

/**
 * Projection, mode tableau — sous les pages de la caravane (lot L4b, audit § 5.2) : les pages
 * trouvées par un peuple qui attendent qu'une équipe de l'autre peuple les fasse tenir (le mot du
 * jeu, « tenir », plutôt que « lire »). La coopération se voit au tableau. Le titre que le carnet
 * montre, jamais l'indice ; rien quand aucune page n'attend.
 *
 * Projection pilotée (lot projection-3, `lecture`) : chaque page se touche ; une page touchée
 * demande « Quelle équipe la lit ? » et ne propose que les équipes de l'autre peuple
 * (`equipesLectrices`), un bouton chacune. Le toucher d'une équipe appelle `lecture.onLire` ;
 * retoucher la page referme le choix. Sans `lecture` : lecture seule, comme avant.
 *
 * @param {object} p
 * @param {{ pages?: Array<object> }|null} p.carnet `GET /chasse`
 * @param {null|{ teams: Array<object>, ordre?: Array<number>, busy?: boolean,
 *   onLire: (zoneKey: string, equipe: { id: number, name: string }) => void }} [p.lecture]
 */
export function GLProjectionPagesEnAttente({ carnet = null, lecture = null }) {
  const pages = pagesEnAttenteDeLecteur(carnet);
  const [choisie, setChoisie] = useState(null);
  if (!pages.length) return null;
  const pilotee = !!lecture && typeof lecture.onLire === 'function';
  return (
    <section className="gl-projection__attente" data-testid="gl-projection-pages-en-attente">
      <h2>{TITRE_PAGES_EN_ATTENTE}</h2>
      <ul className="gl-projection__attente-liste">
        {pages.map((p, i) => {
          const ligne = (
            <>
              <strong>{p.titre}</strong> : une équipe des {p.peupleQuiLit} peut la faire tenir.
            </>
          );
          const lectrices =
            pilotee && p.zoneKey
              ? equipesLectrices({ page: p, teams: lecture.teams, ordre: lecture.ordre })
              : [];
          if (!lectrices.length) return <li key={`${i}-${p.titre}`}>{ligne}</li>;
          const ouverte = choisie === p.zoneKey;
          return (
            <li key={`${i}-${p.titre}`} className="gl-projection__attente-page">
              <button
                type="button"
                className="gl-projection__attente-toucher"
                aria-expanded={ouverte ? 'true' : 'false'}
                data-testid="gl-projection-page-a-lire"
                onClick={() => setChoisie(ouverte ? null : p.zoneKey)}
              >
                {ligne}
              </button>
              {ouverte ? (
                <div className="gl-projection__lecteurs" data-testid="gl-projection-lecteurs">
                  <p className="gl-projection__lecteurs-question">{QUELLE_EQUIPE_LA_LIT}</p>
                  {lectrices.map((e) => (
                    <GLButton
                      key={e.id}
                      type="button"
                      variant="secondary"
                      className="gl-projection__lecteur"
                      disabled={!!lecture.busy}
                      onClick={() => {
                        setChoisie(null);
                        lecture.onLire(p.zoneKey, e);
                      }}
                    >
                      {e.name}
                    </GLButton>
                  ))}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
