import { GLTenirQuestionCard } from './GLTenirQuestionCard.jsx';
import { GLPageFeuilleADemande } from '../glMorceauxADemande.js';
import { GLMonteQuandOuvert } from '../../utils/lazyAvecReprise.jsx';

/**
 * D'où vient la page ouverte, vu de cette équipe (`discoveredSource` de `pageTextes.js`) : tenue
 * par elle ou par une autre, sinon trouvée par elle. Sur un compte d'élève, la feuille préfère ce
 * que dit le serveur.
 */
function sourceDeLaPage(carnet, page, equipeId) {
  const ligne = (carnet?.pages || []).find((p) => p.zoneKey === page.zoneKey);
  const estNous = (equipe) => equipeId != null && Number(equipe?.id) === Number(equipeId);
  if (ligne?.tenuePar) return estNous(ligne.tenuePar) ? 'lecture' : 'caravane';
  return estNous(ligne?.trouveePar) ? 'chasse' : null;
}

/**
 * La page du paysage ouverte par l'équipe (`useGlChasse().page`), dans la feuille commune
 * (`GLPageFeuille`), avec sa question de lecture quand l'équipe peut la tenir. Une seule par
 * écran : l'écran d'équipe la rend une fois, que la page vienne du geste « Lire » ou d'une liste.
 *
 * @param {object} p
 * @param {ReturnType<typeof import('../../hooks/useGlChasse.js').useGlChasse>|null} p.chasse
 * @param {number|null} [p.equipeId] l'équipe qui regarde (provenance de la page)
 * @param {number|null} [p.teamId] équipe au nom de laquelle on répond, si l'appelant la nomme
 */
export function GLPageDeLaCaravane({ chasse, equipeId = null, teamId = null }) {
  const page = chasse?.page || null;
  return (
    <GLMonteQuandOuvert ouvert={!!page}>
      <GLPageFeuilleADemande
        open={!!page}
        feuillet={
          page
            ? { ...page.feuillet, discoveredSource: sourceDeLaPage(chasse.carnet, page, equipeId) }
            : null
        }
        palissementPct={page?.palissementPct}
        onClose={chasse?.closePage}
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
  );
}
