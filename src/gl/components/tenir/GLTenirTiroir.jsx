import { GLCompteur } from '../GLCompteur.jsx';
import { GLGemme } from '../GLGemme.jsx';
import { useEffect, useRef, useState } from 'react';
import '../../styles/gl-tiroir.css';
import { useSortieDouce } from '../../hooks/useGlTransitions.js';
import { useOverlayHistoryBack } from '../../../shared/platform/useOverlayHistoryBack.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLRewardsPanel } from '../GLRewardsPanel.jsx';
import { GLCarnetClasseViewADemande } from '../glMorceauxADemande.js';
import { GLMonteQuandOuvert } from '../../utils/lazyAvecReprise.jsx';
import { GLBestiairePanel } from './GLBestiairePanel.jsx';
import { GLPresencePanel } from './GLPresencePanel.jsx';
import { GLDefisCasePanel } from './GLDefisCasePanel.jsx';
import { GLEquipeAppareils } from './GLEquipeAppareils.jsx';
import { boursesDeLEquipe, casesEnPastilles } from '../../utils/glTenirMoment.js';
import { tableDeJeuActive } from '../../utils/glTableDeJeu.js';
import { GLSymboleGrave } from './glSymbolesGraves.jsx';
import { GLIconePeinte } from '../GLIconePeinte.jsx';
import { NOMS_DES_ROLES, rolesParEleve } from '../../../shared/glRolesDuJourCore.js';

/** Titre de la légende des plumes de l'oiseau (table de jeu, lot ecrans-10). */
export const TITRE_DES_PLUMES = 'Les plumes de l’oiseau';

/**
 * Légende des plumes en quatre puces (DEC-106) : une petite image de la médiathèque et un mot.
 * Sans image (elle manque à la médiathèque), le mot seul.
 */
export const LEGENDE_DES_PLUMES = Object.freeze([
  Object.freeze({ cle: 'GL_plume_froid', mot: 'froid' }),
  Object.freeze({ cle: 'GL_plume_tiede', mot: 'tiède' }),
  Object.freeze({ cle: 'GL_plume_chaud', mot: 'chaud' }),
  Object.freeze({ cle: 'GL_plume_page', mot: 'une page dort ici' }),
]);

/** Titre de la liste des rôles du jour dans le tiroir (lot roles-1). */
export const TITRE_ROLES_DU_JOUR_TIROIR = 'Les rôles du jour';

/** Nom du panneau de lecture (geste « Lire ») pour un lecteur d'écran (DEC-113). */
export const NOM_DU_PANNEAU_DE_LECTURE = 'Les pages de la caravane';
/** Le même panneau, quand plusieurs pages attendent une lecture (`DEC-180`). */
export const NOM_DU_PANNEAU_A_TENIR = 'À faire tenir';

/**
 * Tiroir « L'équipe » de l'écran d'équipe (« Tenir à deux », écrans de séance) : fermé par
 * défaut, il s'ouvre en panneau par-dessus la carte (plein écran sur un téléphone) et garde
 * ce qui n'est pas « à faire maintenant », dans cet ordre (DEC-106) : les cases à venir
 * (libellés entiers), la légende des plumes, la réserve de la caravane ; puis le défi à
 * préparer, les présences, le Bestiaire, « Changer d'équipe » (tablette) ou « Mes badges »
 * (compte d'un élève).
 *
 * Le carnet de la caravane **n'y est plus** : les indices des pages qui dorment sont dans la
 * carte de fouille et, hors du tour, sous la carte d'attente (`GLIndicesCaravane`). Reste la
 * **lecture** d'une page trouvée, qui est un geste du tour (« Lire », lui seul) : le même panneau
 * s'ouvre sur la liste courte des pages à faire tenir (`section="a-tenir"`), ou sur toutes les
 * pages (`section="carnet"`). La page ouverte est rendue par l'écran d'équipe, par-dessus.
 *
 * Rien n'est rendu tant qu'il est fermé : ses panneaux ne lisent le serveur qu'à l'ouverture.
 * « Fermer », Échap ou le retour du navigateur le referment ; le focus revient d'où il venait.
 */
export function GLTenirTiroir({
  ouvert = false,
  section = 'equipe',
  id = undefined,
  onFermer = null,
  gameId,
  /** Cases à venir de l'équipe (`GET /tenir/tour`, avant le jet) ; vide sinon. */
  casesAVenir = [],
  /** Réserve de la caravane (`{ power }`), ou `null` quand le réglage l'éteint. */
  reserve = null,
  /** Résultat de `useGlChasse` : le carnet de la classe. */
  chasse = null,
  /** L'équipe de cet écran (`{ id, type }`) : ce qu'elle peut lire, ce qu'elle a trouvé. */
  equipe = null,
  /**
   * Droit servi `perms.lire` : sans lui (défaut), le carnet se consulte sans bouton « Lire ».
   * Le tiroir cache un geste fermé, il ne l'ouvre jamais.
   */
  peutLire = false,
  /** Tablette d'équipe : pas de badges ni de proposition de chimère ; « Changer d'équipe ». */
  tablette = false,
  onChangerEquipe = null,
  /**
   * Poste du prof (bloc « Équipe active » de la console, écran recopiable au vidéoprojecteur) :
   * aucune bourse, ni « Changer d'équipe », ni badges, ni proposition de chimère ; le défi à
   * préparer reste dans la console (le prof y lit ceux de toutes les équipes).
   */
  auPoste = false,
  /** Modules G&L (`rewardsEnabled` conditionne « Mes badges ») ; `null` = tout allumé. */
  modules = null,
  presence = null,
  /** Membres de l'équipe (roster déjà filtré sur elle). */
  membres = [],
  /** L'élève regarde ce tour sans jouer (absent ou en retrait). */
  spectateur = false,
  occupe = false,
  onPresences = null,
  onArrivee = null,
  /** Change à chaque évènement du tour : le défi à préparer se relit. */
  cleDeRelecture = '',
  /**
   * Les rôles du jour de l'équipe (lot roles-1, `DEC-159`) : `[{ playerId, role, prenom }]`,
   * listés en tête du tiroir. Des conseils : rien ne dit qui doit faire quoi. `null` : rien.
   */
  rolesDuJour = null,
}) {
  const fermerRef = useRef(null);
  const carnetRef = useRef(null);
  const [badgesOuverts, setBadgesOuverts] = useState(false);
  // Par référence : un `onFermer` recréé à chaque rendu ne doit pas déplacer le focus.
  const onFermerRef = useRef(onFermer);
  onFermerRef.current = onFermer;
  const pageOuverteRef = useRef(false);
  useEffect(() => {
    pageOuverteRef.current = !!chasse?.page;
  }, [chasse?.page]);
  useOverlayHistoryBack(ouvert, () => onFermerRef.current?.());

  useEffect(() => {
    if (!ouvert) return undefined;
    const avant = typeof document !== 'undefined' ? document.activeElement : null;
    if (carnetRef.current) {
      carnetRef.current.scrollIntoView?.({ block: 'start' });
      carnetRef.current.focus?.();
    } else {
      fermerRef.current?.focus?.();
    }
    const onKey = (event) => {
      // Une page ouverte par-dessus se ferme d'abord.
      if (event.key === 'Escape' && !pageOuverteRef.current) onFermerRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      avant?.focus?.();
    };
  }, [ouvert, section]);

  // Fermé, il glisse hors de l'écran avec ce qu'il montrait ; une question le retire d'un coup.
  const { contenu: vue, sort } = useSortieDouce(ouvert ? { section } : null);
  if (!vue) return null;
  // Le geste « Lire » ouvre le panneau sur le carnet, et sur lui seul ; sans carnet servi, le
  // tiroir retombe sur « L'équipe ».
  const aTenir = vue.section === 'a-tenir' && !!chasse?.carnet;
  const lecture = aTenir || (vue.section === 'carnet' && !!chasse?.carnet);
  let nomDuPanneau = 'L’équipe';
  if (lecture) nomDuPanneau = aTenir ? NOM_DU_PANNEAU_A_TENIR : NOM_DU_PANNEAU_DE_LECTURE;
  const cases = casesEnPastilles(casesAVenir);
  // Table de jeu (lot ecrans-9) : les cases à venir montrent le symbole gravé du plateau ;
  // l'emoji reste au poste du prof (la console) et quand l'interrupteur est coupé.
  const symboles = tableDeJeuActive(modules) && !auPoste;
  const bourses = auPoste ? [] : boursesDeLEquipe(membres);
  const sansCompte = tablette || auPoste;
  const roles = rolesParEleve(rolesDuJour);
  return (
    <aside
      id={id}
      className={`gl-tenir-tiroir${sort ? ' is-sortie' : ''}`}
      role="dialog"
      aria-label={nomDuPanneau}
      data-testid="gl-tenir-tiroir"
      data-section={lecture ? vue.section : 'equipe'}
      inert={sort}
      aria-hidden={sort ? 'true' : undefined}
    >
      {/* La lecture a son propre titre, celui du carnet : pas deux titres l'un sur l'autre. */}
      <header
        className={`gl-tenir-tiroir__tete${lecture ? ' gl-tenir-tiroir__tete--lecture' : ''}`}
      >
        {lecture ? null : <h2>L’équipe</h2>}
        <GLButton
          ref={fermerRef}
          type="button"
          variant="ghost"
          onClick={() => onFermer?.()}
          data-testid="gl-tenir-tiroir-fermer"
        >
          Fermer
        </GLButton>
      </header>
      {lecture ? (
        <div className="gl-tenir-tiroir__corps">
          <section
            ref={carnetRef}
            className="gl-tenir-tiroir__carnet"
            tabIndex={-1}
            data-testid="gl-tenir-tiroir-carnet"
          >
            <GLMonteQuandOuvert ouvert>
              <GLCarnetClasseViewADemande
                chasse={chasse}
                equipe={equipe}
                readOnly={!peutLire}
                aTenirSeulement={aTenir}
                avecFeuille={false}
              />
            </GLMonteQuandOuvert>
          </section>
        </div>
      ) : (
        <div className="gl-tenir-tiroir__corps">
          {/* Les rôles du jour (lot roles-1) : qui porte quel rôle aujourd'hui, distribués par
              l'application à l'ouverture du tour. */}
          {roles.length ? (
            <section className="gl-tenir-tiroir__roles" data-testid="gl-tenir-tiroir-roles">
              <h3>{TITRE_ROLES_DU_JOUR_TIROIR}</h3>
              <ul className="gl-tenir-tiroir__roles-liste">
                {roles.map((e) => (
                  <li key={e.playerId} className="gl-tenir-tiroir__role">
                    <span className="gl-tenir-tiroir__role-nom">
                      {e.roles.map((r) => NOMS_DES_ROLES[r]).join(' et ')}
                    </span>
                    {e.prenom ? <strong>{e.prenom}</strong> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {/* Sur un téléphone, le bandeau n'a pas la place : les bourses sont ici. */}
          {bourses.length ? (
            <section className="gl-tenir-tiroir__bourses" data-testid="gl-tenir-tiroir-bourses">
              <h3>Les bourses</h3>
              <ul className="gl-tenir-tiroir__pastilles">
                {bourses.map((b) => (
                  <li key={b.id} className="gl-tenir-bourse" title={b.complet}>
                    <span className="gl-tenir-bourse__nom">{b.entier}</span>
                    {b.gemmes != null ? (
                      <span className="gl-tenir-bourse__gemmes">
                        <GLGemme /> <GLCompteur valeur={b.gemmes} />
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {/* DEC-106 : le libellé entier de chaque case, sur deux lignes au plus. */}
          {cases.length ? (
            <section data-testid="gl-tenir-cases-a-venir">
              <h3>Les {cases.length} cases à venir</h3>
              <ol className="gl-tenir-tiroir__cases">
                {cases.map((c) => (
                  <li key={c.cle} className="gl-tenir-case">
                    <span className="gl-tenir-case__numero">{c.numero ?? '?'}</span>
                    <span className="gl-tenir-case__icone" aria-hidden="true">
                      {symboles ? <GLSymboleGrave symbole={c.symbole} /> : c.icone}
                    </span>
                    <span className="gl-tenir-case__libelle">{c.complet}</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          {/* Table de jeu (lot ecrans-10) : la légende des plumes que l'oiseau laisse, en quatre
              puces — une petite image et un mot (DEC-106). */}
          {symboles ? (
            <section className="gl-tenir-tiroir__plumes" data-testid="gl-tenir-legende-plumes">
              <h3>{TITRE_DES_PLUMES}</h3>
              <ul className="gl-tenir-tiroir__plumes-liste">
                {LEGENDE_DES_PLUMES.map((p) => (
                  <li key={p.cle} className="gl-tenir-tiroir__plume">
                    <GLIconePeinte cle={p.cle} className="gl-tenir-tiroir__plume-icone" />
                    <span>{p.mot}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {reserve ? (
            <p className="gl-tenir-tiroir__reserve" data-testid="gl-tenir-reserve">
              Réserve de la caravane : <GLGemme /> <GLCompteur valeur={reserve.power} />
              <span className="fm-visually-hidden">
                {' '}
                (les gains au-dessus du plafond y vont ; elle paie d’abord les sorts de l’équipe)
              </span>
            </p>
          ) : null}
          {/* Rappel du défi à préparer : il vit aussi dans la carte du moment, tour terminé. */}
          {auPoste ? null : <GLDefisCasePanel gameId={gameId} refreshKey={cleDeRelecture} />}
          {/* Les demandes d'appareil se règlent dans la carte du moment : ici, seul le mot dit à
              l'élève qui regarde ce tour. */}
          <GLEquipeAppareils gameId={gameId} equipe={null} spectateur={spectateur} />
          {/* Le Bestiaire des chimères : la page de classe, tant que la chasse est servie. */}
          {chasse?.carnet ? <GLBestiairePanel gameId={gameId} canPropose={!sansCompte} /> : null}
          {sansCompte ? null : (
            <section className="gl-tenir-tiroir__badges">
              <GLButton
                type="button"
                variant="ghost"
                size="sm"
                className="gl-rewards__toggle"
                aria-expanded={badgesOuverts}
                onClick={() => setBadgesOuverts((v) => !v)}
              >
                {badgesOuverts ? 'Fermer mes badges' : 'Mes badges'}
              </GLButton>
              {badgesOuverts ? (
                <GLRewardsPanel modules={modules} title="Mes badges" headingLevel={3} />
              ) : null}
            </section>
          )}
          {/* Les réglages de l'équipe, en bas, séparés du jeu (coherence-1) : les présences
              (« Il manque quelqu'un ? »), puis « Changer d'équipe ». */}
          <section className="gl-tenir-tiroir__reglages" data-testid="gl-tenir-tiroir-reglages">
            <GLPresencePanel
              presence={presence}
              mates={membres}
              busy={occupe}
              onConfirmer={(absents) => onPresences?.(absents)}
              onArrivee={(playerId) => onArrivee?.(playerId)}
            />
            {tablette && !auPoste && onChangerEquipe ? (
              <GLButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={onChangerEquipe}
                data-testid="gl-tenir-changer-equipe"
              >
                Changer d’équipe
              </GLButton>
            ) : null}
          </section>
        </div>
      )}
    </aside>
  );
}
