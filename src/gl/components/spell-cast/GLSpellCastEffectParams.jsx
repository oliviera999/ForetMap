import { useEffect, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { GLButton } from '../ui/GLButton.jsx';

export const FENETRE_LABELS = Object.freeze({
  avant_jet: 'avant le jet',
  apres_jet: 'après le jet',
  jeu: 'phase jeu',
  jeu_avant_fouille: 'phase jeu, avant une fouille',
  activite: 'pendant l’activité (file du prof)',
  // L2 : la fin de chapitre s'appelle le camp (les clés de fenêtre gardent leur nom).
  seuil: 'au camp',
  seuil_veillee: 'au camp ou en veillée',
  fin_seance: 'fin de séance',
  trimestre_3: 'troisième trimestre',
});

/** « 1 fois par monde et par équipe » : la limite d'un sort, avec les mots de l'élève. */
export function limiteLabel(limite) {
  if (!limite) return '';
  const par =
    {
      tour: 'tour',
      seance: 'séance',
      chapitre: 'monde',
      trimestre: 'trimestre',
      annee: 'an',
    }[limite.par] || limite.par;
  const portee =
    {
      equipe: ' et par équipe',
      partie: ' pour toute la caravane',
      eleve: ' et par élève',
    }[limite.portee] || '';
  return `${limite.n} fois par ${par}${portee}`;
}

/**
 * Paramètres que l'assistant doit demander pour ce sort v2 (déduits de `cible` et `peuple`).
 * Ensemble unifié (M1) : une seule monnaie — plus de ressource à choisir.
 */
/** Part publique de l'effet servie par le serveur (`effet_public` / `effetPublic`). */
function effetPublicDe(spell) {
  const e = spell?.effet_public ?? spell?.effetPublic ?? null;
  return e && typeof e === 'object' ? e : null;
}

/**
 * Valeurs proposées pour un déplacement au choix (`move_delta`) : `[-1, 1]` par défaut.
 * Une seule valeur → rien à demander (le serveur applique celle-là).
 */
export function deltaChoix(spell) {
  const e = effetPublicDe(spell);
  const choix = Array.isArray(e?.choix) ? e.choix.map(Number).filter(Number.isInteger) : [];
  return choix.length ? choix : [-1, 1];
}

/**
 * Déplacement libre (Progression, décision du 29/11/2026) : l'équipe choisit le sens et le nombre
 * de cases, et paie à la case. `null` pour un déplacement à valeurs fixes (`choix`).
 * @returns {null|{ coutParCase: number, maxCases: number }} `maxCases` 0 = sans plafond
 */
export function pasLibreDe(spell) {
  const e = effetPublicDe(spell);
  if (!e || String(e.type || '') !== 'move_delta' || e.pas_libre !== true) return null;
  const cout = Number(e.cout_par_case);
  const max = Number(e.max_cases);
  return {
    coutParCase: Number.isInteger(cout) && cout >= 1 ? cout : 1,
    maxCases: Number.isInteger(max) && max >= 0 ? max : 6,
  };
}

/** Ligne de prix d'un déplacement libre : « 1 case : 2 gemmes », « 3 cases : 6 gemmes ». */
export function prixDesCases(n, coutParCase) {
  const prix = n * coutParCase;
  return n === 1
    ? `1 case : ${prix} gemme${prix > 1 ? 's' : ''}`
    : `${n} cases : ${prix} gemme${prix > 1 ? 's' : ''}`;
}

/**
 * Bornes d'un déplacement libre pour une équipe : celles que le serveur sert dans la liste des
 * sorts proposés (`GET …/tenir/sorts` : chemin, plafond, ce que l'équipe peut payer). Tant
 * qu'elles ne sont pas connues, seul le plafond de l'effet borne — le serveur refuse le reste.
 */
function useBornesPasLibre({ spell, gameId, teamId }) {
  const libre = pasLibreDe(spell);
  const code = String(spell?.spell_code || spell?.spellCode || '');
  const [bornes, setBornes] = useState(null);
  const actif = !!libre && !!gameId && teamId != null;
  useEffect(() => {
    if (!actif) return undefined;
    let annule = false;
    setBornes(null);
    apiGL(`/api/gl/games/${gameId}/tenir/sorts?teamId=${teamId}`)
      .then((data) => {
        if (annule) return;
        const sort = (Array.isArray(data?.moments) ? data.moments : [])
          .flatMap((m) => m.sorts || [])
          .find((x) => String(x.code) === code);
        if (sort && Number.isInteger(sort.deltaMin) && Number.isInteger(sort.deltaMax)) {
          setBornes({ deltaMin: sort.deltaMin, deltaMax: sort.deltaMax });
        }
      })
      .catch(() => {});
    return () => {
      annule = true;
    };
  }, [actif, gameId, teamId, code]);
  if (!libre) return null;
  const plafond = libre.maxCases > 0 ? libre.maxCases : 20;
  return bornes || { deltaMin: -plafond, deltaMax: plafond };
}

/**
 * Équipes que le serveur accepte comme cible d'un sort qui en vise une autre (Bourrasque) :
 * `cibles` servi par `GET …/tenir/sorts` (une équipe déjà au camp n'y figure pas, décision du
 * 1er décembre 2026), sinon `ciblesParSort[code]` à la racine de la réponse — servi même pour un
 * sort fermé ou impayable, absent de `moments` (audit du 03/12/2026, S32). `null` tant que la
 * liste n'est pas connue (ou en cas d'échec réseau) : toutes les autres équipes restent
 * proposées, et le serveur refuse une cible au camp avant tout débit.
 */
function useCiblesServeur({ spell, gameId, teamId, actif }) {
  const code = String(spell?.spell_code || spell?.spellCode || '');
  const [cibles, setCibles] = useState(null);
  const lire = actif && !!gameId && teamId != null && !!code;
  useEffect(() => {
    if (!lire) return undefined;
    let annule = false;
    setCibles(null);
    apiGL(`/api/gl/games/${gameId}/tenir/sorts?teamId=${teamId}`)
      .then((data) => {
        if (annule) return;
        const sort = (Array.isArray(data?.moments) ? data.moments : [])
          .flatMap((m) => m.sorts || [])
          .find((x) => String(x.code) === code);
        const liste = Array.isArray(sort?.cibles) ? sort.cibles : data?.ciblesParSort?.[code];
        if (Array.isArray(liste)) setCibles(liste.map(Number));
      })
      .catch(() => {});
    return () => {
      annule = true;
    };
  }, [lire, gameId, teamId, code]);
  return cibles;
}

/**
 * Paramètres que l'assistant doit demander pour ce sort v2, déduits du **type d'effet** (part
 * publique servie par le serveur), de `cible` et de `peuple` — plus du code du sort : un sort
 * créé de toute pièce sur un type connu se lance tel quel. Repli sur les codes historiques
 * (Progression SL002, Héritage SL033) quand la part publique manque.
 * Ensemble unifié (M1) : une seule monnaie — plus de ressource à choisir.
 */
export function neededParams(spell) {
  if (!spell?.tenir_v2 && !spell?.tenirV2) return [];
  const out = [];
  const cible = String(spell.cible || '');
  const code = String(spell.spell_code || spell.spellCode || '');
  const effet = effetPublicDe(spell);
  const type = effet ? String(effet.type || '') : '';
  if (String(spell.peuple) === 'pacte') out.push('partenaire');
  if (cible === 'autre_equipe') out.push('cible');
  if (
    effet
      ? type === 'move_delta' && (effet.pas_libre === true || deltaChoix(spell).length > 1)
      : code === 'SL002'
  ) {
    out.push('delta');
  }
  if (cible === 'zone_palie') out.push('zoneKey');
  if (cible === 'eleve' && (effet ? type === 'heritage' : code === 'SL033')) out.push('heritage');
  return out;
}

function deltaLabel(n) {
  const abs = Math.abs(n);
  return `${n > 0 ? '+' : '−'}${abs} case${abs > 1 ? 's' : ''}`;
}

/**
 * Déplacement libre : le sens (« Avancer » ou « Reculer »), le nombre de cases (− et +, de 1 à
 * la borne servie), puis la ligne de prix. Un sens ou un nombre impossible n'est pas proposé :
 * absent, jamais grisé.
 */
function PasLibre({ delta, bornes, coutParCase, onDelta }) {
  const avant = Math.max(0, Number(bornes.deltaMax) || 0);
  const arriere = Math.max(0, -(Number(bornes.deltaMin) || 0));
  const sens = delta < 0 ? -1 : delta > 0 ? 1 : 0;
  const n = Math.abs(delta);
  const borne = sens < 0 ? arriere : avant;
  const choisir = (s) => onDelta(s * Math.min(Math.max(n, 1), s < 0 ? arriere : avant));
  return (
    <fieldset className="gl-field gl-spell-pas" data-testid="gl-spell-pas-libre">
      <legend>Sens</legend>
      <div className="gl-inline-actions">
        {avant >= 1 ? (
          <GLButton
            type="button"
            variant={sens > 0 ? 'primary' : 'secondary'}
            aria-pressed={sens > 0}
            onClick={() => choisir(1)}
          >
            Avancer
          </GLButton>
        ) : null}
        {arriere >= 1 ? (
          <GLButton
            type="button"
            variant={sens < 0 ? 'primary' : 'secondary'}
            aria-pressed={sens < 0}
            onClick={() => choisir(-1)}
          >
            Reculer
          </GLButton>
        ) : null}
      </div>
      {sens !== 0 ? (
        <div className="gl-inline-actions gl-spell-pas__nombre">
          {n > 1 ? (
            <GLButton
              type="button"
              variant="secondary"
              aria-label="Une case de moins"
              onClick={() => onDelta(sens * (n - 1))}
            >
              −
            </GLButton>
          ) : null}
          <strong data-testid="gl-spell-pas-prix" aria-live="polite">
            {prixDesCases(n, coutParCase)}
          </strong>
          {n < borne ? (
            <GLButton
              type="button"
              variant="secondary"
              aria-label="Une case de plus"
              onClick={() => onDelta(sens * (n + 1))}
            >
              +
            </GLButton>
          ) : null}
        </div>
      ) : null}
    </fieldset>
  );
}

/**
 * Formulaire des paramètres d'un sort v2 : sens et nombre de cases de Progression, équipe cible,
 * partenaire du pacte, page pâlie (Nommer), bénéficiaire (Héritage).
 */
export function GLSpellCastEffectParams({
  spell,
  teams = [],
  teamId,
  teamType = null,
  roster = [],
  pagesPalies = [],
  value,
  onChange,
  onSubmit,
  busy = false,
  /** Partie en cours : sert à lire les bornes d'un déplacement libre (Progression). */
  gameId = null,
}) {
  const needs = neededParams(spell);
  const choixDelta = deltaChoix(spell);
  const libre = pasLibreDe(spell);
  const bornes = useBornesPasLibre({ spell, gameId, teamId });
  const ciblesServeur = useCiblesServeur({
    spell,
    gameId,
    teamId,
    actif: needs.includes('cible'),
  });
  const others = teams.filter((t) => Number(t.id) !== Number(teamId));
  const ciblesProposees = ciblesServeur
    ? others.filter((t) => ciblesServeur.includes(Number(t.id)))
    : others;
  const otherPeople = others.filter((t) => (teamType ? t.type !== teamType : true));
  const set = (k, v) => onChange?.({ ...(value || {}), [k]: v });
  const v = value || {};
  // S31 (audit du 03/12/2026) : la cible n'est valable que si elle est proposée — une équipe
  // choisie avant la réponse du serveur, puis masquée par elle, n'est plus envoyée.
  const cibleProposee =
    !!v.targetTeamId && ciblesProposees.some((t) => Number(t.id) === Number(v.targetTeamId));
  const cibleMasquee = needs.includes('cible') && !!v.targetTeamId && !cibleProposee;
  useEffect(() => {
    if (cibleMasquee) onChange?.({ ...(value || {}), targetTeamId: null });
  }, [cibleMasquee, onChange, value]);
  // S32 : liste servie et vide — aucune équipe ne peut être visée.
  const aucuneCible = needs.includes('cible') && ciblesServeur != null && !ciblesProposees.length;
  const ready =
    (!needs.includes('partenaire') || v.partnerTeamId) &&
    (!needs.includes('cible') || cibleProposee) &&
    (!needs.includes('delta') ||
      (libre
        ? Number.isInteger(v.delta) &&
          v.delta !== 0 &&
          v.delta >= bornes.deltaMin &&
          v.delta <= bornes.deltaMax
        : choixDelta.includes(v.delta))) &&
    (!needs.includes('zoneKey') || v.zoneKey) &&
    (!needs.includes('heritage') || v.beneficiairePlayerId);
  return (
    <div className="gl-spell-cast-panel__body" data-testid="gl-spell-cast-params">
      {spell?.fenetre ? (
        <p className="gl-hint">Fenêtre : {FENETRE_LABELS[spell.fenetre] || spell.fenetre}</p>
      ) : null}
      {spell?.limite ? <p className="gl-hint">Limite : {limiteLabel(spell.limite)}</p> : null}
      {needs.includes('delta') && libre ? (
        <PasLibre
          delta={Number.isInteger(v.delta) ? v.delta : 0}
          bornes={bornes}
          coutParCase={libre.coutParCase}
          onDelta={(n) => set('delta', n)}
        />
      ) : null}
      {needs.includes('delta') && !libre ? (
        <fieldset className="gl-field">
          <legend>Sens</legend>
          {choixDelta.map((n) => (
            <label key={n}>
              <input
                type="radio"
                name="delta"
                checked={v.delta === n}
                onChange={() => set('delta', n)}
              />{' '}
              {deltaLabel(n)}{' '}
            </label>
          ))}
        </fieldset>
      ) : null}
      {aucuneCible ? (
        <p className="gl-hint" role="status">
          Aucune équipe ne peut être visée.
        </p>
      ) : null}
      {needs.includes('cible') && !aucuneCible ? (
        <label className="gl-field">
          Équipe visée
          <select
            value={v.targetTeamId || ''}
            onChange={(e) => set('targetTeamId', Number(e.target.value) || null)}
          >
            <option value="">—</option>
            {ciblesProposees.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {needs.includes('partenaire') ? (
        <label className="gl-field">
          Équipe partenaire (l’autre peuple)
          <select
            value={v.partnerTeamId || ''}
            onChange={(e) => set('partnerTeamId', Number(e.target.value) || null)}
          >
            <option value="">—</option>
            {otherPeople.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {needs.includes('zoneKey') ? (
        <label className="gl-field">
          Page pâlie à nommer
          <select value={v.zoneKey || ''} onChange={(e) => set('zoneKey', e.target.value)}>
            <option value="">—</option>
            {pagesPalies.map((p) => (
              <option key={p.zoneKey} value={p.zoneKey}>
                {p.titre || p.indice}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {needs.includes('heritage') ? (
        <>
          <label className="gl-field">
            Lègue à
            <select
              value={v.beneficiairePlayerId || ''}
              onChange={(e) => set('beneficiairePlayerId', Number(e.target.value) || null)}
            >
              <option value="">—</option>
              {roster.map((r) => (
                <option key={r.playerId} value={r.playerId}>
                  {r.pseudo || `${r.firstName || ''} ${r.lastName || ''}`.trim()}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : null}
      {/* Garde-fou 9 : aucune cible possible, le geste est fermé — « Continuer » est absent,
          pas grisé ; « Fermer » de l'assistant reste la sortie. */}
      {aucuneCible ? null : (
        <GLButton
          type="button"
          variant="primary"
          disabled={!ready || busy}
          onClick={() => onSubmit?.(v)}
        >
          Continuer
        </GLButton>
      )}
    </div>
  );
}

/** Corps de brouillon (`startDraft`) à partir des paramètres saisis. */
export function buildDraftOptions(params = {}) {
  const effectParams = {};
  // Entier non nul : ±1 pour un déplacement à valeurs fixes, le nombre de cases choisi pour un
  // déplacement libre (le serveur rejoue les bornes et calcule le prix).
  if (Number.isInteger(params.delta) && params.delta !== 0) effectParams.delta = params.delta;
  if (params.targetTeamId) effectParams.targetTeamId = Number(params.targetTeamId);
  if (params.zoneKey) effectParams.zoneKey = String(params.zoneKey);
  if (params.beneficiairePlayerId) {
    effectParams.beneficiairePlayerId = Number(params.beneficiairePlayerId);
    effectParams.ressource = 'gemmes';
  }
  return {
    partnerTeamId: params.partnerTeamId || undefined,
    effectParams: Object.keys(effectParams).length ? effectParams : undefined,
  };
}
