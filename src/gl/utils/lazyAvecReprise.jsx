import { lazy, Suspense, useEffect, useState } from 'react';
import { GLButton } from '../components/ui/GLButton.jsx';
import { isDeviceOffline } from '../../shared/networkStatus.js';

/** Nouvelles tentatives après un premier échec de chargement. */
export const REPRISES_DU_MORCEAU = 2;
/** Pause avant chaque nouvelle tentative (ms). */
const PAUSES_MS = [700, 1800];
/** Un chargement qui ne répond pas au bout de ce délai compte comme un échec (ms). */
const DELAI_MAX_MS = 20_000;

function pause(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** Le chargement, borné dans le temps : un morceau qui pend ne bloque pas l'écran sans fin. */
function chargerBorne(charger, delaiMaxMs) {
  if (!(delaiMaxMs > 0)) return charger();
  let minuteur = null;
  const echeance = new Promise((_, reject) => {
    minuteur = setTimeout(() => reject(new Error('Chargement trop long')), delaiMaxMs);
  });
  return Promise.race([charger(), echeance]).finally(() => clearTimeout(minuteur));
}

/**
 * Charge un morceau de l'application, avec de nouvelles tentatives. Lève la dernière erreur si
 * toutes échouent.
 * @param {() => Promise<any>} charger `() => import('…')`
 * @param {{ reprises?: number, pauses?: number[], delaiMaxMs?: number, attendre?: (ms: number) => Promise<void> }} [options]
 */
export async function importerAvecReprise(
  charger,
  {
    reprises = REPRISES_DU_MORCEAU,
    pauses = PAUSES_MS,
    delaiMaxMs = DELAI_MAX_MS,
    attendre = pause,
  } = {},
) {
  let derniere = null;
  for (let essai = 0; essai <= reprises; essai += 1) {
    try {
      return await chargerBorne(charger, delaiMaxMs);
    } catch (err) {
      derniere = err;
      if (essai < reprises) await attendre(pauses[Math.min(essai, pauses.length - 1)] || 0);
    }
  }
  throw derniere || new Error('Chargement impossible');
}

function rechargerLaPage() {
  window.location.reload();
}

/**
 * Ce qui s'affiche à la place d'une section dont le morceau n'a pas pu être chargé : le plus
 * souvent, l'application vient d'être mise à jour et la page ouverte demande des fichiers qui
 * n'existent plus. Recharger la page suffit. Appareil hors ligne, la phrase le dit plutôt que
 * d'annoncer une mise à jour.
 */
export function GLMorceauIndisponible({
  onRecharger = rechargerLaPage,
  horsLigne = isDeviceOffline(),
}) {
  return (
    <div className="gl-morceau-indisponible" role="alert" data-testid="gl-morceau-indisponible">
      {horsLigne ? (
        <p>
          <strong>Pas de réseau pour l’instant.</strong> Cette section n’a pas pu se charger :
          rechargez la page quand le réseau sera revenu.
        </p>
      ) : (
        <p>
          <strong>L’application vient d’être mise à jour.</strong> Rechargez la page pour afficher
          cette section.
        </p>
      )}
      <GLButton type="button" onClick={() => onRecharger()}>
        Recharger
      </GLButton>
    </div>
  );
}

/**
 * `React.lazy` qui ne reste jamais sur « Chargement… » (écrans de séance, K8) : deux nouvelles
 * tentatives, puis `GLMorceauIndisponible` et son bouton « Recharger » à la place de la section.
 * @param {() => Promise<{ default: import('react').ComponentType<any> }>} charger
 * @param {Parameters<typeof importerAvecReprise>[1]} [options]
 */
export function lazyAvecReprise(charger, options) {
  return lazy(() =>
    importerAvecReprise(charger, options).catch(() => ({ default: GLMorceauIndisponible })),
  );
}

/**
 * Un morceau chargé à la demande qui ne sert pas au premier écran (chantier « projection »,
 * lot allege-2, `DEC-155`) : une question, une fiche, un mot du glossaire, l'assistant de sort…
 * Il quitte la fermeture statique du shell connecté (ce que la tablette charge avant d'afficher
 * le plateau), puis se précharge au repos (`useGlPrechargeAuRepos`). Une fois chargé, il se
 * rend **sans détour par `Suspense`** : l'écran l'affiche comme avant, sans image vide.
 *
 * Mêmes reprises que `lazyAvecReprise` ; un échec définitif montre `GLMorceauIndisponible`.
 * `Composant.precharger()` lance le chargement (sans jamais lever) et rend une promesse.
 * @param {() => Promise<{ default: import('react').ComponentType<any> }>} charger
 * @param {Parameters<typeof importerAvecReprise>[1]} [options]
 */
export function morceauADemande(charger, options) {
  let charge = null;
  let enCours = null;
  const charger1 = () => {
    if (!enCours) {
      enCours = importerAvecReprise(charger, options).then(
        (module) => {
          charge = module;
          return module;
        },
        (err) => {
          enCours = null;
          throw err;
        },
      );
    }
    return enCours;
  };
  const Paresseux = lazy(() => charger1().catch(() => ({ default: GLMorceauIndisponible })));
  function Morceau(props) {
    // Choisi une fois pour toutes au montage : passer de `Paresseux` au composant chargé sur un
    // rendu suivant changerait le type de l'élément et remonterait le panneau (état perdu).
    const [direct] = useState(() => charge !== null);
    if (direct) {
      const Charge = charge.default;
      return <Charge {...props} />;
    }
    return <Paresseux {...props} />;
  }
  Morceau.precharger = () =>
    charger1().then(
      () => true,
      () => false,
    );
  return Morceau;
}

/**
 * Monte un morceau à la demande la première fois qu'il s'ouvre, puis le garde monté (comme
 * avant : un panneau fermé ne rendait rien, mais restait dans l'arbre). Fermé et jamais ouvert,
 * rien n'est rendu ni chargé. Le repli d'attente est vide : un panneau qui s'ouvre par-dessus la
 * table ne décale rien.
 * @param {{ ouvert: boolean, children: import('react').ReactNode, repli?: import('react').ReactNode }} p
 */
export function GLMonteQuandOuvert({ ouvert, children, repli = null }) {
  const [monte, setMonte] = useState(!!ouvert);
  if (ouvert && !monte) setMonte(true);
  if (!monte && !ouvert) return null;
  return <Suspense fallback={repli}>{children}</Suspense>;
}

/** Délai avant de précharger, une fois le premier écran affiché (ms). */
export const PRECHARGE_APRES_MS = 1500;

/**
 * Précharge des morceaux à la demande quand l'écran est au repos, après le premier affichage :
 * ils sont prêts quand l'équipe en a besoin, sans peser sur l'arrivée du plateau.
 * @param {Array<{ precharger?: () => Promise<boolean> }>} morceaux liste **stable** (module)
 * @param {boolean} [actif]
 */
export function useGlPrechargeAuRepos(morceaux, actif = true) {
  useEffect(() => {
    if (!actif || typeof window === 'undefined') return undefined;
    let annule = false;
    let idRepos = null;
    const lancer = () => {
      if (annule) return;
      for (const m of morceaux) m?.precharger?.();
    };
    const minuteur = setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        idRepos = window.requestIdleCallback(lancer, { timeout: 3000 });
      } else {
        lancer();
      }
    }, PRECHARGE_APRES_MS);
    return () => {
      annule = true;
      clearTimeout(minuteur);
      if (idRepos != null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idRepos);
      }
    };
  }, [morceaux, actif]);
}
