import { useRef } from 'react';
import { joinClassNames } from '../../../../shared/utils/classNames.js';
import { useGlParchemin } from '../../../hooks/useGlParchemin.js';
import { GLButton } from '../../ui/GLButton.jsx';
import { GLPageTexte } from '../../GLPageTexte.jsx';
import { GLSignatureDeSelene, classeDuTitreDeSelene } from '../../GLMainDeSelene.jsx';
import { GLCeQuiChange } from '../GLCeQuiChange.jsx';
import { GLDefisCasePanel } from '../GLDefisCasePanel.jsx';
import { GLProjectionPagesDeLaCarte } from './GLProjectionCarnet.jsx';

/** Sans page du jour, la carte « À la prochaine séance » (`sources/textes.md`, section 4). */
export const CARTE_SANS_PAGE = 'La caravane se repose. À la prochaine séance !';

/** Au-delà (en signes), une page à la clôture se lit dans un corps plus petit : rien n'est coupé. */
const PAGE_TRES_LONGUE = 1100;

/**
 * La carte plein écran (lot projection-4, étape 9) : un parchemin centré. « À la prochaine
 * séance » à la clôture (la page du jour, ou `CARTE_SANS_PAGE` ; puis « Les défis à préparer »),
 * la carte du camp (le monde et son chapitre, la page du jour, « Ce qui change »), ou la page du
 * jour à la demande. En bas à droite : le geste du prof (« Ouvrir le tour », appui long), puis
 * « Voir le plateau ». Jamais un indice de page (D7).
 *
 * `scene` (`useCarteEnScene`) : elle se déroule, puis se renroule ; à la fin du tour, les jetons se
 * posent un à un, ceux de ce tour (`gagnees`) en dernier, et les défis viennent après.
 */
export function GLProjectionCarte({
  accroche,
  auCamp,
  titre,
  page,
  gameId,
  refreshKey,
  teams,
  gesteProf,
  messageProf,
  onVoirLePlateau,
  carnet = null,
  offertes = null,
  gagnees = undefined,
  scene = null,
}) {
  const ouvre = scene?.etape === 'ouverture';
  const attente = !!scene?.attente;
  const parcheminRef = useRef(null);
  useGlParchemin(parcheminRef, {
    cle: attente ? '' : 'carte',
    ouvre,
    ferme: scene?.etape === 'fermeture',
  });
  // Pendant le souffle, la carte porte le titre de la page, s'il peut se lire ; sinon, « La page du jour ».
  const titreDeLaPage = accroche || auCamp ? null : page?.titre;
  return (
    <section
      className={joinClassNames(
        'gl-projection__carte',
        attente && 'is-attente',
        ouvre && !attente && scene.complete && 'is-en-scene',
      )}
      data-testid={
        accroche ? 'gl-projection-accroche' : auCamp ? 'gl-projection-camp' : 'gl-projection-page'
      }
    >
      <div ref={parcheminRef} className="gl-projection__parchemin" data-parchemin="page">
        <h2 className={(titreDeLaPage && classeDuTitreDeSelene(page)) || undefined}>
          {titreDeLaPage || titre}
        </h2>
        <div className="gl-projection__carte-corps">
          {page ? (
            <blockquote
              className={joinClassNames(
                'gl-tour-passeur',
                (accroche || auCamp) &&
                  page.texte?.length > PAGE_TRES_LONGUE &&
                  'gl-tour-passeur--serre',
              )}
            >
              {(accroche || auCamp) && page.titre ? (
                <strong className={classeDuTitreDeSelene(page) || undefined}>{page.titre}</strong>
              ) : null}
              <GLPageTexte texte={page.texte} />
              <GLSignatureDeSelene page={page} />
            </blockquote>
          ) : accroche ? (
            <p className="gl-projection__carte-repos" data-testid="gl-projection-carte-repos">
              {CARTE_SANS_PAGE}
            </p>
          ) : null}
          {/* À la clôture du tour : les défis à préparer pour la semaine (jamais le critère). */}
          {accroche ? (
            <GLDefisCasePanel gameId={gameId} refreshKey={refreshKey} teams={teams} avecEquipe />
          ) : null}
          {/* Au camp : ce qui change au chapitre suivant, pour toute la classe. */}
          {auCamp ? <GLCeQuiChange gameId={gameId} /> : null}
        </div>
        {/* Les jetons et leur légende ; au camp, les pages offertes (lot recit-1). */}
        {accroche || auCamp ? (
          <GLProjectionPagesDeLaCarte
            carnet={carnet}
            teams={teams}
            offertes={auCamp ? offertes : null}
            gagnees={gagnees}
          />
        ) : null}
        <div className="gl-projection__carte-pied">
          {/* Projection pilotée : « Ouvrir le tour » sur la carte de fin de tour. */}
          {gesteProf}
          {messageProf ? (
            <p
              className="gl-projection-commande__message"
              role="alert"
              data-testid="gl-projection-prof-message"
            >
              {messageProf}
            </p>
          ) : null}
          <GLButton
            type="button"
            variant="secondary"
            size="sm"
            className="gl-projection__retour"
            data-testid="gl-projection-voir-plateau"
            onClick={onVoirLePlateau}
          >
            Voir le plateau
          </GLButton>
        </div>
      </div>
    </section>
  );
}
