import { useCallback, useEffect, useState } from 'react';
import { apiGLCompte, getGlCompteSession } from '../services/apiGL.js';
import { GL_SESSION_CHANGED_EVENT } from '../services/glSessionEvents.js';
import { isGlStaffAuth } from '../utils/glStaffView.js';

/** Une vérification du compte manquée (réseau, serveur occupé) se rejoue après ce délai (ms). */
export const REESSAI_PILOTE_MS = 4000;
/** Le serveur a répondu non : ce compte ne lit pas cette partie. Inutile de redemander. */
const REFUS_DU_SERVEUR = new Set([401, 403, 404]);

/** Clé de l'interrupteur « Les élèves jouent au tableau », par partie, dans l'onglet. */
export function clePilote(gameId) {
  return `gl_projection_pilote_${gameId}`;
}

function lireActif(gameId) {
  try {
    const brut = window.sessionStorage.getItem(clePilote(gameId));
    // Défaut : allumé. Seul un « 0 » posé par l'interrupteur l'éteint.
    return brut !== '0';
  } catch (_) {
    return true;
  }
}

/**
 * Projection pilotée depuis le poste du prof (lot L6 du tableau ; audit du 14/12/2026, § 5.1 et
 * § 6 A). La projection est une session d'onglet, en lecture seule ; ouverte sur le poste du
 * prof, le compte du prof vit dans le `localStorage` du même navigateur. Elle peut alors agir
 * **avec ce compte**, pour l'équipe active, comme le bloc « Équipe active » de la console :
 * mêmes routes, même `teamId`, mêmes refus du serveur.
 *
 * - `pilote` : un compte du prof (`userType === 'gl_admin'`, sans prise de contrôle) est ouvert
 *   dans ce navigateur **et** il lit le tour de cette partie (`GET …/tenir/tour` avec son jeton).
 *   Le même lien ouvert sur un autre poste, ou là où un élève est connecté : faux, lecture seule.
 * - `actif` : l'interrupteur « Les élèves jouent au tableau », mémorisé par onglet
 *   (`sessionStorage`, clé `gl_projection_pilote_${gameId}`), allumé par défaut.
 * - `api` : `apiGLCompte` quand `pilote`, `null` sinon.
 * - `gestes` (lot projection-3) : `pilote` et `actif` — la projection porte des gestes. Ceux du
 *   prof (ouvrir, passer en jeu, dé gris, clôture, bêtise d'Olu, sablier du tour) s'ouvrent dans
 *   toute surface ; ceux d'équipe gardent leur porte (`commandeOuverte` : tableau, jeu, équipe
 *   active).
 *
 * Une vérification manquée sans refus du serveur se rejoue seule : sinon une seule coupure réseau
 * à l'ouverture privait la projection de tous ses gestes jusqu'au rechargement.
 *
 * Le compte est relu à chaque changement de session (connexion, déconnexion, autre onglet).
 *
 * @param {{ gameId: number|string|null }} p
 * @returns {{ pilote: boolean, actif: boolean, setActif: (v: boolean) => void,
 *   api: Function|null, gestes: boolean }}
 */
export function useProjectionPilote({ gameId }) {
  const [compte, setCompte] = useState(() => getGlCompteSession());
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const relire = () => setCompte(getGlCompteSession());
    window.addEventListener(GL_SESSION_CHANGED_EVENT, relire);
    window.addEventListener('storage', relire);
    return () => {
      window.removeEventListener(GL_SESSION_CHANGED_EVENT, relire);
      window.removeEventListener('storage', relire);
    };
  }, []);
  const jeton = compte?.token || null;
  const staff = !!jeton && isGlStaffAuth(compte?.auth);
  const cle = staff && gameId ? `${gameId}:${jeton}` : null;

  // Le serveur dit si ce compte lit bien cette partie (droits rejoués, partie d'une autre classe).
  const [verifie, setVerifie] = useState({ cle: null, ok: false });
  useEffect(() => {
    if (!cle) return undefined;
    let annule = false;
    let minuteur = null;
    const verifier = () =>
      apiGLCompte(`/api/gl/games/${gameId}/tenir/tour`)
        .then(() => {
          if (!annule) setVerifie({ cle, ok: true });
        })
        .catch((err) => {
          if (annule) return;
          setVerifie({ cle, ok: false });
          if (!REFUS_DU_SERVEUR.has(Number(err?.status))) {
            minuteur = setTimeout(verifier, REESSAI_PILOTE_MS);
          }
        });
    verifier();
    return () => {
      annule = true;
      clearTimeout(minuteur);
    };
  }, [cle, gameId]);
  const pilote = !!cle && verifie.cle === cle && verifie.ok;

  const [choix, setChoix] = useState(() => ({ gameId, actif: lireActif(gameId) }));
  const actif = choix.gameId === gameId ? choix.actif : lireActif(gameId);
  const setActif = useCallback(
    (valeur) => {
      const suivant = !!valeur;
      try {
        window.sessionStorage.setItem(clePilote(gameId), suivant ? '1' : '0');
      } catch (_) {
        /* stockage indisponible : le choix vaut jusqu'au rechargement */
      }
      setChoix({ gameId, actif: suivant });
    },
    [gameId],
  );

  return { pilote, actif, setActif, api: pilote ? apiGLCompte : null, gestes: pilote && actif };
}
