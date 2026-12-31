import { pageEtatLigne } from '../../../../shared/glPageEtats.js';
import { lignePagesOffertes } from '../../../../shared/glRecitCore.js';
import '../../../styles/gl-projection-jetons.css';

/**
 * Les pages de la caravane à la projection : les jetons, leur légende, la ligne du camp. Feuille
 * de style chargée avec la projection (`gl-projection-jetons.css`, lot recit-1).
 */

/**
 * L'apparence d'un jeton : pointillé (dort), pointillé doré (une piste l'a révélée), vert
 * (trouvée), bleu au trait blanc (tenue), gris (pâlie).
 */
const JETON_PAR_ETAT = Object.freeze({
  endormie: 'dort',
  revelee: 'piste',
  trouvee: 'trouvee',
  reparee: 'trouvee',
  tenue: 'tenue',
  palie: 'palie',
});

/** Ce que disent les jetons (`sources/textes.md`, § 7), sur la carte et au camp. */
export const LEGENDE_JETONS =
  'Pointillé : elle dort · vert : trouvée · bleu : tenue · gris : pâlie';

/** Entre deux jetons qui se posent (ms) ; toutes les pages tiennent en 0,8 s. */
const pasDesJetons = (n) => Math.min(80, Math.round(800 / Math.max(1, n)));

/** L'ordre où les jetons se posent : ceux gagnés ce tour en dernier. Rend le rang de chaque page. */
export function rangsDesJetons(pages, gagnees) {
  const ordre = pages
    .map((p, i) => ({ i, gagne: gagnees.has(String(p?.zoneKey)) }))
    .sort((a, b) => Number(a.gagne) - Number(b.gagne) || a.i - b.i);
  const rangs = [];
  ordre.forEach(({ i }, rang) => {
    rangs[i] = rang;
  });
  return rangs;
}

const AUCUNE = new Set();

/**
 * Un jeton par page, liseré à la couleur de l'équipe qui l'a trouvée. `gagnees` : les pages de ce
 * tour, qui se posent en dernier sur la carte de fin de tour.
 */
function Jetons({ carnet, teams, gagnees = AUCUNE }) {
  const couleurDe = (equipe) =>
    equipe?.id != null
      ? (teams || []).find((t) => Number(t.id) === Number(equipe.id))?.color || undefined
      : undefined;
  const rangs = rangsDesJetons(carnet.pages || [], gagnees);
  return (
    <ol
      className="gl-projection__jetons"
      style={{ '--gl-jeton-pas': `${pasDesJetons(rangs.length)}ms` }}
      data-testid="gl-projection-jetons"
    >
      {(carnet.pages || []).map((p, i) => (
        <li
          key={p.zoneKey ?? `p${i}`}
          className={`gl-projection__jeton gl-projection__jeton--${
            JETON_PAR_ETAT[String(p.etat || '')] || 'dort'
          }${gagnees.has(String(p.zoneKey)) ? ' is-gagne' : ''}`}
          style={{ '--gl-jeton-equipe': couleurDe(p.trouveePar), '--gl-jeton-rang': rangs[i] }}
          data-gl-jeton=""
          data-etat={p.etat}
          data-testid="gl-projection-jeton"
        >
          <span role="img" aria-label={pageEtatLigne(p)} />
        </li>
      ))}
    </ol>
  );
}

function TitreDesPages({ carnet, niveau: Titre = 'h2' }) {
  // « Carnet » ne désigne que le Carnet de Sélène (`DEC-113`, lot fin-1).
  return (
    <Titre>
      Les pages de la caravane · {carnet.tenues} {Number(carnet.tenues) > 1 ? 'tenues' : 'tenue'}{' '}
      sur {carnet.total}
    </Titre>
  );
}

/**
 * Les pages de la caravane (lot projection-4, `DEC-137`) : **un jeton par page**. Son nom pour un
 * lecteur d'écran : son état en mots, et l'équipe qui l'a trouvée ou tenue (`pageEtatLigne`), lu
 * et pas écrit. Au camp seulement (`enLettres`), « trouvée par {équipe} » s'écrit en toutes
 * lettres, une tuile par page. Jamais l'indice.
 */
export function GLProjectionCarnet({ carnet, teams = [], enLettres = false }) {
  return (
    <section
      className="gl-projection__chasse"
      data-testid="gl-projection-carnet"
      // Cible de la page arrachée (lot ecrans-10) : la feuille trouvée vole jusqu'au carnet.
      data-gl-cible-page="carnet"
    >
      {enLettres ? (
        <TitreDesPages carnet={carnet} />
      ) : (
        <h2>
          Pages tenues · {carnet.tenues} / {carnet.total}
        </h2>
      )}
      {enLettres ? (
        <ol className="gl-projection__carnet">
          {(carnet.pages || []).map((p, i) => (
            <li key={p.zoneKey} className={`gl-projection__page gl-projection__page--${p.etat}`}>
              <strong className="gl-projection__page-titre">{p.titre || `Page ${i + 1}`}</strong>
              <span className="gl-projection__page-etat">{pageEtatLigne(p)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <Jetons carnet={carnet} teams={teams} />
      )}
    </section>
  );
}

/**
 * Sur la carte plein écran (lot recit-1) — « À la prochaine séance » et « Au camp » : les jetons
 * et leur légende, puis, au camp, la ligne des pages offertes à la caravane. Rien sans page.
 */
export function GLProjectionPagesDeLaCarte({
  carnet = null,
  teams = [],
  offertes = null,
  gagnees = undefined,
}) {
  const pages = carnet?.pages?.length > 0;
  const ligne = lignePagesOffertes(offertes);
  if (!pages && !ligne) return null;
  return (
    <div className="gl-projection__pages-carte" data-testid="gl-projection-pages-carte">
      {pages ? (
        <div>
          <TitreDesPages carnet={carnet} niveau="h3" />
          <Jetons carnet={carnet} teams={teams} gagnees={gagnees} />
          <p data-testid="gl-projection-legende">{LEGENDE_JETONS}</p>
        </div>
      ) : null}
      {ligne ? <p data-testid="gl-projection-pages-offertes">{ligne}</p> : null}
    </div>
  );
}
