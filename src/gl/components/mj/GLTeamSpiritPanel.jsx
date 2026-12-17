import { useEffect, useRef, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { GLButton } from '../ui/GLButton.jsx';
import { useIconePeinte } from '../GLIconePeinte.jsx';
import { peupleDeLEquipe } from '../../utils/glTableDeJeu.js';
import { carteTeamSpirit } from '../../utils/glCartesEnPapier.js';

/** Cartes Team Spirit d'une équipe à chaque séance. */
const CARTES = 6;
const LIGNE_VIDE = Object.freeze({ retirees: [], note: '', aVerifier: false });

/**
 * Bilan déjà enregistré → ligne du panneau. Avec la liste des cartes retirées (`cartes`), on la
 * reprend telle quelle ; un ancien bilan sans liste : on retire autant de cartes que
 * `6 − cartesGardees`, dans l'ordre du panneau, et on le signale (« à vérifier »).
 */
export function ligneDuBilan(item) {
  const note = item?.note || '';
  if (Array.isArray(item?.cartes)) {
    const retirees = [
      ...new Set(
        item.cartes.map(Number).filter((c) => Number.isInteger(c) && c >= 1 && c <= CARTES),
      ),
    ];
    return { retirees, note, aVerifier: false };
  }
  const gardees = Number(item?.cartesGardees);
  const n = Number.isInteger(gardees) ? Math.min(CARTES, Math.max(0, CARTES - gardees)) : 0;
  return {
    retirees: Array.from({ length: n }, (_, i) => i + 1),
    note,
    aVerifier: n > 0,
  };
}

/**
 * Une carte Team Spirit du bilan (lot cartes-1, `DEC-157`) : la vignette de la carte du peuple de
 * l'équipe, dans l'ordre des règles (1 et 2 Question, 3 Écoute, 4 Orga, 5 Règles, 6 Équipe). Un
 * toucher la retire (grisée), un second la rend. Sans image (peuple inconnu, médiathèque sans la
 * carte) : le numéro, comme avant. Le nom du bouton garde « Carte {n} retirée — {équipe} »,
 * enfoncé quand elle est retirée.
 */
function CarteDuBilan({ numero, peuple, retiree, equipe, disabled, onToggle }) {
  const carte = carteTeamSpirit(numero, peuple);
  const url = useIconePeinte(carte?.cle || null);
  return (
    <button
      type="button"
      className={`gl-team-spirit__carte${retiree ? ' is-retiree' : ''}${url ? ' has-image' : ''}`}
      aria-pressed={retiree}
      aria-label={`Carte ${numero} retirée — ${equipe}`}
      title={carte ? `${carte.nom}${retiree ? ' · retirée' : ''}` : undefined}
      data-carte={numero}
      disabled={disabled}
      onClick={onToggle}
    >
      {url ? (
        <img
          src={url}
          alt=""
          aria-hidden="true"
          className="gl-carte-papier gl-team-spirit__vignette"
          decoding="async"
          draggable={false}
          data-testid="gl-team-spirit-vignette"
        />
      ) : retiree ? (
        'retirée'
      ) : (
        numero
      )}
    </button>
  );
}

/**
 * Bilan Team Spirit de la séance (spec § 11) : une ligne par équipe. Ensemble unifié (M14) : les
 * six cartes sont **gardées par défaut** — le prof ne touche que celles qu'il a retirées pendant
 * la séance. Note facultative (vue du prof seul). Aucune ressource. `onSave(bilans)`.
 *
 * Rouvert, le panneau relit le bilan déjà enregistré du tour (`GET …/tenir/tour/team-spirit`) :
 * sans cela, un second enregistrement effaçait les retraits (audit des écrans du 19/11). Il envoie
 * la liste des cartes retirées (`cartes`) avec chaque bilan.
 */
export function GLTeamSpiritPanel({
  teams = [],
  disabled = false,
  lumiere = null,
  onSave,
  gameId = null,
  roundNumber = null,
}) {
  const [rows, setRows] = useState(() =>
    Object.fromEntries(teams.map((t) => [String(t.id), LIGNE_VIDE])),
  );
  // Une ligne que le prof a déjà touchée n'est pas écrasée par une relecture arrivée après.
  const touchees = useRef(new Set());

  useEffect(() => {
    touchees.current = new Set();
    if (!gameId || !roundNumber) return undefined;
    let annule = false;
    apiGL(`/api/gl/games/${gameId}/tenir/tour/team-spirit`)
      .then((data) => {
        if (annule) return;
        const items = (Array.isArray(data?.items) ? data.items : []).filter(
          (it) => Number(it.roundNumber) === Number(roundNumber),
        );
        if (!items.length) return;
        setRows((prev) => {
          const next = { ...prev };
          for (const it of items) {
            const key = String(it.teamId);
            if (!touchees.current.has(key)) next[key] = ligneDuBilan(it);
          }
          return next;
        });
      })
      .catch(() => {
        // Relecture impossible : le panneau garde « 6 gardées », comme avant.
      });
    return () => {
      annule = true;
    };
  }, [gameId, roundNumber]);

  const ligne = (teamId) => rows[String(teamId)] || LIGNE_VIDE;
  const modifier = (teamId, changer) => {
    touchees.current.add(String(teamId));
    setRows((prev) => {
      const actuel = prev[String(teamId)] || LIGNE_VIDE;
      return { ...prev, [String(teamId)]: changer(actuel) };
    });
  };
  const basculer = (teamId, carte) =>
    modifier(teamId, (actuel) => ({
      ...actuel,
      retirees: actuel.retirees.includes(carte)
        ? actuel.retirees.filter((c) => c !== carte)
        : [...actuel.retirees, carte],
    }));
  return (
    <form
      className="gl-team-spirit gl-gameplay-block"
      data-testid="gl-team-spirit"
      onSubmit={(e) => {
        e.preventDefault();
        onSave?.(
          teams.map((t) => ({
            teamId: Number(t.id),
            cartesGardees: CARTES - ligne(t.id).retirees.length,
            cartes: [...ligne(t.id).retirees].sort((a, b) => a - b),
            note: ligne(t.id).note || null,
          })),
        );
      }}
    >
      <h3>Bilan Team Spirit</h3>
      <p className="gl-hint">
        Les six cartes sont gardées d’office : touchez seulement celles que vous avez retirées.
      </p>
      {teams.map((t) => {
        const { retirees, note, aVerifier } = ligne(t.id);
        return (
          <div key={t.id} className="gl-team-spirit__ligne">
            <span className="gl-team-spirit__equipe">
              {t.name}{' '}
              <small className="gl-hint" data-testid={`gl-team-spirit-total-${t.id}`}>
                {CARTES - retirees.length} / {CARTES} gardées
              </small>
              {aVerifier ? (
                <small className="gl-hint" data-testid={`gl-team-spirit-a-verifier-${t.id}`}>
                  {' '}
                  Bilan déjà enregistré : à vérifier
                </small>
              ) : null}
            </span>
            <div className="gl-team-spirit__cartes" role="group" aria-label={`Cartes — ${t.name}`}>
              {Array.from({ length: CARTES }, (_, i) => i + 1).map((carte) => (
                <CarteDuBilan
                  key={carte}
                  numero={carte}
                  peuple={peupleDeLEquipe(t)}
                  retiree={retirees.includes(carte)}
                  equipe={t.name}
                  disabled={disabled}
                  onToggle={() => basculer(t.id, carte)}
                />
              ))}
            </div>
            <input
              type="text"
              placeholder="Note (prof seul)"
              aria-label={`Note — ${t.name}`}
              value={note}
              disabled={disabled}
              onChange={(e) => {
                const value = e.target.value;
                modifier(t.id, (actuel) => ({ ...actuel, note: value }));
              }}
            />
          </div>
        );
      })}
      {lumiere && lumiere.active !== false ? (
        <p className="gl-hint" data-testid="gl-lumiere-jauge">
          Lumière : {lumiere.total}
          {lumiere.palier ? ` / ${lumiere.palier}` : ''}. Au palier, le voile recule tout seul.
        </p>
      ) : null}
      <GLButton type="submit" disabled={disabled || !teams.length}>
        Enregistrer le bilan
      </GLButton>
    </form>
  );
}
