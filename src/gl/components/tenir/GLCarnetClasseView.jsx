import { GLButton } from '../ui/GLButton.jsx';
import { GLPageDeLaCaravane } from './GLPageDeLaCaravane.jsx';
import { encorePagesDeVeillee } from '../../constants/tenirTextes.js';
import { typographieInsecable } from '../../utils/glGuillemets.js';
import {
  pageEstTrouvee,
  pageEtatLabel,
  pageEtatLigne,
  pagesAFaireTenir,
  pagesTenues,
} from '../../../shared/glPageEtats.js';
import '../../styles/gl-carnets.css';

/**
 * Sous une page qui attend un lecteur : le peuple attendu. « Lisez-la… » ne se dit qu'à une équipe
 * de ce peuple (`DEC-189`) ; équipe inconnue de l'écran (le prof, un compte sans équipe) : jamais.
 * Jamais non plus qui ne l'a pas lue (`DEC-181`).
 */
function CeQuElleAttend({ page, equipe }) {
  const peuple = page.trouveePar?.type;
  if (!page.attendUnLecteur || !peuple) return null;
  return (
    <>
      <span className="gl-carnet-page__suite">
        {peuple === 'unicorn'
          ? 'Attend d’être lue par les Gnomes.'
          : 'Attend d’être lue par les Licornes.'}
      </span>
      {equipe?.type && equipe.type !== peuple ? (
        <span className="gl-carnet-page__suite">Lisez-la : elle ne pâlira plus.</span>
      ) : null}
    </>
  );
}

/** Une ligne : le titre (page trouvée) ou l'indice entier, son état, et « Lire » si elle s'ouvre. */
function LignePage({ page, onLire, occupe, principal = false, children = null }) {
  const trouvee = pageEstTrouvee(page);
  const tenue = page.etat === 'tenue';
  return (
    <li className={`gl-carnet-page gl-carnet-page--${page.etat}`}>
      <div className="gl-carnet-page__texte">
        <strong>{typographieInsecable((trouvee && page.titre) || page.indice)}</strong>
        {trouvee && page.titre ? (
          <span className="gl-hint"> · {typographieInsecable(page.indice)}</span>
        ) : null}
        <span className="gl-carnet-page__etat">
          {trouvee ? pageEtatLigne(page) : pageEtatLabel(page.etat)}
          {tenue && page.trouveePar ? ` · trouvée par ${page.trouveePar.name}` : ''}
        </span>
        {children}
      </div>
      {onLire && trouvee ? (
        <GLButton
          type="button"
          variant={principal ? 'primary' : 'ghost'}
          disabled={occupe}
          onClick={() => onLire(page)}
        >
          Lire
        </GLButton>
      ) : null}
    </li>
  );
}

/**
 * « Les pages de la caravane » (« Tenir à deux », spec § 5 ; chantier « pages », `DEC-181`) : les
 * pages du paysage, en trois parties — « À faire tenir » (d'abord celles que l'équipe peut lire,
 * puis celles que son peuple a trouvées), « À chercher » (les indices), « Tenues » (repliée).
 * Toute page trouvée ou tenue s'ouvre sur la feuille commune. Le même composant sur l'onglet du
 * compte et dans le tiroir de la tablette. Aucun polygone, aucun pourcentage.
 *
 * `aTenirSeulement` : la liste courte du geste « Lire », quand plusieurs pages attendent.
 * En dessous, « en marge » : les Lettres validées (L7), qui ne comptent pas pour le carnet.
 *
 * @param {object} p
 * @param {{ id: number, type: 'gnome'|'unicorn' }|null} [p.equipe] l'équipe qui regarde ; `null`
 *   pour le prof
 * @param {number|null} [p.teamId] équipe au nom de laquelle on agit, si l'appelant la nomme
 * @param {boolean} [p.avecFeuille] `false` quand l'écran rend lui-même la page ouverte
 */
export function GLCarnetClasseView({
  chasse,
  equipe = null,
  teamId = null,
  readOnly = false,
  aTenirSeulement = false,
  avecFeuille = true,
}) {
  const carnet = chasse?.carnet;
  if (!carnet) return null;
  const pages = carnet.pages || [];
  const equipeId = equipe?.id ?? teamId;
  const pourNous = pagesAFaireTenir(pages, equipe);
  const cles = new Set(pourNous.map((p) => p.zoneKey));
  const autres = aTenirSeulement
    ? []
    : pages.filter((p) => pageEstTrouvee(p) && p.etat !== 'tenue' && !cles.has(p.zoneKey));
  const aChercher = pages.filter((p) => !pageEstTrouvee(p));
  const tenues = pages.filter((p) => p.etat === 'tenue');
  const ligne = {
    onLire: readOnly ? null : (page) => chasse.ouvrir(page.zoneKey, teamId),
    occupe: chasse.busy,
  };
  const aFaireTenir = (
    <>
      {!pourNous.length && (equipe || !autres.length) ? (
        <p className="gl-hint" data-testid="gl-carnet-rien-a-tenir">
          Aucune page n’attend votre lecture.
        </p>
      ) : null}
      {pourNous.length || autres.length ? (
        <ul className="gl-carnet-classe__pages">
          {pourNous.map((p) => (
            <LignePage key={p.zoneKey} page={p} principal {...ligne}>
              {aTenirSeulement ? null : <CeQuElleAttend page={p} equipe={equipe} />}
            </LignePage>
          ))}
          {autres.map((p) => (
            <LignePage key={p.zoneKey} page={p} {...ligne}>
              <CeQuElleAttend page={p} equipe={equipe} />
            </LignePage>
          ))}
        </ul>
      ) : null}
    </>
  );
  const erreur = chasse.error && !chasse.page ? chasse.error : '';
  const feuille = avecFeuille ? (
    <GLPageDeLaCaravane chasse={chasse} equipeId={equipeId} teamId={teamId} />
  ) : null;

  if (aTenirSeulement) {
    return (
      <section className="gl-carnet-classe gl-panel" data-testid="gl-carnet-a-tenir">
        <h3>À faire tenir</h3>
        {aFaireTenir}
        {erreur ? <p className="gl-error-banner">{erreur}</p> : null}
        {feuille}
      </section>
    );
  }
  return (
    <section className="gl-carnet-classe gl-panel" data-testid="gl-carnet-classe">
      <header className="gl-carnet-classe__head">
        <h3>Les pages de la caravane</h3>
        {/* Un seul compteur, à un seul sens (`DEC-118`) : tenues sur le total, puis trouvées. */}
        <p className="gl-hint" data-testid="gl-carnet-classe-compteur">
          {carnet.tenues} {carnet.tenues > 1 ? 'pages tenues' : 'page tenue'} sur {carnet.total} ·{' '}
          {carnet.trouvees} {carnet.trouvees > 1 ? 'trouvées' : 'trouvée'}
          {carnet.carnetCompletAt ? ' · toutes les pages sont tenues' : ''}
        </p>
        {/* M8 : la semaine de veillée de l'élève (servie à lui seul, jamais au prof ni projetée). */}
        {carnet.veillee?.pages ? (
          <p className="gl-hint" data-testid="gl-carnet-veillee-pages">
            En veillée : {encorePagesDeVeillee(carnet.veillee.pages, { suite: true })}
          </p>
        ) : null}
      </header>
      {carnet.aReparer?.length ? (
        <p className="gl-carnet-classe__a-reparer" data-testid="gl-carnet-a-reparer">
          <strong>À réparer</strong> (signalé par une Licorne) :{' '}
          {carnet.aReparer.map((e) => e.nom).join(', ')}
        </p>
      ) : null}
      <div className="gl-carnet-classe__partie" data-testid="gl-carnet-partie-a-tenir">
        <h4>À faire tenir</h4>
        {aFaireTenir}
      </div>
      {aChercher.length ? (
        <div className="gl-carnet-classe__partie" data-testid="gl-carnet-partie-a-chercher">
          <h4>À chercher</h4>
          <ul className="gl-carnet-classe__pages">
            {aChercher.map((p) => (
              <LignePage key={p.zoneKey} page={p}>
                {p.etat === 'palie' ? (
                  <span className="gl-carnet-page__suite">Les Gnomes savent la réparer.</span>
                ) : null}
              </LignePage>
            ))}
          </ul>
        </div>
      ) : null}
      {tenues.length ? (
        <details className="gl-carnet-classe__partie" data-testid="gl-carnet-partie-tenues">
          <summary>
            <h4>Tenues</h4> <span className="gl-hint">{pagesTenues(tenues.length)}</span>
          </summary>
          <ul className="gl-carnet-classe__pages">
            {tenues.map((p) => (
              <LignePage key={p.zoneKey} page={p} {...ligne} />
            ))}
          </ul>
        </details>
      ) : null}
      {/* L7 : les Lettres validées sont des pages de voyageurs, en marge — hors du compte. */}
      {carnet.marge?.length ? (
        <div className="gl-carnet-classe__marge" data-testid="gl-carnet-marge">
          <h4>En marge : les pages des voyageurs</h4>
          <ul>
            {carnet.marge.map((m) => (
              <li key={m.feuilletCode}>
                « {m.titre} »{m.auteur ? <span className="gl-hint"> · {m.auteur}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {feuille}
      {erreur ? <p className="gl-error-banner">{erreur}</p> : null}
    </section>
  );
}
