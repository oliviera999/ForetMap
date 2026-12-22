import { GLButton } from '../ui/GLButton.jsx';
import { GLTenirQuestionCard } from './GLTenirQuestionCard.jsx';
import { GLPageFeuilleADemande } from '../glMorceauxADemande.js';
import { GLMonteQuandOuvert } from '../../utils/lazyAvecReprise.jsx';
import { encorePagesDeVeillee } from '../../constants/tenirTextes.js';

const ETAT_LABELS = {
  endormie: 'dort encore',
  revelee: 'révélée',
  trouvee: 'trouvée',
  tenue: 'tenue',
  palie: 'pâlie',
  reparee: 'réparée',
};

/**
 * D'où vient la page ouverte, vu de cette équipe (`discoveredSource` de `pageTextes.js`) : tenue
 * par elle ou par une autre, sinon trouvée par elle. Sur un compte d'élève, la feuille préfère ce
 * que dit le serveur.
 */
function sourceDeLaPage(carnet, page, teamId) {
  const ligne = (carnet.pages || []).find((p) => p.zoneKey === page.zoneKey);
  const estNous = (equipe) => teamId != null && Number(equipe?.id) === Number(teamId);
  if (ligne?.tenuePar) return estNous(ligne.tenuePar) ? 'lecture' : 'caravane';
  return estNous(ligne?.trouveePar) ? 'chasse' : null;
}

/**
 * « Les pages de la caravane » (« Tenir à deux », spec § 5 ; ex-« Carnet de la caravane », `DEC-113`) : les N pages du plateau — indice, état,
 * découvreuse, tenue par, pâlissement pour l'équipe du lecteur. Boutons « Lire » (page trouvée)
 * ; la page s'ouvre dans la feuille commune (`GLPageFeuille`), avec sa question de lecture quand
 * l'équipe peut la tenir. Aucun polygone.
 * En dessous, « en marge » : les Lettres validées (L7), qui ne comptent pas pour le carnet.
 */
export function GLCarnetClasseView({ chasse, teamId = null, readOnly = false }) {
  const carnet = chasse?.carnet;
  if (!carnet) return null;
  const page = chasse.page;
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
            En veillée : {encorePagesDeVeillee(carnet.veillee.pages)}
          </p>
        ) : null}
      </header>
      {carnet.aReparer?.length ? (
        <p className="gl-carnet-classe__a-reparer" data-testid="gl-carnet-a-reparer">
          <strong>À réparer</strong> (signalé par une Licorne) :{' '}
          {carnet.aReparer.map((e) => e.nom).join(', ')}
        </p>
      ) : null}
      <ol className="gl-carnet-classe__pages">
        {(carnet.pages || []).map((p) => {
          const lisible = ['trouvee', 'reparee', 'tenue'].includes(p.etat);
          return (
            <li key={p.zoneKey} className={`gl-carnet-page gl-carnet-page--${p.etat}`}>
              <div className="gl-carnet-page__texte">
                <strong>{p.titre || p.indice}</strong>
                {p.titre ? <span className="gl-hint"> · {p.indice}</span> : null}
                <div className="gl-hint">
                  {ETAT_LABELS[p.etat] || p.etat}
                  {p.reveleePar ? ` · révélée par ${p.reveleePar.name}` : ''}
                  {p.trouveePar ? ` · trouvée par ${p.trouveePar.name}` : ''}
                  {p.tenuePar ? ` · tenue par ${p.tenuePar.name}` : ''}
                  {p.palissementPct > 0 ? ` · pâlie à ${p.palissementPct} %` : ''}
                </div>
                {/* Lot 2 : une page trouvée attend un lecteur de l'autre peuple ; une page que
                    l'équipe a trouvée et lue ne pâlit pas sous le voile. */}
                {p.protegee ? (
                  <span className="gl-carnet-pastille gl-carnet-pastille--protegee">protégée</span>
                ) : null}
                {p.attendUnLecteur ? (
                  <span className="gl-carnet-pastille">attend un lecteur</span>
                ) : null}
              </div>
              {!readOnly && lisible ? (
                <GLButton
                  type="button"
                  variant="ghost"
                  disabled={chasse.busy}
                  onClick={() => chasse.ouvrir(p.zoneKey, teamId)}
                >
                  Lire
                </GLButton>
              ) : null}
            </li>
          );
        })}
      </ol>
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
      <GLMonteQuandOuvert ouvert={!!page}>
        <GLPageFeuilleADemande
          open={!!page}
          feuillet={
            page
              ? { ...page.feuillet, discoveredSource: sourceDeLaPage(carnet, page, teamId) }
              : null
          }
          palissementPct={page?.palissementPct}
          onClose={chasse.closePage}
          question={
            page?.peutTenir && page.question ? (
              <>
                <GLTenirQuestionCard
                  question={page.question}
                  title="Tenir la page"
                  submitLabel="Tenir"
                  disabled={chasse.busy}
                  feedback={page.feedback || null}
                  onAnswer={(choiceId) => chasse.tenir(choiceId, teamId)}
                />
                {chasse.error ? <p className="gl-error-banner">{chasse.error}</p> : null}
              </>
            ) : null
          }
          statut={page?.etat === 'tenue' ? page.feedback || 'Page tenue à deux.' : ''}
        />
      </GLMonteQuandOuvert>
      {chasse.error && !page ? <p className="gl-error-banner">{chasse.error}</p> : null}
    </section>
  );
}
