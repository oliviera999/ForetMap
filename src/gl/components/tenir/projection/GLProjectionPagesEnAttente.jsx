import { useState } from 'react';
import { GLButton } from '../../ui/GLButton.jsx';
import {
  equipesLectrices,
  pagesALirePar,
  pagesEnAttenteDeLecteur,
} from '../../../utils/glProjectionColonne.js';

/** Titre du bloc, sous les pages de la caravane. */
export const TITRE_PAGES_EN_ATTENTE = 'Pages à faire tenir';

/** Après le toucher d'une page, au tableau (`sources/textes.md`, section 3, `DEC-129`). */
export const QUELLE_EQUIPE_LA_LIT = 'Quelle équipe la lit ?';

/** « Lire une page » : l'équipe active choisit parmi plusieurs pages, et la lit elle-même. */
export const QUELLE_PAGE_LISEZ_VOUS = 'Quelle page lisez-vous ?';

/** Ce qu'attend une page trouvée : l'autre peuple, en deux mots. */
export const attendLePeuple = (peuple) => `attend les ${peuple}`;

/** En lecture seule, à partir de ce nombre, les pages sont rangées par peuple qui les attend. */
export const PAGES_PAR_PEUPLE_DES = 4;

/** « Attendent les Gnomes : » les titres, à la suite (pur). */
function parPeuple(pages) {
  const rangees = new Map();
  for (const p of pages) {
    rangees.set(p.peupleQuiLit, [...(rangees.get(p.peupleQuiLit) || []), p.titre]);
  }
  return [...rangees].map(([peuple, titres]) => ({
    peuple,
    debut: `${titres.length > 1 ? 'Attendent' : 'Attend'} les ${peuple} :`,
    titres,
  }));
}

/**
 * Projection, mode tableau — dans la bande de lecture (lot L4b, audit § 5.2) : les pages
 * trouvées par un peuple qui attendent qu'une équipe de l'autre peuple les fasse tenir (le mot du
 * jeu, « tenir », plutôt que « lire »). La coopération se voit au tableau. Le titre que le carnet
 * montre, jamais l'indice ; rien quand aucune page n'attend.
 *
 * Projection pilotée (lot projection-3, `lecture`) : chaque page se touche ; une page touchée
 * demande « Quelle équipe la lit ? » et ne propose que les équipes de l'autre peuple
 * (`equipesLectrices`), un bouton chacune. Le toucher d'une équipe appelle `lecture.onLire` ;
 * retoucher la page referme le choix. `lecture.pour` (l'équipe active a touché « Lire une page ») :
 * seulement les pages qu'elle peut lire, et le toucher en ouvre une pour elle. Sans `lecture` : lecture
 * seule ; quatre pages et plus se lisent à la suite, par peuple (`PAGES_PAR_PEUPLE_DES`).
 *
 * @param {object} p
 * @param {{ pages?: Array<object> }|null} p.carnet `GET /chasse`
 * @param {null|{ teams: Array<object>, ordre?: Array<number>, busy?: boolean,
 *   pour?: { id: number, name: string, type?: string }|null,
 *   onLire: (zoneKey: string, equipe: { id: number, name: string }) => void }} [p.lecture]
 */
export function GLProjectionPagesEnAttente({ carnet = null, lecture = null }) {
  const pour = lecture?.pour || null;
  const pages = pour ? pagesALirePar({ carnet, team: pour }) : pagesEnAttenteDeLecteur(carnet);
  const [choisie, setChoisie] = useState(null);
  if (!pages.length) return null;
  const pilotee = !!lecture && typeof lecture.onLire === 'function';
  // Une page touchée garde la bande pour elle : son titre, la question et les équipes sur une ligne.
  const ouverteIci =
    pilotee && !pour ? pages.find((p) => p.zoneKey && p.zoneKey === choisie) : null;
  const montrees = ouverteIci ? [ouverteIci] : pages;
  if (!pilotee && pages.length >= PAGES_PAR_PEUPLE_DES) {
    return (
      <section className="gl-projection__attente" data-testid="gl-projection-pages-en-attente">
        <h2>{TITRE_PAGES_EN_ATTENTE}</h2>
        <ul className="gl-projection__attente-liste gl-projection__attente-liste--par-peuple">
          {parPeuple(pages).map(({ peuple, debut, titres }) => (
            <li key={peuple}>
              {debut} <strong>{titres.join(' · ')}</strong>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <section className="gl-projection__attente" data-testid="gl-projection-pages-en-attente">
      <h2>{pour ? QUELLE_PAGE_LISEZ_VOUS : TITRE_PAGES_EN_ATTENTE}</h2>
      <ul className="gl-projection__attente-liste" data-nombre={montrees.length}>
        {montrees.map((p, i) => {
          const ligne = (
            <>
              <strong className="gl-projection__attente-titre">{p.titre}</strong>
              {pour ? null : (
                <>
                  {' '}
                  <span className="gl-projection__attente-qui">
                    {attendLePeuple(p.peupleQuiLit)}
                  </span>
                </>
              )}
            </>
          );
          const lectrices =
            pilotee && p.zoneKey
              ? equipesLectrices({ page: p, teams: lecture.teams, ordre: lecture.ordre })
              : [];
          if (!lectrices.length) return <li key={`${i}-${p.titre}`}>{ligne}</li>;
          const ouverte = !pour && choisie === p.zoneKey;
          return (
            <li key={`${i}-${p.titre}`} className="gl-projection__attente-page">
              <button
                type="button"
                className="gl-projection__attente-toucher"
                aria-expanded={pour ? undefined : ouverte ? 'true' : 'false'}
                disabled={!!pour && !!lecture.busy}
                data-testid="gl-projection-page-a-lire"
                onClick={() =>
                  pour ? lecture.onLire(p.zoneKey, pour) : setChoisie(ouverte ? null : p.zoneKey)
                }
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
